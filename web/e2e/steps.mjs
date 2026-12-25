// What the checks of run.mjs and bar.mjs do on a page, the same on a computer and on a phone.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const BASE = process.env.BASE ?? "http://localhost:4173";

/** What a browser says of a file that is chosen: the system knows its type from its name. */
const TYPES = {
  avif: "image/avif", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", gif: "image/gif", heic: "image/heic", jpg: "image/jpeg", md: "text/markdown",
  mp3: "audio/mpeg", ogg: "audio/ogg", pdf: "application/pdf", png: "image/png", psd: "", rtf: "application/rtf", svg: "image/svg+xml", tiff: "image/tiff",
  wav: "audio/wav", webm: "video/webm", webp: "image/webp",
}; // prettier-ignore

// Given as bytes: Playwright does not pass a file whose path has non-ASCII characters.
export const FX = (name) => ({ name, mimeType: TYPES[name.split(".").pop()] ?? "", buffer: readFileSync(fileURLToPath(new URL("fixtures/", import.meta.url)) + name) });

/** Text of a French page, its no-break spaces read as spaces. */
export const plain = (text) => text.replaceAll("\u00A0", " ").replaceAll("\u202F", " ").trim();

/**
 * Runs in the page before its own code: `inView(id)` says "" when an element can be seen and
 * pressed without scrolling, else what is wrong. The progress of the first run is looked at
 * as soon as it shows: some are over in a moment.
 */
export function watchBar() {
  globalThis.inView = (id) => {
    const element = document.getElementById(id);
    const { left, top, width, height, right, bottom } = element.getBoundingClientRect();
    if (!width || !height) return `${id} is hidden`;
    if (top < 0 || left < 0 || bottom > innerHeight || right > innerWidth) return `${id} is at ${Math.round(top)}-${Math.round(bottom)} of ${innerHeight}`;
    const over = document.elementFromPoint(left + width / 2, top + height / 2);
    return element.contains(over) ? "" : `${id} is under ${over?.id || over?.className || over?.tagName}`;
  };
  addEventListener("DOMContentLoaded", () => {
    const running = document.getElementById("running");
    if (!running) return;
    new MutationObserver((_, observer) => {
      if (running.hidden) return;
      observer.disconnect();
      globalThis.firstRun = [inView("progress"), inView("btn-cancel")];
    }).observe(running, { attributeFilter: ["hidden"] });
  });
}
export const inView = (p, id) => p.evaluate((id) => globalThis.inView(id), id);
/** What a run hid: its action before, its progress and Cancel meanwhile, its result at the end; or a page wider than the screen. */
export const hidden = async (p, before) => {
  const [first, wide, download] = await p.evaluate(() => [globalThis.firstRun ?? ["no progress"], document.documentElement.scrollWidth > innerWidth, !document.getElementById("download").hidden]);
  return [before, ...first, download ? await inView(p, "download") : "", wide ? "the page is wider than the screen" : ""].filter(Boolean);
};

/** On a phone the settings are folded: opens them. */
export async function unfold(p) {
  const button = p.locator("#btn-settings");
  if ((await button.isVisible()) && (await button.getAttribute("aria-expanded")) === "false") await button.click();
}

/** Waits for the end of the run, whatever it gave. */
export const over = (p, timeout = 60_000) => p.waitForFunction(() => document.getElementById("btn-cancel").hidden && document.getElementById("summary").textContent, null, { timeout });

/** Presses the action and waits for the end of the run; what the first row and the summary say. */
export async function press(p) {
  await p.click("#btn-run");
  await over(p);
  return plain(await p.evaluate(() => `${document.querySelector("#table tbody tr")?.cells[2].textContent ?? ""}|${document.getElementById("summary").textContent}`));
}

/** The file offered by the Download button, or null. */
export const downloaded = async (p) => {
  const file = await p.evaluate(async () => {
    const a = document.getElementById("download");
    return a.hidden || !a.href ? null : { name: a.download, bytes: [...new Uint8Array(await (await fetch(a.href)).arrayBuffer())] };
  });
  return file && { name: file.name, bytes: Buffer.from(file.bytes) };
};

/** Runs a tool on these files; the result (or null), the text of each row, the summary. */
export async function runTool(p, path, files, setup) {
  await p.goto(`${BASE}/tools/${path}`, { waitUntil: "networkidle" });
  await p.setInputFiles("#pick-files", files);
  if (setup) await setup();
  await press(p);
  return {
    bytes: (await downloaded(p))?.bytes ?? null,
    rows: await p.$$eval("#table tbody tr", (rows) => rows.map((tr) => tr.cells[2].textContent)),
    summary: (await p.textContent("#summary")).replaceAll("\u00A0", " "),
  };
}
