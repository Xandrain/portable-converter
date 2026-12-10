#!/usr/bin/env node
// Downloads the catalogues of the sheet music libraries indexed by /tools/music/sheet-music/
// and writes them, sorted, to web/data/sheet-music/*.tsv. Run by
// .github/workflows/sheet-music-index.yml, never by the page: the page only reads the
// index built from these files (shared/sheetmusic.mjs), the libraries are reached only
// when someone clicks a link.
//
//   IMSLP      its public work list (imslp.org/wiki/IMSLP:API), about 290,000 works,
//              1,000 per request. Metadata under CC BY-SA 4.0.
//   Mutopia    the listing of mutopiaproject.org, 10 pieces per request.
//   OpenScore  data/scores.yaml of github.com/OpenScore/Lieder (CC0).
//
// One request at a time, one second apart: a few minutes in all, once a week.
// Usage: node scripts/sheet-music/fetch.mjs [imslp|mutopia|openscore ...]
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../../data/sheet-music/", import.meta.url));
const AGENT = "sheet-music-index/1.0 (+https://github.com/Xandrain/portable-converter)";
const PAUSE_MS = 1000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, type = "text") {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": AGENT } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return type === "json" ? await res.json() : await res.text();
    } catch (err) {
      if (attempt >= 4) throw new Error(`${url}: ${err.message}`);
      await sleep(5000 * attempt);
    }
  }
}

/** One line per record, tabs and line breaks removed from the values, sorted. */
function writeTsv(name, header, rows) {
  const clean = (v) => String(v ?? "").replace(/[\t\r\n]+/g, " ").trim();
  const lines = [...new Set(rows.map((r) => r.map(clean).join("\t")))].sort();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(OUT + name, header.join("\t") + "\n" + lines.join("\n") + "\n");
  console.log(`${name}: ${lines.length} rows`);
}

// ------------------------------------------------------------------ IMSLP

/** IMSLP page name of a work: "Title (Composer)", spaces as underscores. */
export const imslpPage = (title, composer) => `${title} (${composer})`.replace(/ /g, "_");

async function imslp() {
  const rows = [];
  for (let start = 0; ; ) {
    const url = `https://imslp.org/imslpscripts/API.ISCR.php?account=worklist/disclaimer=accepted/sort=id/type=2/start=${start}/retformat=json`;
    const data = await get(url, "json");
    const items = Object.entries(data).filter(([k]) => /^\d+$/.test(k)).map(([, v]) => v);
    for (const w of items) {
      const title = w.intvals?.worktitle;
      const composer = w.intvals?.composer;
      if (!title || !composer) continue;
      const page = decodeURIComponent(String(w.permlink ?? "").replace(/^https?:\/\/imslp\.org\/wiki\//, ""));
      // The page name is almost always "Title (Composer)"; keep it only when it is not.
      rows.push([composer, title, page && page !== imslpPage(title, composer) ? page : ""]);
    }
    start += items.length;
    const more = data.metadata?.moreresultsavailable;
    if (items.length === 0 || more === false) break;
    if (start % 20000 < items.length) console.log(`IMSLP: ${start} works`);
    await sleep(PAUSE_MS);
  }
  if (rows.length < 100000) throw new Error(`IMSLP: only ${rows.length} works, the list looks incomplete`);
  writeTsv("imslp.tsv", ["composer", "title", "page"], rows);
}

// ------------------------------------------------------------------ Mutopia

const text = (html) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, " ")
    .trim();

/**
 * The pieces of one listing page of mutopiaproject.org. Each piece is a small table:
 * title | by Composer (dates) | opus | …, for Instrument | year | style | …,
 * source | license | More Information | date, then the download links.
 */
export function parseMutopia(html) {
  const pieces = [];
  for (const m of html.matchAll(/<table[^>]*>((?:(?!<table)[\s\S])*?piece-info\.cgi\?id=(\d+)(?:(?!<table)[\s\S])*?)<\/table>/gi)) {
    const [, body, id] = m;
    const cells = [...body.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => c[1]);
    const texts = cells.map(text);
    const title = texts[0] ?? "";
    const composer = (texts[1] ?? "").replace(/^by\s+/i, "").replace(/\s*\([^)]*\)\s*$/, "");
    const opus = /^n\/a$/i.test(texts[2] ?? "") ? "" : texts[2] ?? "";
    const instrument = (texts.find((t) => /^for\s/i.test(t)) ?? "").replace(/^for\s+/i, "");
    const license = text(cells.find((c) => /legal\.html/i.test(c)) ?? "");
    const pdf = body.match(/href="https?:\/\/www\.mutopiaproject\.org\/ftp\/([^"]+?-a4\.pdf)"/i)?.[1] ?? "";
    if (title) pieces.push({ id, title, composer, opus, instrument, license, pdf });
  }
  return pieces;
}

async function mutopia() {
  const rows = [];
  for (let start = 0; ; start += 10) {
    const url = `https://www.mutopiaproject.org/cgibin/make-table.cgi?startat=${start}&searchingfor=&Composer=&Instrument=&Style=&collection=&id=&solo=&recent=&timelength=1&timeunit=week&lilyversion=&preview=`;
    const html = await get(url);
    const pieces = parseMutopia(html);
    for (const p of pieces) rows.push([p.composer, p.title, p.opus, p.instrument, p.license, p.id, p.pdf]);
    if (pieces.length === 0 || !/startat=\d+[^"]*"[^>]*>\s*Next/i.test(html)) break;
    if (start % 500 === 0) console.log(`Mutopia: ${rows.length} pieces`);
    await sleep(PAUSE_MS);
  }
  if (rows.length < 1000) throw new Error(`Mutopia: only ${rows.length} pieces, the parser may be out of date`);
  writeTsv("mutopia.tsv", ["composer", "title", "opus", "instrument", "license", "id", "pdf"], rows);
}

// ------------------------------------------------------------------ OpenScore

/** The records of OpenScore's scores.yaml: `<id>:` then indented `key: value` lines. */
export function parseOpenScore(yaml) {
  const scores = [];
  let cur = null;
  for (const line of yaml.split(/\r?\n/)) {
    const head = line.match(/^(\d+):\s*$/);
    if (head) {
      cur = { id: head[1] };
      scores.push(cur);
      continue;
    }
    const kv = line.match(/^\s+([a-z_]+):\s*(.*)$/);
    if (cur && kv) cur[kv[1]] = kv[2].replace(/^'(.*)'$/, "$1").replace(/^"(.*)"$/, "$1");
  }
  return scores
    .filter((s) => s.path)
    .map((s) => {
      const [composer, set, song] = s.path.split("/").map((p) => p.replace(/_/g, " ").trim());
      return {
        id: s.id,
        composer,
        set: set === "" || set === "_" ? "" : set,
        title: (song ?? "").replace(/^\d+\s+/, ""),
        number: s.number ?? "",
      };
    });
}

async function openscore() {
  const yaml = await get("https://raw.githubusercontent.com/OpenScore/Lieder/main/data/scores.yaml");
  const scores = parseOpenScore(yaml);
  if (scores.length < 500) throw new Error(`OpenScore: only ${scores.length} scores`);
  writeTsv("openscore.tsv", ["composer", "set", "number", "title", "id"], scores.map((s) => [s.composer, s.set, s.number, s.title, s.id]));
}

// ------------------------------------------------------------------ main

const SOURCES = { imslp, mutopia, openscore };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const wanted = process.argv.slice(2);
  const names = wanted.length ? wanted : Object.keys(SOURCES);
  let failed = false;
  let done = 0;
  for (const name of names) {
    try {
      await SOURCES[name]();
      done++;
    } catch (err) {
      // A source that fails keeps its previous file: the index stays usable.
      console.error(`${name} failed, its previous file is kept: ${err.message}`);
      failed = true;
    }
  }
  // Date of the download, shown by the page ("Updated 8 December 2026").
  if (done > 0) writeFileSync(OUT + "updated.txt", new Date().toISOString().slice(0, 10) + "\n");
  if (failed) process.exitCode = 1;
}
