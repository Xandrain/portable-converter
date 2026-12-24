// "pandoc" engine: Markdown to HTML, DOCX, ODT, RTF and text, and DOCX, ODT, RTF and
// HTML to Markdown, with pandoc.wasm in a Web Worker.
import { outputExtension } from "../formats";
import { stem } from "../output";
import { pandocOptions } from "./pandocOptions";
import type { PandocRequest, PandocResponse } from "./pandoc.worker";
import { ConversionError, type Engine, type EngineContext, type OutputFile, type Task } from "./types";
import { t } from "../i18n";
import { Runner } from "../worker";

declare const __PANDOC_WASM__: string;

const pandoc = new Runner<PandocRequest, PandocResponse>(
  () => new Worker(new URL("./pandoc.worker.ts", import.meta.url), { type: "module" }),
  () => t("The document engine stopped."),
);

export const pandocEngine: Engine = {
  id: "pandoc",
  label: "Pandoc",
  concurrency: 1,
  async convert(task: Task, ctx: EngineContext): Promise<OutputFile[]> {
    ctx.progress(null);
    const inFile = `input.${task.inputFormat}`;
    const outFile = `output${outputExtension(task.outputFormat)}`;
    const options = pandocOptions(task.inputFormat, task.outputFormat, inFile, outFile, stem(task.file.name));
    const request: PandocRequest = {
      wasmURL: new URL(__PANDOC_WASM__, location.origin).href,
      options,
      files: { [inFile]: task.file },
    };
    const read = (m: PandocResponse) => {
      if ("error" in m) throw new ConversionError(`Pandoc: ${m.error}`);
      return m.data;
    };
    const data = await pandoc.run(request, read, { signal: ctx.signal });
    return [{ name: stem(task.file.name) + outputExtension(task.outputFormat), data: new Blob([data as BlobPart]) }];
  },
};
