// Service worker for أكاديمية الكمان — enables offline access to the
// core app shell (lessons, tuner, metronome) once it has been visited once.
const CACHE_NAME = 'violin-academy-v1';

const CORE_ASSETS = [
  './violin-academy.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
];

// External libraries the app depends on — cached opportunistically so the
// tuner / metronome / notation still work without a connection after the
// first successful load.
const CDN_ASSETS = [
  'https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Tajawal:wght@300;400;500;700;900&display=swap',
  'https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/ScrollTrigger.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/vexflow/3.0.5/vexflow-min.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(CORE_ASSETS).catch(() => {
        // even if some core assets fail (e.g. different relative path), don't block install
      });
    }).then(() => {
      // best-effort: cache CDN assets, ignore individual failures (opaque/CORS responses are fine to cache)
      return caches.open(CACHE_NAME).then((cache) => {
        return Promise.allSettled(
          CDN_ASSETS.map((url) => fetch(url, { mode: 'no-cors' }).then((res) => cache.put(url, res)).catch(() => {}))
        );
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Network-first for the app shell HTML (so updates are picked up when online),
// falling back to cache when offline. Cache-first for everything else (fonts,
// scripts, icons) since those rarely change and offline speed matters more.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const isHTML = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');

  if (isHTML) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('./violin-academy.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          return res;
        })
        .catch(() => cached);
    })
  );
});
