// "Raise or even out the volume": the two passes of FFmpeg's loudnorm filter (EBU R128), as the
// ffmpeg-normalize tool does them. Pass 1 measures, pass 2 corrects with the measures
// in linear mode, so the sound is turned up or down without being squashed.
import { t } from "../i18n";
import { Told } from "../errors";

export interface Target {
  /** Integrated loudness, LUFS. */
  i: number;
  /** True peak ceiling, dBTP. */
  tp: number;
  /** Loudness range, LU. */
  lra: number;
}

export const TARGETS: Record<string, Target> = {
  streaming: { i: -14, tp: -1, lra: 11 },
  podcast: { i: -16, tp: -1.5, lra: 11 },
  broadcast: { i: -23, tp: -1, lra: 15 },
};

export interface Measured {
  input_i: string;
  input_tp: string;
  input_lra: string;
  input_thresh: string;
  target_offset: string;
}

export const measureFilter = (t: Target) => `loudnorm=I=${t.i}:TP=${t.tp}:LRA=${t.lra}:print_format=json`;

export function correctFilter(t: Target, m: Measured): string {
  return (
    `loudnorm=I=${t.i}:TP=${t.tp}:LRA=${t.lra}` +
    `:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}` +
    `:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true:print_format=summary`
  );
}

/** The JSON block loudnorm prints at the end of pass 1, from FFmpeg's log lines. */
export function parseMeasured(log: string[]): Measured {
  const text = log.join("\n");
  const start = text.lastIndexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new Told(t("The loudness could not be measured."));
  const m = JSON.parse(text.slice(start, end + 1)) as Measured;
  if (!Number.isFinite(Number(m.input_i))) throw new Told(t("This file has no sound to measure (silence?)."));
  return m;
}

/** Audio codec arguments per output extension; video is copied as it is. */
export function encoderArgs(ext: string, sampleRate: number | null): string[] {
  const rate = ["-ar", String(sampleRate ?? 48000)];
  const audio: Record<string, string[]> = {
    mp3: ["-c:a", "libmp3lame", "-q:a", "2"],
    wav: ["-c:a", "pcm_s16le"],
    flac: ["-c:a", "flac"],
    ogg: ["-c:a", "libvorbis", "-q:a", "6"],
    oga: ["-c:a", "libvorbis", "-q:a", "6"],
    m4a: ["-c:a", "aac", "-b:a", "192k"],
    aac: ["-c:a", "aac", "-b:a", "192k"],
    mp4: ["-c:v", "copy", "-c:a", "aac", "-b:a", "192k"],
    m4v: ["-c:v", "copy", "-c:a", "aac", "-b:a", "192k"],
    mov: ["-c:v", "copy", "-c:a", "aac", "-b:a", "192k"],
    mkv: ["-c:v", "copy", "-c:a", "aac", "-b:a", "192k"],
    webm: ["-c:v", "copy", "-c:a", "libopus", "-b:a", "160k"],
  };
  const args = audio[ext];
  if (!args) throw new Told(t(".{ext} files are not supported here.", { ext }));
  // Opus only takes 48 kHz.
  return ext === "webm" ? [...args, "-ar", "48000"] : [...args, ...rate];
}
