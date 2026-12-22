const CACHE_NAME = 'songchord-v39-catalog-groups-transpose';
const CACHE_PREFIX = 'songchord-';
const ASSETS = ['./', './index.html', './songchord-nas.js?v=39', './manifest.json?v=2', './icon.svg?v=2', './icon-192.png?v=2', './icon-512.png?v=2', './icon-180.png?v=2'].map(p => new URL(p, self.registration.scope).href);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const req = event.request, url = new URL(req.url);
  // Never cache NAS requests, credentials, or cross-origin content.
  if (req.method !== 'GET' || url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope) || url.pathname.includes('/api/')) return;
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html')) {
    event.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE_NAME).then(c => c.put(req, copy)).catch(() => {}); }
      return res;
    }).catch(() => caches.match(req).then(c => c || caches.match(new URL('./index.html', self.registration.scope).href))));
  } else if (ASSETS.includes(url.href)) {
    event.respondWith(caches.match(req).then(cached => cached || fetch(req)));
  }
});
