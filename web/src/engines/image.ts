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
import { Runner } from "../worker";

// Each worker holds a whole decoded image (a 48 MP photo is about 200 MB): two at most
// on a phone, whose tab is stopped far sooner than a computer's.
const CONCURRENCY = Math.max(1, Math.min(MOBILE ? 2 : 4, Math.floor((navigator.hardwareConcurrency || 2) / 2)));
const runner = () =>
  new Runner<MagickRequest, MagickResponse>(
    () => new Worker(new URL("./magick.worker.ts", import.meta.url), { type: "module" }),
    () => t("The image engine stopped."),
  );
const pool = Array.from({ length: CONCURRENCY }, runner);
/** An animation is decoded whole: one at a time, in a worker that then gives its memory back. */
const animations = runner();

function magick(data: Uint8Array, plan: MagickPlan, signal?: AbortSignal): Promise<Uint8Array> {
  // The first free worker: the others only start when several images are converted.
  const chosen = plan.animated ? animations : pool.reduce((best, r) => (r.waiting < best.waiting ? r : best));
  const read = (m: MagickResponse) => {
    if ("error" in m) throw new ConversionError(`ImageMagick: ${m.error}`);
    return m.data;
  };
  return chosen.run({ data, plan }, read, { transfer: [data.buffer], signal, close: plan.animated });
}

/** Convert image bytes with the plan for `output` and the task's settings. */
export function runMagick(data: Uint8Array, output: string, task: Task, signal?: AbortSignal): Promise<Uint8Array> {
  return magick(data, magickPlan(output, task.settings), signal);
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
    files.push(await magick(data.slice(), { ...plan, frame }, ctx.signal));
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
    return single(task, await magick(data, plan, ctx.signal));
  },
};
