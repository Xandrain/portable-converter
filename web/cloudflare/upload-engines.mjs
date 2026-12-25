// Upload the large engine files to R2 when they are not there yet (keys are versioned,
// so an existing key never changes). Run from web/ by .github/workflows/web.yml.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ENGINES_PATH, largeFiles } from "./large-files.mjs";

const BUCKET = "universal-converter-engines";
const wrangler = (...args) =>
  execFileSync("npx", ["wrangler", ...args, "--remote", "--config", "cloudflare/wrangler.jsonc"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });

/**
 * Asks the live site (a HEAD request, nothing downloaded); if the site cannot answer,
 * reads the object from R2 instead.
 */
async function present(key) {
  try {
    const response = await fetch(`https://haineaux.com${ENGINES_PATH}${key}`, { method: "HEAD" });
    if (response.status === 200) return true;
    if (response.status === 404) return false;
  } catch {
    // fall through
  }
  wrangler("r2", "object", "get", `${BUCKET}/${key}`, "--file", "/dev/null");
  return true;
}

for (const f of largeFiles()) {
  const object = `${BUCKET}/${f.key}`;
  try {
    if (!(await present(f.key))) throw new Error("missing");
    console.log(`present: ${f.key}`);
  } catch {
    console.log(`uploading: ${f.key}`);
    if (f.file) {
      wrangler("r2", "object", "put", object, "--file", fileURLToPath(f.file), "--content-type", f.type);
      continue;
    }
    // Not in npm: download it (models, from a fixed revision).
    const dir = mkdtempSync(join(tmpdir(), "engine-"));
    try {
      const response = await fetch(f.url);
      if (!response.ok) throw new Error(`${f.url}: HTTP ${response.status}`);
      const file = join(dir, "file");
      writeFileSync(file, Buffer.from(await response.arrayBuffer()));
      wrangler("r2", "object", "put", object, "--file", file, "--content-type", f.type);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
}

/**
 * Keys of tools taken off the site, deleted from R2 when still there. A key can leave this
 * list once a deploy has run with it.
 */
const QWEN = "models/onnx-community/Qwen2.5-0.5B-Instruct/22942cb7d7ba4cc81bb4673549ca4d4614469b5e/";
const PIPER = "models/rhasspy/piper-voices/5ec43b186ef915a195d3ddbcfd9916e76c503c3f/";
const REMOVED = [
  // Luxembourgish voice: the version based on Lessac (research use only), replaced on 2026-12-25.
  ...["lb_LU-marylux-medium.onnx", "lb_LU-marylux-medium.onnx.json"].map((f) => PIPER + f),
  // Written by an AI?: local analysis dropped on 2026-12-16, the page only links to online detectors.
  ...["config.json", "generation_config.json", "tokenizer.json", "tokenizer_config.json", "onnx/model_quantized.onnx", "onnx/model_quantized.onnx_data", "onnx/model_quantized.onnx_data_1"].map((f) => QWEN + f),
];
for (const key of REMOVED) {
  let there = true;
  try {
    there = await present(key);
  } catch {
    there = false;
  }
  if (!there) continue;
  console.log(`deleting: ${key}`);
  wrangler("r2", "object", "delete", `${BUCKET}/${key}`);
}
