// Parts shared by every tool page, written once here and expanded in each page's HTML
// at build time (vite.config.ts). A page writes `<!--#name key="value"-->`:
//   #head       fonts, styles, icon, manifest, theme
//   #sitebar    group="images" page="Compress an image" (no page: the hub), with the
//               EN · FR switch and the theme button
//   #drop       title="Drop images here" accepted="JPEG, PNG, WebP, AVIF" folders="no"
//               single="yes" (one file at a time); the converter adds subfolders="yes" and
//               names its columns="Format, Status, Remove"
//   #settings   title="Settings": the title of the settings, which a phone folds in one line.
//               What it folds follows it, in <div id="settings"> (src/toolkit/fold.ts)
//   #actions    verb="Compress": the bar with the action, the progress and the download
//               (src/toolkit/bar.ts), then the "Next:" line. For a page with its own list:
//               cancel="Stop", next="no", idle="yes" (nothing to do before a file is open)
//               and both="yes" (Play stays beside the download on a phone)
//   #footer     home="yes" (link to haineaux.com instead of all tools), licenses="no"
// The pages are written in English; cloudflare/post-build.mjs makes their French copies.
import { fileURLToPath } from "node:url";
import { relative, sep } from "node:path";
import { langSwitch } from "./i18n.mjs";

const WEB = fileURLToPath(new URL("..", import.meta.url));

/** Address of the page built from `file` (web/pdf/merge/index.html -> /tools/pdf/merge/). */
function pagePath(file) {
  if (!file.endsWith("index.html")) return "/tools/";
  const rel = relative(WEB, file).split(sep).join("/");
  return "/tools/" + rel.replace(/(^|\/)index\.html$/, "$1");
}

const GROUPS = { converters: "Converters", images: "Images", pdf: "PDF", text: "Text", media: "Audio and video", music: "Music", accessibility: "Accessibility" };

/** Groups with a page of their own (/tools/music/), rather than a part of the hub. */
const OWN_PAGE = ["music", "accessibility"];

/** The one privacy statement of the site, under every drop zone. */
export const PRIVACY = "Your files never leave this device.";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The button that chooses files: in a list that has some, it says that it adds to them (style.css). */
const CHOOSE = (single) => `<button id="btn-files" type="button" title="Or paste them with Ctrl+V"><span class="when-empty">${single ? "Choose a file…" : "Choose files…"}</span><span class="when-filled">${single ? "Choose another file…" : "Add files…"}</span></button>`;

/** The list of files. Its roles are written out: a phone lays the rows out on two lines (style.css), which makes some browsers forget that it is a table. */
const TABLE = (columns) => `<table id="table" role="table">
              <thead role="rowgroup">
                <tr role="row"><th role="columnheader">File</th><th role="columnheader">${columns[0]}</th><th role="columnheader">${columns[1]}</th><th role="columnheader" class="narrow"><span class="sr-only">${columns[2]}</span></th></tr>
              </thead>
              <tbody role="rowgroup"></tbody>
            </table>`;

const PARTIALS = {
  head: () => `<script src="/tools/theme.js"></script>
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <link rel="icon" href="/tools/icon.svg" type="image/svg+xml" />
    <link rel="manifest" href="/tools/manifest.webmanifest" />
    <link rel="preload" href="/tools/fonts/archivo.woff2" as="font" type="font/woff2" crossorigin />
    <link rel="preload" href="/tools/fonts/atkinson-hyperlegible-next.woff2" as="font" type="font/woff2" crossorigin />
    <link rel="stylesheet" href="/tools/site.css" />`,

  sitebar: ({ group, page }, path) => `<nav class="sitebar" aria-label="Site">
      <div class="wrap">
        <ol class="crumbs">
          <li${page ? "" : ` class="back"`}><a href="/">haineaux.com</a></li>
          ${page ? `<li class="back"><a href="/tools/">Tools</a></li>` : `<li><span aria-current="page">Tools</span></li>`}
          ${group ? `<li><a href="${OWN_PAGE.includes(group) ? `/tools/${group}/` : `/tools/#group-${esc(group)}`}">${esc(GROUPS[group] ?? group)}</a></li>` : ""}
          ${page ? `<li><span aria-current="page">${esc(page)}</span></li>` : ""}
        </ol>
        <div class="sitebar-tools">
        ${langSwitch(path, "en")}
        <button id="theme-toggle" class="theme-toggle" type="button" aria-pressed="false" title="Switch between the day and night themes">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1zm0 1.5v11a5.5 5.5 0 0 1 0-11z"/></svg>
          <span>Night mode</span>
        </button>
        </div>
      </div>
    </nav>`,

  drop: ({ title, accepted, folders = "yes", subfolders, single, touch = single ? "Choose the file" : "Choose the files", columns = "Size, Result, Order and remove" }) => `<section id="drop" class="drop" aria-label="Files">
            <p class="drop-title"><span class="for-mouse">${esc(title)}</span><span class="for-touch">${esc(touch)}</span></p>
            <div class="row">
              ${CHOOSE(single)}
              ${folders === "yes" ? `<button id="btn-folder" type="button">Choose a folder…</button>` : ""}
              ${subfolders ? `<label class="check"><input id="chk-sub" type="checkbox" checked /> Include subfolders</label>` : ""}
            </div>
            <p class="drop-note">${PRIVACY}</p>
            <input id="pick-files" type="file" multiple hidden />
            ${folders === "yes" ? `<input id="pick-folder" type="file" webkitdirectory multiple hidden />` : ""}
          </section>
          <p id="accepted" class="accepted">${esc(accepted)}</p>
          <p id="skipped" class="note" aria-live="polite" hidden></p>
          <section class="files" aria-label="Selected files">
            <div class="row between files-head">
              <h2 id="files-title">No files</h2>
              <button id="btn-clear" type="button" class="link" disabled>Clear list</button>
            </div>
            ${TABLE(columns.split(", "))}
          </section>`,

  settings: ({ title = "Settings" }) => `<div class="fold-head">
              <h2 id="h-settings">${esc(title)}</h2>
              <button id="btn-settings" type="button" class="link" aria-expanded="false" aria-controls="settings" aria-describedby="settings-now"><span class="when-closed">Change</span><span class="when-open">Close</span></button>
              <p id="settings-now" class="fold-now"></p>
            </div>`,

  actions: ({ verb, cancel = "Cancel", next = "yes", idle, both }) => `<p id="heavy-note" class="note" hidden></p>
          <section id="bar" class="actions${both ? " both" : ""}" aria-label="${esc(verb)}"${idle ? " data-idle" : ""}>
            <div class="state">
              <p id="engine-note" class="note" hidden></p>
              <div id="running" class="running" hidden>
                <p aria-hidden="true"><span id="now"></span> <span id="left"></span></p>
                <progress id="progress" max="1" value="0" aria-label="Progress"></progress>
              </div>
              <p id="summary" class="summary" aria-live="polite"></p>
            </div>
            <div class="action-buttons">
              <button id="btn-cancel" type="button" hidden>${esc(cancel)}</button>
              <button id="btn-run" type="button" class="primary">${esc(verb)}</button>
              <a id="download" class="button primary" hidden download>Download</a>
            </div>
          </section>${next === "yes" ? `
          <p id="next" class="next" hidden></p>` : ""}`,

  // The legal page is in the portfolio, in English only for now: `hreflang` keeps its address
  // in the French pages (translate.mjs). Its terms are the section "Liability".
  footer: ({ home, licenses }) => `<footer class="sitefoot">
      <div class="wrap">
        <p>These tools are offered free of charge by A. Haineaux, in Luxembourg. Contact: <a href="mailto:contact@haineaux.com">contact@haineaux.com</a></p>
        <p><a href="/legal/" hreflang="en">Legal</a> · <a href="/legal/#privacy" hreflang="en">Privacy</a> · <a href="/legal/#liability" hreflang="en">Terms</a></p>
        <p>Free software (GPL-3.0). <a href="https://github.com/Xandrain/portable-converter" target="_blank" rel="noopener">Source code</a>${licenses === "no" ? "" : ` · <a href="/tools/licenses/">Licenses</a>`} · ${home === "yes" ? `<a href="/">haineaux.com</a>` : `<a href="/tools/">All tools</a>`}</p>
      </div>
    </footer>`,
};

/** Expands every `<!--#name key="value"-->` of `html`; an unknown name is an error. */
export function expandPartials(html, file = "page") {
  return html.replace(/<!--#([a-z]+)((?:\s+[a-z]+="[^"]*")*)\s*-->/g, (_, name, attrs) => {
    const partial = PARTIALS[name];
    if (!partial) throw new Error(`${file}: unknown partial #${name}`);
    const args = Object.fromEntries([...attrs.matchAll(/([a-z]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
    return partial(args, pagePath(file));
  });
}
