// Basic Pitch (Apache-2.0, Spotify) in a worker: a small neural network that finds the
// notes of a recording. The model (900 KB) is a file of this site.
/// <reference lib="webworker" />
import * as tf from "@tensorflow/tfjs";
import { addPitchBendsToNoteEvents, BasicPitch, noteFramesToTime, outputToNotesPoly } from "@spotify/basic-pitch";
import { reason } from "../download";

declare const __BASIC_PITCH_MODEL__: string;

// TensorFlow.js tests `!window`, which throws in a worker: a window that is undefined
// makes it fall back to setTimeout, as intended for workers.
(globalThis as { window?: unknown }).window = undefined;

export type PitchRequest =
  | { type: "analyse"; samples: Float32Array }
  | { type: "notes"; onset: number; frame: number; minFrames: number };

export interface DetectedNote {
  time: number;
  duration: number;
  midi: number;
  velocity: number;
}

export type PitchResponse =
  | { type: "progress"; value: number }
  | { type: "analysed" }
  | { type: "notes"; notes: DetectedNote[] }
  | { type: "error"; message: string };

let model: BasicPitch | null = null;
let frames: number[][] = [];
let onsets: number[][] = [];
let contours: number[][] = [];
const reply = (r: PitchResponse) => (self as unknown as Worker).postMessage(r);

async function backend(): Promise<void> {
  if (tf.getBackend()) return;
  for (const name of ["webgl", "cpu"]) {
    try {
      if (await tf.setBackend(name)) return;
    } catch {
      /* next one */
    }
  }
}

self.onmessage = async (event: MessageEvent<PitchRequest>) => {
  const msg = event.data;
  try {
    if (msg.type === "analyse") {
      await backend();
      model ??= new BasicPitch(__BASIC_PITCH_MODEL__);
      frames = [];
      onsets = [];
      contours = [];
      await model.evaluateModel(
        msg.samples,
        (f, o, c) => {
          frames.push(...f);
          onsets.push(...o);
          contours.push(...c);
        },
        (p) => reply({ type: "progress", value: p }),
      );
      reply({ type: "analysed" });
    } else if (msg.type === "notes") {
      if (!frames.length) return reply({ type: "notes", notes: [] });
      const events = noteFramesToTime(addPitchBendsToNoteEvents(contours, outputToNotesPoly(frames, onsets, msg.onset, msg.frame, msg.minFrames)));
      reply({
        type: "notes",
        notes: events
          .map((n) => ({ time: n.startTimeSeconds, duration: n.durationSeconds, midi: n.pitchMidi, velocity: Math.min(1, Math.max(0.2, n.amplitude)) }))
          .sort((a, b) => a.time - b.time || a.midi - b.midi),
      });
    }
  } catch (error) {
    if (msg.type === "analyse") model = null; // it keeps a download that failed
    reply({ type: "error", message: await reason(error) });
  }
};
