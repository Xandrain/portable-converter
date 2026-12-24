// Dropping a file on the hub offers every tool that opens it: the `accepts` of each tool in
// tools.ts is what its page and its code really take.
import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { FORMATS } from "../src/spec";
import { kindOf, TOOLS, toolsAccepting } from "../src/tools";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const strings = (list: string) => [...list.matchAll(/"([^"]+)"/g)].map((m) => m[1]);

/** Tool id -> the extensions its code takes: `accepts` in src/tools/*.ts, with the lists it names. */
const inCode = new Map<string, string[]>();
const sources = readdirSync(new URL("../src/tools/", import.meta.url)).filter((f) => f.endsWith(".ts")).map((f) => read(`src/tools/${f}`));
const lists = new Map(sources.flatMap((s) => [...s.matchAll(/^(?:export )?const (\w+) = (\[[^\]]*\]);/gm)].map((m) => [m[1], strings(m[2])] as const)));
for (const source of sources) {
  for (const [, id, accepts] of source.matchAll(/^ +id: (.+),\n +accepts: (.+),$/gm)) {
    // `markdown ? "markdown-pdf" : "office-pdf"`: one id for each side of the same test.
    const values = accepts.replace(/^\w+ \? /, "").split(" : ").map((v) => lists.get(v) ?? strings(v));
    strings(id).forEach((name, i) => inCode.set(name, values[i]));
  }
}

/** Without a list in the code: the file types of the button on the page. */
function onPage(path: string): string[] {
  const accept = /id="pick-files?"[^>]* accept="([^"]*)"/.exec(read(`${path.replace("/tools/", "")}index.html`))?.[1];
  if (!accept) return [];
  const pictures = ["jpg", "jpeg", "png", "webp", "gif", "bmp", "avif"];
  return accept.split(",").flatMap((a) => (a === "image/*" ? pictures : a.startsWith(".") ? [a.slice(1)] : []));
}

it("the hub offers a tool for every kind of file it opens, and for no other", () => {
  expect(inCode.size).toBeGreaterThan(15);
  for (const tool of TOOLS) {
    if (tool.accepts === "*") continue;
    const taken = inCode.get(tool.id) ?? onPage(tool.path);
    for (const extension of taken) expect(toolsAccepting(kindOf(`file.${extension}`)), `${tool.id}, .${extension}`).toContain(tool);
    // And the other way round: no link to a page that then refuses the file.
    const kinds = new Set(taken.map((e) => kindOf(`file.${e}`)));
    for (const kind of tool.accepts) expect(kinds.has(kind) || (tool.id === "audio-to-score" && ["mp4", "mov"].includes(kind)), `${tool.id} takes no ${kind}`).toBe(true);
    if (!inCode.has(tool.id)) continue;
    // All the names of a format: a "photo.jfif" is a JPEG.
    for (const kind of tool.accepts) expect(taken, tool.id).toEqual(expect.arrayContaining(FORMATS.find((f) => f.id === kind)?.extensions ?? [kind]));
  }
});

it("a format the converter does not read goes by its extension", () => {
  expect(["photo.JPEG", "scan.tif", "song.m4a", "score.musicxml", "a.b.abc", "photo.avif", "noextension", ".hidden"].map(kindOf)).toEqual(["jpg", "tiff", "aac", "musicxml", "abc", "avif", "", "hidden"]);
  expect(toolsAccepting("zip")).toEqual([]);
});
