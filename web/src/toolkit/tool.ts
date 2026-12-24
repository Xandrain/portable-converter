// What every single-purpose tool page shares (images/, pdf/, media/): adding files by
// drop, picker or paste, the file list with sizes before and after, running the batch
// one file at a time, the download (one file as itself, several as a zip), the engine
// size note before its first download, and the "Next:" line that hands the results to
// another tool. A page gives its settings and what to do with one file (or with all of
// them at once, for merging); the markup comes from shared/partials.mjs.
import "../style.css";
import "./tool.css";
import { fromFileList, type InputFile } from "../files";
import { dropAnywhere } from "../drop";
import { Eta } from "../eta";
import { BadSetting, FileErrors, friendlyError, isDownload } from "../errors";
import { heavyNote, largeFileNote, unsupportedBrowser } from "../limits";
import { CAN_PICK_FOLDER } from "../device";
import { shareBeside } from "../share";
import { rememberControls } from "../remember";
import { identify } from "../sniff";
import { detect } from "../formats";
import { handFiles, takeFiles } from "../handoff";
import { stem, ZipSink } from "../output";
import { rememberTool } from "../recent";
import { openPage } from "../open";
import { keepOffline } from "../sw";
import { TOOLS, toolsAccepting } from "../tools";
import { href, sizeText, t, tn } from "../i18n";
import { orCancelled } from "../worker";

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

export type Progress = (fraction: number | null) => void;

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
  /** Size of the engine downloaded on first use, shown until it is cached ("4 MB"). */
  engine?: { size: string; cached: () => Promise<boolean> };
  /** The engine needs much memory: phones and tablets are told it may stop. */
  heavy?: boolean;
  /** After a run: each input with its results (before/after preview). */
  finished?: (results: { file: File; outputs: ToolOutput[] }[]) => void;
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
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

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
    drop: $("drop"),
    btnFiles: $<HTMLButtonElement>("btn-files"),
    btnFolder: document.getElementById("btn-folder") as HTMLButtonElement | null,
    pickFiles: $<HTMLInputElement>("pick-files"),
    pickFolder: document.getElementById("pick-folder") as HTMLInputElement | null,
    skipped: $("skipped"),
    filesTitle: $("files-title"),
    btnClear: $<HTMLButtonElement>("btn-clear"),
    tbody: $<HTMLTableElement>("table").tBodies[0],
    engineNote: $("engine-note"),
    progress: $<HTMLProgressElement>("progress"),
    summary: $("summary"),
    btnRun: $<HTMLButtonElement>("btn-run"),
    btnCancel: $<HTMLButtonElement>("btn-cancel"),
    download: $<HTMLAnchorElement>("download"),
    next: $("next"),
  };
  const verb = ui.btnRun.textContent ?? t("Run");
  // Time left, under the progress bar. Not announced: it changes every second.
  const etaLine = el("p", { className: "eta", hidden: true });
  ui.progress.after(etaLine);
  const showEta = (text: string) => {
    etaLine.textContent = text;
    etaLine.hidden = !text;
  };
  ui.pickFiles.accept = spec.accepts.map((e) => "." + e).join(",");
  if (spec.single) ui.pickFiles.multiple = false;

  let entries: Entry[] = [];
  let nextId = 1;
  let running = false;
  let cancel = new AbortController();
  let checking = Promise.resolve();
  let downloadUrl: string | null = null;
  let results: { name: string; blob: Blob }[] = [];

  const files = () => entries.map((e) => e.file);

  function setResult(entry: Entry, text: string, cls = "", details = ""): void {
    const cell = entry.row.cells[2];
    cell.replaceChildren(text);
    showCaution(entry);
    cell.className = cls;
    cell.title = details;
  }

  function showCaution(entry: Entry): void {
    const cell = entry.row.cells[2];
    const caution = entry.outputs?.[0]?.caution ?? entry.caution;
    cell.querySelector(".caution")?.remove();
    if (caution) cell.append(el("div", { className: "caution" }, caution));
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
      const remove = el("button", { type: "button", className: "link", textContent: "×", title: t("Remove from the list") });
      remove.setAttribute("aria-label", t("Remove {name}", { name: input.file.name }));
      const name = el("td", { className: "name" }, input.file.name);
      if (input.folder) name.append(el("div", { className: "folder" }, input.folder));
      const buttons = el("td", { className: "row-buttons" });
      const row = el("tr", {}, name, el("td", {}, formatSize(input.file.size)), el("td"), buttons);
      const entry: Entry = { id: nextId++, file: input.file, folder: input.folder, row };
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
          buttons.append(move);
        }
      }
      buttons.append(remove);
      remove.addEventListener("click", () => {
        if (running) return;
        entries = entries.filter((e) => e !== entry);
        row.remove();
        changed();
      });
      entries.push(entry);
      ui.tbody.append(row);
    }
    if (!ok.length) return;
    void keepOffline();
    changed();
    if (spec.check) checking = checking.then(checkFiles);
  }

  function resetResults(): void {
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    downloadUrl = null;
    results = [];
    ui.download.hidden = true;
    ui.next.hidden = true;
    ui.progress.value = 0;
    ui.summary.textContent = "";
    spec.finished?.([]);
    for (const e of entries) {
      e.outputs = undefined;
      setResult(e, "");
    }
  }

  function changed(): void {
    resetResults();
    const n = entries.length;
    ui.filesTitle.textContent = n ? tn(n, "{n} file", "{n} files") : t("No files");
    ui.btnClear.disabled = !n || running;
    ui.btnRun.disabled = !n || running;
    spec.listChanged?.(files());
    void showEngineNote();
  }

  async function showEngineNote(): Promise<void> {
    if (!spec.engine) return;
    // Only worth a line when the wait is noticeable: from 5 MB.
    const mb = Number(/([\d.]+)\s*MB/.exec(spec.engine.size)?.[1] ?? 0);
    const cached = mb < 5 || (await spec.engine.cached().catch(() => false));
    const notes = [cached ? "" : t("The first time, this downloads {size}. It then works offline.", { size: sizeText(spec.engine.size) }), spec.heavy ? heavyNote() : ""].filter(Boolean);
    ui.engineNote.hidden = !notes.length;
    ui.engineNote.textContent = notes.join(" ");
  }

  async function run(): Promise<void> {
    if (!entries.length || running) return;
    let settings: ReturnType<typeof spec.settings>;
    try {
      settings = spec.settings();
    } catch (err) {
      ui.summary.textContent = friendlyError(err).text;
      // Without scrolling: on a phone, the message by the button would leave the screen.
      if (err instanceof BadSetting) err.field?.focus({ preventScroll: true });
      return;
    }
    resetResults();
    running = true;
    cancel = new AbortController();
    ui.btnRun.disabled = ui.btnClear.disabled = true;
    ui.btnCancel.hidden = false;
    const sink = new ZipSink();
    const used = new Set<string>();
    let done = 0;
    let failed = 0;
    /** What to say by the button too: no file is at fault. */
    let notDownloaded = "";
    let merged = "";
    let before = 0;
    let after = 0;
    const total = entries.length;
    // Before the engine is downloaded, so that it is kept.
    await keepOffline();
    const eta = new Eta();
    const { signal } = cancel;
    const progressOf = (index: number, count: number): Progress => (f) => {
      if (signal.aborted) return;
      if (f === null) ui.progress.removeAttribute("value");
      else {
        ui.progress.value = (index + Math.min(1, Math.max(0, f))) / count;
        showEta(eta.text(ui.progress.value));
      }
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
          entries.forEach((e) => setResult(e, t("Done"), "state-done"));
          merged = [t("Done."), outputs.find((o) => o.note)?.note ?? ""].join(" ").trim();
        } catch (err) {
          if (signal.aborted) entries.forEach((e) => setResult(e, t("Cancelled")));
          else {
            const { text, details } = friendlyError(err);
            if (isDownload(err)) notDownloaded = text;
            // Only the files at fault are marked, when that is known.
            const faults = err instanceof FileErrors ? err.files : new Map(entries.map((_, i) => [i, text]));
            failed = faults.size;
            entries.forEach((e, i) => setResult(e, faults.get(i) ?? "", faults.has(i) ? "state-failed" : "", details));
          }
        }
      } else {
        for (const [i, entry] of entries.entries()) {
          if (signal.aborted) {
            setResult(entry, t("Cancelled"));
            continue;
          }
          setResult(entry, t("Working…"));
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
            setResult(entry, note ?? (outputs.every((o) => o.unchanged) ? t("Already as small as it gets") : partial ? formatSize(size) : sizeChange(entry.file.size, size)), "state-done");
          } catch (err) {
            if (signal.aborted) {
              setResult(entry, t("Cancelled"));
              continue;
            }
            failed++;
            const { text, details } = friendlyError(err, entry.file);
            if (isDownload(err)) notDownloaded = text;
            setResult(entry, text, "state-failed", details);
          }
          ui.progress.value = (i + 1) / total;
          showEta(eta.text(ui.progress.value));
        }
      }
      const download = await sink.close();
      if (download) {
        downloadUrl = download.url;
        ui.download.href = download.url;
        ui.download.download = results.length > 1 ? t(spec.zipName) : download.name;
        ui.download.textContent = results.length > 1 ? t("Download {n} files (zip)", { n: results.length }) : t("Download");
        ui.download.hidden = false;
        rememberTool(tool!.path);
        showNext();
      }
      spec.finished?.(entries.filter((e) => e.outputs).map((e) => ({ file: e.file, outputs: e.outputs! })));
      const parts = [];
      if (spec.runAll) parts.push(...(merged ? [merged] : []));
      else if (done) parts.push(tn(done, "{n} of {total} done.", "{n} of {total} done.", { total }));
      if (failed) parts.push(tn(failed, "{n} failed.", "{n} failed."));
      if (notDownloaded) parts.push(notDownloaded);
      if (before && after && !spec.runAll && spec.totals !== false) parts.push(`${formatSize(before)} → ${formatSize(after)}.`);
      ui.summary.textContent = parts.join(" ") || t("Cancelled");
      ui.progress.value = 1;
      void showEngineNote();
    } finally {
      running = false;
      showEta("");
      ui.btnCancel.hidden = true;
      ui.btnRun.disabled = ui.btnClear.disabled = !entries.length;
    }
  }

  /** "Next:" the other tools that open what this one made; the results go along. */
  function showNext(): void {
    const formats = new Set(results.map((r) => detect(r.name)?.id).filter((f): f is string => !!f));
    if (formats.size !== 1) return;
    const [format] = formats;
    const others = toolsAccepting(format).filter((t) => t.id !== tool!.id && t.id !== "converter").slice(0, 3);
    const links: HTMLAnchorElement[] = others.map((t) => el("a", { href: t.path }, t.name));
    links.push(el("a", { href: href("/tools/converters/") }, t("Convert to another format")));
    for (const link of links) {
      link.addEventListener("click", async (event) => {
        event.preventDefault();
        const handed = results.map((r) => ({ file: new File([r.blob], r.name, { type: r.blob.type }), folder: "" }));
        await handFiles(link.pathname, handed).catch(() => undefined);
        location.assign(link.href);
      });
    }
    ui.next.replaceChildren(`${t("Next:")} `);
    links.forEach((l, i) => ui.next.append(l, i < links.length - 1 ? " · " : ""));
    ui.next.hidden = false;
  }

  // ---------------------------------------------------------------- wiring
  ui.btnFiles.addEventListener("click", () => ui.pickFiles.click());
  ui.pickFiles.addEventListener("change", () => {
    void addInputs(fromFileList(ui.pickFiles.files ?? []));
    ui.pickFiles.value = "";
  });
  shareBeside(ui.download);
  // Phones whose file picker cannot open a folder: the button would open single files.
  if (ui.btnFolder && !CAN_PICK_FOLDER) ui.btnFolder.hidden = true;
  if (ui.btnFolder && ui.pickFolder) {
    const folder = ui.pickFolder;
    ui.btnFolder.addEventListener("click", () => folder.click());
    folder.addEventListener("change", () => {
      void addInputs(fromFileList(folder.files ?? []));
      folder.value = "";
    });
  }
  dropAnywhere(ui.drop, (found) => void addInputs(found));
  document.addEventListener("paste", (e) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest("input, textarea")) return;
    const pasted = [...(e.clipboardData?.files ?? [])];
    if (pasted.length) {
      e.preventDefault();
      void addInputs(fromFileList(pasted));
    }
  });
  ui.btnClear.addEventListener("click", () => {
    if (running) return;
    entries = [];
    ui.tbody.replaceChildren();
    changed();
  });
  ui.btnRun.addEventListener("click", () => void run());
  ui.btnCancel.addEventListener("click", () => {
    cancel.abort();
    ui.btnCancel.hidden = true;
  });
  ui.btnRun.textContent = verb;

  if (unsupportedBrowser()) {
    ui.btnFiles.disabled = true;
    if (ui.btnFolder) ui.btnFolder.disabled = true;
    ui.skipped.textContent = t("This browser can't run this tool. Use a recent Chrome, Edge, Firefox or Safari.");
    ui.skipped.hidden = false;
  }
  // Last settings used here, on this device.
  rememberControls(spec.id, [...document.querySelectorAll<HTMLSelectElement | HTMLInputElement>(".controls select, .controls input")]);
  void takeFiles(location.pathname).then(addInputs);
  void showEngineNote();
  return { entries: files, refresh: changed };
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
