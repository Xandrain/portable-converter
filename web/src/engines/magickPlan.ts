// What ImageMagick must do for one image conversion: the same choices as the desktop
// app's MagickAdapter.build_command (adapters/magick.py), as plain data so that it can
// be sent to the worker and tested without WebAssembly.
import { engineValue, maxEdge, type ConversionSettings } from "../settings";

export const ICO_SIZES = "256,128,64,48,32,16";

export interface MagickPlan {
  output: string;
  /** Shrink so the longest side is at most this (never enlarge), or null. */
  maxEdge: number | null;
  /** Flatten transparency onto white (formats without alpha). */
  flatten: boolean;
  quality: number | null;
  /** Format-specific defines, e.g. ["PNG", "compression-level", "6"]. */
  defines: [string, string, string][];
  /** TIFF / PDF compression: "LZW", "Zip", "JPEG", or null. */
  compression: string | null;
}

export function magickPlan(output: string, s: ConversionSettings): MagickPlan {
  const plan: MagickPlan = {
    output,
    maxEdge: maxEdge(s),
    flatten: ["jpg", "pdf", "bmp"].includes(output),
    quality: ["jpg", "webp", "pdf"].includes(output) ? Number(engineValue("image_quality", s.quality)) : null,
    defines: [],
    compression: null,
  };
  if (output === "ico") {
    plan.maxEdge = Math.min(plan.maxEdge ?? 256, 256);
    plan.defines.push(["ICON", "auto-resize", ICO_SIZES]);
  } else if (output === "jpg") {
    plan.defines.push(["JPEG", "sampling-factor", s.quality === "high" ? "1x1" : "4:2:0"]);
  } else if (output === "png") {
    plan.defines.push(["PNG", "compression-level", String(engineValue("png_level", s.compression))]);
  } else if (output === "webp") {
    plan.defines.push(["WEBP", "method", String(engineValue("webp_method", s.compression))]);
  } else if (output === "tiff") {
    plan.compression = String(engineValue("tiff_compress", s.compression));
  } else if (output === "pdf") {
    plan.compression = "JPEG";
  }
  return plan;
}

/** ImageMagick format name of an output format id. */
export const MAGICK_FORMAT: Record<string, string> = {
  jpg: "JPEG",
  png: "PNG",
  webp: "WEBP",
  tiff: "TIFF",
  bmp: "BMP",
  gif: "GIF",
  ico: "ICO",
  pdf: "PDF",
};
