// PDF to Word (pdf/to-word/).
import { stem } from "../output";
import { isCached, mountTool, type ToolOutput } from "../toolkit/tool";
import type { DocxMessage, DocxRequest } from "./pdf2docx.worker";
import { t, tn, translateMessage } from "../i18n";

declare const __PYODIDE_BASE__: string;
declare const __PYODIDE_WHEELS__: string[];

const password = document.getElementById("txt-password") as HTMLInputElement;
const status = document.getElementById("summary")!;

let worker: Worker | null = null;

mountTool({
  id: "pdf-to-word",
  accepts: ["pdf"],
  zipName: "word.zip",
  totals: false,
  heavy: true,
  engine: { size: "55 MB (Python and pdf2docx)", cached: () => isCached(new URL(`${__PYODIDE_BASE__}pyodide.asm.wasm`, location.href).href) },
  settings: () => ({ password: password.value }),
  run(file, s, progress): Promise<ToolOutput[]> {
    progress(null);
    worker ??= new Worker(new URL("./pdf2docx.worker.ts", import.meta.url), { type: "module" });
    const w = worker;
    return new Promise((resolve, reject) => {
      w.onmessage = (e: MessageEvent<DocxMessage>) => {
        const m = e.data;
        if (m.kind === "status") status.textContent = translateMessage(m.text);
        else if (m.kind === "progress") progress(m.value);
        else if (m.kind === "error") reject(new Error(translateMessage(m.error)));
        else {
          const blob = new Blob([m.data as BlobPart], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
          resolve([{ name: `${stem(file.name)}.docx`, blob, note: tn(m.pages, "{n} page", "{n} pages") }]);
        }
      };
      w.onerror = (e) => {
        w.terminate();
        worker = null;
        reject(new Error(e.message || t("Python stopped (not enough memory?).")));
      };
      w.postMessage({ file, password: s.password, wheels: __PYODIDE_WHEELS__ } satisfies DocxRequest);
    });
  },
});
