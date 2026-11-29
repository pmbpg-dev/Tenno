/* TENNO service worker.
 *
 * Safety rules (they matter more than speed):
 *  1. /api/* is NEVER cached: it holds private data (saved items, dashboards) and the visibility decisions
 *     (a store whose subscription ended must disappear immediately).
 *  2. Private areas (/seller, /admin, /profile, /saved, /login, /register) are never stored: network only.
 *  3. Public pages are network-first. A stored copy is used ONLY when the network fails, and only if it is
 *     less than 24 hours old.
 *  4. Cross-origin responses (uploaded images on a CDN) are not cached.
 * Bump VERSION to invalidate everything.
 */
const VERSION = 'v1';
const STATIC_CACHE = `tenno-static-${VERSION}`;
const PAGES_CACHE = `tenno-pages-${VERSION}`;
const OFFLINE_URL = '/offline.html';
const MAX_PAGE_AGE_MS = 24 * 60 * 60 * 1000;
const MAX_PAGES = 40;
const PRIVATE_PREFIXES = ['/api/', '/seller', '/admin', '/profile', '/saved', '/login', '/register'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then((c) => c.addAll([OFFLINE_URL, '/icons/icon-192.png', '/icons/icon-512.png']))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => ![STATIC_CACHE, PAGES_CACHE].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const isPrivate = (path) => PRIVATE_PREFIXES.some((p) => path === p || path.startsWith(p.endsWith('/') ? p : p + '/'));

async function trimPages() {
  const cache = await caches.open(PAGES_CACHE);
  const keys = await cache.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_PAGES))) await cache.delete(k);
}

async function networkFirstPage(request) {
  const cache = await caches.open(PAGES_CACHE);
  try {
    const res = await fetch(request);
    if (res.ok && res.type === 'basic') {
      // remember when we stored it, so stale copies can be refused later
      const body = await res.clone().blob();
      const headers = new Headers(res.headers);
      headers.set('x-sw-cached-at', String(Date.now()));
      await cache.put(request, new Response(body, { status: res.status, statusText: res.statusText, headers }));
      void trimPages();
    }
    return res;
  } catch {
    const hit = await cache.match(request);
    const at = hit ? Number(hit.headers.get('x-sw-cached-at')) : 0;
    if (hit && Date.now() - at < MAX_PAGE_AGE_MS) return hit;
    if (hit) await cache.delete(request);
    return (await caches.match(OFFLINE_URL)) ?? Response.error();
  }
}

async function cacheFirstStatic(request) {
  const cache = await caches.open(STATIC_CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok && res.type === 'basic') await cache.put(request, res.clone());
  return res;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (isPrivate(url.pathname)) {
    // navigations to private pages still get the friendly offline page instead of a browser error
    if (request.mode === 'navigate') event.respondWith(fetch(request).catch(async () => (await caches.match(OFFLINE_URL)) ?? Response.error()));
    return;
  }
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(cacheFirstStatic(request)); // hashed, immutable files
    return;
  }
  if (request.mode === 'navigate') event.respondWith(networkFirstPage(request));
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});
