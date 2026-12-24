// What the user reads when a file fails: short, in their language, and saying what to
// do. Engines fail with their own words ("Premature end of JPEG file", "moov atom not
// found"); those become one of a few plain messages, and the engine's words stay
// available as a tooltip for whoever wants the details.
import { t, timeText, translateMessage } from "./i18n";
import { FR } from "../i18n/fr.mjs";

/** A message already written for the reader, in the page's language: shown as it is. `cause`: the engine's own words. */
export class Told extends Error {}

/** A setting that cannot be used. No file is at fault: the message goes by the button, and `field` gets the focus. */
export class BadSetting extends Told {
  constructor(
    message: string,
    readonly field?: HTMLElement,
  ) {
    super(message);
  }
}

/** What is wrong with some files of a run on all of them (merging), by place in the list. */
export class FileErrors extends Told {
  constructor(readonly files: Map<number, string>) {
    super([...files.values()][0]);
  }
}

/** The text of anything thrown: Error, string, or an object with a message. */
export function errorText(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  if (err && typeof err === "object" && "message" in err && typeof err.message === "string") return err.message;
  return "";
}

/**
 * An engine, a model or a voice that was not downloaded, as told by fetch() and import() in
 * Chrome, Firefox and Safari, by Emscripten and by the model libraries. Some only give the
 * HTTP status, or fail on the web page that a server sent instead of the file.
 */
const DOWNLOAD =
  /failed to fetch|load failed|network ?error|(internet|network) connection|imported module|module script failed|import ffmpeg|request failed|with status code|status code is not|ok status|HTTP [45]\d\d|\b[45]\d\d : http|fetching of the wasm|expected magic word|match magic number|\\0asm|trying to load file|locate file|access to file|config\.publicPath/i;

/** What to throw for a worker that stops without a word: the browser could not download its script. */
export const NO_SCRIPT = "Failed to fetch the script of the worker";

export const isDownload = (err: unknown): boolean => !(err instanceof Told) && DOWNLOAD.test(errorText(err));

/** The same words for every engine: people do not know their names. */
function notDownloaded(raw: string): string {
  if (/(HTTP |code:? |Error:? \(?)429\b/.test(raw)) return t("Too many downloads in a short time. Wait a minute, then try again.");
  return globalThis.navigator?.onLine === false
    ? t("This tool is not on this device yet. Connect to the internet once: it then works offline.")
    : t("This tool could not be downloaded. Check your connection, then try again.");
}

/** `message` for a file that could not be read; what already has its own message keeps it. */
export const unreadable = (err: unknown, message: string): unknown => (err instanceof Told || isDownload(err) ? err : new Told(message, { cause: err }));

/** Said when a start or an end is after the end of the file. */
export const lengthText = (seconds: number): string => t("This file is {duration} long.", { duration: timeText(seconds) });

const DAMAGED =
  /premature ?end|corrupt|damaged|no image|not a jpeg|improper|truncat|unexpected ?(end|eof)|invalid data|moov atom|end of file|unknown format|unrecognizable|no ?decode ?delegate|insufficient ?image ?data|bad (huffman|magic)|not recognized|unsupported (image|file)|could not (read|decode|be decoded)|cannot (decode|be read)|failed to (decode|read)|attempting to read image|terminated with exit|couldn't unpack|not a zip/i;
const MEMORY = /out of memory|memory access out of bounds|allocation|array buffer allocation|cannot enlarge memory|RangeError/i;

/** Messages written for people already (ours): kept as they are. */
const isOurs = (text: string) => FR[text] !== undefined || Object.keys(FR).some((k) => k.endsWith("{details}") && text.startsWith(k.slice(0, -"{details}".length)));

/**
 * { text: what to show, details: the engine's own words or "" }. `otherwise`: what to say when
 * these words mean nothing to us.
 */
export function friendlyError(err: unknown, file?: File, otherwise = t("This file could not be processed.")): { text: string; details: string } {
  const raw = errorText(err).replace("[object Object]", "").trim();
  if (file && file.size === 0) return { text: t("This file is empty."), details: "" };
  if (err instanceof Told) return { text: raw, details: errorText(err.cause) };
  if (raw && isOurs(raw)) return { text: translateMessage(raw), details: "" };
  if (isDownload(raw)) return { text: notDownloaded(raw), details: raw };
  if (MEMORY.test(raw)) return { text: t("Not enough memory for this file in the browser. Try a smaller file."), details: raw };
  if (!raw || DAMAGED.test(raw)) return { text: t("This file can't be read. It may be damaged."), details: raw };
  return { text: otherwise, details: raw };
}
