// After `vite build`:
// - the Cloudflare headers file at the root of the assets folder;
// - the tools hub page at /tools/;
// - the license texts linked from licenses.html;
// - the service worker (offline support), which lists this build's files.
import { copyFileSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { ENGINES_PATH, largeFiles } from "./large-files.mjs";

const here = (p) => new URL(p, import.meta.url);
copyFileSync(here("./_headers"), here("../dist/_headers"));
mkdirSync(here("../dist/tools"), { recursive: true });
copyFileSync(here("./hub/index.html"), here("../dist/tools/index.html"));

const LICENSES = {
  "universal-converter.txt": "../../LICENSE",
  "magick-wasm.txt": "../node_modules/@imagemagick/magick-wasm/LICENSE",
  "magick-wasm-notice.txt": "../node_modules/@imagemagick/magick-wasm/NOTICE",
  "pdfjs.txt": "../node_modules/pdfjs-dist/LICENSE",
  "mediabunny.txt": "../node_modules/mediabunny/LICENSE",
  "pandoc-wasm.txt": "../node_modules/pandoc-wasm/LICENSE",
  "browser_wasi_shim-mit.txt": "../node_modules/@bjorn3/browser_wasi_shim/LICENSE-MIT",
  "browser_wasi_shim-apache.txt": "../node_modules/@bjorn3/browser_wasi_shim/LICENSE-APACHE",
  "fflate.txt": "../node_modules/fflate/LICENSE",
  "gpl-2.0.txt": "./gpl-2.0.txt",
};
const APP = "../dist/tools/convert/";
mkdirSync(here(APP + "licenses"), { recursive: true });
for (const [name, source] of Object.entries(LICENSES)) copyFileSync(here(source), here(APP + "licenses/" + name));

// Service worker: every file of the app (cached when first used), the shell (cached at
// install so the page opens offline) and the versioned engine files from R2.
const BASE = "/tools/convert/";
const files = [];
const walk = (dir, prefix) => {
  for (const name of readdirSync(here(dir))) {
    const path = `${dir}${name}`;
    if (statSync(here(path)).isDirectory()) walk(`${path}/`, `${prefix}${name}/`);
    else if (name !== "sw.js") files.push(prefix + name);
  }
};
walk(APP, "");
const html = readFileSync(here(APP + "index.html"), "utf8");
const entry = [...html.matchAll(/(?:src|href)="\/tools\/convert\/([^"]+)"/g)].map((m) => m[1]);
const shell = ["", ...new Set(entry), "icon.svg", "manifest.webmanifest", "licenses/"].map((f) => BASE + f);
const all = [...files.filter((f) => !f.endsWith("index.html")).map((f) => BASE + f), ...largeFiles().map((f) => ENGINES_PATH + f.key)];
// The build id also covers the content of the app files: unhashed ones such as site.css
// and theme.js are cached as they are, so a change must start a new cache.
const hash = createHash("sha256").update(JSON.stringify([shell, all]));
for (const f of files.sort()) hash.update(f).update(readFileSync(here(APP + f)));
const build = hash.digest("hex").slice(0, 12);
const sw = readFileSync(here("./sw.template.js"), "utf8")
  .replace("__BUILD__", JSON.stringify(build))
  .replace("__SHELL__", JSON.stringify(shell))
  .replace("__FILES__", JSON.stringify(all));
writeFileSync(here(APP + "sw.js"), sw);
console.log(`post-build: _headers, hub, ${Object.keys(LICENSES).length} licenses, sw.js (${all.length} files, build ${build})`);
