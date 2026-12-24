// Offline support for every page of /tools (production only: the service worker is
// written by cloudflare/post-build.mjs). The offline copy (the pages, about 5 MB, then the
// engines that were used) is made at the first use of a tool, not at the first visit:
// looking at a page stores nothing. A browser that already has it keeps getting updates.
const SCRIPT = "/tools/sw.js";
const SCOPE = "/tools/";
/** The most a tool waits for the service worker before it starts without it. */
const LONGEST_WAIT_MS = 4000;

const available = () => import.meta.env.PROD && "serviceWorker" in navigator;
const register = () => navigator.serviceWorker.register(SCRIPT, { scope: SCOPE });
/** Whether this page goes through the service worker of /tools (not another one of the site). */
const controlled = () => new URL(navigator.serviceWorker.controller?.scriptURL ?? "/", location.href).pathname === SCRIPT;

function activeWorker(registration: ServiceWorkerRegistration): Promise<ServiceWorker> {
  const worker = registration.active ?? registration.waiting ?? registration.installing!;
  if (worker === registration.active) return Promise.resolve(worker);
  return new Promise((resolve, reject) => {
    worker.addEventListener("statechange", () => {
      if (worker.state === "activating" || worker.state === "activated") resolve(worker);
      else if (worker.state === "redundant") reject(new Error("service worker not installed"));
    });
  });
}

/** When a page opens: the offline copy is brought up to date, if this browser has one. */
export function updateOffline(): void {
  if (!available()) return;
  addEventListener("load", async () => {
    try {
      const found = await navigator.serviceWorker.getRegistration(SCOPE);
      if (!found || new URL(found.scope).pathname !== SCOPE) return;
      const worker = await activeWorker(await register());
      // Also finishes a first copy that was cut short.
      worker.postMessage({ type: "keep", loaded: [] });
    } catch {
      // Storage refused or no connection: the page works all the same.
    }
  });
}

let kept: Promise<void> | undefined;

/**
 * At the first use of a tool: installs the service worker, so that what the tool downloads
 * from then on is kept for offline use. `more`: files the page already loaded in a worker.
 */
export function keepOffline(more: string[] = []): Promise<void> {
  if (!available()) return Promise.resolve();
  kept ??= Promise.race([install(more).catch(() => {}), new Promise<void>((resolve) => setTimeout(resolve, LONGEST_WAIT_MS))]);
  return kept;
}

async function install(more: string[]): Promise<void> {
  const worker = await activeWorker(await register());
  const taken = new Promise<void>((resolve) => {
    if (controlled()) resolve();
    else navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true });
  });
  const keep = () => worker.postMessage({ type: "keep", loaded: loadedFiles(more) });
  keep();
  await taken;
  // What was still arriving a moment ago.
  keep();
}

/** What this page loaded, which the service worker was not there to keep. */
const loadedFiles = (more: string[]): string[] =>
  [...performance.getEntriesByType("resource").map((e) => e.name), ...more]
    .map((name) => new URL(name, location.href))
    .filter((url) => url.origin === location.origin)
    .map((url) => url.pathname);
