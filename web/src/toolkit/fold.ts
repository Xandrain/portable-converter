// The settings of a page that works on files. On a phone they are folded in one line that
// says what is chosen, and open with a tap (#settings in shared/partials.mjs, style.css).
// A field that must be filled in is never among them: the page leaves it outside. What must be
// read in any case has class="always".

type Control = HTMLSelectElement | HTMLInputElement;

export interface Fold {
  /** Writes the values chosen again, when they did not change by hand. */
  update(): void;
  /** Opens the settings if this field is folded among them. */
  show(field: Element): void;
}

/** "A4", or "Quality medium" when the value alone would not say what it is (data-named). */
function chosen(control: Control): string {
  if (control.disabled || control.closest("[hidden]")) return "";
  const label = control.closest("label")?.textContent?.trim() ?? "";
  if (control instanceof HTMLInputElement) return control.checked ? label : "";
  const value = control.selectedOptions[0]?.text ?? "";
  const name = control.closest("label")?.firstChild?.textContent?.trim();
  return name && "named" in control.dataset ? `${name} ${value.charAt(0).toLowerCase()}${value.slice(1)}` : value;
}

export function mountFold(): Fold {
  const settings = document.getElementById("settings");
  if (!settings) return { update() {}, show() {} };
  const button = document.getElementById("btn-settings")!;
  const open = (yes: boolean) => {
    button.setAttribute("aria-expanded", String(yes));
    button.closest(".fold-head")!.classList.toggle("open", yes);
  };
  const update = () => {
    const controls = [...settings.querySelectorAll<Control>("select, input[type=checkbox], input[type=radio]")];
    document.getElementById("settings-now")!.textContent = controls.map(chosen).filter(Boolean).join(" · ");
  };
  button.addEventListener("click", () => open(button.getAttribute("aria-expanded") !== "true"));
  settings.addEventListener("change", update);
  update();
  return { update, show: (field) => settings.contains(field) && open(true) };
}
