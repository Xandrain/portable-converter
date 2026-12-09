// User-facing conversion settings (same choices and defaults as the desktop app).
import { SETTINGS } from "./spec";

export interface ConversionSettings {
  quality: string;
  resolution: string;
  compression: string;
  pdfDpi: number;
  /** Video/audio: start at this time in seconds (null = from the beginning). */
  trimStart: number | null;
  /** Video/audio: stop at this time of the source in seconds (null = to the end). */
  trimEnd: number | null;
  /** Images: keep the camera details, GPS position and comments (web only; off = removed). */
  keepMetadata: boolean;
}

export function defaultSettings(): ConversionSettings {
  return {
    quality: SETTINGS.quality.default,
    resolution: SETTINGS.resolution.default,
    compression: SETTINGS.compression.default,
    pdfDpi: SETTINGS.pdf_dpi.default,
    trimStart: null,
    trimEnd: null,
    keepMetadata: false,
  };
}

/** Longest edge in pixels for the chosen resolution, or null to keep the original size. */
export function maxEdge(s: ConversionSettings): number | null {
  return SETTINGS.max_edge[s.resolution] ?? null;
}

/** Engine value of a setting, e.g. engineValue("x264_crf", s.quality). */
export function engineValue(table: string, choice: string): string | number {
  const value = SETTINGS.engine_values[table]?.[choice];
  if (value === undefined) throw new Error(`no engine value ${table}[${choice}]`);
  return value;
}

/**
 * Parse a trim time: "" -> null, "90", "1:30", "1:02:03.5" -> seconds.
 * Throws for anything else (negative, letters, minutes >= 60...). Same rules as the
 * desktop app's presets.parse_time.
 */
export function parseTime(text: string): number | null {
  const t = text.trim().replace(",", ".");
  if (!t) return null;
  const parts = t.split(":");
  if (parts.length > 3 || parts.some((p) => !p)) throw new Error(text);
  if (!parts.every((p, i) => (i === parts.length - 1 ? /^(\d+\.?\d*|\.\d+)$/ : /^\d+$/).test(p))) {
    throw new Error(text);
  }
  const values = parts.map(Number);
  if (values.slice(1).some((v) => v >= 60)) throw new Error(text);
  return values.reduce((acc, v) => acc * 60 + v, 0);
}
