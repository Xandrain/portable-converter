// The last settings used on a page come back on the next visit (this device only, in
// localStorage). Selects and checkboxes only: passwords, times and text are never kept.
type Control = HTMLSelectElement | HTMLInputElement;

export function rememberControls(page: string, controls: Control[]): void {
  const key = `haineaux-tools-settings:${page}`;
  let saved: Record<string, string | boolean> = {};
  try {
    saved = JSON.parse(localStorage.getItem(key) ?? "{}");
  } catch {}
  const kept = controls.filter((c) => c.id && (c instanceof HTMLSelectElement || c.type === "checkbox" || c.type === "radio"));
  for (const c of kept) {
    const value = saved[c.id];
    if (value === undefined) continue;
    if (c instanceof HTMLSelectElement) {
      if ([...c.options].some((o) => o.value === value && !o.disabled) && c.value !== value) {
        c.value = String(value);
        c.dispatchEvent(new Event("change", { bubbles: true }));
      }
    } else if (c.checked !== value) {
      c.checked = Boolean(value);
      c.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }
  const save = () => {
    const values: Record<string, string | boolean> = {};
    for (const c of kept) values[c.id] = c instanceof HTMLSelectElement ? c.value : c.checked;
    try {
      localStorage.setItem(key, JSON.stringify(values));
    } catch {}
  };
  for (const c of kept) c.addEventListener("change", save);
}
