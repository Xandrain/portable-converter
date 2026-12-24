// View and transpose a score: MusicXML, MXL, MEI or ABC engraved by Verovio, transposed,
// played with the built-in synthesizer, printed or saved as MIDI and MEI.
import "../style.css";
import "../toolkit/tool.css";
import "../music/music.css";
import { $, el, oneFile, save, stemOf } from "../music/page";
import { INTERVALS, ScoreView } from "../music/score";
import { rememberTool } from "../recent";
import { rememberControls } from "../remember";
import { openPage } from "../open";
import { keepOffline } from "../sw";
import { t, translateMessage } from "../i18n";

openPage();

const stage = $("stage");
const status = $("status");
const transpose = $<HTMLSelectElement>("cmb-transpose");
const size = $<HTMLSelectElement>("cmb-size");
const speed = $<HTMLSelectElement>("cmb-speed");
const playButton = $<HTMLButtonElement>("btn-play");
const view = new ScoreView(stage);
let current: { name: string; data: string | ArrayBuffer } | null = null;
let busy = false;

/** "Up 2 semitones (major second)". */
function intervalLabel(semitones: number): string {
  if (semitones === 0) return t("Original key");
  const names: Record<number, string> = {
    1: t("minor second"), 2: t("major second"), 3: t("minor third"), 4: t("major third"), 5: t("perfect fourth"), 6: t("tritone"),
    7: t("perfect fifth"), 8: t("minor sixth"), 9: t("major sixth"), 10: t("minor seventh"), 11: t("major seventh"), 12: t("octave"),
  };
  const n = Math.abs(semitones);
  const dir = semitones > 0 ? t("Up {n}", { n }) : t("Down {n}", { n });
  return `${dir} · ${names[n]}`;
}

transpose.append(...INTERVALS.map((i) => el("option", { value: i.value, selected: i.semitones === 0 }, intervalLabel(i.semitones))));
transpose.querySelector('option[value=""]')!.textContent = t("Original key");
rememberControls("score-viewer", [size, speed]);
view.zoom = Number(size.value);

const keyName = (key: string) => (key ? key.replace(/ (major|minor)$/, (_, m: string) => ` ${t(m)}`) : "–");

function enable(on: boolean): void {
  for (const id of ["btn-play", "btn-print", "btn-midi", "btn-mei"]) $<HTMLButtonElement>(id).disabled = !on;
}

async function open(name: string, data: string | ArrayBuffer): Promise<void> {
  if (busy) return;
  busy = true;
  current = { name, data };
  status.classList.remove("error");
  status.textContent = t("Opening the score…");
  enable(false);
  try {
    await keepOffline();
    const { key, title } = await view.load(data, transpose.value);
    $("file-name").textContent = title || name;
    $("key").textContent = keyName(key);
    status.textContent = "";
    $("drop").classList.add("compact");
    enable(true);
    rememberTool(location.pathname);
  } catch (error) {
    stage.replaceChildren();
    status.textContent = translateMessage(error instanceof Error ? error.message : String(error)) || t("This file could not be read as a score.");
    status.classList.add("error");
  } finally {
    busy = false;
  }
}

async function read(file: File): Promise<void> {
  const ext = file.name.toLowerCase().split(".").pop() ?? "";
  if (!["musicxml", "xml", "mxl", "mei", "abc"].includes(ext)) {
    status.textContent = t("{name} is not a score this tool reads. Open a MusicXML, MXL, MEI or ABC file.", { name: file.name });
    status.classList.add("error");
    return;
  }
  const data = ext === "mxl" ? await file.arrayBuffer() : await file.text();
  await open(file.name, data);
}

oneFile($("drop"), $("btn-file"), $("pick-file"), (file) => void read(file));

transpose.addEventListener("change", () => current && void open(current.name, current.data));
size.addEventListener("change", () => {
  view.zoom = Number(size.value);
  if (current) void view.render();
});

view.onStop = () => (playButton.textContent = t("Play"));
playButton.addEventListener("click", () => {
  if (view.playing) return view.stop();
  playButton.textContent = t("Stop");
  view.play(Number(speed.value)).catch(() => view.stop());
});
speed.addEventListener("change", () => {
  if (view.playing) void view.play(Number(speed.value));
});

const fileStem = () => {
  const stem = stemOf(current?.name ?? "score");
  const shift = INTERVALS.find((i) => i.value === transpose.value)?.semitones ?? 0;
  return shift ? `${stem} (${shift > 0 ? "+" : ""}${shift})` : stem;
};
$("btn-midi").addEventListener("click", () => void view.midi().then((bytes) => save(bytes, `${fileStem()}.mid`, "audio/midi")));
$("btn-mei").addEventListener("click", () => void view.mei().then((mei) => save(mei, `${fileStem()}.mei`, "application/mei+xml")));
$("btn-print").addEventListener("click", () => {
  void view.renderPrint($("print")).then(() => print());
});
