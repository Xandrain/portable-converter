// Transcribe audio and video (media/transcribe/) with Whisper.
import { WHISPER } from "../../shared/whisper.mjs";
import { ffmpeg } from "../engines/media";
import { stem } from "../output";
import { formatSize, isCached, mountTool, type ToolOutput } from "../toolkit/tool";
import type { AsrMessage, AsrRequest, Words } from "./asr.worker";
import { findLanguage, pieces, SHORT, speaks, type Look } from "./speech";
import { toSrt, toText, toVtt, type Segment } from "./subtitles";
import { burnSubtitles } from "./burn";
import { LANG, t, tn } from "../i18n";
import { Told } from "../errors";
import { Runner } from "../worker";

declare const __MODELS__: string;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const model = $<HTMLSelectElement>("cmb-model");
const language = $<HTMLSelectElement>("cmb-language");
const format = $<HTMLSelectElement>("cmb-format");
const status = $("summary");
const RATE = 16000;
const VIDEO = /\.(mp4|m4v|mov|mkv|webm|avi)$/i;

type Model = keyof typeof WHISPER;
const SIZES: Record<Model, string> = { base: "81 MB (Whisper base)", small: "253 MB (Whisper small)", lb: "107 MB (LuxASR)" };
const show = (text: string) => (status.textContent = text);

/** The audio track at 16 kHz, mono: by the browser, or by FFmpeg for what it cannot read (AVI...). */
async function decode(file: File, signal: AbortSignal): Promise<Float32Array> {
  try {
    const context = new OfflineAudioContext(1, 1, RATE);
    const buffer = await context.decodeAudioData(await file.arrayBuffer());
    if (buffer.numberOfChannels === 1) return buffer.getChannelData(0);
    const mono = new Float32Array(buffer.length);
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const data = buffer.getChannelData(c);
      for (let i = 0; i < data.length; i++) mono[i] += data[i] / buffer.numberOfChannels;
    }
    return mono;
  } catch {
    show(t("Reading the audio with FFmpeg…"));
    const ff = await ffmpeg(signal);
    const dir = `/asr${Date.now()}`;
    await ff.createDir(dir);
    await ff.mount("WORKERFS" as never, { files: [file] }, dir);
    const out = `${dir}.raw`;
    try {
      const code = await ff.exec(["-hide_banner", "-loglevel", "error", "-i", `${dir}/${file.name}`, "-vn", "-ac", "1", "-ar", String(RATE), "-f", "f32le", out]);
      if (code !== 0) throw new Told(t("This file has no audio track that can be read."));
      const data = (await ff.readFile(out)) as Uint8Array;
      return new Float32Array(data.buffer, data.byteOffset, data.byteLength / 4);
    } catch (error) {
      ff.terminate();
      throw error;
    } finally {
      await ff.deleteFile(out).catch(() => undefined);
      await ff.unmount(dir).catch(() => undefined);
      await ff.deleteDir(dir).catch(() => undefined);
    }
  }
}

let worker: Worker | undefined;
const newRunner = () =>
  new Runner<AsrRequest, AsrMessage>(
    () => (worker = new Worker(new URL("./asr.worker.ts", import.meta.url), { type: "module" })),
    () => t("Whisper stopped (not enough memory?)."),
  );
let whisper = newRunner();

/** The words of a piece in `language`, or, for "", the first look at it. */
async function ask<Answer extends Look | Words>(audio: Float32Array, model: Model, language: string, status: (m: AsrMessage) => void, signal: AbortSignal): Promise<Answer> {
  const read = (m: AsrMessage): Answer | undefined => {
    if (m.kind === "error") throw new Error(m.error);
    if (m.kind === "done") return m.words as Answer;
    if (m.kind === "look") return m.look as Answer;
    status(m);
  };
  signal.throwIfAborted();
  try {
    return await whisper.run({ audio, ...WHISPER[model], language }, read, { transfer: [audio.buffer], signal });
  } catch (error) {
    // Its libraries keep what failed (a download cut short): the next try gets a new worker.
    worker?.terminate();
    whisper = newRunner();
    throw error;
  }
}

/** "fr" -> "French", in the page's language. Whisper still writes Javanese the old way. */
const languageName = (code: string) => new Intl.DisplayNames([LANG], { type: "language" }).of(code === "jw" ? "jv" : code) ?? code;

/** Luxembourgish has its own model, the only one that writes it: the list then shows no other. */
const models = [...model.options];
const luxembourgish = new Option(t("For Luxembourgish"), "lb");
let usual = model.value;
function listModels(): void {
  const own = language.value === "lb";
  if (model.value !== "lb") usual = model.value;
  model.replaceChildren(...(own ? [luxembourgish] : models));
  model.value = own ? "lb" : usual;
  model.disabled = own;
}
// Before mountTool, which brings back the last settings and keeps the new ones.
language.addEventListener("change", listModels);
listModels();

const tool = mountTool({
  id: "transcribe",
  accepts: ["mp3", "wav", "m4a", "aac", "flac", "ogg", "oga", "opus", "mp4", "m4v", "mov", "mkv", "webm", "avi"],
  zipName: "transcripts.zip",
  totals: false,
  // Whisper small, and FFmpeg drawing the subtitles into a video, need much memory.
  get heavy() {
    return model.value === "small" || format.value === "burn";
  },
  engine: {
    get size() {
      return SIZES[model.value as Model];
    },
    cached: () => {
      const { repo, revision } = WHISPER[model.value as Model];
      return isCached(new URL(`${__MODELS__}${repo}/${revision}/onnx/decoder_model_merged_quantized.onnx`, location.href).href);
    },
  },
  settings: () => ({ model: model.value as Model, language: language.value, format: format.value }),
  async run(file, s, progress, signal): Promise<ToolOutput[]> {
    if (s.format === "burn" && !VIDEO.test(file.name)) throw new Told(t("Only a video can get its subtitles in the picture. Choose SRT or VTT for a recording."));
    progress(null);
    show(t("Reading the audio…"));
    const audio = await decode(file, signal);
    const duration = audio.length / RATE;
    const parts = pieces(audio, RATE);
    if (!parts.length) throw new Told(t("No sound in this file."));
    const hesitant = parts.map(([start, end]) => s.model === "base" && end - start < SHORT * RATE);
    const minutes = Math.round(duration / 60);
    let found = "";
    let now = 0;
    const listening = () => {
      const at = parts[now][0];
      progress(parts.length > 1 ? at / audio.length : null);
      const far = duration < 120 ? t("Listening…") : t("Listening… {n} of {total} minutes", { n: Math.floor(at / RATE / 60), total: minutes });
      show(`${far} ${found}`.trim());
    };
    const status = (m: AsrMessage) => {
      if (m.kind !== "download") return listening();
      progress(m.loaded / m.total);
      show(t("Downloading Whisper: {loaded} of {total}…", { loaded: formatSize(m.loaded), total: formatSize(m.total) }));
    };
    const hear = <Answer extends Look | Words>(i: number, language: string) => ask<Answer>(audio.slice(...parts[(now = i)]), s.model, language, status, signal);
    const looks: Promise<Look>[] = [];
    const look = (i: number) => (looks[i] ??= hear<Look>(i, ""));
    show(t("Loading Whisper…"));
    const spoken = s.language || (await findLanguage(hesitant, look));
    if (spoken && !s.language) found = t("Language found: {language}.", { language: languageName(spoken) });
    const segments: Segment[] = [];
    for (let i = 0; spoken && i < parts.length; i++) {
      const heard = await look(i);
      if (!speaks(heard, hesitant[i])) continue;
      const { chunks, likelihood } = await hear<Words>(i, spoken);
      if (!speaks(heard, hesitant[i], likelihood)) continue;
      const [start, end] = parts[i].map((sample) => sample / RATE);
      for (const c of chunks) {
        // Over a noise Whisper sometimes writes "..." and nothing else.
        if (/[\p{L}\p{N}]/u.test(c.text)) segments.push({ start: start + c.start, end: Math.min(end, start + (c.end ?? end)), text: c.text });
      }
    }
    if (!segments.length) throw new Told(t("No speech was recognized in this file."));
    const words = toText(segments).trim().split(/\s+/).length;
    const note = `${minutes || "<1"} min, ${tn(words, "{n} word", "{n} words")}${found && `. ${found}`}`;
    if (s.format === "burn") {
      const srt = toSrt(segments);
      show(t("Writing the subtitles into the video…"));
      const video = await burnSubtitles(file, srt, (f) => progress(f), signal);
      return [
        { name: `${stem(file.name)} (${t("subtitled")}).mp4`, blob: video, note },
        { name: `${stem(file.name)}.srt`, blob: new Blob([srt], { type: "application/x-subrip;charset=utf-8" }) },
      ];
    }
    const text = s.format === "srt" ? toSrt(segments) : s.format === "vtt" ? toVtt(segments) : toText(segments);
    const type = s.format === "vtt" ? "text/vtt" : s.format === "srt" ? "application/x-subrip" : "text/plain";
    return [{ name: `${stem(file.name)}.${s.format}`, blob: new Blob([text], { type: `${type};charset=utf-8` }), note }];
  },
});
for (const setting of [model, language, format]) setting.addEventListener("change", () => tool.refresh());
