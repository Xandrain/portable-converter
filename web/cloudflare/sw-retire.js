// Served at /tools/convert/sw.js, the address of the converter's service worker before
// the tools moved to /tools/converters/. Browsers that installed the old one fetch this
// file when they check for an update: it deletes the old caches, unregisters itself and
// reloads its open pages, which the Worker then redirects to the new address.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name === "files" || name.startsWith("shell-")) await caches.delete(name);
      }
      await self.registration.unregister();
      for (const client of await self.clients.matchAll({ type: "window" })) client.navigate(client.url);
    })(),
  );
});
