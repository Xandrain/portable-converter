// Web Worker reading a TIFF with ImageMagick (magick-wasm, Apache-2.0), one page at a time:
// all the pages of a long scan would not fit in memory together.
import { AlphaAction, ColorSpace, CompressionMethod, ImageMagick, initializeImageMagick, MagickColor, MagickFormat, MagickGeometry, MagickReadSettings } from "@imagemagick/magick-wasm";
import wasmUrl from "@imagemagick/magick-wasm/magick.wasm?url";
import { reason } from "../download";
import { tiffPages } from "../tiff";
import type { PageFormat } from "./tiff";

/** The file first, then its pages in turn. */
export type TiffRequest = { file: Blob } | { index: number; format: PageFormat };
export type TiffAnswer = { count?: number; picture?: Uint8Array; error?: string };

const ready = initializeImageMagick(new URL(wasmUrl, self.location.href));
let bytes = new Uint8Array();
let pages: number[] = [];

function read(frameIndex: number, format: PageFormat): Uint8Array {
  return ImageMagick.read(bytes, new MagickReadSettings({ frameIndex, frameCount: 1 }), (image) => {
    // A PNG cannot hold CMYK, and would be far larger than a page that was a JPEG already.
    const jpeg = format === "PNG" && (image.compression === CompressionMethod.JPEG || image.colorSpace === ColorSpace.CMYK);
    // The lines of a fax are further apart than its dots: without this, the page is squashed.
    const { x, y } = image.density;
    const uneven = Math.max(x / y, y / x);
    if (uneven > 1.15 && uneven < 4) {
      const even = new MagickGeometry(Math.round((image.width * Math.max(x, y)) / x), Math.round((image.height * Math.max(x, y)) / y));
      even.ignoreAspectRatio = true;
      image.resize(even);
    }
    image.autoOrient();
    image.backgroundColor = new MagickColor("white");
    image.alpha(AlphaAction.Remove);
    image.alpha(AlphaAction.Off);
    // EXIF would turn the page a second time; the PDF does not use the colour profile of a JPEG.
    for (const name of image.profileNames) if (name !== "icc" || jpeg) image.removeProfile(name);
    if (image.depth > 8) image.depth = 8;
    if (jpeg) {
      image.quality = 92;
      return image.write(MagickFormat.Jpeg, (b) => b.slice());
    }
    // Tesseract makes much smaller PDF files of plain TIFF files than of PNGs.
    if (format === "TIFF") {
      image.colorSpace = ColorSpace.sRGB;
      image.settings.compression = CompressionMethod.NoCompression;
      return image.write(MagickFormat.Tiff, (b) => b.slice());
    }
    image.quality = 15; // PNG: fast, and without loss
    return image.write(MagickFormat.Png, (b) => b.slice());
  });
}

self.onmessage = async ({ data }: MessageEvent<TiffRequest>) => {
  const post = (answer: TiffAnswer, transfer: Transferable[] = []) => self.postMessage(answer, { transfer });
  try {
    if ("file" in data) {
      bytes = new Uint8Array(await data.file.arrayBuffer());
      pages = tiffPages(bytes);
      await ready;
      post({ count: pages.length });
    } else {
      const picture = read(pages[data.index], data.format);
      post({ picture }, [picture.buffer as ArrayBuffer]);
    }
  } catch (err) {
    post({ error: await reason(err) });
  }
};
