// Small helpers to read files byte by byte.

/** `n` bytes from `at`, one character each. */
export const ascii = (b: Uint8Array, at: number, n: number): string => String.fromCharCode(...b.subarray(at, at + n));

/** Position of `text` (one byte per character) from `from`, or -1. */
export function find(b: Uint8Array, text: string, from = 0): number {
  const first = text.charCodeAt(0);
  next: for (let at = b.indexOf(first, from); at >= 0; at = b.indexOf(first, at + 1)) {
    for (let i = 1; i < text.length; i++) if (b[at + i] !== text.charCodeAt(i)) continue next;
    return at;
  }
  return -1;
}

export function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
