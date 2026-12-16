// "Written by an AI?" (/tools/text/ai-check/): the model, the scoring and the thresholds,
// shared by the page's worker and the calibration script (scripts/aicheck-calibrate.mjs).
//
// The score is Fast-DetectGPT's analytic criterion (Bao et al., ICLR 2024, MIT) with one
// model as both the sampling and the scoring model: for each token, how much more likely
// the actual token is than a token drawn from the model itself, in standard deviations,
// summed over a passage. Human writing makes surprising choices (low or negative scores);
// generated text follows the model's own expectations (high scores).

/** Qwen2.5-0.5B-Instruct (Apache-2.0, Alibaba Cloud; ONNX export by onnx-community), 8-bit. */
export const AICHECK_MODEL = { repo: "onnx-community/Qwen2.5-0.5B-Instruct", revision: "22942cb7d7ba4cc81bb4673549ca4d4614469b5e" };

/**
 * Files of the model on R2. The 8-bit weights (512 MB) are over the 300 MiB that Wrangler
 * uploads at once: CI splits them (cloudflare/split-onnx.py) into the graph and
 * AICHECK_WEIGHT_PARTS weight files, which Transformers.js joins again.
 */
export const AICHECK_FILES = ["config.json", "generation_config.json", "tokenizer.json", "tokenizer_config.json"];
export const AICHECK_ONNX = "onnx/model_quantized.onnx";
export const AICHECK_WEIGHT_PARTS = 2;
/** Download size, for the page: the 8-bit model and the tokenizer. */
export const AICHECK_BYTES = 520_000_000;

/** Tokens scored per model pass, and tokens of context carried over from the previous pass. */
export const CHUNK = 128;
export const OVERLAP = 32;

/**
 * Passage scores at or above `ai` read "typical of AI", below `human` "rather human",
 * between them "can't tell". Set from the calibration (scripts/aicheck-calibrate.mjs).
 */
export const THRESHOLDS = { human: 1.0, ai: 2.5 };

/** Fewer tokens than this: no verdict (too short to say anything). */
export const MIN_TOKENS = 40;

/**
 * Statistics of each predicted token of a pass. `logits` is the model output for the
 * `ids` of the pass (row i predicts ids[i + 1]); rows before `from` are context only.
 * Returns, for every token from `from + 1` on: log-probability, expected log-probability
 * and its variance under the model, and the token's rank (0 = the most expected).
 */
export function tokenStats(logits, vocab, ids, from) {
  const out = [];
  for (let i = Math.max(0, from); i < ids.length - 1; i++) {
    const row = logits.subarray(i * vocab, (i + 1) * vocab);
    let max = -Infinity;
    for (let v = 0; v < vocab; v++) if (row[v] > max) max = row[v];
    let sum = 0;
    for (let v = 0; v < vocab; v++) sum += Math.exp(row[v] - max);
    const logZ = max + Math.log(sum);
    let mu = 0;
    let m2 = 0;
    for (let v = 0; v < vocab; v++) {
      const lp = row[v] - logZ;
      const p = Math.exp(lp);
      mu += p * lp;
      m2 += p * lp * lp;
    }
    const target = row[ids[i + 1]];
    let rank = 0;
    for (let v = 0; v < vocab; v++) if (row[v] > target) rank++;
    out.push({ lp: target - logZ, mu, variance: Math.max(m2 - mu * mu, 1e-6), rank });
  }
  return out;
}

/** Fast-DetectGPT criterion of a run of token statistics. */
export function score(stats) {
  let d = 0;
  let v = 0;
  for (const s of stats) (d += s.lp - s.mu), (v += s.variance);
  return v > 0 ? d / Math.sqrt(v) : 0;
}

/**
 * The same criterion normalised by length, comparable between a short passage and a whole
 * text: the mean per-token z, times the square root of a reference length of 100 tokens.
 */
export function passageScore(stats) {
  if (!stats.length) return 0;
  return score(stats) * Math.sqrt(100 / stats.length);
}

/** "human", "unsure" or "ai" for a passage or text score. */
export function level(value, tokens) {
  if (tokens < MIN_TOKENS) return "short";
  if (value >= THRESHOLDS.ai) return "ai";
  if (value < THRESHOLDS.human) return "human";
  return "unsure";
}

/** Predictability band of a token for the word-by-word view (GLTR's ranks). */
export function band(rank) {
  return rank < 1 ? 0 : rank < 10 ? 1 : rank < 100 ? 2 : 3;
}

/**
 * The model passes for `n` tokens: each pass reads ids[start, end) and scores the tokens
 * after the first `from` of them (the context carried over from the previous pass).
 */
export function passes(n) {
  const out = [];
  for (let first = 0; first < n - 1; first += CHUNK) {
    const start = Math.max(0, first - OVERLAP);
    const end = Math.min(n, first + CHUNK + 1);
    out.push({ start, end, from: first - start });
  }
  return out;
}
