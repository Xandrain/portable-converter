// The tools of haineaux.com/tools: what the hub lists, what its search and its drop zone
// find, and where each tool lives. A new tool is one entry in TOOLS: the hub, the search
// and the drop zone pick it up.
import formatsJson from "@spec/formats.json";
import routesJson from "@spec/routes.json";
import { pairTitle, webPairs, type Pair } from "../shared/pairs.mjs";
import { FORMATS } from "./spec";
import { href, LANG, t } from "./i18n";

export type GroupId = "converters" | "images" | "pdf" | "media";

export interface Group {
  id: GroupId;
  name: string;
  path: string;
}

/** In the order of the hub. A group without tools is not shown. */
export const GROUPS: Group[] = [
  { id: "converters", name: t("Converters"), path: href("/tools/converters/") },
  { id: "images", name: t("Images"), path: href("/tools/images/") },
  { id: "pdf", name: "PDF", path: href("/tools/pdf/") },
  { id: "media", name: t("Audio and video"), path: href("/tools/media/") },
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
    name: t("Convert files"),
    description:
      t("Change the format of documents, images, video and audio, one file or whole folders at once, with a choice of quality, size and compression."),
    path: href("/tools/converters/"),
    accepts: "*",
    keywords: ["convert", "converter", "conversion", "format", "change", "transform", "export", "save as", "turn into"],
    preview: LANG === "fr" ? { light: "/tools/preview-light-fr.webp", dark: "/tools/preview-dark-fr.webp" } : { light: "/tools/preview-light.webp", dark: "/tools/preview-dark.webp" },
  },
  {
    id: "compress-image",
    group: "images",
    name: t("Compress an image"),
    description: t("Make photos and graphics lighter with MozJPEG, WebP, AVIF or OxiPNG, and resize them on the way. A before and after view shows what changed."),
    path: href("/tools/images/compress/"),
    accepts: ["jpg", "png", "webp"],
    keywords: ["compress", "compression", "shrink", "reduce", "smaller", "smaller size", "lighter", "optimize", "optimise", "resize", "photo", "picture", "image", "mozjpeg", "avif", "squoosh", "tinypng"],
  },
  {
    id: "remove-background",
    group: "images",
    name: t("Remove the background"),
    description: t("Cut out the subject of a photo and get a PNG with a transparent background."),
    path: href("/tools/images/remove-background/"),
    accepts: ["jpg", "jpeg", "png", "webp", "avif", "bmp", "gif"],
    keywords: ["background", "remove background", "remove bg", "cut out", "cutout", "transparent", "isolate", "subject", "erase background", "png", "detourer", "ai"],
  },
  {
    id: "image-to-svg",
    group: "images",
    name: t("Turn an image into an SVG"),
    description: t("Trace a logo, a drawing or an icon into a colour vector file that stays sharp at any size."),
    path: href("/tools/images/to-svg/"),
    accepts: ["jpg", "png", "webp", "gif", "bmp"],
    keywords: ["svg", "vector", "vectorize", "vectorise", "trace", "tracing", "logo", "icon", "potrace", "vtracer", "png to svg", "jpg to svg"],
  },
  {
    id: "optimize-svg",
    group: "images",
    name: t("Optimize an SVG"),
    description: t("Make SVG files smaller: editor data, comments and long decimals are taken out, the drawing stays the same."),
    path: href("/tools/images/optimize-svg/"),
    accepts: ["svg"],
    keywords: ["svg", "optimize", "optimise", "minify", "compress", "shrink", "smaller", "clean", "svgo", "svgomg"],
  },
  {
    id: "remove-metadata",
    group: "images",
    name: t("Remove metadata from photos"),
    description: t("Take out the GPS position, the camera and its serial number, the date and the comments before you share photos. The picture is not re-compressed."),
    path: href("/tools/images/remove-metadata/"),
    accepts: ["jpg", "png", "webp"],
    keywords: ["metadata", "exif", "gps", "location", "privacy", "remove", "strip", "clean", "delete", "camera", "iptc", "xmp", "anonymize", "anonymise"],
  },
  {
    id: "office-pdf",
    group: "pdf",
    name: t("Convert Office files to PDF"),
    description: t("Turn Word documents, spreadsheets and slides (DOCX, XLSX, PPTX, ODT, RTF...) into PDF with LibreOffice."),
    path: href("/tools/pdf/from-office/"),
    accepts: ["docx", "doc", "odt", "rtf", "txt", "html", "htm", "pptx", "ppt", "odp", "xlsx", "xls", "ods", "csv"],
    keywords: ["office", "word", "excel", "powerpoint", "docx", "xlsx", "pptx", "doc", "xls", "ppt", "odt", "ods", "odp", "rtf", "libreoffice", "openoffice", "document", "spreadsheet", "slides", "presentation", "word to pdf", "excel to pdf", "powerpoint to pdf", "print"],
  },
  {
    id: "markdown-pdf",
    group: "pdf",
    name: t("Convert Markdown to PDF"),
    description: t("Turn Markdown notes and READMEs into tidy PDF documents, with headings, lists, tables and links."),
    path: href("/tools/pdf/from-markdown/"),
    accepts: ["md", "markdown"],
    keywords: ["markdown", "md", "readme", "notes", "markdown to pdf", "md to pdf", "pandoc"],
  },
  {
    id: "compress-pdf",
    group: "pdf",
    name: t("Compress a PDF"),
    description: t("Make a PDF small enough for an email or a web form, for print, for screens or as small as possible."),
    path: href("/tools/pdf/compress/"),
    accepts: ["pdf"],
    keywords: ["compress", "compression", "shrink", "reduce", "smaller", "size", "optimize", "optimise", "lighter", "email", "ghostscript"],
  },
  {
    id: "pdf-to-word",
    group: "pdf",
    name: t("Convert a PDF to Word"),
    description: t("Turn a PDF back into a Word document you can edit, with its paragraphs, tables and pictures."),
    path: href("/tools/pdf/to-word/"),
    accepts: ["pdf"],
    keywords: ["word", "docx", "doc", "pdf to word", "pdf to docx", "edit", "editable", "convert", "pdf2docx"],
  },
  {
    id: "ocr",
    group: "pdf",
    name: t("Make a scan searchable (OCR)"),
    description: t("Read the text of scanned PDFs and photos of pages: get a PDF you can search and copy from, or the text alone."),
    path: href("/tools/pdf/ocr/"),
    accepts: ["pdf", "jpg", "png", "webp", "bmp", "gif", "tiff"],
    keywords: ["ocr", "scan", "scanned", "searchable", "text recognition", "recognize", "extract text", "read text", "copy text", "tesseract", "image to text"],
  },
  {
    id: "merge-pdf",
    group: "pdf",
    name: t("Merge PDF files"),
    description: t("Put several PDFs together into one, in the order you choose. Links, bookmarks and forms are kept."),
    path: href("/tools/pdf/merge/"),
    accepts: ["pdf"],
    keywords: ["merge", "combine", "join", "append", "concatenate", "together", "one pdf", "assemble"],
  },
  {
    id: "split-pdf",
    group: "pdf",
    name: t("Split a PDF"),
    description: t("Cut a PDF into one file per page or per range, or take out only the pages you need."),
    path: href("/tools/pdf/split/"),
    accepts: ["pdf"],
    keywords: ["split", "separate", "extract", "pages", "cut", "divide", "burst", "range"],
  },
  {
    id: "organize-pdf",
    group: "pdf",
    name: t("Organize the pages of a PDF"),
    description: t("See the pages, turn them the right way up, put them in order and delete the ones you don't need."),
    path: href("/tools/pdf/organize/"),
    accepts: ["pdf"],
    keywords: ["organize", "organise", "rotate", "turn", "reorder", "sort", "move", "delete", "remove pages", "pages", "arrange"],
  },
  {
    id: "images-to-pdf",
    group: "pdf",
    name: t("Put images into a PDF"),
    description: t("One page per image, on A4, Letter or the size of the picture. JPEGs go in without new compression."),
    path: href("/tools/pdf/from-images/"),
    accepts: ["jpg", "png", "webp", "gif", "bmp"],
    keywords: ["images", "image", "photos", "pictures", "scans", "jpg", "png", "to pdf", "make pdf", "create pdf", "combine"],
  },
  {
    id: "protect-pdf",
    group: "pdf",
    name: t("Protect a PDF with a password"),
    description: t("Nobody opens the file without the password (AES-256). Choose whether people can print or copy."),
    path: href("/tools/pdf/protect/"),
    accepts: ["pdf"],
    keywords: ["protect", "password", "encrypt", "lock", "secure", "security", "aes"],
  },
  {
    id: "unlock-pdf",
    group: "pdf",
    name: t("Unlock a PDF"),
    description: t("Remove the password of a PDF you can open, and the restrictions on printing and copying."),
    path: href("/tools/pdf/unlock/"),
    accepts: ["pdf"],
    keywords: ["unlock", "decrypt", "remove password", "password", "unprotect", "restrictions", "print", "copy"],
  },
  {
    id: "video-to-gif",
    group: "media",
    name: t("Turn a video into a GIF"),
    description: t("Make a smooth animated GIF from a short clip, with gifski's colours across frames instead of the usual grain."),
    path: href("/tools/media/to-gif/"),
    accepts: ["mp4", "mov", "mkv", "webm"],
    keywords: ["gif", "animated", "animation", "video to gif", "mp4 to gif", "clip", "gifski", "meme"],
  },
  {
    id: "trim-media",
    group: "media",
    name: t("Trim a video or audio file"),
    description: t("Keep only the part you need. The file is cut without re-encoding: seconds for long videos, the same quality."),
    path: href("/tools/media/trim/"),
    accepts: ["mp4", "mov", "mkv", "webm", "mp3", "aac", "ogg", "flac", "wav"],
    keywords: ["trim", "cut", "clip", "shorten", "crop", "split", "start", "end", "lossless", "without re-encoding"],
  },
  {
    id: "normalize-volume",
    group: "media",
    name: t("Normalize the volume"),
    description: t("Make every file sound as loud as the next, for streaming, podcasts or broadcast (EBU R128)."),
    path: href("/tools/media/normalize/"),
    accepts: ["mp3", "wav", "flac", "ogg", "aac", "mp4", "mov", "mkv", "webm"],
    keywords: ["normalize", "normalise", "volume", "loudness", "louder", "quieter", "lufs", "ebu", "r128", "level", "gain", "podcast", "audio"],
  },  {
    id: "transcribe",
    group: "media",
    name: t("Transcribe audio and video"),
    description: t("Turn speech into text or subtitles (SRT, VTT) with Whisper, in about 100 languages."),
    path: href("/tools/media/transcribe/"),
    accepts: ["mp3", "wav", "m4a", "aac", "flac", "ogg", "opus", "mp4", "mov", "mkv", "webm", "avi"],
    keywords: ["transcribe", "transcription", "speech to text", "subtitles", "captions", "srt", "vtt", "whisper", "dictation", "interview", "podcast", "text", "ai"],
  },

];

/**
 * French words people search with, by tool. The search reads them in both languages
 * (and the English ones too), accents or not.
 */
const KEYWORDS_FR: Record<string, string[]> = {
  converter: ["convertir", "convertisseur", "conversion", "changer", "transformer", "exporter", "enregistrer sous"],
  "compress-image": ["compresser", "reduire", "alleger", "plus leger", "optimiser", "redimensionner", "taille", "poids", "photo", "image"],
  "remove-background": ["fond", "arriere-plan", "arriere plan", "detourer", "detourage", "supprimer le fond", "enlever le fond", "transparent", "sujet", "ia"],
  "image-to-svg": ["vectoriser", "vectorisation", "vecteur", "vectoriel", "tracer", "logo", "icone", "png en svg", "jpg en svg"],
  "optimize-svg": ["optimiser", "compresser", "reduire", "alleger", "nettoyer", "minifier"],
  "remove-metadata": ["metadonnees", "exif", "gps", "localisation", "position", "confidentialite", "vie privee", "supprimer", "effacer", "nettoyer", "appareil", "anonymiser"],
  "office-pdf": ["office", "word", "excel", "powerpoint", "libreoffice", "document", "tableur", "classeur", "diaporama", "presentation", "word en pdf", "excel en pdf", "powerpoint en pdf", "imprimer"],
  "markdown-pdf": ["markdown", "notes", "markdown en pdf", "md en pdf"],
  "compress-pdf": ["compresser", "compression", "reduire", "alleger", "plus leger", "taille", "poids", "optimiser", "e-mail", "mail"],
  "pdf-to-word": ["word", "pdf en word", "pdf en docx", "modifier", "modifiable", "editer", "convertir"],
  ocr: ["ocr", "scan", "scanne", "numerise", "recherche", "reconnaissance de texte", "extraire le texte", "lire le texte", "copier le texte", "image en texte"],
  "merge-pdf": ["fusionner", "fusion", "combiner", "assembler", "joindre", "regrouper", "un seul pdf"],
  "split-pdf": ["diviser", "decouper", "separer", "extraire", "pages", "couper", "scinder"],
  "organize-pdf": ["organiser", "pivoter", "tourner", "rotation", "reordonner", "trier", "deplacer", "supprimer des pages", "pages"],
  "images-to-pdf": ["images", "photos", "scans", "en pdf", "creer un pdf", "faire un pdf", "combiner"],
  "protect-pdf": ["proteger", "mot de passe", "chiffrer", "verrouiller", "securiser", "securite"],
  "unlock-pdf": ["deverrouiller", "dechiffrer", "enlever le mot de passe", "supprimer le mot de passe", "mot de passe", "restrictions", "imprimer", "copier"],
  "video-to-gif": ["gif", "anime", "animation", "video en gif", "mp4 en gif", "extrait"],
  "trim-media": ["couper", "rogner", "raccourcir", "decouper", "extrait", "debut", "fin", "sans perte", "sans reencodage"],
  "normalize-volume": ["normaliser", "volume", "niveau sonore", "sonie", "plus fort", "moins fort", "lufs", "podcast", "audio", "son"],
  transcribe: ["transcrire", "transcription", "parole en texte", "sous-titres", "sous titres", "srt", "vtt", "dictee", "interview", "entretien", "texte", "ia"],
};
for (const tool of TOOLS) tool.keywords.push(...(KEYWORDS_FR[tool.id] ?? []));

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

/** Words that do not narrow a search ("jpg to png", "convert a pdf into word", "jpg en png"). */
const STOP = new Set([
  "to", "into", "in", "a", "an", "the", "my", "file", "files", "online", "free", "2",
  "en", "vers", "un", "une", "le", "la", "les", "l", "de", "des", "du", "d", "mon", "ma", "mes", "fichier", "fichiers", "ligne", "gratuit", "gratuitement",
]);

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
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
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
    const verbs = ["convert", "converter", "conversion", "convertir", "convertisseur"];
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
      results.push({ score, result: { title: t("Convert {pair}", { pair: pairLabel(pair.input, pair.output) }), path: href(pair.path), detail: "" } });
    }
  }
  return results
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((r) => r.result);
}

/** "JPG to PNG", "JPG en PNG". */
export const pairLabel = (input: string, output: string) => pairTitle(input, output, LANG);
