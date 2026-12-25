// A score on the page: Verovio engraves it (verovio.worker.ts), this module shows the
// pages, plays them with the built-in synthesizer and highlights the notes being played.
import type { ScoreRequest, ScoreResponse } from "./verovio.worker";
import { t } from "../i18n";
import { crash } from "../worker";
import { base64ToBytes, notesOfMidi, play, type Note, type Playback } from "./synth";

type Pending = { resolve: (r: ScoreResponse) => void; reject: (e: Error) => void };
type Without<T, K extends string> = T extends unknown ? Omit<T, K> : never;

export class ScoreEngine {
  private worker: Worker | null = null;
  private pending = new Map<number, Pending>();
  private ids = 0;

  private get w(): Worker {
    if (this.worker) return this.worker;
    const worker = (this.worker = new Worker(new URL("./verovio.worker.ts", import.meta.url), { type: "module" }));
    worker.onmessage = (e: MessageEvent<ScoreResponse>) => {
      const p = this.pending.get(e.data.id);
      if (!p) return;
      this.pending.delete(e.data.id);
      if (e.data.type === "error") p.reject(new Error(e.data.message));
      else p.resolve(e.data);
    };
    const dead = (event: Event) => {
      // The next score gets a new worker.
      worker.terminate();
      this.worker = null;
      for (const p of this.pending.values()) p.reject(crash(event, t("The score engine stopped.")));
      this.pending.clear();
    };
    worker.onerror = dead;
    worker.addEventListener("messageerror", () => dead(new ErrorEvent("error")));
    return worker;
  }

  ask<T extends ScoreResponse["type"]>(msg: Without<ScoreRequest, "id">): Promise<Extract<ScoreResponse, { type: T }>> {
    const id = ++this.ids;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (r: ScoreResponse) => void, reject });
      this.w.postMessage({ ...msg, id });
    });
  }
}

export interface Loaded {
  key: string;
  title: string;
}

/** Engraves into `stage` and plays. One score at a time. */
export class ScoreView {
  readonly engine = new ScoreEngine();
  zoom = 40;
  private notes: Note[] = [];
  private timemap: { tstamp: number; on?: string[]; off?: string[] }[] = [];
  private playback: Playback | null = null;
  private frame = 0;
  private lit = new Set<Element>();
  private loaded = false;
  onStop: () => void = () => {};

  constructor(private stage: HTMLElement) {
    let width = 0;
    new ResizeObserver(() => {
      const w = Math.round(this.stage.clientWidth);
      if (!this.loaded || Math.abs(w - width) < 40) return;
      width = w;
      void this.render();
    }).observe(stage);
  }

  async load(data: string | ArrayBuffer, transpose = ""): Promise<Loaded> {
    this.stop();
    const r = await this.engine.ask<"loaded">({ type: "load", data, transpose });
    this.loaded = true;
    this.notes = [];
    this.timemap = [];
    await this.render();
    return { key: r.key, title: r.title };
  }

  async render(): Promise<void> {
    const width = Math.max(320, this.stage.clientWidth);
    const r = await this.engine.ask<"pages">({ type: "render", width, zoom: this.zoom });
    if (!this.loaded) return;
    this.stage.replaceChildren(...r.svgs.map((svg) => svgPage(svg)));
    this.lit.clear();
  }

  /** Nothing is open any more: a change of width does not bring the last score back. */
  clear(): void {
    this.stop();
    this.loaded = false;
    this.stage.replaceChildren();
  }

  /** Pages laid out for A4 paper, in `target` (shown only when printing). */
  async renderPrint(target: HTMLElement): Promise<void> {
    const r = await this.engine.ask<"pages">({ type: "render", width: 0, zoom: Math.round(this.zoom * 0.9), print: true });
    target.replaceChildren(...r.svgs.map((svg) => svgPage(svg)));
    await this.render();
  }

  async midi(): Promise<Uint8Array> {
    return base64ToBytes((await this.engine.ask<"midi">({ type: "midi" })).base64);
  }

  async mei(): Promise<string> {
    return (await this.engine.ask<"mei">({ type: "mei" })).mei;
  }

  get playing(): boolean {
    return this.playback !== null;
  }

  async play(speed = 1): Promise<void> {
    this.stop();
    if (!this.notes.length) {
      this.notes = notesOfMidi(await this.midi());
      this.timemap = (await this.engine.ask<"timemap">({ type: "timemap" })).map;
    }
    const pb = play(this.notes, speed);
    this.playback = pb;
    void pb.done.then(() => {
      if (this.playback === pb) this.stop();
    });
    const step = () => {
      if (this.playback !== pb) return;
      this.highlight(pb.position() * 1000);
      this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  stop(): void {
    const was = this.playback;
    this.playback = null;
    cancelAnimationFrame(this.frame);
    was?.stop();
    for (const e of this.lit) e.classList.remove("playing");
    this.lit.clear();
    if (was) this.onStop();
  }

  private highlight(ms: number): void {
    const on = new Set<string>();
    for (const entry of this.timemap) {
      if (entry.tstamp > ms) break;
      for (const id of entry.on ?? []) on.add(id);
      for (const id of entry.off ?? []) on.delete(id);
    }
    for (const e of this.lit) {
      if (!on.has(e.id)) {
        e.classList.remove("playing");
        this.lit.delete(e);
      }
    }
    let first: Element | null = null;
    for (const id of on) {
      const e = this.stage.querySelector(`#${CSS.escape(id)}`);
      if (e && !this.lit.has(e)) {
        e.classList.add("playing");
        this.lit.add(e);
        first ??= e;
      }
    }
    if (first) {
      const box = first.getBoundingClientRect();
      const bar = parseFloat(document.documentElement.style.getPropertyValue("--bar")) || 0;
      if (box.top < 60 || box.bottom > innerHeight - bar - 40) first.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
  }
}

function svgPage(svg: string): HTMLElement {
  const page = document.createElement("div");
  page.className = "score-page";
  // The SVG comes from Verovio in this page, from the file the person opened: parse it as
  // SVG (no script runs) instead of setting innerHTML.
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  const root = doc.documentElement;
  if (root.nodeName !== "svg") return page;
  // Style attributes would be refused by the Content-Security-Policy: they are set again
  // through the CSSOM, which the policy allows.
  const styles: string[] = [];
  for (const e of [root, ...root.querySelectorAll("[style]")]) {
    if (!e.hasAttribute("style")) continue;
    e.setAttribute("data-css", String(styles.push(e.getAttribute("style") ?? "") - 1));
    e.removeAttribute("style");
  }
  const node = document.importNode(root, true);
  for (const e of [node as unknown as SVGElement, ...node.querySelectorAll<SVGElement>("[data-css]")]) {
    if (e.dataset.css === undefined) continue;
    e.style.cssText = styles[Number(e.dataset.css)];
    e.removeAttribute("data-css");
  }
  page.append(node);
  return page;
}

/** Transposition choices: value for Verovio, semitones. */
export const INTERVALS: { value: string; semitones: number }[] = [
  { value: "-P8", semitones: -12 },
  { value: "-M7", semitones: -11 },
  { value: "-m7", semitones: -10 },
  { value: "-M6", semitones: -9 },
  { value: "-m6", semitones: -8 },
  { value: "-P5", semitones: -7 },
  { value: "-A4", semitones: -6 },
  { value: "-P4", semitones: -5 },
  { value: "-M3", semitones: -4 },
  { value: "-m3", semitones: -3 },
  { value: "-M2", semitones: -2 },
  { value: "-m2", semitones: -1 },
  { value: "", semitones: 0 },
  { value: "m2", semitones: 1 },
  { value: "M2", semitones: 2 },
  { value: "m3", semitones: 3 },
  { value: "M3", semitones: 4 },
  { value: "P4", semitones: 5 },
  { value: "A4", semitones: 6 },
  { value: "P5", semitones: 7 },
  { value: "m6", semitones: 8 },
  { value: "M6", semitones: 9 },
  { value: "m7", semitones: 10 },
  { value: "M7", semitones: 11 },
  { value: "P8", semitones: 12 },
];
