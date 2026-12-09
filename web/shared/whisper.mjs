// Whisper models (MIT, OpenAI; ONNX exports by onnx-community), at a fixed revision.
// Read by cloudflare/large-files.mjs (CI copies them to R2) and by the transcribe page.
export const WHISPER = {
  base: { repo: "onnx-community/whisper-base", revision: "1846881b6b3a3024392c1eea3ad983695bc23925" },
  small: { repo: "onnx-community/whisper-small", revision: "36050c46d777d46dc4b5f43f6d90574fc38f8732" },
};
