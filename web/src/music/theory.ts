// Music theory shared by the music tools: key finding, note names, tempo finding.
import { t } from "../i18n";
import type { Note } from "./synth";

// Krumhansl-Kessler key profiles (probe-tone ratings), C major and C minor.
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function correlation(a: number[], b: number[]): number {
  const ma = a.reduce((s, x) => s + x, 0) / a.length;
  const mb = b.reduce((s, x) => s + x, 0) / b.length;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < a.length; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

export interface Key {
  /** 0 = C ... 11 = B. */
  tonic: number;
  mode: "major" | "minor";
  /** Correlation with the best key profile, -1 to 1: how clearly the notes sit in a key. */
  clarity: number;
  /** Sharps (+) or flats (-) of its key signature. */
  fifths: number;
}

/** Pitch classes weighted by duration. */
export function chroma(notes: Note[]): number[] {
  const c = new Array<number>(12).fill(0);
  for (const n of notes) c[((n.midi % 12) + 12) % 12] += Math.max(0.05, n.duration);
  return c;
}

const FIFTHS_MAJOR = [0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5]; // C, D♭, D, E♭, E, F, F♯/G♭, G, A♭, A, B♭, B

/** The most likely key of `notes` (Krumhansl-Schmuckler). */
export function findKey(notes: Note[]): Key {
  const c = chroma(notes);
  let best: Key = { tonic: 0, mode: "major", clarity: 0, fifths: 0 };
  let bestScore = -2;
  for (let tonic = 0; tonic < 12; tonic++) {
    for (const [mode, profile] of [["major", MAJOR], ["minor", MINOR]] as const) {
      const rotated = profile.map((_, i) => profile[(i - tonic + 12) % 12]);
      const r = correlation(c, rotated);
      if (r > bestScore) {
        bestScore = r;
        const relative = mode === "major" ? tonic : (tonic + 3) % 12;
        best = { tonic, mode, clarity: r, fifths: FIFTHS_MAJOR[relative] };
      }
    }
  }
  return best;
}

const SHARP_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const FLAT_NAMES = ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"];

/** "E♭ major". */
export function keyName(key: Key): string {
  const names = key.fifths < 0 ? FLAT_NAMES : SHARP_NAMES;
  return `${names[key.tonic]} ${key.mode}`;
}

/** A key as keyName writes it, in the words of the page: French has its own names for the notes ("mi bémol majeur"). */
export function keyText(key: string): string {
  const [, letter, sign, mode] = /^([A-G])([♯♭]?) (major|minor)$/.exec(key) ?? [];
  if (!mode) return key;
  const note = t("C D E F G A B").split(" ")["CDEFGAB".indexOf(letter)];
  return `${sign === "♯" ? t("{note}♯", { note }) : sign === "♭" ? t("{note}♭", { note }) : note} ${t(mode)}`;
}

/** "C4" for 60, with sharps or flats. */
export function noteName(midi: number, flats = false): string {
  return `${(flats ? FLAT_NAMES : SHARP_NAMES)[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

/**
 * Tempo in beats per minute and the time of a beat, from the note onsets: the period
 * between 0.33 and 1.2 s (50 to 180 BPM) whose pulse train best lines up with the
 * onsets, gently preferring 70 to 140 BPM.
 */
export function findTempo(notes: Note[]): { bpm: number; phase: number } {
  if (notes.length < 4) return { bpm: 90, phase: notes[0]?.time ?? 0 };
  const onsets = notes.map((n) => ({ t: n.time, w: 0.3 + n.velocity }));
  let best = { bpm: 90, phase: notes[0].time, score: -Infinity };
  for (let bpm = 50; bpm <= 180; bpm += 1) {
    const period = 60 / bpm;
    let x = 0;
    let y = 0;
    for (const o of onsets) {
      const a = (2 * Math.PI * o.t) / period;
      x += o.w * Math.cos(a);
      y += o.w * Math.sin(a);
    }
    const strength = Math.hypot(x, y) / onsets.length;
    const prior = Math.exp(-0.5 * (Math.log2(bpm / 100) / 0.6) ** 2);
    const score = strength * (0.6 + 0.4 * prior);
    if (score > best.score) {
      let phase = (Math.atan2(y, x) / (2 * Math.PI)) * period;
      if (phase < 0) phase += period;
      best = { bpm, phase, score };
    }
  }
  return { bpm: best.bpm, phase: best.phase };
}
