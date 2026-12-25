// Every English string the pages show has its French version: the t() and tn() strings
// of src/, the messages workers send in English (translated by the page), the names of
// the shared spec and the strings the build writes (post-build.mjs).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import formats from "@spec/formats.json";
import settings from "@spec/settings.json";
import manifest from "../licenses/components.json";
import { FR } from "../i18n/fr.mjs";
import { FR_PAGES } from "../i18n/fr-pages.mjs";
import { frenchTypography, langOfPath, localize, basePath, langSwitch } from "../shared/i18n.mjs";
import { hasEnglish, translatePage } from "../shared/translate.mjs";
import { expandPartials } from "../shared/partials.mjs";
import { pairFromPath, pairTitle } from "../shared/pairs.mjs";

const SRC = new URL("../src/", import.meta.url);

function files(dir: URL): URL[] {
  return readdirSync(dir).flatMap((name) => {
    const url = new URL(name, dir);
    return statSync(url).isDirectory() ? files(new URL(`${name}/`, dir)) : name.endsWith(".ts") ? [url] : [];
  });
}

const STRING = String.raw`"((?:[^"\\]|\\.)*)"`;
const unescape = (s: string): string => {
  try {
    return JSON.parse(`"${s}"`) as string;
  } catch {
    return s;
  }
};

/** The strings of the code that are shown translated. */
function codeStrings(): Map<string, string> {
  const found = new Map<string, string>();
  for (const url of files(SRC)) {
    const code = readFileSync(url, "utf8");
    const where = url.pathname.split("/src/")[1];
    const add = (s: string) => found.set(unescape(s), where);
    for (const m of code.matchAll(new RegExp(String.raw`\bt\(\s*${STRING}`, "g"))) add(m[1]);
    for (const m of code.matchAll(new RegExp(String.raw`\btn\([^"]*?${STRING},\s*${STRING}`, "g"))) {
      add(m[1]);
      add(m[2]);
    }
    for (const m of code.matchAll(new RegExp(String.raw`\bzipName:\s*(?:[^"\n]*\?\s*)?${STRING}(?:\s*:\s*${STRING})?`, "g"))) {
      add(m[1]);
      if (m[2]) add(m[2]);
    }
    // Sizes with words in them ("55 MB (Python and pdf2docx)"); "15 MB" needs no text.
    for (const m of code.matchAll(new RegExp(STRING, "g"))) {
      if (/^(?:about )?\d[\d.]* MB\b.*[a-z]{3}/.test(unescape(m[1]))) add(m[1]);
    }
    // Messages written in English by workers, translated by the page.
    if (/\.worker\.ts$/.test(url.pathname)) {
      for (const m of code.matchAll(new RegExp(String.raw`new (?:Gif)?Error\(\s*(?:[^"\n]*\?\s*)?${STRING}(?:\s*:\s*${STRING})?`, "g"))) {
        add(m[1]);
        if (m[2]) add(m[2]);
      }
      for (const m of code.matchAll(new RegExp(String.raw`kind: "status", text: ${STRING}`, "g"))) add(m[1]);
    }
  }
  return found;
}

describe("French texts", () => {
  it("cover every string of the code", () => {
    const missing = [...codeStrings()].filter(([en]) => FR[en] === undefined).map(([en, where]) => `${where}: ${en}`);
    expect(missing).toEqual([]);
  });

  it("cover the names of the spec and of the licenses page", () => {
    const names = [
      ...formats.families.flatMap((f) => [f.label, f.label.toLowerCase()]),
      ...formats.formats.map((f) => f.label),
      ...Object.values(settings).flatMap((s) => ("options" in s ? (s.options as { label: string }[]).map((o) => o.label) : [])),
      ...manifest.components.flatMap((c) => [...c.usedBy, ...(c.detail ? [c.detail] : []), ...c.licenses.map((l) => l.label)]).filter(hasEnglish),
    ];
    const dict = { ...FR, ...FR_PAGES };
    expect(names.filter((n) => dict[n] === undefined)).toEqual([]);
  });

  it("keep their placeholders", () => {
    const names = (s: string) => [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();
    for (const [en, fr] of Object.entries(FR)) expect(names(fr), en).toEqual(names(en));
  });

  it("use French typography", () => {
    expect(frenchTypography("Contact : a « b » ? !")).toBe("Contact : a « b »  ? !".replace("  ?", " ?"));
    expect(frenchTypography("1:30, https://x")).toBe("1:30, https://x");
  });
});

describe("French addresses", () => {
  it("add /fr/ to pages only", () => {
    expect(localize("/tools/", "fr")).toBe("/tools/fr/");
    expect(localize("/tools/pdf/merge/", "fr")).toBe("/tools/fr/pdf/merge/");
    expect(localize("/tools/converters/?to=png", "fr")).toBe("/tools/fr/converters/?to=png");
    expect(localize("/tools/converters/#every-conversion", "fr")).toBe("/tools/fr/converters/#every-conversion");
    expect(localize("/tools/site.css", "fr")).toBe("/tools/site.css");
    expect(localize("/tools/licenses/gpl-3.0.txt", "fr")).toBe("/tools/licenses/gpl-3.0.txt");
    expect(localize("/tools/engines/x/", "fr")).toBe("/tools/engines/x/");
    expect(localize("/", "fr")).toBe("/");
    expect(localize("/tools/fr/pdf/merge/", "en")).toBe("/tools/pdf/merge/");
    expect(localize("/tools/fr/pdf/merge/", "fr")).toBe("/tools/fr/pdf/merge/");
  });

  it("tell the language of a page", () => {
    expect(langOfPath("/tools/fr/")).toBe("fr");
    expect(langOfPath("/tools/fr")).toBe("fr");
    expect(langOfPath("/tools/french/")).toBe("en");
    expect(basePath("/tools/fr/converters/jpg-to-png/")).toBe("/tools/converters/jpg-to-png/");
  });

  it("read the conversion of a French conversion page", () => {
    expect(pairFromPath("/tools/fr/converters/mp4-to-animated-gif/", formats)).toEqual({ input: "mp4", output: "agif" });
    expect(pairTitle("mp4", "agif", "fr")).toBe("MP4 en GIF animé");
  });

  it("switch between the two languages of the same page", () => {
    const html = langSwitch("/tools/pdf/merge/", "fr");
    expect(html).toContain('href="/tools/pdf/merge/" hreflang="en" lang="en" data-lang="en"');
    expect(html).toContain('href="/tools/fr/pdf/merge/" hreflang="fr" lang="fr" data-lang="fr" aria-current="true"');
    expect(html).toContain('aria-label="FR, langue\u00a0: Français"');
    expect(langSwitch("/tools/pdf/merge/", "en")).toContain('href="/tools/fr/pdf/merge/" hreflang="fr" lang="fr" data-lang="fr"');
  });
});

describe("translatePage", () => {
  const dict = { "Hello": "Bonjour", "Read the": "Lisez la", "notes": "notes", "Tip": "Astuce", ": it works.": ": ça marche.", "Logo": "Logo de la page", "High": "Haute", "High@images/to-svg": "Élevé" };
  const page = (body: string) => `<html lang="en"><head><link rel="canonical" href="https://haineaux.com/tools/pdf/merge/" /></head><body>${body}</body></html>`;

  it("translates texts and attributes, and links to French pages", () => {
    const out = translatePage(page(`<p>Hello</p><p>Read the <a href="/tools/licenses/">notes</a></p><img src="/tools/icon.svg" alt="Logo" /><p><strong>Tip</strong>: it works.</p>`), "/tools/pdf/merge/", "fr", dict);
    expect(out).toContain('<html lang="fr">');
    expect(out).toContain("<p>Bonjour</p>");
    expect(out).toContain('<p>Lisez la <a href="/tools/fr/licenses/">notes</a></p>');
    expect(out).toContain('src="/tools/icon.svg" alt="Logo de la page"');
    expect(out).toContain("<strong>Astuce</strong> : ça marche.");
    expect(out).toContain('href="https://haineaux.com/tools/fr/pdf/merge/"');
  });

  it("links to the French page of another site when it has one", () => {
    const out = translatePage(page('<a href="https://www.europeana.eu/en">JPEG</a><a href="https://openverse.org/">PNG</a>'), "/tools/images/public-domain/", "fr", FR_PAGES);
    expect(out).toContain('<a href="https://www.europeana.eu/fr">JPEG</a><a href="https://openverse.org/">PNG</a>');
  });

  it("shows who offers the tools and the legal links at the foot of every page", () => {
    const foot = expandPartials('<!--#footer home="no"-->');
    const links = (html: string) => [...html.matchAll(/<a href="(\/legal\/[^"]*)"[^>]*>([^<]+)</g)].map((m) => `${m[2]} ${m[1]}`);
    expect(foot).toContain("These tools are offered free of charge by A. Haineaux, in Luxembourg.");
    expect(links(foot)).toEqual(["Legal /legal/", "Privacy /legal/#privacy", "Terms /legal/#liability"]);
    expect(links(translatePage(foot, "/tools/", "fr", FR_PAGES))).toEqual(["Mentions légales /legal/", "Confidentialité /legal/#privacy", "Conditions /legal/#liability"]);
  });

  it("uses the words of the page when they differ", () => {
    expect(translatePage(page("<p>High</p>"), "/tools/images/to-svg/", "fr", dict)).toContain("<p>Élevé</p>");
    expect(translatePage(page("<p>High</p>"), "/tools/images/compress/", "fr", dict)).toContain("<p>Haute</p>");
  });

  it("stops on a text with no translation", () => {
    expect(() => translatePage(page("<p>Untranslated words</p>"), "/tools/", "fr", dict)).toThrow(/Untranslated words/);
  });

  it("leaves names and formats alone", () => {
    expect(translatePage(page("<p>JPEG, PNG</p><p>haineaux.com</p>"), "/tools/", "fr", dict)).toContain("<p>JPEG, PNG</p><p>haineaux.com</p>");
  });
});

describe("French dictionaries", () => {
  // Every key is still used somewhere: in the code, a page, the build or the spec. A text
  // removed from the English pages must leave the dictionaries too, so that the two
  // languages never drift apart.
  it("have no unused entries", () => {
    const WEB = new URL("../", import.meta.url);
    const skip = new Set(["node_modules", "dist", "i18n", "e2e", "test"]);
    const sources: URL[] = [];
    const walk = (dir: URL) => {
      for (const name of readdirSync(dir)) {
        if (skip.has(name)) continue;
        const url = new URL(name, dir);
        if (statSync(url).isDirectory()) walk(new URL(`${name}/`, dir));
        else if (/\.(ts|mjs|html|json|js)$/.test(name)) sources.push(url);
      }
    };
    walk(WEB);
    for (const f of ["formats.json", "settings.json", "routes.json"]) sources.push(new URL(`../../spec/${f}`, import.meta.url));
    const norm = (s: string) => s.replace(/\\n/g, " ").replace(/\s+/g, " ").replace(/\\"/g, '"').replace(/&amp;/g, "&");
    const corpus = sources.map((f) => norm(readFileSync(f, "utf8"))).join("\n");
    const unused = [...Object.keys(FR), ...Object.keys(FR_PAGES)].filter((k) => !corpus.includes(norm(k.replace(/@[\w/-]+$/, ""))));
    expect(unused).toEqual([]);
  });
});
