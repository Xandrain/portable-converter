// Clean a text (/tools/text/clean/): paste, see what the text hides, copy the clean one.
// Everything happens here, in the page: the text is never sent anywhere.
import "../style.css";
import "../toolkit/tool.css";
import "../access/access.css";
import "./text.css";
import { dropAnywhere } from "../drop";
import { takeFiles } from "../handoff";
import { IOS, MOBILE } from "../device";
import { rememberControls } from "../remember";
import { rememberTool } from "../recent";
import { openPage } from "../open";
import { keepOffline } from "../sw";
import { formatNumber, t, tn } from "../i18n";
import { clean, type Finding, type Mark, type Options } from "./clean";

openPage();

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const txt = $<HTMLTextAreaElement>("txt");
const out = $<HTMLTextAreaElement>("out");
const summary = $("summary");
const found = $("found");
const foundList = $("found-list");
const hiddenBox = $("hidden-text");
const where = $<HTMLDetailsElement>("where");
const marked = $("marked");
const cleaned = $("cleaned");
const copied = $("copied");
const btnPaste = $<HTMLButtonElement>("btn-paste");
const btnClear = $<HTMLButtonElement>("btn-clear");
const btnCopy = $<HTMLButtonElement>("btn-copy");
const btnShare = $<HTMLButtonElement>("btn-share");
const download = $<HTMLAnchorElement>("btn-download");
const picker = $<HTMLInputElement>("pick-file");
const checks = {
  invisible: $<HTMLInputElement>("chk-invisible"),
  spaces: $<HTMLInputElement>("chk-spaces"),
  keepNoBreak: $<HTMLInputElement>("chk-keep-nbsp"),
  plain: $<HTMLInputElement>("chk-plain"),
  tidy: $<HTMLInputElement>("chk-tidy"),
  typography: $<HTMLInputElement>("chk-typography"),
  markdown: $<HTMLInputElement>("chk-markdown"),
  joinLines: $<HTMLInputElement>("chk-join"),
};

/** On a phone, the share sheet sends the clean text straight to another app. */
const CAN_SHARE = MOBILE && typeof navigator.share === "function";

/** Above this, the marked-up view is not drawn (the list of what was found still is). */
const MARK_LIMIT = 200_000;

const options = (): Options => ({
  invisible: checks.invisible.checked,
  spaces: checks.spaces.checked,
  keepNoBreak: checks.keepNoBreak.checked,
  plain: checks.plain.checked,
  tidy: checks.tidy.checked,
  typography: checks.typography.checked,
  markdown: checks.markdown.checked,
  joinLines: checks.joinLines.checked,
});

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
};

// ------------------------------------------------------------------ what was found

function doneText(f: Finding): string {
  const parts: string[] = [];
  if (f.removed) parts.push(tn(f.removed, "{n} removed", "{n} removed", { n: formatNumber(f.removed) }));
  if (f.replaced) parts.push(tn(f.replaced, "{n} replaced", "{n} replaced", { n: formatNumber(f.replaced) }));
  if (f.kept) parts.push(tn(f.kept, "{n} kept", "{n} kept", { n: formatNumber(f.kept) }) + (f.why ? ` (${f.why})` : ""));
  return parts.join(", ");
}

function renderFound(findings: Finding[], passes: { name: string; count: number }[], hiddenTexts: string[]): void {
  hiddenBox.hidden = !hiddenTexts.length;
  hiddenBox.replaceChildren(
    el("p", "hidden-title", t("Hidden text found in invisible characters (removed):")),
    ...hiddenTexts.map((h) => el("blockquote", "", h.length > 500 ? h.slice(0, 500) + "…" : h)),
  );
  foundList.replaceChildren(
    ...findings.map((f) => {
      const li = el("li", f.kept === f.count ? "kept" : "");
      const head = el("span", "found-name", f.name);
      const code = f.code ? el("code", "found-code", f.code) : "";
      const count = el("span", "found-count", formatNumber(f.count));
      const done = el("span", "found-done", doneText(f));
      li.append(count, el("span", "found-what"), done);
      li.children[1].append(head, " ", code);
      return li;
    }),
    ...passes.map((p) => {
      const li = el("li", "pass");
      li.append(el("span", "found-count", "·"), el("span", "found-what", p.name), el("span", "found-done", ""));
      return li;
    }),
  );
}

/** The original text with each character found drawn as a small labelled box. */
function renderMarked(text: string, marks: Mark[], names: Map<string, string>): void {
  if (text.length > MARK_LIMIT) {
    marked.replaceChildren(el("p", "note", t("The text is too long to show here. The list above has everything.")));
    return;
  }
  const parts: Node[] = [];
  let at = 0;
  for (let k = 0; k < marks.length; k++) {
    const m = marks[k];
    if (m.start < at) continue;
    // A run of the same character (or of tag characters) is one box: "TAG ×16".
    let end = m.end;
    let n = 1;
    while (k + 1 < marks.length && marks[k + 1].start === end && marks[k + 1].key === m.key && marks[k + 1].label === m.label && marks[k + 1].action === m.action && !/\n/.test(text.slice(m.start, m.end))) {
      end = marks[++k].end;
      n++;
    }
    parts.push(document.createTextNode(text.slice(at, m.start)));
    const chip = el("mark", `chip ${m.action}`, n > 1 ? `${m.label} ×${n}` : m.label);
    chip.title = `${names.get(m.key) ?? m.key} (${t(m.action === "removed" ? "removed" : m.action === "replaced" ? "replaced" : "kept")})`;
    parts.push(chip);
    // A replaced line break or space still ends the line or spaces the words.
    const original = text.slice(m.start, end);
    if (/[\n\u2028\u2029\u0085\u000b\u000c]/.test(original)) parts.push(document.createTextNode("\n"));
    at = end;
  }
  parts.push(document.createTextNode(text.slice(at)));
  marked.replaceChildren(...parts);
}

// ------------------------------------------------------------------ cleaning

let url = "";

function run(): void {
  const text = txt.value;
  btnClear.hidden = download.hidden = !text;
  btnShare.hidden = !text || !CAN_SHARE;
  cleaned.classList.toggle("empty", !text);
  if (!text) {
    summary.textContent = out.value = "";
    found.hidden = true;
    return;
  }
  rememberTool(location.pathname);
  void keepOffline();
  const r = clean(text, options());
  const count = r.findings.reduce((n, f) => n + f.count, 0);
  const changed = r.text !== text;
  if (!count && !changed) summary.textContent = t("Nothing hidden or odd in this text.");
  else if (!count) summary.textContent = t("No hidden characters. Spaces and lines tidied.");
  else {
    const removed = r.findings.reduce((n, f) => n + f.removed, 0);
    const replaced = r.findings.reduce((n, f) => n + f.replaced, 0);
    const kept = r.findings.reduce((n, f) => n + f.kept, 0);
    const parts = [
      removed && tn(removed, "{n} removed", "{n} removed", { n: formatNumber(removed) }),
      replaced && tn(replaced, "{n} replaced", "{n} replaced", { n: formatNumber(replaced) }),
      kept && tn(kept, "{n} kept", "{n} kept", { n: formatNumber(kept) }),
    ].filter(Boolean);
    summary.textContent = t("{found}: {what}.", { found: tn(count, "{n} character found", "{n} characters found", { n: formatNumber(count) }), what: parts.join(", ") });
  }
  found.hidden = !r.findings.length && !r.passes.length;
  renderFound(r.findings, r.passes, r.hiddenTexts);
  where.hidden = !r.marks.length;
  if (where.open || r.marks.length <= 400) {
    renderMarked(text, r.marks, new Map(r.findings.map((f) => [f.key, f.name])));
  } else {
    marked.replaceChildren();
    where.addEventListener("toggle", () => renderMarked(text, r.marks, new Map(r.findings.map((f) => [f.key, f.name]))), { once: true });
  }
  if (out.value !== r.text) out.value = r.text;
  updateDownload();
}

function updateDownload(): void {
  if (url) URL.revokeObjectURL(url);
  url = URL.createObjectURL(new Blob([out.value], { type: "text/plain;charset=utf-8" }));
  download.href = url;
  download.download = `${t("clean-text")}.txt`;
}

let timer = 0;
txt.addEventListener("input", () => {
  clearTimeout(timer);
  // Short texts at once (under 0.1 s); long ones once typing pauses.
  timer = window.setTimeout(run, txt.value.length > 50_000 ? 250 : 30);
});
for (const c of Object.values(checks)) c.addEventListener("change", run);
checks.spaces.addEventListener("change", () => (checks.keepNoBreak.disabled = !checks.spaces.checked));
out.addEventListener("input", updateDownload);

// ------------------------------------------------------------------ text in

async function openFile(file: File): Promise<void> {
  txt.value = await file.text();
  run();
}

$<HTMLButtonElement>("btn-file").addEventListener("click", () => picker.click());
picker.addEventListener("change", () => {
  const f = picker.files?.[0];
  picker.value = "";
  if (f) void openFile(f);
});
dropAnywhere($("drop"), (files) => files[0] && void openFile(files[0].file));
void takeFiles(location.pathname).then((files) => files[0] && openFile(files[0].file));

btnPaste.addEventListener("click", async () => {
  try {
    // Must start straight from the tap: Safari shows its own "Paste" bubble.
    const text = await navigator.clipboard.readText();
    if (!text) throw new Error("empty");
    txt.value = text;
    run();
    summary.focus?.();
  } catch {
    txt.focus();
    summary.textContent = MOBILE ? t("Touch and hold in the box, then choose Paste.") : t("Click in the box, then press Ctrl+V (⌘+V on a Mac).");
  }
});
// Firefox only reads the clipboard from its own menu: the button would only show advice.
if (typeof navigator.clipboard?.readText !== "function") btnPaste.hidden = true;

btnClear.addEventListener("click", () => {
  txt.value = "";
  run();
  txt.focus();
});

// ------------------------------------------------------------------ text out

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers, or a page without clipboard rights: select and copy.
    out.focus();
    out.select();
    if (IOS) out.setSelectionRange(0, out.value.length);
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    }
  }
}

let copiedTimer = 0;
btnCopy.addEventListener("click", async () => {
  const text = out.value;
  const ok = !!text && (await copy(text));
  copied.textContent = !text ? t("Paste a text first.") : ok ? t("Copied. Paste it where you need it.") : t("Copying is blocked here: the clean text is selected, copy it from your menu.");
  btnCopy.textContent = ok ? t("Copied") : t("Copy");
  clearTimeout(copiedTimer);
  copiedTimer = window.setTimeout(() => {
    btnCopy.textContent = t("Copy");
    copied.textContent = "";
  }, 2500);
});

btnShare.addEventListener("click", () => void navigator.share({ text: out.value }).catch(() => undefined));

checks.keepNoBreak.disabled = !checks.spaces.checked;
rememberControls("clean-text", Object.values(checks));
run();
