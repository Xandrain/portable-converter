// "pandoc" engine: Markdown to HTML, DOCX, ODT, RTF and text, and DOCX, ODT, RTF and
// HTML to Markdown, with pandoc.wasm in a Web Worker.
import { outputExtension } from "../formats";
import { stem } from "../output";
import { pandocOptions } from "./pandocOptions";
import type { PandocRequest, PandocResponse } from "./pandoc.worker";
import { ConversionError, type Engine, type EngineContext, type OutputFile, type Task } from "./types";
import { t } from "../i18n";
import { Told } from "../errors";

declare const __PANDOC_WASM__: string;

let worker: Worker | null = null;
let next = 1;
const pending = new Map<number, { resolve: (d: Uint8Array) => void; reject: (e: Error) => void }>();

function getWorker(): Worker {
  if (worker) return worker;
  const w = new Worker(new URL("./pandoc.worker.ts", import.meta.url), { type: "module" });
  w.onmessage = (event: MessageEvent<PandocResponse>) => {
    const job = pending.get(event.data.id);
    if (!job) return;
    pending.delete(event.data.id);
    if ("error" in event.data) job.reject(new ConversionError(`Pandoc: ${event.data.error}`));
    else job.resolve(event.data.data);
  };
  w.onerror = () => {
    for (const job of pending.values()) job.reject(new Told(t("The document engine stopped.")));
    pending.clear();
    worker = null;
  };
  return (worker = w);
}

function stop(): void {
  worker?.terminate();
  worker = null;
  for (const job of pending.values()) job.reject(new DOMException("Canceled", "AbortError") as unknown as Error);
  pending.clear();
}

export const pandocEngine: Engine = {
  id: "pandoc",
  label: "Pandoc",
  concurrency: 1,
  async convert(task: Task, ctx: EngineContext): Promise<OutputFile[]> {
    ctx.progress(null);
    const inFile = `input.${task.inputFormat}`;
    const outFile = `output${outputExtension(task.outputFormat)}`;
    const options = pandocOptions(task.inputFormat, task.outputFormat, inFile, outFile, stem(task.file.name));
    const id = next++;
    const request: PandocRequest = {
      id,
      wasmURL: new URL(__PANDOC_WASM__, location.origin).href,
      options,
      files: { [inFile]: task.file },
    };
    const onAbort = () => stop();
    ctx.signal.addEventListener("abort", onAbort, { once: true });
    try {
      const data = await new Promise<Uint8Array>((resolve, reject) => {
        pending.set(id, { resolve, reject });
        getWorker().postMessage(request);
      });
      return [{ name: stem(task.file.name) + outputExtension(task.outputFormat), data: new Blob([data as BlobPart]) }];
    } finally {
      ctx.signal.removeEventListener("abort", onAbort);
    }
  },
};
