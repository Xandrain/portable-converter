import { fileURLToPath } from "node:url";
import { createReadStream, readdirSync, existsSync, readFileSync, statSync } from "node:fs";
import { expandPartials } from "./shared/partials.mjs";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { ENGINES_PATH, largeFiles } from "./cloudflare/large-files.mjs";
import { CSP_EVAL, EVAL_PATHS, SECURITY_HEADERS } from "./cloudflare/security-headers.mjs";
import { buildIndex } from "./shared/sheetmusic.mjs";
import { createHash } from "node:crypto";

const LARGE = largeFiles();
const url = (id: string) => ENGINES_PATH + LARGE.find((f) => f.id === id)!.key;

/**
 * Serve the R2 engine files in `vite dev` and `vite preview`: from node_modules, or, for the
 * models that are not on npm, from the folder MODELS, laid out like R2 (models/<repo>/<revision>/...).
 */
function localEngines(): Plugin {
  // Returns nothing: a returned function would run as a post-middleware hook.
  const serve = (server: { middlewares: { use: (fn: (req: any, res: any, next: () => void) => void) => void } }): void => {
    server.middlewares.use((req, res, next) => {
      const entry = LARGE.find((f) => req.url === ENGINES_PATH + f.key);
      const file = entry?.file ? fileURLToPath(entry.file) : entry && process.env.MODELS && `${process.env.MODELS}/${entry.key}`;
      if (!entry) return next();
      if (!file || !existsSync(file)) return void res.writeHead(404).end();
      res.setHeader("Content-Type", entry.type);
      res.setHeader("Content-Length", statSync(file).size);
      res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
      createReadStream(file).pipe(res);
    });
  };
  return { name: "local-engines", configureServer: serve, configurePreviewServer: serve };
}

/**
 * `vite preview` sends the production security headers (cloudflare/security-headers.mjs),
 * so that the end-to-end checks see the same Content-Security-Policy. Not in `vite dev`,
 * whose hot reload needs inline scripts.
 */
function securityHeaders(): Plugin {
  const pattern = (p: string) => new RegExp("^" + p.replace(/[.]/g, "\\.").replace(/\*/g, ".*") + "$");
  const loose = EVAL_PATHS.map(pattern);
  return {
    name: "security-headers",
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? "").split("?")[0];
        for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);
        if (loose.some((r) => r.test(path))) res.setHeader("Content-Security-Policy", CSP_EVAL);
        next();
      });
    },
  };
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

/**
 * Piper's phonemizer (espeak-ng compiled to WebAssembly, @diffusionstudio/piper-wasm) is
 * an Emscripten script that defines createPiperPhonemize. "piper-phonemize" is the same
 * script as an ES module; its .wasm and .data are served from PIPER_BASE.
 */
function piperGlue(): Plugin {
  const ID = "\0piper-phonemize";
  return {
    name: "piper-glue",
    resolveId: (id) => (id === "piper-phonemize" ? ID : null),
    load(id) {
      if (id !== ID) return null;
      const file = fileURLToPath(new URL("node_modules/@diffusionstudio/piper-wasm/build/piper_phonemize.js", import.meta.url));
      const code = readFileSync(file, "utf8");
      if (!code.trimStart().startsWith("var createPiperPhonemize")) throw new Error("piper_phonemize.js changed: update piperGlue() in vite.config.ts");
      // Its Node.js branch reads files with require("fs"): never taken in a browser.
      return `${code.replace(/require\("fs"\)/g, "null").replace(/require\("path"\)/g, "null")}\nexport default createPiperPhonemize;\n`;
    },
  };
}

/**
 * Engines loaded by URL at run time rather than imported: tesseract.js (its worker
 * script, its WebAssembly cores, the language data) and Pyodide with the PDF-to-Word
 * wheels. They are copied from node_modules into /tools/<name>/<version>/ at build time
 * and served from there by vite dev and preview. No file is over the 25 MiB limit of
 * Cloudflare static assets.
 */
export const OCR_LANGUAGES = ["eng", "fra", "deu", "spa", "ita", "por", "nld", "ltz"];
const nm = (p: string) => fileURLToPath(new URL(`node_modules/${p}`, import.meta.url));
const version = (pkg: string) => JSON.parse(readFileSync(nm(`${pkg}/package.json`), "utf8")).version as string;
export const OCR_BASE = `ocr/${version("tesseract.js-core")}/`;
export const PYODIDE_BASE = `pyodide/${version("@bentopdf/pymupdf-wasm")}/`;
export const OFFICE_BASE = `libreoffice/${version("@bentopdf/libreoffice-wasm")}/`;
/** Our own script, next to those of the package. A change of it is a new address: the service worker keeps files for good. */
const OFFICE_START = fileURLToPath(new URL("src/engines/office.start.js", import.meta.url));
const officeStart = `${OFFICE_BASE}start-${createHash("sha256").update(readFileSync(OFFICE_START)).digest("hex").slice(0, 10)}.js`;
export const BGREMOVAL_BASE = `bgremoval/${version("@imgly/background-removal")}/`;
export const TRANSFORMERS_ORT = "@huggingface/transformers/node_modules/onnxruntime-web";
export const ASR_BASE = `asr/${version(TRANSFORMERS_ORT)}/`;
export const BASIC_PITCH_BASE = `basic-pitch/${version("@spotify/basic-pitch")}/`;
export const PIPER_BASE = `piper/${version("@diffusionstudio/piper-wasm")}/`;
export const PDFJS_BASE = `pdfjs/${version("pdfjs-dist")}/`;
/** What pdf.js fetches beside its worker (src/pdfjs.ts): decoders, character tables, fonts. */
function pdfjs(): Served[] {
  return ["wasm", "cmaps", "standard_fonts"].flatMap((dir) =>
    readdirSync(nm(`pdfjs-dist/${dir}`))
      .filter((f) => !/^(LICENSE|quickjs)/.test(f))
      .map((f) => ({ url: `${PDFJS_BASE}${dir}/${f}`, file: nm(`pdfjs-dist/${dir}/${f}`), type: f.endsWith(".wasm") ? "application/wasm" : f.endsWith(".js") ? "text/javascript" : "application/octet-stream" })),
  );
}
/**
 * resources.json read by @imgly/background-removal: the ISNet models of
 * @imgly/background-removal-data (in 4 MB chunks, as published) and onnxruntime-web.
 */
function bgRemoval(): Served[] {
  const data = JSON.parse(readFileSync(nm("@imgly/background-removal-data/dist/resources.json"), "utf8"));
  const resources: Record<string, unknown> = {};
  const served: Served[] = [];
  const bin = "application/octet-stream";
  for (const [key, from] of [["/models/isnet_quint8", "/models/small"], ["/models/isnet_fp16", "/models/medium"]]) {
    const entry = data[from];
    resources[key] = { ...entry, chunks: entry.chunks.map((c: { hash: string; offsets: number[] }) => ({ name: c.hash, offsets: c.offsets })) };
    for (const c of entry.chunks) served.push({ url: BGREMOVAL_BASE + c.hash, file: nm(`@imgly/background-removal-data/dist/${c.hash}`), type: bin });
  }
  for (const f of ["ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.jsep.wasm", "ort-wasm-simd-threaded.jsep.mjs"]) {
    const file = nm(`onnxruntime-web/dist/${f}`);
    const size = readFileSync(file).length;
    const mime = f.endsWith(".wasm") ? "application/wasm" : "text/javascript";
    resources[`/onnxruntime-web/${f}`] = { chunks: [{ name: `ort/${f}`, offsets: [0, size] }], size, mime };
    served.push({ url: `${BGREMOVAL_BASE}ort/${f}`, file, type: mime });
  }
  served.push({ url: BGREMOVAL_BASE + "resources.json", source: JSON.stringify(resources), type: "application/json" });
  return served;
}
export const PYODIDE_WHEELS = readdirSync(nm("@bentopdf/pymupdf-wasm/assets")).filter((f) => f.endsWith(".whl") && !f.startsWith("pymupdf4llm"));
interface Served { url: string; file?: string; source?: string; type: string }
function servedFiles(): Served[] {
  const js = "text/javascript";
  const bin = "application/octet-stream";
  const pyodideAssets = nm("@bentopdf/pymupdf-wasm/assets");
  return [
    { url: OCR_BASE + "worker.min.js", file: nm("tesseract.js/dist/worker.min.js"), type: js },
    ...["lstm", "simd-lstm", "relaxedsimd-lstm"].map((v) => ({ url: `${OCR_BASE}core/tesseract-core-${v}.wasm.js`, file: nm(`tesseract.js-core/tesseract-core-${v}.wasm.js`), type: js })),
    ...OCR_LANGUAGES.map((l) => ({ url: `${OCR_BASE}lang/${l}.traineddata.gz`, file: nm(`@tesseract.js-data/${l}/4.0.0_best_int/${l}.traineddata.gz`), type: bin })),
    ...["soffice.js", "soffice.worker.js", "browser.worker.global.js"].map((f) => ({ url: OFFICE_BASE + f, file: nm(`@bentopdf/libreoffice-wasm/assets/${f}`), type: js })),
    { url: officeStart, file: OFFICE_START, type: js },
    ...bgRemoval(),
    ...pdfjs(),
    ...["model.json", "group1-shard1of1.bin"].map((f) => ({ url: BASIC_PITCH_BASE + f, file: nm(`@spotify/basic-pitch/model/${f}`), type: f.endsWith(".json") ? "application/json" : bin })),
    ...["piper_phonemize.wasm", "piper_phonemize.data"].map((f) => ({ url: PIPER_BASE + f, file: nm(`@diffusionstudio/piper-wasm/build/${f}`), type: f.endsWith(".wasm") ? "application/wasm" : bin })),
    { url: ASR_BASE + "ort-wasm-simd-threaded.mjs", file: nm(`${TRANSFORMERS_ORT}/dist/ort-wasm-simd-threaded.mjs`), type: js },
    ...readdirSync(pyodideAssets)
      .filter((f) => !f.startsWith("pymupdf4llm"))
      .map((f) => ({
        url: PYODIDE_BASE + f,
        file: `${pyodideAssets}/${f}`,
        type: f.endsWith(".js") ? js : f.endsWith(".wasm") ? "application/wasm" : f.endsWith(".json") ? "application/json" : bin,
      })),
  ];
}
function servedAssets(): Plugin {
  const files = servedFiles();
  const serve = (server: { middlewares: { use: (fn: (req: any, res: any, next: () => void) => void) => void } }): void => {
    server.middlewares.use((req, res, next) => {
      const f = files.find((x) => req.url === `/tools/${x.url}`);
      if (!f) return next();
      res.setHeader("Content-Type", f.type);
      // As in production (cloudflare/_headers): a classic worker script needs them.
      res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
      res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
      if (f.source !== undefined) res.end(f.source);
      else createReadStream(f.file!).pipe(res);
    });
  };
  return {
    name: "served-assets",
    configureServer: serve,
    configurePreviewServer: serve,
    generateBundle() {
      for (const f of files) this.emitFile({ type: "asset", fileName: f.url, source: f.source ?? readFileSync(f.file!) });
    },
  };
}

/**
 * onnxruntime-web references its .wasm files, so Vite copies them, but both users load
 * their own (wasmPaths): transformers.js from R2 (too big for static assets), the
 * background removal from BGREMOVAL_BASE. Drop the unused copies.
 */
function dropOrtWasm(): Plugin {
  return {
    name: "drop-ort-wasm",
    generateBundle(_options, bundle) {
      for (const name of Object.keys(bundle)) if (/^assets\/ort-wasm-[^/]*\.wasm$/.test(name)) delete bundle[name];
    },
  };
}

/**
 * The sheet music index (shared/sheetmusic.mjs), built from the catalogues of
 * data/sheet-music/ into one versioned file: assets/sheet-music-<hash>.json. The page
 * imports its address from "virtual:sheet-music-index". Built only when imported.
 */
function sheetMusicIndex(): Plugin {
  const ID = "virtual:sheet-music-index";
  let file: { url: string; json: string } | undefined;
  const index = () => {
    if (file) return file;
    const dir = fileURLToPath(new URL("data/sheet-music/", import.meta.url));
    const read = (name: string) => (existsSync(dir + name) ? readFileSync(dir + name, "utf8") : "");
    const json = JSON.stringify(buildIndex({ imslp: read("imslp.tsv"), mutopia: read("mutopia.tsv"), openscore: read("openscore.tsv"), openscoreFiles: read("openscore-files.tsv"), openscoreBlob: read("openscore-blob.txt") }, read("updated.txt").trim()));
    const hash = createHash("sha256").update(json).digest("hex").slice(0, 10);
    return (file = { url: `assets/sheet-music-${hash}.json`, json });
  };
  const serve = (server: { middlewares: { use: (fn: (req: any, res: any, next: () => void) => void) => void } }): void => {
    server.middlewares.use((req, res, next) => {
      if (!file || req.url !== `/tools/${file.url}`) return next();
      res.setHeader("Content-Type", "application/json");
      res.end(file.json);
    });
  };
  return {
    name: "sheet-music-index",
    resolveId: (id) => (id === ID ? "\0" + ID : undefined),
    load(id) {
      if (id !== "\0" + ID) return undefined;
      return `export default ${JSON.stringify(`/tools/${index().url}`)};`;
    },
    configureServer: serve,
    configurePreviewServer: serve,
    generateBundle() {
      if (file) this.emitFile({ type: "asset", fileName: file.url, source: file.json });
    },
  };
}

/** Pages of the single-purpose tools: <group>/<tool>/index.html. */
function toolPages(): Record<string, string> {
  const pages: Record<string, string> = {};
  for (const group of ["images", "pdf", "text", "media", "music", "accessibility"]) {
    const dir = fileURLToPath(new URL(group, import.meta.url));
    if (!existsSync(dir)) continue;
    if (existsSync(`${dir}/index.html`)) pages[group] = `${dir}/index.html`;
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
  plugins: [securityHeaders(), localEngines(), partials(), vtracerGlue(), piperGlue(), servedAssets(), dropOrtWasm(), sheetMusicIndex()],
  define: { __OCR_BASE__: JSON.stringify(`/tools/${OCR_BASE}`), __PYODIDE_BASE__: JSON.stringify(`/tools/${PYODIDE_BASE}`), __PYODIDE_WHEELS__: JSON.stringify(PYODIDE_WHEELS), __FFMPEG_WASM__: JSON.stringify(url("ffmpegWasm")), __PANDOC_WASM__: JSON.stringify(url("pandocWasm")), __OFFICE_BASE__: JSON.stringify(`/tools/${OFFICE_BASE}`), __OFFICE_START__: JSON.stringify(`/tools/${officeStart}`), __OFFICE_WASM__: JSON.stringify(url("officeWasm")), __OFFICE_DATA__: JSON.stringify(url("officeData")), __BGREMOVAL_BASE__: JSON.stringify(`/tools/${BGREMOVAL_BASE}`), __ASR_BASE__: JSON.stringify(`/tools/${ASR_BASE}`), __ASR_WASM__: JSON.stringify(url("asrWasm")), __MODELS__: JSON.stringify(ENGINES_PATH + "models/"), __BASIC_PITCH_MODEL__: JSON.stringify(`/tools/${BASIC_PITCH_BASE}model.json`), __PIPER_BASE__: JSON.stringify(`/tools/${PIPER_BASE}`), __PDFJS_BASE__: JSON.stringify(`/tools/${PDFJS_BASE}`), __ENGINES__: JSON.stringify(ENGINES_PATH) },
  optimizeDeps: { exclude: ["@ffmpeg/ffmpeg", "@ffmpeg/util"] },
  resolve: {
    alias: {
      "@spec": fileURLToPath(new URL("../spec", import.meta.url)),
      // The wasm-agnostic part of pandoc-wasm (not exported by the package): we fetch
      // pandoc.wasm ourselves, from R2.
      "pandoc-wasm/core": fileURLToPath(new URL("node_modules/pandoc-wasm/src/core.js", import.meta.url)),
      // Only the parts of TensorFlow.js that Basic Pitch runs (src/music/tf.ts).
      "@tensorflow/tfjs": fileURLToPath(new URL("src/music/tf.ts", import.meta.url)),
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
  worker: { format: "es", plugins: () => [vtracerGlue(), piperGlue(), dropOrtWasm()] },
  test: {
    environment: "node",
    testTimeout: 20_000, // the machines of GitHub are slower than a desk
  },
});
