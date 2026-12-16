// Clean a text (/tools/text/clean/): hidden and unusual characters, found, shown and
// removed in the browser. The lists below are written by hand from the Unicode Standard
// and checked against Unicode's own data and other open-source lists by
// scripts/check-clean-text.mjs (see docs/clean-text-coverage.md).
//
// The rule of the tool: what a reader cannot see goes, unless a language or an emoji
// needs it (a joiner inside a Hindi word or a family emoji, the right-to-left marks of
// Arabic text, the variation selector of an emoji, the tags of the flag of Scotland).
import { t } from "../i18n";

export interface Options {
  /** Invisible characters, control codes, stray joiners, selectors and tags. */
  invisible: boolean;
  /** Special spaces become plain spaces; odd line breaks become plain ones. */
  spaces: boolean;
  /** Keep the no-break spaces (French typography puts them before : ; ! ? and inside « »). */
  keepNoBreak: boolean;
  /** Curly quotes, long dashes and the ellipsis character become their plain versions. */
  typography: boolean;
  /** Styled letters (𝐛𝐨𝐥𝐝, ｗｉｄｅ, ﬁ), look-alike letters of another alphabet inside a word, piled-up accents. */
  plain: boolean;
  /** Markdown marks (**bold**, # titles, [links](...)) of text copied from a chatbot. */
  markdown: boolean;
  /** Spaces at line ends, double spaces, more than one blank line. */
  tidy: boolean;
  /** Lines broken inside a paragraph (text copied from a PDF) joined up again. */
  joinLines: boolean;
}

export const DEFAULTS: Options = {
  invisible: true,
  spaces: true,
  keepNoBreak: false,
  typography: false,
  plain: true,
  markdown: false,
  tidy: true,
  joinLines: false,
};

export type Kind = "invisible" | "control" | "space" | "line" | "bidi" | "joiner" | "selector" | "tag" | "typography" | "plain" | "lookalike" | "marks" | "damaged" | "private";

/** One kind of character found: what it is, how many, and what was done with it. */
export interface Finding {
  key: string;
  kind: Kind;
  /** "U+200B" (or a range for a family such as the styled letters). */
  code: string;
  name: string;
  count: number;
  removed: number;
  replaced: number;
  kept: number;
  /** Why some were kept. */
  why?: string;
}

/** Where a character was found in the original text, for the marked-up view. */
export interface Mark {
  start: number;
  end: number;
  key: string;
  /** Short label shown in place of an invisible character ("ZWSP"). */
  label: string;
  action: "removed" | "replaced" | "kept";
}

export interface Result {
  text: string;
  findings: Finding[];
  marks: Mark[];
  /** Text that was hidden in the characters removed (tag characters, variation selectors), as it reads. */
  hiddenTexts: string[];
  /** Changes made by the whole-text passes (Markdown, tidy, joined lines). */
  passes: { key: string; name: string; count: number }[];
}

// ------------------------------------------------------------------ the lists

interface Entry {
  name: string;
  label: string;
  kind: Kind;
}

const E = (kind: Kind, label: string, name: string): Entry => ({ kind, label, name });

/**
 * Characters that show nothing (or almost nothing). Each one is removed, except where
 * a rule in `keep()` says its language or emoji needs it.
 */
const SINGLE = new Map<number, Entry>([
  [0x00ad, E("invisible", "SHY", "Soft hyphen")],
  [0x034f, E("invisible", "CGJ", "Combining grapheme joiner")],
  [0x061c, E("bidi", "ALM", "Arabic letter mark")],
  [0x115f, E("invisible", "HCF", "Hangul choseong filler")],
  [0x1160, E("invisible", "HJF", "Hangul jungseong filler")],
  [0x17b4, E("invisible", "KIV", "Khmer inherent vowel")],
  [0x17b5, E("invisible", "KIV", "Khmer inherent vowel")],
  [0x180b, E("selector", "FVS1", "Mongolian free variation selector")],
  [0x180c, E("selector", "FVS2", "Mongolian free variation selector")],
  [0x180d, E("selector", "FVS3", "Mongolian free variation selector")],
  [0x180e, E("invisible", "MVS", "Mongolian vowel separator")],
  [0x180f, E("selector", "FVS4", "Mongolian free variation selector")],
  [0x200b, E("invisible", "ZWSP", "Zero-width space")],
  [0x200c, E("joiner", "ZWNJ", "Zero-width non-joiner")],
  [0x200d, E("joiner", "ZWJ", "Zero-width joiner")],
  [0x200e, E("bidi", "LRM", "Left-to-right mark")],
  [0x200f, E("bidi", "RLM", "Right-to-left mark")],
  [0x202a, E("bidi", "LRE", "Left-to-right embedding")],
  [0x202b, E("bidi", "RLE", "Right-to-left embedding")],
  [0x202c, E("bidi", "PDF", "Pop directional formatting")],
  [0x202d, E("bidi", "LRO", "Left-to-right override")],
  [0x202e, E("bidi", "RLO", "Right-to-left override")],
  [0x2060, E("invisible", "WJ", "Word joiner")],
  [0x2061, E("invisible", "FA", "Invisible function application")],
  [0x2062, E("invisible", "IT", "Invisible times")],
  [0x2063, E("invisible", "IS", "Invisible separator")],
  [0x2064, E("invisible", "IP", "Invisible plus")],
  [0x2066, E("bidi", "LRI", "Left-to-right isolate")],
  [0x2067, E("bidi", "RLI", "Right-to-left isolate")],
  [0x2068, E("bidi", "FSI", "First strong isolate")],
  [0x2069, E("bidi", "PDI", "Pop directional isolate")],
  [0x3164, E("invisible", "HF", "Hangul filler")],
  [0xfeff, E("invisible", "BOM", "Zero-width no-break space (byte order mark)")],
  [0xffa0, E("invisible", "HF", "Halfwidth Hangul filler")],
  [0xfffc, E("invisible", "OBJ", "Object replacement character (a picture left behind)")],
  [0x133fc, E("invisible", "BLANK", "Blank Egyptian hieroglyph")],
  [0x1d159, E("invisible", "NULL", "Musical null notehead (shows nothing)")],
  [0xe0001, E("tag", "TAG", "Language tag")],
  [0xe007f, E("tag", "TAG", "Cancel tag")],
]);

/** Ranges of the same kind, in order. */
const RANGES: [number, number, Entry][] = [
  [0x2065, 0x2065, E("invisible", "?", "Unassigned invisible character")],
  [0x206a, 0x206f, E("invisible", "FMT", "Deprecated format character")],
  [0xfe00, 0xfe0f, E("selector", "VS", "Variation selector")],
  [0xfff0, 0xfff8, E("invisible", "?", "Unassigned invisible character")],
  [0xfff9, 0xfffb, E("invisible", "ANN", "Interlinear annotation character")],
  [0x13430, 0x1345f, E("invisible", "FMT", "Egyptian hieroglyph format control")],
  [0x1bca0, 0x1bca3, E("invisible", "FMT", "Shorthand format control")],
  [0x1d173, 0x1d17a, E("invisible", "FMT", "Musical symbol format control")],
  [0xe0000, 0xe0000, E("tag", "?", "Unassigned invisible character")],
  [0xe0002, 0xe001f, E("tag", "?", "Unassigned invisible character")],
  [0xe0020, 0xe007e, E("tag", "TAG", "Tag character (hidden text)")],
  [0xe0080, 0xe00ff, E("tag", "?", "Unassigned invisible character")],
  [0xe0100, 0xe01ef, E("selector", "VS", "Variation selector")],
  [0xe01f0, 0xe0fff, E("invisible", "?", "Unassigned invisible character")],
];

/** Spaces that look like a space but are another character. */
const SPACES = new Map<number, Entry>([
  [0x00a0, E("space", "NBSP", "No-break space")],
  [0x1680, E("space", "OSM", "Ogham space mark")],
  [0x2000, E("space", "NQSP", "En quad")],
  [0x2001, E("space", "MQSP", "Em quad")],
  [0x2002, E("space", "ENSP", "En space")],
  [0x2003, E("space", "EMSP", "Em space")],
  [0x2004, E("space", "3/MSP", "Three-per-em space")],
  [0x2005, E("space", "4/MSP", "Four-per-em space")],
  [0x2006, E("space", "6/MSP", "Six-per-em space")],
  [0x2007, E("space", "FSP", "Figure space")],
  [0x2008, E("space", "PSP", "Punctuation space")],
  [0x2009, E("space", "THSP", "Thin space")],
  [0x200a, E("space", "HSP", "Hair space")],
  [0x202f, E("space", "NNBSP", "Narrow no-break space")],
  [0x205f, E("space", "MMSP", "Medium mathematical space")],
  [0x3000, E("space", "IDSP", "Ideographic space")],
  [0x2800, E("space", "BLANK", "Braille blank (looks like a space)")],
]);

/** Line breaks other than a plain one. */
const LINES = new Map<number, [Entry, string]>([
  [0x000b, [E("line", "VT", "Vertical tab"), "\n"]],
  [0x000c, [E("line", "FF", "Form feed (page break)"), "\n"]],
  [0x0085, [E("line", "NEL", "Next line"), "\n"]],
  [0x2028, [E("line", "LSEP", "Line separator"), "\n"]],
  [0x2029, [E("line", "PSEP", "Paragraph separator"), "\n\n"]],
]);

/** Typographic punctuation and its plain version. */
const TYPOGRAPHY = new Map<number, [Entry, string]>([
  [0x2018, [E("typography", "‘", "Curly single quote"), "'"]],
  [0x2019, [E("typography", "’", "Curly apostrophe"), "'"]],
  [0x201a, [E("typography", "‚", "Low single quote"), "'"]],
  [0x201b, [E("typography", "‛", "Reversed single quote"), "'"]],
  [0x2032, [E("typography", "′", "Prime"), "'"]],
  [0x2035, [E("typography", "‵", "Reversed prime"), "'"]],
  [0x00b4, [E("typography", "´", "Acute accent used as an apostrophe"), "'"]],
  [0x201c, [E("typography", "“", "Curly double quote"), '"']],
  [0x201d, [E("typography", "”", "Curly double quote"), '"']],
  [0x201e, [E("typography", "„", "Low double quote"), '"']],
  [0x201f, [E("typography", "‟", "Reversed double quote"), '"']],
  [0x2033, [E("typography", "″", "Double prime"), '"']],
  [0x2036, [E("typography", "‶", "Reversed double prime"), '"']],
  [0x2e42, [E("typography", "⹂", "Low reversed double quote"), '"']],
  [0x2010, [E("typography", "‐", "Hyphen"), "-"]],
  [0x2011, [E("typography", "‑", "No-break hyphen"), "-"]],
  [0x2012, [E("typography", "‒", "Figure dash"), "-"]],
  [0x2013, [E("typography", "–", "En dash"), "-"]],
  [0x2014, [E("typography", "—", "Em dash"), "-"]],
  [0x2015, [E("typography", "―", "Horizontal bar"), "-"]],
  [0x2e3a, [E("typography", "⸺", "Two-em dash"), "-"]],
  [0x2e3b, [E("typography", "⸻", "Three-em dash"), "-"]],
  [0x2212, [E("typography", "−", "Minus sign"), "-"]],
  [0xfe58, [E("typography", "﹘", "Small em dash"), "-"]],
  [0xfe63, [E("typography", "﹣", "Small hyphen-minus"), "-"]],
  [0x2026, [E("typography", "…", "Ellipsis"), "..."]],
  [0x2024, [E("typography", "․", "One dot leader"), "."]],
  [0x2025, [E("typography", "‥", "Two dot leader"), ".."]],
]);
/** Long dashes written without spaces ("word—word") get spaces: "word - word". */
const LONG_DASHES = new Set([0x2014, 0x2015, 0x2e3a, 0x2e3b, 0xfe58]);

/**
 * Letters of other alphabets that look like Latin ones, used inside Latin words to fool
 * filters and searches ("pаypal" with a Cyrillic а). Only replaced in a word that has
 * Latin letters and no other letter of that alphabet: Russian or Greek text stays.
 */
const LOOKALIKES: Record<string, string> = {
  // Cyrillic
  "а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "у": "y", "х": "x", "ѕ": "s", "і": "i", "ј": "j",
  "ԁ": "d", "ԛ": "q", "ԝ": "w", "һ": "h", "ӏ": "l", "ь": "b", "ѵ": "v", "ү": "y", "ꙇ": "i",
  "А": "A", "В": "B", "Е": "E", "К": "K", "М": "M", "Н": "H", "О": "O", "Р": "P", "С": "C", "Т": "T",
  "Х": "X", "У": "Y", "Ѕ": "S", "І": "I", "Ј": "J", "Ү": "Y", "Ԛ": "Q", "Ԝ": "W", "Ӏ": "I", "Ꙇ": "I",
  "Ԁ": "D",
  // Greek
  "ο": "o", "α": "a", "ν": "v", "ι": "i", "κ": "k", "ρ": "p", "υ": "u", "χ": "x", "ϲ": "c", "ϳ": "j",
  "Α": "A", "Β": "B", "Ε": "E", "Ζ": "Z", "Η": "H", "Ι": "I", "Κ": "K", "Μ": "M", "Ν": "N", "Ο": "O",
  "Ρ": "P", "Τ": "T", "Υ": "Y", "Χ": "X", "Ϲ": "C", "Ϳ": "J",
  // Armenian
  "օ": "o", "ս": "u", "հ": "h", "ո": "n", "ց": "g", "զ": "q", "Ս": "U", "Օ": "O", "Տ": "S",
  // Cherokee
  "Ꭺ": "A", "Ᏼ": "B", "Ꮯ": "C", "Ꭰ": "D", "Ꭼ": "E", "Ꮐ": "G", "Ꮋ": "H", "Ꭵ": "i", "Ꭻ": "J", "Ꮶ": "K",
  "Ꮮ": "L", "Ꮇ": "M", "Ꮲ": "P", "Ꮪ": "S", "Ꮤ": "W", "Ꮩ": "V", "Ꮓ": "Z", "Ꮃ": "W",
  // Added after the check against Unicode's confusables (scripts/check-clean-text.mjs).
  // Canadian
  "\u{142F}": "V", "\u{144C}": "U", "\u{146D}": "P", "\u{146F}": "d", "\u{1472}": "b", "\u{148D}": "J",
  "\u{14AA}": "L", "\u{1541}": "x", "\u{157C}": "H", "\u{157D}": "x", "\u{1587}": "R", "\u{15AF}": "b",
  "\u{15B4}": "F", "\u{15C5}": "A", "\u{15DE}": "D", "\u{15EA}": "D", "\u{15F0}": "M", "\u{15F7}": "B",
  // Lisu
  "\u{A4D0}": "B", "\u{A4D1}": "P", "\u{A4D2}": "d", "\u{A4D3}": "D", "\u{A4D4}": "T", "\u{A4D6}": "G",
  "\u{A4D7}": "K", "\u{A4D9}": "J", "\u{A4DA}": "C", "\u{A4DC}": "Z", "\u{A4DD}": "F", "\u{A4DF}": "M",
  "\u{A4E0}": "N", "\u{A4E1}": "L", "\u{A4E2}": "S", "\u{A4E3}": "R", "\u{A4E6}": "V", "\u{A4E7}": "H",
  "\u{A4EA}": "W", "\u{A4EB}": "X", "\u{A4EC}": "Y", "\u{A4EE}": "A", "\u{A4F0}": "E", "\u{A4F2}": "l",
  "\u{A4F3}": "O", "\u{A4F4}": "U",
  // Miao
  "\u{16F08}": "V", "\u{16F0A}": "T", "\u{16F16}": "L", "\u{16F28}": "l", "\u{16F35}": "R", "\u{16F3A}": "S",
  "\u{16F40}": "A", "\u{16F42}": "U", "\u{16F43}": "Y",
  // Carian
  "\u{102A0}": "A", "\u{102A1}": "B", "\u{102A2}": "C", "\u{102A5}": "F", "\u{102AB}": "O", "\u{102B0}": "M",
  "\u{102B1}": "T", "\u{102B2}": "Y", "\u{102B4}": "X", "\u{102CF}": "H",
  // Cyrillic
  "\u{42C}": "b", "\u{433}": "r", "\u{461}": "w", "\u{474}": "V", "\u{4BD}": "e", "\u{50C}": "G",
  // Cherokee
  "\u{13A1}": "R", "\u{13A2}": "T", "\u{13A9}": "Y", "\u{13BD}": "Y", "\u{13C2}": "h", "\u{13CF}": "b",
  "\u{13D2}": "R", "\u{13D5}": "S", "\u{13E7}": "d", "\u{13F3}": "G", "\u{AB75}": "i", "\u{AB81}": "r",
  "\u{AB83}": "w", "\u{AB93}": "z", "\u{ABA9}": "v", "\u{ABAA}": "s", "\u{ABAF}": "c",
  // Lycian
  "\u{10282}": "B", "\u{10286}": "E", "\u{10287}": "F", "\u{1028A}": "l", "\u{10290}": "X", "\u{10292}": "O",
  "\u{10295}": "P", "\u{10296}": "S", "\u{10297}": "T",
  // Old
  "\u{10301}": "B", "\u{10302}": "C", "\u{10309}": "l", "\u{10311}": "M", "\u{10315}": "T", "\u{10317}": "X",
  // Coptic
  "\u{2C85}": "r", "\u{2C8E}": "H", "\u{2C92}": "I", "\u{2C94}": "K", "\u{2C98}": "M", "\u{2C9A}": "N",
  "\u{2C9E}": "O", "\u{2C9F}": "o", "\u{2CA2}": "P", "\u{2CA3}": "p", "\u{2CA4}": "C", "\u{2CA5}": "c",
  "\u{2CA6}": "T", "\u{2CA8}": "Y", "\u{2CAC}": "X", "\u{2CD0}": "L",
  // Deseret
  "\u{10404}": "O", "\u{10415}": "C", "\u{1041B}": "L", "\u{10420}": "S", "\u{1042C}": "o", "\u{1043D}": "c",
  "\u{10448}": "s",
  // Elbasan
  "\u{10513}": "N", "\u{10516}": "O", "\u{10518}": "K", "\u{1051C}": "C", "\u{1051D}": "V", "\u{10525}": "F",
  "\u{10526}": "L", "\u{10527}": "X",
  // Tifinagh
  "\u{2D38}": "V", "\u{2D39}": "E", "\u{2D4F}": "l", "\u{2D54}": "O", "\u{2D55}": "Q", "\u{2D5D}": "X",
  // Warang
  "\u{118A0}": "V", "\u{118A2}": "F", "\u{118A3}": "L", "\u{118A4}": "Y", "\u{118A6}": "E", "\u{118A9}": "Z",
  "\u{118AE}": "E", "\u{118B2}": "L", "\u{118B5}": "O", "\u{118B8}": "U", "\u{118BC}": "T", "\u{118C0}": "v",
  "\u{118C1}": "s", "\u{118C2}": "F", "\u{118C3}": "i", "\u{118C4}": "z", "\u{118C8}": "o", "\u{118D7}": "o",
  "\u{118D8}": "u", "\u{118DC}": "y",
  // Armenian
  "\u{561}": "w", "\u{563}": "q", "\u{57C}": "n", "\u{584}": "f",
  // Greek
  "\u{37A}": "i", "\u{3B3}": "y", "\u{3C3}": "o", "\u{3D2}": "Y", "\u{3DC}": "F", "\u{3F1}": "p", "\u{3FA}": "M",
  "\u{1D26}": "r", "\u{1FBE}": "i",
  // Runic
  "\u{16B7}": "X", "\u{16C1}": "l", "\u{16D5}": "K", "\u{16D6}": "M",
  // Hebrew
  "\u{5D5}": "l", "\u{5D8}": "v", "\u{5DF}": "l", "\u{5E1}": "o",
  // Arabic
  "\u{627}": "l", "\u{647}": "o", "\u{6BE}": "o", "\u{6C1}": "o", "\u{6D5}": "o", "\u{FBA6}": "o", "\u{FBA7}": "o",
  "\u{FBA8}": "o", "\u{FBA9}": "o", "\u{FBAA}": "o", "\u{FBAB}": "o", "\u{FBAC}": "o", "\u{FBAD}": "o",
  "\u{FE8D}": "l", "\u{FE8E}": "l", "\u{FEE9}": "o", "\u{FEEA}": "o", "\u{FEEB}": "o", "\u{FEEC}": "o",
  "\u{1EE00}": "l", "\u{1EE24}": "o", "\u{1EE64}": "o", "\u{1EE80}": "l", "\u{1EE84}": "o",
  // Nko
  "\u{7CA}": "l",
  // Georgian
  "\u{10E7}": "y", "\u{10FF}": "o",
  // Malayalam
  "\u{D20}": "o",
  // Myanmar
  "\u{101D}": "o",
  // Osage
  "\u{104B4}": "R", "\u{104C2}": "O", "\u{104CE}": "U", "\u{104EA}": "o", "\u{104F6}": "u",
  // Ethiopic
  "\u{1200}": "U", "\u{12D0}": "O",
  // Oriya
  "\u{B20}": "O",
  // Ahom
  "\u{11706}": "v", "\u{1170A}": "w", "\u{1170E}": "w", "\u{1170F}": "w",
  // Bamum
  "\u{A6DF}": "V",
};

/** Small capitals of "fancy text" generators (ᴛᴇxᴛ), replaced only when a whole word is in them. */
const SMALL_CAPS: Record<string, string> = {
  "ᴀ": "a", "ʙ": "b", "ᴄ": "c", "ᴅ": "d", "ᴇ": "e", "ꜰ": "f", "ɢ": "g", "ʜ": "h", "ɪ": "i", "ᴊ": "j",
  "ᴋ": "k", "ʟ": "l", "ᴍ": "m", "ɴ": "n", "ᴏ": "o", "ᴘ": "p", "ǫ": "q", "ʀ": "r", "ꜱ": "s", "ᴛ": "t",
  "ᴜ": "u", "ᴠ": "v", "ᴡ": "w", "ʏ": "y", "ᴢ": "z",
};

/** Letterlike symbols that fill the holes of the mathematical alphabets (ℍ, ℓ, ℯ...), not ™ or ℃. */
const LETTERLIKE = new Set([
  0x2102, 0x210a, 0x210b, 0x210c, 0x210d, 0x210e, 0x210f, 0x2110, 0x2111, 0x2112, 0x2113, 0x2115, 0x2119, 0x211a,
  0x211b, 0x211c, 0x211d, 0x2124, 0x2128, 0x212c, 0x212d, 0x212f, 0x2130, 0x2131, 0x2133, 0x2134, 0x2139,
  0x213c, 0x213d, 0x213e, 0x213f, 0x2145, 0x2146, 0x2147, 0x2148, 0x2149,
]);

/** Combining marks that draw lines through or under letters (struck-through or underlined "fancy text"). */
const LINE_MARKS = new Set([0x0305, 0x0332, 0x0333, 0x0334, 0x0335, 0x0336, 0x0337, 0x0338, 0x033f, 0x20d2, 0x20e5, 0x20eb]);

// ------------------------------------------------------------------ what needs what

const RTL = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Samaritan}\p{Script=Mandaic}\p{Script=Adlam}\p{Script=Hanifi_Rohingya}\p{Script=Yezidi}\p{Script=Mende_Kikakui}]/u;
/** Scripts in which the zero-width joiner and non-joiner change how letters connect. */
const JOINING = /[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Nko}\p{Script=Mongolian}\p{Script=Mandaic}\p{Script=Manichaean}\p{Script=Psalter_Pahlavi}\p{Script=Hanifi_Rohingya}\p{Script=Adlam}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}\p{Script=Gujarati}\p{Script=Oriya}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Sinhala}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Tibetan}\p{Script=Thai}\p{Script=Lao}\p{Script=Javanese}\p{Script=Balinese}\p{Script=Tirhuta}\p{Script=Grantha}\p{Script=Brahmi}\p{Script=Kaithi}\p{Script=Sharada}\p{Script=Newa}\p{Script=Modi}\p{Script=Takri}\p{Script=Chakma}\p{Script=Tai_Tham}\p{Script=Inherited}]/u;
const EMOJI = /\p{Extended_Pictographic}/u;
const EMOJI_BASE = /\p{Emoji}/u;
const SKIN = (cp: number) => cp >= 0x1f3fb && cp <= 0x1f3ff;
const HAN = /\p{Script=Han}/u;
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Bopomofo}]/u;
const JAMO = (cp: number) => (cp >= 0x1100 && cp <= 0x11ff) || (cp >= 0xa960 && cp <= 0xa97f) || (cp >= 0xd7b0 && cp <= 0xd7ff);
const BRAILLE = (cp: number) => cp >= 0x2801 && cp <= 0x28ff;
const SELECTOR = (cp: number) => (cp >= 0xfe00 && cp <= 0xfe0f) || (cp >= 0xe0100 && cp <= 0xe01ef) || (cp >= 0x180b && cp <= 0x180f && cp !== 0x180e);
/** Bases with standardized variation sequences besides emoji and Han: math symbols, some scripts, the slashed zero. */
const VS_BASE = /[\p{Sm}\p{So}\p{Script=Myanmar}\p{Script=Phags_Pa}\p{Script=Manichaean}\p{Script=Egyptian_Hieroglyphs}\p{Script=Mongolian}0]/u;
/** A flag of a part of a country (England, Scotland, Wales): 🏴 then tag letters then the cancel tag. */
const FLAG_TAGS = /\u{1F3F4}[\u{E0030}-\u{E0039}\u{E0061}-\u{E007A}]{2,6}\u{E007F}/gu;

const ch = (cp: number | undefined) => (cp === undefined ? "" : String.fromCodePoint(cp));
const hex = (cp: number) => "U+" + cp.toString(16).toUpperCase().padStart(4, "0");

/** The entry of `cp` among the hidden characters, if it is one. */
export function hiddenEntry(cp: number): Entry | undefined {
  const single = SINGLE.get(cp);
  if (single) return single;
  for (const [from, to, entry] of RANGES) if (cp >= from && cp <= to) return entry;
  if ((cp >= 0xfdd0 && cp <= 0xfdef) || (cp & 0xfffe) === 0xfffe) return E("invisible", "NON", "Noncharacter");
  if ((cp <= 0x1f && cp !== 0x09 && cp !== 0x0a && cp !== 0x0d && !LINES.has(cp)) || (cp >= 0x7f && cp <= 0x9f && !LINES.has(cp))) {
    return E("control", "CTRL", "Control character");
  }
  return undefined;
}

/** Every name of a character this tool reports (each needs its French text in i18n/fr.mjs). */
export function entryNames(): string[] {
  const all = [...SINGLE.values(), ...RANGES.map((r) => r[2]), ...SPACES.values(), ...[...LINES.values()].map((l) => l[0]), ...[...TYPOGRAPHY.values()].map((l) => l[0])];
  return [...new Set([...all.map((e) => e.name), "Noncharacter", "Control character"])];
}

/** The Latin letter a look-alike of another alphabet stands for, for the coverage check. */
export const lookalikeOf = (letter: string): string | undefined => LOOKALIKES[letter];

/** Characters this tool knows, for the coverage check: what it does with each. */
export function knownAction(cp: number): string | undefined {
  if (hiddenEntry(cp)) return "hidden";
  if (SPACES.has(cp)) return "space";
  if (LINES.has(cp)) return "line";
  if (TYPOGRAPHY.has(cp)) return "typography";
  if (LETTERLIKE.has(cp) || LINE_MARKS.has(cp) || ch(cp) in SMALL_CAPS || ch(cp) in LOOKALIKES) return "plain";
  if (cp === 0xfffd || (cp >= 0xd800 && cp <= 0xdfff)) return "damaged";
  if (PREPENDED.has(cp)) return "visible";
  if ((cp >= 0xe000 && cp <= 0xf8ff) || cp >= 0xf0000) return "private";
  if (styledToPlain(cp) !== undefined) return "plain";
  return undefined;
}

/** Format characters that are visible signs (Arabic number signs, Kaithi): never touched. */
const PREPENDED = new Set([0x0600, 0x0601, 0x0602, 0x0603, 0x0604, 0x0605, 0x06dd, 0x070f, 0x0890, 0x0891, 0x08e2, 0x110bd, 0x110cd]);

/**
 * The plain letter of a styled one: the mathematical alphabets (𝐀 𝒜 𝔄 𝔸 𝖠 𝙰), full-width
 * forms (Ａ), ligatures (ﬁ), circled, parenthesized and squared letters (Ⓐ ⒜ 🄰).
 */
function styledToPlain(cp: number): string | undefined {
  const styled =
    (cp >= 0x1d400 && cp <= 0x1d7ff) || // mathematical alphanumeric symbols
    (cp >= 0xff01 && cp <= 0xff5e) || // full-width ASCII
    (cp >= 0xffe0 && cp <= 0xffe6) || // full-width ¢ £ ¬ ¯ ¦ ¥ ₩
    (cp >= 0xfb00 && cp <= 0xfb06) || // ﬀ ﬁ ﬂ ﬃ ﬄ ﬅ ﬆ
    (cp >= 0x249c && cp <= 0x24e9) || // ⒜ … Ⓐ … ⓩ
    (cp >= 0x1f110 && cp <= 0x1f12a) || // 🄐 parenthesized capitals
    (cp >= 0x1f130 && cp <= 0x1f149) || // 🄰 squared capitals
    LETTERLIKE.has(cp);
  if (!styled) return undefined;
  const plain = ch(cp).normalize("NFKC");
  if (plain === ch(cp)) return undefined;
  return plain.replace(/^\((.)\)$/, "$1");
}

/** Negative circled and squared capitals (🅐 🅰): plain letters unless they are emoji (🅰️ 🅱️ 🅾️ 🅿️). */
function negativeLetter(cp: number): string | undefined {
  if (cp >= 0x1f150 && cp <= 0x1f169) return String.fromCharCode(0x41 + cp - 0x1f150);
  if (cp >= 0x1f170 && cp <= 0x1f189) return String.fromCharCode(0x41 + cp - 0x1f170);
  return undefined;
}

// ------------------------------------------------------------------ cleaning

interface Ctx {
  cps: number[];
  starts: number[];
  rtl: boolean;
  braille: boolean;
  cjk: boolean;
  flagTags: Set<number>;
}

/** Why a hidden character stays, or undefined when it goes. */
function keep(entry: Entry, i: number, c: Ctx): string | undefined {
  const cp = c.cps[i];
  const prev = c.cps[i - 1];
  const next = c.cps[i + 1];
  if (entry.kind === "bidi") return c.rtl ? t("The text has right-to-left writing.") : undefined;
  if (entry.kind === "joiner") {
    // Before the joiner: skip the emoji's own selector and skin tone.
    let j = i - 1;
    while (j >= 0 && (SELECTOR(c.cps[j]) || SKIN(c.cps[j]))) j--;
    if (cp === 0x200d && j >= 0 && EMOJI.test(ch(c.cps[j])) && next !== undefined && EMOJI.test(ch(next))) return t("Part of an emoji.");
    if (prev !== undefined && next !== undefined && JOINING.test(ch(prev)) && JOINING.test(ch(next))) return t("Its alphabet uses it.");
    return undefined;
  }
  if (entry.kind === "selector") {
    if (prev === undefined || SELECTOR(prev)) return undefined; // a second selector hides data
    if (cp === 0xfe0e || cp === 0xfe0f) return EMOJI_BASE.test(ch(prev)) ? t("Part of an emoji.") : undefined;
    if (cp >= 0xe0100) return HAN.test(ch(prev)) ? t("Chooses a form of a Chinese character.") : undefined;
    if (cp >= 0x180b && cp <= 0x180f) return /\p{Script=Mongolian}/u.test(ch(prev)) ? t("Its alphabet uses it.") : undefined;
    return HAN.test(ch(prev)) || VS_BASE.test(ch(prev)) ? t("Chooses a form of the character before it.") : undefined;
  }
  if (entry.kind === "tag") return c.flagTags.has(i) ? t("Part of a flag emoji.") : undefined;
  if (cp === 0x180e) return prev !== undefined && /\p{Script=Mongolian}/u.test(ch(prev)) ? t("Its alphabet uses it.") : undefined;
  if (cp === 0x115f || cp === 0x1160) return (prev !== undefined && JAMO(prev)) || (next !== undefined && JAMO(next)) ? t("Its alphabet uses it.") : undefined;
  if ((cp >= 0x13430 && cp <= 0x1345f) || cp === 0x133fc) return /\p{Script=Egyptian_Hieroglyphs}/u.test(ch(prev)) ? t("Its alphabet uses it.") : undefined;
  if (cp >= 0x1bca0 && cp <= 0x1bca3) return /\p{Script=Duployan}/u.test(ch(prev)) ? t("Its alphabet uses it.") : undefined;
  return undefined;
}

class Report {
  findings = new Map<string, Finding>();
  marks: Mark[] = [];
  add(key: string, kind: Kind, code: string, name: string, action: Mark["action"], why?: string): void {
    let f = this.findings.get(key);
    if (!f) this.findings.set(key, (f = { key, kind, code, name, count: 0, removed: 0, replaced: 0, kept: 0 }));
    f.count++;
    f[action]++;
    if (action === "kept" && why) f.why = why;
  }
  mark(start: number, end: number, key: string, label: string, action: Mark["action"]): void {
    this.marks.push({ start, end, key, label, action });
  }
}

/** Cleans `text` with `options`: the clean text, what was found, and where. */
export function clean(input: string, options: Options = DEFAULTS): Result {
  const text = input.replace(/\r\n?/g, "\n");
  const cps: number[] = [];
  const starts: number[] = [];
  // Indices in `input` (not `text`) for the marks: \r\n counts as two.
  for (let at = 0, k = 0; k < input.length; ) {
    const cp = input.codePointAt(k)!;
    const size = cp > 0xffff ? 2 : 1;
    if (cp === 0x0d && input.charCodeAt(k + 1) === 0x0a) {
      k += 1;
      continue;
    }
    cps.push(cp === 0x0d ? 0x0a : cp);
    starts.push(k);
    k += size;
    at += size;
  }
  starts.push(input.length);
  const flagTags = new Set<number>();
  const joined = cps.map((cp) => String.fromCodePoint(cp)).join("");
  for (const m of joined.matchAll(FLAG_TAGS)) {
    const first = [...joined.slice(0, m.index)].length;
    const n = [...m[0]].length;
    for (let k = first + 1; k < first + n; k++) flagTags.add(k);
  }
  const ctx: Ctx = { cps, starts, rtl: RTL.test(text), braille: [...text].some((s) => BRAILLE(s.codePointAt(0)!)), cjk: CJK.test(text), flagTags };
  const report = new Report();
  const out: string[] = [];
  // Text hidden in tag characters (one per ASCII letter) or in variation selectors (one per byte).
  let tagText = "";
  const selectorBytes: number[] = [];

  for (let i = 0; i < cps.length; i++) {
    const cp = cps[i];
    const s = ch(cp);
    const start = starts[i];
    const end = starts[i + 1];

    const hidden = hiddenEntry(cp);
    if (hidden) {
      const range = !SINGLE.has(cp) ? RANGES.find(([from, to]) => cp >= from && cp <= to) : undefined;
      const key = hidden.kind === "control" ? "control" : range ? `range-${range[0].toString(16)}` : hidden.name === "Noncharacter" ? "nonchar" : hex(cp);
      const code = hidden.kind === "control" ? "U+0000–U+009F" : range && range[0] !== range[1] ? `${hex(range[0])}–${hex(range[1])}` : hex(cp);
      const why = keep(hidden, i, ctx);
      if (!why && options.invisible) {
        if (cp >= 0xe0020 && cp <= 0xe007e) tagText += String.fromCharCode(cp - 0xe0000);
        else if (cp >= 0xfe00 && cp <= 0xfe0f) selectorBytes.push(cp - 0xfe00);
        else if (cp >= 0xe0100 && cp <= 0xe01ef) selectorBytes.push(cp - 0xe0100 + 16);
      }
      if (!options.invisible || why) {
        report.add(key, hidden.kind, code, t(hidden.name), "kept", why ?? t("Option off."));
        report.mark(start, end, key, hidden.label, "kept");
        out.push(s);
      } else {
        report.add(key, hidden.kind, code, t(hidden.name), "removed");
        report.mark(start, end, key, hidden.label, "removed");
      }
      continue;
    }

    const line = LINES.get(cp);
    if (line) {
      const [entry, plain] = line;
      if (options.spaces) {
        report.add(hex(cp), "line", hex(cp), t(entry.name), "replaced");
        report.mark(start, end, hex(cp), entry.label, "replaced");
        out.push(plain);
      } else {
        report.add(hex(cp), "line", hex(cp), t(entry.name), "kept", t("Option off."));
        report.mark(start, end, hex(cp), entry.label, "kept");
        out.push(s);
      }
      continue;
    }

    const space = SPACES.get(cp);
    if (space) {
      let why: string | undefined;
      if (!options.spaces) why = t("Option off.");
      else if (options.keepNoBreak && (cp === 0x00a0 || cp === 0x202f)) why = t("You chose to keep no-break spaces.");
      else if (cp === 0x3000 && ctx.cjk) why = t("The text has Chinese, Japanese or Korean writing.");
      else if (cp === 0x2800 && ctx.braille) why = t("The text is in braille.");
      report.add(hex(cp), "space", hex(cp), t(space.name), why ? "kept" : "replaced", why);
      report.mark(start, end, hex(cp), space.label, why ? "kept" : "replaced");
      out.push(why ? s : " ");
      continue;
    }

    if (cp >= 0xd800 && cp <= 0xdfff) {
      // Half of a character outside the basic range (an emoji cut in two): it can't be copied as it is.
      report.add("surrogate", "damaged", "U+D800–U+DFFF", t("Half of a broken character (an emoji or rare sign cut in two)"), "removed");
      report.mark(start, end, "surrogate", "½", "removed");
      continue;
    }
    if (cp === 0xfffd) {
      report.add("U+FFFD", "damaged", "U+FFFD", t("Replacement character (�): the text was damaged before it was copied"), "kept", t("What was there is lost."));
      report.mark(start, end, "U+FFFD", "�", "kept");
      out.push(s);
      continue;
    }
    if ((cp >= 0xe000 && cp <= 0xf8ff) || cp >= 0xf0000) {
      report.add("private", "private", "U+E000–U+F8FF", t("Private-use character (shows as a box, or an icon of one font)"), "kept", t("Only its font knows what it is."));
      report.mark(start, end, "private", "PUA", "kept");
      out.push(s);
      continue;
    }

    const typo = TYPOGRAPHY.get(cp);
    if (typo && options.typography) {
      const [entry, plain] = typo;
      let value = plain;
      if (LONG_DASHES.has(cp)) {
        const before = cps[i - 1];
        const after = cps[i + 1];
        const word = (c?: number) => c !== undefined && /[\p{L}\p{N}]/u.test(ch(c));
        if (word(before) && word(after)) value = " - ";
      }
      report.add(hex(cp), "typography", hex(cp), t(entry.name), "replaced");
      out.push(value);
      continue;
    }

    if (options.plain) {
      const plain = styledToPlain(cp) ?? (cps[i + 1] === 0xfe0f ? undefined : negativeLetter(cp));
      if (plain !== undefined) {
        const key = styledKey(cp);
        report.add(key, "plain", STYLED_NAMES[key][0], STYLED_NAMES[key][1](), "replaced");
        report.mark(start, end, key, s, "replaced");
        out.push(plain);
        continue;
      }
      if (LINE_MARKS.has(cp) && i > 0 && /[\p{L}\p{N}\s\p{P}]/u.test(ch(cps[i - 1]))) {
        report.add("line-marks", "plain", "U+0332…", t("Lines drawn through or under letters"), "removed");
        report.mark(start, end, "line-marks", "LINE", "removed");
        continue;
      }
    }
    out.push(s);
  }

  const hiddenTexts: string[] = [];
  if (tagText.trim()) hiddenTexts.push(tagText.trim());
  if (selectorBytes.length >= 2) {
    const decoded = new TextDecoder().decode(new Uint8Array(selectorBytes));
    if (/^[\p{L}\p{N}\p{P}\p{S}\p{Zs}\n]+$/u.test(decoded) && /\p{L}{2}/u.test(decoded)) hiddenTexts.push(decoded.trim());
  }

  let result = out.join("");
  const passes: Result["passes"] = [];
  if (options.plain) {
    result = plainWords(result, report);
    result = pileUps(result, report);
    const nfc = result.normalize("NFC");
    if (nfc !== result) passes.push({ key: "nfc", name: t("Accents typed as two characters, joined into one"), count: countDiff(result, nfc) });
    result = nfc;
  }
  if (options.markdown) result = pass(result, stripMarks, "markdown", t("Markdown marks removed"), passes);
  if (options.joinLines) result = pass(result, joinLines, "join", t("Lines joined inside paragraphs"), passes);
  if (options.tidy) result = pass(result, tidy, "tidy", t("Extra spaces and blank lines removed"), passes);

  const order: Kind[] = ["tag", "bidi", "invisible", "joiner", "selector", "control", "space", "line", "lookalike", "plain", "marks", "typography", "damaged", "private"];
  const findings = [...report.findings.values()].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || b.count - a.count);
  return { text: result, findings, marks: report.marks.sort((a, b) => a.start - b.start), passes, hiddenTexts };
}

const STYLED_NAMES: Record<string, [string, () => string]> = {
  math: ["U+1D400–U+1D7FF", () => t("Styled letters (𝐛𝐨𝐥𝐝, 𝘪𝘵𝘢𝘭𝘪𝘤, 𝓈𝒸𝓇𝒾𝓅𝓉, 𝕕𝕠𝕦𝕓𝕝𝕖)")],
  letterlike: ["U+2102–U+2149", () => t("Styled letters (ℍ, ℓ, ℯ)")],
  fullwidth: ["U+FF01–U+FFE6", () => t("Full-width characters (Ａ１！)")],
  ligature: ["U+FB00–U+FB06", () => t("Ligatures (ﬁ, ﬂ, ﬀ), often from a PDF")],
  enclosed: ["U+249C–U+1F189", () => t("Circled, bracketed or boxed letters (Ⓐ, ⒜, 🄰)")],
  smallcaps: ["U+1D00…", () => t("Small capital letters (ᴛᴇxᴛ)")],
  super: ["U+1D2C…", () => t("Tiny raised or lowered letters (ᵗᵉˣᵗ)")],
};

function styledKey(cp: number): string {
  if (cp >= 0x1d400 && cp <= 0x1d7ff) return "math";
  if (cp >= 0xff01 && cp <= 0xffe6) return "fullwidth";
  if (cp >= 0xfb00 && cp <= 0xfb06) return "ligature";
  if (LETTERLIKE.has(cp)) return "letterlike";
  return "enclosed";
}

const WORD = /[\p{L}\p{M}\p{Nd}]+/gu;
const LATIN = /\p{Script=Latin}/u;
const SUPER_SUB = /^[\p{Lm}ₐ-ₜᵢ-ᵪⁱⁿ]+$/u;

/** Words made of look-alike letters, small capitals or raised letters, as plain letters. */
function plainWords(text: string, report: Report): string {
  return text.replace(WORD, (word) => {
    const letters = [...word];
    // Look-alikes: a Latin word whose letters of other alphabets are all look-alikes.
    if (letters.some((l) => LATIN.test(l))) {
      const foreign = letters.filter((l) => /\p{L}/u.test(l) && !LATIN.test(l));
      if (foreign.length && foreign.every((l) => l in LOOKALIKES)) {
        for (let k = 0; k < foreign.length; k++) report.add("lookalike", "lookalike", "", t("Letters of other alphabets that look like Latin ones, inside Latin words"), "replaced");
        return letters.map((l) => (l in LOOKALIKES && !LATIN.test(l) ? LOOKALIKES[l] : l)).join("");
      }
    }
    if (letters.length >= 2 && letters.every((l) => l in SMALL_CAPS || l === "x")) {
      if (letters.some((l) => l !== "x")) {
        for (let k = 0; k < letters.length; k++) report.add("smallcaps", "plain", STYLED_NAMES.smallcaps[0], STYLED_NAMES.smallcaps[1](), "replaced");
        return letters.map((l) => SMALL_CAPS[l] ?? l).join("");
      }
    }
    if (letters.length >= 2 && SUPER_SUB.test(word)) {
      const plain = word.normalize("NFKC");
      if (plain !== word && /^[\p{L}]+$/u.test(plain)) {
        for (let k = 0; k < letters.length; k++) report.add("super", "plain", STYLED_NAMES.super[0], STYLED_NAMES.super[1](), "replaced");
        return plain;
      }
    }
    return word;
  });
}

/** More than two accents piled on one Latin, Greek or Cyrillic letter ("Zalgo" text): the extra ones go. */
function pileUps(text: string, report: Report): string {
  return text.replace(/([\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Common}])(\p{M}{3,})/gu, (_, base: string, marks: string) => {
    const list = [...marks];
    for (let k = 2; k < list.length; k++) report.add("pileup", "marks", "U+0300…", t("Accents piled up on one letter"), "removed");
    return base + list.slice(0, 2).join("");
  });
}

function pass(text: string, fn: (s: string) => string, key: string, name: string, passes: Result["passes"]): string {
  const next = fn(text);
  if (next !== text) passes.push({ key, name, count: countDiff(text, next) });
  return next;
}

/** Roughly how many characters changed: the length difference, at least one. */
function countDiff(a: string, b: string): number {
  return Math.max(1, Math.abs([...a].length - [...b].length));
}

/** Markdown marks off, words kept: titles, bold, italics, code, links, quotes, rules. */
export function stripMarks(md: string): string {
  return md
    .replace(/^[ \t]*(```|~~~).*$\n?/gm, "")
    .replace(/^[ \t]{0,3}#{1,6}[ \t]+(.*?)[ \t]*#*[ \t]*$/gm, "$1")
    .replace(/^[ \t]{0,3}([-*_])([ \t]*\1){2,}[ \t]*$\n?/gm, "")
    .replace(/^[ \t]{0,3}(=+|-+)[ \t]*$\n?/gm, "")
    .replace(/^[ \t]*>[ \t]?/gm, "")
    .replace(/^([ \t]*)[*+][ \t]+/gm, "$1- ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\((?:[^()\s]|\([^)]*\))+(?:\s+"[^"]*")?\)/g, "$1")
    .replace(/<(https?:\/\/[^>\s]+)>/g, "$1")
    .replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, "$2")
    .replace(/~~(?=\S)([\s\S]*?\S)~~/g, "$1")
    .replace(/(?<![\p{L}\p{N}*])\*(?=\S)([^*\n]*?\S)\*(?![\p{L}\p{N}*])/gu, "$1")
    .replace(/(?<![\p{L}\p{N}_])_(?=\S)([^_\n]*?\S)_(?![\p{L}\p{N}_])/gu, "$1")
    .replace(/`([^`\n]+)`/g, "$1");
}

/** Lines that end inside a sentence join the next one (hyphenated words join up too). */
export function joinLines(text: string): string {
  const LIST = /^[ \t]*([-*+•▪◦‣]|\d+[.)]|[a-z][.)])[ \t]/;
  const lines = text.split("\n");
  const out: string[] = [];
  for (const line of lines) {
    const last = out.length - 1;
    const prev = last >= 0 ? out[last] : undefined;
    if (prev !== undefined && prev.trim() && line.trim() && !LIST.test(line) && !/:\s*$/.test(prev)) {
      out[last] = /\p{L}-$/u.test(prev) && /^\p{Ll}/u.test(line.trimStart()) ? prev.slice(0, -1) + line.trimStart() : prev.replace(/\s+$/, "") + " " + line.trimStart();
    } else {
      out.push(line);
    }
  }
  return out.join("\n");
}

/** Spaces at line ends, runs of spaces inside a line, more than one blank line, blank start and end. */
export function tidy(text: string): string {
  return text
    .replace(/[ \t]+$/gm, "")
    .replace(/(?<=\S) {2,}(?=\S)/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^\s*\n/, "")
    .replace(/\s+$/, "");
}
