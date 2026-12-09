// "pdf" engine: PDF pages to PNG / JPG / TIFF images and PDF to text, with pdf.js
// (Apache-2.0, the PDF reader of Firefox) instead of Poppler on desktop. Same output
// layout as adapters/poppler.py: a one-page PDF gives one file, a longer one gives a
// folder named after the file with one image per page (report/report-01.png...).
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { engineValue } from "../settings";
import { stem } from "../output";
import { runMagick } from "./image";
import { ConversionError, type Engine, type EngineContext, type OutputFile, type Task } from "./types";
import { t } from "../i18n";

/** pdf.js is loaded the first time a PDF is converted. */
async function pdfjs() {
  const lib = await import("pdfjs-dist");
  lib.GlobalWorkerOptions.workerSrc = workerUrl;
  return lib;
}

const MAX_SIDE = 16384; // canvas limits of most browsers
const MAX_AREA = 120_000_000;

interface Opened {
  doc: PDFDocumentProxy;
  loading: PDFDocumentLoadingTask;
}

async function open(task: Task): Promise<Opened> {
  const lib = await pdfjs();
  const data = new Uint8Array(await task.file.arrayBuffer());
  const loading = lib.getDocument({ data });
  try {
    return { doc: await loading.promise, loading };
  } catch (err) {
    void loading.destroy();
    if (err instanceof lib.PasswordException) throw new ConversionError(t("This PDF is protected by a password."));
    throw new ConversionError(t("Cannot read this PDF: {details}", { details: err instanceof Error ? err.message : String(err) }));
  }
}

/** Page file names like pdftoppm: numbers padded to the digits of the page count. */
export function pageName(base: string, page: number, pages: number, ext: string): string {
  return `${base}-${String(page).padStart(String(pages).length, "0")}${ext}`;
}

async function renderPage(doc: PDFDocumentProxy, number: number, task: Task): Promise<Uint8Array> {
  const page = await doc.getPage(number);
  try {
    let scale = task.settings.pdfDpi / 72;
    const base = page.getViewport({ scale: 1 });
    scale = Math.min(scale, MAX_SIDE / base.width, MAX_SIDE / base.height, Math.sqrt(MAX_AREA / (base.width * base.height)));
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new ConversionError(t("Canvas is not available in this browser."));
    ctx.fillStyle = "#ffffff"; // paper is white, also for JPG
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    const jpg = task.outputFormat === "jpg";
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, jpg ? "image/jpeg" : "image/png", jpg ? Number(engineValue("image_quality", task.settings.quality)) / 100 : undefined),
    );
    canvas.width = canvas.height = 0; // free the pixels now
    if (!blob) throw new ConversionError(t("Page {n} could not be rendered.", { n: number }));
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    page.cleanup();
  }
}

async function toImages(task: Task, ctx: EngineContext): Promise<OutputFile[]> {
  const { doc, loading } = await open(task);
  try {
    const pages = doc.numPages;
    if (pages < 1) throw new ConversionError(t("This PDF has no pages."));
    const ext = { png: ".png", jpg: ".jpg", tiff: ".tiff" }[task.outputFormat];
    if (!ext) throw new ConversionError(t("Unsupported output format for PDF: {format}", { format: task.outputFormat }));
    const base = stem(task.file.name);
    const out: OutputFile[] = [];
    for (let n = 1; n <= pages; n++) {
      if (ctx.signal.aborted) throw new DOMException("cancelled", "AbortError");
      let data = await renderPage(doc, n, task);
      if (task.outputFormat === "tiff") data = await runMagick(data, "tiff", task, ctx.signal);
      out.push({ name: pages === 1 ? base + ext : pageName(base, n, pages, ext), data: new Blob([data as BlobPart]) });
      ctx.progress(n / pages);
    }
    return out;
  } finally {
    await loading.destroy();
  }
}

async function toText(task: Task, ctx: EngineContext): Promise<OutputFile[]> {
  const { doc, loading } = await open(task);
  try {
    const parts: string[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      let text = "";
      for (const item of content.items) {
        if (!("str" in item)) continue;
        text += item.str + (item.hasEOL ? "\r\n" : "");
      }
      parts.push(text.replace(/[ \t]+\r\n/g, "\r\n").trimEnd() + "\r\n\f");
      page.cleanup();
      ctx.progress(n / doc.numPages);
    }
    const text = parts.join("");
    if (!text.replace(/\f/g, "").trim()) {
      throw new ConversionError(t("This PDF contains no text (it may be scanned pages; OCR is not supported)."));
    }
    return [{ name: `${stem(task.file.name)}.txt`, data: new Blob([text], { type: "text/plain;charset=utf-8" }) }];
  } finally {
    await loading.destroy();
  }
}

export const pdfEngine: Engine = {
  id: "pdf",
  label: "PDF",
  concurrency: 1,
  convert: (task, ctx) => (task.outputFormat === "txt" ? toText(task, ctx) : toImages(task, ctx)),
};
