#!/usr/bin/env node
// Uploads the file of OpenScore Lieder made by lieder.mjs to R2, under its versioned key,
// unless it is already there. Run from web/ by .github/workflows/sheet-music-index.yml
// before the new index files are committed, so the site never points to a missing file.
//   node scripts/sheet-music/upload-lieder.mjs <work folder of lieder.mjs>
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const out = resolve(process.argv[2] ?? "");
if (!existsSync(join(out, "lieder.bin"))) {
  console.log("No new Lieder file: nothing to upload.");
  process.exit(0);
}
const key = readFileSync(join(out, "key.txt"), "utf8").trim();
const head = await fetch(`https://haineaux.com/tools/engines/${key}`, { method: "HEAD" }).catch(() => null);
if (head?.status === 200) {
  console.log(`present: ${key}`);
  process.exit(0);
}
execFileSync(
  "npx",
  ["wrangler", "r2", "object", "put", `universal-converter-engines/${key}`, "--file", join(out, "lieder.bin"), "--content-type", "application/octet-stream", "--remote", "--config", "cloudflare/wrangler.jsonc"],
  { stdio: "inherit" },
);
console.log(`uploaded: ${key}`);
