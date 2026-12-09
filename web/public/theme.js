// Day theme by default (black on white, like haineaux.com). The button in the site bar
// switches to the night theme, and the choice is remembered on this device.
// Loaded in <head> without defer, so the page never flashes in the wrong theme.
(() => {
  const KEY = "haineaux-tools-theme";
  const COLORS = { light: "#fafaf8", dark: "#16181b" };
  const root = document.documentElement;
  let stored = null;
  try { stored = localStorage.getItem(KEY); } catch {}
  const apply = (theme) => {
    root.dataset.theme = theme;
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "theme-color";
      document.head.append(meta);
    }
    meta.content = COLORS[theme];
    const button = document.getElementById("theme-toggle");
    if (button) {
      const dark = theme === "dark";
      button.setAttribute("aria-pressed", String(dark));
      button.querySelector("span").textContent = dark ? "Day mode" : "Night mode";
    }
  };
  apply(stored === "dark" ? "dark" : "light");
  addEventListener("DOMContentLoaded", () => {
    const button = document.getElementById("theme-toggle");
    if (!button) return;
    apply(root.dataset.theme);
    button.addEventListener("click", () => {
      const next = root.dataset.theme === "dark" ? "light" : "dark";
      try { localStorage.setItem(KEY, next); } catch {}
      apply(next);
    });
  });
})();
