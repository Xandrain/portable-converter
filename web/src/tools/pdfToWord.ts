// PDF to Word (pdf/to-word/).
import { stem } from "../output";
import { isCached, mountTool, type ToolOutput } from "../toolkit/tool";
import type { DocxMessage, DocxRequest } from "./pdf2docx.worker";
import { t, tn, translateMessage } from "../i18n";
import { Runner } from "../worker";

declare const __PYODIDE_BASE__: string;
declare const __PYODIDE_WHEELS__: string[];

const password = document.getElementById("txt-password") as HTMLInputElement;
const status = document.getElementById("summary")!;

const python = new Runner<DocxRequest, DocxMessage>(
  () => new Worker(new URL("./pdf2docx.worker.ts", import.meta.url), { type: "module" }),
  () => t("Python stopped (not enough memory?)."),
);

mountTool({
  id: "pdf-to-word",
  accepts: ["pdf"],
  zipName: "word.zip",
  totals: false,
  heavy: true,
  engine: { size: "55 MB (Python and pdf2docx)", cached: () => isCached(new URL(`${__PYODIDE_BASE__}pyodide.asm.wasm`, location.href).href) },
  settings: () => ({ password: password.value }),
  run(file, s, progress, signal): Promise<ToolOutput[]> {
    progress(null);
    const read = (m: DocxMessage): ToolOutput[] | undefined => {
      if (m.kind === "error") throw new Error(m.error);
      if (m.kind === "done") {
        const blob = new Blob([m.data as BlobPart], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
        return [{ name: `${stem(file.name)}.docx`, blob, note: tn(m.pages, "{n} page", "{n} pages") }];
      }
      if (m.kind === "status") status.textContent = translateMessage(m.text);
      else progress(m.value);
    };
    return python.run({ file, password: s.password, wheels: __PYODIDE_WHEELS__ }, read, { signal });
  },
});
