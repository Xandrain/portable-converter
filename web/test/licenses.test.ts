// Every component sent to the browser is on the licenses page, with its license texts.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import manifest from "../licenses/components.json";
import pkg from "../package.json";

const web = (p: string) => new URL(`../${p}`, import.meta.url);

describe("licenses page", () => {
  const listed = new Set(manifest.components.flatMap((c) => c.packages));

  it("lists every dependency of package.json", () => {
    for (const name of Object.keys(pkg.dependencies)) expect(listed.has(name), name).toBe(true);
  });

  it("lists only installed packages", () => {
    for (const name of listed) expect(existsSync(web(`node_modules/${name}/package.json`)), name).toBe(true);
  });

  it("has every license text, under distinct names", () => {
    const texts = [manifest.site.text, ...manifest.components.flatMap((c) => c.licenses)];
    for (const t of texts) {
      expect(existsSync(web(t.from)), t.from).toBe(true);
      expect(readFileSync(web(t.from), "utf8").length, t.from).toBeGreaterThan(200);
    }
    const byFile = new Map<string, string>();
    for (const t of texts) {
      expect(byFile.get(t.file) ?? t.from, t.file).toBe(t.from);
      byFile.set(t.file, t.from);
    }
  });

  it("names a source for every component", () => {
    for (const c of manifest.components) expect(c.source, c.name).toMatch(/^https:\/\//);
  });

  it("links every GPL, AGPL or LGPL component to the source of the version served", () => {
    for (const c of manifest.components) {
      if (!c.licenses.some((l) => /GPL/.test(l.label)) && !c.sourceOf) continue;
      expect(c.source, c.name).toMatch(/\/tree\/([0-9a-f]{40}|v?\d[\w.]*)$/);
      const served = Object.fromEntries(Object.keys(c.sourceOf ?? {}).map((name) => [name, JSON.parse(readFileSync(web(`node_modules/${name}/package.json`), "utf8")).version]));
      expect(Object.keys(served).length, c.name).toBeGreaterThan(0);
      expect(c.sourceOf, `${c.name}: package updated, check its "source"`).toEqual(served);
    }
  });

  it("gives the same source on the tool pages as on the licenses page", () => {
    const sources = manifest.components.map((c) => c.source);
    for (const page of ["pdf/compress", "pdf/to-word", "media/to-gif", "images/remove-background"]) {
      const href = /href="(https:\/\/github\.com[^"]*)"[^>]*>source/.exec(readFileSync(web(`${page}/index.html`), "utf8"))?.[1];
      expect(sources, page).toContain(href);
    }
  });
});
