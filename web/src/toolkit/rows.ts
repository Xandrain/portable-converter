// The rows of the list of files, in the tools and in the converter.
import { t } from "../i18n";

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node: HTMLElementTagNameMap[K] = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

/** What stays at the end of a long name on a phone: the number and the extension tell files apart. */
const END = 10;

/** "IMG_20261224_113005.jpg" -> ["IMG_20261224_", "113005.jpg"]. Never through a letter made of several signs. */
export function halves(name: string): [string, string] {
  const letters = typeof Intl.Segmenter === "function" ? [...new Intl.Segmenter().segment(name)].map((s) => s.segment) : [...name];
  return [letters.slice(0, -END).join(""), letters.slice(-END).join("")];
}

/** The name twice: whole for a computer and for screen readers, and in two parts for a phone, which cuts its middle (style.css). */
export function fileName(name: string): Node[] {
  const cut = el("span", { className: "cut", dir: "auto" }, ...halves(name).map((part) => el("span", {}, part)));
  cut.setAttribute("aria-hidden", "true");
  return [el("span", { className: "full" }, name), cut];
}

const cell = (className: string, ...children: (Node | string)[]) => {
  const td = el("td", { className }, ...children);
  td.setAttribute("role", "cell");
  return td;
};

/** A file of the list: its name and folder, a detail (its size), the place for its result, its buttons. */
export function fileRow(name: string, folder: string, detail: string, buttons: Node[]): HTMLTableRowElement {
  const named = cell("name", ...fileName(name));
  if (folder) named.append(el("div", { className: "folder" }, folder));
  const row = el("tr", {}, named, cell("", detail), cell("status"), cell("row-buttons", ...buttons));
  row.setAttribute("role", "row");
  return row;
}

/** What became of a file, and under it what the person should know about the result. */
export function setStatus(row: HTMLTableRowElement, text: string, state = "", details = ""): void {
  const status = row.cells[2];
  status.className = `status ${state && `state-${state}`}`.trim();
  status.title = details;
  status.replaceChildren(...(text ? [el("span", { className: "said" }, text)] : []), ...status.querySelectorAll(".caution"));
}

export function setCaution(row: HTMLTableRowElement, text: string): void {
  row.cells[2].querySelector(".caution")?.remove();
  if (text) row.cells[2].append(el("div", { className: "caution" }, text));
}

export function removeButton(name: string, remove: () => void): HTMLButtonElement {
  const button = el("button", { type: "button", className: "link", textContent: "×", title: t("Remove from the list") });
  button.setAttribute("aria-label", t("Remove {name}", { name }));
  button.addEventListener("click", remove);
  return button;
}
