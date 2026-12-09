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
  const fr = lang === "fr";
  const label = fr ? "Langue" : "Language";
  const items = LANGS.map((l) => {
    const current = l === lang ? ' aria-current="true"' : "";
    return `<li><a href="${esc(localize(path, l))}" hreflang="${l}" lang="${l}" data-lang="${l}"${current}>${FLAGS[l]}<span>${l.toUpperCase()}</span><small>${LANG_NAMES[l]}</small></a></li>`;
  }).join("");
  return `<nav class="lang-switch" aria-label="${label}"><details><summary class="button theme-toggle" title="${fr ? "Changer de langue" : "Change language"}" aria-label="${lang.toUpperCase()}, ${fr ? "langue\u00a0:" : "language:"} ${LANG_NAMES[lang]}">${FLAGS[lang]}<span>${lang.toUpperCase()}</span>${CHEVRON}</summary><ul class="lang-menu">${items}</ul></details></nav>`;
}

/* Flags drawn in SVG: emoji flags do not show on Windows. */
const FLAGS = {
  en: '<svg class="flag" viewBox="0 0 60 30" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><clipPath id="flag-uk"><path d="M30 15h30v15zv15H0zH0V0zV0h30z"/></clipPath><path d="M0 0v30h60V0z" fill="#012169"/><path d="M0 0l60 30m0-30L0 30" stroke="#fff" stroke-width="6"/><path d="M0 0l60 30m0-30L0 30" clip-path="url(#flag-uk)" stroke="#C8102E" stroke-width="4"/><path d="M30 0v30M0 15h60" stroke="#fff" stroke-width="10"/><path d="M30 0v30M0 15h60" stroke="#C8102E" stroke-width="6"/></svg>',
  fr: '<svg class="flag" viewBox="0 0 3 2" preserveAspectRatio="none" aria-hidden="true"><path fill="#002654" d="M0 0h1v2H0z"/><path fill="#fff" d="M1 0h1v2H1z"/><path fill="#CE1126" d="M2 0h1v2H2z"/></svg>',
};
const CHEVRON = '<svg class="chevron" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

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
