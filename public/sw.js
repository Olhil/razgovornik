const CACHE_NAME = 'cruise-phrasebook-v7';
const BASE_URL = new URL('./', self.location.href);
const ROOT_PATH = BASE_URL.pathname;
const INDEX_PATH = new URL('index.html', BASE_URL).pathname;
const SW_PATH = new URL('sw.js', BASE_URL).pathname;
const MANIFEST_PATH = new URL('manifest.webmanifest', BASE_URL).pathname;

const PRECACHE_URLS = [
  ROOT_PATH,
  INDEX_PATH,
  MANIFEST_PATH,
  new URL('icon.svg', BASE_URL).pathname,
  new URL('pwa-192x192.png', BASE_URL).pathname,
  new URL('pwa-512x512.png', BASE_URL).pathname,
  new URL('pwa-maskable-512x512.png', BASE_URL).pathname,
  new URL('apple-touch-icon.png', BASE_URL).pathname
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.allSettled(
        PRECACHE_URLS.map((url) =>
          fetch(url, { cache: 'no-cache' })
            .then((res) => (res && res.ok ? cache.put(url, res) : null))
            .catch(() => null)
        )
      ))
      .then(() => self.skipWaiting())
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
      .then((cached) => cached || caches.match(INDEX_PATH) || caches.match(ROOT_PATH)));
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never cache the service worker script itself
  if (url.pathname === SW_PATH) return;

  // HTML navigations and direct index.html requests: strict NetworkFirst so deploys apply immediately
  if (req.mode === 'navigate' || url.pathname === ROOT_PATH || url.pathname === INDEX_PATH) {
    event.respondWith(networkFirst(req, INDEX_PATH));
    return;
  }

  // Web app manifest: NetworkFirst so metadata/icon updates propagate cleanly
  if (url.pathname === MANIFEST_PATH) {
    event.respondWith(networkFirst(req, MANIFEST_PATH));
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
