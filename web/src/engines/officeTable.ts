// A table in a text file: a .csv, or one of the .xls that many web sites give, which are text or
// a web page. LibreOffice opens a window to ask how to read it, which nobody sees, and waits for
// the answer forever. It gets a real workbook instead, with the cells as they are written:
// 0612345678 keeps its zero, 1/2 does not become a date.
import { strToU8, zipSync } from "fflate";

/** Wider columns go on several lines. In characters, like the widths of a workbook. */
const WIDEST = 60;
/** From this width on, the page is turned. The table is always reduced to the width of the page. */
const WIDE_PAGE = 90;

const NUMBER = /^[-+]?\d[\d\s.,]*[%€$£]?$/;

/** The file to give LibreOffice, and its extension; null for a kind that it does not read (Excel 2003 XML). */
export async function readable(file: Blob, ext: string): Promise<[Blob, string] | null> {
  if (ext !== "csv" && ext !== "xls") return [file, ext];
  const head = decode(await file.slice(0, 1000).arrayBuffer());
  if (head.startsWith("PK\x03\x04")) return [file, "xlsx"];
  if (/[\0-\x08]/.test(head)) return [file, "xls"];
  if (/^\s*<\?xml[^]*office:spreadsheet/.test(head)) return null;
  if (/^\s*<(!|\?|html|head|meta|style|table)/i.test(head)) return [file, "html"];
  const text = decode(await file.arrayBuffer());
  return [new Blob([workbook(parseTable(text)) as BlobPart]), "xlsx"];
}

function decode(bytes: ArrayBuffer): string {
  const [a, b] = new Uint8Array(bytes);
  if (a + b === 0x1fd) return new TextDecoder(a === 0xff ? "utf-16le" : "utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Rows of cells. The separator is on every line; a comma comes last, being in numbers too. */
export function parseTable(text: string): string[][] {
  const told = /^sep=(.)\r?\n/i.exec(text); // written by Excel
  if (told) text = text.slice(told[0].length);
  const lines = text.slice(0, 20_000).replace(/"[^"]*"/g, "").split(/\r?\n|\r/).filter(Boolean).slice(0, 20);
  const separator = told?.[1] ?? ["\t", ";", "|"].find((c) => lines.length && lines.every((line) => line.includes(c))) ?? ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const endRow = () => {
    rows.push([...row, cell]);
    row = [];
    cell = "";
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === separator) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || (c === "\r" && text[i + 1] !== "\n")) endRow();
    else if (c !== "\r") cell += c;
  }
  if (cell || row.length) endRow();
  return rows;
}

const XML: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };
const escape = (text: string) => text.replace(/[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "").replace(/[&<>]/g, (c) => XML[c]);

/** An .xlsx of one sheet, ruled: text on the left, numbers on the right, columns as wide as what they hold. */
function workbook(rows: string[][]): Uint8Array {
  const widths: number[] = [];
  for (const row of rows) row.forEach((cell, i) => (widths[i] = Math.min(WIDEST, Math.max(widths[i] ?? 0, cell.length + 2))));
  const cols = widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("");
  const cells = rows.map((row) => `<row>${row.map((cell) => (cell ? `<c s="${NUMBER.test(cell) ? 1 : 0}" t="inlineStr"><is><t xml:space="preserve">${escape(cell)}</t></is></c>` : '<c s="0"/>')).join("")}</row>`);
  const wide = widths.reduce((sum, w) => sum + w, 0) > WIDE_PAGE;
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const office = "http://schemas.openxmlformats.org/";
  const main = `xmlns="${office}spreadsheetml/2006/main"`;
  const link = (id: number, type: string, target: string) => `<Relationship Id="rId${id}" Type="${office}officeDocument/2006/relationships/${type}" Target="${target}"/>`;
  const links = (...all: string[]) => `${head}<Relationships xmlns="${office}package/2006/relationships">${all.join("")}</Relationships>`;
  const kind = (part: string, type: string) => `<Override PartName="/xl/${part}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${type}+xml"/>`;
  const parts: Record<string, string> = {
    "[Content_Types].xml": `${head}<Types xmlns="${office}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>${kind("workbook", "sheet.main")}${kind("sheet", "worksheet")}${kind("styles", "styles")}</Types>`,
    "_rels/.rels": links(link(1, "officeDocument", "xl/workbook.xml")),
    "xl/_rels/workbook.xml.rels": links(link(1, "worksheet", "sheet.xml"), link(2, "styles", "styles.xml")),
    "xl/workbook.xml": `${head}<workbook ${main} xmlns:r="${office}officeDocument/2006/relationships"><sheets><sheet name="1" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/styles.xml": `${head}<styleSheet ${main}><fonts count="1"><font/></fonts><fills count="1"><fill/></fills><borders count="1"><border>${["left", "right", "top", "bottom"].map((side) => `<${side} style="thin"><color rgb="FFBFBFBF"/></${side}>`).join("")}</border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2">${['wrapText="1"', 'horizontal="right"'].map((a) => `<xf borderId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" ${a}/></xf>`).join("")}</cellXfs></styleSheet>`,
    "xl/sheet.xml": `${head}<worksheet ${main}><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>${cols && `<cols>${cols}</cols>`}<sheetData>${cells.join("")}</sheetData><pageSetup paperSize="9" orientation="${wide ? "landscape" : "portrait"}" fitToWidth="1" fitToHeight="0"/></worksheet>`,
  };
  return zipSync(Object.fromEntries(Object.entries(parts).map(([name, xml]) => [name, strToU8(xml)])), { level: 1 });
}
