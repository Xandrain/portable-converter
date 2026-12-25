// "office" engine: LibreOffice (LibreOfficeKit compiled to WebAssembly, packaged by
// BentoPDF as @bentopdf/libreoffice-wasm) for Office documents to PDF and between the
// Writer formats, like the Windows app's soffice adapter. Also used by the
// "pandoc+office" chain (Markdown to PDF) and by the Office to PDF tool page.
//
// soffice.wasm and soffice.data come gzipped from R2 (49 and 29 MB, 247 MB unpacked):
// the page unpacks them into blob URLs, then the package's own worker
// (browser.worker.global.js) loads LibreOffice, through office.start.js, and converts with
// LibreOfficeKit.
import { outputExtension } from "../formats";
import { stem } from "../output";
import { ConversionError, type Engine, type EngineContext, type OutputFile, type Task } from "./types";
import { t } from "../i18n";
import { Told } from "../errors";
import { Runner, Stuck } from "../worker";
import { checkOfficeFile } from "./officeFile";
import { readable } from "./officeTable";

declare const __OFFICE_BASE__: string;
declare const __OFFICE_START__: string;
declare const __OFFICE_WASM__: string;
declare const __OFFICE_DATA__: string;

/** Shown before the first download. */
export const OFFICE_SIZE = "78 MB (LibreOffice)";
export const officeCacheKey = (): string => new URL(__OFFICE_WASM__, location.href).href;

/** What the worker of the package takes and says. It loads LibreOffice only once, however often it is asked to. */
type Job =
  | { type: "init"; id: number; sofficeJs: string; sofficeWasm: string; sofficeData: string; sofficeWorkerJs: string; verbose: boolean }
  | { type: "convert"; id: number; inputData: Uint8Array; inputExt: string; outputFormat: string; password?: string };
type Reply =
  | { type: "loaded" | "ready" }
  | { type: "progress"; progress: { percent: number; message: string } }
  | { type: "result"; data: Uint8Array }
  | { type: "error"; error: string };

const libreOffice = new Runner<Job, Reply>(
  () => new Worker(`${__OFFICE_BASE__}browser.worker.global.js`),
  () => t("LibreOffice stopped (not enough memory?)."),
);

/**
 * The longest silence of a LibreOffice that works. It speaks at each step. On a computer it
 * starts in 1 s (3 s when the machine is busy), then opens or writes at least 0.5 MB of text or
 * 8 MB of photos a second. A slow phone gets fifteen times that, and 45 s more.
 */
const START_MS = 45_000;
const patience = (file: number, text: number): number => START_MS + (3_000 * file + 30_000 * text) / 1e6;

/** Addresses of the two big files once unpacked, kept for the next start. */
const unpacked = new Map<string, Promise<string>>();

function unpack(url: string, type: string): Promise<string> {
  let address = unpacked.get(url);
  if (!address) {
    address = (async () => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`LibreOffice: HTTP ${response.status}`);
      let blob = await response.blob();
      const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
      if (head[0] === 0x1f && head[1] === 0x8b) blob = await new Response(blob.stream().pipeThrough(new DecompressionStream("gzip"))).blob();
      return URL.createObjectURL(new Blob([blob], { type }));
    })();
    unpacked.set(url, address);
    address.catch(() => unpacked.delete(url)); // the next try downloads it again
  }
  return address;
}

/**
 * Converts `input` (a file whose format is `inputExt`) to `outputExt` (pdf, docx, odt,
 * rtf, txt, html...). `status` receives the loading steps on first use.
 */
export async function officeConvert(input: Blob, inputExt: string, outputExt: string, options: { password?: string; status?: (text: string) => void; signal?: AbortSignal } = {}): Promise<Uint8Array> {
  const { password, status, signal } = options;
  const { damaged, text } = await checkOfficeFile(input);
  if (damaged) throw new Told(t("This file is damaged. Copy or download it again, then try once more."));
  const given = await readable(input, inputExt);
  if (!given) throw refused();
  [input, inputExt] = given;
  signal?.throwIfAborted();
  if (unpacked.size < 2) status?.(t("Downloading LibreOffice…"));
  const [sofficeWasm, sofficeData] = await Promise.all([unpack(__OFFICE_WASM__, "application/wasm"), unpack(__OFFICE_DATA__, "application/octet-stream")]);
  const base = new URL(__OFFICE_BASE__, location.href).href;
  const init: Job = { type: "init", id: 1, sofficeJs: new URL(__OFFICE_START__, location.href).href, sofficeWasm, sofficeData, sofficeWorkerJs: `${base}soffice.worker.js`, verbose: false };
  // A LibreOffice that says nothing any more is replaced once for each file, without a word.
  for (let last = false; ; last = true) {
    let told = t("LibreOffice did not start. Close other tabs and apps, then try again.");
    try {
      await libreOffice.run(init, (m) => {
        if (m.type === "progress") status?.(t("Starting LibreOffice…"));
        if (m.type === "error") throw new Stuck(m.error);
        return m.type === "ready" || undefined;
      }, { signal, silence: START_MS });
      told = t("LibreOffice froze twice on this file. Open it in the program it comes from, save it again, then try once more.");
      status?.(t("Converting…"));
      const inputData = new Uint8Array(await input.arrayBuffer());
      return await libreOffice.run({ type: "convert", id: 1, inputData, inputExt, outputFormat: outputExt, password: password || undefined }, result, { transfer: [inputData.buffer], signal, silence: patience(input.size, text) });
    } catch (error) {
      if (!(error instanceof Stuck)) throw error;
      if (last) throw new Told(told, { cause: error });
    }
  }
}

const refused = (cause?: string): Told => new Told(t("LibreOffice could not open this file: it may be damaged, protected by a password, or not what its extension says."), { cause });

function result(m: Reply): Uint8Array | undefined {
  if (m.type === "result") return m.data;
  if (m.type !== "error") return;
  // The file of another engine (Markdown, in the converter) stopped the worker just before.
  if (/not initialized/.test(m.error)) throw new Stuck(m.error);
  if (/load/i.test(m.error)) throw refused(m.error);
  throw new ConversionError(`LibreOffice: ${m.error}`);
}

/** Input extension given to LibreOffice: it picks its import filter from it. */
const inputExt = (format: string): string => (format === "htm" ? "html" : format);

export const officeEngine: Engine = {
  id: "office",
  label: "LibreOffice",
  concurrency: 1,
  async convert(task: Task, ctx: EngineContext): Promise<OutputFile[]> {
    ctx.progress(null);
    const out = outputExtension(task.outputFormat);
    const data = await officeConvert(task.file, inputExt(task.inputFormat), out.slice(1), { signal: ctx.signal });
    return [{ name: stem(task.file.name) + out, data: new Blob([data as BlobPart]) }];
  },
};

/**
 * "pandoc+office": Markdown to PDF. Pandoc writes a DOCX, LibreOffice prints it, as in
 * the Windows app (adapters/pandoc.py MarkdownPdfAdapter). `status`: as for officeConvert.
 */
export async function markdownToPdf(task: Task, ctx: EngineContext, status?: (text: string) => void): Promise<OutputFile[]> {
  status?.(t("Writing the document with Pandoc…"));
  const { pandocEngine } = await import("./pandoc");
  const [docx] = await pandocEngine.convert({ ...task, outputFormat: "docx" }, ctx);
  ctx.progress(null);
  const data = await officeConvert(docx.data, "docx", "pdf", { status, signal: ctx.signal });
  return [{ name: stem(task.file.name) + ".pdf", data: new Blob([data as BlobPart]) }];
}

export const markdownPdfEngine: Engine = {
  id: "pandoc+office",
  label: "Pandoc + LibreOffice",
  concurrency: 1,
  convert: (task, ctx) => markdownToPdf(task, ctx),
};
