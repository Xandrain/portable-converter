import { describe, expect, it } from "vitest";
import { organizePlan, unchanged } from "../src/tools/organizePlan";
import { explain, notKept, pageRanges } from "../src/tools/qpdf";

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
  });
  it("says in one sentence what a new PDF does not keep", () => {
    expect(notKept([])).toBeUndefined();
    expect(notKept(["bookmarks", "tags"])).toBe("Not kept: the bookmarks of the other PDFs and the accessibility tags.");
    expect(notKept(["all but pages"])).toContain("Only the pages");
  });
});

import { correctFilter, encoderArgs, parseMeasured, TARGETS } from "../src/tools/loudnorm";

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
