// Opening a picture, for every tool that takes one: the browser first, which is fast and
// turns the photo upright (Safari reads HEIC, all read AVIF), then ImageMagick, the
// converter's own copy, only loaded for a file that the browser does not open.
import { crash } from "./worker";
import type { PageFormat, PictureAnswer, PictureRequest } from "./picture.worker";
import { t } from "./i18n";
import { Told } from "./errors";

/** TIFF or BigTIFF, in either byte order. The first four bytes are enough. */
export const isTiff = (bytes: Uint8Array): boolean => /^(II[*+]\0|MM\0[*+])/.test(String.fromCharCode(...bytes.subarray(0, 4)));

/** HEIC, HEIF or AVIF: photos, as small as they are because they already lost something. */
export const isHeif = (bytes: Uint8Array): boolean => /^ftyp(hei|hev|mif1|msf1|avi[fs])/.test(String.fromCharCode(...bytes.subarray(4, 12)));

/** Each picture of a file in turn, read by ImageMagick: the pages of a TIFF, or a photo. The next one is only read when it is asked for. */
export async function* readPages(file: Blob, format: PageFormat): AsyncGenerator<{ picture: Uint8Array; index: number; count: number }> {
  const worker = new Worker(new URL("./picture.worker.ts", import.meta.url), { type: "module" });
  const ask = (request: PictureRequest) =>
    new Promise<PictureAnswer>((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<PictureAnswer>) => (data.error === undefined ? resolve(data) : reject(new Error(`This image cannot be read: ${data.error}`)));
      const stopped = t("The image engine stopped.");
      worker.onerror = (event) => reject(crash(event, stopped));
      worker.addEventListener("messageerror", () => reject(new Told(stopped)), { once: true });
      worker.postMessage(request);
    });
  try {
    const { count } = await ask({ file });
    if (!count) throw new Error("no image in this file");
    for (let index = 0; index < count; index++) yield { picture: (await ask({ index, format })).picture!, index, count };
  } finally {
    worker.terminate();
  }
}

/** One photo at a time: each fills more than 100 MB while it is read. */
let turn: Promise<unknown> = Promise.resolve();

function byMagick(file: Blob): Promise<Blob> {
  const read = async () => {
    for await (const { picture } of readPages(file, "PHOTO")) return new Blob([picture as BlobPart], { type: "image/png" });
    throw new Error("no image in this file");
  };
  const answer = turn.then(read);
  turn = answer.catch(() => {});
  return answer;
}

/** Small copies of the files that the browser does not open, to show them. */
const looks = new WeakMap<Blob, Promise<Blob>>();

/** A file that the browser opens (this one, or a copy without loss), and its picture. */
async function open(file: Blob): Promise<{ blob: Blob; bitmap: ImageBitmap }> {
  const read = async (blob: Blob) => ({ blob, bitmap: await createImageBitmap(blob) });
  const known = await read(file).catch(() => null);
  if (known) return known;
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (head[0] === 0xff && head[1] === 0xd8) {
    // A JPEG cut short: given an end marker, the browser reads what is there.
    const partial = await read(new Blob([file, new Uint8Array([0xff, 0xd9])], { type: "image/jpeg" })).catch(() => null);
    if (partial) return partial;
  }
  try {
    const copy = await read(await byMagick(file));
    looks.set(file, toJpeg(copy.bitmap, { quality: 0.9, maxSide: 1600 }));
    return copy;
  } catch (error) {
    // A photo of an unknown kind may only wait for ImageMagick; the others are damaged.
    throw isHeif(head) ? error : new Error("This image cannot be read.", { cause: error });
  }
}

/** The picture of a file, upright. */
export const bitmapOf = async (file: Blob): Promise<ImageBitmap> => (await open(file)).bitmap;

/** The file, once it is sure that the browser opens it, or a copy without loss that it opens. */
export async function readable(file: Blob): Promise<Blob> {
  const { blob, bitmap } = await open(file);
  bitmap.close();
  return blob;
}

/** What an <img> shows of a file: itself, or its small copy once it was opened. */
export const shown = async (file: Blob): Promise<Blob> => (await looks.get(file)) ?? file;

interface JpegOptions {
  quality: number;
  maxSide?: number;
  /** Keep the colours that sRGB does not have, as phones take them, where the browser can. */
  wide?: boolean;
}

function toJpeg(bitmap: ImageBitmap, { quality, maxSide = Infinity, wide }: JpegOptions): Promise<Blob> {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
  const ctx = canvas.getContext("2d", { alpha: false, colorSpace: wide ? "display-p3" : "srgb" })!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.convertToBlob({ type: "image/jpeg", quality });
}

/** A photo as a JPEG, for what only takes those: upright, without metadata, on white where it was transparent. */
export async function asJpeg(file: Blob, options: JpegOptions = { quality: 0.92 }): Promise<Uint8Array> {
  const { bitmap } = await open(file);
  try {
    return new Uint8Array(await (await toJpeg(bitmap, options)).arrayBuffer());
  } finally {
    bitmap.close();
  }
}
