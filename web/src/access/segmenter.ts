// Live captions: cuts the microphone's sound (16 kHz, mono) into phrases for Whisper.
// While someone speaks, the open phrase is transcribed again every second or so (a draft
// shown greyed); after a pause, or when it gets long, it is transcribed one last time and
// becomes a line of the transcript. Silence is never sent: Whisper invents text in it.

export const RATE = 16000;
const FRAME = 480; // 30 ms

export interface SegmenterOptions {
  /** Silence that ends a phrase, in seconds. */
  pause: number;
  /** Longest phrase, in seconds: longer ones are cut in their quietest moment. */
  longest: number;
  /** Time between two drafts of the open phrase, in seconds. */
  draftEvery: number;
}

export const DEFAULTS: SegmenterOptions = { pause: 0.8, longest: 14, draftEvery: 1 };

/** What to transcribe next: a draft of the open phrase, or a finished phrase. */
export interface Job {
  kind: "draft" | "final";
  audio: Float32Array;
}

/**
 * The next job to transcribe from the waiting ones. Whisper costs about the same for one
 * second of sound as for thirty (it always reads a 30 s window), so finished phrases that
 * have piled up go together in one job: a slow phone catches up instead of falling
 * further behind. Drafts only run when `drafts` is true (a fast enough device); the
 * newest one is the only one worth running. Takes the job and what it replaces out of
 * `queue`.
 */
export function takeNext(queue: Job[], drafts: boolean, maxSeconds = 28): Job | null {
  const finals = queue.filter((j) => j.kind === "final");
  if (finals.length) {
    const taken: Job[] = [];
    let samples = 0;
    const gap = Math.round(RATE * 0.2);
    for (const f of finals) {
      if (taken.length && samples + gap + f.audio.length > maxSeconds * RATE) break;
      samples += (taken.length ? gap : 0) + f.audio.length;
      taken.push(f);
    }
    const last = queue.indexOf(taken.at(-1)!);
    // Drafts older than the last phrase taken are out of date.
    for (let i = last; i >= 0; i--) if (queue[i].kind === "draft" || taken.includes(queue[i])) queue.splice(i, 1);
    if (taken.length === 1) return taken[0];
    const audio = new Float32Array(samples);
    let at = 0;
    for (const t of taken) {
      audio.set(t.audio, at);
      at += t.audio.length + gap;
    }
    return { kind: "final", audio };
  }
  const draft = queue.at(-1);
  queue.length = 0;
  return drafts && draft ? draft : null;
}

export class Segmenter {
  private buffer = new Float32Array(RATE * 30);
  private length = 0;
  /** Samples of the open phrase that are speech, and where the last speech ended. */
  private speech = 0;
  private lastSpeechEnd = 0;
  private draftedAt = 0;
  private floor = 0.004;
  private partial = new Float32Array(0);

  constructor(private readonly options: SegmenterOptions = DEFAULTS) {}

  /** Adds sound; returns true when a frame of it was speech. */
  push(samples: Float32Array): boolean {
    let heard = false;
    let data = samples;
    if (this.partial.length) {
      data = new Float32Array(this.partial.length + samples.length);
      data.set(this.partial);
      data.set(samples, this.partial.length);
    }
    let at = 0;
    for (; at + FRAME <= data.length; at += FRAME) {
      const frame = data.subarray(at, at + FRAME);
      if (this.frame(frame)) heard = true;
    }
    this.partial = data.slice(at);
    return heard;
  }

  private frame(frame: Float32Array): boolean {
    let sum = 0;
    for (const v of frame) sum += v * v;
    const rms = Math.sqrt(sum / frame.length);
    // The noise floor follows the quietest frames quickly and the loud ones slowly.
    this.floor = rms < this.floor ? this.floor * 0.9 + rms * 0.1 : this.floor * 0.999 + rms * 0.001;
    const isSpeech = rms > Math.max(0.008, this.floor * 3);
    this.append(frame);
    if (isSpeech) {
      this.speech += frame.length;
      this.lastSpeechEnd = this.length;
    } else if (this.speech === 0 && this.length > RATE * 0.5) {
      // Nobody speaks: keep only the last half second, so a phrase starts with its first word.
      this.drop(this.length - RATE * 0.5);
    }
    return isSpeech;
  }

  private append(frame: Float32Array): void {
    if (this.length + frame.length > this.buffer.length) {
      const bigger = new Float32Array(this.buffer.length * 2);
      bigger.set(this.buffer.subarray(0, this.length));
      this.buffer = bigger;
    }
    this.buffer.set(frame, this.length);
    this.length += frame.length;
  }

  private drop(samples: number): void {
    this.buffer.copyWithin(0, samples, this.length);
    this.length -= samples;
    this.lastSpeechEnd = Math.max(0, this.lastSpeechEnd - samples);
    this.draftedAt = Math.max(0, this.draftedAt - samples);
  }

  /** Seconds of the open phrase. */
  get open(): number {
    return this.length / RATE;
  }

  /**
   * What to transcribe now, if anything. A final phrase leaves the segmenter: the next
   * phrase starts after it.
   */
  next(): Job | null {
    const { pause, longest, draftEvery } = this.options;
    // A quarter of a second of speech at least: a cough or a door is not a phrase.
    const spoken = this.speech >= RATE * 0.25;
    if (!spoken) return null;
    const silence = (this.length - this.lastSpeechEnd) / RATE;
    if (silence >= pause) return this.cut(Math.min(this.length, this.lastSpeechEnd + Math.round(RATE * 0.3)));
    if (this.length >= longest * RATE) return this.cut(this.quietest());
    if (this.length - this.draftedAt >= draftEvery * RATE) {
      this.draftedAt = this.length;
      return { kind: "draft", audio: this.buffer.slice(0, this.length) };
    }
    return null;
  }

  /** The rest of the open phrase, when the captions stop. */
  flush(): Job | null {
    if (this.speech < RATE * 0.25) return null;
    return this.cut(this.length);
  }

  private cut(end: number): Job {
    const audio = this.buffer.slice(0, end);
    this.drop(end);
    this.speech = 0;
    this.draftedAt = 0;
    // What follows the cut may already be speech (a long phrase cut in its middle).
    for (let at = 0; at + FRAME <= this.length; at += FRAME) {
      let sum = 0;
      for (let i = at; i < at + FRAME; i++) sum += this.buffer[i] * this.buffer[i];
      if (Math.sqrt(sum / FRAME) > Math.max(0.008, this.floor * 3)) (this.speech += FRAME), (this.lastSpeechEnd = at + FRAME);
    }
    return { kind: "final", audio };
  }

  /** The quietest 100 ms of the last 4 seconds: where a long phrase is cut. */
  private quietest(): number {
    const block = RATE / 10;
    let best = this.length;
    let quietest = Infinity;
    for (let at = Math.max(block, this.length - 4 * RATE); at + block <= this.length; at += block / 2) {
      let energy = 0;
      for (let i = at; i < at + block; i++) energy += this.buffer[i] * this.buffer[i];
      if (energy < quietest) (quietest = energy), (best = at + block / 2);
    }
    return Math.round(best);
  }
}

/**
 * What Whisper writes when it hears no words (music, breath, background noise): film
 * subtitle credits and sound labels it learned from its training data. Dropped.
 */
const INVENTED = [
  /^\W*$/,
  /^[\s(\[*♪]*(music|musique|musik|applause|applaudissements|applaus|silence|stille|rires|laughter|lachen|bruit|noise)[\s)\]*♪.]*$/i,
  /sous-titr(age|es|é)/i,
  /amara\.org/i,
  /untertitel (im auftrag|der amara|von stephanie)/i,
  /^(merci( beaucoup)?|thank you\.?|thanks for watching!?|danke\.?|vielen dank\.?)[.!]*$/i,
  /merci d'avoir regardé/i,
  /thanks for watching/i,
  /abonnez-vous|subscribe to/i,
];

/** The text Whisper heard, or "" when it is one of its usual inventions. */
export function cleanCaption(text: string, wholeSentenceOnly = true): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (!t) return "";
  for (const r of INVENTED) {
    if (r.test(t) && (wholeSentenceOnly ? t.length < 80 : true)) return "";
  }
  return t;
}

/** Turns sound at `from` Hz into 16 kHz: the mean of the samples each output covers. */
export class Resampler {
  private carry = 0;
  private acc = 0;
  private n = 0;
  constructor(private readonly from: number) {}

  push(input: Float32Array): Float32Array {
    const step = this.from / RATE;
    const out: number[] = [];
    for (const v of input) {
      this.acc += v;
      this.n++;
      this.carry += 1;
      if (this.carry >= step) {
        out.push(this.acc / this.n);
        this.carry -= step;
        this.acc = 0;
        this.n = 0;
      }
    }
    return Float32Array.from(out);
  }
}
