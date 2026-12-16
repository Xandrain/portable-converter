import { describe, expect, it } from "vitest";
import { cleanCaption, RATE, Resampler, Segmenter, takeNext, type Job } from "../src/access/segmenter";

/** Quiet noise, or a tone in syllables of 180 ms standing in for a voice. */
const sound = (seconds: number, loud: boolean) => {
  const out = new Float32Array(Math.round(seconds * RATE));
  for (let i = 0; i < out.length; i++) out[i] = loud && (i % 4000) < 2880 ? 0.2 * Math.sin((i / RATE) * 2 * Math.PI * 220) : (Math.random() - 0.5) * 0.002;
  return out;
};

function feed(seg: Segmenter, audio: Float32Array): Job[] {
  const jobs: Job[] = [];
  for (let at = 0; at < audio.length; at += 1600) {
    seg.push(audio.subarray(at, at + 1600));
    const j = seg.next();
    if (j) jobs.push(j);
  }
  return jobs;
}

describe("live captions segmenter", () => {
  it("sends nothing while nobody speaks", () => {
    const seg = new Segmenter();
    expect(feed(seg, sound(5, false))).toEqual([]);
    expect(seg.open).toBeLessThanOrEqual(0.6);
  });

  it("drafts a phrase while it is spoken, then sends it whole after a pause", () => {
    const seg = new Segmenter();
    const jobs = [...feed(seg, sound(1, false)), ...feed(seg, sound(2.5, true)), ...feed(seg, sound(1.5, false))];
    const drafts = jobs.filter((j) => j.kind === "draft");
    const finals = jobs.filter((j) => j.kind === "final");
    expect(drafts.length).toBeGreaterThanOrEqual(2);
    expect(finals).toHaveLength(1);
    const seconds = finals[0].audio.length / RATE;
    expect(seconds).toBeGreaterThan(2.5);
    expect(seconds).toBeLessThan(3.6);
    expect(seg.flush()).toBeNull();
  });

  it("cuts a long phrase without waiting for a pause", () => {
    const seg = new Segmenter();
    const finals = feed(seg, sound(30, true)).filter((j) => j.kind === "final");
    expect(finals.length).toBeGreaterThanOrEqual(2);
    for (const f of finals) expect(f.audio.length / RATE).toBeLessThanOrEqual(14.1);
    expect(seg.flush()?.kind).toBe("final");
  });

  it("drops what Whisper invents in silence", () => {
    expect(cleanCaption("Sous-titrage ST' 501")).toBe("");
    expect(cleanCaption(" Merci d'avoir regardé cette vidéo ! ")).toBe("");
    expect(cleanCaption("[Musique]")).toBe("");
    expect(cleanCaption("Untertitel im Auftrag des ZDF, 2021")).toBe("");
    expect(cleanCaption("Thank you.")).toBe("");
    expect(cleanCaption("  Wir treffen uns um  drei Uhr. ")).toBe("Wir treffen uns um drei Uhr.");
  });

  it("resamples 48 kHz to 16 kHz", () => {
    const r = new Resampler(48000);
    const out = r.push(new Float32Array(48000).fill(0.5));
    expect(out.length).toBe(16000);
    expect(out[100]).toBeCloseTo(0.5);
  });
});

describe("takeNext", () => {
  const job = (kind: "draft" | "final", seconds: number, value = 0.1): Job => ({ kind, audio: new Float32Array(Math.round(seconds * RATE)).fill(value) });
  it("joins the finished phrases that piled up", () => {
    const queue = [job("final", 3), job("draft", 1), job("final", 4), job("draft", 2)];
    const next = takeNext(queue, true)!;
    expect(next.kind).toBe("final");
    expect(next.audio.length).toBe(Math.round(7.2 * RATE));
    expect(queue.map((j) => j.kind)).toEqual(["draft"]);
  });
  it("keeps under the 30 s window", () => {
    const queue = [job("final", 14), job("final", 14), job("final", 5)];
    expect(takeNext(queue, true)!.audio.length).toBe(Math.round(14 * RATE));
    expect(queue.length).toBe(2);
  });
  it("runs only the newest draft, and none on a slow device", () => {
    const a = job("draft", 1), b = job("draft", 2);
    expect(takeNext([a, b], true)).toBe(b);
    const queue = [job("draft", 1)];
    expect(takeNext(queue, false)).toBeNull();
    expect(queue.length).toBe(0);
  });
});
