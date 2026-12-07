// Offline cache for the app shell and data. The base map image is cached too
// when it comes from your local copy; Rockstar's own image is fetched from Rockstar.
const V = 'im6-v0.5.0';
const SHELL = ['./', 'index.html', 'app.css', 'config.js', 'manifest.webmanifest', 'assets/icon.svg',
  'src/main.js', 'src/map.js', 'src/cluster.js', 'src/icons.js', 'src/route.js', 'src/store.js', 'src/i18n.js', 'src/data.js', 'src/vlist.js', 'src/overlay.js', 'src/localmap.js', 'src/roadgrid.js', 'src/roadworker.js', 'src/tiles.js',
  'i18n/ru.json', 'i18n/en.json', 'i18n/es.json', 'i18n/zh.json', 'data/layers.json', 'data/areas.json', 'data/external.json', 'data/stages.json'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const same = u.origin === location.origin;
  if (!same && !/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) return;
  e.respondWith(caches.open(V).then(async c => {
    // fonts: stale-while-revalidate
    if (!same) {
      const hit = await c.match(e.request);
      const net = fetch(e.request).then(r => { if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }
    // the app itself: always the latest files when online (revalidated, so old and new
    // versions never mix after an update), the cached copy only when offline
    try {
      const r = await fetch(e.request, { cache: 'no-cache' });
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch (err) {
      return (await c.match(e.request)) || (await c.match(e.request, { ignoreSearch: true })) || Response.error();
    }
  }));
});
