import { t } from "../i18n";
// Before/after preview: the result over the original, a handle uncovers one or the
// other (keyboard: arrow keys on the slider).
export function showCompare(figure: HTMLElement, before: Blob | null, after: Blob | null, caption = ""): void {
  for (const img of figure.querySelectorAll("img")) URL.revokeObjectURL(img.src);
  figure.replaceChildren();
  figure.hidden = !before || !after;
  if (!before || !after) return;
  const stage = document.createElement("div");
  stage.className = "compare-stage";
  const a = Object.assign(document.createElement("img"), { src: URL.createObjectURL(before), alt: t("Original") });
  const b = Object.assign(document.createElement("img"), { src: URL.createObjectURL(after), alt: t("Result") });
  b.className = "compare-after";
  const slider = Object.assign(document.createElement("input"), { type: "range", min: "0", max: "100", value: "50" });
  slider.className = "compare-slider";
  slider.setAttribute("aria-label", t("Move between the original (left) and the result (right)"));
  const update = () => stage.style.setProperty("--split", `${slider.value}%`);
  slider.addEventListener("input", update);
  update();
  const labels = document.createElement("div");
  labels.className = "compare-labels";
  labels.append(Object.assign(document.createElement("span"), { textContent: t("Original") }), Object.assign(document.createElement("span"), { textContent: t("Result") }));
  stage.append(a, b, slider);
  const cap = document.createElement("figcaption");
  cap.textContent = caption;
  figure.append(labels, stage, cap);
}
