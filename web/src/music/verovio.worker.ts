// Verovio (LGPL-3.0, RISM Digital Center) in a worker: reads MusicXML, compressed
// MusicXML (.mxl), MEI and ABC, transposes, engraves to SVG and plays as MIDI. The
// toolkit and its WebAssembly (in one file) load the first time a score is opened.
/// <reference lib="webworker" />
import createVerovioModule from "verovio/wasm";
import * as verovio from "verovio/esm";
import { VerovioToolkit } from "verovio/esm";
import { reason } from "../download";

export type ScoreRequest =
  | { type: "load"; id: number; data: string | ArrayBuffer; transpose: string }
  | { type: "render"; id: number; width: number; zoom: number; print?: boolean }
  | { type: "midi"; id: number }
  | { type: "timemap"; id: number }
  | { type: "mei"; id: number };

export type ScoreResponse =
  | { type: "loaded"; id: number; ok: true; key: string; title: string }
  | { type: "pages"; id: number; svgs: string[] }
  | { type: "midi"; id: number; base64: string }
  | { type: "timemap"; id: number; map: { tstamp: number; on?: string[]; off?: string[] }[] }
  | { type: "mei"; id: number; mei: string }
  | { type: "error"; id: number; message: string };

let toolkit: Promise<VerovioToolkit> | null = null;
const tk = () =>
  (toolkit ??= createVerovioModule().then((m: unknown) => {
    // Errors only in the console, not the layout warnings (exported, but not typed).
    (verovio as unknown as { enableLog?: (level: number, m: unknown) => void }).enableLog?.(1, m);
    return new VerovioToolkit(m as never);
  }));

/** "G major", "E minor" from the first key signature of the MEI, or "". */
function keyOf(mei: string): string {
  const def = /<(?:scoreDef|staffDef|keySig)\b[^>]*\b(?:keysig|key\.sig|sig)="(\d)([sf])?"[^>]*>/.exec(mei);
  if (!def) return "";
  const n = Number(def[1]) * (def[2] === "f" ? -1 : 1);
  const mode = /\b(?:key\.mode|mode)="(minor|major)"/.exec(def[0])?.[1] ?? /\b(?:key\.mode|mode)="(minor|major)"/.exec(mei)?.[1];
  const majors = ["C♭", "G♭", "D♭", "A♭", "E♭", "B♭", "F", "C", "G", "D", "A", "E", "B", "F♯", "C♯"];
  const minors = ["A♭", "E♭", "B♭", "F", "C", "G", "D", "A", "E", "B", "F♯", "C♯", "G♯", "D♯", "A♯"];
  return mode === "minor" ? `${minors[n + 7]} minor` : `${majors[n + 7]} major`;
}

function titleOf(mei: string): string {
  const m = /<titleStmt>\s*<title[^>]*>([^<]+)<\/title>/.exec(mei) ?? /<title[^>]*>([^<]+)<\/title>/.exec(mei);
  return m ? m[1].trim() : "";
}

const isZip = (data: string | ArrayBuffer) => typeof data !== "string" && new Uint8Array(data.slice(0, 2)).every((b, i) => b === [0x50, 0x4b][i]);

self.onmessage = async (event: MessageEvent<ScoreRequest>) => {
  const msg = event.data;
  const reply = (r: ScoreResponse) => (self as unknown as Worker).postMessage(r);
  try {
    const t = await tk();
    if (msg.type === "load") {
      t.resetOptions();
      t.setOptions({ transpose: msg.transpose, footer: "none", breaks: "auto", svgAdditionalAttribute: ["note@pname"] });
      const ok = isZip(msg.data)
        ? t.loadZipDataBuffer(msg.data as ArrayBuffer)
        : t.loadData(typeof msg.data === "string" ? msg.data : new TextDecoder().decode(msg.data));
      if (!ok || t.getPageCount() < 1) throw new Error("This file could not be read as a score.");
      const mei = t.getMEI({ pageNo: 1 });
      reply({ type: "loaded", id: msg.id, ok: true, key: keyOf(mei), title: titleOf(t.getMEI()) });
    } else if (msg.type === "render") {
      const zoom = msg.zoom;
      t.setOptions(
        msg.print
          ? { pageWidth: 2100, pageHeight: 2970, pageMarginLeft: 80, pageMarginRight: 80, pageMarginTop: 60, pageMarginBottom: 60, scale: zoom, adjustPageHeight: false, svgViewBox: true }
          : { pageWidth: Math.max(600, Math.round((msg.width * 100) / zoom)), pageHeight: 60000, pageMarginLeft: 20, pageMarginRight: 20, pageMarginTop: 20, pageMarginBottom: 20, scale: zoom, adjustPageHeight: true, svgViewBox: false },
      );
      t.redoLayout();
      const svgs: string[] = [];
      // Verovio's own <style> is inline CSS, refused by this site's policy: music.css has it.
      for (let p = 1; p <= t.getPageCount(); p++) svgs.push(t.renderToSVG(p).replace(/<style[\s\S]*?<\/style>/g, ""));
      reply({ type: "pages", id: msg.id, svgs });
    } else if (msg.type === "midi") {
      reply({ type: "midi", id: msg.id, base64: t.renderToMIDI() });
    } else if (msg.type === "timemap") {
      reply({ type: "timemap", id: msg.id, map: t.renderToTimemap({ includeMeasures: false, includeRests: false }) as never });
    } else if (msg.type === "mei") {
      reply({ type: "mei", id: msg.id, mei: t.getMEI() });
    }
  } catch (error) {
    reply({ type: "error", id: msg.id, message: await reason(error) });
  }
};
