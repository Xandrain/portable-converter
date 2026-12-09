// Engine files bigger than the 25 MiB Cloudflare static asset limit. CI uploads them to
// the R2 bucket (cloudflare/upload-engines.mjs) and the Worker serves them under
// /tools/engines/<key>; in development Vite serves them from node_modules.
import { readFileSync } from "node:fs";

const version = (pkg) =>
  JSON.parse(readFileSync(new URL(`../node_modules/${pkg}/package.json`, import.meta.url), "utf8")).version;

export const ENGINES_PATH = "/tools/engines/";

/** key (versioned, so cached forever) -> local file, served type */
export function largeFiles() {
  const ffmpeg = version("@ffmpeg/core");
  const pandoc = version("pandoc-wasm");
  const office = version("@bentopdf/libreoffice-wasm");
  return [
    {
      id: "ffmpegWasm",
      key: `ffmpeg-core/${ffmpeg}/ffmpeg-core.wasm`,
      file: new URL("../node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.wasm", import.meta.url),
      type: "application/wasm",
    },
    {
      id: "pandocWasm",
      key: `pandoc-wasm/${pandoc}/pandoc.wasm`,
      file: new URL("../node_modules/pandoc-wasm/src/pandoc.wasm", import.meta.url),
      type: "application/wasm",
    },
    // LibreOffice, gzipped (49 and 29 MB, 147 and 100 MB unpacked): the page unpacks them.
    ...["wasm", "data"].map((kind) => ({
      id: kind === "wasm" ? "officeWasm" : "officeData",
      key: `libreoffice-wasm/${office}/soffice.${kind}.gz`,
      file: new URL(`../node_modules/@bentopdf/libreoffice-wasm/assets/soffice.${kind}.gz`, import.meta.url),
      type: "application/octet-stream",
    })),
  ];
}
