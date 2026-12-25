// Describe an image (access/alt-text/): Florence-2 in a worker (describe.worker.ts)
// suggests an alt text for each picture, to be checked and edited before use.
import "../style.css";
import "../toolkit/tool.css";
import "../music/music.css";
import "./access.css";
import { FLORENCE } from "../../shared/florence.mjs";
import { mountBar } from "../toolkit/bar";
import { formatSize, isCached } from "../toolkit/tool";
import { dropAnywhere } from "../drop";
import { fromFileList } from "../files";
import { takeFiles } from "../handoff";
import { save } from "../music/page";
import { rememberControls } from "../remember";
import { rememberTool } from "../recent";
import { openPage } from "../open";
import { keepOffline } from "../sw";
import { friendlyError } from "../errors";
import { Runner } from "../worker";
import { t } from "../i18n";
import { heavyNote } from "../limits";
import { readable, shown } from "../picture";
import type { DescribeMessage, DescribeRequest } from "./describe.worker";

declare const __MODELS__: string;

openPage();

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const task = $<HTMLSelectElement>("cmb-task");
const ocr = $<HTMLInputElement>("chk-ocr");
const results = $("results");
const status = $("status");
const bar = mountBar(saveAll, () => cancel.abort());

interface Item {
  file: File;
  img: HTMLImageElement;
  description: HTMLTextAreaElement;
  text: HTMLTextAreaElement;
}
const items: Item[] = [];
/** Pictures without a description yet. */
const queue: Item[] = [];
let busy = false;
let cancel = new AbortController();
let nextId = 1;

const florence = new Runner<DescribeRequest, DescribeMessage>(
  () => new Worker(new URL("./describe.worker.ts", import.meta.url), { type: "module" }),
  () => t("Florence-2 stopped (not enough memory?)."),
);

async function describeAll(): Promise<void> {
  if (busy) return;
  busy = true;
  cancel = new AbortController();
  const { signal } = cancel;
  let failure = "";
  let done = 0;
  bar.start();
  // Before the model is downloaded, so that it is kept.
  await keepOffline();
  while (queue.length && !signal.aborted) {
    const item = queue.shift()!;
    // More pictures may have been added since the last one.
    const total = done + 1 + queue.length;
    const read = (m: DescribeMessage) => {
      if (m.kind === "done") return m;
      if (m.kind === "error") throw new Error(m.error);
      if (m.kind === "download") {
        bar.status(t("Downloading Florence-2: {loaded} of {total}…", { loaded: formatSize(m.loaded), total: formatSize(m.total) }));
        bar.progress(m.total ? m.loaded / m.total : null);
      } else {
        bar.status(`${total > 1 ? `${done + 1}/${total} · ` : ""}${t("Looking at {name}…", { name: item.file.name })}`);
        bar.progress(total > 1 ? done / total : null);
      }
    };
    item.description.placeholder = t("Looking…");
    try {
      // Before the model is downloaded: a file that does not open needs none.
      await readable(item.file);
      const image = await shown(item.file);
      if (image !== item.file) show(item.img, image);
      const job = { id: nextId++, image, repo: FLORENCE.repo, revision: FLORENCE.revision, task: task.value, ocr: ocr.checked };
      const { description, text } = await florence.run(job, read, { signal });
      item.description.value = description;
      item.text.value = text;
      item.text.closest("label")!.hidden = !text;
    } catch (error) {
      if (!signal.aborted) failure = friendlyError(error, item.file).text;
      item.description.placeholder = signal.aborted ? "" : failure;
    }
    done++;
    showSave();
  }
  queue.length = 0;
  busy = false;
  bar.end(signal.aborted ? t("Cancelled") : failure || t("Done. Check each description before you use it."), !signal.aborted && !!failure);
  void refreshHint();
}

/** On a phone, the button to save waits for a first description. */
function showSave(): void {
  $("bar").toggleAttribute("data-idle", !items.some((i) => i.description.value));
}
results.addEventListener("input", showSave);

function show(img: HTMLImageElement, picture: Blob): void {
  const url = URL.createObjectURL(picture);
  img.src = url;
  img.onload = () => setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function add(file: File): void {
  if (!file.type.startsWith("image/") && !/\.(jpe?g|png|webp|gif|hei[cf]|avif|bmp)$/i.test(file.name)) return;
  const li = document.createElement("li");
  const img = document.createElement("img");
  img.alt = "";
  show(img, file);
  const body = document.createElement("div");
  const name = Object.assign(document.createElement("p"), { className: "file-name", textContent: file.name });
  const description = Object.assign(document.createElement("textarea"), { rows: 3, className: "alt-text" });
  const descLabel = document.createElement("label");
  descLabel.append(Object.assign(document.createElement("span"), { className: "alt-label", textContent: t("Alt text") }), description);
  const text = Object.assign(document.createElement("textarea"), { rows: 2, className: "alt-text" });
  const textLabel = document.createElement("label");
  textLabel.hidden = true;
  textLabel.append(Object.assign(document.createElement("span"), { className: "alt-label", textContent: t("Text in the image") }), text);
  const copy = Object.assign(document.createElement("button"), { type: "button", className: "link", textContent: t("Copy") });
  copy.addEventListener("click", async () => {
    await navigator.clipboard.writeText(description.value).catch(() => undefined);
    copy.textContent = t("Copied");
    setTimeout(() => (copy.textContent = t("Copy")), 1500);
  });
  body.append(name, descLabel, textLabel, copy);
  li.append(img, body);
  results.append(li);
  const item = { file, img, description, text };
  items.push(item);
  queue.push(item);
}

function addFiles(files: File[]): void {
  for (const f of files) add(f);
  status.textContent = queue.length || busy ? "" : t("No image among these files.");
  if (!queue.length) return;
  rememberTool(location.pathname);
  $("drop").classList.add("compact");
  void describeAll();
}

const picker = $<HTMLInputElement>("pick-file");
$<HTMLButtonElement>("btn-file").addEventListener("click", () => picker.click());
picker.addEventListener("change", () => {
  const files = [...(picker.files ?? [])];
  picker.value = "";
  addFiles(files);
});
dropAnywhere($("drop"), (files) => addFiles(files.map((f) => f.file)));
document.addEventListener("paste", (e) => {
  if ((e.target as HTMLElement | null)?.closest("input, textarea, select")) return;
  const files = [...(e.clipboardData?.files ?? [])];
  if (files.length) (e.preventDefault(), addFiles(fromFileList(files).map((f) => f.file)));
});
void takeFiles(location.pathname).then((files) => files.length && addFiles(files.map((f) => f.file)));

function saveAll(): void {
  if (!items.length) return bar.say(t("Add a file first."));
  const cell = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const rows = [[t("File"), t("Alt text"), t("Text in the image")], ...items.map((i) => [i.file.name, i.description.value, i.text.value])];
  save("﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n", `${t("alt texts")}.csv`, "text/csv;charset=utf-8");
}

async function refreshHint(): Promise<void> {
  const cached = await isCached(new URL(`${__MODELS__}${FLORENCE.repo}/${FLORENCE.revision}/onnx/decoder_model_merged_quantized.onnx`, location.href).href);
  $("engine-hint").textContent = [
    cached ? t("Florence-2 is on this device: it works offline.") : t("Florence-2 is downloaded once ({size}), then works offline.", { size: formatSize(290_000_000) }),
    heavyNote(),
  ].filter(Boolean).join(" ");
}

rememberControls("alt-text", [task, ocr]);
void refreshHint();
