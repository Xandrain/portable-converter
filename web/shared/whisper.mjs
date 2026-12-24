// Whisper models, 8-bit ONNX, at a fixed revision: base and small (MIT, OpenAI; exports by
// onnx-community) and, for Luxembourgish, which these two cannot write, the base model
// trained by LuxASR, University of Luxembourg (OpenMDW-1.0; export by Valnivo-labs).
// Read by cloudflare/large-files.mjs (CI copies them to R2) and by the transcribe page.
export const WHISPER = {
  base: { repo: "onnx-community/whisper-base", revision: "1846881b6b3a3024392c1eea3ad983695bc23925" },
  small: { repo: "onnx-community/whisper-small", revision: "36050c46d777d46dc4b5f43f6d90574fc38f8732" },
  lb: { repo: "Valnivo-labs/whisper-base-lb-onnx", revision: "b42579ef4c55733d3c50c75d2c4f925165873403" },
};
