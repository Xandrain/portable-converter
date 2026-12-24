// Organize a PDF (pdf/organize/): thumbnails drawn by pdf.js, the pages turned, moved
// and deleted here, the new PDF written by qpdf (nothing is re-rendered: text, links
// and quality stay as they were).
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { stem } from "../output";
import { mountTool, type ToolOutput } from "../toolkit/tool";
import { organizePlan, unchanged, type PageState } from "./organizePlan";
import { notKept, qpdfEngine, runQpdf } from "./qpdf";
import { t, tn } from "../i18n";
import { friendlyError, isDownload, Told, unreadable } from "../errors";
import { PDF_RESOURCES } from "../pdfjs";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const grid = $<HTMLOListElement>("pages");
const pagesBox = $("pages-box");
const pagesNote = $("pages-note");

interface Card extends PageState {
  li: HTMLLIElement;
  thumb: HTMLElement;
}
let cards: Card[] = [];
let generation = 0;
let tool: { refresh: () => void } | null = null;
let current: File | undefined;

const button = (label: string, title: string, onClick: () => void) => {
  const b = Object.assign(document.createElement("button"), { type: "button", textContent: label, title, className: "page-button" });
  b.setAttribute("aria-label", title);
  b.addEventListener("click", onClick);
  return b;
};

function render(): void {
  grid.replaceChildren(...cards.map((c) => c.li));
  cards.forEach((c, i) => {
    c.li.classList.toggle("deleted", c.deleted);
    c.thumb.style.setProperty("--turn", `${c.rotate}deg`);
    c.li.querySelector(".page-number")!.textContent = c.deleted ? t("Page {n}, deleted", { n: c.source }) : t("Page {n}", { n: c.source });
    c.li.dataset.index = String(i);
  });
  const kept = cards.filter((c) => !c.deleted).length;
  pagesNote.textContent = tn(kept, "{n} of {total} pages kept. Drag a page to move it, or use its arrows.", "{n} of {total} pages kept. Drag a page to move it, or use its arrows.", { total: cards.length });
}

function changed(): void {
  render();
  tool?.refresh();
}

function move(card: Card, to: number): void {
  const from = cards.indexOf(card);
  if (to < 0 || to >= cards.length || to === from) return;
  cards.splice(from, 1);
  cards.splice(to, 0, card);
  changed();
}

/** Why the pages of the file could not be shown. */
let unread: unknown;

async function openPdf(file: File) {
  const lib = await import("pdfjs-dist");
  lib.GlobalWorkerOptions.workerSrc = workerUrl;
  try {
    return await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), ...PDF_RESOURCES }).promise;
  } catch (err) {
    throw err instanceof lib.PasswordException ? new Told(t("This PDF has a password: unlock it first.")) : unreadable(err, t("This PDF cannot be read."));
  }
}

async function load(file: File | undefined): Promise<void> {
  const mine = ++generation;
  cards = [];
  unread = undefined;
  grid.replaceChildren();
  pagesBox.hidden = !file;
  if (!file) return;
  pagesNote.textContent = t("Reading the pages…");
  let doc;
  try {
    doc = await openPdf(file);
  } catch (err) {
    if (mine !== generation) return;
    unread = err;
    pagesNote.textContent = friendlyError(err).text;
    return;
  }
  if (mine !== generation) return;
  for (let n = 1; n <= doc.numPages; n++) {
    const li = document.createElement("li");
    li.className = "page";
    li.draggable = true;
    const thumb = Object.assign(document.createElement("div"), { className: "thumb" });
    const card: Card = { source: n, rotate: 0, deleted: false, li, thumb };
    const tools = Object.assign(document.createElement("div"), { className: "page-tools" });
    tools.append(
      button("←", t("Move page {n} earlier", { n }), () => move(card, cards.indexOf(card) - 1)),
      button("↺", t("Turn page {n} left", { n }), () => ((card.rotate = (card.rotate + 270) % 360), changed())),
      button("↻", t("Turn page {n} right", { n }), () => ((card.rotate = (card.rotate + 90) % 360), changed())),
      button("×", t("Delete or restore page {n}", { n }), () => ((card.deleted = !card.deleted), changed())),
      button("→", t("Move page {n} later", { n }), () => move(card, cards.indexOf(card) + 1)),
    );
    li.append(thumb, Object.assign(document.createElement("span"), { className: "page-number" }), tools);
    li.addEventListener("dragstart", (e) => {
      e.dataTransfer?.setData("text/x-page", String(cards.indexOf(card)));
      li.classList.add("dragging");
    });
    li.addEventListener("dragend", () => li.classList.remove("dragging"));
    li.addEventListener("dragover", (e) => {
      if (e.dataTransfer?.types.includes("text/x-page")) e.preventDefault();
    });
    li.addEventListener("drop", (e) => {
      const from = Number(e.dataTransfer?.getData("text/x-page"));
      if (Number.isNaN(from) || !e.dataTransfer?.types.includes("text/x-page")) return;
      e.preventDefault();
      e.stopPropagation();
      move(cards[from], cards.indexOf(card));
    });
    cards.push(card);
  }
  render();
  // Thumbnails one after the other, the first ones first.
  for (const card of [...cards]) {
    if (mine !== generation) return;
    const page = await doc.getPage(card.source);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: 220 / Math.max(base.width, base.height) });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    card.thumb.append(canvas);
  }
}

$("btn-rotate-all").addEventListener("click", () => {
  for (const c of cards) c.rotate = (c.rotate + 90) % 360;
  changed();
});
$("btn-reset").addEventListener("click", () => {
  cards.sort((a, b) => a.source - b.source);
  for (const c of cards) Object.assign(c, { rotate: 0, deleted: false });
  changed();
});

tool = mountTool({
  id: "organize-pdf",
  accepts: ["pdf"],
  zipName: "organized.zip",
  single: true,
  totals: false,
  engine: qpdfEngine,
  settings: () => {
    if (isDownload(unread)) {
      const error = unread;
      // The connection may be back: the message leaves when the pages show.
      void load(current).then(() => unread || tool?.refresh());
      throw error;
    }
    if (unread) return null;
    if (!cards.length) throw new Told(t("Wait for the pages to show."));
    const pages = cards.map(({ source, rotate, deleted }) => ({ source, rotate, deleted }));
    if (unchanged(pages)) throw new Told(t("Nothing changed yet: turn, move or delete pages first."));
    return { ...organizePlan(pages), kept: pages.filter((p) => !p.deleted).length };
  },
  listChanged: (files) => {
    if (files[0] === current) return;
    current = files[0];
    void load(current);
  },
  async run(file, plan, progress): Promise<ToolOutput[]> {
    if (!plan) throw unread;
    progress(null);
    const { range, turns, kept } = plan;
    const { pdfs, lost } = await runQpdf([file], { take: [range], turns });
    return [{ name: `${stem(file.name)} (organized).pdf`, blob: pdfs[0], note: [tn(kept, "{n} page", "{n} pages"), notKept(lost)].filter(Boolean).join(". ") }];
  },
});
