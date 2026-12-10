import { describe, expect, it } from "vitest";
import { contrast, parseHex, simulateColor, simulatePixels, toHex } from "../src/access/colorVision";

describe("colour vision", () => {
  it("computes WCAG contrast ratios", () => {
    expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5);
    expect(contrast([255, 255, 255], [255, 255, 255])).toBe(1);
    // #767676 on white is the classic 4.54:1.
    expect(contrast(parseHex("#767676")!, [255, 255, 255])).toBeCloseTo(4.54, 2);
  });

  it("parses and writes hex colours", () => {
    expect(parseHex("#0a0")).toEqual([0, 170, 0]);
    expect(parseHex("1A2B3C")).toEqual([26, 43, 60]);
    expect(parseHex("nope")).toBeNull();
    expect(toHex([26, 43, 60])).toBe("#1a2b3c");
  });

  it("keeps greys grey and makes red and green alike for protanopia and deuteranopia", () => {
    for (const kind of ["protan", "deutan", "tritan", "achroma"] as const) {
      const g = simulateColor([128, 128, 128], kind);
      for (const v of g) expect(Math.abs(v - 128)).toBeLessThanOrEqual(2);
    }
    for (const kind of ["protan", "deutan"] as const) {
      const red = simulateColor([220, 40, 40], kind);
      const green = simulateColor([40, 160, 40], kind);
      // Both end up yellowish-brown: blue is the lowest channel in both.
      expect(red[2]).toBeLessThan(red[0]);
      expect(green[2]).toBeLessThan(green[0] + 10);
    }
    expect(simulateColor([200, 50, 50], "protan", 0)).toEqual([200, 50, 50]);
  });

  it("simulates canvas pixels in place, alpha untouched", () => {
    const data = new Uint8ClampedArray([255, 0, 0, 128, 0, 0, 255, 255]);
    simulatePixels(data, "achroma");
    expect(data[0]).toBe(data[1]);
    expect(data[3]).toBe(128);
    expect(data[4]).toBe(data[6]);
  });
});
