// Optimise an SVG (images/optimize-svg/) with svgo.
import { optimize, type Config } from "svgo/browser";
import { showCompare } from "../toolkit/compare";
import { formatSize, mountTool, type ToolOutput } from "../toolkit/tool";
import { Told } from "../errors";
import { t } from "../i18n";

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

function optimized(text: string, path: string, s: Parameters<typeof svgoConfig>[0]): string {
  try {
    return optimize(text, { path, ...svgoConfig(s) }).data;
  } catch (err) {
    throw new Told(t("This file is not a valid SVG drawing."), { cause: err });
  }
}

mountTool({
  id: "optimize-svg",
  accepts: ["svg"],
  zipName: "optimized-svg.zip",
  settings: () => ({ precision: Number(precision.value), keepIds: keepIds.checked }),
  async run(file, s): Promise<ToolOutput[]> {
    const text = await file.text();
    const data = optimized(text, file.name, s);
    if (data.length >= text.length) return [{ name: file.name, blob: file, unchanged: true }];
    return [{ name: file.name, blob: new Blob([data], { type: "image/svg+xml" }) }];
  },
  finished(results) {
    const first = results.find((r) => !r.outputs[0].unchanged);
    showCompare(compare, first?.file ?? null, first?.outputs[0].blob ?? null, first ? `${first.file.name}: ${formatSize(first.file.size)} → ${formatSize(first.outputs[0].blob.size)}` : "");
  },
});
