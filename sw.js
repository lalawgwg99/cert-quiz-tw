/* 證照刷題 service worker：殼預快取＋已載題庫離線可練。
   HTML network-first（部署新版不會被舊快取卡住），題庫拆分檔與靜態資產
   cache-first（檔名帶 ?v= 版號，換版自動換快取）。改版時 bump VERSION。 */
const VERSION = "retention-v1";
const SHELL = [
  "/",
  "/index.html",
  "/style.css?v=retention1",
  "/app.js?v=retention1",
  "/try.js?v=retention1",
  "/site.webmanifest",
  "/favicon-192.png",
  "/favicon-512.png",
  "/apple-touch-icon.png"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(VERSION)
      .then(cache => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // 統計/許願永遠走網路，不快取

  const isHTML = event.request.mode === "navigate"
    || url.pathname.endsWith("/") || url.pathname.endsWith(".html");
  if (isHTML) {
    // network-first：有網路拿新版並更新快取，離線才用快取
    event.respondWith(
      fetch(event.request)
        .then(res => {
          const copy = res.clone();
          caches.open(VERSION).then(cache => cache.put(event.request, copy));
          return res;
        })
        .catch(() => caches.match(event.request).then(hit => hit || caches.match("/index.html")))
    );
    return;
  }
  // 題庫拆分檔、詳解、圖片、CSS/JS：cache-first，miss 才抓網路並存起來（離線可練已載的科）
  event.respondWith(
    caches.match(event.request).then(hit => hit || fetch(event.request).then(res => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(VERSION).then(cache => cache.put(event.request, copy));
      }
      return res;
    }))
  );
});
