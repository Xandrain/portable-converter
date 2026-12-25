// The hub's registry, its search and the conversion pages of /tools/converters/.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import formatsJson from "@spec/formats.json";
import { oldConverterRedirect } from "../cloudflare/redirects";
import { FR } from "../i18n/fr.mjs";
import { FR_PAGES } from "../i18n/fr-pages.mjs";
import { frenchTypography } from "../shared/i18n.mjs";
import { pairFromPath, pairPath } from "../shared/pairs.mjs";
import { ConversionMatrix, loadRules } from "../src/matrix";
import { RULES } from "../src/spec";
import { GROUPS, PAIRS, search, TOOLS, tokens } from "../src/tools";

describe("conversion pages", () => {
  it("one page per web conversion, each with a route, but for the rules that want none", () => {
    const matrix = new ConversionMatrix(loadRules("web", RULES.filter((rule) => rule.pages !== false)));
    const expected = matrix.knownInputs().flatMap((i) => matrix.outputsFor(i).filter((o) => o !== i).map((o) => `${i}>${o}`));
    expect(PAIRS.map((p) => `${p.input}>${p.output}`).sort()).toEqual(expected.sort());
  });

  it("paths are unique and read back", () => {
    expect(new Set(PAIRS.map((p) => p.path)).size).toBe(PAIRS.length);
    for (const pair of PAIRS) {
      expect(pairFromPath(pair.path, formatsJson)).toEqual({ input: pair.input, output: pair.output });
    }
    expect(pairPath("mp4", "agif")).toBe("/tools/converters/mp4-to-animated-gif/");
    expect(pairFromPath("/tools/converters/", formatsJson)).toBeNull();
    expect(pairFromPath("/tools/converters/foo-to-png/", formatsJson)).toBeNull();
  });
});

describe("registry", () => {
  it("every tool is in a known group, with a unique id and path", () => {
    const groups = new Set(GROUPS.map((g) => g.id));
    for (const tool of TOOLS) expect(groups.has(tool.group), tool.id).toBe(true);
    expect(new Set(TOOLS.map((t) => t.id)).size).toBe(TOOLS.length);
    expect(new Set(TOOLS.map((t) => t.path)).size).toBe(TOOLS.length);
  });
});

describe("search", () => {
  const paths = (q: string) => search(q).map((r) => r.path);

  it("reads 'x to y' in order", () => {
    expect(paths("heic to jpg")[0]).toBe("/tools/converters/heic-to-jpg/");
    expect(paths("jpeg png")[0]).toBe("/tools/converters/jpg-to-png/");
    expect(paths("mp4 -> mp3")[0]).toBe("/tools/converters/mp4-to-mp3/");
    expect(paths("png to jpg")[0]).toBe("/tools/converters/png-to-jpg/");
  });

  it("finds tools by their words", () => {
    expect(paths("convert")[0]).toBe("/tools/converters/");
    expect(paths("change format")[0]).toBe("/tools/converters/");
  });

  it("one format lists its conversions, inputs first", () => {
    const found = search("heic", 20).map((r) => r.path);
    expect(found.length).toBeGreaterThan(1);
    expect(found[0]).toBe("/tools/converters/heic-to-jpg/");
  });

  it("a conversion without a page opens the converter, with the format chosen", () => {
    expect(paths("avif to png")[0]).toBe("/tools/converters/?to=png");
    expect(paths("psd en jpg")[0]).toBe("/tools/converters/?to=jpg");
    expect(paths("psd")).toEqual(["/tools/converters/"]);
  });

  it("ignores filler words and finds nothing for nonsense", () => {
    expect(tokens("Convert a PDF into Word")).toEqual(["convert", "pdf", "word"]);
    expect(search("zzzz")).toEqual([]);
    expect(search("   ")).toEqual([]);
  });
});

describe("old converter address", () => {
  const go = (path: string) => oldConverterRedirect(new URL(`https://haineaux.com${path}`));

  it("redirects its pages", () => {
    expect(go("/tools/convert")).toBe("https://haineaux.com/tools/converters/");
    expect(go("/tools/convert/")).toBe("https://haineaux.com/tools/converters/");
    expect(go("/tools/convert/?x=1")).toBe("https://haineaux.com/tools/converters/?x=1");
    expect(go("/tools/convert/licenses/")).toBe("https://haineaux.com/tools/licenses/");
  });

  it("keeps the service worker file and the new addresses", () => {
    expect(go("/tools/convert/sw.js")).toBeNull();
    expect(go("/tools/converters/")).toBeNull();
    expect(go("/tools/")).toBeNull();
  });
});

describe("search finds the new tools", () => {
  const first = (q: string) => search(q)[0]?.path;
  it("by task words", () => {
    expect(first("shrink photo")).toBe("/tools/images/compress/");
    expect(first("exif gps")).toBe("/tools/images/remove-metadata/");
    expect(first("vectorize")).toBe("/tools/images/to-svg/");
    expect(first("minify svg")).toBe("/tools/images/optimize-svg/");
  });
});

describe("search forgives typos", () => {
  const first = (q: string) => search(q)[0]?.path;
  it("finds tools and conversions despite one mistake", () => {
    expect(first("comrpess pdf")).toBe("/tools/pdf/compress/");
    expect(first("transcirbe")).toBe("/tools/media/transcribe/");
    expect(first("heic to jgp")).toBe("/tools/converters/heic-to-jpg/");
    expect(first("merge pfd")).toBe("/tools/pdf/merge/");
  });
  it("never trades an exact format for a near one", () => {
    expect(search("mp3 to wav").map((r) => r.path)).not.toContain("/tools/converters/mp4-to-wav/");
    expect(first("heif to jpeg")).toBe("/tools/converters/heic-to-jpg/");
  });
});

// One name per tool: the hub, the "Next:" links, the title of its page and the browser tab.
describe("names", () => {
  const page = (path: string) => readFileSync(new URL(`..${path.replace("/tools", "")}index.html`, import.meta.url), "utf8");
  const french = (text: string) => frenchTypography((FR_PAGES as Record<string, string>)[text] ?? (FR as Record<string, string>)[text] ?? text);

  it.each(TOOLS.map((tool) => [tool.name, tool.path]))("%s", (name, path) => {
    const html = page(path);
    const read = (pattern: RegExp) => pattern.exec(html)?.[1] ?? "";
    const heading = read(/<h1>([^<]*)<\/h1>/);
    const title = read(/<title>([^<]*)<\/title>/);
    const description = read(/<meta name="description" content="([^"]*)"/);
    // Search engines cut titles after about 60 characters and descriptions after 160.
    for (const say of [(text: string) => text, french]) {
      expect(say(heading).startsWith(say(name)), `heading: ${say(heading)}`).toBe(true);
      expect(say(title).startsWith(say(name)), `title: ${say(title)}`).toBe(true);
      expect(say(title).length, say(title)).toBeLessThanOrEqual(60);
      expect(say(description).length, say(description)).toBeLessThanOrEqual(160);
    }
  });
});
