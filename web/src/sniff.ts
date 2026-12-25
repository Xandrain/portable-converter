// What a file really is, from its first bytes ("magic numbers"), for files whose name
// says nothing or says something else: a photo saved without an extension, a JPEG named
// .png by a messaging app. Only signatures that name one format are trusted; ZIP (DOCX,
// XLSX, ODT...), OLE (DOC, XLS, PPT) and plain text keep what their name says.
import { detect, getFormat } from "./formats";
import type { InputFile } from "./files";

const ascii = (b: Uint8Array, at: number, text: string) => [...text].every((c, i) => b[at + i] === c.charCodeAt(0));

/** Format id from the first bytes (at least 64 are read), or null when not sure. */
export function sniffBytes(b: Uint8Array): string | null {
  if (b.length < 4) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (ascii(b, 0, "\x89PNG")) return "png";
  if (ascii(b, 0, "GIF8")) return "gif";
  if (ascii(b, 0, "8BPS")) return "psd";
  if (ascii(b, 0, "%PDF")) return "pdf";
  if (ascii(b, 0, "RIFF")) {
    if (ascii(b, 8, "WEBP")) return "webp";
    if (ascii(b, 8, "WAVE")) return "wav";
    if (ascii(b, 8, "AVI ")) return "avi";
    return null;
  }
  if (ascii(b, 0, "II*\0") || ascii(b, 0, "MM\0*")) return "tiff";
  if (ascii(b, 0, "BM") && b.length > 14 && b[6] === 0 && b[7] === 0 && b[8] === 0 && b[9] === 0) return "bmp";
  if (b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0) return "ico";
  if (ascii(b, 4, "ftyp")) {
    const brand = String.fromCharCode(...b.slice(8, 12));
    // "mif1" is said of any picture: the other names of the file tell which kind.
    if (/^(avif|avis)$/.test(brand) || (/^m[is]f1$/.test(brand) && /avi[fs]/.test(String.fromCharCode(...b.slice(16, Math.min(b[3], 64)))))) return "avif";
    if (/^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(brand)) return "heic";
    if (brand === "qt  ") return "mov";
    if (/^M4A /.test(brand)) return "aac";
    return "mp4";
  }
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) {
    return String.fromCharCode(...b.slice(0, 64)).includes("webm") ? "webm" : "mkv";
  }
  if (ascii(b, 0, "fLaC")) return "flac";
  if (ascii(b, 0, "OggS")) return "ogg";
  if (ascii(b, 0, "ID3")) return "mp3";
  if (b[0] === 0xff && (b[1] & 0xf6) === 0xf0) return "aac"; // ADTS
  if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return "mp3"; // MPEG audio frame
  if (ascii(b, 0, "{\\rtf")) return "rtf";
  const head = new TextDecoder().decode(b.slice(0, 256)).trimStart().toLowerCase();
  if (head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"))) return "svg";
  return null;
}

/** Same family of signature: a name ending in .jpeg for a "jpg" is no reason to rename. */
const sameFormat = (a: string, b: string) => a === b || (a === "gif" && b === "agif");

/**
 * The files with a name that matches their content: "IMG_0001" holding a JPEG becomes
 * "IMG_0001.jpg", "photo.png" holding a JPEG becomes "photo.jpg". Files the bytes do not
 * identify, or whose name already agrees, are returned as they are.
 */
export async function identify(inputs: InputFile[]): Promise<InputFile[]> {
  return Promise.all(
    inputs.map(async (input) => {
      const { file } = input;
      if (!file.size) return input;
      let sniffed: string | null = null;
      try {
        sniffed = sniffBytes(new Uint8Array(await file.slice(0, 256).arrayBuffer()));
      } catch {
        return input;
      }
      if (!sniffed) return input;
      const named = detect(file.name)?.id;
      if (named && sameFormat(named, sniffed)) return input;
      const dot = file.name.lastIndexOf(".");
      const stem = named && dot > 0 ? file.name.slice(0, dot) : file.name;
      const name = `${stem}.${getFormat(sniffed).extensions[0]}`;
      return { ...input, file: new File([file], name, { type: file.type, lastModified: file.lastModified }) };
    }),
  );
}
