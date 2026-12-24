import { describe, expect, it } from "vitest";
import { findLanguage, pieces, speaks, type Look } from "../src/tools/speech";

const RATE = 1000;
/** A recording: seconds of sound at a level (0 to 1), one stretch after the other. */
const recording = (...stretches: [seconds: number, level: number][]) =>
  Float32Array.from(stretches.flatMap(([seconds, level]) => Array.from({ length: seconds * RATE }, (_, i) => (i % 2 ? level : -level))));
/** Speech: words with a short pause between them. */
const speech = (seconds: number, level = 0.2) => Array.from({ length: seconds }, (): [number, number][] => [[0.8, level], [0.2, 0.0005]]).flat();
const seconds = (samples: Float32Array) => pieces(samples, RATE).map((piece) => piece.map((at) => at / RATE));

describe("pieces of a recording", () => {
  it("keeps a short recording whole", () => {
    expect(seconds(recording(...speech(20)))).toEqual([[0, 20]]);
    expect(seconds(recording([0.4, 0.2]))).toEqual([[0, 0.4]]);
  });
  it("starts just before the first sound, after a silence or a steady noise", () => {
    expect(seconds(recording([40, 0], ...speech(5)))).toEqual([[39.5, 45]]);
    expect(seconds(recording([40, 0.02], ...speech(5)))).toEqual([[39.5, 45]]);
  });
  it("follows a noise that comes in the middle of a recording", () => {
    const found = seconds(recording(...speech(20), [30, 0], [60, 0.01], ...speech(5)));
    expect(found[0]).toEqual([0, 20.8]);
    expect(found.at(-1)).toEqual([109.5, 115]);
  });
  it("leaves long silences out, not short ones", () => {
    expect(seconds(recording(...speech(5), [2.5, 0], ...speech(5)))).toEqual([[0, 12.5]]);
    expect(seconds(recording(...speech(5), [60, 0], ...speech(5)))).toEqual([[0, 5.8], [64.5, 70]]);
  });
  it("cuts long speech at 30 seconds or before, in its quietest place", () => {
    const cuts = seconds(recording(...speech(24), [1, 0], ...speech(75)));
    expect(cuts[0]).toEqual([0, 24]);
    expect(cuts[1][0]).toBe(24.5);
    for (const [i, [start, end]] of cuts.entries()) {
      expect(end - start).toBeLessThanOrEqual(30);
      if (i > 1) expect(start - cuts[i - 1][1]).toBeLessThan(0.2);
    }
    expect(cuts.at(-1)![1]).toBe(100);
  });
  it("keeps someone who speaks much lower than the others", () => {
    expect(seconds(recording(...speech(5, 0.004), ...speech(5, 0.5)))).toEqual([[0, 10]]);
  });
  it("leaves to Whisper a sound that never changes, and finds none in a silent file", () => {
    expect(seconds(recording([65, 0.1]))).toEqual([[0, 20], [20, 40], [40, 65]]);
    expect(seconds(recording([10, 0]))).toEqual([]);
    expect(seconds(new Float32Array())).toEqual([]);
  });
});

describe("language of a file", () => {
  const look = (nobody: number, ...languages: Look["languages"]): Look => ({ nobody, languages });
  const find = async (...looks: Look[]) => {
    let asked = 0;
    const language = await findLanguage(looks.map(() => false), async (i) => (asked++, looks[i]));
    return [language, asked];
  };
  it("stops at the first piece that leaves no doubt", async () => {
    expect(await find(look(0.02, ["en", 0.01], ["fr", 0.96]), look(0.01, ["de", 0.99]))).toEqual(["fr", 1]);
  });
  it("skips the pieces where nobody speaks", async () => {
    expect(await find(look(0.95, ["en", 0.03]), look(0.9, ["nn", 0.05]), look(0.1, ["de", 0.88]))).toEqual(["de", 3]);
  });
  it("adds up the pieces that are not sure", async () => {
    expect(await find(look(0.4, ["pt", 0.3], ["fr", 0.28]), look(0.2, ["pt", 0.1], ["fr", 0.6]), look(0, ["en", 1]))).toEqual(["fr", 2]);
    expect(await find(look(0.5, ["pt", 0.1], ["fr", 0.4]))).toEqual(["fr", 1]);
  });
  it("lets the words decide over a short piece in which Whisper hesitates", () => {
    const doubt = look(0.72);
    expect(speaks(doubt, true)).toBe(true); // to be written first
    expect(speaks(doubt, true, -0.97)).toBe(true);
    expect(speaks(doubt, true, -1.69)).toBe(false);
    expect(speaks(doubt, false)).toBe(false);
    expect(speaks(look(0.9), true)).toBe(false);
    expect(speaks(look(0.3), false, -3)).toBe(true);
  });
  it("asks the pieces in which it hesitates only when it is sure of no other", async () => {
    const hesitant = look(0.7, ["nn", 0.13], ["fr", 0.02]);
    const sure = look(0.05, ["fr", 0.9], ["nn", 0.01]);
    const found = (looks: Look[]) => findLanguage(looks.map(() => true), async (i) => looks[i]);
    expect(await found([...Array(7).fill(hesitant), sure])).toBe("fr");
    expect(await found([hesitant])).toBe("nn");
  });
  it("finds none when nobody speaks", async () => {
    expect(await find(look(0.95, ["en", 0.03]))).toEqual(["", 1]);
    expect(await find()).toEqual(["", 0]);
  });
});
