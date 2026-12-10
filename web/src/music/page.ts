// Small helpers shared by the music tools: elements, one-file drop zone, downloads.
import { dropAnywhere } from "../drop";
import { fromFileList } from "../files";
import { takeFiles } from "../handoff";

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

/**
 * One file at a time: dropped anywhere on the page, chosen with the button, pasted, or
 * handed over by another page of the site (handoff.ts).
 */
export function oneFile(zone: HTMLElement, button: HTMLButtonElement, picker: HTMLInputElement, onFile: (file: File) => void): void {
  button.addEventListener("click", () => picker.click());
  picker.addEventListener("change", () => {
    const f = picker.files?.[0];
    picker.value = "";
    if (f) onFile(f);
  });
  dropAnywhere(zone, (files) => files[0] && onFile(files[0].file));
  document.addEventListener("paste", (e) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest("input, textarea, select")) return;
    const f = e.clipboardData?.files[0];
    if (f) {
      e.preventDefault();
      onFile(fromFileList([f])[0].file);
    }
  });
  void takeFiles(location.pathname).then((files) => files[0] && onFile(files[0].file));
}

/** Saves `data` as a file (an <a download> on a blob URL). */
export function save(data: string | Uint8Array, name: string, type: string): void {
  const url = URL.createObjectURL(new Blob([typeof data === "string" ? data : new Uint8Array(data)], { type }));
  const a = el("a", { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** "Clair de lune.musicxml" -> "Clair de lune". */
export const stemOf = (name: string) => name.replace(/\.[^.]+$/, "") || "score";
