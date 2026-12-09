import { describe, expect, it } from "vitest";
import { pandocOptions } from "../src/engines/pandocOptions";

describe("pandocOptions (same choices as adapters/pandoc.py)", () => {
  it("Markdown to a standalone HTML page", () => {
    expect(pandocOptions("md", "html", "in.md", "out.html", "Notes")).toEqual({
      from: "gfm", to: "html5", "input-files": ["in.md"], "output-file": "out.html",
      standalone: true, "embed-resources": true, metadata: { pagetitle: "Notes" },
    }); // prettier-ignore
  });
  it("documents to Markdown without wrapping", () => {
    expect(pandocOptions("docx", "md", "a", "b", "t")).toEqual({ from: "docx", to: "gfm", "input-files": ["a"], "output-file": "b", wrap: "none" });
    expect(pandocOptions("md", "txt", "a", "b", "t").wrap).toBe("none");
    expect(pandocOptions("md", "rtf", "a", "b", "t").standalone).toBe(true);
    expect(pandocOptions("md", "docx", "a", "b", "t").standalone).toBeUndefined();
  });
  it("refuses other pairs", () => {
    expect(() => pandocOptions("pdf", "md", "a", "b", "t")).toThrow(/cannot convert PDF to MD/);
  });
});
