// Compress an image (images/compress/).
import { showCompare } from "../toolkit/compare";
import { formatSize, mountTool, renamed, type ToolOutput } from "../toolkit/tool";
import { INPUTS, inputType, MIME, planFor, type CompressRequest, type CompressResult, type ImageOut, type Level } from "./compressPlan";
import { t, translateMessage } from "../i18n";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const format = $<HTMLSelectElement>("cmb-format");
const level = $<HTMLSelectElement>("cmb-level");
const maxSide = $<HTMLSelectElement>("cmb-size");
const levelHint = $("level-hint");
const compare = $("compare");

let worker: Worker | null = null;

function compress(file: File, req: Omit<CompressRequest, "file">): Promise<ArrayBuffer> {
  worker ??= new Worker(new URL("./compress.worker.ts", import.meta.url), { type: "module" });
  const w = worker;
  return new Promise((resolve, reject) => {
    w.onmessage = (e: MessageEvent<CompressResult>) => (e.data.ok ? resolve(e.data.data) : reject(new Error(translateMessage(e.data.error))));
    w.onerror = (e) => {
      worker?.terminate();
      worker = null;
      reject(new Error(e.message || t("The encoder stopped (not enough memory?).")));
    };
    w.postMessage({ ...req, file } satisfies CompressRequest);
  });
}

const updateHint = () => {
  levelHint.textContent = format.value === "png" ? t("PNG stays lossless: the pixels are kept exactly, only the file gets smaller.") : "";
  levelHint.hidden = !levelHint.textContent;
};
format.addEventListener("change", updateHint);

mountTool({
  id: "compress-image",
  accepts: INPUTS,
  zipName: "compressed-images.zip",
  settings: () => ({ target: format.value as ImageOut | "same", level: level.value as Level, maxSide: Number(maxSide.value) }),
  async run(file, s, progress): Promise<ToolOutput[]> {
    progress(null);
    const input = inputType(file.name);
    const plan = planFor(input, s.target, s.level, s.maxSide);
    const data = await compress(file, { inputType: input, plan });
    const blob = new Blob([data], { type: MIME[plan.format] });
    // Same format and size, and the original is already smaller: keep the original.
    if (plan.format === input && !s.maxSide && blob.size >= file.size) {
      return [{ name: file.name, blob: file, unchanged: true }];
    }
    return [{ name: renamed(file.name, plan.format), blob }];
  },
  finished(results) {
    const first = results.find((r) => !r.outputs[0].unchanged);
    showCompare(
      compare,
      first?.file ?? null,
      first?.outputs[0].blob ?? null,
      first ? t("{name}: {before} → {after}", { name: first.file.name, before: formatSize(first.file.size), after: formatSize(first.outputs[0].blob.size) }) : "",
    );
  },
});
updateHint();
