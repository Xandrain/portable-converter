// Search of the sheet music index (shared/sheetmusic.mjs), shared by the worker and the
// tests. Every word of the query must start a word of the title or the composer; the
// best works come first: words found in the title, composers with many works (a rough
// measure of how well known they are), works in several libraries, short titles.
import { normalize, type Link, type SheetIndex } from "../../shared/sheetmusic.mjs";

export interface Hit {
  title: string;
  composer: string;
  /** The composer as IMSLP writes it ("Chopin, Frédéric"), for the IMSLP addresses. */
  composerKey: string;
  links: Link[];
}

export interface Results {
  total: number;
  hits: Hit[];
}

/** "Chopin, Frédéric" -> "Frédéric Chopin"; names with no or several commas stay. */
export function displayName(name: string): string {
  const parts = name.split(",");
  if (parts.length !== 2 || /\d/.test(name)) return name;
  return `${parts[1].trim()} ${parts[0].trim()}`;
}

const STOP = new Set(["the", "a", "an", "of", "for", "and", "le", "la", "les", "de", "des", "du", "pour", "et", "sheet", "music", "score", "scores", "partition", "partitions", "pdf"]);

export class SheetSearch {
  private readonly titles: string[];
  private readonly hay: string[];
  private readonly names: string[];
  private readonly weight: Float32Array;
  /** 1 for the works with an OpenScore song this site serves as MusicXML (the score viewer opens it). */
  private readonly viewable: Uint8Array;

  constructor(private readonly index: SheetIndex) {
    const count = new Map<number, number>();
    for (const w of index.works) count.set(w[1], (count.get(w[1]) ?? 0) + 1);
    const names = (this.names = index.composers.map((c) => " " + normalize(c) + " "));
    this.titles = index.works.map((w) => " " + normalize(w[0]) + " ");
    this.hay = index.works.map((w, i) => this.titles[i] + names[w[1]]);
    // Composers that Mutopia or OpenScore also publish: the usual repertoire. Counting
    // works alone would put prolific living composers of IMSLP first.
    const canon = new Set<number>();
    for (const w of index.works) if (w[2].some((l) => l[0] !== "i")) canon.add(w[1]);
    this.weight = new Float32Array(index.works.length);
    index.works.forEach((w, i) => {
      const sources = new Set(w[2].map((l) => l[0])).size;
      this.weight[i] = Math.log2(1 + (count.get(w[1]) ?? 0)) / 2 + (canon.has(w[1]) ? 4 : 0) + 1.5 * (sources - 1) - w[0].length / 60;
    });

    const files = index.lieder?.files ?? {};
    this.viewable = Uint8Array.from(index.works, (w) => (w[2].some((l) => l[0] === "o" && l[1] && l[1] in files) ? 1 : 0));
  }

  /** How many works the score viewer can open. */
  get viewableCount(): number {
    return this.viewable.reduce((a, b) => a + b, 0);
  }

  get size(): number {
    return this.index.works.length;
  }

  /** With viewable, only the works the score viewer opens, and an empty query lists them all. */
  search(query: string, limit: number, viewable = false): Results {
    const words = normalize(query).split(" ").filter((w) => w && !STOP.has(w));
    if (words.length === 0 && !viewable) return { total: 0, hits: [] };
    const needles = words.map((w) => " " + w);
    const found: { i: number; score: number }[] = [];
    for (let i = 0; i < this.hay.length; i++) {
      if (viewable && !this.viewable[i]) continue;
      const hay = this.hay[i];
      let ok = true;
      for (const n of needles) {
        if (!hay.includes(n)) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      let score = this.weight[i];
      const title = this.titles[i];
      const name = this.names[this.index.works[i][1]];
      // A word found in the title or in the composer's name: "chopin nocturne" puts
      // Chopin's nocturnes before "Nocturne for Chopin lovers" by someone else.
      for (const n of needles) {
        if (title.includes(n) || name.includes(n)) score += 3;
        if (hay.includes(n + " ")) score += 1; // the whole word: "5" is No. 5 before Op. 55
      }
      if (title.trim() === words.join(" ")) score += 5;
      found.push({ i, score });
    }
    found.sort((a, b) => b.score - a.score);
    const hits = found.slice(0, limit).map(({ i }) => {
      const [title, c, links] = this.index.works[i];
      const composer = this.index.composers[c];
      return { title, composer: displayName(composer), composerKey: composer, links };
    });
    return { total: found.length, hits };
  }
}
