// Where converted files go: a folder chosen by the user (Chromium browsers), or a zip
// that is downloaded at the end of the batch (every browser).
import { Zip, ZipPassThrough } from "fflate";
import { outputExtension } from "./formats";
import type { OutputFile, Task } from "./engines/types";
import { t } from "./i18n";

export interface Download {
  url: string;
  name: string;
}

export interface OutputSink {
  /** Where the files went, for the person ("folder Photos"); "" for a download, which has its button. */
  readonly label: string;
  write(path: string, data: Blob): Promise<void>;
  /** Called once when the batch is over; returns what to download, if anything. */
  close(): Promise<Download | null>;
}

/** Name of a task's output without extension: the source name minus its extension. */
export function stem(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
}

/** Page file names like pdftoppm: numbers padded to the digits of the page count. */
export function pageName(base: string, page: number, pages: number, ext: string): string {
  return `${base}-${String(page).padStart(String(pages).length, "0")}${ext}`;
}

/**
 * Paths of a task's outputs inside the sink. A single output keeps the source's
 * folder and name with the new extension; several outputs (PDF or TIFF pages) go in a
 * folder named after the source. Names already used get " (2)", " (3)"...
 */
export function outputPaths(task: Task, outputs: OutputFile[], used: Set<string>): string[] {
  const base = task.folder ? `${task.folder}/` : "";
  if (outputs.length === 1) {
    return [unique(`${base}${stem(task.file.name)}`, outputExtension(task.outputFormat), used)];
  }
  const folder = unique(`${base}${stem(task.file.name)}`, "", used);
  return outputs.map((o) => `${folder}/${o.name}`);
}

function unique(stemPath: string, ext: string, used: Set<string>): string {
  let candidate = stemPath + ext;
  for (let n = 2; used.has(candidate.toLowerCase()); n++) candidate = `${stemPath} (${n})${ext}`;
  used.add(candidate.toLowerCase());
  return candidate;
}

/**
 * Downloads the results: a single converted file as itself, several as one zip
 * (keeping the folders of the source files).
 */
export class ZipSink implements OutputSink {
  readonly label = "";
  private readonly parts: (Uint8Array | Blob)[] = [];
  private first: { path: string; data: Blob } | null = null;
  private count = 0;
  private readonly zip: Zip;
  private done: Promise<void>;
  /** The file being added, until the zip has it, and the bytes of it that go through. */
  private file: Blob | null = null;
  private bytes: Uint8Array | null = null;

  constructor() {
    let resolve!: () => void;
    let reject!: (e: Error) => void;
    this.done = new Promise((res, rej) => {
      resolve = res;
      reject = rej;
    });
    this.zip = new Zip((err, chunk, final) => {
      if (err) return reject(err);
      // The bytes of a file only go through for their checksum: the zip takes the file itself,
      // which is then not in memory twice.
      if (chunk !== this.bytes) this.parts.push(chunk);
      else if (this.file) {
        this.parts.push(this.file);
        this.file = null;
      }
      if (final) resolve();
    });
  }

  private chain: Promise<void> = Promise.resolve();

  write(path: string, data: Blob): Promise<void> {
    this.count++;
    if (this.count === 1) this.first = { path, data };
    // One entry at a time: jobs finish in any order, a zip is written in sequence.
    this.chain = this.chain.then(() => this.add(path, data));
    return this.chain;
  }

  private async add(path: string, data: Blob): Promise<void> {
    // Converted media is already compressed: store it, do not deflate it again.
    const entry = new ZipPassThrough(path);
    this.zip.add(entry);
    this.file = data;
    const reader = data.stream().getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      entry.push((this.bytes = value));
    }
    this.bytes = null;
    entry.push(new Uint8Array(0), true);
  }

  async close(): Promise<Download | null> {
    await this.chain;
    this.zip.end();
    await this.done;
    if (this.count === 0) return null;
    if (this.count === 1 && this.first) {
      const name = this.first.path.split("/").pop() as string;
      return { url: URL.createObjectURL(this.first.data), name };
    }
    const blob = new Blob(this.parts as BlobPart[], { type: "application/zip" });
    return { url: URL.createObjectURL(blob), name: t("converted.zip") };
  }
}

export class DirectorySink implements OutputSink {
  readonly label: string;

  constructor(private readonly root: FileSystemDirectoryHandle) {
    this.label = t("folder {name}", { name: root.name });
  }

  async write(path: string, data: Blob): Promise<void> {
    const parts = path.split("/");
    const name = parts.pop() as string;
    let dir = this.root;
    for (const part of parts) dir = await dir.getDirectoryHandle(part, { create: true });
    // Never overwrite a file already in the folder: "photo (2).jpg" instead.
    const dot = name.lastIndexOf(".");
    const [base, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
    let candidate = name;
    for (let n = 2; await exists(dir, candidate); n++) candidate = `${base} (${n})${ext}`;
    const handle = await dir.getFileHandle(candidate, { create: true });
    const writable = await handle.createWritable();
    await data.stream().pipeTo(writable);
  }

  async close(): Promise<Download | null> {
    return null;
  }
}

async function exists(dir: FileSystemDirectoryHandle, name: string): Promise<boolean> {
  try {
    await dir.getFileHandle(name);
    return true;
  } catch {
    return false;
  }
}
