// Web Worker running ImageMagick (magick-wasm, Apache-2.0). One image at a time.
import {
  AlphaAction,
  CompressionMethod,
  type IMagickImage,
  ImageMagick,
  initializeImageMagick,
  MagickColor,
  MagickFormat,
  MagickGeometry,
  MagickReadSettings,
} from "@imagemagick/magick-wasm";
import wasmUrl from "@imagemagick/magick-wasm/magick.wasm?url";
import { MAGICK_FORMAT, type JsquashPlan, type MagickPlan } from "./magickPlan";

export interface MagickRequest {
  id: number;
  data: Uint8Array;
  plan: MagickPlan;
}

export type MagickResponse = { id: number; data: Uint8Array } | { id: number; error: string };

const ready = initializeImageMagick(new URL(wasmUrl, self.location.href));

const COMPRESSION: Record<string, CompressionMethod> = {
  LZW: CompressionMethod.LZW,
  Zip: CompressionMethod.Zip,
  JPEG: CompressionMethod.JPEG,
};

interface Pixels {
  rgba: Uint8Array;
  width: number;
  height: number;
}

/** Encode RGBA pixels with jSquash (MozJPEG, libwebp, OxiPNG), loaded on first use. */
async function encodeJsquash(p: Pixels, plan: JsquashPlan): Promise<Uint8Array> {
  // A real ImageData: OxiPNG takes anything else for an encoded PNG file.
  const image = new ImageData(new Uint8ClampedArray(p.rgba.buffer as ArrayBuffer, p.rgba.byteOffset, p.rgba.byteLength), p.width, p.height);
  let out: ArrayBuffer;
  if (plan.codec === "jpeg") {
    const encode = (await import("@jsquash/jpeg/encode")).default;
    out = await encode(image, { quality: plan.quality, auto_subsample: false, chroma_subsample: plan.chromaSubsample, chroma_quality: plan.quality });
  } else if (plan.codec === "webp") {
    const encode = (await import("@jsquash/webp/encode")).default;
    out = await encode(image, { quality: plan.quality, method: plan.method });
  } else {
    const optimise = (await import("@jsquash/oxipng/optimise")).default;
    out = await optimise(image, { level: plan.level, interlace: false });
  }
  return new Uint8Array(out);
}

/** Everything but the colour profile: camera, GPS, dates, XMP, IPTC, comments. */
function stripMetadata(image: IMagickImage): void {
  for (const name of image.profileNames) if (name !== "icc" && name !== "icm") image.removeProfile(name);
  for (const name of image.attributeNames) {
    if (/^(exif:|xmp|iptc|8bim|comment|label|date:|tiff:(make|model|software|artist|copyright|datetime|hostcomputer|document|imagedescription)|png:(text|itxt|ztxt))/i.test(name)) image.removeAttribute(name);
  }
}

/** Only sRGB pictures go to jSquash: raw pixels would lose another colour profile. */
function isSrgb(profile: { description: string | null } | null): boolean {
  return profile === null || /srgb/i.test(profile.description ?? "");
}

function convert(data: Uint8Array, plan: MagickPlan): Uint8Array | Pixels {
  // First frame / page only (animated GIF, multi-page TIFF), like "file[0]" on desktop.
  const settings = new MagickReadSettings({ frameIndex: 0, frameCount: 1 });
  return ImageMagick.read(data, settings, (image) => {
    image.autoOrient();
    if (plan.maxEdge) {
      const geometry = new MagickGeometry(plan.maxEdge, plan.maxEdge);
      geometry.greater = true; // only shrink, like "-resize NxN>"
      image.resize(geometry);
    }
    for (const [format, name, value] of plan.defines) {
      image.settings.setDefine(format as MagickFormat, name, value);
    }
    if (plan.stripMetadata) stripMetadata(image);
    if (plan.flatten) {
      image.backgroundColor = new MagickColor("white");
      image.alpha(AlphaAction.Remove);
      image.alpha(AlphaAction.Off);
    }
    if (plan.jsquash && isSrgb(image.getColorProfile())) {
      const { width, height } = image;
      const rgba = image.getPixels((pixels) => pixels.toByteArray(0, 0, width, height, "RGBA"));
      if (rgba) return { rgba: rgba.slice(), width, height };
    }
    if (plan.quality !== null) image.quality = plan.quality;
    if (plan.compression) image.setCompression(COMPRESSION[plan.compression]);
    return image.write(MAGICK_FORMAT[plan.output] as MagickFormat, (bytes) => bytes.slice()) as Uint8Array | Pixels;
  });
}

self.onmessage = async (event: MessageEvent<MagickRequest>) => {
  const { id, data, plan } = event.data;
  try {
    await ready;
    const converted = convert(data, plan);
    const out = converted instanceof Uint8Array ? converted : await encodeJsquash(converted, plan.jsquash!);
    (self as unknown as Worker).postMessage({ id, data: out } satisfies MagickResponse, [out.buffer]);
  } catch (err) {
    const text = err instanceof Error ? err.message : String(err);
    (self as unknown as Worker).postMessage({ id, error: text } satisfies MagickResponse);
  }
};
