// What the style sheets must not do.
import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

const WEB = new URL("../", import.meta.url);
const SHEETS = ["public", "src"].flatMap((folder) =>
  readdirSync(new URL(`${folder}/`, WEB), { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".css"))
    .map((name) => `${folder}/${name}`),
);

// Safari does not notice that the element is no longer empty: what the rule hides stays hidden
// (https://bugs.webkit.org/show_bug.cgi?id=239868).
it("no rule waits for an element to be filled with :has(:empty)", () => {
  expect(SHEETS).toContain("src/style.css");
  const rules = SHEETS.flatMap((sheet) => readFileSync(new URL(sheet, WEB), "utf8").match(/.*:has\((?:[^()]|\([^()]*\))*:empty.*/g) ?? []);
  expect(rules).toEqual([]);
});
