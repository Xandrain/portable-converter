export declare const ENGINES_PATH: string;
export declare const WHISPER: Record<"base" | "small" | "lb", { repo: string; revision: string }>;
export declare function largeFiles(): { id: string; key: string; file?: URL; url?: string; type: string }[];
export declare const FLORENCE: { repo: string; revision: string };
