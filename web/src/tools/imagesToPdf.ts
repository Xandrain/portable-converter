// Images to PDF (pdf/from-images/): one page per image, in the order of the list.
// JPEGs go in as they are (no new compression) unless they must be turned upright;
// PNGs too; other formats are drawn by the browser and stored as PNG.
import { PDFDocument } from "@cantoo/pdf-lib";
import ExifReader from "exifreader";
import { stem } from "../output";
import { mountTool, type ToolOutput } from "../toolkit/tool";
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
  const bitmap = await createImageBitmap(file); // applies the EXIF rotation
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
  bitmap.close();
  return new Uint8Array(await (await canvas.convertToBlob({ type: "image/png" })).arrayBuffer());
}

function orientation(bytes: Uint8Array): number {
  try {
    return Number(ExifReader.load(bytes.buffer as ArrayBuffer).Orientation?.value ?? 1);
  } catch {
    return 1;
  }
}

mountTool({
  id: "images-to-pdf",
  accepts: ["jpg", "jpeg", "jpe", "jfif", "png", "webp", "gif", "bmp", "avif"],
  zipName: "images.zip",
  reorderable: true,
  settings: () => ({ size: pageSize.value, margin: Number(margin.value) }),
  async runAll(files, s, progress): Promise<ToolOutput[]> {
    const pdf = await PDFDocument.create();
    for (const [i, file] of files.entries()) {
      progress(i / files.length);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
      const isPng = bytes[0] === 0x89 && bytes[1] === 0x50;
      const image =
        isJpeg && orientation(bytes) === 1 ? await pdf.embedJpg(bytes)
        : isPng ? await pdf.embedPng(bytes)
        : await pdf.embedPng(await asPng(file));
      const { page, box } = layout(image.width, image.height, s.size, s.margin);
      pdf.addPage(page).drawImage(image, box);
    }
    const data = await pdf.save();
    return [{ name: `${stem(files[0].name)}${files.length > 1 ? t(" and more") : ""}.pdf`, blob: new Blob([data as BlobPart], { type: "application/pdf" }) }];
  },
});
