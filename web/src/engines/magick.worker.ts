// Web Worker running ImageMagick (magick-wasm, Apache-2.0). One image at a time.
import {
  AlphaAction,
  ColorType,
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
    out = await (await import("./png")).encodePng(image, plan.level);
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

/** Everything done to a picture before it is written. */
function prepare(image: IMagickImage, plan: MagickPlan): void {
  image.autoOrient();
  const { width } = image;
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
  if (plan.quality !== null) image.quality = plan.quality;
  if (plan.compression) {
    // A scan in black and white (resizing makes it grey): in a PDF, JPEG would blur it and
    // weigh 15 times more.
    const fax = plan.output === "pdf" && image.colorType === ColorType.Bilevel && image.width === width;
    // In the settings: TIFF files are written without compression when only the picture has it.
    image.settings.compression = fax ? CompressionMethod.Group4 : COMPRESSION[plan.compression];
  }
}

function convert(data: Uint8Array, plan: MagickPlan): Uint8Array | Pixels {
  const format = MAGICK_FORMAT[plan.output] as MagickFormat;
  if (plan.animated) {
    return ImageMagick.readCollection(data, new MagickReadSettings(), (images) => {
      // A frame may hold only what changes from the one before: each is made whole, or
      // resizing and the other format would leave holes.
      images.coalesce();
      for (const image of images) prepare(image, plan);
      return images.write(format, (bytes) => bytes.slice()) as Uint8Array;
    });
  }
  // One frame or page only, like "file[0]" on desktop.
  return ImageMagick.read(data, new MagickReadSettings({ frameIndex: plan.frame, frameCount: 1 }), (image) => {
    prepare(image, plan);
    if (plan.jsquash && isSrgb(image.getColorProfile())) {
      const { width, height } = image;
      const rgba = image.getPixels((pixels) => pixels.toByteArray(0, 0, width, height, "RGBA"));
      if (rgba) return { rgba: rgba.slice(), width, height };
    }
    return image.write(format, (bytes) => bytes.slice()) as Uint8Array | Pixels;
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
