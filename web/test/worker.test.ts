// Requests to a Web Worker: whatever happens to the worker, the page gets an answer and the
// next file a worker that works.
import { expect, it, vi } from "vitest";
import type { Engine } from "../src/engines/types";
import { NO_SCRIPT, Told } from "../src/errors";
import { JobQueue } from "../src/queue";
import { defaultSettings } from "../src/settings";
import { orCancelled, Runner, Stuck } from "../src/worker";

type Message = { done: string } | { progress: number } | { error: string };

/** A worker that only answers when the test says so. */
class FakeWorker extends EventTarget {
  onmessage: ((e: { data: Message }) => void) | null = null;
  onerror: ((e: { message?: string }) => void) | null = null;
  jobs: string[] = [];
  ended = false;
  postMessage(job: string): void {
    if (job === "not cloneable") throw new Error("could not be cloned");
    this.jobs.push(job);
  }
  terminate(): void {
    this.ended = true;
  }
  say(data: Message): void {
    this.onmessage?.({ data });
  }
}

function setUp() {
  const workers: FakeWorker[] = [];
  const progress: number[] = [];
  const runner = new Runner<string, Message>(() => {
    workers.push(new FakeWorker());
    return workers.at(-1) as unknown as Worker;
  }, () => "The engine stopped.");
  const read = (m: Message): string | undefined => {
    if ("error" in m) throw new Error(m.error);
    if ("done" in m) return m.done;
    progress.push(m.progress);
  };
  const run = (job: string, options = {}) => runner.run(job, read, options);
  return { workers, progress, runner, run };
}
/** Lets the promises settle. */
const soon = () => new Promise((resolve) => setTimeout(resolve));

it("answers one request after the other with the same worker", async () => {
  const { workers, progress, runner, run } = setUp();
  const [a, b] = [run("a"), run("b")];
  await soon();
  expect(workers[0].jobs).toEqual(["a"]);
  expect(runner.waiting).toBe(2);
  workers[0].say({ progress: 0.5 });
  workers[0].say({ done: "A" });
  expect(await a).toBe("A");
  await soon();
  workers[0].say({ done: "B" });
  expect(await b).toBe("B");
  expect(progress).toEqual([0.5]);
  expect(runner.waiting).toBe(0);
  expect(workers).toHaveLength(1);
  expect(workers[0].ended).toBe(false);
});

const CRASHES: [string, (w: FakeWorker) => void, string][] = [
  ["the worker stops without a word", (w) => w.onerror!({ message: "" }), "The engine stopped."],
  ["its script is not downloaded", (w) => w.onerror!({}), NO_SCRIPT],
  ["the worker stops and says why", (w) => w.onerror!({ message: "Uncaught RuntimeError: unreachable" }), "Uncaught RuntimeError: unreachable"],
  ["its message cannot be read", (w) => w.dispatchEvent(new Event("messageerror")), "The engine stopped."],
  ["its engine is not downloaded", (w) => w.say({ error: "could not download Pandoc (HTTP 503)" }), "could not download Pandoc (HTTP 503)"],
  ["its engine broke down", (w) => w.say({ error: "memory access out of bounds" }), "memory access out of bounds"],
];
it.each(CRASHES)("when %s, the file fails and the next one gets a new worker", async (_, crash, message) => {
  const { workers, run } = setUp();
  const [a, b] = [run("a"), run("b")];
  await soon();
  crash(workers[0]);
  await expect(a).rejects.toThrow(message);
  await soon();
  expect(workers[0].ended).toBe(true);
  expect(workers[1].jobs).toEqual(["b"]);
  workers[1].say({ done: "B" });
  expect(await b).toBe("B");
});

it("tells a message for people from the words of an engine", async () => {
  const { workers, run } = setUp();
  const a = run("a");
  await soon();
  workers[0].onerror!({ message: "" });
  await expect(a).rejects.toBeInstanceOf(Told);
});

it("keeps its worker after a file that is refused, or that cannot be sent", async () => {
  const { workers, run } = setUp();
  const a = run("a");
  await soon();
  workers[0].say({ error: "improper image header" });
  await expect(a).rejects.toThrow("improper image header");
  const b = run("b");
  await soon();
  expect(workers).toHaveLength(1);
  workers[0].say({ done: "B" });
  expect(await b).toBe("B");
  await expect(run("not cloneable")).rejects.toThrow("could not be cloned");
});

it("stops at Cancel, and works again after it", async () => {
  const { workers, run } = setUp();
  const cancel = new AbortController();
  const [a, b] = [run("a", { signal: cancel.signal }), run("b", { signal: cancel.signal })];
  await soon();
  cancel.abort();
  await expect(a).rejects.toHaveProperty("name", "AbortError");
  await expect(b).rejects.toHaveProperty("name", "AbortError");
  expect(workers).toHaveLength(1);
  expect(workers[0]).toMatchObject({ ended: true, jobs: ["a"] });
  const c = run("c");
  await soon();
  workers[1].say({ done: "C" });
  expect(await c).toBe("C");
});

it("stops a worker that says nothing for too long, from its own turn on", async () => {
  const { workers, run } = setUp();
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  const [a, b] = [run("a", { silence: 5000 }), run("b", { silence: 5000 })];
  await soon();
  vi.advanceTimersByTime(4000);
  workers[0].say({ progress: 0.5 });
  vi.advanceTimersByTime(4000);
  expect(workers[0].ended).toBe(false);
  vi.advanceTimersByTime(1000);
  await expect(a).rejects.toBeInstanceOf(Stuck);
  await soon();
  expect(workers[0].ended).toBe(true);
  vi.advanceTimersByTime(4000);
  workers[1].say({ done: "B" });
  expect(await b).toBe("B");
  vi.advanceTimersByTime(60_000);
  expect(workers[1].ended).toBe(false);
  vi.useRealTimers();
});

it("ends the worker after the answer when asked to", async () => {
  const { workers, run } = setUp();
  const a = run("a", { close: true });
  await soon();
  workers[0].say({ done: "A" });
  expect(await a).toBe("A");
  expect(workers[0].ended).toBe(true);
});

it("does not wait for a work that is cancelled", async () => {
  const cancel = new AbortController();
  const never = orCancelled(new Promise(() => {}), cancel.signal);
  cancel.abort();
  await expect(never).rejects.toHaveProperty("name", "AbortError");
  await expect(orCancelled(new Promise(() => {}), cancel.signal)).rejects.toHaveProperty("name", "AbortError");
  await expect(orCancelled(Promise.resolve(1), new AbortController().signal)).resolves.toBe(1);
});

it("Cancel ends the jobs of the converter even when their engine never answers", async () => {
  const engine: Engine = { id: "stuck", label: "Stuck", concurrency: 1, convert: () => new Promise(() => {}) };
  const states: string[] = [];
  let queue!: JobQueue;
  await new Promise<void>((finished) => {
    queue = new JobQueue({ changed: (job) => states.push(`${job.task.id} ${job.state}`), output: async () => {}, finished });
    for (const id of [1, 2]) queue.add({ id, file: new File(["x"], "a.jpg"), folder: "", inputFormat: "jpg", outputFormat: "png", settings: defaultSettings() }, engine);
    queue.start();
    setTimeout(() => queue.cancel());
  });
  expect(queue.counts()).toMatchObject({ cancelled: 2, running: 0 });
  expect(states).toEqual(["1 running", "2 cancelled", "1 cancelled"]);
});
