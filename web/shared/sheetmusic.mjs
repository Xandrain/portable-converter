// The sheet music index of /tools/music/sheet-music/: the catalogues downloaded by
// scripts/sheet-music/fetch.mjs (web/data/sheet-music/*.tsv) merged into one list of
// works, each work once, with one link per library that has it.
//
// Two entries are the same work when they have the same composer and
//   1. the same catalogue number (Op. 9 No. 2, BWV 1007, K. 331, D. 960…), or
//   2. a piece numbered inside a work that the other library lists as a whole
//      (Mutopia's "Op. 9, No. 2" goes to IMSLP's "Nocturnes, Op.9", noted "No. 2"), or
//   3. the same title, once accents, punctuation and "No." are left out.
// OpenScore names its songs like IMSLP ("Beethoven, Ludwig van/6 Lieder, Op.48/Bitten"),
// so its composers match IMSLP's exactly. Mutopia writes "F. F. Chopin": its composer is
// the IMSLP composer with the same surname and first initial and the most works.
//
// Built into the served index by vite.config.ts; the page and its worker read that
// index (src/tools/sheetMusic*.ts).

/** Lower case, no accents, words separated by one space. */
export function normalize(s) {
  return String(s)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/[æ]/g, "ae")
    .replace(/[œ]/g, "oe")
    .replace(/[øØ]/g, "o")
    .replace(/[łŁ]/g, "l")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const CATALOGUES = "bwv|kv|k|d|hob|rv|hwv|woo|twv|wq|sz|bb|fp|zwv|z|s|op|opus|o";

/**
 * Catalogue number of a title or opus field: { base: "op9", full: "op9n2" }, or null.
 * "Op.9 No.2", "Op. 9, No. 2", "Opus 9 no 2" -> op9n2; "BWV 1007" -> bwv1007;
 * "K. 331" / "KV 331" -> k331; "Hob.XVI:52" -> hobxvi52.
 */
export function catalogueKey(text) {
  const s = normalize(text);
  const m = s.match(new RegExp(`(?:^| )(${CATALOGUES}) ?((?:[ivxlc]+ )?\\d+[a-z]?)(?: (?:no|nr|n|number) ?(\\d+[a-z]?))?(?= |$)`));
  if (!m) return null;
  let cat = m[1];
  if (cat === "opus" || cat === "o") cat = "op";
  if (cat === "kv") cat = "k";
  // "D 960" is Deutsch only when it is not a key: "in D 960" never happens, "D major" has no digit.
  const base = cat + m[2].replace(/ /g, "");
  return { base, full: m[3] ? `${base}n${m[3]}` : base, number: m[3] ?? "" };
}

/** A title without its catalogue number, "No.", key words and punctuation, for comparison. */
export function titleKey(title) {
  return normalize(title)
    .replace(new RegExp(`(?:^| )(?:${CATALOGUES}) ?(?:[ivxlc]+ )?\\d+[a-z]?`, "g"), " ")
    .replace(/\b(?:no|nr|number|in|the|a|an)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** "Chopin, Frédéric" -> "chopin|f"; "F. F. Chopin" -> "chopin|f". */
export function composerKey(name) {
  const clean = String(name).replace(/\s*\([^)]*\)\s*/g, " ").trim();
  let surname;
  let given;
  if (clean.includes(",")) {
    [surname, given] = clean.split(",", 2);
  } else {
    const words = clean.split(/\s+/);
    surname = words.pop() ?? "";
    // "L. van Beethoven": the particle goes with the first name here, IMSLP writes "Beethoven, Ludwig van".
    given = words.filter((w) => !/^(van|von|de|di|da|du|le|la|del|della|der)$/i.test(w)).join(" ");
  }
  const s = normalize(surname).split(" ").pop() ?? "";
  const g = normalize(given ?? "").charAt(0);
  return `${s}|${g}`;
}

/** Rows of a TSV file written by fetch.mjs, as objects keyed by its header. */
export function parseTsv(tsv) {
  const lines = String(tsv ?? "").split("\n").filter((l) => l.length);
  if (lines.length === 0) return [];
  const header = lines.shift().split("\t");
  return lines.map((l) => {
    const cells = l.split("\t");
    return Object.fromEntries(header.map((h, i) => [h, cells[i] ?? ""]));
  });
}

/**
 * The index served to the page:
 *   { date, composers: string[], works: [title, composer, links][] }
 * where each link is one of
 *   ["i"]               IMSLP page of this work ("Title (Composer)")
 *   ["i", page]         IMSLP page with another name (a set the work belongs to)
 *   ["m", pdf, note]    Mutopia A4 PDF (path under mutopiaproject.org/ftp/), or "#<id>"
 *                       for its page when it has no single PDF
 *   ["o", id, note]     OpenScore score on musescore.com
 * and `lieder`, when the OpenScore songs are served as MusicXML: { key, files: { id: [offset, length] } }.
 * Works are sorted by composer then title.
 */
export function buildIndex({ imslp = "", mutopia = "", openscore = "", openscoreFiles = "", openscoreBlob = "" }, date = "") {
  /** @type {{title: string, composer: string, links: any[]}[]} */
  const works = [];
  const byComposer = new Map(); // composer -> { full: Map, base: Map, title: Map }
  const keyToComposer = new Map(); // "chopin|f" -> [composer, works count]

  const lookup = (composer) => {
    let l = byComposer.get(composer);
    if (!l) byComposer.set(composer, (l = { full: new Map(), base: new Map(), title: new Map(), count: 0 }));
    return l;
  };
  const add = (title, composer, links) => {
    const work = { title, composer, links };
    works.push(work);
    const l = lookup(composer);
    l.count++;
    const cat = catalogueKey(title);
    if (cat) {
      if (!l.full.has(cat.full)) l.full.set(cat.full, work);
      if (!cat.number) l.base.set(cat.base, l.base.has(cat.base) ? null : work); // null: ambiguous
    }
    const tk = titleKey(title);
    if (tk && !l.title.has(tk)) l.title.set(tk, work);
    return work;
  };
  /** The existing work a piece is, and the note for its link ("No. 2"), or null. */
  const match = (composer, title, opus) => {
    const l = byComposer.get(composer);
    if (!l) return null;
    const cat = catalogueKey(opus || "") ?? catalogueKey(title);
    if (cat) {
      const w = l.full.get(cat.full);
      if (w) return { work: w, note: "" };
      const whole = cat.number ? l.base.get(cat.base) : null;
      if (whole) return { work: whole, note: `No. ${cat.number}` };
    }
    const tk = titleKey(title);
    const w = tk ? l.title.get(tk) : null;
    // Without a catalogue number, the same title is the same work only if neither has one.
    if (w && !(cat && catalogueKey(w.title))) return { work: w, note: "" };
    return null;
  };

  for (const r of parseTsv(imslp)) {
    if (!r.title || !r.composer) continue;
    add(r.title, r.composer, [r.page ? ["i", r.page] : ["i"]]);
  }
  for (const [composer, l] of byComposer) {
    const key = composerKey(composer);
    const best = keyToComposer.get(key);
    if (!best || l.count > best[1]) keyToComposer.set(key, [composer, l.count]);
  }

  for (const r of parseTsv(openscore)) {
    if (!r.title || !r.composer) continue;
    const link = ["o", r.id, ""];
    const found = match(r.composer, r.title, "");
    if (found && !found.work.links.some((x) => x[0] === "o")) {
      found.work.links.push(found.note ? ["o", r.id, found.note] : link);
      continue;
    }
    // A song of a set: its own entry, with the IMSLP page of the set when IMSLP has it.
    const links = [link];
    const set = r.set ? byComposer.get(r.composer)?.title.get(titleKey(r.set)) : null;
    if (set && normalize(set.title) === normalize(r.set)) {
      const page = set.links.find((x) => x[0] === "i");
      links.push(["i", page?.[1] ?? `${set.title} (${set.composer})`.replace(/ /g, "_")]);
    }
    add(r.title, r.composer, links);
  }

  for (const r of parseTsv(mutopia)) {
    if (!r.title) continue;
    const composer = keyToComposer.get(composerKey(r.composer))?.[0] ?? (r.composer || "Anonymous");
    const ref = r.pdf || `#${r.id}`;
    const found = match(composer, r.title, r.opus);
    if (found) {
      found.work.links.push(["m", ref, found.note, r.title]);
      continue;
    }
    const title = r.opus && !catalogueKey(r.title) ? `${r.title}, ${r.opus}` : r.title;
    add(title, composer, [["m", ref, ""]]);
  }

  // Several Mutopia pieces in one work ("Goldberg Variations - 12"): name each, or their buttons
  // all read the same. The Mutopia title rides as a 4th field until here.
  for (const w of works) {
    const pieces = w.links.filter((l) => l[0] === "m");
    for (const l of pieces) {
      if (pieces.length > 1 && !l[2] && l[3]) l[2] = / - ([^-]+)$/.exec(l[3])?.[1].trim() || l[3];
      l.length = 3;
    }
  }

  const composers = [...new Set(works.map((w) => w.composer))].sort((a, b) => a.localeCompare(b));
  const ci = new Map(composers.map((c, i) => [c, i]));
  works.sort((a, b) => a.composer.localeCompare(b.composer) || a.title.localeCompare(b.title));
  // Links without their empty trailing fields, to keep the file small.
  const trim = (link) => {
    const out = [...link];
    while (out.length > 1 && !out[out.length - 1]) out.pop();
    return out;
  };
  // Links in a stable order: IMSLP, OpenScore, then Mutopia, numbered pieces by number.
  const ORDER = { i: 0, o: 1, m: 2 };
  const num = (l) => Number(/\d+/.exec(l[2] ?? "")?.[0] ?? 0);
  const sorted = (links) => [...links].sort((a, b) => ORDER[a[0]] - ORDER[b[0]] || num(a) - num(b));
  const index = { date, composers, works: works.map((w) => [w.title, ci.get(w.composer), sorted(w.links).map(trim)]) };
  // OpenScore songs served as MusicXML by this site (scripts/sheet-music/lieder.mjs): where
  // each one is in the file at /tools/engines/<key>.
  const key = openscoreBlob.trim().split("\n")[0]?.trim();
  if (key && openscoreFiles) {
    const files = {};
    for (const r of parseTsv(openscoreFiles)) if (r.id) files[r.id] = [Number(r.offset), Number(r.length)];
    index.lieder = { key, files };
  }
  return index;
}

// ------------------------------------------------------------------ links

const IMSLP = "https://imslp.org/wiki/";

/** Address of an IMSLP page name ("Nocturnes,_Op.9_(Chopin,_Frédéric)"). */
export function imslpUrl(page) {
  return IMSLP + encodeURIComponent(page.replace(/ /g, "_")).replace(/%2C/g, ",").replace(/%3A/g, ":").replace(/%2F/g, "/");
}

/** The address a link of the index points to. */
export function linkUrl(link, title, composer) {
  const [src, ref] = link;
  if (src === "i") return imslpUrl(ref ?? `${title} (${composer})`);
  if (src === "m") return ref.startsWith("#") ? `https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=${ref.slice(1)}` : `https://www.mutopiaproject.org/ftp/${ref}`;
  if (src === "o") return `https://musescore.com/score/${ref}`;
  throw new Error(`unknown source ${src}`);
}

/** Search pages of the libraries that cannot be indexed (Musopen, CPDL), for a query. */
export function elsewhere(query) {
  const q = encodeURIComponent(query.trim());
  return {
    musopen: `https://musopen.org/music/search/?q=${q}`,
    cpdl: `https://www.cpdl.org/wiki/index.php?search=${q}`,
  };
}
