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
const VERSION = 'synergy-sw-v66';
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
      /* NO client.navigate on activate (owner 2026-12-17:
         «حتى بدون مواد ما بدي أحدث»): activating a new
         worker never reloads/navigates an open page, empty
         cart or not. New shell applies next manual open. */
  );
});

function isSupabaseApi(url) {
  return /(^|\.)supabase\.co$/.test(url.hostname) &&
    !url.pathname.includes('/storage/v1/object/public/');
}
function isHdImageB64(url) {
  /* v61: enhanced product images hosted as b64 text in the repo.
     Cache-first like images so each downloads once, never every
     session (owner: images must not re-download). */
  return url.hostname === 'raw.githubusercontent.com' &&
    url.pathname.includes('/product-images/') &&
    url.pathname.endsWith('.webp.b64.txt');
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
    /* 'no-cache' revalidates with the server (ETag) on every
       open instead of serving the HTTP cache blindly: an
       installed app picks up a new shell on open, not up to
       10 minutes later (Pages max-age=600). When nothing
       changed the server answers 304 with no body, so repeat
       opens stop re-downloading the whole shell (index +
       supabase-sync.js, ~390KB gzipped) on slow connections
       (v49; the old _cb=Date.now() + 'no-store' forced a full
       download every open). Freshness is unchanged: any real
       change returns 200 with the new file. Offline still
       falls back to the shell cache below. */
    const response = await fetch(request.url, { cache: 'no-cache' });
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
  if (isImageRequest(request, url) || isHdImageB64(url)) {
    event.respondWith(imageCacheFirst(request, event));
    return;
  }
  if (!sameOrigin) return;
  event.respondWith(networkFirst(request));
});
