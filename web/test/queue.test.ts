import { describe, expect, it } from "vitest";
import type { Engine, Task } from "../src/engines/types";
import { outputPaths } from "../src/output";
import { JobQueue, summaryText } from "../src/queue";
import { defaultSettings } from "../src/settings";

function task(id: number, name: string, folder = "", output = "png"): Task {
  return { id, file: new File(["x"], name), folder, inputFormat: "jpg", outputFormat: output, settings: defaultSettings() };
}

function fakeEngine(concurrency: number, fail?: string): Engine & { peak: number } {
  let running = 0;
  const engine = {
    id: "fake",
    label: "Fake",
    concurrency,
    peak: 0,
    async convert(t: Task) {
      running++;
      engine.peak = Math.max(engine.peak, running);
      await new Promise((r) => setTimeout(r, 5));
      running--;
      if (t.file.name === fail) throw new Error("broken file");
      return [{ name: "out", data: new Blob(["y"]) }];
    },
  };
  return engine;
}

it("runs every job with the engine's concurrency and reports failures", async () => {
  const engine = fakeEngine(2, "b.jpg");
  const written: string[] = [];
  let finished!: () => void;
  const done = new Promise<void>((resolve) => (finished = resolve));
  const queue = new JobQueue({
    changed() {},
    async output(job) {
      written.push(job.task.file.name);
    },
    finished: () => finished(),
  });
  for (const [i, name] of ["a.jpg", "b.jpg", "c.jpg", "d.jpg"].entries()) queue.add(task(i, name), engine);
  queue.start();
  await done;
  expect(queue.counts()).toMatchObject({ done: 3, failed: 1 });
  expect(queue.jobs[1].error).toBe("broken file");
  expect(engine.peak).toBe(2);
  expect(written.sort()).toEqual(["a.jpg", "c.jpg", "d.jpg"]);
});

it("names outputs after the source, without clashes", () => {
  const used = new Set<string>();
  const one = [{ name: "x", data: new Blob() }];
  expect(outputPaths(task(1, "photo.jpg"), one, used)).toEqual(["photo.png"]);
  expect(outputPaths(task(2, "photo.jpeg"), one, used)).toEqual(["photo (2).png"]);
  expect(outputPaths(task(3, "a.jpg", "Trip/Day 1"), one, used)).toEqual(["Trip/Day 1/a.png"]);
  const pages = [{ name: "page-1.png", data: new Blob() }, { name: "page-2.png", data: new Blob() }];
  expect(outputPaths(task(4, "doc.pdf"), pages, used)).toEqual(["doc/page-1.png", "doc/page-2.png"]);
});

describe("the end of a conversion, in one sentence", () => {
  const counts = (done: number, failed: number, cancelled: number) => ({ pending: 0, running: 0, done, failed, cancelled });
  it.each([
    [counts(3, 0, 0), "", "3 converted."],
    [counts(0, 1, 0), "", "1 failed."],
    [counts(3, 1, 0), "", "3 converted, 1 failed."],
    [counts(1, 0, 2), "", "1 converted, 2 cancelled."],
    [counts(0, 0, 2), "", "2 cancelled."],
    [counts(2, 1, 1), "folder Photos", "2 converted (folder Photos), 1 failed, 1 cancelled."],
    [counts(0, 2, 0), "folder Photos", "2 failed."],
  ])("%j %s", (c, folder, text) => expect(summaryText(c, folder)).toBe(text));
});
