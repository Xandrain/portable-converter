// Files dropped on the hub do not stay in the browser when no page takes them.
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dropStaleFiles, handFiles, takeFiles } from "../src/handoff";

const MINUTE = 60_000;
const files = [{ file: new File(["x"], "a.txt"), folder: "" }];
const merge = "/tools/pdf/merge/";

describe("files handed to another page", () => {
  beforeEach(() => {
    vi.stubGlobal("location", new URL("https://haineaux.com/tools/"));
    vi.useFakeTimers({ toFake: ["Date"] });
  });
  afterEach(async () => {
    vi.useRealTimers();
    await new Promise((resolve) => (indexedDB.deleteDatabase("haineaux-tools").onsuccess = resolve));
  });

  it("are taken once, by their page only", async () => {
    await handFiles(merge, files);
    expect(await takeFiles("/tools/pdf/split/")).toEqual([]);
    expect(await takeFiles(merge)).toHaveLength(1);
    expect(await takeFiles(merge)).toEqual([]);
  });

  it("are erased by any page after 5 minutes", async () => {
    await handFiles(merge, files);
    vi.setSystemTime(Date.now() + 4 * MINUTE);
    await dropStaleFiles();
    vi.setSystemTime(Date.now() + 2 * MINUTE);
    await dropStaleFiles();
    // Back in time: only an erased entry stays away.
    vi.setSystemTime(Date.now() - 6 * MINUTE);
    expect(await takeFiles(merge)).toEqual([]);
  });

  it("are kept until then", async () => {
    await handFiles(merge, files);
    vi.setSystemTime(Date.now() + 4 * MINUTE);
    await dropStaleFiles();
    expect(await takeFiles(merge)).toHaveLength(1);
  });

  it("leave no database when nothing was handed over", async () => {
    await dropStaleFiles();
    expect(await takeFiles(merge)).toEqual([]);
    expect(await indexedDB.databases()).toEqual([]);
  });
});
