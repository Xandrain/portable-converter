// Collecting input files: drag and drop (files and folders), file picker, folder picker.
import { detect } from "./formats";

export interface InputFile {
  file: File;
  /** Folder of the file relative to what was dropped or chosen, with "/" ("" at the top). */
  folder: string;
}

function parentOf(path: string): string {
  const i = path.lastIndexOf("/");
  return i < 0 ? "" : path.slice(0, i);
}

/** Keep the files the converter knows, and drop files of subfolders unless asked. */
export function filterInputs(files: InputFile[], includeSubfolders: boolean): InputFile[] {
  return files.filter((f) => detect(f.file.name) !== null && (includeSubfolders || depth(f.folder) <= 1));
}

/** 0 for a dropped file, 1 for a file directly in a dropped folder, 2+ in subfolders. */
function depth(folder: string): number {
  return folder ? folder.split("/").length : 0;
}

/** Files of an <input type="file"> (with or without webkitdirectory). */
export function fromFileList(list: FileList | File[]): InputFile[] {
  return [...list].map((file) => ({ file, folder: parentOf(file.webkitRelativePath || "") }));
}

/** Files of a drop, walking dropped folders. */
export async function fromDataTransfer(dt: DataTransfer): Promise<InputFile[]> {
  const entries = [...dt.items]
    .filter((item) => item.kind === "file")
    .map((item) => item.webkitGetAsEntry())
    .filter((e): e is FileSystemEntry => e !== null);
  if (!entries.length) return fromFileList(dt.files);
  const out: InputFile[] = [];
  for (const entry of entries) await walkEntry(entry, "", out);
  return out;
}

async function walkEntry(entry: FileSystemEntry, folder: string, out: InputFile[]): Promise<void> {
  if (entry.isFile) {
    const file = await new Promise<File>((resolve, reject) =>
      (entry as FileSystemFileEntry).file(resolve, reject),
    );
    out.push({ file, folder });
    return;
  }
  const dir = entry as FileSystemDirectoryEntry;
  const sub = folder ? `${folder}/${dir.name}` : dir.name;
  const reader = dir.createReader();
  // readEntries returns the entries in chunks: call it until it returns none.
  for (;;) {
    const chunk = await new Promise<FileSystemEntry[]>((resolve, reject) =>
      reader.readEntries(resolve, reject),
    );
    if (!chunk.length) break;
    for (const child of chunk) await walkEntry(child, sub, out);
  }
}

/** Folder picker of Chromium browsers (File System Access API), or null elsewhere. */
export function canPickDirectories(): boolean {
  return typeof (globalThis as { showDirectoryPicker?: unknown }).showDirectoryPicker === "function";
}
