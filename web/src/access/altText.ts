// Describe an image (access/alt-text/): Florence-2 in a worker (describe.worker.ts)
// suggests an alt text for each picture, to be checked and edited before use.
import "../style.css";
import "../toolkit/tool.css";
import "../music/music.css";
import "./access.css";
import { FLORENCE } from "../../shared/florence.mjs";
import { formatSize, isCached } from "../toolkit/tool";
import { dropAnywhere } from "../drop";
import { fromFileList } from "../files";
import { takeFiles } from "../handoff";
import { save } from "../music/page";
import { rememberControls } from "../remember";
import { rememberTool } from "../recent";
import { openPage } from "../open";
import { keepOffline } from "../sw";
import { t } from "../i18n";
import { heavyNote } from "../limits";
import type { DescribeMessage, DescribeRequest } from "./describe.worker";

declare const __MODELS__: string;

openPage();

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const task = $<HTMLSelectElement>("cmb-task");
const ocr = $<HTMLInputElement>("chk-ocr");
const results = $("results");
const status = $("status");
const progress = $<HTMLProgressElement>("progress");
const btnSave = $<HTMLButtonElement>("btn-save");
const show = (text: string) => (status.textContent = text);

interface Item {
  file: File;
  description: HTMLTextAreaElement;
  text: HTMLTextAreaElement;
}
const items: Item[] = [];
const queue: { item: Item; id: number }[] = [];
let busy = false;
let nextId = 1;
let worker: Worker | null = null;
let failure = "";

function describe(item: Item, id: number): Promise<{ description: string; text: string }> {
  worker ??= new Worker(new URL("./describe.worker.ts", import.meta.url), { type: "module" });
  const w = worker;
  return new Promise((resolve, reject) => {
    w.onmessage = (e: MessageEvent<DescribeMessage>) => {
      const m = e.data;
      if (m.kind === "download") {
        progress.hidden = false;
        progress.value = m.total ? m.loaded / m.total : 0;
        show(t("Downloading Florence-2: {loaded} of {total}…", { loaded: formatSize(m.loaded), total: formatSize(m.total) }));
      } else if (m.kind === "ready") {
        progress.hidden = true;
        show(t("Looking at {name}…", { name: item.file.name }));
      } else if (m.kind === "error") reject(new Error(m.error));
      else resolve(m);
    };
    w.onerror = (e) => {
      w.terminate();
      worker = null;
      reject(new Error(e.message || t("Florence-2 stopped (not enough memory?).")));
    };
    w.postMessage({ id, image: item.file, repo: FLORENCE.repo, revision: FLORENCE.revision, task: task.value, ocr: ocr.checked } satisfies DescribeRequest);
  });
}

async function pump(): Promise<void> {
  if (busy) return;
  const next = queue.shift();
  if (!next) {
    show(failure || (items.length ? t("Done. Check each description before you use it.") : ""));
    failure = "";
    void refreshHint();
    return;
  }
  busy = true;
  const { item, id } = next;
  item.description.placeholder = t("Looking…");
  try {
    // Before the model is downloaded, so that it is kept.
    await keepOffline();
    const r = await describe(item, id);
    item.description.value = r.description;
    item.text.value = r.text;
    item.text.closest("label")!.hidden = !r.text;
  } catch (error) {
    item.description.placeholder = "";
    failure = error instanceof Error ? error.message : String(error);
    show(failure);
  } finally {
    busy = false;
    btnSave.disabled = !items.some((i) => i.description.value);
    void pump();
  }
}

function add(file: File): void {
  if (!file.type.startsWith("image/") && !/\.(jpe?g|png|webp|gif|avif|bmp)$/i.test(file.name)) return;
  const li = document.createElement("li");
  const img = document.createElement("img");
  const url = URL.createObjectURL(file);
  img.src = url;
  img.alt = "";
  img.onload = () => setTimeout(() => URL.revokeObjectURL(url), 1000);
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
  const item = { file, description, text };
  items.push(item);
  queue.push({ item, id: nextId++ });
}

function addFiles(files: File[]): void {
  for (const f of files) add(f);
  if (!items.length) {
    show(t("No image among these files."));
    return;
  }
  rememberTool(location.pathname);
  $("drop").classList.add("compact");
  void pump();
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

btnSave.addEventListener("click", () => {
  const cell = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const rows = [[t("File"), t("Alt text"), t("Text in the image")], ...items.map((i) => [i.file.name, i.description.value, i.text.value])];
  save("﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n", `${t("alt texts")}.csv`, "text/csv;charset=utf-8");
});

async function refreshHint(): Promise<void> {
  const cached = await isCached(new URL(`${__MODELS__}${FLORENCE.repo}/${FLORENCE.revision}/onnx/decoder_model_merged_quantized.onnx`, location.href).href);
  $("engine-hint").textContent = [
    cached ? t("Florence-2 is on this device: it works offline.") : t("Florence-2 is downloaded once ({size}), then works offline.", { size: formatSize(290_000_000) }),
    heavyNote(),
  ].filter(Boolean).join(" ");
}

rememberControls("alt-text", [task, ocr]);
void refreshHint();
