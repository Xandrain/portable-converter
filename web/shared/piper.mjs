// Piper voices (rhasspy/piper-voices on Hugging Face) at a fixed revision. Read by
// cloudflare/large-files.mjs (CI copies them to R2) and by the read-aloud page. Each voice
// is a VITS model (.onnx, about 63 MB) and its settings (.onnx.json).
export const PIPER_REPO = "rhasspy/piper-voices";
export const PIPER_REVISION = "5ec43b186ef915a195d3ddbcfd9916e76c503c3f";

/** In the order of the voice menu. `license` is the license of the voice's recordings. */
export const VOICES = [
  { id: "fr_FR-siwis-medium", lang: "fr", name: "Siwis", path: "fr/fr_FR/siwis/medium", bytes: 63221984, license: "CC BY 4.0 (SIWIS French Speech Synthesis Database)" },
  { id: "de_DE-thorsten-medium", lang: "de", name: "Thorsten", path: "de/de_DE/thorsten/medium", bytes: 63221984, license: "CC0 (Thorsten-Voice dataset)" },
  { id: "en_US-ljspeech-medium", lang: "en", name: "LJ", path: "en/en_US/ljspeech/medium", bytes: 63531379, license: "public domain (LJ Speech dataset)" },
  { id: "lb_LU-marylux-medium", lang: "lb", name: "Marylux", path: "lb/lb_LU/marylux/medium", bytes: 63201294, license: "CC BY-NC-SA 4.0 (MaryLux dataset)" },
];

/** Where CI downloads a voice file from, and its R2 key under /tools/engines/. */
export const voiceFile = (voice, ext) => ({
  url: `https://huggingface.co/${PIPER_REPO}/resolve/${PIPER_REVISION}/${voice.path}/${voice.id}${ext}`,
  key: `models/${PIPER_REPO}/${PIPER_REVISION}/${voice.id}${ext}`,
});
