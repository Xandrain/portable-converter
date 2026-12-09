// Web Worker running ImageMagick (magick-wasm, Apache-2.0). One image at a time.
import {
  AlphaAction,
  CompressionMethod,
  ImageMagick,
  initializeImageMagick,
  MagickColor,
  MagickFormat,
  MagickGeometry,
  MagickReadSettings,
} from "@imagemagick/magick-wasm";
import wasmUrl from "@imagemagick/magick-wasm/magick.wasm?url";
import { MAGICK_FORMAT, type MagickPlan } from "./magickPlan";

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

function convert(data: Uint8Array, plan: MagickPlan): Uint8Array {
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
    if (plan.flatten) {
      image.backgroundColor = new MagickColor("white");
      image.alpha(AlphaAction.Remove);
      image.alpha(AlphaAction.Off);
    }
    if (plan.quality !== null) image.quality = plan.quality;
    if (plan.compression) image.setCompression(COMPRESSION[plan.compression]);
    return image.write(MAGICK_FORMAT[plan.output] as MagickFormat, (bytes) => bytes.slice());
  });
}

self.onmessage = async (event: MessageEvent<MagickRequest>) => {
  const { id, data, plan } = event.data;
  try {
    await ready;
    const out = convert(data, plan);
    (self as unknown as Worker).postMessage({ id, data: out } satisfies MagickResponse, [out.buffer]);
  } catch (err) {
    const text = err instanceof Error ? err.message : String(err);
    (self as unknown as Worker).postMessage({ id, error: text } satisfies MagickResponse);
  }
};
