// Video to GIF: Mediabunny decodes the frames with the browser's video decoder, gifski
// (AGPL-3.0, with pngquant's libimagequant) builds palettes across frames.
import encode from "gifski-wasm";

export interface GifRequest {
  file: Blob;
  start: number | null;
  end: number | null;
  width: number;
  fps: number;
  quality: number;
}
export type GifMessage =
  | { kind: "progress"; value: number }
  | { kind: "done"; data: Uint8Array; frames: number; seconds: number }
  | { kind: "error"; error: string; vars?: Record<string, number> };

/** Errors are posted in English and translated by the page (gif.ts), with their numbers. */
class GifError extends Error {
  constructor(message: string, readonly vars?: Record<string, number>) {
    super(message);
  }
}

/** About 600 frames of 640 pixels already need some 600 MB. */
export const MAX_FRAMES = 600;

const post = (m: GifMessage, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(m, transfer);

self.onmessage = async (event: MessageEvent<GifRequest>) => {
  const r = event.data;
  try {
    const mb = await import("mediabunny");
    const input = new mb.Input({ source: new mb.BlobSource(r.file), formats: mb.ALL_FORMATS });
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error("This file has no video.");
    if (!(await track.canDecode())) throw new Error("This browser cannot read this video.");
    const duration = await input.computeDuration();
    const start = Math.max(0, r.start ?? 0);
    const end = Math.min(r.end ?? duration, duration);
    if (start >= duration) throw new GifError("This file is {duration} long.", { duration });
    if (end <= start) throw new Error("Nothing to keep between this start and end.");
    const count = Math.max(2, Math.round((end - start) * r.fps));
    if (count > MAX_FRAMES) {
      throw new GifError("Too long for a GIF: keep at most {seconds} seconds at {fps} frames per second (set a start and an end).", { seconds: Math.floor(MAX_FRAMES / r.fps), fps: r.fps });
    }
    const width = Math.min(r.width, track.displayWidth);
    const sink = new mb.CanvasSink(track, { width, poolSize: 0 });
    const times = Array.from({ length: count }, (_, i) => start + i / r.fps);
    const frames: Uint8Array[] = [];
    let height = 0;
    for await (const wrapped of sink.canvasesAtTimestamps(times)) {
      if (!wrapped) continue;
      const canvas = wrapped.canvas as OffscreenCanvas;
      height = canvas.height;
      const ctx = canvas.getContext("2d") as OffscreenCanvasRenderingContext2D;
      frames.push(new Uint8Array(ctx.getImageData(0, 0, canvas.width, canvas.height).data.buffer));
      post({ kind: "progress", value: (frames.length / count) * 0.5 });
    }
    input.dispose?.();
    if (frames.length < 2) throw new Error("Not enough frames in this part of the video.");
    post({ kind: "progress", value: 0.55 });
    const data = await encode({ frames, width, height, fps: r.fps, quality: r.quality, repeat: 0 });
    post({ kind: "done", data, frames: frames.length, seconds: end - start }, [data.buffer]);
  } catch (err) {
    post({ kind: "error", error: err instanceof Error ? err.message : String(err), vars: err instanceof GifError ? err.vars : undefined });
  }
};
