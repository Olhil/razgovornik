const CACHE_NAME = 'cruise-phrasebook-v4';
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icon.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

function networkFirst(request, cacheKey) {
  return fetch(request, { cache: 'no-cache' })
    .then((res) => {
      if (res && res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey || request, copy));
      }
      return res;
    })
    .catch(() => caches.match(cacheKey || request, { ignoreSearch: true })
      .then((cached) => cached || caches.match('/index.html') || caches.match('/')));
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never cache the service worker script itself
  if (url.pathname === '/sw.js') return;

  // HTML navigations and direct index.html requests: strict NetworkFirst so deploys apply immediately
  if (req.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html') {
    event.respondWith(networkFirst(req, '/index.html'));
    return;
  }

  // Web app manifest: NetworkFirst so metadata/icon updates propagate cleanly
  if (url.pathname === '/manifest.webmanifest') {
    event.respondWith(networkFirst(req, '/manifest.webmanifest'));
    return;
  }

  // Static same-origin assets (icons, etc.): cache-first
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      });
    })
  );
});
