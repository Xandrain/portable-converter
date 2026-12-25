// Tables in text files for LibreOffice, which would ask how to read them in a window nobody sees.
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { parseTable, readable } from "../src/engines/officeTable";

describe("the cells of a .csv", () => {
  it.each<[string, string, string[][]]>([
    ["commas", "a,b\n1,2\n", [["a", "b"], ["1", "2"]]],
    ["semicolons, with commas in the numbers", "Prix;TVA\r\n1,50;0,30\r\n2,5;0,5", [["Prix", "TVA"], ["1,50", "0,30"], ["2,5", "0,5"]]],
    ["semicolons, one of them in a text", 'a,b\n"x;y",2', [["a", "b"], ["x;y", "2"]]],
    ["tabs, and lines of an old Mac", "a\tb\r1\t2", [["a", "b"], ["1", "2"]]],
    ["the separator told by Excel", "sep=|\na;b|c\n", [["a;b", "c"]]],
    ["quotes, line breaks and empty cells", '"say ""yes""",,"two\nlines"\n,,\n', [['say "yes"', "", "two\nlines"], ["", "", ""]]],
    ["one column", "a\n\nb", [["a"], [""], ["b"]]],
    ["nothing", "", []],
  ])("%s", (_, text, rows) => expect(parseTable(text)).toEqual(rows));
});

describe("what LibreOffice gets", () => {
  const file = (content: string | number[]) => new Blob([typeof content === "string" ? content : new Uint8Array(content)]);
  const sheet = async (content: string | number[], ext = "csv") => {
    const [blob, kind] = (await readable(file(content), ext))!;
    expect(kind).toBe("xlsx");
    return strFromU8(unzipSync(new Uint8Array(await blob.arrayBuffer()))["xl/sheet.xml"]);
  };
  const cells = (xml: string) => [...xml.matchAll(/s="(\d)"[^>]*><is><t xml:space="preserve">([^<]*)/g)].map((m) => `${m[2]}${m[1] === "1" ? " (right)" : ""}`);

  it("is a workbook, with the cells as they are written", async () => {
    const xml = await sheet("tel,date,a<b\n0612345678,1/2,-1 234.50 €\n");
    expect(cells(xml)).toEqual(["tel", "date", "a&lt;b", "0612345678 (right)", "1/2", "-1 234.50 € (right)"]);
    expect(xml).toContain('orientation="portrait"');
    expect(await sheet("a".repeat(70) + ",b,c\n" + "d,e".repeat(20))).toContain('orientation="landscape"');
  });

  it("is read in the right alphabet: UTF-8, Windows, or the Unicode text of Excel", async () => {
    expect(cells(await sheet("Zoé"))).toEqual(["Zoé"]);
    expect(cells(await sheet([0x5a, 0x6f, 0xe9]))).toEqual(["Zoé"]);
    expect(cells(await sheet([0xff, 0xfe, 0x5a, 0, 0x6f, 0, 0xe9, 0, 9, 0, 0x31, 0], "xls"))).toEqual(["Zoé", "1 (right)"]);
  });

  it("is the file itself when it is what it says, or its real kind", async () => {
    for (const [content, ext, kind] of [["{\\rtf1}", "rtf", "rtf"], [[0xd0, 0xcf, 0x11, 0xe0, 0, 0], "xls", "xls"], ["PK\x03\x04", "xls", "xlsx"], ["<html><table>", "xls", "html"]] as const) {
      const given = file(content as string);
      expect(await readable(given, ext)).toEqual([given, kind]);
    }
    expect(await readable(file('<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet">'), "xls")).toBeNull();
  });
});
