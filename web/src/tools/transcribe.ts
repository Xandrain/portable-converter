// Transcribe audio and video (media/transcribe/) with Whisper.
import { WHISPER } from "../../shared/whisper.mjs";
import { ffmpeg } from "../engines/media";
import { stem } from "../output";
import { formatSize, isCached, mountTool, type ToolOutput } from "../toolkit/tool";
import type { AsrChunk, AsrMessage, AsrRequest } from "./asr.worker";
import { cutPoints, toSrt, toText, toVtt, type Segment } from "./subtitles";
import { burnSubtitles } from "./burn";
import { t, tn } from "../i18n";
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

const SIZES: Record<string, string> = { base: "105 MB (Whisper base)", small: "280 MB (Whisper small)" };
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

const whisper = new Runner<AsrRequest, AsrMessage>(
  () => new Worker(new URL("./asr.worker.ts", import.meta.url), { type: "module" }),
  () => t("Whisper stopped (not enough memory?)."),
);

function transcribePart(audio: Float32Array, s: { model: keyof typeof WHISPER; language: string }, onDownload: (loaded: number, total: number) => void, signal: AbortSignal): Promise<AsrChunk[]> {
  const { repo, revision } = WHISPER[s.model];
  const read = (m: AsrMessage): AsrChunk[] | undefined => {
    if (m.kind === "error") throw new Error(m.error);
    if (m.kind === "done") return m.chunks;
    if (m.kind === "ready") show("Listening…");
    else onDownload(m.loaded, m.total);
  };
  return whisper.run({ audio, repo, revision, language: s.language }, read, { transfer: [audio.buffer], signal });
}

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
      return SIZES[model.value];
    },
    cached: () => {
      const { repo, revision } = WHISPER[model.value as keyof typeof WHISPER];
      return isCached(new URL(`${__MODELS__}${repo}/${revision}/onnx/decoder_model_merged_quantized.onnx`, location.href).href);
    },
  },
  settings: () => ({ model: model.value as keyof typeof WHISPER, language: language.value, format: format.value }),
  async run(file, s, progress, signal): Promise<ToolOutput[]> {
    if (s.format === "burn" && !VIDEO.test(file.name)) throw new Told(t("Only a video can get its subtitles in the picture. Choose SRT or VTT for a recording."));
    progress(null);
    show(t("Reading the audio…"));
    const audio = await decode(file, signal);
    const duration = audio.length / RATE;
    if (duration < 0.5) throw new Told(t("No sound in this file."));
    // Long recordings go in parts of about 10 minutes, cut in a silence, for the progress bar.
    const cuts = cutPoints(audio, RATE);
    const segments: Segment[] = [];
    for (let i = 0; i + 1 < cuts.length; i++) {
      const part = audio.slice(cuts[i], cuts[i + 1]);
      const offset = cuts[i] / RATE;
      const partEnd = cuts[i + 1] / RATE;
      progress(cuts.length > 2 ? cuts[i] / audio.length : null);
      if (i === 0) show(t("Loading Whisper…"));
      else show(t("Listening… {n} of {total} minutes", { n: Math.round(offset / 60), total: Math.round(duration / 60) }));
      const chunks = await transcribePart(part, s, (loaded, total) => {
        progress(loaded / total);
        show(t("Downloading Whisper: {loaded} of {total}…", { loaded: formatSize(loaded), total: formatSize(total) }));
      }, signal);
      for (const c of chunks) segments.push({ start: offset + c.start, end: Math.min(partEnd, offset + (c.end ?? partEnd - offset)), text: c.text });
    }
    if (s.format === "burn") {
      const srt = toSrt(segments);
      show(t("Writing the subtitles into the video…"));
      const video = await burnSubtitles(file, srt, (f) => progress(f), signal);
      return [
        { name: `${stem(file.name)} (${t("subtitled")}).mp4`, blob: video },
        { name: `${stem(file.name)}.srt`, blob: new Blob([srt], { type: "application/x-subrip;charset=utf-8" }) },
      ];
    }
    const text = s.format === "srt" ? toSrt(segments) : s.format === "vtt" ? toVtt(segments) : toText(segments);
    const type = s.format === "vtt" ? "text/vtt" : s.format === "srt" ? "application/x-subrip" : "text/plain";
    const words = text.split(/\s+/).filter(Boolean).length;
    return [{ name: `${stem(file.name)}.${s.format}`, blob: new Blob([text], { type: `${type};charset=utf-8` }), note: `${Math.round(duration / 60) || "<1"} min, ${tn(words, "{n} word", "{n} words")}` }];
  },
});
model.addEventListener("change", () => tool.refresh());
format.addEventListener("change", () => tool.refresh());
