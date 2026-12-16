// Checks the lists of "Clean a text" (src/text/clean.ts) against other lists of hidden,
// odd and look-alike characters: Unicode's own data and the open-source projects below.
// The lists of clean.ts are written by hand; this check is how we know they are complete.
//
//   node scripts/check-clean-text.mjs        (from web/, needs the network)
//
// It downloads each source into a temporary folder (nothing is added to the project),
// reads the code points they list (their code is never run, except Unicode's data
// package, whose modules are plain lists), then runs test/clean-text-sources.test.ts,
// which writes docs/clean-text-coverage.md: every character a source lists that
// clean.ts does not handle, with the reason when it is on purpose.
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const tmp = mkdtempSync(join(tmpdir(), "clean-text-"));

const NPM = {
  unicode: "@unicode/unicode-17.0.0",
  charOut: "char-out",
  trojan: "anti-trojan-source",
  eslint: "eslint",
  zeroWidth: "zero-width",
  unhomoglyph: "unhomoglyph",
};
const RAW = {
  vscode: "https://raw.githubusercontent.com/microsoft/vscode/main/src/vs/base/common/strings.ts",
  flopp: "https://raw.githubusercontent.com/flopp/invisible-characters/master/characters.json",
};

async function npm(name) {
  const meta = await (await fetch(`https://registry.npmjs.org/${name}/latest`)).json();
  const dir = join(tmp, name.replace(/[@/]/g, "_"));
  mkdirSync(dir);
  const file = join(dir, "package.tgz");
  writeFileSync(file, Buffer.from(await (await fetch(meta.dist.tarball)).arrayBuffer()));
  execFileSync("tar", ["xzf", file, "-C", dir]);
  return { dir: join(dir, "package"), version: meta.version, license: meta.license };
}

async function raw(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.text();
}

/** Code points written in a source file: \uXXXX, \u{X}, U+XXXX, and ranges [0xA, 0xB] or \uA-\uB. */
function codePoints(text) {
  const out = new Set();
  const range = (a, b) => {
    for (let c = a; c <= b; c++) out.add(c);
  };
  for (const [, a, b] of text.matchAll(/\[\s*0x([0-9a-f]+)\s*,\s*0x([0-9a-f]+)/gi)) range(parseInt(a, 16), parseInt(b, 16));
  for (const [, a, b] of text.matchAll(/\\u([0-9a-f]{4})-\\u([0-9a-f]{4})/gi)) range(parseInt(a, 16), parseInt(b, 16));
  for (const [, a, b] of text.matchAll(/\\u\{([0-9a-f]+)\}-\\u\{([0-9a-f]+)\}/gi)) range(parseInt(a, 16), parseInt(b, 16));
  for (const [, h] of text.matchAll(/\\u\{([0-9a-f]+)\}/gi)) out.add(parseInt(h, 16));
  for (const [, h] of text.matchAll(/\\u([0-9a-f]{4})/gi)) out.add(parseInt(h, 16));
  for (const [, h] of text.matchAll(/U\+([0-9a-f]{4,6})/gi)) out.add(parseInt(h, 16));
  return out;
}

const read = (dir, file) => readFileSync(join(dir, file), "utf8");
const sources = { lists: [], lookalikes: null };
const list = (name, license, url, set) => sources.lists.push({ name, license, url, codePoints: [...set].sort((a, b) => a - b) });

// Unicode's own data: every property that marks a character as hidden, a space, a control or a format character.
const unicode = await npm(NPM.unicode);
const PROPS = {
  "Default_Ignorable_Code_Point": "Binary_Property/Default_Ignorable_Code_Point",
  "General_Category=Format (Cf)": "General_Category/Format",
  "General_Category=Control (Cc)": "General_Category/Control",
  "General_Category=Space_Separator (Zs)": "General_Category/Space_Separator",
  "General_Category=Line_Separator (Zl)": "General_Category/Line_Separator",
  "General_Category=Paragraph_Separator (Zp)": "General_Category/Paragraph_Separator",
  "General_Category=Private_Use (Co), plane 0": "General_Category/Private_Use",
  "White_Space": "Binary_Property/White_Space",
  "Bidi_Control": "Binary_Property/Bidi_Control",
  "Join_Control": "Binary_Property/Join_Control",
  "Variation_Selector": "Binary_Property/Variation_Selector",
  "Noncharacter_Code_Point": "Binary_Property/Noncharacter_Code_Point",
  "Prepended_Concatenation_Mark": "Binary_Property/Prepended_Concatenation_Mark",
  // The typography option: only the dashes and quotes that have a plain ASCII version.
  "Dash (typography option)": "Binary_Property/Dash",
  "Quotation_Mark (typography option)": "Binary_Property/Quotation_Mark",
};
for (const [name, path] of Object.entries(PROPS)) {
  const all = (await import(join(unicode.dir, path, "code-points.mjs"))).default;
  list(`Unicode ${NPM.unicode.match(/unicode-(\d+)/)[1]}: ${name}`, "Unicode-3.0", "https://www.unicode.org/reports/tr44/", all.filter((c) => c <= 0xffff || !name.includes("Private")));
}

const charOut = await npm(NPM.charOut);
list(`char-out ${charOut.version}`, charOut.license, "https://github.com/spencermountain/char-out", new Set([...codePoints(read(charOut.dir, "src/_data.js")), ...codePoints(read(charOut.dir, "src/_ranges.js"))]));

const trojan = await npm(NPM.trojan);
list(`anti-trojan-source ${trojan.version}`, trojan.license, "https://github.com/lirantal/anti-trojan-source", new Set([
  ...codePoints(read(trojan.dir, "src/constants.js")),
  ...codePoints(read(trojan.dir, "src/unicode-categories.js")),
  ...Array.from({ length: 0xf0 }, (_, i) => 0xe0100 + i), // generated in constants.js
]));
list(`anti-trojan-source ${trojan.version} --extended`, trojan.license, "https://github.com/lirantal/anti-trojan-source", codePoints(read(trojan.dir, "src/extended-blocklist.js")));

const eslint = await npm(NPM.eslint);
list(`ESLint ${eslint.version} no-irregular-whitespace`, eslint.license, "https://eslint.org/docs/latest/rules/no-irregular-whitespace", new Set([0x0b, 0x0c, ...codePoints(read(eslint.dir, "lib/rules/no-irregular-whitespace.js"))]));

const zero = await npm(NPM.zeroWidth);
list(`zero-width ${zero.version}`, zero.license, "https://github.com/bluelovers/ws-string", new Set([...codePoints(read(zero.dir, "lib/const.js")), ...codePoints(read(zero.dir, "lib/re.js"))]));

const vscode = await raw(RAW.vscode);
const json = /class InvisibleCharacters \{[\s\S]*?JSON\.parse\('(\{[\s\S]*?\})'\)/.exec(vscode);
if (!json) throw new Error("VS Code: InvisibleCharacters data not found");
list("VS Code InvisibleCharacters (main)", "MIT", RAW.vscode, new Set(Object.values(JSON.parse(json[1].replace(/\\"/g, '"'))).flat()));

const flopp = JSON.parse(await raw(RAW.flopp));
list("invisible-characters.com (flopp, master)", "MIT", RAW.flopp, new Set(flopp.map((c) => parseInt(c.code, 16))));

// Look-alikes: Unicode's confusables, as unhomoglyph ships them (character -> its prototype).
const homo = await npm(NPM.unhomoglyph);
sources.lookalikes = { name: `unhomoglyph ${homo.version} (Unicode confusables)`, license: homo.license, url: "https://github.com/nodeca/unhomoglyph", map: JSON.parse(read(homo.dir, "data.json")) };

const out = join(tmp, "sources.json");
writeFileSync(out, JSON.stringify(sources));
execFileSync("npx", ["vitest", "run", "test/clean-text-sources.test.ts"], { stdio: "inherit", env: { ...process.env, CLEAN_TEXT_SOURCES: out } });
