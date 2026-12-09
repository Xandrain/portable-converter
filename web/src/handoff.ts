// Files dropped on the hub travel to the tool chosen there without a second drop: the
// hub keeps them in this browser's IndexedDB, the tool page takes them when it opens.
// They never leave the device, and are dropped after a few minutes if no page takes them.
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

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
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
  await run("readwrite", (store) => store.put(value, KEY));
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
    return Date.now() - value.at < MAX_AGE_MS ? value.files : [];
  } catch {
    return [];
  }
}
