// Pages taken out of a PDF, with the real qpdf: nothing of the other pages may be left in
// the file, and the rest of the document must still be there. secret-page.pdf says SECRET
// everywhere page 2 is written or mentioned (e2e/make-fixtures.py).
import { readFileSync } from "node:fs";
import createModule from "@neslinesli93/qpdf-wasm";
import { describe, expect, it } from "vitest";
import { mergeAll, openQpdf, pagesOf, takeEachPage, takePages, UnreadableFiles, unlock, type Qpdf } from "../src/tools/qpdfJobs";
import type { Dict, Structure } from "../src/tools/pdfStructure";

const fixture = (name: string) => new Uint8Array(readFileSync(new URL(`../e2e/fixtures/${name}`, import.meta.url)));

async function qpdfWith(...names: string[]): Promise<Qpdf> {
  const qpdf = await openQpdf(createModule);
  names.forEach((name, i) => qpdf.write(`/in/${i}.pdf`, fixture(name)));
  return qpdf;
}

/** A PDF as text, every stream decompressed and every string readable. */
function plain(qpdf: Qpdf, path: string): string {
  qpdf.run(path, "--decrypt", "--stream-data=uncompress", "--object-streams=disable", "/tmp/plain.pdf");
  const text = new TextDecoder("latin1").decode(qpdf.read("/tmp/plain.pdf"));
  const hex = [...text.matchAll(/<([0-9a-f]{6,})>/gi)].map(([, h]) => h.replace(/../g, (b) => String.fromCharCode(parseInt(b, 16))));
  return [text, ...hex].join("\n").replaceAll("\0", "");
}

/** Its structure: the catalog, an object, the titles of the bookmarks with their page. */
function read(qpdf: Qpdf, path: string) {
  qpdf.run(path, "--json-output", "--json-stream-data=none", "/tmp/read.json");
  const objects = (JSON.parse(new TextDecoder().decode(qpdf.read("/tmp/read.json"))) as Structure).qpdf[1];
  const get = (ref: unknown): any => (typeof ref === "string" && /^\d/.test(ref) ? (objects[`obj:${ref}`]?.value ?? objects[`obj:${ref}`]?.stream?.dict) : ref) ?? null;
  const catalog = get((objects.trailer.value as Dict)["/Root"]);
  const pages: string[] = get(catalog["/Pages"])["/Kids"];
  const bookmarks = (node: any): string[] => {
    const found: string[] = [];
    for (let ref = node?.["/First"]; ref; ref = get(ref)["/Next"]) {
      const item = get(ref);
      const dest = item["/Dest"] ?? item["/A"]?.["/D"];
      const page = Array.isArray(dest) ? pages.indexOf(dest[0]) + 1 : (dest ?? "-"); // a name stays a name
      found.push(`${item["/Title"].slice(2)}: ${page}`, ...bookmarks(item).map((b) => `  ${b}`));
    }
    return found;
  };
  return { get, catalog, pages, bookmarks: bookmarks(get(catalog["/Outlines"])) };
}

describe("pages taken out of a PDF", () => {
  it("the test file is a real trap: qpdf alone leaves what was on page 2", async () => {
    const qpdf = await qpdfWith("secret-page.pdf");
    qpdf.run("/in/0.pdf", "--pages", ".", "1,3", "--", "/out/a.pdf");
    qpdf.run("--empty", "--pages", "/in/0.pdf", "1,3", "--", "/out/b.pdf");
    expect(plain(qpdf, "/out/a.pdf").match(/SECRET/g)!.length).toBeGreaterThan(15);
    expect(plain(qpdf, "/out/b.pdf")).toContain("SECRET answer");
  });

  it("nothing of page 2 is left, and the rest stays", async () => {
    const qpdf = await qpdfWith("secret-page.pdf");
    expect(takePages(qpdf, "/in/0.pdf", "1,3", "/out/x.pdf")).toEqual([]);
    const text = plain(qpdf, "/out/x.pdf");
    expect(text).not.toContain("SECRET");
    for (const kept of ["ONE", "THREE", "ONE picture", "THREE picture", "ONE answer", "THREE answer", "KEPT FILE", "Kept title", "Kept author", "Page three"]) expect(text).toContain(kept);
    const { catalog, get, bookmarks } = read(qpdf, "/out/x.pdf");
    expect(bookmarks).toEqual(["One: 1", "Three: 2", "Site: -"]);
    expect(get(catalog["/AcroForm"])["/Fields"]).toHaveLength(1);
    expect(get(get(catalog["/AcroForm"])["/Fields"][0])["/Kids"]).toHaveLength(2);
    expect(get(catalog["/StructTreeRoot"])).toBeTruthy();
    expect(catalog["/Names"]["/Dests"]["/Names"].filter((n: unknown) => typeof n === "string")).toEqual(["u:end", "u:start"]);
  });

  it("also when the pages move and turn", async () => {
    const qpdf = await qpdfWith("secret-page.pdf");
    takePages(qpdf, "/in/0.pdf", "3,1", "/out/x.pdf", ["--rotate=+90:1"]);
    expect(plain(qpdf, "/out/x.pdf")).not.toContain("SECRET");
    const { bookmarks, get, pages } = read(qpdf, "/out/x.pdf");
    expect(bookmarks).toEqual(["One: 2", "Three: 1", "Site: -"]);
    expect(get(pages[0])["/Rotate"]).toBe(90);
  });

  it("nor in one file per page, even with a form over several pages", async () => {
    const qpdf = await qpdfWith("secret-page.pdf");
    takeEachPage(qpdf, "/in/0.pdf", () => {});
    const files = [...qpdf.results()];
    expect(files).toHaveLength(3);
    const texts = files.map(({ data }) => {
      qpdf.write("/tmp/one.pdf", data);
      return plain(qpdf, "/tmp/one.pdf");
    });
    expect(texts.map((text) => text.includes("SECRET"))).toEqual([false, true, false]);
    expect(texts[0]).toContain("ONE answer");
    expect(texts[2]).not.toMatch(/ONE/);
  });

  it("a restricted PDF keeps its restrictions", async () => {
    const qpdf = await qpdfWith("secret-page.pdf");
    qpdf.run("/in/0.pdf", "--encrypt", "", "owner", "256", "--print=none", "--", "/in/1.pdf");
    takePages(qpdf, "/in/1.pdf", "1,3", "/out/x.pdf");
    expect(plain(qpdf, "/out/x.pdf")).not.toContain("SECRET");
    expect(qpdf.run("--show-encryption", "/out/x.pdf")).toContain("print low resolution: not allowed");
  });

  it("when the structure cannot be read, only the pages are kept and it is said", async () => {
    const qpdf = await qpdfWith("secret-page.pdf");
    const run = qpdf.run;
    qpdf.run = (...args) => {
      if (args.includes("--json-output")) throw new Error("no memory");
      return run(...args);
    };
    expect(takePages(qpdf, "/in/0.pdf", "1,3", "/out/x.pdf")).toEqual(["all but pages"]);
    qpdf.run = run;
    const text = plain(qpdf, "/out/x.pdf");
    expect(text).not.toMatch(/SECRET (answer|field|picture|text|drawing|file|chapter|section)/);
    expect(text).toContain("ONE answer"); // drawn on the page
  });

  it("knows the pages of a range", () => {
    expect(pagesOf("1-3,5,8-z", 9)).toEqual([1, 2, 3, 5, 8, 9]);
    expect(pagesOf("3-1", 3)).toEqual([3, 2, 1]);
    expect(pagesOf("2,9", 3)).toBeNull();
  });
});

describe("merge", () => {
  it("keeps the title and the bookmarks of the first PDF, and says what is lost", async () => {
    const qpdf = await qpdfWith("three-pages.pdf", "secret-page.pdf");
    expect(mergeAll(qpdf, ["/in/1.pdf", "/in/0.pdf"])).toEqual(["tags"]);
    const { bookmarks, pages } = read(qpdf, "/out/merged.pdf");
    expect(pages).toHaveLength(6);
    expect(bookmarks).toEqual(["One: 1", "  SECRET part: /SECRET-old", "SECRET chapter: 2", "  Three: u:end", "SECRET by name: u:SECRET place", "Site: -"]);
    expect(plain(qpdf, "/out/merged.pdf")).toContain("Kept title");
    expect(mergeAll(qpdf, ["/in/0.pdf", "/in/1.pdf"])).toEqual(["bookmarks", "tags"]);
    expect(mergeAll(qpdf, ["/in/0.pdf", "/in/0.pdf"])).toEqual([]);
  });

  it("the links of each PDF lead to its own pages, and attached files stay", async () => {
    const qpdf = await qpdfWith("secret-page.pdf", "secret-page.pdf");
    mergeAll(qpdf, ["/in/0.pdf", "/in/1.pdf"]);
    const { catalog, get, pages } = read(qpdf, "/out/merged.pdf");
    // The second link of page 1 is by name: "SECRET place" is page 2 of the same file.
    const target = (page: number) => pages.indexOf(get(get(get(pages[page - 1])["/Annots"])[2])["/A"]["/D"][0]) + 1;
    expect([target(1), target(4)]).toEqual([2, 5]);
    expect(get(catalog["/Names"]["/EmbeddedFiles"])["/Names"]).toHaveLength(8);
    expect(catalog["/StructTreeRoot"]).toBeUndefined();
  });

  it("names the files that cannot be opened, and only those", async () => {
    const qpdf = await qpdfWith("one-page.pdf", "corrupt.pdf", "one-page.pdf");
    qpdf.run("/in/0.pdf", "--encrypt", "secret", "owner", "256", "--", "/in/3.pdf");
    const files = ["/in/0.pdf", "/in/1.pdf", "/in/2.pdf", "/in/3.pdf"];
    try {
      mergeAll(qpdf, files);
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(UnreadableFiles);
      expect((err as UnreadableFiles).files.map(([i]) => i)).toEqual([1, 3]);
      expect((err as UnreadableFiles).files[1][1]).toContain("invalid password");
    }
  });
});

describe("unlock", () => {
  it("removes a password or restrictions, and does nothing to a PDF without any", async () => {
    const qpdf = await qpdfWith("one-page.pdf");
    qpdf.run("/in/0.pdf", "--encrypt", "été2026", "owner", "256", "--", "/in/1.pdf");
    qpdf.run("/in/0.pdf", "--encrypt", "", "owner", "256", "--print=none", "--", "/in/2.pdf");
    unlock(qpdf, "/in/0.pdf", "");
    expect([...qpdf.results()]).toHaveLength(0);
    for (const [file, password] of [["/in/1.pdf", "été2026"], ["/in/2.pdf", ""]]) {
      unlock(qpdf, file, password);
      const [{ data }] = qpdf.results();
      qpdf.write("/tmp/open.pdf", data);
      expect(qpdf.run("--show-encryption", "/tmp/open.pdf")).toContain("not encrypted");
    }
    expect(() => unlock(qpdf, "/in/1.pdf", "wrong")).toThrow(/invalid password/);
  });
});
