// Audio and video tools: trim without re-encoding (Mediabunny) and normalize the
// volume (FFmpeg loudnorm). The page says which with <main data-tool="...">.
import { ffmpeg, NOT_MEDIA } from "../engines/media";
import { stem } from "../output";
import { parseTime } from "../settings";
import { extensionOf, isCached, mountTool, type ToolOutput } from "../toolkit/tool";

declare const __FFMPEG_WASM__: string;
import { correctFilter, encoderArgs, measureFilter, parseMeasured, TARGETS } from "./loudnorm";
import { formatNumber, t, timeText } from "../i18n";
import { BadSetting, lengthText, Told } from "../errors";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const tool = document.querySelector("main")!.dataset.tool;

function readTimes(): { start: number | null; end: number | null } {
  const error = $("time-error");
  const wrong = (field: HTMLInputElement, message: string) => {
    error.textContent = message;
    error.hidden = false;
    return new BadSetting(message, field);
  };
  error.hidden = true;
  const [start, end] = ["time-start", "time-end"].map((id) => {
    const field = $<HTMLInputElement>(id);
    try {
      return parseTime(field.value);
    } catch {
      throw wrong(field, t("Type times like 90, 1:30 or 1:02:03.5."));
    }
  });
  if (start === null && end === null) throw wrong($("time-start"), t("Type a start or an end time."));
  if (start !== null && end !== null && end <= start) throw wrong($("time-end"), t("The end must come after the start."));
  return { start, end };
}

/** In the names of the files. */
const formatTime = (s: number) => {
  const m = Math.floor(s / 60);
  const sec = s - m * 60;
  return `${m}:${sec.toFixed(1).padStart(4, "0")}`;
};

// ------------------------------------------------------------------ trim

const TRIM_INPUTS = ["mp4", "m4v", "mov", "mkv", "webm", "mp3", "m4a", "ogg", "oga", "opus", "flac", "wav", "aac"];

function trim(): void {
  const exact = $<HTMLInputElement>("chk-exact");
  mountTool({
    id: "trim-media",
    accepts: TRIM_INPUTS,
    zipName: "trimmed.zip",
    settings: () => ({ ...readTimes(), exact: exact.checked }),
    async run(file, s, progress, signal): Promise<ToolOutput[]> {
      const mb = await import("mediabunny");
      const ext = extensionOf(file.name);
      const format = (
        {
          mp4: () => new mb.Mp4OutputFormat({ fastStart: "in-memory" }),
          m4v: () => new mb.Mp4OutputFormat({ fastStart: "in-memory" }),
          m4a: () => new mb.Mp4OutputFormat({ fastStart: "in-memory" }),
          mov: () => new mb.MovOutputFormat({ fastStart: "in-memory" }),
          mkv: () => new mb.MkvOutputFormat(),
          webm: () => new mb.WebMOutputFormat(),
          mp3: () => new mb.Mp3OutputFormat(),
          ogg: () => new mb.OggOutputFormat(),
          oga: () => new mb.OggOutputFormat(),
          opus: () => new mb.OggOutputFormat(),
          flac: () => new mb.FlacOutputFormat(),
          wav: () => new mb.WavOutputFormat(),
          aac: () => new mb.AdtsOutputFormat(),
        } as Record<string, () => InstanceType<typeof mb.OutputFormat>>
      )[ext]();
      const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
      try {
        const duration = await input.computeDuration();
        const start = s.start ?? 0;
        const end = Math.min(s.end ?? duration, duration);
        if (start >= duration) throw new Told(lengthText(duration));
        const target = new mb.BufferTarget();
        const conversion = await mb.Conversion.init({
          input,
          output: new mb.Output({ format, target }),
          trim: { start, end },
          // Copy the encoded data: the cut lands on the key frame at or before the start.
          copy: s.exact ? false : { mode: "preferred", boundaryPolicy: "expand", shiftTolerance: Infinity },
        });
        if (!conversion.isValid) {
          throw new Told(t("This file cannot be cut in this browser."));
        }
        conversion.onProgress = (p) => progress(p);
        signal.addEventListener("abort", () => void conversion.cancel(), { once: true });
        await conversion.execute();
        const blob = new Blob([target.buffer!], { type: format.mimeType });
        const kept = t("{duration} kept", { duration: timeText(end - start) });
        const note = s.end !== null && s.end >= duration + 0.1 ? `${kept}. ${lengthText(duration)}` : kept;
        return [{ name: `${stem(file.name)} (${formatTime(start)}-${formatTime(end)}).${ext}`, blob, note }];
      } finally {
        input.dispose?.();
      }
    },
  });
}

// ------------------------------------------------------------------ normalize

let job = 0;

function normalize(): void {
  const target = $<HTMLSelectElement>("cmb-target");
  mountTool({
    id: "normalize-volume",
    accepts: ["mp3", "wav", "flac", "ogg", "oga", "m4a", "aac", "mp4", "m4v", "mov", "mkv", "webm"],
    zipName: "normalized.zip",
    totals: false,
    engine: { size: "32 MB", cached: () => isCached(new URL(__FFMPEG_WASM__, location.origin).href) },
    settings: () => TARGETS[target.value],
    async run(file, goal, progress, signal): Promise<ToolOutput[]> {
      progress(null);
      const ff = await ffmpeg(signal);
      const n = ++job;
      const dir = `/norm${n}`;
      const inPath = `${dir}/${file.name}`;
      const ext = extensionOf(file.name);
      const outPath = `/norm-out${n}.${ext}`;
      const log: string[] = [];
      const onLog = ({ message }: { message: string }) => void log.push(message);
      await ff.createDir(dir);
      await ff.mount("WORKERFS" as never, { files: [file] }, dir);
      ff.on("log", onLog);
      try {
        // ffprobe's "-v error" stays set in this FFmpeg instance: the runs below set "-loglevel info" again.
        // Sample rate of the source: loudnorm works at 192 kHz, the output goes back to it.
        const probe = `/norm-probe${n}.json`;
        await ff.ffprobe(["-v", "error", "-show_entries", "stream=codec_type,sample_rate", "-of", "json", inPath, "-o", probe]);
        const streams: { codec_type: string; sample_rate?: string }[] = JSON.parse(new TextDecoder().decode((await ff.readFile(probe)) as Uint8Array)).streams ?? [];
        if (!streams.length) throw new Error(NOT_MEDIA);
        const rate = Number(streams.find((s) => s.codec_type === "audio")?.sample_rate) || null;
        if (rate === null) throw new Told(t("This file has no sound."));
        log.length = 0;
        if ((await ff.exec(["-hide_banner", "-nostats", "-loglevel", "info", "-i", inPath, "-vn", "-af", measureFilter(goal), "-f", "null", "/dev/null"])) !== 0) throw new Told(t("The loudness could not be measured."));
        const measured = parseMeasured(log);
        progress(0.5);
        const code = await ff.exec(["-hide_banner", "-nostats", "-loglevel", "info", "-y", "-i", inPath, "-map", "0:a:0", ...(["mp4", "m4v", "mov", "mkv", "webm"].includes(ext) ? ["-map", "0:v:0?"] : []), "-af", correctFilter(goal, measured), ...encoderArgs(ext, rate), "-map_metadata", "0", outPath]);
        if (code !== 0) throw new Error(`FFmpeg: ${log.slice(-2).join(" ")}`);
        const data = (await ff.readFile(outPath)) as Uint8Array;
        await ff.deleteFile(outPath).catch(() => {});
        const change = goal.i - Number(measured.input_i);
        const one = (v: number) => formatNumber(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
        const note = t("Was {before} LUFS, now {after} LUFS ({change} dB)", { before: one(Number(measured.input_i)), after: formatNumber(goal.i), change: `${change >= 0 ? "+" : ""}${one(change)}` });
        return [{ name: file.name, blob: new Blob([data as BlobPart], { type: file.type }), note }];
      } catch (error) {
        ff.terminate();
        throw error;
      } finally {
        ff.off("log", onLog);
        await ff.unmount(dir).catch(() => {});
        await ff.deleteDir(dir).catch(() => {});
      }
    },
  });
}

({ trim, normalize })[tool as "trim"]?.();
