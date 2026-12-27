// Der Name enthaelt den Pfad: Zwei Installationen auf demselben Server stoeren sich nicht
const CACHE_PREFIX = 'songchord:' + self.registration.scope + ':';
const CACHE_NAME = CACHE_PREFIX + 'v83';
const INDEX = new URL('./index.html', self.registration.scope).href;
const ASSETS = ['./', './index.html', './songchord-nas.js?v=83', './manifest.json?v=2', './icon.svg?v=2', './icon-192.png?v=2', './icon-512.png?v=2', './icon-180.png?v=2'].map(p => new URL(p, self.registration.scope).href);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.map(async k => {
    if (k === CACHE_NAME) return;
    // Bis v82 ohne Pfad im Namen: nur loeschen, wenn der Speicher zu dieser Installation gehoert
    const old = /^songchord-v\d+/.test(k) && await (await caches.open(k)).match(INDEX);
    if (old || k.startsWith(CACHE_PREFIX)) await caches.delete(k);
  }))).then(() => self.clients.claim()));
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
  } else if (/^audio\/(?:piano|guitar-acoustic|guitar-electric|guitar-nylon|xylophone)\/[A-G]s?\d\.mp3$/.test(url.pathname.slice(new URL(self.registration.scope).pathname.length))) {
    event.respondWith(caches.match(req).then(cached=>cached || fetch(req).then(res=>{
      if(res.ok) {const copy=res.clone();caches.open(CACHE_NAME).then(c=>c.put(req,copy)).catch(()=>{});}
      return res;
    })));
  } else if (ASSETS.includes(url.href)) {
    event.respondWith(caches.match(req).then(cached => cached || fetch(req)));
  }
});

// Harmless fixed-target probes only. Never accept caller-supplied URLs, codes,
// tokens or return response bodies. This neither writes songs nor calls AI.
self.addEventListener('message', event => {
  if (event.data?.type !== 'SONGCHORD_NAS_PROBE' || !event.ports?.[0] || !event.source?.url) return;
  if (new URL(event.source.url).origin !== self.location.origin || !event.source.url.startsWith(self.registration.scope)) return;
  if (self.location.origin !== 'https://stefkowski-cpu.github.io') return;
  const port = event.ports[0];
  port.postMessage({started:true});
  event.waitUntil((async () => {
    const results=[];
    async function probe(label,path,options) {
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
      try {
        const r=await fetch('https://songchord-heim.synology.me:8794/songchord/'+path,Object.assign({mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal},options));
        results.push(label+': HTTP '+r.status);
      } catch(e) {results.push(label+': '+(e.name==='AbortError'?'Timeout':'Netzwerkfehler ('+e.name+')'));}
      finally{clearTimeout(timer);}
    }
    await probe('Bibliothek','api/library',{headers:{Authorization:'Diagnostic'}});
    await probe('Anmeldung','api/pair/redeem',{method:'POST',headers:{'Content-Type':'application/json'},body:'{'});
    port.postMessage({results});
  })());
});
