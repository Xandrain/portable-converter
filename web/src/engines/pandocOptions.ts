// Pandoc options for one conversion: the same choices as the desktop adapter
// (src/universal_converter/adapters/pandoc.py), written as a pandoc "defaults" object
// for pandoc.wasm instead of command-line arguments.
import { ConversionError } from "./types";
import { t } from "../i18n";

export const READERS: Record<string, string> = { md: "gfm", docx: "docx", odt: "odt", rtf: "rtf", html: "html" };

/** Writer and whether it needs --standalone. */
export const WRITERS: Record<string, [string, boolean]> = {
  html: ["html5", true],
  docx: ["docx", false],
  odt: ["odt", false],
  rtf: ["rtf", true],
  txt: ["plain", false],
  md: ["gfm", false],
};

export type PandocOptions = Record<string, unknown>;

export function pandocOptions(input: string, output: string, inFile: string, outFile: string, title: string): PandocOptions {
  const reader = READERS[input];
  const writer = WRITERS[output];
  if (!reader || !writer) throw new ConversionError(t("Pandoc cannot convert {input} to {output}.", { input: input.toUpperCase(), output: output.toUpperCase() }));
  const options: PandocOptions = { from: reader, to: writer[0], "input-files": [inFile], "output-file": outFile };
  if (writer[1]) options.standalone = true;
  if (output === "html") {
    // One self-contained file, as in the desktop app.
    options["embed-resources"] = true;
    options.metadata = { pagetitle: title };
  }
  if (output === "md" || output === "txt") options.wrap = "none";
  return options;
}
