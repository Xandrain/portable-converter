// Video to GIF (media/to-gif/).
// Not exported by the package: its URL tells whether gifski is already cached.
import gifskiWasm from "../../node_modules/gifski-wasm/pkg/gifski_wasm_bg.wasm?url";
import { stem } from "../output";
import { parseTime } from "../settings";
import { formatSize, isCached, mountTool, type ToolOutput } from "../toolkit/tool";
import type { GifMessage, GifRequest } from "./gif.worker";
import { formatNumber, t } from "../i18n";
import { BadSetting, lengthText, Told } from "../errors";
import { Runner } from "../worker";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const width = $<HTMLSelectElement>("cmb-width");
const fps = $<HTMLSelectElement>("cmb-fps");
const quality = $<HTMLSelectElement>("cmb-quality");

function times() {
  const error = $("time-error");
  error.hidden = true;
  const [start, end] = ["time-start", "time-end"].map((id) => {
    const field = $<HTMLInputElement>(id);
    try {
      return parseTime(field.value);
    } catch {
      error.textContent = t("Type times like 5, 0:05 or 1:02.5.");
      error.hidden = false;
      throw new BadSetting(error.textContent, field);
    }
  });
  return { start, end };
}

const maker = new Runner<GifRequest, GifMessage>(
  () => new Worker(new URL("./gif.worker.ts", import.meta.url), { type: "module" }),
  () => t("The GIF maker stopped (not enough memory? Try a smaller width)."),
);

mountTool({
  id: "video-to-gif",
  accepts: ["mp4", "m4v", "mov", "mkv", "webm"],
  zipName: "gifs.zip",
  totals: false,
  engine: { size: "0.7 MB", cached: () => isCached(new URL(gifskiWasm, location.href).href) },
  settings: () => ({ ...times(), width: Number(width.value), fps: Number(fps.value), quality: Number(quality.value) }),
  run(file, s, progress, signal): Promise<ToolOutput[]> {
    const read = (m: GifMessage): ToolOutput[] | undefined => {
      if (m.kind === "error") throw m.vars?.duration ? new Told(lengthText(m.vars.duration)) : m.vars ? new Told(t(m.error, m.vars)) : new Error(m.error);
      if (m.kind === "done") {
        const blob = new Blob([m.data as BlobPart], { type: "image/gif" });
        return [{ name: `${stem(file.name)}.gif`, blob, note: t("{frames} frames, {seconds} s, {size}", { frames: m.frames, seconds: formatNumber(m.seconds, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), size: formatSize(blob.size) }) }];
      }
      progress(m.value);
    };
    return maker.run({ file, ...s }, read, { signal, close: true });
  },
});
