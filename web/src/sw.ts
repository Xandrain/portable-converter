// Offline support for every page of /tools (production only: the service worker is
// written by cloudflare/post-build.mjs).
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  addEventListener("load", () => void navigator.serviceWorker.register("/tools/sw.js", { scope: "/tools/" }).catch(() => {}));
}
