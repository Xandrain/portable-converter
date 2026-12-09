// Subtitle and text files from timed speech segments, and where to cut long audio.

export interface Segment {
  start: number;
  end: number;
  text: string;
}

const pad = (n: number, width = 2) => String(n).padStart(width, "0");

/** 3725.5 -> "01:02:05,500" (SRT) or "01:02:05.500" (VTT). */
export function timecode(seconds: number, separator: "," | "."): string {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  return `${pad(h)}:${pad(m)}:${pad(s)}${separator}${pad(ms % 1000, 3)}`;
}

const clean = (segments: Segment[]) => segments.map((s) => ({ ...s, text: s.text.trim() })).filter((s) => s.text);

export function toSrt(segments: Segment[]): string {
  return clean(segments)
    .map((s, i) => `${i + 1}\n${timecode(s.start, ",")} --> ${timecode(s.end, ",")}\n${s.text}\n`)
    .join("\n");
}

export function toVtt(segments: Segment[]): string {
  return `WEBVTT\n\n${clean(segments)
    .map((s) => `${timecode(s.start, ".")} --> ${timecode(s.end, ".")}\n${s.text}\n`)
    .join("\n")}`;
}

/** Plain text: one paragraph per pause of 2 seconds or more. */
export function toText(segments: Segment[]): string {
  const parts: string[] = [];
  let previous: Segment | null = null;
  for (const s of clean(segments)) {
    if (previous && s.start - previous.end < 2) parts[parts.length - 1] += ` ${s.text}`;
    else parts.push(s.text);
    previous = s;
  }
  return parts.join("\n\n") + "\n";
}

/**
 * Where to cut audio of `length` samples into parts of about `target` samples: at the
 * quietest 100 ms within `window` samples of each mark, so that no word is cut.
 */
export function cutPoints(samples: Float32Array, rate: number, targetSeconds = 600, windowSeconds = 10): number[] {
  const target = targetSeconds * rate;
  const window = windowSeconds * rate;
  const block = Math.round(rate / 10);
  const cuts = [0];
  while (samples.length - cuts[cuts.length - 1] > target + window) {
    const mark = cuts[cuts.length - 1] + target;
    let best = mark;
    let quietest = Infinity;
    for (let at = mark - window; at + block <= mark + window; at += block) {
      let energy = 0;
      for (let i = at; i < at + block; i++) energy += samples[i] * samples[i];
      if (energy < quietest) (quietest = energy), (best = at + Math.round(block / 2));
    }
    cuts.push(best);
  }
  cuts.push(samples.length);
  return cuts;
}
