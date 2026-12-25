// LibreOffice in its worker: how it starts, and what the page does when it does not answer.
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(path, import.meta.url));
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
