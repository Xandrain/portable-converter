// Read more easily (access/easy-read/): the text laid out with the reader's own spacing,
// font and colours, a reading guide, and French syllables in two colours.
import "../style.css";
import "../toolkit/tool.css";
import "../music/music.css";
import "./access.css";
import { dropAnywhere } from "../drop";
import { handFiles, takeFiles } from "../handoff";
import { rememberControls } from "../remember";
import { rememberTool } from "../recent";
import { openPage } from "../open";
import { keepOffline } from "../sw";
import { friendlyError } from "../errors";
import { href, t } from "../i18n";
import { readText } from "./text";
import { syllables } from "./syllables";

openPage();

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const txt = $<HTMLTextAreaElement>("txt");
const page = $("page");
const pageText = $("page-text");
const guide = $("guide");
const status = $("status");
const btnShow = $<HTMLButtonElement>("btn-show");
const btnEdit = $<HTMLButtonElement>("btn-edit");
const btnPrint = $<HTMLButtonElement>("btn-print");
const btnListen = $<HTMLButtonElement>("btn-listen");
const picker = $<HTMLInputElement>("pick-file");
const controls = {
  font: $<HTMLSelectElement>("cmb-font"),
  size: $<HTMLSelectElement>("cmb-size"),
  letters: $<HTMLSelectElement>("cmb-letters"),
  words: $<HTMLSelectElement>("cmb-words"),
  lines: $<HTMLSelectElement>("cmb-lines"),
  width: $<HTMLSelectElement>("cmb-width"),
  colors: $<HTMLSelectElement>("cmb-colors"),
  guide: $<HTMLInputElement>("chk-guide"),
  syllables: $<HTMLInputElement>("chk-syllables"),
  left: $<HTMLInputElement>("chk-left"),
};
const show = (text: string) => (status.textContent = text);

// ------------------------------------------------------------------ layout

const WORD = /(\p{L}+)/u;

/** A paragraph's text, with each French syllable in a span when asked. */
function paragraph(text: string, colour: { n: number } | null): HTMLParagraphElement {
  const p = document.createElement("p");
  const lines = text.split("\n");
  lines.forEach((line, i) => {
    if (i) p.append(document.createElement("br"));
    if (!colour) return void p.append(line);
    for (const part of line.split(WORD)) {
      if (!part) continue;
      if (!WORD.test(part)) {
        p.append(part);
        continue;
      }
      const word = document.createElement("span");
      word.className = "word";
      for (const s of syllables(part)) {
        const span = document.createElement("span");
        span.className = colour.n++ % 2 ? "syl-b" : "syl-a";
        span.textContent = s;
        word.append(span);
      }
      p.append(word);
    }
  });
  return p;
}

function render(): void {
  const text = txt.value.replace(/\r\n?/g, "\n").trim();
  const has = Boolean(text);
  btnShow.disabled = btnPrint.disabled = btnListen.disabled = !has;
  page.hidden = !has;
  if (!has) return;
  rememberTool(location.pathname);
  void keepOffline();
  const colour = controls.syllables.checked ? { n: 0 } : null;
  pageText.replaceChildren(...text.split(/\n\s*\n/).map((para) => paragraph(para.trim(), colour)));
}

function applyStyle(): void {
  const s = page.style;
  s.setProperty("--easy-size", `${controls.size.value}rem`);
  s.setProperty("--easy-letters", `${controls.letters.value}em`);
  s.setProperty("--easy-words", `${controls.words.value}em`);
  s.setProperty("--easy-lines", controls.lines.value);
  s.setProperty("--easy-width", `${controls.width.value}ch`);
  page.dataset.font = controls.font.value;
  page.dataset.colors = controls.colors.value;
  page.classList.toggle("justified", !controls.left.checked);
  guide.hidden = !controls.guide.checked;
  placeGuide(guideY);
}

// ------------------------------------------------------------------ reading guide

let guideY = 0;

function lineHeight(): number {
  const cs = getComputedStyle(pageText);
  return parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.9;
}

function placeGuide(y: number): void {
  if (guide.hidden) return;
  const h = lineHeight();
  const max = page.clientHeight - h;
  guideY = Math.max(0, Math.min(max, y));
  guide.style.top = `${guideY}px`;
  guide.style.height = `${h}px`;
}

page.addEventListener("pointermove", (e) => {
  if (guide.hidden) return;
  const rect = page.getBoundingClientRect();
  placeGuide(e.clientY - rect.top - lineHeight() / 2);
});
page.addEventListener("keydown", (e) => {
  if (guide.hidden || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
  e.preventDefault();
  const top = pageText.offsetTop;
  const h = lineHeight();
  // Snaps to the lines of the text.
  const line = Math.round((guideY - top) / h) + (e.key === "ArrowDown" ? 1 : -1);
  placeGuide(top + line * h);
  const rect = page.getBoundingClientRect();
  const y = rect.top + guideY;
  if (y < 80 || y > innerHeight - 80) window.scrollBy({ top: y - innerHeight / 2, behavior: "smooth" });
});

// ------------------------------------------------------------------ text in and out

async function openFile(file: File): Promise<void> {
  try {
    show(t("Reading {name}…", { name: file.name }));
    txt.value = (await readText(file)).trim();
    render();
    applyStyle();
    show("");
  } catch (error) {
    show(friendlyError(error, file).text);
  }
}

$<HTMLButtonElement>("btn-file").addEventListener("click", () => picker.click());
picker.addEventListener("change", () => {
  const f = picker.files?.[0];
  picker.value = "";
  if (f) void openFile(f);
});
dropAnywhere($("drop"), (files) => files[0] && void openFile(files[0].file));
void takeFiles(location.pathname).then((files) => files[0] && openFile(files[0].file));

let timer = 0;
txt.addEventListener("input", () => {
  clearTimeout(timer);
  timer = window.setTimeout(render, 200);
});

btnShow.addEventListener("click", () => {
  txt.hidden = true;
  btnEdit.hidden = false;
  btnShow.disabled = true;
  page.focus();
  page.scrollIntoView({ behavior: "smooth", block: "start" });
});
btnEdit.addEventListener("click", () => {
  txt.hidden = false;
  btnEdit.hidden = true;
  btnShow.disabled = !txt.value.trim();
  txt.focus();
});
btnPrint.addEventListener("click", () => window.print());
btnListen.addEventListener("click", async () => {
  const file = new File([txt.value], `${t("text")}.txt`, { type: "text/plain" });
  const target = href("/tools/accessibility/read-aloud/");
  await handFiles(target, [{ file, folder: "" }]);
  location.href = target;
});

for (const c of Object.values(controls)) {
  c.addEventListener("change", () => {
    if (c === controls.syllables) render();
    applyStyle();
  });
}

rememberControls("easy-read", Object.values(controls));
render();
applyStyle();
