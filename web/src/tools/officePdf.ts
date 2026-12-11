// Office to PDF (pdf/from-office/) and Markdown to PDF (pdf/from-markdown/), chosen by
// <main data-tool>: LibreOffice, after Pandoc for Markdown (as in the Windows app).
import { markdownPdfEngine, OFFICE_SIZE, officeCacheKey, officeConvert } from "../engines/office";
import type { Task } from "../engines/types";
import { stem } from "../output";
import type { ConversionSettings } from "../settings";
import { extensionOf, formatSize, isCached, mountTool, type ToolOutput } from "../toolkit/tool";
import { t } from "../i18n";

const status = document.getElementById("summary")!;
const markdown = document.querySelector("main")!.dataset.tool === "markdown";
const password = document.getElementById("txt-password") as HTMLInputElement | null;

export const OFFICE_INPUTS = ["docx", "doc", "odt", "rtf", "txt", "html", "htm", "pptx", "ppt", "odp", "xlsx", "xls", "ods", "csv"];

const pdf = (data: Uint8Array | Blob) => new Blob([data as BlobPart], { type: "application/pdf" });
/** A new file, not a smaller or bigger version of the input: show its size only. */
const result = (file: File, blob: Blob): ToolOutput[] => [{ name: `${stem(file.name)}.pdf`, blob, note: `PDF, ${formatSize(blob.size)}` }];
const show = (text: string) => (status.textContent = text);

mountTool({
  id: markdown ? "markdown-pdf" : "office-pdf",
  accepts: markdown ? ["md", "markdown"] : OFFICE_INPUTS,
  zipName: markdown ? "markdown-pdf.zip" : "office-pdf.zip",
  totals: false,
  heavy: true,
  engine: { size: markdown ? "136 MB (Pandoc and LibreOffice)" : OFFICE_SIZE, cached: () => isCached(officeCacheKey()) },
  settings: () => ({ password: password?.value ?? "" }),
  async run(file, s, progress): Promise<ToolOutput[]> {
    progress(null);
    if (markdown) {
      show(t("Writing the document with Pandoc…"));
      const task: Task = { id: 0, file, folder: "", inputFormat: "md", outputFormat: "pdf", settings: {} as ConversionSettings };
      const [out] = await markdownPdfEngine.convert(task, { progress, signal: new AbortController().signal });
      return result(file, pdf(out.data));
    }
    const ext = extensionOf(file.name);
    const data = await officeConvert(file, ext === "htm" ? "html" : ext, "pdf", { password: s.password, status: show });
    return result(file, pdf(data));
  },
});
