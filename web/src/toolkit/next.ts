// "Next:" under the result: the other tools that open what this one made. The results go along.
import { detect } from "../formats";
import { handFiles } from "../handoff";
import { href, t } from "../i18n";
import { toolsAccepting } from "../tools";
import { el } from "./rows";

export interface Result {
  name: string;
  blob: Blob;
}

/** `here`: the tool of this page, by its id in TOOLS (src/tools.ts). Without results, the line goes. */
export function showNext(results: Result[], here: string): void {
  const line = document.getElementById("next")!;
  const formats = new Set(results.map((r) => detect(r.name)?.id));
  const [format] = formats;
  line.hidden = formats.size !== 1 || !format;
  if (line.hidden || !format) return;
  const links = toolsAccepting(format)
    .filter((tool) => tool.id !== here && tool.id !== "converter")
    .slice(0, 3)
    .map((tool) => el("a", { href: tool.path }, tool.name));
  if (here !== "converter") links.push(el("a", { href: href("/tools/converters/") }, t("Convert to another format")));
  for (const link of links) {
    link.addEventListener("click", async (event) => {
      event.preventDefault();
      const files = results.map((r) => ({ file: new File([r.blob], r.name, { type: r.blob.type }), folder: "" }));
      await handFiles(link.pathname, files).catch(() => undefined);
      location.assign(link.href);
    });
  }
  line.replaceChildren(`${t("Next:")} `, ...links.flatMap((link, i) => (i ? [" · ", link] : [link])));
  line.hidden = !links.length;
}
