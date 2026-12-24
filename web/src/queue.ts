// Batch job queue: runs tasks with their engine, a few at a time per engine, and
// reports each job's state and progress. Mirrors jobs.py of the desktop app.
import { type Engine, type OutputFile, type Task } from "./engines/types";
import { t, tn } from "./i18n";
import { Told } from "./errors";
import { orCancelled } from "./worker";

export type JobState = "pending" | "running" | "done" | "failed" | "cancelled";

export const STATE_LABELS: Record<JobState, string> = {
  pending: t("Waiting"),
  running: t("Converting"),
  done: t("Done"),
  failed: t("Failed"),
  cancelled: t("Cancelled"),
};

export interface Job {
  task: Task;
  engine: Engine;
  state: JobState;
  progress: number | null;
  error?: string;
  /** What was thrown: tells a message written for people from an engine's own words. */
  cause?: unknown;
  outputs?: OutputFile[];
}

export interface QueueEvents {
  /** Awaited before each job starts. */
  ready?(): Promise<void>;
  /** A job changed state or progress. */
  changed(job: Job): void;
  /** A job finished successfully: store its outputs (they are released afterwards). */
  output(job: Job, outputs: OutputFile[]): Promise<void>;
  /** Every job has finished, failed or been cancelled. */
  finished(): void;
}

/** "3 converted (folder Photos), 1 failed." Only what happened is said. `folder`: where the files went, if chosen. */
export function summaryText({ done, failed, cancelled }: Record<JobState, number>, folder = ""): string {
  const parts = [
    done ? tn(done, "{n} converted", "{n} converted") + (folder && ` (${folder})`) : "",
    failed ? tn(failed, "{n} failed", "{n} failed") : "",
    cancelled ? tn(cancelled, "{n} cancelled", "{n} cancelled") : "",
  ];
  return `${parts.filter(Boolean).join(", ")}.`;
}

export class JobQueue {
  readonly jobs: Job[] = [];
  private readonly controllers = new Map<number, AbortController>();
  private running = false;

  constructor(private readonly events: QueueEvents) {}

  add(task: Task, engine: Engine): Job {
    const job: Job = { task, engine, state: "pending", progress: 0 };
    this.jobs.push(job);
    return job;
  }

  get isRunning(): boolean {
    return this.running;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.schedule();
  }

  cancel(): void {
    for (const job of this.jobs) {
      if (job.state === "pending") this.set(job, "cancelled");
    }
    for (const controller of this.controllers.values()) controller.abort();
  }

  counts(): Record<JobState, number> {
    const counts = { pending: 0, running: 0, done: 0, failed: 0, cancelled: 0 };
    for (const job of this.jobs) counts[job.state]++;
    return counts;
  }

  private set(job: Job, state: JobState, error?: string): void {
    job.state = state;
    if (error !== undefined) job.error = error;
    if (state === "done") job.progress = 1;
    this.events.changed(job);
  }

  private schedule(): void {
    const busy = new Map<string, number>();
    for (const job of this.jobs) {
      if (job.state === "running") busy.set(job.engine.id, (busy.get(job.engine.id) ?? 0) + 1);
    }
    for (const job of this.jobs) {
      if (job.state !== "pending") continue;
      const used = busy.get(job.engine.id) ?? 0;
      if (used >= job.engine.concurrency) continue;
      busy.set(job.engine.id, used + 1);
      void this.run(job);
    }
    if (this.running && !this.jobs.some((j) => j.state === "pending" || j.state === "running")) {
      this.running = false;
      this.events.finished();
    }
  }

  private async run(job: Job): Promise<void> {
    const controller = new AbortController();
    this.controllers.set(job.task.id, controller);
    this.set(job, "running");
    try {
      await this.events.ready?.();
      controller.signal.throwIfAborted();
      const work = job.engine.convert(job.task, {
        signal: controller.signal,
        progress: (value) => {
          if (job.state !== "running") return;
          job.progress = value;
          this.events.changed(job);
        },
      });
      // Cancel ends the job even when its engine never answers.
      const outputs = await orCancelled(work, controller.signal);
      if (!outputs.length) throw new Told(t("The engine produced no file."));
      await this.events.output(job, outputs);
      this.set(job, "done");
    } catch (err) {
      if (controller.signal.aborted) this.set(job, "cancelled");
      else {
        job.cause = err;
        this.set(job, "failed", err instanceof Error ? err.message : String(err));
      }
    } finally {
      this.controllers.delete(job.task.id);
      this.schedule();
    }
  }
}
