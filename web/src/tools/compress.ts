// Compress an image (images/compress/).
import { formatSize, mountTool, renamed, type ToolOutput } from "../toolkit/tool";
import { INPUTS, inputType, levelNumber, MIME, planFor, type CompressRequest, type CompressResult, type ImageOut, type Level } from "./compressPlan";
import { EXTRAS, extras, orientationOf, strip } from "./strip";
import { cutNote, inspect, stillNote } from "../inspect";
import { list, t } from "../i18n";
import { bitmapOf } from "../picture";
import { Runner } from "../worker";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const format = $<HTMLSelectElement>("cmb-format");
const level = $<HTMLSelectElement>("cmb-level");
const maxSide = $<HTMLSelectElement>("cmb-size");
const levelHint = $("level-hint");

const encoder = new Runner<CompressRequest, CompressResult>(
  () => new Worker(new URL("./compress.worker.ts", import.meta.url), { type: "module" }),
  () => t("The encoder stopped (not enough memory?)."),
);

/** The file as it is, but without its metadata, like the others; null if some would stay. */
function cleaned(bytes: Uint8Array, type: string): Blob | null {
  try {
    return new Blob([strip(bytes, { keepProfile: true, orientation: orientationOf(bytes) }) as BlobPart], { type });
  } catch {
    return null;
  }
}

const levels = [...level.options].map((option) => ({ option, name: option.text }));
const heicHint = $("heic-hint");
let inputs: ImageOut[] = [];
let heic = false;

/** Each level with its number; none for PNG, which has no quality to choose. */
function showLevels(): void {
  const target = format.value as ImageOut | "same";
  const number = (option: HTMLOptionElement) => levelNumber(inputs, target, option.value as Level);
  for (const { option, name } of levels) option.text = number(option) ? `${name} (${number(option)})` : name;
  const lossless = !number(level.options[0]);
  level.closest("label")!.hidden = lossless;
  levelHint.hidden = !lossless;
  heicHint.hidden = !heic || target !== "same";
}
format.addEventListener("change", showLevels);
showLevels();

mountTool({
  id: "compress-image",
  accepts: INPUTS,
  zipName: "compressed-images.zip",
  settings: () => ({ target: format.value as ImageOut | "same", level: level.value as Level, maxSide: Number(maxSide.value) }),
  listChanged(files) {
    inputs = files.map((file) => inputType(file.name));
    heic = files.some((file) => /\.hei[cf]$/i.test(file.name));
    showLevels();
  },
  async check(file) {
    const { animation, cut } = await inspect(file);
    return cut ? cutNote() : animation ? stillNote() : "";
  },
  async run(file, s, progress, signal): Promise<ToolOutput[]> {
    progress(null);
    const { animation } = await inspect(file);
    const input = inputType(file.name);
    const plan = planFor(input, s.target, s.level, s.maxSide);
    const read = (m: CompressResult) => {
      if (!m.ok) throw new Error(m.error);
      return m.data;
    };
    const picture = await bitmapOf(file);
    const data = await encoder.run({ picture, plan }, read, { signal, transfer: [picture] });
    const blob = new Blob([data], { type: MIME[plan.format] });
    // Same format and size, and the original is already smaller: keep its picture data.
    const bytes = new Uint8Array(await file.arrayBuffer());
    const light = plan.format === input && !s.maxSide && blob.size >= file.size ? cleaned(bytes, blob.type) : null;
    // Only the photo is kept: its video or HDR map is told, not the preview that many cameras add.
    const lost = extras(bytes).filter((x) => x !== "picture").map((x) => EXTRAS[x]);
    const caution = lost.length ? t("Also removed: {list}", { list: list(lost) }) : undefined;
    if (light) return [{ name: file.name, blob: light, unchanged: true, caution: animation ? "" : caution }];
    return [{ name: renamed(file.name, plan.format), blob, partial: !!animation, caution }];
  },
  preview: (file, { blob, unchanged, partial }) => (unchanged || partial ? "" : t("{name}: {before} → {after}", { name: file.name, before: formatSize(file.size), after: formatSize(blob.size) })),
});
