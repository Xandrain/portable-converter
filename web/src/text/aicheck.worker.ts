// "Written by an AI?": Qwen2.5-0.5B-Instruct (Apache-2.0, Alibaba Cloud; ONNX export by
// onnx-community, 8-bit) with Transformers.js on onnxruntime-web, in a worker. For each
// token of the text: how expected it was (shared/aicheck.mjs). Model and runtime come from
// this site (R2 and static files), never from Hugging Face or a CDN.
import { AutoModelForCausalLM, AutoTokenizer, env, Tensor, type PreTrainedModel, type PreTrainedTokenizer } from "@huggingface/transformers";
import { AICHECK_MODEL, AICHECK_WEIGHT_PARTS, passes, tokenStats, type TokenStats } from "../../shared/aicheck.mjs";

declare const __MODELS__: string;
declare const __ASR_BASE__: string;
declare const __ASR_WASM__: string;

export interface CheckRequest {
  id: number;
  text: string;
  maxTokens: number;
}
export type CheckMessage =
  | { kind: "download"; loaded: number; total: number }
  | { kind: "progress"; id: number; done: number; total: number }
  | { kind: "done"; id: number; pieces: string[]; stats: TokenStats[]; cut: boolean }
  | { kind: "error"; id: number; error: string };

const post = (m: CheckMessage) => (self as unknown as Worker).postMessage(m);
const origin = self.location.origin;

env.allowLocalModels = false;
env.remoteHost = origin + __MODELS__;
env.remotePathTemplate = `{model}/${AICHECK_MODEL.revision}/`;
env.useBrowserCache = false; // the site's service worker keeps the files
const onnx = env.backends.onnx as { wasm?: { wasmPaths?: unknown } };
if (onnx.wasm) onnx.wasm.wasmPaths = { mjs: `${origin}${__ASR_BASE__}ort-wasm-simd-threaded.asyncify.mjs`, wasm: origin + __ASR_WASM__ };

let loaded: Promise<{ model: PreTrainedModel; tokenizer: PreTrainedTokenizer }> | null = null;

function load() {
  if (loaded) return loaded;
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
    AutoModelForCausalLM.from_pretrained(AICHECK_MODEL.repo, {
      revision: AICHECK_MODEL.revision,
      device: "wasm",
      dtype: "q8",
      use_external_data_format: AICHECK_WEIGHT_PARTS,
      progress_callback,
    }),
    AutoTokenizer.from_pretrained(AICHECK_MODEL.repo, { revision: AICHECK_MODEL.revision }),
  ]).then(([model, tokenizer]) => ({ model, tokenizer }));
  loaded.catch(() => (loaded = null));
  return loaded;
}

/**
 * The text of each token, so that the page can colour the text token by token. A token
 * that ends inside a character (bytes of an accented letter split between two tokens)
 * is joined to the next one: the page then colours them together.
 */
function piecesOf(tokenizer: PreTrainedTokenizer, ids: number[]): string[] {
  const pieces: string[] = [];
  let start = 0;
  for (let i = 0; i < ids.length; i++) {
    const text = tokenizer.decode(ids.slice(start, i + 1), { skip_special_tokens: false, clean_up_tokenization_spaces: false });
    if (text.endsWith("�") && i + 1 < ids.length) {
      pieces.push("");
      continue;
    }
    pieces.push(text);
    start = i + 1;
  }
  return pieces;
}

self.onmessage = async (event: MessageEvent<CheckRequest>) => {
  const { id, text, maxTokens } = event.data;
  try {
    const { model, tokenizer } = await load();
    const all = tokenizer.encode(text) as number[];
    const ids = all.slice(0, maxTokens);
    const runs = passes(ids.length);
    const stats: TokenStats[] = [];
    for (const [i, p] of runs.entries()) {
      post({ kind: "progress", id, done: i, total: runs.length });
      const slice = ids.slice(p.start, p.end);
      const input_ids = new Tensor("int64", BigInt64Array.from(slice.map(BigInt)), [1, slice.length]);
      const attention_mask = new Tensor("int64", new BigInt64Array(slice.length).fill(1n), [1, slice.length]);
      const { logits } = (await model({ input_ids, attention_mask })) as { logits: Tensor };
      stats.push(...tokenStats(logits.data as Float32Array, logits.dims.at(-1)!, slice, p.from));
      (logits as { dispose?: () => void }).dispose?.();
    }
    post({ kind: "done", id, pieces: piecesOf(tokenizer, ids), stats, cut: all.length > ids.length });
  } catch (error) {
    post({ kind: "error", id, error: error instanceof Error ? error.message : String(error) });
  }
};
