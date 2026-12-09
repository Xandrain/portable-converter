// Upload the large engine files to R2 when they are not there yet (keys are versioned,
// so an existing key never changes). Run from web/ by .github/workflows/web.yml.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { largeFiles } from "./large-files.mjs";

const BUCKET = "universal-converter-engines";
const wrangler = (...args) =>
  execFileSync("npx", ["wrangler", ...args, "--remote", "--config", "cloudflare/wrangler.jsonc"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });

for (const f of largeFiles()) {
  const object = `${BUCKET}/${f.key}`;
  try {
    wrangler("r2", "object", "get", object, "--file", "/dev/null");
    console.log(`present: ${f.key}`);
  } catch {
    console.log(`uploading: ${f.key}`);
    wrangler("r2", "object", "put", object, "--file", fileURLToPath(f.file), "--content-type", f.type);
  }
}
