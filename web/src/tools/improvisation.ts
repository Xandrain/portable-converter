// Profile an improvisation: notes played on a MIDI keyboard (Web MIDI) or read from a MIDI
// file, split between two players, measured second by second (music/improv.ts) and drawn
// as charts. Everything stays in this page.
import "../style.css";
import "../toolkit/tool.css";
import "../music/music.css";
import { Midi } from "@tonejs/midi";
import { csv, profile, totals, WINDOW, type MeasureId, type PlayedNote, type Profile } from "../music/improv";
import { $, el, oneFile, save, stemOf } from "../music/page";
import { audio, midiFile, play, strike, type Playback } from "../music/synth";
import { noteName } from "../music/theory";
import { rememberTool } from "../recent";
import { rememberControls } from "../remember";
import { openPage } from "../open";
import { keepOffline } from "../sw";
import { formatNumber, t, tn } from "../i18n";
import { IOS } from "../device";

openPage();

/** A note as it came, before it is given to a player. */
interface RawNote {
  time: number;
  duration: number;
  midi: number;
  velocity: number;
  channel: number;
  track: number;
}

const status = $("status");
const split = $<HTMLSelectElement>("cmb-split");
const splitNote = $<HTMLSelectElement>("cmb-splitnote");
const sound = $<HTMLInputElement>("chk-sound");
const names = [$<HTMLInputElement>("name-1"), $<HTMLInputElement>("name-2")];
const playButton = $<HTMLButtonElement>("btn-play");
const recordButton = $<HTMLButtonElement>("btn-record");
const SVG = "http://www.w3.org/2000/svg";

for (let m = 36; m <= 84; m++) splitNote.append(el("option", { value: String(m), selected: m === 60 }, noteName(m)));
names[0].placeholder = t("Player 1");
names[1].placeholder = t("Player 2");
rememberControls("improvisation", [split, splitNote, sound]);

let raw: RawNote[] = [];
let source = "";
let current: Profile | null = null;
let playback: Playback | null = null;

const playerName = (p: 1 | 2) => names[p - 1].value.trim() || t(p === 1 ? "Player 1" : "Player 2");

/** Gives each note to player 1 or 2 by the chosen rule. */
function assign(notes: RawNote[]): PlayedNote[] {
  const firstChannel = Math.min(...notes.map((n) => n.channel));
  const firstTrack = Math.min(...notes.map((n) => n.track));
  const rule = split.value;
  return notes.map((n) => ({
    time: n.time,
    duration: n.duration,
    midi: n.midi,
    velocity: n.velocity,
    player:
      rule === "split" ? (n.midi >= Number(splitNote.value) ? 1 : 2)
      : rule === "channel" ? (n.channel === firstChannel ? 1 : 2)
      : rule === "track" ? (n.track === firstTrack ? 1 : 2)
      : 1,
  }));
}

const LABELS = (): Record<MeasureId, string> => ({
  density: t("Density"),
  register: t("Register"),
  loudness: t("Loudness"),
  pulse: t("Pulse"),
  tonality: t("Tonality"),
  dissonance: t("Dissonance"),
});

const HINTS = (): Record<MeasureId, string> => ({
  density: t("Notes per second."),
  register: t("Average pitch."),
  loudness: t("Average key velocity, 0 to 127."),
  pulse: t("How steady the beat is, 0 to 1."),
  tonality: t("How clearly the notes sit in one key, 0 to 1."),
  dissonance: t("Share of seconds, tritones and sevenths among the notes heard together."),
});

/** Fixed scales, so two sessions can be compared. */
const RANGE: Record<MeasureId, [number, number]> = {
  density: [0, 12], register: [36, 84], loudness: [0, 127], pulse: [0, 1], tonality: [0, 1], dissonance: [0, 1],
};

function axisLabel(id: MeasureId, v: number): string {
  if (id === "register") return noteName(Math.round(v));
  if (id === "dissonance") return `${Math.round(v * 100)} %`;
  return formatNumber(v, { maximumFractionDigits: 1 });
}

function chart(id: MeasureId, p: Profile, players: (1 | 2)[]): HTMLElement {
  const box = el("figure", { className: "chart" });
  box.append(el("h3", {}, LABELS()[id]), el("p", {}, HINTS()[id]));
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `${LABELS()[id]}: ${t("one value a second")}`);
  box.append(svg);
  const draw = () => {
    const W = Math.max(200, svg.clientWidth);
    const H = 130;
    const left = 44;
    const [lo, hi] = id === "density" ? [0, Math.max(4, ...players.flatMap((pl) => p.values.density[pl].map((v) => v ?? 0)))] : RANGE[id];
    const last = Math.max(WINDOW, p.seconds.length);
    const x = (s: number) => left + ((W - left - 4) * s) / last;
    const y = (v: number) => H - 18 - ((H - 26) * (Math.min(hi, Math.max(lo, v)) - lo)) / (hi - lo || 1);
    let out = "";
    for (const v of [lo, (lo + hi) / 2, hi]) out += `<line class="grid" x1="${left}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text class="axis" x="${left - 6}" y="${y(v) + 4}" text-anchor="end">${axisLabel(id, v)}</text>`;
    const step = last > 600 ? 120 : last > 240 ? 60 : last > 60 ? 15 : 5;
    for (let s = step; s <= last; s += step) out += `<text class="axis" x="${x(s)}" y="${H - 2}" text-anchor="middle">${s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`}</text>`;
    for (const pl of players) {
      let d = "";
      let pen = false;
      p.values[id][pl].forEach((v, i) => {
        if (v === null) return void (pen = false);
        d += `${pen ? "L" : "M"}${x(p.seconds[i]).toFixed(1)},${y(v).toFixed(1)}`;
        pen = true;
      });
      out += `<path class="p${pl}" d="${d}"/>`;
    }
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    // Built from numbers and fixed words only.
    svg.innerHTML = out;
  };
  new ResizeObserver(draw).observe(svg);
  return box;
}

function show(until?: number): void {
  if (!raw.length) return;
  const notes = assign(raw);
  current = profile(notes, until);
  const players = ([1, 2] as const).filter((p) => notes.some((n) => n.player === p));
  $("legend").replaceChildren(
    ...players.map((p) => {
      const mark = document.createElementNS(SVG, "svg");
      mark.setAttribute("aria-hidden", "true");
      mark.setAttribute("viewBox", "0 0 26 10");
      const line = document.createElementNS(SVG, "line");
      Object.entries({ x1: "0", x2: "26", y1: "5", y2: "5", class: `p${p}` }).forEach(([k, v]) => line.setAttribute(k, v));
      mark.append(line);
      return el("li", {}, mark, playerName(p));
    }),
  );
  $("charts").replaceChildren(...(Object.keys(LABELS()) as MeasureId[]).map((id) => chart(id, current!, players)));
  renderTotals(notes, players);
  $("result").hidden = false;
  for (const id of ["btn-play", "btn-csv", "btn-midi"]) $<HTMLButtonElement>(id).disabled = recording;
}

function renderTotals(notes: PlayedNote[], players: (1 | 2)[]): void {
  const all = players.map((p) => totals(notes, p));
  const n = (v: number | null, digits = 1) => (v === null ? "–" : formatNumber(v, { maximumFractionDigits: digits }));
  const pct = (v: number | null) => (v === null ? "–" : `${Math.round(v * 100)} %`);
  const rows: [string, (x: NonNullable<(typeof all)[number]>) => string][] = [
    [t("Notes"), (x) => String(x.notes)],
    [t("Notes per second"), (x) => n(x.density)],
    [t("Range"), (x) => `${noteName(x.low)} – ${noteName(x.high)}`],
    [t("Average pitch"), (x) => (x.mean === null ? "–" : noteName(Math.round(x.mean)))],
    [t("Loudness"), (x) => n(x.loudness, 0)],
    [t("Pulse"), (x) => n(x.pulse, 2)],
    [t("Tonality"), (x) => `${n(x.tonality, 2)} · ${x.key.replace(/ (major|minor)$/, (_, m: string) => ` ${t(m)}`)}`],
    [t("Dissonance"), (x) => pct(x.dissonance)],
  ];
  const table = $("totals");
  table.replaceChildren(
    el("caption", { className: "sr-only" }, t("Whole improvisation")),
    el("thead", {}, el("tr", {}, el("th", {}, t("Whole improvisation")), ...players.map((p) => el("th", {}, playerName(p))))),
    el("tbody", {}, ...rows.map(([label, f]) => el("tr", {}, el("td", {}, label), ...all.map((x) => el("td", {}, x ? f(x) : "–"))))),
  );
}

// ------------------------------------------------------------------ MIDI file

async function readFile(file: File): Promise<void> {
  stopPlayback();
  void keepOffline();
  try {
    const midi = new Midi(new Uint8Array(await file.arrayBuffer()));
    raw = midi.tracks.flatMap((track, i) =>
      track.instrument.percussion ? [] : track.notes.map((n) => ({ time: n.time, duration: n.duration, midi: n.midi, velocity: n.velocity, channel: track.channel, track: i })),
    ).sort((a, b) => a.time - b.time);
    if (!raw.length) throw new Error("empty");
    source = stemOf(file.name);
    status.classList.remove("error");
    status.textContent = `${file.name} · ${tn(raw.length, "{n} note", "{n} notes", { n: raw.length })}`;
    show();
    rememberTool(location.pathname);
  } catch {
    status.textContent = t("{name} could not be read as a MIDI file.", { name: file.name });
    status.classList.add("error");
  }
}

oneFile($("drop"), $("btn-file"), $("pick-file"), (file) => void readFile(file));

// ------------------------------------------------------------------ MIDI keyboard

let access: MIDIAccess | null = null;
let recording = false;
let started = 0;
let timer = 0;
const down = new Map<string, { time: number; velocity: number; stop?: () => void }>();

function listInputs(): void {
  const select = $<HTMLSelectElement>("cmb-input");
  const inputs = [...(access?.inputs.values() ?? [])];
  select.replaceChildren(...inputs.map((i) => el("option", { value: i.id }, i.name || t("MIDI keyboard"))));
  select.disabled = !inputs.length;
  recordButton.disabled = !inputs.length;
  if (!inputs.length) status.textContent = t("No MIDI keyboard found. Plug one in: it appears here.");
  else if (!recording) status.textContent = "";
  for (const input of inputs) input.onmidimessage = onMessage;
}

$("btn-connect").addEventListener("click", async () => {
  if (!("requestMIDIAccess" in navigator)) {
    // Every browser on iPhone and iPad is Safari underneath: none of them has Web MIDI.
    status.textContent = IOS
      ? t("iPhone and iPad browsers cannot use MIDI keyboards. Record on the keyboard or in a music app, then open the MIDI file here.")
      : t("This browser cannot use MIDI keyboards. Try Chrome, Edge or Firefox.");
    status.classList.add("error");
    return;
  }
  try {
    access = await navigator.requestMIDIAccess();
    access.onstatechange = listInputs;
    $("live").hidden = false;
    listInputs();
  } catch {
    status.textContent = t("The browser did not allow the MIDI keyboard.");
    status.classList.add("error");
  }
});

function onMessage(e: MIDIMessageEvent): void {
  if (!e.data) return;
  const selected = $<HTMLSelectElement>("cmb-input").value;
  if ((e.currentTarget as MIDIInput).id !== selected) return;
  const [command, note, velocity] = e.data;
  const kind = command & 0xf0;
  const channel = command & 0x0f;
  const now = performance.now() / 1000;
  const id = `${channel}:${note}`;
  if (kind === 0x90 && velocity > 0) {
    const stop = sound.checked ? strike(audio(), audio().destination, note, velocity / 127, audio().currentTime, 4) : undefined;
    down.set(id, { time: now, velocity: velocity / 127, stop });
  } else if (kind === 0x80 || (kind === 0x90 && velocity === 0)) {
    const on = down.get(id);
    if (!on) return;
    down.delete(id);
    on.stop?.();
    if (recording && on.time >= started) raw.push({ time: on.time - started, duration: Math.max(0.02, now - on.time), midi: note, velocity: on.velocity, channel, track: 0 });
  }
}

recordButton.addEventListener("click", () => {
  if (recording) return stopRecording();
  stopPlayback();
  raw = [];
  void keepOffline();
  source = t("Improvisation");
  recording = true;
  started = performance.now() / 1000;
  recordButton.textContent = t("Stop");
  status.classList.remove("error");
  const tick = () => {
    const s = Math.floor(performance.now() / 1000 - started);
    $("clock").textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} · ${tn(raw.length, "{n} note", "{n} notes", { n: raw.length })}`;
    if (raw.length) show(s);
  };
  timer = window.setInterval(tick, 1000);
  tick();
});

function stopRecording(): void {
  recording = false;
  clearInterval(timer);
  recordButton.textContent = t("Record");
  const end = performance.now() / 1000;
  for (const [id, on] of down) {
    const [channel, note] = id.split(":").map(Number);
    if (on.time >= started) raw.push({ time: on.time - started, duration: end - on.time, midi: note, velocity: on.velocity, channel, track: 0 });
  }
  down.clear();
  raw.sort((a, b) => a.time - b.time);
  if (raw.length) {
    show();
    rememberTool(location.pathname);
  } else status.textContent = t("Nothing was played.");
}

// ------------------------------------------------------------------ results

for (const c of [split, splitNote, ...names]) c.addEventListener("change", () => show());
const showSplit = () => {
  $("split-field").hidden = split.value !== "split";
  $("split-hint").hidden = split.value !== "split";
};
split.addEventListener("change", showSplit);
showSplit();

function stopPlayback(): void {
  playback?.stop();
  playback = null;
  playButton.textContent = t("Play");
}

playButton.addEventListener("click", () => {
  if (playback) return stopPlayback();
  playButton.textContent = t("Stop");
  const pb = play(raw);
  playback = pb;
  void pb.done.then(() => playback === pb && stopPlayback());
});

$("btn-csv").addEventListener("click", () => {
  if (current) save(csv(current, [playerName(1), playerName(2)], LABELS()), `${source || "improvisation"}.csv`, "text/csv");
});
$("btn-midi").addEventListener("click", () => save(midiFile(raw, 120, source), `${source || "improvisation"}.mid`, "audio/midi"));
