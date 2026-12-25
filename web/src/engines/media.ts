// "media" engine: video and audio. Mediabunny (the browser's own WebCodecs encoders,
// usually hardware accelerated) handles MP4, MOV, MKV and WebM output when it can;
// everything else, and whatever Mediabunny cannot decode or encode, goes to FFmpeg
// compiled to WebAssembly (ffmpeg.wasm, 32 MB downloaded the first time it is needed)
// with the same arguments as the desktop app (ffmpegArgs.ts).
import type { FFmpeg } from "@ffmpeg/ffmpeg";
import coreURL from "@ffmpeg/core?url";
import { outputExtension } from "../formats";
import { maxEdge, type ConversionSettings } from "../settings";
import { stem } from "../output";
import { buildCommand, outputDuration, parseProbe, parseProgress, trimWindow } from "./ffmpegArgs";
import { ConversionError, type Engine, type EngineContext, type OutputFile, type Task } from "./types";
import { t } from "../i18n";
import { isDownload, Told } from "../errors";

declare const __FFMPEG_WASM__: string;

// ---------------------------------------------------------------------------- Mediabunny

const BUNNY: Record<string, { video: "avc" | "vp9"; audio: "aac" | "opus" }> = {
  mp4: { video: "avc", audio: "aac" },
  mov: { video: "avc", audio: "aac" },
  mkv: { video: "avc", audio: "aac" },
  webm: { video: "vp9", audio: "opus" },
};

/** True when this browser writes videos of this format itself, sound included. Else FFmpeg does. */
export async function byBrowser(output: string): Promise<boolean> {
  const plan = BUNNY[output];
  if (!plan || typeof VideoEncoder === "undefined") return false;
  const { canEncodeAudio, canEncodeVideo } = await import("mediabunny");
  return (await canEncodeVideo(plan.video)) && (await canEncodeAudio(plan.audio));
}

/** Output size that fits `edge` without enlarging, even numbers (as the FFmpeg filter). */
export function fitEdge(width: number, height: number, edge: number | null): { width: number; height: number } | null {
  if (edge === null || Math.max(width, height) <= edge) return null;
  const scale = edge / Math.max(width, height);
  const even = (n: number) => Math.max(2, Math.round((n * scale) / 2) * 2);
  return { width: even(width), height: even(height) };
}

/** Convert with Mediabunny, or return null when it cannot (FFmpeg then takes over). */
async function withMediabunny(task: Task, ctx: EngineContext): Promise<Blob | null> {
  const plan = BUNNY[task.outputFormat];
  // Mediabunny reads MP4, MOV, MKV, WebM (and audio files), but not AVI.
  if (!plan || task.inputFormat === "avi" || typeof VideoEncoder === "undefined") return null;
  const mb = await import("mediabunny");
  const s = task.settings;
  const quality = { high: mb.QUALITY_HIGH, medium: mb.QUALITY_MEDIUM, small: mb.QUALITY_LOW }[s.quality] ?? mb.QUALITY_MEDIUM;
  const format = {
    mp4: () => new mb.Mp4OutputFormat({ fastStart: "in-memory" }),
    mov: () => new mb.MovOutputFormat({ fastStart: "in-memory" }),
    mkv: () => new mb.MkvOutputFormat(),
    webm: () => new mb.WebMOutputFormat(),
  }[task.outputFormat]!();
  const target = new mb.BufferTarget();
  const input = new mb.Input({ source: new mb.BlobSource(task.file), formats: mb.ALL_FORMATS });
  try {
    const duration = await input.computeDuration().catch(() => null);
    const [start, length] = trimWindow(s, {
      duration, video_codec: null, audio_codec: null, width: null, height: null, audio_channels: null,
    }); // prettier-ignore
    const trimmed = start > 0 || length !== null;
    const conversion = await mb.Conversion.init({
      input,
      output: new mb.Output({ format, target }),
      tracks: "primary",
      trim: trimmed ? { start, end: length !== null ? start + length : undefined } : undefined,
      video: (track) => ({
        codec: plan.video,
        bitrate: quality,
        ...(fitEdge(track.displayWidth, track.displayHeight, maxEdge(s)) ?? {}),
        fit: "contain",
        // Same rule as the desktop app: only "High" quality may copy the stream as is.
        forceTranscode: s.quality !== "high" || trimmed,
      }),
      audio: { codec: plan.audio, bitrate: quality, forceTranscode: s.quality !== "high" },
    });
    const lost = conversion.discardedTracks.some((d) => d.reason !== "discarded_by_user" && d.reason !== "max_track_count_reached");
    if (!conversion.isValid || lost || !conversion.utilizedTracks.some((t) => t.isVideoTrack())) return null;
    conversion.onProgress = (p) => ctx.progress(p);
    const cancel = () => void conversion.cancel();
    ctx.signal.addEventListener("abort", cancel, { once: true });
    try {
      await conversion.execute();
    } finally {
      ctx.signal.removeEventListener("abort", cancel);
    }
    if (ctx.signal.aborted) throw new DOMException("Canceled", "AbortError");
    return new Blob([target.buffer!], { type: format.mimeType });
  } catch (error) {
    if (ctx.signal.aborted || error instanceof ConversionError) throw error;
    console.warn("Mediabunny could not convert, using FFmpeg:", error);
    return null;
  } finally {
    input.dispose?.();
  }
}

// -------------------------------------------------------------------------------- FFmpeg

/** A file without any track is not a video or a sound, or its start is lost: in the words of FFmpeg. */
export const NOT_MEDIA = "Invalid data found when processing input";

let instance: Promise<FFmpeg> | null = null;

async function load(): Promise<FFmpeg> {
  const wasmURL = new URL(__FFMPEG_WASM__, location.origin).href;
  try {
    const { FFmpeg } = await import("@ffmpeg/ffmpeg");
    const ff = new FFmpeg();
    await ff.load({ coreURL: new URL(coreURL, location.href).href, wasmURL });
    return ff;
  } catch (error) {
    instance = null;
    // Its worker is in the library, which loses the HTTP status: ask for it.
    const response = isDownload(error) ? await fetch(wasmURL, { method: "HEAD" }).catch(() => null) : null;
    throw response?.status === 429 ? new Error("HTTP 429", { cause: error }) : error;
  }
}

/**
 * FFmpeg, loaded on first use, and again after `terminate()`: a file that failed may leave it
 * broken. Cancel ends it, even while it loads: it cannot be interrupted otherwise.
 */
export async function ffmpeg(signal?: AbortSignal): Promise<FFmpeg> {
  const loading = (instance ??= load());
  const stop = () => {
    if (instance === loading) instance = null;
    void loading.then((ff) => ff.terminate(), () => {});
  };
  signal?.addEventListener("abort", stop, { once: true });
  const ff = await loading;
  signal?.throwIfAborted();
  if (ff.loaded) return ff;
  instance = null;
  return ffmpeg(signal);
}

let counter = 0;

async function withFFmpeg(task: Task, ctx: EngineContext): Promise<Blob> {
  ctx.progress(null);
  const ff = await ffmpeg(ctx.signal);
  const dir = `/job${++counter}`;
  const inPath = `${dir}/${task.file.name}`;
  const outPath = `/out${counter}${outputExtension(task.outputFormat)}`;
  const logs: string[] = [];
  let duration: number | null = null;
  const onLog = ({ message }: { message: string }) => {
    logs.push(message);
    if (logs.length > 30) logs.shift();
    const p = parseProgress(message, duration);
    if (p !== null) ctx.progress(p);
  };
  try {
    await ff.createDir(dir);
    await ff.mount("WORKERFS" as never, { files: [task.file] }, dir);
    const probe = `/probe${counter}.json`;
    await ff.ffprobe(["-v", "error", "-print_format", "json", "-show_format", "-show_streams", inPath, "-o", probe]);
    const info = parseProbe(new TextDecoder().decode((await ff.readFile(probe)) as Uint8Array));
    await ff.deleteFile(probe).catch(() => {});
    if (!info.video_codec && !info.audio_codec) throw new Error(NOT_MEDIA);
    duration = outputDuration(task.settings, info);
    const input = task.inputFormat;
    const args = buildCommand(input, task.outputFormat, task.settings, info, inPath, outPath);
    ff.on("log", onLog);
    const code = await ff.exec(args);
    if (code !== 0) {
      throw new Error(`FFmpeg: ${logs.filter((l) => l && !l.includes("=")).slice(-3).join(" ")}`);
    }
    const data = (await ff.readFile(outPath)) as Uint8Array;
    return new Blob([data as BlobPart]);
  } catch (error) {
    ff.terminate();
    throw error;
  } finally {
    // Nothing to clean once FFmpeg is stopped.
    if (ff.loaded) {
      ff.off("log", onLog);
      await ff.deleteFile(outPath).catch(() => {});
      await ff.unmount(dir).catch(() => {});
      await ff.deleteDir(dir).catch(() => {});
    }
  }
}

export const mediaEngine: Engine = {
  id: "media",
  label: "FFmpeg",
  concurrency: 1,
  async convert(task: Task, ctx: EngineContext): Promise<OutputFile[]> {
    validateTrim(task.settings);
    const blob = (await withMediabunny(task, ctx)) ?? (await withFFmpeg(task, ctx));
    return [{ name: stem(task.file.name) + outputExtension(task.outputFormat), data: blob }];
  },
};

function validateTrim(s: ConversionSettings): void {
  if (s.trimEnd !== null && s.trimEnd <= (s.trimStart ?? 0)) {
    throw new Told(t("The trim end time must be after the start time."));
  }
}
