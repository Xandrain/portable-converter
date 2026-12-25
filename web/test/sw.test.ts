// The service worker (cloudflare/sw.template.js) in a browser reduced to what it uses: what
// it downloads, in which order, and what it keeps.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const SITE = "https://haineaux.com";
const PAGES = Array.from({ length: 40 }, (_, i) => `/tools/page-${i}/`);
const ENGINE = "/tools/engines/engine.wasm";
const SOURCE = readFileSync(new URL("../cloudflare/sw.template.js", import.meta.url), "utf8")
  .replace("__BUILD__", '"new"')
  .replace("__SHELL__", JSON.stringify(PAGES))
  .replace("__FILES__", JSON.stringify([...PAGES, ENGINE]));

type Handler = (event: object) => void;

/** `hold`: this file only arrives when the test says so. */
function browser({ hold = "", kept = {} as Record<string, string[]> } = {}) {
  const asked: string[] = [];
  const handlers = new Map<string, Handler>();
  const full = (path: string | { url: string }) => new URL(typeof path === "string" ? path : path.url, SITE).href;
  const stores = new Map(Object.entries(kept).map(([name, paths]) => [name, new Map(paths.map((path) => [full(path), new Response("kept")]))]));
  let arrive: (response: Response) => void = () => {};
  let fail: (error: Error) => void = () => {};
  const fetch = (request: string | { url: string }): Promise<Response> => {
    const { pathname } = new URL(full(request));
    asked.push(pathname);
    if (pathname !== hold) return new Promise((resolve) => setTimeout(() => resolve(new Response("file")), 20));
    return new Promise((resolve, reject) => ([arrive, fail] = [resolve, reject]));
  };
  const open = async (name: string) => {
    const store = stores.get(name) ?? new Map<string, Response>();
    stores.set(name, store);
    return {
      keys: async () => [...store.keys()].map((url) => ({ url })),
      match: async (path: string) => store.get(full(path)),
      put: async (path: string, response: Response) => void store.set(full(path), new Response(await response.arrayBuffer())),
      delete: async (path: { url: string }) => store.delete(full(path)),
      addAll: async (paths: string[]) => {
        const answers = await Promise.all(paths.map(fetch));
        answers.forEach((answer, i) => store.set(full(paths[i]!), answer));
      },
    };
  };
  const self = {
    addEventListener: (type: string, handler: Handler) => handlers.set(type, handler),
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
  };
  const caches = { open, keys: async () => [...stores.keys()], delete: async (name: string) => stores.delete(name) };
  new Function("self", "caches", "fetch", "location", SOURCE)(self, caches, fetch, new URL(SITE));

  /** Sends an event; resolves with the answer to a request once the worker has finished with the event. */
  const send = (type: string, event: object = {}): Promise<Response | undefined> => {
    const waits: Promise<unknown>[] = [];
    let answer: Promise<Response> | undefined;
    handlers.get(type)!({ ...event, waitUntil: (p: Promise<unknown>) => waits.push(p), respondWith: (p: Promise<Response>) => (answer = p) });
    return (async () => {
      const response = await answer;
      for (const wait of waits) await wait;
      return response;
    })();
  };
  return {
    asked,
    pages: () => asked.filter((path) => path !== ENGINE).length,
    keep: () => send("message", { data: { type: "keep", loaded: [] } }),
    install: () => send("install"),
    download: (path: string) => send("fetch", { request: { url: full(path), method: "GET", headers: new Headers(), mode: "cors" } }),
    arrive: () => arrive(new Response("engine")),
    fail: () => fail(new Error("no connection")),
    stored: (name: string) => [...(stores.get(name)?.keys() ?? [])].length,
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it("asks for the pages a few at a time, and once each when told twice", async () => {
  const b = browser();
  const both = Promise.all([b.keep(), b.keep()]);
  await vi.advanceTimersByTimeAsync(10);
  expect(b.asked.length).toBe(6);
  await vi.advanceTimersByTimeAsync(5000);
  await both;
  expect(b.asked).toEqual(PAGES);
  expect(b.stored("tools-shell-new")).toBe(PAGES.length);
});

it("lets the engine a page waits for go first", async () => {
  const b = browser({ hold: ENGINE });
  const copy = b.keep();
  await vi.advanceTimersByTimeAsync(10);
  const engine = b.download(ENGINE);
  await vi.advanceTimersByTimeAsync(30_000);
  expect(b.pages()).toBe(6);
  b.arrive();
  expect(await (await engine)!.text()).toBe("engine");
  await vi.advanceTimersByTimeAsync(5000);
  await copy;
  expect(b.stored("tools-shell-new")).toBe(PAGES.length);
  expect(b.stored("tools-files")).toBe(1);
});

it("goes on when the engine never arrives, or takes minutes", async () => {
  const cut = browser({ hold: ENGINE });
  const engine = cut.download(ENGINE).catch((error: Error) => error.message);
  const copy = cut.keep();
  await vi.advanceTimersByTimeAsync(1000);
  expect(cut.pages()).toBe(0);
  cut.fail();
  expect(await engine).toBe("no connection");
  await vi.advanceTimersByTimeAsync(5000);
  await copy;
  expect(cut.stored("tools-shell-new")).toBe(PAGES.length);

  const slow = browser({ hold: ENGINE });
  void slow.download(ENGINE);
  const other = slow.keep();
  await vi.advanceTimersByTimeAsync(65_000);
  await other;
  expect(slow.stored("tools-shell-new")).toBe(PAGES.length);
});

it("installs at once in a new browser, and with all its pages in one that has a copy", async () => {
  const fresh = browser();
  await fresh.install();
  expect(fresh.asked).toEqual([]);

  const old = browser({ kept: { "tools-shell-old": PAGES } });
  const update = old.install();
  await vi.advanceTimersByTimeAsync(5000);
  await update;
  expect(old.stored("tools-shell-new")).toBe(PAGES.length);
});
