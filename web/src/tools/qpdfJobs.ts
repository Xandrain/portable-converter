// The jobs of the PDF tools, each one a few runs of qpdf on the same small disk: the
// files are in /in, the results in /out, what is in between in /tmp. No browser is needed
// here, so that the tests run the real thing.
import { attachments, hasBookmarks, isPacked, isTagged, joining, metadata, pageCount, pagesApart, withoutPages, type Structure } from "./pdfStructure";

export interface Qpdf {
  /** Runs qpdf and returns what it says; throws a QpdfFailure when it fails. */
  run(...args: string[]): string;
  read(path: string): Uint8Array;
  write(path: string, data: Uint8Array | string): void;
  /** The files of /out in order, each one removed once it is handed over. */
  results(): Generator<{ name: string; data: Uint8Array }>;
}

export class QpdfFailure extends Error {
  constructor(
    readonly code: number,
    message: string,
  ) {
    super(message);
  }
}

/** Some of the files to merge cannot be opened: the messages of qpdf, by place in the list. */
export class UnreadableFiles extends Error {
  constructor(readonly files: [number, string][]) {
    super(files[0][1]);
  }
}

/** What a new PDF could not keep: the bookmarks of the other files, the tags for screen
 * readers, everything but its pages; or the certainty that no other picture is in it. */
export type Lost = "bookmarks" | "tags" | "all but pages" | "certainty";

/** Starts qpdf; `createModule` is the default export of the package, `wasmUrl` its engine. */
export async function openQpdf(createModule: unknown, wasmUrl?: string): Promise<Qpdf> {
  let messages: string[] = [];
  const say = (...parts: unknown[]) => void messages.push(parts.map(String).join(" "));
  const options = { noInitialRun: true, print: say, printErr: say, ...(wasmUrl ? { locateFile: () => wasmUrl } : {}) };
  // This build writes its messages to the console it finds when it starts, not to print.
  const { log, warn, error } = console;
  Object.assign(console, { log: say, warn: say, error: say });
  const module = await (createModule as (o: object) => Promise<any>)(options).finally(() => Object.assign(console, { log, warn, error }));
  for (const dir of ["/in", "/out"]) module.FS.mkdir(dir);
  return {
    run(...args) {
      messages = [];
      let code: number;
      try {
        code = module.callMain(args);
      } catch (e) {
        // Emscripten throws on exit(): the status is on the exception.
        code = typeof (e as { status?: number }).status === "number" ? (e as { status: number }).status : -1;
        if (code < 0) messages.push(String(e));
      }
      // 0 = success, 3 = success with warnings (a damaged file that qpdf repaired).
      if (code !== 0 && code !== 3) throw new QpdfFailure(code, messages.join("\n"));
      return messages.join("\n");
    },
    read: (path) => module.FS.readFile(path),
    write: (path, data) => module.FS.writeFile(path, data),
    *results() {
      const names = (module.FS.readdir("/out") as string[]).filter((n) => !n.startsWith("."));
      for (const name of names.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))) {
        const data = module.FS.readFile(`/out/${name}`) as Uint8Array;
        module.FS.unlink(`/out/${name}`);
        yield { name, data };
      }
    },
  };
}

const json = (q: Qpdf, path: string) => JSON.parse(new TextDecoder().decode(q.read(path))) as Structure;

/** The structure of a PDF, streams left out. */
function structure(q: Qpdf, path: string): Structure {
  q.run(path, "--json-output", "--json-stream-data=none", "/tmp/structure.json");
  const file = json(q, "/tmp/structure.json");
  // In a damaged file qpdf leaves pages out: the numbers must mean the same pages.
  if (pageCount(file) !== Number(q.run("--show-npages", path).split("\n").pop())) throw new Error("the pages are counted differently");
  return file;
}

/**
 * A PDF and its structure. qpdf first writes the file anew when its pages are not in order,
 * and when its objects are packed together (object streams): while it works, qpdf unpacks a
 * group when it needs one object of it, and the others come back as they were before the
 * changes, with what these had emptied. `out` packs them again in the new PDF.
 */
function reading(q: Qpdf, input: string): { path: string; file: Structure; out: string[] } {
  let order: string[] = [];
  try {
    const file = structure(q, input);
    if (!isPacked(file)) return { path: input, file, out: [] };
  } catch {
    order = ["--pages", ".", "1-z", "--"];
  }
  const path = input.replace("/in/", "/tmp/");
  q.run(input, "--object-streams=disable", ...order, path);
  return { path, file: structure(q, path), out: ["--object-streams=generate"] };
}

/** The arguments that apply changes to the first file. */
function changing(q: Qpdf, changes: Structure): string[] {
  if (!Object.keys(changes.qpdf[1]).length) return [];
  q.write("/tmp/changes.json", JSON.stringify(changes));
  return ["--update-from-json=/tmp/changes.json"];
}

/** Illustrator and InDesign put a picture of the first page in the description of the file. */
function withoutThumbnail(q: Qpdf, input: string, file: Structure, changes: Structure): void {
  const ref = metadata(file);
  if (!ref) return;
  const [number, generation] = ref.split(" ");
  q.run(input, "--json-output", "--json-stream-data=inline", "--decode-level=generalized", `--json-object=${number},${generation}`, "/tmp/metadata.json");
  const { dict, data } = json(q, "/tmp/metadata.json").qpdf[1][`obj:${ref}`].stream!;
  const text = atob(data ?? "");
  const clean = text.replace(/<(\w+):Thumbnails\b[\s\S]*?<\/\1:Thumbnails>/g, "");
  if (clean !== text) changes.qpdf[1][`obj:${ref}`] = { stream: { dict, data: btoa(clean) } };
}

/** "1-3,5,8-z" as page numbers, or null when a page is not in the document. */
export function pagesOf(range: string, count: number): number[] | null {
  const pages: number[] = [];
  for (const part of range.split(",")) {
    const [from, to = from] = part.split("-").map((n) => (n === "z" ? count : Number(n)));
    if (Math.max(from, to) > count) return null;
    for (let n = from; from <= to ? n <= to : n >= to; n += from <= to ? 1 : -1) pages.push(n);
  }
  return pages;
}

/** A page's own pictures and fonts only, even when the document has one list for all. */
const OWN = "--remove-unreferenced-resources=yes";
/** Only the pages, the forms drawn on them. */
const PLAIN = ["--empty", "--flatten-annotations=all", "--generate-appearances"];

/**
 * Does the job. When the structure cannot be read or changed, the pages are taken alone.
 * When the content of a page is damaged as well, qpdf cannot tell which pictures the page
 * shows. If the pages share one list of pictures, it stops: those of the other pages would
 * stay in the file. If not, this is unlikely, and it is said.
 */
function orPlain(q: Qpdf, job: () => Lost[], pages: string[]): Lost[] {
  try {
    return job();
  } catch {
    for (const _ of q.results()); // what was written before it stopped
  }
  try {
    q.run(...PLAIN, OWN, ...pages);
    return ["all but pages"];
  } catch {
    q.run(...PLAIN, ...pages);
    return ["all but pages", "certainty"];
  }
}

/**
 * The pages of `range` as a new PDF, with the title, the bookmarks and the attached files,
 * and nothing left of the other pages.
 */
export function takePages(q: Qpdf, input: string, range: string, output: string, more: string[] = []): Lost[] {
  const take = () => {
    const { path, file, out } = reading(q, input);
    const pages = pagesOf(range, pageCount(file));
    const changes = pages && withoutPages(file, pages);
    if (changes && new Set(pages).size < pageCount(file)) withoutThumbnail(q, path, file, changes);
    q.run(path, ...(changes ? changing(q, changes) : []), OWN, ...out, "--pages", ".", range, "--", ...more, output);
    return [];
  };
  return orPlain(q, take, ["--pages", input, range, "--", ...more, output]);
}

/** One PDF per page, in /out. */
export function takeEachPage(q: Qpdf, input: string, progress: (fraction: number) => void): Lost[] {
  const take = () => {
    const { path, file, out } = reading(q, input);
    const apart = pagesApart(file);
    if (apart) {
      q.run(path, ...changing(q, apart), OWN, ...out, "--split-pages", "/out/%d.pdf");
      return [];
    }
    const count = pageCount(file);
    for (let n = 1; n <= count; n++) {
      q.run(path, ...changing(q, withoutPages(file, [n])), OWN, ...out, "--pages", ".", String(n), "--", "--split-pages", `/out/${n}-%d.pdf`);
      progress(n / count);
    }
    return [];
  };
  return orPlain(q, take, ["--pages", input, "1-z", "--", "--split-pages", "/out/%d.pdf"]);
}

/** The PDFs one after the other, in /out, with the title and the bookmarks of the first. */
export function mergeAll(q: Qpdf, inputs: string[]): Lost[] {
  const unreadable: [number, string][] = [];
  inputs.forEach((input, i) => {
    try {
      q.run("--show-npages", input);
    } catch (err) {
      unreadable.push([i, (err as Error).message]);
    }
  });
  if (unreadable.length) throw new UnreadableFiles(unreadable);
  const merge = () => {
    const [first, ...others] = inputs;
    const lost = new Set<Lost>();
    const pages = [".", "1-z"];
    const files: string[] = [];
    const main = reading(q, first);
    const pack = new Set(main.out);
    if (isTagged(main.file)) lost.add("tags");
    others.forEach((input, i) => {
      const { path, file, out } = reading(q, input);
      out.forEach((option) => pack.add(option));
      if (hasBookmarks(file)) lost.add("bookmarks");
      if (isTagged(file)) lost.add("tags");
      const changes = changing(q, joining(file));
      const ready = changes.length ? `/tmp/ready-${i}.pdf` : path;
      if (changes.length) q.run(path, ...changes, ready);
      pages.push(ready, "1-z");
      if (attachments(file)) files.push("--copy-attachments-from", ready, `--prefix=${i + 2}-`, "--");
    });
    q.run(main.path, ...changing(q, joining(main.file)), ...pack, "--pages", ...pages, "--", ...files, "/out/merged.pdf");
    return [...lost];
  };
  return orPlain(q, merge, ["--pages", ...inputs.flatMap((input) => [input, "1-z"]), "--", "/out/merged.pdf"]);
}

/** The file without its password or its restrictions, in /out; nothing there when it has none. */
export function unlock(q: Qpdf, input: string, password: string): void {
  const key = `--password=${password}`;
  if (/not encrypted/i.test(q.run(key, "--show-encryption", input))) return;
  q.run(key, "--decrypt", input, "/out/x.pdf");
}
