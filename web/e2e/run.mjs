// End-to-end checks of every tool with the files of e2e/fixtures/ (make-fixtures.py), in
// Chromium (Playwright). For each case: the time to the result, what came out, and the
// two privacy rules: no request leaves the site's origin, and the Content-Security-Policy
// reports no violation. Needs a served build: `npx vite preview --port 4173` after
// `npm run build`, then `node e2e/run.mjs [filter]`. Engines from R2 come from
// node_modules (vite.config.ts); the Whisper models are not on npm: transcription is
// checked when the server has them (MODELS=<folder laid out like R2> npx vite preview).
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { readFileSync, writeFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { WHISPER } from "../shared/whisper.mjs";

// Playwright from the project if installed, else the global one.
const require = createRequire(import.meta.url);
const { chromium, devices } = (() => {
  try {
    return require("playwright");
  } catch {
    return require(`${execSync("npm root -g").toString().trim()}/playwright`);
  }
})();

const BASE = process.env.BASE ?? "http://localhost:4173";
// DEVICE="Pixel 7" or "iPhone 15": the same checks as on that phone (screen, touch, user agent).
const SCREEN = process.env.DEVICE ? { ...devices[process.env.DEVICE] } : { viewport: { width: 1280, height: 900 } };
// Given as bytes: Playwright does not pass a file whose path has non-ASCII characters.
const FX = (name) => ({ name, mimeType: "application/octet-stream", buffer: readFileSync(fileURLToPath(new URL("fixtures/", import.meta.url)) + name) });
const filter = process.argv[2] ?? "";

const jpegHead = (h) => h.startsWith("ffd8ff");
const pdfHead = (h) => h.startsWith("255044462d"); // %PDF-
const zipHead = (h) => h.startsWith("504b0304");

/** A PDF as text, its compressed streams included. */
const pdfText = (r) => {
  const streams = r.text.split(/\bstream\r?\n/).slice(1).map((s) => {
    try {
      return inflateSync(Buffer.from(s, "latin1")).toString("latin1");
    } catch {
      return "";
    }
  });
  return [r.text, ...streams].join("\n");
};
/** Pages 1 and 3 of secret-page.pdf or secret-packed.pdf: all that page 2 had says SECRET, wherever it is kept. */
const withoutSecret = (r) => {
  const text = pdfText(r);
  const missing = ["ONE", "THREE", "Kept title", "KEPT FILE"].filter((s) => !text.includes(s));
  return missing.length ? `lost: ${missing}` : (/SECRET.{0,20}/.exec(text)?.[0] ?? "");
};

/** Byte offsets of EXIF GPS / camera strings left in a JPEG. */
const leaks = (bytes) => ["TestCam", "SERIAL123", "Model X"].filter((s) => Buffer.from(bytes).includes(s));

/** The first file's line must say this. */
const says = (r, wanted) => (wanted.test(r.line) ? "" : `line: ${r.line}`);
/** What will be missing from the result is on that line before anything starts. */
const warned = (p) => p.waitForSelector("#table .caution", { timeout: 5000 });

// [name, page, files, setup, expect(result) -> error text or ""]
const CASES = [
  ["compress jpg", "images/compress/", ["photo-gps.jpg"], null, (r) => (jpegHead(r.head) && !leaks(r.bytes).length ? "" : `metadata left: ${leaks(r.bytes)}`)],
  ["compress light jpg", "images/compress/", ["light-gps.jpg"], null, (r) => (leaks(r.bytes).length ? `metadata left: ${leaks(r.bytes)}` : says(r, /^Already as small as it gets$/))],
  ["compress light avif", "images/compress/", ["light-gps.avif"], null, (r) => (leaks(r.bytes).length ? `metadata left: ${leaks(r.bytes)}` : says(r, /^Already as small as it gets$/))],
  ["compress motion photo", "images/compress/", ["motion.jpg"], null, (r) => says(r, /Also removed: the video of the motion photo$/)],
  ["compress cut jpg", "images/compress/", ["cut.jpg"], warned, (r) => says(r, /Incomplete photo: the end of the file is missing\.$/)],
  ["compress animated webp", "images/compress/", ["animated.webp"], warned, (r) => says(r, /^[\d.]+ K?BAnimation: only the first frame is kept\.$/)],
  ["compress png->jpg alpha", "images/compress/", ["alpha.png"], async (p) => p.selectOption("#cmb-format", "jpg"), (r) => (jpegHead(r.head) ? "" : "not jpeg")],
  ["to-svg", "images/to-svg/", ["alpha.png"], null, (r) => (r.text.includes("<svg") ? "" : "no svg")],
  ["optimize-svg", "images/optimize-svg/", ["logo.svg"], null, (r) => (!r.text.includes("Inkscape") && r.text.includes("<svg") ? "" : "not optimized")],
  ["remove-metadata", "images/remove-metadata/", ["photo-gps.jpg"], null, (r) => (!leaks(r.bytes).length ? "" : `left: ${leaks(r.bytes)}`)],
  ["remove-metadata motion photo", "images/remove-metadata/", ["motion.jpg"], null, (r) => (leaks(r.bytes).length || r.text.includes("ftyp") ? "second picture or video left" : says(r, /Also removed: a second picture and the video of the motion photo/))],
  ["remove-background", "images/remove-background/", ["alpha.png"], null, (r) => (r.head.startsWith("89504e47") ? "" : "not png")],
  ["merge", "pdf/merge/", ["three-pages.pdf", "one-page.pdf"], null, (r) => (pdfHead(r.head) ? "" : "not pdf")],
  ["split", "pdf/split/", ["three-pages.pdf"], null, (r) => (zipHead(r.head) || pdfHead(r.head) ? "" : "bad")],
  ["organize", "pdf/organize/", ["three-pages.pdf"], async (p) => { await p.waitForSelector("#pages canvas"); await p.click("#btn-rotate-all"); }, (r) => (pdfHead(r.head) ? "" : "not pdf")],
  ["organize without a page", "pdf/organize/", ["secret-packed.pdf"], async (p) => { await p.waitForSelector("#pages canvas"); await p.click('#pages li:nth-child(2) [title="Delete or restore page 2"]'); }, withoutSecret],
  ["split without a page", "pdf/split/", ["secret-page.pdf"], async (p) => { await p.check('input[value="extract"]'); await p.fill("#txt-ranges", "1, 3"); }, withoutSecret],
  ["from-images", "pdf/from-images/", ["photo-gps.jpg", "alpha.png"], null, (r) => (pdfHead(r.head) ? "" : "not pdf")],
  ["from-images tiff", "pdf/from-images/", ["photo-gps.jpg", "scan-3-pages.tiff"], null, (r) => { const n = pdfText(r).split("/Subtype /Image").length - 1; return n === 4 ? "" : `${n} pictures`; }],
  ["from-images cut jpg", "pdf/from-images/", ["cut.jpg"], warned, (r) => (pdfHead(r.head) ? says(r, /Incomplete photo: the end of the file is missing\.$/) : "not pdf")],
  ["protect", "pdf/protect/", ["one-page.pdf"], async (p) => { await p.fill("#txt-password", "s3cret!"); await p.fill("#txt-confirm", "s3cret!"); }, (r) => (r.text.includes("/Encrypt") ? "" : "not encrypted")],
  ["compress pdf", "pdf/compress/", ["three-pages.pdf"], null, (r) => (pdfHead(r.head) ? "" : "not pdf")],
  ["ocr", "pdf/ocr/", ["scan.png"], null, (r) => (pdfHead(r.head) || /hello/i.test(r.text) ? "" : "no text")],
  ["to-word", "pdf/to-word/", ["three-pages.pdf"], null, (r) => (zipHead(r.head) ? "" : "not docx")],
  ["from-office docx", "pdf/from-office/", ["letter.docx"], null, (r) => (pdfHead(r.head) ? "" : "not pdf")],
  ["from-markdown", "pdf/from-markdown/", ["notes.md"], null, (r) => (pdfHead(r.head) ? "" : "not pdf")],
  ["to-gif", "media/to-gif/", ["clip.webm"], null, (r) => (r.head.startsWith("474946") ? "" : "not gif")],
  ["trim", "media/trim/", ["clip.webm"], async (p) => { await p.fill("#time-start", "1"); await p.fill("#time-end", "2"); }, (r) => (r.size > 1000 ? "" : "empty")],
  ["normalize", "media/normalize/", ["quiet.wav"], null, (r) => (r.size > 1000 ? "" : "empty")],
  ["convert heic page jpg->png", "converters/jpg-to-png/", ["photo-gps.jpg"], null, (r) => (r.head.startsWith("89504e47") ? "" : "not png")],
  ["convert jpg->tiff (IM path, exif)", "converters/jpg-to-tiff/", ["photo-gps.jpg"], null, (r) => (!leaks(r.bytes).length ? "" : `metadata left: ${leaks(r.bytes)}`)],
  ["convert png->jpg alpha", "converters/png-to-jpg/", ["alpha.png"], null, (r) => (jpegHead(r.head) ? "" : "not jpeg")],
  ["convert cut jpg", "converters/jpg-to-png/", ["cut.jpg"], warned, (r) => says(r, /^Done\s*Incomplete photo: the end of the file is missing\.$/)],
  ["convert gif->webp animated", "converters/gif-to-webp/", ["animated.gif"], null, (r) => (r.text.split("ANMF").length === 7 ? says(r, /^Done$/) : "not 6 frames")],
  ["convert webp->gif animated", "converters/webp-to-gif/", ["animated.webp"], null, (r) => (Buffer.from(r.bytes).toString("latin1").split("\x21\xf9\x04").length === 7 ? says(r, /^Done$/) : "not 6 frames")],
  ["convert png->webp animated", "converters/png-to-webp/", ["animated.png"], warned, (r) => says(r, /^Done\s*Animation: only the first frame is kept\.$/)],
  ["convert tiff->pdf pages", "converters/tiff-to-pdf/", ["pages.tiff"], null, async (r) => {
    const pages = (await (await import("@cantoo/pdf-lib")).PDFDocument.load(r.bytes)).getPageCount();
    return pages === 3 ? "" : `${pages} pages`;
  }],
  ["convert tiff->jpg pages", "converters/tiff-to-jpg/", ["pages.tiff"], null, (r) => ([1, 2, 3].every((n) => r.text.includes(`pages/pages-${n}.jpg`)) && !r.text.includes("pages-4") ? "" : "wrong names")],
  ["convert webm->mp3", "converters/webm-to-mp3/", ["clip.webm"], null, (r) => (r.size > 1000 ? "" : "empty")],
  ["convert md->html", "converters/md-to-html/", ["notes.md"], null, (r) => (r.text.includes("<table") ? "" : "no table")],
  ["convert pdf->png", "converters/pdf-to-png/", ["three-pages.pdf"], null, (r) => (zipHead(r.head) ? "" : "not zip")],
  ["convert rtf->pdf", "converters/rtf-to-pdf/", ["letter.rtf"], null, (r) => (pdfHead(r.head) ? "" : "not pdf")],
  // Edge cases: what the user is told.
  ["edge empty", "images/compress/", ["empty.jpg"], null, null],
  ["edge corrupt", "images/compress/", ["corrupt.jpg"], null, null],
  ["edge corrupt pdf", "pdf/merge/", ["corrupt.pdf", "one-page.pdf"], null, null],
  ["edge wrong extension", "images/compress/", ["jpeg-named.png"], null, null],
  ["edge no extension", "images/compress/", ["no-extension"], null, null],
  ["edge unicode name", "images/compress/", ["été 東京 #1 (copie).jpg"], null, (r) => (r.name.startsWith("été 東京 #1 (copie)") ? "" : `name ${r.name}`)],
  ["edge converter no extension", "converters/", ["no-extension"], null, null],
];

const browser = await chromium.launch();
const report = [];
for (const [name, path, files, setup, expect] of CASES) {
  if (filter && !name.includes(filter)) continue;
  const ctx = await browser.newContext({ acceptDownloads: true, ...SCREEN });
  const page = await ctx.newPage();
  const foreign = [];
  const consoleErrors = [];
  // Violations inside workers are not seen by the page's event: their console is.
  const cspConsole = [];
  page.on("request", (req) => {
    const u = new URL(req.url());
    if (!["http:", "https:"].includes(u.protocol)) return;
    if (u.origin !== new URL(BASE).origin) foreign.push(req.url());
  });
  page.on("console", (m) => {
    if (m.type() === "error") consoleErrors.push(m.text().slice(0, 200));
    if (/Content Security Policy/i.test(m.text())) cspConsole.push(m.text().slice(0, 200));
  });
  await page.addInitScript(() => {
    globalThis.__csp = [];
    addEventListener("securitypolicyviolation", (e) => globalThis.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  const row = { name, path };
  try {
    await page.goto(`${BASE}/tools/${path}`, { waitUntil: "networkidle" });
    const converter = path.startsWith("converters/");
    await page.setInputFiles("#pick-files", files.map(FX));
    if (setup) await setup(page);
    const t0 = Date.now();
    const run = converter ? "#btn-convert" : "#btn-run";
    // The files join the list a moment after they are given, then the button comes on.
    if (!(await page.waitForSelector(`${run}:not([disabled])`, { timeout: 3000 }).catch(() => null))) {
      row.outcome = "not started";
      if (expect) row.check = "not started";
    } else {
      await page.click(run);
      await page.waitForFunction(
        (c) => {
          const dl = document.getElementById("download");
          if (dl && !dl.hidden) return true;
          const s = document.getElementById("summary")?.textContent ?? "";
          return c ? /failed|cancelled|converted/.test(s) : /done|failed|Done/.test(s);
        },
        converter,
        { timeout: 240_000 },
      );
      row.ms = Date.now() - t0;
      const dl = await page.evaluate(async () => {
        const a = document.getElementById("download");
        if (!a || a.hidden || !a.href) return null;
        const buf = new Uint8Array(await (await fetch(a.href)).arrayBuffer());
        return { name: a.download, size: buf.length, bytes: [...buf] };
      });
      if (dl) {
        const bytes = Uint8Array.from(dl.bytes);
        const line = (await page.textContent("#table tbody tr td:nth-child(3)")) ?? "";
        const r = { name: dl.name, size: dl.size, bytes, line, head: Buffer.from(bytes.slice(0, 8)).toString("hex"), text: Buffer.from(bytes).toString("latin1") };
        row.output = `${dl.name} (${dl.size} B)`;
        if (process.env.SAVE) writeFileSync(`${process.env.SAVE}/${name.replace(/[^\w.-]+/g, "_")}-${dl.name.replace(/[^\w.-]+/g, "_")}`, bytes);
        if (expect) row.check = (await expect(r)) || "ok";
      } else {
        row.output = null;
        if (expect) row.check = "no output";
      }
    }
    row.shown = (await page.evaluate(() => [...document.querySelectorAll("#skipped:not([hidden]), td.state-failed, .state-failed, #summary, #format-hint:not([hidden])")].map((e) => e.textContent.trim() + (e.title ? ` [${e.title}]` : "")).filter(Boolean).join(" | "))).slice(0, 400);
    row.csp = [...(await page.evaluate(() => globalThis.__csp)), ...cspConsole];
  } catch (err) {
    row.error = String(err.message ?? err).split("\n")[0];
  }
  row.foreign = foreign;
  if (consoleErrors.length) row.console = consoleErrors.slice(0, 3);
  report.push(row);
  console.log(JSON.stringify(row));
  await ctx.close();
}
// Pages that do not take files through #pick-files: they load with no foreign request
// and no CSP violation, and the tools that need no model do their work.
const voiceTerms = async (p, text) => {
  await p.selectOption("#cmb-voice", "piper:lb_LU-marylux-medium");
  if (!(await p.isVisible("#voice-terms")) || (await p.textContent("#voice-terms")) !== text) return "no terms under the Luxembourgish voice";
  await p.selectOption("#cmb-voice", "piper:fr_FR-siwis-medium");
  return (await p.isVisible("#voice-terms")) ? "terms under the French voice" : "";
};
/** The first worker of the converter gets this event instead of its first request: that file fails, the others go on. */
const brokenWorker = async (p, event) => {
  await p.addInitScript((event) => {
    let first = true;
    const { Worker } = globalThis;
    globalThis.Worker = class extends Worker {
      postMessage(...args) {
        if (!first) return super.postMessage(...args);
        first = false;
        this.dispatchEvent(new Event(event));
      }
    };
  }, event);
  await p.reload({ waitUntil: "networkidle" });
  await p.setInputFiles("#pick-files", ["photo-gps.jpg", "alpha.png", "scan.png", "jpeg-named.png"].map(FX));
  await p.click("#btn-convert");
  await p.waitForFunction(() => /converted/.test(document.querySelector("#summary").textContent), null, { timeout: 30_000 });
  const said = await p.textContent("#summary");
  return said.startsWith("3 converted, 1 failed") ? "" : said;
};
const transcribe = (p, file, language = "") => runTool(p, "media/transcribe/", [FX(file)], () => p.selectOption("#cmb-language", language));
/** Transcribes while one file of the engine cannot be downloaded, then again without reloading the page. */
const cutDownload = async (p, file) => {
  // Without the service worker, whose requests are out of reach here.
  await p.addInitScript(() => delete Navigator.prototype.serviceWorker);
  await p.route(file, (route) => route.abort("connectionreset"));
  const first = await transcribe(p, "speech-late.ogg");
  if (first.summary !== "1 failed. This tool could not be downloaded. Check your connection, then try again.") return `without the file: ${first.summary}`;
  await p.unroute(file);
  await p.click("#btn-run");
  await p.waitForSelector("#download:not([hidden])", { timeout: 60_000 });
  return "";
};
/** What the site has stored in this browser, "" for nothing. */
const stored = (p) =>
  p.evaluate(async () => {
    const found = [...(await caches.keys()), ...(await indexedDB.databases()).map((d) => d.name), ...Object.keys(localStorage)];
    if ((await navigator.serviceWorker.getRegistrations()).length) found.push("service worker");
    return found.join(", ");
  });
/** Waits for the whole offline copy: the pages of /tools and their files, stored after the first result. */
const offlineCopy = async (p) => {
  const missing = () =>
    p.evaluate(async () => {
      const shell = JSON.parse(/^const SHELL = (.*);$/m.exec(await (await fetch("/tools/sw.js")).text())[1]);
      const name = (await caches.keys()).find((key) => key.startsWith("tools-shell-"));
      const kept = name ? (await (await caches.open(name)).keys()).map((request) => new URL(request.url).pathname) : [];
      return shell.filter((path) => !kept.includes(path)).length;
    });
  // Not waitForFunction: it takes the promise of an async condition for a yes.
  for (const end = Date.now() + 60_000; await missing(); await p.waitForTimeout(300)) {
    if (Date.now() > end) throw new Error("the offline copy is not complete after a minute");
  }
};
/** In the page: whether dropped files wait in IndexedDB; and makes them older. */
const HANDED = `new Promise((resolve) => { const r = indexedDB.open("haineaux-tools", 1); r.onupgradeneeded = () => r.result.createObjectStore("handoff"); r.onsuccess = () => { const g = r.result.transaction("handoff").objectStore("handoff").get("files"); g.onsuccess = () => { r.result.close(); resolve(Boolean(g.result)); }; }; })`;
const AGE = `(minutes) => new Promise((resolve) => { const r = indexedDB.open("haineaux-tools", 1); r.onsuccess = () => { const s = r.result.transaction("handoff", "readwrite").objectStore("handoff"); const g = s.get("files"); g.onsuccess = () => { s.put({ ...g.result, at: Date.now() - minutes * 60000 }, "files").onsuccess = () => { r.result.close(); resolve(); }; }; }; })`;
/** Runs a tool on these files; the result (or null), the text of each row, the summary. */
async function runTool(p, path, files, setup) {
  await p.goto(`${BASE}/tools/${path}`, { waitUntil: "networkidle" });
  await p.setInputFiles("#pick-files", files);
  if (setup) await setup();
  await p.click("#btn-run");
  await p.waitForFunction(() => document.getElementById("btn-cancel").hidden && document.getElementById("summary").textContent, null, { timeout: 60_000 });
  return p.evaluate(async () => {
    const a = document.getElementById("download");
    return {
      bytes: a.hidden ? null : [...new Uint8Array(await (await fetch(a.href)).arrayBuffer())],
      rows: [...document.querySelectorAll("#table tbody tr")].map((tr) => tr.cells[2].textContent),
      summary: document.getElementById("summary").textContent.replaceAll("\u00A0", " "),
    };
  });
}
const TYPED = (...values) => async (p) => { for (const [id, value] of values) await p.fill(id, value); };
const RANGES = (text) => async (p) => { await p.check('input[name="mode"][value="ranges"]'); await p.fill("#txt-ranges", text); };
/**
 * 16 ways to go wrong: [page, files, what the person does first, the reason in English, in French,
 * the field that gets the focus]. With a field, no file is at fault: the reason is by the button
 * and no row is marked. Without, it is on the row of the last file, and only there.
 */
const WRONG = [
  ["pdf/unlock/", ["locked"], TYPED(["#txt-password", "no"]), "Wrong password.", "Mot de passe incorrect."],
  ["pdf/unlock/", ["locked"], null, "This PDF has a password: type it in the settings.", "Ce PDF a un mot de passe : indiquez-le dans les réglages."],
  ["pdf/protect/", ["one-page.pdf"], TYPED(["#txt-password", "a"], ["#txt-confirm", "b"]), "The two passwords are different.", "Les deux mots de passe sont différents.", "txt-confirm"],
  ["pdf/protect/", ["one-page.pdf"], null, "Type a password.", "Indiquez un mot de passe.", "txt-password"],
  ["pdf/split/", ["three-pages.pdf"], RANGES("99-120"), "Some of these pages are not in the PDF.", "Certaines de ces pages ne sont pas dans le PDF."],
  ["pdf/split/", ["three-pages.pdf"], RANGES(""), "Type pages like 1-3, 5, 8-.", "Indiquez les pages ainsi : 1-3, 5, 8-.", "txt-ranges"],
  ["pdf/split/", ["three-pages.pdf"], RANGES("abc"), "Type pages like 1-3, 5, 8-.", "Indiquez les pages ainsi : 1-3, 5, 8-.", "txt-ranges"],
  ["pdf/merge/", ["one-page.pdf"], null, "Add at least two PDFs.", "Ajoutez au moins deux PDF.", ""],
  ["pdf/merge/", ["one-page.pdf", "locked"], null, "This PDF has a password: unlock it first.", "Ce PDF a un mot de passe : déverrouillez-le d’abord."],
  ["pdf/organize/", ["locked"], (p) => p.waitForFunction(() => /password|mot de passe/.test(document.querySelector("#pages-note").textContent)), "This PDF has a password: unlock it first.", "Ce PDF a un mot de passe : déverrouillez-le d’abord."],
  ["pdf/to-word/", ["locked"], null, "This PDF has a password: type it in the settings.", "Ce PDF a un mot de passe : indiquez-le dans les réglages."],
  ["pdf/ocr/", ["locked"], null, "This PDF has a password: unlock it first.", "Ce PDF a un mot de passe : déverrouillez-le d’abord."],
  ["pdf/compress/", ["locked"], null, "This PDF has a password or restrictions: unlock it first.", "Ce PDF a un mot de passe ou des restrictions : déverrouillez-le d’abord."],
  ["media/trim/", ["clip.webm"], null, "Type a start or an end time.", "Indiquez un début ou une fin.", "time-start"],
  ["media/trim/", ["clip.webm"], TYPED(["#time-start", "2"], ["#time-end", "1"]), "The end must come after the start.", "La fin doit venir après le début.", "time-end"],
  ["media/trim/", ["clip.webm"], TYPED(["#time-start", "50"], ["#time-end", "60"]), "This file is 0:03 long.", "Ce fichier dure 0:03."],
];
const plain = (text) => text.replaceAll("\u00A0", " ").replaceAll("\u202F", " ").trim();
/** Each of them on the pages of this language ("" or "fr/"). */
const wrongTurns = (lang) => async (p) => {
  const both = TYPED(["#txt-password", "s3cret!"], ["#txt-confirm", "s3cret!"]);
  const { bytes } = await runTool(p, "pdf/protect/", [FX("one-page.pdf")], () => both(p));
  const locked = { name: "locked.pdf", mimeType: "application/pdf", buffer: Buffer.from(bytes) };
  const problems = [];
  for (const [path, files, first, en, fr, field] of WRONG) {
    const { rows, summary } = await runTool(p, lang + path, files.map((f) => (f === "locked" ? locked : FX(f))), first && (() => first(p)));
    const focused = await p.evaluate(() => document.activeElement.id);
    const reason = lang ? fr : en;
    const others = rows.slice(0, -1).join("");
    const wanted = field === undefined ? [reason, "", lang ? "1 en échec." : "1 failed."] : ["", "", reason];
    const got = [plain(rows.at(-1)), others, plain(summary)];
    if (got.join("|") !== wanted.join("|") || (field && focused !== field)) problems.push(`${path} ${got.join("|")} (${focused}), expected ${wanted.join("|")}`);
  }
  return problems.join(" ; ");
};
/** Presses the button until the end of the run; the first row and the summary. */
const press = async (p, button) => {
  await p.click(button);
  await p.waitForFunction(() => document.getElementById("btn-cancel").hidden && document.getElementById("summary").textContent, null, { timeout: 60_000 });
  return plain(await p.evaluate(() => `${document.querySelector("#table tbody tr").cells[2].textContent}|${document.getElementById("summary").textContent}`));
};
const OFFLINE = "Cet outil n’est pas encore sur cet appareil. Connectez-vous une fois à internet : il marchera ensuite hors ligne.";

const PAGE_CASES = [
  ["transcribe mute video", "media/transcribe/", async (p) => {
    const { rows } = await transcribe(p, "mute.webm");
    return rows[0] === "This file has no audio track that can be read." ? "" : rows[0];
    }],
  ["errors en", "pdf/", wrongTurns("")],
  ["errors fr", "fr/pdf/", wrongTurns("fr/")],
  // The site is on the device, not the engine of this tool; then the connection comes back.
  ["errors offline tool", "fr/pdf/merge/", async (p) => {
    await runTool(p, "fr/pdf/merge/", [FX("three-pages.pdf"), FX("one-page.pdf")]);
    await offlineCopy(p);
    await p.context().setOffline(true);
    const { rows, summary } = await runTool(p, "fr/pdf/compress/", [FX("three-pages.pdf")]);
    if (plain(rows[0]) !== OFFLINE || plain(summary) !== `1 en échec. ${OFFLINE}`) return `offline: ${rows} ${summary}`;
    await p.context().setOffline(false);
    const again = await press(p, "#btn-run");
    return /1 sur 1 terminé/.test(again) ? "" : `online again: ${again}`;
  }],
  // The connection is cut while the engine comes, then the server is down, then it asks to wait, then all is well.
  ["errors download converter", "fr/converters/jpg-to-tiff/", async (p) => {
    const failed = "Cet outil n’a pas pu être téléchargé. Vérifiez la connexion, puis réessayez.";
    const wait = "Trop de téléchargements en peu de temps. Attendez une minute, puis réessayez.";
    const refuse = (status) => (r) => r.fulfill({ status, contentType: "text/html", body: "<!doctype html>" });
    await p.setInputFiles("#pick-files", FX("photo-gps.jpg"));
    for (const [answer, reason] of [[(r) => r.abort(), failed], [refuse(503), failed], [refuse(429), wait]]) {
      await p.context().route(/magick.*\.wasm/, answer);
      const said = await press(p, "#btn-convert");
      if (said !== `${reason}|1 en échec. ${reason}`) return said;
      await p.context().unroute(/magick.*\.wasm/, answer);
    }
    const again = await press(p, "#btn-convert");
    return again === "Terminé|1 converti." ? "" : `again: ${again}`;
  }],
  ["pdf passwords", "pdf/protect/", async (p) => {
    const type = (password, ...ids) => async () => { for (const id of ids) await p.fill(id, password); };
    const twice = type("s3cret!", "#txt-password", "#txt-confirm");
    const first = await runTool(p, "pdf/protect/", [FX("one-page.pdf")], twice);
    const locked = { name: "locked.pdf", mimeType: "application/pdf", buffer: Buffer.from(first.bytes) };
    const again = await runTool(p, "pdf/protect/", [locked], twice);
    if (!/already has a password.*Unlock a PDF/.test(again.rows[0])) return `protected twice: ${again.rows}`;
    // Only the row of the PDF at fault is marked.
    const merge = await runTool(p, "pdf/merge/", [FX("three-pages.pdf"), locked, FX("one-page.pdf")]);
    if (merge.rows.join("|") !== "|This PDF has a password: unlock it first.|" || merge.summary !== "1 failed.") return `merge: ${merge.rows.join("|")} ${merge.summary}`;
    const unlock = (file, password) => runTool(p, "pdf/unlock/", [file], type(password, "#txt-password"));
    for (const [file, password, expected] of [[locked, "", "type it in the settings"], [locked, "no", "Wrong password."], [locked, "s3cret!", "Unlocked"], [FX("one-page.pdf"), "", "was not protected"]]) {
      const { rows, bytes } = await unlock(file, password);
      if (!rows[0].includes(expected)) return `unlock ${file.name} "${password}": ${rows}`;
      if ((bytes === null) !== /Wrong|type it/.test(rows[0])) return `unlock ${file.name} "${password}": result`;
    }
    return "";
  }],
  ["pdf merge says what is lost", "pdf/merge/", async (p) => {
    const { summary, bytes } = await runTool(p, "fr/pdf/merge/", [FX("three-pages.pdf"), FX("secret-page.pdf")]);
    if (!bytes) return "no output";
    return summary === "Terminé. Non conservés : les signets des autres PDF et les balises d’accessibilité." ? "" : `summary: ${summary}`;
  }],
  ["pdf split plural fr", "fr/pdf/split/", async (p) => {
    const one = await runTool(p, "fr/pdf/split/", [FX("one-page.pdf")]);
    const three = await runTool(p, "fr/pdf/split/", [FX("three-pages.pdf")]);
    const rows = [...one.rows, ...three.rows].join(" / ");
    return rows === "1 fichier, un par page / 3 fichiers, un par page" ? "" : rows;
  }],
  ["from-images damaged", "pdf/from-images/", async (p) => {
    const { rows, bytes } = await runTool(p, "pdf/from-images/", [FX("photo-gps.jpg"), FX("corrupt.jpg"), FX("scan-3-pages.tiff")]);
    return !bytes && !rows[0] && rows[1] && !rows[2] ? "" : rows.join("|");
  }],
  // LibreOffice used to try to open them without an end.
  ["from-office damaged", "fr/pdf/from-office/", async (p) => {
    const { rows, summary } = await runTool(p, "fr/pdf/from-office/", [FX("cut.docx"), FX("letter.docx"), FX("damaged.docx")]);
    const damaged = "Ce fichier est abîmé. Copiez-le ou téléchargez-le à nouveau, puis réessayez.";
    return rows[0] === damaged && rows[1].startsWith("PDF") && rows[2] === damaged ? "" : `${rows.join("|")} ${summary}`;
  }],
  // A .csv made it wait forever for an answer, and a few files in a row left it without a thread.
  ["from-office in a row", "pdf/from-office/", async (p) => {
    const text = (name, content) => ({ name, mimeType: "text/plain", buffer: Buffer.from(content) });
    const table = Array.from({ length: 3000 }, (_, i) => `${i};${i * 7};line ${i}`).join("\n");
    const files = [1, 2, 3].flatMap((n) => [text(`table ${n}.csv`, table), text(`page ${n}.html`, `<h1>Page ${n}</h1>`), text(`notes ${n}.txt`, `Notes ${n}`)]);
    const { summary } = await runTool(p, "pdf/from-office/", files);
    return summary === "9 of 9 done." ? "" : summary;
  }],
  ["from-office download, then Cancel", "pdf/from-office/", async (p) => {
    await p.addInitScript(() => delete Navigator.prototype.serviceWorker); // its requests are out of reach here
    const letter = [FX("letter.docx")];
    await p.context().route(/soffice\.data/, (r) => r.fulfill({ status: 503, contentType: "text/html", body: "<!doctype html>" }));
    const { rows } = await runTool(p, "pdf/from-office/", letter);
    if (rows[0] !== "This tool could not be downloaded. Check your connection, then try again.") return `download: ${rows}`;
    await p.context().unroute(/soffice\.data/);
    await p.click("#btn-run");
    await p.waitForFunction(() => /Starting/.test(document.querySelector("#summary").textContent), null, { timeout: 60_000 });
    await p.click("#btn-cancel");
    await p.waitForSelector("#btn-cancel", { state: "hidden" });
    if (!(await p.locator("#download").isHidden())) return "a result after Cancel";
    const again = await press(p, "#btn-run");
    return /1 of 1 done/.test(again) ? "" : `after Cancel: ${again}`;
  }],
  ["ocr tiff", "pdf/ocr/", async (p) => {
    let magick = 0;
    p.on("request", (r) => (magick += /magick.*\.wasm/.test(r.url())));
    await runTool(p, "pdf/ocr/", [FX("scan.png")]);
    if (magick) return "ImageMagick loaded for a PNG";
    const pdf = await runTool(p, "pdf/ocr/", [FX("scan-3-pages.tiff")]);
    if (!pdf.bytes || !/^3 pages, 9 words found/.test(pdf.rows[0])) return `pdf: ${pdf.rows}`;
    const text = await runTool(p, "pdf/ocr/", [FX("scan-3-pages.tiff")], () => p.selectOption("#cmb-output", "txt"));
    const read = Buffer.from(text.bytes ?? []).toString();
    return /First sheet.*\f.*Second sheet.*\f.*Third sheet/s.test(read) ? "" : `text: ${read}`;
  }],
  ["access hub", "accessibility/", async (p) => ((await p.locator("#group-tools li").count()) >= 5 ? "" : "tools missing")],
  ["access hub fr", "fr/accessibility/", async (p) => ((await p.locator("#group-tools li").count()) >= 5 ? "" : "tools missing")],
  ["read aloud", "accessibility/read-aloud/", async (p) => ((await p.locator("#cmb-voice option").count()) >= 4 ? "" : "no voices")],
  ["alt text", "accessibility/alt-text/", null],
  ["color vision", "accessibility/color-vision/", async (p) => {
    await p.setInputFiles("#pick-file", FX("photo-gps.jpg"));
    await p.waitForFunction(() => document.querySelectorAll("canvas").length >= 5);
    await p.fill("#txt-fg", "#777777");
    await p.fill("#txt-bg", "#ffffff");
    const ratio = await p.textContent("#ratio");
    return /4[.,]4/.test(ratio ?? "") ? "" : `ratio ${ratio}`;
  }],
  ["clean text", "text/clean/", async (p) => {
    await p.fill("#txt", "He\u200Bllo\u00A0w\u043Erld \u{1F468}\u200D\u{1F469}\u200D\u{1F467}\u{E0041}");
    await p.waitForFunction(() => !document.getElementById("result").hidden);
    const out = await p.inputValue("#out");
    if (out !== "Hello world \u{1F468}\u200D\u{1F469}\u200D\u{1F467}") return `clean text: ${JSON.stringify(out)}`;
    if ((await p.locator("#found-list li").count()) < 4) return "found list";
    await p.click("#where summary");
    if ((await p.locator("#marked .chip").count()) !== 5) return "marks";
    return "";
  }],
  ["clean text fr", "fr/text/clean/", async (p) => {
    await p.fill("#txt", "Bonjour\u00A0! \u201COui\u201D");
    await p.check("#chk-keep-nbsp");
    await p.check("#chk-typography");
    const out = await p.inputValue("#out");
    return out === 'Bonjour\u00A0! "Oui"' ? "" : `clean text: ${JSON.stringify(out)}`;
  }],
  ["ai check", "text/ai-check/", async (p) => {
    // The online detectors: a warning first, the link only on the second tap.
    await p.click("#btn-pangram");
    if (await p.isHidden("#warn")) return "no warning";
    if ((await p.getAttribute("#btn-go", "href")) !== "https://www.pangram.com/") return "pangram link";
    await p.click("#btn-cancel");
    if (!(await p.isHidden("#warn"))) return "warning stays";
    await p.click("#btn-gptzero");
    return (await p.getAttribute("#btn-go", "href")) === "https://gptzero.me/" ? "" : "gptzero link";
  }],
  ["ai check fr", "fr/text/ai-check/", async (p) => (/^Écrit par une IA\s?\?$/u.test((await p.textContent("h1")) ?? "") ? "" : "title")],
  ["public domain", "images/public-domain/", async (p) => {
    // Links only: every archive opens in a new tab, without telling it where it came from.
    const links = await p.$$eval(".pd-list a", (as) => as.map((a) => [a.getAttribute("href"), a.target, a.rel]));
    if (links.length < 20) return `links: ${links.length}`;
    const bad = links.find(([href, target, rel]) => !href?.startsWith("https://") || target !== "_blank" || !rel.includes("noreferrer"));
    if (bad) return `link: ${bad.join(" ")}`;
    return (await p.textContent(".pd-list a")) === "Arkivism" ? "" : "Arkivism first";
  }],
  ["public domain fr", "fr/images/public-domain/", async (p) => ((await p.textContent("h1")) === "Trouver des images du domaine public" ? "" : "title")],
  ["read aloud terms", "accessibility/read-aloud/", (p) => voiceTerms(p, "For non-commercial use only.")],
  ["read aloud terms fr", "fr/accessibility/read-aloud/", (p) => voiceTerms(p, "Usage non commercial uniquement.")],
  ["dead worker", "converters/jpg-to-webp/", (p) => brokenWorker(p, "error")],
  ["unreadable answer", "converters/jpg-to-webp/", (p) => brokenWorker(p, "messageerror")],
  // Cancel ends what is running, and the same files can be converted again.
  ["cancel", "converters/webm-to-mp3/", async (p) => {
    const over = () => p.waitForFunction(() => /converted|cancelled/.test(document.querySelector("#summary").textContent), null, { timeout: 60_000 });
    await p.setInputFiles("#pick-files", FX("clip.webm"));
    await p.click("#btn-convert");
    await p.click("#btn-cancel");
    await over();
    if ((await p.textContent("#summary")) !== "1 cancelled.") return await p.textContent("#summary");
    await p.click("#btn-convert");
    await over();
    return (await p.textContent("#summary")).startsWith("1 converted") ? "" : await p.textContent("#summary");
  }],
  // Looking around stores nothing in the browser.
  ["visit stores nothing", "", async (p) => {
    for (const path of ["", "pdf/merge/", "converters/jpg-to-png/", "accessibility/read-aloud/", "accessibility/easy-read/", "accessibility/color-vision/", "accessibility/alt-text/", "text/clean/", "text/ai-check/", "images/public-domain/", "music/songbook/", "music/sheet-music/", "licenses/"]) {
      await p.goto(`${BASE}/tools/${path}`, { waitUntil: "networkidle" });
      const kept = await stored(p);
      if (kept) return `/tools/${path}: ${kept}`;
    }
    return "";
  }],
  // The first use of a tool installs the offline copy, with the engine of that first use.
  ["offline after first use", "images/compress/", async (p) => {
    const compress = async () => {
      await p.setInputFiles("#pick-files", FX("photo-gps.jpg"));
      await p.click("#btn-run");
      await p.waitForSelector("#download:not([hidden])", { timeout: 60_000 });
    };
    await compress();
    await offlineCopy(p);
    await p.context().setOffline(true);
    await p.reload();
    await compress();
    await p.goto(`${BASE}/tools/`);
    return (await p.textContent("#recent-list")) === "Compress an image" ? "" : `recent: ${await p.textContent("#recent-list")}`;
  }],
  // The first engine does not share the connection with the hundreds of files of the offline copy.
  ["first use: the engine goes first", "converters/jpg-to-tiff/", async (p) => {
    const asked = [];
    p.context().on("request", (r) => r.serviceWorker() && asked.push({ at: Date.now(), path: new URL(r.url()).pathname }));
    let from, to;
    await p.context().route(/magick.*\.wasm/, async (route) => {
      from ??= Date.now();
      await new Promise((resolve) => setTimeout(resolve, 2000));
      to ??= Date.now();
      await route.continue();
    });
    await p.setInputFiles("#pick-files", FX("photo-gps.jpg"));
    await p.click("#btn-convert");
    await p.waitForSelector("#download:not([hidden])", { timeout: 60_000 });
    if (!from) return "the engine was not asked for";
    const during = asked.filter(({ at, path }) => at > from + 500 && at < to && !/magick/.test(path));
    if (during.length) return `${during.length} files asked for while the engine came`;
    await offlineCopy(p);
    const paths = asked.map(({ path }) => path).filter((path) => path !== "/tools/sw.js");
    const twice = paths.filter((path, i) => paths.indexOf(path) !== i);
    return twice.length ? `asked for twice: ${twice.length} files, ${twice.slice(0, 3)}` : "";
  }],
  ["recently used", "accessibility/alt-text/", async (p) => {
    // Names stored by older versions lead nowhere and are dropped.
    await p.evaluate(() => localStorage.setItem("haineaux-tools-recent", JSON.stringify(["alt-text", "/tools/pdf/merge/"])));
    await p.goto(`${BASE}/tools/fr/accessibility/easy-read/`);
    await p.fill("#txt", "Bonjour.");
    await p.waitForSelector("#page:not([hidden])");
    await p.goto(`${BASE}/tools/accessibility/color-vision/`);
    await p.fill("#txt-fg", "#777777");
    await p.goto(`${BASE}/tools/fr/`);
    const list = await p.$$eval("#recent-list a", (as) => as.map((a) => a.getAttribute("href")).join(" "));
    if (list !== "/tools/fr/accessibility/color-vision/ /tools/fr/accessibility/easy-read/ /tools/fr/pdf/merge/") return `list: ${list}`;
    if ((await p.textContent("#recent-clear")) !== "Effacer") return "no Effacer button";
    await p.click("#recent-clear");
    if (await p.isVisible("#recent")) return "list still shown";
    return (await p.evaluate(() => localStorage.getItem("haineaux-tools-recent"))) === null ? "" : "key still there";
  }],
  // Keys and voices have French names on the French pages.
  ["french keys and voices", "fr/music/improvisation/", async (p) => {
    // C major scale: note on, a quarter later note off, eight times.
    const notes = [60, 62, 64, 65, 67, 69, 71, 72].flatMap((n) => [0, 0x90, n, 80, 96, 0x80, n, 0]);
    const track = [...notes, 0, 0xff, 0x2f, 0];
    const midi = Buffer.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 96, 0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, track.length, ...track]);
    await p.setInputFiles("#pick-file", { name: "gamme.mid", mimeType: "audio/midi", buffer: midi });
    await p.locator("#totals", { hasText: "do majeur" }).waitFor({ timeout: 10_000 });
    await p.goto(`${BASE}/tools/fr/music/score-viewer/`);
    await p.setInputFiles("#pick-file", { name: "air.abc", mimeType: "", buffer: Buffer.from("X:1\nT:Air\nM:4/4\nL:1/4\nK:Eb\nEGBe|e4|") });
    await p.locator("#key", { hasText: "mi bémol majeur" }).waitFor({ timeout: 60_000 });
    await p.goto(`${BASE}/tools/fr/accessibility/read-aloud/`);
    const voice = await p.locator("#cmb-voice option").first().textContent();
    return /^Français\s:\sSiwis$/u.test(voice) ? "" : `voice: ${voice}`;
  }],
  // Every kind of file finds its tools on the hub, also those the converter does not read,
  // and the page chosen opens the file.
  ["hub: a dropped file finds its tools", "fr/", async (p) => {
    const SONG = "X:1\nT:Au clair de la lune\nK:G\nGGGA|B2A2|";
    const offered = async (name, content) => {
      await p.goto(`${BASE}/tools/fr/`);
      await p.setInputFiles("#hub-files", typeof content === "string" ? { name, mimeType: "", buffer: Buffer.from(content) } : content);
      await p.waitForFunction((n) => document.querySelector("#actions h2")?.textContent.includes(n), name);
      return p.$$eval("#actions .action-list > li > a", (as) => as.map((a) => new URL(a.href).pathname.replace("/tools/fr/", "")));
    };
    for (const [name, content, wanted] of [
      ["animated.avif", FX("animated.avif"), ["images/compress/", "images/remove-background/", "pdf/from-images/", "accessibility/alt-text/"]],
      ["pages.tiff", FX("pages.tiff"), ["pdf/ocr/", "pdf/from-images/"]],
      ["valse.musicxml", "<?xml version='1.0'?><score-partwise/>", ["music/score-viewer/"]],
      ["piano.mid", "MThd", ["music/improvisation/"]],
      ["chant.abc", SONG, ["music/score-viewer/", "music/songbook/"]],
      ["film.srt", "1\n00:00:01,000 --> 00:00:02,000\nBonjour", ["text/clean/"]],
    ]) {
      const found = await offered(name, content);
      const missing = wanted.filter((w) => !found.includes(w));
      if (missing.length) return `${name}: no ${missing}, only ${found}`;
    }
    await offered("film.srt", "Bon\u200bjour");
    await p.click('#actions a[href$="/text/clean/"]');
    await p.waitForFunction(() => document.getElementById("txt")?.value.startsWith("Bon"), null, { timeout: 10_000 });
    await offered("chant.abc", SONG);
    await p.click('#actions a[href$="/songbook/"]');
    await p.locator("#song-list button", { hasText: "Au clair de la lune" }).waitFor({ timeout: 10_000 });
    await offered("inconnu.zip", "PK");
    return (await p.textContent("#actions")).includes("Aucun outil") ? "" : "a ZIP finds a tool";
  }],
  // Files dropped on the hub that no page took: erased by any page after 5 minutes.
  ["dropped files erased", "", async (p) => {
    const left = async (minutes, page) => {
      await p.goto(`${BASE}/tools/`);
      await p.setInputFiles("#hub-files", FX("one-page.pdf"));
      await p.route("**/tools/pdf/merge/", (route) => route.fulfill({ status: 204 })); // stays on the hub
      await p.click('#actions a[href="/tools/pdf/merge/"]');
      await p.waitForFunction(HANDED);
      await p.evaluate(`(${AGE})(${minutes})`);
      await p.goto(`${BASE}/tools/${page}`, { waitUntil: "networkidle" });
      return p.evaluate(HANDED);
    };
    if (!(await left(4, "licenses/"))) return "erased too early";
    for (const page of ["licenses/", "fr/pdf/split/", "text/ai-check/", "converters/"]) if (await left(6, page)) return `still there after /tools/${page}`;
    return "";
  }],
  ["easy read", "accessibility/easy-read/", async (p) => {
    await p.fill("#txt", "La maison est petite.");
    await p.check("#chk-syllables");
    await p.waitForFunction(() => document.querySelectorAll("#page-text .syl-a, #page-text .syl-b").length > 4, null, { timeout: 5000 });
    return "";
  }],
];
/** Transcription, with the real models. The recording starts with 12 s of silence, then someone speaks German. */
const TRANSCRIBE_CASES = [
  ["transcribe", "media/transcribe/", async (p) => {
    const { bytes, rows } = await transcribe(p, "speech-late.ogg");
    const text = Buffer.from(bytes ?? []).toString();
    if (!/^1\n00:00:1[12],\d+ --> .*\nGuten Tag/.test(text) || !/Dieses Werkzeug schreibt[^]*Dezember/.test(text)) return `text: ${text}`;
    return /^<1 min, \d+ words\. Language found: German\.$/.test(rows[0]) ? "" : rows[0];
  }],
  ["transcribe luxembourgish", "media/transcribe/", async (p) => {
    const asked = [];
    p.context().on("request", (r) => asked.push(r.url()));
    const { bytes, rows } = await transcribe(p, "speech-late.ogg", "lb");
    if ((await p.textContent("#cmb-model")) !== "For Luxembourgish" || (await p.isEnabled("#cmb-model"))) return "list of models";
    if (!asked.some((url) => url.includes(WHISPER.lb.repo)) || asked.some((url) => url.includes(WHISPER.base.repo))) return "wrong model";
    if (!/Dezember/.test(Buffer.from(bytes ?? []).toString())) return `text: ${Buffer.from(bytes ?? [])}`;
    if (/found/.test(rows[0])) return rows[0];
    // The choice made for the other languages comes back.
    await p.selectOption("#cmb-language", "fr");
    await p.selectOption("#cmb-model", "small");
    await p.selectOption("#cmb-language", "lb");
    await p.selectOption("#cmb-language", "de");
    return (await p.inputValue("#cmb-model")) === "small" ? "" : "model not brought back";
  }],
  ["transcribe nobody", "media/transcribe/", async (p) => {
    const { rows } = await transcribe(p, "quiet.wav");
    return rows[0] === "No speech was recognized in this file." ? "" : rows[0];
  }],
  ["transcribe cut model", "media/transcribe/", (p) => cutDownload(p, "**/decoder_model_merged_quantized.onnx")],
  ["transcribe cut runtime", "media/transcribe/", (p) => cutDownload(p, "**/ort-wasm-simd-threaded.wasm")],
];
const model = `${BASE}/tools/engines/models/${WHISPER.lb.repo}/${WHISPER.lb.revision}/config.json`;
if ((await fetch(model, { method: "HEAD" })).ok) PAGE_CASES.push(...TRANSCRIBE_CASES);
else console.log("The server has no Whisper model: transcription left out.");
for (const [name, path, check] of PAGE_CASES) {
  if (filter && !name.includes(filter)) continue;
  const ctx = await browser.newContext({ ...SCREEN });
  const page = await ctx.newPage();
  const foreign = [];
  const cspConsole = [];
  page.on("request", (req) => {
    const u = new URL(req.url());
    if (["http:", "https:"].includes(u.protocol) && u.origin !== new URL(BASE).origin) foreign.push(req.url());
  });
  page.on("console", (m) => /Content Security Policy/i.test(m.text()) && cspConsole.push(m.text().slice(0, 200)));
  await page.addInitScript(() => {
    globalThis.__csp = [];
    addEventListener("securitypolicyviolation", (e) => globalThis.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  const row = { name, path };
  try {
    await page.goto(`${BASE}/tools/${path}`, { waitUntil: "networkidle" });
    if (check) row.check = (await check(page)) || "ok";
    row.csp = [...(await page.evaluate(() => globalThis.__csp)), ...cspConsole];
  } catch (err) {
    row.error = String(err.message ?? err).split("\n")[0];
  }
  row.foreign = foreign;
  report.push(row);
  console.log(JSON.stringify(row));
  await ctx.close();
}
await browser.close();
const out = process.env.OUT;
if (out) writeFileSync(out, JSON.stringify(report, null, 1));
const bad = report.filter((r) => r.error || (r.check && r.check !== "ok") || r.foreign.length || r.csp?.length);
console.log(`\n${report.length} cases, ${bad.length} with problems`);
process.exitCode = bad.length ? 1 : 0;
