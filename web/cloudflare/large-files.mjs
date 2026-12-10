// Engine files bigger than the 25 MiB Cloudflare static asset limit. CI uploads them to
// the R2 bucket (cloudflare/upload-engines.mjs) and the Worker serves them under
// /tools/engines/<key>; in development Vite serves them from node_modules.
import { readFileSync } from "node:fs";
import { WHISPER } from "../shared/whisper.mjs";
import { VOICES, voiceFile } from "../shared/piper.mjs";

export { WHISPER };

const version = (pkg) =>
  JSON.parse(readFileSync(new URL(`../node_modules/${pkg}/package.json`, import.meta.url), "utf8")).version;

export const ENGINES_PATH = "/tools/engines/";

/** Files of each Whisper model (8-bit), fetched from Hugging Face by CI: not on npm. */
const WHISPER_FILES = [
  "config.json",
  "generation_config.json",
  "preprocessor_config.json",
  "tokenizer.json",
  "tokenizer_config.json",
  "onnx/encoder_model_quantized.onnx",
  "onnx/decoder_model_merged_quantized.onnx",
];

/** Image descriptions: Florence-2 base, fine-tuned (MIT, Microsoft; ONNX by onnx-community). */
export const FLORENCE = { repo: "onnx-community/Florence-2-base-ft", revision: "e88a44eaf3791a35eae0c5a47b3dbcd36e67eb6f" };
const FLORENCE_FILES = [
  "config.json",
  "generation_config.json",
  "preprocessor_config.json",
  "tokenizer.json",
  "tokenizer_config.json",
  "onnx/embed_tokens_quantized.onnx",
  "onnx/vision_encoder_quantized.onnx",
  "onnx/encoder_model_quantized.onnx",
  "onnx/decoder_model_merged_quantized.onnx",
];

/**
 * key (versioned, so cached forever) -> local file (or `url` to download it from, for
 * files that are not in an npm package), served type
 */
export function largeFiles() {
  const ffmpeg = version("@ffmpeg/core");
  const pandoc = version("pandoc-wasm");
  const office = version("@bentopdf/libreoffice-wasm");
  const ort = "@huggingface/transformers/node_modules/onnxruntime-web";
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
    // onnxruntime-web of transformers.js (27 MB).
    {
      id: "asrWasm",
      key: `onnxruntime-web/${version(ort)}/ort-wasm-simd-threaded.asyncify.wasm`,
      file: new URL(`../node_modules/${ort}/dist/ort-wasm-simd-threaded.asyncify.wasm`, import.meta.url),
      type: "application/wasm",
    },
    ...Object.values(WHISPER).flatMap(({ repo, revision }) =>
      WHISPER_FILES.map((path) => ({
        id: `${repo}/${path}`,
        key: `models/${repo}/${revision}/${path}`,
        url: `https://huggingface.co/${repo}/resolve/${revision}/${path}`,
        type: path.endsWith(".json") ? "application/json" : "application/octet-stream",
      })),
    ),
    // Piper voices (read aloud).
    ...VOICES.flatMap((voice) =>
      [".onnx", ".onnx.json"].map((ext) => ({
        id: `piper/${voice.id}${ext}`,
        ...voiceFile(voice, ext),
        type: ext === ".onnx" ? "application/octet-stream" : "application/json",
      })),
    ),
    // Florence-2 (image descriptions), 8-bit.
    ...FLORENCE_FILES.map((path) => ({
      id: `${FLORENCE.repo}/${path}`,
      key: `models/${FLORENCE.repo}/${FLORENCE.revision}/${path}`,
      url: `https://huggingface.co/${FLORENCE.repo}/resolve/${FLORENCE.revision}/${path}`,
      type: path.endsWith(".json") || path.endsWith(".txt") ? "application/json" : "application/octet-stream",
    })),
  ];
}
