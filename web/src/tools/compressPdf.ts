// Compress a PDF (pdf/compress/) with Ghostscript.
import wasmUrl from "../../node_modules/@bentopdf/gs-wasm/assets/gs.wasm?url";
import { isCached, mountTool, type ToolOutput } from "../toolkit/tool";
import type { GsMessage, GsRequest } from "./gs.worker";
import { t } from "../i18n";
import { Runner } from "../worker";

const level = document.getElementById("cmb-level") as HTMLSelectElement;

/** -dPDFSETTINGS of each level: spec/settings.json "gs_pdfsettings", as in the Windows app. */
export const PRESETS: Record<string, string> = { high: "/printer", medium: "/ebook", small: "/screen" };

const ghostscript = new Runner<GsRequest, GsMessage>(
  () => new Worker(new URL("./gs.worker.ts", import.meta.url), { type: "module" }),
  () => t("Ghostscript stopped (not enough memory?)."),
);

mountTool({
  id: "compress-pdf",
  accepts: ["pdf"],
  zipName: "compressed-pdf.zip",
  engine: { size: "15 MB", cached: () => isCached(new URL(wasmUrl, location.href).href) },
  settings: () => ({ preset: PRESETS[level.value] }),
  run(file, s, progress, signal): Promise<ToolOutput[]> {
    progress(null);
    const read = (m: GsMessage): ToolOutput[] | undefined => {
      if (m.kind === "error") throw new Error(m.error);
      if (m.kind === "done") {
        const blob = new Blob([m.data as BlobPart], { type: "application/pdf" });
        const caution = m.damaged ? t("This PDF is damaged: check the result.") : undefined;
        // Already as small as Ghostscript can make it: keep the original.
        return blob.size >= file.size ? [{ name: file.name, blob: file, unchanged: true, caution }] : [{ name: file.name, blob, caution }];
      }
      progress(m.page / m.pages);
    };
    return ghostscript.run({ file, preset: s.preset }, read, { signal, close: true });
  },
});
