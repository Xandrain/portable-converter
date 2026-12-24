// What ImageMagick must do for one image conversion: the same choices as the desktop
// app's MagickAdapter.build_command (adapters/magick.py), as plain data so that it can
// be sent to the worker and tested without WebAssembly.
import { engineValue, maxEdge, type ConversionSettings } from "../settings";

export const ICO_SIZES = "256,128,64,48,32,16";

export interface MagickPlan {
  output: string;
  /** Which picture of the file: a page of a TIFF; 0 is also the first frame of an animation. */
  frame: number;
  /** Convert the whole animation (GIF and WebP), not one frame. */
  animated: boolean;
  /** Shrink so the longest side is at most this (never enlarge), or null. */
  maxEdge: number | null;
  /** Flatten transparency onto white (formats without alpha). */
  flatten: boolean;
  quality: number | null;
  /** Format-specific defines, e.g. ["PNG", "compression-level", "6"]. */
  defines: [string, string, string][];
  /** TIFF / PDF compression: "LZW", "Zip", "JPEG", or null. */
  compression: string | null;
  /**
   * JPEG, WebP and PNG are encoded by jSquash (MozJPEG, libwebp, OxiPNG: smaller files
   * at the same quality); ImageMagick still reads, turns and resizes the image. Null
   * for the other formats, written by ImageMagick.
   */
  jsquash: JsquashPlan | null;
  /**
   * Remove EXIF (camera, GPS, date), XMP, IPTC and comments; the colour profile stays and
   * the picture is turned upright first, so nothing visible changes.
   */
  stripMetadata: boolean;
}

export type JsquashPlan =
  | { codec: "jpeg"; quality: number; chromaSubsample: 1 | 2 }
  | { codec: "webp"; quality: number; method: number }
  | { codec: "oxipng"; level: number };

/** OxiPNG level for the Compression setting (6 is far slower for little gain). */
const OXIPNG_LEVEL: Record<string, number> = { fast: 1, balanced: 2, maximum: 4 };

export function magickPlan(output: string, s: ConversionSettings): MagickPlan {
  const plan: MagickPlan = {
    output,
    frame: 0,
    animated: false,
    maxEdge: maxEdge(s),
    flatten: ["jpg", "pdf", "bmp"].includes(output),
    quality: ["jpg", "webp", "pdf"].includes(output) ? Number(engineValue("image_quality", s.quality)) : null,
    defines: [],
    compression: null,
    jsquash: null,
    stripMetadata: !s.keepMetadata,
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
    // For Zip, quality is its effort (40 is zlib's level 4): five times faster than 70, 7 % bigger.
    plan.quality = s.compression === "maximum" ? 70 : 40;
  } else if (output === "pdf") {
    plan.compression = "JPEG";
  }
  if (output === "jpg") plan.jsquash = { codec: "jpeg", quality: plan.quality!, chromaSubsample: s.quality === "high" ? 1 : 2 };
  if (output === "webp") plan.jsquash = { codec: "webp", quality: plan.quality!, method: Number(engineValue("webp_method", s.compression)) };
  if (output === "png") plan.jsquash = { codec: "oxipng", level: OXIPNG_LEVEL[s.compression] ?? 2 };
  // jSquash encodes bare pixels: whatever metadata there was is lost. ImageMagick keeps it.
  if (s.keepMetadata) plan.jsquash = null;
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
