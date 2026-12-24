// After `vite build` (dist/tools/ holds the hub, the converters page and the licenses page):
// - the Cloudflare headers file at the root of the assets folder;
// - the French copy of every page, under /tools/fr/ (shared/translate.mjs), the EN · FR
//   switch and the hreflang links of every page;
// - one page per conversion, /tools/converters/<input>-to-<output>/, made from the
//   converters page, and the list of every conversion on the converters page;
// - the licenses page and the license texts (licenses/components.json);
// - sitemap.xml;
// - the service worker (offline support) for every page of /tools, and the one that
//   retires the service worker of the old address /tools/convert/.
import { copyFileSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { ENGINES_PATH, largeFiles } from "./large-files.mjs";
import { CSP_EVAL, EVAL_PATHS, SECURITY_HEADERS } from "./security-headers.mjs";
import { formatLabel, pairTitle, webPairs } from "../shared/pairs.mjs";
import { alternates, frenchTypography, LANGS, langSwitch, localize } from "../shared/i18n.mjs";
import { hasEnglish, translatePage } from "../shared/translate.mjs";
import { FR } from "../i18n/fr.mjs";
import { FR_PAGES } from "../i18n/fr-pages.mjs";

const here = (p) => new URL(p, import.meta.url);
const read = (p) => readFileSync(here(p), "utf8");
const json = (p) => JSON.parse(read(p));
const write = (p, text) => {
  mkdirSync(new URL(".", here(p)), { recursive: true });
  writeFileSync(here(p), text);
};
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ORIGIN = "https://haineaux.com";
const DIST = "../dist/tools/";
const BASE_URL = "/tools/";

write(
  "../dist/_headers",
  read("./_headers")
    .replace("__SECURITY__", Object.entries(SECURITY_HEADERS).map(([k, v]) => `  ${k}: ${v}`).join("\n"))
    // "! Header" drops the header set by /tools/* before setting the looser one.
    .replace("__EVAL__", EVAL_PATHS.map((path) => `${path}\n  ! Content-Security-Policy\n  Content-Security-Policy: ${CSP_EVAL}`).join("\n\n")),
);

// Pages of the single-purpose tools: <group>/<tool>/index.html.
const TOOL_PAGES = ["images", "pdf", "text", "media", "music", "accessibility"].flatMap((group) => {
  try {
    // A group may have its own page (music/index.html) besides its tools' folders.
    const entries = readdirSync(here(DIST + group), { withFileTypes: true });
    return [...(entries.some((e) => e.name === "index.html") ? [`${group}/`] : []), ...entries.filter((e) => e.isDirectory()).map((e) => `${group}/${e.name}/`)];
  } catch {
    return [];
  }
});

// ------------------------------------------------------------------ languages

// Every page exists in English (/tools/...) and in French (/tools/fr/...): the French
// copies are made here from the built English pages (shared/translate.mjs).
const DICT = { ...FR, ...FR_PAGES };
const dirOf = (lang) => (lang === "en" ? DIST : `${DIST}${lang}/`);
/**
 * Text of the dictionaries for strings made here (formats, licenses...). Names of
 * licenses and packages ("MIT (zod)") stay as they are.
 */
const tr = (en, lang) => {
  if (lang === "en") return en;
  const value = DICT[en] ?? (hasEnglish(en) ? undefined : en);
  if (value === undefined) throw new Error(`post-build: no ${lang} text in i18n/ for ${JSON.stringify(en)}`);
  return frenchTypography(value);
};

/**
 * Last touches of every page in every language: its own EN · FR switch, its canonical
 * address and the hreflang links to the other language.
 */
function finish(html, path, lang) {
  const url = `${ORIGIN}${localize(path, lang)}`;
  const canonical = `<link rel="canonical" href="${url}" />`;
  return html
    .replace(/<nav class="lang-switch"[\s\S]*?<\/nav>/, () => langSwitch(path, lang))
    .replace(/<link rel="canonical" href="[^"]*" \/>/, () => `${canonical}\n    ${alternates(path, ORIGIN)}\n    ${openGraph(html, url, lang)}`);
}

/** Link previews (Open Graph): the page's own title and description, one picture per language. */
function openGraph(html, url, lang) {
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
  const description = html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
  return [
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="haineaux.com" />`,
    `<meta property="og:title" content="${title.replace(/ · haineaux\.com$/, "")}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:locale" content="${lang === "fr" ? "fr_FR" : "en_US"}" />`,
    `<meta property="og:image" content="${ORIGIN}/tools/og-${lang}.jpg" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
  ].join("\n    ");
}

/** The page at `path` in `lang`, from its built English version. */
const inLang = (html, path, lang) => (lang === "en" ? html : translatePage(html, path, lang, DICT));

// ------------------------------------------------------------------ conversion pages

const formats = json("../../spec/formats.json");
const routes = json("../../spec/routes.json");
const pairs = webPairs(formats, routes);
const familyOf = new Map(formats.formats.map((f) => [f.id, f.family]));
const NOUNS = {
  en: { document: "documents", image: "images", video: "videos", audio: "audio files" },
  fr: { document: "documents", image: "images", video: "vidéos", audio: "fichiers audio" },
};
const TEXT = {
  en: {
    every: "Every conversion",
    more: "More conversions",
    from: (input) => `${input} to`,
    to: (output) => `To ${output} from`,
    crumb: "Converters",
    title: (input, output) => `Convert ${input} to ${output} without uploading · haineaux.com`,
    description: (input, output, noun) => `Convert ${input} ${noun} to ${output} in your browser, one file or whole folders. Free, nothing is uploaded.`,
    h1: (input, output) => `Convert ${input} to ${output}`,
  },
  fr: {
    every: "Toutes les conversions",
    more: "Autres conversions",
    from: (input) => `${input} en`,
    to: (output) => `Vers ${output} depuis`,
    crumb: "Convertisseurs",
    title: (input, output) => `Convertir ${input} en ${output} sans rien envoyer · haineaux.com`,
    description: (input, output, noun) =>
      `Convertissez vos ${noun} ${input} en ${output} dans votre navigateur, un fichier ou des dossiers entiers. Gratuit, rien n’est envoyé.`,
    h1: (input, output) => `Convertir ${input} en ${output}`,
  },
};
const pairLink = (p, side, lang) =>
  `<a href="${localize(p.path, lang)}" aria-label="${esc(pairTitle(p.input, p.output, lang))}">${esc(formatLabel(p[side], lang))}</a>`;

/** The list of every conversion, by family of the input format. */
function everyConversion(lang) {
  const T = TEXT[lang];
  const families = formats.families
    .map((family) => {
      const inputs = [...new Set(pairs.filter((p) => p.inputFamily === family.id).map((p) => p.input))];
      if (!inputs.length) return "";
      const rows = inputs
        .map((input) => {
          const links = pairs
            .filter((p) => p.input === input)
            .map((p) => pairLink(p, "output", lang))
            .join(" ");
          return `<dt>${esc(T.from(formatLabel(input, lang)))}</dt><dd>${links}</dd>`;
        })
        .join("");
      return `<section><h3>${esc(tr(family.label, lang))}</h3><dl>${rows}</dl></section>`;
    })
    .join("");
  return `<section class="conversions" id="every-conversion" aria-labelledby="h-conversions">
        <h2 id="h-conversions">${T.every}</h2>
        <div class="conversion-families">${families}</div>
      </section>`;
}

/** Links to the neighbours of a conversion page. */
function moreConversions(pair, lang) {
  const T = TEXT[lang];
  const from = pairs.filter((p) => p.input === pair.input && p !== pair);
  const to = pairs.filter((p) => p.output === pair.output && p !== pair);
  const links = (list, side) => list.map((p) => pairLink(p, side, lang)).join(" ");
  return `<section class="conversions" aria-labelledby="h-conversions">
        <h2 id="h-conversions">${T.more}</h2>
        <dl>${from.length ? `<dt>${esc(T.from(formatLabel(pair.input, lang)))}</dt><dd>${links(from, "output")}</dd>` : ""}${
          to.length ? `<dt>${esc(T.to(formatLabel(pair.output, lang)))}</dt><dd>${links(to, "input")}</dd>` : ""
        }</dl>
        <p><a href="${localize("/tools/converters/", lang)}#every-conversion">${T.every}</a></p>
      </section>`;
}

const replaceOnce = (html, from, to, what = "converters/index.html") => {
  if (typeof from === "string" ? !html.includes(from) : !from.test(html)) throw new Error(`post-build: "${from}" not found in ${what}`);
  return html.replace(from, () => to);
};

const convertersEn = read(DIST + "converters/index.html");
for (const lang of LANGS) {
  const T = TEXT[lang];
  const converters = inLang(convertersEn, "/tools/converters/", lang);
  write(dirOf(lang) + "converters/index.html", finish(replaceOnce(converters, "<!--CONVERSIONS-->", everyConversion(lang)), "/tools/converters/", lang));
  for (const pair of pairs) {
    const input = formatLabel(pair.input, lang);
    const output = formatLabel(pair.output, lang);
    const noun = NOUNS[lang][familyOf.get(pair.input)];
    let html = converters;
    html = replaceOnce(html, /<title>[^<]*<\/title>/, `<title>${esc(T.title(input, output))}</title>`);
    html = html.replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(T.description(input, output, noun))}" />`);
    html = replaceOnce(
      html,
      /<li><span aria-current="page">[^<]*<\/span><\/li>/,
      `<li><a href="${localize("/tools/converters/", lang)}">${T.crumb}</a></li>\n          <li><span aria-current="page">${esc(pairTitle(pair.input, pair.output, lang))}</span></li>`,
    );
    html = html.replace(/<h1>[^<]*<\/h1>/, `<h1>${esc(T.h1(input, output))}</h1>`);
    html = replaceOnce(html, "<!--CONVERSIONS-->", moreConversions(pair, lang));
    write(`${dirOf(lang)}${pair.path.slice("/tools/".length)}index.html`, finish(html, pair.path, lang));
  }
}

// ------------------------------------------------------------------ licenses

const pkg = (name) => json(`../node_modules/${name}/package.json`);
const manifest = json("../licenses/components.json");
mkdirSync(here(DIST + "licenses"), { recursive: true });
const copyText = (t) => copyFileSync(here(`../${t.from}`), here(`${DIST}licenses/${t.file}`));
copyText(manifest.site.text);
for (const c of manifest.components) for (const t of c.licenses) copyText(t);

const LICENSES_TEXT = {
  en: {
    intro: (gpl, source) => `<p>The tools of haineaux.com are free software under the <a href="${gpl}">GNU GPL version 3</a>.
        Their <a href="${source}" target="_blank" rel="noopener">source code is on GitHub</a>.
        They run in your browser with these open source components. Each license text is linked, and so is the source code of each component.</p>`,
    head: ["Component", "Version", "License", "Used by", "Code"],
    source: "Source",
    or: " or ",
    lock: (href) => `The exact versions are pinned in the project's <a href="${href}" target="_blank" rel="noopener">package-lock.json</a>.`,
  },
  fr: {
    intro: (gpl, source) => `<p>Les outils de haineaux.com sont des logiciels libres, sous licence <a href="${gpl}">GNU GPL version 3</a>.
        Leur <a href="${source}" target="_blank" rel="noopener">code source est sur GitHub</a>.
        Ils tournent dans votre navigateur grâce aux composants open source ci-dessous. Chaque texte de licence est en lien, tout comme le code source de chaque composant.</p>`,
    head: ["Composant", "Version", "Licence", "Utilisé par", "Code"],
    source: "Source",
    or: " ou ",
    lock: (href) => `Les versions exactes sont fixées dans le fichier <a href="${href}" target="_blank" rel="noopener">package-lock.json</a> du projet.`,
  },
};

function licensesHtml(lang) {
  const T = LICENSES_TEXT[lang];
  // License texts are shared by both languages: /tools/licenses/<file>.
  const file = (name) => `/tools/licenses/${name}`;
  const rows = manifest.components
    .map((c) => {
      const version = c.packages.length ? c.packages.map((p) => pkg(p).version).filter((v, i, a) => a.indexOf(v) === i).join(", ") : "";
      const name = `<a href="${esc(c.href)}" target="_blank" rel="noopener">${esc(tr(c.name, lang))}</a>${c.detail ? ` (${esc(tr(c.detail, lang))})` : ""}`;
      const licenses = c.licenses.map((t) => `<a href="${esc(file(t.file))}">${esc(tr(t.label, lang))}</a>`).join(c.licenseJoin === "or" ? T.or : ", ");
      const link = (href, label) => `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(label)}</a>`;
      const source = [link(c.source, T.source), ...(c.sourceParts ?? []).map((p) => link(p.href, p.label))].join("<br />");
      const cells = [name, esc(version), licenses, c.usedBy.map((u) => esc(tr(u, lang))).join("<br />"), source];
      return `<tr role="row">${cells.map((cell, i) => `<td role="cell"${i === 1 ? ' class="version"' : ""}>${cell}</td>`).join("")}</tr>`;
    })
    .join("\n          ");
  return `${T.intro(file(manifest.site.text.file), manifest.site.source)}
      <table role="table">
        <thead role="rowgroup"><tr role="row">${T.head.map((h) => `<th role="columnheader">${h}</th>`).join("")}</tr></thead>
        <tbody role="rowgroup">
          ${rows}
        </tbody>
      </table>
      <p class="muted">${T.lock(`${manifest.site.source}/blob/main/web/package-lock.json`)}</p>`;
}
const licensesEn = read(DIST + "licenses/index.html");
for (const lang of LANGS) {
  const page = inLang(licensesEn, "/tools/licenses/", lang);
  write(dirOf(lang) + "licenses/index.html", finish(replaceOnce(page, "<!--LICENSES-->", licensesHtml(lang), "licenses/index.html"), "/tools/licenses/", lang));
}

// ------------------------------------------------------------------ hub and tool pages

for (const page of ["", ...TOOL_PAGES]) {
  const path = BASE_URL + page;
  const en = read(`${DIST}${page}index.html`);
  for (const lang of LANGS) write(`${dirOf(lang)}${page}index.html`, finish(inLang(en, path, lang), path, lang));
}

// ------------------------------------------------------------------ sitemap

const pages = ["/tools/", "/tools/converters/", ...pairs.map((p) => p.path), ...TOOL_PAGES.map((p) => BASE_URL + p), "/tools/licenses/"];
write(
  DIST + "sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${pages
    .flatMap((p) =>
      LANGS.map(
        (lang) =>
          `  <url><loc>${ORIGIN}${localize(p, lang)}</loc>${LANGS.map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${ORIGIN}${localize(p, l)}"/>`).join("")}</url>`,
      ),
    )
    .join("\n")}\n</urlset>\n`,
);

// ------------------------------------------------------------------ service workers

// Every file of the site (cached when first used), the shell (the three main pages and
// what they load, cached at install so they open offline) and the versioned engine files
// from R2. Conversion pages are not listed: offline, they fall back to the converters page,
// which reads the conversion from the address.
const BASE = "/tools/";
const files = [];
const walk = (dir, prefix) => {
  for (const name of readdirSync(here(dir))) {
    const path = `${dir}${name}`;
    if (statSync(here(path)).isDirectory()) {
      if (prefix === "converters/" || prefix === "fr/converters/" || (prefix === "" && name === "convert")) continue;
      walk(`${path}/`, `${prefix}${name}/`);
    } else if (name !== "sw.js" && !name.endsWith(".html")) files.push(prefix + name);
  }
};
walk(DIST, "");
const PAGES = ["", "converters/", "licenses/", ...TOOL_PAGES].flatMap((p) => LANGS.map((lang) => localize(BASE + p, lang).slice(BASE.length)));
const entry = PAGES.flatMap((page) => [...read(`${DIST}${page}index.html`).matchAll(/(?:src|href)="\/tools\/([^"]+\.[a-z0-9]+)"/g)].map((m) => m[1]));
const shell = [...PAGES, ...new Set(entry)].map((f) => BASE + f);
const all = [...files.map((f) => BASE + f), ...largeFiles().map((f) => ENGINES_PATH + f.key)];
// The build id also covers the content of the files: unhashed ones such as site.css and
// theme.js are cached as they are, so a change must start a new cache.
const hash = createHash("sha256").update(JSON.stringify([shell, all]));
for (const f of [...files, ...PAGES.map((p) => `${p}index.html`)].sort()) hash.update(f).update(readFileSync(here(DIST + f)));
const build = hash.digest("hex").slice(0, 12);
const sw = read("./sw.template.js")
  .replace("__BUILD__", JSON.stringify(build))
  .replace("__SHELL__", JSON.stringify(shell))
  .replace("__FILES__", JSON.stringify(all));
write(DIST + "sw.js", sw);
// Browsers that opened the old address keep its service worker until it updates: this
// one replaces it, clears its caches and sends its pages to the new address.
write(DIST + "convert/sw.js", read("./sw-retire.js"));

console.log(
  `post-build: _headers, ${LANGS.length} languages, ${pairs.length} conversion pages, licenses (${manifest.components.length} components), sitemap, sw.js (${all.length} files, build ${build})`,
);
