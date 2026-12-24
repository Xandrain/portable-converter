// What Whisper gets of a recording, and the language of a file.

/** What Whisper's first look at a piece says: how likely it is that nobody speaks, and each language. */
export interface Look {
  nobody: number;
  languages: [code: string, likelihood: number][];
}

/** Above this, nobody speaks: the limit of OpenAI's own program. */
const NOBODY = 0.6;
/**
 * A piece of a few seconds is mostly padding, and Whisper base, not the other models, hesitates
 * over real words in it. Up to DOUBT the words it writes decide, as in OpenAI's program: their
 * mean log-probability was measured at -1 and above for short sentences, at -1.7 and under for
 * short noises.
 */
export const SHORT = 5;
const DOUBT = 0.85;
const LIKELY = -1.3;
/** From this on, no other piece is looked at to know the language. */
const SURE = 0.8;

/**
 * The pieces of a recording to give to Whisper, which hears 30 seconds at a time: [start, end]
 * in samples. A piece starts with a sound, because silence or noise before the first words
 * makes Whisper skip sentences and invent others. Silences of 3 seconds and more are left
 * out, and longer speech is cut in the quietest place of the last 10 seconds. None when the
 * recording has no sound at all.
 */
export function pieces(samples: Float32Array, rate: number): [start: number, end: number][] {
  const block = Math.round(rate / 10); // everything below counts in tenths of a second
  const levels: number[] = [];
  for (let at = 0; at < samples.length; at += block) {
    const end = Math.min(at + block, samples.length);
    let energy = 0;
    for (let i = at; i < end; i++) energy += samples[i] * samples[i];
    levels.push(energy / (end - at));
  }
  const loudest = levels.reduce((a, b) => Math.max(a, b), 0);
  if (loudest < 1e-9) return [];
  // A sound is 8 dB over the background, and at most 50 dB under the loudest. The background is
  // the quietest tenth of the 30 seconds around, because it changes during a long recording.
  const heard: boolean[] = [];
  for (let from = 0; from < levels.length; from += 100) {
    const around = levels.slice(Math.max(0, from - 100), from + 200).sort((a, b) => a - b);
    const limit = Math.max(6 * around[Math.floor(around.length / 10)], loudest / 1e5);
    heard.push(...levels.slice(from, from + 100).map((level) => level > limit));
  }
  // The same level all along: Whisper says whether someone speaks.
  if (!heard.includes(true)) heard.fill(true);

  const found: [number, number][] = [];
  const total = levels.length;
  for (let from = heard.indexOf(true); from >= 0; from = heard.indexOf(true, from)) {
    // Half a second before the sound and one second after: words start and end softly.
    const start = Math.max(from - 5, (found.at(-1)?.[1] ?? 0) / block);
    let last = from;
    let at = from;
    for (; at < total && at < start + 300 && at - last < 30; at++) if (heard[at]) last = at;
    if (at === start + 300 && at < total) {
      at = start + 200;
      for (let i = at; i < start + 300; i++) if (levels[i] < levels[at]) at = i;
    } else at = Math.min(total, last + 11);
    found.push([start * block, Math.min(at * block, samples.length)]);
    from = at;
  }
  return found;
}

/** Whether someone may speak in a piece and, once its words are written, whether they are real. */
export const speaks = ({ nobody }: Look, hesitant: boolean, likelihood = 0) =>
  nobody <= NOBODY || (hesitant && nobody <= DOUBT && likelihood > LIKELY);

/**
 * One language for the whole file: the likeliest over the first pieces where someone speaks,
 * until it is sure. "" when nobody speaks. `hesitant` says over which pieces Whisper hesitates.
 */
export async function findLanguage(hesitant: boolean[], look: (piece: number) => Promise<Look>): Promise<string> {
  const heard: Look[] = [];
  // These pieces count only when it is sure of no other.
  for (const likelihood of [-Infinity, 0]) {
    const sums = new Map<string, number>();
    let best = "";
    for (let piece = 0; piece < hesitant.length && (sums.get(best) ?? 0) < SURE; piece++) {
      heard[piece] ??= await look(piece);
      if (!speaks(heard[piece], hesitant[piece], likelihood)) continue;
      for (const [code, chance] of heard[piece].languages) {
        sums.set(code, (sums.get(code) ?? 0) + chance);
        if (sums.get(code)! > (sums.get(best) ?? 0)) best = code;
      }
    }
    if (best) return best;
  }
  return "";
}
