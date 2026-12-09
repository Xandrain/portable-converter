import { describe, expect, it } from "vitest";
import { fitEdge } from "../src/engines/media";

describe("fitEdge", () => {
  it("never enlarges", () => {
    expect(fitEdge(1280, 720, null)).toBeNull();
    expect(fitEdge(1280, 720, 1920)).toBeNull();
    expect(fitEdge(1280, 720, 1280)).toBeNull();
  });
  it("fits the longest side, with even sizes", () => {
    expect(fitEdge(1280, 720, 854)).toEqual({ width: 854, height: 480 });
    expect(fitEdge(1080, 1920, 1280)).toEqual({ width: 720, height: 1280 });
    expect(fitEdge(1001, 333, 500)).toEqual({ width: 500, height: 166 });
  });
});
