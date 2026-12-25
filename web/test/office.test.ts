// LibreOffice in its worker: how it starts, and what the page does when it does not answer.
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { gunzipSync } from "node:zlib";
import { zipSync } from "fflate";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkOfficeFile } from "../src/engines/officeFile";
import { friendlyError, isDownload } from "../src/errors";

const read = (path: string) => readFileSync(new URL(path, import.meta.url));
const LETTER = read("../e2e/fixtures/letter.docx");
const PACKAGE = "../node_modules/@bentopdf/libreoffice-wasm/assets/";

describe("office.start.js, which keeps LibreOffice from waiting for a thread that never starts", () => {
  const SETTINGS = "CONFIGURATION_LAYERS=xcsxcu:${BRAND_BASE_DIR}/share/registry user:!${$BRAND_BASE_DIR";
  const run = (name: string) => {
    const scripts: string[] = [];
    let settings = SETTINGS;
    const Module: any = { ENV: {}, FS: { readFile: () => settings, writeFile: (_: string, text: string) => (settings = text) } };
    runInNewContext(read("../src/engines/office.start.js").toString(), { self: { name }, Module, importScripts: (s: string) => scripts.push(s) });
    Module.preRun?.forEach((f: () => void) => f());
    Module.onRuntimeInitialized?.();
    return { scripts, settings, Module };
  };

  it("starts LibreOfficeKit only, with one thread for its work and settings that are not saved", () => {
    const { scripts, settings, Module } = run("");
    expect(scripts).toEqual(["soffice.js"]);
    expect(Module.noInitialRun).toBe(true);
    expect(Module.ENV).toEqual({ MAX_CONCURRENCY: "1" });
    expect(settings).toBe(SETTINGS.replace("user:!", "user:*"));
  });

  it("changes nothing in the threads", () => {
    const { scripts, settings, Module } = run("em-pthread-1");
    expect(scripts).toEqual(["soffice.js"]);
    expect(settings).toBe(SETTINGS);
    expect(Object.keys(Module)).toEqual(["ENV", "FS"]);
  });

  it("finds in the package what it relies on (to check again at each update of the package)", () => {
    const js = read(`${PACKAGE}soffice.js`).toString();
    for (const part of ['if(Module["noInitialRun"])shouldRunNow=false', 'Module["ENV"]=ENV', 'Module["FS"]=FS', 'Module["mainScriptUrlOrBlob"]', "var pthreadPoolSize=4;"]) expect(js).toContain(part);
    const [, start, end] = /"\/instdir\/program\/fundamentalrc",start:(\d+),end:(\d+)/.exec(js)!;
    const settings = gunzipSync(read(`${PACKAGE}soffice.data.gz`)).subarray(Number(start), Number(end)).toString();
    expect(settings.split(" user:!")).toHaveLength(2);
  });
});

describe("a damaged file, which LibreOffice would try to open without an end", () => {
  const check = async (bytes: Uint8Array) => (await checkOfficeFile(new Blob([bytes as BlobPart]))).damaged;
  /** The same bytes, one of them changed. */
  const changed = (bytes: Uint8Array, at: number) => bytes.map((b, i) => (i === at ? b ^ 0x55 : b));
  const text = new TextEncoder().encode("<text>Hello</text>".repeat(50));
  const picture = Uint8Array.from({ length: 5000 }, (_, i) => i * i);
  const sheet = zipSync({ mimetype: [new TextEncoder().encode("application/x"), { level: 0 }], "content.xml": text, "Pictures/a.png": [picture, { level: 0 }] });
  const find = (bytes: Uint8Array, name: string, last = false) => (last ? Buffer.from(bytes).lastIndexOf(name) : Buffer.from(bytes).indexOf(name));

  it("lets sound files through, and knows how much there is to read", async () => {
    expect(await check(LETTER)).toBe(false);
    expect(await checkOfficeFile(new Blob([sheet as BlobPart]))).toEqual({ damaged: false, text: text.length + 13 });
    // With bytes before the archive, as LibreOffice accepts.
    expect(await check(Buffer.concat([Buffer.from("PK\x03\x04 something"), sheet]))).toBe(false);
  });

  it("finds a file cut anywhere", async () => {
    for (let size = 10; size < sheet.length; size += 97) expect(await check(sheet.slice(0, size)), `${size} bytes`).toBe(true);
    expect(await check(LETTER.subarray(0, 440))).toBe(true);
    expect(await check(LETTER.subarray(0, -1))).toBe(true);
  });

  it("finds missing or changed bytes in what LibreOffice needs", async () => {
    expect(await check(Buffer.concat([sheet.subarray(0, 900), sheet.subarray(1000)]))).toBe(true);
    expect(await check(changed(sheet, find(sheet, "content.xml") + 20))).toBe(true); // the text itself
    expect(await check(changed(sheet, find(sheet, "content.xml") - 30))).toBe(true); // before the name of the part
    expect(await check(changed(sheet, find(sheet, "content.xml", true) - 30))).toBe(true); // the checksum in the list
  });

  it("leaves the rest to LibreOffice: a changed picture, a file of another kind", async () => {
    expect(await check(changed(sheet, find(sheet, "a.png") + 2000))).toBe(false);
    for (const other of ["", "PK", "{\\rtf1}", "<!doctype html><p>Hello"]) expect(await check(new TextEncoder().encode(other)), other).toBe(false);
  });

  it("finds an older file (.doc, .xls, .ppt) that is cut", async () => {
    // Header, table, directory and three sectors of text; the rest of the table is free.
    const old = new DataView(new ArrayBuffer(512 * 6));
    old.setUint32(0, 0xe011cfd0, true);
    old.setUint16(30, 9, true);
    old.setUint32(44, 1, true);
    old.setUint32(68, 0xfffffffe, true);
    for (let i = 0; i < 128; i++) old.setUint32(512 + 4 * i, i < 5 ? 1 : 0xffffffff, true);
    const bytes = new Uint8Array(old.buffer);
    expect(await check(bytes)).toBe(false);
    expect(await check(bytes.subarray(0, 512 * 5 + 100))).toBe(false); // a last sector that is not full
    expect(await check(bytes.subarray(0, 512 * 5))).toBe(true);
    expect(await check(bytes.subarray(0, 700))).toBe(true);
    expect(await check(bytes.subarray(0, 100))).toBe(true);
  });
});

describe("LibreOffice that does not answer", () => {
  type Way = "works" | "never starts" | "stops at the file" | "slow";
  /** The workers of LibreOffice, each with its way to answer. */
  let ways: Way[];
  let workers: FakeOffice[];
  let requests: number;
  let status: string[];
  let answer: () => Response;
  class FakeOffice extends EventTarget {
    onmessage: ((e: { data: unknown }) => void) | null = null;
    onerror = null;
    ended = false;
    files = 0;
    /** It has a job, and says nothing more by itself. */
    waiting = false;
    readonly way = ways[workers.length] ?? "works";
    constructor() {
      super();
      workers.push(this);
    }
    say = (data: { type: string; data?: Uint8Array }) => {
      if (data.type === "result") this.waiting = false;
      this.onmessage?.({ data });
    };
    terminate() {
      this.ended = true;
    }
    async postMessage(job: { type: string }) {
      await Promise.resolve();
      this.say({ type: "progress" });
      if (job.type === "convert") this.files++;
      if (job.type === "init" && this.way !== "never starts") this.say({ type: "ready" });
      else if (this.way === "works") this.say({ type: "result", data: new Uint8Array([1, 2, 3]) });
      else this.waiting = true;
    }
  }
  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  /** Until a LibreOffice has a job and says nothing: a file takes longer to read on a busy machine. */
  const silence = async () => {
    while (!workers.at(-1)?.waiting || workers.at(-1)!.ended) await pause(5);
  };
  /** Then this time goes by, on the clock of the page, which does not move by itself. */
  const wait = async (seconds: number) => {
    await silence();
    vi.advanceTimersByTime(seconds * 1000);
    await pause(20);
  };
  const convert = async (bytes: Uint8Array = LETTER, signal?: AbortSignal) => {
    const { officeConvert } = await import("../src/engines/office");
    return officeConvert(new Blob([bytes as BlobPart]), "docx", "pdf", { signal, status: (text) => text !== status.at(-1) && status.push(text) });
  };

  beforeEach(() => {
    [ways, workers, requests, status, answer] = [[], [], 0, [], () => new Response("engine")];
    vi.resetModules();
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    vi.stubGlobal("Worker", FakeOffice);
    vi.stubGlobal("location", { href: "https://example.com/tools/" });
    vi.stubGlobal("fetch", async () => (requests++, answer()));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("starts once for all the files", async () => {
    expect(await convert()).toHaveLength(3);
    expect(status).toEqual(["Downloading LibreOffice…", "Starting LibreOffice…", "Converting…"]);
    await convert();
    expect(workers).toHaveLength(1);
    expect(workers[0].files).toBe(2);
    expect(requests).toBe(2);
  });

  it.each<Way>(["never starts", "stops at the file"])("is replaced when it %s", async (way) => {
    ways = [way];
    const done = convert();
    await wait(44);
    expect(workers).toHaveLength(1);
    await wait(2);
    expect(await done).toHaveLength(3);
    expect(workers.map((w) => w.ended)).toEqual([true, false]);
    expect(requests).toBe(2);
  });

  it.each<[Way, Way, RegExp]>([
    ["never starts", "never starts", /^LibreOffice did not start\. /],
    ["stops at the file", "stops at the file", /^LibreOffice froze twice on this file\. /],
    ["never starts", "stops at the file", /^LibreOffice froze twice on this file\. /],
  ])("is replaced only once for a file (%s, then %s), and the next file works", async (first, second, message) => {
    ways = [first, second];
    const failed = convert().catch((error) => error);
    await wait(61);
    await wait(61);
    const error = await failed;
    expect(friendlyError(error).text).toMatch(message);
    expect(workers.map((w) => w.ended)).toEqual([true, true]);
    expect(await convert()).toHaveLength(3);
    expect(workers).toHaveLength(3);
  });

  it("is left alone as long as it speaks, and has more time for a big file", async () => {
    ways = ["slow", "slow"];
    const long = convert();
    for (let i = 0; i < 5; i++) {
      await wait(40);
      workers[0].say({ type: "progress" });
    }
    workers[0].say({ type: "result", data: new Uint8Array(1) });
    expect(await long).toHaveLength(1);
    const big = convert(zipSync({ "content.xml": new Uint8Array(3_000_000) }));
    await wait(110);
    expect(workers).toHaveLength(1);
    workers[0].say({ type: "result", data: new Uint8Array(2) });
    expect(await big).toHaveLength(2);
  });

  it("stops at Cancel, and works again after it", async () => {
    ways = ["slow"];
    const cancel = new AbortController();
    const cancelled = convert(LETTER, cancel.signal);
    await silence();
    cancel.abort();
    await expect(cancelled).rejects.toHaveProperty("name", "AbortError");
    expect(workers[0].ended).toBe(true);
    expect(await convert()).toHaveLength(3);
    expect(workers).toHaveLength(2);
  });

  it("starts nothing after a Cancel during the download, and keeps what is downloaded", async () => {
    const cancel = new AbortController();
    const cancelled = convert(LETTER, cancel.signal);
    cancel.abort();
    await expect(cancelled).rejects.toHaveProperty("name", "AbortError");
    expect([workers.length, status.length]).toEqual([0, 0]);
    const late = new AbortController();
    answer = () => (late.abort(), new Response("engine"));
    await expect(convert(LETTER, late.signal)).rejects.toHaveProperty("name", "AbortError");
    expect(workers).toHaveLength(0);
    expect(await convert()).toHaveLength(3);
    expect(requests).toBe(2);
  });

  it("is downloaded again after a failure, without a new page", async () => {
    answer = () => new Response("", { status: 503 });
    const error = await convert().catch((e) => e);
    expect(isDownload(error)).toBe(true);
    expect(workers).toHaveLength(0);
    answer = () => new Response("engine");
    expect(await convert()).toHaveLength(3);
  });

  it("is not even started for a damaged file", async () => {
    const error = await convert(LETTER.subarray(0, 440)).catch((e) => e);
    expect(error.message).toBe("This file is damaged. Copy or download it again, then try once more.");
    expect([workers.length, requests]).toEqual([0, 0]);
  });
});
