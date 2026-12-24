// Subtitles burned into the picture of a video (transcribe page): FFmpeg's subtitles filter
// (libass) with Atkinson Hyperlegible Next, white with a dark outline, at the bottom. With
// no font provider in FFmpeg.wasm, libass finds the font by its full name only.
import { ffmpeg } from "../engines/media";
import { t } from "../i18n";
import { Told } from "../errors";

const FONT_URL = "/tools/fonts/ttf/atkinson-hyperlegible-next-semibold.ttf";

/** The video with `srt` drawn on it, as an MP4 (H.264 and AAC). */
export async function burnSubtitles(file: File, srt: string, onProgress: (fraction: number) => void, signal: AbortSignal): Promise<Blob> {
  const ff = await ffmpeg(signal);
  const id = `burn${Date.now()}`;
  const dir = `/${id}`;
  const fonts = `/${id}-fonts`;
  const sub = `/${id}.srt`;
  const out = `/${id}.mp4`;
  await ff.createDir(dir);
  await ff.createDir(fonts);
  await ff.mount("WORKERFS" as never, { files: [file] }, dir);
  const response = await fetch(FONT_URL);
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${FONT_URL}`);
  const font = new Uint8Array(await response.arrayBuffer());
  await ff.writeFile(`${fonts}/atkinson.ttf`, font);
  await ff.writeFile(sub, new TextEncoder().encode(srt));
  const progress = ({ progress }: { progress: number }) => onProgress(Math.max(0, Math.min(1, progress)));
  ff.on("progress", progress);
  try {
    const style = "FontName=Atkinson Hyperlegible Next SemiBold,FontSize=20,Bold=0,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=1,Outline=2,Shadow=0,MarginV=24";
    const code = await ff.exec(["-hide_banner", "-loglevel", "error", "-i", `${dir}/${file.name}`, "-vf", `subtitles=${sub}:fontsdir=${fonts}:force_style='${style}'`, "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", out]);
    if (code !== 0) throw new Told(t("FFmpeg could not write the subtitles into this video."));
    const data = (await ff.readFile(out)) as Uint8Array;
    return new Blob([new Uint8Array(data)], { type: "video/mp4" });
  } catch (error) {
    ff.terminate();
    throw error;
  } finally {
    ff.off("progress", progress);
    for (const f of [out, sub, `${fonts}/atkinson.ttf`]) await ff.deleteFile(f).catch(() => undefined);
    await ff.unmount(dir).catch(() => undefined);
    await ff.deleteDir(dir).catch(() => undefined);
    await ff.deleteDir(fonts).catch(() => undefined);
  }
}
