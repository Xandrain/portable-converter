// Removing metadata without touching the picture: the blocks that hold the camera,
// the date, the GPS position, the software and the comments are cut out of the file,
// and the image data is copied as it is (no new compression, no quality lost).
// JPEG: APPn and COM segments; PNG: text, time and EXIF chunks; WebP: EXIF and XMP chunks.
import { t } from "../i18n";
import { Told } from "../errors";

export interface StripOptions {
  /** Keep the colour profile (ICC): without it, colours can shift on some screens. */
  keepProfile: boolean;
  /** EXIF orientation to write back (1-8), so the photo still shows the right way up. */
  orientation?: number;
}

export type StripFormat = "jpg" | "png" | "webp";

export function stripFormat(bytes: Uint8Array): StripFormat | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "jpg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") return "webp";
  return null;
}

export function strip(bytes: Uint8Array, options: StripOptions): Uint8Array {
  switch (stripFormat(bytes)) {
    case "jpg":
      return stripJpeg(bytes, options);
    case "png":
      return stripPng(bytes, options);
    case "webp":
      return stripWebp(bytes, options);
    default:
      throw new Told(t("This file is not a JPEG, PNG or WebP image."));
  }
}

function ascii(b: Uint8Array, at: number, n: number): string {
  return String.fromCharCode(...b.subarray(at, at + n));
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

// ------------------------------------------------------------------ JPEG

/** An APP1 segment with an EXIF block holding only the orientation. */
export function orientationSegment(orientation: number): Uint8Array {
  const tiff = [
    0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, // big endian, first IFD at 8
    0x00, 0x01, // one entry
    0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, orientation >> 8, orientation & 0xff, 0x00, 0x00, // Orientation SHORT
    0x00, 0x00, 0x00, 0x00, // no next IFD
  ];
  const body = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00, ...tiff]; // "Exif\0\0"
  const length = body.length + 2;
  return new Uint8Array([0xff, 0xe1, length >> 8, length & 0xff, ...body]);
}

function stripJpeg(b: Uint8Array, o: StripOptions): Uint8Array {
  const parts: Uint8Array[] = [b.subarray(0, 2)];
  let at = 2;
  let wroteOrientation = false;
  while (at + 4 <= b.length) {
    if (b[at] !== 0xff) throw new Told(t("This JPEG is damaged."));
    const marker = b[at + 1];
    if (marker === 0xff) {
      at++; // fill byte
      continue;
    }
    if (marker === 0xd9) break; // end of the picture: a second photo or a video may follow, not kept
    if (marker === 0xda) {
      // A scan: its header, then image data up to the next marker (progressive files have several).
      let end = at + 2 + ((b[at + 2] << 8) | b[at + 3]);
      while (end < b.length - 1 && !(b[end] === 0xff && b[end + 1] !== 0 && b[end + 1] !== 0xff && !(b[end + 1] >= 0xd0 && b[end + 1] <= 0xd7))) end++;
      if (end >= b.length - 1) end = b.length; // cut short: keep what there is
      parts.push(b.subarray(at, end));
      at = end;
      continue;
    }
    const length = (b[at + 2] << 8) | b[at + 3];
    const segment = b.subarray(at, at + 2 + length);
    const isApp = marker >= 0xe0 && marker <= 0xef;
    const keep =
      !isApp && marker !== 0xfe // not an APPn, not a comment: tables, frame header...
        ? true
        : marker === 0xe0 // JFIF
          ? ascii(segment, 4, 4) === "JFIF"
          : marker === 0xe2 // ICC profile
            ? o.keepProfile && ascii(segment, 4, 11) === "ICC_PROFILE"
            : marker === 0xee; // Adobe: colour transform, needed to read CMYK files right
    if (!keep && !wroteOrientation && o.orientation && o.orientation !== 1 && marker === 0xe1) {
      parts.push(orientationSegment(o.orientation));
      wroteOrientation = true;
    }
    if (keep) parts.push(segment);
    at += 2 + length;
  }
  parts.push(new Uint8Array([0xff, 0xd9]));
  return concat(parts);
}

// ------------------------------------------------------------------ PNG

/** Chunks that change how the picture looks (or animate it): always kept. */
const PNG_KEEP = new Set(["PLTE", "IDAT", "IEND", "IHDR", "tRNS", "sRGB", "gAMA", "cHRM", "sBIT", "pHYs", "bKGD", "acTL", "fcTL", "fdAT", "cICP", "mDCv", "cLLI"]);

function stripPng(b: Uint8Array, o: StripOptions): Uint8Array {
  const parts: Uint8Array[] = [b.subarray(0, 8)];
  let at = 8;
  while (at + 12 <= b.length) {
    const length = ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0;
    const type = ascii(b, at + 4, 4);
    const end = at + 12 + length;
    if (PNG_KEEP.has(type) || (type === "iCCP" && o.keepProfile)) parts.push(b.subarray(at, end));
    at = end;
    if (type === "IEND") break;
  }
  return concat(parts);
}

// ------------------------------------------------------------------ WebP

function stripWebp(b: Uint8Array, o: StripOptions): Uint8Array {
  const parts: Uint8Array[] = [];
  let at = 12;
  while (at + 8 <= b.length) {
    const type = ascii(b, at, 4);
    const size = (b[at + 4] | (b[at + 5] << 8) | (b[at + 6] << 16) | (b[at + 7] << 24)) >>> 0;
    const end = at + 8 + size + (size & 1);
    const drop = type === "EXIF" || type === "XMP " || (type === "ICCP" && !o.keepProfile);
    if (!drop) {
      const chunk = b.slice(at, end);
      // VP8X flags: clear the bits of what was removed (ICC 0x20, EXIF 0x08, XMP 0x04).
      if (type === "VP8X") chunk[8] &= ~(0x08 | 0x04 | (o.keepProfile ? 0 : 0x20));
      parts.push(chunk);
    }
    at = end;
  }
  const body = concat(parts);
  const header = new Uint8Array(12);
  header.set([0x52, 0x49, 0x46, 0x46]);
  new DataView(header.buffer).setUint32(4, body.length + 4, true);
  header.set([0x57, 0x45, 0x42, 0x50], 8);
  return concat([header, body]);
}
