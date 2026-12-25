// The converter (converters/, and the page of each conversion): files in, a format, files out.
import "./style.css";
import "./toolkit/tool.css";
import "./engines";
import { byBrowser } from "./engines/media";
import { engineAvailable, getEngine } from "./engines/registry";
import { canPickDirectories, filterInputs, type InputFile } from "./files";
import { BadSetting, friendlyError, isDownload } from "./errors";
import { largeFileNote } from "./limits";
import { CAN_PICK_FOLDER } from "./device";
import { rememberControls } from "./remember";
import { identify } from "./sniff";
import { formatSize } from "./size";
import { cutNote, inspect, keepsMoving, mayMove, stillNote, tooBigNote, type Facts } from "./inspect";
import { detect, displayName, getFormat, outputExtension } from "./formats";
import { ConversionMatrix, loadRules } from "./matrix";
import { DirectorySink, outputPaths, ZipSink, type OutputSink } from "./output";
import { JobQueue, STATE_LABELS, summaryText } from "./queue";
import type { ConversionSettings } from "./settings";
import { FAMILIES, FORMATS, SETTINGS, type Setting } from "./spec";
import formatsJson from "@spec/formats.json";
import { pairFromPath, pairPath } from "../shared/pairs.mjs";
import { rememberTool } from "./recent";
import { openPage } from "./open";
import { keepOffline } from "./sw";
import { mountBar } from "./toolkit/bar";
import { mountFold } from "./toolkit/fold";
import { showNext, type Result } from "./toolkit/next";
import { mountPicker } from "./toolkit/pick";
import { el, fileRow, removeButton, setCaution, setStatus } from "./toolkit/rows";
import { readTimes } from "./toolkit/times";
import { PAIRS } from "./tools";
import { onlyUseful, usefulSettings } from "./usefulSettings";
import { formatNumber, href, list, t, tn, tx } from "./i18n";

openPage();

const pair = pairFromPath(location.pathname, formatsJson);
/**
 * The output format to choose as soon as the files allow it: the one of the page's address,
 * /tools/converters/jpg-to-png/ or /tools/converters/?to=png (from the hub), then the one
 * that the person chooses.
 */
let wish: string | null = pair?.output ?? new URLSearchParams(location.search).get("to");

/** Conversions of a PDF done by a tool page rather than by this converter. */
const PDF_TOOLS: Record<string, { name: string; what: string; path: string }> = {
  docx: { name: t("Convert a PDF to Word"), what: t("To get an editable Word document"), path: href("/tools/pdf/to-word/") },
  pdf: { name: t("Compress a PDF"), what: t("To make a PDF smaller"), path: href("/tools/pdf/compress/") },
};
const APP = { link: `<a href="https://github.com/Xandrain/portable-converter/releases/latest" target="_blank" rel="noopener">`, end: "</a>" };

const web = new ConversionMatrix(loadRules("web"), engineAvailable);
/** Routes of the Windows app, to point to it for what the web version cannot do. */
const desktop = new ConversionMatrix(loadRules("desktop"));

interface Entry extends InputFile {
  id: number;
  format: string;
  row: HTMLTableRowElement;
  /** What the bytes of a picture say, once read. */
  facts?: Facts;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const ui = {
  skipped: $("skipped"),
  filesTitle: $("files-title"),
  btnClear: $<HTMLButtonElement>("btn-clear"),
  tbody: $<HTMLTableElement>("table").tBodies[0],
  chkSub: $<HTMLInputElement>("chk-sub"),
  cmbFormat: $<HTMLSelectElement>("cmb-format"),
  formats: $("formats"),
  formatHint: $("format-hint"),
  rowTrim: $("row-trim"),
  dest: $("dest"),
  destFolderName: $("dest-folder-name"),
  settings: $("settings-group"),
  btnRun: $("btn-run"),
  cmbQuality: $<HTMLSelectElement>("cmb-quality"),
  cmbResolution: $<HTMLSelectElement>("cmb-resolution"),
  cmbCompression: $<HTMLSelectElement>("cmb-compression"),
  cmbDpi: $<HTMLSelectElement>("cmb-dpi"),
  chkMeta: $<HTMLInputElement>("chk-meta"),
};
const bar = mountBar(convert, () => queue?.cancel());
const fold = mountFold();

let entries: Entry[] = [];
let nextId = 1;
let queue: JobQueue | null = null;
let running = false;
let results: Result[] = [];

// ------------------------------------------------------------------ adding files

const key = (f: InputFile) => `${f.folder}/${f.file.name}/${f.file.size}/${f.file.lastModified}`;

async function addInputs(dropped: InputFile[]): Promise<void> {
  if (running) return;
  // The name may not say what the file is (no extension, a JPEG named .png).
  const found = await identify(dropped);
  const unknown = found.length - filterInputs(found, true).length;
  const seen = new Set(entries.map(key));
  const windowsOnly = new Set<string>();
  for (const input of filterInputs(found, ui.chkSub.checked)) {
    const format = detect(input.file.name)!.id;
    if (!web.outputsFor(format).length) {
      windowsOnly.add(format.toUpperCase());
      continue;
    }
    if (seen.has(key(input))) continue;
    seen.add(key(input));
    const remove = removeButton(input.file.name, () => {
      if (running) return;
      entries = entries.filter((e) => e !== entry);
      row.remove();
      listChanged();
    });
    const row = fileRow(input.file.name, input.folder, `${format.toUpperCase()}, ${formatSize(input.file.size)}`, [remove]);
    const entry: Entry = { ...input, id: nextId++, format, row };
    entries.push(entry);
    ui.tbody.append(row);
  }
  if (entries.length) void keepOffline();
  void inspectFiles();
  ui.skipped.replaceChildren();
  if (unknown) ui.skipped.append(tn(unknown, "{n} file skipped (unknown format).", "{n} files skipped (unknown format)."), " ");
  if (windowsOnly.size) {
    ui.skipped.insertAdjacentHTML("beforeend", t("{formats} files are converted by the {link}Windows app{end} only.", { formats: [...windowsOnly].join(", "), ...APP }) + " ");
  }
  ui.skipped.append(largeFileNote(entries.map((e) => e.file), formatSize));
  ui.skipped.hidden = !ui.skipped.textContent;
  listChanged();
}

function listChanged(): void {
  forgetResults();
  ui.filesTitle.textContent = entries.length ? tn(entries.length, "{n} file", "{n} files") : t("No files");
  ui.btnClear.disabled = !entries.length;
  listFormats();
  choiceChanged();
}

// ------------------------------------------------------------------ output formats

/** Of the menu of formats: each kind of file has its own menu, under it. */
const EACH = "each";
/** The menu of each kind of file, for a list with several. */
const menus = new Map<string, HTMLSelectElement>();

const kinds = () => [...new Set(entries.map((e) => e.format))];
const option = (id: string, text: string, disabled = false) => Object.assign(new Option(text, id), { disabled });
const isPdfTool = (inputs: string[], output: string) => inputs.join() === "pdf" && output in PDF_TOOLS;
/** What these files can only become elsewhere: a page of this site or the Windows app. */
const elsewhere = (inputs: string[]) => desktop.commonOutputs(inputs).filter((f) => !web.commonOutputs(inputs).includes(f));

/** Every format that all these inputs can become. The first is chosen, or `wanted` when it is one of them. */
function fillMenu(menu: HTMLSelectElement, inputs: string[], wanted: string | null | undefined): void {
  menu.replaceChildren(
    ...web.commonOutputs(inputs).map((id) => option(id, displayName(getFormat(id)))),
    ...elsewhere(inputs).map((id) => {
      const format = displayName(getFormat(id));
      return option(id, isPdfTool(inputs, id) ? t("{format} (tool: {tool})", { format, tool: PDF_TOOLS[id].name }) : t("{format} (Windows app)", { format }), true);
    }),
  );
  if ([...menu.options].some((o) => o.value === wanted && !o.disabled)) menu.value = wanted!;
}

function listFormats(): void {
  const inputs = kinds();
  const common = web.commonOutputs(inputs);
  fillMenu(ui.cmbFormat, inputs, wish);
  if (inputs.length > 1) {
    ui.cmbFormat.add(option(EACH, t("One for each kind of file")));
    if (wish === EACH || !common.length) ui.cmbFormat.value = EACH;
  }
  // The page of a conversion shows its format before any file is there.
  if (!inputs.length) ui.cmbFormat.add(pair ? option(pair.output, displayName(getFormat(pair.output))) : option("", "—"));
  ui.cmbFormat.disabled = !inputs.length;
  ui.cmbFormat.closest("label")!.hidden = inputs.length > 0 && !common.length;

  for (const [input] of menus) if (!inputs.includes(input)) menus.delete(input);
  for (const input of inputs) {
    if (menus.has(input)) continue;
    const menu = el("select");
    menu.addEventListener("change", choiceChanged);
    fillMenu(menu, [input], wish);
    menus.set(input, menu);
  }
  ui.formats.replaceChildren(...[...menus].map(([input, menu]) => el("label", { className: "field" }, input.toUpperCase(), menu)));

  const hints = elsewhere(inputs.length === 1 ? inputs : []).filter((id) => isPdfTool(inputs, id)).map((id) => {
    const { what, path, name } = PDF_TOOLS[id];
    return t("{what}: {link}.", { what, link: `<a href="${path}">${name}</a>` });
  });
  const inApp = elsewhere(inputs).filter((id) => !isPdfTool(inputs, id)).map((id) => id.toUpperCase());
  if (inApp.length) hints.push(t("{formats}: in the {link}Windows app{end}.", { formats: inApp.join(", "), ...APP }));
  ui.formatHint.innerHTML = hints.join(" ");
  ui.formatHint.hidden = !hints.length;
}

/** "JPG", for a person: an animated GIF is a GIF. */
const shortName = (output: string) => outputExtension(output).slice(1).toUpperCase();
/** What a file of this format becomes. */
const outputOf = (input: string): string => (ui.cmbFormat.value === EACH ? menus.get(input)!.value : ui.cmbFormat.value);

// ------------------------------------------------------------------ settings

function fillSelect<T extends string | number>(select: HTMLSelectElement, setting: Setting<T>): void {
  select.append(...setting.options.map((o) => option(String(o.id), tx(o.label, "settings"))));
  select.value = String(setting.default);
}
fillSelect(ui.cmbQuality, SETTINGS.quality);
fillSelect(ui.cmbResolution, SETTINGS.resolution);
fillSelect(ui.cmbCompression, SETTINGS.compression);
fillSelect(ui.cmbDpi, SETTINGS.pdf_dpi);

const SHOWN: [keyof ConversionSettings, HTMLElement][] = [
  ["quality", ui.cmbQuality],
  ["resolution", ui.cmbResolution],
  ["compression", ui.cmbCompression],
  ["pdfDpi", ui.cmbDpi],
  ["keepMetadata", ui.chkMeta],
];

/** The videos that this browser writes itself. Taken for so until it is known: FFmpeg then has no choice of effort to show. */
const own = new Map<string, boolean>();
const useful = (input: string, output: string) => usefulSettings(input, output, own.get(output) ?? true);

/** The format, or a menu of it, is not the same any more: only what matters for it stays on the page. */
function choiceChanged(): void {
  ui.formats.hidden = ui.cmbFormat.value !== EACH;
  const conversions = entries.length ? kinds().map((input) => [input, outputOf(input)]) : pair ? [[pair.input, pair.output]] : [];
  // On a phone the button is always in view, the menu of formats is not.
  const [format, ...others] = new Set(conversions.map(([, output]) => shortName(output)));
  ui.btnRun.textContent = format && !others.length ? t("Convert to {format}", { format }) : t("Convert");
  const names = new Set(conversions.flatMap(([input, output]) => useful(input, output)));
  for (const [name, control] of SHOWN) control.closest("label")!.hidden = !names.has(name);
  ui.settings.hidden = !SHOWN.some(([name]) => names.has(name));
  ui.rowTrim.hidden = !names.has("trimStart");
  if (ui.rowTrim.hidden) $("time-error").hidden = true;
  fold.update();
  bar.changed();
  entries.forEach(showCaution);
  for (const [, output] of conversions) if (!own.has(output) && getFormat(output).family === "video") void askBrowser(output);
}

async function askBrowser(output: string): Promise<void> {
  own.set(output, true);
  own.set(output, await byBrowser(output).catch(() => false));
  if (!own.get(output)) choiceChanged();
}

function readSettings(): ConversionSettings {
  const { start, end } = ui.rowTrim.hidden ? { start: null, end: null } : readTimes(t("Type times like 90, 1:30 or 1:02:03.5."));
  return {
    quality: ui.cmbQuality.value,
    resolution: ui.cmbResolution.value,
    compression: ui.cmbCompression.value,
    pdfDpi: Number(ui.cmbDpi.value),
    keepMetadata: ui.chkMeta.checked,
    trimStart: start,
    trimEnd: end,
  };
}

ui.cmbFormat.addEventListener("change", () => {
  wish = ui.cmbFormat.value;
  choiceChanged();
});

// ------------------------------------------------------------------ destination

/** The folder where the results go; else they are downloaded. */
let folder: FileSystemDirectoryHandle | null = null;
const destination = (value: string) => ui.dest.querySelector<HTMLInputElement>(`[value="${value}"]`)!;

ui.dest.hidden = !canPickDirectories();
destination("folder").addEventListener("change", async () => {
  try {
    const { showDirectoryPicker } = window as unknown as { showDirectoryPicker: (o: object) => Promise<FileSystemDirectoryHandle> };
    folder = await showDirectoryPicker({ mode: "readwrite" });
    ui.destFolderName.textContent = folder.name;
  } catch {
    if (!folder) destination("zip").checked = true;
  }
});

const makeSink = (): OutputSink => (folder && destination("folder").checked ? new DirectorySink(folder) : new ZipSink());

// ------------------------------------------------------------------ what a result will lack

/** Pictures are read one after the other: a cut photo or an animation is told before Convert. */
async function inspectFiles(): Promise<void> {
  for (const entry of entries.filter((e) => !e.facts && getFormat(e.format).family === "image")) {
    entry.facts = await inspect(entry.file);
    showCaution(entry);
  }
}

/** What will be missing from the result in the format chosen now, under the file's status. */
function caution({ facts, format }: Entry): string {
  if (facts?.cut) return cutNote();
  const output = outputOf(format);
  if (!facts?.animation || !output || getFormat(output).family === "video" || keepsMoving(facts.animation, format, output)) return "";
  return mayMove(format, output) ? tooBigNote() : stillNote();
}

const showCaution = (entry: Entry) => setCaution(entry.row, caution(entry));

// ------------------------------------------------------------------ converting

function forgetResults(): void {
  bar.offer(null);
  results = [];
  showNext(results, "converter");
  for (const entry of entries) setStatus(entry.row, "");
}

function convert(): void {
  if (running) return;
  if (!entries.length) return bar.say(t("Add a file first."));
  let chosen: ConversionSettings;
  try {
    chosen = readSettings();
  } catch (err) {
    bar.say(friendlyError(err).text, true);
    if (err instanceof BadSetting) err.field?.focus();
    return;
  }
  forgetResults();
  running = true;
  hold(true);
  bar.start();
  const sink = makeSink();
  const used = new Set<string>();
  const byTask = new Map<number, Entry>();
  /** What each file became: "JPG, 1.2 MB". */
  const made = new Map<number, string>();
  /** What to say by the button too: no file is at fault. */
  let notDownloaded = "";
  queue = new JobQueue({
    // Before the engines are downloaded, so that they are kept.
    ready: () => keepOffline(),
    changed({ task, state, progress, cause, error }) {
      const { row, file } = byTask.get(task.id)!;
      if (state === "failed") {
        const { text, details } = friendlyError(cause ?? error ?? "", file);
        setStatus(row, text, state, details);
        if (isDownload(cause)) notDownloaded = text;
      } else {
        const far = state === "running" && progress !== null ? ` ${formatNumber(progress, { style: "percent" })}` : "";
        setStatus(row, made.get(task.id) ?? STATE_LABELS[state] + far, state);
      }
      showCaution(byTask.get(task.id)!);
      showProgress(queue!);
    },
    async output({ task }, outputs) {
      const paths = outputPaths(task, outputs, used);
      for (const [i, { data }] of outputs.entries()) {
        await sink.write(paths[i], data);
        // What is in a folder already does not stay in memory.
        if (!sink.label) results.push({ name: paths[i].split("/").pop()!, blob: data });
      }
      const size = formatSize(outputs.reduce((sum, o) => sum + o.data.size, 0));
      made.set(task.id, `${outputs.length > 1 ? `${outputs.length} ` : ""}${shortName(task.outputFormat)}, ${size}`);
    },
    async finished() {
      const counts = queue!.counts();
      let said = [summaryText(counts, sink.label), notDownloaded].filter(Boolean).join(" ");
      try {
        const download = await sink.close();
        if (download && counts.done) bar.offer(download, results.length);
        if (counts.done) remember();
        showNext(results, "converter");
      } catch (err) {
        said = friendlyError(err).text;
        counts.done = 0;
      }
      running = false;
      hold(false);
      bar.end(said, !counts.done && !counts.cancelled);
    },
  });
  for (const entry of entries) {
    const outputFormat = outputOf(entry.format);
    const engine = getEngine(web.route(entry.format, outputFormat)!)!;
    const settings = onlyUseful(chosen, useful(entry.format, outputFormat));
    byTask.set(entry.id, entry);
    queue.add({ id: entry.id, file: entry.file, folder: entry.folder, inputFormat: entry.format, outputFormat, settings }, engine);
    setStatus(entry.row, STATE_LABELS.pending);
  }
  queue.start();
}

function showProgress({ jobs }: JobQueue): void {
  const over = jobs.filter((j) => j.state !== "pending" && j.state !== "running").length;
  const total = jobs.length;
  if (total > 1) bar.status(t("File {n} of {total}", { n: Math.min(over + 1, total), total }));
  const far = jobs.reduce((sum, j) => sum + (j.state === "running" ? (j.progress ?? 0) : 0), over) / total;
  bar.progress(total === 1 && jobs[0].progress === null ? null : far);
}

/** For "Recently used" on the hub: the page of this conversion, when there was only one. */
function remember(): void {
  const [input, ...others] = kinds();
  const page = others.length ? undefined : PAIRS.find((p) => p.input === input && p.output === outputOf(input));
  rememberTool(page ? pairPath(page.input, page.output) : "/tools/converters/");
}

// ------------------------------------------------------------------ the page

const hold = mountPicker((found) => void addInputs(found));
// No folder button: no subfolder option either.
if (!CAN_PICK_FOLDER) ui.chkSub.closest("label")!.hidden = true;
ui.btnClear.addEventListener("click", () => {
  if (running) return;
  entries = [];
  ui.tbody.replaceChildren();
  ui.skipped.hidden = true;
  listChanged();
});
for (const event of ["input", "change"]) document.querySelector(".controls")!.addEventListener(event, () => bar.changed());

/** "Converts images (JPG, PNG, …), video (…)": the input formats this browser converts. */
function describeAccepted(): void {
  const inputs = new Set(web.supportedInputs());
  const groups = FAMILIES.map((family) => {
    const ids = FORMATS.filter((f) => f.family === family.id && inputs.has(f.id)).map((f) => f.id.toUpperCase());
    return ids.length ? t("{family} ({formats})", { family: t(family.label.toLowerCase()), formats: ids.join(", ") }) : "";
  }).filter(Boolean);
  if (groups.length) $("accepted").textContent = t("Converts {list}.", { list: list(groups) });
}
describeAccepted();
// Last settings used, on this device (not the output format: conversion pages choose it).
rememberControls("converter", [ui.cmbQuality, ui.cmbResolution, ui.cmbCompression, ui.cmbDpi, ui.chkSub, ui.chkMeta]);
listChanged();
