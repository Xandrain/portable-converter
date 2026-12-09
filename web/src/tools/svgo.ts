// Optimise an SVG (images/optimize-svg/) with svgo.
import { optimize, type Config } from "svgo/browser";
import { showCompare } from "../toolkit/compare";
import { formatSize, mountTool, type ToolOutput } from "../toolkit/tool";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const precision = $<HTMLSelectElement>("cmb-precision");
const keepIds = $<HTMLInputElement>("chk-ids");
const compare = $("compare");

export function svgoConfig(s: { precision: number; keepIds: boolean }): Config {
  return {
    multipass: true,
    floatPrecision: s.precision,
    plugins: [
      {
        name: "preset-default",
        params: { overrides: s.keepIds ? { cleanupIds: false, inlineStyles: false, minifyStyles: false } : {} },
      },
    ],
  };
}

mountTool({
  id: "optimize-svg",
  accepts: ["svg"],
  zipName: "optimized-svg.zip",
  settings: () => ({ precision: Number(precision.value), keepIds: keepIds.checked }),
  async run(file, s): Promise<ToolOutput[]> {
    const text = await file.text();
    const { data } = optimize(text, { path: file.name, ...svgoConfig(s) });
    if (data.length >= text.length) return [{ name: file.name, blob: file, unchanged: true }];
    return [{ name: file.name, blob: new Blob([data], { type: "image/svg+xml" }) }];
  },
  finished(results) {
    const first = results.find((r) => !r.outputs[0].unchanged);
    showCompare(compare, first?.file ?? null, first?.outputs[0].blob ?? null, first ? `${first.file.name}: ${formatSize(first.file.size)} → ${formatSize(first.outputs[0].blob.size)}` : "");
  },
});
