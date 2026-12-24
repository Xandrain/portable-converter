// The pages of a TIFF, one at a time (Images to PDF, OCR). Browsers do not open TIFF files;
// Tesseract stops at the first page and refuses some compressions. ImageMagick, the
// converter's own copy, reads them all: it is only loaded when there is a TIFF to read.
import type { TiffAnswer, TiffRequest } from "./tiff.worker";
import { t } from "../i18n";
import { Told } from "../errors";
import { crash } from "../worker";

/** What a page is handed over as: see tiff.worker.ts. */
export type PageFormat = "PNG" | "TIFF";

/** TIFF or BigTIFF, in either byte order. The first four bytes are enough. */
export const isTiff = (bytes: Uint8Array): boolean => /^(II[*+]\0|MM\0[*+])/.test(String.fromCharCode(...bytes.subarray(0, 4)));

/** Each page of a TIFF in turn. The next one is only read when it is asked for. */
export async function* readTiff(file: Blob, format: PageFormat): AsyncGenerator<{ picture: Uint8Array; index: number; count: number }> {
  const worker = new Worker(new URL("./tiff.worker.ts", import.meta.url), { type: "module" });
  const ask = (request: TiffRequest) =>
    new Promise<TiffAnswer>((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<TiffAnswer>) => (data.error === undefined ? resolve(data) : reject(new Error(`TIFF cannot be read: ${data.error}`)));
      const stopped = t("The image engine stopped.");
      worker.onerror = (event) => reject(crash(event, stopped));
      worker.addEventListener("messageerror", () => reject(new Told(stopped)), { once: true });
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
