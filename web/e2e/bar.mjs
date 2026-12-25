// The bar of the pages that work on files (src/toolkit/bar.ts): the action, its progress and
// its result stay at hand, on a phone without scrolling, and nothing is offered in vain.
// Run by run.mjs, which also looks at the bar in each of its own cases.
import { unzipSync } from "fflate";
import { VOICES, voiceFile } from "../shared/piper.mjs";
import { BASE, downloaded, FX, hidden, inView, over, plain, press, unfold } from "./steps.mjs";

const isPhone = (p) => p.viewportSize().width <= 880;
const open = (p, path) => p.goto(`${BASE}/tools/${path}`, { waitUntil: "networkidle" });
const focused = (p) => p.evaluate(() => document.activeElement.id);
const added = (p, count = 1) => p.locator("#table tbody tr").nth(count - 1).waitFor();

/** The 20 tools and the converter, with a file that each one takes. */
const TOOLS = {
  "converters/": "photo-gps.jpg", "images/compress/": "photo-gps.jpg", "images/to-svg/": "alpha.png", "images/optimize-svg/": "logo.svg",
  "images/remove-metadata/": "photo-gps.jpg", "images/remove-background/": "alpha.png", "pdf/merge/": "one-page.pdf", "pdf/split/": "three-pages.pdf",
  "pdf/organize/": "three-pages.pdf", "pdf/from-images/": "alpha.png", "pdf/protect/": "one-page.pdf", "pdf/unlock/": "one-page.pdf",
  "pdf/compress/": "three-pages.pdf", "pdf/ocr/": "scan.png", "pdf/to-word/": "three-pages.pdf", "pdf/from-office/": "letter.docx",
  "pdf/from-markdown/": "notes.md", "media/to-gif/": "clip.webm", "media/trim/": "clip.webm", "media/normalize/": "quiet.wav", "media/transcribe/": "quiet.wav",
}; // prettier-ignore

/** A photo larger than the smallest Resolution, with something in it for every encoder, and who took it. */
async function photo(p) {
  const base64 = await p.evaluate(async () => {
    const canvas = new OffscreenCanvas(1200, 800);
    const context = canvas.getContext("2d");
    const pixels = context.createImageData(1200, 800);
    for (let i = 0, seed = 1; i < pixels.data.length; i += 4) {
      seed = (seed * 16807) % 2147483647;
      const x = (i / 4) % 1200;
      pixels.data.set([x / 5, 128 + 100 * Math.sin(x / 40), (seed % 24) + i / 20000, 255], i);
    }
    context.putImageData(pixels, 0, 0);
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.95 });
    return new Promise((resolve) => Object.assign(new FileReader(), { onload: (e) => resolve(e.target.result.split(",")[1]) }).readAsDataURL(blob));
  });
  const jpeg = Buffer.from(base64, "base64");
  const xmp = Buffer.from(`http://ns.adobe.com/xap/1.0/\0<x:xmpmeta xmlns:x="adobe:ns:meta/"><!--${"Somebody ".repeat(40)}--></x:xmpmeta>`);
  const buffer = Buffer.concat([jpeg.subarray(0, 2), Buffer.from([0xff, 0xe1, (xmp.length + 2) >> 8, (xmp.length + 2) & 255]), xmp, jpeg.subarray(2)]);
  return { name: "photo.jpg", mimeType: "image/jpeg", buffer };
}

/** The scale of C, half a second each note: a recording to turn into a score. */
function scale() {
  const rate = 22050;
  const notes = [60, 62, 64, 65, 67, 69, 71, 72];
  const samples = new Int16Array(notes.length * rate * 0.5);
  for (const i of samples.keys()) {
    const t = i / rate;
    const f = 440 * 2 ** ((notes[Math.floor(t / 0.5)] - 69) / 12);
    samples[i] = 12000 * Math.exp(-4 * (t % 0.5)) * (Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(4 * Math.PI * f * t));
  }
  const head = Buffer.alloc(44);
  head.write("RIFF", 0), head.writeUInt32LE(36 + samples.byteLength, 4), head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16), head.writeUInt16LE(1, 20), head.writeUInt16LE(1, 22), head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * 2, 28), head.writeUInt16LE(2, 32), head.writeUInt16LE(16, 34), head.write("data", 36), head.writeUInt32LE(samples.byteLength, 40);
  return { name: "scale.wav", mimeType: "audio/wav", buffer: Buffer.concat([head, Buffer.from(samples.buffer)]) };
}

/** A choice far from the default, for each setting of the converter. */
const FAR = { "#cmb-quality": "small", "#cmb-resolution": "480p", "#cmb-compression": "maximum", "#cmb-dpi": "72", "#chk-meta": true };

export const BAR_CASES = [
  // French has the longest words.
  ["bar: the action of every tool is in view", "fr/", async (p) => {
    const problems = [];
    for (const [path, file] of Object.entries(TOOLS)) {
      await open(p, `fr/${path}`);
      if (isPhone(p) && (await p.isVisible("#btn-run"))) problems.push(`${path}: an action without a file`);
      const choose = await inView(p, "btn-files");
      await p.setInputFiles("#pick-files", FX(file));
      await added(p);
      const wide = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      problems.push(...[choose, await inView(p, "btn-run"), wide ? "wider than the screen" : ""].filter(Boolean).map((problem) => `${path}: ${problem}`));
    }
    return problems.join(" ; ");
  }],
  ["bar: the action without a file says what is missing", "images/compress/", async (p) => {
    if (isPhone(p)) return ""; // not there: see above
    for (const [path, said] of [["images/compress/", "Add a file first."], ["converters/", "Add a file first."], ["music/audio-to-score/", "Add a file first."], ["accessibility/read-aloud/", "Type or paste a text first."]]) {
      await open(p, path);
      await p.click("#btn-run");
      if ((await p.textContent("#summary")) !== said) return `${path}: ${await p.textContent("#summary")}`;
    }
    return "";
  }],
  ["bar: Enter goes to the next field, then starts", "pdf/protect/", async (p) => {
    await p.setInputFiles("#pick-files", FX("one-page.pdf"));
    await added(p);
    await p.fill("#txt-password", "s3cret!");
    await p.press("#txt-password", "Enter");
    if ((await focused(p)) !== "txt-confirm") return `after the first field: ${await focused(p)}`;
    await p.fill("#txt-confirm", "s3cret!");
    await p.press("#txt-confirm", "Enter");
    await over(p);
    const result = await downloaded(p);
    return result?.bytes.includes("/Encrypt") ? (await hidden(p)).join(", ") : "not encrypted";
  }],
  ["bar: a wrong setting opens and gets the focus", "pdf/ocr/", async (p) => {
    await p.setInputFiles("#pick-files", FX("scan.png"));
    await unfold(p);
    const boxes = p.locator("#settings input[type=checkbox]");
    for (const box of await boxes.all()) await box.uncheck();
    if (isPhone(p)) await p.click("#btn-settings");
    const said = await press(p);
    if (said !== "|Tick at least one language.") return said;
    return (await boxes.first().isVisible()) && (await boxes.first().evaluate((box) => box === document.activeElement)) ? "" : "not shown";
  }],
  ["bar: a second tap by mistake does not cancel", "converters/webm-to-mp3/", async (p) => {
    await p.setInputFiles("#pick-files", FX("clip.webm"));
    await added(p);
    await p.dblclick("#btn-run");
    await over(p);
    const said = await p.textContent("#summary");
    return said === "1 converted." ? "" : said;
  }],
  ["bar: another setting offers the action again", "images/compress/", async (p) => {
    await p.setInputFiles("#pick-files", await photo(p));
    await press(p);
    const first = await downloaded(p);
    if (isPhone(p) && (await p.isVisible("#btn-run"))) return "the action again, though nothing changed";
    await unfold(p);
    await p.selectOption("#cmb-level", "small");
    const problems = [await inView(p, "btn-run"), await inView(p, "download")].filter(Boolean);
    if (problems.length) return problems.join(", ");
    await press(p);
    const second = await downloaded(p);
    return second.bytes.length < first.bytes.length ? "" : `${first.bytes.length} B, then ${second.bytes.length} B`;
  }],
  ["bar: never over what has the focus", "images/compress/", async (p) => {
    if (!isPhone(p)) return "";
    await p.setInputFiles("#pick-files", Array.from({ length: 9 }, (_, i) => ({ ...FX("photo-gps.jpg"), name: `photo ${i}.jpg` })));
    await added(p, 9);
    await unfold(p);
    await p.focus("#btn-files");
    let seen = 0;
    for (let i = 0; i < 40; i++) {
      await p.keyboard.press("Tab");
      const under = await p.evaluate(() => {
        const element = document.activeElement;
        const bar = document.getElementById("bar");
        if (bar.contains(element) || element === document.body) return "";
        const { bottom } = element.getBoundingClientRect();
        return bottom <= bar.getBoundingClientRect().top ? null : element.id || element.textContent;
      });
      if (under) return `${under} is under the bar`;
      seen += under === null;
    }
    return seen > 15 ? "" : `only ${seen} elements had the focus`;
  }],
  ["bar: away while the keyboard is open", "pdf/unlock/", async (p) => {
    if (!isPhone(p)) return "";
    await p.setInputFiles("#pick-files", FX("one-page.pdf"));
    await added(p);
    const keyboard = (height) => p.evaluate((height) => {
      Object.defineProperty(visualViewport, "height", { value: height, configurable: true });
      visualViewport.dispatchEvent(new Event("resize"));
      return getComputedStyle(document.getElementById("bar")).visibility;
    }, height);
    await p.focus("#txt-password");
    const screen = p.viewportSize().height;
    if ((await keyboard(screen / 2)) !== "hidden") return "the bar is over the field";
    if ((await keyboard(screen)) !== "visible") return "the bar did not come back";
    await p.locator("#txt-password").blur();
    return (await keyboard(screen / 2)) === "visible" ? "" : "no bar, though nobody types";
  }],
  ["bar: shares the result on a phone", "images/compress/", async (p) => {
    if (!isPhone(p)) return "";
    await p.addInitScript(() => {
      navigator.canShare = () => true;
      navigator.share = async ({ files }) => void (globalThis.shared = files.map((f) => `${f.name} ${f.type} ${f.size}`));
    });
    await p.reload({ waitUntil: "networkidle" });
    await p.setInputFiles("#pick-files", await photo(p));
    await press(p);
    const share = p.locator("#download + button");
    await share.waitFor();
    if (await inView(p, "download")) return inView(p, "download");
    await share.tap();
    const { bytes } = await downloaded(p);
    const shared = await p.evaluate(() => globalThis.shared?.join());
    return shared === `photo.jpg image/jpeg ${bytes.length}` ? "" : `shared: ${shared}`;
  }],
  ["compress: before and after of each photo", "images/compress/", async (p) => {
    await p.setInputFiles("#pick-files", [await photo(p), FX("alpha.png")]);
    await press(p);
    const pressed = () => p.$$eval("#table .show", (buttons) => buttons.map((b) => b.getAttribute("aria-pressed")).join());
    const caption = () => p.textContent("#compare");
    if ((await pressed()) !== "true,false") return `first: ${await pressed()}`;
    const first = await caption();
    await p.click("#table tbody tr:nth-child(2) td.status");
    if ((await pressed()) !== "false,true") return `second: ${await pressed()}`;
    return (await p.isVisible("#compare")) && (await caption()) !== first ? "" : "the same picture";
  }],
  // The person decides when a file comes: the button, and not the end of the conversion.
  ["converter: nothing is downloaded by itself", "converters/jpg-to-png/", async (p) => {
    let downloads = 0;
    p.on("download", () => downloads++);
    if ((await p.textContent("#btn-run")) !== "Convert to PNG") return `button: ${await p.textContent("#btn-run")}`;
    await p.setInputFiles("#pick-files", FX("photo-gps.jpg"));
    const said = await press(p);
    if (!/^PNG, [\d.]+ KB\|1 converted\.$/.test(said)) return said;
    await p.waitForTimeout(500);
    if (downloads) return "a download by itself";
    const [file] = await Promise.all([p.waitForEvent("download"), p.click("#download")]);
    if (file.suggestedFilename() !== "photo-gps.png") return `name: ${file.suggestedFilename()}`;
    return (await p.locator("#next a").count()) ? "" : "nothing next";
  }],
  ["converter: a format for each kind of file", "converters/", async (p) => {
    await p.setInputFiles("#pick-files", ["photo-gps.jpg", "three-pages.pdf", "quiet.wav"].map(FX));
    await added(p, 3);
    if (await p.isVisible("#cmb-format")) return "one menu for files without a common format";
    const [jpg, pdf, wav] = await p.locator("#formats select").all();
    await jpg.selectOption("webp");
    await pdf.selectOption("txt");
    await wav.selectOption("mp3");
    if ((await p.textContent("#btn-run")) !== "Convert") return `button: ${await p.textContent("#btn-run")}`;
    await press(p);
    const names = Object.keys(unzipSync((await downloaded(p)).bytes)).sort().join();
    if (names !== "photo-gps.webp,quiet.mp3,three-pages.txt") return `made: ${names}`;
    // Two kinds of pictures have common formats: one menu, with a last choice for one each.
    await p.click("#btn-clear");
    await p.setInputFiles("#pick-files", ["photo-gps.jpg", "alpha.png"].map(FX));
    await added(p, 2);
    if (await p.isVisible("#formats")) return "a menu each, though one is enough";
    await p.selectOption("#cmb-format", "each");
    const [first, second] = await p.locator("#formats select").all();
    await first.selectOption("png");
    await second.selectOption("bmp");
    await press(p);
    const both = Object.keys(unzipSync((await downloaded(p)).bytes)).sort().join();
    return both === "alpha.bmp,photo-gps.png" ? "" : `made: ${both}`;
  }],
  // With the engines themselves; every conversion is in test/useful-settings.test.ts. The film
  // is smaller than the smallest Resolution.
  ["converter: every setting shown changes the result", "converters/", async (p) => {
    const problems = [];
    let tried = 0;
    for (const [file, outputs, small] of [
      [await photo(p), ["jpg", "png", "webp", "tiff", "bmp", "gif", "ico", "pdf"]],
      [FX("three-pages.pdf"), ["png", "jpg", "tiff", "txt"]],
      [FX("quiet.wav"), ["mp3", "aac", "ogg", "flac", "wav"]],
      [FX("clip.webm"), ["mp4", "webm", "agif"], true],
      [FX("notes.md"), ["html"]],
    ]) {
      await open(p, "converters/");
      await p.setInputFiles("#pick-files", file);
      await added(p);
      for (const output of outputs) {
        await p.selectOption("#cmb-format", output);
        await unfold(p);
        const size = async () => (await press(p), (await downloaded(p))?.bytes.length);
        const before = await size();
        if (!before) problems.push(`${file.name} to ${output}: no result`);
        for (const [id, far] of Object.entries(FAR)) {
          const control = p.locator(id);
          if (!(await control.isVisible()) || (small && id === "#cmb-resolution")) continue;
          const usual = far === true ? false : await control.inputValue();
          const choose = (value) => (typeof value === "boolean" ? control.setChecked(value) : control.selectOption(value));
          await choose(far);
          if ((await size()) === before) problems.push(`${file.name} to ${output}: ${id} changes nothing`);
          tried++;
          await choose(usual);
        }
      }
    }
    return problems.join(" ; ") || (tried > 20 ? "" : `only ${tried} settings`);
  }],
  // The pages with their own work: the same bar.
  ["bar: a recording and its score", "music/audio-to-score/", async (p) => {
    if (isPhone(p) && (await p.isVisible("#bar"))) return "a bar without a recording";
    await p.setInputFiles("#pick-file", scale());
    await over(p);
    const problems = [...(await hidden(p)), await inView(p, "btn-run")].filter(Boolean);
    if (problems.length) return problems.join(", ");
    if (!/notes found/.test(await p.textContent("#summary"))) return await p.textContent("#summary");
    await p.fill("#num-bpm", "60");
    await p.press("#num-bpm", "Enter");
    await p.waitForFunction(() => document.activeElement === document.body);
    await p.click("#btn-run");
    if ((await p.textContent("#btn-run")) !== "Stop") return `button: ${await p.textContent("#btn-run")}`;
    await p.click("#btn-run");
    return (await p.textContent("#btn-run")) === "Play" ? "" : `button: ${await p.textContent("#btn-run")}`;
  }],
  ["bar: pictures to describe", "accessibility/alt-text/", async (p) => {
    // The model does not come: only what the bar does.
    await p.addInitScript(() => delete Navigator.prototype.serviceWorker);
    await p.route("**/engines/models/**", () => {});
    await p.reload({ waitUntil: "networkidle" });
    await p.setInputFiles("#pick-file", FX("photo-gps.jpg"));
    await p.waitForTimeout(500);
    await p.click("#btn-cancel");
    await over(p);
    const said = await p.textContent("#summary");
    return said === "Cancelled" ? (await hidden(p)).join(", ") : said;
  }],
];

const voice = VOICES.find((v) => v.lang === "fr");
const { key } = voiceFile(voice, ".onnx");
if ((await fetch(`${BASE}/tools/engines/${key}`, { method: "HEAD" })).ok) {
  BAR_CASES.push(["bar: a text read aloud, then its file", "fr/accessibility/read-aloud/", async (p) => {
    await p.fill("#txt", "Bonjour. Ceci est un essai.");
    const action = await inView(p, "btn-run");
    await p.click("#btn-run");
    await p.locator("#btn-cancel + button").waitFor({ timeout: 60_000 }); // Pause: it reads
    const during = await inView(p, "btn-cancel");
    await p.waitForSelector("#btn-cancel", { state: "hidden", timeout: 60_000 });
    await p.click("#btn-save");
    await p.waitForSelector("#download:not([hidden])", { timeout: 60_000 });
    const { name, bytes } = await downloaded(p);
    const problems = [action, during, ...(await hidden(p)), bytes.toString("latin1", 0, 4) === "RIFF" && name.endsWith(".wav") ? "" : name].filter(Boolean);
    return problems.map(plain).join(", ");
  }]);
} else console.log("The server has no voice: reading aloud left out.");
