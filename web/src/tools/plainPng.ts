import { type PDFDocument, PDFHexString, type PDFRef } from "@cantoo/pdf-lib";

/**
 * A PNG that we made ourselves (no transparency, not interlaced) goes in as it is: PDF reads
 * the same compression. pdf-lib would unpack it to three bytes per dot, which takes seconds
 * on a scan and makes a black and white one three times larger.
 */
export function plainPng(pdf: PDFDocument, png: Uint8Array): { ref: PDFRef; width: number; height: number } {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const [width, height, bits, type] = [view.getUint32(16), view.getUint32(20), png[24], png[25]];
  let rgb: unknown = "DeviceRGB";
  let palette: unknown;
  const parts: Uint8Array[] = [];
  for (let at = 8; at < png.length; at += 12 + view.getUint32(at)) {
    const data = png.subarray(at + 8, at + 8 + view.getUint32(at));
    const name = String.fromCharCode(...png.subarray(at + 4, at + 8));
    if (name === "IDAT") parts.push(data);
    // The colour profile, for the right colours: compressed the same way, after its name.
    if (name === "iCCP" && type !== 0) rgb = ["ICCBased", pdf.context.register(pdf.context.stream(data.subarray(data.indexOf(0) + 2), { N: 3, Filter: "FlateDecode" }))];
    if (name === "PLTE") palette = ["Indexed", rgb, data.length / 3 - 1, PDFHexString.of([...data].map((v) => v.toString(16).padStart(2, "0")).join(""))];
  }
  const pixels = new Uint8Array(parts.reduce((n, part) => n + part.length, 0));
  parts.reduce((at, part) => (pixels.set(part, at), at + part.length), 0);
  const ColorSpace = palette ?? (type === 0 ? "DeviceGray" : rgb);
  const DecodeParms = { Predictor: 15, Colors: type === 2 ? 3 : 1, BitsPerComponent: bits, Columns: width };
  const dict = { Type: "XObject", Subtype: "Image", Width: width, Height: height, ColorSpace, BitsPerComponent: bits, Filter: "FlateDecode", DecodeParms };
  return { ref: pdf.context.register(pdf.context.stream(pixels, dict as never)), width, height };
}
