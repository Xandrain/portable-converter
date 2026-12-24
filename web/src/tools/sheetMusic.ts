// Find sheet music: one search across the catalogues of IMSLP, Mutopia and OpenScore
// (shared/sheetmusic.mjs), each work once with a link per library. The index is a file of
// this site; the libraries are only reached when a link is clicked.
import "../style.css";
import "../toolkit/tool.css";
import "./sheetMusic.css";
import indexUrl from "virtual:sheet-music-index";
import { elsewhere, linkUrl, type Link } from "../../shared/sheetmusic.mjs";
import type { Hit } from "./sheetMusicSearch";
import { openPage } from "../open";
import { keepOffline } from "../sw";
import { handFiles } from "../handoff";
import { friendlyError } from "../errors";
import { crash } from "../worker";
import { href, LANG, t, tn } from "../i18n";

openPage();

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

const input = $<HTMLInputElement>("sheet-q");
const status = $("sheet-status");
const list = $<HTMLOListElement>("sheet-results");
const more = $<HTMLButtonElement>("sheet-more");
const away = $("sheet-elsewhere");
const viewable = $<HTMLInputElement>("sheet-viewable");
const PAGE = 30;

let ready = false;
let failed = false;
let summary = "";
let asked = 0;
let limit = PAGE;
/** OpenScore songs this site serves as MusicXML (scripts/sheet-music/lieder.mjs). */
let lieder: { key: string; files: Record<string, [number, number]> } | null = null;

const count = (n: number) => n.toLocaleString(LANG === "fr" ? "fr-FR" : "en-US");

function dateText(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(LANG === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
}

/** "IMSLP", "IMSLP · 6 Lieder, Op.48", "Mutopia PDF · No. 2", "OpenScore". */
function linkLabel(link: Link, hit: Hit): string {
  const [src, ref, note] = link;
  let label = src === "i" ? "IMSLP" : src === "m" ? (ref?.startsWith("#") ? "Mutopia" : t("Mutopia PDF")) : "OpenScore";
  if (src === "i" && ref) {
    const set = ref.replace(/_/g, " ").replace(/\s*\([^()]*\)$/, "");
    if (set !== hit.title) label += ` · ${t("in {set}", { set })}`;
  }
  if (note) label += ` · ${note.replace(/^No\. /, t("No. "))}`;
  return label;
}

// Inside a folded list the library is already named: a piece's button shows only its name.
// An OpenScore song this site serves as MusicXML also gets a button to open it in the viewer.
function linkNode(link: Link, hit: Hit, short = false): Node {
  const a = el("a", { className: "button", href: linkUrl(link, hit.title, hit.composerKey), target: "_blank", rel: "noopener" }, short && link[2] ? linkLabel(link, hit).replace(/^.*? · /, "") : linkLabel(link, hit));
  const where = link[0] === "o" && link[1] ? lieder?.files[link[1]] : undefined;
  if (!where || !lieder) return a;
  const open = el("button", { type: "button", className: "button" }, t("Open in the score viewer"));
  const key = lieder.key;
  open.addEventListener("click", () => void openInViewer(key, where, hit.title, open));
  const both = document.createDocumentFragment();
  both.append(a, open);
  return both;
}

/** Fetches one song from the Lieder file (an HTTP range of this site) and hands it to the viewer. */
async function openInViewer(key: string, [offset, length]: [number, number], title: string, button: HTMLButtonElement): Promise<void> {
  button.disabled = true;
  try {
    const res = await fetch(`/tools/engines/${key}`, { headers: { Range: `bytes=${offset}-${offset + length - 1}` } });
    if (res.status !== 206 && res.status !== 200) throw new Error(`HTTP ${res.status}`);
    let bytes = await res.arrayBuffer();
    if (res.status === 200) bytes = bytes.slice(offset, offset + length);
    const target = href("/tools/music/score-viewer/");
    const file = new File([bytes], `${title.replace(/[\\/:*?"<>|]+/g, " ").trim() || "score"}.mxl`, { type: "application/vnd.recordare.musicxml" });
    await handFiles(target, [{ file, folder: "" }]);
    location.assign(target);
  } catch {
    button.disabled = false;
    status.textContent = t("This score could not be opened. Check your connection and try again.");
  }
}

/** One button per link; a library with more than 3 pieces (Goldberg: 32 PDFs) folds them in a list. */
function linkNodes(hit: Hit): Node[] {
  const nodes: Node[] = [];
  for (const src of ["i", "o", "m"]) {
    const links = hit.links.filter((l) => l[0] === src);
    if (links.length <= 3) nodes.push(...links.map((l) => linkNode(l, hit)));
    else {
      const name = src === "i" ? "IMSLP" : src === "o" ? "OpenScore" : t("Mutopia PDF");
      nodes.push(el("details", { className: "work-pieces" }, el("summary", { className: "button" }, `${name} · ${tn(links.length, "{n} piece", "{n} pieces", { n: links.length })}`), el("div", {}, ...links.map((l) => linkNode(l, hit, true)))));
    }
  }
  return nodes;
}

function render(hits: Hit[], total: number, query: string): void {
  list.replaceChildren(
    ...hits.map((hit) =>
      el(
        "li",
        {},
        el("p", { className: "work" }, el("span", { className: "work-title" }, hit.title), el("span", { className: "work-composer" }, hit.composer)),
        el("div", { className: "work-links" }, ...linkNodes(hit)),
      ),
    ),
  );
  more.hidden = hits.length >= total;
  if (viewable.checked) {
    status.textContent = total === 0 ? t("No song found for “{query}”.", { query: query.trim() }) : tn(total, "{n} song opens in the score viewer.", "{n} songs open in the score viewer.", { n: count(total) });
    away.hidden = true;
    return;
  }
  if (!query.trim()) {
    status.textContent = summary;
    away.hidden = true;
    return;
  }
  status.textContent = total === 0 ? t("No work found for “{query}”.", { query: query.trim() }) : tn(total, "{n} work found.", "{n} works found.", { n: count(total) });
  const links = elsewhere(query);
  $<HTMLAnchorElement>("go-musopen").href = links.musopen;
  $<HTMLAnchorElement>("go-cpdl").href = links.cpdl;
  away.hidden = false;
}

function search(): void {
  const query = input.value;
  const url = new URL(location.href);
  if (query.trim()) url.searchParams.set("q", query.trim());
  else url.searchParams.delete("q");
  if (viewable.checked) url.searchParams.set("viewer", "1");
  else url.searchParams.delete("viewer");
  history.replaceState(null, "", url);
  if (failed) worker = openCatalogue(); // the connection may be back
  if (!ready) return;
  if (!query.trim() && !viewable.checked) return render([], 0, "");
  void keepOffline([indexUrl]);
  worker.postMessage({ type: "search", id: ++asked, query, limit, viewable: viewable.checked });
}

function openCatalogue(): Worker {
  const w = new Worker(new URL("./sheetMusic.worker.ts", import.meta.url), { type: "module" });
  failed = false;
  w.onmessage = answer;
  w.onerror = (event) => notLoaded(crash(event, t("The search stopped.")));
  w.postMessage({ type: "load", url: indexUrl });
  return w;
}

function notLoaded(error: unknown): void {
  worker.terminate();
  ready = false;
  failed = true;
  status.textContent = friendlyError(error).text;
  status.classList.add("error");
}

function answer(event: MessageEvent): void {
  const msg = event.data;
  if (msg.type === "ready") {
    ready = true;
    lieder = msg.lieder;
    const date = dateText(msg.date);
    summary = date
      ? t("{n} works from IMSLP, Mutopia and OpenScore, updated {date}.", { n: count(msg.works), date })
      : t("{n} works from IMSLP, Mutopia and OpenScore.", { n: count(msg.works) });
    status.textContent = summary;
    status.classList.remove("error");
    if (msg.viewable > 0) {
      $("sheet-viewable-n").textContent = `(${count(msg.viewable)})`;
      $("sheet-filter").hidden = false;
    } else viewable.checked = false;
    if (input.value.trim() || viewable.checked) search();
  } else if (msg.type === "error") notLoaded(new Error(msg.message));
  else if (msg.type === "results" && msg.id === asked) {
    render(msg.hits, msg.total, input.value);
  }
}
let worker = openCatalogue();

let timer: number | undefined;
input.addEventListener("input", () => {
  limit = PAGE;
  clearTimeout(timer);
  timer = window.setTimeout(search, 120);
});
$<HTMLFormElement>("sheet-form").addEventListener("submit", (e) => {
  e.preventDefault();
  clearTimeout(timer);
  search();
});
viewable.addEventListener("change", () => {
  limit = PAGE;
  search();
  input.focus();
});
more.addEventListener("click", () => {
  limit += PAGE;
  search();
});

const initial = new URL(location.href).searchParams.get("q");
if (initial) input.value = initial;
viewable.checked = new URL(location.href).searchParams.get("viewer") === "1";
