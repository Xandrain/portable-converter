// Settings of "Compress an image" turned into what the encoder gets. Kept apart from
// the worker so that it can be tested.
export type ImageOut = "jpg" | "webp" | "avif" | "png";
export type Level = "high" | "balanced" | "small";

export const INPUTS = ["jpg", "jpeg", "jpe", "jfif", "png", "webp", "avif"];

/** Encoder quality for each level. AVIF reaches the same look at lower numbers. */
const QUALITY: Record<Exclude<ImageOut, "png">, Record<Level, number>> = {
  jpg: { high: 85, balanced: 75, small: 60 },
  webp: { high: 85, balanced: 75, small: 60 },
  avif: { high: 70, balanced: 55, small: 40 },
};

export interface CompressPlan {
  format: ImageOut;
  /** 0-100; unused for PNG, which stays lossless. */
  quality: number;
  /** Longest side in pixels, 0 = keep the size. */
  maxSide: number;
}

export interface CompressRequest {
  file: Blob;
  inputType: ImageOut;
  plan: CompressPlan;
}

export type CompressResult =
  | { ok: true; data: ArrayBuffer; width: number; height: number }
  | { ok: false; error: string };

/** Format of an input file from its extension. */
export function inputType(name: string): ImageOut {
  const ext = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  if (ext === "png" || ext === "webp" || ext === "avif") return ext;
  return "jpg";
}

export function planFor(input: ImageOut, target: ImageOut | "same", level: Level, maxSide: number): CompressPlan {
  const format = target === "same" ? input : target;
  return { format, quality: format === "png" ? 100 : QUALITY[format][level], maxSide };
}

/** Size that fits in maxSide × maxSide; never enlarges. */
export function fitInside(width: number, height: number, maxSide: number): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (!maxSide || longest <= maxSide) return { width, height };
  const scale = maxSide / longest;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export const MIME: Record<ImageOut, string> = { jpg: "image/jpeg", webp: "image/webp", avif: "image/avif", png: "image/png" };
