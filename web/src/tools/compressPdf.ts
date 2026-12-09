// Compress a PDF (pdf/compress/) with Ghostscript.
import wasmUrl from "../../node_modules/@bentopdf/gs-wasm/assets/gs.wasm?url";
import { isCached, mountTool, type ToolOutput } from "../toolkit/tool";
import type { GsMessage, GsRequest } from "./gs.worker";
import { t } from "../i18n";

const level = document.getElementById("cmb-level") as HTMLSelectElement;

/** -dPDFSETTINGS of each level: spec/settings.json "gs_pdfsettings", as in the Windows app. */
export const PRESETS: Record<string, string> = { high: "/printer", medium: "/ebook", small: "/screen" };

mountTool({
  id: "compress-pdf",
  accepts: ["pdf"],
  zipName: "compressed-pdf.zip",
  engine: { size: "15 MB", cached: () => isCached(new URL(wasmUrl, location.href).href) },
  settings: () => ({ preset: PRESETS[level.value] }),
  run(file, s, progress): Promise<ToolOutput[]> {
    progress(null);
    const worker = new Worker(new URL("./gs.worker.ts", import.meta.url), { type: "module" });
    return new Promise<ToolOutput[]>((resolve, reject) => {
      worker.onmessage = (e: MessageEvent<GsMessage>) => {
        const m = e.data;
        if (m.kind === "progress") progress(m.page / m.pages);
        else if (m.kind === "error") reject(new Error(m.error));
        else {
          const blob = new Blob([m.data as BlobPart], { type: "application/pdf" });
          // Already as small as Ghostscript can make it: keep the original.
          resolve(blob.size >= file.size ? [{ name: file.name, blob: file, unchanged: true }] : [{ name: file.name, blob }]);
        }
      };
      worker.onerror = (e) => reject(new Error(e.message || t("Ghostscript stopped (not enough memory?).")));
      worker.postMessage({ file, preset: s.preset } satisfies GsRequest);
    }).finally(() => worker.terminate());
  },
});
