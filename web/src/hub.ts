// The hub, haineaux.com/tools: drop a file to see the tools that open it, search the
// tools and conversion pages, the recently used tools, then every tool by group.
import "./style.css";
import "./hub.css";
import { fromFileList, type InputFile } from "./files";
import { dropAnywhere } from "./drop";
import { identify } from "./sniff";
import { handFiles } from "./handoff";
import { ConversionMatrix, loadRules } from "./matrix";
import { forgetRecent, recentTools } from "./recent";
import { openPage } from "./open";
import { GROUPS, kindOf, pairLabel, PAIRS, search, TOOLS, toolsAccepting, type Tool } from "./tools";
import { formatLabel } from "../shared/pairs.mjs";
import { href, LANG, t, tn } from "./i18n";

openPage();

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

const matrix = new ConversionMatrix(loadRules("web"));

// ------------------------------------------------------------------ groups

function toolItem(tool: Tool): HTMLLIElement {
  const item = el("li", { className: "tool" });
  if (tool.preview) {
    const shot = el("a", { className: "shot", href: tool.path, tabIndex: -1 });
    shot.setAttribute("aria-hidden", "true");
    for (const [theme, src] of [["light", tool.preview.light], ["dark", tool.preview.dark]] as const) {
      shot.append(el("img", { className: `only-${theme}`, src, width: 840, height: 525, alt: "", loading: "lazy" }));
    }
    item.append(shot);
  }
  const text = el("div", {}, el("h3", {}, el("a", { href: tool.path }, tool.name)), el("p", {}, tool.description));
  if (tool.id === "converter") {
    const examples = ["heic>jpg", "mp4>mp3", "png>ico"]
      .map((k) => PAIRS.find((p) => `${p.input}>${p.output}` === k))
      .filter((p) => p !== undefined);
    const line = el("p", { className: "formats" });
    for (const p of examples) line.append(el("a", { href: href(p.path) }, pairLabel(p.input, p.output)), " · ");
    line.append(el("a", { href: `${href("/tools/converters/")}#every-conversion` }, t("All {n} conversions", { n: PAIRS.length })));
    text.append(line);
  }
  text.append(el("p", { className: "open" }, Object.assign(el("a", { className: "button primary", href: tool.path }, t("Open")), { ariaLabel: t("Open: {tool}", { tool: tool.name }) })));
  item.append(text);
  return item;
}

const MUSIC_TOOLS: Tool = {
  id: "music-tools",
  group: "music",
  name: t("Music tools"),
  description: t("Find, read and transpose scores, turn a recording into notes, profile an improvisation, write a song book."),
  path: href("/tools/music/"),
  accepts: [],
  keywords: [],
};

const ACCESS_TOOLS: Tool = {
  id: "access-tools",
  group: "accessibility",
  name: t("Accessibility tools"),
  description: t("Transcription, reading aloud, easier reading, colour blindness, image descriptions."),
  path: href("/tools/accessibility/"),
  accepts: [],
  keywords: [],
};

function renderGroups(): void {
  const root = $("groups");
  for (const group of GROUPS) {
    let tools = TOOLS.filter((t) => t.group === group.id);
    if (!tools.length) continue;
    // The music and accessibility tools have their own page: one entry here leads to it.
    if (group.id === "music") tools = [MUSIC_TOOLS];
    if (group.id === "accessibility") tools = [ACCESS_TOOLS];
    const id = `group-${group.id}`;
    root.append(
      el("section", { className: "group-block" },
        Object.assign(el("h2", { id }, group.name)),
        Object.assign(el("ul", { className: "tools" }, ...tools.map(toolItem)), {}),
      ),
    );
    root.lastElementChild!.setAttribute("aria-labelledby", id);
  }
}

// ------------------------------------------------------------------ recently used

function renderRecent(): void {
  const recent = recentTools();
  if (!recent.length) return;
  $("recent-list").replaceChildren(...recent.map((t) => el("li", {}, el("a", { href: t.path }, t.title))));
  $("recent").hidden = false;
}

$("recent-clear").addEventListener("click", () => {
  forgetRecent();
  $("recent").hidden = true;
  $("recent-list").replaceChildren();
  // The button that had the focus is gone.
  $("hub-search").focus({ preventScroll: true });
});

// ------------------------------------------------------------------ search

const searchInput = $<HTMLInputElement>("hub-search");
const results = $("search-results");

function renderSearch(): void {
  const found = search(searchInput.value);
  results.replaceChildren(
    ...found.map((r) => el("li", {}, el("a", { href: r.path }, r.title), r.detail ? el("span", { className: "muted" }, ` ${r.detail}`) : "")),
  );
  if (searchInput.value.trim() && !found.length) {
    results.append(el("li", { className: "muted" }, t("No tool matches. Try a format name, such as PDF or MP3.")));
  }
}

searchInput.addEventListener("input", renderSearch);
searchInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") results.querySelector("a")?.click();
});
document.addEventListener("keydown", (e) => {
  const target = e.target as HTMLElement | null;
  if (e.key === "/" && !target?.closest("input, textarea, select")) {
    e.preventDefault();
    searchInput.focus();
  }
});

// ------------------------------------------------------------------ drop a file

const actions = $("actions");

/** Links that open a tool with the dropped files already in it. */
function handLink(label: string, target: string, files: InputFile[], title?: string): HTMLAnchorElement {
  const link = el("a", { href: target }, label);
  if (title) link.setAttribute("aria-label", title);
  link.addEventListener("click", (e) => {
    e.preventDefault();
    void handFiles(target, files)
      .catch(() => {})
      .then(() => location.assign(target));
  });
  return link;
}

async function showActions(dropped: InputFile[]): Promise<void> {
  // The name may not say what the file is (no extension, a JPEG named .png).
  const found = await identify(dropped);
  const files = found.filter((f) => toolsAccepting(kindOf(f.file.name)).length);
  const formats = [...new Set(files.map((f) => kindOf(f.file.name)))];
  const what = found.length === 1 ? found[0].file.name : tn(found.length, "{n} file", "{n} files");
  actions.replaceChildren(el("h2", {}, t("What you can do with {what}", { what })));
  actions.hidden = false;
  if (!formats.length) {
    actions.append(el("p", {}, t("No tool here opens this kind of file yet.")));
    return;
  }
  if (files.length < found.length) {
    actions.append(el("p", { className: "note" }, tn(found.length - files.length, "{n} of them has a format no tool here opens: it is left out.", "{n} of them have a format no tool here opens: they are left out.")));
  }
  const list = el("ul", { className: "action-list" });
  const tools = formats.map(toolsAccepting).reduce((a, b) => a.filter((t) => b.includes(t)));
  const outputs = matrix.commonOutputs(formats);
  if (outputs.length) {
    const links = el("p", { className: "inline-links" });
    for (const output of outputs) {
      const single = formats.length === 1 ? PAIRS.find((p) => p.input === formats[0] && p.output === output) : undefined;
      const target = href(single ? single.path : `/tools/converters/?to=${encodeURIComponent(output)}`);
      links.append(handLink(formatLabel(output, LANG), target, files, t("Convert to {format}", { format: formatLabel(output, LANG) })), " ");
    }
    list.append(el("li", {}, el("strong", {}, t("Convert to")), links));
  } else if (formats.length > 1 && (!tools.length || formats.every((f) => matrix.outputsFor(f).length))) {
    list.append(el("li", {}, t("These files have no output format in common: drop them in separate batches.")));
  }
  for (const tool of tools) {
    if (tool.id === "converter") continue;
    list.append(el("li", {}, handLink(tool.name, tool.path, files), el("span", { className: "muted" }, ` ${tool.description}`)));
  }
  actions.append(list);
  actions.querySelector("a")?.focus({ preventScroll: true });
  actions.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

const drop = $("hub-drop");
const picker = $<HTMLInputElement>("hub-files");
$("hub-pick").addEventListener("click", () => picker.click());
picker.addEventListener("change", () => {
  if (picker.files?.length) void showActions(fromFileList(picker.files));
  picker.value = "";
});
dropAnywhere(drop, (files) => void showActions(files));
document.addEventListener("paste", (e) => {
  const target = e.target as HTMLElement | null;
  if (target?.closest("input, textarea, select")) return;
  if (e.clipboardData?.files.length) {
    e.preventDefault();
    void showActions(fromFileList(e.clipboardData.files));
  }
});

renderRecent();
renderGroups();
