// Day theme by default (black on white, like haineaux.com). The button in the site bar
// switches to the night theme, and the choice is remembered on this device.
// Loaded in <head> without defer, so the page never flashes in the wrong theme.
//
// Language: English pages at /tools/..., French ones at /tools/fr/... (shared/i18n.mjs).
// A choice in the language menu of the site bar is remembered on this device; a page opened later
// in the other language (an old link, a search result) then moves to the chosen one.
// Nothing is chosen for people who never click: the address decides.
(() => {
  const LANG_KEY = "haineaux-tools-lang";
  const page = document.documentElement.lang === "fr" ? "fr" : "en";
  let wanted = null;
  try { wanted = localStorage.getItem(LANG_KEY); } catch {}
  if ((wanted === "en" || wanted === "fr") && wanted !== page) {
    const path = location.pathname;
    const target = wanted === "fr" ? path.replace(/^\/tools\//, "/tools/fr/") : path.replace(/^\/tools\/fr(\/|$)/, "/tools/");
    if (target !== path) location.replace(target + location.search + location.hash);
  }
  document.addEventListener("click", (event) => {
    const link = event.target instanceof Element ? event.target.closest("a[data-lang]") : null;
    if (link) try { localStorage.setItem(LANG_KEY, link.dataset.lang); } catch {}
    // Close the language menu on a click outside it.
    for (const menu of document.querySelectorAll(".lang-switch details[open]")) {
      if (!(event.target instanceof Node && menu.contains(event.target))) menu.open = false;
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const menu = document.querySelector(".lang-switch details[open]");
    if (menu) { menu.open = false; menu.querySelector("summary")?.focus(); }
  });
})();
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
      const fr = root.lang === "fr";
      button.querySelector("span").textContent = dark ? (fr ? "Mode jour" : "Day mode") : fr ? "Mode nuit" : "Night mode";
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
