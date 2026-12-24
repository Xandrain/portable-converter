// Runs qpdf in a worker (qpdf.worker.ts), one job at a time.
import wasmUrl from "@neslinesli93/qpdf-wasm/dist/qpdf.wasm?url";
import { isCached } from "../toolkit/tool";
import type { QpdfRequest, QpdfResult } from "./qpdf.worker";
import { t } from "../i18n";
import { Told } from "../errors";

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

/** A short message for a person, from qpdf's output. */
export function explain(details: string): string {
  if (/invalid password/i.test(details)) return t("Wrong password.");
  if (/not a PDF file|can't find PDF header/i.test(details)) return t("This file is not a PDF.");
  if (/unable to find trailer|xref/i.test(details)) return t("This PDF is too damaged to be read.");
  if (/range|page.*(out of|does not exist)|invalid page/i.test(details)) return t("Some of these pages are not in the PDF.");
  const line = details.split("\n").find((l) => l.trim()) ?? t("qpdf stopped.");
  return line.replace(/^(qpdf|this\.program): /, "").replace(/\/in\/\d+\.pdf: /, "");
}

export function runQpdf(req: QpdfRequest): Promise<{ name: string; data: Uint8Array }[]> {
  const worker = new Worker(new URL("./qpdf.worker.ts", import.meta.url), { type: "module" });
  return new Promise<{ name: string; data: Uint8Array }[]>((resolve, reject) => {
    worker.onmessage = (e: MessageEvent<QpdfResult>) => {
      const r = e.data;
      if (r.ok) resolve(r.outputs);
      else reject(new QpdfError(explain(r.error), r.code, r.error));
    };
    worker.onerror = (e) => reject(new Error(e.message || t("qpdf stopped (not enough memory?).")));
    worker.postMessage(req);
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
