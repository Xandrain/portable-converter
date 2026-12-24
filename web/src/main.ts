import "./style.css";
import "./engines";
import { engineAvailable, getEngine } from "./engines/registry";
import type { Task } from "./engines/types";
import { canPickDirectories, filterInputs, fromFileList, type InputFile } from "./files";
import { dropAnywhere } from "./drop";
import { Eta } from "./eta";
import { friendlyError } from "./errors";
import { largeFileNote, unsupportedBrowser } from "./limits";
import { CAN_PICK_FOLDER } from "./device";
import { shareBeside } from "./share";
import { rememberControls } from "./remember";
import { identify } from "./sniff";
import { formatSize } from "./size";
import { cutNote, inspect, keepsMoving, mayMove, stillNote, tooBigNote, type Facts } from "./inspect";
import { detect, displayName, getFormat } from "./formats";
import { ConversionMatrix, loadRules } from "./matrix";
import { DirectorySink, outputPaths, ZipSink, type OutputSink } from "./output";
import { JobQueue, STATE_LABELS, type Job } from "./queue";
import { defaultSettings, parseTime, type ConversionSettings } from "./settings";
import { FAMILIES, FORMATS, SETTINGS, type Setting } from "./spec";
import formatsJson from "@spec/formats.json";
import { pairFromPath, pairPath } from "../shared/pairs.mjs";
import { takeFiles } from "./handoff";
import { rememberTool } from "./recent";
import { openPage } from "./open";
import { keepOffline } from "./sw";
import { PAIRS } from "./tools";
import { href, list, t, tn, tx } from "./i18n";

openPage();

/**
 * Output format chosen by the page address: /tools/converters/jpg-to-png/ or
 * /tools/converters/?to=png (from the hub). Selected as soon as files allow it.
 */
const preset: string | null =
  pairFromPath(location.pathname, formatsJson)?.output ?? new URLSearchParams(location.search).get("to");
let formatChosen = false;

/** Conversions of a PDF done by a tool page rather than by this converter. */
const PDF_TOOLS: Record<string, { name: string; what: string; path: string }> = {
  docx: { name: t("Convert a PDF to Word"), what: t("To get an editable Word document"), path: href("/tools/pdf/to-word/") },
  pdf: { name: t("Compress a PDF"), what: t("To make a PDF smaller"), path: href("/tools/pdf/compress/") },
};
const RELEASES = "https://github.com/Xandrain/portable-converter/releases/latest";

/** What this browser can convert now (engines loaded on demand, but registered). */
const web = new ConversionMatrix(loadRules("web"), engineAvailable);
/** Every route planned for the web version, registered or not ("coming soon"). */
const webPlanned = new ConversionMatrix(loadRules("web"));
/** Routes of the Windows app, to point to it for what the web version cannot do. */
const desktop = new ConversionMatrix(loadRules("desktop"));

interface Entry extends InputFile {
  id: number;
  format: string;
  row: HTMLTableRowElement;
  job?: Job;
  /** What the bytes of a picture say, once read. */
  facts?: Facts;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const ui = {
  drop: $("drop"),
  inputArea: $("input-area"),
  accepted: $("accepted"),
  btnFiles: $<HTMLButtonElement>("btn-files"),
  btnFolder: $<HTMLButtonElement>("btn-folder"),
  pickFiles: $<HTMLInputElement>("pick-files"),
  pickFolder: $<HTMLInputElement>("pick-folder"),
  chkSub: $<HTMLInputElement>("chk-sub"),
  skipped: $("skipped"),
  filesTitle: $("files-title"),
  btnClear: $<HTMLButtonElement>("btn-clear"),
  tbody: $<HTMLTableElement>("table").tBodies[0],
  cmbFormat: $<HTMLSelectElement>("cmb-format"),
  formatHint: $("format-hint"),
  destFolderRow: $("dest-folder-row"),
  destFolderName: $("dest-folder-name"),
  cmbQuality: $<HTMLSelectElement>("cmb-quality"),
  cmbResolution: $<HTMLSelectElement>("cmb-resolution"),
  cmbCompression: $<HTMLSelectElement>("cmb-compression"),
  cmbDpi: $<HTMLSelectElement>("cmb-dpi"),
  rowDpi: $("row-dpi"),
  rowTrim: $("row-trim"),
  trimStart: $<HTMLInputElement>("trim-start"),
  trimEnd: $<HTMLInputElement>("trim-end"),
  trimError: $("trim-error"),
  rowMeta: $("row-meta"),
  chkMeta: $<HTMLInputElement>("chk-meta"),
  progress: $<HTMLProgressElement>("progress"),
  summary: $("summary"),
  btnConvert: $<HTMLButtonElement>("btn-convert"),
  btnCancel: $<HTMLButtonElement>("btn-cancel"),
  download: $<HTMLAnchorElement>("download"),
};

let entries: Entry[] = [];
let nextId = 1;
let queue: JobQueue | null = null;
let folder: FileSystemDirectoryHandle | null = null;

// ------------------------------------------------------------------ settings

function fillSelect<T extends string | number>(select: HTMLSelectElement, setting: Setting<T>): void {
  for (const option of setting.options) select.add(new Option(tx(option.label, "settings"), String(option.id)));
  select.value = String(setting.default);
}

fillSelect(ui.cmbQuality, SETTINGS.quality);
fillSelect(ui.cmbResolution, SETTINGS.resolution);
fillSelect(ui.cmbCompression, SETTINGS.compression);
fillSelect(ui.cmbDpi, SETTINGS.pdf_dpi);

function readSettings(): ConversionSettings | null {
  const settings = defaultSettings();
  settings.quality = ui.cmbQuality.value;
  settings.resolution = ui.cmbResolution.value;
  settings.compression = ui.cmbCompression.value;
  settings.pdfDpi = Number(ui.cmbDpi.value);
  settings.keepMetadata = !ui.rowMeta.hidden && ui.chkMeta.checked;
  if (!ui.rowTrim.hidden) {
    try {
      settings.trimStart = parseTime(ui.trimStart.value);
      settings.trimEnd = parseTime(ui.trimEnd.value);
    } catch {
      return null;
    }
    if (settings.trimStart !== null && settings.trimEnd !== null && settings.trimEnd <= settings.trimStart) {
      return null;
    }
  }
  return settings;
}

// ------------------------------------------------------------------ adding files

async function addInputs(dropped: InputFile[]): Promise<void> {
  if (queue?.isRunning) return;
  // The name may not say what the file is (no extension, a JPEG named .png).
  const found = await identify(dropped);
  resetResults();
  const known = filterInputs(found, ui.chkSub.checked);
  const unknown = found.length - filterInputs(found, true).length;
  const seen = new Set(entries.map((e) => key(e)));
  const windowsOnly = new Set<string>();
  for (const input of known) {
    const format = detect(input.file.name)!;
    if (!webPlanned.outputsFor(format.id).length) {
      windowsOnly.add(format.id.toUpperCase());
      continue;
    }
    if (seen.has(key(input))) continue;
    seen.add(key(input));
    const entry: Entry = { ...input, id: nextId++, format: format.id, row: document.createElement("tr") };
    entries.push(entry);
    ui.tbody.append(renderRow(entry));
  }
  if (entries.length) void keepOffline();
  void inspectFiles();
  const notes: string[] = [];
  if (unknown) notes.push(escapeHtml(tn(unknown, "{n} file skipped (unknown format).", "{n} files skipped (unknown format).")));
  if (windowsOnly.size) {
    notes.push(
      t("{formats} files are converted by the {link}Windows app{end} only.", { formats: [...windowsOnly].join(", "), link: `<a href="${RELEASES}" target="_blank" rel="noopener">`, end: "</a>" }),
    );
  }
  const large = largeFileNote(entries.map((e) => e.file), formatSize);
  if (large) notes.push(escapeHtml(large));
  ui.skipped.innerHTML = notes.join(" ");
  ui.skipped.hidden = !notes.length;
  refresh();
}

const key = (f: InputFile) => `${f.folder}/${f.file.name}/${f.file.size}/${f.file.lastModified}`;
const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function renderRow(entry: Entry): HTMLTableRowElement {
  const row = entry.row;
  const name = document.createElement("td");
  name.className = "name";
  name.textContent = entry.file.name;
  if (entry.folder) {
    const sub = document.createElement("div");
    sub.className = "folder";
    sub.textContent = entry.folder;
    name.append(sub);
  }
  const format = document.createElement("td");
  format.textContent = entry.format.toUpperCase();
  const status = document.createElement("td");
  status.className = "status";
  const remove = document.createElement("td");
  const btn = document.createElement("button");
  btn.className = "link";
  btn.type = "button";
  btn.title = t("Remove from the list");
  btn.textContent = "✕";
  btn.addEventListener("click", () => {
    if (queue?.isRunning) return;
    entries = entries.filter((e) => e !== entry);
    row.remove();
    resetResults();
    refresh();
  });
  remove.append(btn);
  row.replaceChildren(name, format, status, remove);
  return row;
}

// ------------------------------------------------------------------ output format

function refresh(): void {
  const formats = [...new Set(entries.map((e) => e.format))];
  ui.filesTitle.textContent = entries.length ? tn(entries.length, "{n} file", "{n} files") : t("No files");
  ui.btnClear.disabled = !entries.length || !!queue?.isRunning;

  const previous = ui.cmbFormat.value;
  const now = web.commonOutputs(formats);
  const planned = webPlanned.commonOutputs(formats).filter((f) => !now.includes(f));
  const elsewhere = desktop.commonOutputs(formats).filter((f) => !now.includes(f) && !planned.includes(f));
  // PDF to Word and PDF compression have their own tool pages on the web.
  const allPdf = formats.length > 0 && formats.every((f) => f === "pdf");
  const tools = allPdf ? elsewhere.filter((f) => f in PDF_TOOLS) : [];
  const windowsOnly = elsewhere.filter((f) => !tools.includes(f));
  ui.cmbFormat.replaceChildren();
  for (const id of now) ui.cmbFormat.add(new Option(displayName(getFormat(id)), id));
  for (const id of planned) {
    const option = new Option(t("{format} (coming soon)", { format: displayName(getFormat(id)) }), id);
    option.disabled = true;
    ui.cmbFormat.add(option);
  }
  for (const id of tools) {
    const option = new Option(t("{format} (tool: {tool})", { format: displayName(getFormat(id)), tool: PDF_TOOLS[id].name }), id);
    option.disabled = true;
    ui.cmbFormat.add(option);
  }
  for (const id of windowsOnly) {
    const option = new Option(t("{format} (Windows app)", { format: displayName(getFormat(id)) }), id);
    option.disabled = true;
    ui.cmbFormat.add(option);
  }
  // A conversion page shows its output format before any file is added.
  if (!formats.length && preset && FORMATS.some((f) => f.id === preset)) ui.cmbFormat.add(new Option(displayName(getFormat(preset)), preset));
  if (!ui.cmbFormat.options.length) ui.cmbFormat.add(new Option("—", ""));
  if (formatChosen && now.includes(previous)) ui.cmbFormat.value = previous;
  else if (preset && now.includes(preset)) ui.cmbFormat.value = preset;
  else if (now.includes(previous)) ui.cmbFormat.value = previous;
  ui.cmbFormat.disabled = !now.length;

  let hint = "";
  if (formats.length && !now.length && !planned.length && !windowsOnly.length) {
    hint = t("These files have no output format in common. Convert them in separate batches.");
  } else if (formats.length && !now.length && planned.length) {
    hint = t("Converting these files in the browser is coming soon.");
  }
  for (const id of tools) {
    hint += `${hint ? " " : ""}${t("{what}: {link}.", { what: PDF_TOOLS[id].what, link: `<a href="${PDF_TOOLS[id].path}">${PDF_TOOLS[id].name}</a>` })}`;
  }
  if (windowsOnly.length) {
    hint += `${hint ? " " : ""}${t("{formats}: in the {link}Windows app{end}.", { formats: windowsOnly.map((f) => f.toUpperCase()).join(", "), link: `<a href="${RELEASES}" target="_blank" rel="noopener">`, end: "</a>" })}`;
  }
  ui.formatHint.innerHTML = hint;
  ui.formatHint.hidden = !hint;

  const output = ui.cmbFormat.value ? getFormat(ui.cmbFormat.value) : null;
  ui.rowDpi.hidden = !formats.includes("pdf");
  ui.rowMeta.hidden = output?.family !== "image" || !formats.some((f) => getFormat(f).family === "image");
  ui.rowTrim.hidden = !(
    output &&
    (output.family === "video" || output.family === "audio") &&
    formats.some((f) => f === "gif" || ["video", "audio"].includes(getFormat(f).family))
  );
  entries.forEach(showCaution);
  updateButtons();
}

function updateButtons(): void {
  const running = !!queue?.isRunning;
  const settingsOk = readSettings() !== null;
  ui.trimError.hidden = settingsOk;
  ui.trimError.textContent = settingsOk ? "" : t("Trim times: use 90, 1:30 or 1:02:30, with End after Start.");
  ui.btnConvert.disabled = running || !entries.length || !ui.cmbFormat.value || ui.cmbFormat.disabled || !settingsOk;
  ui.btnConvert.hidden = running;
  ui.btnCancel.hidden = !running;
  ui.btnFiles.disabled = running;
  ui.btnFolder.disabled = running;
  if (running) ui.cmbFormat.disabled = true;
}

// ------------------------------------------------------------------ destination

if (!canPickDirectories()) ui.destFolderRow.hidden = true;

document.querySelectorAll<HTMLInputElement>('input[name="dest"]').forEach((radio) =>
  radio.addEventListener("change", async () => {
    if (radio.value !== "folder" || !radio.checked) return;
    try {
      const picker = (window as unknown as { showDirectoryPicker: (o: object) => Promise<FileSystemDirectoryHandle> })
        .showDirectoryPicker;
      folder = await picker({ mode: "readwrite" });
      ui.destFolderName.textContent = folder.name;
    } catch {
      if (!folder) (document.querySelector('input[name="dest"][value="zip"]') as HTMLInputElement).checked = true;
    }
  }),
);

function makeSink(): OutputSink {
  const dest = (document.querySelector('input[name="dest"]:checked') as HTMLInputElement).value;
  return dest === "folder" && folder ? new DirectorySink(folder) : new ZipSink();
}

// ------------------------------------------------------------------ converting

function resetResults(): void {
  if (ui.download.href) URL.revokeObjectURL(ui.download.href);
  ui.download.hidden = true;
  ui.download.removeAttribute("href");
  ui.download.textContent = t("Download");
  ui.progress.value = 0;
  ui.summary.textContent = "";
  for (const entry of entries) {
    entry.job = undefined;
    setStatus(entry, "", "");
  }
}

function setStatus(entry: Entry, text: string, state: string, title = ""): void {
  const cell = entry.row.querySelector<HTMLTableCellElement>("td.status");
  if (!cell) return;
  cell.textContent = text;
  cell.className = `status ${state ? `state-${state}` : ""}`;
  cell.title = title;
  showCaution(entry);
}

/** Pictures are read one after the other: a cut photo or an animation is told before Convert. */
async function inspectFiles(): Promise<void> {
  for (const entry of entries.filter((e) => !e.facts && getFormat(e.format).family === "image")) {
    entry.facts = await inspect(entry.file);
    showCaution(entry);
  }
}

/** What will be missing from the result in the format chosen now, under the file's status. */
function caution({ facts, format }: Entry): string {
  const output = ui.cmbFormat.value;
  if (facts?.cut) return cutNote();
  if (!facts?.animation || !output || getFormat(output).family === "video" || keepsMoving(facts.animation, format, output)) return "";
  return mayMove(format, output) ? tooBigNote() : stillNote();
}

function showCaution(entry: Entry): void {
  const cell = entry.row.querySelector("td.status");
  cell?.querySelector(".caution")?.remove();
  const text = caution(entry);
  if (text) cell?.append(Object.assign(document.createElement("div"), { className: "caution", textContent: text }));
}

function convert(): void {
  const settings = readSettings();
  const output = ui.cmbFormat.value;
  if (!settings || !output || !entries.length) return;
  resetResults();
  const sink = makeSink();
  const used = new Set<string>();
  const byTask = new Map<number, Entry>();
  const eta = new Eta();
  queue = new JobQueue({
    // Before the engines are downloaded, so that they are kept.
    ready: () => keepOffline(),
    changed(job) {
      const entry = byTask.get(job.task.id)!;
      const pct = job.state === "running" && job.progress !== null ? ` ${Math.round(job.progress * 100)}%` : "";
      if (job.state === "failed") {
        const { text, details } = friendlyError(job.cause ?? job.error ?? "", entry.file);
        setStatus(entry, text, job.state, details);
      } else setStatus(entry, STATE_LABELS[job.state] + pct, job.state);
      const jobs = queue!.jobs;
      ui.progress.value = jobs.reduce((sum, j) => sum + (j.state === "running" ? (j.progress ?? 0) : j.state === "pending" ? 0 : 1), 0) / jobs.length;
      showEta(queue!.isRunning ? eta.text(ui.progress.value) : "");
    },
    async output(job, outputs) {
      const paths = outputPaths(job.task, outputs, used);
      for (let i = 0; i < outputs.length; i++) await sink.write(paths[i], outputs[i].data);
    },
    async finished() {
      showEta("");
      const c = queue!.counts();
      const result = await sink.close();
      const parts = [tn(c.done, "{n} converted", "{n} converted")];
      if (c.failed) parts.push(tn(c.failed, "{n} failed", "{n} failed"));
      if (c.cancelled) parts.push(tn(c.cancelled, "{n} cancelled", "{n} cancelled"));
      ui.summary.textContent = `${parts.join(", ")} (${sink.label}).`;
      if (c.done) remember(output);
      if (result && c.done) {
        ui.download.href = result.url;
        ui.download.download = result.name;
        ui.download.textContent = result.name.endsWith(".zip") ? t("Download zip") : t("Download {name}", { name: result.name });
        ui.download.hidden = false;
        ui.download.click();
      }
      refresh();
    },
  });
  for (const entry of entries) {
    const engineId = web.route(entry.format, output);
    const engine = engineId ? getEngine(engineId) : undefined;
    if (!engine) continue;
    const task: Task = { id: entry.id, file: entry.file, folder: entry.folder, inputFormat: entry.format, outputFormat: output, settings };
    byTask.set(task.id, entry);
    entry.job = queue.add(task, engine);
    setStatus(entry, STATE_LABELS.pending, "pending");
  }
  queue.start();
  refresh();
}

/** For "Recently used" on the hub: the pair page when all files had one format. */
function remember(output: string): void {
  const inputs = [...new Set(entries.map((e) => e.format))];
  const pair = inputs.length === 1 ? PAIRS.find((p) => p.input === inputs[0] && p.output === output) : undefined;
  rememberTool(pair ? pairPath(pair.input, pair.output) : "/tools/converters/");
}

// ------------------------------------------------------------------ events

ui.btnFiles.addEventListener("click", () => ui.pickFiles.click());
shareBeside(ui.download);
// Phones whose file picker cannot open a folder: no folder button, no subfolder option.
if (!CAN_PICK_FOLDER) {
  ui.btnFolder.hidden = true;
  ui.chkSub.closest("label")!.hidden = true;
}
ui.btnFolder.addEventListener("click", () => ui.pickFolder.click());
for (const picker of [ui.pickFiles, ui.pickFolder]) {
  picker.addEventListener("change", () => {
    if (picker.files) void addInputs(fromFileList(picker.files));
    picker.value = "";
  });
}
// Files dropped anywhere on the page land in the drop zone.
dropAnywhere(ui.drop, (files) => void addInputs(files));
// Files pasted with Ctrl+V (copied in the file manager), unless the focus is in a text field.
document.addEventListener("paste", (e) => {
  const target = e.target as HTMLElement | null;
  if (target?.closest("input, textarea, select")) return;
  const files = e.clipboardData?.files;
  if (files?.length) {
    e.preventDefault();
    void addInputs(fromFileList(files));
  }
});

ui.btnClear.addEventListener("click", () => {
  entries = [];
  ui.tbody.replaceChildren();
  ui.skipped.hidden = true;
  resetResults();
  refresh();
});
ui.cmbFormat.addEventListener("change", () => {
  formatChosen = true;
  resetResults();
  refresh();
});
for (const el of [ui.cmbQuality, ui.cmbResolution, ui.cmbCompression, ui.cmbDpi, ui.trimStart, ui.trimEnd]) {
  el.addEventListener("input", updateButtons);
}
ui.btnConvert.addEventListener("click", convert);

/** "Converts images (JPG, PNG, …), video (…)": the input formats this browser converts. */
function describeAccepted(): void {
  const inputs = new Set(web.supportedInputs());
  const groups = FAMILIES.map((family) => {
    const ids = FORMATS.filter((f) => f.family === family.id && inputs.has(f.id)).map((f) => f.id.toUpperCase());
    return ids.length ? t("{family} ({formats})", { family: t(family.label.toLowerCase()), formats: ids.join(", ") }) : "";
  }).filter(Boolean);
  if (groups.length) ui.accepted.textContent = t("Converts {list}.", { list: list(groups) });
}
describeAccepted();
ui.btnCancel.addEventListener("click", () => queue?.cancel());

// Time left, under the progress bar. Not announced: it changes every second.
const etaLine = Object.assign(document.createElement("p"), { className: "eta", hidden: true });
ui.progress.after(etaLine);
function showEta(text: string): void {
  etaLine.textContent = text;
  etaLine.hidden = !text;
}

if (unsupportedBrowser()) {
  ui.btnFiles.disabled = ui.btnFolder.disabled = true;
  ui.skipped.textContent = t("This browser can't run this tool. Use a recent Chrome, Edge, Firefox or Safari.");
  ui.skipped.hidden = false;
}
// Last settings used, on this device (not the output format: conversion pages choose it).
rememberControls("converter", [ui.cmbQuality, ui.cmbResolution, ui.cmbCompression, ui.cmbDpi, ui.chkSub, ui.chkMeta]);

refresh();
// Files dropped on the hub for this page.
void takeFiles(location.pathname).then((files) => (files.length ? addInputs(files) : undefined));
