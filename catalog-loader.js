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
  var BUILD = 'synergy-sw-v47';
  window.__synergyBuild = BUILD;

  /* Auto-reload protection (owner 2026-12-17, urgent): NEVER
     auto-reload while the customer is ordering — cart has items,
     cart drawer/sheet open, an input has text, or the user
     interacted in the last 90 seconds. The update simply waits
     for the next open. Manual rep update button is unaffected. */
  if (!window.__synergyAutoReloadBlocked) {
    window.__synergyLastInteraction = 0;
    var markInteraction = function () {
      window.__synergyLastInteraction = Date.now();
    };
    ['pointerdown', 'keydown', 'input', 'touchstart'].forEach(
      function (ev) {
        window.addEventListener(ev, markInteraction,
          { passive: true, capture: true });
      });
    window.__synergyAutoReloadBlocked = function () {
      try {
        if (Date.now() - (window.__synergyLastInteraction || 0) <
            90 * 1000) return true;
        if (document.body &&
            document.body.classList.contains(
              'synergy-overlay-open')) return true;
        var drawer = document.getElementById('quickCartDrawer');
        if (drawer) {
          var cs = window.getComputedStyle(drawer);
          var r = drawer.getBoundingClientRect();
          if (cs.display !== 'none' && cs.visibility !== 'hidden' &&
              r.width > 0 && r.right > 0 &&
              r.left < window.innerWidth &&
              (drawer.classList.contains('open') ||
               drawer.classList.contains('active') ||
               cs.transform === 'none' ||
               /matrix\(1, 0, 0, 1, 0/.test(cs.transform || ''))) {
            /* Drawer in DOM but slid off-canvas has r.right<=0 or
               r.left>=innerWidth, handled above. */
            if (drawer.querySelector(
                  '[class*="drawer-item"], .cart-item')) return true;
            if (document.activeElement &&
                drawer.contains(document.activeElement)) return true;
          }
          if (drawer.querySelector(
                '[class*="drawer-item"], .cart-item')) return true;
        }
        var bar = document.getElementById('mainCartFloatingBar');
        if (bar) {
          var nums = (bar.textContent || '').match(
            /\d+(?:[.,]\d+)?/g) || [];
          for (var i = 0; i < nums.length; i++) {
            if (parseFloat(nums[i].replace(',', '.')) > 0) {
              return true;
            }
          }
        }
        var inputs = document.querySelectorAll(
          'input, textarea, [contenteditable="true"]');
        for (var j = 0; j < inputs.length; j++) {
          var tp = (inputs[j].type || '').toLowerCase();
          if (tp === 'hidden' || tp === 'checkbox' ||
              tp === 'radio' || tp === 'button' ||
              tp === 'submit' || tp === 'file') continue;
          if (inputs[j].offsetParent === null &&
              document.activeElement !== inputs[j]) continue;
          var v = inputs[j].value || inputs[j].textContent || '';
          if (String(v).trim()) return true;
        }
        for (var k = 0; k < localStorage.length; k++) {
          var key = localStorage.key(k) || '';
          if (!/cart/i.test(key)) continue;
          var raw = localStorage.getItem(key) || '';
          if (raw && raw !== '[]' && raw !== '{}' &&
              /"(qty|quantity|count)"\s*:\s*[1-9]/.test(raw)) {
            return true;
          }
          try {
            var parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length) return true;
            if (parsed && typeof parsed === 'object' &&
                Object.keys(parsed).length &&
                /[1-9]/.test(raw)) return true;
          } catch (_) {}
        }
      } catch (_) { return true; }
      return false;
    };
  }

  /* Dark by default (owner 2026-12-17): a visitor with no saved
     theme choice opens in dark; a saved light choice is respected
     and never overridden. Runs in <head> (earliest layer we own)
     so the page paints dark from the first frame, no light flash.
     Choice detection: our own key first, then any page key whose
     name mentions theme/dark (the shell's toggle storage). */
  try {
    var themeChoice = null;
    try {
      var own = localStorage.getItem('synergy_theme_choice_v1');
      if (own === 'dark' || own === 'light') themeChoice = own;
      if (!themeChoice) {
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i) || '';
          if (!/theme|dark/i.test(k)) continue;
          var v = String(localStorage.getItem(k) || '').toLowerCase();
          if (v === 'light' || v === 'false' || v === '0') { themeChoice = 'light'; break; }
          if (v === 'dark' || v === 'true' || v === '1') { themeChoice = 'dark'; break; }
        }
      }
    } catch (_) {}
    window.__synergyThemeChoice = themeChoice;
    if (themeChoice !== 'light') {
      document.documentElement.classList.add('synergy-dark-default');
      var ds = document.createElement('style');
      ds.id = 'synergyDarkDefaultStyle';
      ds.textContent = 'html.synergy-dark-default{background:#0b1220}' +
        'html.synergy-dark-default body{background:#0b1220}';
      (document.head || document.documentElement).appendChild(ds);
      var applyDark = function () {
        try {
          if (window.__synergyThemeChoice !== 'light' &&
              document.body &&
              !document.body.classList.contains('dark-theme')) {
            document.body.classList.add('dark-theme');
          }
        } catch (_) {}
      };
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', applyDark);
      } else { applyDark(); }
    }
  } catch (_) {}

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
      /* داريلو hidden by owner 2026-12-17; cloud flag still false,
         normalize to hidden so every device agrees. Nothing is
         force-visible anymore (بيكتول follows its cloud flag). */
      products.forEach(function (p) {
        if (p && String(p.id) === '1795526297792') p.isHidden = true;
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
          if (window.__synergyAutoReloadBlocked &&
              window.__synergyAutoReloadBlocked()) return;
          /* A newer shell is deployed than the code now running:
             update the worker, then reload once cache-busted. */
          var key = 'synergy_force_update_' + deployed;
          try {
            var last = Number(window.sessionStorage.getItem(key) || 0);
            if (Date.now() - last < 5 * 60 * 1000) return;
            window.sessionStorage.setItem(key, String(Date.now()));
          } catch (_) { return; }
          var reload = function () {
            if (window.__synergyAutoReloadBlocked &&
                window.__synergyAutoReloadBlocked()) {
              try { window.sessionStorage.removeItem(key); }
              catch (_) {}
              return;
            }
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

/* --- customer app install prompt (owner 2026-12-16, options 1+3) ---
   A small, dismissible «ثبّت تطبيق سينرجي» card for customers who have
   not installed the PWA yet. Android/Chrome uses the native
   beforeinstallprompt when available; iOS Safari (no such event)
   gets short Share -> Add to Home Screen instructions. Hidden when
   already installed/standalone, for 14 days after dismissal, and on
   rep/admin devices (admin flag or a stored admin session), so rep
   mode is never covered. Sits above the bottom cart/order bar. */
(function () {
  'use strict';
  try {
    var DISMISS_KEY = 'synergy_install_dismissed_until';
    var INSTALLED_KEY = 'synergy_app_installed';
    var deferredPrompt = null;
    var card = null;
    var watchTimer = null;

    function storageGet(key) {
      try { return window.localStorage.getItem(key); } catch (_) { return null; }
    }
    function storageSet(key, value) {
      try { window.localStorage.setItem(key, value); } catch (_) {}
    }
    function isStandalone() {
      try {
        return window.matchMedia('(display-mode: standalone)').matches ||
          window.navigator.standalone === true;
      } catch (_) { return false; }
    }
    function isRepOrAdmin() {
      try {
        var params = new URLSearchParams(window.location.search);
        if (params.get('admin') === '1' ||
            window.location.hash === '#admin') return true;
        if (window.sessionStorage.getItem(
              'synergy_session_unlocked') === 'true') return true;
        /* A stored admin session means this is the owner/rep device,
           even while it is showing the customer view. */
        if (window.localStorage.getItem('synergy_admin_session') ||
            window.sessionStorage.getItem('synergy_admin_session') ||
            window.localStorage.getItem(
              'synergy_supabase_admin_session_v1') ||
            window.sessionStorage.getItem(
              'synergy_supabase_admin_session_v1')) return true;
      } catch (_) {}
      return false;
    }
    function dismissed() {
      var until = Number(storageGet(DISMISS_KEY) || 0);
      return until > Date.now();
    }
    function eligible() {
      return !isStandalone() && !isRepOrAdmin() && !dismissed() &&
        storageGet(INSTALLED_KEY) !== '1' &&
        window.innerWidth <= 1024;
    }
    function isIosSafari() {
      var ua = window.navigator.userAgent || '';
      var ios = /iphone|ipad|ipod/i.test(ua) ||
        (window.navigator.platform === 'MacIntel' &&
         window.navigator.maxTouchPoints > 1);
      return ios && /safari/i.test(ua) && !/crios|fxios|edgios/i.test(ua);
    }
    function removeCard() {
      if (card && card.parentNode) card.parentNode.removeChild(card);
      card = null;
      if (watchTimer) { window.clearInterval(watchTimer); watchTimer = null; }
    }
    function dismiss() {
      storageSet(DISMISS_KEY,
        String(Date.now() + 14 * 24 * 60 * 60 * 1000));
      removeCard();
    }

    window.addEventListener('beforeinstallprompt', function (event) {
      event.preventDefault();
      deferredPrompt = event;
      maybeShow();
    });
    window.addEventListener('appinstalled', function () {
      storageSet(INSTALLED_KEY, '1');
      deferredPrompt = null;
      removeCard();
    });

    function maybeShow() {
      if (card || !document.body || !eligible()) return;
      /* Only invite when installation is actually possible here:
         a native prompt is ready, or iOS Safari manual steps apply. */
      if (!deferredPrompt && !isIosSafari()) return;

      card = document.createElement('div');
      card.id = 'synergyInstallPrompt';
      card.setAttribute('dir', 'rtl');
      card.setAttribute('role', 'region');
      card.setAttribute('aria-label', 'تثبيت تطبيق سينرجي');
      card.style.cssText =
        'position:fixed;inset-inline-start:12px;inset-inline-end:12px;' +
        'bottom:calc(96px + env(safe-area-inset-bottom,0px));' +
        'max-width:380px;margin-inline:auto;z-index:2147483000;' +
        'background:#0f172a;color:#fff;border:1px solid rgba(255,255,255,.18);' +
        'border-radius:16px;padding:12px 14px;box-shadow:0 10px 30px rgba(0,0,0,.35);' +
        'font-family:inherit;text-align:start';
      card.innerHTML =
        '<div style="display:flex;align-items:center;gap:10px">' +
          '<img src="./icons/icon-192.png" alt="" width="40" height="40" ' +
            'style="border-radius:10px;flex:0 0 auto">' +
          '<div style="flex:1;min-width:0">' +
             '<strong style="display:block;font-size:15px">تطبيق سينرجي (اختياري)</strong>' +
            '<span style="display:block;font-size:12.5px;opacity:.85">' +
              'إذا حابب، ثبّته ليفتح بسرعة من شاشتك الرئيسية. وبتقدر تتصفح وتطلب من المتصفح عادي بدون تثبيت.</span>' +
          '</div>' +
          '<button type="button" data-install-close aria-label="إغلاق" ' +
            'style="background:rgba(255,255,255,.10);border:0;color:#fff;font-size:20px;' +
            'line-height:1;width:40px;height:40px;min-width:40px;border-radius:12px;cursor:pointer">×</button>' +
        '</div>' +
        '<button type="button" data-install-action ' +
          'style="width:100%;margin-top:10px;background:#f97316;color:#fff;border:0;' +
          'border-radius:12px;padding:11px 14px;font-size:15px;font-weight:800;cursor:pointer">' +
          'ثبّت التطبيق</button>' +
        '<button type="button" data-install-later ' +
          'style="width:100%;margin-top:8px;background:transparent;color:#fff;' +
          'border:1px solid rgba(255,255,255,.25);border-radius:12px;' +
          'padding:10px 14px;font-size:14px;font-weight:700;cursor:pointer">' +
          'لاحقًا، كمّل من المتصفح</button>' +
        '<div data-install-help hidden ' +
          'style="margin-top:10px;font-size:13px;line-height:1.7;opacity:.95">' +
          'على الآيفون: اضغط زر المشاركة ⤴، ثم اختر ' +
          '«إضافة إلى الشاشة الرئيسية»، ثم «إضافة».</div>';

      card.querySelector('[data-install-close]')
        .addEventListener('click', dismiss);
      card.querySelector('[data-install-later]')
        .addEventListener('click', dismiss);
      card.querySelector('[data-install-action]')
        .addEventListener('click', function () {
          if (deferredPrompt) {
            var promptEvent = deferredPrompt;
            deferredPrompt = null;
            promptEvent.prompt();
            if (promptEvent.userChoice &&
                typeof promptEvent.userChoice.then === 'function') {
              promptEvent.userChoice.then(function (choice) {
                if (choice && choice.outcome === 'accepted') {
                  storageSet(INSTALLED_KEY, '1');
                  removeCard();
                } else {
                  dismiss();
                }
              }).catch(function () { dismiss(); });
            }
          } else {
            var help = card.querySelector('[data-install-help]');
            if (help) help.hidden = false;
          }
        });

      document.body.appendChild(card);
      /* If rep mode turns on while the card is up, take it away. */
      watchTimer = window.setInterval(function () {
        if (!eligible()) { removeCard(); return; }
        /* Never cover the cart/order sheet or any open overlay. */
        var overlayOpen = document.body.classList
          .contains('synergy-overlay-open');
        if (card) card.style.display = overlayOpen ? 'none' : '';
      }, 500);
    }

    function start() {
      window.setTimeout(maybeShow, 2500);
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', start);
    } else {
      start();
    }
  } catch (_) {}
})();
