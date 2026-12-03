// 星图旅人 Service Worker：离线可玩。版本号与预缓存清单由 tools/build-sw.mjs 生成。
// 策略：/api/ 与非 GET 一律走网络；data/ assets/ lib/ 缓存优先；html/css/js 网络优先，失败回退缓存。
const VERSION = '0736e97c3d';
const PRECACHE = [
  "./",
  "manifest.webmanifest",
  "assets/icon.svg",
  "assets/icon-192.png",
  "assets/icon-512.png",
  "css/style.css",
  "js/audio.js",
  "js/boot.js",
  "js/craft.js",
  "js/daily.js",
  "js/earth.js",
  "js/galaxy.js",
  "js/hub.js",
  "js/knowledge.js",
  "js/main.js",
  "js/mars.js",
  "js/models.js",
  "js/moon.js",
  "js/planet.js",
  "js/postcard.js",
  "js/progress.js",
  "js/texture.js",
  "js/tts.js",
  "js/xiaoxing-chat.js",
  "js/xiaoxing-client.js",
  "js/xiaoxing-core.js",
  "lib/OrbitControls.js",
  "lib/three.core.js",
  "lib/three.module.js",
  "data/audit-new-facts.json",
  "data/audit-quizbank.json",
  "data/cities.js",
  "data/continent-shapes.js",
  "data/galaxy.js",
  "data/general-facts.json",
  "data/knowledge.json",
  "data/landforms.js",
  "data/mars.js",
  "data/mascots.json",
  "data/moon.js",
  "data/quests.json",
  "data/quizbank.json",
  "data/recipes.js",
  "data/sources.json",
  "data/world.js",
  "assets/earth-continent-2048.webp"
];
const CACHE = `xingtu-${VERSION}`;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(PRECACHE.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('xingtu-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  const cacheFirst = /\/(data|assets|lib)\//.test(url.pathname);
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (cacheFirst) {
      const hit = await cache.match(req); if (hit) return hit;
      const res = await fetch(req); if (res.ok) cache.put(req, res.clone()); return res;
    }
    try { const res = await fetch(req); if (res.ok) cache.put(req, res.clone()); return res; }
    catch { return (await cache.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? await cache.match('./') : undefined) || Response.error(); }
  })());
});
