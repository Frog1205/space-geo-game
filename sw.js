// 星图旅人 Service Worker：离线可玩。版本号与预缓存清单由 tools/build-sw.mjs 生成。
// 策略：/api/ 与非 GET 一律走网络；data/ assets/ lib/ 缓存优先；html/css/js 网络优先，失败回退缓存。
const VERSION = 'e4da150cb3';
const PRECACHE = [
  "./",
  "manifest.webmanifest",
  "assets/icon.svg",
  "assets/icon-192.png",
  "assets/icon-512.png",
  "css/style.css",
  "assets/cover-globe.svg",
  "assets/cover-mars.svg",
  "assets/cover-moon.svg",
  "assets/cover-sky.svg",
  "assets/cover-title.svg",
  "assets/cover-walker.svg",
  "js/audio.js",
  "js/boot.js",
  "js/ceremony.js",
  "js/cover.js",
  "js/craft.js",
  "js/daily.js",
  "js/earth.js",
  "js/galaxy.js",
  "js/guess.js",
  "js/hub.js",
  "js/icons.js",
  "js/knowledge.js",
  "js/main.js",
  "js/mars.js",
  "js/models.js",
  "js/moon.js",
  "js/motion.js",
  "js/overlays.js",
  "js/planet-scenes.js",
  "js/planet.js",
  "js/postcard.js",
  "js/progress.js",
  "js/save.js",
  "js/stamps.js",
  "js/state-normalize.js",
  "js/texture.js",
  "js/tts.js",
  "js/ui-card.js",
  "js/ui-daily.js",
  "js/ui-detective.js",
  "js/ui-fly.js",
  "js/ui-guess.js",
  "js/ui-onboard.js",
  "js/ui-passport.js",
  "js/ui-postcard.js",
  "js/ui-search.js",
  "js/ui-settings.js",
  "js/ui-source.js",
  "js/xiaoxing-chat.js",
  "js/xiaoxing-client.js",
  "js/xiaoxing-core.js",
  "js/xiaoxing-sources.js",
  "lib/OrbitControls.js",
  "lib/three.core.js",
  "lib/three.module.js",
  "data/bodies.js",
  "data/cities.js",
  "data/continent-shapes.js",
  "data/galaxy.js",
  "data/knowledge.json",
  "data/landform-en.js",
  "data/landforms.js",
  "data/mars.js",
  "data/mascots.json",
  "data/moon.js",
  "data/quests.json",
  "data/quizbank.json",
  "data/recipes.js",
  "data/region-grid.js",
  "data/routes.js",
  "data/silhouettes.js",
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
// 页面通过 postMessage('version') 询问当前运行的离线包版本（设置里的"检查更新"用）
self.addEventListener('message', (e) => { if (e.data === 'version' && e.source) e.source.postMessage({ type: 'version', version: VERSION }); });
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
