// qpdf (Apache-2.0) compiled to WebAssembly: page operations, encryption and
// decryption of PDFs. A fresh instance per request, so that the virtual file system and
// the memory start clean.
import createModule from "@neslinesli93/qpdf-wasm";
import wasmUrl from "@neslinesli93/qpdf-wasm/dist/qpdf.wasm?url";
import { reason } from "../download";
import { mergeAll, openQpdf, QpdfFailure, takeEachPage, takePages, unlock, UnreadableFiles, type Lost } from "./qpdfJobs";

export interface QpdfRequest {
  inputs: { name: string; data: Blob }[];
  job: QpdfJob;
}
export type QpdfJob =
  /** qpdf arguments; input files are /in/<name>, outputs go in /out/. */
  | { args: string[] }
  /** The pages of each range of the first file, one PDF per range, then turned. */
  | { take: string[]; turns?: string[] }
  /** One PDF per page of the first file. */
  | { each: true }
  /** Every file in one PDF. */
  | { merge: true }
  /** The first file without its password or its restrictions. */
  | { password: string };

export type QpdfResult =
  | { progress: number }
  /** A new PDF, sent as soon as it is ready: all of them at once would fill a phone. */
  | { data: Uint8Array }
  /** The end, with what the new PDFs could not keep. */
  | { ok: true; lost: Lost[] }
  /** `files`: the messages of qpdf by place in the list, when only some files are to blame. */
  | { ok: false; error: string; code: number; files?: [number, string][] };

const post = (message: QpdfResult, transfer: Transferable[] = []) => self.postMessage(message, { transfer });

self.onmessage = async (event: MessageEvent<QpdfRequest>) => {
  const { inputs, job } = event.data;
  try {
    const qpdf = await openQpdf(createModule, wasmUrl);
    for (const input of inputs) qpdf.write(`/in/${input.name}`, new Uint8Array(await input.data.arrayBuffer()));
    const first = `/in/${inputs[0]?.name}`;
    const progress = (fraction: number) => post({ progress: fraction });
    const send = () => {
      for (const { data } of qpdf.results()) post({ data }, [data.buffer as ArrayBuffer]);
    };
    const lost = new Set<Lost>();
    if ("args" in job) qpdf.run(...job.args);
    else if ("password" in job) unlock(qpdf, first, job.password);
    else if ("merge" in job) for (const what of mergeAll(qpdf, inputs.map((i) => `/in/${i.name}`))) lost.add(what);
    else if ("each" in job) for (const what of takeEachPage(qpdf, first, progress)) lost.add(what);
    else {
      job.take.forEach((range, i) => {
        for (const what of takePages(qpdf, first, range, `/out/${i}.pdf`, job.turns)) lost.add(what);
        send();
        progress((i + 1) / job.take.length);
      });
    }
    send();
    post({ ok: true, lost: [...lost] });
  } catch (err) {
    const error = await reason(err);
    post({ ok: false, error, code: err instanceof QpdfFailure ? err.code : -1, files: err instanceof UnreadableFiles ? err.files : undefined });
  }
};
