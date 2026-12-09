import { fileURLToPath } from "node:url";
import { createReadStream, readdirSync, existsSync, readFileSync } from "node:fs";
import { expandPartials } from "./shared/partials.mjs";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { ENGINES_PATH, largeFiles } from "./cloudflare/large-files.mjs";

const LARGE = largeFiles();
const url = (id: string) => ENGINES_PATH + LARGE.find((f) => f.id === id)!.key;

/** Serve the R2 engine files from node_modules in `vite dev` and `vite preview`. */
function localEngines(): Plugin {
  // Returns nothing: a returned function would run as a post-middleware hook.
  const serve = (server: { middlewares: { use: (fn: (req: any, res: any, next: () => void) => void) => void } }): void => {
    server.middlewares.use((req, res, next) => {
      const file = LARGE.find((f) => req.url === ENGINES_PATH + f.key);
      if (!file) return next();
      res.setHeader("Content-Type", file.type);
      res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
      createReadStream(file.file).pipe(res);
    });
  };
  return { name: "local-engines", configureServer: serve, configurePreviewServer: serve };
}

/** Expands the shared parts (`<!--#sitebar ...-->`) of every page: shared/partials.mjs. */
function partials(): Plugin {
  return {
    name: "html-partials",
    transformIndexHtml: { order: "pre", handler: (html, ctx) => expandPartials(html, ctx.filename) },
  };
}

/**
 * vtracer's official package (@visioncortex/vtracer) is built for Node: its wasm-bindgen
 * glue reads the .wasm with fs. "vtracer-glue" is the same glue as an ES module whose
 * instantiate(bytes) takes the .wasm fetched by the page.
 */
function vtracerGlue(): Plugin {
  const ID = "\0vtracer-glue";
  return {
    name: "vtracer-glue",
    resolveId: (id) => (id === "vtracer-glue" ? ID : null),
    load(id) {
      if (id !== ID) return null;
      const file = fileURLToPath(new URL("node_modules/@visioncortex/vtracer/pkg/vtracer_wasm.js", import.meta.url));
      const glue = readFileSync(file, "utf8");
      const read = /const wasmPath = [^\n]*\nconst wasmBytes = require\('fs'\)\.readFileSync\(wasmPath\);/;
      if (!read.test(glue)) throw new Error("vtracer glue changed: update vtracerGlue() in vite.config.ts");
      return `export function instantiate(__bytes) {\nconst module = { exports: {} };\nconst exports = module.exports;\n${glue.replace(read, "const wasmBytes = __bytes;")}\nreturn module.exports;\n}\n`;
    },
  };
}

/** Pages of the single-purpose tools: <group>/<tool>/index.html. */
function toolPages(): Record<string, string> {
  const pages: Record<string, string> = {};
  for (const group of ["images", "pdf", "media"]) {
    const dir = fileURLToPath(new URL(group, import.meta.url));
    if (!existsSync(dir)) continue;
    for (const tool of readdirSync(dir, { withFileTypes: true })) {
      const file = `${dir}/${tool.name}/index.html`;
      if (tool.isDirectory() && existsSync(file)) pages[`${group}-${tool.name}`] = file;
    }
  }
  return pages;
}

// The pages are served under haineaux.com/tools/ (see cloudflare/wrangler.jsonc), so they
// are built with that base path into dist/tools/: the hub (index.html), the converters
// (converters/index.html, copied by post-build.mjs into one page per conversion) and the
// licenses. The shared spec is read from ../spec. Engine files over 25 MiB come from R2
// in production and from node_modules here.
export default defineConfig({
  base: "/tools/",
  plugins: [localEngines(), partials(), vtracerGlue()],
  define: { __FFMPEG_WASM__: JSON.stringify(url("ffmpegWasm")), __PANDOC_WASM__: JSON.stringify(url("pandocWasm")) },
  optimizeDeps: { exclude: ["@ffmpeg/ffmpeg", "@ffmpeg/util"] },
  resolve: {
    alias: {
      "@spec": fileURLToPath(new URL("../spec", import.meta.url)),
      // The wasm-agnostic part of pandoc-wasm (not exported by the package): we fetch
      // pandoc.wasm ourselves, from R2.
      "pandoc-wasm/core": fileURLToPath(new URL("node_modules/pandoc-wasm/src/core.js", import.meta.url)),
    },
  },
  server: {
    fs: { allow: [".."] },
    headers: {
      // Same headers as production: needed by multithreaded WebAssembly engines.
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "require-corp",
    },
  },
  build: {
    outDir: "dist/tools",
    emptyOutDir: true,
    target: "es2022",
    rollupOptions: {
      input: {
        hub: fileURLToPath(new URL("index.html", import.meta.url)),
        converters: fileURLToPath(new URL("converters/index.html", import.meta.url)),
        licenses: fileURLToPath(new URL("licenses/index.html", import.meta.url)),
        ...toolPages(),
      },
    },
  },
  worker: { format: "es", plugins: () => [vtracerGlue()] },
  test: {
    environment: "node",
  },
});
