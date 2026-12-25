// Is an Office file whole? LibreOffice tries to repair a damaged one again and again, without
// an end and without a word: what is cut or changed is looked for before it starts.

/** The parts without which LibreOffice opens nothing. It goes on without a picture. */
const NEEDED = /(\.(xml|rels)|^mimetype)$/i;

const PART = 0x04034b50;
const LISTED = 0x02014b50;
const END = 0x06054b50;
const LONGEST_COMMENT = 0xffff;
/** First bytes of the older files, and of the newer ones with a password. */
const OLDER = 0xe011cfd0;
const FREE = 0xffffffff;

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
  return n;
});

export interface OfficeFile {
  damaged: boolean;
  /** Bytes of text to read, once unpacked: what takes LibreOffice most of its time. */
  text: number;
}

type View = (start: number, end: number) => Promise<DataView>;

/**
 * Word, Excel, PowerPoint and OpenDocument files are ZIP archives: the list of their parts, at
 * the end, says where each one is and gives a checksum. What is neither such an archive nor an
 * older file, or not a usual one, is for LibreOffice to judge.
 */
export async function checkOfficeFile(file: Blob): Promise<OfficeFile> {
  const view: View = async (start, end) => new DataView(await file.slice(start, end).arrayBuffer());
  const unknown = { damaged: false, text: file.size };
  const damaged = { damaged: true, text: 0 };
  const head = await view(0, 4);
  const kind = head.byteLength === 4 && head.getUint32(0, true);
  if (kind === OLDER) return (await isCut(file.size, view)) ? damaged : unknown;
  if (kind !== PART) return unknown;

  const tail = await view(Math.max(0, file.size - LONGEST_COMMENT - 22), file.size);
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== END) end--;
  if (end < 0) return damaged; // the end is missing
  const count = tail.getUint16(end + 10, true);
  const size = tail.getUint32(end + 12, true);
  const place = tail.getUint32(end + 16, true);
  if (count === 0xffff || size === 0xffffffff || place === 0xffffffff) return unknown; // over 4 GB
  const start = file.size - tail.byteLength + end - size;
  const added = start - place; // bytes before the archive; under 0, some of its own are missing
  if (added < 0) return damaged;

  const list = await view(start, start + size);
  let text = 0;
  for (let i = 0, p = 0; i < count; i++) {
    if (p + 46 > size || list.getUint32(p, true) !== LISTED) return damaged;
    const [flags, method] = [list.getUint16(p + 8, true), list.getUint16(p + 10, true)];
    const [crc, packed, unpacked] = [16, 20, 24].map((at) => list.getUint32(p + at, true));
    const from = added + list.getUint32(p + 42, true);
    const nameEnd = p + 46 + list.getUint16(p + 28, true);
    const name = new TextDecoder().decode(list.buffer.slice(p + 46, nameEnd));
    p = nameEnd + list.getUint16(p + 30, true) + list.getUint16(p + 32, true);
    if (packed === 0xffffffff || from === added + 0xffffffff) return unknown;

    const part = await view(from, from + 30);
    if (part.byteLength < 30 || part.getUint32(0, true) !== PART) return damaged;
    const data = from + 30 + part.getUint16(26, true) + part.getUint16(28, true);
    if (data + packed > start) return damaged;
    if (!NEEDED.test(name)) continue;
    text += unpacked;
    if (!packed || flags & 1 || (method !== 0 && method !== 8)) continue;
    let inflate: DecompressionStream | undefined;
    try {
      if (method) inflate = new DecompressionStream("deflate-raw");
    } catch {
      return unknown; // a browser from before 2023
    }
    if ((await checksum(file.slice(data, data + packed), inflate)) !== crc) return damaged;
  }
  return { damaged: false, text };
}

/**
 * An older file (.doc, .xls, .ppt) is a row of sectors. Tables, whose places the header gives,
 * have four bytes for each sector: it is cut when it ends before the last one in use.
 */
async function isCut(size: number, view: View): Promise<boolean> {
  const head = await view(0, 512);
  if (head.byteLength < 512) return true;
  const sector = 2 ** head.getUint16(30, true);
  if (sector !== 512 && sector !== 4096) return false;
  const read = async (place: number) => {
    const { byteLength, buffer } = await view((place + 1) * sector, (place + 2) * sector);
    return byteLength < sector ? null : new Uint32Array(buffer);
  };
  // 109 places in the header, then others in sectors of their own, each naming the next one.
  const places = Array.from({ length: 109 }, (_, i) => head.getUint32(76 + 4 * i, true));
  for (let next = head.getUint32(68, true), left = head.getUint32(72, true); left > 0; left--) {
    const more = await read(next);
    if (!more) return true;
    places.push(...more.subarray(0, -1));
    next = more.at(-1)!;
  }
  let last = -1;
  for (const [i, place] of places.slice(0, head.getUint32(44, true)).entries()) {
    const table = await read(place);
    if (!table) return true;
    let used = table.length;
    while (used && table[used - 1] === FREE) used--;
    if (used) last = i * table.length + used - 1;
  }
  return size <= (last + 1) * sector;
}

/** CRC-32 of a part, read piece by piece; null when it cannot be unpacked. */
async function checksum(part: Blob, inflate?: DecompressionStream): Promise<number | null> {
  const stream: ReadableStream<Uint8Array> = inflate ? part.stream().pipeThrough(inflate) : part.stream();
  const reader = stream.getReader();
  let crc = -1;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return ~crc >>> 0;
      for (const byte of value) crc = (crc >>> 8) ^ CRC[(crc ^ byte) & 0xff];
    }
  } catch (error) {
    if (error instanceof DOMException) throw error; // the file itself cannot be read any more
    return null;
  }
}
