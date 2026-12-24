// OxiPNG on one thread. The multithreaded build runs out of its shared memory on pictures
// of 24 megapixels and more, and its panic never comes back as an error.
import init, { optimise_raw } from "@jsquash/oxipng/codec/pkg/squoosh_oxipng.js";

/** Above this, trying every filter takes too long for what it saves. */
const BIG = 8e6;
let ready: Promise<unknown> | null = null;

export async function encodePng(image: ImageData, level: number): Promise<ArrayBuffer> {
  await (ready ??= init());
  const effort = image.width * image.height > BIG ? Math.min(level, 1) : level;
  return optimise_raw(image.data, image.width, image.height, effort, false, false).buffer as ArrayBuffer;
}
