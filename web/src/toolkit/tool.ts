// What every single-purpose tool page shares (images/, pdf/, media/): adding files by
// drop, picker or paste, the file list with sizes before and after, running the batch
// one file at a time, the download (one file as itself, several as a zip), the engine
// size note before its first download, and the "Next:" line that hands the results to
// another tool. A page gives its settings and what to do with one file (or with all of
// them at once, for merging); the markup comes from shared/partials.mjs.
import "../style.css";
import "./tool.css";
import { canPickDirectories, fromDataTransfer, fromFileList, type InputFile } from "../files";
import { detect } from "../formats";
import { handFiles, takeFiles } from "../handoff";
import { stem, ZipSink } from "../output";
import { rememberTool } from "../recent";
import { registerServiceWorker } from "../sw";
import { TOOLS, toolsAccepting } from "../tools";
import { formatNumber, href, sizeText, t, tn, translateMessage } from "../i18n";

export interface ToolOutput {
  name: string;
  blob: Blob;
  /** The output is the input unchanged (already as small as it gets, nothing to remove). */
  unchanged?: boolean;
  /** Shown in the Result column instead of the size change. */
  note?: string;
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
  /** One file in, its results out. */
  run?: (file: File, settings: S, progress: Progress) => Promise<ToolOutput[]>;
  /** Every file at once (merging): replaces run. */
  runAll?: (files: File[], settings: S, progress: Progress) => Promise<ToolOutput[]>;
  /** Called when the list changes (to show what was found in the files, enable settings...). */
  listChanged?: (files: File[]) => void;
  /** Size of the engine downloaded on first use, shown until it is cached ("4 MB"). */
  engine?: { size: string; cached: () => Promise<boolean> };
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
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

/** "2.45 MB" ("2,45 Mo" in French). */
export function formatSize(bytes: number): string {
  const n = (value: number, digits: number) => formatNumber(value, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  if (bytes < 1000) return t("{n} B", { n: bytes });
  if (bytes < 1e6) return t("{n} KB", { n: n(bytes / 1e3, bytes < 1e4 ? 1 : 0) });
  if (bytes < 1e9) return t("{n} MB", { n: n(bytes / 1e6, bytes < 1e7 ? 2 : 1) });
  return t("{n} GB", { n: n(bytes / 1e9, 2) });
}

export function sizeChange(before: number, after: number): string {
  const pct = Math.round((1 - after / before) * 100);
  if (pct > 0) return t("{size}, {pct}% smaller", { size: formatSize(after), pct });
  if (pct < 0) return t("{size}, {pct}% bigger", { size: formatSize(after), pct: -pct });
  return formatSize(after);
}

export const extensionOf = (name: string) => {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
};

/** "photo.jpg" + "webp" -> "photo.webp". */
export const renamed = (name: string, ext: string) => `${stem(name)}.${ext}`;

export function mountTool<S>(spec: ToolSpec<S>): { entries: () => File[]; refresh: () => void } {
  registerServiceWorker();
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
  ui.pickFiles.accept = spec.accepts.map((e) => "." + e).join(",");
  if (spec.single) ui.pickFiles.multiple = false;

  let entries: Entry[] = [];
  let nextId = 1;
  let running = false;
  let cancelled = false;
  let downloadUrl: string | null = null;
  let results: { name: string; blob: Blob }[] = [];

  const files = () => entries.map((e) => e.file);

  function setResult(entry: Entry, text: string, cls = ""): void {
    const cell = entry.row.cells[2];
    cell.textContent = text;
    cell.className = cls;
  }

  function addInputs(inputs: InputFile[]): void {
    if (running) return;
    const ok = inputs.filter((i) => spec.accepts.includes(extensionOf(i.file.name)));
    const skipped = inputs.length - ok.length;
    ui.skipped.hidden = skipped === 0;
    ui.skipped.textContent = skipped ? tn(skipped, "{n} file skipped: this tool does not open it.", "{n} files skipped: this tool does not open them.") : "";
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
    if (ok.length) changed();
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
    const cached = await spec.engine.cached().catch(() => false);
    ui.engineNote.hidden = cached;
    ui.engineNote.textContent = t("The first time, this downloads {size}. It then works offline.", { size: sizeText(spec.engine.size) });
  }

  async function run(): Promise<void> {
    if (!entries.length || running) return;
    const settings = spec.settings();
    resetResults();
    running = true;
    cancelled = false;
    ui.btnRun.disabled = ui.btnClear.disabled = true;
    ui.btnCancel.hidden = false;
    const sink = new ZipSink();
    const used = new Set<string>();
    let failed = 0;
    let before = 0;
    let after = 0;
    const total = entries.length;
    const progressOf = (index: number, count: number): Progress => (f) => {
      if (f === null) ui.progress.removeAttribute("value");
      else ui.progress.value = (index + Math.min(1, Math.max(0, f))) / count;
    };
    const store = async (outputs: ToolOutput[], folder: string) => {
      for (const o of outputs) {
        const path = uniquePath(folder ? `${folder}/${o.name}` : o.name, used);
        results.push({ name: path.split("/").pop()!, blob: o.blob });
        after += o.blob.size;
        await sink.write(path, o.blob);
      }
    };
    try {
      if (spec.runAll) {
        entries.forEach((e) => setResult(e, t("Working…")));
        try {
          before = entries.reduce((s, e) => s + e.file.size, 0);
          const outputs = await spec.runAll(files(), settings, progressOf(0, 1));
          await store(outputs, "");
          entries.forEach((e) => setResult(e, t("Done"), "state-done"));
        } catch (err) {
          failed = total;
          entries.forEach((e) => setResult(e, message(err), "state-failed"));
        }
      } else {
        for (const [i, entry] of entries.entries()) {
          if (cancelled) {
            setResult(entry, t("Cancelled"));
            continue;
          }
          setResult(entry, t("Working…"));
          try {
            const outputs = await spec.run!(entry.file, settings, progressOf(i, total));
            entry.outputs = outputs;
            before += entry.file.size;
            await store(outputs, entry.folder);
            const size = outputs.reduce((s, o) => s + o.blob.size, 0);
            const note = outputs.find((o) => o.note)?.note;
            setResult(entry, note ?? (outputs.every((o) => o.unchanged) ? t("Already as small as it gets") : sizeChange(entry.file.size, size)), "state-done");
          } catch (err) {
            failed++;
            setResult(entry, message(err), "state-failed");
          }
          ui.progress.value = (i + 1) / total;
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
      const ok = total - failed;
      const parts = [];
      if (ok) parts.push(spec.runAll ? t("Done.") : tn(ok, "{n} of {total} done.", "{n} of {total} done.", { total }));
      if (failed) parts.push(tn(failed, "{n} failed.", "{n} failed."));
      if (before && after && !spec.runAll && spec.totals !== false) parts.push(`${formatSize(before)} → ${formatSize(after)}.`);
      ui.summary.textContent = parts.join(" ");
      ui.progress.value = 1;
      void showEngineNote();
    } finally {
      running = false;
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
    addInputs(fromFileList(ui.pickFiles.files ?? []));
    ui.pickFiles.value = "";
  });
  if (ui.btnFolder && ui.pickFolder) {
    const folder = ui.pickFolder;
    ui.btnFolder.addEventListener("click", () => folder.click());
    folder.addEventListener("change", () => {
      addInputs(fromFileList(folder.files ?? []));
      folder.value = "";
    });
    void canPickDirectories;
  }
  ui.drop.addEventListener("dragover", (e) => {
    e.preventDefault();
    ui.drop.classList.add("over");
  });
  ui.drop.addEventListener("dragleave", () => ui.drop.classList.remove("over"));
  ui.drop.addEventListener("drop", async (e) => {
    e.preventDefault();
    ui.drop.classList.remove("over");
    if (e.dataTransfer) addInputs(await fromDataTransfer(e.dataTransfer));
  });
  // A file dropped beside the zone must not open in the tab instead.
  window.addEventListener("dragover", (e) => e.preventDefault());
  window.addEventListener("drop", (e) => e.preventDefault());
  document.addEventListener("paste", (e) => {
    const pasted = [...(e.clipboardData?.files ?? [])];
    if (pasted.length) addInputs(fromFileList(pasted));
  });
  ui.btnClear.addEventListener("click", () => {
    if (running) return;
    entries = [];
    ui.tbody.replaceChildren();
    changed();
  });
  ui.btnRun.addEventListener("click", () => void run());
  ui.btnCancel.addEventListener("click", () => {
    cancelled = true;
    ui.btnCancel.hidden = true;
  });
  ui.btnRun.textContent = verb;

  void takeFiles(location.pathname).then(addInputs);
  void showEngineNote();
  return { entries: files, refresh: changed };
}

function message(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  const translated = translateMessage(text);
  return translated.length > 140 ? translated.slice(0, 137) + "…" : translated || t("Failed");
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
