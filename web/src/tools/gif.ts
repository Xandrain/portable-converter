// Video to GIF (media/to-gif/).
// Not exported by the package: its URL tells whether gifski is already cached.
import gifskiWasm from "../../node_modules/gifski-wasm/pkg/gifski_wasm_bg.wasm?url";
import { stem } from "../output";
import { parseTime } from "../settings";
import { formatSize, isCached, mountTool, type ToolOutput } from "../toolkit/tool";
import type { GifMessage, GifRequest } from "./gif.worker";
import { formatNumber, t, translateMessage } from "../i18n";
import { Told } from "../errors";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const width = $<HTMLSelectElement>("cmb-width");
const fps = $<HTMLSelectElement>("cmb-fps");
const quality = $<HTMLSelectElement>("cmb-quality");

function times() {
  const error = $("time-error");
  error.hidden = true;
  try {
    return { start: parseTime($<HTMLInputElement>("time-start").value), end: parseTime($<HTMLInputElement>("time-end").value) };
  } catch {
    error.textContent = t("Type times like 5, 0:05 or 1:02.5.");
    error.hidden = false;
    throw new Told(error.textContent);
  }
}

mountTool({
  id: "video-to-gif",
  accepts: ["mp4", "m4v", "mov", "mkv", "webm"],
  zipName: "gifs.zip",
  totals: false,
  engine: { size: "0.7 MB", cached: () => isCached(new URL(gifskiWasm, location.href).href) },
  settings: () => ({ ...times(), width: Number(width.value), fps: Number(fps.value), quality: Number(quality.value) }),
  run(file, s, progress): Promise<ToolOutput[]> {
    const worker = new Worker(new URL("./gif.worker.ts", import.meta.url), { type: "module" });
    return new Promise<ToolOutput[]>((resolve, reject) => {
      worker.onmessage = (e: MessageEvent<GifMessage>) => {
        const m = e.data;
        if (m.kind === "progress") progress(m.value);
        else if (m.kind === "error") reject(new Error(m.vars ? t(m.error, m.vars) : translateMessage(m.error)));
        else {
          const blob = new Blob([m.data as BlobPart], { type: "image/gif" });
          resolve([{ name: `${stem(file.name)}.gif`, blob, note: t("{frames} frames, {seconds} s, {size}", { frames: m.frames, seconds: formatNumber(m.seconds, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), size: formatSize(blob.size) }) }]);
        }
      };
      worker.onerror = (e) => reject(new Error(e.message || t("The GIF maker stopped (not enough memory? Try a smaller width).")));
      worker.postMessage({ file, ...s } satisfies GifRequest);
    }).finally(() => worker.terminate());
  },
});
