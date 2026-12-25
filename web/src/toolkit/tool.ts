// What every single-purpose tool page shares (images/, pdf/, media/): adding files by
// drop, picker or paste, the file list with sizes before and after, running the batch
// one file at a time, the download (one file as itself, several as a zip), the engine
// size note before its first download, the preview of a result beside its original, and
// the "Next:" line that hands the results to another tool. A page gives its settings and
// what to do with one file (or with all of them at once, for merging); the markup comes
// from shared/partials.mjs.
import "../style.css";
import "./tool.css";
import type { InputFile } from "../files";
import { BadSetting, FileErrors, friendlyError, isDownload } from "../errors";
import { IOS, IOS_VERSION } from "../device";
import { heavyNote, largeFileNote } from "../limits";
import { rememberControls } from "../remember";
import { identify } from "../sniff";
import { stem, ZipSink } from "../output";
import { rememberTool } from "../recent";
import { openPage } from "../open";
import { keepOffline } from "../sw";
import { TOOLS } from "../tools";
import { sizeText, t, tn } from "../i18n";
import { shown } from "../picture";
import { orCancelled } from "../worker";
import { mountBar } from "./bar";
import { showCompare } from "./compare";
import { mountFold } from "./fold";
import { showNext, type Result } from "./next";
import { mountPicker } from "./pick";
import { el, fileRow, removeButton, setCaution, setStatus } from "./rows";

export interface ToolOutput {
  name: string;
  blob: Blob;
  /** The output is the input unchanged (already as small as it gets, nothing to remove). */
  unchanged?: boolean;
  /** Shown in the Result column instead of the size change; after "Done." for runAll. */
  note?: string;
  /** Not all of what was in the file (one frame of an animation): no size is compared. */
  partial?: boolean;
  /** What `check` said no longer holds for this result ("" for nothing to say). */
  caution?: string;
}

/** `fraction`: null when it cannot be known. `status`: what is being done ("Downloading the model: 3 MB of 88 MB…"). */
export type Progress = (fraction: number | null, status?: string) => void;

export interface ToolSpec<S> {
  /** Id in TOOLS (src/tools.ts). */
  id: string;
  /** Extensions accepted, lower case without the dot. */
  accepts: string[];
  /** Name of the zip when there are several results ("compressed-images.zip"). */
  zipName: string;
  /** The page's settings, read when the run starts. */
  settings: () => S;
  /** One file in, its results out. `signal`: the person pressed Cancel. */
  run?: (file: File, settings: S, progress: Progress, signal: AbortSignal) => Promise<ToolOutput[]>;
  /** Every file at once (merging): replaces run. */
  runAll?: (files: File[], settings: S, progress: Progress) => Promise<ToolOutput[]>;
  /** What the person should know about a file before the start ("Incomplete photo..."), or "". */
  check?: (file: File) => Promise<string>;
  /** Called when the list changes (to show what was found in the files, enable settings...). */
  listChanged?: (files: File[]) => void;
  /** Size of the engine downloaded on first use, shown until it is cached, from 5 MB ("55 MB"). */
  engine?: { size: string; cached: () => Promise<boolean> };
  /** The engine needs much memory: phones and tablets are told it may stop. */
  heavy?: boolean;
  /** The first result can be compared with its original: what to say under them, "" when there is nothing to compare. */
  preview?: (file: File, output: ToolOutput) => string;
  /** Show the total size before and after in the summary (default true). */
  totals?: boolean;
  /** Up and down buttons on each row: the order matters (merging). */
  reorderable?: boolean;
  /** Only one file at a time (a PDF to split). */
  single?: boolean;
}

interface Entry {
  id: number;
  file: File;
  folder: string;
  row: HTMLTableRowElement;
  outputs?: ToolOutput[];
  /** From `check`: stays under the result. */
  caution?: string;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export { formatSize, sizeChange } from "../size";
import { formatSize, sizeChange } from "../size";

export const extensionOf = (name: string) => {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
};

/** "photo.jpg" + "webp" -> "photo.webp". */
export const renamed = (name: string, ext: string) => `${stem(name)}.${ext}`;

export function mountTool<S>(spec: ToolSpec<S>): { entries: () => File[]; refresh: () => void } {
  openPage();
  const tool = TOOLS.find((t) => t.id === spec.id);
  if (!tool) throw new Error(`unknown tool ${spec.id}`);
  const ui = {
    pickFiles: $<HTMLInputElement>("pick-files"),
    skipped: $("skipped"),
    filesTitle: $("files-title"),
    btnClear: $<HTMLButtonElement>("btn-clear"),
    tbody: $<HTMLTableElement>("table").tBodies[0],
    heavyNote: $("heavy-note"),
    engineNote: $("engine-note"),
    compare: document.getElementById("compare"),
  };
  const bar = mountBar(() => void run(), () => cancel.abort());
  const fold = mountFold();
  // Before iOS 17, Safari does not read HEIC: when it is not in this list, the iPhone gives a JPEG.
  const oldIphone = IOS && IOS_VERSION < 17;
  ui.pickFiles.accept = spec.accepts.filter((e) => !oldIphone || !e.startsWith("hei")).map((e) => "." + e).join(",");
  if (spec.single) ui.pickFiles.multiple = false;

  let entries: Entry[] = [];
  let nextId = 1;
  let running = false;
  let cancel = new AbortController();
  let checking = Promise.resolve();
  let results: Result[] = [];

  const files = () => entries.map((e) => e.file);

  function setResult(entry: Entry, text: string, state = "", details = ""): void {
    setStatus(entry.row, text, state, details);
    showCaution(entry);
  }

  function showCaution(entry: Entry): void {
    setCaution(entry.row, entry.outputs?.[0]?.caution ?? entry.caution ?? "");
  }

  /** Reads the new files one after the other, while the person chooses the settings. */
  async function checkFiles(): Promise<void> {
    for (const entry of entries) {
      if (entry.caution !== undefined) continue;
      entry.caution = await spec.check!(entry.file).catch(() => "");
      showCaution(entry);
    }
  }

  async function addInputs(found: InputFile[]): Promise<void> {
    if (running) return;
    // The name may not say what the file is (no extension, a JPEG named .png).
    const inputs = await identify(found);
    const ok = inputs.filter((i) => spec.accepts.includes(extensionOf(i.file.name)));
    const skipped = inputs.length - ok.length;
    const notes = [
      skipped ? tn(skipped, "{n} file skipped: this tool does not open it.", "{n} files skipped: this tool does not open them.") : "",
      largeFileNote([...files(), ...ok.map((i) => i.file)], formatSize),
    ].filter(Boolean);
    ui.skipped.hidden = !notes.length;
    ui.skipped.textContent = notes.join(" ");
    if (spec.single && ok.length) {
      for (const e of entries) e.row.remove();
      entries = [];
      ok.splice(1);
    }
    for (const input of ok) {
      const buttons: HTMLButtonElement[] = [];
      if (spec.reorderable) {
        for (const [label, step] of [["↑", -1], ["↓", 1]] as const) {
          const move = el("button", { type: "button", className: "link", textContent: label, title: step < 0 ? t("Move up") : t("Move down") });
          move.setAttribute("aria-label", step < 0 ? t("Move {name} up", { name: input.file.name }) : t("Move {name} down", { name: input.file.name }));
          move.addEventListener("click", () => {
            if (running) return;
            const i = entries.indexOf(entry);
            const j = i + step;
            if (j < 0 || j >= entries.length) return;
            [entries[i], entries[j]] = [entries[j], entries[i]];
            ui.tbody.replaceChildren(...entries.map((e) => e.row));
            move.focus();
            changed();
          });
          buttons.push(move);
        }
      }
      const remove = removeButton(input.file.name, () => {
        if (running) return;
        entries = entries.filter((e) => e !== entry);
        row.remove();
        changed();
      });
      const row = fileRow(input.file.name, input.folder, formatSize(input.file.size), [...buttons, remove]);
      const entry: Entry = { id: nextId++, file: input.file, folder: input.folder, row };
      entries.push(entry);
      ui.tbody.append(row);
    }
    if (!ok.length) return;
    void keepOffline();
    changed();
    if (spec.check) checking = checking.then(checkFiles);
  }

  function resetResults(): void {
    bar.offer(null);
    results = [];
    showNext(results, spec.id);
    withdrawPreviews();
    for (const e of entries) {
      e.outputs = undefined;
      setResult(e, "");
    }
  }

  /** The list is not the same any more. */
  function changed(): void {
    resetResults();
    const n = entries.length;
    ui.filesTitle.textContent = n ? tn(n, "{n} file", "{n} files") : t("No files");
    ui.btnClear.disabled = !n;
    spec.listChanged?.(files());
    refresh();
  }

  /** A setting is not the same any more. The results stay, but the action is offered again. */
  function refresh(): void {
    bar.changed();
    fold.update();
    void showNotes();
  }

  async function showNotes(): Promise<void> {
    const heavy = spec.heavy ? heavyNote() : "";
    ui.heavyNote.hidden = !heavy;
    ui.heavyNote.textContent = heavy;
    if (!spec.engine) return;
    // Only worth a line when the wait is noticeable: from 5 MB.
    const { size } = spec.engine;
    const mb = Number(/([\d.]+)\s*MB/.exec(size)?.[1] ?? 0);
    const cached = mb < 5 || (await spec.engine.cached().catch(() => false));
    ui.engineNote.hidden = cached;
    ui.engineNote.textContent = cached ? "" : t("First use: {size} to download.", { size: sizeText(size) });
  }

  /** What to say under a file and its result shown side by side, "" when there is nothing to compare. */
  const caption = ({ file, outputs }: Entry) => (outputs?.length && ui.compare && spec.preview?.(file, outputs[0])) || "";

  let compared: Entry | undefined;

  function compare(entry?: Entry): void {
    if (!ui.compare) return;
    compared = entry;
    const text = entry && caption(entry);
    if (!text) showCompare(ui.compare, null, null);
    else void shown(entry.file).then((before) => compared === entry && showCompare(ui.compare!, before, entry.outputs![0].blob, text));
    for (const e of entries) e.row.querySelector(".show")?.setAttribute("aria-pressed", String(e === entry));
  }

  /** The first result is shown beside its original, the others with a click on their row. */
  function offerPreviews(): void {
    const shown = entries.filter(caption);
    for (const entry of shown.length > 1 ? shown : []) {
      const name = entry.row.cells[0];
      const button = el("button", { type: "button", className: "link show", title: t("Compare before and after") }, ...name.querySelectorAll(".full, .cut"));
      name.prepend(button);
      entry.row.onclick = (event) => {
        if ((event.target as Element).closest("button:not(.show)")) return;
        compare(entry);
        ui.compare!.scrollIntoView({ block: "nearest" });
      };
    }
    compare(shown[0]);
  }

  function withdrawPreviews(): void {
    compare();
    for (const { row } of entries) {
      row.onclick = null;
      const button = row.querySelector(".show");
      button?.replaceWith(...button.childNodes);
    }
  }

  async function run(): Promise<void> {
    if (running) return;
    if (!entries.length) return bar.say(t("Add a file first."));
    let settings: ReturnType<typeof spec.settings>;
    try {
      settings = spec.settings();
    } catch (err) {
      bar.say(friendlyError(err).text, true);
      if (err instanceof BadSetting && err.field) {
        fold.show(err.field);
        err.field.focus();
      }
      return;
    }
    resetResults();
    running = true;
    hold(true);
    cancel = new AbortController();
    bar.start();
    const sink = new ZipSink();
    const used = new Set<string>();
    let done = 0;
    let failed = 0;
    /** What to say by the button too: no file is at fault. */
    let notDownloaded = "";
    let merged = "";
    let before = 0;
    let after = 0;
    let said = "";
    const total = entries.length;
    // Before the engine is downloaded, so that it is kept.
    await keepOffline();
    const { signal } = cancel;
    /** The part of the whole that the file `index` of `count` is. */
    const progressOf = (index: number, count: number): Progress => (f, status) => {
      if (signal.aborted) return;
      // With several files, how far is known even when a file does not say it.
      bar.progress(f === null && count === 1 ? null : (index + Math.min(1, Math.max(0, f ?? 0))) / count);
      if (status) bar.status(count > 1 ? `${index + 1}/${count} · ${status}` : status);
    };
    const store = async (outputs: ToolOutput[], folder: string) => {
      for (const o of outputs) {
        const path = uniquePath(folder ? `${folder}/${o.name}` : o.name, used);
        results.push({ name: path.split("/").pop()!, blob: o.blob });
        if (!o.partial) after += o.blob.size;
        await sink.write(path, o.blob);
      }
    };
    try {
      if (spec.runAll) {
        entries.forEach((e) => setResult(e, t("Working…")));
        try {
          before = entries.reduce((s, e) => s + e.file.size, 0);
          signal.throwIfAborted();
          const outputs = await orCancelled(spec.runAll(files(), settings, progressOf(0, 1)), signal);
          await store(outputs, "");
          done = total;
          entries.forEach((e) => setResult(e, t("Done"), "done"));
          merged = [t("Done."), outputs.find((o) => o.note)?.note ?? ""].join(" ").trim();
        } catch (err) {
          if (signal.aborted) entries.forEach((e) => setResult(e, t("Cancelled")));
          else {
            const { text, details } = friendlyError(err);
            if (isDownload(err)) notDownloaded = text;
            // Only the files at fault are marked, when that is known.
            const faults = err instanceof FileErrors ? err.files : new Map(entries.map((_, i) => [i, text]));
            failed = faults.size;
            entries.forEach((e, i) => setResult(e, faults.get(i) ?? "", faults.has(i) ? "failed" : "", details));
          }
        }
      } else {
        for (const [i, entry] of entries.entries()) {
          if (signal.aborted) {
            setResult(entry, t("Cancelled"));
            continue;
          }
          setResult(entry, t("Working…"));
          if (total > 1) bar.status(t("File {n} of {total}", { n: i + 1, total }));
          try {
            if (!entry.file.size) throw new Error("empty");
            // Cancel ends the wait, even for an engine that cannot be stopped.
            const outputs = await orCancelled(spec.run!(entry.file, settings, progressOf(i, total), signal), signal);
            entry.outputs = outputs;
            const partial = outputs.some((o) => o.partial);
            if (!partial) before += entry.file.size;
            await store(outputs, entry.folder);
            done++;
            const size = outputs.reduce((s, o) => s + o.blob.size, 0);
            const note = outputs.find((o) => o.note)?.note;
            setResult(entry, note ?? (outputs.every((o) => o.unchanged) ? t("Already as small as it gets") : partial ? formatSize(size) : sizeChange(entry.file.size, size)), "done");
          } catch (err) {
            if (signal.aborted) {
              setResult(entry, t("Cancelled"));
              continue;
            }
            failed++;
            const { text, details } = friendlyError(err, entry.file);
            if (isDownload(err)) notDownloaded = text;
            setResult(entry, text, "failed", details);
          }
          bar.progress((i + 1) / total);
        }
      }
      const parts = [];
      if (spec.runAll) parts.push(...(merged ? [merged] : []));
      else if (done) parts.push(tn(done, "{n} of {total} done.", "{n} of {total} done.", { total }));
      if (failed) parts.push(tn(failed, "{n} failed.", "{n} failed."));
      if (notDownloaded) parts.push(notDownloaded);
      if (before && after && !spec.runAll && spec.totals !== false) parts.push(`${formatSize(before)} → ${formatSize(after)}.`);
      said = parts.join(" ") || t("Cancelled");
      const download = await sink.close();
      if (download) {
        bar.offer({ url: download.url, name: results.length > 1 ? t(spec.zipName) : download.name }, results.length);
        rememberTool(tool!.path);
        showNext(results, spec.id);
        offerPreviews();
      }
      void showNotes();
    } catch (err) {
      failed ||= total;
      said = friendlyError(err).text;
    } finally {
      running = false;
      hold(false);
      bar.end(said, failed > 0 && !done);
    }
  }

  // ---------------------------------------------------------------- wiring
  const hold = mountPicker((found) => void addInputs(found));
  ui.btnClear.addEventListener("click", () => {
    if (running) return;
    entries = [];
    ui.tbody.replaceChildren();
    changed();
  });
  for (const event of ["input", "change"]) document.querySelector(".controls")!.addEventListener(event, () => bar.changed());

  // Last settings used here, on this device.
  rememberControls(spec.id, [...document.querySelectorAll<HTMLSelectElement | HTMLInputElement>(".controls select, .controls input")]);
  void showNotes();
  return { entries: files, refresh };
}

function uniquePath(path: string, used: Set<string>): string {
  const dot = path.lastIndexOf(".");
  const [base, ext] = dot > path.lastIndexOf("/") + 0 && dot > 0 ? [path.slice(0, dot), path.slice(dot)] : [path, ""];
  let candidate = path;
  for (let n = 2; used.has(candidate.toLowerCase()); n++) candidate = `${base} (${n})${ext}`;
  used.add(candidate.toLowerCase());
  return candidate;
}

/** True when the Cache Storage of the service worker holds `url` (engine downloaded once). */
export async function isCached(url: string): Promise<boolean> {
  if (!("caches" in globalThis)) return false;
  return (await caches.match(url)) !== undefined;
}
