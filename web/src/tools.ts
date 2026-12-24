// The tools of haineaux.com/tools: what the hub lists, what its search and its drop zone
// find, and where each tool lives. A new tool is one entry in TOOLS: the hub, the search
// and the drop zone pick it up.
import formatsJson from "@spec/formats.json";
import routesJson from "@spec/routes.json";
import { pairTitle, webPairs, type Pair } from "../shared/pairs.mjs";
import { FORMATS } from "./spec";
import { href, LANG, t } from "./i18n";

export type GroupId = "converters" | "images" | "pdf" | "text" | "media" | "music" | "accessibility";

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
  { id: "text", name: t("Text"), path: href("/tools/text/") },
  { id: "media", name: t("Audio and video"), path: href("/tools/media/") },
  { id: "music", name: t("Music"), path: href("/tools/music/") },
  { id: "accessibility", name: t("Accessibility"), path: href("/tools/accessibility/") },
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
    description: t("Documents, images, video and audio. Whole folders at once."),
    path: href("/tools/converters/"),
    accepts: "*",
    keywords: ["convert", "converter", "conversion", "format", "change", "transform", "export", "save as", "turn into"],
    preview: LANG === "fr" ? { light: "/tools/preview-light-fr.webp", dark: "/tools/preview-dark-fr.webp" } : { light: "/tools/preview-light.webp", dark: "/tools/preview-dark.webp" },
  },
  {
    id: "compress-image",
    group: "images",
    name: t("Compress an image"),
    description: t("Lighter JPEG, PNG, WebP and AVIF, with a before/after view."),
    path: href("/tools/images/compress/"),
    accepts: ["jpg", "png", "webp"],
    keywords: ["compress", "compression", "shrink", "reduce", "smaller", "smaller size", "lighter", "optimize", "optimise", "resize", "photo", "picture", "image", "mozjpeg", "avif", "squoosh", "tinypng"],
  },
  {
    id: "remove-background",
    group: "images",
    name: t("Remove the background"),
    description: t("The subject on a transparent PNG."),
    path: href("/tools/images/remove-background/"),
    accepts: ["jpg", "jpeg", "png", "webp", "avif", "bmp", "gif"],
    keywords: ["background", "remove background", "remove bg", "cut out", "cutout", "transparent", "isolate", "subject", "erase background", "png", "detourer", "ai"],
  },
  {
    id: "image-to-svg",
    group: "images",
    name: t("Turn an image into an SVG"),
    description: t("Logos and drawings as sharp vectors."),
    path: href("/tools/images/to-svg/"),
    accepts: ["jpg", "png", "webp", "gif", "bmp"],
    keywords: ["svg", "vector", "vectorize", "vectorise", "trace", "tracing", "logo", "icon", "potrace", "vtracer", "png to svg", "jpg to svg"],
  },
  {
    id: "optimize-svg",
    group: "images",
    name: t("Optimize an SVG"),
    description: t("Smaller SVG files, same drawing."),
    path: href("/tools/images/optimize-svg/"),
    accepts: ["svg"],
    keywords: ["svg", "optimize", "optimise", "minify", "compress", "shrink", "smaller", "clean", "svgo", "svgomg"],
  },
  {
    id: "remove-metadata",
    group: "images",
    name: t("Remove metadata from photos"),
    description: t("GPS, camera, date. No re-compression."),
    path: href("/tools/images/remove-metadata/"),
    accepts: ["jpg", "png", "webp"],
    keywords: ["metadata", "exif", "gps", "location", "privacy", "remove", "strip", "clean", "delete", "camera", "iptc", "xmp", "anonymize", "anonymise"],
  },
  {
    id: "public-domain",
    group: "images",
    name: t("Find public-domain images"),
    description: t("Free archives of paintings, prints and photos, with what each one asks."),
    path: href("/tools/images/public-domain/"),
    accepts: [],
    keywords: ["public domain", "free images", "copyright free", "royalty free", "cc0", "open access", "archive", "museum", "library", "painting", "print", "engraving", "illustration", "vintage", "old photos", "stock", "arkivism", "europeana", "wikimedia", "domaine public"],
  },
  {
    id: "office-pdf",
    group: "pdf",
    name: t("Convert Office files to PDF"),
    description: t("Word, Excel, PowerPoint, ODT, RTF."),
    path: href("/tools/pdf/from-office/"),
    accepts: ["docx", "doc", "odt", "rtf", "txt", "html", "htm", "pptx", "ppt", "odp", "xlsx", "xls", "ods", "csv"],
    keywords: ["office", "word", "excel", "powerpoint", "docx", "xlsx", "pptx", "doc", "xls", "ppt", "odt", "ods", "odp", "rtf", "libreoffice", "openoffice", "document", "spreadsheet", "slides", "presentation", "word to pdf", "excel to pdf", "powerpoint to pdf", "print"],
  },
  {
    id: "markdown-pdf",
    group: "pdf",
    name: t("Convert Markdown to PDF"),
    description: t("Headings, lists, tables and links kept."),
    path: href("/tools/pdf/from-markdown/"),
    accepts: ["md", "markdown"],
    keywords: ["markdown", "md", "readme", "notes", "markdown to pdf", "md to pdf", "pandoc"],
  },
  {
    id: "compress-pdf",
    group: "pdf",
    name: t("Compress a PDF"),
    description: t("Small enough for an email."),
    path: href("/tools/pdf/compress/"),
    accepts: ["pdf"],
    keywords: ["compress", "compression", "shrink", "reduce", "smaller", "size", "optimize", "optimise", "lighter", "email", "ghostscript"],
  },
  {
    id: "pdf-to-word",
    group: "pdf",
    name: t("Convert a PDF to Word"),
    description: t("An editable DOCX, tables and pictures included."),
    path: href("/tools/pdf/to-word/"),
    accepts: ["pdf"],
    keywords: ["word", "docx", "doc", "pdf to word", "pdf to docx", "edit", "editable", "convert", "pdf2docx"],
  },
  {
    id: "ocr",
    group: "pdf",
    name: t("Make a scan searchable (OCR)"),
    description: t("Scans into searchable PDFs or plain text."),
    path: href("/tools/pdf/ocr/"),
    accepts: ["pdf", "jpg", "png", "webp", "bmp", "gif", "tiff"],
    keywords: ["ocr", "scan", "scanned", "searchable", "text recognition", "recognize", "extract text", "read text", "copy text", "tesseract", "image to text"],
  },
  {
    id: "merge-pdf",
    group: "pdf",
    name: t("Merge PDF files"),
    description: t("Several PDFs into one, in your order."),
    path: href("/tools/pdf/merge/"),
    accepts: ["pdf"],
    keywords: ["merge", "combine", "join", "append", "concatenate", "together", "one pdf", "assemble"],
  },
  {
    id: "split-pdf",
    group: "pdf",
    name: t("Split a PDF"),
    description: t("By page, by range, or only the pages you need."),
    path: href("/tools/pdf/split/"),
    accepts: ["pdf"],
    keywords: ["split", "separate", "extract", "pages", "cut", "divide", "burst", "range"],
  },
  {
    id: "organize-pdf",
    group: "pdf",
    name: t("Organize the pages of a PDF"),
    description: t("Rotate, reorder and delete pages."),
    path: href("/tools/pdf/organize/"),
    accepts: ["pdf"],
    keywords: ["organize", "organise", "rotate", "turn", "reorder", "sort", "move", "delete", "remove pages", "pages", "arrange"],
  },
  {
    id: "images-to-pdf",
    group: "pdf",
    name: t("Put images into a PDF"),
    description: t("One page per image."),
    path: href("/tools/pdf/from-images/"),
    accepts: ["jpg", "png", "webp", "gif", "bmp"],
    keywords: ["images", "image", "photos", "pictures", "scans", "jpg", "png", "to pdf", "make pdf", "create pdf", "combine"],
  },
  {
    id: "protect-pdf",
    group: "pdf",
    name: t("Protect a PDF with a password"),
    description: t("AES-256 password, print and copy rights."),
    path: href("/tools/pdf/protect/"),
    accepts: ["pdf"],
    keywords: ["protect", "password", "encrypt", "lock", "secure", "security", "aes"],
  },
  {
    id: "unlock-pdf",
    group: "pdf",
    name: t("Unlock a PDF"),
    description: t("Remove a password you know."),
    path: href("/tools/pdf/unlock/"),
    accepts: ["pdf"],
    keywords: ["unlock", "decrypt", "remove password", "password", "unprotect", "restrictions", "print", "copy"],
  },
  {
    id: "clean-text",
    group: "text",
    name: t("Clean a text"),
    description: t("Hidden characters, odd spaces and styled letters out, in one paste."),
    path: href("/tools/text/clean/"),
    accepts: ["txt", "md"],
    keywords: ["clean", "cleaner", "text", "paste", "plain text", "invisible", "hidden", "zero width", "zero-width", "zwsp", "unicode", "characters", "whitespace", "non-breaking space", "nbsp", "watermark", "chatgpt", "ai", "homoglyph", "look-alike", "fancy text", "bold text", "smart quotes", "em dash", "markdown", "strip", "sanitize"],
  },
  {
    id: "ai-check",
    group: "text",
    name: t("Written by an AI?"),
    description: t("Two online AI-writing detectors, with what to know first."),
    path: href("/tools/text/ai-check/"),
    accepts: [],
    keywords: ["ai", "ai detector", "ai checker", "detect", "detector", "chatgpt", "gpt", "claude", "gemini", "written by ai", "generated", "ai generated", "machine generated", "llm", "plagiarism", "essay", "homework", "gptzero", "zerogpt", "pangram", "turnitin"],
  },
  {
    id: "video-to-gif",
    group: "media",
    name: t("Turn a video into a GIF"),
    description: t("Smooth GIFs from short clips."),
    path: href("/tools/media/to-gif/"),
    accepts: ["mp4", "mov", "mkv", "webm"],
    keywords: ["gif", "animated", "animation", "video to gif", "mp4 to gif", "clip", "gifski", "meme"],
  },
  {
    id: "trim-media",
    group: "media",
    name: t("Trim a video or audio file"),
    description: t("Keep one part, without re-encoding."),
    path: href("/tools/media/trim/"),
    accepts: ["mp4", "mov", "mkv", "webm", "mp3", "aac", "ogg", "flac", "wav"],
    keywords: ["trim", "cut", "clip", "shorten", "crop", "split", "start", "end", "lossless", "without re-encoding"],
  },
  {
    id: "normalize-volume",
    group: "media",
    name: t("Normalize the volume"),
    description: t("Even loudness for streaming, podcasts or broadcast."),
    path: href("/tools/media/normalize/"),
    accepts: ["mp3", "wav", "flac", "ogg", "aac", "mp4", "mov", "mkv", "webm"],
    keywords: ["normalize", "normalise", "volume", "loudness", "louder", "quieter", "lufs", "ebu", "r128", "level", "gain", "podcast", "audio"],
  },  {
    id: "transcribe",
    group: "media",
    name: t("Transcribe audio and video"),
    description: t("Text or subtitles, in about 100 languages."),
    path: href("/tools/media/transcribe/"),
    accepts: ["mp3", "wav", "m4a", "aac", "flac", "ogg", "opus", "mp4", "mov", "mkv", "webm", "avi"],
    keywords: ["transcribe", "transcription", "speech to text", "subtitles", "captions", "srt", "vtt", "whisper", "dictation", "interview", "podcast", "text", "ai"],
  },
  {
    id: "read-aloud",
    group: "accessibility",
    name: t("Read a text aloud"),
    description: t("A natural voice reads your text, in French, German, English or Luxembourgish."),
    path: href("/tools/accessibility/read-aloud/"),
    accepts: ["txt", "md", "pdf"],
    keywords: ["read aloud", "text to speech", "tts", "speech", "voice", "speak", "listen", "audio", "blind", "low vision", "dyslexia", "piper", "lire", "voix", "vorlesen", "accessibility"],
  },
  {
    id: "easy-read",
    group: "accessibility",
    name: t("Read more easily"),
    description: t("Spacing, fonts, a reading guide and coloured syllables, for dyslexia and tired eyes."),
    path: href("/tools/accessibility/easy-read/"),
    accepts: ["txt", "md"],
    keywords: ["dyslexia", "dyslexic", "reading", "syllables", "opendyslexic", "spacing", "reading ruler", "low vision", "dys", "lecture", "syllabes", "legasthenie", "accessibility"],
  },
  {
    id: "color-vision",
    group: "accessibility",
    name: t("Check colours for colour blindness"),
    description: t("See an image as people with colour blindness see it, and check text contrast."),
    path: href("/tools/accessibility/color-vision/"),
    accepts: ["jpg", "jpeg", "png", "webp", "gif", "bmp", "avif"],
    keywords: ["colour blindness", "color blindness", "colorblind", "daltonism", "protanopia", "deuteranopia", "tritanopia", "contrast", "wcag", "simulator", "palette", "daltonisme", "farbenblind", "accessibility"],
  },
  {
    id: "alt-text",
    group: "accessibility",
    name: t("Describe an image"),
    description: t("A suggested alt text for a picture, to check before you publish it."),
    path: href("/tools/accessibility/alt-text/"),
    accepts: ["jpg", "jpeg", "png", "webp", "gif", "bmp", "avif"],
    keywords: ["alt text", "alternative text", "image description", "describe", "caption", "blind", "screen reader", "florence", "texte alternatif", "accessibility"],
  },
  {
    id: "sheet-music",
    group: "music",
    name: t("Find sheet music"),
    description: t("Free scores of IMSLP, Mutopia and OpenScore in one search."),
    path: href("/tools/music/sheet-music/"),
    accepts: [],
    keywords: ["sheet music", "score", "scores", "music", "imslp", "mutopia", "openscore", "musopen", "petrucci", "public domain", "piano", "classical", "composer", "partitura", "noten"],
  },
  {
    id: "score-viewer",
    group: "music",
    name: t("View and transpose a score"),
    description: t("MusicXML, MEI or ABC in any key, played and printed."),
    path: href("/tools/music/score-viewer/"),
    accepts: [],
    keywords: ["score", "sheet music", "transpose", "transposition", "key", "musicxml", "mxl", "mei", "abc", "viewer", "play", "print", "verovio", "clarinet", "trumpet", "saxophone", "voice", "range"],
  },
  {
    id: "audio-to-score",
    group: "music",
    name: t("Turn a recording into a score"),
    description: t("The notes of a recording as a score and a MIDI file."),
    path: href("/tools/music/audio-to-score/"),
    accepts: ["mp3", "wav", "flac", "ogg", "aac"],
    keywords: ["transcribe", "transcription", "audio to midi", "audio to score", "mp3 to midi", "wav to midi", "notes", "melody", "pitch", "basic pitch", "improvisation", "recording", "sheet music"],
  },
  {
    id: "improvisation-profile",
    group: "music",
    name: t("Profile an improvisation"),
    description: t("Density, register, loudness, pulse and tonality of a MIDI improvisation, second by second."),
    path: href("/tools/music/improvisation/"),
    accepts: [],
    keywords: ["improvisation", "midi", "keyboard", "piano", "analysis", "analyse", "analyze", "music therapy", "density", "dynamics", "pulse", "tonality", "dissonance", "session", "duet"],
  },
  {
    id: "songbook",
    group: "music",
    name: t("Write a song book"),
    description: t("Melodies, chords and lyrics in ABC, transposed and printed large."),
    path: href("/tools/music/songbook/"),
    accepts: [],
    keywords: ["song", "songs", "songbook", "song book", "lyrics", "chords", "melody", "abc", "notation", "large print", "choir", "group", "lead sheet", "transpose"],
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
  "sheet-music": ["partition", "partitions", "musique", "solfege", "piano", "classique", "compositeur", "domaine public", "telecharger"],
  "score-viewer": ["partition", "transposer", "transposition", "tonalite", "lire", "jouer", "imprimer", "clarinette", "trompette", "saxophone", "voix", "tessiture"],
  "audio-to-score": ["transcrire", "transcription", "audio en midi", "audio en partition", "mp3 en midi", "notes", "melodie", "enregistrement", "partition"],
  "improvisation-profile": ["improvisation", "clavier", "analyse", "analyser", "musicotherapie", "densite", "nuances", "pulsation", "tonalite", "dissonance", "seance", "duo"],
  songbook: ["chanson", "chansons", "chants", "carnet", "recueil", "paroles", "accords", "melodie", "gros caracteres", "chorale", "groupe", "transposer"],
  "clean-text": ["nettoyer", "nettoyage", "texte", "coller", "texte brut", "caracteres invisibles", "invisible", "cache", "espace insecable", "espaces", "filigrane", "chatgpt", "ia", "lettres", "guillemets", "tiret", "markdown", "assainir"],
  "ai-check": ["ia", "intelligence artificielle", "detecteur", "detecter", "detection", "ecrit par une ia", "genere", "texte genere", "chatgpt", "redaction", "devoir", "copie", "plagiat", "ki", "ki-detektor", "erkennen"],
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
  if (f.id === "mp4") words.add("mpeg4");
  if (f.id === "html") words.add("web page");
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

/** Edit distance with swapped neighbours counting as one edit ("jgp" -> "jpg"). */
function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/**
 * A query word matches a word it starts, or one it misspells: one typo from 3 letters
 * ("jgp", "comrpess"), two from 8 ("transcirbe"). The typed word is compared with the
 * whole word and with its start, so a misspelled beginning still finds it.
 */
function near(query: string, word: string): boolean {
  if (word.startsWith(query)) return true;
  if (!fuzzy || query.length < 3) return false;
  const allowed = query.length >= 8 ? 2 : 1;
  return distance(query, word) <= allowed || (word.length > query.length && distance(query, word.slice(0, query.length)) <= allowed);
}

/** Typos are only forgiven when the exact search finds nothing: "mp3" never finds MP4. */
let fuzzy = false;
const matches = (query: string, words: string[]) => words.some((w) => near(query, w));

/**
 * Tools, then conversion pages, best matches first. At most `limit` results. Typing
 * mistakes are forgiven when the words as typed find nothing.
 */
export function search(text: string, limit = 8): SearchResult[] {
  fuzzy = false;
  const exact = searchWords(text, limit);
  if (exact.length) return exact;
  fuzzy = true;
  try {
    return searchWords(text, limit);
  } finally {
    fuzzy = false;
  }
}

function searchWords(text: string, limit: number): SearchResult[] {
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
