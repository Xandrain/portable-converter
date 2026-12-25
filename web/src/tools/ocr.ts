// OCR (pdf/ocr/): tesseract.js (Apache-2.0) reads the text of scans and photos.
// - A PDF keeps its pages as they are: each page is rendered by PDF.js, read, and an
//   invisible text layer is laid over the original page with qpdf (--overlay).
// - Images become a PDF with the picture and the text layer, one page per page of a TIFF.
// - Or just the text, as a .txt file.
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { createWorker, OEM, type Worker as Tesseract } from "tesseract.js";
import { stem } from "../output";
import { extensionOf, isCached, mountTool, type Progress, type ToolOutput } from "../toolkit/tool";
import { pdfBlob, runQpdf } from "./qpdf";
import { tiffPages } from "../tiff";
import { asJpeg, isHeif, isTiff, readPages } from "../picture";
import { LANG, t, tn } from "../i18n";
import { BadSetting, NO_SCRIPT, Told, unreadable } from "../errors";
import { PDF_RESOURCES } from "../pdfjs";

declare const __OCR_BASE__: string;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const output = $<HTMLSelectElement>("cmb-output");
const langBoxes = [...document.querySelectorAll<HTMLInputElement>('input[name="lang"]')];

/** Pages are read at 300 dpi: what Tesseract is trained for. */
const DPI = 300;

// The browser's language is ticked, along with English.
const browserLang = ({ fr: "fra", de: "deu", es: "spa", it: "ita", pt: "por", nl: "nld", lb: "ltz" } as Record<string, string>)[navigator.language.slice(0, 2)];
// On the French pages, French is ticked too.
for (const box of langBoxes) box.checked = box.value === "eng" || box.value === browserLang || (LANG === "fr" && box.value === "fra");

let tesseract: { langs: string; worker: Promise<Tesseract> } | null = null;
let report: Progress = () => {};

function reader(langs: string[]): Promise<Tesseract> {
  const key = langs.join("+");
  if (tesseract?.langs !== key) {
    void tesseract?.worker.then((w) => w.terminate(), () => {});
    const started = createWorker(langs, OEM.LSTM_ONLY, {
      workerPath: `${__OCR_BASE__}worker.min.js`,
      corePath: `${__OCR_BASE__}core`,
      langPath: `${__OCR_BASE__}lang`,
      gzip: true,
      workerBlobURL: false,
      logger: (m: { status: string; progress: number }) => {
        if (m.status === "recognizing text") report(m.progress);
      },
      errorHandler: () => {}, // the promise of the job says it already
    } as never);
    const worker = started.catch((error) => {
      tesseract = null;
      throw error ?? new Error(NO_SCRIPT);
    });
    tesseract = { langs: key, worker };
  }
  return tesseract!.worker;
}

async function renderPages(file: File, each: (png: Blob, index: number, count: number) => Promise<void>): Promise<void> {
  const lib = await import("pdfjs-dist");
  lib.GlobalWorkerOptions.workerSrc = workerUrl;
  let doc;
  try {
    doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), ...PDF_RESOURCES }).promise;
  } catch (err) {
    throw err instanceof lib.PasswordException ? new Told(t("This PDF has a password: unlock it first.")) : unreadable(err, t("This PDF cannot be read."));
  }
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const viewport = page.getViewport({ scale: DPI / 72 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    const png = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), "image/png"));
    canvas.width = canvas.height = 0;
    await each(png, n - 1, doc.numPages);
  }
  await doc.cleanup();
}

/** PDFs of one page put together. */
async function bound(pages: Blob[]): Promise<Blob> {
  if (pages.length === 1) return pages[0];
  const { pdfs } = await runQpdf(pages, { args: ["/in/0.pdf", "--pages", ...pages.flatMap((_, i) => [`/in/${i}.pdf`, "1"]), "--", "/out/x.pdf"] });
  return pdfs[0];
}

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

mountTool({
  id: "ocr",
  accepts: ["pdf", "jpg", "jpeg", "jpe", "jfif", "png", "webp", "bmp", "gif", "heic", "heif", "avif", "tif", "tiff"],
  zipName: "ocr.zip",
  totals: false,
  engine: { size: "about 10 MB", cached: () => isCached(new URL(`${__OCR_BASE__}worker.min.js`, location.href).href) },
  settings: () => {
    const langs = langBoxes.filter((b) => b.checked).map((b) => b.value);
    if (!langs.length) throw new BadSetting(t("Tick at least one language."), langBoxes[0]);
    return { langs, output: output.value };
  },
  async run(file, s, progress): Promise<ToolOutput[]> {
    progress(null);
    const worker = await reader(s.langs);
    await worker.setParameters({ user_defined_dpi: String(DPI) });
    const base = stem(file.name);
    const texts: string[] = [];
    const pages: Blob[] = [];
    const read = async (picture: Blob, index: number, count: number, more = {}) => {
      report = (f) => progress((index + (f ?? 0)) / count);
      const { data } = await worker.recognize(picture, { pdfTitle: base, ...more }, { text: true, pdf: s.output === "pdf" });
      texts.push(data.text);
      if (data.pdf) pages.push(pdfBlob(new Uint8Array(data.pdf)));
    };
    const isPdf = extensionOf(file.name) === "pdf";
    if (isPdf) await renderPages(file, (png, index, count) => read(png, index, count, { pdfTextOnly: true }));
    else {
      const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
      const tiff = isTiff(head);
      // Tesseract reads one picture by itself. ImageMagick, a large download, is for the TIFFs of
      // several pages, and for those that Tesseract refuses.
      if (!tiff) await read(isHeif(head) ? new Blob([(await asJpeg(file)) as BlobPart], { type: "image/jpeg" }) : file, 0, 1);
      else if (tiffPages(new Uint8Array(await file.arrayBuffer())).join() === "0") await read(file, 0, 1).catch(() => {});
      if (!texts.length) for await (const { picture, index, count } of readPages(file, "TIFF")) await read(new Blob([picture as BlobPart]), index, count);
    }
    const found = tn(words(texts.join(" ")), "{n} word found", "{n} words found");
    const note = isPdf || texts.length > 1 ? `${tn(texts.length, "{n} page", "{n} pages")}, ${found}` : found;
    if (s.output === "txt") return [{ name: `${base}.txt`, blob: new Blob([texts.join("\n\f\n")], { type: "text/plain" }), note }];
    const whole = await bound(pages);
    if (!isPdf) return [{ name: `${base}.pdf`, blob: whole, note }];
    // The text layers of every page, laid over the original pages.
    const { pdfs } = await runQpdf([file, whole], { args: ["/in/0.pdf", "--overlay", "/in/1.pdf", "--", "/out/x.pdf"] });
    return [{ name: `${base} (searchable).pdf`, blob: pdfs[0], note }];
  },
});
