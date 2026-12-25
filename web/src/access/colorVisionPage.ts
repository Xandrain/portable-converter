// Colour blindness simulator and text contrast checker (access/color-vision/).
import "../style.css";
import "../toolkit/tool.css";
import "../music/music.css";
import "./access.css";
import { zipSync } from "fflate";
import { oneFile, save, stemOf } from "../music/page";
import { rememberControls } from "../remember";
import { rememberTool } from "../recent";
import { openPage } from "../open";
import { keepOffline } from "../sw";
import { t } from "../i18n";
import { bitmapOf } from "../picture";
import { contrast, parseHex, simulateColor, simulatePixels, toHex, type Deficiency } from "./colorVision";

openPage();

function used(): void {
  rememberTool(location.pathname);
  void keepOffline();
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const view = $<HTMLSelectElement>("cmb-view");
const severity = $<HTMLSelectElement>("cmb-severity");
const views = $("views");
const status = $("status");
const btnSave = $<HTMLButtonElement>("btn-save");
const show = (text: string) => (status.textContent = text);

const KINDS: { kind: Deficiency | "normal"; label: string }[] = [
  { kind: "normal", label: t("Normal vision") },
  { kind: "protan", label: t("Protanopia") },
  { kind: "deutan", label: t("Deuteranopia") },
  { kind: "tritan", label: t("Tritanopia") },
  { kind: "achroma", label: t("Achromatopsia") },
];

// ------------------------------------------------------------------ image

let source: { image: ImageData; name: string } | null = null;
const MAX_PIXELS = 24_000_000;

async function open(file: File): Promise<void> {
  try {
    show(t("Reading {name}…", { name: file.name }));
    const bitmap = await bitmapOf(file);
    const scale = Math.min(1, Math.sqrt(MAX_PIXELS / (bitmap.width * bitmap.height)));
    const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    source = { image: ctx.getImageData(0, 0, canvas.width, canvas.height), name: file.name };
    $("drop").classList.add("compact");
    render();
    show("");
    used();
  } catch {
    show(t("This file cannot be read as an image."));
  }
}

/** The simulated pixels of the open image, per kind and strength. */
const rendered = new Map<string, ImageData>();

function simulated(kind: Deficiency | "normal"): ImageData {
  const key = `${kind}|${severity.value}`;
  let img = rendered.get(key);
  if (!img) {
    img = new ImageData(new Uint8ClampedArray(source!.image.data), source!.image.width, source!.image.height);
    if (kind !== "normal") simulatePixels(img.data, kind, Number(severity.value));
    rendered.set(key, img);
  }
  return img;
}

function render(): void {
  if (!source) return;
  const shown = view.value === "all" ? KINDS : KINDS.filter((k) => k.kind === "normal" || k.kind === view.value);
  views.replaceChildren(
    ...shown.map(({ kind, label }) => {
      const canvas = document.createElement("canvas");
      const img = simulated(kind);
      canvas.width = img.width;
      canvas.height = img.height;
      canvas.getContext("2d")!.putImageData(img, 0, 0);
      canvas.addEventListener("click", (e) => pick(canvas, e));
      const figure = document.createElement("figure");
      const caption = document.createElement("figcaption");
      caption.textContent = label;
      figure.append(canvas, caption);
      return figure;
    }),
  );
  views.classList.toggle("single", view.value !== "all");
  views.hidden = false;
  btnSave.disabled = false;
}

severity.addEventListener("change", () => {
  rendered.clear();
  render();
  updateContrast();
});
view.addEventListener("change", render);

btnSave.addEventListener("click", async () => {
  if (!source) return;
  const stem = stemOf(source.name);
  const files: Record<string, Uint8Array> = {};
  const kinds = KINDS.filter((k) => k.kind !== "normal" && (view.value === "all" || k.kind === view.value));
  for (const { kind, label } of kinds) {
    show(t("Saving {name}…", { name: label }));
    const img = simulated(kind);
    const canvas = new OffscreenCanvas(img.width, img.height);
    canvas.getContext("2d")!.putImageData(img, 0, 0);
    const blob = await canvas.convertToBlob({ type: "image/png" });
    files[`${stem} - ${label.toLowerCase()}.png`] = new Uint8Array(await blob.arrayBuffer());
  }
  const names = Object.keys(files);
  if (names.length === 1) save(files[names[0]], names[0], "image/png");
  else save(zipSync(files, { level: 0 }), `${stem} - ${t("colour blindness")}.zip`, "application/zip");
  show("");
});

oneFile($("drop"), $<HTMLButtonElement>("btn-file"), $<HTMLInputElement>("pick-file"), (f) => void open(f));

// ------------------------------------------------------------------ contrast

const fg = { color: $<HTMLInputElement>("color-fg"), text: $<HTMLInputElement>("txt-fg") };
const bg = { color: $<HTMLInputElement>("color-bg"), text: $<HTMLInputElement>("txt-bg") };
let target = fg;

for (const pair of [fg, bg]) {
  pair.color.addEventListener("input", () => {
    pair.text.value = pair.color.value;
    target = pair;
    used();
    updateContrast();
  });
  pair.text.addEventListener("input", () => {
    const c = parseHex(pair.text.value);
    pair.text.setAttribute("aria-invalid", String(!c));
    if (c) pair.color.value = toHex(c);
    used();
    updateContrast();
  });
  for (const input of [pair.color, pair.text]) input.addEventListener("focus", () => (target = pair));
}

/** A click on an image takes the colour under the pointer, as it looks in that image. */
function pick(canvas: HTMLCanvasElement, e: MouseEvent): void {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor(((e.clientX - rect.left) / rect.width) * canvas.width);
  const y = Math.floor(((e.clientY - rect.top) / rect.height) * canvas.height);
  const [r, g, b] = canvas.getContext("2d")!.getImageData(x, y, 1, 1).data;
  const hex = toHex([r, g, b]);
  target.text.value = target.color.value = hex;
  updateContrast();
  // Text, then background, then text again.
  target = target === fg ? bg : fg;
}

function verdict(ratio: number, needed: number): string {
  return ratio >= needed ? t("Pass") : t("Fail");
}

function updateContrast(): void {
  const a = parseHex(fg.text.value);
  const b = parseHex(bg.text.value);
  const sample = $("sample");
  const ratioLine = $("ratio");
  const table = $("verdicts");
  if (!a || !b) {
    ratioLine.textContent = t("Type colours as #rrggbb.");
    table.replaceChildren();
    return;
  }
  sample.style.color = toHex(a);
  sample.style.backgroundColor = toHex(b);
  const ratio = contrast(a, b);
  ratioLine.textContent = t("Contrast {ratio} : 1", { ratio: (Math.floor(ratio * 100) / 100).toFixed(2) });
  const row = (label: string, ...cells: string[]) => {
    const tr = document.createElement("tr");
    const th = document.createElement("th");
    th.scope = "row";
    th.textContent = label;
    tr.append(th, ...cells.map((c) => Object.assign(document.createElement("td"), { textContent: c, className: c === t("Fail") ? "fail" : c === t("Pass") ? "pass" : "" })));
    return tr;
  };
  const head = document.createElement("tr");
  for (const h of ["", "AA", "AAA"]) head.append(Object.assign(document.createElement("th"), { textContent: h, scope: "col" }));
  // How far apart the two colours stay for each deficiency (luminance does not change much,
  // so this mostly confirms the ratio; achromatopsia shows it exactly).
  const worst = Math.min(...(["protan", "deutan", "tritan", "achroma"] as const).map((k) => contrast(simulateColor(a, k, Number(severity.value)), simulateColor(b, k, Number(severity.value)))));
  table.replaceChildren(
    head,
    row(t("Body text"), verdict(ratio, 4.5), verdict(ratio, 7)),
    row(t("Large text (24 px, or 19 px bold)"), verdict(ratio, 3), verdict(ratio, 4.5)),
    row(t("Icons and borders"), verdict(ratio, 3), "–"),
    row(t("Lowest with colour blindness"), `${(Math.floor(worst * 100) / 100).toFixed(2)} : 1`, ""),
  );
}

rememberControls("color-vision", [view, severity]);
updateContrast();
