// Compress an image: decode with the browser (which applies the EXIF rotation), resize
// with jSquash's Lanczos, encode with MozJPEG, libwebp, libavif or OxiPNG (jSquash,
// Apache-2.0). Each encoder is loaded the first time it is needed.
import { fitInside, type CompressRequest, type CompressResult } from "./compressPlan";

async function decode(file: Blob, type: string): Promise<ImageData> {
  try {
    const bitmap = await createImageBitmap(file);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  } catch {
    // The browser cannot read it (AVIF in an older browser): jSquash's decoders.
    const buffer = await file.arrayBuffer();
    const decoded =
      type === "avif" ? await (await import("@jsquash/avif/decode")).default(buffer)
      : type === "webp" ? await (await import("@jsquash/webp/decode")).default(buffer)
      : await (await import("@jsquash/jpeg/decode")).default(buffer);
    if (!decoded) throw new Error("This image cannot be read.");
    return decoded as ImageData;
  }
}

function flattenOnWhite(image: ImageData): void {
  const p = image.data;
  for (let i = 0; i < p.length; i += 4) {
    const a = p[i + 3];
    if (a === 255) continue;
    const k = a / 255;
    p[i] = Math.round(p[i] * k + 255 * (1 - k));
    p[i + 1] = Math.round(p[i + 1] * k + 255 * (1 - k));
    p[i + 2] = Math.round(p[i + 2] * k + 255 * (1 - k));
    p[i + 3] = 255;
  }
}

async function encode(image: ImageData, req: CompressRequest): Promise<ArrayBuffer> {
  const { format, quality } = req.plan;
  switch (format) {
    case "jpg":
      return (await import("@jsquash/jpeg/encode")).default(image, { quality });
    case "webp":
      return (await import("@jsquash/webp/encode")).default(image, { quality, method: 6 });
    case "avif":
      return (await import("@jsquash/avif/encode")).default(image, { quality, speed: 6 });
    case "png": {
      const optimise = (await import("@jsquash/oxipng/optimise")).default;
      return optimise(image, { level: 3, interlace: false });
    }
  }
}

self.onmessage = async (event: MessageEvent<CompressRequest>) => {
  const req = event.data;
  try {
    let image = await decode(req.file, req.inputType);
    const { width, height } = fitInside(image.width, image.height, req.plan.maxSide);
    if (width !== image.width || height !== image.height) {
      const resize = (await import("@jsquash/resize")).default;
      image = await resize(image, { width, height, method: "lanczos3", premultiply: true, linearRGB: true });
    }
    // JPEG has no transparency: transparent pixels go on white, not on black.
    if (req.plan.format === "jpg") flattenOnWhite(image);
    const data = await encode(image, req);
    const result: CompressResult = { ok: true, data, width, height };
    (self as unknown as Worker).postMessage(result, [data]);
  } catch (err) {
    const message = err instanceof Error ? err.message : typeof err === "object" && err && "message" in err ? String(err.message) : "";
    const result: CompressResult = { ok: false, error: message || "This image cannot be read." };
    (self as unknown as Worker).postMessage(result);
  }
};
