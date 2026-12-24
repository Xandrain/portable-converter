// "Recently used" on the hub: the last tools that converted something in this browser.
// Kept in localStorage only: nothing is counted or sent anywhere. Only the English
// address is kept (/tools/pdf/merge/), so that the list shows in either language.
import formatsJson from "@spec/formats.json";
import { basePath } from "../shared/i18n.mjs";
import { pairFromPath } from "../shared/pairs.mjs";
import { href, t } from "./i18n";
import { pairLabel, TOOLS } from "./tools";

const KEY = "haineaux-tools-recent";
const MAX = 5;

export interface RecentTool {
  path: string;
  title: string;
}

function stored(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(value)) return [];
    const paths = value.map((v) => (typeof v === "string" ? v : typeof v?.path === "string" ? v.path : null));
    // Older versions of some pages stored a name ("alt-text") that leads nowhere.
    return [...new Set(paths.filter((p): p is string => !!p?.startsWith("/")).map(basePath))];
  } catch {
    return [];
  }
}

/** Name of the tool or conversion page at `path` (English address), or null. */
function titleOf(path: string): string | null {
  const tool = TOOLS.find((t) => basePath(t.path) === path);
  if (tool) return tool.name;
  const pair = pairFromPath(path, formatsJson);
  return pair ? t("Convert {pair}", { pair: pairLabel(pair.input, pair.output) }) : null;
}

export function recentTools(): RecentTool[] {
  return stored()
    .map((path) => ({ path: href(path), title: titleOf(path) }))
    .filter((r): r is RecentTool => r.title !== null)
    .slice(0, MAX);
}

/** Empties the list. */
export function forgetRecent(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Storage disabled: there is no list.
  }
}

/** Remember the page at `path` (either language), once the tool has been used. */
export function rememberTool(path: string): void {
  try {
    const base = basePath(path);
    const list = [base, ...stored().filter((p) => p !== base)].slice(0, MAX);
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Storage disabled: nothing to remember.
  }
}
