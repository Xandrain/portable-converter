// Colour vision deficiency simulation and text contrast. The simulation follows
// libDaltonLens (Nicolas Burrus, public domain): Viénot, Brettel and Mollon 1999 for
// protanopia and deuteranopia, Brettel, Viénot and Mollon 1997 for tritanopia, in linear
// RGB; a partial deficiency is a mix of the normal and the dichromat colour. Contrast is the
// WCAG 2 ratio.

export type Deficiency = "protan" | "deutan" | "tritan" | "achroma";

const VIENOT: Record<"protan" | "deutan", number[]> = {
  protan: [0.11238, 0.88762, 0.0, 0.11238, 0.88762, -0.0, 0.00401, -0.00401, 1.0],
  deutan: [0.29275, 0.70725, 0.0, 0.29275, 0.70725, -0.0, -0.02234, 0.02234, 1.0],
};
const BRETTEL_TRITAN = {
  h1: [1.01277, 0.13548, -0.14826, -0.01243, 0.86812, 0.14431, 0.07589, 0.805, 0.11911],
  h2: [0.93678, 0.18979, -0.12657, 0.06154, 0.81526, 0.1232, -0.37562, 1.12767, 0.24796],
  normal: [0.03901, -0.02788, -0.01113],
};

/** sRGB 0..255 to linear 0..1, by table. */
const TO_LINEAR = Float32Array.from({ length: 256 }, (_, v) => {
  const f = v / 255;
  return f < 0.04045 ? f / 12.92 : Math.pow((f + 0.055) / 1.055, 2.4);
});

export function toSrgb(linear: number): number {
  const v = linear <= 0.0031308 ? linear * 12.92 : 1.055 * Math.pow(Math.max(0, linear), 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(v * 255)));
}

/** One colour as seen with `kind` at `severity` (0 = normal vision, 1 = complete). */
export function simulateLinear(r: number, g: number, b: number, kind: Deficiency, severity = 1): [number, number, number] {
  let m: number[];
  if (kind === "achroma") {
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return [r + (y - r) * severity, g + (y - g) * severity, b + (y - b) * severity];
  }
  if (kind === "tritan") {
    const n = BRETTEL_TRITAN.normal;
    m = r * n[0] + g * n[1] + b * n[2] >= 0 ? BRETTEL_TRITAN.h1 : BRETTEL_TRITAN.h2;
  } else m = VIENOT[kind];
  const sr = m[0] * r + m[1] * g + m[2] * b;
  const sg = m[3] * r + m[4] * g + m[5] * b;
  const sb = m[6] * r + m[7] * g + m[8] * b;
  return [r + (sr - r) * severity, g + (sg - g) * severity, b + (sb - b) * severity];
}

/** Simulates RGBA pixels (canvas ImageData) in place. */
export function simulatePixels(data: Uint8ClampedArray, kind: Deficiency, severity = 1): void {
  // Colours repeat a lot in pictures and drawings: each one is computed once.
  const cache = new Map<number, number>();
  for (let i = 0; i < data.length; i += 4) {
    const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    let out = cache.get(key);
    if (out === undefined) {
      const [r, g, b] = simulateLinear(TO_LINEAR[data[i]], TO_LINEAR[data[i + 1]], TO_LINEAR[data[i + 2]], kind, severity);
      out = (toSrgb(r) << 16) | (toSrgb(g) << 8) | toSrgb(b);
      if (cache.size < 1 << 18) cache.set(key, out);
    }
    data[i] = out >> 16;
    data[i + 1] = (out >> 8) & 255;
    data[i + 2] = out & 255;
  }
}

export function parseHex(hex: string): [number, number, number] | null {
  const m = hex.trim().replace(/^#/, "").match(/^([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export const toHex = ([r, g, b]: [number, number, number]) => "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");

/** WCAG 2 relative luminance of an sRGB colour. */
export function luminance([r, g, b]: [number, number, number]): number {
  return 0.2126 * TO_LINEAR[r] + 0.7152 * TO_LINEAR[g] + 0.0722 * TO_LINEAR[b];
}

/** WCAG 2 contrast ratio, 1 to 21. */
export function contrast(a: [number, number, number], b: [number, number, number]): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** An sRGB colour as seen with `kind`. */
export function simulateColor(c: [number, number, number], kind: Deficiency, severity = 1): [number, number, number] {
  const [r, g, b] = simulateLinear(TO_LINEAR[c[0]], TO_LINEAR[c[1]], TO_LINEAR[c[2]], kind, severity);
  return [toSrgb(r), toSrgb(g), toSrgb(b)];
}
