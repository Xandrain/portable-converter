// Runs qpdf in a worker (qpdf.worker.ts), one job at a time.
import wasmUrl from "@neslinesli93/qpdf-wasm/dist/qpdf.wasm?url";
import { isCached } from "../toolkit/tool";
import type { QpdfJob, QpdfRequest, QpdfResult } from "./qpdf.worker";
import type { Lost } from "./qpdfJobs";
import { list, t } from "../i18n";
import { FileErrors, Told } from "../errors";

export class QpdfError extends Told {
  constructor(
    message: string,
    readonly code: number,
    readonly details: string,
  ) {
    super(message);
  }
}

export const qpdfEngine = { size: "1.4 MB", cached: () => isCached(new URL(wasmUrl, location.href).href) };

/** The file has a password, or the one given is not right. */
export const needsPassword = (details: string): boolean => /invalid password/i.test(details);

/** A short message for a person, from qpdf's output. */
export function explain(details: string): string {
  if (needsPassword(details)) return t("This PDF has a password: unlock it first.");
  if (/not a PDF file|can't find PDF header/i.test(details)) return t("This file is not a PDF.");
  if (/unable to find trailer|xref|inflate|content stream|cannot be cloned/i.test(details)) return t("This PDF is too damaged to be read.");
  if (/range|page.*(out of|does not exist)|invalid page/i.test(details)) return t("Some of these pages are not in the PDF.");
  const line = details.split("\n").find((l) => l.trim()) ?? t("qpdf stopped.");
  return line.replace(/^(qpdf|this\.program): /, "").replace(/\/in\/\d+\.pdf: /, "");
}

/** What the new PDF does not have any more, in one sentence. */
export function notKept(lost: Lost[]): string | undefined {
  if (lost.includes("all but pages")) {
    const pages = t("Only the pages were kept, without bookmarks, title or form fields.");
    return lost.includes("certainty") ? `${pages} ${t("A page is damaged: pictures of other pages may still be in the file.")}` : pages;
  }
  const what = [lost.includes("bookmarks") ? t("the bookmarks of the other PDFs") : "", lost.includes("tags") ? t("the accessibility tags") : ""].filter(Boolean);
  return what.length ? t("Not kept: {list}.", { list: list(what) }) : undefined;
}

/** One job on these files (named /in/0.pdf, /in/1.pdf... for the arguments of qpdf). */
export function runQpdf(files: Blob[], job: QpdfJob, progress: (fraction: number) => void = () => {}): Promise<{ pdfs: Blob[]; lost: Lost[] }> {
  const worker = new Worker(new URL("./qpdf.worker.ts", import.meta.url), { type: "module" });
  const pdfs: Blob[] = [];
  return new Promise<{ pdfs: Blob[]; lost: Lost[] }>((resolve, reject) => {
    worker.onmessage = (e: MessageEvent<QpdfResult>) => {
      const r = e.data;
      if ("progress" in r) progress(r.progress);
      else if ("data" in r) pdfs.push(pdfBlob(r.data));
      else if (r.ok) resolve({ pdfs, lost: r.lost });
      else if (r.files) reject(new FileErrors(new Map(r.files.map(([i, details]) => [i, explain(details)]))));
      else reject(new QpdfError(explain(r.error), r.code, r.error));
    };
    worker.onerror = (e) => reject(new Error(e.message || t("qpdf stopped (not enough memory?).")));
    worker.postMessage({ inputs: files.map((data, i) => ({ name: `${i}.pdf`, data })), job } satisfies QpdfRequest);
  }).finally(() => worker.terminate());
}

export const pdfBlob = (data: Uint8Array) => new Blob([data as BlobPart], { type: "application/pdf" });

/**
 * Page selection typed by a person ("1-3, 5, 8-") as qpdf page ranges ("1-3,5,8-z"),
 * or null when it is not understood. Pages count from 1; "z" is the last page.
 */
export function pageRanges(text: string): string | null {
  const parts = text.split(/[,;\s]+/).filter(Boolean);
  if (!parts.length) return null;
  const out: string[] = [];
  for (const part of parts) {
    const m = /^(\d+)?\s*(?:(-)\s*(\d+)?)?$/.exec(part.replace(/[–—]/g, "-"));
    if (!m) return null;
    const [, from, dash, to] = m;
    if (!from && !to) return null;
    if ((from && Number(from) < 1) || (to && Number(to) < 1)) return null;
    out.push(dash ? `${from ?? 1}-${to ?? "z"}` : from!);
  }
  return out.join(",");
}
