// The tools of haineaux.com/tools: what the hub lists, what its search and its drop zone
// find, and where each tool lives. A new tool is one entry in TOOLS: the hub, the search
// and the drop zone pick it up.
import formatsJson from "@spec/formats.json";
import routesJson from "@spec/routes.json";
import { pairTitle, webPairs, type Pair } from "../shared/pairs.mjs";
import { detect } from "./formats";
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
  /** Kinds of files it opens, as kindOf names them ("*" = every format the converter reads). The test tools-accept keeps this list true. */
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
    keywords: ["convert", "converter", "conversion", "format", "change", "transform", "export", "save as", "turn into", "avif", "psd", "photoshop"],
    preview: LANG === "fr" ? { light: "/tools/preview-light-fr.webp", dark: "/tools/preview-dark-fr.webp" } : { light: "/tools/preview-light.webp", dark: "/tools/preview-dark.webp" },
  },
  {
    id: "compress-image",
    group: "images",
    name: t("Compress an image"),
    description: t("Lighter JPEG, PNG, WebP, HEIC and AVIF, with a before/after view."),
    path: href("/tools/images/compress/"),
    accepts: ["jpg", "png", "webp", "heic", "avif"],
    keywords: ["compress", "compression", "shrink", "reduce", "smaller", "smaller size", "lighter", "optimize", "optimise", "resize", "photo", "picture", "image", "mozjpeg", "avif", "squoosh", "tinypng"],
  },
  {
    id: "remove-background",
    group: "images",
    name: t("Remove the background"),
    description: t("The subject on a transparent PNG."),
    path: href("/tools/images/remove-background/"),
    accepts: ["jpg", "png", "webp", "heic", "avif", "bmp", "gif"],
    keywords: ["background", "remove background", "remove bg", "cut out", "cutout", "transparent", "isolate", "subject", "erase background", "png", "detourer", "ai"],
  },
  {
    id: "image-to-svg",
    group: "images",
    name: t("Turn an image into an SVG"),
    description: t("Logos and drawings as sharp vectors."),
    path: href("/tools/images/to-svg/"),
    accepts: ["jpg", "png", "webp", "gif", "bmp", "heic", "avif"],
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
    accepts: ["jpg", "png", "webp", "heic", "avif"],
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
    accepts: ["docx", "doc", "odt", "rtf", "txt", "html", "pptx", "ppt", "odp", "xlsx", "xls", "ods", "csv"],
    keywords: ["office", "word", "excel", "powerpoint", "docx", "xlsx", "pptx", "doc", "xls", "ppt", "odt", "ods", "odp", "rtf", "libreoffice", "openoffice", "document", "spreadsheet", "slides", "presentation", "word to pdf", "excel to pdf", "powerpoint to pdf", "print"],
  },
  {
    id: "markdown-pdf",
    group: "pdf",
    name: t("Convert Markdown to PDF"),
    description: t("Headings, lists, tables and links kept."),
    path: href("/tools/pdf/from-markdown/"),
    accepts: ["md"],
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
    name: t("Copy the text of a scan (OCR)"),
    description: t("The text of scanned PDFs and photos, to copy or to search."),
    path: href("/tools/pdf/ocr/"),
    accepts: ["pdf", "jpg", "png", "webp", "bmp", "gif", "heic", "avif", "tiff"],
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
    accepts: ["jpg", "png", "webp", "gif", "bmp", "heic", "avif", "tiff"],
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
    accepts: ["txt", "md", "html", "csv", "srt", "vtt", "json"],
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
    accepts: ["mp4", "mov", "mkv", "webm", "mp3", "aac", "ogg", "opus", "flac", "wav"],
    keywords: ["trim", "cut", "clip", "shorten", "crop", "split", "start", "end", "lossless", "without re-encoding"],
  },
  {
    id: "normalize-volume",
    group: "media",
    name: t("Raise or even out the volume"),
    description: t("Quiet files made louder, an even volume for streaming, podcasts or broadcast."),
    path: href("/tools/media/normalize/"),
    accepts: ["mp3", "wav", "flac", "ogg", "aac", "mp4", "mov", "mkv", "webm"],
    keywords: ["normalize", "normalise", "volume", "loudness", "louder", "quieter", "lufs", "ebu", "r128", "level", "gain", "podcast", "audio"],
  },  {
    id: "transcribe",
    group: "media",
    name: t("Transcribe audio and video"),
    description: t("Text or subtitles, in about 100 languages."),
    path: href("/tools/media/transcribe/"),
    accepts: ["mp3", "wav", "aac", "flac", "ogg", "opus", "mp4", "mov", "mkv", "webm", "avi"],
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
    accepts: ["txt", "md", "pdf"],
    keywords: ["dyslexia", "dyslexic", "reading", "syllables", "opendyslexic", "spacing", "reading ruler", "low vision", "dys", "lecture", "syllabes", "legasthenie", "accessibility"],
  },
  {
    id: "color-vision",
    group: "accessibility",
    name: t("Check colours for colour blindness"),
    description: t("See an image as people with colour blindness see it, and check text contrast."),
    path: href("/tools/accessibility/color-vision/"),
    accepts: ["jpg", "png", "webp", "gif", "bmp", "heic", "avif"],
    keywords: ["colour blindness", "color blindness", "colorblind", "daltonism", "protanopia", "deuteranopia", "tritanopia", "contrast", "wcag", "simulator", "palette", "daltonisme", "farbenblind", "accessibility"],
  },
  {
    id: "alt-text",
    group: "accessibility",
    name: t("Describe an image"),
    description: t("A suggested alt text for a picture, to check before you publish it."),
    path: href("/tools/accessibility/alt-text/"),
    accepts: ["jpg", "png", "webp", "gif", "bmp", "heic", "avif"],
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
    accepts: ["musicxml", "xml", "mxl", "mei", "abc"],
    keywords: ["score", "sheet music", "transpose", "transposition", "key", "musicxml", "mxl", "mei", "abc", "viewer", "play", "print", "verovio", "clarinet", "trumpet", "saxophone", "voice", "range"],
  },
  {
    id: "audio-to-score",
    group: "music",
    name: t("Turn a recording into a score"),
    description: t("The notes of a recording as a score and a MIDI file."),
    path: href("/tools/music/audio-to-score/"),
    accepts: ["mp3", "wav", "flac", "ogg", "aac", "opus", "webm", "mp4", "mov"],
    keywords: ["transcribe", "transcription", "audio to midi", "audio to score", "mp3 to midi", "wav to midi", "notes", "melody", "pitch", "basic pitch", "improvisation", "recording", "sheet music"],
  },
  {
    id: "improvisation-profile",
    group: "music",
    name: t("Profile an improvisation"),
    description: t("Density, register, loudness, pulse and tonality of a MIDI improvisation, second by second."),
    path: href("/tools/music/improvisation/"),
    accepts: ["mid", "midi"],
    keywords: ["improvisation", "midi", "keyboard", "piano", "analysis", "analyse", "analyze", "music therapy", "density", "dynamics", "pulse", "tonality", "dissonance", "session", "duet"],
  },
  {
    id: "songbook",
    group: "music",
    name: t("Write a song book"),
    description: t("Melodies, chords and lyrics in ABC, transposed and printed large."),
    path: href("/tools/music/songbook/"),
    accepts: ["abc"],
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
  "public-domain": ["domaine public", "libre de droits", "images libres", "images gratuites", "photos gratuites", "banque d'images", "illustration", "gravure", "estampe", "peinture", "tableau", "oeuvre d'art", "affiche", "dessin", "ancien", "photo ancienne", "carte ancienne", "musee", "bibliotheque", "archives"],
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
  "sheet-music": ["partition", "partitions", "musique", "solfege", "piano", "guitare", "violon", "flute", "basse", "orgue", "classique", "compositeur", "domaine public", "telecharger une partition"],
  "score-viewer": ["partition", "transposer", "transposition", "tonalite", "lire", "jouer", "imprimer", "clarinette", "trompette", "saxophone", "voix", "tessiture"],
  "audio-to-score": ["transcrire", "transcription", "audio en midi", "audio en partition", "mp3 en midi", "notes", "melodie", "enregistrement", "partition"],
  "improvisation-profile": ["improvisation", "clavier", "analyse", "analyser", "musicotherapie", "densite", "nuances", "pulsation", "tonalite", "dissonance", "seance", "duo"],
  songbook: ["chanson", "chansons", "chants", "carnet", "recueil", "paroles", "accords", "melodie", "gros caracteres", "chorale", "groupe", "transposer"],
  "clean-text": ["nettoyer", "nettoyage", "texte", "coller", "texte brut", "caracteres invisibles", "invisible", "cache", "espace insecable", "espaces", "filigrane", "chatgpt", "ia", "lettres", "guillemets", "tiret", "markdown", "assainir"],
  "ai-check": ["ia", "intelligence artificielle", "detecteur", "detecter", "detection", "ecrit par une ia", "genere", "texte genere", "chatgpt", "redaction", "devoir", "copie", "plagiat", "ki", "ki-detektor", "erkennen"],
  transcribe: ["transcrire", "transcription", "parole en texte", "sous-titres", "sous titres", "srt", "vtt", "dictee", "interview", "entretien", "texte", "ia"],
  "read-aloud": ["voix haute", "synthese vocale", "voix", "lire", "lecture", "ecouter", "livre audio", "accessibilite"],
  "easy-read": ["dyslexie", "dyslexique", "lire", "lecture", "syllabes", "police", "interligne", "espacement", "gros caracteres", "regle de lecture", "accessibilite"],
  "color-vision": ["daltonisme", "daltonien", "daltonienne", "couleur", "contraste", "simulateur", "accessibilite"],
  "alt-text": ["texte alternatif", "decrire", "description", "legende", "lecteur d'ecran", "accessibilite"],
};
/** Everyday words for the same jobs, in both languages: what people type, not what tools are called. */
const EVERYDAY: Record<string, string[]> = {
  converter: ["convertir un pdf", "convertir une image", "convertir une photo", "convertir une video", "convertir un audio", "convertir un document", "convert a pdf", "convert an image", "convert a photo", "convert a video", "convert audio", "convert a document"],
  "compress-image": ["trop lourd", "lourd", "grand", "grosse", "diminuer", "rapetisser", "mail", "email", "smaller", "small", "shrink", "too big", "size", "web"],
  "remove-background": ["enlever", "supprimer", "retirer", "effacer", "sans fond", "photo", "image", "png transparent", "cut out", "cutout"],
  "image-to-svg": ["vectoriser un logo", "image en svg", "image to svg"],
  "optimize-svg": ["leger", "lighter", "smaller"],
  "remove-metadata": ["enlever", "retirer", "geolocalisation", "photo", "lieu", "strip", "location"],
  "office-pdf": ["document en pdf", "document to pdf"],
  "compress-pdf": ["lourd", "gros", "volumineux", "diminuer", "too big", "smaller", "shrink"],
  "pdf-to-word": ["docx", "edit"],
  ocr: ["scanner", "lire un scan", "photo d'un texte", "scan en texte", "scan to text"],
  "merge-pdf": ["reunir", "rassembler", "unir", "ensemble", "plusieurs", "combine", "join"],
  "split-pdf": ["extraire des pages", "retirer des pages", "enlever des pages", "delete pages", "remove pages"],
  "organize-pdf": ["enlever des pages", "retirer des pages", "effacer des pages", "page", "delete pages", "remove pages", "rotate"],
  "images-to-pdf": ["image en pdf", "image to pdf", "photos en pdf", "photo to pdf", "plusieurs photos", "un seul pdf", "one pdf", "scanner"],
  "protect-pdf": ["ajouter un mot de passe", "add password"],
  "unlock-pdf": ["debloquer", "enlever", "protege", "remove password"],
  "video-to-gif": ["faire un gif", "creer un gif", "make a gif", "create a gif"],
  "trim-media": ["couper une musique", "couper une chanson", "cut a song", "video", "audio", "son"],
  "normalize-volume": ["augmenter", "monter", "baisser", "faible", "bas", "trop bas", "quiet", "louder", "increase", "audio", "video"],
  transcribe: ["vocal", "whatsapp", "message vocal", "voice memo", "voice message", "enregistrement", "reunion", "audio en texte", "mp3 en texte", "sous-titrer", "sous-titre", "dire", "ecrire", "meeting", "subtitle", "speech to text"],
  "read-aloud": ["lire un texte", "ecouter un texte", "aveugle", "malvoyant", "read to me"],
  "easy-read": ["malvoyant", "texte plus grand", "yeux fatigues", "large print", "bigger text"],
  "color-vision": ["color blind"],
  "alt-text": ["decrire une photo", "aveugle", "balise alt"],
  "public-domain": ["free pictures", "free photos", "old photo", "old map", "art", "drawing", "poster"],
  "sheet-music": ["partition gratuite", "free sheet music", "guitar", "violin", "bass", "organ", "bach", "mozart", "beethoven", "chopin"],
  "score-viewer": ["changer la tonalite", "change key", "key"],
  "audio-to-score": ["enregistrement en partition", "audio en partition"],
  songbook: ["carnet de chants", "paroles et accords", "accords de guitare", "guitar chords"],
  "clean-text": ["enlever", "cache", "remove hidden characters"],
  "ai-check": ["texte ecrit par chatgpt", "written by ai"],
};
for (const tool of TOOLS) tool.keywords.push(...(KEYWORDS_FR[tool.id] ?? []), ...(EVERYDAY[tool.id] ?? []));

/** Conversions known under another name. */
const PAIR_WORDS: Record<string, string[]> = {
  "heic>jpg": ["photo", "iphone", "ipad", "apple"],
  "mp4>mp3": ["extraire", "extract", "son", "sound", "audio", "video"],
  "mov>mp4": ["video", "iphone"],
  "png>ico": ["ico", "favicon", "icone", "icon", "site", "website"],
};

export const PAIRS: Pair[] = webPairs(formatsJson, routesJson);
/** Conversions without a page of their own: the converter, with the format chosen. */
const OTHERS: Pair[] = webPairs(formatsJson, routesJson, false).map((p) => ({ ...p, path: `/tools/converters/?to=${p.output}` }));

/** What `accepts` calls a file: its format if the converter reads it ("photo.jpeg" -> "jpg"), else its extension ("song.abc" -> "abc"). */
export const kindOf = (name: string): string => detect(name)?.id ?? /\.([^.]+)$/.exec(name)?.[1].toLowerCase() ?? "";

export function toolsAccepting(kind: string): Tool[] {
  return TOOLS.filter((t) => (t.accepts === "*" ? FORMAT_IDS.has(kind) : t.accepts.includes(kind)));
}

// ------------------------------------------------------------------ search

export interface SearchResult {
  title: string;
  path: string;
  detail: string;
}

const FORMAT_IDS = new Set(FORMATS.map((f) => f.id));

/** "photos" -> "photo", "tableaux" -> "tableau", "pdfs" -> "pdf". Not "compress", nor "gps", nor a format ("opus"). */
const singular = (word: string) => (word.length > 3 && !FORMAT_IDS.has(word) ? word.replace(/([^s])s$|(eau)x$/, "$1$2") : word);

/** Little words, left out of every search ("jpg to png", "convert a pdf into word", "jpg en png"). */
const STOP = new Set([
  "to", "into", "in", "a", "an", "the", "my", "file", "online", "2",
  "en", "vers", "un", "une", "le", "la", "les", "l", "de", "des", "du", "d", "mon", "ma", "mes", "fichier", "ligne",
  "et", "and", "ou", "or", "avec", "with", "pour", "for", "sur", "on", "dans", "from", "of", "par", "by", "au", "aux", "trop", "too", "plus", "ce", "que", "is", "this", "some", "seul", "one",
].map(singular));

/** Verbs of a conversion: with one, the conversion pages come before the tools that only open the format. */
const CONVERT = ["convert", "converter", "conversion", "convertir", "convertisseur", "transformer", "changer", "change", "turn"];

/** Words that say little about which tool: left out when others remain, except inside a phrase ("images gratuites"). */
const VAGUE = new Set([...CONVERT, "mettre", "passer", "faire", "ouvrir", "open", "make", "get", "do", "add", "ajouter", "create", "creer", "how", "comment", "free", "gratuit", "gratuite", "gratuitement", "telecharger", "download"]);

/** Every way of typing a format: its id, its extensions, its label words ("word" for docx). */
const FORMAT_WORDS = new Map<string, string[]>();
for (const f of FORMATS) {
  const words = new Set([f.id, ...f.extensions, ...f.label.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && w !== "text" && w !== "format")]);
  if (f.id === "docx" || f.id === "doc") words.add("word");
  if (f.id === "xlsx" || f.id === "xls") words.add("excel");
  if (f.id === "pptx" || f.id === "ppt") words.add("powerpoint");
  if (f.id === "txt") words.add("text").add("texte");
  if (f.id === "jpg") words.add("jpeg");
  if (f.id === "mp4") words.add("mpeg4");
  if (f.id === "html") words.add("web page");
  if (f.id === "agif") words.add("gif");
  FORMAT_WORDS.set(f.id, [...words]);
}
const FORMAT_NAMES = new Set([...FORMAT_WORDS.values()].flat());


const split = (text: string) =>
  text
    .toLowerCase()
    .replace(/œ/g, "oe")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/->|=>|→/g, " ")
    .split(/[^a-z0-9.]+/)
    .map((t) => singular(t.replace(/^\.+/, "")))
    .filter(Boolean);

/** The words of a text that a search compares: no accents, no plurals, no little words. */
export const tokens = (text: string): string[] => split(text).filter((w) => !STOP.has(w));

/** The extensions of the files a tool opens. */
const extensions = (tool: Tool) => (tool.accepts === "*" ? [] : tool.accepts.flatMap((kind) => FORMATS.find((f) => f.id === kind)?.extensions ?? [kind]));

/** The words of each tool: those of its name, its other words, those inside phrases with its files, and its description, shown with it. */
const INDEX = TOOLS.map((tool) => {
  const [name, ...others] = [tool.name, ...tool.keywords].map(tokens);
  const phrases = others.filter((p) => p.length > 1);
  return { tool, phrases: name.length > 1 ? [name, ...phrases] : phrases, words: [name, others.filter((p) => p.length === 1).flat(), [...phrases.flat(), ...extensions(tool)]], description: tokens(tool.description) };
});

const PAIR_INDEX = [...PAIRS, ...OTHERS].map((pair) => ({
  paged: !pair.path.includes("?"),
  pair,
  input: FORMAT_WORDS.get(pair.input)!,
  output: FORMAT_WORDS.get(pair.output)!,
  extra: PAIR_WORDS[`${pair.input}>${pair.output}`] ?? [],
}));

const KNOWN = [...new Set([...STOP, ...VAGUE, ...INDEX.flatMap((t) => [...t.words.flat(), ...t.description]), ...PAIR_INDEX.flatMap((p) => [...p.input, ...p.output, ...p.extra])])];

/** Typing mistakes (a letter wrong, extra, missing, or two swapped) between `typed` and `word`, and between `typed` and the best beginning of `word`. */
function mistakes(typed: string, word: string): { whole: number; start: number } {
  const d = Array.from({ length: typed.length + 1 }, (_, i) => [i, ...Array<number>(word.length).fill(0)]);
  for (let j = 1; j <= word.length; j++) d[0][j] = j;
  for (let i = 1; i <= typed.length; i++) {
    for (let j = 1; j <= word.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (typed[i - 1] === word[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && typed[i - 1] === word[j - 2] && typed[i - 2] === word[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return { whole: d[typed.length][word.length], start: Math.min(...d[typed.length]) };
}

/**
 * A word that nothing here knows as it is typed, replaced by the closest one: a single
 * mistake from 5 letters ("compreser", "imge"), or two from 9 ("acessibilitee"). Shorter
 * words have too many neighbours: only the name of a format ("jgp", "wrod") is looked for.
 */
function corrected(typed: string): string {
  const n = typed.length;
  if (n < 3 || KNOWN.some((w) => w.startsWith(typed))) return typed;
  let best = typed;
  let least = Infinity;
  for (const word of KNOWN) {
    const sameStart = typed[0] === word[0];
    if (n < 5 && !(n === 3 ? FORMAT_IDS : FORMAT_NAMES).has(word) && !(n === 4 && word.length === 5 && sameStart)) continue;
    const { whole, start } = mistakes(typed, word);
    const cost = whole === 1 ? 1 : n > 6 && start === 1 ? 2 : n > 8 && whole === 2 && sameStart ? 3 : Infinity;
    if (cost < least) [best, least] = [word, cost];
  }
  return best;
}

/** 1 for a word of the list, less when it is only the beginning of one ("compr"), 0 when it is not there. */
const inList = (typed: string, words: string[]) => (words.includes(typed) ? 1 : words.some((w) => w.startsWith(typed)) ? 0.1 : 0);

/** Does `typed` contain the words of `phrase`, side by side and in that order? "pdf en word" is not "word en pdf". */
const inOrder = (typed: string[], phrase: string[]) => typed.some((_, i) => phrase.every((w, j) => typed[i + j] === w));

/**
 * Tools, then conversion pages, best matches first. At most `limit` results. When no tool
 * has all the words, those that have the most telling ones are shown.
 */
export function search(text: string, limit = 8): SearchResult[] {
  const all = split(text).map(corrected).filter((w) => !STOP.has(w));
  const telling = all.filter((w) => !VAGUE.has(w));
  const query = telling.length ? telling : all;
  if (!query.length) return [];
  const converting = all.some((w) => CONVERT.includes(w));
  const results: { score: number; result: SearchResult }[] = [];

  // How well each word fits each tool: 0 not at all, up to 3 for a word of its name.
  const fits = INDEX.map(({ words, description }) => query.map((w) => Math.min(3, Math.max(...words.map((list, i) => (3 - i) * inList(w, list))) + inList(w, description) / 2)));
  const addTool = (i: number, score: number) => {
    const { tool } = INDEX[i];
    results.push({ score: score - fits[i].reduce((a, b) => a + b, 0) / 100, result: { title: tool.name, path: tool.path, detail: tool.description } });
  };
  INDEX.forEach(({ phrases, words }, i) => {
    if (fits[i].includes(0)) return;
    const typed = phrases.filter((p) => inOrder(all, p));
    if (typed.some((p) => query.every((w) => p.includes(w)))) addTool(i, -2); // "pdf en word"
    else if (typed.length) addTool(i, -0.9);
    else if (converting && all.some((w) => CONVERT.includes(w) && words[0].includes(w))) addTool(i, -0.75); // "convertir mp4": "Convertir des fichiers"
    else addTool(i, fits[i].some((f) => f >= 0.5) ? 0 : 0.75); // "ico" is not "icon"
  });

  for (const { pair, paged, input, output, extra } of PAIR_INDEX) {
    const is = (i: number, words: string[]) => inList(query[i], words) > 0;
    let score: number | null = null;
    // A HEIC is first of all something to convert: few programs open it.
    // Formats are read in order: the words of the input, then those of the output.
    const second = query.findIndex((_, i) => !is(i, input));
    if (query.length === 1) score = !paged ? null : is(0, extra) ? (converting ? -0.6 : 0.5) : is(0, input) ? (pair.input === "heic" && pair.output === "jpg" ? -0.6 : converting || pair.input === "heic" ? -0.5 : 1) : is(0, output) ? (converting ? 0.5 : 2) : null;
    else if (second > 0 && query.every((_, i) => i < second || is(i, output))) score = -1; // "png to jpg" names a conversion exactly: before the tools
    if (score === null && extra.length && query.every((_, i) => is(i, [...extra, ...input, ...output]))) score = -0.5;
    if (score !== null) results.push({ score, result: { title: t("Convert {pair}", { pair: pairLabel(pair.input, pair.output) }), path: href(pair.path), detail: "" } });
  }

  if (!results.length) {
    // A word many tools share ("photo") says less than one few have ("fond"). One nobody
    // knows (a composer's name) is left out.
    const weight = query.map((_, q) => fits.filter((f) => f[q]).length).map((n) => (n ? 1 / n : 0));
    const total = weight.reduce((a, b) => a + b, 0);
    fits.forEach((f, i) => {
      const share = weight.reduce((a, w, q) => a + (f[q] ? w : 0), 0) / total;
      if (share >= 0.3) addTool(i, -share);
    });
  }
  return results
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((r) => r.result);
}

/** "JPG to PNG", "JPG en PNG". */
export const pairLabel = (input: string, output: string) => pairTitle(input, output, LANG);
