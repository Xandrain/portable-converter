// Language of the page (<html lang>, set by the build: /tools/fr/... pages are French) and
// its strings. Source code is written in English: t("Choose files…") gives the French
// text from i18n/fr.mjs on French pages. A missing French text falls back to the English
// one; test/i18n.test.ts checks that every t() string of src/ has its translation.
import { FR } from "../i18n/fr.mjs";
import { frenchTypography, localize, type Lang } from "../shared/i18n.mjs";

export type { Lang };

function pageLang(): Lang {
  const doc = (globalThis as { document?: Document }).document;
  return doc?.documentElement.lang === "fr" ? "fr" : "en";
}

/** "en" or "fr". In a worker (no document) and in tests: "en". */
export const LANG: Lang = pageLang();

const cache = new Map<string, string>();

function french(en: string): string {
  let fr = cache.get(en);
  if (fr === undefined) {
    const raw = FR[en];
    if (raw === undefined && import.meta.env?.DEV) console.warn(`No French text for: ${en}`);
    fr = raw === undefined ? en : frenchTypography(raw);
    cache.set(en, fr);
  }
  return fr;
}

/**
 * The text of `en` in the page's language, with {name} placeholders filled in:
 * t("{n} of {total} done.", { n: 2, total: 5 }).
 */
export function t(en: string, vars?: Record<string, string | number>): string {
  let text = LANG === "fr" ? french(en) : en;
  if (vars) text = text.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? formatValue(vars[name]) : m));
  return text;
}

/**
 * Singular or plural by `n`: tn(n, "{n} file", "{n} files"). Both forms are keys of
 * i18n/fr.mjs, whose French text is "singulier|pluriel": French uses the singular for 0
 * and 1, English for 1 only.
 */
export function tn(n: number, one: string, other: string, vars?: Record<string, string | number>): string {
  const text = t(n === 1 ? one : other, { n, ...vars });
  if (LANG !== "fr" || !text.includes("|")) return text;
  const [singular, plural] = text.split("|");
  return Math.abs(n) < 2 ? singular : plural;
}

/**
 * t() for a word whose French depends on what it qualifies: the key "<en>@<context>" of
 * i18n/fr.mjs when there is one ("Original@settings": "D’origine"), else t(en).
 */
export function tx(en: string, context: string): string {
  return LANG === "fr" && FR[`${en}@${context}`] !== undefined ? t(`${en}@${context}`) : t(en);
}

/** Path of a page of the site in the page's language: href("/tools/pdf/merge/"). */
export const href = (path: string): string => localize(path, LANG);

/** A number as written in the page's language: 2.5 -> "2,5" in French. */
export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
  return value.toLocaleString(LANG === "fr" ? "fr-FR" : "en-US", { useGrouping: false, ...options });
}

/** Seconds as people write them: 10 -> "0:10", 62.5 -> "1:02.5" ("1:02,5" in French), 3723 -> "1:02:03". */
export function timeText(seconds: number): string {
  const tenths = Math.round(seconds * 10);
  const minutes = Math.floor(tenths / 600);
  const rest = formatNumber((tenths % 600) / 10, { minimumIntegerDigits: 2, maximumFractionDigits: 1 });
  return minutes < 60 ? `${minutes}:${rest}` : `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}:${rest}`;
}

const formatValue = (v: string | number) => (typeof v === "number" && !Number.isInteger(v) ? formatNumber(v) : String(v));

/** "a, b and c" / "a, b et c". */
export function list(items: string[]): string {
  if (items.length < 2) return items.join("");
  return `${items.slice(0, -1).join(", ")} ${t("and")} ${items.at(-1)}`;
}

/**
 * A size written in English in the code ("1.4 MB", "136 MB (Pandoc and LibreOffice)") in
 * the page's language: "1,4 Mo", "136 Mo (Pandoc et LibreOffice)".
 */
export function sizeText(en: string): string {
  const text = t(en);
  if (LANG !== "fr") return text;
  return text.replace(/(\d)\.(\d)/g, "$1,$2").replace(/\b([KMG])B\b/g, "$1o");
}

/**
 * An error or status message that comes from a worker in English, in the page's
 * language: an exact key of i18n/fr.mjs, or a key ending in "{details}" whose start the
 * message has ("pdf2docx could not convert this PDF: {details}"). Anything else stays
 * as it is (messages of the engines themselves).
 */
export function translateMessage(message: string): string {
  if (LANG === "en" || !message) return message;
  if (FR[message] !== undefined) return t(message);
  for (const key of Object.keys(FR)) {
    if (!key.endsWith("{details}")) continue;
    const prefix = key.slice(0, -"{details}".length);
    if (message.startsWith(prefix)) return t(key, { details: message.slice(prefix.length) });
  }
  return message;
}
