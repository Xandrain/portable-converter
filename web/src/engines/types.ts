import type { ConversionSettings } from "../settings";

/** One file to convert. */
export interface Task {
  id: number;
  file: File;
  /** Path relative to the dropped or chosen folder ("" for single files), with "/". */
  folder: string;
  inputFormat: string;
  outputFormat: string;
  settings: ConversionSettings;
}

/** A produced file: its name relative to the task's output folder, and its data. */
export interface OutputFile {
  name: string;
  data: Blob;
}

export interface EngineContext {
  /** Report progress from 0 to 1, or null when unknown. */
  progress(value: number | null): void;
  signal: AbortSignal;
}

/**
 * A conversion engine of the web app (the name used in spec/routes.json "web").
 * `convert` returns one file, or several (e.g. one image per PDF page) that the
 * queue puts in a folder named after the source file.
 */
export interface Engine {
  readonly id: string;
  /** Short English label shown while the engine downloads ("FFmpeg", "ImageMagick"). */
  readonly label: string;
  /** How many tasks of this engine may run at the same time. */
  readonly concurrency: number;
  convert(task: Task, ctx: EngineContext): Promise<OutputFile[]>;
}

/** A conversion failed; the message is shown to the user. */
export class ConversionError extends Error {}
