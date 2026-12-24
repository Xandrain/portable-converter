// Image to SVG: the browser decodes the picture, vtracer (visioncortex, MIT or
// Apache-2.0) traces its colour areas into SVG paths.
import wasmUrl from "@visioncortex/vtracer/pkg/vtracer_wasm_bg.wasm?url";
import { instantiate } from "vtracer-glue";
import { fitInside } from "./compressPlan";
import { reason } from "../download";

export interface VectorizeRequest {
  file: Blob;
  maxSide: number;
  options: Record<string, unknown>;
}
export type VectorizeResult = { ok: true; svg: string } | { ok: false; error: string };

let vtracer: ReturnType<typeof instantiate> | null = null;

self.onmessage = async (event: MessageEvent<VectorizeRequest>) => {
  const { file, maxSide, options } = event.data;
  try {
    vtracer ??= instantiate(await (await fetch(wasmUrl)).arrayBuffer());
    const bitmap = await createImageBitmap(file);
    const { width, height } = fitInside(bitmap.width, bitmap.height, maxSide);
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const pixels = ctx.getImageData(0, 0, width, height).data;
    const svg = vtracer.vectorize_rgba(new Uint8Array(pixels.buffer), width, height, options);
    self.postMessage({ ok: true, svg } satisfies VectorizeResult);
  } catch (err) {
    self.postMessage({ ok: false, error: await reason(err) } satisfies VectorizeResult);
  }
};
