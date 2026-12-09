// The web FFmpeg engine builds the same arguments as the desktop adapter.
import { expect, it } from "vitest";
import cases from "@spec/cases/ffmpeg.json";
import { buildCommand, parseProbe, parseProgress, type MediaInfo } from "../src/engines/ffmpegArgs";
import { defaultSettings } from "../src/settings";

interface Case {
  input: string;
  output: string;
  settings: Record<string, string | number>;
  info: Partial<MediaInfo>;
  args?: string[];
  error?: string;
}

it.each((cases.cases as Case[]).map((c) => [`${c.input} -> ${c.output} ${JSON.stringify(c.settings)}`, c]))(
  "%s",
  (_name, c) => {
    const s = defaultSettings();
    for (const [k, v] of Object.entries(c.settings)) {
      if (k === "trim_start") s.trimStart = Number(v);
      else if (k === "trim_end") s.trimEnd = Number(v);
      else (s as unknown as Record<string, unknown>)[k] = v;
    }
    const info: MediaInfo = { duration: null, video_codec: null, audio_codec: null, width: null, height: null, audio_channels: null, ...c.info };
    const run = () => buildCommand(c.input, c.output, s, info, "{in}", "{out}");
    if (c.error) expect(run).toThrow(c.error);
    else expect(run()).toEqual(c.args);
  },
);

it("parses ffprobe output", () => {
  const info = parseProbe(JSON.stringify({
    format: { duration: "12.5" },
    streams: [
      { codec_type: "video", codec_name: "mjpeg", disposition: { attached_pic: 1 } },
      { codec_type: "audio", codec_name: "aac", channels: 6 },
      { codec_type: "video", codec_name: "h264", width: 1280, height: 720 },
    ],
  }));
  expect(info).toMatchObject({ duration: 12.5, video_codec: "h264", audio_codec: "aac", audio_channels: 6, width: 1280 });
});

it("reads progress lines", () => {
  expect(parseProgress("out_time_us=5000000", 10)).toBe(0.5);
  expect(parseProgress("progress=end", null)).toBe(1);
  expect(parseProgress("frame=10", 10)).toBeNull();
});
