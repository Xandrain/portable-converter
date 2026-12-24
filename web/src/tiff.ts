// TIFF files, read from their bytes. Each picture has a directory: a list of tags (size,
// place of the pixels...), then the address of the next directory. A page of a scan is one
// of these pictures.
import { concat } from "./bytes";

/** Bytes of a value, by TIFF type. */
const SIZES = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8, 4, 0, 0, 8, 8, 8];

/** Tags whose values are the addresses of pixels, or of directories (with their own addresses). */
const PIXELS = [273, 324];
const DIRECTORIES = [330, 34665, 34853];

interface Tag {
  id: number;
  type: number;
  count: number;
  /** Address of the value... */
  at: number;
  /** ...which is this place in the directory when the value is short enough. */
  field: number;
}

class Tiff {
  private readonly view: DataView;
  private readonly little: boolean;
  /** BigTIFF: addresses of 64 bits. */
  private readonly big: boolean;
  /** Where the address of the first directory is. */
  readonly start: number;

  constructor(b: Uint8Array) {
    this.view = new DataView(b.buffer, b.byteOffset, b.byteLength);
    this.little = b[0] === 0x49;
    this.big = this.short(2) === 43;
    this.start = this.big ? 8 : 4;
  }

  short(at: number): number {
    return this.view.getUint16(at, this.little);
  }

  long(at: number): number {
    return this.view.getUint32(at, this.little);
  }

  address(at: number): number {
    return this.big ? Number(this.view.getBigUint64(at, this.little)) : this.long(at);
  }

  setLong(at: number, value: number): void {
    this.view.setUint32(at, value, this.little);
  }

  /** The tags of a directory, and where the address of the next one is. */
  directory(at: number): { tags: Tag[]; next: number } {
    const [count, size, inline] = this.big ? [this.address(at), 20, 8] : [this.short(at), 12, 4];
    const first = at + (this.big ? 8 : 2);
    const tags: Tag[] = [];
    for (let entry = first; entry < first + count * size; entry += size) {
      const type = this.short(entry + 2);
      const values = this.address(entry + 4);
      const field = entry + size - inline;
      tags.push({ id: this.short(entry), type, count: values, field, at: (SIZES[type] ?? 0) * values > inline ? this.address(field) : field });
    }
    return { tags, next: first + count * size };
  }
}

/** Places, among the pictures of a TIFF, of its pages: smaller copies and masks are not pages. */
export function tiffPages(b: Uint8Array): number[] {
  const pages: number[] = [];
  try {
    const tiff = new Tiff(b);
    const seen = new Set<number>();
    for (let at = tiff.address(tiff.start), n = 0; at && !seen.has(at); n++) {
      seen.add(at);
      const { tags, next } = tiff.directory(at);
      const kind = (id: number) => {
        const tag = tags.find((t) => t.id === id);
        return !tag ? 0 : tag.type === 3 ? tiff.short(tag.at) : tiff.long(tag.at);
      };
      if (!(kind(254) & 5) && kind(255) !== 2) pages.push(n);
      at = tiff.address(next);
    }
  } catch {
    // Damaged after some pages: ImageMagick reads what it can.
  }
  return pages.length ? pages : [0];
}

/** One TIFF from one-page TIFFs written by ImageMagick, without encoding them again. */
export function joinTiffs(files: Uint8Array[]): Uint8Array {
  // A directory starts at an even address.
  const joined = concat(files.flatMap((f) => [f, new Uint8Array(f.length % 2)]));
  const whole = new Tiff(joined);
  let link = whole.start;
  let start = 0;
  for (const file of files) {
    const part = new Tiff(joined.subarray(start, start + file.length));
    const first = part.long(part.start);
    const next = moveAddresses(part, first, start);
    whole.setLong(link, start + first);
    link = start + next;
    start += file.length + (file.length % 2);
  }
  return joined;
}

/** The addresses in a file count from its start: they grow by what is now before it. */
function moveAddresses(part: Tiff, directory: number, by: number): number {
  const { tags, next } = part.directory(directory);
  for (const { id, count, at, field } of tags) {
    if (PIXELS.includes(id) || DIRECTORIES.includes(id)) {
      for (let place = at; place < at + 4 * count; place += 4) {
        const address = part.long(place);
        if (DIRECTORIES.includes(id)) moveAddresses(part, address, by);
        part.setLong(place, address + by);
      }
    }
    if (at !== field) part.setLong(field, at + by);
  }
  return next;
}
