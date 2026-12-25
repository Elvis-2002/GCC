// Network first, so updates appear at once; cache is only the offline fallback.
const CACHE = "gtv-v7";
const SHELL = ["./", "index.html", "theme.css", "app.js", "logic.js", "screen.js", "player.js", "data.js", "install.js", "manifest.webmanifest", "icons/icon-192.png", "icons/logo.png", "firebase-config.js"];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith("gtv-") && k !== CACHE).map(k => caches.delete(k))))
  .then(() => clients.claim())));
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
