// Speech to text: the models of shared/whisper.mjs (8-bit) with transformers.js (Apache-2.0)
// on onnxruntime-web, in a worker. Models and runtime come from this site (R2 and static
// files), never from Hugging Face or a CDN.
import { env, LogitsProcessor, LogitsProcessorList, pipeline, softmax, Tensor, type AutomaticSpeechRecognitionPipeline } from "@huggingface/transformers";
import { WHISPER } from "../../shared/whisper.mjs";
import type { Look } from "./speech";
import { reason } from "../download";

declare const __MODELS__: string;
declare const __ASR_BASE__: string;
declare const __ASR_WASM__: string;

export interface AsrRequest {
  /** 30 seconds at most, at 16 kHz. */
  audio: Float32Array;
  repo: string;
  revision: string;
  /** Whisper language code ("fr") of the words to write, or "" for a first look only. */
  language: string;
}
export interface AsrChunk {
  start: number;
  end: number | null;
  text: string;
}
export interface Words {
  chunks: AsrChunk[];
  /** How likely Whisper finds them: the mean log-probability of what it wrote. */
  likelihood: number;
}
export type AsrMessage =
  | { kind: "download"; loaded: number; total: number }
  | { kind: "ready" }
  | { kind: "look"; look: Look }
  | { kind: "done"; words: Words }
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

/** Whisper's first step scores "nobody speaks" and each language. */
async function look(asr: AutomaticSpeechRecognitionPipeline, audio: Float32Array, repo: string): Promise<Look> {
  const model = asr.model as unknown as {
    (inputs: object): Promise<{ logits: Tensor }>;
    config: { decoder_start_token_id: number };
    generation_config: { lang_to_id: Record<string, number>; no_timestamps_token_id: number };
  };
  const { input_features } = await (asr.processor as unknown as (a: Float32Array) => Promise<{ input_features: Tensor }>)(audio);
  const { logits } = await model({ input_features, decoder_input_ids: new Tensor("int64", [BigInt(model.config.decoder_start_token_id)], [1, 1]) });
  const likelihoods = softmax(logits.data as Float32Array);
  const { lang_to_id, no_timestamps_token_id } = model.generation_config;
  const languages = Object.entries(lang_to_id).map(([token, id]): [string, number] => [token.slice(2, -2), likelihoods[id]]);
  let nobody = likelihoods[no_timestamps_token_id - 1]; // <|nospeech|> comes just before
  // The Luxembourgish model did not learn this step: when someone speaks it goes straight
  // to the words, and only over silence or noise does it still answer with a language.
  if (repo === WHISPER.lb.repo) for (const [, likelihood] of languages) nobody += likelihood;
  return { nobody, languages };
}

/** Follows the words while they are written, to know how likely they are. */
class Likelihood extends LogitsProcessor {
  private next?: Float32Array;
  private sum = 0;
  private count = 0;
  override _call(written: bigint[][], logits: Tensor) {
    if (this.next) {
      this.sum += Math.log(Math.max(this.next[Number(written[0].at(-1))], 1e-9));
      this.count++;
    }
    this.next = softmax(logits.data as Float32Array);
    return logits;
  }
  get mean(): number {
    return this.count ? this.sum / this.count : -Infinity;
  }
}

self.onmessage = async (event: MessageEvent<AsrRequest>) => {
  const { audio, repo, revision, language } = event.data;
  try {
    const asr = await load(repo, revision);
    post({ kind: "ready" });
    if (!language) return post({ kind: "look", look: await look(asr, audio, repo) });
    const likelihood = new Likelihood();
    const logits_processor = new LogitsProcessorList();
    logits_processor.push(likelihood);
    const out = (await asr(audio, { return_timestamps: true, task: "transcribe", language, logits_processor } as object)) as { text: string; chunks?: { timestamp: [number, number | null]; text: string }[] };
    const chunks = out.chunks?.length ? out.chunks.map((c) => ({ start: c.timestamp[0], end: c.timestamp[1], text: c.text })) : [{ start: 0, end: null, text: out.text }];
    post({ kind: "done", words: { chunks, likelihood: likelihood.mean } });
  } catch (error) {
    post({ kind: "error", error: await reason(error) });
  }
};
