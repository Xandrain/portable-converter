// Read a text aloud (access/read-aloud/): Piper voices in a worker (piper.worker.ts), one
// sentence at a time, the sentence being read marked in the text. The voices of the device
// (speechSynthesis) are offered too, but only those that run on it (localService): the
// others send the text to a server.
import "../style.css";
import "../toolkit/tool.css";
import "../music/music.css";
import "./access.css";
import { VOICES, voiceFile } from "../../shared/piper.mjs";
import { mountBar } from "../toolkit/bar";
import { el } from "../toolkit/rows";
import { formatSize, isCached } from "../toolkit/tool";
import { dropAnywhere } from "../drop";
import { rememberControls } from "../remember";
import { rememberTool } from "../recent";
import { openPage } from "../open";
import { keepOffline } from "../sw";
import { takeFiles } from "../handoff";
import { crash, orCancelled } from "../worker";
import { friendlyError, isDownload, Told } from "../errors";
import { LANG, t } from "../i18n";
import { newAudioContext } from "../audio";
import { readText, sentences, wav } from "./text";
import type { PiperMessage, PiperRequest } from "./piper.worker";

declare const __ENGINES__: string;

openPage();

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const txt = $<HTMLTextAreaElement>("txt");
const reader = $("reader");
const voiceMenu = $<HTMLSelectElement>("cmb-voice");
const speedMenu = $<HTMLSelectElement>("cmb-speed");
const voiceTerms = $("voice-terms");
const voiceHint = $("voice-hint");
const voiceLicense = $("voice-license");
const btnSave = $<HTMLButtonElement>("btn-save");
const btnFile = $<HTMLButtonElement>("btn-file");
const btnEdit = $<HTMLButtonElement>("btn-edit");
const picker = $<HTMLInputElement>("pick-file");

/** Reads, or makes the file: one at a time. */
let saving: AbortController | null = null;
let reading = false;
const bar = mountBar(() => play(), () => (stop(), cancelSaving()));
/** Beside Stop, while a text is read. */
const btnPause = el("button", { type: "button", hidden: true, onclick: pause });
$("btn-cancel").after(btnPause);

const LANG_NAMES: Record<string, string> = { fr: t("French"), de: t("German"), en: t("English"), lb: t("Luxembourgish") };
const PHONEMIZER_BYTES = 18_700_000;

// ------------------------------------------------------------------ voices

function fillVoices(): void {
  const natural = document.createElement("optgroup");
  natural.label = t("Natural voices, downloaded once");
  // The page's language first.
  const sorted = [...VOICES].sort((a, b) => Number(b.lang === LANG) - Number(a.lang === LANG));
  for (const v of sorted) natural.append(new Option(t("{language}: {voice}", { language: LANG_NAMES[v.lang], voice: v.name }), `piper:${v.id}`));
  const own = document.createElement("optgroup");
  own.label = t("Voices of this device");
  own.id = "device-voices";
  voiceMenu.replaceChildren(natural, own);
  fillDeviceVoices();
}

/** Voices that speak on this device only. */
function deviceVoices(): SpeechSynthesisVoice[] {
  if (!("speechSynthesis" in globalThis)) return [];
  return speechSynthesis.getVoices().filter((v) => v.localService && /^(fr|de|en|lb|nl|es|it|pt)\b/i.test(v.lang));
}

function fillDeviceVoices(): void {
  const group = document.getElementById("device-voices") as HTMLOptGroupElement | null;
  if (!group) return;
  const selected = voiceMenu.value;
  group.replaceChildren(...deviceVoices().map((v) => new Option(`${v.name} (${v.lang})`, `device:${v.voiceURI}`)));
  group.hidden = !group.children.length;
  if ([...voiceMenu.options].some((o) => o.value === selected)) voiceMenu.value = selected;
}
if ("speechSynthesis" in globalThis) speechSynthesis.addEventListener("voiceschanged", fillDeviceVoices);

const piperVoice = () => VOICES.find((v) => `piper:${v.id}` === voiceMenu.value);
const deviceVoice = () => deviceVoices().find((v) => `device:${v.voiceURI}` === voiceMenu.value);
const voiceLang = () => piperVoice()?.lang ?? deviceVoice()?.lang.slice(0, 2) ?? LANG;

async function refreshVoice(): Promise<void> {
  const v = piperVoice();
  btnSave.disabled = !v || !txt.value.trim();
  voiceTerms.hidden = !v?.nonCommercial;
  if (!v) {
    voiceHint.textContent = t("Spoken by this device: nothing is downloaded. Cannot be saved as a file.");
    voiceLicense.textContent = "";
    return;
  }
  voiceLicense.textContent = t("Voice recordings: {license}.", { license: v.license });
  const cached = await isCached(new URL(__ENGINES__ + voiceFile(v, ".onnx").key, location.href).href);
  voiceHint.textContent = cached ? t("This voice is on this device: it works offline.") : t("Downloaded once ({size}), then works offline.", { size: formatSize(v.bytes + PHONEMIZER_BYTES) });
}

// ------------------------------------------------------------------ Piper worker

let worker: Worker | null = null;
let loadedVoice = "";
const pending = new Map<number, { resolve: (a: { pcm: Float32Array; rate: number }) => void; reject: (e: Error) => void }>();
let ready: { resolve: () => void; reject: (e: Error) => void } | null = null;
let nextId = 1;

/** Fails all that waits. The next request gets a new worker: ONNX Runtime does not start twice. */
function dropWorker(error: Error): void {
  worker?.terminate();
  worker = null;
  loadedVoice = "";
  ready?.reject(error);
  ready = null;
  for (const p of pending.values()) p.reject(error);
  pending.clear();
}

/** The person stops or cancels: so does the download of the voice. */
function stopLoading(): void {
  if (ready) dropWorker(new Error("cancelled"));
}

function piperWorker(): Worker {
  if (worker) return worker;
  const w = new Worker(new URL("./piper.worker.ts", import.meta.url), { type: "module" });
  const stopped = () => t("The voice stopped (not enough memory?).");
  const failed = (m: string) => (isDownload(m) ? new Error(m) : new Told(stopped(), { cause: m }));
  w.onmessage = (e: MessageEvent<PiperMessage>) => {
    const m = e.data;
    if (m.kind === "download") {
      bar.status(t("Downloading the voice: {loaded} of {total}…", { loaded: formatSize(m.loaded), total: formatSize(m.total) }));
      bar.progress(m.total ? m.loaded / m.total : null);
    } else if (m.kind === "ready") {
      ready?.resolve();
      ready = null;
    } else if (m.kind === "audio") {
      pending.get(m.id)?.resolve({ pcm: m.pcm, rate: m.rate });
      pending.delete(m.id);
    } else if (m.id !== undefined) {
      pending.get(m.id)?.reject(failed(m.error));
      pending.delete(m.id);
    } else dropWorker(failed(m.error));
  };
  w.onerror = (e) => dropWorker(crash(e, stopped()));
  w.addEventListener("messageerror", () => dropWorker(new Told(stopped())));
  return (worker = w);
}

async function loadVoice(id: string): Promise<void> {
  rememberTool(location.pathname);
  // Before the voice is downloaded, so that it is kept.
  await keepOffline();
  if (loadedVoice === id) return;
  const v = VOICES.find((x) => x.id === id)!;
  const w = piperWorker();
  bar.status(t("Loading the voice…"));
  await new Promise<void>((resolve, reject) => {
    ready = { resolve, reject };
    w.postMessage({ kind: "load", model: __ENGINES__ + voiceFile(v, ".onnx").key, config: __ENGINES__ + voiceFile(v, ".onnx.json").key } satisfies PiperRequest);
  });
  loadedVoice = id;
  void refreshVoice();
}

/** Synthesized sentences, kept while the voice, speed and text stay the same. */
const memo = new Map<string, Promise<{ pcm: Float32Array; rate: number }>>();

function synth(text: string): Promise<{ pcm: Float32Array; rate: number }> {
  const key = `${voiceMenu.value}|${speedMenu.value}|${text}`;
  let p = memo.get(key);
  if (!p) {
    const id = nextId++;
    p = new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      piperWorker().postMessage({ kind: "speak", id, text: text.trim(), speed: Number(speedMenu.value) } satisfies PiperRequest);
    });
    p.catch(() => memo.delete(key));
    memo.set(key, p);
  }
  return p;
}

// ------------------------------------------------------------------ reading

let parts: { text: string; start: number }[] = [];
let spans: HTMLSpanElement[] = [];
let run = 0; // a new run stops the previous one
let context: AudioContext | null = null;
let paused = false;

function showReader(text: string): void {
  parts = sentences(text, voiceLang());
  spans = [];
  const nodes: Node[] = [];
  let at = 0;
  for (const p of parts) {
    if (p.start > at) nodes.push(document.createTextNode(text.slice(at, p.start)));
    const span = document.createElement("span");
    span.textContent = p.text;
    spans.push(span);
    nodes.push(span);
    at = p.start + p.text.length;
  }
  if (at < text.length) nodes.push(document.createTextNode(text.slice(at)));
  reader.replaceChildren(...nodes);
  reader.hidden = false;
  txt.hidden = true;
  btnEdit.hidden = false;
}

function mark(i: number): void {
  spans.forEach((s, n) => s.classList.toggle("reading", n === i));
  if (!spans[i]) return;
  spans[i].scrollIntoView({ block: "nearest", behavior: "smooth" });
  bar.status(t("Reading…"));
  // No time left: it would be wrong after a pause.
  bar.progress((parts[i].start + parts[i].text.length) / txt.value.length, "");
}

function showPause(): void {
  btnPause.hidden = !reading;
  btnPause.textContent = paused ? t("Resume") : t("Pause");
}

/** Reads from this sentence, with the voice chosen now. */
function read(from: number): void {
  const me = ++run;
  void context?.close();
  context = null;
  paused = false;
  reading = true;
  bar.start();
  showPause();
  if (!piperVoice()) return playDevice(from, me);
  playPiper(from, me).catch((error) => me === run && stop(friendlyError(error).text));
}

function pause(): void {
  paused = !paused;
  if (piperVoice()) void (paused ? context?.suspend() : context?.resume());
  else if (paused) speechSynthesis.pause();
  else speechSynthesis.resume();
  showPause();
}

async function playPiper(from: number, me: number): Promise<void> {
  // Made in the tap, before the voice loads: iPhone Safari plays only such a context.
  const ctx = newAudioContext();
  context = ctx;
  await loadVoice(piperVoice()!.id);
  if (me !== run || context !== ctx) return;
  let when = context.currentTime + 0.05;
  bar.status(t("Working…"));
  bar.progress(null);
  // Two sentences are prepared ahead of the one being read.
  for (let i = from; i < parts.length; i++) {
    for (let k = i; k < Math.min(parts.length, i + 3); k++) void synth(parts[k].text).catch(() => undefined);
    const { pcm, rate } = await synth(parts[i].text);
    if (me !== run || !context) return;
    const buffer = context.createBuffer(1, pcm.length, rate);
    buffer.copyToChannel(pcm as Float32Array<ArrayBuffer>, 0);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    when = Math.max(when, context.currentTime + 0.02);
    source.start(when);
    // Marks the sentence when its sound starts: the clock of the sound stops during a pause.
    const starts = when;
    const clock = setInterval(() => {
      if (me === run && ctx.currentTime < starts) return;
      clearInterval(clock);
      if (me === run) mark(i);
    }, 50);
    when += buffer.duration + (/\n\s*$/.test(parts[i].text) ? 0.35 : 0.08);
    // Does not prepare more than a few seconds ahead.
    while (me === run && context && when - context.currentTime > 6) await new Promise((r) => setTimeout(r, 250));
  }
  while (me === run && context && context.currentTime < when) await new Promise((r) => setTimeout(r, 200));
  if (me === run) stop();
}

function playDevice(from: number, me: number): void {
  const voice = deviceVoice();
  if (!voice) return stop();
  rememberTool(location.pathname);
  void keepOffline();
  speechSynthesis.cancel();
  for (let i = from; i < parts.length; i++) {
    const u = new SpeechSynthesisUtterance(parts[i].text);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = Number(speedMenu.value);
    u.onstart = () => me === run && mark(i);
    if (i === parts.length - 1) u.onend = () => me === run && stop();
    speechSynthesis.speak(u);
  }
}

/** Ends the reading. `failure`: why, when nobody asked for it. */
function stop(failure = ""): void {
  if (!reading) return;
  run++;
  stopLoading();
  reading = paused = false;
  void context?.close();
  context = null;
  if ("speechSynthesis" in globalThis) speechSynthesis.cancel();
  mark(-1);
  showPause();
  bar.end(failure, !!failure);
}

function play(): void {
  const text = txt.value;
  if (!text.trim()) {
    bar.say(t("Type or paste a text first."));
    return txt.focus();
  }
  showReader(text);
  read(0);
}

btnEdit.addEventListener("click", () => {
  stop();
  reader.hidden = true;
  txt.hidden = false;
  btnEdit.hidden = true;
  txt.focus();
});

// A click on a sentence reads from there.
reader.addEventListener("click", (e) => {
  const i = spans.indexOf(e.target as HTMLSpanElement);
  if (i >= 0 && !saving) read(i);
});

function cancelSaving(): void {
  if (!saving) return;
  stopLoading();
  saving.abort();
}

btnSave.addEventListener("click", async () => {
  const v = piperVoice();
  const text = txt.value;
  if (!v || !text.trim() || saving) return;
  stop();
  saving = new AbortController();
  const { signal } = saving;
  btnSave.disabled = true;
  bar.offer(null);
  bar.start();
  let said = "";
  let failed = false;
  try {
    await orCancelled(loadVoice(v.id), signal);
    const all = sentences(text, v.lang);
    const pieces: Float32Array[] = [];
    let rate = 22050;
    for (let i = 0; i < all.length; i++) {
      bar.status(t("Making the audio file: sentence {n} of {total}…", { n: i + 1, total: all.length }));
      bar.progress(all[i].start / text.length);
      const r = await orCancelled(synth(all[i].text), signal);
      rate = r.rate;
      pieces.push(r.pcm, new Float32Array(Math.round(rate * (/\n\s*$/.test(all[i].text) ? 0.35 : 0.08))));
    }
    const length = pieces.reduce((n, p) => n + p.length, 0);
    const pcm = new Float32Array(length);
    let at = 0;
    for (const p of pieces) pcm.set(p, at), (at += p.length);
    const first = text.trim().split(/\s+/).slice(0, 6).join(" ").replace(/[\\/:*?"<>|]/g, "").slice(0, 60) || t("text");
    bar.offer({ url: URL.createObjectURL(wav(pcm, rate)), name: `${first}.wav` });
    const seconds = Math.max(1, Math.round(length / rate));
    said = seconds < 60 ? t("{seconds} s of audio.", { seconds }) : t("{minutes} min of audio.", { minutes: Math.round(seconds / 60) });
  } catch (error) {
    failed = !signal.aborted;
    said = failed ? friendlyError(error).text : t("Cancelled");
  }
  saving = null;
  bar.end(said, failed);
  void refreshVoice();
});

// ------------------------------------------------------------------ text in

async function openFile(file: File): Promise<void> {
  if (saving) return;
  stop();
  bar.say(t("Reading {name}…", { name: file.name }));
  try {
    txt.value = (await readText(file)).trim();
    reader.hidden = true;
    txt.hidden = false;
    btnEdit.hidden = true;
    txt.dispatchEvent(new Event("input"));
    bar.say("");
  } catch (error) {
    bar.say(friendlyError(error, file).text, true);
  }
}

btnFile.addEventListener("click", () => picker.click());
picker.addEventListener("change", () => {
  const f = picker.files?.[0];
  picker.value = "";
  if (f) void openFile(f);
});
dropAnywhere($("drop"), (files) => files[0] && void openFile(files[0].file));
void takeFiles(location.pathname).then((files) => files[0] && openFile(files[0].file));

txt.addEventListener("input", () => {
  btnSave.disabled = !!saving || !piperVoice() || !txt.value.trim();
  bar.changed();
});
for (const menu of [voiceMenu, speedMenu]) {
  menu.addEventListener("change", () => {
    stop();
    cancelSaving();
    void refreshVoice();
    bar.changed();
  });
}

fillVoices();
// A voice in the page's language by default.
const preferred = VOICES.find((v) => v.lang === LANG) ?? VOICES[0];
voiceMenu.value = `piper:${preferred.id}`;
rememberControls("read-aloud", [voiceMenu, speedMenu]);
void refreshVoice();
