// نسخه‌ی کش؛ هر وقت فایل‌های سایت را عوض کردید می‌توانید عدد را بالا ببرید.
const CACHE = "wahabiat-v5";
const FILES = [
  "./", "index.html", "elite.html", "list.html",
  "teen.html", "youth.html", "youth.css", "youth.js", "quotes.js", "game.css", "game3d.js", "three.min.js", "game-data.js",
  "style.css", "books.js", "pwa.js", "manifest.json",
  "icon-192.png", "icon-512.png",
  "amiri-arabic-700-normal.woff2",
  "noto-naskh-arabic-arabic-400-normal.woff2",
  "noto-kufi-arabic-arabic-500-normal.woff2"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// اول از اینترنت می‌گیرد (تا تغییرات جدید دیده شود)، اگر نبود از حافظه
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    fetch(e.request)
      .then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
