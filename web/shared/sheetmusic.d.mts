export type Link = [src: "i" | "m" | "o", ref?: string, note?: string];
export type Work = [title: string, composer: number, links: Link[]];
export interface SheetIndex {
  date: string;
  composers: string[];
  works: Work[];
  /** OpenScore songs as MusicXML: R2 key of the file, and each song's [offset, length] in it. */
  lieder?: { key: string; files: Record<string, [number, number]> };
}
export declare function normalize(s: string): string;
export declare function catalogueKey(text: string): { base: string; full: string; number: string } | null;
export declare function titleKey(title: string): string;
export declare function composerKey(name: string): string;
export declare function parseTsv(tsv: string): Record<string, string>[];
export declare function buildIndex(sources: { imslp?: string; mutopia?: string; openscore?: string; openscoreFiles?: string; openscoreBlob?: string }, date?: string): SheetIndex;
export declare function imslpUrl(page: string): string;
export declare function linkUrl(link: Link, title: string, composer: string): string;
export declare function elsewhere(query: string): { musopen: string; cpdl: string };
