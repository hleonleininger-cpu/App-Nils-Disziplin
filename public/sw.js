// Service Worker: App-Hülle offline, Push-Anzeige. Cloud-Anfragen (Supabase) gehen immer direkt ans Netz.
const CACHE = 'disziplin-v1';
const PRECACHE = []; // beim Build mit allen Dateien der App gefüllt (vite.config.js), damit der erste Besuch reicht, um offline zu starten
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE.length ? PRECACHE : ['./', './manifest.webmanifest', './favicon.svg'])).catch(() => {}));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put('./', copy)); return r; }).catch(() => caches.match('./')));
    return;
  }
  e.respondWith(
    caches.match(req, { ignoreVary: true }).then((hit) => {
      const net = fetch(req).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return r; }).catch(() => hit);
      return hit || net;
    }),
  );
});
self.addEventListener('push', (e) => {
  let d = { title: 'Nils.', body: 'Zeit für den nächsten Schritt.' };
  try { d = { ...d, ...e.data.json() }; } catch {}
  e.waitUntil(self.registration.showNotification(d.title, { body: d.body, tag: d.tag || 'disziplin', icon: './icons/icon-192.png', badge: './icons/icon-192.png', data: { url: './#/heute' } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
    for (const c of cs) if ('focus' in c) return c.focus().then((w) => ('navigate' in (w || c) ? (w || c).navigate(url).catch(() => w) : w));
    return self.clients.openWindow(url);
  }));
});
