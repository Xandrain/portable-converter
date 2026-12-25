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

/** "946 KB, −61%": short enough for a phone. */
export function sizeChange(before: number, after: number): string {
  const pct = Math.round((after / before - 1) * 100);
  if (!pct) return formatSize(after);
  return t("{size}, {change}%", { size: formatSize(after), change: `${pct < 0 ? "−" : "+"}${Math.abs(pct)}` });
}

