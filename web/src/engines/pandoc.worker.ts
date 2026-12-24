// Runs pandoc.wasm (58 MB, downloaded once) in a Web Worker: a conversion blocks the
// thread it runs on.
// @ts-expect-error: plain JavaScript module of pandoc-wasm, without types.
import { createPandocInstance } from "pandoc-wasm/core";
import type { PandocOptions } from "./pandocOptions";

export interface PandocRequest {
  wasmURL: string;
  options: PandocOptions;
  files: Record<string, Blob>;
}
export type PandocResponse = { data: Uint8Array; warnings: string } | { error: string };

interface Pandoc {
  convert(options: PandocOptions, stdin: string | null, files: Record<string, Blob>): Promise<{
    stderr: string;
    files: Record<string, Blob | string>;
  }>;
}

let pandoc: Promise<Pandoc> | null = null;

async function load(url: string): Promise<Pandoc> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`could not download Pandoc (HTTP ${response.status})`);
  return createPandocInstance(await response.arrayBuffer());
}

self.onmessage = async (event: MessageEvent<PandocRequest>) => {
  const { wasmURL, options, files } = event.data;
  try {
    pandoc ??= load(wasmURL);
    const instance = await pandoc.catch((error) => {
      pandoc = null;
      throw error;
    });
    const result = await instance.convert(options, null, files);
    const out = result.files[options["output-file"] as string];
    if (!(out instanceof Blob) || out.size === 0) {
      throw new Error(result.stderr.trim().split("\n").slice(-2).join(" ") || "no output");
    }
    const data = new Uint8Array(await out.arrayBuffer());
    self.postMessage({ data, warnings: result.stderr } satisfies PandocResponse, { transfer: [data.buffer] });
  } catch (error) {
    // The Haskell runtime may be left in a bad state: start a new one next time.
    pandoc = null;
    self.postMessage({ error: error instanceof Error ? error.message : String(error) } satisfies PandocResponse);
  }
};
