/* 小满账本 — service worker：让手机主屏幕上的账本离线也能打开。
   只在 https / localhost 下生效；file:// 直接打开时不会注册。 */
const CACHE = 'xiaoman-shell-v1.7';
const SHELL = [
  './',
  './index.html',
  './app.js',
  './assets/core.js',
  './assets/views.js',
  './assets/wechat.js',
  './assets/styles.css',
  './manifest.webmanifest',
  './assets/pwa-192.png',
  './assets/pwa-512.png',
  './assets/pwa-maskable-512.png',
  './assets/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      // cache:'reload' bypasses the HTTP cache so an already-installed app
      // really receives the new JS/CSS when a new service worker is installed.
      .then((cache) => cache.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const oldCaches = keys.filter((k) => k !== CACHE);
    await Promise.all(oldCaches.map((k) => caches.delete(k)));
    await self.clients.claim();
    // 从旧版本升级时，主动刷新已经打开的手机页面，让它立即用上新的分类和功能。
    if (oldCaches.length) {
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const win of wins) {
        try { win.navigate(win.url); } catch (e) { /* 旧浏览器不支持时，下次打开会自然更新 */ }
      }
    }
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 应用外壳：缓存优先；后台静默更新；离线时用缓存兜底。
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
