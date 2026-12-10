// Image descriptions: Florence-2 base, fine-tuned (MIT, Microsoft; ONNX export by
// onnx-community, 8-bit), at a fixed revision. Read by cloudflare/large-files.mjs (CI
// copies the files to R2) and by the alt text page.
export const FLORENCE = { repo: "onnx-community/Florence-2-base-ft", revision: "e88a44eaf3791a35eae0c5a47b3dbcd36e67eb6f" };
export const FLORENCE_FILES = [
  "config.json",
  "generation_config.json",
  "preprocessor_config.json",
  "tokenizer.json",
  "tokenizer_config.json",
  "onnx/embed_tokens_quantized.onnx",
  "onnx/vision_encoder_quantized.onnx",
  "onnx/encoder_model_quantized.onnx",
  "onnx/decoder_model_merged_quantized.onnx",
];
