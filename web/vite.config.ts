import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The app is served under haineaux.com/tools/convert/ (see cloudflare/wrangler.jsonc), so
// it is built with that base path into dist/tools/convert/. The shared spec is read from
// ../spec. Engine files over 25 MiB come from R2 in production and from node_modules here.
export default defineConfig({
  base: "/tools/convert/",
  resolve: {
    alias: { "@spec": fileURLToPath(new URL("../spec", import.meta.url)) },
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
    outDir: "dist/tools/convert",
    emptyOutDir: true,
    target: "es2022",
  },
  worker: { format: "es" },
  test: {
    environment: "node",
  },
});
