// Measures of a MIDI improvisation, over a sliding window, for each player. They follow
// the features that music therapy research reads in clinical improvisations (the Music
// Therapy Toolbox of the University of Jyväskylä measures density, pitch, dynamics,
// pulse, tonality and dissonance second by second); the formulas here are this site's own.
import type { Note } from "./synth";
import { findKey, keyName } from "./theory";

export interface PlayedNote extends Note {
  player: 1 | 2;
}

export type MeasureId = "density" | "register" | "loudness" | "pulse" | "tonality" | "dissonance";

/** Value at each second for each player (null when there is too little to measure). */
export interface Profile {
  seconds: number[];
  values: Record<MeasureId, Record<1 | 2, (number | null)[]>>;
}

export const WINDOW = 4;

/** Notes per second. */
const density = (notes: Note[]) => notes.length / WINDOW;
/** Mean MIDI pitch. */
const register = (notes: Note[]) => (notes.length ? notes.reduce((s, n) => s + n.midi, 0) / notes.length : null);
/** Mean velocity, 0 to 127. */
const loudness = (notes: Note[]) => (notes.length ? (notes.reduce((s, n) => s + n.velocity, 0) / notes.length) * 127 : null);

/**
 * How regular the onsets are, 0 to 1: the best agreement of the onsets with a steady
 * pulse between 40 and 240 beats a minute (length of their mean phase vector).
 */
export function pulse(notes: Note[]): number | null {
  const onsets = [...new Set(notes.map((n) => Math.round(n.time * 50) / 50))];
  if (onsets.length < 4) return null;
  let best = 0;
  for (let period = 0.25; period <= 1.5; period += 0.01) {
    let x = 0;
    let y = 0;
    for (const t of onsets) {
      const a = (2 * Math.PI * t) / period;
      x += Math.cos(a);
      y += Math.sin(a);
    }
    best = Math.max(best, Math.hypot(x, y) / onsets.length);
  }
  return best;
}

/** How clearly the notes sit in one key, 0 to 1 (correlation with the best key profile). */
export function tonality(notes: Note[]): number | null {
  if (new Set(notes.map((n) => n.midi % 12)).size < 3) return null;
  return Math.max(0, findKey(notes).clarity);
}

const DISSONANT = new Set([1, 2, 6, 10, 11]);
/** Share of the notes heard together that form a second, a tritone or a seventh, 0 to 1. */
export function dissonance(notes: Note[]): number | null {
  let pairs = 0;
  let harsh = 0;
  const sorted = [...notes].sort((a, b) => a.time - b.time);
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i];
    for (let j = i + 1; j < sorted.length && sorted[j].time < a.time + a.duration; j++) {
      const b = sorted[j];
      if (b.midi === a.midi) continue;
      pairs++;
      if (DISSONANT.has(Math.abs(a.midi - b.midi) % 12)) harsh++;
    }
  }
  return pairs ? harsh / pairs : null;
}

const MEASURES: Record<MeasureId, (notes: Note[]) => number | null> = { density, register, loudness, pulse, tonality, dissonance };

/** The profile of `notes`, one value a second, each over the last WINDOW seconds. */
export function profile(notes: PlayedNote[], until = Math.max(0, ...notes.map((n) => n.time + n.duration))): Profile {
  const seconds: number[] = [];
  for (let s = 1; s <= Math.ceil(until); s++) seconds.push(s);
  const values = {} as Profile["values"];
  for (const id of Object.keys(MEASURES) as MeasureId[]) values[id] = { 1: [], 2: [] };
  for (const player of [1, 2] as const) {
    const mine = notes.filter((n) => n.player === player);
    for (const s of seconds) {
      const window = mine.filter((n) => n.time < s && n.time >= s - WINDOW);
      for (const id of Object.keys(MEASURES) as MeasureId[]) {
        const v = id === "density" ? density(window) : window.length ? MEASURES[id](window) : null;
        values[id][player].push(v);
      }
    }
  }
  return { seconds, values };
}

export interface Totals {
  notes: number;
  seconds: number;
  density: number;
  low: number;
  high: number;
  mean: number | null;
  loudness: number | null;
  pulse: number | null;
  tonality: number | null;
  key: string;
  dissonance: number | null;
}

/** Values over the whole improvisation, for one player. */
export function totals(notes: PlayedNote[], player: 1 | 2): Totals | null {
  const mine = notes.filter((n) => n.player === player);
  if (!mine.length) return null;
  const start = mine[0].time;
  const end = Math.max(...mine.map((n) => n.time + n.duration));
  const seconds = Math.max(1, end - start);
  // Pulse over the whole piece: the mean of the windows, since tempo may drift.
  const p = profile(mine.map((n) => ({ ...n, player: 1 as const })), end).values.pulse[1].filter((v): v is number => v !== null);
  const k = findKey(mine);
  return {
    notes: mine.length,
    seconds,
    density: mine.length / seconds,
    low: Math.min(...mine.map((n) => n.midi)),
    high: Math.max(...mine.map((n) => n.midi)),
    mean: register(mine),
    loudness: loudness(mine),
    pulse: p.length ? p.reduce((a, b) => a + b, 0) / p.length : null,
    tonality: tonality(mine),
    key: keyName(k),
    dissonance: dissonance(mine),
  };
}

/** A table of the profile, one line a second, for a spreadsheet. */
export function csv(p: Profile, names: [string, string], labels: Record<MeasureId, string>): string {
  const ids = Object.keys(labels) as MeasureId[];
  const head = ["second", ...ids.flatMap((id) => names.map((n) => `${labels[id]} (${n})`))];
  const q = (s: string) => (/[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const rows = p.seconds.map((s, i) => [String(s), ...ids.flatMap((id) => ([1, 2] as const).map((pl) => {
    const v = p.values[id][pl][i];
    return v === null ? "" : String(Math.round(v * 1000) / 1000);
  }))]);
  return [head.map(q).join(","), ...rows.map((r) => r.join(","))].join("\n") + "\n";
}
