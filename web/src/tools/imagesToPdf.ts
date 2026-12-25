// Images to PDF (pdf/from-images/): one page per image, in the order of the list.
// JPEGs go in as they are (no new compression), turned in the page if they must be; PNGs
// too. HEIC and AVIF photos become JPEGs, which are far lighter than PNGs; other formats are
// drawn by the browser and stored as PNG. A TIFF gives one page per page (picture.ts).
import { concatTransformationMatrix, drawObject, PDFDocument, popGraphicsState, pushGraphicsState } from "@cantoo/pdf-lib";
import ExifReader from "exifreader";
import { find } from "../bytes";
import { stem } from "../output";
import { cutNote, inspect } from "../inspect";
import { mountTool, type ToolOutput } from "../toolkit/tool";
import { plainPng } from "./plainPng";
import { asJpeg, bitmapOf, isHeif, isTiff, readPages } from "../picture";
import { FileErrors, friendlyError, isDownload } from "../errors";
import { t } from "../i18n";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const pageSize = $<HTMLSelectElement>("cmb-page");
const margin = $<HTMLSelectElement>("cmb-margin");

const MM = 72 / 25.4;
const SIZES: Record<string, [number, number]> = { a4: [210 * MM, 297 * MM], letter: [612, 792] };

/** Page and picture boxes in points: the picture fits inside the margins, centred. */
export function layout(imageW: number, imageH: number, size: string, marginMm: number) {
  if (size === "image") {
    // The picture at 150 pixels per inch, with the margin around it.
    const w = (imageW / 150) * 72;
    const h = (imageH / 150) * 72;
    const m = marginMm * MM;
    return { page: [w + 2 * m, h + 2 * m] as [number, number], box: { x: m, y: m, width: w, height: h } };
  }
  let [pw, ph] = SIZES[size];
  if (imageW > imageH) [pw, ph] = [ph, pw]; // landscape pictures on landscape pages
  const m = marginMm * MM;
  const scale = Math.min((pw - 2 * m) / imageW, (ph - 2 * m) / imageH);
  const width = imageW * scale;
  const height = imageH * scale;
  return { page: [pw, ph] as [number, number], box: { x: (pw - width) / 2, y: (ph - height) / 2, width, height } };
}

async function asPng(file: Blob): Promise<Uint8Array> {
  const bitmap = await bitmapOf(file);
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
  bitmap.close();
  return new Uint8Array(await (await canvas.convertToBlob({ type: "image/png" })).arrayBuffer());
}

/** The unit square turned like EXIF orientations 2 to 8 ask, as a PDF matrix on a w x h box. */
export function upright(o: number, x: number, y: number, w: number, h: number): [number, number, number, number, number, number] {
  const m: Record<number, [number, number, number, number, number, number]> = {
    2: [-w, 0, 0, h, x + w, y], 3: [-w, 0, 0, -h, x + w, y + h], 4: [w, 0, 0, -h, x, y + h],
    5: [0, -h, -w, 0, x + w, y + h], 6: [0, -h, w, 0, x, y + h], 7: [0, h, w, 0, x, y], 8: [0, h, -w, 0, x + w, y],
  };
  return m[o] ?? [w, 0, 0, h, x, y];
}

function orientation(bytes: Uint8Array): number {
  try {
    return Number(ExifReader.load(bytes.buffer as ArrayBuffer).Orientation?.value ?? 1);
  } catch {
    return 1;
  }
}

const isJpeg = (bytes: Uint8Array) => bytes[0] === 0xff && bytes[1] === 0xd8;
const isPng = (bytes: Uint8Array) => bytes[0] === 0x89 && bytes[1] === 0x50;

/** A HEIC or an AVIF without transparency (kept apart from the picture, under this name). */
const isPhoto = (bytes: Uint8Array) => isHeif(bytes) && find(bytes.subarray(0, 1 << 16), "auxiliary:alpha") < 0;

/** The pictures of a file, as JPEG or PNG, with the part of the file done before each one. */
async function* pictures(file: File): AsyncGenerator<{ bytes: Uint8Array; ofTiff?: boolean; done: number }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (isTiff(bytes)) {
    for await (const { picture, index, count } of readPages(file, "PNG")) yield { bytes: picture, ofTiff: true, done: index / count };
  } else yield { bytes: isJpeg(bytes) || isPng(bytes) ? bytes : isPhoto(bytes) ? await asJpeg(file) : await asPng(file), done: 0 };
}

mountTool({
  id: "images-to-pdf",
  accepts: ["jpg", "jpeg", "jpe", "jfif", "png", "webp", "gif", "bmp", "heic", "heif", "avif", "tif", "tiff"],
  zipName: "images.zip",
  reorderable: true,
  settings: () => ({ size: pageSize.value, margin: Number(margin.value) }),
  check: async (file) => ((await inspect(file)).cut ? cutNote() : ""),
  async runAll(files, s, progress): Promise<ToolOutput[]> {
    const pdf = await PDFDocument.create();
    for (const [i, file] of files.entries()) {
      try {
        for await (const { bytes, ofTiff, done } of pictures(file)) {
          progress((i + done) / files.length);
          const turn = isJpeg(bytes) ? orientation(bytes) : 1;
          const image = isJpeg(bytes) ? await pdf.embedJpg(bytes) : ofTiff ? plainPng(pdf, bytes) : await pdf.embedPng(bytes);
          const sideways = turn >= 5;
          const { page, box } = layout(sideways ? image.height : image.width, sideways ? image.width : image.height, s.size, s.margin);
          const sheet = pdf.addPage(page);
          sheet.pushOperators(
            pushGraphicsState(),
            concatTransformationMatrix(...upright(turn, box.x, box.y, box.width, box.height)),
            drawObject(sheet.node.newXObject("Image", image.ref)),
            popGraphicsState(),
          );
          // Now: else the pixels of every page would wait in memory for save().
          if ("embed" in image) await image.embed();
        }
      } catch (err) {
        if (isDownload(err)) throw err; // the picture is not at fault
        throw new FileErrors(new Map([[i, friendlyError(err, file).text]])); // only its row is marked
      }
    }
    const data = await pdf.save();
    return [{ name: `${stem(files[0].name)}${files.length > 1 ? t(" and more") : ""}.pdf`, blob: new Blob([data as BlobPart], { type: "application/pdf" }) }];
  },
});
