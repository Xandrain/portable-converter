// PDF to Word: pdf2docx (GPL-3.0) on PyMuPDF (AGPL-3.0), in Python compiled to
// WebAssembly (Pyodide), packaged by BentoPDF. The same engine as the Windows app.
// About 55 MB the first time; Pyodide stays loaded for the next files.
import { reason } from "../download";

declare const __PYODIDE_BASE__: string;

export interface DocxRequest {
  file: Blob;
  password: string;
  wheels: string[];
}
export type DocxMessage =
  | { kind: "status"; text: string }
  | { kind: "progress"; value: number }
  | { kind: "done"; data: Uint8Array; pages: number }
  | { kind: "error"; error: string };

const post = (m: DocxMessage, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t);

interface Pyodide {
  loadPackage(urls: string[]): Promise<void>;
  runPython(code: string): unknown;
  setStdout(o: { batched: (s: string) => void }): void;
  setStderr(o: { batched: (s: string) => void }): void;
  FS: { writeFile(p: string, d: Uint8Array): void; readFile(p: string): Uint8Array; unlink(p: string): void };
  globals: { set(k: string, v: unknown): void };
}

let ready: Promise<Pyodide> | null = null;

function load(wheels: string[]): Promise<Pyodide> {
  ready ??= (async () => {
    post({ kind: "status", text: "Loading Python…" });
    const { loadPyodide } = await import(/* @vite-ignore */ `${__PYODIDE_BASE__}pyodide.js`);
    const py: Pyodide = await loadPyodide({ indexURL: __PYODIDE_BASE__ });
    post({ kind: "status", text: "Loading pdf2docx…" });
    await py.loadPackage(wheels.map((w) => __PYODIDE_BASE__ + w));
    py.runPython(SETUP);
    return py;
  })();
  ready.catch(() => (ready = null));
  return ready;
}

// pdf2docx writes pictures as PNG, which cannot hold CMYK: such pictures are turned
// into RGB first.
const SETUP = `
import logging, pymupdf
from pdf2docx import Converter
from pdf2docx.image.ImagesExtractor import ImagesExtractor

logging.basicConfig(level=logging.INFO, format="%(message)s", force=True)
_to_raw_dict = ImagesExtractor._to_raw_dict

def _rgb_to_raw_dict(image, bbox):
    if image.colorspace and image.colorspace.n not in (1, 3):
        image = pymupdf.Pixmap(pymupdf.csRGB, image)
    return _to_raw_dict(image, bbox)

ImagesExtractor._to_raw_dict = staticmethod(_rgb_to_raw_dict)

def to_docx(password):
    doc = pymupdf.open("/in.pdf")
    try:
        if doc.needs_pass and not (password and doc.authenticate(password)):
            raise ValueError("PASSWORD")
        if doc.page_count == 0:
            raise ValueError("NOPAGES")
        pages = doc.page_count
    finally:
        doc.close()
    cv = Converter("/in.pdf", password=password or None)
    try:
        cv.convert("/out.docx", multi_processing=False)
    finally:
        cv.close()
    return pages
`;

self.onmessage = async (event: MessageEvent<DocxRequest>) => {
  const { file, password, wheels } = event.data;
  try {
    const py = await load(wheels);
    const onLog = (line: string) => {
      const m = /\((\d+)\/(\d+)\) Page/.exec(line);
      if (m) post({ kind: "progress", value: Number(m[1]) / Number(m[2]) });
    };
    py.setStdout({ batched: onLog });
    py.setStderr({ batched: onLog });
    post({ kind: "status", text: "Converting…" });
    py.FS.writeFile("/in.pdf", new Uint8Array(await file.arrayBuffer()));
    py.globals.set("pdf_password", password);
    let pages: number;
    try {
      pages = Number(py.runPython("to_docx(pdf_password)"));
    } catch (err) {
      const text = String(err);
      if (text.includes("PASSWORD")) throw new Error(password ? "Wrong password." : "This PDF has a password: type it in the settings.");
      if (text.includes("NOPAGES")) throw new Error("This PDF has no pages.");
      if (text.includes("FileDataError")) throw new Error("This PDF is too damaged to be read.");
      const last = text.trim().split("\n").filter(Boolean).pop() ?? "";
      throw new Error(`pdf2docx: ${last.slice(0, 160)}`);
    }
    const data = py.FS.readFile("/out.docx").slice();
    for (const f of ["/in.pdf", "/out.docx"]) {
      try {
        py.FS.unlink(f);
      } catch {
        // already gone
      }
    }
    post({ kind: "done", data, pages }, [data.buffer]);
  } catch (err) {
    post({ kind: "error", error: await reason(err) });
  }
};
