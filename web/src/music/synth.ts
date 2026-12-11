// A small piano-like synthesizer for the music tools: notes are played in this page with
// the Web Audio API, without any sound file to download.
import { Midi } from "@tonejs/midi";
import { newAudioContext } from "../audio";

export interface Note {
  /** Seconds from the start. */
  time: number;
  duration: number;
  /** MIDI note number (60 = middle C). */
  midi: number;
  /** 0 to 1. */
  velocity: number;
}

/** The notes of a MIDI file (every track), sorted by time. */
export function notesOfMidi(bytes: ArrayBuffer | Uint8Array): Note[] {
  const midi = new Midi(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
  return midi.tracks
    .flatMap((track) => (track.instrument.percussion ? [] : track.notes.map((n) => ({ time: n.time, duration: n.duration, midi: n.midi, velocity: n.velocity }))))
    .sort((a, b) => a.time - b.time || a.midi - b.midi);
}

export const base64ToBytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

let shared: AudioContext | null = null;
/** One audio context per page, created on the first click (browsers require a gesture). */
export function audio(): AudioContext {
  shared ??= newAudioContext({ latencyHint: "interactive" });
  if (shared.state === "suspended") void shared.resume();
  return shared;
}

const freq = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** One note starting at `at` (audio clock); returns a function that stops it early. */
export function strike(ctx: AudioContext, out: AudioNode, midi: number, velocity: number, at: number, duration: number): () => void {
  const f = freq(midi);
  const gain = ctx.createGain();
  const peak = 0.05 + 0.2 * velocity;
  // A felt-piano envelope: quick attack, decay that is faster for high notes.
  const decay = Math.max(0.6, 3.2 - (midi - 48) * 0.04);
  const end = at + Math.min(duration, decay * 1.5) + 0.25;
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(peak, at + 0.008);
  gain.gain.setTargetAtTime(peak * 0.35, at + 0.01, decay / 3);
  gain.gain.setTargetAtTime(0, at + Math.min(duration, decay * 1.5), 0.08);
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(Math.min(12000, f * (4 + 6 * velocity)), at);
  filter.frequency.setTargetAtTime(f * 2, at, 0.4);
  filter.connect(gain).connect(out);
  const oscillators = [
    [1, "triangle", 1],
    [2, "sine", 0.35],
    [3, "sine", 0.12],
  ].map(([mult, type, level]) => {
    const osc = ctx.createOscillator();
    osc.type = type as OscillatorType;
    osc.frequency.value = f * (mult as number);
    const g = ctx.createGain();
    g.gain.value = level as number;
    osc.connect(g).connect(filter);
    osc.start(at);
    osc.stop(end);
    return osc;
  });
  return () => {
    const now = ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, 0.03);
    for (const o of oscillators) {
      try {
        o.stop(now + 0.2);
      } catch {
        /* already stopped */
      }
    }
  };
}

export interface Playback {
  stop(): void;
  /** Seconds since the start, for highlighting. */
  position(): number;
  done: Promise<void>;
}

/** Plays `notes`; `speed` 1 = as written. Notes are scheduled a little ahead of time. */
export function play(notes: Note[], speed = 1, from = 0): Playback {
  const ctx = audio();
  const out = ctx.createGain();
  out.gain.value = 0.8;
  const comp = ctx.createDynamicsCompressor();
  out.connect(comp).connect(ctx.destination);
  const start = ctx.currentTime + 0.08;
  const queue = notes.filter((n) => n.time >= from);
  const stops: (() => void)[] = [];
  let next = 0;
  let stopped = false;
  let finish!: () => void;
  const done = new Promise<void>((resolve) => (finish = resolve));
  const last = queue.reduce((m, n) => Math.max(m, n.time + n.duration), from);
  const tick = () => {
    if (stopped) return;
    const horizon = ctx.currentTime + 0.3;
    while (next < queue.length && start + (queue[next].time - from) / speed < horizon) {
      const n = queue[next++];
      stops.push(strike(ctx, out, n.midi, n.velocity, start + (n.time - from) / speed, n.duration / speed));
    }
    if (ctx.currentTime > start + (last - from) / speed + 0.3) {
      stopped = true;
      finish();
      return;
    }
    timer = window.setTimeout(tick, 60);
  };
  let timer = window.setTimeout(tick, 0);
  return {
    stop() {
      if (stopped) return;
      stopped = true;
      clearTimeout(timer);
      for (const s of stops) s();
      setTimeout(() => out.disconnect(), 400);
      finish();
    },
    position: () => from + Math.max(0, ctx.currentTime - start) * speed,
    done,
  };
}

/** A MIDI file of `notes` (one track), for download. */
export function midiFile(notes: Note[], bpm = 120, name = ""): Uint8Array {
  const midi = new Midi();
  midi.header.setTempo(bpm);
  const track = midi.addTrack();
  track.name = name;
  for (const n of notes) track.addNote({ midi: n.midi, time: n.time, duration: Math.max(0.01, n.duration), velocity: n.velocity });
  return midi.toArray();
}
