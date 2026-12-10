// Text for the reading tools: from a TXT, Markdown or PDF file, and cut into sentences.
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { t } from "../i18n";

/** The text of a file: plain text as it is, Markdown without its marks, a PDF's text layer. */
export async function readText(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf") || file.type === "application/pdf") return pdfText(file);
  const text = await file.text();
  return name.endsWith(".md") || name.endsWith(".markdown") ? stripMarkdown(text) : text;
}

async function pdfText(file: File): Promise<string> {
  const lib = await import("pdfjs-dist");
  lib.GlobalWorkerOptions.workerSrc = workerUrl;
  const loading = lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const doc = await loading.promise;
    const pages: string[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      let text = "";
      for (const item of content.items) {
        if (!("str" in item)) continue;
        text += item.str + (item.hasEOL ? "\n" : "");
      }
      pages.push(text);
    }
    const all = pages.join("\n\n").trim();
    if (!all) throw new Error(t("This PDF has no text, only pictures. Make it searchable first (OCR)."));
    // Lines of a paragraph join up; blank lines stay paragraph breaks.
    return all.replace(/-\n(?=\p{Ll})/gu, "").replace(/([^\n])\n(?!\n)/g, "$1 ");
  } finally {
    void loading.destroy();
  }
}

export function stripMarkdown(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, "")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/(\*\*|__|\*|_|`)(.+?)\1/g, "$2");
}

/**
 * The sentences of `text`, in order, with where each starts in it. Long sentences are
 * cut at a comma or a space so that no piece is over `longest` characters.
 */
export function sentences(text: string, lang: string, longest = 300): { text: string; start: number }[] {
  const out: { text: string; start: number }[] = [];
  const Seg = (Intl as { Segmenter?: typeof Intl.Segmenter }).Segmenter;
  const parts: { segment: string; index: number }[] = Seg
    ? [...new Seg(lang, { granularity: "sentence" }).segment(text)]
    : [...text.matchAll(/[^.!?…\n]+[.!?…]*\s*|\n+/g)].map((m) => ({ segment: m[0], index: m.index ?? 0 }));
  for (const { segment, index } of parts) {
    // A paragraph break inside a "sentence" (a title with no full stop) ends it.
    let offset = 0;
    for (const line of segment.split(/(?<=\n)/)) {
      pushPieces(line, index + offset, longest, out);
      offset += line.length;
    }
  }
  return out;
}

function pushPieces(segment: string, start: number, longest: number, out: { text: string; start: number }[]): void {
  let rest = segment;
  let at = start;
  while (rest.trim().length > longest) {
    const window = rest.slice(0, longest);
    let cut = Math.max(window.lastIndexOf(", "), window.lastIndexOf("; "), window.lastIndexOf(": "));
    if (cut < longest / 3) cut = window.lastIndexOf(" ");
    if (cut <= 0) cut = longest;
    else cut += 1;
    out.push({ text: rest.slice(0, cut), start: at });
    at += cut;
    rest = rest.slice(cut);
  }
  if (rest.trim()) out.push({ text: rest, start: at });
}

/** Mono sound as a 16-bit WAV file. */
export function wav(pcm: Float32Array, rate: number): Blob {
  const view = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const ascii = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  ascii(0, "RIFF");
  view.setUint32(4, 36 + pcm.length * 2, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, "data");
  view.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 0x7fff, true);
  return new Blob([view.buffer], { type: "audio/wav" });
}
