import { describe, expect, it } from "vitest";
import { timecode, toSrt, toText, toVtt } from "../src/tools/subtitles";

const segments = [
  { start: 0, end: 2.5, text: " Hello there." },
  { start: 2.6, end: 4, text: " How are you?" },
  { start: 7, end: 3725.5, text: " Fine. " },
];

describe("subtitles", () => {
  it("formats time codes", () => {
    expect(timecode(3725.5, ",")).toBe("01:02:05,500");
    expect(timecode(0.0004, ".")).toBe("00:00:00.000");
  });
  it("writes SRT and VTT", () => {
    expect(toSrt(segments)).toBe("1\n00:00:00,000 --> 00:00:02,500\nHello there.\n\n2\n00:00:02,600 --> 00:00:04,000\nHow are you?\n\n3\n00:00:07,000 --> 01:02:05,500\nFine.\n");
    expect(toVtt(segments).startsWith("WEBVTT\n\n00:00:00.000 --> 00:00:02.500\nHello there.\n")).toBe(true);
  });
  it("writes paragraphs at pauses", () => {
    expect(toText(segments)).toBe("Hello there. How are you?\n\nFine.\n");
  });
});
