// The settings that change the result of a conversion: the converter shows these and no
// other, and what it does not show keeps its default. The engines decide: magickPlan.ts,
// svg.ts, pdf.ts, media.ts and ffmpegArgs.ts (test/useful-settings.test.ts compares them).
import { getFormat } from "./formats";
import { defaultSettings, type ConversionSettings } from "./settings";

type Names = (keyof ConversionSettings)[];

const IMAGE: Record<string, Names> = {
  jpg: ["quality", "resolution"],
  pdf: ["quality", "resolution"],
  webp: ["quality", "resolution", "compression"],
  png: ["resolution", "compression"],
  tiff: ["resolution", "compression"],
  bmp: ["resolution"],
  gif: ["resolution"],
  ico: [], // the same sizes for all, up to 256 px
};
const PDF: Record<string, Names> = { png: ["pdfDpi"], tiff: ["pdfDpi"], jpg: ["pdfDpi", "quality"] };
const VIDEO: Names = ["quality", "resolution"];
const AUDIO: Record<string, Names> = { mp3: ["quality"], aac: ["quality"], ogg: ["quality"], flac: ["compression"], wav: [] };

/** Pictures that can say where, when and with what they were taken. */
const TELLING = ["jpg", "png", "webp", "tiff", "heic", "avif", "psd", "gif"];
const TOLD = ["jpg", "png", "webp", "tiff"];

/** `byBrowser`: the browser writes this video itself (engines/media.ts), and has no choice of effort. */
export function usefulSettings(input: string, output: string, byBrowser: boolean): Names {
  const [from, to] = [getFormat(input).family, getFormat(output).family];
  if (to === "video" || to === "audio") {
    // FFmpeg alone reads AVI and animated GIF. It has one way to write AVI and GIF.
    const effort = !byBrowser || input === "avi" || input === "gif";
    const names = to === "audio" ? AUDIO[output] : effort && !["avi", "agif"].includes(output) ? [...VIDEO, "compression" as const] : VIDEO;
    return [...names, "trimStart", "trimEnd"];
  }
  if (input === "pdf") return PDF[output] ?? [];
  if (from !== "image") return [];
  if (input === "svg" && output === "png") return ["resolution"]; // drawn at its size, with no effort to choose
  return [...IMAGE[output], ...(TELLING.includes(input) && TOLD.includes(output) ? ["keepMetadata" as const] : [])];
}

/** `chosen` for the settings in `names`, the defaults for the others. */
export function onlyUseful(chosen: ConversionSettings, names: Names): ConversionSettings {
  return { ...defaultSettings(), ...Object.fromEntries(names.map((name) => [name, chosen[name]])) };
}
