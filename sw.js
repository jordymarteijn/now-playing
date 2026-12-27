const V = 'np-v11', IMG = 'np-img', MAX = 700;
const SHELL = ['./', 'index.html', 'app.css', 'manifest.webmanifest', 'js/app.js', 'js/ui.js', 'js/db.js', 'js/api.js', 'js/art.js', 'js/scan.js', 'js/play.js', 'js/io.js', 'js/demo.js', 'js/sync.js', 'js/config.js', 'lib/supabase.js', 'lib/zxing.js', 'lib/zxing_reader.wasm', 'fonts/garamond.woff2', 'fonts/garamond-ext.woff2', 'img/noten.webp', 'img/noten-diep.webp', 'img/ahorn.webp', 'img/kop.svg', 'fonts/anybody.woff2', 'fonts/anybody-ext.woff2', 'fonts/hanken.woff2', 'fonts/hanken-ext.woff2', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('np-v') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET') return;
  if (u.origin === location.origin) {
    // Eerst het net, zodat alle bestanden bij dezelfde versie horen; na 3 seconden of offline uit de opslag.
    e.respondWith((async () => { const c = await caches.open(V), hit = await c.match(r, { ignoreSearch: true }) || (r.mode === 'navigate' && await c.match('index.html')); if (!hit) return fetch(r);
      try { const n = await Promise.race([fetch(r, { cache: 'no-cache' }), new Promise((_, no) => setTimeout(no, 3000))]); if (n.ok) { c.put(r, n.clone()); return n; } } catch { } return hit; })()); return;
  }
  if (r.destination === 'image') e.respondWith((async () => { const c = await caches.open(IMG), hit = await c.match(r.url); if (hit) return hit; let n; try { n = await fetch(r.url, { mode: 'cors', credentials: 'omit' }); } catch { return fetch(r); } if (n.ok) { c.put(r.url, n.clone()).then(async () => { const k = await c.keys(); if (k.length > MAX) for (const x of k.slice(0, 80)) await c.delete(x); }).catch(() => {}); } return n; })());
});
