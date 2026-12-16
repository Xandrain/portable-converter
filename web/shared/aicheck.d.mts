export interface TokenStats {
  /** Log-probability of the token. */
  lp: number;
  /** Expected log-probability under the model, and its variance. */
  mu: number;
  variance: number;
  /** 0 = the token the model expected most. */
  rank: number;
}
export type Level = "human" | "unsure" | "ai" | "short";
export declare const AICHECK_MODEL: { repo: string; revision: string };
export declare const AICHECK_FILES: string[];
export declare const AICHECK_ONNX: string;
export declare const AICHECK_WEIGHT_PARTS: number;
export declare const AICHECK_BYTES: number;
export declare const CHUNK: number;
export declare const OVERLAP: number;
export type Language = "en" | "fr" | "de";
export declare const THRESHOLDS: Record<Language, { human: number; ai: number }>;
export declare function language(text: string): Language;
export declare const MIN_TOKENS: number;
export declare function tokenStats(logits: Float32Array, vocab: number, ids: number[], from: number): TokenStats[];
export declare function score(stats: TokenStats[]): number;
export declare function passageScore(stats: TokenStats[]): number;
export declare function level(value: number, tokens: number, lang?: Language): Level;
export declare function band(rank: number): 0 | 1 | 2 | 3;
export declare function passes(n: number): { start: number; end: number; from: number }[];
