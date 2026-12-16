// Live captions (access/live-captions/): the microphone, cut into phrases (segmenter.ts),
// transcribed by Whisper in a worker (tools/asr.worker.ts) on this device. Chrome's own
// recognizer is offered too, but only in its on-device mode (processLocally): its usual
// mode sends the sound to Google, which this site never does.
import "../style.css";
import "../toolkit/tool.css";
import "../music/music.css";
import "./access.css";
import { WHISPER } from "../../shared/whisper.mjs";
import { formatSize, isCached } from "../toolkit/tool";
import type { AsrMessage, AsrRequest } from "../tools/asr.worker";
import { cleanCaption, Resampler, Segmenter, takeNext, type Job } from "./segmenter";
import { rememberControls } from "../remember";
import { rememberTool } from "../recent";
import { registerServiceWorker } from "../sw";
import { t } from "../i18n";
import { detectDevice, micAdvice, micPermission } from "./mic";
import { heavyNote } from "../limits";

declare const __MODELS__: string;

registerServiceWorker();
rememberTool("live-captions");

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const language = $<HTMLSelectElement>("cmb-language");
const engine = $<HTMLSelectElement>("cmb-engine");
const engineHint = $("engine-hint");
const size = $<HTMLSelectElement>("cmb-size");
const flip = $<HTMLInputElement>("chk-flip");
const stage = $("stage");
const captions = $("captions");
const empty = $("empty");
const draftLine = $("draft");
const status = $("status");
const btnStart = $<HTMLButtonElement>("btn-start");
const btnFull = $<HTMLButtonElement>("btn-full");
const btnSave = $<HTMLButtonElement>("btn-save");
const btnClear = $<HTMLButtonElement>("btn-clear");

/** A transcription slower than this (ms) means no drafts: only finished phrases. */
const SLOW_MS = 1500;
const SIZES: Record<string, number> = { base: 105_000_000, small: 280_000_000 };
const BCP47: Record<string, string> = { fr: "fr-FR", de: "de-DE", en: "en-US", lb: "lb-LU", nl: "nl-NL", es: "es-ES", it: "it-IT", pt: "pt-PT" };

const show = (text: string) => (status.textContent = text);
const lines: string[] = [];

// ------------------------------------------------------------------ transcript

function addLine(text: string): void {
  if (!text) return;
  empty.remove();
  lines.push(text);
  const p = document.createElement("p");
  p.textContent = text;
  captions.append(p);
  // Long sessions: the screen keeps the last 200 lines, the saved text keeps them all.
  while (captions.childElementCount > 200) captions.firstElementChild!.remove();
  setDraft("");
  btnSave.disabled = btnClear.disabled = false;
  follow();
}

function setDraft(text: string): void {
  draftLine.textContent = text;
  follow();
}

/** Keeps the newest words in view, unless the reader scrolled up to read back. */
let following = true;
stage.addEventListener("scroll", () => (following = stage.scrollTop + stage.clientHeight >= stage.scrollHeight - 40));
function follow(): void {
  if (following) stage.scrollTop = stage.scrollHeight;
}

// ------------------------------------------------------------------ Whisper

let worker: Worker | null = null;
let busy = false;

function transcribe(audio: Float32Array): Promise<string> {
  worker ??= new Worker(new URL("../tools/asr.worker.ts", import.meta.url), { type: "module" });
  const w = worker;
  return new Promise((resolve, reject) => {
    w.onmessage = (e: MessageEvent<AsrMessage>) => {
      const m = e.data;
      if (m.kind === "download") show(t("Downloading Whisper: {loaded} of {total}…", { loaded: formatSize(m.loaded), total: formatSize(m.total) }));
      else if (m.kind === "ready") {
        if (status.dataset.loading) (status.dataset.loading = ""), show(t("Listening…"));
      } else if (m.kind === "error") reject(new Error(m.error));
      else resolve(m.chunks.map((c) => c.text).join(" "));
    };
    w.onerror = (e) => {
      w.terminate();
      worker = null;
      reject(new Error(e.message || t("Whisper stopped (not enough memory?).")));
    };
    const { repo, revision } = WHISPER[engine.value as keyof typeof WHISPER];
    w.postMessage({ audio, repo, revision, language: language.value, timestamps: false } satisfies AsrRequest, [audio.buffer]);
  });
}

interface Session {
  stop(): Promise<void>;
}

async function microphone(): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
  } catch (error) {
    // A microphone that cannot do one of the settings: take it as it is.
    if ((error as { name?: string }).name !== "OverconstrainedError") throw error;
    return navigator.mediaDevices.getUserMedia({ audio: true });
  }
}

async function startWhisper(): Promise<Session> {
  // Made on the press of Start, before anything is awaited: Safari only lets a sound
  // context run when it is made by a tap.
  const context = new AudioContext();
  let stream: MediaStream;
  try {
    stream = await microphone();
  } catch (error) {
    void context.close();
    throw error;
  }
  if (context.state === "suspended") await context.resume().catch(() => undefined);
  await context.audioWorklet.addModule(new URL("./capture.worklet.js?no-inline", import.meta.url));
  const source = context.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(context, "capture");
  source.connect(node);
  const resampler = new Resampler(context.sampleRate);
  const segmenter = new Segmenter();
  const queue: Job[] = [];
  let stopped = false;

  // How long Whisper took last time. On a slow device (a phone, without many threads)
  // a draft would hold up the finished phrases: drafts stop, phrases come first.
  let cost = 0;
  const pump = async () => {
    if (busy) return;
    const job = takeNext(queue, cost < SLOW_MS);
    if (!job) return;
    busy = true;
    try {
      const began = performance.now();
      const text = cleanCaption(await transcribe(job.audio));
      if (!status.dataset.loading) cost = performance.now() - began;
      if (job.kind === "final") addLine(text);
      else if (!stopped) setDraft(text);
    } catch (error) {
      show(error instanceof Error ? error.message : String(error));
    } finally {
      busy = false;
      if (queue.length) void pump();
    }
  };

  node.port.onmessage = (e: MessageEvent<Float32Array>) => {
    if (stopped) return;
    segmenter.push(resampler.push(e.data));
    const job = segmenter.next();
    if (!job) return;
    // Drafts wait while Whisper is busy: a newer one replaces them.
    if (job.kind === "draft") for (let i = queue.length - 1; i >= 0; i--) if (queue[i].kind === "draft") queue.splice(i, 1);
    queue.push(job);
    void pump();
  };

  status.dataset.loading = "1";
  const cached = await isCached(new URL(`${__MODELS__}${WHISPER[engine.value as keyof typeof WHISPER].repo}/${WHISPER[engine.value as keyof typeof WHISPER].revision}/onnx/decoder_model_merged_quantized.onnx`, location.href).href);
  show(cached ? t("Listening…") : t("Loading Whisper…"));
  // Loads the model now rather than at the first phrase.
  busy = true;
  transcribe(new Float32Array(1600))
    .catch((error) => show(error instanceof Error ? error.message : String(error)))
    .finally(() => {
      busy = false;
      void pump();
    });

  return {
    async stop() {
      stopped = true;
      node.port.onmessage = null;
      source.disconnect();
      for (const track of stream.getTracks()) track.stop();
      await context.close();
      const last = segmenter.flush();
      if (last) {
        queue.length = 0;
        queue.push(last);
        void pump();
      }
      setDraft("");
    },
  };
}

// ------------------------------------------------------------------ Chrome, on device

interface Recognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  processLocally?: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
interface RecognitionClass {
  new (): Recognition;
  available?: (o: { langs: string[]; processLocally: boolean }) => Promise<string>;
  install?: (o: { langs: string[]; processLocally: boolean }) => Promise<boolean>;
}
const Recognizer = (globalThis as { SpeechRecognition?: RecognitionClass }).SpeechRecognition;
/**
 * Chrome's recognizer with an on-device mode. Asked about a language only on Start: asking
 * where Chrome has no speech service (headless Chrome) crashes the page.
 */
const browserCapable = Boolean(Recognizer?.available) && Boolean(Recognizer && "processLocally" in Recognizer.prototype);

/** "available", "downloadable", "downloading" or "unavailable" for the language, on device only. */
async function browserStatus(lang: string): Promise<string> {
  if (!browserCapable) return "unavailable";
  try {
    return await Recognizer!.available!({ langs: [BCP47[lang]], processLocally: true });
  } catch {
    return "unavailable";
  }
}

async function startBrowser(): Promise<Session> {
  const lang = BCP47[language.value];
  const state = await browserStatus(language.value);
  if (state === "downloadable" || state === "downloading") {
    show(t("Chrome is downloading this language…"));
    if (!(await Recognizer!.install!({ langs: [lang], processLocally: true }))) throw new Error(t("Chrome could not add this language. Use Whisper instead."));
  } else if (state !== "available") {
    throw new Error(t("Chrome cannot recognize this language on this device. Use Whisper instead."));
  }
  const rec = new Recognizer!();
  rec.processLocally = true;
  if (rec.processLocally !== true) throw new Error(t("Chrome cannot recognize this language on this device. Use Whisper instead."));
  rec.lang = lang;
  rec.continuous = true;
  rec.interimResults = true;
  let stopped = false;
  rec.onresult = (e) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) addLine(r[0].transcript.trim());
      else interim += r[0].transcript;
    }
    setDraft(interim.trim());
  };
  rec.onerror = (e) => {
    if (e.error !== "no-speech" && e.error !== "aborted") show(t("Chrome stopped listening ({error}).", { error: e.error }));
  };
  // Chrome ends a session after a while: start again until Stop.
  rec.onend = () => {
    if (!stopped) rec.start();
  };
  rec.start();
  show(t("Listening…"));
  return {
    async stop() {
      stopped = true;
      rec.stop();
      setDraft("");
    },
  };
}

// ------------------------------------------------------------------ controls

let session: Session | null = null;
let wakeLock: { release(): Promise<void> } | null = null;

async function start(): Promise<void> {
  btnStart.disabled = true;
  try {
    session = engine.value === "browser" ? await startBrowser() : await startWhisper();
    btnStart.textContent = t("Stop");
    language.disabled = engine.disabled = true;
    // The screen stays on while the captions run.
    wakeLock = await (navigator as { wakeLock?: { request(type: "screen"): Promise<{ release(): Promise<void> }> } }).wakeLock?.request("screen").catch(() => null) ?? null;
  } catch (error) {
    session = null;
    const name = (error as { name?: string }).name;
    const state = name ? await micPermission() : "";
    const advice = name ? micAdvice(name, state, detectDevice()) : "";
    // What the browser said, in its own terms, for anyone helping to find the cause.
    const detail = name ? ` (${[name, state].filter(Boolean).join(", ")})` : "";
    show(advice ? advice + detail : error instanceof Error ? error.message : String(error));
  } finally {
    btnStart.disabled = false;
  }
}

async function stop(): Promise<void> {
  const s = session;
  session = null;
  btnStart.textContent = t("Start");
  language.disabled = engine.disabled = false;
  await wakeLock?.release().catch(() => undefined);
  wakeLock = null;
  await s?.stop();
  show(lines.length ? t("Stopped.") : "");
}

btnStart.addEventListener("click", () => void (session ? stop() : start()));

btnClear.addEventListener("click", () => {
  lines.length = 0;
  captions.replaceChildren(empty);
  setDraft("");
  btnSave.disabled = btnClear.disabled = true;
});

btnSave.addEventListener("click", () => {
  const stamp = new Date().toISOString().slice(0, 16).replace("T", " ").replace(":", "h");
  const url = URL.createObjectURL(new Blob([lines.join("\n") + "\n"], { type: "text/plain;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `${t("captions")} ${stamp}.txt` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
});

// iPhone Safari has no full screen for a page element: there the captions fill the
// window instead, with this button kept at the bottom to come back.
const setFilled = (on: boolean) => {
  stage.classList.toggle("filled", on);
  btnFull.classList.toggle("filled-exit", on);
  document.documentElement.classList.toggle("no-scroll", on);
  btnFull.textContent = on ? t("Exit full screen") : t("Full screen");
  follow();
};
btnFull.addEventListener("click", () => {
  if (document.fullscreenElement) void document.exitFullscreen();
  else if (stage.classList.contains("filled")) setFilled(false);
  else if (document.fullscreenEnabled && stage.requestFullscreen) void stage.requestFullscreen().catch(() => setFilled(true));
  else setFilled(true);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && stage.classList.contains("filled")) setFilled(false);
});

const applyDisplay = () => {
  stage.classList.remove("size-medium", "size-large", "size-huge");
  stage.classList.add(`size-${size.value}`);
  stage.classList.toggle("flipped", flip.checked);
};
size.addEventListener("change", applyDisplay);
flip.addEventListener("change", applyDisplay);

async function refreshEngines(): Promise<void> {
  const option = engine.querySelector<HTMLOptionElement>('option[value="browser"]')!;
  option.hidden = option.disabled = !browserCapable;
  if (option.disabled && engine.value === "browser") engine.value = "base";
  if (engine.value === "browser") {
    engineHint.textContent = t("Chrome recognizes speech on this device. It may download the language once (about 60 MB).");
    return;
  }
  const model = engine.value as keyof typeof WHISPER;
  const { repo, revision } = WHISPER[model];
  const cached = await isCached(new URL(`${__MODELS__}${repo}/${revision}/onnx/decoder_model_merged_quantized.onnx`, location.href).href);
  engineHint.textContent = [
    cached ? t("Whisper is on this device: it works offline.") : t("Whisper is downloaded once ({size}), then works offline.", { size: formatSize(SIZES[model]) }),
    model === "small" ? heavyNote() : "",
  ].filter(Boolean).join(" ");
}
engine.addEventListener("change", () => void refreshEngines());

if (!navigator.mediaDevices?.getUserMedia || typeof AudioWorkletNode !== "function") {
  btnStart.disabled = true;
  show(t("This browser can't run this tool. Use a recent Chrome, Edge, Firefox or Safari."));
}

// The language of the page first, until the person picks another.
if (document.documentElement.lang === "fr") language.value = "fr";
rememberControls("live-captions", [language, engine, size, flip]);
applyDisplay();
void refreshEngines();
