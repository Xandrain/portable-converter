export interface Voice { id: string; lang: string; name: string; path: string; bytes: number; license: string; nonCommercial?: boolean; revision?: string }
export const PIPER_REPO: string;
export const PIPER_REVISION: string;
export const VOICES: Voice[];
export function voiceRevision(voice: Voice): string;
export function voiceFile(voice: Voice, ext: ".onnx" | ".onnx.json"): { url: string; key: string };
