#!/usr/bin/env node
// The OpenScore Lieder (CC0, github.com/OpenScore/Lieder) as MusicXML for the score viewer:
// MuseScore 3 (mscore3) converts each .mscx to compressed MusicXML (.mxl), and the files
// are put end to end in one file. The page fetches one song with an HTTP Range request
// on that file, which R2 serves at /tools/engines/<key>.
//
// Writes:
//   <out>/lieder.bin                       the songs, end to end (uploaded by upload-lieder.mjs)
//   web/data/sheet-music/openscore-files.tsv   id, offset, length of each song in it
//   web/data/sheet-music/openscore-blob.txt    its R2 key, then the Lieder commit converted
//
// Nothing is converted when the Lieder repository has not changed since the last run.
// Run by .github/workflows/sheet-music-index.yml:
//   node scripts/sheet-music/lieder.mjs <clone of OpenScore/Lieder> <work folder>
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DATA = fileURLToPath(new URL("../../data/sheet-music/", import.meta.url));
const [repo, out] = process.argv.slice(2).map((p) => resolve(p));
if (!repo || !out) throw new Error("usage: lieder.mjs <Lieder clone> <work folder>");

const commit = execFileSync("git", ["-C", repo, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const blobFile = join(DATA, "openscore-blob.txt");
const [, lastCommit] = existsSync(blobFile) ? readFileSync(blobFile, "utf8").trim().split("\n") : [];
if (lastCommit === commit && !process.env.FORCE) {
  console.log(`Lieder unchanged (${commit}): nothing to convert.`);
  process.exit(0);
}

const jobs = JSON.parse(readFileSync(join(repo, "data/corpus_conversion.json"), "utf8"));
mkdirSync(join(out, "mxl"), { recursive: true });
const songs = jobs
  .map((j) => ({ id: /lc(\d+)\.mscx$/.exec(j.in)?.[1], in: resolve(repo, "data", j.in) }))
  .filter((s) => s.id && existsSync(s.in));
// Ubuntu's mscore3 is 3.2; the scores were saved by 3.6 in the same file format (3.02), but
// 3.2 refuses a newer programVersion, and one refusal stops the whole job. So each score is
// copied with the version it was saved by set to 3.2.3.
mkdirSync(join(out, "src"), { recursive: true });
const job = songs.map((s) => {
  const copy = join(out, "src", `${s.id}.mscx`);
  writeFileSync(copy, readFileSync(s.in, "utf8").replace(/<programVersion>[^<]*<\/programVersion>/, "<programVersion>3.2.3</programVersion>"));
  return { in: copy, out: join(out, "mxl", `${s.id}.mxl`) };
});
// MuseScore stops a job at the first score it cannot read, so songs go in batches of 50,
// and a batch that fails is done again one song at a time; a song that fails alone is left out.
const run = (entries) => {
  writeFileSync(join(out, "job.json"), JSON.stringify(entries));
  execFileSync("mscore3", ["-j", join(out, "job.json")], { stdio: "inherit", env: { ...process.env, QT_QPA_PLATFORM: "offscreen" }, timeout: 3600 * 1000 });
};
for (let i = 0; i < job.length; i += 50) {
  const batch = job.slice(i, i + 50);
  try {
    run(batch);
  } catch {
    for (const entry of batch.filter((e) => !existsSync(e.out))) {
      try { run([entry]); } catch (err) { console.warn(`Left out ${entry.in}: ${err.message.split("\n")[0]}`); }
    }
  }
}

const parts = [];
const rows = [];
let offset = 0;
for (const s of songs.sort((a, b) => Number(a.id) - Number(b.id))) {
  const file = join(out, "mxl", `${s.id}.mxl`);
  if (!existsSync(file) || statSync(file).size < 100) continue;
  const bytes = readFileSync(file);
  parts.push(bytes);
  rows.push(`${s.id}\t${offset}\t${bytes.length}`);
  offset += bytes.length;
}
if (rows.length < songs.length * 0.9) throw new Error(`Only ${rows.length} of ${songs.length} songs converted: keeping the previous files.`);

const blob = Buffer.concat(parts);
const key = `openscore-lieder/${createHash("sha256").update(blob).digest("hex").slice(0, 16)}.bin`;
writeFileSync(join(out, "lieder.bin"), blob);
writeFileSync(join(out, "key.txt"), key);
writeFileSync(join(DATA, "openscore-files.tsv"), `id\toffset\tlength\n${rows.join("\n")}\n`);
writeFileSync(blobFile, `${key}\n${commit}\n`);
console.log(`${rows.length} of ${songs.length} songs, ${(blob.length / 1e6).toFixed(1)} MB: ${key}`);
