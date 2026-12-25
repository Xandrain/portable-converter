// The bar of the pages that work on files (#actions in shared/partials.mjs): the action,
// then its progress with Cancel, then the download. On a computer it ends the column of
// settings. On a phone it stays at the bottom of the screen, always in view, with the one
// button that is useful now (style.css).
import { Eta } from "../eta";
import { shareBeside } from "../share";
import { formatNumber, t } from "../i18n";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** A second tap on the action, by mistake, lands on Cancel, which has just taken its place. */
const DOUBLE_TAP = 400;

export interface Bar {
  /** Says something by the button, without a run ("Add a file first."). */
  say(text: string, failed?: boolean): void;
  /** A run starts: its progress and Cancel take the place of the action. */
  start(): void;
  /** What is being done now ("File 2 of 5"). */
  status(text: string): void;
  /** From 0 to 1; null when it cannot be known. `left`: said beside it instead of the time left. */
  progress(fraction: number | null, left?: string): void;
  /** The file to download, or null for none. `count`: how many files it holds. */
  offer(file: { url: string; name: string } | null, count?: number): void;
  /** The run is over: how it went. */
  end(text: string, failed?: boolean): void;
  /** A setting is not the same any more: neither what was said nor the result matches it. */
  changed(): void;
}

export function mountBar(run: () => void, cancel: () => void): Bar {
  const bar = $("bar");
  const action = $<HTMLButtonElement>("btn-run");
  const stop = $<HTMLButtonElement>("btn-cancel");
  const download = $<HTMLAnchorElement>("download");
  const running = $("running");
  const progressBar = $<HTMLProgressElement>("progress");
  const summary = $("summary");
  let busy = false;
  let started = 0;
  let eta = new Eta();
  let step = "";
  let other = false;

  function say(text: string, failed = false): void {
    summary.textContent = text;
    summary.classList.toggle("failed", failed);
    bar.toggleAttribute("data-said", !!text);
  }

  function status(text: string): void {
    $("now").textContent = text;
    // Screen readers say each new step, not each number of its count.
    const words = text.replace(/[\d.,]+/g, "");
    if (words !== step) say(text);
    step = words;
  }

  function progress(fraction: number | null, left?: string): void {
    if (fraction === null) progressBar.removeAttribute("value");
    else progressBar.value = Math.min(1, Math.max(0, fraction));
    $("left").textContent = left ?? (fraction === null ? "" : eta.text(fraction) || formatNumber(progressBar.value, { style: "percent" }));
  }

  function start(): void {
    busy = true;
    other = false;
    bar.removeAttribute("data-changed");
    started = performance.now();
    eta = new Eta();
    step = "";
    status(t("Working…"));
    progress(null);
    const focused = document.activeElement === action;
    running.hidden = stop.hidden = stop.disabled = false;
    action.hidden = true;
    if (focused) stop.focus({ preventScroll: true });
  }

  function end(text: string, failed = false): void {
    busy = false;
    const focused = document.activeElement === stop;
    running.hidden = stop.hidden = true;
    action.hidden = false;
    bar.toggleAttribute("data-changed", other && !download.hidden);
    if (focused) (download.hidden ? action : download).focus({ preventScroll: true });
    say(text, failed);
  }

  function offer(file: { url: string; name: string } | null, count = 1): void {
    if (download.href) URL.revokeObjectURL(download.href);
    download.hidden = !file;
    if (!file) return download.removeAttribute("href");
    download.href = file.url;
    download.download = file.name;
    // The whole label takes two lines on a phone.
    const label = (className: string, textContent: string) => Object.assign(document.createElement("span"), { className, textContent });
    if (count > 1) download.replaceChildren(label("long", t("Download {n} files (zip)", { n: count })), label("short", t("Download zip")));
    else download.textContent = t("Download");
  }

  function changed(): void {
    other = true;
    if (busy) return;
    if (download.hidden) say("");
    else bar.setAttribute("data-changed", "");
  }

  action.addEventListener("click", run);
  stop.addEventListener("click", () => {
    if (performance.now() - started < DOUBLE_TAP) return;
    stop.disabled = true;
    cancel();
  });
  // Enter held down on the action must not cancel it either.
  stop.addEventListener("keydown", (event) => event.repeat && event.preventDefault());
  runWithEnter(action);
  shareBeside(download);
  keepInView(bar);
  return { say, start, status, progress, offer, end, changed };
}

/** Enter in a field, or its key on a phone's keyboard: the next field, or the action, or nothing more (enterkeyhint in the pages). */
function runWithEnter(action: HTMLButtonElement): void {
  const fields = [...document.querySelectorAll<HTMLInputElement>(".controls input[enterkeyhint]")];
  for (const [i, field] of fields.entries()) {
    field.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      const next = field.getAttribute("enterkeyhint");
      if (next === "next") return fields[i + 1].focus();
      field.blur(); // closes the keyboard
      if (next === "done") return;
      action.focus({ preventScroll: true });
      action.click();
    });
  }
}

/** On a phone the bar covers the bottom of the page, which knows its height; it goes when the keyboard opens. */
function keepInView(bar: HTMLElement): void {
  new ResizeObserver(() => {
    const height = getComputedStyle(bar).position === "fixed" ? bar.offsetHeight : 0;
    document.documentElement.style.setProperty("--bar", `${height}px`);
  }).observe(bar, { box: "border-box" });
  const screen = window.visualViewport;
  const typing = () => {
    const field = document.activeElement?.matches("input:not([type=checkbox], [type=radio], [type=range]), textarea");
    bar.classList.toggle("typing", !!field && screen!.height * screen!.scale < 0.75 * innerHeight);
  };
  screen?.addEventListener("resize", typing);
}
