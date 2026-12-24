// Makes the French copy of a built English page (cloudflare/post-build.mjs): every text
// and every readable attribute (title, aria-label, placeholder, alt, meta description) is
// looked up in i18n/fr-pages.mjs and i18n/fr.mjs, and the links to pages of the site go to
// their French address. A text with no French version stops the build, with the list of
// the missing ones, so that no English sentence slips into a French page.
import { frenchTypography, isPage, langSwitch, localize } from "./i18n.mjs";

const ORIGIN = "https://haineaux.com";
const ATTRIBUTES = ["title", "aria-label", "placeholder", "alt"];
const TOKENS = /(<!--[\s\S]*?-->|<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<[^>]+>)/i;
const SWITCH = /<nav class="lang-switch"[\s\S]*?<\/nav>/;

/** Texts that read the same in both languages: names, formats, numbers, symbols. */
function neutral(text) {
  if (!/[a-zà-ÿ]/.test(text)) return true; // "PDF", "JPEG, PNG", "→", "/"
  return /^(?:haineaux\.com|contact@haineaux\.com)$/.test(text);
}

const escAttr = (s) => s.replace(/"/g, "&quot;");

/**
 * Has English words to translate: "MIT and others (libxml2...)" does, "MIT (zod)" or
 * "GPL-2.0-or-later" does not (license names and package names stay as they are).
 */
export function hasEnglish(text) {
  return /(?<![\w-])(?:a|an|and|as|at|by|for|from|in|into|is|it|its|of|on|or|over|the|their|through|to|with|whose|notices|license|licenses|others|style|core|wrapper|models?|version|compiled|packaged|reading|thumbnails|output|downloads|runs|conversion|documents|images|video|audio|text|pages|tracing|fonts|libraries|third-party|development|build|bundled|used|exported|templates|maintained|codecs|filters|language|encoders|browser|every)(?![\w-])/i.test(text);
}

/**
 * A dictionary lookup that records what is missing. `dict` maps the English text (as
 * written in the HTML, spaces collapsed) to its translation. A key followed by
 * "@<page>" ("High@images/to-svg") wins on that page only, for words whose translation
 * depends on what they qualify.
 */
export function translator(dict, lang, page = "") {
  const missing = new Set();
  const lookup = (raw) => {
    const key = raw.replace(/\s+/g, " ").trim();
    if (!key) return raw;
    const value = dict[`${key}@${page}`] ?? dict[key];
    if (value === undefined) {
      if (!neutral(key)) missing.add(key);
      return raw;
    }
    let text = lang === "fr" ? frenchTypography(value) : value;
    // A text right after an inline element (<strong>Note</strong>: ...): French puts a
    // no-break space before the colon.
    if (lang === "fr") text = text.replace(/^:/, " :").replace(/^([;!?])/, " $1");
    const lead = raw.match(/^\s*/)[0];
    const trail = raw.match(/\s*$/)[0];
    return lead + text + trail;
  };
  return { lookup, missing };
}

/** A page of the site in `lang`; another site too, when the dictionary knows its page in that language. */
function localizeUrl(value, lang, dict) {
  if (/^https:/.test(value) && dict[value]) return dict[value];
  if (value.startsWith(`${ORIGIN}/tools/`)) {
    const path = value.slice(ORIGIN.length);
    return isPage(path) ? ORIGIN + localize(path, lang) : value;
  }
  return isPage(value) ? localize(value, lang) : value;
}

function translateTag(tag, lang, lookup, dict) {
  if (/^<html\b/i.test(tag)) return tag.replace(/\slang="[^"]*"/, ` lang="${lang}"`);
  // Alternate-language links keep their address.
  const keepLinks = /\shreflang="/.test(tag);
  let out = tag.replace(/\s(href|action)="([^"]*)"/g, (m, name, value) => (keepLinks ? m : ` ${name}="${localizeUrl(value, lang, dict)}"`));
  out = out.replace(/\s([a-z-]+)="([^"]*)"/g, (m, name, value) => {
    const readable =
      ATTRIBUTES.includes(name) ||
      (name === "content" && /^<meta\b/i.test(tag) && /\s(?:name="description"|property="og:(?:title|description)")/.test(tag));
    return readable && value ? ` ${name}="${escAttr(lookup(value))}"` : m;
  });
  return out;
}

/**
 * The page `html` (English, address `path`) in `lang`. Throws when texts are missing
 * from `dict`, listing them all.
 */
export function translatePage(html, path, lang, dict) {
  const page = path.replace(/^\/tools\//, "").replace(/\/$/, "");
  const { lookup, missing } = translator(dict, lang, page);
  const marker = "<!--LANG-SWITCH-->";
  const hasSwitch = SWITCH.test(html);
  const parts = html.replace(SWITCH, marker).split(TOKENS);
  let out = parts
    .map((part, i) => {
      if (i % 2 === 0) return lookup(part);
      if (part.startsWith("<!--") || /^<(script|style)\b/i.test(part)) return part;
      return translateTag(part, lang, lookup, dict);
    })
    .join("");
  if (hasSwitch) out = out.replace(marker, () => langSwitch(path, lang));
  if (missing.size) {
    throw new Error(`No ${lang} text in i18n/ for (${path}):\n  ${[...missing].map((m) => JSON.stringify(m)).join("\n  ")}`);
  }
  return out;
}
