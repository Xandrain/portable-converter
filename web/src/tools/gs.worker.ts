// Ghostscript (AGPL-3.0, Artifex) compiled to WebAssembly by BentoPDF: rewrites a PDF
// with pdfwrite and a -dPDFSETTINGS preset, like the Windows app's ghostscript adapter.
// A fresh instance per file (Ghostscript keeps state between runs).
// @ts-expect-error: the Emscripten module has no types of its own
import createGs from "../../node_modules/@bentopdf/gs-wasm/assets/gs.js";
import wasmUrl from "../../node_modules/@bentopdf/gs-wasm/assets/gs.wasm?url";
import { reason } from "../download";

export interface GsRequest {
  file: Blob;
  preset: string;
}
export type GsMessage =
  | { kind: "progress"; page: number; pages: number }
  | { kind: "done"; data: Uint8Array; damaged: boolean }
  | { kind: "error"; error: string };

const post = (m: GsMessage, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t);

/** Ghostscript arguments: the same as adapters/ghostscript.py. */
export function gsArgs(preset: string, input: string, output: string): string[] {
  // With /screen, Ghostscript may store flat-coloured pictures losslessly, which can make
  // the "smallest" file bigger than the /ebook one: force JPEG there.
  const jpeg = preset === "/screen"
    ? ["-dAutoFilterColorImages=false", "-dColorImageFilter=/DCTEncode", "-dAutoFilterGrayImages=false", "-dGrayImageFilter=/DCTEncode"]
    : [];
  return [
    "-dSAFER", "-dBATCH", "-dNOPAUSE", "-dNOPROMPT", "-sDEVICE=pdfwrite", "-dCompatibilityLevel=1.7",
    `-dPDFSETTINGS=${preset}`, "-dDetectDuplicateImages=true", ...jpeg, `-sOutputFile=${output}`, input,
  ]; // prettier-ignore
}

/** The PDF is encrypted (it has an /Encrypt entry): Ghostscript would write blank pages. */
export function isEncrypted(bytes: Uint8Array): boolean {
  const needle = [0x2f, 0x45, 0x6e, 0x63, 0x72, 0x79, 0x70, 0x74]; // "/Encrypt"
  outer: for (let i = 0; i <= bytes.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) if (bytes[i + j] !== needle[j]) continue outer;
    return true;
  }
  return false;
}

self.onmessage = async (event: MessageEvent<GsRequest>) => {
  const { file, preset } = event.data;
  const log: string[] = [];
  let pages = 0;
  let missing = false;
  let damaged = false;
  const onText = (text: string) => {
    log.push(text);
    if (log.length > 40) log.shift();
    const total = /Processing pages \d+ through (\d+)/.exec(text);
    if (total) pages = Number(total[1]);
    if (/page not found/i.test(text)) missing = true;
    if (/error reading a stream/i.test(text)) damaged = true;
    const page = /^Page (\d+)/.exec(text);
    if (page && pages) post({ kind: "progress", page: Number(page[1]), pages });
  };
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (isEncrypted(bytes)) throw new Error("This PDF has a password or restrictions: unlock it first.");
    const gs = await createGs({ locateFile: () => wasmUrl, print: onText, printErr: onText, noInitialRun: true });
    gs.FS.writeFile("/in.pdf", bytes);
    let code: number;
    try {
      code = gs.callMain(gsArgs(preset, "/in.pdf", "/out.pdf"));
    } catch (e) {
      code = typeof (e as { status?: number }).status === "number" ? (e as { status: number }).status : 1;
    }
    if (code !== 0) throw new Error(/password/i.test(log.join(" ")) ? "This PDF has a password: unlock it first." : `Ghostscript could not read this PDF. ${log.filter((l) => /error/i.test(l)).slice(-1)[0] ?? ""}`.trim());
    // Ghostscript is happy with a PDF that has lost its pages, and writes an empty one.
    if (!pages || missing) throw new Error("This PDF is too damaged to be read.");
    const data = gs.FS.readFile("/out.pdf") as Uint8Array;
    post({ kind: "done", data, damaged }, [data.buffer as ArrayBuffer]);
  } catch (err) {
    post({ kind: "error", error: await reason(err) });
  }
};
