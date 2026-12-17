/* Synergy catalog service worker: the site itself opens offline
   after one online visit, and syncs when the net returns (catalog
   freshness + order/rep-edit queues live in supabase-sync.js).
   Deployed to the site root via admin-panel-package.zip, which the
   Pages workflow unzips into site/.

   Strategies:
   - Shell (HTML/JS/manifest): network-first, cache fallback, so
     updates are never stuck behind a stale shell; offline reload
     serves the last shell.
   - Images (assets/images/*.webp + Supabase storage public
     images): cache-first, served from cache with NO network
     re-download (owner: «مابدي اضل تحمل الصور من جديد»).
     A cached image is refreshed in the background only when
     its stored copy is over a week old.
   - Supabase API/auth/orders/catalog_state: NEVER cached here.
     Catalog data offline comes from the existing localStorage
     cloud-catalog cache; writes go to the network or queue in
     supabase-sync.js. */
'use strict';

/* Shell version bumps force a fresh shell cache on update.
   The image cache name is FIXED (not derived from VERSION) so
   downloaded product images survive every shell update and are
   never re-downloaded (owner: «مابدي اضل تحمل الصور من جديد»). */
const VERSION = 'synergy-sw-v43';
const SHELL_CACHE = VERSION + '-shell';
const IMAGE_CACHE = 'synergy-sw-v1-images';
const SHELL_URLS = [
  './',
  './index.html',
  './supabase-sync.js',
  './catalog-loader.js',
  './supabase-config.js',
  './admin.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', event => {
  /* Take over immediately: a stale tablet PWA must not wait for
     every tab to close before the new shell applies. */
  self.skipWaiting();
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then(cache => Promise.all(SHELL_URLS.map(url =>
        /* Cache-busting query + 'reload' bypasses the HTTP cache
           AND any older worker's shell cache: precaching must
           store the NEW shell, not a stale copy (Pages max-age=600,
           stale tablet report 2026-12-16). Stored under clean URL. */
        fetch(url + (url.includes('?') ? '&' : '?') + 'v=' + VERSION,
          { cache: 'reload' })
          .then(response => {
            if (response && response.ok) {
              return cache.put(url, response);
            }
          })
          .catch(() => { /* one missing file must not
                            block offline entirely */ })
      )))
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(names => Promise.all(names
        /* Keep every *-images cache across versions: a shell
           update must never wipe downloaded product images. */
        .filter(name => name !== SHELL_CACHE &&
          name !== IMAGE_CACHE && !name.endsWith('-images'))
        .map(name => caches.delete(name))))
      .then(() => self.clients.claim())
      .then(() => self.clients.matchAll(
        { type: 'window', includeUncontrolled: true }))
      .then(clients => Promise.all(clients.map(client => {
        /* Force open pages (stale tablet app) onto the new shell
           once, cache-busted. Only runs when a NEW worker version
           activates, so it cannot loop. Cart/login/orders are in
           localStorage and survive. Image cache is preserved. */
        try {
          const url = new URL(client.url);
          if (url.searchParams.get('u') === VERSION) return null;
          url.searchParams.set('u', VERSION);
          return client.navigate(url.toString()).catch(() => null);
        } catch (_) { return null; }
      })))
  );
});

function isSupabaseApi(url) {
  return /(^|\.)supabase\.co$/.test(url.hostname) &&
    !url.pathname.includes('/storage/v1/object/public/');
}
function isImageRequest(request, url) {
  if (request.destination === 'image') return true;
  if (url.pathname.includes('/assets/images/')) return true;
  if (url.pathname.includes('/storage/v1/object/public/')) return true;
  return /\.(webp|png|jpe?g|gif|svg|avif)$/i.test(url.pathname);
}

async function networkFirst(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    /* 'no-cache' revalidates with the server (ETag) instead of
       serving the HTTP cache blindly: an installed app must
       pick up a new shell on open, not up to 10 minutes later
       (Pages max-age=600) or whenever the HTTP cache feels
       like it. Offline still falls back to the shell cache. */
    const bust = /\.(?:html|js|webmanifest)$/i.test(
      new URL(request.url).pathname) ||
      request.mode === 'navigate';
    const fetchUrl = bust
      ? request.url + (request.url.includes('?') ? '&' : '?') +
        '_cb=' + Date.now()
      : request.url;
    const response = await fetch(fetchUrl, { cache: 'no-store' });
    if (response && response.ok) {
      cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  } catch (_) {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    if (request.mode === 'navigate') {
      const shell = await cache.match('./index.html',
        { ignoreSearch: true });
      if (shell) return shell;
    }
    throw _;
  }
}

const IMAGE_REFRESH_AGE_MS = 7 * 24 * 60 * 60 * 1000;
async function imageCacheFirst(request, event) {
  const cache = await caches.open(IMAGE_CACHE);
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) {
    /* Serve from cache, no re-download. Only refresh in the
       background when the stored copy is over a week old, so a
       replaced product photo eventually updates. */
    const storedAt = Date.parse(cached.headers.get('date') || '');
    if (storedAt && Date.now() - storedAt > IMAGE_REFRESH_AGE_MS) {
      const refresh = fetch(request)
        .then(response => {
          if (response && (response.ok || response.type === 'opaque')) {
            return cache.put(request, response.clone()).catch(() => {});
          }
        })
        .catch(() => {});
      if (event && event.waitUntil) event.waitUntil(refresh);
    }
    return cached;
  }
  try {
    const response = await fetch(request);
    if (response && (response.ok || response.type === 'opaque')) {
      cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  } catch (_) {
    return new Response('', { status: 504, statusText: 'Offline' });
  }
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (!request || request.method !== 'GET') return;
  let url;
  try { url = new URL(request.url); } catch (_) { return; }
  if (isSupabaseApi(url)) return; /* network only, never cached */
  const sameOrigin = url.origin === self.location.origin;
  if (isImageRequest(request, url)) {
    event.respondWith(imageCacheFirst(request, event));
    return;
  }
  if (!sameOrigin) return;
  event.respondWith(networkFirst(request));
});
