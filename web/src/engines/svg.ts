// "svg" and "svg+image" engines: the browser renders the SVG to PNG (instead of resvg
// on desktop); ImageMagick then makes the other formats and applies the Resolution
// setting, as adapters/svg.py does.
import { maxEdge } from "../settings";
import { runMagick, single } from "./image";
import { ConversionError, type Engine, type EngineContext, type OutputFile, type Task } from "./types";
import { t } from "../i18n";

const ICO_RENDER_WIDTH = 256;
const DEFAULT_SIZE = { width: 300, height: 150 }; // CSS default for a replaced element
const MAX_SIDE = 16384; // canvas limit of most browsers

/** Pixel size of an SVG from its width/height attributes, else its viewBox. */
export function svgSize(text: string): { width: number; height: number } {
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  const root = doc.documentElement;
  if (root.nodeName !== "svg") throw new ConversionError(t("This file is not a valid SVG drawing."));
  const px = (value: string | null): number | null => {
    if (!value || value.trim().endsWith("%")) return null;
    const match = /^\s*([\d.]+)\s*(px|pt|mm|cm|in)?\s*$/.exec(value);
    if (!match) return null;
    const factor = { px: 1, pt: 4 / 3, mm: 96 / 25.4, cm: 96 / 2.54, in: 96 }[match[2] ?? "px"] ?? 1;
    return Number(match[1]) * factor;
  };
  const viewBox = (root.getAttribute("viewBox") ?? "").split(/[\s,]+/).map(Number);
  const vb = viewBox.length === 4 && viewBox[2] > 0 && viewBox[3] > 0 ? { width: viewBox[2], height: viewBox[3] } : null;
  let width = px(root.getAttribute("width"));
  let height = px(root.getAttribute("height"));
  if (width && !height) height = vb ? (width * vb.height) / vb.width : width;
  if (height && !width) width = vb ? (height * vb.width) / vb.height : height;
  if (!width || !height) ({ width, height } = vb ?? DEFAULT_SIZE);
  return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) };
}

async function renderPng(task: Task): Promise<Uint8Array> {
  const text = await task.file.text();
  let { width, height } = svgSize(text);
  if (task.outputFormat === "ico") {
    height = Math.round((height * ICO_RENDER_WIDTH) / width);
    width = ICO_RENDER_WIDTH;
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  width = Math.max(1, Math.round(width * scale));
  height = Math.max(1, Math.round(height * scale));

  const url = URL.createObjectURL(new Blob([text], { type: "image/svg+xml" }));
  try {
    const img = new Image(width, height);
    img.decoding = "async";
    img.src = url;
    try {
      await img.decode();
    } catch {
      throw new ConversionError(t("The browser could not draw this SVG."));
    }
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new ConversionError(t("Canvas is not available in this browser."));
    ctx.drawImage(img, 0, 0, width, height);
    const blob = await canvas.convertToBlob({ type: "image/png" });
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function convert(task: Task, ctx: EngineContext): Promise<OutputFile[]> {
  ctx.progress(null);
  const png = await renderPng(task);
  const needsMagick = task.outputFormat !== "png" || maxEdge(task.settings) !== null;
  return single(task, needsMagick ? await runMagick(png, task.outputFormat, task, ctx.signal) : png);
}

export const svgEngine: Engine = { id: "svg", label: "SVG", concurrency: 2, convert };
export const svgImageEngine: Engine = { id: "svg+image", label: "SVG + ImageMagick", concurrency: 2, convert };
