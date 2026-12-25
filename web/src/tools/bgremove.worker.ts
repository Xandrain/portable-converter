// Background removal: IMG.LY's background-removal (AGPL-3.0) with the ISNet model
// (Apache-2.0), on onnxruntime-web, in a worker. Models and runtime are served by this
// site (resources.json of BGREMOVAL_BASE, see vite.config.ts), never by a CDN.
import { removeBackground } from "@imgly/background-removal";
import { reason } from "../download";

declare const __BGREMOVAL_BASE__: string;

export interface BgRequest {
  file: Blob;
  model: "small" | "medium";
}
export type BgMessage =
  | { kind: "download"; loaded: number; total: number }
  | { kind: "done"; blob: Blob }
  | { kind: "error"; error: string };

const post = (m: BgMessage) => (self as unknown as Worker).postMessage(m);

/** The library refuses the other types (AVIF, GIF, BMP, or none), though the browser reads such an image once its type is not said. */
const KNOWN = ["image/jpeg", "image/png", "image/webp"];
const untyped = (file: Blob) => (KNOWN.includes(file.type) ? file : new Blob([file], { type: "application/octet-stream" }));

self.onmessage = async (event: MessageEvent<BgRequest>) => {
  const { file, model } = event.data;
  try {
    const blob = await removeBackground(untyped(file), {
      publicPath: new URL(__BGREMOVAL_BASE__, self.location.origin).href,
      model: model === "small" ? "isnet_quint8" : "isnet_fp16",
      device: "cpu",
      output: { format: "image/png" },
      progress: (key, loaded, total) => {
        if (key.startsWith("fetch:/models/")) post({ kind: "download", loaded, total });
      },
    });
    post({ kind: "done", blob });
  } catch (error) {
    post({ kind: "error", error: await reason(error) });
  }
};
