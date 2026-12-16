// Upload the large engine files to R2 when they are not there yet (keys are versioned,
// so an existing key never changes). Run from web/ by .github/workflows/web.yml.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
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

/** Models split by cloudflare/split-onnx.py: source URL -> folder with the graph and weight files. */
const splits = new Map();
async function splitPart(f) {
  if (!splits.has(f.url)) {
    const dir = mkdtempSync(join(tmpdir(), "split-"));
    const response = await fetch(f.url);
    if (!response.ok) throw new Error(`${f.url}: HTTP ${response.status}`);
    const name = f.url.split("/").pop();
    writeFileSync(join(dir, name), Buffer.from(await response.arrayBuffer()));
    execFileSync("python3", [fileURLToPath(new URL("split-onnx.py", import.meta.url)), join(dir, name), join(dir, "out")], { stdio: "inherit" });
    splits.set(f.url, join(dir, "out"));
  }
  const file = join(splits.get(f.url), f.split);
  if (!existsSync(file)) throw new Error(`${f.split} was not made from ${f.url}: the number of weight files changed`);
  return file;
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
    if (f.split) {
      wrangler("r2", "object", "put", object, "--file", await splitPart(f), "--content-type", f.type);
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

for (const dir of splits.values()) rmSync(join(dir, ".."), { recursive: true, force: true });
