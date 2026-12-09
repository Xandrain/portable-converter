// "Recently used" on the hub: the last tools that converted something in this browser.
// Kept in localStorage only: nothing is counted or sent anywhere.
const KEY = "haineaux-tools-recent";
const MAX = 5;

export interface RecentTool {
  path: string;
  title: string;
}

export function recentTools(): RecentTool[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(value)
      ? value.filter((v): v is RecentTool => typeof v?.path === "string" && typeof v?.title === "string").slice(0, MAX)
      : [];
  } catch {
    return [];
  }
}

export function rememberTool(tool: RecentTool): void {
  try {
    const list = [tool, ...recentTools().filter((t) => t.path !== tool.path)].slice(0, MAX);
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Storage disabled: nothing to remember.
  }
}
