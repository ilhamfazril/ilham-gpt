/* IlhamGPT Silent Auto-Update Service Worker */
const CACHE_PREFIX = 'ilhamgpt-cache-';
const STATIC_CACHE = `${CACHE_PREFIX}static-v2`;
const ECOSYSTEM_CACHE = `${CACHE_PREFIX}ecosystem-v1`;
const FONTS_CACHE = `${CACHE_PREFIX}fonts-v1`;
const ALLOWED_CACHES = new Set([STATIC_CACHE, ECOSYSTEM_CACHE, FONTS_CACHE]);

const PRECACHE_URLS = [
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
  '/apple-touch-icon.png',
  '/assets/aistudio/1798639399114_56fcf9cb.jpg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(STATIC_CACHE);
        await cache.addAll(PRECACHE_URLS);
      } catch {
        // Ignore precache failures on slow/offline installs
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && !ALLOWED_CACHES.has(key))
            .map((key) => caches.delete(key))
        );
      } catch {
        // Ignore cache cleanup errors
      }
      await self.clients.claim();
    })()
  );
});

function isNetworkOnlyRequest(url, request) {
  if (request.method !== 'GET') return true;
  if (url.pathname.startsWith('/api/')) return true;
  if (url.pathname.startsWith('/__/auth')) return true;
  if (url.pathname.startsWith('/admin')) return true;

  const host = url.hostname.toLowerCase();
  if (
    host.includes('firebase') ||
    host.includes('googleapis.com') && !host.includes('fonts.googleapis.com') ||
    host.includes('identitytoolkit') ||
    host.includes('securetoken') ||
    host.includes('accounts.google.com')
  ) {
    return true;
  }
  return false;
}

function isEcosystemLogo(url) {
  return (
    url.origin === self.location.origin &&
    url.pathname.startsWith('/assets/ecosystem/') &&
    url.pathname.endsWith('.jpg')
  );
}

function isGoogleFont(url) {
  const host = url.hostname.toLowerCase();
  return host === 'fonts.googleapis.com' || host === 'fonts.gstatic.com';
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response && (response.status === 200 || response.type === 'opaque')) {
    cache.put(request, response.clone()).catch(() => {});
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Never cache AI/API/Auth/Database/non-GET requests
  if (isNetworkOnlyRequest(url, request)) {
    return;
  }

  // CacheFirst for ecosystem logos & Google Fonts
  if (isEcosystemLogo(url)) {
    event.respondWith(cacheFirst(request, ECOSYSTEM_CACHE));
    return;
  }

  if (isGoogleFont(url)) {
    event.respondWith(cacheFirst(request, FONTS_CACHE));
    return;
  }

  // CacheFirst for app icons and brand splash/welcome artwork (safe static assets)
  if (
    url.origin === self.location.origin &&
    (/^\/(icon-192\.png|icon-512\.png|icon-maskable-512\.png|apple-touch-icon\.png|favicon.*\.png)$/.test(
      url.pathname
    ) ||
      url.pathname === '/assets/aistudio/1798639399114_56fcf9cb.jpg')
  ) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
  }
});
