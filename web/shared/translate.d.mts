export declare function translator(dict: Record<string, string>, lang: string, page?: string): { lookup: (raw: string) => string; missing: Set<string> };
export declare function hasEnglish(text: string): boolean;
export declare function translatePage(html: string, path: string, lang: string, dict: Record<string, string>): string;
