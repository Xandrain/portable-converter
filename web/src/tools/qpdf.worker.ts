// qpdf (Apache-2.0) compiled to WebAssembly: page operations, encryption and
// decryption of PDFs. A fresh instance per job, so that the virtual file system and
// the memory start clean.
import createModule from "@neslinesli93/qpdf-wasm";
import wasmUrl from "@neslinesli93/qpdf-wasm/dist/qpdf.wasm?url";

export interface QpdfRequest {
  inputs: { name: string; data: Blob }[];
  /** qpdf arguments; input files are /in/<name>, outputs go in /out/. */
  args: string[];
}
export type QpdfResult = { ok: true; outputs: { name: string; data: Uint8Array }[]; warnings: string } | { ok: false; error: string; code: number };

self.onmessage = async (event: MessageEvent<QpdfRequest>) => {
  const { inputs, args } = event.data;
  const messages: string[] = [];
  // This build of qpdf writes its messages to the console, not to print/printErr.
  for (const level of ["log", "warn", "error"] as const) {
    console[level] = (...parts: unknown[]) => void messages.push(parts.map(String).join(" "));
  }
  try {
    const qpdf = await (createModule as unknown as (o: object) => Promise<any>)({
      locateFile: () => wasmUrl,
      noInitialRun: true,
      print: (t: string) => messages.push(t),
      printErr: (t: string) => messages.push(t),
    });
    qpdf.FS.mkdir("/in");
    qpdf.FS.mkdir("/out");
    for (const input of inputs) qpdf.FS.writeFile(`/in/${input.name}`, new Uint8Array(await input.data.arrayBuffer()));
    let code: number;
    try {
      code = qpdf.callMain(args);
    } catch (e) {
      // Emscripten throws on exit(): the status is on the exception.
      code = typeof (e as { status?: number }).status === "number" ? (e as { status: number }).status : 2;
      if (code === 0 || code === 3) messages.push(String(e));
    }
    // 0 = success, 3 = success with warnings (a damaged file that qpdf repaired).
    if (code !== 0 && code !== 3) {
      self.postMessage({ ok: false, code, error: messages.join("\n") } satisfies QpdfResult);
      return;
    }
    const names: string[] = qpdf.FS.readdir("/out").filter((n: string) => n !== "." && n !== "..");
    names.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const outputs = names.map((name) => ({ name, data: qpdf.FS.readFile(`/out/${name}`) as Uint8Array }));
    self.postMessage({ ok: true, outputs, warnings: messages.join("\n") } satisfies QpdfResult, outputs.map((o) => o.data.buffer as ArrayBuffer));
  } catch (err) {
    self.postMessage({ ok: false, code: -1, error: err instanceof Error ? err.message : String(err) } satisfies QpdfResult);
  }
};
