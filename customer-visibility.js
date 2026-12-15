// Customer visibility guard for the Synergy catalog.
//
// Products flagged `isHidden` must never be shown to customers: not in
// the catalog grid, search results, or company tabs. The full product
// list stays in memory untouched, because rep mode (after Supabase
// admin login) and admin.html still need to see, unhide, and publish
// hidden products. Deleting them from the loaded data would make a
// later rep auto-publish erase them from the cloud catalog, so this
// guard only swaps in a visible-only list for the duration of each
// customer render and restores the full list immediately after.
(function () {
  'use strict';
  if (window.__synergyCustomerVisibilityGuard) return;
  window.__synergyCustomerVisibilityGuard = true;

  var SESSION_KEYS = [
    'synergy_admin_session',
    'synergy_supabase_admin_session_v1'
  ];

  function sessionExpiryMs(session) {
    if (!session || typeof session !== 'object') return 0;
    if (Number(session.expires_at) > 0) {
      return Number(session.expires_at) * 1000;
    }
    var token = session.access_token;
    if (typeof token !== 'string') return 0;
    var parts = token.split('.');
    if (parts.length !== 3) return 0;
    try {
      var payload = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      while (payload.length % 4) payload += '=';
      var claims = JSON.parse(window.atob(payload));
      return Number(claims.exp) > 0 ? Number(claims.exp) * 1000 : 0;
    } catch (_) {
      return 0;
    }
  }

  function hasValidRepSession() {
    var storages = [];
    try { storages.push(window.localStorage); } catch (_) {}
    try { storages.push(window.sessionStorage); } catch (_) {}
    for (var s = 0; s < storages.length; s++) {
      for (var k = 0; k < SESSION_KEYS.length; k++) {
        try {
          var raw = storages[s].getItem(SESSION_KEYS[k]);
          if (!raw) continue;
          var session = JSON.parse(raw);
          if (!session || !session.access_token) continue;
          var expiry = sessionExpiryMs(session);
          // A remembered rep session may be briefly expired while the
          // sync layer refreshes it; allow a small grace window. The
          // rep still has to pass admin verification before rep mode
          // actually turns on, which is checked in repViewing().
          if (!expiry || expiry > Date.now() - 5 * 60 * 1000) return true;
        } catch (_) {}
      }
    }
    return false;
  }

  // Rep viewing = verified rep mode is active in this page. The sync
  // layer flips the page's `isCustomerMode` off only after Supabase
  // admin verification, so a customer can never reach this state by
  // editing local storage alone.
  function repViewing() {
    try {
      return hasValidRepSession() &&
        typeof isCustomerMode !== 'undefined' &&
        isCustomerMode === false;
    } catch (_) {
      return false;
    }
  }

  function visibleOnly(products) {
    return (Array.isArray(products) ? products : [])
      .filter(function (p) { return p && !p.isHidden; });
  }

  function withVisibleOnly(fn, thisArg, args) {
    if (repViewing()) return fn.apply(thisArg, args);
    try {
      if (typeof isCustomerMode !== 'undefined') isCustomerMode = true;
    } catch (_) {}
    var full = null;
    try {
      if (typeof currentProducts !== 'undefined' &&
          Array.isArray(currentProducts)) {
        full = currentProducts;
        currentProducts = visibleOnly(full);
      }
    } catch (_) {}
    try {
      return fn.apply(thisArg, args);
    } finally {
      if (full) {
        try { currentProducts = full; } catch (_) {}
      }
    }
  }

  function wrap(name) {
    try {
      var original = window[name];
      if (typeof original !== 'function') return false;
      if (original.__customerVisibilityGuard) return true;
      var wrapper = function () {
        return withVisibleOnly(original, this, arguments);
      };
      wrapper.__customerVisibilityGuard = true;
      window[name] = wrapper;
      return true;
    } catch (_) {
      return false;
    }
  }

  // Belt and braces: if a hidden card was rendered before this guard
  // installed (or by a code path that bypasses renderCatalog), remove
  // it from the customer DOM. Rep viewing is never touched.
  function purgeHiddenCards() {
    if (repViewing() || !document.body) return;
    var badges = document.querySelectorAll(
      '.hidden-status-pill, .badge-hidden, .is-hidden-card'
    );
    badges.forEach(function (badge) {
      var card = badge.closest
        ? badge.closest('.product-card') || badge
        : badge;
      if (card && card.parentNode) card.parentNode.removeChild(card);
    });
    var cards = document.querySelectorAll('.product-card');
    cards.forEach(function (card) {
      if (card.textContent &&
          card.textContent.indexOf('🙈 مخفية') !== -1 &&
          card.parentNode) {
        card.parentNode.removeChild(card);
      }
    });
  }

  var purgeQueued = false;
  function queuePurge() {
    if (purgeQueued) return;
    purgeQueued = true;
    window.setTimeout(function () {
      purgeQueued = false;
      purgeHiddenCards();
    }, 50);
  }

  function enforceCustomerView() {
    if (repViewing()) return;
    try {
      if (typeof isCustomerMode !== 'undefined') isCustomerMode = true;
    } catch (_) {}
    try {
      if (typeof buildCompanyTabs === 'function') buildCompanyTabs();
    } catch (_) {}
    try {
      if (typeof renderCatalog === 'function') renderCatalog();
    } catch (_) {}
    queuePurge();
  }

  var tries = 0;
  var installTimer = window.setInterval(function () {
    tries += 1;
    var a = wrap('renderCatalog');
    var b = wrap('buildCompanyTabs');
    if ((a && b) || tries > 120) {
      window.clearInterval(installTimer);
      // Re-render once the catalog data is present so any hidden
      // cards from the first paint disappear for customers.
      var dataTries = 0;
      var dataTimer = window.setInterval(function () {
        dataTries += 1;
        var ready = false;
        try {
          ready = typeof currentProducts !== 'undefined' &&
            Array.isArray(currentProducts) && currentProducts.length > 0;
        } catch (_) {}
        if (ready || dataTries > 60) {
          window.clearInterval(dataTimer);
          if (ready) enforceCustomerView();
        }
      }, 250);
    }
  }, 250);

  try {
    if (window.MutationObserver && document.body) {
      new MutationObserver(queuePurge).observe(document.body, {
        childList: true,
        subtree: true
      });
    } else if (window.MutationObserver) {
      document.addEventListener('DOMContentLoaded', function () {
        new MutationObserver(queuePurge).observe(document.body, {
          childList: true,
          subtree: true
        });
        queuePurge();
      });
    }
  } catch (_) {}

  // Exposed for local logic tests; harmless in production.
  window.__synergyCustomerVisibility = {
    visibleOnly: visibleOnly,
    repViewing: repViewing,
    hasValidRepSession: hasValidRepSession
  };
})();
