// Clean a text (src/text/clean.ts). Every special character is written as an escape:
// a hidden one typed as itself would be invisible here too.
import { describe, expect, it } from "vitest";
import { clean, DEFAULTS, entryNames, joinLines, stripMarks, tidy, type Options } from "../src/text/clean";
import { FR } from "../i18n/fr.mjs";

const run = (s: string, o: Partial<Options> = {}) => clean(s, { ...DEFAULTS, ...o });

describe("clean text", () => {
  it("removes zero-width and format characters", () => {
    const r = run("He\u200Bllo\uFEFF wo\u2060rld\u00AD!");
    expect(r.text).toBe("Hello world!");
    expect(r.findings.map((f) => f.code)).toEqual(expect.arrayContaining(["U+200B", "U+FEFF", "U+2060", "U+00AD"]));
    expect(r.marks).toHaveLength(4);
    expect(r.marks[0]).toMatchObject({ start: 2, end: 3, label: "ZWSP", action: "removed" });
  });

  it("turns special spaces into plain ones, or keeps no-break spaces", () => {
    expect(run("a\u00A0b\u202Fc\u2003d").text).toBe("a b c d");
    expect(run("Bonjour\u00A0!", { keepNoBreak: true }).text).toBe("Bonjour\u00A0!");
    expect(run("日本\u3000語").text).toBe("日本\u3000語");
  });

  it("keeps what emoji need", () => {
    const family = "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}";
    expect(run(family).text).toBe(family);
    const toned = "\u{1F44B}\u{1F3FD}\u200D\u{1F525}";
    expect(run(toned).text).toBe(toned);
    expect(run("❤️").text).toBe("❤️");
    const scotland = "\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}";
    expect(run(scotland).text).toBe(scotland);
    expect(run("1️⃣").text).toBe("1️⃣");
  });

  it("removes hidden tag text and data hidden in selectors", () => {
    const hidden = [..."ignore"].map((c) => String.fromCodePoint(0xe0000 + c.charCodeAt(0))).join("");
    expect(run("Hi" + hidden).text).toBe("Hi");
    expect(run("Hi" + hidden).hiddenTexts).toEqual(["ignore"]);
    expect(run("Hi" + hidden).findings).toHaveLength(1);
    const bytes = [...new TextEncoder().encode("secret")].map((b) => String.fromCodePoint(b < 16 ? 0xfe00 + b : 0xe0100 + b - 16)).join("");
    expect(run("\u{1F600}" + bytes).hiddenTexts).toEqual(["secret"]);
    expect(run("\u{1F600}️\u{E0101}\u{E0102}\u{E0103}").text).toBe("\u{1F600}️");
    expect(run("a️b").text).toBe("ab");
    expect(run("葛\u{E0100}").text).toBe("葛\u{E0100}");
  });

  it("keeps joiners inside Indic and Persian words", () => {
    const hindi = "क्\u200Dष";
    expect(run(hindi).text).toBe(hindi);
    const persian = "می\u200Cخواهم";
    expect(run(persian).text).toBe(persian);
    expect(run("Auf\u200Clage").text).toBe("Auflage");
  });

  it("keeps right-to-left marks only in right-to-left text", () => {
    expect(run("abc\u200Fdef").text).toBe("abcdef");
    const hebrew = "שלום\u200F abc";
    expect(run(hebrew).text).toBe(hebrew);
    expect(run("file\u202Etxt.exe").text).toBe("filetxt.exe");
  });

  it("removes control characters and fixes line breaks", () => {
    expect(run("a\u0007b\r\nc\u2028d\u2029e").text).toBe("ab\nc\nd\n\ne");
    expect(run("a\u0085b\u000Cc").text).toBe("a\nb\nc");
  });

  it("leaves visible format characters alone", () => {
    expect(run("\u0600١٢").text).toBe("\u0600١٢");
  });

  it("turns styled letters into plain ones", () => {
    const bold = "\u{1D401}\u{1D428}\u{1D425}\u{1D41D}";
    const wide = "ｗｉｄｅ";
    expect(run(`${bold} ${wide} ﬁne ℍello Ⓐ\u{1F130}\u{1F150}`).text).toBe("Bold wide fine Hello AAA");
    expect(run("\u{1F170}️").text).toBe("\u{1F170}️");
    expect(run("ᴛᴇxᴛ ʜᴇʟʟᴏ").text).toBe("text hello");
    expect(run("m² H₂O 25℃ ™").text).toBe("m² H₂O 25℃ ™");
    expect(run("s̶t̶r̶").text).toBe("str");
    expect(run("ᵗᵉˣᵗ").text).toBe("text");
  });

  it("replaces look-alike letters only in mixed words", () => {
    expect(run("pаypаl").text).toBe("paypal");
    const russian = "Привет сор";
    expect(run(russian).text).toBe(russian);
    const greek = "Αθήνα";
    expect(run(greek).text).toBe(greek);
  });

  it("trims piled-up accents but keeps Vietnamese", () => {
    expect(run("Ź̂̃̄a").text).toBe("Ź̂a".normalize("NFC"));
    expect(run("Việt").text).toBe("Việt");
  });

  it("typography on demand", () => {
    expect(run("“Hi” — it’s…", { typography: true }).text).toBe('"Hi" - it\'s...');
    expect(run("word—word", { typography: true }).text).toBe("word - word");
    expect(run("“Hi”").text).toBe("“Hi”");
    expect(run("«Oui»", { typography: true }).text).toBe("«Oui»");
  });

  it("markdown, tidy and joined lines", () => {
    expect(stripMarks("## Title\n**bold** and *it* and `code` [link](https://x.y)\n* item")).toBe("Title\nbold and it and code link\n- item");
    expect(stripMarks("snake_case_name and 2*3*4")).toBe("snake_case_name and 2*3*4");
    expect(stripMarks("```js\nlet a = 1;\n```\n---\nend")).toBe("let a = 1;\nend");
    expect(tidy("  \na  b \n\n\n\nc  ")).toBe("a b\n\nc");
    expect(tidy("    indented")).toBe("    indented");
    expect(joinLines("one two\nthree four\n\nNew para-\ngraph\n- item\n- item")).toBe("one two three four\n\nNew paragraph\n- item\n- item");
    expect(joinLines("List:\n1. one\n2. two")).toBe("List:\n1. one\n2. two");
  });

  it("reports damaged and private-use characters without removing them", () => {
    const r = run("a�b\uE000");
    expect(r.text).toBe("a�b\uE000");
    expect(r.findings.every((f) => f.kept === f.count)).toBe(true);
  });

  it("keeps everything when options are off", () => {
    const s = "a\u200Bb\u00A0c";
    expect(run(s, { invisible: false, spaces: false }).text).toBe(s);
  });

  it("marks positions in the original text, \\r\\n included", () => {
    const r = run("a\r\n\u200Bb");
    expect(r.marks[0]).toMatchObject({ start: 3, end: 4 });
    const astral = run("\u{1F600}x\u{E0041}");
    expect(astral.marks[0]).toMatchObject({ start: 3, end: 5 });
  });

  it("leaves line feeds and tabs alone, removes half of a cut emoji", () => {
    const s = "a\nb\tc";
    expect(run(s).text).toBe(s);
    expect(run(s).findings).toEqual([]);
    const cut = run("ok \uD83D done");
    expect(cut.text).toBe("ok done");
    expect(cut.findings[0]).toMatchObject({ key: "surrogate", removed: 1 });
  });

  it("has a French name for every character it reports", () => {
    expect(entryNames().filter((n) => !(n in FR))).toEqual([]);
  });
});
