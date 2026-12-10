// Image descriptions: Florence-2 base (MIT, Microsoft; ONNX export by onnx-community,
// 8-bit) with Transformers.js (Apache-2.0) on onnxruntime-web, in a worker. Model and
// runtime come from this site (R2 and static files), never from Hugging Face or a CDN.
import { AutoProcessor, env, Florence2ForConditionalGeneration, RawImage, type Florence2Processor, type PreTrainedModel } from "@huggingface/transformers";

declare const __MODELS__: string;
declare const __ASR_BASE__: string;
declare const __ASR_WASM__: string;

export interface DescribeRequest {
  id: number;
  image: Blob;
  repo: string;
  revision: string;
  /** "<CAPTION>", "<DETAILED_CAPTION>" or "<MORE_DETAILED_CAPTION>". */
  task: string;
  /** Also read the text written in the image. */
  ocr: boolean;
}
export type DescribeMessage =
  | { kind: "download"; loaded: number; total: number }
  | { kind: "ready" }
  | { kind: "done"; id: number; description: string; text: string }
  | { kind: "error"; id: number; error: string };

const post = (m: DescribeMessage) => (self as unknown as Worker).postMessage(m);
const origin = self.location.origin;

env.allowLocalModels = false;
env.remoteHost = origin + __MODELS__;
env.useBrowserCache = false; // the site's service worker keeps the files
const onnx = env.backends.onnx as { wasm?: { wasmPaths?: unknown } };
if (onnx.wasm) onnx.wasm.wasmPaths = { mjs: `${origin}${__ASR_BASE__}ort-wasm-simd-threaded.asyncify.mjs`, wasm: origin + __ASR_WASM__ };

let loaded: Promise<{ model: PreTrainedModel; processor: Florence2Processor }> | null = null;

function load(repo: string, revision: string) {
  if (loaded) return loaded;
  env.remotePathTemplate = `{model}/${revision}/`;
  const files = new Map<string, { loaded: number; total: number }>();
  const progress_callback = (p: { status: string; file?: string; loaded?: number; total?: number }) => {
    if (p.status !== "progress" || !p.file || !p.total) return;
    files.set(p.file, { loaded: p.loaded ?? 0, total: p.total });
    let sum = 0;
    let total = 0;
    for (const f of files.values()) (sum += f.loaded), (total += f.total);
    post({ kind: "download", loaded: sum, total });
  };
  loaded = Promise.all([
    Florence2ForConditionalGeneration.from_pretrained(repo, {
      revision,
      device: "wasm",
      dtype: { embed_tokens: "q8", vision_encoder: "q8", encoder_model: "q8", decoder_model_merged: "q8" },
      progress_callback,
    }),
    AutoProcessor.from_pretrained(repo, { revision }) as Promise<Florence2Processor>,
  ]).then(([model, processor]) => ({ model, processor }));
  loaded.catch(() => (loaded = null));
  return loaded;
}

async function run(processor: Florence2Processor, model: PreTrainedModel, image: RawImage, task: string): Promise<string> {
  const inputs = await processor(image, task);
  const ids = (await model.generate({ ...inputs, max_new_tokens: task === "<OCR>" ? 256 : 128 })) as unknown;
  const text = processor.batch_decode(ids as never, { skip_special_tokens: false })[0];
  const result = processor.post_process_generation(text, task, image.size) as Record<string, string>;
  return String(result[task] ?? "").trim();
}

self.onmessage = async (event: MessageEvent<DescribeRequest>) => {
  const { id, image, repo, revision, task, ocr } = event.data;
  try {
    const { model, processor } = await load(repo, revision);
    post({ kind: "ready" });
    const raw = await RawImage.fromBlob(image);
    const description = await run(processor, model, raw, task);
    const text = ocr ? await run(processor, model, raw, "<OCR>") : "";
    post({ kind: "done", id, description, text });
  } catch (error) {
    post({ kind: "error", id, error: error instanceof Error ? error.message : String(error) });
  }
};
