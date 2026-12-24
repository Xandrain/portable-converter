// "image" engine: raster images with ImageMagick compiled to WebAssembly, run in Web
// Workers. The 16 MB engine is downloaded the first time an image is converted.
import { magickPlan, type MagickPlan } from "./magickPlan";
import type { MagickRequest, MagickResponse } from "./magick.worker";
import { ConversionError, type Engine, type EngineContext, type OutputFile, type Task } from "./types";
import { outputExtension } from "../formats";
import { animation, keepsMoving } from "../inspect";
import { joinTiffs, tiffPages } from "../tiff";
import { pageName, stem } from "../output";
import { t } from "../i18n";
import { MOBILE } from "../device";
import { Told } from "../errors";

class MagickWorker {
  private readonly worker = new Worker(new URL("./magick.worker.ts", import.meta.url), { type: "module" });
  private next = 1;
  private readonly pending = new Map<number, { resolve: (d: Uint8Array) => void; reject: (e: Error) => void }>();

  constructor() {
    this.worker.onmessage = (event: MessageEvent<MagickResponse>) => {
      const job = this.pending.get(event.data.id);
      if (!job) return;
      this.pending.delete(event.data.id);
      if ("error" in event.data) job.reject(new ConversionError(`ImageMagick: ${event.data.error}`));
      else job.resolve(event.data.data);
    };
    this.worker.onerror = () => {
      for (const job of this.pending.values()) job.reject(new Told(t("The image engine stopped.")));
      this.pending.clear();
    };
  }

  run(data: Uint8Array, plan: MagickPlan): Promise<Uint8Array> {
    const id = this.next++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ id, data, plan } satisfies MagickRequest, [data.buffer]);
    });
  }

  terminate(): void {
    this.worker.terminate();
  }
}

/** A few workers, each converting one image at a time. */
class MagickPool {
  private readonly idle: MagickWorker[] = [];
  private created = 0;
  private readonly waiting: ((w: MagickWorker) => void)[] = [];

  constructor(private readonly size: number) {}

  async run(data: Uint8Array, plan: MagickPlan, signal?: AbortSignal): Promise<Uint8Array> {
    const worker = await this.acquire();
    let aborted = false;
    const onAbort = () => {
      // A worker cannot be interrupted: replace it.
      aborted = true;
      worker.terminate();
      this.created--;
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    try {
      return await worker.run(data, plan);
    } finally {
      signal?.removeEventListener("abort", onAbort);
      if (!aborted) this.release(worker);
      else this.wake();
    }
  }

  private acquire(): Promise<MagickWorker> {
    const worker = this.idle.pop();
    if (worker) return Promise.resolve(worker);
    if (this.created < this.size) {
      this.created++;
      return Promise.resolve(new MagickWorker());
    }
    return new Promise((resolve) => this.waiting.push(resolve));
  }

  private release(worker: MagickWorker): void {
    const next = this.waiting.shift();
    if (next) next(worker);
    else this.idle.push(worker);
  }

  private wake(): void {
    const next = this.waiting.shift();
    if (next) {
      this.created++;
      next(new MagickWorker());
    }
  }
}

// Each worker holds a whole decoded image (a 48 MP photo is about 200 MB): two at most
// on a phone, whose tab is stopped far sooner than a computer's.
const CONCURRENCY = Math.max(1, Math.min(MOBILE ? 2 : 4, Math.floor((navigator.hardwareConcurrency || 2) / 2)));
export const magickPool = new MagickPool(CONCURRENCY);

/** Convert image bytes with the plan for `output` and the task's settings. */
export async function runMagick(data: Uint8Array, output: string, task: Task, signal?: AbortSignal): Promise<Uint8Array> {
  return magickPool.run(data, magickPlan(output, task.settings), signal);
}

export function single(task: Task, data: Uint8Array): OutputFile[] {
  return [{ name: stem(task.file.name) + outputExtension(task.outputFormat), data: new Blob([data as BlobPart]) }];
}

/** One PDF from one-page PDFs. */
async function joinPdfs(files: Uint8Array[]): Promise<Uint8Array> {
  const { PDFDocument } = await import("@cantoo/pdf-lib");
  const all = await PDFDocument.create();
  for (const file of files) all.addPage((await all.copyPages(await PDFDocument.load(file), [0]))[0]);
  return all.save();
}

/** The pages of a TIFF, one after the other: all decoded at once, a long scan would fill the memory. */
async function convertPages(task: Task, data: Uint8Array, plan: MagickPlan, pages: number[], ctx: EngineContext): Promise<OutputFile[]> {
  const files: Uint8Array[] = [];
  for (const frame of pages) {
    files.push(await magickPool.run(data.slice(), { ...plan, frame }, ctx.signal));
    ctx.progress(files.length / pages.length);
  }
  if (plan.output === "pdf") return single(task, await joinPdfs(files));
  if (plan.output === "tiff") return single(task, joinTiffs(files));
  const ext = outputExtension(plan.output);
  return files.map((file, i) => ({ name: pageName(stem(task.file.name), i + 1, pages.length, ext), data: new Blob([file as BlobPart]) }));
}

export const imageEngine: Engine = {
  id: "image",
  label: "ImageMagick",
  concurrency: CONCURRENCY,
  async convert(task: Task, ctx: EngineContext): Promise<OutputFile[]> {
    const data = new Uint8Array(await task.file.arrayBuffer());
    ctx.progress(null);
    const plan = magickPlan(task.outputFormat, task.settings);
    if (task.inputFormat === "tiff") {
      const pages = tiffPages(data);
      if (pages.length > 1) return convertPages(task, data, plan, pages, ctx);
      plan.frame = pages[0];
    }
    const moving = animation(data);
    plan.animated = moving !== null && keepsMoving(moving, task.inputFormat, task.outputFormat);
    return single(task, await magickPool.run(data, plan, ctx.signal));
  },
};
