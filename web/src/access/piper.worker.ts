// Read aloud: Piper voices (VITS models, rhasspy/piper-voices) on onnxruntime-web, with
// Piper's phonemizer (espeak-ng compiled to WebAssembly), in a worker. Follows the
// inference of piper-tts-web (MIT, Mintplex Labs / diffusion studio). Every file comes from
// this site: the phonemizer from /tools/piper/, the voices from R2.
import * as ortWasm from "onnxruntime-web/wasm";
import type { InferenceSession, Tensor } from "onnxruntime-common";
import createPiperPhonemize from "piper-phonemize";
import { mergeClusters, type Clusters } from "./clusters";

declare const __PIPER_BASE__: string;
declare const __BGREMOVAL_BASE__: string;

export type PiperRequest =
  | { kind: "load"; model: string; config: string }
  | { kind: "speak"; id: number; text: string; speed: number };

export type PiperMessage =
  | { kind: "download"; loaded: number; total: number }
  | { kind: "ready" }
  | { kind: "audio"; id: number; pcm: Float32Array; rate: number }
  | { kind: "error"; id?: number; error: string };

interface VoiceConfig extends Clusters {
  audio: { sample_rate: number };
  espeak: { voice: string };
  inference: { noise_scale: number; length_scale: number; noise_w: number };
  num_speakers?: number;
}

// The WebAssembly-only build of onnxruntime-web, typed as the full package.
const ort = ortWasm as unknown as typeof import("onnxruntime-common");

const post = (m: PiperMessage, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(m, transfer);
const origin = self.location.origin;

ort.env.wasm.wasmPaths = {
  mjs: `${origin}${__BGREMOVAL_BASE__}ort/ort-wasm-simd-threaded.mjs`,
  wasm: `${origin}${__BGREMOVAL_BASE__}ort/ort-wasm-simd-threaded.wasm`,
};
ort.env.wasm.numThreads = Math.min(4, navigator.hardwareConcurrency || 1);

/** Fetches with progress, through the service worker's cache. */
async function download(url: string, onProgress: (loaded: number, total: number) => void): Promise<ArrayBuffer> {
  const response = await fetch(url);
  // A page instead of a file: the file is missing (a server's not-found page).
  if (!response.ok || !response.body || response.headers.get("Content-Type")?.includes("text/html")) throw new Error(`HTTP ${response.ok ? 404 : response.status}: ${url}`);
  const total = Number(response.headers.get("Content-Length") ?? 0);
  const reader = response.body.getReader();
  const parts: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    loaded += value.length;
    onProgress(loaded, total);
  }
  const out = new Uint8Array(loaded);
  let at = 0;
  for (const p of parts) out.set(p, at), (at += p.length);
  return out.buffer;
}

let phonemizer: Promise<{ wasm: ArrayBuffer; data: ArrayBuffer }> | null = null;
let voice: { key: string; session: Promise<InferenceSession>; config: Promise<VoiceConfig> } | null = null;

function load(model: string, configUrl: string): void {
  const key = model;
  if (voice?.key === key) return;
  const files = new Map<string, { loaded: number; total: number }>();
  const progress = (name: string) => (loaded: number, total: number) => {
    files.set(name, { loaded, total: Math.max(total, loaded) });
    let sum = 0;
    let all = 0;
    for (const f of files.values()) (sum += f.loaded), (all += f.total);
    post({ kind: "download", loaded: sum, total: all });
  };
  phonemizer ??= Promise.all([
    download(`${__PIPER_BASE__}piper_phonemize.data`, progress("data")),
    download(`${__PIPER_BASE__}piper_phonemize.wasm`, progress("wasm")),
  ]).then(([data, wasm]) => ({ data, wasm }));
  phonemizer.catch(() => (phonemizer = null));
  const config = fetch(configUrl).then((r) => {
    if (!r.ok || r.headers.get("Content-Type")?.includes("text/html")) throw new Error(`HTTP ${r.ok ? 404 : r.status}: ${configUrl}`);
    return r.json() as Promise<VoiceConfig>;
  });
  const session = download(model, progress("model")).then((bytes) => ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] }));
  voice = { key, session, config };
  Promise.all([session, config]).catch(() => (voice = null));
}

/** Phoneme ids of `text` for the voice's espeak language (piper_phonemize, as in Piper). */
async function phonemeIds(text: string, language: string): Promise<number[]> {
  const files = await phonemizer!;
  return new Promise((resolve, reject) => {
    let done = false;
    createPiperPhonemize({
      print: (line) => {
        if (done) return;
        done = true;
        try {
          resolve((JSON.parse(line) as { phoneme_ids: number[] }).phoneme_ids);
        } catch (error) {
          reject(error);
        }
      },
      printErr: (line) => {
        if (!done && /error/i.test(line)) (done = true), reject(new Error(line));
      },
      locateFile: (path) => `${__PIPER_BASE__}${path}`,
      // The files are fetched once: each phrase gets a fresh copy of the module.
      wasmBinary: files.wasm,
      getPreloadedPackage: () => files.data.slice(0),
    })
      .then((module) => module.callMain(["-l", language, "--input", JSON.stringify([{ text }]), "--espeak_data", "/espeak-ng-data"]))
      .catch(reject);
  });
}

async function speak(id: number, text: string, speed: number): Promise<void> {
  if (!voice) throw new Error("No voice loaded.");
  const [session, config] = await Promise.all([voice.session, voice.config]);
  const ids = mergeClusters(await phonemeIds(text, config.espeak.voice), config);
  const feeds: Record<string, Tensor> = {
    input: new ort.Tensor("int64", BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
    input_lengths: new ort.Tensor("int64", BigInt64Array.from([BigInt(ids.length)]), [1]),
    scales: new ort.Tensor("float32", Float32Array.from([config.inference.noise_scale, config.inference.length_scale / speed, config.inference.noise_w]), [3]),
  };
  if ((config.num_speakers ?? 1) > 1) feeds.sid = new ort.Tensor("int64", BigInt64Array.from([0n]), [1]);
  const out = await session.run(feeds);
  const pcm = Float32Array.from(out.output.data as Float32Array);
  post({ kind: "audio", id, pcm, rate: config.audio.sample_rate }, [pcm.buffer]);
}

// One phrase at a time, in order.
let chain: Promise<void> = Promise.resolve();

self.onmessage = (event: MessageEvent<PiperRequest>) => {
  const m = event.data;
  if (m.kind === "load") {
    load(m.model, m.config);
    Promise.all([voice!.session, voice!.config, phonemizer!]).then(
      () => post({ kind: "ready" }),
      (error) => post({ kind: "error", error: error instanceof Error ? error.message : String(error) }),
    );
    return;
  }
  chain = chain.then(() => speak(m.id, m.text, m.speed).catch((error) => post({ kind: "error", id: m.id, error: error instanceof Error ? error.message : String(error) })));
};
