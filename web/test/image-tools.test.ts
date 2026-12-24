// Image tools: metadata removal (byte level), compression plan, partials.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import ExifReader from "exifreader";
import { find } from "../src/bytes";
import { animation, inspect, isCut, keepsMoving } from "../src/inspect";
import { joinTiffs, tiffPages } from "../src/tiff";
import { extras, orientationOf, orientationSegment, strip, stripFormat } from "../src/tools/strip";
import { fitInside, inputType, planFor } from "../src/tools/compressPlan";
import { expandPartials } from "../shared/partials.mjs";

const seg = (marker: number, body: number[]) => [0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 0xff, ...body];
const text = (s: string) => [...s].map((c) => c.charCodeAt(0));
const fixture = (name: string) => new Uint8Array(readFileSync(new URL(`../e2e/fixtures/${name}`, import.meta.url)));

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
    expect(() => strip(fixture("corrupt.jpg"), { keepProfile: true })).toThrow("damaged");
  });

  it("keeps only the first picture of a motion photo and says what goes", () => {
    const motion = fixture("motion.jpg");
    const out = strip(motion, { keepProfile: true, orientation: orientationOf(motion) });
    expect(orientationOf(motion)).toBe(6);
    expect(orientationOf(out)).toBe(6);
    expect(["TestCam", "ftyp", "+49.60"].map((s) => find(out, s))).toEqual([-1, -1, -1]);
    expect(Object.keys(ExifReader.load(out.buffer as ArrayBuffer, { expanded: true }).exif ?? {})).toEqual(["Orientation"]);
    expect(extras(motion)).toEqual(["picture", "video"]);
    expect(extras(out)).toEqual([]);
  });

  it("tells an HDR brightness map from a second picture", () => {
    const map = new Uint8Array([0xff, 0xd8, ...seg(0xe1, text('http://ns.adobe.com/xap/1.0/\0<x hdrgm:Version="1.0"/>')), 0xff, 0xda, 0, 2, 1, 0xff, 0xd9]);
    expect(extras(new Uint8Array([...jpeg(), ...map]))).toEqual(["hdr"]);
    expect(extras(new Uint8Array([...jpeg(), ...jpeg()]))).toEqual(["picture"]);
    expect(extras(new Uint8Array([...jpeg(), ...text("SEFT, a few words of a phone")]))).toEqual([]);
  });

  it("drops the small copy inside a JFIF header", () => {
    const jfif = [...text("JFIF"), 0, 1, 1, 0, 0, 1, 0, 1, 2, 1, 9, 9, 9, 8, 8, 8];
    const out = strip(new Uint8Array([0xff, 0xd8, ...seg(0xe0, jfif), 0xff, 0xda, 0, 2, 1, 0xff, 0xd9]), { keepProfile: true });
    expect([...out]).toEqual([0xff, 0xd8, ...seg(0xe0, [...jfif.slice(0, 12), 0, 0]), 0xff, 0xda, 0, 2, 1, 0xff, 0xd9]);
  });

  it("gives no file when a trace of metadata stays", () => {
    const hidden = new Uint8Array([0xff, 0xd8, ...seg(0xe2, text("ICC_PROFILE\0\x01\x01<x:xmpmeta/>")), 0xff, 0xda, 0, 2, 1, 0xff, 0xd9]);
    expect(() => strip(hidden, { keepProfile: true })).toThrow("no file was made");
    expect(strip(hidden, { keepProfile: false }).length).toBe(9);
  });

  it("writes back the orientation of a PNG and of a WebP", () => {
    const tiff = [...orientationSegment(6).slice(10)];
    const png = fixture("alpha.png");
    const turned = new Uint8Array([...png.slice(0, 33), 0, 0, 0, tiff.length, ...text("eXIf"), ...tiff, 0, 0, 0, 0, ...png.slice(33)]);
    expect(orientationOf(turned)).toBe(6);
    const out = strip(turned, { keepProfile: true, orientation: 6 });
    expect(orientationOf(out)).toBe(6);
    expect(out.length).toBe(turned.length); // the same block, with its checksum
    expect(strip(turned, { keepProfile: true })).toEqual(png);
    const webp = fixture("animated.webp");
    const cleaned = strip(webp, { keepProfile: true, orientation: 8 });
    expect(orientationOf(cleaned)).toBe(8);
    expect(cleaned[20]).toBe(webp[20] | 0x08);
    expect(animation(cleaned)).toEqual(animation(webp));
  });

  it("blanks the EXIF of an AVIF where it is", () => {
    const at = (b: Uint8Array) => find(b, "TestCam");
    const avif = fixture("light-gps.avif");
    expect(at(avif)).toBeGreaterThan(0);
    const out = strip(avif, { keepProfile: true });
    expect([out.length, at(out)]).toEqual([avif.length, -1]);
  });
});

describe("what a file holds", () => {
  it("finds a photo cut short, and only that", async () => {
    const photo = fixture("photo-gps.jpg");
    expect(isCut(fixture("cut.jpg"))).toBe(true);
    expect(isCut(photo.slice(0, -2))).toBe(true);
    expect((await inspect(new Blob([fixture("cut.jpg")]))).cut).toBe(true);
    // Zeros where the end should be: a copy that stopped.
    expect((await inspect(new Blob([fixture("cut.jpg"), new Uint8Array(500)]))).cut).toBe(true);
    // Healthy: as it is, a motion photo, bytes after the end, one that is no JPEG inside.
    for (const parts of [[photo], [fixture("motion.jpg")], [photo, new Uint8Array(500)], [photo, new Uint8Array(500).fill(0xff)], [fixture("corrupt.jpg")]]) {
      expect((await inspect(new Blob(parts as BlobPart[]))).cut).toBe(false);
    }
  });

  it("counts the frames of an animation", async () => {
    for (const name of ["animated.gif", "animated.webp", "animated.png"]) expect((await inspect(new Blob([fixture(name)]))).animation, name).toEqual({ frames: 6, width: 120, height: 80 });
    expect((await inspect(new Blob([fixture("animated.avif")]))).animation?.frames).toBe(6);
    for (const name of ["alpha.png", "small.webp", "photo-gps.jpg", "scan.png"]) expect((await inspect(new Blob([fixture(name)]))).animation, name).toBeNull();
  });

  it("keeps an animation moving between GIF and WebP, up to a size", () => {
    const a = { frames: 100, width: 600, height: 400 };
    expect(keepsMoving(a, "gif", "webp")).toBe(true);
    expect(keepsMoving(a, "gif", "png")).toBe(false);
    expect(keepsMoving(a, "png", "webp")).toBe(false);
    expect(keepsMoving({ ...a, frames: 1000 }, "gif", "webp")).toBe(false);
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

describe("TIFF pages", () => {
  /** A picture of one pixel; its text, too long for a directory, is found by two of them (as with EXIF data). */
  const page = (pixel: number, name: string) => {
    const odd = name.length % 2;
    const main = 10 + name.length + odd;
    const exif = main + 2 + 12 * 6 + 4;
    const b = new Uint8Array(exif + 2 + 12 + 4 + odd);
    const view = new DataView(b.buffer);
    b.set([0x49, 0x49, 42, 0, main, 0, 0, 0, pixel, 0, ...text(name)]);
    const directory = (at: number, tags: number[][]) => {
      view.setUint16(at, tags.length, true);
      tags.forEach(([id, type, count, value], i) => {
        view.setUint16(at + 2 + 12 * i, id, true);
        view.setUint16(at + 4 + 12 * i, type, true);
        view.setUint32(at + 6 + 12 * i, count, true);
        view.setUint32(at + 10 + 12 * i, value, true);
      });
    };
    directory(main, [[256, 3, 1, 1], [257, 3, 1, 1], [273, 4, 1, 8], [279, 4, 1, 1], [305, 2, name.length, 10], [34665, 4, 1, exif]]);
    directory(exif, [[36867, 2, name.length, 10]]);
    return b;
  };

  it("leaves smaller copies out, and reads what it can of a damaged file", () => {
    expect(tiffPages(fixture("pages.tiff"))).toEqual([0, 2, 3]);
    expect(tiffPages(new Uint8Array([0x49, 0x49, 0x2a, 0, 99, 0, 0, 0]))).toEqual([0]);
  });

  it("joins one-page files, each page keeping its pixels and its texts", () => {
    const joined = joinTiffs([page(11, "first"), page(22, "second one"), page(33, "third")]);
    expect(tiffPages(joined)).toEqual([0, 1, 2]);
    const long = (at: number) => new DataView(joined.buffer).getUint32(at, true);
    const read = (at: number) => String.fromCharCode(...joined.subarray(long(at + 8), long(at + 8) + long(at + 4)));
    const found = [];
    for (let at = long(4); at; at = long(at + 2 + 12 * 6)) {
      const tag = (i: number) => at + 2 + 12 * i;
      found.push([joined[long(tag(2) + 8)], read(tag(4)), read(long(tag(5) + 8) + 2)]);
    }
    expect(found).toEqual([[11, "first", "first"], [22, "second one", "second one"], [33, "third", "third"]]);
  });
});
