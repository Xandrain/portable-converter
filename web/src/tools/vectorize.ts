// Image to SVG (images/to-svg/).
import wasmUrl from "@visioncortex/vtracer/pkg/vtracer_wasm_bg.wasm?url";
import { showCompare } from "../toolkit/compare";
import { formatSize, isCached, mountTool, renamed, type ToolOutput } from "../toolkit/tool";
import type { VectorizeRequest, VectorizeResult } from "./vectorize.worker";
import { t } from "../i18n";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const style = $<HTMLSelectElement>("cmb-style");
const detail = $<HTMLSelectElement>("cmb-detail");
const curves = $<HTMLSelectElement>("cmb-curves");
const size = $<HTMLSelectElement>("cmb-size");
const compare = $("compare");

/** vtracer options for the choices of the page. */
export function vtracerOptions(s: { style: string; detail: string; curves: string }): Record<string, unknown> {
  const speckle = { low: 10, medium: 4, high: 2 }[s.detail] ?? 4;
  const base: Record<string, unknown> = { mode: s.curves, filterSpeckle: speckle, optimize: 1 };
  if (s.style === "bw") return { ...base, preset: "bw", clustering: "bw" };
  if (s.style === "photo") return { ...base, preset: "photo", colorPrecision: { low: 5, medium: 6, high: 8 }[s.detail], layerDifference: { low: 48, medium: 32, high: 16 }[s.detail] };
  return { ...base, preset: "poster", colorPrecision: { low: 5, medium: 6, high: 7 }[s.detail], layerDifference: { low: 32, medium: 16, high: 8 }[s.detail] };
}

let worker: Worker | null = null;
function vectorize(req: VectorizeRequest): Promise<string> {
  worker ??= new Worker(new URL("./vectorize.worker.ts", import.meta.url), { type: "module" });
  const w = worker;
  return new Promise((resolve, reject) => {
    w.onmessage = (e: MessageEvent<VectorizeResult>) => (e.data.ok ? resolve(e.data.svg) : reject(new Error(e.data.error)));
    w.onerror = (e) => {
      w.terminate();
      worker = null;
      reject(new Error(e.message || t("The tracer stopped (image too big?).")));
    };
    w.postMessage(req);
  });
}

mountTool({
  id: "image-to-svg",
  accepts: ["jpg", "jpeg", "jpe", "jfif", "png", "webp", "gif", "bmp", "avif"],
  zipName: "svg.zip",
  engine: { size: "0.7 MB", cached: () => isCached(new URL(wasmUrl, location.href).href) },
  totals: false,
  settings: () => ({ style: style.value, detail: detail.value, curves: curves.value, maxSide: Number(size.value) }),
  async run(file, s, progress): Promise<ToolOutput[]> {
    progress(null);
    const svg = await vectorize({ file, maxSide: s.maxSide, options: vtracerOptions(s) });
    const blob = new Blob([svg], { type: "image/svg+xml" });
    return [{ name: renamed(file.name, "svg"), blob, note: `SVG, ${formatSize(blob.size)}` }];
  },
  finished(results) {
    const first = results[0];
    showCompare(compare, first?.file ?? null, first?.outputs[0].blob ?? null, first ? t("{name} and its SVG", { name: first.file.name }) : "");
  },
});
