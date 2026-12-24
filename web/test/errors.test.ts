// What people read when something fails: a reason for every failure we have seen, in the
// words of each browser and library, and never the wrong one.
import { afterEach, describe, expect, it, vi } from "vitest";
import { errorText, reason } from "../src/download";
import { friendlyError, isDownload, lengthText, Told, unreadable } from "../src/errors";
import { crash } from "../src/worker";
import { FR } from "../i18n/fr.mjs";

const read = (raw: string) => friendlyError(new Error(raw)).text;
afterEach(() => vi.unstubAllGlobals());

const NOT_DOWNLOADED = "This tool could not be downloaded. Check your connection, then try again.";

/** Copied from the browsers and the libraries. */
const DOWNLOADS = [
  // fetch(): Chrome, Firefox, Safari, then an answer cut short in Chrome
  "Failed to fetch",
  "NetworkError when attempting to fetch resource.",
  "Load failed",
  "The Internet connection appears to be offline.",
  "The network connection was lost.",
  "network error",
  // import(): Chrome, Firefox, Safari
  "Failed to fetch dynamically imported module: https://haineaux.com/tools/assets/pdf-DipdKTYB.js",
  "error loading dynamically imported module: https://haineaux.com/tools/assets/pdf-DipdKTYB.js",
  "Importing a module script failed.",
  'Setting up fake worker failed: "Failed to fetch dynamically imported module: https://haineaux.com/tools/assets/pdf.worker.min.mjs".',
  // importScripts() in Chrome and Firefox (Tesseract)
  "NetworkError: Failed to execute 'importScripts' on 'WorkerGlobalScope': The script at 'https://haineaux.com/tools/ocr/core.js' failed to load.",
  "Network error while fetching https://haineaux.com/tools/ocr/lang/eng.traineddata.gz. Response code: 404",
  // Emscripten (qpdf, Ghostscript, ImageMagick, jSquash), and a web page sent instead of its file
  "Aborted(both async and sync fetching of the wasm failed). Build with -sASSERTIONS for more info.",
  "Aborted(NetworkError: Failed to execute 'send' on 'XMLHttpRequest': Failed to load 'https://haineaux.com/tools/assets/gs.wasm'.)",
  "Aborted(Error: 503 : https://haineaux.com/tools/assets/qpdf.wasm)",
  "ImageMagick: Aborted(CompileError: WebAssembly.instantiate(): expected magic word 00 61 73 6d, found 3c 21 64 6f @+0). Build with -sASSERTIONS for more info.",
  "wasm validation error: at offset 4: failed to match magic number",
  "WebAssembly.Module doesn't parse at byte 0: module doesn't start with '\\0asm'",
  "Failed to execute 'compile' on 'WebAssembly': HTTP status code is not ok",
  // The others: Pandoc and Piper (ours), FFmpeg, background removal, Transformers.js, TensorFlow.js, Pyodide
  "Pandoc: could not download Pandoc (HTTP 503)",
  "HTTP 404: https://haineaux.com/tools/engines/fr_FR-siwis-medium.onnx",
  "failed to import ffmpeg-core.js",
  "Resource metadata not found. Ensure that the config.publicPath is configured correctly.",
  'Could not locate file: "https://haineaux.com/tools/engines/config.json".',
  'Service unavailable error occurred while trying to load file: "https://haineaux.com/tools/engines/config.json".',
  "Request to https://haineaux.com/tools/models/model.json failed with status code 500. Please verify this URL points to the model JSON of the model to load.",
  "Failed to load 'https://haineaux.com/tools/pyodide/pyodide-lock.json': request failed.",
];

describe("an engine that was not downloaded", () => {
  it.each(DOWNLOADS)("%s", (raw) => {
    expect(friendlyError(new Error(raw))).toEqual({ text: NOT_DOWNLOADED, details: raw });
    // Some libraries throw text.
    expect(friendlyError(raw).text).toBe(NOT_DOWNLOADED);
    vi.stubGlobal("navigator", { onLine: false });
    expect(read(raw)).toBe("This tool is not on this device yet. Connect to the internet once: it then works offline.");
  });

  it("is told when a worker stops without a word, which is how browsers say that its script is missing", () => {
    expect(friendlyError(crash(new Event("error"), "The engine stopped.")).text).toBe(NOT_DOWNLOADED);
    expect(friendlyError(crash(Object.assign(new Event("error"), { message: "" }), "The engine stopped.")).text).toBe("The engine stopped.");
  });

  it.each(["HTTP 429: https://haineaux.com/tools/engines/voice.onnx", "Network error while fetching https://haineaux.com/x.gz. Response code: 429", 'Error (429) occurred while trying to load file: "https://haineaux.com/x".'])(
    "asks to wait when the server says that it is too much: %s",
    (raw) => expect(read(raw)).toBe("Too many downloads in a short time. Wait a minute, then try again."),
  );

  it("does not take the place of what a file has", () => {
    const pdf = new Told("This PDF cannot be read.");
    expect(unreadable(pdf, "Other")).toBe(pdf);
    const download = new Error("Failed to fetch");
    expect(unreadable(download, "This PDF cannot be read.")).toBe(download);
    expect(friendlyError(unreadable(new Error("Invalid PDF structure."), "This PDF cannot be read."))).toEqual({ text: "This PDF cannot be read.", details: "Invalid PDF structure." });
  });
});

describe("other failures", () => {
  // From files cut in two, and from text files named .jpg, .mp4, .docx...
  it.each([
    "Premature end of JPEG file",
    "unexpected EOF",
    "TIFF cannot be read: bad magic number",
    "ImageMagick: NoDecodeDelegateForThisImageFormat `' @ error/blob.c/BlobToImage/479",
    "ImageMagick: UnexpectedEndOfFile `' @ error/png.c/MagickPNGError/1308",
    "Program terminated with exit(1)",
    "The source image could not be decoded.",
    "Error: Error attempting to read image.",
    "Input has an unsupported or unrecognizable format.",
    "Invalid data found when processing input",
    "Pandoc: ERROR: couldn't unpack docx container: Did not find end of central directory signature",
  ])("sees a damaged file in: %s", (raw) => expect(friendlyError(new Error(raw))).toEqual({ text: "This file can't be read. It may be damaged.", details: raw }));

  it.each([
    ["memory access out of bounds", "Not enough memory for this file in the browser. Try a smaller file."],
    ["This PDF has no pages.", "This PDF has no pages."],
    ["unreachable executed", "This file could not be processed."],
  ])("%s", (raw, text) => expect(read(raw)).toBe(text));

  it("keeps the words of a tool for what nobody knows", () => {
    expect(friendlyError(new Error("Unable to decode audio data"), undefined, "a.txt could not be read as audio.").text).toBe("a.txt could not be read as audio.");
  });

  it("says that an empty file is empty, whatever the engine says", () => {
    expect(friendlyError(new Error("Failed to fetch"), new File([], "a.pdf")).text).toBe("This file is empty.");
  });

  it("does not take one of our messages for a download that failed", () => {
    const downloads = /download|could not be opened\. Check|téléchargé/;
    for (const [en, fr] of Object.entries(FR as Record<string, string>)) for (const text of [en, fr]) if (isDownload(text)) expect(text).toMatch(downloads);
  });

  it("gives the length of a file as a person writes it", () => {
    expect([10, 9.98, 62.5, 3723, 0.4].map(lengthText)).toEqual(["0:10", "0:10", "1:02.5", "1:02:03", "0:00.4"].map((d) => `This file is ${d} long.`));
  });

  describe("a file that the server refused, asking to wait", () => {
    const wait = "Too many downloads in a short time. Wait a minute, then try again.";
    const html = "Aborted(CompileError: WebAssembly.instantiate(): expected magic word 00 61 73 6d, found 3c 21 64 6f @+0)";
    /** What the browser noted: [HTTP status, seconds ago]. */
    const noted = (...files: [number, number][]) =>
      vi.spyOn(performance, "getEntriesByType").mockReturnValue(files.map(([responseStatus, ago]) => ({ startTime: performance.now() - ago * 1000, responseStatus }) as never));
    afterEach(() => vi.restoreAllMocks());

    it("is known by the status in the words, or by the one the browser keeps", () => {
      expect(read(html)).toBe(NOT_DOWNLOADED);
      noted([200, 2], [429, 1]);
      expect(read(html)).toBe(wait);
      expect(read("Premature end of JPEG file")).toBe("This file can't be read. It may be damaged.");
    });

    it("is forgotten after a minute", () => {
      noted([429, 61], [503, 1]);
      expect(read(html)).toBe(NOT_DOWNLOADED);
    });

    it("is told by a worker to its page", async () => {
      expect(await reason(new Error(html))).toBe(html);
      noted([429, 1]);
      expect(await reason(new Error(html))).toBe(`HTTP 429: ${html}`);
      expect(await reason("HTTP 429: /tools/a.onnx")).toBe("HTTP 429: /tools/a.onnx");
      expect(await reason(new Error("not a JPEG"))).toBe("not a JPEG");
      expect(await reason(5243960)).toBe("5243960");
      vi.restoreAllMocks();
      expect(read(`HTTP 429: ${html}`)).toBe(wait);
    });
  });

  it("finds the text of anything thrown", () => {
    expect([new Error("a"), "b", { message: "c" }, undefined, { message: 4 }].map(errorText)).toEqual(["a", "b", "c", "", ""]);
  });
});
