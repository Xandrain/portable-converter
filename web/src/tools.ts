// The tools of haineaux.com/tools: what the hub lists, what its search and its drop zone
// find, and where each tool lives. A new tool is one entry in TOOLS: the hub, the search
// and the drop zone pick it up.
import formatsJson from "@spec/formats.json";
import routesJson from "@spec/routes.json";
import { formatLabel, webPairs, type Pair } from "../shared/pairs.mjs";
import { FORMATS } from "./spec";

export type GroupId = "converters" | "images" | "pdf" | "media";

export interface Group {
  id: GroupId;
  name: string;
  path: string;
}

/** In the order of the hub. A group without tools is not shown. */
export const GROUPS: Group[] = [
  { id: "converters", name: "Converters", path: "/tools/converters/" },
  { id: "images", name: "Images", path: "/tools/images/" },
  { id: "pdf", name: "PDF", path: "/tools/pdf/" },
  { id: "media", name: "Audio and video", path: "/tools/media/" },
];

export interface Tool {
  id: string;
  group: GroupId;
  /** A verb first: "Compress an image". */
  name: string;
  description: string;
  path: string;
  /** Input format ids it accepts ("*" = every format the converter reads). */
  accepts: string[] | "*";
  /** Other words people search with. */
  keywords: string[];
  /** Screenshot shown on the hub, day and night versions. */
  preview?: { light: string; dark: string };
}

/** In the order of the hub within each group: the most common first. */
export const TOOLS: Tool[] = [
  {
    id: "converter",
    group: "converters",
    name: "Convert files",
    description:
      "Change the format of documents, images, video and audio, one file or whole folders at once, with a choice of quality, size and compression.",
    path: "/tools/converters/",
    accepts: "*",
    keywords: ["convert", "converter", "conversion", "format", "change", "transform", "export", "save as", "turn into"],
    preview: { light: "/tools/preview-light.webp", dark: "/tools/preview-dark.webp" },
  },
];

export const PAIRS: Pair[] = webPairs(formatsJson, routesJson);

export function toolsAccepting(format: string): Tool[] {
  return TOOLS.filter((t) => t.accepts === "*" || t.accepts.includes(format));
}

// ------------------------------------------------------------------ search

export interface SearchResult {
  title: string;
  path: string;
  detail: string;
}

/** Words that do not narrow a search ("jpg to png", "convert a pdf into word"). */
const STOP = new Set(["to", "into", "in", "a", "an", "the", "my", "file", "files", "online", "free", "2"]);

/** Every way of typing a format: its id, its extensions, its label words ("word" for docx). */
const FORMAT_WORDS = new Map<string, string[]>();
for (const f of FORMATS) {
  const words = new Set([f.id, ...f.extensions, ...f.label.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2)]);
  if (f.id === "docx" || f.id === "doc") words.add("word");
  if (f.id === "xlsx" || f.id === "xls") words.add("excel");
  if (f.id === "pptx" || f.id === "ppt") words.add("powerpoint");
  if (f.id === "jpg") words.add("jpeg");
  if (f.id === "agif") words.add("gif");
  FORMAT_WORDS.set(f.id, [...words]);
}

export function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/->|=>|→/g, " ")
    .split(/[^a-z0-9.]+/)
    .map((t) => t.replace(/^\.+/, ""))
    .filter((t) => t && !STOP.has(t));
}

const matches = (query: string, words: string[]) => words.some((w) => w.startsWith(query));

/** Tools, then conversion pages, best matches first. At most `limit` results. */
export function search(text: string, limit = 8): SearchResult[] {
  const query = tokens(text);
  if (!query.length) return [];
  const results: { score: number; result: SearchResult }[] = [];
  for (const tool of TOOLS) {
    const words = [...tokens(tool.name), ...tool.keywords.flatMap(tokens)];
    if (query.every((q) => matches(q, words))) {
      results.push({ score: 0, result: { title: tool.name, path: tool.path, detail: tool.description } });
    }
  }
  for (const pair of PAIRS) {
    const input = FORMAT_WORDS.get(pair.input)!;
    const output = FORMAT_WORDS.get(pair.output)!;
    const verbs = ["convert", "converter", "conversion"];
    // Formats are read in order: the first one named is the input.
    const formatsNamed = query.filter((q) => !matches(q, verbs));
    let ok = true;
    let score = 1;
    if (formatsNamed.length === 1) {
      ok = matches(formatsNamed[0], input) || matches(formatsNamed[0], output);
      score = matches(formatsNamed[0], input) ? 1 : 2;
    } else if (formatsNamed.length === 2) {
      ok = matches(formatsNamed[0], input) && matches(formatsNamed[1], output);
    } else if (formatsNamed.length > 2) {
      ok = false;
    }
    if (ok && formatsNamed.length) {
      results.push({ score, result: { title: `Convert ${pair.title}`, path: pair.path, detail: "" } });
    }
  }
  return results
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((r) => r.result);
}

export const pairLabel = (input: string, output: string) => `${formatLabel(input)} to ${formatLabel(output)}`;
