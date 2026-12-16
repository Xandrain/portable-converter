// Coverage of "Clean a text" against other lists (run by scripts/check-clean-text.mjs,
// which downloads them; skipped otherwise). Writes docs/clean-text-coverage.md.
import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { knownAction, lookalikeOf } from "../src/text/clean";

const FILE = process.env.CLEAN_TEXT_SOURCES;

/** Characters other lists name that clean.ts leaves alone on purpose, and why. */
const ON_PURPOSE: Record<number, string> = {
  0x1cbb: "Unassigned, not an invisible one: a browser shows it as a box.",
  0x1cbc: "Unassigned, not an invisible one: a browser shows it as a box.",
  0x3130: "Unassigned, not an invisible one: a browser shows it as a box (the source calls it a filler, but U+3164 is the Hangul filler, which is handled).",
  0x110b1: "Kaithi vowel sign I: a visible vowel sign.",
  0x0417: "Cyrillic Ze looks like the digit 3, not a letter: turning it into a digit would change real words.",
  0x0442: "Cyrillic te: not a look-alike of a Latin letter in Unicode's confusables.",
  0x0669: "Arabic-Indic digit nine: a digit, kept with the numbers it belongs to.",
  0x1d000: "The source gives this code to a Glagolitic letter by mistake: it is a visible Byzantine musical symbol.",
  0x1d0f0: "The source gives this code to a Glagolitic letter by mistake: it is a visible Byzantine musical symbol.",
  0x1d100: "The source gives this code to a Glagolitic letter by mistake: it is a visible musical symbol.",
  0x1d129: "The source gives this code to a Glagolitic letter by mistake: it is a visible musical symbol.",
  0x1d130: "The source gives this code to a Glagolitic letter by mistake: it is a visible musical symbol.",
  0x1d13f: "The source gives this code to a Glagolitic letter by mistake: it is a visible musical symbol.",
  0x1d140: "The source gives this code to a Glagolitic letter by mistake: it is a visible musical symbol.",
  0x1d145: "The source gives this code to a Glagolitic letter by mistake: it is a visible musical symbol.",
  0x1d150: "The source gives this code to a Glagolitic letter by mistake: it is a visible musical symbol.",
};
/** Tab, line feed, carriage return and printable ASCII: plain already. */
const PLAIN = new Set([0x09, 0x0a, 0x0d, ...Array.from({ length: 0x5f }, (_, i) => 0x20 + i)]);
const hex = (cp: number) => "U+" + cp.toString(16).toUpperCase().padStart(4, "0");

interface Sources {
  lists: { name: string; license: string; url: string; codePoints: number[] }[];
  lookalikes: { name: string; license: string; url: string; map: Record<string, string> };
}

describe.runIf(FILE)("clean text against other lists", () => {
  const sources: Sources = FILE ? JSON.parse(readFileSync(FILE, "utf8")) : { lists: [], lookalikes: { name: "", license: "", url: "", map: {} } };
  const rows: string[] = [];
  const notes = new Map<number, string>();
  const unexplained: string[] = [];

  it("handles every hidden, odd or control character another list names", () => {
    for (const s of sources.lists) {
      const missing = s.codePoints.filter((cp) => !PLAIN.has(cp) && !knownAction(cp));
      const optional = s.name.includes("typography option");
      for (const cp of missing) {
        if (optional) continue;
        if (ON_PURPOSE[cp]) notes.set(cp, ON_PURPOSE[cp]);
        else unexplained.push(`${hex(cp)} (${s.name})`);
      }
      rows.push(`| [${s.name}](${s.url}) | ${s.license} | ${s.codePoints.length} | ${s.codePoints.length - missing.length} | ${missing.map(hex).join(", ") || "none"} |`);
    }
    expect(unexplained).toEqual([]);
  });

  const look: string[] = [];
  it("knows every look-alike letter of another alphabet in Unicode's confusables", () => {
    const missing: string[] = [];
    let total = 0;
    for (const [from, to] of Object.entries(sources.lookalikes.map)) {
      if ([...from].length !== 1 || !/^[A-Za-z]$/.test(to) || !/\p{L}/u.test(from)) continue;
      // Latin variants are not another alphabet; styled letters (𝐀, Ａ, ℍ) go through the styled-letter rule.
      if (/\p{Script=Latin}/u.test(from) || from.normalize("NFKC") !== from) continue;
      total++;
      const ours = lookalikeOf(from);
      if (!ours) missing.push(`${from} ${hex(from.codePointAt(0)!)}`);
      else if (ours.toLowerCase() !== to.toLowerCase() && !(ours === "I" && to === "l")) look.push(`| ${from} | ${hex(from.codePointAt(0)!)} | ${to} | ${ours} |`);
    }
    look.unshift(`${total} letters of other alphabets that Unicode's confusables map to a Latin letter; ${total - missing.length} in clean.ts.`);
    expect(missing).toEqual([]);
  });

  it("writes docs/clean-text-coverage.md", () => {
    const md = `# Clean a text: coverage check

Made by \`web/scripts/check-clean-text.mjs\` on ${new Date().toISOString().slice(0, 10)}. The lists of
\`web/src/text/clean.ts\` are written by hand; this compares them with Unicode's data and with
the lists of other open-source projects. Their code is not used by the site.

## Hidden, odd and control characters

| Source | Licence | Listed | Handled | Not handled |
| --- | --- | ---: | ---: | --- |
${rows.join("\n")}

${notes.size ? `Left alone on purpose:\n\n${[...notes].sort((a, b) => a[0] - b[0]).map(([cp, why]) => `- ${hex(cp)}: ${why}`).join("\n")}\n` : ""}
The typography option leaves on purpose the quotes and dashes it does not list: guillemets
(« » ‹ ›), the quotes of Chinese and Japanese (「 」 〝 〞), and dashes that belong to one
writing system (Armenian, Hebrew, Mongolian, Canadian syllabics, Japanese). They are part of
those languages, not a sign of anything.

## Look-alike letters

Source: [${sources.lookalikes.name}](${sources.lookalikes.url}), ${sources.lookalikes.license}.

${look[0]} Latin variants (ɑ, ı, ſ) are not counted: they are letters of the Latin alphabet that real
languages use (Turkish ı), so they are left alone. Styled letters (𝐀, Ａ, ℍ) are counted under the
styled-letter rule instead.
${look.length > 1 ? `\nWhere clean.ts picks another letter (the confusables map to one "prototype"; clean.ts keeps the letter's case):\n\n| Letter | Code | Confusables | clean.ts |\n| --- | --- | --- | --- |\n${look.slice(1).join("\n")}\n` : ""}`;
    writeFileSync(new URL("../../docs/clean-text-coverage.md", import.meta.url), md);
  });
});
