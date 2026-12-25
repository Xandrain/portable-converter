// The conversion spec shared with the desktop app (../spec/*.json, see spec/README.md).
import formatsJson from "@spec/formats.json";
import routesJson from "@spec/routes.json";
import settingsJson from "@spec/settings.json";

export type Family = "document" | "image" | "video" | "audio";

export interface Format {
  id: string;
  family: Family;
  label: string;
  /** File extensions without the dot; the first one is used for output files. */
  extensions: string[];
}

export interface Rule {
  inputs: string[];
  outputs: string[];
  engines: { desktop: string | null; web: string | null };
  same_format?: boolean;
  /** false: no page of its own for each conversion (shared/pairs.mjs). */
  pages?: boolean;
}

export interface Choice<T extends string | number = string> {
  id: T;
  label: string;
}

export interface Setting<T extends string | number = string> {
  default: T;
  options: Choice<T>[];
}

export interface SettingsSpec {
  quality: Setting;
  resolution: Setting;
  compression: Setting;
  pdf_dpi: Setting<number>;
  max_edge: Record<string, number>;
  engine_values: Record<string, Record<string, string | number>>;
}

export type Platform = "desktop" | "web";

/** This app's key in routes.json. */
export const PLATFORM: Platform = "web";

export const FAMILIES: Choice<Family>[] = formatsJson.families as Choice<Family>[];
export const FORMATS: Format[] = formatsJson.formats as Format[];
export const RULES: Rule[] = routesJson.rules as Rule[];
export const SETTINGS: SettingsSpec = settingsJson as SettingsSpec;
