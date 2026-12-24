// Speech to text: Whisper (MIT, OpenAI; ONNX exports by onnx-community, 8-bit) with
// transformers.js (Apache-2.0) on onnxruntime-web, in a worker. Models and runtime come
// from this site (R2 and static files), never from Hugging Face or a CDN.
import { env, pipeline, Tensor, type AutomaticSpeechRecognitionPipeline } from "@huggingface/transformers";

declare const __MODELS__: string;
declare const __ASR_BASE__: string;
declare const __ASR_WASM__: string;

export interface AsrRequest {
  audio: Float32Array;
  repo: string;
  revision: string;
  /** Whisper language code ("fr"), or "" to detect it. */
  language: string;
}
export interface AsrChunk {
  start: number;
  end: number | null;
  text: string;
}
export type AsrMessage =
  | { kind: "download"; loaded: number; total: number }
  | { kind: "ready" }
  | { kind: "done"; chunks: AsrChunk[] }
  | { kind: "error"; error: string };

const post = (m: AsrMessage) => (self as unknown as Worker).postMessage(m);
const origin = self.location.origin;

env.allowLocalModels = false;
env.remoteHost = origin + __MODELS__;
env.useBrowserCache = false; // the site's service worker keeps the files
const onnx = env.backends.onnx as { wasm?: { wasmPaths?: unknown } };
if (onnx.wasm) onnx.wasm.wasmPaths = { mjs: `${origin}${__ASR_BASE__}ort-wasm-simd-threaded.mjs`, wasm: origin + __ASR_WASM__ };

let current: { key: string; asr: Promise<AutomaticSpeechRecognitionPipeline> } | null = null;

function load(repo: string, revision: string): Promise<AutomaticSpeechRecognitionPipeline> {
  const key = `${repo}@${revision}`;
  if (current?.key === key) return current.asr;
  // The revision is part of the path (the R2 keys), whatever transformers.js asks for.
  env.remotePathTemplate = `{model}/${revision}/`;
  const files = new Map<string, { loaded: number; total: number }>();
  const asr = pipeline("automatic-speech-recognition", repo, {
    revision,
    device: "wasm",
    dtype: { encoder_model: "q8", decoder_model_merged: "q8" },
    progress_callback: (p: { status: string; file?: string; loaded?: number; total?: number }) => {
      if (p.status !== "progress" || !p.file || !p.total) return;
      files.set(p.file, { loaded: p.loaded ?? 0, total: p.total });
      let loaded = 0;
      let total = 0;
      for (const f of files.values()) (loaded += f.loaded), (total += f.total);
      post({ kind: "download", loaded, total });
    },
  }) as Promise<AutomaticSpeechRecognitionPipeline>;
  current = { key, asr };
  asr.catch(() => (current = null));
  return asr;
}

/** The language spoken: Whisper's first step, on the first 30 seconds, scores each language. */
async function detectLanguage(asr: AutomaticSpeechRecognitionPipeline, audio: Float32Array): Promise<string> {
  const model = asr.model as unknown as { (inputs: object): Promise<{ logits: Tensor }>; config: { decoder_start_token_id: number }; generation_config: { lang_to_id?: Record<string, number> } };
  const { input_features } = (await (asr.processor as unknown as (a: Float32Array) => Promise<{ input_features: Tensor }>)(audio.subarray(0, 30 * 16000)));
  const { logits } = await model({ input_features, decoder_input_ids: new Tensor("int64", [BigInt(model.config.decoder_start_token_id)], [1, 1]) });
  const scores = logits.data as Float32Array;
  let best = "en";
  let top = -Infinity;
  for (const [token, id] of Object.entries(model.generation_config.lang_to_id ?? {})) if (scores[id] > top) (top = scores[id]), (best = token.slice(2, -2));
  return best;
}

self.onmessage = async (event: MessageEvent<AsrRequest>) => {
  const { audio, repo, revision, language } = event.data;
  try {
    const asr = await load(repo, revision);
    post({ kind: "ready" });
    const spoken = language || (await detectLanguage(asr, audio));
    const out = (await asr(audio, {
      chunk_length_s: 30,
      stride_length_s: 5,
      return_timestamps: true,
      task: "transcribe",
      language: spoken,
    })) as { text: string; chunks?: { timestamp: [number, number | null]; text: string }[] };
    const chunks = out.chunks?.length ? out.chunks.map((c) => ({ start: c.timestamp[0], end: c.timestamp[1], text: c.text })) : [{ start: 0, end: null, text: out.text }];
    post({ kind: "done", chunks });
  } catch (error) {
    post({ kind: "error", error: error instanceof Error ? error.message : String(error) });
  }
};
