// The sheet music index: catalogue numbers, composers and the merging of the libraries.
import { describe, expect, it } from "vitest";
import { buildIndex, catalogueKey, composerKey, linkUrl, titleKey } from "../shared/sheetmusic.mjs";
import { parseMutopia, parseOpenScore } from "../scripts/sheet-music/fetch.mjs";

describe("keys", () => {
  it("reads catalogue numbers", () => {
    expect(catalogueKey("Nocturnes, Op.9")).toEqual({ base: "op9", full: "op9", number: "" });
    expect(catalogueKey("Op. 9, No. 2")?.full).toBe("op9n2");
    expect(catalogueKey("Opus 9 no 2")?.full).toBe("op9n2");
    expect(catalogueKey("O 27")?.base).toBe("op27");
    expect(catalogueKey("Cello Suite No.1 in G major, BWV 1007")?.full).toBe("bwv1007");
    expect(catalogueKey("Piano Sonata No.11, K.331/300i")?.base).toBe("k331");
    expect(catalogueKey("Sonata in A major, KV 331")?.base).toBe("k331");
    expect(catalogueKey("Piano Sonata in B-flat major, D.960")?.base).toBe("d960");
    expect(catalogueKey("Symphony in D major")).toBeNull();
    expect(catalogueKey("O Mistress Mine")).toBeNull();
  });

  it("compares titles and composers", () => {
    expect(titleKey("Gymnopédie No.1")).toBe(titleKey("Gymnopedie no. 1"));
    expect(composerKey("Chopin, Frédéric")).toBe(composerKey("F. F. Chopin"));
    expect(composerKey("Beethoven, Ludwig van")).toBe(composerKey("L. van Beethoven"));
    expect(composerKey("Bach, Johann Sebastian")).toBe(composerKey("J. S. Bach"));
  });
});

const tsv = (header: string[], rows: string[][]) => [header, ...rows].map((r) => r.join("\t")).join("\n") + "\n";

describe("index", () => {
  const imslp = tsv(["composer", "title", "page"], [
    ["Chopin, Frédéric", "Nocturnes, Op.9", ""],
    ["Chopin, Frédéric", "Nocturnes, Op.27", ""],
    ["Chopin, Frédéric", "Nocturne in C-sharp minor, Op.27 No.1", ""],
    ["Satie, Erik", "Gymnopédies", ""],
    ["Beethoven, Ludwig van", "6 Lieder, Op.48", ""],
    ["Beethoven, Ludwig van", "Symphony No.5, Op.67", ""],
    ["Bach, Johann Sebastian", "Cello Suite No.1 in G major, BWV 1007", ""],
    ["Bach, Johann Christoph", "Motet", ""],
  ]);
  const mutopia = tsv(["composer", "title", "opus", "instrument", "license", "id", "pdf"], [
    ["F. F. Chopin", "Nocturne", "Op. 9, No. 2", "Piano", "CC BY-SA 3.0", "1590", "ChopinFF/O9/n2/n2-a4.pdf"],
    ["F. F. Chopin", "Nocturne", "Op. 27, No. 1", "Piano", "CC BY-SA 3.0", "11", "ChopinFF/O27/n1/n1-a4.pdf"],
    ["J. S. Bach", "Suite I", "BWV 1007", "Cello", "Public Domain", "12", ""],
    ["E. Satie", "Gymnopédies", "", "Piano", "Public Domain", "13", "SatieE/g/g-a4.pdf"],
    ["A. Nobody", "Little Waltz", "", "Piano", "Public Domain", "14", "N/w/w-a4.pdf"],
  ]);
  const openscore = tsv(["composer", "set", "number", "title", "id"], [
    ["Beethoven, Ludwig van", "6 Lieder, Op.48", "1", "Bitten", "5115311"],
    ["Satie, Erik", "", "", "Gymnopédies", "99"],
  ]);
  const index = buildIndex({ imslp, mutopia, openscore }, "2026-12-10");
  const find = (title: string) => {
    const w = index.works.find((x) => x[0] === title);
    if (!w) throw new Error(`no ${title}`);
    return { composer: index.composers[w[1]], links: w[2] };
  };

  it("puts a numbered piece on the whole work, and an exact number on its own page", () => {
    expect(find("Nocturnes, Op.9").links).toEqual([["i"], ["m", "ChopinFF/O9/n2/n2-a4.pdf", "No. 2"]]);
    expect(find("Nocturne in C-sharp minor, Op.27 No.1").links).toEqual([["i"], ["m", "ChopinFF/O27/n1/n1-a4.pdf"]]);
    expect(find("Nocturnes, Op.27").links).toEqual([["i"]]);
  });

  it("merges by catalogue number or by title, one entry per work", () => {
    expect(find("Cello Suite No.1 in G major, BWV 1007").links).toEqual([["i"], ["m", "#12"]]);
    expect(find("Gymnopédies").links).toEqual([["i"], ["o", "99"], ["m", "SatieE/g/g-a4.pdf"]]);
    expect(index.works.filter((w) => w[0] === "Gymnopédies")).toHaveLength(1);
  });

  it("keeps songs of a set as their own entries, with the set's IMSLP page", () => {
    expect(find("Bitten")).toEqual({ composer: "Beethoven, Ludwig van", links: [["i", "6_Lieder,_Op.48_(Beethoven,_Ludwig_van)"], ["o", "5115311"]] });
  });

  it("keeps pieces found nowhere else", () => {
    expect(find("Little Waltz")).toEqual({ composer: "A. Nobody", links: [["m", "N/w/w-a4.pdf"]] });
  });

  it("builds the addresses", () => {
    expect(linkUrl(["i"], "Nocturnes, Op.9", "Chopin, Frédéric")).toBe("https://imslp.org/wiki/Nocturnes,_Op.9_(Chopin,_Fr%C3%A9d%C3%A9ric)");
    expect(linkUrl(["m", "#12"], "", "")).toBe("https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=12");
    expect(linkUrl(["o", "99"], "", "")).toBe("https://musescore.com/score/99");
  });
});

describe("parsers of fetch.mjs", () => {
  it("reads a Mutopia listing", () => {
    const html = `<table><tr><td><table><tr><td>Nocturne</td><td>by F. F. Chopin (1810–1849)</td><td>Op. 9, No. 2</td><td></td></tr>
      <tr><td>for Piano</td><td>1833</td><td>Romantic</td><td></td></tr>
      <tr><td>G. Schirmer</td><td><a href="../legal.html#ccasa">Creative Commons Attribution-ShareAlike 3.0</a></td><td><a href="piece-info.cgi?id=1590">More Information</a></td><td>2014/12/18</td></tr>
      <tr><td><a href="https://www.mutopiaproject.org/ftp/ChopinFF/O9/c/c-a4.pdf">A4 .pdf file</a></td></tr></table></td></tr></table>`;
    expect(parseMutopia(html)).toEqual([{ id: "1590", title: "Nocturne", composer: "F. F. Chopin", opus: "Op. 9, No. 2", instrument: "Piano", license: "Creative Commons Attribution-ShareAlike 3.0", pdf: "ChopinFF/O9/c/c-a4.pdf" }]);
  });

  it("reads OpenScore's scores.yaml", () => {
    const yaml = "5115311:\n  path: Beethoven,_Ludwig_van/6_Lieder,_Op.48/1_Bitten\n  imslp: '#26415'\n  number: 1\n";
    expect(parseOpenScore(yaml)).toEqual([{ id: "5115311", composer: "Beethoven, Ludwig van", set: "6 Lieder, Op.48", title: "Bitten", number: "1" }]);
  });
});

describe("search", async () => {
  const { SheetSearch, displayName } = await import("../src/tools/sheetMusicSearch");
  const index = buildIndex({
    imslp: tsv(["composer", "title", "page"], [
      ["Chopin, Frédéric", "Nocturnes, Op.9", ""],
      ["Chopin, Frédéric", "Études, Op.10", ""],
      ["Nobody, A.", "Nocturne for Chopin lovers", ""],
      ["Satie, Erik", "Gymnopédies", ""],
    ]),
    // Composers also published by Mutopia or OpenScore come first: Chopin here.
    mutopia: tsv(["composer", "title", "opus", "instrument", "license", "id", "pdf"], [["F. Chopin", "Etude", "Op. 10, No. 3", "Piano", "Public Domain", "1", "c/e-a4.pdf"]]),
  });
  const s = new SheetSearch(index);

  it("needs every word, at the start of a word, accents or not", () => {
    expect(s.search("chopin nocturne", 10).hits.map((h) => h.title)).toEqual(["Nocturnes, Op.9", "Nocturne for Chopin lovers"]);
    expect(s.search("etudes chopin", 10).hits.map((h) => h.title)).toEqual(["Études, Op.10"]);
    expect(s.search("op 9", 10).hits.map((h) => h.title)).toEqual(["Nocturnes, Op.9"]);
    expect(s.search("opin", 10).total).toBe(0);
    expect(s.search("the", 10).total).toBe(0);
  });

  it("writes composers first name first", () => {
    expect(displayName("Chopin, Frédéric")).toBe("Frédéric Chopin");
    expect(displayName("Various")).toBe("Various");
    expect(s.search("gymnopedies", 1).hits[0]).toMatchObject({ composer: "Erik Satie", composerKey: "Satie, Erik" });
  });

  it("lists only the songs the score viewer opens, all of them with no words", () => {
    const withLieder = structuredClone(index);
    withLieder.works[0][2].push(["o", "123"]);
    withLieder.lieder = { key: "openscore-lieder/x.bin", files: { "123": [0, 10] } };
    const v = new SheetSearch(withLieder);
    expect(v.viewableCount).toBe(1);
    expect(v.search("", 10, true).hits.map((h) => h.title)).toEqual([withLieder.works[0][0]]);
    expect(v.search("", 10).total).toBe(0);
    expect(v.search("gymnopedies", 10, true).total).toBe(0);
  });
});
