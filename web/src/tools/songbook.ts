// Write a song book: songs in ABC notation (melody, chords, lyrics) engraved by abcjs,
// transposed, played with the built-in synthesizer, printed one by one or as a book.
// The songs are kept in this browser's localStorage, and saved as one .abc file.
import "../style.css";
import "../toolkit/tool.css";
import "../music/music.css";
import abcjs from "abcjs";
import { dropAnywhere } from "../drop";
import { takeFiles } from "../handoff";
import { $, el, save } from "../music/page";
import { notesOfMidi, play, type Playback } from "../music/synth";
import { rememberTool } from "../recent";
import { rememberControls } from "../remember";
import { openPage } from "../open";
import { keepOffline } from "../sw";
import { t } from "../i18n";

openPage();

interface Song {
  id: string;
  abc: string;
}

const KEY = "haineaux-tools-songbook";
const EXAMPLE = `X:1
T:Frère Jacques
C:Traditional
M:4/4
L:1/4
K:F
"F"F G A F | F G A F | A B c2 | A B c2 |
w:Frè-re Jac-ques, frè-re Jac-ques, dor-mez-vous? dor-mez-vous?
c/d/c/B/ A F | c/d/c/B/ A F |"C" F C "F"F2 |"C" F C "F"F2 |]
w:Son-nez les ma-ti-nes, son-nez les ma-ti-nes, ding, dang, dong! ding, dang, dong!
`;

const editor = $<HTMLTextAreaElement>("abc");
const paper = $("paper");
const status = $("status");
const transpose = $<HTMLSelectElement>("cmb-transpose");
const size = $<HTMLSelectElement>("cmb-size");
const playButton = $<HTMLButtonElement>("btn-play");

for (let s = -7; s <= 7; s++) {
  transpose.append(el("option", { value: String(s), selected: s === 0 }, s === 0 ? t("Original key") : t(s > 0 ? "Up {n}" : "Down {n}", { n: Math.abs(s) })));
}
rememberControls("songbook", [size]);

// ------------------------------------------------------------------ the book

function load(): Song[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (Array.isArray(list) && list.every((s) => typeof s?.id === "string" && typeof s?.abc === "string")) return list as Song[];
  } catch {
    /* fall through */
  }
  return [{ id: newId(), abc: EXAMPLE }];
}

function store(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(songs));
  } catch {
    status.textContent = t("This browser does not keep the songs: save the book to keep them.");
  }
}

function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

let songs = load();
let current = songs[0];

const titleOf = (abc: string) => /^T:\s*(.+)$/m.exec(abc)?.[1].trim() || t("Untitled song");

function renderList(): void {
  $("song-list").replaceChildren(
    ...songs.map((s) => {
      const b = el("button", { type: "button" }, titleOf(s.abc));
      if (s === current) b.setAttribute("aria-current", "true");
      b.addEventListener("click", () => select(s));
      return el("li", {}, b);
    }),
  );
}

function select(song: Song): void {
  stop();
  current = song;
  editor.value = song.abc;
  renderList();
  render();
}

// ------------------------------------------------------------------ engraving

/**
 * abcjs sets a few style attributes, which this site's Content-Security-Policy refuses;
 * while it draws, they go through the CSSOM instead (allowed, same result).
 */
function withCssom<T>(draw: () => T): T {
  const original = Element.prototype.setAttribute;
  // Its one <style> element (no text selection while dragging notes, unused here) would be
  // refused too: it becomes an inert <metadata>.
  const create = document.createElementNS;
  document.createElementNS = function (this: Document, ns: string | null, name: string, ...rest: unknown[]) {
    return (create as (...a: unknown[]) => Element).call(this, ns, name === "style" ? "metadata" : name, ...rest);
  } as typeof document.createElementNS;
  Element.prototype.setAttribute = function (this: Element, name: string, value: string) {
    if (name.toLowerCase() === "style" && "style" in this) (this as HTMLElement).style.cssText = value;
    else original.call(this, name, value);
  };
  try {
    return draw();
  } finally {
    Element.prototype.setAttribute = original;
    document.createElementNS = create;
  }
}

function draw(target: HTMLElement, abc: string): abcjs.TuneObjectArray {
  return withCssom(() =>
    abcjs.renderAbc(target, abc, {
      responsive: "resize",
      add_classes: true,
      visualTranspose: Number(transpose.value),
      scale: Number(size.value),
      staffwidth: 740,
      paddingtop: 10,
      paddingbottom: 10,
      foregroundColor: "#111",
    }),
  );
}

let tunes: abcjs.TuneObject[] = [];
function render(): void {
  tunes = draw(paper, editor.value);
  const warnings = tunes[0]?.warnings ?? [];
  status.textContent = warnings.length ? t("Line {line}: something could not be read.", { line: (warnings[0].match?.(/Line: (\d+)/)?.[1] ?? "?") as string }) : "";
}

let timer = 0;
editor.addEventListener("input", () => {
  current.abc = editor.value;
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    render();
    store();
    renderList();
    rememberTool(location.pathname);
    void keepOffline();
  }, 250);
});
transpose.addEventListener("change", () => {
  stop();
  render();
});
size.addEventListener("change", render);

// ------------------------------------------------------------------ listening

let playback: Playback | null = null;
function stop(): void {
  playback?.stop();
  playback = null;
  playButton.textContent = t("Play");
}

playButton.addEventListener("click", () => {
  if (playback) return stop();
  if (!tunes[0]) return;
  const midi = abcjs.synth.getMidiFile(tunes[0], { midiOutputType: "binary", midiTranspose: Number(transpose.value), chordsOff: false }) as Uint8Array[] | Uint8Array;
  const bytes = Array.isArray(midi) ? midi[0] : midi;
  const notes = notesOfMidi(bytes);
  if (!notes.length) return;
  playButton.textContent = t("Stop");
  const pb = play(notes);
  playback = pb;
  void pb.done.then(() => playback === pb && stop());
});

// ------------------------------------------------------------------ songs

$("btn-new").addEventListener("click", () => {
  const song = { id: newId(), abc: `X:1\nT:${t("New song")}\nM:4/4\nL:1/4\nK:C\nC D E F | G2 G2 |]\nw:\n` };
  songs.push(song);
  store();
  select(song);
  editor.focus();
});

$("btn-delete").addEventListener("click", () => {
  if (!confirmDelete()) return;
  songs = songs.filter((s) => s !== current);
  if (!songs.length) songs = [{ id: newId(), abc: EXAMPLE }];
  store();
  select(songs[0]);
});

/** A second press within 4 seconds deletes: no browser dialog. */
let armed = 0;
function confirmDelete(): boolean {
  const button = $<HTMLButtonElement>("btn-delete");
  if (Date.now() - armed < 4000) {
    armed = 0;
    button.textContent = t("Delete this song");
    return true;
  }
  armed = Date.now();
  button.textContent = t("Press again to delete");
  setTimeout(() => (button.textContent = t("Delete this song")), 4000);
  return false;
}

/** Each tune of an .abc file (they start at X:) becomes a song. */
function importAbc(text: string): number {
  const parts = text.replace(/\r\n?/g, "\n").split(/^(?=X:)/m).map((p) => p.trim()).filter((p) => /^X:/m.test(p) && /^K:/m.test(p));
  for (const abc of parts) songs.push({ id: newId(), abc: `${abc}\n` });
  if (parts.length) {
    store();
    select(songs[songs.length - parts.length]);
  }
  return parts.length;
}

async function importFiles(files: File[]): Promise<void> {
  let n = 0;
  for (const f of files) n += importAbc(await f.text());
  if (!n) status.textContent = t("No song found: a song starts with X: and has a K: line.");
}

const picker = $<HTMLInputElement>("pick-file");
$("btn-open").addEventListener("click", () => picker.click());
picker.addEventListener("change", () => {
  void importFiles([...(picker.files ?? [])]);
  picker.value = "";
});
dropAnywhere(paper, (files) => void importFiles(files.map((f) => f.file)));
void takeFiles(location.pathname).then((files) => (files.length ? importFiles(files.map((f) => f.file)) : undefined));

$("btn-save").addEventListener("click", () => {
  const book = songs.map((s, i) => s.abc.trim().replace(/^X:\s*\d+/m, `X:${i + 1}`)).join("\n\n") + "\n";
  save(book, `${t("song book")}.abc`, "text/vnd.abc");
});

// ------------------------------------------------------------------ printing

function printSongs(list: Song[]): void {
  const target = $("print");
  target.replaceChildren(
    ...list.map((s) => {
      const page = el("div", { className: "score-page" });
      draw(page, s.abc);
      return page;
    }),
  );
  print();
}
$("btn-print").addEventListener("click", () => printSongs([current]));
$("btn-print-book").addEventListener("click", () => printSongs(songs));

select(current);
