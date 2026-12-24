// What people type in the search of the hub, in both languages (searches.json): the tool
// they look for comes first, also with a typing mistake in a word.
import { expect, it, vi } from "vitest";
import SEARCHES from "./searches.json";

/** One mistake in a word, at its start, middle and end: a letter missing, wrong, extra, doubled, or two swapped. */
function slips(word: string): string[] {
  const out = [0, word.length >> 1, word.length - 2].flatMap((i) => {
    const [before, letter, after] = [word.slice(0, i), word[i], word.slice(i + 1)];
    return [before + after, `${before}q${after}`, `${before}q${letter}${after}`, before + letter + letter + after, before + after[0] + letter + after.slice(1)];
  });
  return [...new Set(out)].filter((w) => w !== word);
}

/** Is it the page looked for? Some searches have two good answers ("pdf/organize|pdf/split"). */
const right = (path: string | undefined, wanted: string) => wanted.split("|").some((w) => path?.includes(w));

for (const lang of ["fr", "en"] as const) {
  /** The search and the tools as the pages in this language have them. */
  const load = async () => {
    vi.resetModules();
    vi.stubGlobal("document", { documentElement: { lang } });
    return import("../src/tools");
  };
  const searches = Object.entries(SEARCHES[lang]);

  it(`${lang}: the right tool first, for 95 % of the searches`, async () => {
    const { search, TOOLS } = await load();
    const first = (q: string) => search(q)[0]?.path ?? "nothing";
    const misses = searches.filter(([q, tool]) => !right(first(q), tool)).map(([q, tool]) => `${q}: ${first(q)}, not ${tool}`);
    expect(misses.length / searches.length, misses.join("\n")).toBeLessThan(0.05);
    // Every tool can be found: one of the searches gives it first.
    const found = new Set(searches.map(([q]) => first(q)));
    expect(TOOLS.filter((tool) => !found.has(tool.path)).map((tool) => tool.id)).toEqual([]);
  });

  it(`${lang}: one mistake in a word of 5 letters or more changes nothing, 95 times out of 100`, async () => {
    const { search } = await load();
    let tried = 0;
    const misses: string[] = [];
    for (const [q, tool] of searches) {
      if (!right(search(q)[0]?.path, tool)) continue;
      const parts = q.split(/([\s'-]+)/);
      parts.forEach((word, i) => {
        if (word.length < 5) return;
        for (const slip of slips(word)) {
          tried++;
          const typed = [...parts.slice(0, i), slip, ...parts.slice(i + 1)].join("");
          const path = search(typed)[0]?.path;
          if (!right(path, tool)) misses.push(`${typed}: ${path}, not ${tool}`);
        }
      });
    }
    expect(tried).toBeGreaterThan(500);
    expect(misses.length / tried, misses.slice(0, 50).join("\n")).toBeLessThan(0.05);
  }, 30_000);

  it(`${lang}: nothing for what no tool here does`, async () => {
    const { search } = await load();
    for (const q of ["qr code", "epub", "météo", "weather", "calculatrice", "calculator", "traduction", "translate", "facture", "invoice"]) expect(search(q), q).toEqual([]);
  });
}
