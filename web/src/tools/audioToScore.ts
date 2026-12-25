// Turn a recording into a score: the audio is decoded and resampled here, Basic Pitch
// finds the notes in a worker, then they are quantized into a MusicXML score (notation.ts)
// that Verovio engraves. The score and a MIDI file of the notes as played can be saved.
import "../style.css";
import "../toolkit/tool.css";
import "../music/music.css";
import type { PitchRequest, PitchResponse } from "../music/basicPitch.worker";
import { toMusicXml } from "../music/notation";
import { $, oneFile, save, stemOf } from "../music/page";
import { ScoreView } from "../music/score";
import { midiFile, type Note } from "../music/synth";
import { findKey, findTempo, keyName, keyText } from "../music/theory";
import { handFiles } from "../handoff";
import { rememberTool } from "../recent";
import { rememberControls } from "../remember";
import { openPage } from "../open";
import { keepOffline } from "../sw";
import { href, t, tn } from "../i18n";
import { friendlyError, Told } from "../errors";
import { mountBar } from "../toolkit/bar";
import { crash } from "../worker";

openPage();

const SCORE = "application/vnd.recordare.musicxml+xml";
const MAX_SECONDS = 600;
const RATE = 22050;
const keep = $<HTMLSelectElement>("cmb-keep");
const detail = $<HTMLSelectElement>("cmb-detail");
const time = $<HTMLSelectElement>("cmb-time");
const bpmInput = $<HTMLInputElement>("num-bpm");
const playButton = $<HTMLButtonElement>("btn-run");
const bar = mountBar(playOrStop, cancel);
const view = new ScoreView($("stage"));
rememberControls("audio-to-score", [keep, detail, time]);

let worker: Worker | null = null;
let name = "";
let notes: Note[] = [];
let phase = 0;
let xml = "";
let busy = false;
/** Counts the recordings opened: what still comes from one that was cancelled is left aside. */
let opening = 0;
/** The worker has what it heard in the recording: other notes can be taken from it. */
let analysed = false;

const DETAIL: Record<string, { onset: number; frame: number; minFrames: number }> = {
  low: { onset: 0.6, frame: 0.4, minFrames: 11 },
  normal: { onset: 0.5, frame: 0.3, minFrames: 7 },
  high: { onset: 0.35, frame: 0.25, minFrames: 5 },
};

function ask(msg: PitchRequest): void {
  worker ??= start();
  worker.postMessage(msg, msg.type === "analyse" ? [msg.samples.buffer] : []);
}

function start(): Worker {
  const w = new Worker(new URL("../music/basicPitch.worker.ts", import.meta.url), { type: "module" });
  const dead = (event: Event) => {
    // The next recording gets a new worker.
    w.terminate();
    worker = null;
    analysed = false;
    const stopped = t("The note finder could not start in this browser.");
    fail(friendlyError(crash(event, stopped), undefined, stopped).text);
  };
  w.onmessage = (e: MessageEvent<PitchResponse>) => void onWorker(e.data);
  w.onerror = dead;
  w.addEventListener("messageerror", dead);
  return w;
}

function fail(message: string): void {
  busy = false;
  bar.end(message, true);
}

/** Offers the score to play and to download, or nothing. */
function offer(ready: boolean): void {
  if (!ready) xml = "";
  $("bar").toggleAttribute("data-idle", !ready);
  $("also").hidden = !ready;
  bar.offer(ready ? { url: URL.createObjectURL(new Blob([xml], { type: SCORE })), name: `${stemOf(name)}.musicxml` } : null);
}

/** Cancel: the search stops at once, and the next recording gets a new worker. */
function cancel(): void {
  opening++;
  worker?.terminate();
  worker = null;
  busy = analysed = false;
  bar.end(t("Cancelled"));
}

/** The recording as mono samples at 22,050 Hz, what Basic Pitch reads. */
async function decode(file: File): Promise<Float32Array> {
  const bytes = await file.arrayBuffer();
  const ctx = new OfflineAudioContext(1, 1, RATE);
  const buffer = await ctx.decodeAudioData(bytes);
  if (buffer.duration > MAX_SECONDS) throw new Told(t("This recording is longer than 10 minutes. Trim it first."));
  const mono = new Float32Array(buffer.length);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < data.length; i++) mono[i] += data[i] / buffer.numberOfChannels;
  }
  return mono;
}

async function open(file: File): Promise<void> {
  if (busy) return;
  busy = true;
  const me = ++opening;
  name = file.name;
  notes = [];
  analysed = false;
  $("file-name").textContent = name;
  $("file-name").classList.remove("muted");
  $("drop").classList.add("compact");
  view.clear();
  offer(false);
  bar.start();
  bar.status(t("Reading the recording…"));
  try {
    await keepOffline();
    const samples = await decode(file);
    if (me !== opening) return;
    bar.status(t("Finding the notes…"));
    ask({ type: "analyse", samples });
  } catch (error) {
    if (me === opening) fail(friendlyError(error, file, t("{name} could not be read as audio.", { name: file.name })).text);
  }
}

async function onWorker(msg: PitchResponse): Promise<void> {
  if (msg.type === "progress") {
    bar.progress(msg.value);
  } else if (msg.type === "analysed") {
    analysed = true;
    ask({ type: "notes", ...DETAIL[detail.value] });
  } else if (msg.type === "notes") {
    notes = msg.notes;
    if (!notes.length) {
      offer(false);
      view.clear();
      return fail(t("No notes were found. Try “More notes”, or a clearer recording."));
    }
    const tempo = findTempo(notes);
    phase = tempo.phase;
    bpmInput.value = String(tempo.bpm);
    await write();
    busy = false;
    rememberTool(location.pathname);
  } else if (msg.type === "error") {
    fail(friendlyError(msg.message, undefined, t("The notes could not be found.")).text);
  }
}

/** Writes the notes as a score with the current settings, and shows it. */
async function write(): Promise<void> {
  if (!notes.length) return;
  const [beats, beatType] = time.value.split("/").map(Number) as [number, 4 | 8];
  const bpm = Math.min(220, Math.max(40, Number(bpmInput.value) || 90));
  const melody = keep.value === "melody";
  const key = findKey(notes);
  xml = toMusicXml(notes, { bpm: beatType === 8 ? bpm * 3 : bpm, phase, beats, beatType, key, melody, title: stemOf(name) });
  try {
    await view.load(xml);
    offer(true);
    bar.end(`${tn(notes.length, "{n} note found", "{n} notes found", { n: notes.length })} · ${t("key of {key}", { key: keyText(keyName(key)) })}`);
  } catch (error) {
    offer(false);
    fail(friendlyError(error, undefined, t("The score could not be written.")).text);
  }
}

oneFile($("drop"), $("btn-file"), $("pick-file"), (file) => void open(file));
detail.addEventListener("change", () => analysed && !busy && ask({ type: "notes", ...DETAIL[detail.value] }));
keep.addEventListener("change", () => void write());
time.addEventListener("change", () => void write());
bpmInput.addEventListener("change", () => void write());

view.onStop = () => (playButton.textContent = t("Play"));
function playOrStop(): void {
  if (!xml) return bar.say(t("Add a file first."));
  if (view.playing) return view.stop();
  playButton.textContent = t("Stop");
  view.play().catch(() => view.stop());
}
$("btn-midi").addEventListener("click", () => save(midiFile(notes, Number(bpmInput.value) || 90, stemOf(name)), `${stemOf(name)}.mid`, "audio/midi"));
$("to-viewer").addEventListener("click", (e) => {
  e.preventDefault();
  const target = href("/tools/music/score-viewer/");
  const file = new File([xml], `${stemOf(name)}.musicxml`, { type: SCORE });
  void handFiles(target, [{ file, folder: "" }]).finally(() => location.assign(target));
});
