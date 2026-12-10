// Notes played freely (seconds) written as a score (MusicXML): quantized to a grid of
// sixteenth notes, simultaneous notes as chords, split at bar lines with ties, on one
// staff or on a grand staff when the notes cover both clefs.
import type { Note } from "./synth";
import type { Key } from "./theory";

export interface ScoreOptions {
  /** Beats per minute of the beat-type note (eighth notes per minute in 6/8). */
  bpm: number;
  /** Time of a beat, in seconds: the grid is laid from there. */
  phase: number;
  /** Beats per bar (4 for 4/4, 3 for 3/4...) and the beat's note value (4 or 8). */
  beats: number;
  beatType: 4 | 8;
  key: Key;
  /** Keep only the highest note at each moment. */
  melody: boolean;
  title: string;
}

interface Event {
  /** In sixteenth notes from the start of bar 1. */
  start: number;
  length: number;
  pitches: number[];
}

const DIVISIONS = 4; // MusicXML divisions per quarter note: a sixteenth is 1.

/** Sixteenths of each beat: 4 for a quarter-note beat, 2 for an eighth-note beat (6/8). */
const stepsPerBeat = (o: ScoreOptions) => (o.beatType === 8 ? 2 : 4);

/** Notes quantized and grouped into chords, per staff. */
export function events(notes: Note[], o: ScoreOptions, staffOf: (midi: number) => number = () => 1, staff = 1): Event[] {
  const step = 60 / o.bpm / stepsPerBeat(o);
  const mine = notes.filter((n) => staffOf(n.midi) === staff);
  if (!mine.length) return [];
  // Bar 1 starts on the beat at or before the first note.
  const first = notes[0].time;
  const beat = 60 / o.bpm;
  const origin = o.phase + Math.floor((first - o.phase) / beat) * beat;
  const byStart = new Map<number, { pitches: Set<number>; end: number }>();
  for (const n of mine) {
    const start = Math.max(0, Math.round((n.time - origin) / step));
    const end = Math.max(start + 1, Math.round((n.time + n.duration - origin) / step));
    const group = byStart.get(start) ?? { pitches: new Set<number>(), end: start + 1 };
    group.pitches.add(n.midi);
    group.end = Math.max(group.end, end);
    byStart.set(start, group);
  }
  const starts = [...byStart.keys()].sort((a, b) => a - b);
  const out: Event[] = [];
  starts.forEach((start, i) => {
    const group = byStart.get(start)!;
    const next = starts[i + 1] ?? Infinity;
    let pitches = [...group.pitches].sort((a, b) => a - b);
    if (o.melody) pitches = [pitches[pitches.length - 1]];
    out.push({ start, length: Math.max(1, Math.min(group.end, next) - start), pitches });
  });
  return out;
}

// Note values from a whole note down, in sixteenths.
const VALUES: [number, string, boolean][] = [
  [16, "whole", false], [12, "half", true], [8, "half", false], [6, "quarter", true],
  [4, "quarter", false], [3, "eighth", true], [2, "eighth", false], [1, "16th", false],
];

/** A length in sixteenths as written values, longest first, splitting at the beat when long. */
function pieces(length: number, offsetInBar: number, barLength: number, beat: number): number[] {
  const out: number[] = [];
  let left = length;
  let at = offsetInBar;
  while (left > 0) {
    // A note that does not start on a beat stops at the next beat (easier to read).
    const toBeat = at % beat === 0 ? left : Math.min(left, beat - (at % beat));
    const fit = VALUES.find(([v]) => v <= toBeat && at + v <= barLength)?.[0] ?? 1;
    out.push(fit);
    left -= fit;
    at += fit;
  }
  return out;
}

const STEPS_SHARP: [string, number][] = [["C", 0], ["C", 1], ["D", 0], ["D", 1], ["E", 0], ["F", 0], ["F", 1], ["G", 0], ["G", 1], ["A", 0], ["A", 1], ["B", 0]];
const STEPS_FLAT: [string, number][] = [["C", 0], ["D", -1], ["D", 0], ["E", -1], ["E", 0], ["F", 0], ["G", -1], ["G", 0], ["A", -1], ["A", 0], ["B", -1], ["B", 0]];
const ORDER_SHARPS = ["F", "C", "G", "D", "A", "E", "B"];

function keyAlter(step: string, fifths: number): number {
  if (fifths > 0) return ORDER_SHARPS.slice(0, fifths).includes(step) ? 1 : 0;
  if (fifths < 0) return [...ORDER_SHARPS].reverse().slice(0, -fifths).includes(step) ? -1 : 0;
  return 0;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** One staff's notes and rests, bar by bar, as MusicXML <note> elements. */
function staffMeasures(evts: Event[], bars: number, o: ScoreOptions, staff: number, voice: number): string[] {
  const barLength = o.beats * (o.beatType === 8 ? 2 : 4);
  const beat = o.beatType === 8 && o.beats % 3 === 0 ? 6 : stepsPerBeat(o);
  const spelled = o.key.fifths < 0 ? STEPS_FLAT : STEPS_SHARP;
  const measures: string[] = [];
  // Split each event at bar lines (tied), fill the gaps with rests.
  for (let bar = 0; bar < bars; bar++) {
    const from = bar * barLength;
    const to = from + barLength;
    let xml = "";
    let at = from;
    const altered = new Map<string, number>();
    const rest = (length: number) => {
      for (const p of pieces(length, at - from, barLength, beat)) {
        const [, type, dot] = VALUES.find(([v]) => v === p)!;
        const whole = p === barLength;
        xml += `<note><rest${whole ? ' measure="yes"' : ""}/><duration>${p}</duration><voice>${voice}</voice>${whole ? "" : `<type>${type}</type>${dot ? "<dot/>" : ""}`}<staff>${staff}</staff></note>`;
        at += p;
      }
    };
    for (const e of evts) {
      const s = Math.max(e.start, from);
      const end = Math.min(e.start + e.length, to);
      if (end <= from || s >= to) continue;
      if (s > at) rest(s - at);
      const tiedIn = e.start < from;
      const tiedOut = e.start + e.length > to;
      const parts = pieces(end - s, s - from, barLength, beat);
      parts.forEach((p, i) => {
        const [, type, dot] = VALUES.find(([v]) => v === p)!;
        const tieStart = i < parts.length - 1 || tiedOut;
        const tieStop = i > 0 || tiedIn;
        e.pitches.forEach((midi, k) => {
          const [step, alter] = spelled[((midi % 12) + 12) % 12];
          const octave = Math.floor(midi / 12) - 1;
          const slot = `${step}${octave}`;
          const current = altered.get(slot) ?? keyAlter(step, o.key.fifths);
          let accidental = "";
          if (current !== alter && !tieStop) {
            accidental = `<accidental>${alter === 1 ? "sharp" : alter === -1 ? "flat" : "natural"}</accidental>`;
            altered.set(slot, alter);
          }
          const ties = `${tieStop ? '<tie type="stop"/>' : ""}${tieStart ? '<tie type="start"/>' : ""}`;
          const tied = tieStop || tieStart ? `<notations>${tieStop ? '<tied type="stop"/>' : ""}${tieStart ? '<tied type="start"/>' : ""}</notations>` : "";
          xml += `<note>${k > 0 ? "<chord/>" : ""}<pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ""}<octave>${octave}</octave></pitch><duration>${p}</duration>${ties}<voice>${voice}</voice><type>${type}</type>${dot ? "<dot/>" : ""}${accidental}<staff>${staff}</staff>${tied}</note>`;
        });
        at += p;
      });
    }
    if (at < to) rest(to - at);
    measures.push(xml);
  }
  return measures;
}

/** The notes as a MusicXML score (partwise, one part). */
export function toMusicXml(notes: Note[], o: ScoreOptions): string {
  const sorted = [...notes].sort((a, b) => a.time - b.time);
  const low = sorted.filter((n) => n.midi < 60).length;
  const high = sorted.length - low;
  const grand = !o.melody && low > sorted.length * 0.15 && high > sorted.length * 0.15;
  const median = sorted.map((n) => n.midi).sort((a, b) => a - b)[Math.floor(sorted.length / 2)] ?? 60;
  const staffOf = grand ? (m: number) => (m >= 60 ? 1 : 2) : () => 1;
  const staves = grand ? [1, 2] : [1];
  const perStaff = staves.map((s) => events(sorted, o, staffOf, s));
  const barLength = o.beats * (o.beatType === 8 ? 2 : 4);
  const lastStep = Math.max(1, ...perStaff.flat().map((e) => e.start + e.length));
  const bars = Math.ceil(lastStep / barLength);
  const measures = staves.map((s, i) => staffMeasures(perStaff[i], bars, o, s, i === 0 ? 1 : 5));
  const clef = (s: number) => (grand ? (s === 1 ? "<sign>G</sign><line>2</line>" : "<sign>F</sign><line>4</line>") : median < 55 ? "<sign>F</sign><line>4</line>" : "<sign>G</sign><line>2</line>");
  let body = "";
  for (let b = 0; b < bars; b++) {
    const attributes =
      b === 0
        ? `<attributes><divisions>${DIVISIONS}</divisions><key><fifths>${o.key.fifths}</fifths><mode>${o.key.mode}</mode></key><time><beats>${o.beats}</beats><beat-type>${o.beatType}</beat-type></time>${grand ? "<staves>2</staves>" : ""}${staves.map((s) => `<clef number="${s}">${clef(s)}</clef>`).join("")}</attributes><sound tempo="${Math.round(o.beatType === 8 ? o.bpm / 2 : o.bpm)}"/>`
        : "";
    const back = grand ? `<backup><duration>${barLength}</duration></backup>` : "";
    body += `<measure number="${b + 1}">${attributes}${measures[0][b]}${grand ? back + measures[1][b] : ""}</measure>`;
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0"><work><work-title>${esc(o.title)}</work-title></work><part-list><score-part id="P1"><part-name></part-name></score-part></part-list><part id="P1">${body}</part></score-partwise>`;
}
