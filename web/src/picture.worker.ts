// Web Worker reading with ImageMagick (magick-wasm, Apache-2.0) what browsers do not open: a
// photo, or the pages of a TIFF one at a time (those of a long scan would not fit in memory
// together).
import { AlphaAction, ColorSpace, CompressionMethod, type IMagickImage, ImageMagick, initializeImageMagick, MagickColor, MagickFormat, MagickGeometry, MagickReadSettings } from "@imagemagick/magick-wasm";
import wasmUrl from "@imagemagick/magick-wasm/magick.wasm?url";
import { reason } from "./download";
import { tiffPages } from "./tiff";

/** What a picture is handed over as. PHOTO: a PNG with its transparency and its colour profile, as large as it is quick to write. */
export type PageFormat = "PHOTO" | "PNG" | "TIFF";

/** The file first, then its pictures in turn. */
export type PictureRequest = { file: Blob } | { index: number; format: PageFormat };
export type PictureAnswer = { count?: number; picture?: Uint8Array; error?: string };

const ready = initializeImageMagick(new URL(wasmUrl, self.location.href));
let bytes = new Uint8Array();
let pages: number[] = [];

function photo(image: IMagickImage): Uint8Array {
  image.autoOrient();
  if (image.colorSpace === ColorSpace.CMYK) image.colorSpace = ColorSpace.sRGB;
  for (const name of image.profileNames) if (name !== "icc") image.removeProfile(name);
  image.quality = 0; // no compression: read again at once, then forgotten
  return image.write(MagickFormat.Png, (b) => b.slice());
}

function read(frameIndex: number, format: PageFormat): Uint8Array {
  return ImageMagick.read(bytes, new MagickReadSettings({ frameIndex, frameCount: 1 }), (image) => {
    if (format === "PHOTO") return photo(image);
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

self.onmessage = async ({ data }: MessageEvent<PictureRequest>) => {
  const post = (answer: PictureAnswer, transfer: Transferable[] = []) => self.postMessage(answer, { transfer });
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
