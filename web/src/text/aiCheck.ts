// Written by an AI? (/tools/text/ai-check/): links to two online detectors, each behind a
// warning that the text leaves the device; the link only opens on a second tap.
import "../style.css";
import "../toolkit/tool.css";
import "./aiCheck.css";
import { rememberTool } from "../recent";
import { registerServiceWorker } from "../sw";
import { t } from "../i18n";

registerServiceWorker();
rememberTool(location.pathname);

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const SERVICES = {
  pangram: { name: "Pangram", url: "https://www.pangram.com/", privacy: "https://www.pangram.com/privacy-policy" },
  gptzero: { name: "GPTZero", url: "https://gptzero.me/", privacy: "https://gptzero.me/privacy-policy.html" },
} as const;
type Service = keyof typeof SERVICES;

const warn = $("warn");
const btnGo = $<HTMLAnchorElement>("btn-go");
let chosen: Service | null = null;

function ask(service: Service, from: HTMLButtonElement): void {
  chosen = service;
  const s = SERVICES[service];
  const policy = document.createElement("a");
  policy.textContent = t("privacy policy");
  policy.href = s.privacy;
  policy.target = "_blank";
  policy.rel = "noopener noreferrer";
  const [before, after] = t("{service} is an online service: what you paste there is sent to its servers and handled under its own {policy}.", { service: s.name }).split("{policy}");
  $("warn-send").replaceChildren(before, policy, after ?? "");
  btnGo.href = s.url;
  btnGo.textContent = t("Open {service}", { service: s.name });
  // The warning shows right under the button that asked for it (on a phone too).
  from.after(warn);
  warn.hidden = false;
  btnGo.focus();
}
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-service]")) b.addEventListener("click", () => ask(b.dataset.service as Service, b));

const close = () => {
  warn.hidden = true;
  if (chosen) $(`btn-${chosen}`).focus();
  chosen = null;
};
$<HTMLButtonElement>("btn-cancel").addEventListener("click", close);
// A real link (opens in a new tab, never blocked as a pop-up).
btnGo.addEventListener("click", () => (warn.hidden = true));
