// Compress an image (images/compress/).
import { showCompare } from "../toolkit/compare";
import { formatSize, mountTool, renamed, type ToolOutput } from "../toolkit/tool";
import { INPUTS, inputType, MIME, planFor, type CompressRequest, type CompressResult, type ImageOut, type Level } from "./compressPlan";
import { orientationOf, strip } from "./strip";
import { cutNote, inspect, stillNote } from "../inspect";
import { t } from "../i18n";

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
    w.onmessage = (e: MessageEvent<CompressResult>) => (e.data.ok ? resolve(e.data.data) : reject(new Error(e.data.error)));
    w.onerror = (e) => {
      worker?.terminate();
      worker = null;
      reject(new Error(e.message || t("The encoder stopped (not enough memory?).")));
    };
    w.postMessage({ ...req, file } satisfies CompressRequest);
  });
}

/** The file as it is, but without its metadata, like the others; null if some would stay. */
async function cleaned(file: File, type: string): Promise<Blob | null> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  try {
    return new Blob([strip(bytes, { keepProfile: true, orientation: orientationOf(bytes) }) as BlobPart], { type });
  } catch {
    return null;
  }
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
  async check(file) {
    const { animation, cut } = await inspect(file);
    return cut ? cutNote() : animation ? stillNote() : "";
  },
  async run(file, s, progress): Promise<ToolOutput[]> {
    progress(null);
    const { animation } = await inspect(file);
    const input = inputType(file.name);
    const plan = planFor(input, s.target, s.level, s.maxSide);
    const data = await compress(file, { inputType: input, plan });
    const blob = new Blob([data], { type: MIME[plan.format] });
    // Same format and size, and the original is already smaller: keep its picture data.
    const light = plan.format === input && !s.maxSide && blob.size >= file.size ? await cleaned(file, blob.type) : null;
    if (light) return [{ name: file.name, blob: light, unchanged: true, caution: animation ? "" : undefined }];
    return [{ name: renamed(file.name, plan.format), blob, partial: !!animation }];
  },
  finished(results) {
    const first = results.find(({ outputs: [o] }) => !o.unchanged && !o.partial);
    showCompare(
      compare,
      first?.file ?? null,
      first?.outputs[0].blob ?? null,
      first ? t("{name}: {before} → {after}", { name: first.file.name, before: formatSize(first.file.size), after: formatSize(first.outputs[0].blob.size) }) : "",
    );
  },
});
updateHint();
