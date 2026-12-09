// After `vite build` (dist/tools/ holds the hub, the converters page and the licenses page):
// - the Cloudflare headers file at the root of the assets folder;
// - one page per conversion, /tools/converters/<input>-to-<output>/, made from the
//   converters page, and the list of every conversion on the converters page;
// - the licenses page and the license texts (licenses/components.json);
// - sitemap.xml;
// - the service worker (offline support) for every page of /tools, and the one that
//   retires the service worker of the old address /tools/convert/.
import { copyFileSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { ENGINES_PATH, largeFiles } from "./large-files.mjs";
import { formatLabel, webPairs } from "../shared/pairs.mjs";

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

copyFileSync(here("./_headers"), here("../dist/_headers"));

// Pages of the single-purpose tools: <group>/<tool>/index.html.
const TOOL_PAGES = ["images", "pdf", "media"].flatMap((group) => {
  try {
    return readdirSync(here(DIST + group)).map((tool) => `${group}/${tool}/`);
  } catch {
    return [];
  }
});

// ------------------------------------------------------------------ conversion pages

const formats = json("../../spec/formats.json");
const routes = json("../../spec/routes.json");
const pairs = webPairs(formats, routes);
const familyOf = new Map(formats.formats.map((f) => [f.id, f.family]));
const NOUNS = { document: "documents", image: "images", video: "videos", audio: "audio files" };

/** The list of every conversion, by family of the input format. */
function everyConversion() {
  const families = formats.families
    .map((family) => {
      const inputs = [...new Set(pairs.filter((p) => p.inputFamily === family.id).map((p) => p.input))];
      if (!inputs.length) return "";
      const rows = inputs
        .map((input) => {
          const links = pairs
            .filter((p) => p.input === input)
            .map((p) => `<a href="${p.path}" aria-label="${esc(p.title)}">${esc(formatLabel(p.output))}</a>`)
            .join(" ");
          return `<dt>${esc(formatLabel(input))} to</dt><dd>${links}</dd>`;
        })
        .join("");
      return `<section><h3>${esc(family.label)}</h3><dl>${rows}</dl></section>`;
    })
    .join("");
  return `<section class="conversions" id="every-conversion" aria-labelledby="h-conversions">
        <h2 id="h-conversions">Every conversion</h2>
        <p class="muted">${pairs.length} conversions, each with its own page where the output format is already chosen.</p>
        <div class="conversion-families">${families}</div>
      </section>`;
}

/** Links to the neighbours of a conversion page. */
function moreConversions(pair) {
  const from = pairs.filter((p) => p.input === pair.input && p !== pair);
  const to = pairs.filter((p) => p.output === pair.output && p !== pair);
  const links = (list, side) => list.map((p) => `<a href="${p.path}" aria-label="${esc(p.title)}">${esc(formatLabel(p[side]))}</a>`).join(" ");
  return `<section class="conversions" aria-labelledby="h-conversions">
        <h2 id="h-conversions">More conversions</h2>
        <dl>${from.length ? `<dt>${esc(formatLabel(pair.input))} to</dt><dd>${links(from, "output")}</dd>` : ""}${
          to.length ? `<dt>To ${esc(formatLabel(pair.output))} from</dt><dd>${links(to, "input")}</dd>` : ""
        }</dl>
        <p><a href="/tools/converters/#every-conversion">Every conversion</a></p>
      </section>`;
}

const converters = read(DIST + "converters/index.html");
const replaceOnce = (html, from, to) => {
  if (!html.includes(from)) throw new Error(`post-build: "${from}" not found in converters/index.html`);
  return html.replace(from, () => to);
};
write(DIST + "converters/index.html", replaceOnce(converters, "<!--CONVERSIONS-->", everyConversion()));

for (const pair of pairs) {
  const input = formatLabel(pair.input);
  const output = formatLabel(pair.output);
  const noun = NOUNS[familyOf.get(pair.input)];
  let html = converters;
  html = replaceOnce(html, "<title>Convert files without uploading them · haineaux.com</title>", `<title>Convert ${esc(pair.title)} without uploading · haineaux.com</title>`);
  html = html.replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="Convert ${esc(input)} ${noun} to ${esc(output)} in your browser, one file or whole folders. Free, nothing is uploaded." />`);
  html = replaceOnce(html, `<link rel="canonical" href="${ORIGIN}/tools/converters/" />`, `<link rel="canonical" href="${ORIGIN}${pair.path}" />`);
  html = replaceOnce(html, '<li><span aria-current="page">Converters</span></li>', `<li><a href="/tools/converters/">Converters</a></li>\n          <li><span aria-current="page">${esc(pair.title)}</span></li>`);
  html = html.replace(/<h1>[^<]*<\/h1>/, `<h1>Convert ${esc(input)} to ${esc(output)}</h1>`);
  html = html.replace(/<p class="lead">[^<]*<\/p>/, `<p class="lead">Turn ${esc(input)} ${noun} into ${esc(output)} right in this browser tab, one file or whole folders at a time. Nothing is uploaded.</p>`);
  html = replaceOnce(html, "<!--CONVERSIONS-->", moreConversions(pair));
  write(`${DIST}${pair.path.slice("/tools/".length)}index.html`, html);
}

// ------------------------------------------------------------------ licenses

const pkg = (name) => json(`../node_modules/${name}/package.json`);
const manifest = json("../licenses/components.json");
mkdirSync(here(DIST + "licenses"), { recursive: true });
const copyText = (t) => copyFileSync(here(`../${t.from}`), here(`${DIST}licenses/${t.file}`));
copyText(manifest.site.text);
const rows = manifest.components
  .map((c) => {
    for (const t of c.licenses) copyText(t);
    const version = c.packages.length ? c.packages.map((p) => pkg(p).version).filter((v, i, a) => a.indexOf(v) === i).join(", ") : "";
    const name = `<a href="${esc(c.href)}" target="_blank" rel="noopener">${esc(c.name)}</a>${c.detail ? ` (${esc(c.detail)})` : ""}`;
    const licenses = c.licenses.map((t) => `<a href="${esc(t.file)}">${esc(t.label)}</a>`).join(c.licenseJoin === "or" ? " or " : ", ");
    const source = `<a href="${esc(c.source)}" target="_blank" rel="noopener">Source</a>`;
    return `<tr><td>${name}</td><td class="version">${esc(version)}</td><td>${licenses}</td><td>${c.usedBy.map(esc).join("<br />")}</td><td>${source}</td></tr>`;
  })
  .join("\n          ");
const licensesHtml = `<p>The tools of haineaux.com are free software under the <a href="${manifest.site.text.file}">GNU GPL version 3</a>.
        Their <a href="${manifest.site.source}" target="_blank" rel="noopener">source code is on GitHub</a>.
        They run in your browser with these open source components. Each license text is linked, and so is the source code of each component.</p>
      <table>
        <thead><tr><th>Component</th><th>Version</th><th>License</th><th>Used by</th><th>Code</th></tr></thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
      <p class="muted">The exact versions are pinned in the project's <a href="${manifest.site.source}/blob/main/web/package-lock.json" target="_blank" rel="noopener">package-lock.json</a>.</p>`;
const licensesPage = read(DIST + "licenses/index.html");
write(DIST + "licenses/index.html", replaceOnce(licensesPage, "<!--LICENSES-->", licensesHtml));

// ------------------------------------------------------------------ sitemap

const pages = ["/tools/", "/tools/converters/", ...pairs.map((p) => p.path), ...TOOL_PAGES.map((p) => BASE_URL + p), "/tools/licenses/"];
write(
  DIST + "sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `  <url><loc>${ORIGIN}${p}</loc></url>`).join("\n")}\n</urlset>\n`,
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
      if (prefix === "converters/" || (prefix === "" && name === "convert")) continue;
      walk(`${path}/`, `${prefix}${name}/`);
    } else if (name !== "sw.js" && !name.endsWith(".html")) files.push(prefix + name);
  }
};
walk(DIST, "");
const PAGES = ["", "converters/", "licenses/", ...TOOL_PAGES];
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
  `post-build: _headers, ${pairs.length} conversion pages, licenses (${manifest.components.length} components), sitemap, sw.js (${all.length} files, build ${build})`,
);
