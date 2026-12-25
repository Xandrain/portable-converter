// The conversion pages of /tools/converters/: one per input -> output pair that the web
// version converts (spec/routes.json, "web" engines). Plain JavaScript so that both the
// build script (cloudflare/post-build.mjs) and the pages (src/) use the same list.

/** Formats whose id is not what people type or read. */
const NAMES = { agif: { slug: "animated-gif", label: "animated GIF", fr: "GIF animé" } };

/** URL part of a format: "jpg", "animated-gif". */
export const formatSlug = (id) => NAMES[id]?.slug ?? id;

/** How a format is named in titles and links: "JPG", "animated GIF" ("GIF animé" in French). */
export const formatLabel = (id, lang = "en") => (lang === "fr" ? NAMES[id]?.fr : undefined) ?? NAMES[id]?.label ?? id.toUpperCase();

/** "JPG to PNG", "JPG en PNG". */
export const pairTitle = (input, output, lang = "en") =>
  `${formatLabel(input, lang)} ${lang === "fr" ? "en" : "to"} ${formatLabel(output, lang)}`;

/** English path of the page converting `input` to `output` (the French one adds /fr/). */
export const pairPath = (input, output) => `/tools/converters/${formatSlug(input)}-to-${formatSlug(output)}/`;

/**
 * Every pair with a page, in the display order of formats.json (inputs, then outputs); or,
 * with `paged` false, those of the rules with `"pages": false`, that the converter does
 * without a page of their own.
 * @param {{ formats: { id: string, family: string }[] }} formats spec/formats.json
 * @param {{ rules: { inputs: string[], outputs: string[], engines: { web: string | null }, pages?: boolean }[] }} routes spec/routes.json
 */
export function webPairs(formats, routes, paged = true) {
  const order = new Map(formats.formats.map((f, i) => [f.id, i]));
  const family = new Map(formats.formats.map((f) => [f.id, f.family]));
  const seen = new Set();
  const pairs = [];
  for (const rule of routes.rules) {
    if (!rule.engines.web || (rule.pages !== false) !== paged) continue;
    for (const input of rule.inputs) {
      for (const output of rule.outputs) {
        const key = `${input}>${output}`;
        if (input === output || seen.has(key)) continue;
        seen.add(key);
        pairs.push({
          input,
          output,
          inputFamily: family.get(input),
          outputFamily: family.get(output),
          path: pairPath(input, output),
          title: pairTitle(input, output),
        });
      }
    }
  }
  return pairs.sort((a, b) => order.get(a.input) - order.get(b.input) || order.get(a.output) - order.get(b.output));
}

/** The pair a converter page URL names ("/tools/converters/jpg-to-png/", "/tools/fr/converters/..."), or null. */
export function pairFromPath(pathname, formats) {
  const m = /^\/tools\/(?:fr\/)?converters\/([a-z0-9-]+)-to-([a-z0-9-]+)\/?$/.exec(pathname);
  if (!m) return null;
  const bySlug = new Map(formats.formats.map((f) => [formatSlug(f.id), f.id]));
  const input = bySlug.get(m[1]);
  const output = bySlug.get(m[2]);
  return input && output ? { input, output } : null;
}
