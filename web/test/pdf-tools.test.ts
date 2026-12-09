import { describe, expect, it } from "vitest";
import { organizeArgs, unchanged } from "../src/tools/organizePlan";
import { explain, pageRanges } from "../src/tools/qpdf";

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
    expect(organizeArgs([p(3), p(1, 90), p(2, 0, true), p(4, 180), p(5, 90)], "in.pdf", "out.pdf")).toEqual([
      "--empty", "--pages", "in.pdf", "3,1,4,5", "--", "--rotate=+90:2,4", "--rotate=+180:3", "out.pdf",
    ]);
  });
  it("refuses an empty document and sees when nothing changed", () => {
    expect(() => organizeArgs([p(1, 0, true)], "a", "b")).toThrow();
    expect(unchanged([p(1), p(2)])).toBe(true);
    expect(unchanged([p(2), p(1)])).toBe(false);
  });
});

describe("qpdf messages", () => {
  it("explains a wrong password", () => {
    expect(explain("qpdf: /in/0.pdf: invalid password")).toBe("Wrong password.");
  });
});
