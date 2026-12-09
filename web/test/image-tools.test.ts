// Image tools: metadata removal (byte level), compression plan, partials.
import { describe, expect, it } from "vitest";
import { orientationSegment, strip, stripFormat } from "../src/tools/strip";
import { fitInside, inputType, planFor } from "../src/tools/compressPlan";
import { expandPartials } from "../shared/partials.mjs";

const seg = (marker: number, body: number[]) => [0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 0xff, ...body];
const text = (s: string) => [...s].map((c) => c.charCodeAt(0));

function jpeg(): Uint8Array {
  return new Uint8Array([
    0xff, 0xd8,
    ...seg(0xe0, [...text("JFIF"), 0, 1, 1]),
    ...seg(0xe1, [...text("Exif"), 0, 0, 1, 2, 3, 4]),
    ...seg(0xe1, [...text("http://ns.adobe.com/xap/1.0/"), 0, 9, 9]),
    ...seg(0xe2, [...text("ICC_PROFILE"), 0, 1, 1, 7]),
    ...seg(0xed, [...text("Photoshop 3.0"), 0, 5]),
    ...seg(0xfe, text("a comment")),
    ...seg(0xdb, [0, 1, 2, 3]), // quantisation table
    0xff, 0xda, 0, 2, 0xaa, 0xbb, 0xff, 0x00, 0xcc, // scan
    0xff, 0xd9,
  ]);
}

function markers(b: Uint8Array): number[] {
  const out: number[] = [];
  for (let at = 2; at < b.length && b[at + 1] !== 0xda; at += 2 + ((b[at + 2] << 8) | b[at + 3])) out.push(b[at + 1]);
  return out;
}

describe("strip metadata", () => {
  it("keeps JFIF, the profile, the tables and the scan of a JPEG", () => {
    const out = strip(jpeg(), { keepProfile: true });
    expect(stripFormat(out)).toBe("jpg");
    expect(markers(out)).toEqual([0xe0, 0xe2, 0xdb]);
    expect(out.slice(-11).join()).toBe([0xff, 0xda, 0, 2, 0xaa, 0xbb, 0xff, 0x00, 0xcc, 0xff, 0xd9].join());
  });

  it("drops the profile when asked and writes back the orientation", () => {
    const out = strip(jpeg(), { keepProfile: false, orientation: 6 });
    expect(markers(out)).toEqual([0xe0, 0xe1, 0xdb]);
    const app1 = orientationSegment(6);
    expect(out.slice(2 + 2 + 2 + 7, 2 + 2 + 2 + 7 + app1.length).join()).toBe(app1.join());
  });

  it("keeps only the picture chunks of a PNG", () => {
    const chunk = (type: string, data: number[]) => [0, 0, 0, data.length, ...text(type), ...data, 1, 2, 3, 4];
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...chunk("IHDR", [1]), ...chunk("tEXt", [2]), ...chunk("eXIf", [3]), ...chunk("iCCP", [4]), ...chunk("IDAT", [5]), ...chunk("IEND", [])]);
    const types = (b: Uint8Array) => {
      const out = [];
      for (let at = 8; at < b.length; at += 12 + b[at + 3]) out.push(String.fromCharCode(...b.subarray(at + 4, at + 8)));
      return out;
    };
    expect(types(strip(png, { keepProfile: true }))).toEqual(["IHDR", "iCCP", "IDAT", "IEND"]);
    expect(types(strip(png, { keepProfile: false }))).toEqual(["IHDR", "IDAT", "IEND"]);
  });

  it("removes EXIF and XMP from a WebP and fixes its header", () => {
    const chunk = (type: string, data: number[]) => [...text(type), data.length, 0, 0, 0, ...data, ...(data.length & 1 ? [0] : [])];
    const body = [...text("WEBP"), ...chunk("VP8X", [0x2c, 0, 0, 0, 0, 0, 0, 0, 0, 0]), ...chunk("VP8 ", [1, 2, 3, 4]), ...chunk("EXIF", [1, 2, 3]), ...chunk("XMP ", [1])];
    const webp = new Uint8Array([...text("RIFF"), body.length, 0, 0, 0, ...body]);
    const out = strip(webp, { keepProfile: true });
    expect(new DataView(out.buffer).getUint32(4, true)).toBe(out.length - 8);
    expect(out[20]).toBe(0x20); // ICC flag kept, EXIF and XMP flags cleared
    expect(String.fromCharCode(...out)).not.toContain("EXIF");
  });

  it("refuses other files", () => {
    expect(() => strip(new Uint8Array([1, 2, 3, 4]), { keepProfile: true })).toThrow();
  });
});

describe("compress plan", () => {
  it("keeps the format or changes it", () => {
    expect(planFor("jpg", "same", "balanced", 0)).toEqual({ format: "jpg", quality: 75, maxSide: 0 });
    expect(planFor("png", "avif", "small", 1920).format).toBe("avif");
    expect(planFor("jpg", "png", "small", 0).quality).toBe(100);
  });
  it("reads the format from the name", () => {
    expect(inputType("a.JPEG")).toBe("jpg");
    expect(inputType("b.webp")).toBe("webp");
  });
  it("fits inside, never enlarges", () => {
    expect(fitInside(4000, 3000, 2000)).toEqual({ width: 2000, height: 1500 });
    expect(fitInside(800, 600, 2000)).toEqual({ width: 800, height: 600 });
    expect(fitInside(800, 600, 0)).toEqual({ width: 800, height: 600 });
  });
});

describe("page partials", () => {
  it("expands the site bar with the group", () => {
    const html = expandPartials('<!--#sitebar group="images" page="Compress an image"-->');
    expect(html).toContain('href="/tools/#group-images">Images</a>');
    expect(html).toContain('aria-current="page">Compress an image<');
  });
  it("fails on an unknown partial", () => {
    expect(() => expandPartials("<!--#nope-->")).toThrow();
  });
});
