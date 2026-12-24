// What a picture file holds beyond one still picture, read from its bytes without decoding
// it: an animation, several pages, a JPEG that stops too early. The person is told on the
// file's line before anything starts.
import { ascii, find } from "./bytes";
import { MOBILE } from "./device";
import { t } from "./i18n";
import { readJpeg } from "./jpeg";

export interface Animation {
  frames: number;
  width: number;
  height: number;
}

export interface Facts {
  /** Null for a still picture. */
  animation: Animation | null;
  /** A JPEG without its end: the bottom of the photo is grey, or missing. */
  cut: boolean;
}

const known = new WeakMap<Blob, Promise<Facts>>();

/** Reads a file once; nothing to say about a file that cannot be read. */
export function inspect(file: Blob): Promise<Facts> {
  let facts = known.get(file);
  if (!facts) known.set(file, (facts = look(file).catch(() => ({ animation: null, cut: false }))));
  return facts;
}

async function look(file: Blob): Promise<Facts> {
  const read = async (part: Blob) => new Uint8Array(await part.arrayBuffer());
  const head = await read(file.slice(0, 16));
  if (head[0] === 0xff && head[1] === 0xd8) {
    // Most photos end with the end marker: no need to read the rest of them.
    const whole = find(await read(file.slice(-32)), "\xff\xd9") >= 0;
    return { animation: null, cut: !whole && isCut(await read(file)) };
  }
  // A PNG says that it is animated before its picture.
  if (ascii(head, 1, 3) === "PNG") return { animation: animation(await read(file.slice(0, 1 << 20))), cut: false };
  const others = ascii(head, 0, 4) === "GIF8" || ascii(head, 8, 4) === "WEBP" || ascii(head, 4, 4) === "ftyp";
  return { animation: others ? animation(await read(file)) : null, cut: false };
}

/** True when a JPEG has its picture data but not its end. What follows the end does not count. */
export function isCut(b: Uint8Array): boolean {
  const { segments, complete } = readJpeg(b);
  return !complete && segments.some((s) => s.marker === 0xda);
}

/** The animation of a GIF, WebP, PNG (APNG) or AVIF file, or null. */
export function animation(b: Uint8Array): Animation | null {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let found: Animation = { frames: 0, width: 0, height: 0 };
  if (ascii(b, 0, 4) === "GIF8") {
    found = { frames: gifFrames(b), width: view.getUint16(6, true), height: view.getUint16(8, true) };
  } else if (ascii(b, 1, 3) === "PNG") {
    const control = find(b.subarray(0, Math.max(0, find(b, "IDAT"))), "acTL");
    if (control > 0) found = { frames: view.getUint32(control + 4), width: view.getUint32(16), height: view.getUint32(20) };
  } else if (ascii(b, 8, 8) === "WEBPVP8X" && b[20] & 2) {
    const side = (at: number) => 1 + (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16));
    found = { frames: 0, width: side(24), height: side(27) };
    for (let at = 12; at + 8 <= b.length; at += 8 + view.getUint32(at + 4, true) + (b[at + 4] & 1)) if (ascii(b, at, 4) === "ANMF") found.frames++;
  } else if (ascii(b, 4, 4) === "ftyp" && find(b.subarray(8, view.getUint32(0)), "avis") >= 0) {
    // An AVIF sequence: its number of pictures is in the sample table, as in a video.
    const table = find(b, "stsz");
    found.frames = table > 0 ? view.getUint32(table + 12) : 2;
  }
  return found.frames > 1 ? found : null;
}

function gifFrames(b: Uint8Array): number {
  const palette = (flags: number) => (flags & 0x80 ? 6 << (flags & 7) : 0);
  let frames = 0;
  let at = 13 + palette(b[10]);
  for (;;) {
    if (b[at] === 0x2c) {
      frames++;
      at += 11 + palette(b[at + 9]);
    } else if (b[at] === 0x21) at += 2;
    else return frames; // the end, or a damaged file
    while (b[at]) at += b[at] + 1;
    at++;
  }
}

/**
 * An animation is decoded whole, at about 8 bytes per pixel of each frame: 480 MB on a
 * computer, 190 MB on a phone. Bigger ones keep their first frame only.
 */
const MOST_PIXELS = MOBILE ? 24e6 : 60e6;

const MOVING = ["gif", "webp"];

/** Whether ImageMagick reads and writes animations in these two formats (ids). */
export const mayMove = (input: string, output: string): boolean => MOVING.includes(input) && MOVING.includes(output);

/** Whether this animation is converted whole. */
export const keepsMoving = (a: Animation, input: string, output: string): boolean =>
  mayMove(input, output) && a.frames * a.width * a.height <= MOST_PIXELS;

export const stillNote = (): string => t("Animation: only the first frame is kept.");
export const tooBigNote = (): string => t("This animation is too large: only the first frame is kept.");
export const cutNote = (): string => t("Incomplete photo: the end of the file is missing.");
