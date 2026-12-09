import { expect, it } from "vitest";
import { defaultSettings, engineValue, maxEdge, parseTime } from "../src/settings";

it("defaults come from the spec", () => {
  const s = defaultSettings();
  expect([s.quality, s.resolution, s.compression, s.pdfDpi]).toEqual(["medium", "original", "balanced", 150]);
  expect(maxEdge(s)).toBeNull();
  expect(maxEdge({ ...s, resolution: "720p" })).toBe(1280);
  expect(engineValue("x264_crf", "high")).toBe(18);
});

it("parses trim times like the desktop app", () => {
  expect(parseTime("")).toBeNull();
  expect(parseTime("90")).toBe(90);
  expect(parseTime("1:30")).toBe(90);
  expect(parseTime("1:02:03.5")).toBe(3723.5);
  expect(parseTime("0,5")).toBe(0.5);
  expect(parseTime(".5")).toBe(0.5);
  for (const bad of ["-1", "1:60", "a", "1.5:00", "1::2", "1:2:3:4"]) {
    expect(() => parseTime(bad), bad).toThrow();
  }
});
