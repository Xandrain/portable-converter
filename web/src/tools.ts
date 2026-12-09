// The tools of haineaux.com/tools: what the hub lists, what its search and its drop zone
// find, and where each tool lives. A new tool is one entry in TOOLS: the hub, the search
// and the drop zone pick it up.
import formatsJson from "@spec/formats.json";
import routesJson from "@spec/routes.json";
import { formatLabel, webPairs, type Pair } from "../shared/pairs.mjs";
import { FORMATS } from "./spec";

export type GroupId = "converters" | "images" | "pdf" | "media";

export interface Group {
  id: GroupId;
  name: string;
  path: string;
}

/** In the order of the hub. A group without tools is not shown. */
export const GROUPS: Group[] = [
  { id: "converters", name: "Converters", path: "/tools/converters/" },
  { id: "images", name: "Images", path: "/tools/images/" },
  { id: "pdf", name: "PDF", path: "/tools/pdf/" },
  { id: "media", name: "Audio and video", path: "/tools/media/" },
];

export interface Tool {
  id: string;
  group: GroupId;
  /** A verb first: "Compress an image". */
  name: string;
  description: string;
  path: string;
  /** Input format ids it accepts ("*" = every format the converter reads). */
  accepts: string[] | "*";
  /** Other words people search with. */
  keywords: string[];
  /** Screenshot shown on the hub, day and night versions. */
  preview?: { light: string; dark: string };
}

/** In the order of the hub within each group: the most common first. */
export const TOOLS: Tool[] = [
  {
    id: "converter",
    group: "converters",
    name: "Convert files",
    description:
      "Change the format of documents, images, video and audio, one file or whole folders at once, with a choice of quality, size and compression.",
    path: "/tools/converters/",
    accepts: "*",
    keywords: ["convert", "converter", "conversion", "format", "change", "transform", "export", "save as", "turn into"],
    preview: { light: "/tools/preview-light.webp", dark: "/tools/preview-dark.webp" },
  },
  {
    id: "compress-image",
    group: "images",
    name: "Compress an image",
    description: "Make photos and graphics lighter with MozJPEG, WebP, AVIF or OxiPNG, and resize them on the way. A before and after view shows what changed.",
    path: "/tools/images/compress/",
    accepts: ["jpg", "png", "webp"],
    keywords: ["compress", "compression", "shrink", "reduce", "smaller", "smaller size", "lighter", "optimize", "optimise", "resize", "photo", "picture", "image", "mozjpeg", "avif", "squoosh", "tinypng"],
  },
  {
    id: "remove-background",
    group: "images",
    name: "Remove the background",
    description: "Cut out the subject of a photo and get a PNG with a transparent background.",
    path: "/tools/images/remove-background/",
    accepts: ["jpg", "jpeg", "png", "webp", "avif", "bmp", "gif"],
    keywords: ["background", "remove background", "remove bg", "cut out", "cutout", "transparent", "isolate", "subject", "erase background", "png", "detourer", "ai"],
  },
  {
    id: "image-to-svg",
    group: "images",
    name: "Turn an image into an SVG",
    description: "Trace a logo, a drawing or an icon into a colour vector file that stays sharp at any size.",
    path: "/tools/images/to-svg/",
    accepts: ["jpg", "png", "webp", "gif", "bmp"],
    keywords: ["svg", "vector", "vectorize", "vectorise", "trace", "tracing", "logo", "icon", "potrace", "vtracer", "png to svg", "jpg to svg"],
  },
  {
    id: "optimize-svg",
    group: "images",
    name: "Optimize an SVG",
    description: "Make SVG files smaller: editor data, comments and long decimals are taken out, the drawing stays the same.",
    path: "/tools/images/optimize-svg/",
    accepts: ["svg"],
    keywords: ["svg", "optimize", "optimise", "minify", "compress", "shrink", "smaller", "clean", "svgo", "svgomg"],
  },
  {
    id: "remove-metadata",
    group: "images",
    name: "Remove metadata from photos",
    description: "Take out the GPS position, the camera and its serial number, the date and the comments before you share photos. The picture is not re-compressed.",
    path: "/tools/images/remove-metadata/",
    accepts: ["jpg", "png", "webp"],
    keywords: ["metadata", "exif", "gps", "location", "privacy", "remove", "strip", "clean", "delete", "camera", "iptc", "xmp", "anonymize", "anonymise"],
  },
  {
    id: "office-pdf",
    group: "pdf",
    name: "Convert Office files to PDF",
    description: "Turn Word documents, spreadsheets and slides (DOCX, XLSX, PPTX, ODT, RTF...) into PDF with LibreOffice.",
    path: "/tools/pdf/from-office/",
    accepts: ["docx", "doc", "odt", "rtf", "txt", "html", "htm", "pptx", "ppt", "odp", "xlsx", "xls", "ods", "csv"],
    keywords: ["office", "word", "excel", "powerpoint", "docx", "xlsx", "pptx", "doc", "xls", "ppt", "odt", "ods", "odp", "rtf", "libreoffice", "openoffice", "document", "spreadsheet", "slides", "presentation", "word to pdf", "excel to pdf", "powerpoint to pdf", "print"],
  },
  {
    id: "markdown-pdf",
    group: "pdf",
    name: "Convert Markdown to PDF",
    description: "Turn Markdown notes and READMEs into tidy PDF documents, with headings, lists, tables and links.",
    path: "/tools/pdf/from-markdown/",
    accepts: ["md", "markdown"],
    keywords: ["markdown", "md", "readme", "notes", "markdown to pdf", "md to pdf", "pandoc"],
  },
  {
    id: "compress-pdf",
    group: "pdf",
    name: "Compress a PDF",
    description: "Make a PDF small enough for an email or a web form, for print, for screens or as small as possible.",
    path: "/tools/pdf/compress/",
    accepts: ["pdf"],
    keywords: ["compress", "compression", "shrink", "reduce", "smaller", "size", "optimize", "optimise", "lighter", "email", "ghostscript"],
  },
  {
    id: "pdf-to-word",
    group: "pdf",
    name: "Convert a PDF to Word",
    description: "Turn a PDF back into a Word document you can edit, with its paragraphs, tables and pictures.",
    path: "/tools/pdf/to-word/",
    accepts: ["pdf"],
    keywords: ["word", "docx", "doc", "pdf to word", "pdf to docx", "edit", "editable", "convert", "pdf2docx"],
  },
  {
    id: "ocr",
    group: "pdf",
    name: "Make a scan searchable (OCR)",
    description: "Read the text of scanned PDFs and photos of pages: get a PDF you can search and copy from, or the text alone.",
    path: "/tools/pdf/ocr/",
    accepts: ["pdf", "jpg", "png", "webp", "bmp", "gif", "tiff"],
    keywords: ["ocr", "scan", "scanned", "searchable", "text recognition", "recognize", "extract text", "read text", "copy text", "tesseract", "image to text"],
  },
  {
    id: "merge-pdf",
    group: "pdf",
    name: "Merge PDF files",
    description: "Put several PDFs together into one, in the order you choose. Links, bookmarks and forms are kept.",
    path: "/tools/pdf/merge/",
    accepts: ["pdf"],
    keywords: ["merge", "combine", "join", "append", "concatenate", "together", "one pdf", "assemble"],
  },
  {
    id: "split-pdf",
    group: "pdf",
    name: "Split a PDF",
    description: "Cut a PDF into one file per page or per range, or take out only the pages you need.",
    path: "/tools/pdf/split/",
    accepts: ["pdf"],
    keywords: ["split", "separate", "extract", "pages", "cut", "divide", "burst", "range"],
  },
  {
    id: "organize-pdf",
    group: "pdf",
    name: "Organize the pages of a PDF",
    description: "See the pages, turn them the right way up, put them in order and delete the ones you don't need.",
    path: "/tools/pdf/organize/",
    accepts: ["pdf"],
    keywords: ["organize", "organise", "rotate", "turn", "reorder", "sort", "move", "delete", "remove pages", "pages", "arrange"],
  },
  {
    id: "images-to-pdf",
    group: "pdf",
    name: "Put images into a PDF",
    description: "One page per image, on A4, Letter or the size of the picture. JPEGs go in without new compression.",
    path: "/tools/pdf/from-images/",
    accepts: ["jpg", "png", "webp", "gif", "bmp"],
    keywords: ["images", "image", "photos", "pictures", "scans", "jpg", "png", "to pdf", "make pdf", "create pdf", "combine"],
  },
  {
    id: "protect-pdf",
    group: "pdf",
    name: "Protect a PDF with a password",
    description: "Nobody opens the file without the password (AES-256). Choose whether people can print or copy.",
    path: "/tools/pdf/protect/",
    accepts: ["pdf"],
    keywords: ["protect", "password", "encrypt", "lock", "secure", "security", "aes"],
  },
  {
    id: "unlock-pdf",
    group: "pdf",
    name: "Unlock a PDF",
    description: "Remove the password of a PDF you can open, and the restrictions on printing and copying.",
    path: "/tools/pdf/unlock/",
    accepts: ["pdf"],
    keywords: ["unlock", "decrypt", "remove password", "password", "unprotect", "restrictions", "print", "copy"],
  },
  {
    id: "video-to-gif",
    group: "media",
    name: "Turn a video into a GIF",
    description: "Make a smooth animated GIF from a short clip, with gifski's colours across frames instead of the usual grain.",
    path: "/tools/media/to-gif/",
    accepts: ["mp4", "mov", "mkv", "webm"],
    keywords: ["gif", "animated", "animation", "video to gif", "mp4 to gif", "clip", "gifski", "meme"],
  },
  {
    id: "trim-media",
    group: "media",
    name: "Trim a video or audio file",
    description: "Keep only the part you need. The file is cut without re-encoding: seconds for long videos, the same quality.",
    path: "/tools/media/trim/",
    accepts: ["mp4", "mov", "mkv", "webm", "mp3", "aac", "ogg", "flac", "wav"],
    keywords: ["trim", "cut", "clip", "shorten", "crop", "split", "start", "end", "lossless", "without re-encoding"],
  },
  {
    id: "normalize-volume",
    group: "media",
    name: "Normalize the volume",
    description: "Make every file sound as loud as the next, for streaming, podcasts or broadcast (EBU R128).",
    path: "/tools/media/normalize/",
    accepts: ["mp3", "wav", "flac", "ogg", "aac", "mp4", "mov", "mkv", "webm"],
    keywords: ["normalize", "normalise", "volume", "loudness", "louder", "quieter", "lufs", "ebu", "r128", "level", "gain", "podcast", "audio"],
  },  {
    id: "transcribe",
    group: "media",
    name: "Transcribe audio and video",
    description: "Turn speech into text or subtitles (SRT, VTT) with Whisper, in about 100 languages.",
    path: "/tools/media/transcribe/",
    accepts: ["mp3", "wav", "m4a", "aac", "flac", "ogg", "opus", "mp4", "mov", "mkv", "webm", "avi"],
    keywords: ["transcribe", "transcription", "speech to text", "subtitles", "captions", "srt", "vtt", "whisper", "dictation", "interview", "podcast", "text", "ai"],
  },

];

export const PAIRS: Pair[] = webPairs(formatsJson, routesJson);

export function toolsAccepting(format: string): Tool[] {
  return TOOLS.filter((t) => t.accepts === "*" || t.accepts.includes(format));
}

// ------------------------------------------------------------------ search

export interface SearchResult {
  title: string;
  path: string;
  detail: string;
}

/** Words that do not narrow a search ("jpg to png", "convert a pdf into word"). */
const STOP = new Set(["to", "into", "in", "a", "an", "the", "my", "file", "files", "online", "free", "2"]);

/** Every way of typing a format: its id, its extensions, its label words ("word" for docx). */
const FORMAT_WORDS = new Map<string, string[]>();
for (const f of FORMATS) {
  const words = new Set([f.id, ...f.extensions, ...f.label.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2)]);
  if (f.id === "docx" || f.id === "doc") words.add("word");
  if (f.id === "xlsx" || f.id === "xls") words.add("excel");
  if (f.id === "pptx" || f.id === "ppt") words.add("powerpoint");
  if (f.id === "jpg") words.add("jpeg");
  if (f.id === "agif") words.add("gif");
  FORMAT_WORDS.set(f.id, [...words]);
}

export function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/->|=>|→/g, " ")
    .split(/[^a-z0-9.]+/)
    .map((t) => t.replace(/^\.+/, ""))
    .filter((t) => t && !STOP.has(t));
}

const matches = (query: string, words: string[]) => words.some((w) => w.startsWith(query));

/** Tools, then conversion pages, best matches first. At most `limit` results. */
export function search(text: string, limit = 8): SearchResult[] {
  const query = tokens(text);
  if (!query.length) return [];
  const results: { score: number; result: SearchResult }[] = [];
  for (const tool of TOOLS) {
    const words = [...tokens(tool.name), ...tool.keywords.flatMap(tokens)];
    if (query.every((q) => matches(q, words))) {
      results.push({ score: 0, result: { title: tool.name, path: tool.path, detail: tool.description } });
    }
  }
  for (const pair of PAIRS) {
    const input = FORMAT_WORDS.get(pair.input)!;
    const output = FORMAT_WORDS.get(pair.output)!;
    const verbs = ["convert", "converter", "conversion"];
    // Formats are read in order: the first one named is the input.
    const formatsNamed = query.filter((q) => !matches(q, verbs));
    let ok = true;
    let score = 1;
    if (formatsNamed.length === 1) {
      ok = matches(formatsNamed[0], input) || matches(formatsNamed[0], output);
      score = matches(formatsNamed[0], input) ? 1 : 2;
    } else if (formatsNamed.length === 2) {
      ok = matches(formatsNamed[0], input) && matches(formatsNamed[1], output);
      score = -1; // "png to jpg" names a conversion exactly: before the tools

    } else if (formatsNamed.length > 2) {
      ok = false;
    }
    if (ok && formatsNamed.length) {
      results.push({ score, result: { title: `Convert ${pair.title}`, path: pair.path, detail: "" } });
    }
  }
  return results
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((r) => r.result);
}

export const pairLabel = (input: string, output: string) => `${formatLabel(input)} to ${formatLabel(output)}`;
