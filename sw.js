// Cache simple pour que l'appli s'ouvre même sans réseau.
const CACHE = 'ayman-v1';
const FILES = ['./', './index.html', './app.js', './data.js', './manifest.json', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png', './derm/dbrul.js', './derm/dbull.js', './derm/dcica.js', './derm/dexan.js', './derm/dhinf.js', './derm/dhtum.js', './derm/dimm.js', './derm/dinfl.js', './derm/dlesi.js', './derm/dpeau.js', './derm/dther.js', './derm/dtumc.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
// Réseau d'abord (pour recevoir les mises à jour), cache si hors ligne.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then(res => {
        if (res.ok && new URL(e.request.url).origin === location.origin) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request).then(r => r || caches.match('./index.html')))
  );
});
