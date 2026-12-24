// The pages of a TIFF, one at a time (Images to PDF, OCR). Browsers do not open TIFF files;
// Tesseract stops at the first page and refuses some compressions. ImageMagick, the
// converter's own copy, reads them all: it is only loaded when there is a TIFF to read.
import type { TiffAnswer, TiffRequest } from "./tiff.worker";
import { t } from "../i18n";
import { Told } from "../errors";

/** What a page is handed over as: see tiff.worker.ts. */
export type PageFormat = "PNG" | "TIFF";

/** TIFF or BigTIFF, in either byte order. The first four bytes are enough. */
export const isTiff = (bytes: Uint8Array): boolean => /^(II[*+]\0|MM\0[*+])/.test(String.fromCharCode(...bytes.subarray(0, 4)));

/**
 * Which pictures of a TIFF are its pages, from 0. Some programs add small copies and masks:
 * those are not pages. A file cut short gives the pages that can be found.
 */
export function pagesOfTiff(file: ArrayBuffer): number[] {
  const view = new DataView(file);
  const little = view.getUint8(0) === 0x49;
  const big = view.getUint16(2, little) === 43; // BigTIFF: longer offsets
  const offset = (at: number) => (big ? Number(view.getBigUint64(at, little)) : view.getUint32(at, little));
  const pages: number[] = [];
  const seen = new Set<number>();
  try {
    let at = offset(big ? 8 : 4);
    while (at && !seen.has(at)) {
      const tags = big ? offset(at) : view.getUint16(at, little);
      if (!tags) break;
      const first = at + (big ? 8 : 2);
      // The kind of picture (NewSubfileType) is the first tag, when it is there.
      const kind = view.getUint16(first, little) === 254 ? view.getUint32(first + (big ? 12 : 8), little) : 0;
      if (!(kind & 0b101)) pages.push(seen.size); // 1: a smaller copy, 4: a mask
      seen.add(at);
      at = offset(first + tags * (big ? 20 : 12));
    }
  } catch {
    // The list goes on after the end of the file.
  }
  return pages.length || !seen.size ? pages : [0];
}

/** Each page of a TIFF in turn. The next one is only read when it is asked for. */
export async function* tiffPages(file: Blob, format: PageFormat): AsyncGenerator<{ picture: Uint8Array; index: number; count: number }> {
  const worker = new Worker(new URL("./tiff.worker.ts", import.meta.url), { type: "module" });
  const ask = (request: TiffRequest) =>
    new Promise<TiffAnswer>((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<TiffAnswer>) => (data.error === undefined ? resolve(data) : reject(new Error(`TIFF cannot be read: ${data.error}`)));
      worker.onerror = () => reject(new Told(t("The image engine stopped.")));
      worker.postMessage(request);
    });
  try {
    const { count } = await ask({ file });
    if (!count) throw new Error("no image in this TIFF");
    for (let index = 0; index < count; index++) yield { picture: (await ask({ index, format })).picture!, index, count };
  } finally {
    worker.terminate();
  }
}
