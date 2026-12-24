import { readFileSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";
import { PDFDocument, type PDFRawStream } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";
import { organizePlan, unchanged } from "../src/tools/organizePlan";
import { plainPng } from "../src/tools/plainPng";
import { explain, notKept, pageRanges } from "../src/tools/qpdf";
import { isTiff } from "../src/tools/tiff";
import { tiffPages } from "../src/tiff";

describe("page ranges", () => {
  it("reads what people type", () => {
    expect(pageRanges("1-3, 5, 8-")).toBe("1-3,5,8-z");
    expect(pageRanges("2–4")).toBe("2-4");
    expect(pageRanges("-3")).toBe("1-3");
    expect(pageRanges("7")).toBe("7");
  });
  it("refuses the rest", () => {
    expect(pageRanges("")).toBeNull();
    expect(pageRanges("a-b")).toBeNull();
    expect(pageRanges("0")).toBeNull();
    expect(pageRanges("-")).toBeNull();
  });
});

describe("organize", () => {
  const p = (source: number, rotate = 0, deleted = false) => ({ source, rotate, deleted });
  it("keeps the order, drops deleted pages, numbers rotations in the new order", () => {
    expect(organizePlan([p(3), p(1, 90), p(2, 0, true), p(4, 180), p(5, 90)])).toEqual({
      range: "3,1,4,5", turns: ["--rotate=+90:2,4", "--rotate=+180:3"],
    });
  });
  it("refuses an empty document and sees when nothing changed", () => {
    expect(() => organizePlan([p(1, 0, true)])).toThrow();
    expect(unchanged([p(1), p(2)])).toBe(true);
    expect(unchanged([p(2), p(1)])).toBe(false);
  });
});

describe("qpdf messages", () => {
  it("explains what is wrong with a file", () => {
    expect(explain("qpdf: /in/0.pdf: invalid password")).toBe("This PDF has a password: unlock it first.");
    expect(explain("qpdf: /in/0.pdf: not a PDF file")).toBe("This file is not a PDF.");
    expect(explain("qpdf: stream inflate: inflate: data: incorrect header check")).toBe("This PDF is too damaged to be read.");
  });
  // What qpdf 12 wrote for a PDF cut in two, one with junk in the middle, a text file...
  it.each([
    ["WARNING: /in/0.pdf: can't find PDF header\nqpdf: /in/0.pdf: can't find startxref", "This file is not a PDF."],
    ["qpdf: /in/0.pdf: can't find startxref", "This PDF is too damaged to be read."],
    ["qpdf: /in/0.pdf (object 30 0, offset 3095): expected endstream", "This PDF is too damaged to be read."],
    ["qpdf: /in/0.pdf: unable to find page tree", "This PDF is too damaged to be read."],
    ["qpdf: number 99 out of range", "Some of these pages are not in the PDF."],
    ["qpdf: something new", "This file could not be processed."],
  ])("%s", (said, text) => expect(explain(said)).toBe(text));
  it("says in one sentence what a new PDF does not keep", () => {
    expect(notKept([])).toBeUndefined();
    expect(notKept(["bookmarks", "tags"])).toBe("Not kept: the bookmarks of the other PDFs and the accessibility tags.");
    expect(notKept(["all but pages"])).toMatch(/^Only the pages.*fields\.$/);
    expect(notKept(["all but pages", "certainty"])).toMatch(/^Only the pages.* pictures of other pages may still be in the file\.$/);
  });
});

import { correctFilter, encoderArgs, parseMeasured, TARGETS } from "../src/tools/loudnorm";

describe("TIFF pages", () => {
  /** A TIFF without pixels: one list of tags per kind of picture (NewSubfileType), null for none. */
  const tiff = (kinds: (number | null)[], { little = true, big = false, loop = false } = {}) => {
    const [head, count, entry, link] = big ? [16, 8, 20, 8] : [8, 2, 12, 4];
    const size = count + 2 * entry + link;
    const view = new DataView(new ArrayBuffer(head + kinds.length * size));
    const offset = (at: number, value: number) => (big ? view.setBigUint64(at, BigInt(value), little) : view.setUint32(at, value, little));
    view.setUint16(0, little ? 0x4949 : 0x4d4d);
    view.setUint16(2, big ? 43 : 42, little);
    offset(big ? 8 : 4, head);
    kinds.forEach((kind, i) => {
      const at = head + i * size;
      const tags = kind === null ? [[256, 100]] : [[254, kind], [256, 100]];
      if (big) offset(at, tags.length);
      else view.setUint16(at, tags.length, little);
      tags.forEach(([tag, value], n) => {
        view.setUint16(at + count + n * entry, tag, little);
        view.setUint32(at + count + n * entry + (big ? 12 : 8), value, little);
      });
      offset(at + count + tags.length * entry, i + 1 < kinds.length ? at + size : loop ? head : 0);
    });
    return new Uint8Array(view.buffer);
  };
  it("knows a TIFF by its first bytes", () => {
    for (const little of [true, false]) for (const big of [true, false]) expect(isTiff(tiff([0], { little, big }))).toBe(true);
    expect(isTiff(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe(false);
    expect(isTiff(new Uint8Array())).toBe(false);
  });
  it("counts the pages, without the small copies and the masks", () => {
    for (const little of [true, false]) for (const big of [true, false]) expect(tiffPages(tiff([null, 2, 0], { little, big }))).toEqual([0, 1, 2]);
    expect(tiffPages(tiff([1, 0, 1, 4, 2]))).toEqual([1, 4]);
    expect(tiffPages(tiff([1]))).toEqual([0]); // alone: it is the page
    expect(tiffPages(new Uint8Array(readFileSync("e2e/fixtures/scan-3-pages.tiff")))).toHaveLength(3);
  });
  it("survives a damaged file", () => {
    expect(tiffPages(tiff([0, 0], { loop: true }))).toEqual([0, 1]);
    expect(tiffPages(tiff([0, 0, 0]).slice(0, 50))).toEqual([0]);
    expect(tiffPages(tiff([0]).slice(0, 8))).toEqual([0]); // ImageMagick says what is wrong
  });
});

describe("PNG in a PDF", () => {
  const chunk = (name: string, data: Uint8Array) => {
    const body = Buffer.concat([Buffer.from(name, "latin1"), data]);
    const [size, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
    size.writeUInt32BE(data.length);
    sum.writeUInt32BE(crc32(body));
    return Buffer.concat([size, body, sum]);
  };
  /** A picture of 9 by 2 dots; its data in two chunks, as in large files. */
  const png = (bits: number, type: number, row: number, ...more: Buffer[]) => {
    const pixels = deflateSync(Buffer.alloc(2 * (row + 1), 1));
    const head = Buffer.from([0, 0, 0, 9, 0, 0, 0, 2, bits, type, 0, 0, 0]);
    return new Uint8Array(Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", head), ...more, chunk("IDAT", pixels.subarray(0, 5)), chunk("IDAT", pixels.subarray(5)), chunk("IEND", Buffer.alloc(0))]));
  };
  const embedded = async (bytes: Uint8Array) => {
    const pdf = await PDFDocument.create();
    const { ref, width, height } = plainPng(pdf, bytes);
    const stream = pdf.context.lookup(ref) as PDFRawStream;
    return { size: [width, height], dict: stream.dict.toString().replace(/\s+/g, " "), data: Buffer.from(stream.contents) };
  };
  it("keeps the bits and the compression of the picture", async () => {
    const { size, dict, data } = await embedded(png(1, 0, 2));
    expect(size).toEqual([9, 2]);
    expect(dict).toContain("/ColorSpace /DeviceGray /BitsPerComponent 1 /Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors 1 /BitsPerComponent 1 /Columns 9 >>");
    expect(data).toEqual(deflateSync(Buffer.alloc(6, 1)));
  });
  it("keeps the colours: palette and profile", async () => {
    expect((await embedded(png(8, 2, 27))).dict).toContain("/ColorSpace /DeviceRGB /BitsPerComponent 8");
    expect((await embedded(png(1, 3, 2, chunk("PLTE", Buffer.from([0, 0, 0, 255, 10, 0]))))).dict).toContain("/ColorSpace [ /Indexed /DeviceRGB 1 <000000ff0a00> ]");
    const profile = chunk("iCCP", Buffer.concat([Buffer.from("wide\0\0", "latin1"), deflateSync(Buffer.from("PROFILE"))]));
    expect((await embedded(png(8, 2, 27, profile))).dict).toMatch(/\/ColorSpace \[ \/ICCBased \d+ 0 R \]/);
  });
});

describe("loudnorm", () => {
  const log = ["[Parsed_loudnorm_0 @ 0x1] ", "{", '\t"input_i" : "-27.61",', '\t"input_tp" : "-4.47",', '\t"input_lra" : "18.06",', '\t"input_thresh" : "-39.20",', '\t"target_offset" : "0.58"', "}"];
  it("reads the measures of pass 1", () => {
    expect(parseMeasured(log).input_i).toBe("-27.61");
    expect(() => parseMeasured(["nothing"])).toThrow();
  });
  it("builds pass 2 in linear mode", () => {
    expect(correctFilter(TARGETS.podcast, parseMeasured(log))).toBe(
      "loudnorm=I=-16:TP=-1.5:LRA=11:measured_I=-27.61:measured_TP=-4.47:measured_LRA=18.06:measured_thresh=-39.20:offset=0.58:linear=true:print_format=summary",
    );
  });
  it("copies the video and keeps the sample rate", () => {
    expect(encoderArgs("mp4", 44100)).toEqual(["-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "44100"]);
    expect(encoderArgs("webm", 44100).slice(-2)).toEqual(["-ar", "48000"]);
  });
});
