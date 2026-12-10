export declare function imslpPage(title: string, composer: string): string;
export declare function parseMutopia(html: string): { id: string; title: string; composer: string; opus: string; instrument: string; license: string; pdf: string }[];
export declare function parseOpenScore(yaml: string): { id: string; composer: string; set: string; title: string; number: string }[];
