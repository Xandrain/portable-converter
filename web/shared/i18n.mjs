// Languages of haineaux.com/tools. English pages live at /tools/..., French pages at
// /tools/fr/... with the same path after the prefix. Plain JavaScript so that the build
// (shared/partials.mjs, cloudflare/post-build.mjs), the head script (public/theme.js has
// its own copy of the two path rules) and the pages (src/i18n.ts) agree.

export const LANGS = ["en", "fr"];
export const DEFAULT_LANG = "en";
export const LANG_NAMES = { en: "English", fr: "Français" };

/** Language of a page path: "/tools/fr/pdf/merge/" -> "fr". */
export const langOfPath = (pathname) => (/^\/tools\/fr(?:\/|$)/.test(pathname) ? "fr" : "en");

/** The English path of any page path: "/tools/fr/pdf/merge/" -> "/tools/pdf/merge/". */
export const basePath = (path) => path.replace(/^\/tools\/fr(?:\/|$)/, "/tools/");

/**
 * Path of a page in `lang`: "/tools/pdf/merge/" -> "/tools/fr/pdf/merge/" in French.
 * Only pages change (paths under /tools/ that end with "/", before "?" or "#"): files such
 * as /tools/site.css, /tools/assets/... or /tools/licenses/gpl-3.0.txt are shared, and so
 * are the engines (/tools/engines/...).
 */
export function localize(path, lang) {
  const en = basePath(path);
  if (lang === DEFAULT_LANG || !isPage(en)) return en;
  return en.replace(/^\/tools\//, `/tools/${lang}/`);
}

/** A page of the site, as opposed to a file. */
export function isPage(path) {
  if (!path.startsWith("/tools/") || path.startsWith("/tools/engines/")) return false;
  const pathname = path.split(/[?#]/)[0];
  return pathname.endsWith("/");
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * The EN · FR switch of the site bar, for the page at `path` (any language) shown in
 * `lang`. Plain links, so that it works without JavaScript and search engines follow
 * them; public/theme.js remembers the choice when one is clicked.
 */
export function langSwitch(path, lang) {
  const label = lang === "fr" ? "Langue" : "Language";
  const other = LANGS.find((l) => l !== lang) ?? DEFAULT_LANG;
  const title = lang === "fr" ? "Read this page in English" : "Lire cette page en français";
  const globe = '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.3" d="M8 1.6a6.4 6.4 0 1 0 0 12.8A6.4 6.4 0 0 0 8 1.6zM1.6 8h12.8M8 1.6c-1.8 1.8-2.6 4-2.6 6.4s.8 4.6 2.6 6.4c1.8-1.8 2.6-4 2.6-6.4S9.8 3.4 8 1.6z"/></svg>';
  return `<nav class="lang-switch" aria-label="${label}"><a class="button theme-toggle" href="${esc(localize(path, other))}" hreflang="${other}" lang="${other}" data-lang="${other}" title="${title}">${globe}<span>${LANG_NAMES[other]}</span></a></nav>`;
}

/** The <link rel="alternate" hreflang> tags of the page at `path`. */
export function alternates(path, origin) {
  const links = LANGS.map((l) => `<link rel="alternate" hreflang="${l}" href="${origin}${esc(localize(path, l))}" />`);
  links.push(`<link rel="alternate" hreflang="x-default" href="${origin}${esc(localize(path, DEFAULT_LANG))}" />`);
  return links.join("\n    ");
}

/**
 * French typography: a narrow no-break space before ; ! ? and a no-break space before :
 * and inside « », so that they never start a line. Applied to every French string, which
 * are written with plain spaces. "http://" and times such as "1:30" have no space before
 * the colon and are left alone.
 */
export function frenchTypography(text) {
  return text
    .replace(/ ([;!?])/g, " $1")
    .replace(/ :/g, " :")
    .replace(/« /g, "« ")
    .replace(/ »/g, " »");
}
