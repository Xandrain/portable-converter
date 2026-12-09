// FFmpeg arguments for one conversion: a port of the desktop adapter
// (src/universal_converter/adapters/ffmpeg.py, GPU encoders left out). Both are
// checked against spec/cases/ffmpeg.json, generated from the desktop code.
import { getFormat } from "../formats";
import { engineValue, maxEdge, type ConversionSettings } from "../settings";
import { ConversionError } from "./types";
import { t } from "../i18n";

export interface MediaInfo {
  duration: number | null;
  video_codec: string | null;
  audio_codec: string | null;
  width: number | null;
  height: number | null;
  audio_channels: number | null;
}

export const REMUX_VIDEO: Record<string, string[]> = {
  mp4: ["h264", "hevc", "av1", "mpeg4"],
  mov: ["h264", "hevc", "mpeg4", "prores", "mjpeg"],
  mkv: ["h264", "hevc", "av1", "vp8", "vp9", "mpeg4", "mpeg2video", "theora"],
  webm: ["vp8", "vp9", "av1"],
  avi: ["mpeg4", "msmpeg4v3", "mjpeg"],
};
export const REMUX_AUDIO: Record<string, string[]> = {
  mp4: ["aac", "mp3", "ac3", "eac3", "opus", "alac", "flac"],
  mov: ["aac", "mp3", "ac3", "alac", "pcm_s16le", "pcm_s24le"],
  mkv: ["aac", "mp3", "ac3", "eac3", "opus", "vorbis", "flac", "dts", "truehd", "pcm_s16le"],
  webm: ["opus", "vorbis"],
  avi: ["mp3", "ac3", "pcm_s16le"],
};

/** Parse `ffprobe -print_format json -show_format -show_streams` output. */
export function parseProbe(text: string): MediaInfo {
  let data: { format?: { duration?: string }; streams?: Record<string, unknown>[] };
  try {
    data = JSON.parse(text || "{}");
  } catch {
    throw new ConversionError(t("Cannot read the media file information."));
  }
  const info: MediaInfo = { duration: null, video_codec: null, audio_codec: null, width: null, height: null, audio_channels: null };
  const streams = data.streams ?? [];
  const positive = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  info.duration = positive(data.format?.duration);
  for (const st of streams) {
    const attached = (st.disposition as { attached_pic?: number } | undefined)?.attached_pic === 1;
    if (st.codec_type === "video" && info.video_codec === null && !attached) {
      info.video_codec = (st.codec_name as string) ?? "unknown";
      info.width = (st.width as number) ?? null;
      info.height = (st.height as number) ?? null;
    } else if (st.codec_type === "audio" && info.audio_codec === null) {
      info.audio_codec = (st.codec_name as string) ?? "unknown";
      info.audio_channels = (st.channels as number) ?? null;
    }
  }
  if (info.duration === null) {
    for (const st of streams) {
      const d = positive(st.duration);
      if (d) {
        info.duration = d;
        break;
      }
    }
  }
  return info;
}

const trimmed = (s: ConversionSettings) => !!s.trimStart || s.trimEnd !== null;

export function scaleFilter(edge: number | null): string {
  if (edge === null) return "scale=trunc(iw/2)*2:trunc(ih/2)*2";
  return `scale='if(gte(iw,ih),trunc(min(${edge},iw)/2)*2,-2)':'if(gte(iw,ih),-2,trunc(min(${edge},ih)/2)*2)'`;
}

export function gifFilter(s: ConversionSettings): string {
  const width = maxEdge(s) ?? engineValue("gif_width", s.quality);
  const fps = engineValue("gif_fps", s.quality);
  return (
    `fps=${fps},scale='min(${width},iw)':-1:flags=lanczos,split[a][b];` +
    "[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5"
  );
}

export function audioCodecArgs(fmt: string, s: ConversionSettings, channels: number | null): string[] {
  const q = s.quality;
  switch (fmt) {
    case "mp3": {
      const args = ["-c:a", "libmp3lame", "-q:a", String(engineValue("mp3_vbr", q))];
      if (channels && channels > 2) args.push("-ac", "2");
      return args;
    }
    case "wav":
      return ["-c:a", "pcm_s16le"];
    case "aac":
      return ["-c:a", "aac", "-b:a", String(engineValue("aac_bitrate", q))];
    case "flac":
      return ["-c:a", "flac", "-compression_level", String(engineValue("flac_level", s.compression))];
    case "ogg":
      return ["-c:a", "libvorbis", "-q:a", String(engineValue("vorbis_q", q))];
  }
  throw new ConversionError(t("Unsupported audio format: {format}", { format: fmt }));
}

/** [start, length] in seconds; length null = to the end. */
export function trimWindow(s: ConversionSettings, info: MediaInfo): [number, number | null] {
  const start = s.trimStart ?? 0;
  let end = s.trimEnd;
  if (end !== null && end <= start) throw new ConversionError(t("The trim end time must be after the start time."));
  if (info.duration !== null && start >= info.duration) {
    throw new ConversionError(
      t("The trim start ({start} s) is after the end of this file ({duration} s).", { start: fmtG(start), duration: info.duration.toFixed(1) }),
    );
  }
  if (end !== null && info.duration !== null) end = Math.min(end, info.duration);
  return [start, end !== null ? end - start : null];
}

/** Python's "%g" for the trim numbers used in messages. */
function fmtG(n: number): string {
  return String(Number(n.toPrecision(6)));
}

export function outputDuration(s: ConversionSettings, info: MediaInfo): number | null {
  const [start, length] = trimWindow(s, info);
  if (length !== null) return length;
  return info.duration !== null ? info.duration - start : null;
}

export function canRemux(input: string, output: string, s: ConversionSettings, info: MediaInfo): boolean {
  if (input === output || !(output in REMUX_VIDEO) || trimmed(s)) return false;
  if (s.quality !== "high" || maxEdge(s) !== null || info.video_codec === null) return false;
  if (!REMUX_VIDEO[output].includes(info.video_codec)) return false;
  return info.audio_codec === null || REMUX_AUDIO[output].includes(info.audio_codec);
}

function h264Args(s: ConversionSettings): string[] {
  return ["-c:v", "libx264", "-preset", String(engineValue("x264_preset", s.compression)),
    "-crf", String(engineValue("x264_crf", s.quality)), "-pix_fmt", "yuv420p"]; // prettier-ignore
}

export function videoCodecArgs(input: string, output: string, s: ConversionSettings, info: MediaInfo): string[] {
  if (output === "agif") return ["-map", "0:v:0", "-an", "-sn", "-dn", "-vf", gifFilter(s), "-loop", "0"];
  const maps = ["-map", "0:v:0", "-map", "0:a:0?", "-sn", "-dn"];
  if (canRemux(input, output, s, info)) return [...maps, "-c", "copy"];
  const vf = ["-vf", scaleFilter(maxEdge(s))];
  const q = s.quality;
  if (["mp4", "mov", "mkv"].includes(output)) {
    const args = [...maps, ...h264Args(s), ...vf, "-c:a", "aac", "-b:a", String(engineValue("aac_bitrate", q))];
    if (output !== "mkv") args.push("-movflags", "+faststart");
    return args;
  }
  if (output === "webm") {
    return [...maps, "-c:v", "libvpx-vp9", "-crf", String(engineValue("vp9_crf", q)), "-b:v", "0",
      "-deadline", "good", "-cpu-used", String(engineValue("vp9_cpu_used", s.compression)), "-row-mt", "1",
      "-pix_fmt", "yuv420p", ...vf, "-c:a", "libopus", "-b:a", String(engineValue("opus_bitrate", q))]; // prettier-ignore
  }
  if (output === "avi") {
    return [...maps, "-c:v", "mpeg4", "-vtag", "xvid", "-q:v", String(engineValue("mpeg4_qscale", q)),
      "-pix_fmt", "yuv420p", ...vf, "-c:a", "libmp3lame", "-q:a", String(engineValue("mp3_vbr", q))]; // prettier-ignore
  }
  throw new ConversionError(t("Unsupported video format: {format}", { format: output }));
}

/** Full FFmpeg command line (without "ffmpeg"), reading `inPath` and writing `outPath`. */
export function buildCommand(
  input: string,
  output: string,
  s: ConversionSettings,
  info: MediaInfo,
  inPath: string,
  outPath: string,
): string[] {
  let opts: string[];
  if (getFormat(output).family === "audio") {
    if (info.audio_codec === null) throw new ConversionError(t("This file has no audio track."));
    opts = ["-map", "0:a:0", "-vn", "-sn", "-dn", ...audioCodecArgs(output, s, info.audio_channels)];
  } else {
    if (info.video_codec === null) throw new ConversionError(t("This file has no video track."));
    opts = videoCodecArgs(input, output, s, info);
  }
  const [start, length] = trimWindow(s, info);
  const seek = start > 0 ? ["-ss", start.toFixed(3)] : [];
  const limit = length !== null ? ["-t", length.toFixed(3)] : [];
  return ["-hide_banner", "-nostdin", "-y", ...seek, "-i", inPath, ...opts, ...limit, "-progress", "pipe:1", "-nostats", outPath];
}

/** Progress 0..1 from an FFmpeg `-progress` line, or null. */
export function parseProgress(line: string, duration: number | null): number | null {
  const [key, value] = line.trim().split("=", 2);
  if (key === "progress" && value === "end") return 1;
  if ((key === "out_time_us" || key === "out_time_ms") && duration) {
    const us = Number(value);
    if (!Number.isFinite(us)) return null;
    return Math.max(0, Math.min(1, us / 1_000_000 / duration));
  }
  return null;
}
