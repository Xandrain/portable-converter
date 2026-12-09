// The conversion pages of /tools/converters/: one per input -> output pair that the web
// version converts (spec/routes.json, "web" engines). Plain JavaScript so that both the
// build script (cloudflare/post-build.mjs) and the pages (src/) use the same list.

/** Formats whose id is not what people type or read. */
const NAMES = { agif: { slug: "animated-gif", label: "animated GIF" } };

/** URL part of a format: "jpg", "animated-gif". */
export const formatSlug = (id) => NAMES[id]?.slug ?? id;

/** How a format is named in titles and links: "JPG", "animated GIF". */
export const formatLabel = (id) => NAMES[id]?.label ?? id.toUpperCase();

/** Path of the page converting `input` to `output`. */
export const pairPath = (input, output) => `/tools/converters/${formatSlug(input)}-to-${formatSlug(output)}/`;

/**
 * Every pair, in the display order of formats.json (inputs, then outputs).
 * @param {{ formats: { id: string, family: string }[] }} formats spec/formats.json
 * @param {{ rules: { inputs: string[], outputs: string[], engines: { web: string | null } }[] }} routes spec/routes.json
 */
export function webPairs(formats, routes) {
  const order = new Map(formats.formats.map((f, i) => [f.id, i]));
  const family = new Map(formats.formats.map((f) => [f.id, f.family]));
  const seen = new Set();
  const pairs = [];
  for (const rule of routes.rules) {
    if (!rule.engines.web) continue;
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
          title: `${formatLabel(input)} to ${formatLabel(output)}`,
        });
      }
    }
  }
  return pairs.sort((a, b) => order.get(a.input) - order.get(b.input) || order.get(a.output) - order.get(b.output));
}

/** The pair a converter page URL names ("/tools/converters/jpg-to-png/"), or null. */
export function pairFromPath(pathname, formats) {
  const m = /^\/tools\/converters\/([a-z0-9-]+)-to-([a-z0-9-]+)\/?$/.exec(pathname);
  if (!m) return null;
  const bySlug = new Map(formats.formats.map((f) => [formatSlug(f.id), f.id]));
  const input = bySlug.get(m[1]);
  const output = bySlug.get(m[2]);
  return input && output ? { input, output } : null;
}
