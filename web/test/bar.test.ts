// What the pages that work on files share: the bar with its action, the settings that a
// phone folds, the list of files, the time left and the zip.
import { resolveObjectURL } from "node:buffer";
import { readdirSync, readFileSync } from "node:fs";
import { unzipSync } from "fflate";
import { afterEach, describe, expect, it, vi } from "vitest";
import { expandPartials } from "../shared/partials.mjs";
import { Eta } from "../src/eta";
import { ZipSink } from "../src/output";
import { sizeChange } from "../src/size";
import { halves } from "../src/toolkit/rows";
import { levelNumber } from "../src/tools/compressPlan";

const WEB = new URL("../", import.meta.url);
const PAGES = ["accessibility", "converters", "images", "media", "music", "pdf", "text"].flatMap((group) =>
  readdirSync(new URL(`${group}/`, WEB), { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith("index.html"))
    .map((name) => `${group}/${name}`),
);
const read = (page: string) => readFileSync(new URL(page, WEB), "utf8");
/** The pages with the bar. */
const TOOLS = PAGES.filter((page) => read(page).includes("<!--#actions "));
/** Fields to type in. */
const typed = (html: string) => (html.match(/<input\b[^>]*>/g) ?? []).filter((input) => !/type="(?:checkbox|radio|range|file|color)"/.test(input));

describe("the pages that work on files", () => {
  it("are all here", () => {
    expect(TOOLS.length).toBeGreaterThanOrEqual(24);
  });

  it("have a use for Enter in every field: the action, the next field, or this value is done", () => {
    for (const page of TOOLS) {
      const hints = typed(read(page).split('class="controls"')[1] ?? "").map((input) => /enterkeyhint="(\w+)"/.exec(input)?.[1]);
      for (const [i, hint] of hints.entries()) expect(hint, page).toMatch(i + 1 < hints.length ? /^(go|done|next)$/ : /^(go|done)$/);
    }
  });

  it("never fold a field that must be filled in", () => {
    const folded = TOOLS.map(read).flatMap((html) => html.split('<div id="settings"').slice(1).map((rest) => rest.split("</section>")[0]));
    expect(folded.length).toBeGreaterThanOrEqual(10);
    for (const settings of folded) {
      expect(typed(settings)).toEqual([]);
      expect(settings).not.toContain("<textarea");
    }
  });

  it("show at rest the action alone, without a progress bar", () => {
    const html = expandPartials('<!--#actions verb="Compress"-->');
    for (const id of ["btn-cancel", "download", "running", "engine-note", "next"]) expect(new RegExp(`<\\w+ id="${id}"[^>]*>`).exec(html)?.[0], id).toMatch(/ hidden\b/);
    expect(html).toContain('<button id="btn-run" type="button" class="primary">Compress</button>');
  });

  it("go back to the tools in one tap, and the hub to the site", () => {
    const back = (html: string) => /class="back"><a href="([^"]*)"/.exec(html)?.[1];
    expect(back(expandPartials('<!--#sitebar group="pdf" page="Merge PDFs"-->'))).toBe("/tools/");
    expect(back(expandPartials("<!--#sitebar-->"))).toBe("/");
  });
});

it("cuts a long name so that its number and its extension stay", () => {
  expect(halves("IMG_20261224_113005.jpg")).toEqual(["IMG_20261224_", "113005.jpg"]);
  expect(halves("a.png")).toEqual(["", "a.png"]);
  // Never inside a letter made of several signs.
  const family = "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}";
  expect(halves(`photo ${family} 12345.jpg`)).toEqual([`photo ${family}`, " 12345.jpg"]);
});

it("says a size and its change in a few signs", () => {
  expect(sizeChange(2_430_000, 946_000)).toBe("946 KB, −61%");
  expect(sizeChange(1000, 1200)).toBe("1.2 KB, +20%");
  expect(sizeChange(80_000, 80_100)).toBe("80 KB");
});

it("says the number behind a level of quality", () => {
  expect(levelNumber([], "same", "balanced")).toBe("75");
  expect(levelNumber(["jpg", "webp"], "same", "high")).toBe("85");
  expect(levelNumber(["avif", "jpg"], "same", "balanced")).toBe("75, AVIF 55");
  expect(levelNumber(["png"], "avif", "small")).toBe("40");
  expect(levelNumber(["png"], "same", "small")).toBe("");
});

describe("the time left", () => {
  afterEach(() => vi.restoreAllMocks());
  it("is said once it is worth something, and starts again after a download", () => {
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const eta = new Eta();
    const at = (seconds: number, fraction: number) => ((now = seconds * 1000), eta.text(fraction));
    expect(at(2, 0.1)).toBe("");
    expect(at(10, 0.1)).toBe("About 2 min left");
    expect(at(50, 0.5)).toBe("About 50 s left");
    expect(at(97, 0.97)).toBe("");
    // The engine is there: the work begins, at its own pace.
    expect(at(98, 0)).toBe("");
    expect(at(108, 0.5)).toBe("About 10 s left");
  });
});

it("puts several results in one zip, whatever their size", async () => {
  const sink = new ZipSink();
  const big = new Uint8Array(300_000).map((_, i) => (i * 7) % 251);
  const files: Record<string, Uint8Array<ArrayBuffer>> = { "Été/grande.bin": big, "vide.txt": new Uint8Array(0), "note.txt": new TextEncoder().encode("Bonjour") };
  await Promise.all(Object.entries(files).map(([path, bytes]) => sink.write(path, new Blob([bytes]))));
  const { url } = (await sink.close())!;
  const zip = unzipSync(new Uint8Array(await resolveObjectURL(url)!.arrayBuffer()));
  expect(Object.keys(zip)).toEqual(Object.keys(files));
  for (const [path, bytes] of Object.entries(files)) expect(Buffer.from(zip[path]).equals(Buffer.from(bytes)), path).toBe(true);
});

it("gives one result as it is, and nothing when there is none", async () => {
  const sink = new ZipSink();
  const photo = new Blob(["photo"], { type: "image/jpeg" });
  await sink.write("Trip/a.jpg", photo);
  const download = (await sink.close())!;
  expect(download.name).toBe("a.jpg");
  expect(await resolveObjectURL(download.url)!.text()).toBe("photo");
  expect(await new ZipSink().close()).toBeNull();
});
