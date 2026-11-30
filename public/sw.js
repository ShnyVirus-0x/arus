/*
 * Service worker Arus (PWA): membuat aplikasi tetap bisa dibuka tanpa internet.
 * - Halaman (navigasi): ambil versi terbaru dari jaringan; bila offline pakai salinan cache.
 * - File statis (JS, WebAssembly, font, ikon, model OCR): ambil dari cache dulu (cepat & offline).
 * Data keuangan TIDAK lewat sini — tersimpan di IndexedDB dan tidak pernah dikirim ke server.
 *
 * __BUILD_ID__ diganti saat deploy agar setiap rilis memakai cache baru.
 */
const BUILD_ID = '__BUILD_ID__';
const CACHE = `arus-${BUILD_ID}`;
const SCOPE = new URL(self.registration.scope).pathname; // mis. "/arus/"

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll([SCOPE]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('arus-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE)) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          if (res.ok) caches.open(CACHE).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match(SCOPE))),
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
