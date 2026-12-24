// Some Piper voices (Thorsten, Siwis) learned "aɪ", "aʊ", "ɔɪ", "eɪ" and "oʊ" as one sound
// each. The phonemizer gives them as two, which the voice then says apart: "drei Eier" is
// heard as "der Ei-Eier". The pairs and their ids are in the voice's own settings file.
export interface Clusters {
  vowel_clusters?: [string, string][];
  phoneme_id_map?: Record<string, number[]>;
}

const PAD = 0;

/** `ids` with each learned pair sent as one sound. Each sound is followed by a pad. */
export function mergeClusters(ids: number[], voice: Clusters): number[] {
  const map = voice.phoneme_id_map ?? {};
  const single = new Map<string, number>();
  for (const [a, b] of voice.vowel_clusters ?? []) if (map[a] && map[b] && map[a + b]) single.set(`${map[a][0]} ${map[b][0]}`, map[a + b][0]);
  if (!single.size) return ids;
  const out: number[] = [];
  for (let i = 0; i < ids.length; ) {
    const one = ids[i + 1] === PAD ? single.get(`${ids[i]} ${ids[i + 2]}`) : undefined;
    out.push(one ?? ids[i]);
    i += one === undefined ? 1 : 3;
  }
  return out;
}
