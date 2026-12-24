// The first picture of a JPEG file, segment by segment. Phones add things after its end
// (a second photo, a brightness map, a video); a cut download or a failing memory card
// stops before it.

export interface Segment {
  marker: number;
  start: number;
  /** For a scan (0xda), its image data are included. */
  end: number;
}

export interface Jpeg {
  segments: Segment[];
  /** Where the picture ends: what follows is something else. */
  end: number;
  /** False when the data stop before the end marker: the bottom of the picture is missing. */
  complete: boolean;
}

/** The next marker from `at`; in image data, 0xff also starts stuffed bytes and restart marks. */
function nextMarker(b: Uint8Array, at: number): number {
  for (at = b.indexOf(0xff, at); at >= 0 && at < b.length - 1; at = b.indexOf(0xff, at + 1)) {
    const code = b[at + 1];
    if (code >= 0xc0 && code !== 0xff && !(code >= 0xd0 && code <= 0xd7)) return at;
  }
  return b.length;
}

export function readJpeg(b: Uint8Array): Jpeg {
  const segments: Segment[] = [];
  let at = nextMarker(b, 2);
  while (at < b.length) {
    const marker = b[at + 1];
    if (marker === 0xd9) return { segments, end: at + 2, complete: true };
    if (marker === 0xd8) break; // another picture starts: this one was cut
    let end = at + 2 + ((b[at + 2] << 8) | b[at + 3]);
    if (marker === 0xda) end = nextMarker(b, end);
    segments.push({ marker, start: at, end: Math.min(end, b.length) });
    // Bytes that belong to no segment are skipped, as decoders do.
    at = nextMarker(b, end);
  }
  return { segments, end: at, complete: false };
}
