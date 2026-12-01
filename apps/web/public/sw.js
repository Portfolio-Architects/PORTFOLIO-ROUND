const CACHE_NAME = 'round-pwa-v1';
const OFFLINE_URL = '/offline.html';
const PRECACHE_URLS = [
  OFFLINE_URL,
  '/favicon.svg',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
];

const STATIC_PREFIXES = ['/icons/', '/brand/', '/_astro/'];
const BYPASS_PATHS = ['/api/', '/robots.txt', '/sitemap.xml', '/rss.xml', '/ads.txt'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('round-pwa-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (BYPASS_PATHS.some((prefix) => url.pathname === prefix || url.pathname.startsWith(prefix))) {
    return;
  }

  // Always prefer live network for HTML pages so freshly published posts appear immediately.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cachedOffline = await caches.match(OFFLINE_URL);
        return (
          cachedOffline ||
          new Response('오프라인 상태입니다.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          })
        );
      }),
    );
    return;
  }

  // Stale-while-revalidate for immutable / static brand and bundle assets.
  const isStaticAsset =
    url.pathname === '/favicon.svg' ||
    url.pathname === '/manifest.webmanifest' ||
    STATIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));

  if (isStaticAsset) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === 'basic') {
              cache.put(request, response.clone()).catch(() => {});
            }
            return response;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }
        const live = await networkPromise;
        return live || new Response('', { status: 504 });
      }),
    );
  }
});
