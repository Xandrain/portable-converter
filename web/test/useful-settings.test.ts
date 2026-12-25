// The converter shows the settings that change the result, and only those
// (src/usefulSettings.ts): checked here on what each engine does with every choice.
import { describe, expect, it } from "vitest";
import { fitEdge } from "../src/engines/media";
import { buildCommand } from "../src/engines/ffmpegArgs";
import { magickPlan } from "../src/engines/magickPlan";
import { ConversionMatrix, loadRules } from "../src/matrix";
import { defaultSettings, maxEdge, type ConversionSettings } from "../src/settings";
import { SETTINGS } from "../src/spec";
import { onlyUseful, usefulSettings } from "../src/usefulSettings";

const web = new ConversionMatrix(loadRules("web"));
const CONVERSIONS = web.supportedInputs().flatMap((input) => web.outputsFor(input).map((output) => [input, output] as const));

const ids = (setting: { options: { id: string | number }[] }) => setting.options.map((o) => o.id);
const CHOICES: Record<keyof ConversionSettings, unknown[]> = {
  quality: ids(SETTINGS.quality),
  resolution: ids(SETTINGS.resolution),
  compression: ids(SETTINGS.compression),
  pdfDpi: ids(SETTINGS.pdf_dpi),
  keepMetadata: [false, true],
  trimStart: [null, 1],
  trimEnd: [null, 2],
};
const FILM = { duration: 9, video_codec: "h264", audio_codec: "aac", width: 6000, height: 4000, audio_channels: 2 };

/** What the engine of this conversion does with these settings. */
function work(input: string, output: string, s: ConversionSettings, byBrowser: boolean): unknown {
  const picture = () => magickPlan(output, s);
  switch (web.route(input, output)) {
    case "image":
    case "svg+image":
      return picture();
    case "svg": // drawn by the browser, then made smaller when asked
      return maxEdge(s) === null ? "as drawn" : picture();
    case "pdf":
      return output === "txt" ? "text" : [s.pdfDpi, output === "jpg" ? s.quality : "", output === "tiff" ? picture() : ""];
    case "media":
      return byBrowser && !["avi", "gif"].includes(input)
        ? [s.quality, fitEdge(FILM.width, FILM.height, maxEdge(s)), s.trimStart, s.trimEnd]
        : buildCommand(input, output, s, FILM, "in", "out");
    default: // documents: no engine reads a setting
      return "document";
  }
}

/** The settings with a choice that changes the work, the others being at their defaults. */
const matters = (input: string, output: string, byBrowser: boolean) =>
  (Object.keys(CHOICES) as (keyof ConversionSettings)[]).filter(
    (name) => new Set(CHOICES[name].map((choice) => JSON.stringify(work(input, output, { ...defaultSettings(), [name]: choice }, byBrowser)))).size > 1,
  );

/** What would change something, but is left at its default on purpose. */
function leftOut(input: string, output: string): string[] {
  if (input === "pdf" && output === "tiff") return ["resolution", "compression", "keepMetadata"]; // the DPI says it all
  // No room for them in these formats, or nobody would look for them there; and never in a drawing.
  const told = ["jpg", "png", "webp", "tiff"].includes(output) && !["svg", "bmp", "ico"].includes(input);
  return told ? [] : ["keepMetadata"];
}

describe("the settings shown by the converter", () => {
  it("covers every conversion of the web version", () => {
    expect(CONVERSIONS.length).toBeGreaterThan(180);
  });

  it.each([true, false])("change the result, and none is missing (videos written by the browser: %s)", (browser) => {
    for (const [input, output] of CONVERSIONS) {
      const byBrowser = browser && ["mp4", "mov", "mkv", "webm"].includes(output);
      const shown = usefulSettings(input, output, byBrowser);
      const expected = matters(input, output, byBrowser).filter((name) => !leftOut(input, output).includes(name));
      expect([...shown].sort(), `${input} to ${output}`).toEqual([...expected].sort());
    }
  });

  it("follow the plan of the site for the common ones", () => {
    const shown = (input: string, output: string, byBrowser = true) => usefulSettings(input, output, byBrowser).filter((n) => !/^trim|^keep/.test(n)).join(" ");
    expect(shown("heic", "jpg")).toBe("quality resolution");
    expect(shown("jpg", "pdf")).toBe("quality resolution");
    expect(shown("png", "webp")).toBe("quality resolution compression");
    expect(shown("jpg", "png")).toBe("resolution compression");
    expect(shown("jpg", "bmp")).toBe("resolution");
    expect(shown("jpg", "ico")).toBe("");
    expect(shown("mov", "mp4")).toBe("quality resolution");
    expect(shown("mov", "mp4", false)).toBe("quality resolution compression");
    expect(shown("mov", "avi", false)).toBe("quality resolution");
    expect(shown("mp4", "agif", false)).toBe("quality resolution");
    expect(shown("wav", "mp3", false)).toBe("quality");
    expect(shown("wav", "flac", false)).toBe("compression");
    expect(shown("mp3", "wav", false)).toBe("");
    expect(shown("pdf", "jpg")).toBe("pdfDpi quality");
    expect(shown("pdf", "png")).toBe("pdfDpi");
    expect(shown("docx", "pdf")).toBe("");
  });

  it("are the only ones that reach the engine", () => {
    const chosen: ConversionSettings = { quality: "small", resolution: "480p", compression: "maximum", pdfDpi: 600, keepMetadata: true, trimStart: 1, trimEnd: 2 };
    expect(onlyUseful(chosen, ["quality", "trimEnd"])).toEqual({ ...defaultSettings(), quality: "small", trimEnd: 2 });
    expect(onlyUseful(chosen, [])).toEqual(defaultSettings());
  });
});
