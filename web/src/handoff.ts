// Files dropped on the hub travel to the tool chosen there without a second drop: the
// hub keeps them in this browser's IndexedDB, the tool page takes them when it opens.
// They never leave the device. A page only takes the files meant for it; files that no page
// took are erased by the first page of /tools opened more than 5 minutes later (open.ts).
import type { InputFile } from "./files";

const DB = "haineaux-tools";
const STORE = "handoff";
const KEY = "files";
const MAX_AGE_MS = 5 * 60 * 1000;

interface Handoff {
  target: string;
  at: number;
  files: InputFile[];
}

const fresh = (value: Handoff) => Date.now() - value.at < MAX_AGE_MS;

/** `create`: false only opens a database that exists, so that looking leaves nothing behind. */
function open(create: boolean): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => {
      if (create) request.result.createObjectStore(STORE);
      else request.transaction!.abort();
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>, create = false): Promise<T> {
  const db = await open(create);
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = action(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

/** Keep `files` for the page at `target` (a path such as /tools/converters/). */
export async function handFiles(target: string, files: InputFile[]): Promise<void> {
  const value: Handoff = { target, at: Date.now(), files };
  await run("readwrite", (store) => store.put(value, KEY), true);
}

/** Erases files handed over more than 5 minutes ago, whatever page they were for. */
export async function dropStaleFiles(): Promise<void> {
  if (!("indexedDB" in globalThis)) return;
  try {
    const value = await run<Handoff | undefined>("readonly", (store) => store.get(KEY));
    if (value && !fresh(value)) await run("readwrite", (store) => store.delete(KEY));
  } catch {
    // No database: nothing was handed over in this browser.
  }
}

/** The files handed to this page, once; [] when there are none. */
export async function takeFiles(pathname: string): Promise<InputFile[]> {
  if (!("indexedDB" in globalThis)) return [];
  try {
    const value = await run<Handoff | undefined>("readonly", (store) => store.get(KEY));
    if (!value) return [];
    const target = new URL(value.target, location.origin).pathname;
    if (target !== pathname) return [];
    await run("readwrite", (store) => store.delete(KEY));
    return fresh(value) ? value.files : [];
  } catch {
    return [];
  }
}
