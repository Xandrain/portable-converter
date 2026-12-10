// Security headers of every page and file of haineaux.com/tools, written into dist/_headers
// by post-build.mjs and sent by `vite preview` (vite.config.ts), so the end-to-end checks
// (e2e/run.mjs) run under the same policy as production.
//
// Content-Security-Policy: everything comes from this site. No inline script, no third
// party, no form posting anywhere. WebAssembly needs 'wasm-unsafe-eval'. blob: URLs are
// the results shown and downloaded, and LibreOffice's engine unpacked in the page.
// A few engines compile JavaScript at run time (new Function): Pyodide (PDF to Word),
// LibreOffice's Emscripten build, ndarray in the background removal and, to be safe,
// Transformers.js (transcription). They run in Web Workers, and only those workers get
// 'unsafe-eval' (EVAL_PATHS): the pages themselves never do.
const POLICY = {
  "default-src": "'self'",
  "script-src": "'self' 'wasm-unsafe-eval' blob:",
  "style-src": "'self'",
  "img-src": "'self' blob: data:",
  "font-src": "'self'",
  "connect-src": "'self' blob: data:",
  "media-src": "'self' blob:",
  "worker-src": "'self' blob:",
  "manifest-src": "'self'",
  "object-src": "'none'",
  "base-uri": "'none'",
  "form-action": "'none'",
  "frame-ancestors": "'none'",
};
const serialize = (p) => Object.entries(p).map(([k, v]) => `${k} ${v}`).join("; ");
export const CSP = serialize(POLICY);
export const CSP_EVAL = serialize({ ...POLICY, "script-src": "'self' 'wasm-unsafe-eval' 'unsafe-eval' blob:" });

/** Sent with everything under /tools/. */
export const SECURITY_HEADERS = {
  // Needed by multithreaded WebAssembly (SharedArrayBuffer).
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Content-Security-Policy": CSP,
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), browsing-topics=()",
};

/**
 * Pages that may use the microphone, and only on this site (live captions): every other
 * page keeps microphone=().
 */
export const MIC_PATHS = ["/tools/accessibility/live-captions/*", "/tools/fr/accessibility/live-captions/*"];
export const PERMISSIONS_MIC = SECURITY_HEADERS["Permissions-Policy"].replace("microphone=()", "microphone=(self)");

/** Scripts that get CSP_EVAL instead. A worker's policy is the one sent with its own script. */
export const EVAL_PATHS = [
  "/tools/pyodide/*",
  "/tools/libreoffice/*",
  "/tools/assets/pdf2docx.worker-*",
  "/tools/assets/bgremove.worker-*",
  "/tools/assets/asr.worker-*",
  "/tools/assets/describe.worker-*",
];
