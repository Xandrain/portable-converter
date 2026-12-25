// Removing metadata without touching the picture: the blocks that hold the camera,
// the date, the GPS position, the software and the comments are cut out of the file,
// and the image data is copied as it is (no new compression, no quality lost).
// Only the blocks that make the picture are kept, and only the first picture: a phone puts
// a second photo or a video after it, with the same GPS position inside.
import { ascii, concat, find } from "../bytes";
import { readJpeg } from "../jpeg";
import { t } from "../i18n";
import { Told } from "../errors";

export interface StripOptions {
  /** Keep the colour profile (ICC): without it, colours can shift on some screens. */
  keepProfile: boolean;
  /** EXIF orientation to write back (1-8), so the photo still shows the right way up. */
  orientation?: number;
}

export type StripFormat = "jpg" | "png" | "webp" | "avif";

export function stripFormat(bytes: Uint8Array): StripFormat | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "jpg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") return "webp";
  if (/^ftypavi[fs]/.test(ascii(bytes, 4, 8))) return "avif";
  return null;
}

interface Block {
  type: string;
  start: number;
  end: number;
}

/** Blocks that change how the picture looks (or animate it): always kept. */
const KEEP: Record<Exclude<StripFormat, "avif">, Set<string>> = {
  // "picture": tables, frame header, image data. Adobe: needed to read CMYK files right.
  jpg: new Set(["picture", "JFIF", "Adobe"]),
  png: new Set(["PLTE", "IDAT", "IEND", "IHDR", "tRNS", "sRGB", "gAMA", "cHRM", "sBIT", "pHYs", "bKGD", "acTL", "fcTL", "fdAT", "cICP", "mDCv", "cLLI"]),
  webp: new Set(["VP8X", "VP8 ", "VP8L", "ALPH", "ANIM", "ANMF"]),
};
const PROFILES = new Set(["ICC_PROFILE", "iCCP", "ICCP"]);
const MARKED: Record<number, string> = { 0xe0: "JFIF", 0xe2: "ICC_PROFILE", 0xee: "Adobe" };

function blocks(b: Uint8Array, format: StripFormat): Block[] {
  if (format === "jpg") {
    return readJpeg(b).segments.map(({ marker, start, end }) => {
      const label = MARKED[marker];
      const isData = (marker >= 0xe0 && marker <= 0xef) || marker === 0xfe;
      return { type: !isData ? "picture" : label && ascii(b, start + 4, label.length) === label ? label : "other", start, end };
    });
  }
  const png = format === "png";
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const stop = png ? b.length : Math.min(b.length, 8 + view.getUint32(4, true));
  const out: Block[] = [];
  let at = png ? 8 : 12;
  while (at + (png ? 12 : 8) <= stop) {
    const type = ascii(b, png ? at + 4 : at, 4);
    const size = view.getUint32(png ? at : at + 4, !png);
    const end = png ? at + 12 + size : at + 8 + size + (size & 1);
    out.push({ type, start: at, end: Math.min(end, b.length) });
    if (type === "IEND") break;
    at = end;
  }
  return out;
}

export function strip(b: Uint8Array, o: StripOptions): Uint8Array {
  const format = stripFormat(b);
  if (!format) throw new Told(t("This file is not a JPEG, PNG, WebP or AVIF image."));
  const out = format === "avif" ? blankAvif(b) : rebuild(b, format, o);
  if (!isClean(out, format)) throw notClean();
  return out;
}

/** Better no file than one said to be clean that is not. */
export const notClean = () => new Told(t("Some metadata could not be removed, so no file was made. “Compress an image” rewrites the picture without it."));

function rebuild(b: Uint8Array, format: Exclude<StripFormat, "avif">, o: StripOptions): Uint8Array {
  const kept = blocks(b, format).filter((x) => KEEP[format].has(x.type) || (o.keepProfile && PROFILES.has(x.type)));
  const parts: Uint8Array[] = kept.map((x) => b.slice(x.start, x.end));
  const turned = o.orientation && o.orientation > 1 && o.orientation <= 8 ? o.orientation : 0;
  if (format === "jpg") {
    if (!kept.some((x) => b[x.start + 1] === 0xda)) throw new Told(t("This JPEG is damaged."));
    const jfif = kept[0].type === "JFIF";
    if (jfif && parts[0].length > 18) {
      // Its header may hold a small copy of the picture.
      parts[0] = parts[0].slice(0, 18);
      parts[0].set([0, 16], 2);
      parts[0].set([0, 0], 16);
    }
    if (turned) parts.splice(jfif ? 1 : 0, 0, orientationSegment(turned));
    // The end marker only if there was one: a photo cut short must not look whole.
    return concat([b.subarray(0, 2), ...parts, new Uint8Array(readJpeg(b).complete ? [0xff, 0xd9] : [])]);
  }
  if (format === "png") {
    if (turned) parts.splice(1, 0, pngChunk("eXIf", orientationTiff(turned)));
    return concat([b.subarray(0, 8), ...parts]);
  }
  // VP8X flags: only what is still there (ICC 0x20, EXIF 0x08, XMP 0x04).
  if (kept[0]?.type === "VP8X") parts[0][8] = (parts[0][8] & ~(0x0c | (o.keepProfile ? 0 : 0x20))) | (turned ? 0x08 : 0);
  if (turned && kept[0]?.type === "VP8X") parts.push(new Uint8Array([0x45, 0x58, 0x49, 0x46, 26, 0, 0, 0, ...orientationTiff(turned)]));
  const body = concat(parts);
  const header = new Uint8Array(12);
  header.set([0x52, 0x49, 0x46, 0x46]);
  new DataView(header.buffer).setUint32(4, body.length + 4, true);
  header.set([0x57, 0x45, 0x42, 0x50], 8);
  return concat([header, body]);
}

// ------------------------------------------------------------------ the check

/** How EXIF, XMP and IPTC start, wherever they are. */
const TRACES = ["Exif\0\0MM\0*", "Exif\0\0II*\0", "http://ns.adobe.com/", "<x:xmpmeta", "<?xpacket", "Photoshop 3.0\0", "Raw profile type "];

/** Reads the file made again: only blocks of the picture, nothing after it, no trace of metadata. */
function isClean(b: Uint8Array, format: StripFormat): boolean {
  if (format !== "avif") {
    const all = blocks(b, format);
    if ((format === "jpg" ? readJpeg(b).end : all.at(-1)?.end) !== b.length) return false;
    if (!all.every((x) => KEEP[format].has(x.type) || PROFILES.has(x.type) || isOrientation(b.subarray(x.start, x.end)))) return false;
  }
  return TRACES.every((text) => {
    for (let at = find(b, text); at >= 0; at = find(b, text, at + 1)) if (!isOrientation(b.subarray(at - 4, at + 32))) return false;
    return true;
  });
}

// ------------------------------------------------------------------ orientation

/** An EXIF block holding only the orientation. */
const orientationTiff = (orientation: number): number[] => [
  0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, // big endian, first IFD at 8
  0x00, 0x01, // one entry
  0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, orientation >> 8, orientation & 0xff, 0x00, 0x00, // Orientation SHORT
  0x00, 0x00, 0x00, 0x00, // no next IFD
];

/** The same as a JPEG APP1 segment. */
export function orientationSegment(orientation: number): Uint8Array {
  const body = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00, ...orientationTiff(orientation)]; // "Exif\0\0"
  return new Uint8Array([0xff, 0xe1, 0, body.length + 2, ...body]);
}

function pngChunk(type: string, data: number[]): Uint8Array {
  const body = [...type].map((c) => c.charCodeAt(0)).concat(data);
  let crc = -1;
  for (const byte of body) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  const out = new Uint8Array(body.length + 8);
  out.set(body, 4);
  new DataView(out.buffer).setUint32(0, data.length);
  new DataView(out.buffer).setUint32(body.length + 4, ~crc);
  return out;
}

/** Is this block one that strip() wrote? */
function isOrientation(block: Uint8Array): boolean {
  const same = (made: Uint8Array | number[], at = 0) => block.length >= made.length + at && [...made].every((x, i) => block[at + i] === x);
  return [2, 3, 4, 5, 6, 7, 8].some((o) => same(orientationSegment(o)) || same(pngChunk("eXIf", orientationTiff(o))) || (ascii(block, 0, 4) === "EXIF" && same(orientationTiff(o), 8)));
}

/** The EXIF orientation of a JPEG, PNG or WebP (1 to 8); 1 when there is none. */
export function orientationOf(b: Uint8Array): number {
  const format = stripFormat(b);
  if (!format || format === "avif") return 1; // AVIF turns the picture with a property of its own
  for (const { start, end } of blocks(b, format)) {
    const name = ascii(b, format === "webp" ? start : start + 4, 4);
    if (!/^exif$/i.test(name) || (format === "jpg" && b[start + 1] !== 0xe1)) continue;
    const tiff = format === "jpg" || ascii(b, start + 8, 4) === "Exif" ? start + (format === "jpg" ? 10 : 14) : start + 8;
    try {
      const view = new DataView(b.buffer, b.byteOffset + tiff, end - tiff);
      const little = view.getUint16(0) === 0x4949;
      const ifd = view.getUint32(4, little);
      for (let i = 0; i < view.getUint16(ifd, little); i++) {
        const entry = ifd + 2 + i * 12;
        if (view.getUint16(entry, little) === 0x0112) return view.getUint16(entry + 8, little);
      }
    } catch {
      // A damaged EXIF block says nothing.
    }
    return 1;
  }
  return 1;
}

// ------------------------------------------------------------------ AVIF

/** An EXIF item that says nothing: some readers refuse one full of zeros. */
const EMPTY_EXIF = [0, 0, 0, 0, 0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0];

/**
 * In AVIF, EXIF and XMP are items of the file like the picture itself. Their bytes are
 * blanked where they are, so that no address in the file has to move.
 */
function blankAvif(b: Uint8Array): Uint8Array {
  const out = b.slice();
  const view = new DataView(out.buffer);
  const boxes = (at: number, end: number): Block[] => {
    const list: Block[] = [];
    while (at + 8 <= end) {
      const long = view.getUint32(at) === 1;
      const size = long ? Number(view.getBigUint64(at + 8)) : view.getUint32(at) || end - at;
      list.push({ type: ascii(out, at + 4, 4), start: at + (long ? 16 : 8), end: Math.min(at + size, end) });
      at += Math.max(size, 8);
    }
    return list;
  };
  const meta = boxes(0, out.length).find((x) => x.type === "meta");
  const inside = meta ? boxes(meta.start + 4, meta.end) : [];
  const [names, places, data] = ["iinf", "iloc", "idat"].map((type) => inside.find((x) => x.type === type));
  if (!names || !places) return out;
  const items = new Map<number, string>();
  for (const { start, end } of boxes(names.start + (out[names.start] ? 8 : 6), names.end)) {
    const wide = out[start] >= 3;
    if (start + 14 <= end) items.set(wide ? view.getUint32(start + 4) : view.getUint16(start + 4), ascii(out, start + (wide ? 10 : 8), 4));
  }
  const version = out[places.start];
  const [sizes, bases] = [out[places.start + 4], out[places.start + 5]];
  let at = places.start + 6;
  const read = (n: number): number => {
    at += n;
    return n === 8 ? Number(view.getBigUint64(at - 8)) : n === 4 ? view.getUint32(at - 4) : n === 2 ? view.getUint16(at - 2) : 0;
  };
  for (let left = read(version === 2 ? 4 : 2); left > 0; left--) {
    const type = items.get(read(version === 2 ? 4 : 2));
    const inData = version > 0 && (read(2) & 15) === 1;
    read(2);
    const base = read(bases >> 4) + (inData && data ? data.start : 0);
    for (let extents = read(2); extents > 0; extents--) {
      if (version > 0) read(bases & 15);
      const start = base + read(sizes >> 4);
      const length = read(sizes & 15);
      if (type === "Exif") out.fill(0, start, start + length).set(EMPTY_EXIF.slice(0, length), start);
      if (type === "mime") out.fill(0x20, start, start + length);
    }
  }
  return out;
}

// ------------------------------------------------------------------ what follows the photo

export type Extra = "video" | "hdr" | "picture";

/** Their names, for "Also removed: ...". */
export const EXTRAS: Record<Extra, string> = {
  video: t("the video of the motion photo"),
  hdr: t("the HDR brightness map"),
  picture: t("a second picture"),
};

/** What a phone or a camera put after the photo in the same JPEG, and strip() leaves out. */
export function extras(b: Uint8Array): Extra[] {
  if (stripFormat(b) !== "jpg") return [];
  const found = new Set<Extra>();
  let { end } = readJpeg(b);
  let video = find(b, "ftyp", end);
  while (video >= 0 && !/^(mp4|iso|avc|hvc|M4V|qt  |3g|mmp4|MSNV)/.test(ascii(b, video + 4, 4))) video = find(b, "ftyp", video + 4);
  // The pictures come before the video, whose bytes can look like anything.
  for (let at = find(b, "\xff\xd8\xff", end); at >= 0 && (video < 0 || at < video); at = find(b, "\xff\xd8\xff", end)) {
    const next = readJpeg(b.subarray(at));
    end = at + Math.max(3, next.end);
    if (!next.segments.some((s) => s.marker === 0xda)) continue;
    const data = next.segments.filter((s) => s.marker === 0xe1 || s.marker === 0xe2).map((s) => ascii(b, at + s.start, Math.min(s.end - s.start, 4000)));
    found.add(data.some((text) => /hdr-?gain-?map|hdrgm|21496/i.test(text)) ? "hdr" : "picture");
  }
  if (video >= 0) found.add("video");
  return [...found];
}
