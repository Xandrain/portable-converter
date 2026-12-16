// /tools/accessibility/: every accessibility tool, in the order of the registry (tools.ts), with
// the transcription of the media group first.
import "../style.css";
import "../toolkit/tool.css";
import "../music/music.css";
import { $, el } from "../music/page";
import { TOOLS } from "../tools";
import { registerServiceWorker } from "../sw";
import { t } from "../i18n";

registerServiceWorker();

$("group-tools").replaceChildren(
  ...[...TOOLS.filter((tool) => tool.id === "transcribe"), ...TOOLS.filter((tool) => tool.group === "accessibility")]
    .map((tool) => {
    const open = el("a", { className: "button primary", href: tool.path }, t("Open"));
    open.setAttribute("aria-label", t("Open: {tool}", { tool: tool.name }));
    return el("li", {}, el("div", {}, el("h2", {}, el("a", { href: tool.path }, tool.name)), el("p", {}, tool.description)), open);
  }),
);
