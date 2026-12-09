import { FAMILIES, FORMATS, type Family, type Format } from "./spec";
import { t } from "./i18n";

const BY_ID = new Map(FORMATS.map((f) => [f.id, f]));
// "agif" (animated GIF output) shares the .gif extension: a .gif input is the image.
const BY_EXTENSION = new Map<string, Format>();
for (const f of FORMATS) {
  for (const ext of f.extensions) {
    if (!BY_EXTENSION.has(ext)) BY_EXTENSION.set(ext, f);
  }
}

export function getFormat(id: string): Format {
  const f = BY_ID.get(id);
  if (!f) throw new Error(`unknown format: ${id}`);
  return f;
}

export function isFormat(id: string): boolean {
  return BY_ID.has(id);
}

/** Input format of a file name from its extension, or null. */
export function detect(name: string): Format | null {
  const base = name.split(/[\\/]/).pop() ?? "";
  const dot = base.lastIndexOf(".");
  if (dot <= 0) return null; // no extension, or a hidden file such as ".gif"
  return BY_EXTENSION.get(base.slice(dot + 1).toLowerCase()) ?? null;
}

/** Display order index (same order as the desktop app). */
export function orderKey(id: string): number {
  return FORMATS.findIndex((f) => f.id === id);
}

export function outputExtension(id: string): string {
  return "." + getFormat(id).extensions[0];
}

export function displayName(f: Format): string {
  return `${f.id.toUpperCase()} - ${t(f.label)}`;
}

export function familyLabel(family: Family): string {
  const label = FAMILIES.find((f) => f.id === family)?.label;
  return label ? t(label) : family;
}
