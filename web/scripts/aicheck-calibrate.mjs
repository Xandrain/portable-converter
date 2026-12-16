// Calibration of /tools/text/ai-check/ (shared/aicheck.mjs): scores human texts written
// before 2022 (Wikipedia, reviews, news, fetched from the Hugging Face dataset viewer)
// and texts written by AI models (scripts/aicheck/ai-texts.json) in English, French and
// German, the same way as the page does, and prints how well the thresholds separate them.
// Runs on GitHub Actions (.github/workflows/aicheck-calibrate.yml): it downloads the model.
//   node scripts/aicheck-calibrate.mjs [humans per source=25]
import { readFileSync, writeFileSync } from "node:fs";
import { AutoModelForCausalLM, AutoTokenizer, Tensor } from "@huggingface/transformers";
import { AICHECK_MODEL, MIN_TOKENS, THRESHOLDS, passageScore, passes, tokenStats } from "../shared/aicheck.mjs";

const PER_SOURCE = Number(process.argv[2] ?? 25);
const MAX_TOKENS = 320;

/** Human texts, all written before ChatGPT (late 2022). */
const SOURCES = [
  { lang: "en", kind: "wikipedia", dataset: "wikimedia/wikipedia", config: "20231101.en", field: "text" },
  { lang: "fr", kind: "wikipedia", dataset: "wikimedia/wikipedia", config: "20231101.fr", field: "text" },
  { lang: "de", kind: "wikipedia", dataset: "wikimedia/wikipedia", config: "20231101.de", field: "text" },
  { lang: "en", kind: "reviews", dataset: "stanfordnlp/imdb", config: "plain_text", split: "test", field: "text" },
  { lang: "fr", kind: "reviews", dataset: "tblard/allocine", config: "allocine", split: "test", field: "review" },
  { lang: "de", kind: "news", dataset: "community-datasets/gnad10", config: "default", split: "test", field: "text" },
  { lang: "en", kind: "news", dataset: "abisee/cnn_dailymail", config: "3.0.0", split: "test", field: "article" },
  { lang: "fr", kind: "news", dataset: "community-datasets/mlsum", config: "fr", split: "test", field: "text" },
];

async function rows(src, offset, length) {
  const url = `https://datasets-server.huggingface.co/rows?dataset=${encodeURIComponent(src.dataset)}&config=${encodeURIComponent(src.config)}&split=${src.split ?? "train"}&offset=${offset}&length=${length}`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${src.dataset}: HTTP ${r.status}`);
  return (await r.json()).rows.map((x) => String(x.row[src.field] ?? ""));
}

/** A passage of 120 to 260 words from a document: whole paragraphs, from the start. */
function excerpt(doc) {
  const paras = doc.replace(/<br\s*\/?>/g, "\n").split(/\n+/).map((p) => p.trim()).filter((p) => p.split(/\s+/).length > 12 && !/^(See also|References|Voir aussi|Notes et références|Siehe auch|Literatur|Weblinks|Einzelnachweise)/.test(p));
  let out = "";
  for (const p of paras) {
    if (out.split(/\s+/).length > 120) break;
    out += (out ? "\n\n" : "") + p;
  }
  const words = out.split(/\s+/);
  return words.length >= 60 ? words.slice(0, 260).join(" ") : "";
}

async function humans() {
  const out = [];
  for (const src of SOURCES) {
    try {
      const got = [];
      for (let page = 0; got.length < PER_SOURCE && page < 6; page++) {
        for (const doc of await rows(src, 1000 + page * 997, 50)) {
          const text = excerpt(doc);
          if (text) got.push(text);
          if (got.length >= PER_SOURCE) break;
        }
      }
      console.log(`${src.lang} ${src.kind}: ${got.length} texts`);
      out.push(...got.map((text) => ({ lang: src.lang, kind: src.kind, label: "human", text })));
    } catch (e) {
      console.log(`skipped ${src.dataset}: ${e.message}`);
    }
  }
  return out;
}

function ais() {
  const json = JSON.parse(readFileSync(new URL("aicheck/ai-texts.json", import.meta.url), "utf8"));
  return ["en", "fr", "de"].flatMap((lang) => json[lang].map((text) => ({ lang, kind: "claude", label: "ai", text })));
}

const tokenizer = await AutoTokenizer.from_pretrained(AICHECK_MODEL.repo, { revision: AICHECK_MODEL.revision });
const model = await AutoModelForCausalLM.from_pretrained(AICHECK_MODEL.repo, { revision: AICHECK_MODEL.revision, dtype: "q8" });
const vocab = model.config.vocab_size;

/** Token statistics of a text, pass by pass as in the page's worker. */
async function analyse(text) {
  const ids = tokenizer.encode(text).slice(0, MAX_TOKENS);
  const stats = [];
  for (const p of passes(ids.length)) {
    const slice = ids.slice(p.start, p.end);
    const input_ids = new Tensor("int64", BigInt64Array.from(slice.map(BigInt)), [1, slice.length]);
    const attention_mask = new Tensor("int64", new BigInt64Array(slice.length).fill(1n), [1, slice.length]);
    const { logits } = await model({ input_ids, attention_mask });
    const width = logits.dims.at(-1);
    stats.push(...tokenStats(logits.data, width, slice, p.from));
    logits.dispose?.();
  }
  return { ids, stats, vocab };
}

/** Scores of windows of about 3 sentences (as the page groups them), ~70 tokens each. */
function windows(stats, size = 70) {
  const out = [];
  for (let i = 0; i + size <= stats.length; i += size) out.push(passageScore(stats.slice(i, i + size)));
  return out;
}

function auroc(pos, neg) {
  let s = 0;
  for (const p of pos) for (const n of neg) s += p > n ? 1 : p === n ? 0.5 : 0;
  return pos.length && neg.length ? s / (pos.length * neg.length) : NaN;
}
const q = (xs, f) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor(f * s.length))] : NaN;
};
const f2 = (x) => (Number.isFinite(x) ? x.toFixed(2) : "-");

const texts = [...(await humans()), ...ais()];
const results = [];
for (const t of texts) {
  const { stats } = await analyse(t.text);
  if (stats.length < MIN_TOKENS) continue;
  results.push({ ...t, tokens: stats.length, score: passageScore(stats), windows: windows(stats) });
}
writeFileSync("aicheck-results.json", JSON.stringify(results, null, 1));

console.log(`\nThresholds: human < ${THRESHOLDS.human} <= unsure < ${THRESHOLDS.ai} <= ai\n`);
console.log("group                n    min    p10    p50    p90    max   %ai  %unsure  | windows p50 p90 max %ai");
const groups = [...new Set(results.map((r) => `${r.lang} ${r.label} ${r.kind}`))].sort();
for (const g of groups) {
  const rs = results.filter((r) => `${r.lang} ${r.label} ${r.kind}` === g);
  const s = rs.map((r) => r.score);
  const w = rs.flatMap((r) => r.windows);
  const pct = (xs, f) => ((100 * xs.filter(f).length) / Math.max(1, xs.length)).toFixed(0).padStart(4);
  console.log(
    `${g.padEnd(20)} ${String(rs.length).padStart(2)} ${[q(s, 0), q(s, 0.1), q(s, 0.5), q(s, 0.9), q(s, 1)].map((x) => f2(x).padStart(6)).join(" ")} ${pct(s, (x) => x >= THRESHOLDS.ai)} ${pct(s, (x) => x >= THRESHOLDS.human && x < THRESHOLDS.ai)}     | ${[q(w, 0.5), q(w, 0.9), q(w, 1)].map((x) => f2(x).padStart(5)).join(" ")} ${pct(w, (x) => x >= THRESHOLDS.ai)}`,
  );
}
for (const lang of ["en", "fr", "de"]) {
  const pos = results.filter((r) => r.lang === lang && r.label === "ai").map((r) => r.score);
  const neg = results.filter((r) => r.lang === lang && r.label === "human").map((r) => r.score);
  console.log(`AUROC ${lang}: ${f2(auroc(pos, neg))}  (human max ${f2(q(neg, 1))}, AI min ${f2(q(pos, 0))})`);
}
