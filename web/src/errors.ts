// What the user reads when a file fails: short, in their language, and saying what to
// do. Engines fail with their own words ("Premature end of JPEG file", "moov atom not
// found"); those become one of a few plain messages, and the engine's words stay
// available as a tooltip for whoever wants the details.
import { t, translateMessage } from "./i18n";
import { FR } from "../i18n/fr.mjs";

/** A message already written for the reader, in the page's language: shown as it is. */
export class Told extends Error {}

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

const DAMAGED = /premature end|corrupt|damaged|no image|not a jpeg|improper|truncat|unexpected end|invalid data|moov atom|end of file|unknown format|no decode delegate|insufficient image data|bad (huffman|magic)|not recognized|unsupported (image|file)|could not (read|decode)|cannot be read|failed to (decode|read)/i;
const MEMORY = /out of memory|memory access out of bounds|allocation|array buffer allocation|cannot enlarge memory|RangeError/i;

/** Messages written for people already (ours): kept as they are. */
const isOurs = (text: string) => FR[text] !== undefined || Object.keys(FR).some((k) => k.endsWith("{details}") && text.startsWith(k.slice(0, -"{details}".length)));

/** { text: what to show, details: the engine's own words or "" }. */
export function friendlyError(err: unknown, file?: File): { text: string; details: string } {
  const raw = errorText(err).replace("[object Object]", "").trim();
  if (file && file.size === 0) return { text: t("This file is empty."), details: "" };
  if (err instanceof Told) return { text: raw, details: "" };
  if (raw && isOurs(raw)) return { text: translateMessage(raw), details: "" };
  if (MEMORY.test(raw)) return { text: t("Not enough memory for this file in the browser. Try a smaller file."), details: raw };
  if (!raw || DAMAGED.test(raw)) return { text: t("This file can't be read. It may be damaged."), details: raw };
  return { text: t("This file could not be processed."), details: raw };
}
