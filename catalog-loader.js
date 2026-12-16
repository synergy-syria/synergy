// Early cloud-catalog loader.
//
// Injected into <head> by the Pages workflow so the Supabase request starts
// while the (large) catalog page is still downloading/parsing, instead of
// only after supabase-sync.js runs at the end of <body>.
//
// Behaviour:
// - A cached copy of the last cloud catalog is kept in localStorage.
// - On repeat visits we wait at most 900ms for a fresh copy; if the network
//   is slower than that, the page renders from cache immediately and the
//   fresh copy is stored for the next visit. No 5-second loading screen and
//   no mid-session catalog swap.
// - On a first visit (no cache) we wait up to 4s for the cloud copy, then
//   fall back to the catalog embedded in the page.
// - Build check (2026-12-16, stale tablet PWA): fetch sw.js with no-store;
//   if the deployed worker version differs from this loader's build, ask
//   the registration to update and reload ONCE with a cache-busting query
//   so an installed app stuck on an old shell swaps to the new one.
//   Guarded by sessionStorage + a timestamp: it can never loop, and it
//   never runs offline or in rep/admin editing.
(function () {
  'use strict';
  if (window.__synergyCloudCatalogPromise) return;

  /* MUST match VERSION in sw.js, bump both together. A stale BUILD
     here makes every new session reload once (owner 2026-12-16:
     «عم يطول الموقع ليفتح» — BUILD was v13 vs deployed v33). */
  var BUILD = 'synergy-sw-v37';
  window.__synergyBuild = BUILD;

  /* Site name (owner 2026-12-16: «غير اسم الموقع… سينرجي»):
     display name is now «سينرجي» only. The page shell lives in a
     zip, so rename the visible title/header here on every load. */
  try {
    document.title = 'سينرجي - كتالوج سينرجي';
    var rename = function () {
      document.querySelectorAll('.brand-title').forEach(function (el) {
        el.childNodes.forEach(function (node) {
          if (node.nodeType === 3 &&
              node.textContent.indexOf('سينرجي للتوزيع') !== -1) {
            node.textContent =
              node.textContent.replace('سينرجي للتوزيع', 'سينرجي');
          }
        });
      });
      document.querySelectorAll(
        '#customerWelcomeStrip strong').forEach(function (el) {
        if (el.textContent.trim() === 'سينرجي للتوزيع') {
          el.textContent = 'سينرجي';
        }
      });
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', rename);
    } else {
      rename();
    }
    window.setTimeout(rename, 1500);
  } catch (_) {}

  var SB_URL = 'https://bxnthcgjqmfsbclgnohc.supabase.co';
  var SB_KEY = 'sb_publishable_Uz4sLkMCZQACedWAHDoTmg_rSTxwt1e';
  var CACHE_KEY = 'synergy_cloud_catalog_cache_v1';

  function readCache() {
    try {
      var raw = window.localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      var products = parsed && parsed.products;
      return Array.isArray(products) && products.length ? products : null;
    } catch (_) {
      return null;
    }
  }

  function writeCache(products) {
    try {
      window.localStorage.setItem(
        CACHE_KEY,
        JSON.stringify({ savedAt: Date.now(), products: products })
      );
    } catch (_) {
      // Quota or private-mode failure: retry without embedded data: images,
      // which are by far the largest part of the payload.
      try {
        var slim = products.map(function (p) {
          if (p && typeof p.image === 'string' && p.image.indexOf('data:') === 0) {
            var copy = {};
            for (var k in p) copy[k] = p[k];
            copy.image = '';
            return copy;
          }
          return p;
        });
        window.localStorage.setItem(
          CACHE_KEY,
          JSON.stringify({ savedAt: Date.now(), products: slim })
        );
      } catch (__) {}
    }
  }

  var cached = readCache();

  var fresh = fetch(SB_URL + '/rest/v1/catalog_state?select=payload&id=eq.main', {
    method: 'GET',
    headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY },
    cache: 'no-store'
  })
    .then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    })
    .then(function (rows) {
      var products = rows && rows[0] && rows[0].payload && rows[0].payload.products;
      if (!Array.isArray(products) || !products.length) return null;
      /* Owner returned these from hiding (بيكتول ليمون/نعنع +
         داريلو) but cloud still flags isHidden, so devices counted
         hidden differently (phone 9 vs tablet 11, 2026-12-16).
         Normalize in the data itself so every device agrees; a
         later rep publish writes them unhidden to the cloud. */
      products.forEach(function (p) {
        if (p && (String(p.id) === '114_2' ||
            String(p.id) === '114_3' ||
            String(p.id) === '1795526297792')) p.isHidden = false;
      });
      writeCache(products);
      return products;
    })
    .catch(function (error) {
      if (window.console) console.warn('Supabase catalog startup fallback:', error.message);
      return null;
    });

  function after(ms, value) {
    return new Promise(function (resolve) {
      setTimeout(function () { resolve(value); }, ms);
    });
  }

  window.__synergyCloudCatalogFreshPromise = fresh;
  window.__synergyCloudCatalogPromise = cached
    ? Promise.race([
        fresh.then(function (products) { return products || cached; }),
        after(450, cached)
      ])
    : Promise.race([fresh, after(4000, null)]);

  /* --- stale-shell escape hatch --- */
  try {
    if (navigator.onLine && /^https?:$/.test(window.location.protocol)) {
      fetch('./sw.js', { cache: 'no-store' })
        .then(function (r) { return r && r.ok ? r.text() : ''; })
        .then(function (text) {
          var m = /synergy-sw-v\d+/.exec(text || '');
          if (!m || m[0] === BUILD) return;
          var deployed = m[0];
          /* A newer shell is deployed than the code now running:
             update the worker, then reload once cache-busted. */
          var key = 'synergy_force_update_' + deployed;
          try {
            var last = Number(window.sessionStorage.getItem(key) || 0);
            if (Date.now() - last < 5 * 60 * 1000) return;
            window.sessionStorage.setItem(key, String(Date.now()));
          } catch (_) { return; }
          var reload = function () {
            try {
              var url = new URL(window.location.href);
              url.searchParams.set('u', deployed);
              window.location.replace(url.toString());
            } catch (_) { window.location.reload(); }
          };
          if ('serviceWorker' in navigator) {
            navigator.serviceWorker.getRegistration()
              .then(function (reg) {
                return reg ? reg.update().catch(function () {}) : null;
              })
              .catch(function () {})
              .then(function () { window.setTimeout(reload, 800); });
          } else {
            reload();
          }
        })
        .catch(function () {});
    }
  } catch (_) {}
})();
