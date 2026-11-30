// Service worker: keeps the songbook working offline (campfire, cabin, plane…).
//
// Network first: when online you always get the latest app and songs, and a copy is saved.
// When the network fails, the saved copy is used. Only this site's own files are handled;
// previews (raw.githubusercontent.com) and GitHub links go straight to the network.
const CACHE = "songbook-v1";
const CORE = ["./", "index.html", "songs/index.json", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png",
              "icons/apple-touch-icon.png"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  // The app asks for songs/index.json?v=<time> to dodge caches; store it under one key.
  const key = url.pathname.endsWith("/songs/index.json") ? new Request(url.origin + url.pathname)
            : req.mode === "navigate" ? new Request(new URL("./", self.location).href)
            : req;
  event.respondWith((async () => {
    try {
      const res = await fetch(req, { cache: "no-store" });
      if (res.ok) (await caches.open(CACHE)).put(key, res.clone());
      return res;
    } catch {
      const saved = await caches.match(key);
      if (saved) return saved;
      throw new Error("offline and not saved: " + url.pathname);
    }
  })());
});
