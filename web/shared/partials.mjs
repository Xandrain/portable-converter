// Parts shared by every tool page, written once here and expanded in each page's HTML
// at build time (vite.config.ts). A page writes `<!--#name key="value"-->`:
//   #head       fonts, styles, icon, manifest, theme
//   #sitebar    group="images" page="Compress an image" (no page: the hub), with the
//               EN · FR switch and the theme button
//   #drop       title="Drop images here" accepted="JPEG, PNG, WebP and AVIF." multiple="no"
//   #actions    verb="Compress" (progress, summary, buttons, the "Next:" line)
//   #about      the three paragraphs on privacy, source and offline use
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

const GROUPS = { converters: "Converters", images: "Images", pdf: "PDF", media: "Audio and video" };

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const PARTIALS = {
  head: () => `<script src="/tools/theme.js"></script>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <link rel="icon" href="/tools/icon.svg" type="image/svg+xml" />
    <link rel="manifest" href="/tools/manifest.webmanifest" />
    <link rel="preload" href="/tools/fonts/archivo.woff2" as="font" type="font/woff2" crossorigin />
    <link rel="preload" href="/tools/fonts/atkinson-hyperlegible-next.woff2" as="font" type="font/woff2" crossorigin />
    <link rel="stylesheet" href="/tools/site.css" />`,

  sitebar: ({ group, page }, path) => `<nav class="sitebar" aria-label="Site">
      <div class="wrap">
        <ol class="crumbs">
          <li><a href="/">haineaux.com</a></li>
          ${page ? `<li><a href="/tools/">Tools</a></li>` : `<li><span aria-current="page">Tools</span></li>`}
          ${group ? `<li><a href="/tools/#group-${esc(group)}">${esc(GROUPS[group] ?? group)}</a></li>` : ""}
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

  drop: ({ title, accepted, folders = "yes" }) => `<section id="drop" class="drop" aria-label="Files">
            <p class="drop-title"><span class="for-mouse">${esc(title)}</span><span class="for-touch">Choose the files</span></p>
            <div class="row">
              <button id="btn-files" type="button">Choose files…</button>
              ${folders === "yes" ? `<button id="btn-folder" type="button">Choose a folder…</button>` : ""}
            </div>
            <p class="drop-note"><span class="for-mouse">You can also paste files with Ctrl+V. </span>Nothing leaves this device.</p>
            <input id="pick-files" type="file" multiple hidden />
            ${folders === "yes" ? `<input id="pick-folder" type="file" webkitdirectory multiple hidden />` : ""}
          </section>
          <p class="accepted">${esc(accepted)}</p>
          <p id="skipped" class="note" hidden></p>
          <section class="files" aria-label="Selected files">
            <div class="row between files-head">
              <h2 id="files-title">No files</h2>
              <button id="btn-clear" type="button" class="link" disabled>Clear list</button>
            </div>
            <table id="table">
              <thead>
                <tr><th>File</th><th>Size</th><th>Result</th><th class="narrow"><span class="sr-only">Order and remove</span></th></tr>
              </thead>
              <tbody></tbody>
            </table>
          </section>`,

  actions: ({ verb }) => `<section class="actions" aria-label="${esc(verb)}">
            <p id="engine-note" class="note" hidden></p>
            <progress id="progress" max="1" value="0"></progress>
            <p id="summary" class="summary" aria-live="polite"></p>
            <div class="action-buttons">
              <button id="btn-cancel" type="button" hidden>Cancel</button>
              <button id="btn-run" type="button" class="primary" disabled>${esc(verb)}</button>
              <a id="download" class="button primary" hidden download>Download</a>
            </div>
            <p id="next" class="next" hidden></p>
          </section>`,

  about: () => `<section class="about" aria-label="About">
        <p><strong>Your files stay with you.</strong> Everything happens right here in your browser tab. Your files are never sent anywhere, because there's simply no server on the other end to receive them.</p>
        <p><strong>It's open source.</strong> All the code is on <a href="https://github.com/Xandrain/portable-converter" target="_blank" rel="noopener">GitHub</a>, so you don't have to take my word for it: anyone can read it and see exactly what it does.</p>
        <p><strong>It works offline.</strong> After your first visit, the page opens without a connection, and each tool you have used once keeps working offline too. You can also install the tools as an app from your browser's menu.</p>
      </section>`,

  footer: ({ home, licenses }) => `<footer class="sitefoot">
      <div class="wrap">
        <p>These tools are offered by A. Haineaux, photographer and graphic designer in Luxembourg. Contact: <a href="mailto:contact@haineaux.com">contact@haineaux.com</a></p>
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
