export declare const ENGINES_PATH: string;
export declare const WHISPER: Record<"base" | "small", { repo: string; revision: string }>;
export declare function largeFiles(): { id: string; key: string; file?: URL; url?: string; split?: string; type: string }[];
export declare const FLORENCE: { repo: string; revision: string };
