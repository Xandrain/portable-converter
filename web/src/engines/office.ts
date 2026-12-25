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
import { BROKEN } from "../worker";

declare const __OFFICE_BASE__: string;
declare const __OFFICE_WASM__: string;
declare const __OFFICE_DATA__: string;

/** Shown before the first download. */
export const OFFICE_SIZE = "78 MB (LibreOffice)";
export const officeCacheKey = (): string => new URL(__OFFICE_WASM__, location.href).href;

type Reply =
  | { type: "loaded" }
  | { type: "ready"; id: number }
  | { type: "progress"; id: number; progress: { percent: number; message: string } }
  | { type: "result"; id: number; data: Uint8Array }
  | { type: "error"; id: number; error: string };

let worker: Worker | null = null;
/** Resolved when LibreOffice is ready in `worker`. */
let starting: Promise<Worker> | null = null;
let next = 1;
const pending = new Map<number, { resolve: (r: Reply) => void; reject: (e: Error) => void; status?: (text: string) => void }>();
let blobs: { wasm: string; data: string } | null = null;

async function unpacked(url: string, type: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Told(t("LibreOffice could not be downloaded (HTTP {status}).", { status: response.status }));
  let blob = await response.blob();
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  if (head[0] === 0x1f && head[1] === 0x8b) blob = await new Response(blob.stream().pipeThrough(new DecompressionStream("gzip"))).blob();
  return URL.createObjectURL(new Blob([blob], { type }));
}

function call(w: Worker, message: Record<string, unknown>, transfer: Transferable[] = [], status?: (text: string) => void): Promise<Reply> {
  const id = next++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, status });
    w.postMessage({ ...message, id }, transfer);
  });
}

function fail(error: Error): void {
  for (const job of pending.values()) job.reject(error);
  pending.clear();
  worker?.terminate();
  worker = null;
  starting = null;
}

/** The LibreOffice worker, started (and LibreOffice loaded) on first use. */
function office(status?: (text: string) => void): Promise<Worker> {
  starting ??= (async () => {
    status?.(t("Downloading LibreOffice…"));
    const files: { wasm: string; data: string } = blobs ?? (await Promise.all([unpacked(__OFFICE_WASM__, "application/wasm"), unpacked(__OFFICE_DATA__, "application/octet-stream")]).then(
      ([wasm, data]) => ({ wasm, data }),
    ));
    blobs = files;
    status?.(t("Starting LibreOffice…"));
    const w = new Worker(`${__OFFICE_BASE__}browser.worker.global.js`);
    w.onmessage = (e: MessageEvent<Reply>) => {
      const m = e.data;
      if (m.type === "loaded") return;
      const job = pending.get(m.id);
      if (!job) return;
      if (m.type === "progress") return;
      pending.delete(m.id);
      if (m.type !== "error") return job.resolve(m);
      job.reject(new ConversionError(explain(m.error)));
      if (BROKEN.test(m.error)) stopOffice();
    };
    const dead = () => fail(new Told(t("LibreOffice stopped (not enough memory?).")));
    w.onerror = dead;
    w.addEventListener("messageerror", dead);
    worker = w;
    const base = new URL(__OFFICE_BASE__, location.href).href;
    await call(w, { type: "init", sofficeJs: `${base}start.js`, sofficeWasm: files.wasm, sofficeData: files.data, sofficeWorkerJs: `${base}soffice.worker.js`, verbose: false });
    return w;
  })();
  starting.catch(stopOffice);
  return starting;
}

function explain(error: string): string {
  if (/load/i.test(error)) return t("LibreOffice could not open this file: it may be damaged, protected by a password, or not what its extension says.");
  return `LibreOffice: ${error}`;
}

/** Stops LibreOffice (canceling the running conversion); the next one starts it again. */
export function stopOffice(): void {
  fail(new DOMException("Canceled", "AbortError") as unknown as Error);
}

/**
 * Converts `input` (a file whose format is `inputExt`) to `outputExt` (pdf, docx, odt,
 * rtf, txt, html...). `status` receives the loading steps on first use.
 */
export async function officeConvert(input: Blob, inputExt: string, outputExt: string, options: { password?: string; status?: (text: string) => void; signal?: AbortSignal } = {}): Promise<Uint8Array> {
  const w = await office(options.status);
  options.signal?.throwIfAborted();
  options.status?.("Converting…");
  const data = new Uint8Array(await input.arrayBuffer());
  const onAbort = () => stopOffice();
  options.signal?.addEventListener("abort", onAbort, { once: true });
  try {
    const reply = await call(w, { type: "convert", inputData: data, inputExt, outputFormat: outputExt, password: options.password || undefined }, [data.buffer]);
    return (reply as { data: Uint8Array }).data;
  } finally {
    options.signal?.removeEventListener("abort", onAbort);
  }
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
 * the Windows app (adapters/pandoc.py MarkdownPdfAdapter).
 */
export const markdownPdfEngine: Engine = {
  id: "pandoc+office",
  label: "Pandoc + LibreOffice",
  concurrency: 1,
  async convert(task: Task, ctx: EngineContext): Promise<OutputFile[]> {
    const { pandocEngine } = await import("./pandoc");
    const [docx] = await pandocEngine.convert({ ...task, outputFormat: "docx" }, ctx);
    ctx.progress(null);
    const data = await officeConvert(docx.data, "docx", "pdf", { signal: ctx.signal });
    return [{ name: stem(task.file.name) + ".pdf", data: new Blob([data as BlobPart]) }];
  },
};
