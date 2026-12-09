import { fileURLToPath } from "node:url";
import { createReadStream } from "node:fs";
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

// The pages are served under haineaux.com/tools/ (see cloudflare/wrangler.jsonc), so they
// are built with that base path into dist/tools/: the hub (index.html), the converters
// (converters/index.html, copied by post-build.mjs into one page per conversion) and the
// licenses. The shared spec is read from ../spec. Engine files over 25 MiB come from R2
// in production and from node_modules here.
export default defineConfig({
  base: "/tools/",
  plugins: [localEngines()],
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
      },
    },
  },
  worker: { format: "es" },
  test: {
    environment: "node",
  },
});
