// Written by an AI? (/tools/text/ai-check/): a small language model in a worker
// (aicheck.worker.ts) says how expected each word of the text is; this page gives one level
// for the whole text, never a percentage, and shades each word by how expected it was.
// Two buttons lead to online detectors, only after a warning and a second tap.
import "../style.css";
import "../toolkit/tool.css";
import "../access/access.css";
import "./text.css";
import "./aiCheck.css";
import { AICHECK_BYTES, AICHECK_MODEL, AICHECK_ONNX, band, language, level, passageScore, type Level, type TokenStats } from "../../shared/aicheck.mjs";
import { dropAnywhere } from "../drop";
import { IOS, MOBILE } from "../device";
import { formatSize, isCached } from "../toolkit/tool";
import { heavyNote } from "../limits";
import { rememberTool } from "../recent";
import { registerServiceWorker } from "../sw";
import { formatNumber, t } from "../i18n";
import { readText } from "../access/text";
import type { CheckMessage, CheckRequest } from "./aicheck.worker";

declare const __MODELS__: string;

registerServiceWorker();
rememberTool(location.pathname);

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const txt = $<HTMLTextAreaElement>("txt");
const btnCheck = $<HTMLButtonElement>("btn-check");
const btnPaste = $<HTMLButtonElement>("btn-paste");
const btnClear = $<HTMLButtonElement>("btn-clear");
const picker = $<HTMLInputElement>("pick-file");
const progress = $<HTMLProgressElement>("progress");
const status = $("status");
const result = $("result");
const verdict = $("h-verdict");
const verdictNote = $("verdict-note");
const view = $("view");
const cut = $("cut");
const show = (text: string) => (status.textContent = text);

/** Tokens read at most: about 750 words on a computer, 380 on a phone (memory and time). */
const MAX_TOKENS = MOBILE ? 512 : 1024;

const LEVEL_NAMES: Record<Exclude<Level, "short">, string> = {
  human: t("No clear sign"),
  unsure: t("A few signs"),
  ai: t("Typical of an AI"),
};

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
};

// ------------------------------------------------------------------ the model

let worker: Worker | null = null;
let nextId = 1;

function analyse(text: string): Promise<Extract<CheckMessage, { kind: "done" }>> {
  worker ??= new Worker(new URL("./aicheck.worker.ts", import.meta.url), { type: "module" });
  const w = worker;
  const id = nextId++;
  return new Promise((resolve, reject) => {
    w.onmessage = (e: MessageEvent<CheckMessage>) => {
      const m = e.data;
      if (m.kind === "download") {
        progress.hidden = false;
        progress.value = m.total ? m.loaded / m.total : 0;
        show(t("Downloading the model: {loaded} of {total}…", { loaded: formatSize(m.loaded), total: formatSize(m.total) }));
      } else if (m.kind === "progress") {
        progress.hidden = false;
        progress.value = m.total ? m.done / m.total : 0;
        show(t("Reading the text…"));
      } else if (m.kind === "error") reject(new Error(m.error));
      else resolve(m);
    };
    w.onerror = (e) => {
      w.terminate();
      worker = null;
      reject(new Error(e.message || t("The model stopped (not enough memory?).")));
    };
    w.postMessage({ id, text, maxTokens: MAX_TOKENS } satisfies CheckRequest);
  });
}

// ------------------------------------------------------------------ result

function render(pieces: string[], stats: TokenStats[], wasCut: boolean): void {
  const overall = level(passageScore(stats), stats.length, language(pieces.join("")));
  result.hidden = false;
  result.dataset.level = overall;
  for (const li of $("scale").children) li.classList.toggle("on", (li as HTMLElement).dataset.level === overall);
  if (overall === "short") {
    verdict.textContent = t("Too short to tell");
    verdictNote.textContent = t("Paste at least a paragraph (about 60 words): with fewer words, any result would be chance.");
  } else {
    verdict.textContent = LEVEL_NAMES[overall];
    verdictNote.textContent =
      overall === "ai"
        ? t("The text follows the model's expectations closely, as AI-written text usually does.")
        : overall === "unsure"
          ? t("The text is rather predictable for the model. AI text often is, but so is formal or very plain writing.")
          : t("That doesn't prove a person wrote it: this small model misses many AI texts, edited ones above all.");
  }
  // pieces[i] may be "" when a character is split across tokens: the next piece holds it.
  // The first token has no statistics: nothing comes before it.
  view.replaceChildren(...pieces.flatMap((text, i) => (text ? [el("span", i ? `w${band(stats[i - 1].rank)}` : "", text)] : [])));
  cut.hidden = !wasCut;
  cut.textContent = t("Only the first {n} words or so were checked: a long text takes a lot of memory.", { n: formatNumber(Math.round(MAX_TOKENS * 0.72)) });
  verdict.focus();
}

let running = false;
btnCheck.addEventListener("click", async () => {
  const text = txt.value.normalize("NFC").trim();
  if (!text || running) return;
  running = true;
  btnCheck.disabled = true;
  try {
    const r = await analyse(text);
    render(r.pieces, r.stats, r.cut);
    show("");
  } catch (error) {
    show(error instanceof Error ? error.message : String(error));
  } finally {
    running = false;
    progress.hidden = true;
    btnCheck.disabled = !txt.value.trim();
    void refreshHint();
  }
});

// ------------------------------------------------------------------ text in

function changed(): void {
  btnCheck.disabled = running || !txt.value.trim();
  btnClear.hidden = !txt.value;
}
txt.addEventListener("input", changed);

async function openFile(file: File): Promise<void> {
  try {
    txt.value = await readText(file);
  } catch {
    show(t("This file could not be read as text."));
  }
  changed();
}
$<HTMLButtonElement>("btn-file").addEventListener("click", () => picker.click());
picker.addEventListener("change", () => {
  const f = picker.files?.[0];
  picker.value = "";
  if (f) void openFile(f);
});
dropAnywhere($("drop"), (files) => files[0] && void openFile(files[0].file));

btnPaste.addEventListener("click", async () => {
  try {
    // Must start straight from the tap: Safari shows its own "Paste" bubble.
    const text = await navigator.clipboard.readText();
    if (!text) throw new Error("empty");
    txt.value = text;
    changed();
  } catch {
    txt.focus();
    show(MOBILE ? t("Touch and hold in the box, then choose Paste.") : t("Click in the box, then press Ctrl+V (⌘+V on a Mac)."));
  }
});
// Firefox only reads the clipboard from its own menu: the button would only show advice.
if (typeof navigator.clipboard?.readText !== "function") btnPaste.hidden = true;

btnClear.addEventListener("click", () => {
  txt.value = "";
  result.hidden = true;
  changed();
  txt.focus();
});

// ------------------------------------------------------------------ second opinion

const SERVICES = {
  pangram: { name: "Pangram", url: "https://www.pangram.com/", privacy: "https://www.pangram.com/privacy-policy" },
  gptzero: { name: "GPTZero", url: "https://gptzero.me/", privacy: "https://gptzero.me/privacy-policy.html" },
} as const;
type Service = keyof typeof SERVICES;

const warn = $("warn");
const btnGo = $<HTMLAnchorElement>("btn-go");
const goNote = $("go-note");
let chosen: Service | null = null;

function ask(service: Service, from: HTMLButtonElement): void {
  chosen = service;
  const s = SERVICES[service];
  $("warn-title").textContent = t("Your text will leave this device");
  const send = $("warn-send");
  const policy = el("a", "", t("privacy policy"));
  policy.href = s.privacy;
  policy.target = "_blank";
  policy.rel = "noopener noreferrer";
  const [before, after] = t("{service} is an online service: what you paste there is sent to its servers and handled under its own {policy}.", { service: s.name }).split("{policy}");
  send.replaceChildren(before, policy, after ?? "");
  btnGo.href = s.url;
  btnGo.textContent = txt.value.trim() ? t("Copy my text and open {service}", { service: s.name }) : t("Open {service}", { service: s.name });
  goNote.textContent = "";
  from.after(warn);
  warn.hidden = false;
  btnGo.focus();
}
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-service]")) b.addEventListener("click", () => ask(b.dataset.service as Service, b));

$<HTMLButtonElement>("btn-cancel").addEventListener("click", () => {
  warn.hidden = true;
  if (chosen) $(`btn-${chosen}`).focus();
  chosen = null;
});

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    txt.focus();
    txt.select();
    if (IOS) txt.setSelectionRange(0, txt.value.length);
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    }
  }
}

// A real link (opens in a new tab, never blocked as a pop-up); the text is copied on the way.
btnGo.addEventListener("click", () => {
  if (!chosen) return;
  const s = SERVICES[chosen];
  const text = txt.value.trim();
  warn.hidden = true;
  if (!text) return;
  void copy(text).then((copied) => {
    goNote.textContent = copied ? t("Your text is copied: paste it on {service}'s page.", { service: s.name }) : t("Copy your text, then paste it on {service}'s page.", { service: s.name });
  });
});
// ------------------------------------------------------------------ model note

async function refreshHint(): Promise<void> {
  const cached = await isCached(new URL(`${__MODELS__}${AICHECK_MODEL.repo}/${AICHECK_MODEL.revision}/${AICHECK_ONNX}_data`, location.href).href);
  $("engine-hint").textContent = [
    cached ? t("The model is on this device: it works offline.") : t("The model is downloaded once ({size}), then works offline.", { size: formatSize(AICHECK_BYTES) }),
    heavyNote(),
  ].filter(Boolean).join(" ");
}

changed();
void refreshHint();
