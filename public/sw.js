// Minimal service worker: caches the app shell assets so the reader UI starts offline.
// (Offline PDF storage is a planned next step, see README.)
const V = 'lexi-v1';
const PRE = ['/vendor/pdf.min.js', '/vendor/pdf.worker.min.js', '/reader/reader.css', '/reader/shim.js', '/reader/engine.js', '/manifest.webmanifest'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(V).then((c) => c.addAll(PRE)).then(() => self.skipWaiting()).catch(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  const isStatic = PRE.includes(u.pathname) || u.pathname.startsWith('/_next/static/') || u.pathname.startsWith('/icons/');
  if (isStatic) {
    e.respondWith(caches.open(V).then(async (c) => {
      const hit = await c.match(r);
      const net = fetch(r).then((res) => { if (res.ok) c.put(r, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    }));
  }
});
