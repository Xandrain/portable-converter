// Find sheet music: one search across the catalogues of IMSLP, Mutopia and OpenScore
// (shared/sheetmusic.mjs), each work once with a link per library. The index is a file of
// this site; the libraries are only reached when a link is clicked.
import "../style.css";
import "../toolkit/tool.css";
import "./sheetMusic.css";
import indexUrl from "virtual:sheet-music-index";
import { elsewhere, linkUrl, type Link } from "../../shared/sheetmusic.mjs";
import type { Hit } from "./sheetMusicSearch";
import { registerServiceWorker } from "../sw";
import { LANG, t, tn } from "../i18n";

registerServiceWorker();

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
const PAGE = 30;

const worker = new Worker(new URL("./sheetMusic.worker.ts", import.meta.url), { type: "module" });
let ready = false;
let summary = "";
let asked = 0;
let limit = PAGE;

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

function render(hits: Hit[], total: number, query: string): void {
  list.replaceChildren(
    ...hits.map((hit) =>
      el(
        "li",
        {},
        el("p", { className: "work" }, el("span", { className: "work-title" }, hit.title), el("span", { className: "work-composer" }, hit.composer)),
        el(
          "p",
          { className: "work-links" },
          ...hit.links.map((link) => el("a", { className: "button", href: linkUrl(link, hit.title, hit.composerKey), target: "_blank", rel: "noopener" }, linkLabel(link, hit))),
        ),
      ),
    ),
  );
  more.hidden = hits.length >= total;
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
  history.replaceState(null, "", url);
  if (!ready) return;
  if (!query.trim()) return render([], 0, "");
  worker.postMessage({ type: "search", id: ++asked, query, limit });
}

worker.onmessage = (event: MessageEvent) => {
  const msg = event.data;
  if (msg.type === "ready") {
    ready = true;
    const date = dateText(msg.date);
    summary = date
      ? t("{n} works from IMSLP, Mutopia and OpenScore, updated {date}.", { n: count(msg.works), date })
      : t("{n} works from IMSLP, Mutopia and OpenScore.", { n: count(msg.works) });
    status.textContent = summary;
    if (input.value.trim()) search();
  } else if (msg.type === "error") {
    status.textContent = t("The catalogue could not be loaded. Check your connection and reload the page.");
    status.classList.add("error");
  } else if (msg.type === "results" && msg.id === asked) {
    render(msg.hits, msg.total, input.value);
  }
};
worker.postMessage({ type: "load", url: indexUrl });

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
more.addEventListener("click", () => {
  limit += PAGE;
  search();
});

const initial = new URL(location.href).searchParams.get("q");
if (initial) input.value = initial;
