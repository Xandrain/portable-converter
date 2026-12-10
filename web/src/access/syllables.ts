// Written syllables of French words, as taught at school and coloured by LireCouleur
// (cho-co-lat, ta-ble, cons-truc-tion): our own rules, not LireCouleur's code.

const VOWELS = "aeiouyàâäéèêëîïôöùûüœæ";
const isVowel = (c: string) => VOWELS.includes(c);
/** Two consonants that start a syllable together. */
const ONSETS = new Set(["bl", "cl", "fl", "gl", "pl", "br", "cr", "dr", "fr", "gr", "pr", "tr", "vr", "ch", "ph", "th", "gn", "qu", "gu"]);

interface Unit {
  text: string;
  vowel: boolean;
}

/** Letters grouped into vowel groups and consonants ("qu", "gu" before e/i count as consonants). */
function units(word: string): Unit[] {
  const lower = word.toLowerCase();
  const out: Unit[] = [];
  for (let i = 0; i < lower.length; i++) {
    const c = lower[i];
    if ((c === "q" || c === "g") && lower[i + 1] === "u" && (c === "q" || "eiyéèêë".includes(lower[i + 2] ?? "")) && isVowel(lower[i + 2] ?? "")) {
      out.push({ text: word.slice(i, i + 2), vowel: false });
      i++;
      continue;
    }
    const vowel = isVowel(c);
    const last = out[out.length - 1];
    // Vowels in a row are one sound (eau, oi, ai), except in a hiatus (thé-â-tre, po-è-te, no-ël).
    const hiatus = last?.vowel && ("éèëïü".includes(c) || last.text.toLowerCase().endsWith("é"));
    if (vowel && last?.vowel && !hiatus) last.text += word[i];
    else out.push({ text: word[i], vowel });
  }
  return out;
}

/** "chocolat" -> ["cho", "co", "lat"]. A word with no vowel is one syllable. */
export function syllables(word: string): string[] {
  const u = units(word);
  const nuclei = u.map((x, i) => (x.vowel ? i : -1)).filter((i) => i >= 0);
  if (nuclei.length < 2) return [word];
  const cuts: number[] = []; // unit index where each syllable after the first starts
  for (let n = 0; n + 1 < nuclei.length; n++) {
    const a = nuclei[n];
    const b = nuclei[n + 1];
    const between = u.slice(a + 1, b).map((x) => x.text.toLowerCase());
    let start = b; // no consonant: the next syllable starts with the vowel
    if (between.length === 1) start = b - 1;
    else if (between.length >= 2) {
      const lastTwo = between.slice(-2).join("");
      const onset = between.length >= 2 && ONSETS.has(lastTwo) && between.slice(-2).every((x) => x.length === 1);
      start = onset ? b - 2 : b - 1;
      // A single unit "ch", "qu"... is already one consonant.
      if (between.at(-1)!.length === 2) start = b - 1;
    }
    cuts.push(start);
  }
  const out: string[] = [];
  let from = 0;
  for (const cut of cuts) {
    out.push(u.slice(from, cut).map((x) => x.text).join(""));
    from = cut;
  }
  out.push(u.slice(from).map((x) => x.text).join(""));
  return out;
}
