/* Synergy catalog service worker: the site itself opens offline
   after one online visit, and syncs when the net returns (catalog
   freshness + order/rep-edit queues live in supabase-sync.js).
   Deployed to the site root via admin-panel-package.zip, which the
   Pages workflow unzips into site/.

   Strategies:
   - Shell HTML: network-first with a short race, cache fallback.
   - Shell JS/manifest/icon: cache-first. They are immutable within
     one VERSION (a release bumps VERSION and the new worker
     precaches the complete new shell before activating), so
     revalidating them on every open only delayed the cached
     supabase-sync.js layer behind a slow network and flashed the
     old template shape for seconds (owner 2026-12-20). Updates
     still arrive via the new worker's install; no auto-reload,
     the new shell applies on the next manual open.
   - Images (assets/images/*.webp + Supabase storage public
     images): cache-first, served from cache with NO network
     re-download (owner: «مابدي اضل تحمل الصور من جديد»).
     A cached image is refreshed in the background only when
     its stored copy is over a week old, or once when it
     predates the v268 optimized image set (same URL, replaced
     in place; see IMAGE_SET_VERSION below).
   - Supabase API/auth/orders/catalog_state: NEVER cached here.
     Catalog data offline comes from the existing localStorage
     cloud-catalog cache; writes go to the network or queue in
     supabase-sync.js. */
'use strict';

/* Shell version bumps force a fresh shell cache on update.
   The image cache name is FIXED (not derived from VERSION) so
   downloaded product images survive every shell update and are
   never re-downloaded (owner: «مابدي اضل تحمل الصور من جديد»). */
const VERSION = 'synergy-sw-v555';
const SHELL_CACHE = VERSION + '-shell';
const IMAGE_CACHE = 'synergy-sw-v1-images';
const SHELL_URLS = [
  /* v280: the page is stored ONCE, under './' only. It used
     to be put under both './' and './index.html' (~36MB of
     cache for one 18MB page); every page request now maps
     to the single './' entry (see networkFirst). */
  './',
  './supabase-sync.js',
  './catalog-loader.js',
  './supabase-config.js',
  /* v85 speed: admin.html (145KB) not precached for customers;
     it is fetched and cached only when actually opened. */
  './fonts/noto-naskh-arabic-semibold.woff2',
  './manifest.webmanifest',
];

const ESSENTIAL_SHELL = ['./',
  './supabase-sync.js', './catalog-loader.js',
  './supabase-config.js'];
self.addEventListener('install', event => {
  /* v188 root fix (offline stuck on old version): precache
     failures used to be swallowed, then activate deleted the
     old shell — leaving an incomplete shell offline. Now the
     essential shell must fully precache or install FAILS and
     the old worker + old shell keep serving offline. Only
     optional files (manifest/icon) may fail silently. */
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then(cache => Promise.all(SHELL_URLS
        .map(url => {
          /* v280 root fix: v277 rebuilt the catalog zip
             from the root template, whose product images
             were still embedded base64, undoing the v268
             separation — the page went back to 18MB
             (12.4MB gzipped) and was cached twice ('./' +
             './index.html', ~36MB), so install/update/open
             failed on weak phones and nets and the stuck
             old shell served forever. Images are files in
             assets/images again (single source: root
             index.html == zip index.html, workflow guard
             fails the deploy if embedded images return),
             the page is ~1.8MB/228KB gzipped and cached
             once. Install stays best-effort for the page
             (v279): activation races it for 15s, download
             continues in background, old shell kept as
             offline fallback until the new page lands,
             then deleted — no accumulation, no auto-reload.
             Subresources stay essential. */
          const precache = fetchWithTimeout(
            url + (url.includes('?') ? '&' : '?') +
            'v=' + VERSION, { cache: 'reload' },
            url === './' ? 180000 : 45000)
          .then(response => {
            if (!response || !response.ok) {
              throw new Error('precache ' + url);
            }
            if (url === './') {
              /* v278: transform once at precache; serving used
                 to re-read the whole 18MB shell text on every
                 open, holding the PWA splash on S. */
              return asyncSyncShell(response).then(fixed =>
                cache.put('./', fixed));
            }
            return cache.put(url, response);
          })
          .catch(err => {
            if (ESSENTIAL_SHELL.includes(url)) {
              throw err;
            }
          });
          /* v323 root fix (owner 2026-12-23 offline tablet
             would not open): the 15s race let this worker
             activate and (v322) delete every older shell
             before its own page had landed, leaving NO shell
             to serve offline. The page is essential: install
             completes only with the full shell cached, else
             it fails and the old worker+shell keep serving
             offline until a complete download succeeds. */
          return precache;
        })
      ))
      .then(() => self.skipWaiting())
  );
});

/* Page asks the worker its VERSION to light the update button
   when a newer shell is ready (owner 2026-12-21). Reply only;
   applying the update stays a manual tap, never auto-reload. */
self.addEventListener('message', event => {
  try {
    if (event.data && event.data.type === 'SYNERGY_GET_VERSION' &&
        event.ports && event.ports[0]) {
      event.ports[0].postMessage({ version: VERSION });
    }
  } catch (_) {}
});

self.addEventListener('activate', event => {
  event.waitUntil(
    /* v322 root fix (owner 2026-12-23 «مابدي يلي عندو نسخة
       قديمة يفتح عندو»): every other shell cache is deleted
       on activation, complete new shell or not — an old shell
       kept as offline fallback is exactly the old version
       reopening. Images survive (fixed cache, never shell).
       Open pages are told the new version; v436+ pages blank
       themselves only as a no-session customer before unlock
       — rep entry / already-unlocked pages keep working and
       glow the update button instead (catalog-loader.js). */
    caches.keys()
      .then(names => Promise.all(names
        .filter(name => name !== SHELL_CACHE &&
          name !== IMAGE_CACHE && !name.endsWith('-images'))
        .map(name => caches.delete(name))))
      .then(() => self.clients.claim())
      .then(() => self.clients.matchAll(
        { type: 'window', includeUncontrolled: true }))
      .then(clients => clients.forEach(client => {
        try {
          client.postMessage(
            { type: 'SYNERGY_VERSION', version: VERSION });
        } catch (_) {}
      }))
      .catch(() => {})
  );
});

const OFFLINE_FALLBACK_HTML = '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>الكتالوج — إعادة المحاولة</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b1120;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;text-align:center;padding:24px}.box{max-width:340px;width:100%}h1{font-size:20px;margin:0 0 10px}p{font-size:15px;line-height:1.6;color:#cbd5e1;margin:0 0 20px}a,button{display:block;width:100%;box-sizing:border-box;padding:14px;border-radius:12px;font-size:16px;font-weight:700;text-decoration:none;border:0;cursor:pointer;margin-bottom:10px}.retry{background:#16a34a;color:#fff}.fix{background:#1e293b;color:#e2e8f0}</style></head><body><div class="box"><h1>تعذّر فتح الصفحة حالياً</h1><p>تأكد من اتصال الإنترنت ثم أعد المحاولة، أو استخدم صفحة الإصلاح إذا استمرت المشكلة.</p><button class="retry" onclick="location.reload()">إعادة المحاولة</button><a class="fix" href="./fix.html">إصلاح النسخة المحفوظة</a></div></body></html>';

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

/* v67 no-hang: the shell's parser-blocking Supabase JS
   bundle from jsDelivr is unused (inline catalog_data
   branch reads a config name that is never set;
   supabase-sync.js uses REST directly), yet a slow or
   blocked CDN froze parsing on the owner's phone in
   Syria before any product rendered. Answer it instantly
   with an empty stub; nothing on the site calls it. */
function isUnusedCdnScript(url) {
  return url.hostname === 'cdn.jsdelivr.net' &&
    url.pathname.includes('@supabase/supabase-js');
}
function fetchWithTimeout(url, options, ms) {
  const controller = typeof AbortController !== 'undefined'
    ? new AbortController() : null;
  const timer = controller
    ? setTimeout(() => { try { controller.abort(); } catch (_) {} }, ms)
    : null;
  const opts = Object.assign({}, options || {});
  if (controller) opts.signal = controller.signal;
  return fetch(url, opts).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

/* v71: shell render was gated on DOMContentLoaded, which waits
   for the parser-blocking 594KB supabase-sync.js at end of body;
   on the owner's slow connection the placeholder froze forever.
   Rewrite that one tag to async when serving HTML. Sync still
   runs, in background; embedded catalog renders first. */
async function asyncSyncShell(response) {
  try {
    const type = response.headers.get('content-type') || '';
    if (!response.ok || type.indexOf('text/html') === -1) return response;
    const text = await response.clone().text();
    const fixed = text.replace(/<script src="\.\/supabase-sync\.js(\?v=[^"]*)?">/,
      '<script async src="./supabase-sync.js$1">');
    if (fixed === text) return response;
    const headers = new Headers(response.headers);
    headers.delete('content-length');
    headers.delete('content-encoding');
    return new Response(fixed, { status: response.status, headers });
  } catch (_) { return response; }
}

async function networkFirst(request, event) {
  const cache = await caches.open(SHELL_CACHE);
  /* v280: one stored copy of the page. Navigations and
     /index.html both read/write the single './' entry;
     a legacy './index.html' entry in an old shell cache is
     only read as offline fallback, never written again.
     v279: if this version activated before its index
     finished precaching, the previous shell cache is the
     offline fallback — look across caches, not only ours. */
  const reqPath = new URL(request.url).pathname;
  /* v381: only the catalog shell itself (scope root or its
     index.html) is a shell page. Any other navigation (e.g.
     the deleted preview-raf/ preview, admin.html) must reach
     the network as itself: treating every navigation as the
     shell served the cached catalog under deleted/other
     paths (broken relative images) and could cache another
     page over the shell entry. */
  const scopePath = new URL(self.registration.scope).pathname;
  const isShellPage = reqPath === scopePath ||
    reqPath === scopePath + 'index.html';
  const cacheKey = isShellPage ? './' : request;
  /* v322: own-version cache only. Looking across caches (the
     v279 fallback) served a previous version's shell offline/
     on error — the old version reopening. No own copy +
     no network = blank page below, never an old shell. */
  const cachedFirst = await cache.match(
    cacheKey, { ignoreSearch: true });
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
    const network = fetch(request.url, { cache: 'no-cache' })
      .then(async response => {
        if (response && response.ok) {
          const fixed = await asyncSyncShell(response);
          cache.put(cacheKey, fixed.clone()).then(() => {
            /* v279: new index landed in our cache, so the
               previous shell cache kept as fallback can go —
               versions never accumulate. */
            if (isShellPage) {
              return caches.keys().then(names => Promise.all(names
                .filter(name => name !== SHELL_CACHE &&
                  /-shell$/.test(name))
                .map(name => caches.delete(name))));
            }
          }).catch(() => {});
          return fixed;
        }
        return response;
      });
    if (!cachedFirst) return await network;
    /* v304: a rep-entry navigation (?rep=) must never be
       answered by the 1.2s cached-shell race — an old cached
       shell whose loader predates the secret link shows only
       the stop page («ما فتح»). Wait for the network copy;
       the cached shell is only the offline/error fallback. */
    if (new URL(request.url).searchParams.has('rep') ||
        isShellPage) {
      /* v320 root fix (owner 2026-12-23: he shared the plain
         link by browser QR and it opened the catalog on a
         device with no session): the 1.2s race below served
         the CACHED shell on any slow open — on a device that
         last visited before the stop gate existed, that
         cached shell has no gate at all and the catalog
         opened with no login and no share link. The shell
         page now always waits for the network copy (current
         gate code) when online; the cached shell is only the
         offline/error fallback, exactly like ?rep= since
         v304. Only a valid share link opens without login. */
      const fresh = await network.catch(() => null);
      if (fresh && fresh.ok) return fresh;
      if (cachedFirst) return cachedFirst;
      return new Response(OFFLINE_FALLBACK_HTML,
        { status: 503,
          headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }
    /* v192: a fast HTTP error (Pages deploy hiccup 404/5xx) is a
       failure like being offline: serve the cached shell instead
       of the error page. Errors are never cached (ok-only above),
       next open retries the network normally. */
    var guardedNetwork = network.then(function (response) {
      /* v381: with no cached copy (e.g. a deleted path), the
         network answer itself (404) is the answer. */
      return (response && response.ok) || !cachedFirst
        ? response : cachedFirst;
    });
    /* Weak network must never hang the open: if a cached
       shell exists and the network has not answered in
       1.2s, serve the cache and let the fetch finish in
       the background to refresh it for the next open.
       (Was 4s: the old template sat visible for seconds
       before the new layer landed — owner 2026-12-20.)
       No reload is forced (owner rule). */
    if (event && event.waitUntil) {
      event.waitUntil(network.catch(() => {}));
    }
    return await Promise.race([
      guardedNetwork,
      new Promise(resolve =>
        setTimeout(() => resolve(cachedFirst), 1200))
    ]);
  } catch (_) {
    if (cachedFirst) return cachedFirst;
    if (isShellPage) {
      const shell = await cache.match('./',
        { ignoreSearch: true });
      if (shell) return shell;
      /* v322: blank, never another version's shell. */
      return new Response(OFFLINE_FALLBACK_HTML,
        { status: 503,
          headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }
    throw _;
  }
}

/* v237: versioned shell subresources are immutable within one
   VERSION, so serve the precached copy immediately instead of
   revalidating over a slow network on every open. That
   revalidation (network-first, up to a 4s race) is what left
   the old template shape on screen for seconds before the
   supabase-sync.js layer arrived. A release bumps VERSION;
   the new worker precaches the complete new shell and only
   then activates, so the next manual open gets the whole new
   set at once — never a seconds-late swap mid-open, and no
   auto-reload (owner rule). Cache miss (first visit, or a
   shell the install could not complete) falls back to the
   network and fills the cache. */
const SHELL_SUBRESOURCES = [
  '/catalog-loader.js',
  '/supabase-sync.js',
  '/supabase-config.js',
  '/manifest.webmanifest'
];
function isShellSubresource(url) {
  return SHELL_SUBRESOURCES.some(p => url.pathname.endsWith(p));
}
async function shellCacheFirst(request, event) {
  const cache = await caches.open(SHELL_CACHE);
  /* v335 root fix (owner 2026-12-24 first open after an
     update: blank page, only «تعديل البطاقة» visible, until
     a manual reload — recurring since v323): the navigation
     is network-first, so the first open after a deploy got
     the NEW page, but this handler answered its versioned
     script tags (?v=<deploy sha>) from the PREVIOUS shell
     cache via ignoreSearch — new HTML running the old
     loader/sync. The old loader's deployed-version probe
     then saw the newer sw.js and blanked the page for good
     (v322 old-version lock), while the sync layer's card
     button (inline display !important) leaked through.
     A versioned URL must never be answered by another
     version's cache entry: exact match first; on a miss
     fetch that exact version from the network (the
     navigation just proved we are online) and store it
     under its exact URL, replacing the unversioned
     precache entry so copies never accumulate. Offline,
     the precached copy is the fallback. No auto-reload. */
  const url = new URL(request.url);
  if (url.searchParams.has('v')) {
    const exact = await cache.match(request);
    if (exact) return exact;
    try {
      const fresh = await fetch(request.url,
        { cache: 'no-cache' });
      if (!fresh || !fresh.ok) {
        throw new Error('shell fetch ' + url.pathname);
      }
      const stored = fresh.clone();
      event.waitUntil(cache.put(request, stored)
        .then(() => cache.delete(url.origin + url.pathname))
        .catch(() => {}));
      return fresh;
    } catch (err) {
      const fallback = await cache.match(request,
        { ignoreSearch: true });
      if (fallback) return fallback;
      throw err;
    }
  }
  /* v304: current shell only — never mix an old cached
     catalog-loader/supabase-sync from a previous shell cache
     with the new page (mixed layers left the rep gate stuck
     on «عم يفتح» with no login panel). */
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;
  return networkFirst(request, event);
}

const IMAGE_REFRESH_AGE_MS = 7 * 24 * 60 * 60 * 1000;
/* v268 owner approved image optimization («عمم»): all 172
   assets/images files were replaced in place at the same URLs
   (weak 42 upscaled/enhanced to max 800, all smart-compressed,
   12.1MB -> 5.3MB). Hash-named files therefore changed once,
   so the old cache-first rule would have served the heavy
   copies forever. Mark refreshed entries in the single fixed
   image cache: a pre-v268 entry is served immediately (offline
   stays stable, first paint never waits), refreshed once in
   the background at the same URL, and replaced in place — no
   second copy accumulates. A failed refresh keeps the old
   image and retries on a later view. */
const IMAGE_SET_VERSION = 'v268';
async function withImageSetVersion(response) {
  try {
    if (!response || !response.ok) return response;
    const headers = new Headers(response.headers);
    headers.set('x-synergy-images', IMAGE_SET_VERSION);
    headers.delete('content-length');
    headers.delete('content-encoding');
    return new Response(await response.clone().arrayBuffer(), {
      status: response.status,
      statusText: response.statusText,
      headers
    });
  } catch (_) {
    return response;
  }
}
async function imageCacheFirst(request, event) {
  const cache = await caches.open(IMAGE_CACHE);
  const cached = await cache.match(request, { ignoreSearch: true });
  const pathname = new URL(request.url).pathname;
  const optimizedAsset = pathname.includes('/assets/images/');
  if (cached) {
    /* Serve from cache, no re-download. Only refresh in the
       background when the stored copy is over a week old, so a
       replaced product photo eventually updates. */
    const storedAt = Date.parse(cached.headers.get('date') || '');
    const hashNamed = /\/assets\/images\/[a-f0-9]{16,}\./i
      .test(pathname);
    const staleOptimized = optimizedAsset &&
      cached.headers.get('x-synergy-images') !== IMAGE_SET_VERSION;
    if (staleOptimized ||
        (!hashNamed && storedAt &&
          Date.now() - storedAt > IMAGE_REFRESH_AGE_MS)) {
      const refresh = fetch(request.url, { cache: 'reload' })
        .then(async response => {
          if (response && (response.ok || response.type === 'opaque')) {
            const stored = optimizedAsset && response.ok
              ? await withImageSetVersion(response)
              : response.clone();
            return cache.put(request, stored).catch(() => {});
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
      const stored = optimizedAsset && response.ok
        ? await withImageSetVersion(response)
        : response.clone();
      cache.put(request, stored).catch(() => {});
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
  if (isUnusedCdnScript(url)) {
    event.respondWith(new Response(
      '/* unused CDN bundle stubbed by sw v67 (no-hang) */',
      { status: 200,
        headers: { 'Content-Type': 'application/javascript' } }));
    return;
  }
  if (isSupabaseApi(url)) return; /* network only, never cached */
  /* v69 rescue page: never intercept fix.html. A phone stuck
     on an old shell must always fetch the rescue page fresh
     from the network; serving any cached shell for it would
     defeat the rescue. v280: same for ?fix= navigations
     (the rescue page's target and any manual repair link):
     ignoreSearch in networkFirst would otherwise eat the
     query and serve the stuck cached shell. */
  if (url.pathname.endsWith('/fix.html') ||
      url.pathname.endsWith('/diag.html') ||
      url.searchParams.has('fix')) return;
  const sameOrigin = url.origin === self.location.origin;
  if (isImageRequest(request, url) || isHdImageB64(url)) {
    event.respondWith(imageCacheFirst(request, event));
    return;
  }
  if (!sameOrigin) return;
  if (isShellSubresource(url)) {
    event.respondWith(shellCacheFirst(request, event));
    return;
  }
  event.respondWith(networkFirst(request, event));
});