// File sizes as people read them, in the page's language.
import { formatNumber, t } from "./i18n";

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

