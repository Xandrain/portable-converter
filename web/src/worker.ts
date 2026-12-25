// A Web Worker and the requests it answers, one at a time. However a request ends (answer,
// error in the worker, message that cannot be read, Cancel), its promise settles, and a
// worker that stopped is replaced for the next one: no page waits for a dead worker.
import { errorText } from "./download";
import { isDownload, NO_SCRIPT, Told } from "./errors";

/** Words of an engine that broke down, not of one that refuses a file: it cannot go on. */
export const BROKEN = /unreachable|out of bounds|memory|abort|null function|indirect call|call stack|fetch|import|network/i;

/** The engine says nothing any more, or did not start: its worker was stopped, a new one may do better. */
export class Stuck extends Error {}

/** The error of a worker that stopped. `stopped`: what the person reads when it does not say why. */
export function crash(event: Event, stopped: string): Error {
  const { message } = event as ErrorEvent;
  // A plain event, without any message: the script of the worker was not downloaded.
  return message ? new Error(message) : message === undefined ? new Error(NO_SCRIPT) : new Told(stopped);
}

export interface RunOptions {
  /** Buffers given to the worker instead of copied. */
  transfer?: Transferable[];
  /** Cancel. */
  signal?: AbortSignal;
  /** Ends the worker after the answer: what it used is freed at once. */
  close?: boolean;
  /** The longest time without a message, in ms: past it, the worker is stopped (`Stuck`). */
  silence?: number;
}

export class Runner<Job, Message> {
  private worker: Worker | null = null;
  private turn: Promise<unknown> = Promise.resolve();
  /** Requests without an answer yet. */
  waiting = 0;

  /** `stopped`: what the person reads when the worker stops without a word. */
  constructor(
    private readonly create: () => Worker,
    private readonly stopped: () => string,
  ) {}

  /** `read` gets each message: it returns the result, or nothing to wait for the next message, or throws. */
  run<Result>(job: Job, read: (message: Message) => Result | undefined, options: RunOptions = {}): Promise<Result> {
    this.waiting++;
    const answer = this.turn.then(() => this.send(job, read, options)).finally(() => this.waiting--);
    this.turn = answer.catch(() => {});
    return answer;
  }

  private send<Result>(job: Job, read: (message: Message) => Result | undefined, { transfer = [], signal, close, silence }: RunOptions): Promise<Result> {
    return new Promise((resolve, reject) => {
      signal?.throwIfAborted();
      const worker = (this.worker ??= this.create());
      // Counted second by second: a device that sleeps, or a page in the background, whose
      // timers are slower, only gives the worker more time.
      let quiet = 0;
      const clock = silence && setInterval(() => (quiet += 1000) >= silence && fail(new Stuck("no answer")), 1000);
      const end = (stop?: boolean) => {
        clearInterval(clock);
        signal?.removeEventListener("abort", cancel);
        worker.removeEventListener("messageerror", unreadable);
        worker.onmessage = null;
        if (!stop) return;
        worker.terminate();
        if (this.worker === worker) this.worker = null;
      };
      const fail = (error: unknown, stop = true) => {
        end(stop);
        reject(error);
      };
      const cancel = () => fail(signal!.reason);
      const unreadable = () => fail(new Told(this.stopped()));
      worker.onmessage = ({ data }: MessageEvent<Message>) => {
        quiet = 0;
        try {
          const result = read(data);
          if (result === undefined) return;
          end(close);
          resolve(result);
        } catch (error) {
          // Libraries remember a failed download: only a new worker tries again.
          fail(error, close || error instanceof Stuck || BROKEN.test(errorText(error)) || isDownload(error));
        }
      };
      worker.onerror = (event) => fail(crash(event, this.stopped()));
      worker.addEventListener("messageerror", unreadable); // Chrome has no "onmessageerror" on workers
      signal?.addEventListener("abort", cancel);
      try {
        worker.postMessage(job, transfer);
      } catch (error) {
        fail(error);
      }
    });
  }
}

/** `work`, or a rejection as soon as the person cancels: not every engine can be stopped. */
export function orCancelled<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    work.then(resolve, reject);
    if (signal.aborted) reject(signal.reason);
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
}
