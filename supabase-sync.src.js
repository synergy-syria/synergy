(function () {
  'use strict';
  const SB_URL = 'https://bxnthcgjqmfsbclgnohc.supabase.co';
  const SB_KEY = 'sb_publishable_Uz4sLkMCZQACedWAHDoTmg_rSTxwt1e';
  const SESSION_KEY = 'synergy_supabase_admin_session_v1';
  const BUCKET = 'synergy-catalog';
  /* v325 owner 2026-12-23: dollar is 14600 exactly.
     v293 owner 2026-12-22: dollar was 15000.
     v275 owner 2026-12-21 12:41: dollar was 15500.
     v238 owner 2026-12-20 20:08: dollar was 14800. v246 root fix:
     every catalog publish used to stamp whatever stale rate the
     publishing rep device happened to hold (15900 template
     default, then 15000) as rateVersion 4, so a routine catalog
     auto-publish overwrote the owner's 14800 for everyone and
     customers flipped live 15900 -> 15000 (seen 2026-12-21
     03:09). Version 5 retires all of that: a publish now carries
     only a deliberate «تعديل الدولار» edit (manual v9) or the
     owner's rate, and rateVersion<8 payloads are ignored so the
     previous 15000 cannot overwrite 14600. */
  const RATE_DEFAULT = 14600;
  const RATE_VERSION = 8;
  window.__synergyRateDefault = RATE_DEFAULT;
  window.__synergyRateVersion = RATE_VERSION;
  /* v239: the rate in the bar is plain display text (a span),
     never an input. This is the single read/write path for that
     text; the rep-only editor is the only place a rate is typed.
     The span keeps the legacy id only so template promo code that
     reads #exchangeRateInput.value keeps seeing the same number
     through the span's value accessor — there is no field, no
     spinbutton and no cover layer in the DOM. */
  window.__synergyRateValue = function () {
    var el = document.getElementById('exchangeRateInput');
    var raw = el ? (el.tagName === 'INPUT' ? el.value : el.textContent) : '';
    var v = Number(String(raw || '').replace(/[^\d.]/g, ''));
    if (isFinite(v) && v > 0) return v;
    try { v = Number(localStorage.getItem('synergy_exchange_rate_val')); }
    catch (_) { v = 0; }
    return (isFinite(v) && v > 0) ? v : RATE_DEFAULT;
  };
  window.__synergySetRateDisplay = function (value) {
    var v = Number(value);
    if (!isFinite(v) || v <= 0) return;
    var el = document.getElementById('exchangeRateInput');
    if (el) {
      if (el.tagName === 'INPUT') el.value = String(v);
      else if (el.textContent !== String(v)) el.textContent = String(v);
    }
    try { exchangeRate = v; } catch (_) {}
  };
  /* The only rate a catalog publish may carry: a deliberate rep
     edit from the «تعديل الدولار» button, else the owner's
     14600. Never the device's current global, which can be a
     stale template/stored value (15900/15000) the rep never
     chose — stamping that as authoritative was the root bug. */
  window.__synergyPublishRate = function () {
    try {
      var m = Number(localStorage.getItem('synergy_rate_manual_v9'));
      if (isFinite(m) && m > 0) return m;
    } catch (_) {}
    return RATE_DEFAULT;
  };
  /* v410 owner «لسعتو جنب سعر بالبطاقة»: ONE formatter for
     every SYP value surface — the «ل.س» abbreviation sits
     UNDER the number on its own line, never beside it.
     Card, image balloon, lightbox, selected-qty line, cart
     bar, drawer, name modal, log and dashboard all pass
     through here; no second formatter survives. Outer
     parentheses around a lone value are dropped so the
     abbreviation line stays clean. Idempotent. */
  window.__synergySypUnder410 = function (sypText) {
    var t = String(sypText || '').replace(/\s+/g, ' ').trim();
    t = t.replace(/^\((.*)\)$/, '$1').trim();
    return t.replace(/\s*ل\.س$/, '\nل.س');
  };
  let session = null;
  /* Remembered-device session (localStorage) wins over the
     tab-scoped one. Trusted devices only: anyone holding the
     unlocked device can open rep mode until logout. */
  try {
    session = JSON.parse(
      localStorage.getItem(SESSION_KEY) ||
      sessionStorage.getItem(SESSION_KEY) || 'null');
  } catch (_) {}
  /* v307: remembered rep session survives the secret-link
     gate and restores below; plain link remains stopped in
     the loader regardless of any stored session. */

  /* v302: owner 2026-12-22 «خلي المزامنة أوتوماتيك بلا
     لوحة/زر يبين» — sync dock/panel/button deleted at the
     root. Catalog sync stays automatic: cloud fetch on load
     and rep-edit auto-publish below; no visible sync UI. */
  const style = document.createElement('style');
  style.textContent = ':root{--synergy-safe-bottom:env(safe-area-inset-bottom,0px);--synergy-safe-left:env(safe-area-inset-left,0px);--synergy-safe-right:env(safe-area-inset-right,0px)}';
  document.head.appendChild(style);

  /* Silent sink: sync progress has no panel to report into;
     rep auto-publish reports through repStatus/toast. */
  const status = () => {};
  const headers = token => ({ apikey: SB_KEY, Authorization: 'Bearer ' + (token || SB_KEY), 'Content-Type': 'application/json' });
  async function request(path, options = {}) {
    const response = await fetch(SB_URL + path, { ...options, headers: { ...headers(session && session.access_token), ...(options.headers || {}) } });
    const raw = await response.text();
    let data = null; try { data = raw ? JSON.parse(raw) : null; } catch (_) {}
    if (!response.ok) throw new Error((data && (data.message || data.msg || data.error)) || raw || ('HTTP ' + response.status));
    return data;
  }
  async function uploadImage(data, path) {
    if (typeof data !== 'string' || !/^data:image\/[a-z0-9.+-]+;base64,/i.test(data)) return data;
    const match = data.match(/^data:(image\/[a-z0-9.+-]+);base64,([\s\S]+)$/i);
    if (!match) return data;
    const mime = match[1].toLowerCase();
    const subtype = mime.split('/')[1];
    const ext = subtype === 'jpeg' ? 'jpg' : subtype;
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const objectPath = path + '.' + ext;
    const response = await fetch(SB_URL + '/storage/v1/object/' + BUCKET + '/' + objectPath, {
      method: 'POST',
      headers: { apikey: SB_KEY, Authorization: 'Bearer ' + session.access_token, 'Content-Type': mime, 'x-upsert': 'true' },
      body: bytes
    });
    if (!response.ok) throw new Error('تعذر رفع الصورة ' + objectPath + ': ' + await response.text());
    return SB_URL + '/storage/v1/object/public/' + BUCKET + '/' + objectPath;
  }

  async function externalizeImages(products) {
    const jobs = [];
    products.forEach((product, index) => {
      const id = String(product.id == null ? index : product.id).replace(/[^a-zA-Z0-9_-]/g, '_');
      if (typeof product.image === 'string' && product.image.startsWith('data:image/')) {
        jobs.push(async () => { product.image = await uploadImage(product.image, 'products/' + id + '/main'); });
      }
      if (product.flavorImages && typeof product.flavorImages === 'object') {
        Object.keys(product.flavorImages).forEach(flavor => {
          if (typeof product.flavorImages[flavor] === 'string' && product.flavorImages[flavor].startsWith('data:image/')) {
            const slug = String(flavor).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 70) || 'flavor';
            jobs.push(async () => { product.flavorImages[flavor] = await uploadImage(product.flavorImages[flavor], 'products/' + id + '/flavors/' + slug); });
          }
        });
      }
    });
    let cursor = 0, completed = 0;
    async function worker() {
      while (cursor < jobs.length) {
        const job = jobs[cursor++];
        await job();
        completed++;
        if (completed % 5 === 0 || completed === jobs.length) status('رفع الصور: ' + completed + ' من ' + jobs.length);
      }
    }
    await Promise.all(Array.from({ length: Math.min(3, jobs.length) }, worker));
    return jobs.length;
  }

  /* Publish the page's current catalog to catalog_state in the exact
     shape admin.html uses. Called by rep-edit auto-publish; the page's own saveProductsList() is local-only
     (localStorage/IndexedDB) and never reaches the cloud. */
  async function publishCatalogFromPage(report, options) {
    const say = typeof report === 'function' ? report : status;
    if (!session || !session.access_token) {
      say('سجّل دخول الإدارة أولاً.');
      return false;
    }
    if (typeof currentProducts === 'undefined' ||
        !Array.isArray(currentProducts) || !currentProducts.length) {
      say('بيانات الكتالوج غير جاهزة.');
      return false;
    }
    /* Auto-publish (rep edits) skips the confirm — that is the point;
       the manual buttons keep it. */
    if (!(options && options.skipConfirm) &&
        !confirm('سيتم نشر بيانات المواد الحالية (' +
        currentProducts.length + ' مادة) لكل زوار الكتالوج ورفع ' +
        'الصور الجديدة إلى التخزين السحابي. هل تريد المتابعة؟')) {
      return false;
    }
    say('جارٍ تجهيز المواد...');
    try {
      const products = currentProducts.map(product => {
        const copy = JSON.parse(JSON.stringify(product));
        copy.orderedQty = 0;
        copy.flavorQuantities = {};
        /* v322 root fix (owner 2026-12-23 «مابدي يلي عندو
           نسخة قديمة يفتح عندو»): seal the cloud catalog.
           Every product ships blank+hidden with its real
           display fields in realV322; only v322+ normalization
           (catalog-loader.js) unseals them. Any older cached
           version that comes online and syncs therefore gets
           an empty catalog and its device cache is overwritten
           empty — it can no longer open the shop. Prices/names
           themselves are unchanged, just sealed. */
        if (copy.realV322 && typeof copy.realV322 === 'object') {
          Object.assign(copy, copy.realV322);
          delete copy.realV322;
        }
        copy.realV322 = {
          name: copy.name, brand: copy.brand,
          category: copy.category, code: copy.code,
          pack: copy.pack, unitPriceUSD: copy.unitPriceUSD,
          customBoxPriceUSD: copy.customBoxPriceUSD,
          image: copy.image, flavors: copy.flavors,
          flavorImages: copy.flavorImages,
          isHidden: !!copy.isHidden
        };
        copy.name = ''; copy.brand = ''; copy.category = '';
        copy.code = ''; copy.pack = '';
        copy.unitPriceUSD = 0; copy.customBoxPriceUSD = 0;
        copy.image = ''; copy.flavors = [];
        copy.flavorImages = {}; copy.isHidden = true;
        return copy;
      });
      try { window.__synergyMigrateBalloonImages && window.__synergyMigrateBalloonImages(products); } catch (_) {}
      const imageCount = await externalizeImages(products);
      const payload = {
        products,
        minBuild: 322,
        exchangeRate: window.__synergyPublishRate(),
        rateVersion: RATE_VERSION,
        version: 2,
        source: 'synergy-catalog',
        savedAt: new Date().toISOString()
      };
      await request('/rest/v1/catalog_state?on_conflict=id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({
          id: 'main',
          payload,
          updated_at: new Date().toISOString(),
          updated_by: session.user.id
        })
      });
      say('تم النشر ✅ ' + products.length + ' مادة، ومعالجة ' +
        imageCount + ' صورة. النسخة أصبحت متاحة للزوار.');
      return true;
    } catch (error) {
      say('فشل النشر: ' + error.message);
      return false;
    }
  }
  // catalog-loader.js (injected into <head> by the Pages workflow) normally
  // starts this request early. When it did not run, do the same work here:
  // render from the cached cloud catalog after at most 900ms instead of
  // blocking first paint on a slow network, and store the fresh copy for
  // the next visit. First visit (no cache) waits up to 4s, then falls back
  // to the catalog embedded in the page.
  /* بيكتول: catalog data is the single source for price/pack;
     no load-time override (removed v206: the old pin reverted
     owner edits on every refresh). */
  if (!window.__synergyCloudCatalogPromise) {
    const CACHE_KEY = 'synergy_cloud_catalog_cache_v1';
    let cached = null;
    try {
      const parsed = JSON.parse(window.localStorage.getItem(CACHE_KEY) || 'null');
      if (parsed && Array.isArray(parsed.products) && parsed.products.length) {
        cached = parsed.products;
        try { window.__synergyMigrateBalloonImages && window.__synergyMigrateBalloonImages(cached); } catch (_) {}
      }
    } catch (_) {}
    const writeCache = products => {
      try {
        window.localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), products }));
      } catch (_) {
        try {
          const slim = products.map(p => (
            p && typeof p.image === 'string' && p.image.startsWith('data:')
              ? { ...p, image: '' } : p
          ));
          window.localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), products: slim }));
        } catch (__) {}
      }
    };
    let freshController = null;
    try {
      if (window.AbortController) {
        freshController = new AbortController();
        window.setTimeout(() => {
          try { freshController.abort(); } catch (_) {}
        }, 8000);
      }
    } catch (_) { freshController = null; }
    /* v333: catalog via get_catalog() only (rep session or
       server-minted share token); plain anon read closes next. */
    const fresh = fetch(SB_URL + '/rest/v1/rpc/get_catalog', {
      method: 'POST',
      headers: { apikey: SB_KEY,
        Authorization: 'Bearer ' + (window.__synergyCatalogAuth
          ? window.__synergyCatalogAuth() : SB_KEY),
        'Content-Type': 'application/json' },
      body: JSON.stringify({
        p_token: window.__synergyShareToken || null }),
      cache: 'no-cache',
      signal: freshController ? freshController.signal : undefined
    }).then(async response => {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const rows = await response.json();
      const products = rows && rows[0] && rows[0].payload && rows[0].payload.products;
      window.__synergyCatalogMinBuild = Number(
        (rows && rows[0] && rows[0].payload &&
         rows[0].payload.minBuild) || 0);
      if (!Array.isArray(products) || !products.length) return null;
      try { window.__synergyNormalizeVisibility && window.__synergyNormalizeVisibility(products); } catch (_) {}
      try { window.__synergyApplyPublishedRate && window.__synergyApplyPublishedRate(rows[0].payload.exchangeRate, rows[0].payload.rateVersion); } catch (_) {}
      try { window.__synergyMigrateBalloonImages && window.__synergyMigrateBalloonImages(products); } catch (_) {}
      writeCache(products);
      return products;
    }).catch(error => {
      console.warn('Supabase catalog startup fallback:', error.message);
      return null;
    });
    const after = (ms, value) => new Promise(resolve => setTimeout(() => resolve(value), ms));
    window.__synergyCloudCatalogFreshPromise = fresh;
    window.__synergyCloudCatalogPromise = cached
      ? Promise.race([fresh.then(products => products || cached), after(450, cached)])
      : Promise.race([fresh, after(3000, null)]);
  }


  /* ================= storefront order capture =================
     When a customer presses send/order on the storefront, also save the
     order into the owner's history (Supabase `orders` table, anon
     INSERT-only policy) while WhatsApp opens exactly as before.
     Fire-and-forget with keepalive so ordering is never blocked; on
     failure the order queues in localStorage and retries on the next
     visit / when back online. Double-clicks are deduped by content
     hash within a short window, and by primary key on retry. */
  const ORDER_QUEUE_KEY = 'synergy_storefront_order_queue_v1';
  /* Second copy: private Google Sheet via Apps Script (append-only,
     dedupes by id). Fire-and-forget, own retry queue, never blocks
     WhatsApp or the Supabase record. */
  const SHEET_ENDPOINT = 'https://script.google.com/macros/s/AKfycbwBfkUPLRfjQRaqbjFO8YZTXp2fDYu-H2e4SHyiaUMv-wvQMaANVd3IJ_MObf0tT_fjVg/exec';
  const SHEET_QUEUE_KEY = 'synergy_sheet_order_queue_v1';
  let lastCapturedOrder = { hash: '', at: 0 };
  function readSheetQueue() {
    try {
      const q = JSON.parse(window.localStorage.getItem(SHEET_QUEUE_KEY) || '[]');
      return Array.isArray(q) ? q : [];
    } catch (_) { return []; }
  }
  function writeSheetQueue(queue) {
    /* v334: never slice(-50) — that silently dropped the oldest
       unsent orders. The queue only shrinks on confirmed delivery
       (below), so its size is bounded by real failures. */
    try {
      window.localStorage.setItem(SHEET_QUEUE_KEY, JSON.stringify(queue));
      return true;
    } catch (_) { return false; }
  }
  function sheetPayload(row) {
    return {
      id: row.id,
      customer: row.customer_name || '',
      items: (row.lines || []).map(l => ({ name: l.name, qty: l.qty })),
      totalUsd: row.total_usd,
      totalSyp: row.total_syp,
      time: row.created_at
    };
  }
  function postSheetOrder(payload) {
    /* text/plain + no-cors avoids CORS preflight; opaque response,
       endpoint dedupes by id so retries are safe. */
    return fetch(SHEET_ENDPOINT, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      keepalive: true
    }).then(() => true);
  }
  /* v334: a no-cors response is opaque — it proves the request
     left, not that the Sheet saved it. So an entry is NOT deleted
     on the first opaque success (that was a false success). It is
     marked, then re-sent once on a later flush (>=60s on; the
     endpoint dedupes by id) and only then removed. Two separate
     deliveries minutes apart make silent loss practically
     impossible, and the daily Sheet-vs-Supabase reconciliation
     catches anything still missing. */
  function markSheetOpaque(id) {
    const q = readSheetQueue();
    const entry = q.find(p => p.id === id);
    if (!entry) return;
    entry._opaqueTries = (Number(entry._opaqueTries) || 0) + 1;
    entry._opaqueAt = Date.now();
    writeSheetQueue(q);
  }
  let sheetFlushInFlight = false;
  async function flushSheetQueue() {
    if (sheetFlushInFlight || !navigator.onLine) return;
    const queue = readSheetQueue();
    if (!queue.length) return;
    sheetFlushInFlight = true;
    try {
      const remaining = [];
      for (const payload of queue) {
        const tries = Number(payload._opaqueTries) || 0;
        const age = Date.now() - (Number(payload._opaqueAt) || 0);
        try {
          await postSheetOrder(payload);
          if (tries >= 1 && age >= 60000) {
            /* second independent delivery: confirmed enough */
          } else {
            payload._opaqueTries = tries + 1;
            payload._opaqueAt = Date.now();
            remaining.push(payload);
            window.setTimeout(flushSheetQueue, 65000);
          }
        } catch (_) { remaining.push(payload); }
      }
      const known = new Set(queue.map(p => p.id));
      const arrived = readSheetQueue().filter(p => !known.has(p.id));
      writeSheetQueue(remaining.concat(arrived));
    } finally { sheetFlushInFlight = false; }
  }
  function captureSheetPayload(payload) {
    try {
      if (!payload || !payload.id || !payload.customer ||
          !Array.isArray(payload.items) || !payload.items.length) return;
      const queue = readSheetQueue();
      if (!queue.some(q => q.id === payload.id)) {
        queue.push(payload);
        writeSheetQueue(queue);
      }
      postSheetOrder(payload).then(() => {
        /* opaque success only: mark, keep queued, confirm later */
        markSheetOpaque(payload.id);
        window.setTimeout(flushSheetQueue, 65000);
      }).catch(() => { /* stays queued for online/pageshow flush */ });
    } catch (_) { /* never break ordering */ }
  }
  function captureSheetOrder(row) {
    captureSheetPayload(sheetPayload(row));
  }
  /* Completed rep sale («تم الطلب») -> same second-copy Sheet, so
     daily sales/invoice count are readable there. Same order id
     as any storefront copy, so the Sheet dedupes and a sale is
     never counted twice. Time is the completion moment (the
     order's completedAt is an Arabic locale string). */
  function captureCompletedSheetOrder(order) {
    try {
      if (!order || order.id == null) return;
      const items = (Array.isArray(order.items) ? order.items : [])
        .filter(i => i && (Number(i.orderedQty) || Number(i.qty)) > 0)
        .slice(0, 200)
        .map(i => ({
          name: String(i.name || '').slice(0, 200),
          qty: Number(i.orderedQty) || Number(i.qty) || 0
        }));
      if (!items.length) return;
      const sum = key => (Array.isArray(order.items) ? order.items : [])
        .reduce((total, i) => total + (Number(i && i[key]) || 0), 0);
      const totalUsd = Number(order.totalUSD) || sum('lineUSD');
      let totalSyp = Number(order.totalSYP) || sum('lineSYP');
      if (!totalSyp && totalUsd) {
        totalSyp = totalUsd * (Number(order.exchangeRate) || RATE_DEFAULT);
      }
      const customer = String(order.name || '')
        .replace(/^[🌐📴]\s*/, '').trim().slice(0, 120) || 'زبون';
      captureSheetPayload({
        id: String(order.id),
        customer,
        items,
        totalUsd: Math.round(totalUsd * 100) / 100,
        totalSyp: Math.round(totalSyp),
        time: new Date().toISOString()
      });
    } catch (_) { /* never break completion */ }
  }

  function readOrderQueue() {
    try {
      const q = JSON.parse(window.localStorage.getItem(ORDER_QUEUE_KEY) || '[]');
      return Array.isArray(q) ? q : [];
    } catch (_) { return []; }
  }
  function writeOrderQueue(queue) {
    /* v334: no slice(-50) silent drop of unsent orders. */
    try {
      window.localStorage.setItem(ORDER_QUEUE_KEY, JSON.stringify(queue));
      return true;
    } catch (_) { return false; }
  }
  function postStorefrontOrder(row) {
    return fetch(SB_URL + '/rest/v1/orders', {
      method: 'POST',
      headers: {
        apikey: SB_KEY,
        Authorization: 'Bearer ' + SB_KEY,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify(row),
      keepalive: true
    }).then(response => {
      /* 409 = same id already saved (retry after an ambiguous failure). */
      if (!response.ok && response.status !== 409) {
        throw new Error('HTTP ' + response.status);
      }
      return true;
    });
  }
  let orderFlushInFlight = false;
  async function flushOrderQueue() {
    if (orderFlushInFlight || !navigator.onLine) return;
    const queue = readOrderQueue();
    if (!queue.length) return;
    orderFlushInFlight = true;
    try {
      const remaining = [];
      for (const row of queue) {
        /* The anon INSERT policy only accepts created_at within
           ±1 day, so an order queued longer than that (offline
           customer, killed tab) would be rejected forever. Bump
           stale timestamps to now on retry — the order still
           reaches the record, just stamped at delivery time. */
        const age = Date.now() - Date.parse(row.created_at || '');
        if (!(age >= 0) || age > 12 * 60 * 60 * 1000) {
          row.created_at = new Date().toISOString();
          row.updated_at = row.created_at;
        }
        try { await postStorefrontOrder(row); }
        catch (_) { remaining.push(row); }
      }
      /* Keep anything captured while this flush was running. */
      const known = new Set(queue.map(row => row.id));
      const arrived = readOrderQueue()
        .filter(row => !known.has(row.id));
      writeOrderQueue(remaining.concat(arrived));
    } finally {
      orderFlushInFlight = false;
    }
  }
  function fieldValue(ids, globalValue) {
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el && String(el.value || '').trim()) return String(el.value).trim();
    }
    return String(globalValue || '').trim();
  }
  function buildStorefrontOrder(explicitName, requireName) {
    try {
      if (typeof currentProducts === 'undefined' || !Array.isArray(currentProducts)) return null;
      const items = currentProducts.filter(p => p && Number(p.orderedQty) > 0 && !p.isHidden);
      if (!items.length) return null;
      const rateValue = (typeof exchangeRate !== 'undefined' && Number(exchangeRate) > 0)
        ? Number(exchangeRate) : RATE_DEFAULT;
      let totalUSD = 0, totalSYP = 0;
      const lines = items.map(p => {
        let lineUSD = Number(p.orderedQty) * (Number(p.unitPriceUSD) || 0);
        let lineSYP = lineUSD * rateValue;
        let boxQty = 1;
        try {
          if (typeof getProductOrderTotals === 'function') {
            const totals = getProductOrderTotals(p);
            lineUSD = totals.lineUSD; lineSYP = totals.lineSYP;
          }
        } catch (_) {}
        try {
          if (typeof getBoxInfo === 'function') boxQty = getBoxInfo(p).qty || 1;
        } catch (_) {}
        totalUSD += lineUSD; totalSYP += lineSYP;
        const line = {
          id: String(p.id),
          name: String(p.name || '').slice(0, 200),
          brand: String(p.brand || p.category || '').slice(0, 100),
          qty: Number(p.orderedQty),
          unitPriceUSD: Number(p.unitPriceUSD) || 0,
          boxQty,
          lineUSD
        };
        if (p.flavorQuantities && Object.keys(p.flavorQuantities).length) {
          line.flavorQuantities = p.flavorQuantities;
        }
        return line;
      });
      const name = String(explicitName || '').trim().slice(0, 120) ||
        fieldValue(['invCustomerNameInput'],
          typeof currentOrderName !== 'undefined' ? currentOrderName : '');
      /* v243 owner 2026-12-21: a customer order is only saved
         under a name he was asked for («منشان بس تنحفظ تكون
         باسم»). No name, no record — the old click-time capture
         saved «زبون الموقع» even when sending was then blocked
         for a missing name. Rep capture keeps its old behaviour. */
      if (requireName && !name) return null;
      const phone = fieldValue(['invCustomerPhoneInput'],
        typeof activeInvoiceCustomerPhone !== 'undefined' ? activeInvoiceCustomerPhone : '');
      /* v359 #15: optional customer note from «شو اسمك؟»
         rides the existing notes field (Supabase + Sheet),
         so it is saved with the order; empty = as before. */
      const notes = (typeof window !== 'undefined' &&
          typeof window.__synergyPendingOrderNote359 === 'string' &&
          window.__synergyPendingOrderNote359.trim())
        ? window.__synergyPendingOrderNote359.trim()
        : fieldValue(['invNotesInput'],
          typeof activeInvoiceCustomNotes !== 'undefined' ? activeInvoiceCustomNotes : '');
      const now = new Date();
      return {
        id: 'web-' + now.getTime() + '-' + Math.floor(Math.random() * 1e6),
        created_at: now.toISOString(),
        customer_name: name ? name.slice(0, 120) : null,
        customer_phone: phone ? phone.slice(0, 40) : null,
        notes: notes ? notes.slice(0, 500) : null,
        lines,
        total_usd: Math.round(totalUSD * 100) / 100,
        total_syp: Math.round(totalSYP),
        exchange_rate: rateValue,
        source: 'storefront',
        deleted: false,
        updated_at: now.toISOString()
      };
    } catch (_) { return null; }
  }
  function captureStorefrontOrder(explicitName, requireName) {
    const row = buildStorefrontOrder(explicitName, requireName);
    if (!row) return false;
    const hash = JSON.stringify([row.customer_name, row.lines, row.total_usd, row.notes || '']);
    const now = Date.now();
    if (hash === lastCapturedOrder.hash && now - lastCapturedOrder.at < 10000) {
      return false;
    }
    lastCapturedOrder = { hash, at: now };
    /* Write-ahead: persist BEFORE the fetch. Tapping send opens
       WhatsApp and backgrounds/kills this page on phones, so a
       queue-on-failure .catch may never run and the order would
       be lost. The row is removed only after a confirmed insert
       (409 counts: already saved), and flushOrderQueue retries
       whatever is left on load / online / returning to the tab. */
    const queue = readOrderQueue();
    if (!queue.some(q => q.id === row.id)) {
      queue.push(row);
      writeOrderQueue(queue);
    }
    postStorefrontOrder(row).then(() => {
      writeOrderQueue(readOrderQueue()
        .filter(q => q.id !== row.id));
    }).catch(() => { /* stays queued for the next flush */ });
    captureSheetOrder(row);
    return true;
  }
  /* Customer send path calls this with the confirmed name. */
  window.__synergyCaptureOrder = function (name) {
    return captureStorefrontOrder(name, true);
  };
  document.addEventListener('click', event => {
    try {
      const btn = event.target && event.target.closest
        ? event.target.closest('button,a') : null;
      if (!btn) return;
      const onclick = (btn.getAttribute && btn.getAttribute('onclick')) || '';
      const isSend = btn.id === 'btnCartSendAlways' ||
        /(sendOrderDirectlyToWhatsApp|shareCurrentOrderInvoiceImageWhatsApp|shareInvoiceViaWhatsApp|sendInvoiceTextToWhatsApp)\s*\(/.test(onclick);
      if (!isSend) return;
      /* v243: customer capture no longer happens on the raw
         click (that saved nameless orders before the name
         check). It happens inside the confirmed-name send.
         Rep invoice paths keep click capture as before. */
      try {
        if (typeof isCustomerMode === 'undefined' || isCustomerMode) return;
      } catch (_) { return; }
      /* Re-sending an old history invoice is not a new customer order. */
      if (typeof activeInvoiceOrderRecord !== 'undefined' &&
          activeInvoiceOrderRecord && activeInvoiceOrderRecord._fromHistory &&
          /(shareInvoiceViaWhatsApp|sendInvoiceTextToWhatsApp)\s*\(/.test(onclick)) return;
      captureStorefrontOrder();
    } catch (_) { /* never break ordering */ }
  }, true);
  window.addEventListener('online', () => { flushOrderQueue(); flushSheetQueue(); });
  /* Returning from WhatsApp is the common retry moment: the send
     tap backgrounds this page, so flush again when it resurfaces. */
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { flushOrderQueue(); flushSheetQueue(); }
  });
  window.addEventListener('pageshow', () => { flushOrderQueue(); flushSheetQueue(); });
  flushOrderQueue();
  flushSheetQueue();
  window.__synergyOrderCapture = {
    build: buildStorefrontOrder,
    capture: captureStorefrontOrder,
    flush: flushOrderQueue,
    queue: readOrderQueue
  };

  /* v332 owner 2026-12-24 «نفّذ عدّاد الطلبات يلي ما انبعتت»:
     rep-only counter of orders still queued on THIS device
     (Supabase record queue + Sheet copy queue, deduped by id so
     one order in both counts once). Hidden at zero and in
     customer mode; tap retries both flushes. A queue on a
     customer's phone is only visible on that phone until it
     flushes — this stops silent loss on the rep's own device
     and completed sales. */
  (function unsentOrdersCounter() {
    let badge = null;
    function unsentCount() {
      const ids = new Set();
      readOrderQueue().forEach(r => { if (r && r.id) ids.add(String(r.id)); });
      readSheetQueue().forEach(p => {
        if (!p || !p.id) return;
        /* v334: an entry opaque-sent moments ago is awaiting its
           confirmation re-send, not lost — only count it if it is
           still stuck 5+ minutes later. */
        const age = Date.now() - (Number(p._opaqueAt) || 0);
        if (!p._opaqueAt || age > 5 * 60 * 1000) ids.add(String(p.id));
      });
      return ids.size;
    }
    function repMode() {
      try {
        return typeof isCustomerMode !== 'undefined' &&
          isCustomerMode === false &&
          !document.body.classList.contains('customer-mode');
      } catch (_) { return false; }
    }
    function refresh() {
      try {
        const n = unsentCount();
        if (!n || !repMode()) {
          if (badge) badge.style.display = 'none';
          return;
        }
        if (!badge) {
          badge = document.createElement('button');
          badge.id = 'synergyUnsentOrders';
          badge.type = 'button';
          badge.style.cssText = 'position:fixed;top:calc(env(safe-area-inset-top,0px) + 64px);' +
            'inset-inline-start:50%;transform:translateX(50%);z-index:99997;' +
            'border:none;border-radius:999px;background:#dc2626;color:#fff;' +
            'font:inherit;font-size:0.95rem;font-weight:900;padding:11px 18px;' +
            'box-shadow:0 8px 22px rgba(220,38,38,.45);cursor:pointer;' +
            'touch-action:manipulation;direction:rtl;white-space:nowrap';
          badge.addEventListener('click', async () => {
            badge.textContent = 'عم حاول ابعت…';
            try { await flushOrderQueue(); } catch (_) {}
            try { await flushSheetQueue(); } catch (_) {}
            refresh();
          });
          document.body.appendChild(badge);
        }
        badge.textContent = '⚠️ ' + n + (n === 1 ? ' طلب ما انبعت' : ' طلبات ما انبعتت') + ' — كبس لإعادة المحاولة';
        badge.style.display = '';
      } catch (_) { /* never break the storefront */ }
    }
    window.__synergyUnsentOrders = { count: unsentCount, refresh };
    window.addEventListener('online', () => setTimeout(refresh, 1500));
    window.addEventListener('storage', refresh);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) setTimeout(refresh, 1500);
    });
    setInterval(refresh, 15000);
    setTimeout(refresh, 1200);
  })();

  /* ================= customer storefront UX fixes =================
     Targeted presentation tweaks only (no catalog/order logic):
     - company tabs were present in the DOM but permanently hidden by
       the `ui-off` class on #companyTabsBar, so customers had no
       company navigation; show them (existing body.customer-mode CSS
       already hides the admin-only tabs) as a swipeable pill row on
       mobile instead of a tall wrapping block.
     - floating companies pill + bottom cart capsule overlapped
       cards: shrink them, respect safe-area insets, and give the page
       / grid enough bottom padding + scroll margins so the last cards
       can always scroll clear of the capsule.
     - dark-theme product names/meta get full-contrast colors.
     - product images: placeholder stage + fade-in, and prefetch via
       our own IntersectionObserver with a 900px root margin (the
       page's own observer uses 350px, so fast scrolling showed blank
       stages). Loading itself still goes through the page's
       loadCatalogCardImg when available.
     - cold-load empty state ("لا توجد قطع مطابقة في هذا التبويب")
       is swapped for a loading note only during the first seconds,
       only before any user interaction, and only while no products
       are loaded yet — genuine no-results are never hidden. */
  /* v235: dead name-size slider removed; card panel (--syn-card-title) is sole owner. */
  (function customerUxFixes() {
    try {
      if (!document.getElementById('synergyCustomerUxStyles')) {
        const uxStyle = document.createElement('style');
        uxStyle.id = 'synergyCustomerUxStyles';
        uxStyle.textContent = `
          html{scroll-padding-top:calc(env(safe-area-inset-top,0px) + 72px);scroll-padding-bottom:calc(env(safe-area-inset-bottom,0px) + 124px)}
          body{padding-bottom:calc(118px + env(safe-area-inset-bottom,0px)) !important;padding-left:var(--synergy-safe-left,env(safe-area-inset-left,0px)) !important;padding-right:var(--synergy-safe-right,env(safe-area-inset-right,0px)) !important} /* v219 main content (header/controls/grid) clear of landscape notch; portrait insets are 0 */
          #productsGrid{padding-bottom:calc(36px + env(safe-area-inset-bottom,0px)) !important}
          .product-card{scroll-margin-top:76px;scroll-margin-bottom:124px}
          .floating-quick-top-pill{top:calc(env(safe-area-inset-top,0px) + 8px) !important;left:calc(var(--synergy-safe-left,env(safe-area-inset-left,0px)) + 8px) !important;padding:5px 10px !important;font-size:0.72rem !important;max-width:calc(100vw - 16px - var(--synergy-safe-left,env(safe-area-inset-left,0px)) - var(--synergy-safe-right,env(safe-area-inset-right,0px)));white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
          #mainCartFloatingBar.cart-floating-bar{bottom:calc(env(safe-area-inset-bottom,0px) + 10px) !important;left:calc(var(--synergy-safe-left,env(safe-area-inset-left,0px)) + 10px) !important;max-width:calc(100vw - 20px - var(--synergy-safe-left,env(safe-area-inset-left,0px)) - var(--synergy-safe-right,env(safe-area-inset-right,0px))) !important}
          .floating-toast{top:calc(20px + env(safe-area-inset-top,0px)) !important;width:max-content !important;max-width:calc(100vw - 24px - var(--synergy-safe-left,env(safe-area-inset-left,0px)) - var(--synergy-safe-right,env(safe-area-inset-right,0px))) !important;pointer-events:none !important}
          /* v328 owner «نفذ الباقي» small tap targets: quick-filter
             chips ~26px -> 38px, flavour arrows 24px -> 36px,
             top toast never blocks taps, rep card-manage labels
             wrap instead of clipping, faint small text darker. */
          .chip-filter-btn{min-height:38px !important;padding:8px 14px !important;font-size:0.8rem !important}
          .hero-flavor-nav-btn{width:36px !important;height:36px !important;font-size:0.85rem !important}
          #synergyAddedToast{pointer-events:none !important}
          .btn-card-manage{min-height:38px !important;white-space:normal !important;overflow:visible !important;text-overflow:clip !important;line-height:1.3 !important}
          @media (max-width:640px){.catalog-grid:not(.xl-feed-view):not(.list-view) .btn-card-manage{font-size:0.72rem !important;padding:6px 4px !important}}
          :root{--text-muted:#64748b}
          body.dark-theme{--text-muted:#a8b8cc}
          .btn-quick-sub,.card-pack,.card-pack-badge{color:var(--text-muted) !important}
          body.dark-theme .btn-quick-sub{color:#a8b8cc !important}
          .lightbox-box{max-height:calc(100dvh - 24px) !important;overflow-y:auto !important;overscroll-behavior:contain}
          .bottom-sheet-box{max-height:82dvh !important;min-height:0 !important}
          .bottom-sheet-content{min-height:0 !important}
          .bottom-sheet-footer{flex:0 1 auto !important;min-height:0 !important;overflow-y:auto !important} /* v241 short screens/keyboard: footer scrolls instead of clipping */
          body.dark-theme .card-pack{color:#e2e8f0 !important}
          body.dark-theme .card-pack-badge{color:#e2e8f0 !important;background:rgba(148,163,184,0.14) !important;border-color:rgba(148,163,184,0.30) !important}
          body.dark-theme .company-tab{color:#e2e8f0;background:#1e293b;border-color:#334155}
          body.dark-theme .company-tab.active{color:#ffffff}
          body.dark-theme .drawer-item-title{color:#ffffff}
          /* v274 owner: rate bar rep-only; template hides it in customer mode, no flex override here. */
          .card-hero-image-stage{background:radial-gradient(ellipse 90% 70% at 50% 45%,#ffffff 0%,#f1f5f9 72%,#e8eef5 100%) !important}
          img.product-hero-img{opacity:0;transition:opacity 0.25s ease}
          img.product-hero-img.synergy-ux-img-loaded{opacity:1}
          .synergy-ux-empty-pending{display:none !important}
          #synergyUxLoading{grid-column:1 / -1;text-align:center;padding:42px 20px;color:var(--text-secondary,#cbd5e1);font-weight:800}
          #synergyUxLoading .synergy-ux-spinner{display:block;width:34px;height:34px;margin:0 auto 12px;border-radius:50%;border:4px solid rgba(255,120,40,0.25);border-top-color:#ff7828;animation:synergyUxSpin 0.8s linear infinite}
          @keyframes synergyUxSpin{to{transform:rotate(360deg)}}
          @media (prefers-reduced-motion:reduce){#synergyUxLoading .synergy-ux-spinner{animation:none}img.product-hero-img{transition:none}}
          @media (max-width:640px){
            .floating-quick-top-pill{font-size:0.7rem !important;padding:5px 9px !important}
          }

          /* --- batch polish (2026-12-14.17, owner: all at once) --- */
          button,.company-tab,.price-col-unit,.price-col-box,.btn-stepper{touch-action:manipulation;-webkit-tap-highlight-color:transparent}
          button:focus-visible,.company-tab:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:3px solid rgba(255,120,40,0.65);outline-offset:2px}
          img.product-hero-img{-webkit-user-drag:none;user-select:none}
          .modal-overlay,.bottom-sheet-overlay{overscroll-behavior:contain}
          @media (max-width:640px){input,select,textarea{font-size:16px !important}}
          @media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:0.01ms !important;animation-iteration-count:1 !important;transition-duration:0.01ms !important;scroll-behavior:auto !important}}

          html{-webkit-text-size-adjust:100%;text-size-adjust:100%}
          .price-usd-val,.box-usd-val,.price-syp-val,.box-syp-val,.cart-syp-total,.input-qty-box{font-variant-numeric:tabular-nums}
          ::selection{background:rgba(255,120,40,0.35)}
          @media (min-width:641px){*{scrollbar-width:thin}}
          /* Floating send label always visible (owner 2026-12-17:
             icon-only was unrecognisable). */
          #mainCartFloatingBar .wa-btn-label{display:inline !important;font-weight:900 !important;white-space:nowrap}
          @media (max-width:430px){
            /* v241 capsule total clipped at 360-390px: shrink
               send label/button so total stays fully visible */
            #mainCartFloatingBar .wa-btn-label{font-size:0.74rem !important}
            #mainCartFloatingBar .cart-fab-shell{gap:4px !important}
            #mainCartFloatingBar .cart-fab-wa-always{padding-left:9px !important;padding-right:9px !important}
            #mainCartFloatingBar .cart-fab-icon-wrap{width:34px !important;height:34px !important;flex:0 0 34px !important}
            #mainCartFloatingBar .cart-fab-more-btn{width:28px !important;min-width:28px !important;margin:0 !important}
          }
          /* --- prices + ease of ordering (2026-12-12) --- */
          .min-sale-badge{font-size:0.62rem !important;padding:2px 6px !important;line-height:1.25 !important;border-radius:6px !important}
          body.dark-theme .price-syp-val,body.dark-theme .box-syp-val{color:#cbd5e1 !important}
          body:not(.dark-theme) .price-syp-val,body:not(.dark-theme) .box-syp-val{color:#334155 !important}
          /* v367: welcome strip clipped at the left edge in customer
             mode — flex row never wrapped and the second span is
             inline nowrap, so the pair overflowed the strip.
             This layer owns the strip geometry: wrap, shrinkable
             children, second span may wrap. */
          body.customer-mode .customer-welcome-strip{margin:6px 10px 4px;padding:8px 12px;font-size:0.84rem;flex-wrap:wrap}
          body.customer-mode .customer-welcome-strip>span{min-width:0}
          body.customer-mode .customer-welcome-strip>span:first-child{flex:1 1 220px}
          body.customer-mode .customer-welcome-strip>span:last-child{white-space:normal !important}
          .company-tab{min-height:40px}
          body.synergy-overlay-open .floating-quick-top-pill,body.synergy-overlay-open #mainCartFloatingBar{opacity:0 !important;pointer-events:none !important;transform:translateY(14px) !important}body.synergy-overlay-open{overflow:hidden !important}.app-header,.cart-floating-bar{backdrop-filter:none !important;-webkit-backdrop-filter:none !important}
          #mainCartFloatingBar{transition:transform 0.25s ease,opacity 0.2s ease}
          /* light mode: header + rate bar follow the theme */
          /* v253 UI option 1 (owner «بلش»): compact header, no
             empty middle, products reach the screen sooner.
             This layer owns header geometry (template in zip). */
          .app-header{padding:8px 12px !important;gap:10px}
          .brand-box{gap:8px !important;min-width:0}
          .brand-logo-icon{width:34px !important;height:34px !important;border-radius:10px !important;font-size:1.1rem !important;flex:0 0 34px}
          .brand-title{white-space:nowrap}
          .brand-subtitle{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:46vw}
          .header-actions{gap:5px !important;flex-wrap:wrap;justify-content:flex-end}
          .btn-header{padding:6px 9px !important;min-height:36px}
          body:not(.dark-theme) .app-header{background:linear-gradient(135deg,#ffffff,#fff7ed) !important;color:#0f172a !important;box-shadow:0 2px 14px rgba(15,23,42,0.10) !important}
          body:not(.dark-theme) .brand-title{color:#0f172a !important}
          body:not(.dark-theme) .brand-subtitle{color:#475569 !important}
          body:not(.dark-theme) .btn-header{background:rgba(15,23,42,0.05) !important;border-color:rgba(15,23,42,0.16) !important;color:#0f172a !important}
          body:not(.dark-theme) #mainRateBar{background:linear-gradient(135deg,#fff7ed,#ffffff) !important;color:#0f172a !important}
          body:not(.dark-theme) #mainRateBar .rate-label{color:#c2410c !important}
          body:not(.dark-theme) #mainRateBar .rate-group>span:not(.rate-label){color:#c2410c !important}
          body:not(.dark-theme) #mainRateBar .synergy-rate-value{color:#0f172a !important}
          body:not(.dark-theme) #mainRateBar .rate-hint{color:#475569 !important}
          @media (max-width:640px){
            .min-sale-badge{font-size:0.6rem !important;padding:1px 5px !important}
            /* v236 owner: quantity number under the image vanished,
               +/- buttons too big over it. Root: this layer forced
               min-width/min-height 44px on the steppers, so the used
               size was 44x44 even though the template card rule says
               34x36 (!important width loses to min-width). Two 44px
               buttons + gaps left ~47px for input+unit tag on a
               360px phone (card 171, inner 143), i.e. ~11px for the
               number itself. This layer owns card stepper geometry:
               32x40 buttons, number keeps >=34px, tag stays beside. */
            body .catalog-grid:not(.xl-feed-view):not(.list-view) .stepper-bar{height:40px !important;min-height:40px !important;gap:3px !important}
            body .catalog-grid:not(.xl-feed-view):not(.list-view) .btn-stepper{width:32px !important;height:40px !important;min-width:32px !important;min-height:40px !important;flex:0 0 32px !important;font-size:1.15rem !important}
            body .catalog-grid:not(.xl-feed-view):not(.list-view) .stepper-input-wrap{flex:1 1 auto !important;min-width:0 !important;gap:3px !important}
            body .catalog-grid:not(.xl-feed-view):not(.list-view) .stepper-input-wrap .input-qty-box,body .catalog-grid:not(.xl-feed-view):not(.list-view) .product-card.has-order .input-qty-box{height:40px !important;min-height:40px !important;min-width:34px !important;font-size:1rem !important}
            body .catalog-grid:not(.xl-feed-view):not(.list-view) .stepper-unit-tag{font-size:0.58rem !important;padding:1px 3px !important;flex-shrink:0 !important}
            .company-tab{min-height:44px}
            .floating-quick-top-pill{padding:4px 8px !important;font-size:0.68rem !important;max-width:46vw;opacity:0.94}
            #mainCartFloatingBar .cart-syp-total{font-size:0.74rem !important}
          }
          @media (max-width:380px){
            body .catalog-grid:not(.xl-feed-view):not(.list-view) .stepper-bar{gap:2px !important}
            body .catalog-grid:not(.xl-feed-view):not(.list-view) .btn-stepper{width:30px !important;min-width:30px !important;flex-basis:30px !important}
            body .catalog-grid:not(.xl-feed-view):not(.list-view) .stepper-input-wrap{gap:2px !important}
            body .catalog-grid:not(.xl-feed-view):not(.list-view) .stepper-input-wrap .input-qty-box,body .catalog-grid:not(.xl-feed-view):not(.list-view) .product-card.has-order .input-qty-box{min-width:30px !important}
            body .catalog-grid:not(.xl-feed-view):not(.list-view) .stepper-unit-tag{font-size:0.55rem !important;padding:1px 2px !important}
          }
          /* --- smaller text, price stays biggest (2026-12-14.24) --- */
          .stepper-input-wrap{display:flex !important;align-items:center;gap:4px;min-width:0}
          .stepper-input-wrap .input-qty-box{flex:1 1 auto;min-width:0;padding-left:4px !important;padding-right:4px !important}
          /* v235: template <=640px rule (higher specificity, !important)
             reserved 38px left for the unit tag overlay, but the tag is
             static beside the input now: double reserve clipped the
             quantity number on narrow screens. This layer owns the
             stepper geometry, so out-specify the template rule. */
          body .catalog-grid:not(.xl-feed-view):not(.list-view) .stepper-input-wrap .input-qty-box,body .catalog-grid:not(.xl-feed-view):not(.list-view) .product-card.has-order .input-qty-box{padding-left:4px !important;padding-right:4px !important}
          .stepper-unit-tag{position:static !important;transform:none !important;flex-shrink:0}
          .card-pack,.card-pack-badge{font-size:0.7rem !important;line-height:1.35 !important}
          .brand-title{font-size:1.02rem !important}
          .brand-subtitle{font-size:0.7rem !important}
          .company-tab{font-size:0.8rem !important}
          .btn-header{font-size:0.78rem !important}
          body.customer-mode .customer-welcome-strip{font-size:0.78rem !important}
          #mainRateBar{font-size:0.78rem !important}
          .price-col-unit,.price-col-box{font-size:0.7rem !important}
          .min-sale-badge{font-size:0.58rem !important}
          /* --- price column colours (owner 2026-12-17, dark
             preview approved; light twin for saved-light users).
             Presentation only: prices untouched. --- */
        `;
        document.head.appendChild(uxStyle);
      }

      const grid = document.getElementById('productsGrid');
      const tabsBar = document.getElementById('companyTabsBar');
      const showCompanyTabs = () => {
        if (tabsBar && tabsBar.classList.contains('ui-off')) {
          tabsBar.classList.remove('ui-off');
        }
      };
      showCompanyTabs();

      /* Default exchange rate 15900 (owner, 2026-12-15) — v2 guard.
         The v1 one-time migration set 15900 on first load, but the
         published page's own rate init (older zip index.html) runs
         after this script and rewrites the stored/input rate back to
         the old 15600 default; with the v1 flag already set, nothing
         corrected it on reload, so customers flipped 15900 -> 15600.
         This guard re-asserts the desired rate whenever the stored
         or displayed value is the old default (15600, or the 13900
         placeholder / empty) during page startup, and keeps checking
         briefly for late async overwrites. A genuine manual change
         (trusted input/change/click on the rate controls) is recorded
         in synergy_rate_manual_v2 and respected, including a manual
         choice of 15600 made after this migration. A pre-existing
         stored value that is neither old default is treated as a
         manual choice and left alone. */
      try {
        const RATE_VAL_KEY = 'synergy_exchange_rate_val';
        const RATE_MANUAL_KEY = 'synergy_rate_manual_v9';
        const RATE_OLD_DEFAULTS = [15000, 15500, 14800, 15900, 14900, 15600, 13900];
        let rateGuardApplying = false;
        const rateStored = () => {
          const v = Number(localStorage.getItem(RATE_VAL_KEY));
          return isFinite(v) && v > 0 ? v : 0;
        };
        const rateManual = () => {
          const v = Number(localStorage.getItem(RATE_MANUAL_KEY));
          return isFinite(v) && v > 0 ? v : 0;
        };
        /* v9 manual key only records deliberate button edits
           made after the v325 owner rate change, so any value in
           it wins. Older manual keys are retired and never
           resurrect a stale rate. */
        const rateDesired = () => rateManual() || RATE_DEFAULT;
        const applyRate = value => {
          rateGuardApplying = true;
          try {
            localStorage.setItem(RATE_VAL_KEY, String(value));
            localStorage.setItem('synergy_rate_default_14600_v8', '1');
            localStorage.removeItem('synergy_rate_manual_v8');
            localStorage.removeItem('synergy_rate_manual_v7');
            localStorage.removeItem('synergy_rate_manual_v6');
            localStorage.removeItem('synergy_rate_manual_v4');
            localStorage.removeItem('synergy_rate_manual_v5');
            window.__synergySetRateDisplay(value);
            if (typeof onRateInputChanged === 'function') {
              onRateInputChanged(String(value));
            }
          } finally {
            rateGuardApplying = false;
          }
        };
        const assertRate = () => {
          try {
            const desired = rateDesired();
            const stored = rateStored();
            const shown = window.__synergyRateValue();
            const stale = v => !v || RATE_OLD_DEFAULTS.includes(v);
            /* v325: a stored rate only survives the 14600 reset
               if it arrived as a published rateVersion>=8 payload
               (a deliberate future rep edit) or as a v9 manual
               edit. Anything older — including 15000 — resets
               to the owner's 14600. */
            const appliedVersion = Number(
              localStorage.getItem('synergy_rate_version_applied')) || 0;
            if (!rateManual() && stored &&
                stored !== RATE_DEFAULT && appliedVersion >= 8) {
              return;
            }
            if (!rateManual() && appliedVersion < 8 &&
                (stored !== desired || shown !== desired)) {
              applyRate(desired);
            } else if (stale(stored) ||
                RATE_OLD_DEFAULTS.includes(shown)) {
              if (stored !== desired || shown !== desired) {
                applyRate(desired);
              }
            }
          } catch (_) {}
        };
        assertRate();
        document.addEventListener('DOMContentLoaded', assertRate);
        window.addEventListener('load', assertRate);
        window.addEventListener('pageshow', assertRate);
        /* v184: no 1s x 60 polling; open/load/pageshow checks
           above cover late overwrites. */
      } catch (_) {}

      if (tabsBar && 'MutationObserver' in window) {
        new MutationObserver(showCompanyTabs)
          .observe(tabsBar, { attributes: true, attributeFilter: ['class'] });
      }

      /* --- image prefetch + fade-in --- */
      const markLoaded = img => img.classList.add('synergy-ux-img-loaded');
      const loadImage = img => {
        try {
          if (typeof loadCatalogCardImg === 'function') loadCatalogCardImg(img);
          else if (img.dataset && img.dataset.src && !img.getAttribute('src')) {
            img.src = img.dataset.src;
          }
        } catch (_) {}
      };
      let imageObserver = null;
      const observedImgs = new Set();
      if ('IntersectionObserver' in window) {
        imageObserver = new IntersectionObserver(entries => {
          entries.forEach(entry => {
            if (entry.isIntersecting) {
              loadImage(entry.target);
              imageObserver.unobserve(entry.target);
              observedImgs.delete(entry.target);
            }
          });
        }, { rootMargin: '900px 0px' });
      }
      /* 18:05: prepare only newly added cards. Full scan only on
         first call (no roots); observer passes added nodes, so a
         search/filter re-render never re-walks all ~167 cards.
         Self-trigger impossible: observer is childList-only and
         this writes attributes only. */
      const collectIn = (roots, selector) => {
        const out = [];
        roots.forEach(root => {
          if (!root || root.nodeType !== 1) return;
          if (root.matches && root.matches(selector)) out.push(root);
          if (root.querySelectorAll) {
            root.querySelectorAll(selector).forEach(el => out.push(el));
          }
        });
        return out;
      };
      const scanImages = (addedRoots) => {
        if (!grid) return;
        /* v185: release detached card images. */
        if (imageObserver) observedImgs.forEach(img => {
          if (!img.isConnected) {
            imageObserver.unobserve(img);
            observedImgs.delete(img);
          }
        });
        const roots = (addedRoots && addedRoots.length)
          ? addedRoots : [grid];
        collectIn(roots,'input.input-qty-box:not([aria-label])').forEach(el=>el.setAttribute('aria-label','الكمية'));
        collectIn(roots,'.btn-stepper:not([aria-label])').forEach(el=>{const t=(el.textContent||'').trim();el.setAttribute('aria-label',t.includes('-')||t.includes('−')?'إنقاص الكمية':'زيادة الكمية');});
        const cartBar=document.getElementById('mainCartFloatingBar'); if(cartBar&&!cartBar.getAttribute('aria-live'))cartBar.setAttribute('aria-live','polite');
        collectIn(roots,'img.product-hero-img').forEach(img => {
          if (img.dataset.uxObserved) return;
          img.dataset.uxObserved = '1';
          img.decoding = 'async';
          if (!img.loading) img.loading = 'lazy';
          if (!img.alt) { const t = img.closest('.product-card')?.querySelector('.card-title'); if (t && t.textContent.trim()) img.alt = t.textContent.trim(); }
          /* v220: complete with a src = settled, success or
             broken; waiting for an event that already fired
             left broken images at opacity:0 forever. */
          if (img.complete && (img.naturalWidth > 0 || img.src)) markLoaded(img);
          else {
            img.addEventListener('load', () => markLoaded(img), { once: true });
            img.addEventListener('error', () => markLoaded(img), { once: true });
          }
          if (imageObserver && img.dataset.src && !img._loadedLazy) {
            imageObserver.observe(img);
            observedImgs.add(img);
          }
        });
      };

      /* --- cold-load empty state --- */
      const bootAt = Date.now();
      let userInteracted = false;
      let emptyStateDone = false;
      const clearEmptyPending = () => {
        if (!grid) return;
        grid.querySelectorAll('.synergy-ux-empty-pending')
          .forEach(el => el.classList.remove('synergy-ux-empty-pending'));
        const loading = document.getElementById('synergyUxLoading');
        if (loading) loading.remove();
      };
      const onInteract = () => { userInteracted = true; clearEmptyPending(); };
      ['pointerdown', 'keydown', 'input', 'change'].forEach(type =>
        document.addEventListener(type, onInteract, { capture: true, passive: true }));
      const checkEmptyState = () => {
        /* 18:05: cold-load check stops for good once settled. */
        if (!grid || emptyStateDone) return;
        const hasCards = !!grid.querySelector('.product-card');
        const productsReady = (typeof currentProducts !== 'undefined' &&
          Array.isArray(currentProducts) && currentProducts.length > 0);
        if (hasCards || productsReady || userInteracted ||
            Date.now() - bootAt > 7000) {
          emptyStateDone = true;
          clearEmptyPending();
          return;
        }
        let pending = false;
        Array.from(grid.children).forEach(el => {
          if (el.textContent &&
              el.textContent.includes('لا توجد قطع مطابقة في هذا التبويب')) {
            el.classList.add('synergy-ux-empty-pending');
            pending = true;
          }
        });
        if (pending && !document.getElementById('synergyUxLoading')) {
          const loading = document.createElement('div');
          loading.id = 'synergyUxLoading';
          loading.innerHTML =
            '<span class="synergy-ux-spinner"></span>جارٍ تحضير الكتالوج…';
          grid.appendChild(loading);
        }
      };
      setTimeout(() => { emptyStateDone = true; clearEmptyPending(); }, 7200);

      scanImages();
      checkEmptyState();
      if (grid && 'MutationObserver' in window) {
        new MutationObserver(mutations => {
          const added = [];
          mutations.forEach(m => {
            (m.addedNodes || []).forEach(n => {
              if (n.nodeType === 1) added.push(n);
            });
          });
          if (added.length) scanImages(added);
          if (!emptyStateDone) checkEmptyState();
        }).observe(grid, { childList: true });
      }
      /* --- welcome instruction: prices + ease of ordering --- */
      try {
        const welcome = document.getElementById('customerWelcomeStrip');
        if (welcome && welcome.children.length >= 2) {
          welcome.children[0].innerHTML =
            '✨ أهلاً بك في كتالوج <strong>سينرجي للتوزيع</strong> — اختر الكميات من البطاقات';
          welcome.children[1].textContent = '🛒 ثم أرسل طلبك واتساب';
        }
      } catch (_) {}

      /* --- dark by default (owner 2026-12-17) ---
         catalog-loader already applied dark in <head> when no saved
         choice exists; this guard re-asserts it briefly in case the
         shell's own init strips it, and records the user's own
         toggle so a saved light choice is respected forever. */
      try {
        let themeUserToggled = false;
        const savedThemeChoice = () => {
          try {
            const own = localStorage.getItem('synergy_theme_choice_v1');
            if (own === 'dark' || own === 'light') return own;
            for (let i = 0; i < localStorage.length; i++) {
              const k = localStorage.key(i) || '';
              if (!/theme|dark/i.test(k)) continue;
              const v = String(localStorage.getItem(k) || '').toLowerCase();
              if (v === 'light' || v === 'false' || v === '0') return 'light';
              if (v === 'dark' || v === 'true' || v === '1') return 'dark';
            }
          } catch (_) {}
          return window.__synergyThemeChoice || null;
        };
        const assertDarkDefault = () => {
          try {
            if (themeUserToggled) return;
            if (savedThemeChoice() === 'light') return;
            if (!document.body.classList.contains('dark-theme')) {
              document.body.classList.add('dark-theme');
            }
          } catch (_) {}
        };
        assertDarkDefault();
        [300, 1000, 2500].forEach(ms => setTimeout(assertDarkDefault, ms));
        document.addEventListener('click', event => {
          try {
            const btn = event.target && event.target.closest &&
              event.target.closest('button[onclick*="toggleDarkMode"]');
            if (!btn) return;
            themeUserToggled = true;
            setTimeout(() => {
              try {
                const choice = document.body.classList.contains('dark-theme')
                  ? 'dark' : 'light';
                localStorage.setItem('synergy_theme_choice_v1', choice);
                window.__synergyThemeChoice = choice;
                document.documentElement.classList.toggle(
                  'synergy-dark-default', choice === 'dark');
              } catch (_) {}
              syncThemeIcon();
            }, 60);
          } catch (_) {}
        }, { capture: true, passive: true });
      } catch (_) {}

      /* v226: floating send label has ONE writer (v202 block:
         customer إرسال الطلبية واتساب / rep فاتورة صورة).
         The old fixFloatingLabel observer here forced إرسال الطلب
         and fought v202, waking the phone every ~300ms. Deleted. */

      /* --- theme toggle icon reflects current mode --- */
      const syncThemeIcon = () => {
        try {
          const btn = document.querySelector(
            'button[onclick*="toggleDarkMode"]');
          if (!btn) return;
          const dark = document.body.classList.contains('dark-theme');
          /* v72: write only on change. Unconditional writes
             feed every body MutationObserver; in rep mode that
             loop froze the main thread (simulated: 160k observer
             callbacks, timers starved). */
          const icon = dark ? '☀️' : '🌙';
          if (btn.textContent !== icon) btn.textContent = icon;
          const aria = dark ? 'التبديل للوضع الفاتح'
            : 'التبديل للوضع الليلي';
          if (btn.getAttribute('aria-label') !== aria) {
            btn.setAttribute('aria-label', aria);
          }
          const ttl = dark ? 'الوضع الفاتح' : 'الوضع الليلي';
          if (btn.title !== ttl) btn.title = ttl;
        } catch (_) {}
      };
      syncThemeIcon();

      /* --- hide floating pill/cart while any sheet or modal is open --- */
      const syncOverlayState = () => {
        try {
          const open = !!document.querySelector(
            '.modal-overlay.active, .bottom-sheet-overlay.active');
          if (document.body.classList
              .contains('synergy-overlay-open') !== open) {
            document.body.classList
              .toggle('synergy-overlay-open', open);
          }
        } catch (_) {}
      };
      syncOverlayState();
      if ('MutationObserver' in window) {
        /* v184: watch body + overlay elements only, not every
           class change in the page (image loads etc.). */
        const overlayObs = new MutationObserver(() => {
          syncThemeIcon(); syncOverlayState();
        });
        const watchOverlay = el => {
          try {
            overlayObs.observe(el,
              { attributes: true, attributeFilter: ['class'] });
          } catch (_) {}
        };
        overlayObs.observe(document.body,
          { attributes: true, attributeFilter: ['class'] });
        document.querySelectorAll(
          '.modal-overlay,.bottom-sheet-overlay')
          .forEach(watchOverlay);
        new MutationObserver(mutations => {
          mutations.forEach(m => m.addedNodes.forEach(node => {
            if (node.nodeType !== 1) return;
            if (node.classList && (node.classList
                .contains('modal-overlay') || node.classList
                .contains('bottom-sheet-overlay'))) {
              watchOverlay(node); syncOverlayState();
            }
          }));
        }).observe(document.body, { childList: true });
      }

      /* --- precise unit/box USD display (2026-12-12) ---
         The deployed page is site/index.html from the images zip and
         shows unit/box USD rounded to 2 decimals while SYP is computed
         from the unrounded value (e.g. $0.19 next to 2,995 SYP at rate
         15600, although 0.19 x 15600 = 2,964). Until/unless the Pages
         workflow formatUSDUnit patch can land, derive the displayed
         USD from the displayed SYP / current rate and format it with
         the same rule as formatUSDUnit in root index.html, so
         displayed USD x rate ~= displayed SYP ($0.192 x 15600 = 2,995).
         Presentation only: totals, invoices, cart math and order logic
         are untouched. Idempotent: if the workflow patch lands later,
         rewriting an already-precise USD from SYP/rate yields the same
         text, and we only write when the text actually changes, so
         our own mutations cannot loop. */
      const formatUSDUnitPrecise = num => {
        const v = Number(num);
        if (!isFinite(v)) return '$0.00';
        const abs = Math.abs(v);
        const decimals = abs < 1 ? 4 : (abs < 100 ? 3 : 2);
        let text = v.toFixed(decimals);
        if (text.includes('.')) {
          text = text.replace(/0+$/, '').replace(/\.$/, '');
          const frac = (text.split('.')[1] || '').length;
          if (frac < 2) text += (frac === 0 ? '.00' : '0');
        }
        return '$' + text;
      };
      const currentExchangeRate = () => {
        try {
          if (typeof exchangeRate !== 'undefined' &&
              Number(exchangeRate) > 0) return Number(exchangeRate);
        } catch (_) {}
        return window.__synergyRateValue();
      };
      const parseDisplayedSYP = text => {
        const normalized = String(text || '')
          .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
          .replace(/,/g, '');
        const match = normalized.match(/\d+(?:\.\d+)?/);
        const value = match ? Number(match[0]) : 0;
        return value > 0 ? value : 0;
      };
      let rewritingPrices = false;
      /* 18:45: remember our own writes (el -> text) so the observer
         ignores the mutation our write causes instead of rescanning.
         A later shell write with different text still reprocesses. */
      const ownPriceWrites = ('WeakMap' in window) ? new WeakMap() : null;
      const rewriteUnitPrices = (onlyCols) => {
        if (rewritingPrices) return;
        if (!document.body.classList.contains('customer-mode')) return;
        rewritingPrices = true;
        try {
          const rate = currentExchangeRate();
          const cols = (onlyCols && onlyCols.length)
            ? onlyCols
            : document.querySelectorAll('.price-col-unit, .price-col-box');
          cols.forEach(col => {
              const usdEl = col.querySelector(
                '.price-usd-val, .box-usd-val');
              const sypEl = col.querySelector(
                '.price-syp-val, .box-syp-val');
              if (!usdEl || !sypEl) return;
              const syp = parseDisplayedSYP(sypEl.textContent);
              if (!syp) return;
              const precise = formatUSDUnitPrecise(syp / rate);
              /* Preserve any label prefix (static lightbox placeholder
                 shows e.g. "القطعة: $0.19"); card/lightbox renders are
                 a bare "$x.xx", so this is normally a full replace. */
              const current = usdEl.textContent || '';
              if (!/\$[\d,]+(?:\.\d+)?/.test(current)) return;
              const next = current.replace(
                /\$[\d,]+(?:\.\d+)?/, precise);
              if (next !== current) {
                if (ownPriceWrites) ownPriceWrites.set(usdEl, next);
                usdEl.textContent = next;
              }
            });
        } catch (_) {
        } finally {
          rewritingPrices = false;
        }
      };
      let priceRewriteScheduled = false;
      const pendingPriceCols = new Set();
      let pendingPriceFull = false;
      /* No cols = full pass (initial / rate change / mode return).
         With cols = only those columns (signature: Set dedupe).
         rAF, not 400ms: a delayed pass would flash rounded prices. */
      const schedulePriceRewrite = (cols) => {
        if (cols && cols.length) {
          cols.forEach(col => pendingPriceCols.add(col));
        } else {
          pendingPriceFull = true;
        }
        if (priceRewriteScheduled) return;
        priceRewriteScheduled = true;
        const run = () => {
          priceRewriteScheduled = false;
          const full = pendingPriceFull;
          const only = Array.from(pendingPriceCols);
          pendingPriceFull = false;
          pendingPriceCols.clear();
          rewriteUnitPrices(full ? null : only);
        };
        if ('requestAnimationFrame' in window) {
          requestAnimationFrame(run);
        } else {
          setTimeout(run, 16);
        }
      };
      rewriteUnitPrices();
      if ('MutationObserver' in window) {
        /* Cards re-render on filter/search, SYP texts change on rate
           or rounding changes, lightbox content is rebuilt on open —
           all surface as childList/characterData mutations. The scan
           is debounced to one animation frame and writes only on
           actual change, so it settles instead of looping. */
        new MutationObserver(mutations => {
          const changed = new Set();
          const isOwnWrite = (node) => {
            if (!ownPriceWrites || !node || !node.closest) return false;
            const usd = node.closest('.price-usd-val, .box-usd-val');
            return !!(usd &&
              ownPriceWrites.get(usd) === (usd.textContent || ''));
          };
          mutations.forEach(m => {
            const node = m.target.nodeType === 1
              ? m.target : m.target.parentElement;
            if (node && node.closest && !isOwnWrite(node)) {
              const col = node.closest(
                '.price-col-unit, .price-col-box');
              if (col) changed.add(col);
            }
            Array.from(m.addedNodes || []).forEach(added => {
              if (added.nodeType !== 1) return;
              if (added.classList &&
                  (added.classList.contains('price-col-unit') ||
                   added.classList.contains('price-col-box'))) {
                changed.add(added);
              }
              if (added.querySelectorAll) {
                added.querySelectorAll(
                  '.price-col-unit, .price-col-box')
                  .forEach(col => changed.add(col));
              }
            });
          });
          if (changed.size) {
            schedulePriceRewrite(Array.from(changed));
          }
        }).observe(document.body,
            { childList: true, characterData: true, subtree: true });
        /* Returning from admin to customer mode re-enables rewriting. */
        new MutationObserver(() => schedulePriceRewrite())
          .observe(document.body,
            { attributes: true, attributeFilter: ['class'] });
      }

      window.__synergyCustomerUx = {
        scanImages, checkEmptyState, showCompanyTabs, rewriteUnitPrices
      };
    } catch (_) { /* presentation only — never break the storefront */ }
  })();

  /* ===== تصفير السلة بعد «تم الطلب» (owner request 2026-12-14) =====
     When an order is moved to «تم الطلب» (single card button or the
     bulk move), zero the cart quantities automatically — but only
     when the completed order is the one currently open in the cart
     (or the cart carries its name), so marking an old order done
     never wipes a different customer's unsaved cart. Order history
     itself is untouched. */
  (function clearCartAfterCompleted() {
    function newlyCompleted(before) {
      try {
        if (typeof ordersHistoryList === 'undefined' ||
            !Array.isArray(ordersHistoryList)) return [];
        return ordersHistoryList.filter(o => o && o.isCompleted &&
          before.get(String(o.id)) === false);
      } catch (_) { return []; }
    }
    function snapshotCompleted() {
      const map = new Map();
      try {
        if (typeof ordersHistoryList !== 'undefined' &&
            Array.isArray(ordersHistoryList)) {
          ordersHistoryList.forEach(o => {
            if (o) map.set(String(o.id), Boolean(o.isCompleted));
          });
        }
      } catch (_) {}
      return map;
    }
    function maybeClearCart(done) {
      if (!done.length) return;
      try {
        if (typeof currentProducts === 'undefined' ||
            !Array.isArray(currentProducts)) return;
        const editingId = (typeof currentEditingHistoryOrderId !==
          'undefined' && currentEditingHistoryOrderId != null)
          ? String(currentEditingHistoryOrderId) : null;
        const cartName = (typeof currentOrderName !== 'undefined')
          ? String(currentOrderName || '').trim() : '';
        const isOpenOrder = done.some(o =>
          (editingId && String(o.id) === editingId) ||
          (!editingId && cartName &&
            String(o.name || '').trim() === cartName));
        if (!isOpenOrder) return;
        if (!currentProducts.some(p => p &&
            Number(p.orderedQty) > 0)) return;
        currentProducts.forEach(p => {
          if (!p) return;
          p.orderedQty = 0;
          p.flavorQuantities = {};
        });
        try { currentOrderName = ''; } catch (_) {}
        try { currentEditingHistoryOrderId = null; } catch (_) {}
        if (typeof saveCurrentOrderMeta === 'function') {
          saveCurrentOrderMeta();
        }
        if (typeof syncOrderNameUI === 'function') syncOrderNameUI();
        if (typeof saveOrders === 'function') saveOrders();
        if (typeof renderCatalog === 'function') renderCatalog();
        if (typeof updateHubTotals === 'function') updateHubTotals();
        if (typeof renderQuickCartDrawer === 'function') {
          renderQuickCartDrawer();
        }
        if (typeof showToast === 'function') {
          showToast('🧹 تم تصفير السلة');
        }
      } catch (_) { /* never break the completion flow */ }
    }
    function hook(name) {
      try {
        const original = (typeof window[name] === 'function')
          ? window[name] : null;
        if (!original || original.__synergyClearAfterDone) return false;
        const wrapper = function (...args) {
          const before = snapshotCompleted();
          const result = original.apply(this, args);
          const done = newlyCompleted(before);
          /* Daily-sales copy: each newly completed invoice goes
             to the Sheet (queued offline, deduped by id there). */
          done.forEach(captureCompletedSheetOrder);
          maybeClearCart(done);
          return result;
        };
        wrapper.__synergyClearAfterDone = true;
        window[name] = wrapper;
        return true;
      } catch (_) { return false; }
    }
    /* Page functions are global declarations; they exist by the time
       this injected script runs, but retry briefly just in case. */
    let tries = 0;
    const install = () => {
      const a = hook('moveSingleOrderToCompleted');
      const b = hook('moveDoneOrdersToCompletedList');
      if ((!a || !b) && ++tries < 20) setTimeout(install, 500);
    };
    install();
    /* «تم الطلب» button in the main interface, next to «✕ إنهاء» in
       the active-invoice quick bar (owner request 2026-12-14):
       saves any edits first, then completes + zeroes the cart. */
    function completeOpenOrder() {
      try {
        if (typeof isCustomerMode !== 'undefined' && isCustomerMode) {
          return;
        }
        let orderId = (typeof currentEditingHistoryOrderId !==
          'undefined') ? currentEditingHistoryOrderId : null;
        if (!orderId) {
          if (typeof showToast === 'function') {
            showToast('⚠️ ما في فاتورة مفتوحة');
          }
          return;
        }
        const hasQty = typeof currentProducts !== 'undefined' &&
          Array.isArray(currentProducts) &&
          currentProducts.some(p => p && Number(p.orderedQty) > 0);
        if (hasQty &&
            typeof commitOrderRecordToHistory === 'function') {
          const ok = commitOrderRecordToHistory(
            String(currentOrderName || '').trim(), false);
          if (!ok) return;
          orderId = currentEditingHistoryOrderId || orderId;
        }
        if (typeof window.moveSingleOrderToCompleted === 'function') {
          window.moveSingleOrderToCompleted(orderId);
        }
      } catch (_) { /* never break the page */ }
    }
    function installButton() {
      try {
        if (document.getElementById('btnQuickCompleteOrder')) {
          return true;
        }
        const exitBtn = document.querySelector(
          '#activeInvoiceQuickBar .btn-quick-exit-inv');
        if (!exitBtn || !exitBtn.parentNode) return false;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 'btnQuickCompleteOrder';
        btn.className = 'btn-quick-save-inv';
        btn.style.background = 'rgba(16,185,129,0.92)';
        btn.textContent = '✅ تم الطلب';
        btn.title = 'نقل الفاتورة المفتوحة إلى تم الطلب وتصفير السلة';
        btn.addEventListener('click', completeOpenOrder);
        exitBtn.parentNode.insertBefore(btn, exitBtn);
        return true;
      } catch (_) { return false; }
    }
    let btnTries = 0;
    const installBtn = () => {
      if (!installButton() && ++btnTries < 20) {
        setTimeout(installBtn, 500);
      }
    };
    installBtn();
    window.__synergyClearCartAfterCompleted = {
      maybeClearCart, completeOpenOrder
    };
  })();

  /* ================= representative (مندوب) login =================
     Essa wants to flip from customer mode to rep mode IN THIS PAGE,
     like the old file, instead of being taken to admin.html. The
     deployed page still contains the full in-page rep tools
     (productEditModal, add/hide/history header buttons, edit guards
     keyed on the lexical `isCustomerMode`); the public build just
     forces isCustomerMode = true and toggleCustomerMode() is a stub.
     So after the same Supabase auth + catalog_admins verification
     admin.html uses, we flip `isCustomerMode` off and call the
     page's own applyCustomerModeUI()/renderCatalog() — no navigation.
     The page's own saveProductsList() is local-only, so publishing
     goes through publishCatalogFromPage() above (correct
     catalog_state payload, order fields reset, data: images uploaded
     to storage). admin.html stays available from the panel, already
     logged in via the shared session keys. Customers who never log
     in see only the small button — no editing UI. */
  /* === rep login start === */
  (function repLogin() {
    const EDITOR_SESSION_KEY = 'synergy_admin_session';
    let repSession = null;
    /* Remember-this-device (owner request 2026-12-13): session
       persists in localStorage across tab/browser closes and
       rep mode auto-activates on load after re-verification.
       Trusted device only — logout clears it completely. */
    let repRememberDevice = true;
    const REMEMBER_FLAG_KEY = 'synergy_rep_remember_v1';
    let repVerified = false;
    /* Offline-trusted: a remembered session exists on this device
       but admin verification could not run (no net / expired
       access token). Rep mode stays on locally so the owner is
       not «logged out» offline; every cloud write still needs a
       valid token server-side (RLS), and verification + refresh
       rerun automatically when the net returns. Customers on
       devices without a stored session are unaffected. */
    let repOfflineTrusted = false;
    const repLoggedIn = () => repVerified || repOfflineTrusted;
    let repModeActive = false;
    /* Auth-recovery state (see rep auth recovery block):
       single-flight refresh, a backoff gate so a dead token
       cannot hammer the DB every 2s tick, and a terminal
       expired flag that turns status lines into a re-login
       prompt instead of perpetual HTTP 401. */
    let repRefreshInFlight = null;
    let repRefreshOnceInFlight = null;
    let repAuthRetryAfter = 0;
    let repSessionExpired = false;
    let repButton = null;
    let repOverlay = null;
    /* Auto-publish state (see auto-publish section below). */
    const PUBLISH_PENDING_KEY = 'synergy_rep_publish_pending_v1';
    let catalogHookInstalled = false;
    let companyOrderHookInstalled = false;
    let baselineCatalogText = null;
    let autoPublishTimer = null;
    let autoPublishInFlight = false;
    let autoPublishQueued = false;
    let pendingRetryActive = false;
    let generatingOffline = false;
    /* Order-record live sync state (see order sync section). */
    let ordersListOpen = false;
    let ordersRefreshTimer = null;
    let ordersWatchTimer = null;
    let ordersFetchInFlight = false;
    let ordersPollInFlight = false;
    let knownOrderIds = null;
    /* Rep orders list cache: id -> {u, row}; signature of the
       last rendered id+updated_at list, so the 2s refresh is a
       tiny id/updated_at query and re-renders only on change. */
    let repOrdersCache = {};
    let repOrdersSignature = '';
    /* Realtime (Phoenix websocket) state — see realtime block
       after history sync. Declared here because histIdleStatus
       and the polling gates read rtJoined. */
    let rtSocket = null;
    let rtJoined = false;
    let rtWanted = false;
    let rtJoinRef = null;
    let rtRefSeq = 0;
    let rtHeartbeatTimer = null;
    let rtHeartbeatRef = null;
    let rtReconnectTimer = null;
    let rtReconnectAttempts = 0;
    let rtJoinTimer = null;
    let rtSyncTimer = null;
    let rtSyncChangedIds = {};
    let rtSyncInsertId = null;
    let rtTokenTimer = null;
    let rtLastToken = '';
    let rtLastError = '';
    let lastOrdersWatchPollAt = 0;
    let lastOrdersListRefreshAt = 0;
    let lastHistLightAt = 0;
    /* Polling is the fallback: 2s normally, relaxed to 15s
       while the realtime socket is joined (events trigger an
       immediate incremental sync instead). */
    function rtPollIntervalMs() {
      return rtJoined ? 15000 : 2000;
    }

    const repError = (message, code) => {
      const error = new Error(message);
      error.repCode = code || 'error';
      return error;
    };
    const readStoredSession = () => {
      /* Remembered (localStorage) first, then tab-scoped. The
         source sets repRememberDevice so token rotation keeps
         persisting to the same place. */
      const sources = [
        [window.localStorage, true],
        [window.sessionStorage, false]
      ];
      for (const [storage, remembered] of sources) {
        for (const key of [EDITOR_SESSION_KEY, SESSION_KEY]) {
          try {
            const parsed = JSON.parse(
              storage.getItem(key) || 'null');
            if (parsed && parsed.access_token &&
                parsed.user && parsed.user.id) {
              /* Legacy tab-scoped sessions (from before the
                 checkbox existed) migrate to remembered on
                 restore; only an explicit uncheck ('0') keeps
                 sessionStorage-only behavior. */
              let flag = null;
              try {
                flag = window.localStorage
                  .getItem(REMEMBER_FLAG_KEY);
              } catch (_) {}
              repRememberDevice = remembered || flag !== '0';
              return parsed;
            }
          } catch (_) {}
        }
      }
      return null;
    };
    const storeSession = (auth, remember) => {
      if (typeof remember === 'boolean') {
        repRememberDevice = remember;
      }
      repSession = auth;
      session = auth;
      repSessionExpired = false;
      repAuthRetryAfter = 0;
      try {
        const keep = repRememberDevice
          ? window.localStorage : window.sessionStorage;
        const drop = repRememberDevice
          ? window.sessionStorage : window.localStorage;
        keep.setItem(SESSION_KEY, JSON.stringify(auth));
        keep.setItem(EDITOR_SESSION_KEY, JSON.stringify(auth));
        window.localStorage.setItem(REMEMBER_FLAG_KEY,
          repRememberDevice ? '1' : '0');
        drop.removeItem(SESSION_KEY);
        drop.removeItem(EDITOR_SESSION_KEY);
      } catch (_) {}
      /* Keep the realtime channel authenticated across token
         refreshes (access_token event) and schedule the next
         refresh before expiry. No-op until the socket exists. */
      try { rtOnSessionStored(auth); } catch (_) {}
    };
    /* Flip the page between customer view and rep mode in place.
       `isCustomerMode` is a top-level `let` in the page script, so it
       is assignable from here; applyCustomerModeUI() then toggles the
       body.customer-mode class that hides/shows every edit tool. */
    function setRepMode(on) {
      if (on && !repLoggedIn()) return false;
      repModeActive = Boolean(on);
      try { isCustomerMode = !repModeActive; } catch (_) {}
      try {
        if (repModeActive) {
          window.sessionStorage.setItem(
            'synergy_session_unlocked', 'true');
        } else {
          window.sessionStorage.removeItem('synergy_session_unlocked');
        }
      } catch (_) {}
      try {
        if (typeof applyCustomerModeUI === 'function') {
          applyCustomerModeUI();
        } else {
          document.body.classList.toggle(
            'customer-mode', !repModeActive);
        }
      } catch (_) {
        try {
          document.body.classList.toggle(
            'customer-mode', !repModeActive);
        } catch (__) {}
      }
      try {
        if (typeof buildCompanyTabs === 'function') buildCompanyTabs();
      } catch (_) {}
      try {
        if (typeof renderCatalog === 'function') renderCatalog();
      } catch (_) {}
      updateRepUI();
      if (repModeActive) {
        try { installCatalogHooks(); } catch (_) {}
        try {
          if (readPublishPending()) {
            /* Edits from an earlier (possibly offline) session are
               waiting: publish them once the loaded catalog matches
               the pending snapshot. */
            attemptPendingPublish();
          } else if (baselineCatalogText === null) {
            const snap = catalogSnapshot();
            if (snap) baselineCatalogText = snap.text;
          }
        } catch (_) {}
      }
      return repModeActive;
    }

    const clearStoredSession = () => {
      repSession = null;
      repVerified = false;
      repOfflineTrusted = false;
      stopOrderWatch();
      stopHistorySync();
      stopOrdersAutoRefresh();
      if (autoPublishTimer) {
        clearTimeout(autoPublishTimer);
        autoPublishTimer = null;
      }
      /* The pending-publish flag deliberately survives logout: the
         edits are still unpublished and the next verified login
         publishes them. */
      if (repModeActive) setRepMode(false);
      session = null;
      try {
        for (const storage of
            [window.sessionStorage, window.localStorage]) {
          storage.removeItem(SESSION_KEY);
          storage.removeItem(EDITOR_SESSION_KEY);
        }
        window.sessionStorage.removeItem('synergy_session_unlocked');
        window.localStorage.removeItem(REMEMBER_FLAG_KEY);
      } catch (_) {}
    };

    async function verifyRepAdmin(auth) {
      let response;
      try {
        /* v72: hard timeout — a hanging verify froze the rep
           login panel on «جارٍ التحقق…» forever (owner photo
           2026-12-18). syncFetch is hoisted in this scope. */
        response = await syncFetch(SB_URL +
          '/rest/v1/catalog_admins?select=user_id&user_id=eq.' +
          encodeURIComponent(auth.user.id), {
          headers: {
            apikey: SB_KEY,
            Authorization: 'Bearer ' + auth.access_token
          }
        }, 8000);
      } catch (_) {
        throw repError('تعذر الاتصال لفحص صلاحية المندوب ' +
          '(بطء أو انقطاع النت). ' +
          'تحقق من النت وحاول مجدداً.', 'network');
      }
      if (response.status === 401 || response.status === 403) {
        throw repError('انتهت صلاحية الجلسة.', 'expired');
      }
      if (!response.ok) {
        throw repError('تعذر فحص صلاحية المندوب (HTTP ' +
          response.status + '). حاول مجدداً.', 'network');
      }
      let rows = null;
      try { rows = await response.json(); } catch (_) {}
      if (!Array.isArray(rows) || !rows.length) {
        throw repError('كلمة المرور صحيحة، لكن هالحساب مو مضاف ' +
          'كمدير/مندوب للكتالوج، فما بيقدر يفتح وضع المندوب.',
          'not-admin');
      }
      return true;
    }

    /* === rep auth recovery start ===
       Owner screenshot 2026-12-13: rep still shown logged in,
       but order sync stuck on HTTP 401. Root cause: the access
       token expired (~1h) while the tab was hidden/asleep —
       proactive refresh timers are throttled then — and no REST
       sync path ever recovered from a 401: every 2s tick reused
       the dead token forever. Worse, a refresh that succeeded
       server-side but whose admin-verify then hit a network
       error was never stored, so the rotated (single-use)
       refresh token was lost and every later refresh failed.
       Fix: typed refresh results (network vs invalid), single-
       flight refresh shared by the proactive timer and 401
       handlers, store-before-verify so rotation always
       persists to both stored keys, one retry after a
       successful refresh, and a graceful terminal state
       («انتهت الجلسة، سجّل دخول المندوب من جديد») with polling
       stopped when the refresh token itself is dead. Local
       orders are never touched by any of this. */
    function refreshRepSessionDetailed(auth) {
      if (!auth || !auth.refresh_token) {
        return Promise.resolve({ auth: null, error: 'invalid' });
      }
      const token = auth.refresh_token;
      if (repRefreshInFlight &&
          repRefreshInFlight.token === token) {
        return repRefreshInFlight.promise;
      }
      const promise = (async () => {
        let response;
        try {
          response = await syncFetch(SB_URL +
            '/auth/v1/token?grant_type=refresh_token', {
            method: 'POST',
            headers: { apikey: SB_KEY,
              'Content-Type': 'application/json' },
            body: JSON.stringify({ refresh_token: token })
          }, 8000);
        } catch (_) { return { auth: null, error: 'network' }; }
        if (!response.ok) {
          /* 429/5xx are transient; 400/401/403 mean the refresh
             token is dead (revoked/rotated/reused) for good. */
          const transient = response.status === 429 ||
            response.status >= 500;
          return { auth: null,
            error: transient ? 'network' : 'invalid' };
        }
        let fresh = null;
        try { fresh = await response.json(); } catch (_) {}
        return (fresh && fresh.access_token &&
            fresh.user && fresh.user.id)
          ? { auth: fresh, error: '' }
          : { auth: null, error: 'invalid' };
      })();
      repRefreshInFlight = { token, promise };
      const clear = () => {
        if (repRefreshInFlight &&
            repRefreshInFlight.promise === promise) {
          repRefreshInFlight = null;
        }
      };
      promise.then(clear, clear);
      return promise;
    }
    async function refreshRepSession(auth) {
      const result = await refreshRepSessionDetailed(auth);
      return result.auth || null;
    }
    function expireRepSession() {
      if (repSessionExpired && !repVerified) return false;
      repSessionExpired = true;
      repAuthRetryAfter = Date.now() + 30000;
      /* Stops watch/history/realtime/orders polling, drops rep
         mode and the dead stored session. Local order record
         (localStorage/IndexedDB) is deliberately untouched. */
      clearStoredSession();
      try { updateRepUI(); } catch (_) {}
      const message =
        'انتهت الجلسة، سجّل دخول المندوب من جديد';
      try { histSetStatus(message); } catch (_) {}
      try { repStatus(message, true); } catch (_) {}
      try { repToast('⚠️ ' + message); } catch (_) {}
      try {
        const stamp =
          document.getElementById('synergyRepOrdersStamp');
        if (stamp) {
          stamp.textContent = '⚠️ ' + message;
        } else if (ordersListOpen) {
          const list =
            document.getElementById('synergyRepOrdersList');
          if (list) list.textContent = message;
        }
      } catch (_) {}
      return true;
    }
    /* Refresh the CURRENT session once (shared by concurrent
       401s and the proactive realtime timer), persist the
       rotated tokens before verifying, and expire gracefully
       only when the refresh token is definitively dead. A
       network failure keeps the session and backs off 30s. */
    function refreshRepSessionOnce() {
      if (repRefreshOnceInFlight) return repRefreshOnceInFlight;
      const startToken = repSession && repSession.refresh_token;
      const promise = (async () => {
        if (!repSession || !startToken) {
          expireRepSession();
          return { ok: false, error: 'invalid' };
        }
        const result =
          await refreshRepSessionDetailed(repSession);
        /* Logged out (or a different login) while refreshing:
           never store over it, never expire the new session. */
        if (!repSession ||
            repSession.refresh_token !== startToken) {
          return { ok: false, error: 'superseded' };
        }
        if (!result.auth) {
          if (result.error === 'network') {
            repAuthRetryAfter = Date.now() + 30000;
            return { ok: false, error: 'network' };
          }
          expireRepSession();
          return { ok: false, error: 'invalid' };
        }
        /* Rotation persisted to BOTH stored keys (and
           pushed to the realtime channel) before verify: a
           network blip in verify must not lose the new
           single-use refresh token. */
        storeSession(result.auth);
        try {
          await verifyRepAdmin(result.auth);
        } catch (error) {
          if (error && error.repCode === 'network') {
            /* Fresh token stored; RLS still enforces admin on
               every REST call. Keep syncing. */
            return { ok: true, error: 'network-verify' };
          }
          if (repSession &&
              repSession.access_token ===
                result.auth.access_token) {
            expireRepSession();
          }
          return { ok: false,
            error: (error && error.repCode) || 'invalid' };
        }
        return { ok: true, error: '' };
      })();
      repRefreshOnceInFlight = promise;
      const clear = () => {
        if (repRefreshOnceInFlight === promise) {
          repRefreshOnceInFlight = null;
        }
      };
      promise.then(clear, clear);
      return promise;
    }
    /* Authenticated orders/history REST fetch with 401
       recovery: refresh once, retry once. During the network
       backoff window a 401 is returned as-is without another
       refresh attempt, so ticks cannot hammer auth. */
    async function repAuthFetch(url, options, timeoutMs) {
      options = options || {};
      const build = () => Object.assign({}, options, {
        headers: Object.assign({}, options.headers || {}, {
          apikey: SB_KEY,
          Authorization: 'Bearer ' +
            ((repSession && repSession.access_token) || ''),
          /* Without this, fetch sends a string body as
             text/plain and PostgREST rejects EVERY history
             upsert (415) while GETs keep working — owner
             2026-12-13: site-orders list synced realtime but
             all 234 history orders stayed pending. The
             storefront insert always set it; this path did not. */
          ...(options.body
            ? { 'Content-Type': 'application/json' } : {})
        })
      });
      const response = await syncFetch(url, build(), timeoutMs);
      if (response.status !== 401 || !repVerified ||
          !repSession) {
        return response;
      }
      if (Date.now() < repAuthRetryAfter) return response;
      const refreshed = await refreshRepSessionOnce();
      if (!refreshed.ok) return response;
      const retry = await syncFetch(url, build(), timeoutMs);
      if (retry.status === 401) {
        /* Even a freshly refreshed, admin-verified token is
           rejected (revoked/clock skew): prompt re-login
           instead of looping on 401 every tick. */
        expireRepSession();
      }
      return retry;
    }
    /* === rep auth recovery end === */

    async function attemptRepLogin(email, password, remember) {
      const cleanEmail = String(email || '').trim();
      if (!cleanEmail || !password) {
        throw repError('أدخل البريد وكلمة المرور.', 'missing');
      }
      let response;
      try {
        /* v72: hard timeout so «جارٍ التحقق…» always ends with
           a clear message and the panel frees up. */
        response = await syncFetch(SB_URL +
          '/auth/v1/token?grant_type=password', {
          method: 'POST',
          headers: { apikey: SB_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleanEmail, password })
        }, 10000);
      } catch (_) {
        throw repError('تعذر الاتصال بخدمة تسجيل الدخول ' +
          '(انتهت المهلة أو النت بطيء). الموقع شغال كزبون، ' +
          'تحقق من النت وحاول مجدداً.', 'network');
      }
      let auth = {};
      try { auth = await response.json(); } catch (_) {}
      if (!response.ok) {
        const code = auth.error_code || auth.code || '';
        const msg = auth.msg || auth.message ||
          auth.error_description || '';
        if (code === 'email_not_confirmed' ||
            /email not confirmed/i.test(msg)) {
          throw repError('البريد الإلكتروني غير مؤكّد. أكّده من ' +
            'Supabase Authentication ثم أعد المحاولة.',
            'email-not-confirmed');
        }
        if (response.status === 400 ||
            /invalid login credentials/i.test(msg)) {
          throw repError('البريد أو كلمة المرور غير صحيحة.',
            'bad-credentials');
        }
        throw repError(msg ||
          ('تعذر تسجيل الدخول (HTTP ' + response.status + ').'),
          'auth-failed');
      }
      if (!auth.access_token || !auth.user || !auth.user.id) {
        throw repError('استجابة تسجيل الدخول غير مكتملة من Supabase.',
          'auth-failed');
      }
      /* A valid login alone grants nothing: the account must be in
         catalog_admins, exactly as admin.html requires. Nothing is
         stored unless this check passes. */
      await verifyRepAdmin(auth);
      storeSession(auth, remember !== false);
      repVerified = true;
      try { ensureCatalogLocked(); } catch (_) {}
      repOfflineTrusted = false;
      startOrderWatch();
      startHistorySync();
      setRepMode(true);
      /* Fresh login lifts the stop gate. */
      try {
        if (window.__synergyUnlockSite) {
          window.__synergyUnlockSite();
        }
      } catch (_) {}
      return auth;
    }

    function unlockSiteIfRepGate(verifyNetworkFailed) {
      /* v319: a stored token alone is NOT a login online.
         v323: offline, verification cannot run, so a
         remembered rep session (stored only after a verified
         login) opens locally; online the gate still lifts
         only after verifyRepAdmin passes / fresh login. */
      if (!window.__synergyAdminLoginRequired ||
          !(repVerified ||
            (repOfflineTrusted &&
              (verifyNetworkFailed || !navigator.onLine)))) return;
      try {
        if (window.__synergyUnlockSite) {
          window.__synergyUnlockSite();
        }
      } catch (_) {}
      closeRepPanel();
    }

    async function restoreRepSession() {
      const candidate = readStoredSession();
      if (!candidate) { updateRepUI(); return false; }
      /* Remembered device: turn rep mode on immediately from the
         stored session, before any network check, so reopening
         offline (or with an expired access token) keeps the
         owner logged in locally. Verification below still runs;
         a definitive not-admin / dead-refresh result clears it,
         a network failure keeps it and retries on 'online'. */
      if (repRememberDevice && !repVerified) {
        repSession = candidate;
        session = candidate;
        repOfflineTrusted = true;
        try { installCatalogHooks(); } catch (_) {}
        setRepMode(true);
        updateRepUI();
        unlockSiteIfRepGate();
      }
      try {
        await verifyRepAdmin(candidate);
        storeSession(candidate);
        repVerified = true;
        repOfflineTrusted = false;
        startOrderWatch();
        startHistorySync();
        /* Remembered device: land straight in rep mode. */
        if (repRememberDevice) setRepMode(true);
        updateRepUI();
        unlockSiteIfRepGate();
        try { installCatalogHooks(); } catch (_) {}
        try { attemptPendingPublish(); } catch (_) {}
        try { ensureCatalogLocked(); } catch (_) {}
        return true;
      } catch (error) {
        if (error.repCode === 'expired') {
          const refreshed =
            await refreshRepSessionDetailed(candidate);
          if (refreshed.auth) {
            /* Persist rotation BEFORE verify (see auth recovery
               block): if verify hits a network error, the new
               single-use refresh token must survive for the
               next restore attempt. Nothing is granted until
               verify passes (repVerified stays false). */
            storeSession(refreshed.auth);
            try {
              await verifyRepAdmin(refreshed.auth);
              repVerified = true;
              repOfflineTrusted = false;
              startOrderWatch();
              startHistorySync();
              if (repRememberDevice) setRepMode(true);
              updateRepUI();
              unlockSiteIfRepGate();
              try { installCatalogHooks(); } catch (_) {}
              try { attemptPendingPublish(); } catch (_) {}
        try { ensureCatalogLocked(); } catch (_) {}
              return true;
            } catch (refreshError) {
              if (refreshError.repCode !== 'network') {
                clearStoredSession();
              } /* network: keep offline-trusted rep mode */
              updateRepUI();
              unlockSiteIfRepGate(true);
              return false;
            }
          }
          if (refreshed.error === 'network') {
            /* Transient/offline: keep stored session + offline
               rep mode; refresh retries when net returns. */
            updateRepUI();
            unlockSiteIfRepGate(true);
            return false;
          }
          clearStoredSession();
          updateRepUI();
          return false;
        }
        if (error.repCode === 'not-admin') clearStoredSession();
        /* Network failure (offline reopen): keep the stored
           session and offline-trusted rep mode; verification
           reruns on 'online'. Cloud writes stay token-gated. */
        updateRepUI();
        unlockSiteIfRepGate(true);
        return false;
      }
    }

    async function repLogout() {
      const token = repSession && repSession.access_token;
      clearStoredSession();
      updateRepUI();
      closeRepPanel();
      if (token) {
        try {
          await syncFetch(SB_URL + '/auth/v1/logout', {
            method: 'POST',
            headers: {
              apikey: SB_KEY,
              Authorization: 'Bearer ' + token
            }
          }, 5000);
        } catch (_) {}
      }
      return true;
    }

    function goToRepEditor() {
      window.location.href =
        new URL('admin.html', window.location.href).href;
    }

    function repStatus(message, isError) {
      const el = document.getElementById('synergyRepStatus');
      if (!el) return;
      el.textContent = message || '';
      el.style.color = isError ? '#fca5a5' : '#a7f3d0';
    }
    function repToast(message) {
      try {
        if (typeof showToast === 'function') showToast(message);
      } catch (_) {}
    }

    /* ================= auto-publish rep edits =================
       Owner asked to skip the publish tap: edits made with the
       page's own rep tools publish themselves. Every catalog
       mutation in the page (hide/show, bulk hide, add/edit/delete,
       reorder, quick box price, quick offer badge, image change,
       backup import) ends in saveProductsList() with no argument,
       while system syncs (initial load, reset-to-default) pass
       true — verified against the page source. So we wrap that
       one function and, after a 2.5s debounce, publish through
       the same publishCatalogFromPage() path as the manual button
       (confirm skipped). Guards:
       - only when admin-verified AND rep mode is active;
       - catalog snapshot hash excludes order/cart fields
         (orderedQty, flavorQuantities, selectedFlavor), so cart
         or flavor taps never publish;
       - empty/unready catalog never publishes;
       - a pending flag in localStorage survives offline periods,
         tab closes and logout; it retries on 'online', on load
         (session restore) and on login, but only once the loaded
         catalog hash matches the pending snapshot, so a stale
         cloud-cache catalog can never overwrite the cloud and
         clear the flag by mistake. */
    function catalogSnapshot() {
      try {
        if (typeof currentProducts === 'undefined' ||
            !Array.isArray(currentProducts) ||
            !currentProducts.length) return null;
        /* v238: the publish payload carries exchangeRate too, so
           the snapshot must include it — otherwise a rate-only
           edit from the «تعديل الدولار» button looked like "no
           change" and never reached customers. */
        const rateNow = window.__synergyPublishRate();
        const text = JSON.stringify(
          { products: currentProducts, exchangeRate: rateNow },
          (key, value) =>
            (key === 'orderedQty' || key === 'flavorQuantities' ||
             key === 'selectedFlavor') ? undefined : value);
        let hash = 5381;
        for (let i = 0; i < text.length; i++) {
          hash = ((hash << 5) + hash + text.charCodeAt(i)) >>> 0;
        }
        return { text, hash: hash.toString(36) + ':' + text.length };
      } catch (_) { return null; }
    }
    function readPublishPending() {
      try {
        const parsed = JSON.parse(
          window.localStorage.getItem(PUBLISH_PENDING_KEY) || 'null');
        return (parsed && parsed.hash) ? parsed : null;
      } catch (_) { return null; }
    }
    function writePublishPending(hash) {
      try {
        window.localStorage.setItem(PUBLISH_PENDING_KEY,
          JSON.stringify({ hash, at: Date.now() }));
      } catch (_) {}
    }
    function clearPublishPending() {
      try {
        window.localStorage.removeItem(PUBLISH_PENDING_KEY);
      } catch (_) {}
    }
    async function publishWithAuthRecovery(report, options) {
      /* v210 root: publish was the only authenticated write with
         no expired-token recovery, so a stale access token made
         every auto-publish fail silently and edits never reached
         the cloud. Refresh first when expired; on failure refresh
         once and retry once. */
      const expMs = repSession && Number(repSession.expires_at) > 0
        ? Number(repSession.expires_at) * 1000 : 0;
      if (expMs && expMs < Date.now() + 60000) {
        await refreshRepSessionOnce();
      }
      let ok = await publishCatalogFromPage(report, options);
      if (!ok && repVerified && repSession &&
          Date.now() >= repAuthRetryAfter) {
        const refreshed = await refreshRepSessionOnce();
        if (refreshed.ok) {
          ok = await publishCatalogFromPage(report, options);
        }
      }
      return ok;
    }
    function scheduleAutoPublish() {
      if (!repLoggedIn() || !repModeActive) return false;
      const snap = catalogSnapshot();
      if (!snap) return false;
      if (baselineCatalogText !== null &&
          snap.text === baselineCatalogText) {
        const pending = readPublishPending();
        if (pending && pending.hash === snap.hash) {
          clearPublishPending();
        }
        return false;
      }
      writePublishPending(snap.hash);
      repStatus('⏳ تعديلات بانتظار النشر…');
      if (autoPublishTimer) clearTimeout(autoPublishTimer);
      autoPublishTimer = setTimeout(() => {
        autoPublishTimer = null;
        runAutoPublish(false);
      }, 2500);
      return true;
    }
    async function runAutoPublish(fromPendingRetry) {
      if (autoPublishInFlight) {
        autoPublishQueued = true;
        return false;
      }
      if (!repVerified) {
        /* Offline-trusted edit: keep it pending, publish after
           verification when the net returns. */
        const snap0 = catalogSnapshot();
        if (snap0) writePublishPending(snap0.hash);
        repStatus('📴 ما في نت — التعديلات محفوظة وبتننشر بس يرجع النت.');
        return false;
      }
      /* Fresh edits require rep mode; retrying an already-pending
         snapshot (made in rep mode earlier) may run in customer
         view after reconnect/restore, as the owner asked for
         sync-on-reconnect. */
      if (!repModeActive && !fromPendingRetry) return false;
      const snap = catalogSnapshot();
      if (!snap) return false;
      if (baselineCatalogText !== null &&
          snap.text === baselineCatalogText) {
        const pending = readPublishPending();
        if (pending && pending.hash === snap.hash) {
          clearPublishPending();
        }
        return false;
      }
      if (typeof navigator !== 'undefined' &&
          navigator.onLine === false) {
        writePublishPending(snap.hash);
        repStatus('📴 ما في نت — التعديلات محفوظة وبتننشر بس يرجع النت.');
        repToast('📴 تعديلات بانتظار النشر — بتننشر بس يرجع النت');
        return false;
      }
      autoPublishInFlight = true;
      writePublishPending(snap.hash);
      repStatus('⏳ جاري النشر…');
      repToast('⏳ جاري نشر التعديلات…');
      let ok = false;
      try {
        ok = await publishWithAuthRecovery(
          message => repStatus(message), { skipConfirm: true });
      } catch (_) { ok = false; }
      autoPublishInFlight = false;
      if (ok) {
        baselineCatalogText = snap.text;
        const now = catalogSnapshot();
        if (now && now.text === baselineCatalogText) {
          clearPublishPending();
          repStatus('✅ اننشرت التعديلات');
          repToast('✅ اننشرت التعديلات');
        } else {
          /* Another edit landed while publishing: publish again. */
          scheduleAutoPublish();
        }
      } else {
        writePublishPending(snap.hash);
        if (autoPublishTimer) clearTimeout(autoPublishTimer);
        autoPublishTimer = setTimeout(() => {
          autoPublishTimer = null;
          runAutoPublish(true);
        }, 30000);
        repStatus('⚠️ ما اننشرت التعديلات — بتنعاد المحاولة ' +
          'أوتوماتيك بس يرجع النت.', true);
        repToast('⚠️ ما اننشرت — بتنعاد أوتوماتيك');
      }
      if (autoPublishQueued) {
        autoPublishQueued = false;
        scheduleAutoPublish();
      }
      return ok;
    }
    /* v322: one-time cloud-catalog lock. The sealed payload
       (minBuild 322) only exists after a verified rep publish,
       so the first v322 rep session that sees an unsealed
       cloud catalog republishes it sealed — no owner tap, no
       data change. Guards: verified rep only, payload state
       actually known (loader/instant-sync flag), and the page
       catalog must be the full real one (>100 items, mostly
       visible after unsealing) so a stale/empty local copy
       can never overwrite the cloud. Retries briefly while
       the flag/session settle, then gives up until next open. */
    let catalogLockAttempted = false;
    function ensureCatalogLocked() {
      if (catalogLockAttempted) return false;
      let tries = 0;
      const attempt = () => {
        if (catalogLockAttempted) return;
        tries++;
        const minBuild = window.__synergyCatalogMinBuild;
        if (typeof minBuild === 'number' && minBuild >= 322) {
          catalogLockAttempted = true;
          return;
        }
        let ready = false;
        try {
          ready = repVerified &&
            typeof minBuild === 'number' &&
            typeof currentProducts !== 'undefined' &&
            Array.isArray(currentProducts) &&
            currentProducts.length > 100 &&
            currentProducts.filter(p => p && !p.isHidden)
              .length > 100;
        } catch (_) {}
        if (ready) {
          catalogLockAttempted = true;
          publishWithAuthRecovery(
            message => repStatus(message),
            { skipConfirm: true }).then(ok => {
              if (ok) {
                window.__synergyCatalogMinBuild = 322;
                const snap = catalogSnapshot();
                if (snap) baselineCatalogText = snap.text;
              } else {
                catalogLockAttempted = false;
              }
            }).catch(() => { catalogLockAttempted = false; });
          return;
        }
        if (tries < 20) setTimeout(attempt, 2000);
      };
      attempt();
      return true;
    }
    /* Publish a pending snapshot from an earlier session/offline
       period. The page may still be loading the locally-edited
       catalog from IndexedDB, so poll briefly until the loaded
       catalog hash matches the pending one; never publish a
       mismatched (possibly stale) catalog in its place. */
    function attemptPendingPublish() {
      if (!repVerified || pendingRetryActive) return false;
      const pending = readPublishPending();
      if (!pending) return false;
      pendingRetryActive = true;
      let tries = 0;
      const check = () => {
        if (!repVerified || !readPublishPending()) {
          pendingRetryActive = false;
          return;
        }
        const snap = catalogSnapshot();
        if (snap && snap.hash === pending.hash) {
          pendingRetryActive = false;
          runAutoPublish(true);
          return;
        }
        tries++;
        if (tries > 24) {
          pendingRetryActive = false;
          repStatus('⚠️ عندك تعديلات ما اننشرت بعد — افتح وضع ' +
            'المندوب وكبس «نشر التعديلات».', true);
          repToast('⚠️ عندك تعديلات ما اننشرت بعد');
          return;
        }
        setTimeout(check, 500);
      };
      check();
      return true;
    }
    function onCatalogSaved(isSystemSync) {
      if (isSystemSync) return;
      scheduleAutoPublish();
    }
    function installCatalogHooks() {
      if (!catalogHookInstalled) {
        try {
          const original = (typeof saveProductsList === 'function')
            ? saveProductsList : null;
          if (original && original.__synergyAutoPublishHook) {
            catalogHookInstalled = true;
          } else if (original) {
            const wrapper = function (...args) {
              const result = original.apply(this, args);
              try { onCatalogSaved(args[0]); } catch (_) {}
              return result;
            };
            wrapper.__synergyAutoPublishHook = true;
            saveProductsList = wrapper;
            catalogHookInstalled = true;
          }
        } catch (_) { /* page without the function: manual publish */ }
      }
      return catalogHookInstalled;
    }

    /* ================= offline copy from rep panel =================
       Same generator as admin.html, reusing its exact template:
       the template (~63KB) is fetched from admin.html on demand
       instead of being duplicated into this file, which every
       customer downloads. Products/images come from the page's
       currentProducts; only the public publishable key is embedded
       (for order sync after the owner logs in inside the file). */
    function offlineBlobToDataUrl(blob) {
      if (typeof FileReader !== 'undefined') {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () =>
            reject(new Error('تعذر قراءة الصورة'));
          reader.readAsDataURL(blob);
        });
      }
      return blob.arrayBuffer().then(buffer => {
        const bytes = new Uint8Array(buffer);
        let binary = '';
        for (let i = 0; i < bytes.length; i += 8192) {
          binary += String.fromCharCode.apply(
            null, bytes.subarray(i, i + 8192));
        }
        return 'data:' + (blob.type || 'application/octet-stream') +
          ';base64,' + btoa(binary);
      });
    }
    function offlineCompressImage(src) {
      return new Promise(resolve => {
        let canvas;
        try {
          if (typeof Image === 'undefined') { resolve(null); return; }
          canvas = document.createElement('canvas');
          if (!canvas.getContext || !canvas.getContext('2d')) {
            resolve(null); return;
          }
        } catch (_) { resolve(null); return; }
        const img = new Image();
        const timer = setTimeout(() => resolve(null), 8000);
        img.onload = () => {
          clearTimeout(timer);
          try {
            const maxDim = 480;
            const scale = Math.min(1, maxDim /
              Math.max(img.naturalWidth, img.naturalHeight));
            canvas.width = Math.max(
              1, Math.round(img.naturalWidth * scale));
            canvas.height = Math.max(
              1, Math.round(img.naturalHeight * scale));
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            let out = canvas.toDataURL('image/webp', 0.75);
            if (!out.startsWith('data:image/webp')) {
              out = canvas.toDataURL('image/jpeg', 0.75);
            }
            resolve(out && out.startsWith('data:image/') ? out : null);
          } catch (_) { resolve(null); }
        };
        img.onerror = () => { clearTimeout(timer); resolve(null); };
        img.src = src;
      });
    }
    async function offlineEmbedImage(ref) {
      if (!ref || typeof ref !== 'string') return '';
      if (ref.startsWith('data:')) {
        if (ref.length <= 60000) return ref;
        return (await offlineCompressImage(ref)) || ref;
      }
      const url = new URL(ref, window.location.href).href;
      const res = await fetch(url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const blob = await res.blob();
      let objectUrl = null;
      try {
        if (typeof URL.createObjectURL === 'function') {
          objectUrl = URL.createObjectURL(blob);
          const compressed = await offlineCompressImage(objectUrl);
          if (compressed) return compressed;
        }
      } catch (_) { /* fall through to original */ }
      finally {
        if (objectUrl && URL.revokeObjectURL) {
          URL.revokeObjectURL(objectUrl);
        }
      }
      return offlineBlobToDataUrl(blob);
    }
    const offlineBoxQty = p => {
      if (Number(p.customBoxQty) > 0) return Number(p.customBoxQty);
      const m = String(p.pack || '')
        .match(/(?:العلبة|الرزمة|الكيس|الطرد)\s*:\s*(\d+)/);
      if (m) return parseInt(m[1], 10);
      if (Number(p.piecesBox) > 0) return Number(p.piecesBox);
      return Number(p.minSaleQty) > 1 ? Number(p.minSaleQty) : 1;
    };
    const offlineBoxPrice = p => {
      if (Number(p.customBoxPriceUSD) > 0) {
        return Number(p.customBoxPriceUSD);
      }
      if (Number(p.priceBox) > 0) return Number(p.priceBox);
      return offlineBoxQty(p) * (Number(p.unitPriceUSD) || 0);
    };
    async function generateOfflineCopy() {
      if (!repVerified) {
        repStatus('سجّل دخول المندوب أولاً.', true);
        return false;
      }
      if (generatingOffline) return false;
      if (typeof currentProducts === 'undefined' ||
          !Array.isArray(currentProducts)) {
        repStatus('بيانات الكتالوج غير جاهزة.', true);
        return false;
      }
      const visible = currentProducts.filter(p => p && !p.isHidden);
      if (!visible.length) {
        repStatus('ما في مواد ظاهرة لعمل نسخة أوفلاين منها.', true);
        return false;
      }
      generatingOffline = true;
      const btn = document.getElementById('synergyRepOffline');
      const originalLabel = btn ? btn.textContent : '';
      if (btn) {
        btn.disabled = true;
        btn.textContent = '⏳ جارٍ تجهيز النسخة الأوفلاين...';
      }
      try {
        repStatus('⏳ جارٍ تجهيز النسخة الأوفلاين...');
        const adminUrl = new URL('admin.html',
          window.location.href).href;
        const adminRes = await fetch(adminUrl);
        if (!adminRes.ok) {
          throw new Error('تعذر جلب قالب النسخة الأوفلاين (HTTP ' +
            adminRes.status + ')');
        }
        const adminHtml = await adminRes.text();
        const match = adminHtml.match(
          /<script type="text\/plain" id="offlineTemplate">([\s\S]*?)<\/script>/);
        const template = match ? match[1] : '';
        if (!template || !template.includes('__OFFLINE_DATA_JSON__')) {
          throw new Error('قالب النسخة الأوفلاين غير موجود.');
        }
        const refs = new Set();
        visible.forEach(p => {
          if (p.image) refs.add(p.image);
          if (p.flavorImages) {
            Object.values(p.flavorImages)
              .forEach(v => { if (v) refs.add(v); });
          }
        });
        const refList = [...refs];
        const embedded = new Map();
        let done = 0, failures = 0, cursor = 0;
        const worker = async () => {
          while (cursor < refList.length) {
            const ref = refList[cursor++];
            try { embedded.set(ref, await offlineEmbedImage(ref)); }
            catch (_) { embedded.set(ref, ''); failures++; }
            done++;
            if (done % 5 === 0 || done === refList.length) {
              repStatus('جارٍ تجهيز الصور ' + done + '/' +
                refList.length + ' ...');
            }
          }
        };
        await Promise.all(Array.from(
          { length: Math.min(4, refList.length || 1) }, worker));
        const offlineProducts = visible.map(p => {
          const flavorImages = {};
          if (p.flavorImages) {
            Object.entries(p.flavorImages).forEach(([flavor, ref]) => {
              if (ref && embedded.get(ref)) {
                flavorImages[flavor] = embedded.get(ref);
              }
            });
          }
          return {
            id: String(p.id),
            name: p.name || '',
            brand: p.brand || p.category || 'عام',
            code: p.code || '',
            pack: p.pack || '',
            unitPriceUSD: Number(p.unitPriceUSD) || 0,
            boxPriceUSD: offlineBoxPrice(p),
            boxQty: offlineBoxQty(p),
            minSaleQty: Number(p.minSaleQty) || 1,
            flavors: Array.isArray(p.flavors) ? p.flavors : [],
            flavorImages,
            offerBadge: p.offerBadge || '',
            offerStyle: p.offerStyle || 'fire',
            orderUnitMode: p.orderUnitMode || 'piece',
            image: p.image ? (embedded.get(p.image) || '') : ''
          };
        });
        let rate = RATE_DEFAULT;
        try {
          if (typeof exchangeRate !== 'undefined' &&
              Number(exchangeRate) > 0) rate = Number(exchangeRate);
        } catch (_) {}
        const data = {
          products: offlineProducts,
          generatedAt: new Date().toISOString(),
          publishedAt: '',
          defaultRate: rate,
          sync: { url: SB_URL, key: SB_KEY }
        };
        const json = JSON.stringify(data)
          .replace(/</g, '\\u003c').replace(/>/g, '\\u003e')
          .replace(/&/g, '\\u0026')
          .replace(/\u2028/g, '\\u2028')
          .replace(/\u2029/g, '\\u2029');
        const html = template
          .replace('__OFFLINE_DATA_JSON__', () => json)
          .split('<\\/script>').join('</' + 'script>');
        const blob = new Blob([html],
          { type: 'text/html;charset=utf-8' });
        const stamp = new Date().toISOString().slice(0, 10);
        const filename = 'synergy-catalog-offline-' + stamp + '.html';
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        if (a.remove) a.remove();
        setTimeout(() => {
          if (URL.revokeObjectURL) URL.revokeObjectURL(url);
        }, 4000);
        const sizeMB = (blob.size / 1048576).toFixed(2);
        repStatus('⬇️ نزلت النسخة الأوفلاين ✓ ' +
          offlineProducts.length + ' مادة، حجم الملف ' + sizeMB +
          ' ميغابايت.' + (failures
            ? ' ⚠️ ' + failures + ' صورة ما قدرت تنزل وانتركت فاضية.'
            : '') + ' افتح الملف وبيشتغل بدون نت، وسجّل دخولك ' +
          'فيه مرة وحدة ليتزامن سجل الطلبات بس يرجع النت.');
        repToast('⬇️ نزلت النسخة الأوفلاين');
        return true;
      } catch (error) {
        repStatus('تعذر إنشاء النسخة الأوفلاين: ' +
          (error.message || 'خطأ غير معروف') +
          ' — جرّب من محرر الإدارة.', true);
        return false;
      } finally {
        generatingOffline = false;
        if (btn) {
          btn.disabled = false;
          btn.textContent = originalLabel;
        }
      }
    }
    function updateRepUI() {
      if (repButton) {
        const label = repLoggedIn()
          ? '🧑‍💼 وضع المندوب' : '🔐 دخول المندوب';
        if (repButton.textContent !== label) {
          repButton.textContent = label;
        }
        const ttl = repLoggedIn()
          ? 'أنت مسجل كمندوب — افتح وضع المندوب'
          : 'دخول المندوب / الإدارة';
        if (repButton.title !== ttl) repButton.title = ttl;
      }
      const loginView = document.getElementById('synergyRepLoginView');
      const sessionView =
        document.getElementById('synergyRepSessionView');
      if (loginView) loginView.style.display =
        repVerified ? 'none' : 'block';
      if (sessionView) sessionView.style.display =
        repVerified ? 'block' : 'none';
      const who = document.getElementById('synergyRepWho');
      if (who && repLoggedIn() && repSession && repSession.user) {
        who.textContent = 'مسجل كمندوب' +
          (repSession.user.email ? ': ' + repSession.user.email : '') +
          (repModeActive ? ' — وضع المندوب مفعّل' :
            ' — عم تعرض وضع الزبون') +
          (repOfflineTrusted && !repVerified
            ? ' (أوفلاين — الجلسة محفوظة)' : '');
      }
      const toggle = document.getElementById('synergyRepToggle');
      if (toggle) {
        const label = repModeActive
          ? '👁️ عرض وضع الزبون' : '🧑‍💼 تفعيل وضع المندوب';
        if (toggle.textContent !== label) {
          toggle.textContent = label;
        }
      }
    }
    function openRepPanel() {
      if (!repOverlay) return;
      updateRepUI();
      if (ordersListOpen && repVerified) {
        refreshRepOrders();
        startOrdersAutoRefresh();
      }
      if (repVerified && typeof syncHistory === 'function') {
        try { syncHistory('panel-open'); } catch (_) {}
      }
      repStatus('');
      /* v333: pre-mint a spare share token while the panel is
         open so the share tap stays synchronous. */
      if (repVerified && window.__synergyMintSpareShare &&
          !window.__synergySpareShareToken) {
        try { window.__synergyMintSpareShare(); } catch (_) {}
      }
      repOverlay.classList.add('active');
      if (!repLoggedIn()) {
        const email = document.getElementById('synergyRepEmail');
        if (email) setTimeout(() => email.focus(), 50);
      }
    }
    function closeRepPanel() {
      /* While the secret-link gate is locked, the login
         panel is the only way in — closing it would strand
         the rep on the stop page. */
      if (window.__synergyAdminLoginRequired &&
          !repVerified) return;
      if (repOverlay) repOverlay.classList.remove('active');
      stopOrdersAutoRefresh();
    }
    /* ================= order record live sync =================
       Owner: "السجل ما عم يزامن بسرعة". Diagnosis: the customer
       insert already fires immediately on the send tap (write-ahead
       queue + keepalive fetch, no debounce), so arrival in the DB
       is as fast as the customer's connection. The perceived delay
       was on the rep side: this list fetched once when opened and
       never updated, with no new-order signal. Fix:
       - list auto-refreshes every 2s while open (and on return
         to the tab / back online), with «آخر تحديث HH:MM:SS» and
         a manual 🔄 تحديث button;
       - a light 2s poll (id/created_at/customer_name/source,
         limit 5) while a verified admin session exists toasts
         «🔔 طلب جديد» when a new order id appears, and refreshes
         the open list immediately. Stops on logout; first poll
         only seeds known ids (no toast for old orders).
       Polling stays as fallback (2s, relaxed to 15s while the
       realtime socket below is joined — owner asked for true
       instant updates 2026-12-13). Site must be open for the
       toast — there is no push channel. */
    const ORDERS_LIST_REFRESH_MS = 2000;
    const ORDERS_WATCH_MS = 2000;
    /* Every sync fetch gets a hard timeout: on a slow mobile
       network a hanging fetch used to block the in-flight guard
       forever, freezing the status on «⏳ عم يزامن» and stopping
       all later ticks (2026-12-13). Abort + race fallback. */
    function syncFetch(url, options, timeoutMs) {
      options = options || {};
      const ms = timeoutMs || 8000;
      let controller = null;
      try {
        if (typeof AbortController !== 'undefined') {
          controller = new AbortController();
          options = Object.assign({}, options,
            { signal: controller.signal });
        }
      } catch (_) { controller = null; }
      let timer = null;
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => {
          try { if (controller) controller.abort(); } catch (_) {}
          reject(new Error('انتهت مهلة الاتصال'));
        }, ms);
      });
      return Promise.race([fetch(url, options), timeout])
        .finally(() => { if (timer) clearTimeout(timer); });
    }
    function ordersAuthHeaders() {
      return {
        apikey: SB_KEY,
        Authorization: 'Bearer ' +
          ((repSession && repSession.access_token) || '')
      };
    }
    async function fetchRepOrders(select, limit) {
      const response = await repAuthFetch(SB_URL +
        '/rest/v1/orders?select=' + select +
        '&deleted=eq.false&order=created_at.desc&limit=' + limit, {}, 8000);
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const rows = await response.json();
      return Array.isArray(rows) ? rows : [];
    }
    function ordersTimeLabel(date) {
      try {
        return date.toLocaleTimeString('ar', { hour12: false });
      } catch (_) {
        return date.toTimeString().slice(0, 8);
      }
    }
    function renderRepOrders(list, rows, errorMessage) {
      list.innerHTML = '';
      const head = document.createElement('div');
      head.style.cssText = 'display:flex;align-items:center;' +
        'justify-content:space-between;gap:8px;margin:2px 0 6px';
      const stamp = document.createElement('span');
      stamp.id = 'synergyRepOrdersStamp';
      stamp.style.cssText = 'font-size:0.78rem;color:#94a3b8;' +
        'font-weight:700';
      stamp.textContent = errorMessage
        ? '⚠️ تعذر التحديث: ' + errorMessage
        : 'آخر تحديث ' + ordersTimeLabel(new Date());
      const refreshBtn = document.createElement('button');
      refreshBtn.type = 'button';
      refreshBtn.id = 'synergyRepOrdersRefresh';
      refreshBtn.textContent = '🔄 تحديث';
      refreshBtn.style.cssText = 'border:1.5px solid #334155;' +
        'background:transparent;color:#e2e8f0;border-radius:9px;' +
        'padding:5px 12px;font:inherit;font-size:0.8rem;' +
        'font-weight:800;cursor:pointer';
      refreshBtn.addEventListener('click', () => {
        refreshRepOrders();
      });
      head.appendChild(stamp);
      head.appendChild(refreshBtn);
      list.appendChild(head);
      if (!rows || !rows.length) {
        const empty = document.createElement('div');
        empty.textContent = 'ما في طلبات بالسجل بعد. طلبات ' +
          'الزباين من الموقع بتظهر هون بس يكبسوا إرسال.';
        list.appendChild(empty);
        return;
      }
      rows.forEach(order => {
        const lines = Array.isArray(order.lines) ? order.lines : [];
        const pieces = lines.reduce((sum, line) =>
          sum + (Number(line.qty) || 0), 0);
        const row = document.createElement('div');
        row.style.cssText = 'padding:8px 10px;margin:6px 0;' +
          'background:#0b1120;border:1px solid #334155;' +
          'border-radius:10px;font-size:0.82rem;line-height:1.7';
        const when = (() => {
          try {
            return new Date(order.created_at)
              .toLocaleString('ar');
          } catch (_) { return order.created_at || ''; }
        })();
        const histMeta = lines[0] && lines[0]._synergyLocal;
        row.textContent =
          (histMeta && histMeta.origin === 'rep-history'
            ? '📜 السجل'
            : order.source === 'storefront' ? '🌐 الموقع' :
              '📴 أوفلاين') + ' · ' +
          (order.customer_name || 'زبون بدون اسم') + ' · ' +
          when + ' · ' + lines.length + ' صنف · ' +
          pieces + ' قطعة · $' +
          Number(order.total_usd || 0).toFixed(2) + ' · ' +
          Number(order.total_syp || 0).toLocaleString('en-US') +
          ' ل.س';
        list.appendChild(row);
      });
    }
    async function fetchRepOrderRowsByIds(ids) {
      if (!ids.length) return [];
      const quoted = ids.map(id =>
        '"' + String(id).replace(/"/g, '') + '"').join(',');
      const response = await repAuthFetch(SB_URL +
        '/rest/v1/orders?select=*&id=in.(' +
        encodeURIComponent(quoted) + ')', {}, 20000);
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const rows = await response.json();
      return Array.isArray(rows) ? rows : [];
    }
    async function refreshRepOrders() {
      const list = document.getElementById('synergyRepOrdersList');
      if (!list || !ordersListOpen) return false;
      if (!repVerified || !repSession || !repSession.access_token) {
        list.textContent = 'سجّل دخول المندوب أولاً.';
        return false;
      }
      if (ordersFetchInFlight) return false;
      ordersFetchInFlight = true;
      try {
        /* Incremental: tiny id/updated_at probe first; full rows
           (with lines jsonb) only for new/changed ids, and no
           DOM re-render at all when nothing changed. */
        const probe = await fetchRepOrders('id,updated_at', 50);
        const signature = probe.map(row =>
          row.id + '@' + (row.updated_at || '')).join('|');
        if (signature === repOrdersSignature &&
            document.getElementById('synergyRepOrdersStamp')) {
          const stamp =
            document.getElementById('synergyRepOrdersStamp');
          const label = 'آخر تحديث ' +
            ordersTimeLabel(new Date());
          if (stamp.textContent !== label) {
            stamp.textContent = label;
          }
          return true;
        }
        const needIds = probe.filter(row => {
          const cached = repOrdersCache[String(row.id)];
          return !cached || cached.u !== (row.updated_at || '');
        }).map(row => String(row.id));
        const fetched = await fetchRepOrderRowsByIds(needIds);
        fetched.forEach(row => {
          repOrdersCache[String(row.id)] =
            { u: row.updated_at || '', row };
        });
        const nextCache = {};
        const rows = [];
        probe.forEach(entry => {
          const cached = repOrdersCache[String(entry.id)];
          if (cached) {
            nextCache[String(entry.id)] = cached;
            rows.push(cached.row);
          }
        });
        repOrdersCache = nextCache;
        repOrdersSignature = signature;
        if (knownOrderIds) {
          rows.forEach(row => knownOrderIds.add(String(row.id)));
        }
        renderRepOrders(list, rows, '');
        return true;
      } catch (error) {
        /* Keep whatever is already shown; only the stamp reports
           the failure so a flaky connection doesn't blank the
           record the owner is reading. */
        const stamp =
          document.getElementById('synergyRepOrdersStamp');
        if (repSessionExpired) {
          const message =
            'انتهت الجلسة، سجّل دخول المندوب من جديد';
          if (stamp) stamp.textContent = '⚠️ ' + message;
          else list.textContent = message;
        } else if (stamp) {
          stamp.textContent = '⚠️ تعذر التحديث: ' + error.message;
        } else {
          renderRepOrders(list, [], error.message);
        }
        return false;
      } finally {
        ordersFetchInFlight = false;
      }
    }
    function startOrdersAutoRefresh() {
      stopOrdersAutoRefresh();
      if (!ordersListOpen || !repVerified) return;
      ordersRefreshTimer = setInterval(() => {
        if (document.hidden) return;
        /* Auth backoff: a dead/refreshing token must not be
           retried every 2s tick. Manual 🔄 still works. */
        if (Date.now() < repAuthRetryAfter) return;
        if (Date.now() - lastOrdersListRefreshAt <
            rtPollIntervalMs() - 250) return;
        lastOrdersListRefreshAt = Date.now();
        refreshRepOrders();
      }, ORDERS_LIST_REFRESH_MS);
    }
    function stopOrdersAutoRefresh() {
      if (ordersRefreshTimer) {
        clearInterval(ordersRefreshTimer);
        ordersRefreshTimer = null;
      }
    }
    async function pollNewOrders() {
      if (!repVerified || !repSession ||
          !repSession.access_token || document.hidden ||
          ordersPollInFlight) return false;
      if (Date.now() < repAuthRetryAfter) return false;
      if (Date.now() - lastOrdersWatchPollAt <
          rtPollIntervalMs() - 250) return false;
      lastOrdersWatchPollAt = Date.now();
      ordersPollInFlight = true;
      try { return await pollNewOrdersInner(); }
      finally { ordersPollInFlight = false; }
    }
    async function pollNewOrdersInner() {
      let rows;
      try {
        rows = await fetchRepOrders(
          'id,created_at,customer_name,source', 5);
      } catch (_) { return false; }
      const ids = rows.map(row => String(row.id));
      if (!knownOrderIds) {
        knownOrderIds = new Set(ids);
        return true;
      }
      const fresh = rows.filter(row =>
        !knownOrderIds.has(String(row.id)));
      ids.forEach(id => knownOrderIds.add(id));
      if (fresh.length) {
        const newest = fresh[0];
        repToast('🔔 طلب جديد ' +
          (newest.source === 'storefront' ? 'من الموقع' :
            'أوفلاين') + ': ' +
          (newest.customer_name || 'زبون بدون اسم') +
          (fresh.length > 1
            ? ' (+' + (fresh.length - 1) + ' طلبات تانية)' : ''));
        /* v371 #21: sound+vibration beside the visual toast */
        try {
          if (typeof window.__synergyNewOrderAlert371 ===
              'function') window.__synergyNewOrderAlert371();
        } catch (_) {}
        if (ordersListOpen) refreshRepOrders();
      }
      return true;
    }
    function startOrderWatch() {
      stopOrderWatch();
      if (!repVerified) return;
      pollNewOrders();
      ordersWatchTimer = setInterval(pollNewOrders, ORDERS_WATCH_MS);
    }
    function stopOrderWatch() {
      if (ordersWatchTimer) {
        clearInterval(ordersWatchTimer);
        ordersWatchTimer = null;
      }
      knownOrderIds = null;
    }
    try {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden || !repVerified) return;
        pollNewOrders();
        if (ordersListOpen) refreshRepOrders();
      });
      window.addEventListener('online', () => {
        if (!repVerified) return;
        pollNewOrders();
        if (ordersListOpen) refreshRepOrders();
      });
    } catch (_) {}
    async function toggleRepOrders() {
      const list = document.getElementById('synergyRepOrdersList');
      if (!list) return;
      if (ordersListOpen) {
        ordersListOpen = false;
        list.style.display = 'none';
        stopOrdersAutoRefresh();
        return;
      }
      ordersListOpen = true;
      list.style.display = 'block';
      if (!repVerified || !repSession || !repSession.access_token) {
        list.textContent = 'سجّل دخول المندوب أولاً.';
        return;
      }
      list.textContent = '⏳ جارٍ تحميل سجل الطلبات…';
      await refreshRepOrders();
      startOrdersAutoRefresh();
    }

    /* ================= full order-history sync =================
       Owner: "بدي سجل كلو يتزامن" — the WHOLE record, not just
       storefront orders. The page's own history (ordersHistoryList,
       localStorage synergy_orders_history_log_v1 + IndexedDB mirror;
       0 current + 225 completed on his phone) was per-device only,
       while synced orders lived in Supabase public.orders and only
       showed in the rep-panel 📚 list. Now, for a verified admin:
       - every local order (current + completed) pushes to
         public.orders by id (upsert, chunked 50, idempotent);
       - remote rows (storefront 🌐 / offline 📴 / other devices'
         history) merge INTO the local record, deduped by id;
       - deletions propagate both ways via the deleted tombstone;
       - edits/completion/rename sync, last-write-wins on
         updated_at vs the local _syncUpdatedAt stamp;
       - auto-sync on login/session-restore, history-modal open,
         local mutation (saveOrderHistoryToStorage hook, debounced),
         back-online, and a 60s light check while verified.
       Mapping (orders table: source check allows only
       'storefront'/'offline', lines jsonb 1..500 items <=64KB, no
       payload column): local-history orders use source='offline'
       with the full order-level payload (isCompleted, completedAt,
       totals, createdAt string, ...) in lines[0]._synergyLocal —
       extra line fields are ignored by admin/rep renderers, piece
       counts and line counts stay correct. Items keep every field
       plus qty=orderedQty. Remote rows without that meta are
       synthesized into local orders marked _syncSource.
       Safety: merge-only (pull failure never wipes local), local
       history backed up once before first merge, customers who
       never log in trigger and see nothing. */
    /* === history sync start === */
    const HIST_STORAGE_KEY = 'synergy_orders_history_log_v1';
    const HIST_STATE_KEY = 'synergy_history_sync_state_v1';
    const HIST_TOMB_KEY = 'synergy_history_tombstones_v1';
    const HIST_BACKUP_KEY =
      'synergy_orders_history_backup_before_sync_v1';
    const HIST_SYNC_DEBOUNCE_MS = 300;
    const HIST_LIGHT_CHECK_MS = 2000;
    let histHookInstalled = false;
    let histModalHookInstalled = false;
    let histSnapshot = null;
    let histSuppressHook = false;
    let histSyncInFlight = false;
    let histSyncQueued = false;
    let histSyncTimer = null;
    let histLightTimer = null;
    let histLightInFlight = false;
    let histStatusText = '';
    let histLastError = null;
    let histLastSuccessAt = 0;
    let histFailStreak = 0;
    let histNextRetryAt = 0;
    function histNoteFailure(error) {
      histFailStreak++;
      histLastError = {
        message: (error && error.message) || String(error || ''),
        at: Date.now()
      };
      const backoff = Math.min(30000,
        2000 * Math.pow(2, histFailStreak - 1));
      histNextRetryAt = Date.now() + backoff;
      if (repSessionExpired) {
        /* Terminal auth state wins over the generic retry
           status (the 401 that expired the session also lands
           here via syncHistory's catch). */
        histSetStatus(
          'انتهت الجلسة، سجّل دخول المندوب من جديد');
        return;
      }
      let pendingNote = '';
      try {
        const pending = histPendingCount();
        if (pending) {
          pendingNote = ' — ' + pending + ' بانتظار المزامنة';
        }
      } catch (_) {}
      histSetStatus('⚠️ تعذّرت مزامنة السجل' +
        (histLastError.message
          ? ' (' + histLastError.message + ')' : '') +
        pendingNote +
        ' — الطلبات محفوظة على الجهاز، عم يعيد المحاولة');
    }
    function histNoteSuccess() {
      histFailStreak = 0;
      histNextRetryAt = 0;
      histLastSuccessAt = Date.now();
    }
    function histShowDiagnostic() {
      const fmt = ms => ms
        ? ordersTimeLabel(new Date(ms)) : '—';
      const msg = 'آخر مزامنة ناجحة: ' +
        fmt(histLastSuccessAt ||
          histReadState().lastSyncAt) +
        (histLastError
          ? ' · آخر خطأ ' + fmt(histLastError.at) + ': ' +
            histLastError.message
          : ' · ما في أخطاء مسجلة');
      try {
        if (typeof repToast === 'function') repToast(msg);
        else if (typeof alert === 'function') alert(msg);
      } catch (_) {}
    }
    let histLoaded = false;
    let histLoadTries = 0;
    /* Explicit-delete intent only. Absence from the local list is
       NEVER a deletion by itself: a device that has not pulled an
       order yet, a stale/reloaded list, or a merge race must not
       tombstone orders created elsewhere (2026-12-13 incident:
       today's orders vanished from both devices). Only ids marked
       here by the page's own delete/clear actions may tombstone. */
    const histExplicitDeletes = {};
    function histMarkExplicitDelete(ids) {
      const expires = Date.now() + 2 * 60 * 1000;
      (Array.isArray(ids) ? ids : [ids]).forEach(id => {
        if (id != null) histExplicitDeletes[String(id)] = expires;
      });
    }
    function histIsExplicitDelete(id) {
      const expires = histExplicitDeletes[String(id)] || 0;
      if (expires && expires > Date.now()) return true;
      delete histExplicitDeletes[String(id)];
      return false;
    }
    /* Tombstones persisted by the pre-guard build may be bogus
       absence-deletions; drop them once so they cannot delete
       anything on the next sync. Genuine explicit deletes made
       after this build recreate their tombstones. */
    function histGuardLegacyTombstones() {
      try {
        if (window.localStorage.getItem(
            'synergy_history_tomb_guard_v1')) return;
        window.localStorage.removeItem(HIST_TOMB_KEY);
        histTombCache = {};
        window.localStorage.setItem(
          'synergy_history_tomb_guard_v1', '1');
      } catch (_) {}
    }

    function histLocalList() {
      try {
        return (typeof ordersHistoryList !== 'undefined' &&
          Array.isArray(ordersHistoryList))
          ? ordersHistoryList : null;
      } catch (_) { return null; }
    }
    /* Canonical hash: the local order and its round-trip through
       the orders table (histLocalToRow -> histRowToLocal) must
       hash IDENTICALLY, or every pulled/pushed order looks
       locally changed forever and pending never clears (owner
       screenshot 2026-12-13 21:01: 234 pending, stamp frozen).
       The round-trip drops unknown fields, turns undefined into
       null/false/0 defaults, adds _syncSource/_syncPhone, and
       rewrites item qty<->orderedQty, so hashing the raw local
       object can never match the reconstructed copy. Hash the
       canonical projection instead, with sorted keys (key order
       differs between page-built and reconstructed orders) and
       sync-only stamps stripped. Unfit orders (no items /
       oversized) fall back to the canonical raw form. */
    function histStableText(value, top) {
      if (value === null || value === undefined) return 'null';
      if (typeof value === 'number') {
        return Number.isFinite(value) ? String(value + 0) : 'null';
      }
      if (typeof value === 'boolean') return String(value);
      if (typeof value === 'string') return JSON.stringify(value);
      if (Array.isArray(value)) {
        return '[' + value.map(item =>
          histStableText(item, false)).join(',') + ']';
      }
      if (typeof value === 'object') {
        const keys = Object.keys(value).filter(key =>
          value[key] !== undefined &&
          !(top && (key === '_syncUpdatedAt' ||
            key === '_syncSource'))).sort();
        return '{' + keys.map(key =>
          JSON.stringify(key) + ':' +
          histStableText(value[key], false)).join(',') + '}';
      }
      return 'null';
    }
    function histHashText(text) {
      let hash = 5381;
      for (let i = 0; i < text.length; i++) {
        hash = ((hash << 5) + hash + text.charCodeAt(i)) >>> 0;
      }
      return hash.toString(36) + ':' + text.length;
    }
    function histCanonicalOrder(order) {
      try {
        const row = histLocalToRow(order,
          histEffectiveUpdated(order) || 0);
        return row ? histRowToLocal(row) : null;
      } catch (_) { return null; }
    }
    function histHash(order) {
      try {
        const canonical = histCanonicalOrder(order) || order;
        return histHashText(histStableText(canonical, true));
      } catch (_) { return ''; }
    }
    /* Pre-canonical hash, kept only to migrate stored sync
       state: an order whose known hash matches the legacy hash
       of its current local form is synced, not pending, so the
       upgrade does not re-flood pending with all 230 orders. */
    function histHashLegacy(order) {
      try {
        const text = JSON.stringify(order, (key, value) =>
          key === '_syncUpdatedAt' ? undefined : value);
        return histHashText(text);
      } catch (_) { return ''; }
    }
    let histHashMigratedFor = null;
    function histMigrateKnownHashes() {
      if (!histLoaded) return;
      const list = histLocalList();
      if (!list) return;
      const state = histReadState();
      if (histHashMigratedFor === state) return;
      histHashMigratedFor = state;
      let dirty = false;
      list.forEach(order => {
        if (!order || order.id == null) return;
        const entry = state.known[String(order.id)];
        if (!entry || !entry.h) return;
        const current = histLocalHash(order);
        if (entry.h !== current &&
            entry.h === histHashLegacy(order)) {
          entry.h = current;
          dirty = true;
        }
      });
      if (dirty) histWriteState(state);
    }
    function histOrderTimestamp(order) {
      const ts = Number(order && order.timestamp);
      if (Number.isFinite(ts) && ts > 0) return ts;
      const match = String((order && order.id) || '')
        .match(/^ord_(\d{13})/);
      if (match) return Number(match[1]);
      const parsed = Date.parse((order && order.createdAt) || '');
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    }
    function histEffectiveUpdated(order) {
      const stamped = Number(order && order._syncUpdatedAt);
      if (Number.isFinite(stamped) && stamped > 0) return stamped;
      return histOrderTimestamp(order);
    }
    function histReadJson(key, fallback) {
      try {
        const parsed = JSON.parse(
          window.localStorage.getItem(key) || 'null');
        return parsed == null ? fallback : parsed;
      } catch (_) { return fallback; }
    }
    function histWriteJson(key, value) {
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
      } catch (_) {}
    }
    /* In-memory caches: the 2s tick must not JSON.parse the
       225-entry state or re-hash every order. Snapshot hashes
       are maintained by the mutation hook / merge; state and
       tombstones are read once and written through. */
    let histStateCache = null;
    let histTombCache = null;
    function histReadState() {
      if (histStateCache) return histStateCache;
      const state = histReadJson(HIST_STATE_KEY, null);
      histStateCache = (!state || typeof state !== 'object' ||
          !state.known || typeof state.known !== 'object')
        ? { known: {}, lastSyncAt: 0, watermark: 0 }
        : state;
      if (!histStateCache.watermark) {
        histStateCache.watermark = 0;
      }
      return histStateCache;
    }
    function histWriteState(state) {
      histStateCache = state;
      histWriteJson(HIST_STATE_KEY, state);
    }
    function histReadTombstones() {
      if (histTombCache) return histTombCache;
      const tombs = histReadJson(HIST_TOMB_KEY, null);
      histTombCache = (tombs && typeof tombs === 'object' &&
        !Array.isArray(tombs)) ? tombs : {};
      return histTombCache;
    }
    function histWriteTombstones(tombs) {
      histTombCache = tombs;
      histWriteJson(HIST_TOMB_KEY, tombs);
    }
    function histLocalHash(order) {
      const id = String(order && order.id);
      if (histSnapshot && histSnapshot[id]) {
        return histSnapshot[id];
      }
      const hash = histHash(order);
      if (histSnapshot) histSnapshot[id] = hash;
      return hash;
    }
    function histPendingIds() {
      histMigrateKnownHashes();
      const list = histLocalList() || [];
      const known = histReadState().known;
      const pending = [];
      list.forEach(order => {
        if (!order || order.id == null) return;
        const entry = known[String(order.id)];
        const hash = histLocalHash(order);
        if (!entry || entry.h !== hash) {
          /* Orders the table cannot accept (no items / oversized)
             are marked unfit for this exact hash so they do not
             retrigger a full sync every 2s forever. */
          if (entry && entry.unfit && entry.h === hash) return;
          pending.push(String(order.id));
        }
      });
      return pending;
    }
    function histPendingCount() {
      /* Union, not sum: a tombstoned id that is also locally
         pending is one unsynced order, not two (234 pending
         for 230 orders in the owner's screenshot). */
      const ids = {};
      histPendingIds().forEach(id => { ids[id] = true; });
      Object.keys(histReadTombstones()).forEach(id => {
        ids[id] = true;
      });
      return Object.keys(ids).length;
    }
    function histUnfitCount() {
      const known = histReadState().known;
      return (histLocalList() || []).filter(order => {
        if (!order || order.id == null) return false;
        const entry = known[String(order.id)];
        return entry && entry.unfit &&
          entry.h === histLocalHash(order);
      }).length;
    }
    function histSetStatus(text) {
      if (text === histStatusText) return;
      histStatusText = text;
      try {
        ['synergyHistSyncStatus', 'synergyRepHistSyncStatus']
          .forEach(id => {
            const el = document.getElementById(id);
            if (el && el.textContent !== text) {
              el.textContent = text;
            }
            if (el && !el.__histDiag) {
              el.__histDiag = true;
              el.style.cursor = 'pointer';
              el.title = 'اكبس لعرض آخر خطأ وآخر مزامنة ناجحة';
              el.addEventListener('click', histShowDiagnostic);
            }
          });
      } catch (_) {}
    }
    function histIdleStatus() {
      if (repSessionExpired) {
        return 'انتهت الجلسة، سجّل دخول المندوب من جديد';
      }
      const pending = histPendingCount();
      if (typeof navigator !== 'undefined' &&
          navigator.onLine === false) {
        return '📴 أوفلاين' + (pending
          ? ' — ' + pending + ' طلب بانتظار المزامنة' : '');
      }
      const last = histReadState().lastSyncAt;
      if (pending && !last && !histLastSuccessAt) {
        return '⏳ ' + pending + ' طلب بانتظار المزامنة…';
      }
      /* A failure newer than the last success must not hide
         behind a stale «🔄 متزامن 16:38» stamp while hundreds
         of orders sit pending: show the error + pending count
         until a sync actually succeeds again. */
      if (pending && histLastError &&
          histLastError.at > Math.max(last || 0,
            histLastSuccessAt || 0)) {
        return '⚠️ تعذّرت مزامنة السجل' +
          (histLastError.message
            ? ' (' + histLastError.message + ')' : '') +
          ' — ' + pending +
          ' بانتظار المزامنة، عم يعيد المحاولة';
      }
      /* Idle = synced, even with pending/unfit leftovers: those
         are a note, not a perpetual «عم يزامن». */
      const unfit = histUnfitCount();
      return (rtJoined ? '⚡ لحظي · ' : '') +
        '🔄 متزامن' + (last
        ? ' ' + ordersTimeLabel(new Date(last)).slice(0, 5)
        : '') +
        (pending ? ' · ' + pending + ' بانتظار المزامنة' : '') +
        (unfit ? ' · ' + unfit + ' ما بينزامن (بدون مواد/كبير/مرفوض)'
          : '');
    }
    function histEnsureStatusEl() {
      try {
        if (document.getElementById('synergyHistSyncStatus')) return;
        const modal = document.getElementById('orderHistoryModal');
        if (!modal) return;
        const box = modal.querySelector('.modal-box') || modal;
        const el = document.createElement('div');
        el.id = 'synergyHistSyncStatus';
        el.style.cssText = 'font-size:0.78rem;font-weight:800;' +
          'color:#94a3b8;padding:6px 14px 0;text-align:right';
        el.textContent = histStatusText || histIdleStatus();
        const top = box.querySelector('.modal-top');
        if (top && top.nextSibling) {
          box.insertBefore(el, top.nextSibling);
        } else {
          box.appendChild(el);
        }
      } catch (_) {}
    }
    function histBackupOnce() {
      try {
        if (window.localStorage.getItem(HIST_BACKUP_KEY)) return;
        const list = histLocalList();
        if (!list || !list.length) return;
        histWriteJson(HIST_BACKUP_KEY,
          { at: Date.now(), orders: list });
      } catch (_) {}
    }
    /* Local order -> orders row. Returns null when the order cannot
       satisfy table constraints (no items / oversized lines). */
    function histLocalToRow(order, updatedMs) {
      try {
        const items = Array.isArray(order.items) ? order.items : [];
        if (!items.length || order.id == null) return null;
        const meta = {
          v: 1,
          origin: order._syncSource ? 'synced' : 'rep-history',
          name: order.name || '',
          createdAt: order.createdAt || null,
          timestamp: histOrderTimestamp(order) || null,
          exchangeRate: Number(order.exchangeRate) || null,
          sypRounding: order.sypRounding == null
            ? null : order.sypRounding,
          speciesCount: order.speciesCount == null
            ? items.length : order.speciesCount,
          totalPieces: order.totalPieces == null
            ? null : order.totalPieces,
          totalFullBoxes: order.totalFullBoxes == null
            ? null : order.totalFullBoxes,
          totalLoosePieces: order.totalLoosePieces == null
            ? null : order.totalLoosePieces,
          isCompleted: Boolean(order.isCompleted),
          isDoneChecked: Boolean(order.isDoneChecked),
          completedAt: order.completedAt || null,
          updatedAtText: order.updatedAt || null,
          phone: order._syncPhone || null,
          notes: order._syncNotes || null
        };
        /* lines constraint: <=500 items AND pg_column_size
           <=65536 BYTES. Arabic text is 2 bytes/char in UTF-8,
           so a JS char count underestimates; measure bytes and
           keep margin. Slim in tiers instead of giving up:
           full -> minus data-URL/long strings (embedded product
           photos are the usual blow-up) -> render whitelist ->
           minimal, so an oversized order still syncs. */
        const byteLen = text => {
          try {
            return new TextEncoder().encode(text).length;
          } catch (_) {
            return unescape(encodeURIComponent(text)).length;
          }
        };
        const fits = candidate =>
          byteLen(JSON.stringify(candidate)) <= 55000;
        const num = value => {
          const n = Number(value);
          return Number.isFinite(n) ? n : 0;
        };
        let lines = items.slice(0, 500).map((item, index) => {
          const line = Object.assign({}, item, {
            orderedQty: num(item.orderedQty),
            qty: num(item.orderedQty)
          });
          if (index === 0) line._synergyLocal = meta;
          return line;
        });
        if (!fits(lines)) {
          lines = lines.map(line => {
            const slim = {};
            Object.keys(line).forEach(key => {
              const value = line[key];
              if (typeof value === 'string' &&
                  (value.startsWith('data:') ||
                    value.length > 2000)) return;
              slim[key] = value;
            });
            return slim;
          });
        }
        if (!fits(lines)) {
          lines = items.slice(0, 500).map((item, index) => {
            const line = {
              id: item.id, name: item.name, brand: item.brand,
              pack: item.pack, unitPriceUSD: num(item.unitPriceUSD),
              boxUSD: num(item.boxUSD), boxQty: num(item.boxQty),
              unitTitle: item.unitTitle,
              orderedQty: num(item.orderedQty),
              qty: num(item.orderedQty),
              orderUnitMode: item.orderUnitMode,
              flavorQuantities: item.flavorQuantities || {},
              selectedFlavor: item.selectedFlavor || null,
              qtyFormatted: item.qtyFormatted,
              lineSYP: num(item.lineSYP), lineUSD: num(item.lineUSD)
            };
            if (index === 0) line._synergyLocal = meta;
            return line;
          });
        }
        if (!fits(lines)) {
          lines = items.slice(0, 500).map((item, index) => {
            const line = {
              id: item.id,
              name: String(item.name || '').slice(0, 80),
              orderedQty: num(item.orderedQty),
              qty: num(item.orderedQty),
              unitPriceUSD: num(item.unitPriceUSD),
              lineUSD: num(item.lineUSD),
              lineSYP: num(item.lineSYP)
            };
            if (index === 0) line._synergyLocal = meta;
            return line;
          });
          if (!fits(lines)) return null;
        }
        let createdMs = histOrderTimestamp(order) || updatedMs;
        /* A bogus timestamp (seconds vs ms, clock garbage) must
           not make the row uninsertable forever. */
        if (!(createdMs > 946684800000 &&
              createdMs < 4102444800000)) {
          createdMs = updatedMs;
        }
        const rate = Number(order.exchangeRate);
        return {
          id: String(order.id),
          created_at: new Date(createdMs).toISOString(),
          customer_name: String(order.name || '').slice(0, 120) ||
            null,
          customer_phone: order._syncPhone
            ? String(order._syncPhone).slice(0, 40) : null,
          notes: order._syncNotes
            ? String(order._syncNotes).slice(0, 500)
            : (order.isCompleted ? '✅ تم الطلب' : null),
          lines,
          total_usd: Math.min(1000000,
            Math.max(0, Number(order.totalUSD) || 0)),
          total_syp: Math.min(10000000000,
            Math.max(0, Number(order.totalSYP) || 0)),
          exchange_rate: (rate >= 1 && rate <= 1000000)
            ? rate : null,
          source: order._syncSource === 'storefront'
            ? 'storefront' : 'offline',
          deleted: false,
          updated_at: new Date(updatedMs).toISOString(),
          created_by: (repSession && repSession.user &&
            repSession.user.id) || null
        };
      } catch (_) { return null; }
    }
    /* Orders row -> local order. Meta rows reconstruct the exact
       local order; plain storefront/offline rows are synthesized
       and marked with their source. */
    function histRowToLocal(row) {
      const lines = Array.isArray(row.lines) ? row.lines : [];
      const meta = (lines[0] && lines[0]._synergyLocal) || null;
      const updatedMs = Date.parse(row.updated_at || '') ||
        Date.parse(row.created_at || '') || 0;
      const items = lines.map(line => {
        const item = Object.assign({}, line);
        delete item._synergyLocal;
        if (item.orderedQty == null) {
          item.orderedQty = Number(line.qty) || 0;
        }
        delete item.qty;
        return item;
      });
      if (meta) {
        const order = {
          id: row.id,
          name: meta.name || row.customer_name || '',
          createdAt: meta.createdAt || row.created_at,
          timestamp: meta.timestamp ||
            Date.parse(row.created_at || '') || 0,
          exchangeRate: meta.exchangeRate ||
            Number(row.exchange_rate) || RATE_DEFAULT,
          sypRounding: meta.sypRounding == null
            ? 0 : meta.sypRounding,
          speciesCount: meta.speciesCount == null
            ? items.length : meta.speciesCount,
          totalPieces: meta.totalPieces == null
            ? items.reduce((sum, item) =>
                sum + (Number(item.orderedQty) || 0), 0)
            : meta.totalPieces,
          totalFullBoxes: meta.totalFullBoxes,
          totalLoosePieces: meta.totalLoosePieces,
          totalSYP: Number(row.total_syp) || 0,
          totalUSD: Number(row.total_usd) || 0,
          isCompleted: Boolean(meta.isCompleted),
          isDoneChecked: Boolean(meta.isDoneChecked),
          completedAt: meta.completedAt || null,
          items,
          _syncUpdatedAt: updatedMs
        };
        if (meta.updatedAtText) order.updatedAt = meta.updatedAtText;
        if (meta.origin === 'synced') {
          order._syncSource = row.source || 'offline';
        }
        if (meta.phone) order._syncPhone = meta.phone;
        if (meta.notes) order._syncNotes = meta.notes;
        return order;
      }
      const rate = Number(row.exchange_rate) || RATE_DEFAULT;
      const createdMs = Date.parse(row.created_at || '') || 0;
      const synthItems = items.map(line => {
        const qty = Number(line.orderedQty) || 0;
        const unit = Number(line.unitPriceUSD) || 0;
        const boxQty = Number(line.boxQty) || 1;
        const lineUSD = Number(line.lineUSD) || qty * unit;
        return {
          id: line.id,
          name: line.name || '',
          brand: line.brand || '',
          pack: line.pack || '',
          unitPriceUSD: unit,
          boxUSD: Number(line.boxUSD) || unit * boxQty,
          boxQty,
          unitTitle: line.unitTitle || 'العلبة',
          orderedQty: qty,
          orderUnitMode: line.orderUnitMode || 'piece',
          flavorQuantities: line.flavorQuantities || {},
          selectedFlavor: line.selectedFlavor || null,
          qtyFormatted: line.qtyFormatted || (qty + ' قطعة'),
          lineSYP: Number(line.lineSYP) || lineUSD * rate,
          lineUSD
        };
      });
      return {
        id: row.id,
        name: (row.source === 'storefront' ? '🌐 ' : '📴 ') +
          (row.customer_name || 'زبون بدون اسم'),
        createdAt: createdMs
          ? new Date(createdMs).toLocaleString('ar-SY')
          : row.created_at,
        timestamp: createdMs,
        exchangeRate: rate,
        sypRounding: 0,
        speciesCount: synthItems.length,
        totalPieces: synthItems.reduce((sum, item) =>
          sum + (Number(item.orderedQty) || 0), 0),
        totalFullBoxes: null,
        totalLoosePieces: null,
        totalSYP: Number(row.total_syp) || 0,
        totalUSD: Number(row.total_usd) || 0,
        isCompleted: false,
        isDoneChecked: false,
        completedAt: null,
        items: synthItems,
        _syncSource: row.source || 'offline',
        _syncPhone: row.customer_phone || null,
        _syncNotes: row.notes || null,
        _syncUpdatedAt: updatedMs
      };
    }
    async function histFetchAllOrders() {
      const rows = [];
      const pageSize = 1000;
      for (let offset = 0; ; offset += pageSize) {
        const response = await repAuthFetch(SB_URL +
          '/rest/v1/orders?select=*&order=created_at.desc' +
          '&limit=' + pageSize + '&offset=' + offset, {}, 20000);
        if (!response.ok) {
          throw new Error('HTTP ' + response.status);
        }
        const page = await response.json();
        if (!Array.isArray(page)) break;
        rows.push.apply(rows, page);
        if (page.length < pageSize) break;
      }
      return rows;
    }
    /* Full rows only for the ids that actually changed. */
    async function histFetchOrdersByIds(ids) {
      const rows = [];
      const unique = Array.from(new Set(ids.map(String)));
      for (let i = 0; i < unique.length; i += 100) {
        const chunk = unique.slice(i, i + 100);
        const quoted = chunk.map(id =>
          '"' + id.replace(/"/g, '') + '"').join(',');
        const response = await repAuthFetch(SB_URL +
          '/rest/v1/orders?select=*&id=in.(' +
          encodeURIComponent(quoted) + ')', {}, 20000);
        if (!response.ok) {
          throw new Error('HTTP ' + response.status);
        }
        const page = await response.json();
        if (Array.isArray(page)) rows.push.apply(rows, page);
      }
      return rows;
    }
    /* Tiny probe: id/updated_at/deleted only. With a watermark
       it returns just rows changed since then (idle tick = one
       tiny query, usually an empty array); fullLight re-checks
       every id to catch updates that did not bump updated_at. */
    let histLastFullLightAt = 0;
    async function histLightProbe(fullLight) {
      const state = histReadState();
      const watermark = state.watermark || 0;
      const filter = (!fullLight && watermark)
        ? '&updated_at=gt.' +
          encodeURIComponent(new Date(watermark).toISOString())
        : '';
      /* Paginate: a single limit=1000 page (oldest first) would
         silently stop reconciling newer orders once the log
         passes 1000 rows, and missing ones would never re-pull. */
      const rows = [];
      for (let offset = 0; ; offset += 1000) {
        const response = await repAuthFetch(SB_URL +
          '/rest/v1/orders?select=id,updated_at,deleted' + filter +
          '&order=updated_at.asc,id.asc&limit=1000&offset=' + offset,
          {}, 8000);
        if (!response.ok) throw new Error('HTTP ' + response.status);
        const page = await response.json();
        if (!Array.isArray(page)) break;
        rows.push.apply(rows, page);
        if (page.length < 1000) break;
      }
      const known = state.known;
      const changedIds = [];
      let maxU = watermark;
      /* Local presence check (2026-12-16: phone showed 225
         completed vs tablet 235, both «متزامن»): the known-state
         can claim an order is synced while the local list no
         longer holds it (storage eviction / partial clear), and
         the watermark probe then never re-pulls it. A live remote
         row missing from the local list is always a change. */
      const localIds = {};
      (histLocalList() || []).forEach(order => {
        if (order && order.id != null) {
          localIds[String(order.id)] = true;
        }
      });
      rows.forEach(row => {
        const remoteU = Date.parse(row.updated_at || '') || 0;
        if (remoteU > maxU) maxU = remoteU;
        const entry = known[String(row.id)];
        const missingLocally = !row.deleted &&
          !localIds[String(row.id)];
        /* Unfit local order (cannot enter the table): its remote
           row must not retrigger a sync every tick forever. */
        const unfitUnchanged = entry && entry.unfit &&
          histSnapshot &&
          histSnapshot[String(row.id)] === entry.h;
        if (!unfitUnchanged &&
            (missingLocally || !entry ||
            (entry.u || 0) < remoteU ||
            Boolean(entry.d) !== Boolean(row.deleted))) {
          changedIds.push(String(row.id));
        }
      });
      if (fullLight) {
        histLastFullLightAt = Date.now();
        /* Advance past everything just seen (even an empty DB)
           so the next tick is a tiny watermark probe, not
           another full reconciliation. The 5-minute fullLight
           still catches anything clock skew might hide. */
        if (!changedIds.length && maxU < Date.now()) {
          maxU = Date.now();
        }
      }
      return { rows, changedIds, maxU };
    }
    /* Upsert with row isolation + real PostgREST errors.
       Returns {failed:[ids], errors:{id:{status,code,message}},
       firstError:'HTTP 415 ...'} so the status/diagnostic can
       say WHY, not just «تعذرت مزامنة N طلب». Chunks are
       byte-budgeted (~512KB) as well as count-capped: 50 rows
       of near-64KB lines is a multi-MB request that times out
       on mobile data and looks like a total sync failure. */
    async function histUpsertRows(rows) {
      const failed = [];
      const errors = {};
      let firstError = '';
      let authDead = false;
      const noteError = (id, error) => {
        const info = {
          status: (error && error.status) || 0,
          code: (error && error.code) || '',
          message: (error && error.message) || String(error || '')
        };
        if (id != null) errors[String(id)] = info;
        if (!firstError) {
          firstError = (info.status
            ? 'HTTP ' + info.status + ' ' : '') +
            (info.code ? info.code + ' ' : '') +
            info.message;
          firstError = firstError.trim().slice(0, 180);
        }
        return info;
      };
      const post = async body => {
        const response = await repAuthFetch(SB_URL +
          '/rest/v1/orders?on_conflict=id', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Prefer: 'resolution=merge-duplicates,return=minimal'
          },
          body: JSON.stringify(body)
        }, 20000);
        if (!response.ok) {
          let detail = {};
          try { detail = await response.json(); } catch (_) {}
          const error = new Error(
            detail.message || detail.hint ||
            ('HTTP ' + response.status));
          error.status = response.status;
          error.code = detail.code || '';
          throw error;
        }
        return response;
      };
      const chunks = [];
      let chunk = [];
      let chunkBytes = 0;
      rows.forEach(row => {
        let size = 0;
        try { size = JSON.stringify(row).length; } catch (_) {}
        if (chunk.length &&
            (chunk.length >= 50 || chunkBytes + size > 524288)) {
          chunks.push(chunk);
          chunk = [];
          chunkBytes = 0;
        }
        chunk.push(row);
        chunkBytes += size;
      });
      if (chunk.length) chunks.push(chunk);
      for (let c = 0; c < chunks.length && !authDead; c++) {
        const part = chunks[c];
        try {
          await post(part);
        } catch (error) {
          noteError(null, error);
          if ((error && error.status === 401) ||
              repSessionExpired) {
            /* Dead session: repAuthFetch already tried refresh
               + retry (or expired the session). Do not hammer
               the DB row-by-row with a dead token; everything
               left stays pending locally for after re-login. */
            authDead = true;
            chunks.slice(c).forEach(rest => rest.forEach(row => {
              failed.push(String(row.id));
              noteError(row.id, error);
            }));
            break;
          }
          /* Isolate a bad row instead of losing the whole
             chunk: the other rows still sync, only the
             rejected row stays pending, with its reason. */
          for (let j = 0; j < part.length; j++) {
            try {
              await post([part[j]]);
            } catch (singleError) {
              failed.push(String(part[j].id));
              noteError(part[j].id, singleError);
              if ((singleError && singleError.status === 401) ||
                  repSessionExpired) {
                authDead = true;
                part.slice(j + 1).forEach(row => {
                  failed.push(String(row.id));
                  noteError(row.id, singleError);
                });
                chunks.slice(c + 1).forEach(rest =>
                  rest.forEach(row => {
                    failed.push(String(row.id));
                    noteError(row.id, singleError);
                  }));
                break;
              }
            }
          }
        }
      }
      return { failed, errors, firstError };
    }
    function histRefreshSnapshot() {
      const list = histLocalList() || [];
      histSnapshot = {};
      list.forEach(order => {
        if (order && order.id != null) {
          histSnapshot[String(order.id)] = histHash(order);
        }
      });
    }
    function histApplyMerged(merged, changedIds, removeIds) {
      try { ordersHistoryList = merged; } catch (_) { return false; }
      histSuppressHook = true;
      try {
        if (typeof saveOrderHistoryToStorage === 'function') {
          saveOrderHistoryToStorage();
        }
      } catch (_) {}
      histSuppressHook = false;
      /* Snapshot: only changed/removed ids, not all 225 hashes. */
      if (!histSnapshot) histSnapshot = {};
      (removeIds || []).forEach(id => {
        delete histSnapshot[String(id)];
      });
      const changedSet = {};
      (changedIds || []).forEach(id => {
        changedSet[String(id)] = true;
      });
      merged.forEach(order => {
        if (order && order.id != null &&
            changedSet[String(order.id)]) {
          histSnapshot[String(order.id)] = histHash(order);
        }
      });
      try {
        if (typeof updateOrderHistoryBadges === 'function') {
          updateOrderHistoryBadges();
        }
      } catch (_) {}
      /* Re-render the history list only when it is on screen;
         rendering 225 rows into a hidden modal every sync was
         pure phone-CPU waste. It renders fresh on open. */
      try {
        const modal = document.getElementById('orderHistoryModal');
        const visible = modal &&
          (modal.classList.contains('active') ||
            modal.style.display === 'block' ||
            modal.style.display === 'flex');
        if (visible &&
            typeof renderOrderHistoryList === 'function') {
          renderOrderHistoryList();
        }
      } catch (_) {}
      return true;
    }
    let histQueuedOpts = null;
    async function syncHistory(reason, opts) {
      opts = opts || {};
      if (!repVerified || !repSession ||
          !repSession.access_token) return false;
      const list = histLocalList();
      if (!list) return false;
      if (!histLoaded) {
        /* Page loads stored history after DOMContentLoaded;
           syncing the embedded defaults before that could overwrite
           the owner's stored record. Wait for the load hook, but
           cap the wait: if the page already loaded history before
           our hook was installed, the hook never fires and sync
           would retry silently forever behind a stale stamp.
           After ~21s the list on screen is the loaded record
           (a late load re-syncs via the wrapper, and absence
           never tombstones), so proceed instead of freezing. */
        histLoadTries++;
        if (histLoadTries > 30) {
          histLoaded = true;
          histRefreshSnapshot();
        } else {
          setTimeout(() => syncHistory(reason, opts), 700);
          return false;
        }
      }
      if (typeof navigator !== 'undefined' &&
          navigator.onLine === false) {
        histSetStatus(histIdleStatus());
        return false;
      }
      if (Date.now() < repAuthRetryAfter) {
        /* Auth refresh recently failed on network: wait out
           the backoff instead of fetching with a dead token
           on every mutation/panel-open. Pending orders stay
           local and sync after the window (light tick). This
           gate must not be silent: it froze the status on an
           old «متزامن» stamp with 234 pending and no error. */
        if (!histLastError ||
            Date.now() - histLastError.at > 30000) {
          histLastError = {
            message: 'تعذر تجديد جلسة الدخول',
            at: Date.now()
          };
        }
        histSetStatus(histIdleStatus());
        return false;
      }
      if (histSyncInFlight) {
        histSyncQueued = true;
        if (opts.changedIds && opts.changedIds.length) {
          const prev = (histQueuedOpts &&
            histQueuedOpts.changedIds) || [];
          histQueuedOpts = {
            changedIds: prev.concat(opts.changedIds),
            lightMaxU: Math.max(
              (histQueuedOpts && histQueuedOpts.lightMaxU) || 0,
              opts.lightMaxU || 0)
          };
        }
        return false;
      }
      histSyncInFlight = true;
      try {
        histBackupOnce();
        const state = histReadState();
        const known = state.known;
        const tombs = histReadTombstones();
        const pendingIds = histPendingIds();
        const full = Boolean(opts.full) ||
          (!state.watermark && !Object.keys(known).length);
        let changedIds = opts.changedIds || null;
        let lightMaxU = opts.lightMaxU || 0;
        if (!full && !changedIds) {
          /* Login/modal/panel/mutation entry points: probe first
             so an idle open costs one tiny query, not a full
             pull of every order with its lines. */
          /* Opening the record (or logging in) always runs the
             full id-only reconciliation: the watermark probe alone
             cannot see older orders missing from this device. */
          const probe = await histLightProbe(
            !state.watermark || reason === 'modal-open' ||
            reason === 'login' || reason === 'panel-open' ||
            reason === 'history-loaded');
          changedIds = probe.changedIds;
          lightMaxU = probe.maxU;
          if (!changedIds.length && !pendingIds.length &&
              !Object.keys(tombs).length) {
            if (lightMaxU > (state.watermark || 0)) {
              state.watermark = lightMaxU;
              state.lastSyncAt = Date.now();
              histWriteState(state);
            }
            histNoteSuccess();
            histSetStatus(histIdleStatus());
            return true;
          }
        }
        /* Only claim «عم يزامن» when there is real push/pull
           work; idle checks keep the synced stamp. */
        if (full || (changedIds && changedIds.length) ||
            pendingIds.length || Object.keys(tombs).length) {
          histSetStatus('⏳ عم يزامن السجل…');
        }
        let remoteRows;
        if (full) {
          remoteRows = await histFetchAllOrders();
        } else {
          const fetchIds = (changedIds || [])
            .concat(pendingIds)
            .concat(Object.keys(tombs));
          remoteRows = fetchIds.length
            ? await histFetchOrdersByIds(fetchIds) : [];
        }
        const localById = {};
        const startHashes = {};
        list.forEach(order => {
          if (order && order.id != null) {
            localById[String(order.id)] = order;
            startHashes[String(order.id)] = histLocalHash(order);
          }
        });
        const remoteById = {};
        let maxRemoteU = lightMaxU;
        remoteRows.forEach(row => {
          remoteById[String(row.id)] = row;
          const remoteU = Date.parse(row.updated_at || '') || 0;
          if (remoteU > maxRemoteU) maxRemoteU = remoteU;
        });
        const pushRows = [];
        const pushIds = [];
        const queuedIds = {};
        const pushUpdatedById = {};
        const applyById = {};
        const removeIds = {};
        const newKnown = Object.assign({}, known);
        let stateDirty = false;
        const setKnown = (id, entry) => {
          const prev = newKnown[id];
          if (!prev || prev.h !== entry.h ||
              prev.u !== entry.u ||
              Boolean(prev.d) !== Boolean(entry.d) ||
              Boolean(prev.unfit) !== Boolean(entry.unfit) ||
              (prev.err || '') !== (entry.err || '')) {
            newKnown[id] = entry;
            stateDirty = true;
          }
        };
        const queuePush = (order, updatedMs) => {
          const id = String(order.id);
          if (queuedIds[id]) return true;
          /* updated_at = now so other devices' watermark probes
             see the change on their next 2s tick. */
          const rowUpdated = Math.max(updatedMs || 0, Date.now(),
            (state.watermark || 0) + 1);
          const row = histLocalToRow(order, rowUpdated);
          if (!row) {
            setKnown(id, {
              h: startHashes[id] || histHash(order),
              u: (known[id] && known[id].u) || 0,
              unfit: 1
            });
            return false;
          }
          queuedIds[id] = true;
          pushRows.push(row);
          pushIds.push(id);
          pushUpdatedById[id] = rowUpdated;
          return true;
        };
        remoteRows.forEach(row => {
          const id = String(row.id);
          const local = localById[id];
          const tombMs = Number(tombs[id]) || 0;
          const remoteU = Date.parse(row.updated_at || '') ||
            Date.parse(row.created_at || '') || 0;
          if (row.deleted) {
            if (local) {
              const localChanged = !known[id] ||
                known[id].h !== startHashes[id];
              if (localChanged &&
                  histEffectiveUpdated(local) > remoteU) {
                queuePush(local, histEffectiveUpdated(local));
              } else {
                removeIds[id] = true;
                delete tombs[id];
                setKnown(id, { h: '', u: remoteU, d: 1 });
              }
            } else {
              delete tombs[id];
              setKnown(id, { h: '', u: remoteU, d: 1 });
            }
            return;
          }
          if (tombMs) {
            if (tombMs >= remoteU) {
              /* Full row copy: upsert proposed row must satisfy
                 the lines constraint even on conflict-update. */
              const tombRow = Object.assign({}, row, {
                deleted: true,
                updated_at: new Date(tombMs).toISOString()
              });
              if (!queuedIds[id]) {
                queuedIds[id] = true;
                pushRows.push(tombRow);
                pushIds.push(id);
                pushUpdatedById[id] = tombMs;
              }
            } else {
              delete tombs[id];
              applyById[id] = histRowToLocal(row);
            }
            return;
          }
          if (!local) {
            applyById[id] = histRowToLocal(row);
            return;
          }
          const localHash = startHashes[id];
          /* Fast path: known state already matches both sides —
             no row conversion, no hashing of the remote copy. */
          if (known[id] && known[id].h === localHash &&
              (known[id].u || 0) >= remoteU) {
            return;
          }
          const remoteLocal = histRowToLocal(row);
          const remoteHash = histHash(remoteLocal);
          if (localHash === remoteHash) {
            setKnown(id, {
              h: localHash,
              u: Math.max(remoteU,
                (known[id] && known[id].u) || 0)
            });
            return;
          }
          const localChanged = !known[id] ||
            known[id].h !== localHash;
          const remoteChanged = !known[id] ||
            known[id].h !== remoteHash ||
            (known[id].u || 0) < remoteU;
          if (localChanged && !remoteChanged) {
            queuePush(local, histEffectiveUpdated(local));
          } else if (remoteChanged && !localChanged) {
            applyById[id] = remoteLocal;
          } else if (histEffectiveUpdated(local) > remoteU) {
            queuePush(local, histEffectiveUpdated(local));
          } else {
            applyById[id] = remoteLocal;
          }
        });
        /* Tombstones with no remote row can never clear in the
           incremental path (only full sync dropped them), so
           they counted pending forever and blocked the local
           order from pushing. The fetch above asked for every
           tomb id, so absence here is authoritative: no remote
           + no local = done; no remote + local present = the
           order is back, drop the tomb and let it push. A
           delete that landed during the fetch (in start list,
           gone from current list) keeps its tombstone. */
        const currentIds = {};
        (histLocalList() || []).forEach(order => {
          if (order && order.id != null) {
            currentIds[String(order.id)] = true;
          }
        });
        Object.keys(tombs).forEach(id => {
          if (remoteById[id]) return;
          if (localById[id] && !currentIds[id]) return;
          delete tombs[id];
          if (!localById[id]) {
            delete newKnown[id];
            stateDirty = true;
          }
        });
        if (full) {
          list.forEach(order => {
            if (!order || order.id == null) return;
            const id = String(order.id);
            if (remoteById[id] || tombs[id]) return;
            queuePush(order, histEffectiveUpdated(order));
          });
          Object.keys(tombs).forEach(id => {
            if (!remoteById[id] && !localById[id]) {
              delete tombs[id];
              delete newKnown[id];
              stateDirty = true;
            }
          });
        } else {
          /* Incremental: push only locally-pending orders that
             the remote-row pass did not already handle. Absence
             from the fetched subset means nothing (never a
             deletion, never a reason to push everything). */
          pendingIds.forEach(id => {
            if (remoteById[id] || tombs[id] || queuedIds[id]) {
              return;
            }
            const order = localById[id];
            if (order) {
              queuePush(order, histEffectiveUpdated(order));
            }
          });
        }
        /* Race guard: orders added/edited locally while the fetch
           was in flight must not be overwritten by this sync's
           stale snapshot. The mutation hook keeps histSnapshot
           current, so comparing against it is O(pushes), not
           O(all orders). Skip changed-since-start ids; the
           queued follow-up sync handles them. */
        const currentHashById = histSnapshot || startHashes;
        const safePushRows = [];
        const safePushIds = [];
        pushRows.forEach((row, index) => {
          const id = pushIds[index];
          const changedDuringSync = !tombs[id] &&
            startHashes[id] &&
            currentHashById[id] !== startHashes[id];
          if (changedDuringSync) {
            histSyncQueued = true;
            return;
          }
          safePushRows.push(row);
          safePushIds.push(id);
        });
        const pushResult = safePushRows.length
          ? await histUpsertRows(safePushRows)
          : { failed: [], errors: {}, firstError: '' };
        const failed = pushResult.failed;
        const failedSet = {};
        failed.forEach(id => { failedSet[id] = true; });
        /* Row-specific constraint rejections (check/not-null/
           bad-input/too-long) will fail identically on every
           retry until the order itself changes: mark that hash
           unfit with the reason so the other orders sync and
           this one shows as pending-with-reason instead of
           re-failing the whole record every tick. Systemic
           errors (401/403/415/5xx/network) never mark unfit. */
        const rowBadCodes = {
          '23514': 1, '23502': 1, '22P02': 1, '22001': 1,
          '22003': 1, '23505': 1
        };
        failed.forEach(id => {
          const info = pushResult.errors[id];
          if (info && rowBadCodes[info.code] &&
              localById[id] && !tombs[id]) {
            setKnown(id, {
              h: startHashes[id],
              u: (known[id] && known[id].u) || 0,
              unfit: 1,
              err: (info.code + ' ' + info.message).slice(0, 160)
            });
          }
        });
        safePushIds.forEach(id => {
          if (failedSet[id]) return;
          const local = localById[id];
          if (local && !tombs[id]) {
            setKnown(id, {
              h: startHashes[id],
              u: pushUpdatedById[id] || Date.now()
            });
          } else if (tombs[id]) {
            setKnown(id, { h: '', u: tombs[id], d: 1 });
            delete tombs[id];
          }
        });
        /* Merge pulls into the CURRENT local list, not the stale
           snapshot from sync start (never wipe on failure: we only
           reach here after a successful fetch). Orders added or
           edited during the sync survive; a remote deletion only
           removes an order unchanged since sync start. */
        const latestList = histLocalList() || list;
        const latestById = {};
        latestList.forEach(order => {
          if (order && order.id != null) {
            latestById[String(order.id)] = order;
          }
        });
        let merged = latestList.filter(order => {
          if (!order) return false;
          const id = String(order.id);
          if (!removeIds[id]) return true;
          if (startHashes[id] &&
              currentHashById[id] !== startHashes[id]) {
            histSyncQueued = true;
            return true;
          }
          return false;
        });
        const mergedIndex = {};
        merged.forEach((order, index) => {
          if (order && order.id != null) {
            mergedIndex[String(order.id)] = index;
          }
        });
        Object.keys(applyById).forEach(id => {
          const incoming = applyById[id];
          if (latestById[id] && startHashes[id] &&
              currentHashById[id] !== startHashes[id]) {
            histSyncQueued = true;
            return;
          }
          if (id in mergedIndex) {
            merged[mergedIndex[id]] = incoming;
          } else {
            const ts = histOrderTimestamp(incoming);
            let insertAt = merged.findIndex(order =>
              histOrderTimestamp(order) < ts);
            if (insertAt === -1) insertAt = merged.length;
            merged.splice(insertAt, 0, incoming);
            /* Indexes after insertAt shifted; rebuild lazily by
               clearing — applies are normally a handful. */
            Object.keys(mergedIndex).forEach(key => {
              if (mergedIndex[key] >= insertAt) {
                mergedIndex[key]++;
              }
            });
            mergedIndex[id] = insertAt;
          }
          setKnown(id, {
            h: histHash(incoming),
            u: histEffectiveUpdated(incoming)
          });
        });
        if (Object.keys(applyById).length ||
            Object.keys(removeIds).length) {
          histApplyMerged(merged, Object.keys(applyById),
            Object.keys(removeIds));
        }
        histWriteTombstones(tombs);
        state.known = newKnown;
        if (maxRemoteU > (state.watermark || 0)) {
          state.watermark = maxRemoteU;
          stateDirty = true;
        }
        const nowMs = Date.now();
        /* lastSyncAt is the last SUCCESS stamp: a sync with
           failed pushes must not advance it, or the status
           shows a fresh «متزامن» over pending orders and the
           error-vs-stamp comparison in histIdleStatus loses. */
        const prevSyncAt = state.lastSyncAt || 0;
        if (!failed.length) state.lastSyncAt = nowMs;
        if (stateDirty || (!failed.length &&
            nowMs - prevSyncAt > 60000)) {
          histWriteState(state);
        } else {
          histStateCache = state;
        }
        if (failed.length) {
          histNoteFailure(new Error('تعذرت مزامنة ' +
            failed.length + ' طلب' +
            (pushResult.firstError
              ? ': ' + pushResult.firstError : '')));
        } else {
          histNoteSuccess();
          histSetStatus(histIdleStatus());
        }
        if (ordersListOpen &&
            (safePushIds.length ||
              Object.keys(applyById).length ||
              Object.keys(removeIds).length)) {
          refreshRepOrders();
        }
        return !failed.length;
      } catch (error) {
        /* Timeout/network/HTTP: clear in-flight (finally),
           show retry state, back off the light tick. Local
           orders are untouched — merge-only. */
        histNoteFailure(error);
        return false;
      } finally {
        histSyncInFlight = false;
        if (histSyncQueued) {
          histSyncQueued = false;
          const queued = histQueuedOpts;
          histQueuedOpts = null;
          if (queued && queued.changedIds &&
              queued.changedIds.length) {
            setTimeout(() => syncHistory('queued', queued),
              HIST_SYNC_DEBOUNCE_MS);
          } else {
            scheduleHistorySync();
          }
        }
      }
    }
    function scheduleHistorySync() {
      if (!repVerified) {
        histSetStatus(histIdleStatus());
        return false;
      }
      if (histSyncTimer) clearTimeout(histSyncTimer);
      histSyncTimer = setTimeout(() => {
        histSyncTimer = null;
        syncHistory('mutation');
      }, HIST_SYNC_DEBOUNCE_MS);
      return true;
    }
    async function histLightCheck() {
      if (!repVerified || !repSession ||
          !repSession.access_token || document.hidden ||
          histLightInFlight) {
        return false;
      }
      if (Date.now() - lastHistLightAt <
          rtPollIntervalMs() - 250) return false;
      lastHistLightAt = Date.now();
      histLightInFlight = true;
      try { return await histLightCheckInner(); }
      finally { histLightInFlight = false; }
    }
    async function histLightCheckInner() {
      if (Date.now() < histNextRetryAt) {
        /* Backoff after a failure: keep the error status
           current instead of leaving a stale synced stamp. */
        histSetStatus(histIdleStatus());
        return false;
      }
      if (histPendingCount() > 0) return syncHistory('pending');
      try {
        /* Idle tick: one tiny watermark probe (usually []).
           Every 5 minutes a full id-only reconciliation catches
           any update that did not bump updated_at. */
        const fullLight = !histReadState().watermark ||
          Date.now() - histLastFullLightAt > 5 * 60 * 1000;
        const probe = await histLightProbe(fullLight);
        if (probe.changedIds.length) {
          return syncHistory('light-check', {
            changedIds: probe.changedIds,
            lightMaxU: probe.maxU
          });
        }
        const state = histReadState();
        if (probe.maxU > (state.watermark || 0)) {
          state.watermark = probe.maxU;
          state.lastSyncAt = Date.now();
          histWriteState(state);
        } else {
          state.lastSyncAt = Date.now();
          histStateCache = state;
        }
        histNoteSuccess();
        /* Zero-change tick ends synced — refresh the stamp so
           a stale «⏳ عم يزامن» never lingers. */
        histSetStatus(histIdleStatus());
        return true;
      } catch (error) {
        histNoteFailure(error);
        return false;
      }
    }
    function onHistorySaved() {
      if (histSuppressHook) return;
      if (!histLoaded) { histRefreshSnapshot(); return; }
      const list = histLocalList();
      if (!list) return;
      if (!histSnapshot) {
        histRefreshSnapshot();
        return;
      }
      const now = Date.now();
      const current = {};
      let changed = false;
      let addedOrChanged = 0;
      list.forEach(order => {
        if (!order || order.id == null) return;
        const id = String(order.id);
        const hash = histHash(order);
        current[id] = hash;
        if (histSnapshot[id] !== hash) {
          /* Hash excludes _syncUpdatedAt, so no re-hash needed. */
          order._syncUpdatedAt = now;
          changed = true;
          addedOrChanged++;
        }
      });
      const removed = Object.keys(histSnapshot)
        .filter(id => !(id in current));
      /* Only explicit delete/clear actions tombstone. Any other
         absence (stale list, reload race, not-yet-pulled order,
         import replace) just schedules a sync, which pulls the
         order back from the DB instead of deleting it everywhere. */
      const explicitRemoved = removed.filter(histIsExplicitDelete);
      if (explicitRemoved.length) {
        const tombs = histReadTombstones();
        explicitRemoved.forEach(id => { tombs[id] = now; });
        histWriteTombstones(tombs);
        changed = true;
      } else if (removed.length) {
        changed = true;
      }
      histSnapshot = current;
      if (!changed) return;
      /* Persist the _syncUpdatedAt stamps just written. */
      histSuppressHook = true;
      try {
        if (typeof saveOrderHistoryToStorage === 'function') {
          saveOrderHistoryToStorage();
        }
      } catch (_) {}
      histSuppressHook = false;
      /* histSnapshot already = current; re-hashing all orders
         here was a second full pass on every local save. */
      scheduleHistorySync();
    }
    function installHistoryHooks() {
      histGuardLegacyTombstones();
      /* Mark explicit delete intent from the page's own actions;
         these are the ONLY removals allowed to tombstone. */
      try {
        if (typeof deleteHistoryOrder === 'function' &&
            !deleteHistoryOrder.__synergyHistSyncHook) {
          const originalDelete = deleteHistoryOrder;
          const deleteWrapper = function (orderId) {
            histMarkExplicitDelete([orderId]);
            return originalDelete.apply(this, arguments);
          };
          deleteWrapper.__synergyHistSyncHook = true;
          deleteHistoryOrder = deleteWrapper;
        }
      } catch (_) {}
      try {
        if (typeof confirmClearAllOrderHistory === 'function' &&
            !confirmClearAllOrderHistory.__synergyHistSyncHook) {
          const originalClear = confirmClearAllOrderHistory;
          const clearWrapper = function () {
            try {
              const isCompTab =
                (typeof activeOrderHistoryTab !== 'undefined' &&
                  activeOrderHistoryTab === 'completed');
              histMarkExplicitDelete((histLocalList() || [])
                .filter(order => order &&
                  Boolean(order.isCompleted) === isCompTab)
                .map(order => order.id));
            } catch (_) {}
            return originalClear.apply(this, arguments);
          };
          clearWrapper.__synergyHistSyncHook = true;
          confirmClearAllOrderHistory = clearWrapper;
        }
      } catch (_) {}
      if (!histHookInstalled) {
        try {
          const original =
            (typeof saveOrderHistoryToStorage === 'function')
              ? saveOrderHistoryToStorage : null;
          if (original && original.__synergyHistSyncHook) {
            histHookInstalled = true;
          } else if (original) {
            const wrapper = function (...args) {
              const result = original.apply(this, args);
              try { onHistorySaved(); } catch (_) {}
              return result;
            };
            wrapper.__synergyHistSyncHook = true;
            saveOrderHistoryToStorage = wrapper;
            histHookInstalled = true;
            histRefreshSnapshot();
          }
        } catch (_) {}
      }
      try {
        const loadOriginal =
          (typeof loadOrderHistoryFromStorage === 'function')
            ? loadOrderHistoryFromStorage : null;
        if (!loadOriginal) {
          histLoaded = true;
        } else if (!loadOriginal.__synergyHistSyncHook) {
          const loadWrapper = function (...args) {
            const result = loadOriginal.apply(this, args);
            histLoaded = true;
            histRefreshSnapshot();
            if (repVerified) syncHistory('history-loaded');
            return result;
          };
          loadWrapper.__synergyHistSyncHook = true;
          loadOrderHistoryFromStorage = loadWrapper;
        }
      } catch (_) { histLoaded = true; }
      if (!histModalHookInstalled) {
        try {
          const original =
            (typeof openOrderHistoryModal === 'function')
              ? openOrderHistoryModal : null;
          if (original && original.__synergyHistSyncHook) {
            histModalHookInstalled = true;
          } else if (original) {
            const wrapper = function (...args) {
              const result = original.apply(this, args);
              try {
                histEnsureStatusEl();
                histSetStatus(histStatusText ||
                  histIdleStatus());
                if (repVerified) syncHistory('modal-open');
              } catch (_) {}
              return result;
            };
            wrapper.__synergyHistSyncHook = true;
            openOrderHistoryModal = wrapper;
            histModalHookInstalled = true;
          }
        } catch (_) {}
      }
      return histHookInstalled;
    }
    function startHistorySync() {
      try { installHistoryHooks(); } catch (_) {}
      histEnsureStatusEl();
      try { startRealtimeOrders(); } catch (_) {}
      syncHistory('login');
      if (histLightTimer) clearInterval(histLightTimer);
      histLightTimer = setInterval(histLightCheck,
        HIST_LIGHT_CHECK_MS);
    }
    function stopHistorySync() {
      try { stopRealtimeOrders(); } catch (_) {}
      if (histLightTimer) {
        clearInterval(histLightTimer);
        histLightTimer = null;
      }
      if (histSyncTimer) {
        clearTimeout(histSyncTimer);
        histSyncTimer = null;
      }
    }
    try {
      window.addEventListener('online', () => {
        if (repVerified) syncHistory('online');
      });
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && repVerified) histLightCheck();
      });
    } catch (_) {}

    /* ---- recovery: restore tombstoned orders (last 7 days) ---- */
    let deletedListOpen = false;
    async function histFetchDeletedOrders() {
      const cutoff = new Date(
        Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const response = await repAuthFetch(SB_URL +
        '/rest/v1/orders?select=*&deleted=eq.true' +
        '&updated_at=gte.' + encodeURIComponent(cutoff) +
        '&order=updated_at.desc&limit=200', {}, 20000);
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const rows = await response.json();
      return Array.isArray(rows) ? rows : [];
    }
    async function histRestoreOrder(row) {
      if (!repVerified || !repSession ||
          !repSession.access_token) return false;
      const restored = Object.assign({}, row, {
        deleted: false,
        updated_at: new Date().toISOString()
      });
      const restoreResult = await histUpsertRows([restored]);
      if (restoreResult.failed.length) return false;
      const tombs = histReadTombstones();
      delete tombs[String(row.id)];
      histWriteTombstones(tombs);
      const state = histReadState();
      delete state.known[String(row.id)];
      histWriteState(state);
      /* Merge back into the local record immediately. */
      const local = histRowToLocal(restored);
      const list = (histLocalList() || []).slice();
      const index = list.findIndex(order =>
        String(order.id) === String(row.id));
      if (index !== -1) list[index] = local;
      else list.unshift(local);
      histApplyMerged(list);
      syncHistory('restore');
      return true;
    }
    async function toggleDeletedOrders() {
      const box = document.getElementById('synergyRepDeletedList');
      if (!box) return;
      if (deletedListOpen) {
        deletedListOpen = false;
        box.style.display = 'none';
        return;
      }
      deletedListOpen = true;
      box.style.display = 'block';
      if (!repVerified || !repSession ||
          !repSession.access_token) {
        box.textContent = 'سجّل دخول المندوب أولاً.';
        return;
      }
      box.textContent = '⏳ جارٍ تحميل المحذوفات…';
      try {
        const rows = await histFetchDeletedOrders();
        box.innerHTML = '';
        if (!rows.length) {
          box.textContent =
            'ما في طلبات محذوفة بآخر 7 أيام.';
          return;
        }
        rows.forEach(row => {
          const lines = Array.isArray(row.lines) ? row.lines : [];
          const item = document.createElement('div');
          item.style.cssText = 'padding:8px 10px;margin:6px 0;' +
            'background:#0b1120;border:1px solid #334155;' +
            'border-radius:10px;font-size:0.82rem;line-height:1.7';
          const when = (() => {
            try {
              return new Date(row.created_at)
                .toLocaleString('ar');
            } catch (_) { return row.created_at || ''; }
          })();
          const label = document.createElement('div');
          label.textContent =
            (row.customer_name || 'زبون بدون اسم') + ' · ' +
            when + ' · ' + lines.length + ' صنف · $' +
            Number(row.total_usd || 0).toFixed(2);
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.textContent = '♻️ استرجاع';
          btn.style.cssText = 'border:1.5px solid #ff7828;' +
            'background:transparent;color:#ffb37a;' +
            'border-radius:9px;padding:5px 14px;font:inherit;' +
            'font-size:0.82rem;font-weight:800;cursor:pointer;' +
            'margin-top:4px';
          btn.addEventListener('click', async () => {
            btn.disabled = true;
            btn.textContent = '⏳ عم يسترجع…';
            const ok = await histRestoreOrder(row);
            if (ok) {
              item.remove();
              if (!box.children.length) {
                box.textContent =
                  'ما في طلبات محذوفة بآخر 7 أيام.';
              }
            } else {
              btn.disabled = false;
              btn.textContent = '⚠️ فشل — جرّب مرة تانية';
            }
          });
          item.appendChild(label);
          item.appendChild(btn);
          box.appendChild(item);
        });
      } catch (error) {
        box.textContent =
          '⚠️ تعذر تحميل المحذوفات: ' + error.message;
      }
    }
    /* === history sync end === */

    /* ================= realtime order sync =================
       Owner: "بدي تحديث لحظي" — true instant updates, not just
       2s polling. Raw Phoenix websocket protocol (vsn 1.0.0,
       JSON text frames) to Supabase Realtime, no supabase-js
       CDN (the site must keep working offline; this socket is
       purely an online accelerator):
       - wss://<project>.supabase.co/realtime/v1/websocket
         ?apikey=<publishable>&vsn=1.0.0
       - phx_join on topic realtime:public:orders with
         config.postgres_changes [{event:'*',schema:'public',
         table:'orders'}] and the admin JWT as access_token.
         Realtime checks that token against RLS, so only a
         verified catalog admin receives order rows; anon (the
         publishable key alone) has no select policy on orders
         and receives nothing.
       - postgres_changes events do NOT apply the payload
         directly: they trigger the existing incremental
         syncHistory (debounced 300ms, changed id passed), so
         merge/tombstone/LWW logic stays the single path.
       - heartbeat every 25s on topic phoenix; a missed reply
         closes the socket. Reconnect backoff 1s→30s.
       - token refresh: session is refreshed before expiry and
         the new JWT is pushed with an access_token event.
       - DB prerequisite: public.orders must be in the
         supabase_realtime publication (see
         supabase_realtime_orders.sql). Until then joins may
         fail / system-error and the 2s polling fallback keeps
         working exactly as before; once the SQL is run, the
         reconnect loop picks realtime up without a reload.
       - only while a verified admin session exists; logout
         leaves the channel and closes the socket. */
    /* === realtime orders start === */
    const RT_TOPIC = 'realtime:public:orders';
    const RT_HEARTBEAT_MS = 25000;
    const RT_JOIN_TIMEOUT_MS = 10000;
    const RT_SYNC_DEBOUNCE_MS = 300;
    function rtNextRef() {
      rtRefSeq += 1;
      return String(rtRefSeq);
    }
    function rtSend(message) {
      if (!rtSocket || rtSocket.readyState !== 1) return false;
      try {
        rtSocket.send(JSON.stringify(message));
        return true;
      } catch (_) { return false; }
    }
    function rtRefreshStatus() {
      try {
        if (histStatusText &&
            histStatusText.indexOf('عم يزامن') !== -1) return;
        histSetStatus(histIdleStatus());
      } catch (_) {}
    }
    function rtTriggerSync(changedId, data) {
      if (changedId != null) {
        rtSyncChangedIds[String(changedId)] = true;
        /* Remember an INSERT in this debounce batch even if an
           UPDATE follows it, so the new-order toast still fires. */
        if (data &&
            String(data.type || '').toUpperCase() === 'INSERT') {
          rtSyncInsertId = String(changedId);
        }
      }
      if (rtSyncTimer) clearTimeout(rtSyncTimer);
      rtSyncTimer = setTimeout(() => {
        rtSyncTimer = null;
        if (!repVerified) return;
        const ids = Object.keys(rtSyncChangedIds);
        const insertId = rtSyncInsertId;
        rtSyncChangedIds = {};
        rtSyncInsertId = null;
        try {
          syncHistory('realtime',
            ids.length ? { changedIds: ids } : {});
        } catch (_) {}
        if (ordersListOpen) {
          try { refreshRepOrders(); } catch (_) {}
        }
        /* New-order toast via the existing watch poll, unless
           this insert is our own local order echoing back. */
        if (insertId != null) {
          const mine = (histLocalList() || []).some(order =>
            order && String(order.id) === insertId);
          if (!mine) {
            lastOrdersWatchPollAt = 0;
            try { pollNewOrders(); } catch (_) {}
          }
        }
      }, RT_SYNC_DEBOUNCE_MS);
    }
    function rtScheduleReconnect() {
      if (!rtWanted || !repVerified || rtReconnectTimer) return;
      const delay = Math.min(30000,
        1000 * Math.pow(2, rtReconnectAttempts));
      rtReconnectAttempts += 1;
      rtReconnectTimer = setTimeout(() => {
        rtReconnectTimer = null;
        if (rtWanted && repVerified) rtConnect();
      }, delay);
    }
    function rtClearSocketTimers() {
      if (rtHeartbeatTimer) {
        clearInterval(rtHeartbeatTimer);
        rtHeartbeatTimer = null;
      }
      if (rtJoinTimer) {
        clearTimeout(rtJoinTimer);
        rtJoinTimer = null;
      }
      rtHeartbeatRef = null;
    }
    function rtStartHeartbeat(socket) {
      if (rtHeartbeatTimer) clearInterval(rtHeartbeatTimer);
      rtHeartbeatTimer = setInterval(() => {
        if (socket !== rtSocket) return;
        if (rtHeartbeatRef) {
          /* No reply to the last heartbeat: dead socket. */
          rtLastError = 'heartbeat timeout';
          try { socket.close(); } catch (_) {}
          return;
        }
        const ref = rtNextRef();
        if (rtSend({ topic: 'phoenix', event: 'heartbeat',
            payload: {}, ref })) {
          rtHeartbeatRef = ref;
        }
      }, RT_HEARTBEAT_MS);
    }
    function rtOnMessage(socket, event) {
      if (socket !== rtSocket) return;
      let msg = null;
      try {
        msg = JSON.parse(
          typeof event.data === 'string' ? event.data : '');
      } catch (_) { return; }
      if (!msg || typeof msg !== 'object') return;
      const payload = msg.payload || {};
      if (msg.event === 'phx_reply') {
        if (msg.topic === 'phoenix') {
          if (msg.ref === rtHeartbeatRef) {
            rtHeartbeatRef = null;
          }
          return;
        }
        if (msg.topic === RT_TOPIC &&
            msg.ref === rtJoinRef) {
          if (payload.status === 'ok') {
            rtJoined = true;
            rtReconnectAttempts = 0;
            rtLastError = '';
            if (rtJoinTimer) {
              clearTimeout(rtJoinTimer);
              rtJoinTimer = null;
            }
            rtRefreshStatus();
            /* Catch up on anything missed while disconnected. */
            rtTriggerSync(null, null);
          } else {
            rtJoined = false;
            rtLastError = 'join rejected: ' +
              JSON.stringify(payload.response || payload)
                .slice(0, 200);
            rtRefreshStatus();
            try { socket.close(); } catch (_) {}
          }
        }
        return;
      }
      if (msg.event === 'postgres_changes' &&
          msg.topic === RT_TOPIC) {
        const data = payload.data || payload;
        const record = data.record || {};
        const oldRecord = data.old_record || {};
        rtTriggerSync(
          record.id != null ? record.id : oldRecord.id, data);
        return;
      }
      if (msg.event === 'system' &&
          payload.extension === 'postgres_changes' &&
          (payload.status === 'error' ||
            payload.status === 'timeout')) {
        /* e.g. orders not in the realtime publication yet:
           fall back to 2s polling and keep retrying with
           backoff so running the SQL needs no reload. */
        rtJoined = false;
        rtLastError = String(payload.message || payload.status);
        rtRefreshStatus();
        try { socket.close(); } catch (_) {}
        return;
      }
      if ((msg.event === 'phx_error' ||
            msg.event === 'phx_close') &&
          msg.topic === RT_TOPIC) {
        rtJoined = false;
        rtRefreshStatus();
        try { socket.close(); } catch (_) {}
      }
    }
    function rtConnect() {
      if (!rtWanted || !repVerified || !repSession ||
          !repSession.access_token) return false;
      if (typeof WebSocket === 'undefined') return false;
      if (rtSocket && rtSocket.readyState <= 1) return true;
      let socket;
      try {
        const url = SB_URL.replace(/^https:/i, 'wss:')
          .replace(/^http:/i, 'ws:') +
          '/realtime/v1/websocket?apikey=' +
          encodeURIComponent(SB_KEY) + '&vsn=1.0.0';
        socket = new WebSocket(url);
      } catch (error) {
        rtLastError = error.message || String(error);
        rtScheduleReconnect();
        return false;
      }
      rtSocket = socket;
      rtJoined = false;
      socket.onopen = () => {
        if (socket !== rtSocket) return;
        rtJoinRef = rtNextRef();
        rtSend({
          topic: RT_TOPIC,
          event: 'phx_join',
          payload: {
            config: {
              broadcast: { ack: false, self: false },
              presence: { key: '' },
              postgres_changes: [{
                event: '*', schema: 'public', table: 'orders'
              }]
            },
            access_token: repSession.access_token
          },
          ref: rtJoinRef,
          join_ref: rtJoinRef
        });
        rtLastToken = repSession.access_token;
        if (rtJoinTimer) clearTimeout(rtJoinTimer);
        rtJoinTimer = setTimeout(() => {
          rtJoinTimer = null;
          if (socket === rtSocket && !rtJoined) {
            rtLastError = 'join timeout';
            try { socket.close(); } catch (_) {}
          }
        }, RT_JOIN_TIMEOUT_MS);
        rtStartHeartbeat(socket);
      };
      socket.onmessage = event => rtOnMessage(socket, event);
      socket.onerror = () => {
        if (socket !== rtSocket) return;
        rtLastError = 'websocket error';
        try { socket.close(); } catch (_) {}
      };
      socket.onclose = () => {
        if (socket !== rtSocket) return;
        rtSocket = null;
        rtJoined = false;
        rtJoinRef = null;
        rtClearSocketTimers();
        rtRefreshStatus();
        rtScheduleReconnect();
      };
      return true;
    }
    function startRealtimeOrders() {
      if (!repVerified || !repSession ||
          !repSession.access_token) return false;
      rtWanted = true;
      rtScheduleTokenRefresh();
      if (rtReconnectTimer) {
        clearTimeout(rtReconnectTimer);
        rtReconnectTimer = null;
      }
      return rtConnect();
    }
    function stopRealtimeOrders() {
      rtWanted = false;
      rtJoined = false;
      if (rtReconnectTimer) {
        clearTimeout(rtReconnectTimer);
        rtReconnectTimer = null;
      }
      if (rtSyncTimer) {
        clearTimeout(rtSyncTimer);
        rtSyncTimer = null;
      }
      if (rtTokenTimer) {
        clearTimeout(rtTokenTimer);
        rtTokenTimer = null;
      }
      rtSyncChangedIds = {};
      rtSyncInsertId = null;
      rtClearSocketTimers();
      const socket = rtSocket;
      rtSocket = null;
      rtJoinRef = null;
      rtLastToken = '';
      if (socket) {
        try {
          if (socket.readyState === 1) {
            socket.send(JSON.stringify({
              topic: RT_TOPIC, event: 'phx_leave',
              payload: {}, ref: rtNextRef()
            }));
          }
        } catch (_) {}
        try { socket.close(); } catch (_) {}
      }
      rtRefreshStatus();
    }
    /* ---- access-token upkeep ---- */
    function rtSessionExpiryMs() {
      if (!repSession) return 0;
      const exp = Number(repSession.expires_at || 0);
      if (exp > 0) return exp * 1000;
      try {
        const part = String(repSession.access_token || '')
          .split('.')[1];
        const json = JSON.parse(atob(
          part.replace(/-/g, '+').replace(/_/g, '/')));
        return Number(json.exp || 0) * 1000;
      } catch (_) { return 0; }
    }
    function rtScheduleTokenRefresh(delayOverrideMs) {
      if (rtTokenTimer) {
        clearTimeout(rtTokenTimer);
        rtTokenTimer = null;
      }
      if (!repSession || !repSession.refresh_token) return;
      let delay = delayOverrideMs;
      if (delay == null) {
        const expiry = rtSessionExpiryMs();
        if (!expiry) return;
        /* Refresh a minute before expiry; a restored session
           already near/past expiry refreshes almost at once. */
        delay = Math.max(5000, expiry - Date.now() - 60000);
      }
      delay = Math.min(delay, 2147483647);
      rtTokenTimer = setTimeout(() => {
        rtTokenTimer = null;
        rtRefreshToken();
      }, delay);
    }
    async function rtRefreshToken() {
      if (!repVerified || !repSession) return false;
      /* Shared single-flight refresh (auth recovery block):
         stores rotation before verify, pushes the new JWT to
         the channel via storeSession -> rtOnSessionStored,
         schedules the next refresh, and expires gracefully
         with a re-login prompt if the refresh token is dead
         instead of leaving sync stuck on HTTP 401. */
      const result = await refreshRepSessionOnce();
      if (result.ok) return true;
      if (result.error === 'network') {
        rtScheduleTokenRefresh(30000);
      }
      return false;
    }
    function rtOnSessionStored(auth) {
      if (!auth || !auth.access_token) return;
      if (auth.access_token !== rtLastToken) {
        rtLastToken = auth.access_token;
        if (rtSocket && rtSocket.readyState === 1 &&
            rtJoinRef) {
          rtSend({
            topic: RT_TOPIC,
            event: 'access_token',
            payload: { access_token: auth.access_token },
            ref: rtNextRef(),
            join_ref: rtJoinRef
          });
        }
      }
      rtScheduleTokenRefresh();
    }
    try {
      window.addEventListener('online', () => {
        if (rtWanted && repVerified && !rtJoined) {
          startRealtimeOrders();
        }
      });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden || !rtWanted || !repVerified) return;
        /* Timers are throttled while hidden/asleep, so the
           proactive refresh may be long overdue on wake:
           refresh now if expiry is near/past instead of
           letting the next sync tick hit HTTP 401 first. */
        const expiry = rtSessionExpiryMs();
        if (expiry && expiry - Date.now() < 60000) {
          rtRefreshToken();
        }
        if (!rtJoined) startRealtimeOrders();
      });
    } catch (_) {}
    /* === realtime orders end === */

    /* ================= manual site/app update =================
       Owner asked for an update button («في زر تحديث»): the
       installed app / site normally refreshes itself online
       (network-first shell), but phone cache can still leave an
       old version showing. This button forces it:
       - verified admin only (it lives in the session view);
       - offline: toast only, nothing destructive — the cached
         shell is exactly what keeps the site opening offline;
       - online: toast, fetch the bare shell URLs with
         cache:'reload' (Pages sends max-age=600; a ?v=
         no-store probe left the bare script URL stale and
         the SW re-cached it), unregister the service
         worker(s) so the reload is not intercepted (the
         next load re-registers it), delete ONLY shell
         caches (synergy-sw-*-shell), keep the images cache
         (synergy-sw-v1-images,
         ~11MB of product photos) and all of localStorage
         (catalog cache, order record, queues, session), then
         reload with a cache-busting ?v= stamp. */
    /* === site update start === */
    /* Visible version stamp: derived from the build stamp
       catalog-loader.js sets in <head> (window.__synergyBuild,
       e.g. 'synergy-sw-v67' -> 'v67'), so the number the
       customer sees always matches the deployed build and
       never goes stale again (owner 2026-12-18: «وغير رقم
       الاصدار بالموقع» — it still read 2026-12-16.20 on v65).
       The stamp + «أحدث نسخة» pill is public (no rep tools);
       the rep-panel button shares the same refresh core. */
    const SITE_VERSION = (function () {
      try {
        const m = String(window.__synergyBuild || '')
          .match(/v(\d+)\s*$/);
        if (m) return 'v' + m[1];
      } catch (_) {}
      return 'v67';
    })();
    const SEEN_VERSION_KEY = 'synergy_seen_version_v1';
    let siteUpdateInFlight = false;

    function versionIsNewer(a, b) {
      const pa = (String(a).match(/\d+/g) || []).map(Number);
      const pb = (String(b).match(/\d+/g) || []).map(Number);
      for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
        const x = pa[i] || 0, y = pb[i] || 0;
        if (x !== y) return x > y;
      }
      return false;
    }

    /* Only replace the stale copy after the newest version is
       successfully fetched. Root cause of the stuck stamp
       (owner on .1 while .2 was live): GitHub Pages serves
       supabase-sync.js with Cache-Control: max-age=600, and
       the old probe fetched a cache-busted ?v= URL with
       no-store — that proved the new version exists but left
       the bare-URL HTTP-cache entry (the one the page's
       script tag loads) stale for up to 10 minutes. The
       service worker's network-first fetch(request) then
       answered from that stale HTTP cache and re-populated
       the shell cache with the old script, so deleting the
       shell cache alone never helped.
       Fix: fetch the BARE shell URLs with cache:'reload',
       which bypasses the HTTP cache AND stores the fresh
       response in it, so the reload's script tag and any
       SW fetch both see the newest copy. If the sync script
       fetch fails (net dropped, server error) keep the
       working copy and delete nothing. */
    async function fetchLatestVersion() {
      if (typeof fetch !== 'function') return true;
      let timer = null;
      try {
        const base = new URL(window.location.href);
        if (!base.pathname.endsWith('/') &&
            !base.pathname.endsWith('.html')) {
          base.pathname += '/';
        }
        const opts = { cache: 'reload' };
        if (typeof AbortController === 'function') {
          const ctrl = new AbortController();
          opts.signal = ctrl.signal;
          timer = setTimeout(() => ctrl.abort(), 8000);
        }
        const scriptUrl =
          new URL('supabase-sync.js', base.href);
        const resp = await fetch(scriptUrl.href, opts);
        if (!resp || !resp.ok) return false;
        /* Best-effort: refresh the HTTP cache for the rest
           of the shell too (exact bare URLs the SW install
           and the page request). Failures here must not
           block the refresh — the script already landed. */
        const shellPaths = ['./', 'index.html',
          'supabase-config.js', 'manifest.webmanifest'];
        await Promise.all(shellPaths.map(path =>
          fetch(new URL(path, base.href).href,
            { cache: 'reload' }).catch(() => null)));
        return true;
      } catch (_) {
        return false;
      } finally {
        if (timer) clearTimeout(timer);
      }
    }

    function setUpdateButtonsDisabled(disabled) {
      ['synergyRepUpdate', 'synergyVersionStamp']
        .forEach(id => {
          const el = document.getElementById(id);
          if (el) el.disabled = disabled;
        });
    }

    async function performSiteUpdate(isPublic) {
      if (siteUpdateInFlight) return false;
      if (navigator.onLine === false) {
        if (isPublic) {
          repToast('📴 ما في نت، ضلّت النسخة الحالية شغالة');
        } else {
          repToast('📴 ما في نت، التحديث بيصير بس يرجع النت');
          repStatus('📴 ما في نت، التحديث بيصير بس يرجع النت',
            true);
        }
        return false;
      }
      siteUpdateInFlight = true;
      setUpdateButtonsDisabled(true);
      repToast('⏳ عم يحدّث…');
      if (!isPublic) repStatus('⏳ عم يحدّث…');
      const fetched = await fetchLatestVersion();
      if (!fetched) {
        siteUpdateInFlight = false;
        setUpdateButtonsDisabled(false);
        repToast('⚠️ ما وصلت النسخة الجديدة، ' +
          'ضلّت النسخة الحالية شغالة');
        if (!isPublic) {
          repStatus('⚠️ ما وصلت النسخة الجديدة، ' +
            'ضلّت النسخة الحالية شغالة', true);
        }
        return false;
      }
      try {
        /* v188 root fix: never unregister/delete the shell
           before the new worker has precached. Ask for an
           update and wait for the new worker to activate
           (its install now fails unless precache is complete,
           and activate cleans old shells itself). Images and
           offline shell stay intact throughout. */
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker
            .getRegistration('./').catch(() => null);
          if (reg) {
            await reg.update().catch(() => {});
            const worker = reg.installing || reg.waiting;
            if (worker) {
              await new Promise(resolve => {
                const done = () => resolve();
                const t = setTimeout(done, 8000);
                worker.addEventListener('statechange', () => {
                  if (worker.state === 'activated' ||
                      worker.state === 'redundant') {
                    clearTimeout(t); done();
                  }
                });
              });
            }
          }
        }
      } catch (_) {}
      try {
        /* v304: the rep secret was stripped from the URL, so
           this update reload used to land on the plain stopped
           link («ما فتح»). Keep this tab on the rep login gate
           (remembered session restores there). */
        if (repVerified || window.__synergyAdminLoginRequired) {
          try {
            window.sessionStorage.setItem(
              'synergy_rep_entry_tab_v1', '1');
          } catch (_) {}
        }
        const url = new URL(window.location.href);
        url.searchParams.set('v', String(Date.now()));
        window.location.href = url.href;
      } catch (_) {
        window.location.reload();
      }
      return true;
    }

    async function updateSiteApp() {
      if (!repVerified) {
        repStatus('سجّل دخول المندوب أولاً.', true);
        return false;
      }
      return performSiteUpdate(false);
    }

    /* Public one-tap refresh beside the version stamp. Same
       core, no login, exposes no rep tools; cart, login,
       orders and local edits live in localStorage/session
       storage, which this never touches. */
    async function refreshToLatest() {
      return performSiteUpdate(true);
    }

    /* Single source for update-ready state (owner 2026-12-21:
       «بدي يبين اذا في تحديث» / «زر تحديث يصير يضوي»).
       Detection is service-worker native: ask the active /
       waiting / installing worker its VERSION (sw.js answers
       SYNERGY_GET_VERSION) and compare with this page's
       SITE_VERSION. Newer worker ready -> the update button
       glows; same version -> normal, no false glow. Checking
       never reloads the page; applying stays the manual tap
       (owner rule: no automatic reload ever). */
    let updateReadyVersion = null;
    function setUpdateReady(latestVersion) {
      updateReadyVersion = latestVersion || null;
      const pill = document.getElementById('synergyVersionStamp');
      const repBtn = document.getElementById('synergyRepUpdate');
      [pill, repBtn].forEach(el => {
        if (el) el.classList.toggle(
          'synergy-update-ready', !!updateReadyVersion);
      });
      if (!pill) return;
      const label = pill.querySelector('span');
      const action = document.getElementById(
        'synergyVersionRefreshLabel');
      if (updateReadyVersion) {
        if (label) label.textContent =
          updateReadyVersion === true
            ? 'في تحديث'
            : 'في تحديث ' + updateReadyVersion;
        if (action) action.textContent = '✨ حدّث';
        pill.title = 'في تحديث جاهز — كبس للتحديث';
        pill.setAttribute('aria-label',
          'في تحديث جاهز للموقع — كبس للتحديث');
      } else {
        if (label) label.textContent = 'الإصدار ' + SITE_VERSION;
        if (action) action.textContent = '🔄 تحديث';
        pill.title = 'تحديث الموقع لأحدث نسخة';
        pill.setAttribute('aria-label',
          'الإصدار ' + SITE_VERSION + ' — تحديث لأحدث نسخة');
      }
    }
    function queryWorkerVersion(worker) {
      return new Promise(resolve => {
        if (!worker || typeof MessageChannel !== 'function') {
          resolve(null); return;
        }
        let done = false;
        const finish = value => {
          if (!done) { done = true; resolve(value); }
        };
        try {
          const channel = new MessageChannel();
          channel.port1.onmessage = event => {
            const data = event && event.data;
            const m = data && String(data.version || '')
              .match(/v(\d+)\s*$/);
            finish(m ? 'v' + m[1] : null);
          };
          setTimeout(() => finish(null), 1500);
          worker.postMessage(
            { type: 'SYNERGY_GET_VERSION' }, [channel.port2]);
        } catch (_) { finish(null); }
      });
    }
    async function checkWorkerForUpdate(worker, assumeNewer) {
      if (!worker || worker.state === 'redundant') return;
      const version = await queryWorkerVersion(worker);
      if (version) {
        setUpdateReady(
          versionIsNewer(version, SITE_VERSION) ? version : null);
      } else if (assumeNewer &&
          navigator.serviceWorker.controller &&
          worker !== navigator.serviceWorker.controller) {
        /* Pre-glow worker without the version reply: an
           installed successor beside a live controller is
           itself proof a newer shell is ready. */
        setUpdateReady(true);
      }
    }
    function watchForSiteUpdate() {
      try {
        if (!('serviceWorker' in navigator) ||
            !/^https?:$/.test(window.location.protocol)) return;
        navigator.serviceWorker.getRegistration('./')
          .then(reg => {
            if (!reg) return;
            const track = worker => {
              if (!worker) return;
              worker.addEventListener('statechange', () => {
                if (worker.state === 'installed' ||
                    worker.state === 'activated') {
                  checkWorkerForUpdate(worker, true);
                }
              });
              if (worker.state === 'installed' ||
                  worker.state === 'activated' ||
                  worker.state === 'activating') {
                checkWorkerForUpdate(worker, true);
              }
            };
            track(reg.installing);
            track(reg.waiting);
            if (reg.active) checkWorkerForUpdate(reg.active, false);
            reg.addEventListener('updatefound', () => {
              track(reg.installing);
            });
            const checkNow = () => {
              if (navigator.onLine === false) return;
              reg.update().then(() => {
                track(reg.installing);
                track(reg.waiting);
                if (reg.active) {
                  checkWorkerForUpdate(reg.active, false);
                }
              }).catch(() => {});
            };
            /* Lightweight native check only (browser fetches
               sw.js itself, updateViaCache:'none'); no shell
               download, no reload. */
            setTimeout(checkNow, 4000);
            setInterval(() => {
              if (!document.hidden) checkNow();
            }, 5 * 60 * 1000);
            document.addEventListener('visibilitychange', () => {
              if (!document.hidden) checkNow();
            });
            window.addEventListener('online', checkNow);
          }).catch(() => {});
        navigator.serviceWorker.addEventListener(
          'controllerchange', () => {
            checkWorkerForUpdate(
              navigator.serviceWorker.controller, true);
          });
      } catch (_) {}
    }

    function initVersionStamp() {
      if (!document.body ||
          document.getElementById('synergyVersionStamp')) return;
      const style = document.createElement('style');
      style.id = 'synergyVersionStyles';
      style.textContent =
        /* Owner 2026-12-13: stamp looked ugly — keep it a tiny,
           quiet corner label; tap still fetches the latest. */
        /* v253 UI option 1: version pill high contrast in both
           themes (was pale/faded, hard to read). */
        '#synergyVersionStamp{position:static;' +
        'direction:rtl;display:inline-flex;vertical-align:middle;' +
        'margin-inline-start:8px;white-space:nowrap;' +
        'align-items:center;gap:5px;min-height:24px;' +
        'padding:2px 9px;border-radius:999px;border:0;' +
        'background:#0f172a;color:#ffffff;' +
        'font:inherit;font-size:0.68rem;font-weight:800;' +
        'cursor:pointer;opacity:1}' +
        '#synergyVersionStamp b{color:#fbbf24;font-weight:900}' +
        'body.dark-theme #synergyVersionStamp{background:#f59e0b;color:#111827}' +
        'body.dark-theme #synergyVersionStamp b{color:#111827}' +
        /* v90 owner: one version number only, hide catalog badge */
        '#catalogVersionBadge{display:none !important}' +
        '#synergyVersionStamp:disabled{opacity:0.6;cursor:wait}' +
        /* Owner 2026-12-21: «زر تحديث يصير يضوي» — the update
           button itself glows when a newer shell is ready, and
           returns to normal on the latest version. Glow only,
           never an automatic reload. */
        '#synergyVersionStamp.synergy-update-ready,' +
        '#synergyRepUpdate.synergy-update-ready{' +
        'background:linear-gradient(135deg,#16a34a,#f59e0b) !important;' +
        'color:#ffffff !important;' +
        'animation:synergyUpdateGlow 1.6s ease-in-out infinite}' +
        '#synergyVersionStamp.synergy-update-ready b{color:#ffffff}' +
        'body.dark-theme #synergyVersionStamp.synergy-update-ready,' +
        'body.dark-theme #synergyRepUpdate.synergy-update-ready{' +
        'background:linear-gradient(135deg,#22c55e,#fbbf24) !important;' +
        'color:#111827 !important}' +
        'body.dark-theme #synergyVersionStamp.synergy-update-ready b{' +
        'color:#111827}' +
        '@keyframes synergyUpdateGlow{' +
        '0%,100%{box-shadow:0 0 0 0 rgba(245,158,11,0.55),' +
        '0 0 6px rgba(245,158,11,0.35)}' +
        '50%{box-shadow:0 0 0 5px rgba(245,158,11,0.18),' +
        '0 0 18px rgba(245,158,11,0.95)}}' +
        '@media (prefers-reduced-motion:reduce){' +
        '#synergyVersionStamp.synergy-update-ready,' +
        '#synergyRepUpdate.synergy-update-ready{animation:none;' +
        'outline:3px solid #f59e0b;outline-offset:2px}}';
      document.head.appendChild(style);
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.id = 'synergyVersionStamp';
      pill.title = 'تحديث الموقع لأحدث نسخة';
      pill.setAttribute('aria-label',
        'الإصدار ' + SITE_VERSION + ' — تحديث لأحدث نسخة');
      const label = document.createElement('span');
      label.textContent = 'الإصدار ' + SITE_VERSION;
      const action = document.createElement('b');
      action.id = 'synergyVersionRefreshLabel';
      action.textContent = '🔄 تحديث';
      pill.appendChild(label);
      pill.appendChild(action);
      /* The whole pill is the tap target. */
      pill.addEventListener('click', () => { refreshToLatest(); });
      /* Owner 2026-12-13: «حكو فوق ناح الاسم» — beside the brand
         name in the header, not floating over the catalog. */
      const brandTitle = document.querySelector('.brand-title');
      if (brandTitle && brandTitle.parentNode) {
        brandTitle.parentNode.insertBefore(pill, brandTitle.nextSibling);
      } else {
        pill.style.position = 'fixed';
        pill.style.left = '10px';
        pill.style.bottom = '86px';
        pill.style.zIndex = '94';
        document.body.appendChild(pill);
      }

      if (updateReadyVersion) setUpdateReady(updateReadyVersion);
      watchForSiteUpdate();

      /* After a refresh lands on a newer version, say so once.
         First sight of the stamp just records the version. */
      try {
        const seen = window.localStorage
          .getItem(SEEN_VERSION_KEY);
        if (seen && versionIsNewer(SITE_VERSION, seen)) {
          setTimeout(() => {
            repToast('✅ صرت على أحدث نسخة ' +
              '(الإصدار ' + SITE_VERSION + ')');
          }, 1200);
        }
        if (seen !== SITE_VERSION) {
          window.localStorage
            .setItem(SEEN_VERSION_KEY, SITE_VERSION);
        }
      } catch (_) {}
    }
    /* === site update end === */

    let generateShareLink = null;
    function initRepUI() {
      if (document.getElementById('synergyRepBtn')) return;
      const style = document.createElement('style');
      style.id = 'synergyRepStyles';
      style.textContent = `
        #synergyRepBtn{white-space:nowrap;border-color:rgba(255,120,40,0.55) !important}
        #synergyRepOverlay{z-index:10000}
        #synergyRepPanel{width:min(360px,calc(100vw - 24px));max-height:calc(100dvh - 24px);overflow-y:auto;overscroll-behavior:contain;box-sizing:border-box;background:linear-gradient(160deg,#0f172a,#1e293b);color:#f8fafc;border:1px solid rgba(255,120,40,0.45);border-radius:18px;padding:20px 18px;direction:rtl;font-family:inherit;box-shadow:0 18px 50px rgba(0,0,0,0.5)}
        #synergyRepPanel h2{font-size:1.05rem;font-weight:900;margin:0 0 4px}
        #synergyRepPanel p{font-size:0.8rem;color:#cbd5e1;line-height:1.6;margin:0 0 12px}
        #synergyRepPanel label{display:block;font-size:0.78rem;font-weight:800;color:#fdba74;margin:10px 0 4px}
        #synergyRepPanel input{box-sizing:border-box;width:100%;min-height:48px;padding:11px 12px;border-radius:11px;border:1.5px solid #334155;background:#0b1120;color:#f8fafc;font-size:1rem;direction:ltr;text-align:left;outline:none}
        #synergyRepPanel input:focus{border-color:#ff7828}
        .synergy-rep-primary{box-sizing:border-box;width:100%;min-height:50px;margin-top:16px;border:0;border-radius:12px;background:linear-gradient(135deg,#ff7828,#ea580c);color:#fff;font:inherit;font-size:0.95rem;font-weight:900;cursor:pointer}
        .synergy-rep-primary:disabled{opacity:0.6;cursor:wait}
        .synergy-rep-ghost{box-sizing:border-box;width:100%;min-height:46px;margin-top:9px;border-radius:12px;border:1.5px solid #334155;background:transparent;color:#e2e8f0;font:inherit;font-size:0.88rem;font-weight:800;cursor:pointer}
        #synergyRepStatus{min-height:1.4em;font-size:0.82rem;font-weight:700;line-height:1.6;margin-top:12px}
        #synergyRepWho{font-size:0.85rem;font-weight:800;color:#a7f3d0;word-break:break-all}
        #synergyRepPanel .synergy-rep-remember{display:flex;align-items:center;gap:8px;margin-top:12px;font-size:0.85rem;font-weight:800;color:#e2e8f0;cursor:pointer}
        #synergyRepPanel .synergy-rep-remember input{width:20px;min-height:20px;accent-color:#ff7828}
      `;
      document.head.appendChild(style);

      repButton = document.createElement('button');
      repButton.type = 'button';
      repButton.id = 'synergyRepBtn';
      repButton.className = 'btn-header';
      repButton.textContent = '🔐 دخول المندوب';
      repButton.title = 'دخول المندوب / الإدارة';
      /* Owner 2026-12-13: «ما بدي ياها» — no menu on tap. A tap
         toggles customer/rep mode directly (like the old file);
         a long-press still opens the panel for the order record,
         offline copy, recovery and logout. Logged-out tap opens
         the login panel as before. */
      let repLongPressTimer = null;
      let repLongPressFired = false;
      const repPressStart = () => {
        repLongPressFired = false;
        if (!repLoggedIn()) return;
        repLongPressTimer = setTimeout(() => {
          repLongPressFired = true;
          openRepPanel();
        }, 600);
      };
      const repPressEnd = () => {
        if (repLongPressTimer) clearTimeout(repLongPressTimer);
        repLongPressTimer = null;
      };
      repButton.addEventListener('pointerdown', repPressStart);
      repButton.addEventListener('pointerup', repPressEnd);
      repButton.addEventListener('pointerleave', repPressEnd);
      repButton.addEventListener('contextmenu', event => {
        if (repLoggedIn()) event.preventDefault();
      });
      repButton.addEventListener('click', () => {
        if (repLongPressFired) { repLongPressFired = false; return; }
        if (!repLoggedIn()) { openRepPanel(); return; }
        setRepMode(!repModeActive);
        try {
          if (typeof showToast === 'function') {
            showToast(repModeActive
              ? '🧑‍💼 وضع المندوب مفعّل'
              : '👁️ وضع الزبون');
          }
        } catch (_) {}
      });
      const headerActions = document.querySelector('.header-actions');
      if (headerActions) headerActions.appendChild(repButton);
      else document.body.appendChild(repButton);

      repOverlay = document.createElement('div');
      repOverlay.id = 'synergyRepOverlay';
      repOverlay.addEventListener('click', (e) => {
        if (e.target && e.target.id === 'synergyRepEmergency') {
          window.location.replace('./fix.html?r=' + Date.now());
        }
      });
      repOverlay.className = 'modal-overlay';
      repOverlay.innerHTML =
        '<section id="synergyRepPanel" role="dialog" aria-modal="true" ' +
        'aria-label="دخول المندوب">' +
        '<h2>🔐 دخول المندوب</h2>' +
        '<p>سجّل بنفس بريد وكلمة مرور الإدارة، وبيتفعّل وضع ' +
        'المندوب بنفس هالصفحة بأدوات التعديل.</p>' +
        '<div id="synergyRepLoginView">' +
        '<form id="synergyRepForm">' +
        '<label for="synergyRepEmail">البريد الإلكتروني</label>' +
        '<input id="synergyRepEmail" type="email" ' +
        'autocomplete="username" inputmode="email" required>' +
        '<label for="synergyRepPassword">كلمة المرور</label>' +
        '<input id="synergyRepPassword" type="password" ' +
        'autocomplete="current-password" required>' +
        '<label class="synergy-rep-remember">' +
        '<input id="synergyRepRemember" type="checkbox" checked>' +
        'تذكّر هالجهاز</label>' +
        '<button type="submit" class="synergy-rep-primary" ' +
        'id="synergyRepSubmit">تسجيل الدخول وتفعيل وضع المندوب</button>' +
        '</form>' +
        '<button type="button" class="synergy-rep-ghost" ' +
        'id="synergyRepEmergency">🆘 ما فتح؟ إلغاء تسجيل + مسح كاش + فتح</button>' +
        '</div>' +
        '<div id="synergyRepSessionView" style="display:none">' +
        '<div id="synergyRepWho"></div>' +
        '<button type="button" class="synergy-rep-primary" ' +
        'id="synergyRepToggle">🧑‍💼 تفعيل وضع المندوب</button>' +
        '<button type="button" class="synergy-rep-ghost" ' +
        'id="synergyRepShare">🔗 رابط مشاركة</button>' +
        '<div id="synergyRepShareRow" ' +
        'style="display:none;gap:10px;align-items:center;' +
        'margin-top:8px">' +
        '<input id="synergyRepShareLink" readonly ' +
        'style="flex:1;min-width:0" ' +
        'aria-label="رابط المشاركة">' +
        '<canvas id="synergyRepShareQr" width="656" ' +
        'height="656" aria-label="رمز QR لرابط المشاركة" ' +
        'style="width:140px;height:140px;background:#fff;' +
        'border-radius:10px;padding:6px;box-sizing:border-box;' +
        'flex:none"></canvas></div>' +
        '<button type="button" class="synergy-rep-ghost" ' +
        'id="synergyRepOffline">⬇️ نسخة أوفلاين</button>' +
        '<button type="button" class="synergy-rep-ghost" ' +
        'id="synergyRepOrders">📚 سجل الطلبات</button>' +
        '<div id="synergyRepHistSyncStatus" ' +
        'style="font-size:0.78rem;font-weight:800;color:#94a3b8;' +
        'margin-top:8px;text-align:right"></div>' +
        '<div id="synergyRepOrdersList" ' +
        'style="display:none;max-height:300px;overflow:auto;' +
        'margin-top:10px;text-align:right"></div>' +
        '<button type="button" class="synergy-rep-ghost" ' +
        'id="synergyRepDeleted">♻️ استرجاع المحذوفات</button>' +
        '<div id="synergyRepDeletedList" ' +
        'style="display:none;max-height:300px;overflow:auto;' +
        'margin-top:10px;text-align:right"></div>' +
        '<button type="button" class="synergy-rep-ghost" ' +
        'id="synergyRepUpdate">🔄 تحديث الموقع/التطبيق</button>' +
        '<button type="button" class="synergy-rep-ghost" ' +
        'id="synergyRepOpen">🛠️ فتح محرر الإدارة</button>' +
        '<button type="button" class="synergy-rep-ghost" ' +
        'id="synergyRepLogout">تسجيل خروج</button>' +
        '</div>' +
        '<div id="synergyRepStatus" role="status" ' +
        'aria-live="polite"></div>' +
        '<button type="button" class="synergy-rep-ghost" ' +
        'id="synergyRepClose">إغلاق</button>' +
        '</section>';
      document.body.appendChild(repOverlay);

      repOverlay.addEventListener('click', event => {
        if (event.target === repOverlay) closeRepPanel();
      });
      document.addEventListener('keydown', event => {
        if (event.key === 'Escape') closeRepPanel();
      });
      document.getElementById('synergyRepClose')
        .addEventListener('click', closeRepPanel);
      document.getElementById('synergyRepToggle')
        .addEventListener('click', () => {
          setRepMode(!repModeActive);
          repStatus(repModeActive
            ? '🧑‍💼 وضع المندوب مفعّل — أدوات التعديل ظاهرة.'
            : '👁️ عم تعرض وضع الزبون. جلستك لسا مسجلة.');
          if (repModeActive) closeRepPanel();
        });
      /* v298/v305: owner 2026-12-22 share-link feature inside
         the site itself: rep generates a one-session link (no
         time expiry — burns only on refresh/leave) and copies
         it to send. Signature key must match catalog-loader.js
         validation. */
      generateShareLink = function () {
          /* v316 root fix: v314 generated the link only inside
             the hidden rep panel and reported only there, so
             when device share was unavailable/aborted/failed
             (desktop live check) the tap looked dead and no
             temporary link was visible. Generate synchronously
             in the tap gesture, open device share immediately,
             and on any non-share outcome show the link + QR
             visibly in the opened panel and copy it. */
          /* v333 price protection: the token is minted by the
             server (mint_share_link, admin only) — no signing key
             in client code anymore. A spare is pre-minted so the
             tap still shares synchronously; after use, mint next. */
          const mintSpare = () => {
            const tok = (typeof repSession !== 'undefined' &&
              repSession && repSession.access_token) ||
              (window.__synergyCatalogAuth &&
                window.__synergyCatalogAuth());
            if (!tok || tok === SB_KEY) return;
            fetch(SB_URL + '/rest/v1/rpc/mint_share_link', {
              method: 'POST',
              headers: { apikey: SB_KEY,
                Authorization: 'Bearer ' + tok,
                'Content-Type': 'application/json' },
              body: '{}'
            }).then(r => r.ok ? r.json() : null)
              .then(t => {
                if (typeof t === 'string' && t.includes('.')) {
                  window.__synergySpareShareToken = t;
                }
              }).catch(() => {});
          };
          window.__synergyMintSpareShare = mintSpare;
          const token = window.__synergySpareShareToken || '';
          window.__synergySpareShareToken = '';
          mintSpare();
          if (!token) {
            repToast('⏳ عم جهّز رابط مؤقت آمن، كبس مرة تانية بعد ثانية');
            return null;
          }
          const link = window.location.origin +
            window.location.pathname + '?share=' + token;
          const showFallback = async (message) => {
            const field = document.getElementById(
              'synergyRepShareLink');
            const row = document.getElementById(
              'synergyRepShareRow');
            if (field) field.value = link;
            if (row) row.style.display = 'flex';
            try {
              const qrCanvas = document.getElementById(
                'synergyRepShareQr');
              if (qrCanvas && window.__synergyQR &&
                  window.__synergyQR.draw) {
                window.__synergyQR.draw(qrCanvas, link);
              }
            } catch (_) {}
            openRepPanel();
            let copied = false;
            try {
              await navigator.clipboard.writeText(link);
              copied = true;
            } catch (_) {
              try {
                if (field) { field.select(); }
                copied = document.execCommand('copy');
              } catch (_) {}
            }
            const text = message +
              (copied ? ' وانسخ، ابعته. ' :
                ' انسخه من الخانة. ') +
              'بيشتغل بجلسة وحدة وما بينتهي بالوقت: ' +
              'إذا طلع أو حدّث بينحرق.';
            repStatus(text);
            repToast('🔗 ' + text);
            return link;
          };
          if (navigator.share) {
            return navigator.share({
              title: 'سينرجي للتوزيع',
              text: 'كتالوج سينرجي للتوزيع',
              url: link
            }).then(() => {
              repToast('✅ انبعت الرابط المؤقت');
              return link;
            }).catch(error => showFallback(
              error && error.name === 'AbortError'
                ? 'الرابط المؤقت جاهز بالخانة مع QR'
                : 'الرابط المؤقت جاهز بالخانة مع QR'));
          }
          return showFallback(
            'الرابط المؤقت جاهز بالخانة مع QR');
      };
      /* v333: spare share-token minter (server-signed). */
      window.__synergyMintSpareShare = function () {
        const tok = (typeof repSession !== 'undefined' &&
          repSession && repSession.access_token) ||
          (window.__synergyCatalogAuth &&
            window.__synergyCatalogAuth());
        if (!tok || tok === SB_KEY) return;
        fetch(SB_URL + '/rest/v1/rpc/mint_share_link', {
          method: 'POST',
          headers: { apikey: SB_KEY,
            Authorization: 'Bearer ' + tok,
            'Content-Type': 'application/json' },
          body: '{}'
        }).then(r => r.ok ? r.json() : null)
          .then(t => {
            if (typeof t === 'string' && t.includes('.')) {
              window.__synergySpareShareToken = t;
            }
          }).catch(() => {});
      };
      document.getElementById('synergyRepShare')
        .addEventListener('click', generateShareLink);
      document.getElementById('synergyRepOffline')
        .addEventListener('click', () => { generateOfflineCopy(); });
      document.getElementById('synergyRepOrders')
        .addEventListener('click', () => { toggleRepOrders(); });
      document.getElementById('synergyRepDeleted')
        .addEventListener('click', () => {
          toggleDeletedOrders();
        });
      document.getElementById('synergyRepUpdate')
        .addEventListener('click', () => { updateSiteApp(); });
      if (updateReadyVersion) setUpdateReady(updateReadyVersion);
      document.getElementById('synergyRepOpen')
        .addEventListener('click', goToRepEditor);
      document.getElementById('synergyRepLogout')
        .addEventListener('click', () => { repLogout(); });
      document.getElementById('synergyRepForm')
        .addEventListener('submit', async event => {
          event.preventDefault();
          const email = document.getElementById('synergyRepEmail');
          const password =
            document.getElementById('synergyRepPassword');
          const submit = document.getElementById('synergyRepSubmit');
          submit.disabled = true;
          submit.textContent = 'جارٍ التحقق... (١٠ ثوانٍ بالكتير)';
          repStatus('جارٍ التحقق من الحساب وصلاحية المندوب...');
          try {
            const remember =
              document.getElementById('synergyRepRemember');
            await attemptRepLogin(email.value, password.value,
              !remember || remember.checked);
            password.value = '';
            repStatus('تم الدخول ✅ وضع المندوب مفعّل بنفس الصفحة.');
            submit.disabled = false;
            submit.textContent =
              'تسجيل الدخول وتفعيل وضع المندوب';
            closeRepPanel();
            try {
              if (typeof showToast === 'function') {
                showToast('🧑‍💼 وضع المندوب مفعّل');
              }
            } catch (_) {}
          } catch (error) {
            password.value = '';
            repStatus('تعذر الدخول: ' + error.message, true);
            submit.disabled = false;
            submit.textContent =
              'تسجيل الدخول وتفعيل وضع المندوب';
          }
        });
      updateRepUI();
    }

    window.__synergyRepLogin = {
      attemptLogin: attemptRepLogin,
      restoreSession: restoreRepSession,
      logout: repLogout,
      goToEditor: goToRepEditor,
      setRepMode,
      isRepMode: () => repModeActive,
      publish: () => repVerified
        ? publishCatalogFromPage(message => repStatus(message))
        : Promise.resolve(false),
      isLoggedIn: () => repLoggedIn(),
      isVerified: () => repVerified,
      isOfflineTrusted: () => repOfflineTrusted,
      rememberDevice: () => repRememberDevice,
      openPanel: openRepPanel,
      generateShareLink: () => generateShareLink
        ? generateShareLink() : Promise.resolve(null),
      closePanel: closeRepPanel,
      generateOffline: generateOfflineCopy,
      scheduleAutoPublish,
      ensureCatalogLocked,
      autoPublishNow: () => runAutoPublish(false),
      attemptPendingPublish,
      isPublishPending: () => !!readPublishPending(),
      installCatalogHooks,
      refreshOrders: refreshRepOrders,
      pollNewOrders,
      startOrderWatch,
      stopOrderWatch,
      ordersWatchActive: () => Boolean(ordersWatchTimer),
      ordersAutoRefreshActive: () => Boolean(ordersRefreshTimer),
      syncHistory,
      scheduleHistorySync,
      installHistoryHooks,
      markExplicitDelete: histMarkExplicitDelete,
      fetchDeletedOrders: histFetchDeletedOrders,
      restoreOrder: histRestoreOrder,
      toggleDeletedOrders,
      historySyncStatus: () => histStatusText,
      historyPendingCount: histPendingCount,
      startRealtimeOrders,
      stopRealtimeOrders,
      updateSiteApp,
      refreshToLatest,
      siteVersion: SITE_VERSION,
      realtimeStatus: () => ({
        joined: rtJoined,
        connected: Boolean(rtSocket &&
          rtSocket.readyState === 1),
        wanted: rtWanted,
        attempts: rtReconnectAttempts,
        lastError: rtLastError
      })
    };

    try { initRepUI(); } catch (_) { /* never break the storefront */ }
    try { initVersionStamp(); } catch (_) {}
    try { installCatalogHooks(); } catch (_) {}
    try { installHistoryHooks(); } catch (_) {}
    if (!catalogHookInstalled) {
      /* Page script may define saveProductsList after us in some
         builds; retry briefly, then give up silently (manual
         publish still works). */
      try {
        let hookTries = 0;
        const hookTimer = setInterval(() => {
          hookTries++;
          try { installCatalogHooks(); } catch (_) {}
          if (catalogHookInstalled || hookTries > 20) {
            clearInterval(hookTimer);
          }
        }, 500);
      } catch (_) {}
    }
    try {
      window.addEventListener('online', () => {
        if (!repVerified) {
          /* Net is back: verify/refresh the remembered session
             (expired access token -> refresh token), which then
             publishes any offline edits. Only prompt for login
             when no session is stored at all. */
          if (readStoredSession()) {
            restoreRepSession().catch(() => {});
          } else if (readPublishPending()) {
            repToast('⚠️ عندك تعديلات ما اننشرت — سجّل دخول ' +
              'المندوب لتننشر');
          }
          return;
        }
        attemptPendingPublish();
      });
    } catch (_) {}
    if (readPublishPending()) {
      setTimeout(() => {
        if (!repVerified) {
          repToast('⚠️ عندك تعديلات ما اننشرت — سجّل دخول ' +
            'المندوب لتننشر');
        }
      }, 1500);
    }
    if (window.__synergyAdminLoginRequired) {
      /* v307: secret rep link — restore the remembered
         session and unlock automatically; ask for login only
         when nothing valid is stored on this device. */
      restoreRepSession().then(() => {
        if (!repVerified) {
          updateRepUI();
          openRepPanel();
        }
      }).catch(() => {
        if (!repVerified) openRepPanel();
      });
    } else {
      restoreRepSession().catch(() => {});
    }
  })();
  /* === rep login end === */

  /* ================= offline site (service worker) =================
     Owner wants the site itself to open offline and sync when the
     net returns. sw.js + manifest.webmanifest + icons ship inside
     admin-panel-package.zip, which the Pages workflow unzips into
     the site root (verified in .github/workflows/pages.yml), so
     ./sw.js is same-origin with scope ./. Registration failures
     (old browser, file://, missing file before first deploy) are
     silent — the site works exactly as before online. */
  /* === offline site start === */
  (function offlineSite() {
    const READY_KEY = 'synergy_offline_ready_v1';
    const CATALOG_CACHE_KEY = 'synergy_cloud_catalog_cache_v1';
    let lastState = null;
    let prefetchRunning = false;
    let prefetchDoneHash = '';
    let statusEl = null;
    let barEl = null;

    try {
      if (!document.querySelector('link[rel="manifest"]')) {
        const link = document.createElement('link');
        link.rel = 'manifest';
        link.href = './manifest.webmanifest';
        document.head.appendChild(link);
      }
    } catch (_) {}
    try {
      if ('serviceWorker' in navigator &&
          /^https?:$/.test(window.location.protocol)) {
        /* Installed app must not stay on an old version while
           the website shows the new one (owner report
           2026-12-15). Three pieces:
           1. updateViaCache:'none' — the sw.js update check
              never answers from the HTTP cache (Pages sends
              max-age=600, which delayed updates).
           2. registration.update() on load only.
           3. NO reload when a new worker takes control
              (owner 2026-12-17: «حتى بدون مواد ما بدي
              أحدث»): the open page is never reloaded
              automatically, empty cart or not. */
        /* NO controllerchange reload (owner 2026-12-17:
           «حتى بدون مواد ما بدي أحدث»): a new worker taking
           control never reloads this open page. The new shell
           applies on the next manual open / manual update. */
        /* v186: loader already registered + checked; only
           register here as fallback if none exists. */
        navigator.serviceWorker.getRegistration('./')
          .then(existing => existing || navigator.serviceWorker
            .register('./sw.js',
              { scope: './', updateViaCache: 'none' }))
          .then(registration => {
            if (!registration) return;
            /* No visibility/hourly update checks (owner
               2026-12-17: no auto-update at all while open). */
          })
          .catch(() => { /* offline is an enhancement, never fatal */ });
      }
      /* Ask the browser to keep our caches (downloaded images)
         instead of evicting them under storage pressure. */
      try {
        var standalone = window.matchMedia &&
          window.matchMedia('(display-mode: standalone)').matches;
        var rep = document.body &&
          !document.body.classList.contains('customer-mode');
        if ((standalone || rep) && navigator.storage &&
            navigator.storage.persist) {
          var ask = () => navigator.storage.persist()
            .catch(() => {});
          if (navigator.storage.persisted) {
            navigator.storage.persisted().then(done => {
              if (!done) ask();
            }).catch(() => {});
          } else ask();
        }
      } catch (_) {}
    } catch (_) {}

    function toast(message) {
      try {
        if (typeof showToast === 'function') showToast(message);
      } catch (_) {}
    }
    function storeGet(key) {
      try { return window.localStorage.getItem(key); }
      catch (_) { return null; }
    }
    function storeSet(key, value) {
      try { window.localStorage.setItem(key, value); } catch (_) {}
    }

    /* --- readiness inputs --- */
    function collectImageUrls() {
      const urls = new Set();
      try {
        if (typeof currentProducts === 'undefined' ||
            !Array.isArray(currentProducts)) return [];
        const add = value => {
          if (typeof value !== 'string' || !value ||
              value.startsWith('data:')) return;
          try {
            urls.add(new URL(value, window.location.href).href);
          } catch (_) {}
        };
        currentProducts.forEach(p => {
          if (!p) return;
          add(p.image);
          if (p.flavorImages) {
            Object.values(p.flavorImages).forEach(add);
          }
        });
      } catch (_) {}
      return [...urls];
    }
    function hashUrls(urls) {
      let h = 5381;
      const text = urls.slice().sort().join('\n');
      for (let i = 0; i < text.length; i++) {
        h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
      }
      return urls.length + ':' + h.toString(36);
    }
    function catalogCached() {
      try {
        const parsed = JSON.parse(
          storeGet(CATALOG_CACHE_KEY) || 'null');
        if (!parsed || !Array.isArray(parsed.products) ||
            !parsed.products.length) return false;
        const priced = parsed.products.filter(p => p &&
          (Number(p.unitPriceUSD) > 0 || Number(p.priceUSD) > 0 ||
           Number(p.boxPriceUSD) > 0)).length;
        return priced >= Math.ceil(parsed.products.length * 0.9);
      } catch (_) { return false; }
    }
    /* URL set of the SW cache whose name ends with suffix
       (version-agnostic: synergy-sw-v1-shell / -images today).
       keys() is one batched read — no per-image match loop. */
    async function cacheUrlSet(suffix) {
      const set = new Set();
      try {
        if (!window.caches) return set;
        const names = await caches.keys();
        const name = names.find(n => n.endsWith(suffix));
        if (!name) return set;
        const cache = await caches.open(name);
        const requests = await cache.keys();
        requests.forEach(req => {
          try {
            const u = new URL(req.url);
            set.add(u.origin + u.pathname);
          } catch (_) { set.add(req.url); }
        });
      } catch (_) {}
      return set;
    }
    function stripSearch(url) {
      try {
        const u = new URL(url);
        return u.origin + u.pathname;
      } catch (_) { return url; }
    }
    async function swActive() {
      try {
        if (!('serviceWorker' in navigator)) return false;
        if (navigator.serviceWorker.controller) return true;
        const reg = await navigator.serviceWorker.getRegistration();
        return !!(reg && reg.active);
      } catch (_) { return false; }
    }

    /* --- UI: rep-panel offline status (single source; dead floating chip deleted v214) --- */
    function ensureUi() {
      try {
        if (!document.getElementById('synergyOfflineStyles')) {
          const style = document.createElement('style');
          style.id = 'synergyOfflineStyles';
          style.textContent =
            '#synergyOfflineStatus{margin-top:12px;font-size:0.82rem;' +
            'font-weight:800;line-height:1.6;color:#e2e8f0}' +
            '#synergyOfflineBarWrap{height:6px;border-radius:99px;' +
            'background:#1e293b;margin-top:6px;overflow:hidden}' +
            '#synergyOfflineBar{height:100%;width:0%;' +
            'border-radius:99px;background:linear-gradient(90deg,' +
            '#ff7828,#22c55e);transition:width 0.4s}' +
            '';
          document.head.appendChild(style);
        }
        const panel = document.getElementById('synergyRepPanel');
        if (panel && !statusEl) {
          statusEl = document.createElement('div');
          statusEl.id = 'synergyOfflineStatus';
          statusEl.setAttribute('role', 'status');
          statusEl.setAttribute('aria-live', 'polite');
          const text = document.createElement('div');
          text.id = 'synergyOfflineStatusText';
          const wrap = document.createElement('div');
          wrap.id = 'synergyOfflineBarWrap';
          barEl = document.createElement('div');
          barEl.id = 'synergyOfflineBar';
          wrap.appendChild(barEl);
          statusEl.appendChild(text);
          statusEl.appendChild(wrap);
          const status = document.getElementById('synergyRepStatus');
          if (status && status.parentNode === panel) {
            panel.insertBefore(statusEl, status);
          } else {
            panel.appendChild(statusEl);
          }
        }
      } catch (_) {}
    }
    function render(state, progress) {
      ensureUi();
      try {
        if (!statusEl) return;
        const text = document.getElementById(
          'synergyOfflineStatusText');
        if (!text) return;
        let label;
        let pct = 0;
        if (progress && progress.total) {
          label = '⏳ عم ينزّل للأوفلاين… الصور ' +
            progress.done + '/' + progress.total;
          pct = Math.round(progress.done / progress.total * 100);
        } else if (!state || !state.supported || !state.swActive) {
          label = '📴 الأوفلاين لسا ما جهز — افتح الموقع ' +
            'أونلاين واستنى شوي';
        } else if (state.ready) {
          label = '📴 الأوفلاين: جاهز ✅ (الصور ' +
            state.imagesCached + '/' + state.imagesTotal + ')';
          pct = 100;
        } else if (state.imagesTotal) {
          label = '⏳ عم ينزّل للأوفلاين… الصور ' +
            state.imagesCached + '/' + state.imagesTotal;
          pct = Math.round(
            state.imagesCached / state.imagesTotal * 100);
        } else {
          label = '📴 الأوفلاين لسا ما جهز — افتح الموقع ' +
            'أونلاين واستنى شوي';
        }
        text.textContent = label;
        if (barEl) barEl.style.width = pct + '%';
      } catch (_) {}
    }

    /* Fully ready = SW active/controlling + shell cached +
       catalog in localStorage cache + every current catalog
       image in the SW image cache. Toasts once per image-set
       hash, so a catalog change re-confirms after re-download. */
    async function checkReadiness() {
      const supported = !!('serviceWorker' in navigator &&
        window.caches && /^https?:$/.test(window.location.protocol));
      const urls = collectImageUrls();
      const state = {
        supported,
        swActive: false,
        shell: false,
        catalog: catalogCached(),
        imagesCached: 0,
        imagesTotal: urls.length,
        ready: false,
        hash: hashUrls(urls)
      };
      if (supported) {
        state.swActive = await swActive();
        const shellSet = await cacheUrlSet('-shell');
        try {
          const root = new URL('./', window.location.href);
          state.shell = (shellSet.has(root.origin + root.pathname) ||
            shellSet.has(root.origin + root.pathname + 'index.html')) &&
            shellSet.has(root.origin + root.pathname + 'supabase-sync.js');
        } catch (_) {}
        if (urls.length) {
          const imageSet = await cacheUrlSet('-images');
          state.imagesCached = urls.filter(
            u => imageSet.has(stripSearch(u))).length;
        }
      }
      state.ready = !!(state.supported && state.swActive &&
        state.shell && state.catalog && state.imagesTotal &&
        state.imagesCached >= state.imagesTotal);
      lastState = state;
      if (!prefetchRunning) render(state);
      if (state.ready && storeGet(READY_KEY) !== state.hash) {
        storeSet(READY_KEY, state.hash);
        toast('✅ اكتمل التنزيل — الموقع جاهز يشتغل بدون نت');
      }
      return state;
    }

    /* Background image prefetch so the whole catalog is available
       offline, not only images already viewed. ~171 images /
       ~11MB, so only for the verified rep or an installed
       (standalone) app, only on a good connection, after idle.
       Reports live progress into the rep-panel status. */
    const maybePrefetchImages = async () => {
      try {
        if (prefetchRunning || !navigator.onLine) return;
        const conn = navigator.connection;
        if (conn && (conn.saveData ||
            /^(slow-)?2g$/.test(conn.effectiveType || ''))) return;
        const installed = window.matchMedia &&
          window.matchMedia('(display-mode: standalone)').matches;
        const rep = window.__synergyRepLogin &&
          window.__synergyRepLogin.isLoggedIn();
        if (!installed && !rep) return;
        const list = collectImageUrls();
        if (!list.length) return;
        if (prefetchDoneHash === hashUrls(list) &&
            lastState && lastState.ready) return;
        /* Only download images that are NOT already in the SW
           image cache. Fetching the whole set on every open
           re-downloaded ~11MB each time («مابدي اضل تحمل
           الصور من جديد»). */
        prefetchRunning = true;
        const cachedSet = await cacheUrlSet('-images');
        const missing = list.filter(
          u => !cachedSet.has(stripSearch(u)));
        if (!missing.length) {
          prefetchDoneHash = hashUrls(list);
          return;
        }
        let cursor = 0;
        let done = 0;
        render(lastState, { done, total: missing.length });
        /* v72: every image fetch has a hard 8s timeout. One
           hanging image used to stall progress forever
           («الصور 12/165», owner photo 2026-12-18) and starve
           the rep-login verify sharing the same slow link.
           Two workers only, progress on every image, and a
           failed image is skipped (retried next open), never
           a frozen counter. */
        const fetchImageTimed = (url) => {
          let controller = null;
          try {
            if (typeof AbortController !== 'undefined') {
              controller = new AbortController();
            }
          } catch (_) { controller = null; }
          let timer = null;
          const timeout = new Promise((_, reject) => {
            timer = setTimeout(() => {
              try { if (controller) controller.abort(); }
              catch (_) {}
              reject(new Error('image timeout'));
            }, 8000);
          });
          return Promise.race([
            fetch(url, controller
              ? { signal: controller.signal } : undefined),
            timeout
          ]).finally(() => { if (timer) clearTimeout(timer); });
        };
        const worker = async () => {
          while (cursor < missing.length) {
            const url = missing[cursor++];
            try {
              const res = await fetchImageTimed(url);
              void res;
            } catch (_) { /* skip; next open retries */ }
            done++;
            render(lastState, { done, total: missing.length });
          }
        };
        await Promise.all([worker(), worker()]);
        prefetchDoneHash = hashUrls(list);
      } catch (_) {
      } finally {
        prefetchRunning = false;
        await checkReadiness().catch(() => {});
      }
    };

    /* Bounded triggers only — no polling loops. */
    try {
      let tries = 0;
      const initialCheck = () => {
        checkReadiness().then(state => {
          tries++;
          if (!state.imagesTotal && tries < 6) {
            setTimeout(initialCheck, 3000);
          }
        }).catch(() => {});
      };
      const schedule = () => {
        setTimeout(initialCheck, 2500);
        setTimeout(maybePrefetchImages, 6000);
        /* Catalog may swap in from the cloud after first paint;
           one late re-check catches the final image set. */
        setTimeout(() => { checkReadiness().catch(() => {}); maybePrefetchImages(); }, 20000);
      };
      if (document.readyState === 'complete') schedule();
      else window.addEventListener('load', schedule);
      window.addEventListener('online', () => {
        render(lastState);
        maybePrefetchImages();
        checkReadiness().catch(() => {});
      });
      window.addEventListener('offline', () => {
        render(lastState);
        checkReadiness().catch(() => {});
      });
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.addEventListener(
          'controllerchange',
          () => checkReadiness().catch(() => {}));
      }
      /* Opening the rep panel refreshes the status and, for a
         logged-in rep, kicks off any missing image download. */
      const repBtn = document.getElementById('synergyRepBtn');
      if (repBtn) {
        repBtn.addEventListener('click', () => {
          checkReadiness().catch(() => {});
          maybePrefetchImages();
        });
      }
    } catch (_) {}
    ensureUi();
    render(null);
    window.__synergyOfflineSite = {
      maybePrefetchImages,
      checkReadiness,
      getState: () => lastState
    };
  })();
  /* === offline site end === */

  /* ================= PWA install (تنزيل التطبيق) =================
     Owner asked for "خاصية التنزيل متل التطبيق". Manifest +
     icons + SW already deployed, so this only adds the install
     UX: capture beforeinstallprompt, a small header chip for
     everyone (only when installable, dismissible for 30 days),
     and an always-available button in the rep panel. Where the
     prompt is unavailable (iOS Safari, already installed,
     criteria not met yet) the rep button shows Arabic manual
     instructions instead. Nothing here blocks the storefront. */
  /* === pwa install start === */
  (function pwaInstall() {
    const DISMISS_KEY = 'synergy_install_dismissed_at_v1';
    const INSTALLED_KEY = 'synergy_install_done_v1';
    const DISMISS_MS = 30 * 24 * 60 * 60 * 1000;
    let deferredPrompt = null;
    let chip = null;
    let repInstallBtn = null;
    let overlay = null;

    const store = {
      get(key) {
        try { return window.localStorage.getItem(key); }
        catch (_) { return null; }
      },
      set(key, value) {
        try { window.localStorage.setItem(key, value); }
        catch (_) {}
      }
    };
    function isStandalone() {
      try {
        return !!((window.matchMedia &&
          window.matchMedia('(display-mode: standalone)').matches) ||
          window.navigator.standalone === true);
      } catch (_) { return false; }
    }
    function isDismissed() {
      const at = Number(store.get(DISMISS_KEY) || 0);
      return !!at && (Date.now() - at) < DISMISS_MS;
    }
    function toast(message) {
      try {
        if (typeof showToast === 'function') showToast(message);
      } catch (_) {}
    }
    function updateChip() {
      if (!chip) return;
      const show = !!deferredPrompt && !isStandalone() &&
        !isDismissed() && !store.get(INSTALLED_KEY) &&
        !(document.body &&
          document.body.classList.contains('customer-mode'));
      chip.style.display = show ? 'inline-flex' : 'none';
    }
    function updateRepButton() {
      if (!repInstallBtn) return;
      repInstallBtn.textContent = isStandalone()
        ? '📲 التطبيق مثبّت على جهازك'
        : '📲 تنزيل التطبيق';
    }
    function dismissChip() {
      store.set(DISMISS_KEY, String(Date.now()));
      updateChip();
    }
    function showInstructions() {
      if (!overlay) return;
      overlay.style.display = 'flex';
      overlay.classList.add('active');
    }
    function hideInstructions() {
      if (!overlay) return;
      overlay.style.display = 'none';
      overlay.classList.remove('active');
    }
    async function promptInstall() {
      if (isStandalone()) {
        toast('📲 التطبيق مثبّت وعم تستخدمه هلق');
        return 'standalone';
      }
      if (!deferredPrompt) {
        showInstructions();
        return 'instructions';
      }
      const promptEvent = deferredPrompt;
      deferredPrompt = null;
      updateChip();
      try {
        promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice && choice.outcome === 'accepted') {
          store.set(INSTALLED_KEY, '1');
          toast('✅ عم يتنزّل التطبيق…');
          return 'accepted';
        }
        /* Declined the native prompt: don't nag for 30 days. */
        dismissChip();
        return 'dismissed';
      } catch (_) {
        showInstructions();
        return 'instructions';
      }
    }

    try {
      /* iOS home-screen icon + standalone hints (no manifest
         change needed, so no zip re-upload). */
      if (!document.querySelector('link[rel="apple-touch-icon"]')) {
        const icon = document.createElement('link');
        icon.rel = 'apple-touch-icon';
        icon.href = './icons/icon-192.png';
        document.head.appendChild(icon);
      }
      if (!document.querySelector(
          'meta[name="mobile-web-app-capable"]')) {
        const meta = document.createElement('meta');
        meta.name = 'mobile-web-app-capable';
        meta.content = 'yes';
        document.head.appendChild(meta);
      }
    } catch (_) {}

    try {
      const style = document.createElement('style');
      style.id = 'synergyInstallStyles';
      style.textContent = `
        #synergyInstallChip{display:none;align-items:center;gap:2px;white-space:nowrap;border:1.5px solid rgba(255,120,40,0.65);border-radius:999px;background:linear-gradient(135deg,#ff7828,#ea580c);padding:2px 4px 2px 10px}
        #synergyInstallChip button{border:0;background:transparent;color:#fff;font:inherit;font-size:0.8rem;font-weight:900;cursor:pointer;padding:6px 2px;min-height:36px}
        #synergyInstallDismiss{opacity:0.85;font-size:0.95rem !important;padding:6px 8px !important}
        #synergyInstallOverlay{z-index:10001;display:none;align-items:center;justify-content:center}
        #synergyInstallPanel{width:min(360px,calc(100vw - 24px));max-height:calc(100dvh - 24px);overflow-y:auto;overscroll-behavior:contain;box-sizing:border-box;background:linear-gradient(160deg,#0f172a,#1e293b);color:#f8fafc;border:1px solid rgba(255,120,40,0.45);border-radius:18px;padding:20px 18px;direction:rtl;font-family:inherit;box-shadow:0 18px 50px rgba(0,0,0,0.5)}
        #synergyInstallPanel h2{font-size:1.05rem;font-weight:900;margin:0 0 8px}
        #synergyInstallPanel p{font-size:0.85rem;color:#e2e8f0;line-height:1.8;margin:0 0 10px}
      `;
      document.head.appendChild(style);

      chip = document.createElement('span');
      chip.id = 'synergyInstallChip';
      const chipBtn = document.createElement('button');
      chipBtn.type = 'button';
      chipBtn.id = 'synergyInstallBtn';
      chipBtn.textContent = '📲 تنزيل التطبيق';
      chipBtn.title = 'ثبّت سينرجي كتطبيق على جهازك';
      chipBtn.addEventListener('click', () => { promptInstall(); });
      const chipDismiss = document.createElement('button');
      chipDismiss.type = 'button';
      chipDismiss.id = 'synergyInstallDismiss';
      chipDismiss.textContent = '×';
      chipDismiss.title = 'إخفاء';
      chipDismiss.setAttribute('aria-label', 'إخفاء زر تنزيل التطبيق');
      chipDismiss.addEventListener('click', dismissChip);
      chip.appendChild(chipBtn);
      chip.appendChild(chipDismiss);
      const headerActions = document.querySelector('.header-actions');
      if (headerActions) headerActions.appendChild(chip);
      else document.body.appendChild(chip);

      overlay = document.createElement('div');
      overlay.id = 'synergyInstallOverlay';
      overlay.className = 'modal-overlay';
      overlay.innerHTML =
        '<section id="synergyInstallPanel" role="dialog" ' +
        'aria-modal="true" aria-label="تنزيل التطبيق">' +
        '<h2>📲 تنزيل التطبيق</h2>' +
        '<p><strong>أندرويد (Chrome):</strong> كبس ⋮ فوق، ' +
        'وبعدين «تثبيت التطبيق» أو «إضافة إلى الشاشة ' +
        'الرئيسية».</p>' +
        '<p><strong>آيفون (Safari):</strong> كبس زر المشاركة ' +
        '⬆️، وبعدين «إضافة إلى الشاشة الرئيسية».</p>' +
        '<p>بعد التثبيت بيصير عندك أيقونة سينرجي على الشاشة، ' +
        'وبيفتح متل أي تطبيق وبيشتغل بدون نت.</p>' +
        '<button type="button" class="synergy-rep-ghost" ' +
        'id="synergyInstallClose">إغلاق</button>' +
        '</section>';
      document.body.appendChild(overlay);
      overlay.addEventListener('click', event => {
        if (event.target === overlay) hideInstructions();
      });
      const closeBtn = document.getElementById('synergyInstallClose');
      if (closeBtn) closeBtn.addEventListener('click',
        hideInstructions);

      /* Always-available button in the rep panel (outside the
         login/session views), right above the status line. */
      const panel = document.getElementById('synergyRepPanel');
      if (panel && !document.getElementById('synergyRepInstall')) {
        repInstallBtn = document.createElement('button');
        repInstallBtn.type = 'button';
        repInstallBtn.id = 'synergyRepInstall';
        repInstallBtn.className = 'synergy-rep-ghost';
        repInstallBtn.addEventListener('click',
          () => { promptInstall(); });
        const status = document.getElementById('synergyRepStatus');
        if (status && status.parentNode === panel) {
          panel.insertBefore(repInstallBtn, status);
        } else {
          panel.appendChild(repInstallBtn);
        }
        updateRepButton();
      }
    } catch (_) { /* install UX must never break the storefront */ }

    try {
      window.addEventListener('beforeinstallprompt', event => {
        event.preventDefault();
        deferredPrompt = event;
        updateChip();
        updateRepButton();
      });
      window.addEventListener('appinstalled', () => {
        deferredPrompt = null;
        store.set(INSTALLED_KEY, '1');
        updateChip();
        updateRepButton();
        toast('✅ تم تنزيل التطبيق — بتلاقيه على شاشتك الرئيسية');
      });
    } catch (_) {}

    updateChip();
    /* v328: chip must follow customer/rep mode switches, not
       only install events (updateChip checks customer-mode). */
    try {
      new MutationObserver(updateChip).observe(document.body, {
        attributes: true, attributeFilter: ['class']
      });
    } catch (_) {}
    window.__synergyInstall = {
      promptInstall,
      dismissChip,
      showInstructions,
      isStandalone,
      hasPrompt: () => !!deferredPrompt
    };
  })();
  /* === pwa install end === */

  /* ================= Site QR (رمز QR للموقع) =================
     Owner asked for the QR "من قلب الموقع": a header button for
     everyone that opens a modal with a big QR of the storefront
     URL, share + PNG download. The QR encoder below is embedded
     (byte mode, error-correction level M, versions 1-10) so it
     works fully offline in the installed app — no CDN, no
     network. URL is location.origin + pathname so it stays
     correct if the site ever moves. */
  /* === site qr start === */
  (function siteQr() {
    /* ---- QR encoder (byte mode, EC level M, versions 1-10) ---- */
    // Per version: [total codewords, EC codewords per block,
    // [[block count, data codewords each], ...] groups]
    const QR_TABLE_M = [
      null,
      [26, 10, [[1, 16]]],
      [44, 16, [[1, 28]]],
      [70, 26, [[1, 44]]],
      [100, 18, [[2, 32]]],
      [134, 24, [[2, 43]]],
      [172, 16, [[4, 27]]],
      [196, 18, [[4, 31]]],
      [242, 22, [[2, 38], [2, 39]]],
      [292, 22, [[3, 36], [2, 37]]],
      [346, 26, [[4, 43], [1, 44]]]
    ];
    const QR_ALIGN = [
      null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
      [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]
    ];
    const QR_REMAINDER = [0, 0, 7, 7, 7, 7, 7, 0, 0, 0, 0];

    // GF(256) tables, primitive polynomial x^8+x^4+x^3+x^2+1.
    const GF_EXP = new Array(512);
    const GF_LOG = new Array(256);
    (function initGf() {
      let x = 1;
      for (let i = 0; i < 255; i++) {
        GF_EXP[i] = x;
        GF_LOG[x] = i;
        x <<= 1;
        if (x & 0x100) x ^= 0x11d;
      }
      for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
    })();
    function gfMul(a, b) {
      return (a && b) ? GF_EXP[GF_LOG[a] + GF_LOG[b]] : 0;
    }
    function rsGenerator(degree) {
      let poly = [1];
      for (let i = 0; i < degree; i++) {
        const next = new Array(poly.length + 1).fill(0);
        for (let j = 0; j < poly.length; j++) {
          next[j] ^= gfMul(poly[j], GF_EXP[i]);
          next[j + 1] ^= poly[j];
        }
        poly = next;
      }
      return poly; // coefficients, lowest degree first
    }
    function rsEc(data, ecLen) {
      const gen = rsGenerator(ecLen);
      const res = new Array(ecLen).fill(0);
      for (const byte of data) {
        const factor = byte ^ res.shift();
        res.push(0);
        for (let i = 0; i < ecLen; i++) {
          res[i] ^= gfMul(gen[ecLen - 1 - i], factor);
        }
      }
      return res;
    }

    function utf8Bytes(text) {
      const bytes = [];
      for (const ch of String(text)) {
        const cp = ch.codePointAt(0);
        if (cp < 0x80) bytes.push(cp);
        else if (cp < 0x800) {
          bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
        } else if (cp < 0x10000) {
          bytes.push(0xe0 | (cp >> 12),
            0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
        } else {
          bytes.push(0xf0 | (cp >> 18),
            0x80 | ((cp >> 12) & 0x3f),
            0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
        }
      }
      return bytes;
    }

    function dataCapacity(version) {
      return QR_TABLE_M[version][2]
        .reduce((sum, [count, each]) => sum + count * each, 0);
    }
    function pickVersion(byteLen) {
      for (let v = 1; v <= 10; v++) {
        const lenBits = v >= 10 ? 16 : 8;
        if (4 + lenBits + byteLen * 8 <= dataCapacity(v) * 8) {
          return v;
        }
      }
      throw new Error('النص طويل كتير لرمز QR');
    }

    function buildCodewords(bytes, version) {
      const bits = [];
      const push = (value, len) => {
        for (let i = len - 1; i >= 0; i--) {
          bits.push((value >> i) & 1);
        }
      };
      push(0x4, 4); // byte mode
      push(bytes.length, version >= 10 ? 16 : 8);
      bytes.forEach(b => push(b, 8));
      const capacityBits = dataCapacity(version) * 8;
      push(0, Math.min(4, capacityBits - bits.length));
      while (bits.length % 8) bits.push(0);
      const pads = [0xec, 0x11];
      for (let i = 0; bits.length < capacityBits; i++) {
        push(pads[i % 2], 8);
      }
      const data = [];
      for (let i = 0; i < bits.length; i += 8) {
        let byte = 0;
        for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
        data.push(byte);
      }
      // Split into blocks, compute EC, interleave data then EC.
      const [, ecLen, groups] = QR_TABLE_M[version];
      const blocks = [];
      let offset = 0;
      for (const [count, each] of groups) {
        for (let i = 0; i < count; i++) {
          const block = data.slice(offset, offset + each);
          offset += each;
          blocks.push({ data: block, ec: rsEc(block, ecLen) });
        }
      }
      const out = [];
      const maxData = Math.max(...blocks.map(b => b.data.length));
      for (let i = 0; i < maxData; i++) {
        for (const b of blocks) {
          if (i < b.data.length) out.push(b.data[i]);
        }
      }
      for (let i = 0; i < ecLen; i++) {
        for (const b of blocks) out.push(b.ec[i]);
      }
      return out;
    }

    function bchRemainder(value, generator, degree) {
      let rem = value;
      for (let i = 0; i < degree; i++) {
        rem = (rem << 1) ^ (((rem >> (degree - 1)) & 1)
          ? generator : 0);
      }
      return rem;
    }
    function formatBits(mask) {
      const data = (0x0 << 3) | mask; // EC level M indicator = 00
      const rem = bchRemainder(data, 0x537, 10);
      return ((data << 10) | rem) ^ 0x5412;
    }
    function versionBits(version) {
      const rem = bchRemainder(version, 0x1f25, 12);
      return (version << 12) | rem;
    }

    function buildMatrix(version, codewords) {
      const size = version * 4 + 17;
      const modules = Array.from({ length: size },
        () => new Array(size).fill(null));
      const set = (x, y, dark) => {
        if (x >= 0 && x < size && y >= 0 && y < size) {
          modules[y][x] = !!dark;
        }
      };
      // Timing patterns.
      for (let i = 0; i < size; i++) {
        set(i, 6, i % 2 === 0);
        set(6, i, i % 2 === 0);
      }
      // Finder patterns with separators.
      const finder = (cx, cy) => {
        for (let dy = -4; dy <= 4; dy++) {
          for (let dx = -4; dx <= 4; dx++) {
            const dist = Math.max(Math.abs(dx), Math.abs(dy));
            set(cx + dx, cy + dy, dist !== 2 && dist !== 4);
          }
        }
      };
      finder(3, 3);
      finder(size - 4, 3);
      finder(3, size - 4);
      // Alignment patterns.
      const centers = QR_ALIGN[version];
      for (const cy of centers) {
        for (const cx of centers) {
          const corner = (cx === centers[0] && cy === centers[0]) ||
            (cx === centers[0] && cy === centers[centers.length - 1]) ||
            (cx === centers[centers.length - 1] &&
              cy === centers[0]);
          if (corner) continue;
          for (let dy = -2; dy <= 2; dy++) {
            for (let dx = -2; dx <= 2; dx++) {
              set(cx + dx, cy + dy,
                Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
            }
          }
        }
      }
      // Reserve format info areas (+ dark module).
      for (let i = 0; i < 9; i++) {
        if (modules[8][i] === null) modules[8][i] = false;
        if (modules[i][8] === null) modules[i][8] = false;
      }
      for (let i = 0; i < 8; i++) {
        modules[8][size - 1 - i] = false;
        modules[size - 1 - i][8] = false;
      }
      modules[size - 8][8] = true; // dark module
      // Version info areas.
      if (version >= 7) {
        for (let i = 0; i < 6; i++) {
          for (let j = 0; j < 3; j++) {
            modules[i][size - 11 + j] = false;
            modules[size - 11 + j][i] = false;
          }
        }
      }
      // Data bits in zigzag, skipping column 6.
      const bits = [];
      codewords.forEach(byte => {
        for (let i = 7; i >= 0; i--) bits.push((byte >> i) & 1);
      });
      for (let i = 0; i < QR_REMAINDER[version]; i++) bits.push(0);
      let bitIndex = 0;
      for (let right = size - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        for (let vert = 0; vert < size; vert++) {
          for (let j = 0; j < 2; j++) {
            const x = right - j;
            const upward = ((right + 1) & 2) === 0;
            const y = upward ? size - 1 - vert : vert;
            if (modules[y][x] === null) {
              modules[y][x] = bitIndex < bits.length
                ? bits[bitIndex++] === 1 : false;
            }
          }
        }
      }
      return modules;
    }

    const MASKS = [
      (x, y) => (x + y) % 2 === 0,
      (x, y) => y % 2 === 0,
      x => x % 3 === 0,
      (x, y) => (x + y) % 3 === 0,
      (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
      (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
      (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
      (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0
    ];

    function applyMaskAndFormat(base, version, mask) {
      const size = base.length;
      const modules = base.map(row => row.slice());
      // Rebuild function-pattern map to know which cells are data:
      // a cell is data iff it was null before data placement, which
      // we recompute by masking only cells not in function areas.
      const isFunction = functionMap(version);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (!isFunction[y][x] && MASKS[mask](x, y)) {
            modules[y][x] = !modules[y][x];
          }
        }
      }
      // Format info, both copies.
      const bits = formatBits(mask);
      const get = i => ((bits >> i) & 1) === 1;
      for (let i = 0; i <= 5; i++) modules[i][8] = get(i);
      modules[7][8] = get(6);
      modules[8][8] = get(7);
      modules[8][7] = get(8);
      for (let i = 9; i < 15; i++) modules[8][14 - i] = get(i);
      for (let i = 0; i < 8; i++) {
        modules[8][size - 1 - i] = get(i);
      }
      for (let i = 8; i < 15; i++) {
        modules[size - 15 + i][8] = get(i);
      }
      modules[size - 8][8] = true;
      // Version info.
      if (version >= 7) {
        const vbits = versionBits(version);
        for (let i = 0; i < 18; i++) {
          const dark = ((vbits >> i) & 1) === 1;
          modules[Math.floor(i / 3)][size - 11 + (i % 3)] = dark;
          modules[size - 11 + (i % 3)][Math.floor(i / 3)] = dark;
        }
      }
      return modules;
    }

    function functionMap(version) {
      const size = version * 4 + 17;
      const map = Array.from({ length: size },
        () => new Array(size).fill(false));
      const mark = (x, y) => {
        if (x >= 0 && x < size && y >= 0 && y < size) map[y][x] = true;
      };
      for (let i = 0; i < size; i++) { mark(i, 6); mark(6, i); }
      const finder = (cx, cy) => {
        for (let dy = -4; dy <= 4; dy++) {
          for (let dx = -4; dx <= 4; dx++) mark(cx + dx, cy + dy);
        }
      };
      finder(3, 3);
      finder(size - 4, 3);
      finder(3, size - 4);
      const centers = QR_ALIGN[version];
      for (const cy of centers) {
        for (const cx of centers) {
          const corner = (cx === centers[0] && cy === centers[0]) ||
            (cx === centers[0] && cy === centers[centers.length - 1]) ||
            (cx === centers[centers.length - 1] &&
              cy === centers[0]);
          if (corner) continue;
          for (let dy = -2; dy <= 2; dy++) {
            for (let dx = -2; dx <= 2; dx++) mark(cx + dx, cy + dy);
          }
        }
      }
      for (let i = 0; i < 9; i++) { mark(i, 8); mark(8, i); }
      for (let i = 0; i < 8; i++) {
        mark(size - 1 - i, 8);
        mark(8, size - 1 - i);
      }
      if (version >= 7) {
        for (let i = 0; i < 6; i++) {
          for (let j = 0; j < 3; j++) {
            mark(size - 11 + j, i);
            mark(i, size - 11 + j);
          }
        }
      }
      return map;
    }

    function penalty(modules) {
      const size = modules.length;
      let score = 0;
      const runPenalty = line => {
        let run = 1;
        for (let i = 1; i <= line.length; i++) {
          if (i < line.length && line[i] === line[i - 1]) run++;
          else {
            if (run >= 5) score += 3 + (run - 5);
            run = 1;
          }
        }
      };
      for (let y = 0; y < size; y++) {
        runPenalty(modules[y]);
        runPenalty(modules.map(row => row[y]));
      }
      for (let y = 0; y < size - 1; y++) {
        for (let x = 0; x < size - 1; x++) {
          const c = modules[y][x];
          if (c === modules[y][x + 1] && c === modules[y + 1][x] &&
              c === modules[y + 1][x + 1]) score += 3;
        }
      }
      const pattern = [true, false, true, true, true, false, true,
        false, false, false, false];
      const patternRev = pattern.slice().reverse();
      const matchAt = (line, at, pat) =>
        pat.every((v, i) => line[at + i] === v);
      for (let y = 0; y < size; y++) {
        const row = modules[y];
        const col = modules.map(r => r[y]);
        for (let i = 0; i + 11 <= size; i++) {
          if (matchAt(row, i, pattern) ||
              matchAt(row, i, patternRev)) score += 40;
          if (matchAt(col, i, pattern) ||
              matchAt(col, i, patternRev)) score += 40;
        }
      }
      let dark = 0;
      modules.forEach(row => row.forEach(c => { if (c) dark++; }));
      const percent = dark * 100 / (size * size);
      score += Math.floor(Math.abs(percent - 50) / 5) * 10;
      return score;
    }

    function encodeQr(text) {
      const bytes = utf8Bytes(text);
      const version = pickVersion(bytes.length);
      const codewords = buildCodewords(bytes, version);
      const base = buildMatrix(version, codewords);
      let best = null;
      let bestScore = Infinity;
      for (let mask = 0; mask < 8; mask++) {
        const candidate = applyMaskAndFormat(base, version, mask);
        const score = penalty(candidate);
        if (score < bestScore) {
          bestScore = score;
          best = { version, mask, modules: candidate };
        }
      }
      return best;
    }

    /* ---- UI ---- */
    const SITE_NAME = 'سينرجي للتوزيع';
    function siteUrl() {
      try {
        if (window.location.protocol === 'http:' ||
            window.location.protocol === 'https:') {
          return window.location.origin + window.location.pathname;
        }
      } catch (_) {}
      return 'https://essa332211-source.github.io/' +
        'synergy-catalog-site/';
    }
    function toast(message) {
      try {
        if (typeof showToast === 'function') showToast(message);
      } catch (_) {}
    }

    let overlay = null;
    let canvas = null;
    let currentQr = null;

    function drawQr(targetCanvas, qr, withCaption) {
      const modules = qr.modules;
      const count = modules.length;
      const quiet = 4;
      const scale = withCaption ? 24 : 16;
      const qrSize = (count + quiet * 2) * scale;
      const captionH = withCaption ? 150 : 0;
      targetCanvas.width = qrSize;
      targetCanvas.height = qrSize + captionH;
      const ctx = targetCanvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetCanvas.width, targetCanvas.height);
      ctx.fillStyle = '#0b1120';
      for (let y = 0; y < count; y++) {
        for (let x = 0; x < count; x++) {
          if (modules[y][x]) {
            ctx.fillRect((x + quiet) * scale, (y + quiet) * scale,
              scale, scale);
          }
        }
      }
      if (withCaption) {
        ctx.textAlign = 'center';
        ctx.fillStyle = '#0b1120';
        ctx.font = '900 54px sans-serif';
        ctx.fillText(SITE_NAME, qrSize / 2, qrSize + 62);
        ctx.fillStyle = '#ea580c';
        ctx.font = '700 30px sans-serif';
        ctx.fillText(siteUrl().replace(/^https?:\/\//, ''),
          qrSize / 2, qrSize + 112);
      }
      return targetCanvas;
    }

    function openQr() {
      if (!overlay) return;
      try {
        currentQr = encodeQr(siteUrl());
        drawQr(canvas, currentQr, false);
        const urlEl = document.getElementById('synergyQrUrl');
        if (urlEl) urlEl.textContent = siteUrl();
      } catch (_) {
        toast('⚠️ ما قدرنا نولّد رمز QR');
        return;
      }
      overlay.style.display = 'flex';
      overlay.classList.add('active');
    }
    function closeQr() {
      if (!overlay) return;
      overlay.style.display = 'none';
      overlay.classList.remove('active');
    }

    async function copyLink() {
      const url = siteUrl();
      try {
        if (window.navigator.clipboard &&
            window.navigator.clipboard.writeText) {
          await window.navigator.clipboard.writeText(url);
          toast('✅ اننسخ رابط الموقع');
          return 'clipboard';
        }
        throw new Error('no clipboard');
      } catch (_) {
        try {
          const area = document.createElement('textarea');
          area.value = url;
          area.style.position = 'fixed';
          area.style.opacity = '0';
          document.body.appendChild(area);
          area.select();
          document.execCommand('copy');
          area.remove();
          toast('✅ اننسخ رابط الموقع');
          return 'execCommand';
        } catch (__) {
          toast('⚠️ ما قدرنا ننسخ الرابط');
          return 'failed';
        }
      }
    }
    async function shareSite() {
      /* v303: the plain link is stopped for customers, so a
         logged-in rep sharing from the header must generate
         the one-session link (and see its QR), never copy the
         stopped plain link. */
      try {
        const rep = window.__synergyRepLogin;
        if (rep && rep.isLoggedIn && rep.isLoggedIn() &&
            rep.generateShareLink) {
          return await rep.generateShareLink();
        }
      } catch (_) {}
      const url = siteUrl();
      if (window.navigator.share) {
        try {
          await window.navigator.share({
            title: SITE_NAME,
            text: 'كتالوج ' + SITE_NAME + ' — اطلب من الموقع مباشرة',
            url
          });
          return 'shared';
        } catch (error) {
          if (error && error.name === 'AbortError') return 'aborted';
          return copyLink();
        }
      }
      return copyLink();
    }
    function downloadQr() {
      try {
        const qr = currentQr || encodeQr(siteUrl());
        const out = document.createElement('canvas');
        drawQr(out, qr, true);
        const link = document.createElement('a');
        link.download = 'synergy-site-qr.png';
        link.href = out.toDataURL('image/png');
        document.body.appendChild(link);
        link.click();
        link.remove();
        toast('✅ نزلت صورة رمز QR');
        return 'downloaded';
      } catch (_) {
        toast('⚠️ ما قدرنا ننزّل الصورة');
        return 'failed';
      }
    }

    try {
      if (!document.getElementById('synergyQrBtn')) {
        const style = document.createElement('style');
        style.id = 'synergyQrStyles';
        style.textContent = `
          #synergyQrBtn{white-space:nowrap;padding:6px 10px !important;font-size:0.82rem !important;font-weight:900;border-color:rgba(255,120,40,0.55) !important}
          #synergyQrOverlay{z-index:10002;display:none;align-items:center;justify-content:center}
          #synergyQrPanel{width:min(360px,calc(100vw - 24px));max-height:calc(100dvh - 24px);overflow-y:auto;overscroll-behavior:contain;box-sizing:border-box;background:linear-gradient(160deg,#0f172a,#1e293b);color:#f8fafc;border:1px solid rgba(255,120,40,0.45);border-radius:18px;padding:20px 18px;direction:rtl;font-family:inherit;box-shadow:0 18px 50px rgba(0,0,0,0.5);text-align:center}
          #synergyQrPanel h2{font-size:1.05rem;font-weight:900;margin:0 0 12px}
          #synergyQrCanvas{width:min(280px,72vw);height:auto;background:#fff;border-radius:14px;padding:8px;box-sizing:border-box}
          #synergyQrName{font-size:1rem;font-weight:900;margin-top:12px}
          #synergyQrUrl{font-size:0.72rem;color:#fdba74;direction:ltr;word-break:break-all;margin-top:2px}
        `;
        document.head.appendChild(style);

        const qrButton = document.createElement('button');
        qrButton.type = 'button';
        qrButton.id = 'synergyQrBtn';
        qrButton.className = 'btn-header';
        qrButton.textContent = '📷 QR';
        qrButton.title = 'رمز QR للموقع';
        qrButton.setAttribute('aria-label', 'رمز QR للموقع');
        qrButton.addEventListener('click', openQr);
        const headerActions = document.querySelector('.header-actions');
        if (headerActions) {
          const repBtn = document.getElementById('synergyRepBtn');
          if (repBtn && repBtn.parentNode === headerActions) {
            headerActions.insertBefore(qrButton, repBtn);
          } else {
            headerActions.appendChild(qrButton);
          }
        } else {
          document.body.appendChild(qrButton);
        }

        overlay = document.createElement('div');
        overlay.id = 'synergyQrOverlay';
        overlay.className = 'modal-overlay';
        overlay.innerHTML =
          '<section id="synergyQrPanel" role="dialog" ' +
          'aria-modal="true" aria-label="رمز QR للموقع">' +
          '<h2>امسح الرمز لفتح كتالوج سينرجي</h2>' +
          '<canvas id="synergyQrCanvas" width="656" ' +
          'height="656"></canvas>' +
          '<div id="synergyQrName">' + SITE_NAME + '</div>' +
          '<div id="synergyQrUrl"></div>' +
          '<button type="button" class="synergy-rep-primary" ' +
          'id="synergyQrShare">📤 مشاركة</button>' +
          '<button type="button" class="synergy-rep-ghost" ' +
          'id="synergyQrDownload">⬇️ تنزيل الصورة</button>' +
          '<button type="button" class="synergy-rep-ghost" ' +
          'id="synergyQrClose">إغلاق</button>' +
          '</section>';
        document.body.appendChild(overlay);
        canvas = document.getElementById('synergyQrCanvas');
        overlay.addEventListener('click', event => {
          if (event.target === overlay) closeQr();
        });
        document.addEventListener('keydown', event => {
          if (event.key === 'Escape') closeQr();
        });
        document.getElementById('synergyQrClose')
          .addEventListener('click', closeQr);
        document.getElementById('synergyQrShare')
          .addEventListener('click', () => { shareSite(); });
        document.getElementById('synergyQrDownload')
          .addEventListener('click', downloadQr);
      }
    } catch (_) { /* QR must never break the storefront */ }

    window.__synergyQR = {
      encode: encodeQr,
      draw: (targetCanvas, text) =>
        drawQr(targetCanvas, encodeQr(text), false),
      open: openQr,
      close: closeQr,
      share: shareSite,
      download: downloadQr,
      getUrl: siteUrl
    };
  })();
  /* === site qr end === */

  /* ================= customer reach (SEO + share) =================
     Goal: best site, reach all customers. The deployed HTML
     ships with only a <title> — no description/OG/canonical —
     and root index.html does not deploy, so inject them here.
     Note: JS-injected tags help search engines that render JS
     and in-browser sharing; WhatsApp/Facebook link previews
     read static HTML only, so a static head in the deployed
     zip remains the full fix for previews. Share button sits
     next to the QR button, visible to customers, one tap. */
  /* === customer reach start === */
  (function customerReach() {
    const SITE_NAME = 'سينرجي للتوزيع';
    const DESCRIPTION = 'كتالوج سينرجي — ' +
      'شوف المواد والأسعار بالدولار والليرة واطلب مباشرة ' +
      'من الموقع.';
    function siteUrl() {
      try {
        const u = new URL(window.location.href);
        if (!/^https?:$/.test(u.protocol)) throw new Error('x');
        let path = u.pathname;
        if (!path.endsWith('/')) {
          path = path.replace(/[^/]*$/, '');
        }
        return u.origin + path;
      } catch (_) {
        return 'https://essa332211-source.github.io/' +
          'synergy-catalog-site/';
      }
    }
    function setMeta(attr, key, content) {
      let el = document.head.querySelector(
        'meta[' + attr + '="' + key + '"]');
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      var cur = el.getAttribute('content') || '';
      if (!cur || cur.indexOf('essa332211-source') !== -1) {
        el.setAttribute('content', content);
      }
      return el;
    }
    function injectMeta() {
      const url = siteUrl();
      const title = SITE_NAME + ' — كتالوج الجملة والطلب المباشر';
      if (!document.title ||
          document.title.indexOf(SITE_NAME) === -1) {
        document.title = title;
      }
      setMeta('name', 'description', DESCRIPTION);
      setMeta('property', 'og:type', 'website');
      setMeta('property', 'og:site_name', SITE_NAME);
      setMeta('property', 'og:title', title);
      setMeta('property', 'og:description', DESCRIPTION);
      setMeta('property', 'og:url', url);
      setMeta('property', 'og:image', url + 'icons/icon-512.png');
      setMeta('property', 'og:locale', 'ar_SY');
      setMeta('name', 'twitter:card', 'summary');
      setMeta('name', 'twitter:title', title);
      setMeta('name', 'twitter:description', DESCRIPTION);
      setMeta('name', 'twitter:image',
        url + 'icons/icon-512.png');
      let canon = document.head.querySelector('link[rel="canonical"]');
      if (!canon) {
        canon = document.createElement('link');
        canon.rel = 'canonical';
        document.head.appendChild(canon);
      }
      if (!canon.href ||
          canon.href.indexOf('essa332211-source') !== -1) {
        canon.href = url;
      }
    }
    function toast(message) {
      try {
        if (typeof showToast === 'function') showToast(message);
      } catch (_) {}
    }
    async function copyLink() {
      const url = siteUrl();
      try {
        if (window.navigator.clipboard &&
            window.navigator.clipboard.writeText) {
          await window.navigator.clipboard.writeText(url);
          toast('✅ اننسخ رابط الموقع');
          return 'clipboard';
        }
        throw new Error('no clipboard');
      } catch (_) {
        try {
          const area = document.createElement('textarea');
          area.value = url;
          area.style.position = 'fixed';
          area.style.opacity = '0';
          document.body.appendChild(area);
          area.select();
          document.execCommand('copy');
          area.remove();
          toast('✅ اننسخ رابط الموقع');
          return 'execCommand';
        } catch (__) {
          toast('⚠️ ما قدرنا ننسخ الرابط');
          return 'failed';
        }
      }
    }
    async function shareSite() {
      /* v306 root fix: this header button is created by the
         customer-reach module, whose shareSite was a second
         plain-link source v303 missed (it fixed only the QR
         module copy). A logged-in rep must always generate
         the one-session share link + QR, never copy the
         stopped plain link. */
      const rep = window.__synergyRepLogin;
      if (rep && rep.isLoggedIn && rep.isLoggedIn() &&
          rep.generateShareLink) {
        return await rep.generateShareLink();
      }
      if (rep && rep.openPanel &&
          window.__synergyAdminLoginRequired) {
        rep.openPanel();
        return 'rep-login';
      }
      const url = siteUrl();
      if (window.navigator.share) {
        try {
          await window.navigator.share({
            title: SITE_NAME,
            text: DESCRIPTION,
            url
          });
          return 'shared';
        } catch (error) {
          if (error && error.name === 'AbortError') {
            return 'aborted';
          }
          return copyLink();
        }
      }
      return copyLink();
    }
    try { injectMeta(); } catch (_) {}
    try {
      if (!document.getElementById('synergyShareBtn')) {
        const style = document.createElement('style');
        style.id = 'synergyShareStyles';
        style.textContent =
          '#synergyShareBtn{white-space:nowrap;' +
          'padding:6px 10px !important;' +
          'font-size:0.82rem !important;font-weight:900;' +
          'border-color:rgba(255,120,40,0.55) !important}';
        document.head.appendChild(style);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 'synergyShareBtn';
        btn.className = 'btn-header';
        btn.textContent = '📤 مشاركة الموقع';
        btn.title = 'شارك الموقع مع زبون';
        btn.setAttribute('aria-label', 'مشاركة الموقع');
        btn.addEventListener('click', () => { shareSite(); });
        const headerActions =
          document.querySelector('.header-actions');
        const qrBtn = document.getElementById('synergyQrBtn');
        if (headerActions && qrBtn &&
            qrBtn.parentNode === headerActions) {
          headerActions.insertBefore(btn, qrBtn);
        } else if (headerActions) {
          const repBtn =
            document.getElementById('synergyRepBtn');
          if (repBtn && repBtn.parentNode === headerActions) {
            headerActions.insertBefore(btn, repBtn);
          } else {
            headerActions.appendChild(btn);
          }
        } else {
          document.body.appendChild(btn);
        }
      }
    } catch (_) { /* share must never break the storefront */ }
    window.__synergyReach = {
      share: shareSite,
      getUrl: siteUrl,
      injectMeta
    };
  })();
  /* === customer reach end === */

  /* ================= back to top (⬆️ لفوق) =================
     The catalog is one long list (170+ products); after scrolling
     deep, getting back to search/companies meant a long swipe.
     Small round button bottom-right (cart bar sits bottom-left,
     offline chip above it), appears only after scrolling down,
     hides while a sheet/modal is open. Pure UI: no data, no
     prices, no orders touched. */
  /* === back to top start === */
  (function backToTop() {
    try {
      if (document.getElementById('synergyTopBtn')) return;
      const style = document.createElement('style');
      style.id = 'synergyTopStyles';
      style.textContent =
        '#synergyTopBtn{position:fixed;right:calc(12px + var(--synergy-safe-right,env(safe-area-inset-right,0px)));' +
        'bottom:calc(84px + env(safe-area-inset-bottom,0px));' +
        'z-index:9000;width:44px;height:44px;border-radius:50%;' +
        'border:1px solid rgba(255,120,40,0.55);' +
        'background:rgba(15,23,42,0.92);color:#fdba74;' +
        'font-size:1.15rem;font-weight:900;cursor:pointer;' +
        'box-shadow:0 4px 16px rgba(0,0,0,0.35);' +
        'opacity:0;pointer-events:none;transform:translateY(10px);' +
        'transition:opacity 0.25s,transform 0.25s}' +
        '#synergyTopBtn.synergy-top-show{opacity:1;' +
        'pointer-events:auto;transform:none}' +
        'body.synergy-overlay-open #synergyTopBtn{opacity:0 !important;' +
        'pointer-events:none !important}';
      document.head.appendChild(style);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'synergyTopBtn';
      btn.textContent = '⬆️';
      btn.title = 'ارجع لفوق';
      btn.setAttribute('aria-label', 'ارجع لأعلى الصفحة');
      btn.addEventListener('click', () => {
        const reduce = window.matchMedia &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
      });
      document.body.appendChild(btn);
      /* v389 root fix: a permanently-floating button always
         covers some card's quantity button at some scroll
         position (seen live over the minus button). It now
         exists only while scrolling UP deep in the catalog
         (the moment returning to top is wanted) and fades
         after 1.4s idle, so at rest nothing covers a card. */
      let ticking = false;
      let lastY = window.scrollY || 0;
      let idleTimer = 0;
      function update() {
        ticking = false;
        const y = window.scrollY || 0;
        const scrollingUp = y < lastY - 4;
        lastY = y;
        if (y > 600 && scrollingUp) {
          btn.classList.add('synergy-top-show');
          clearTimeout(idleTimer);
          idleTimer = setTimeout(() =>
            btn.classList.remove('synergy-top-show'), 1400);
        } else if (y <= 600) {
          clearTimeout(idleTimer);
          btn.classList.remove('synergy-top-show');
        }
      }
      window.addEventListener('scroll', () => {
        if (!ticking) {
          ticking = true;
          window.requestAnimationFrame(update);
        }
      }, { passive: true });
      update();
      window.__synergyTop = { button: btn, update };
    } catch (_) { /* back-to-top must never break the storefront */ }
  })();
  /* === back to top end === */

  /* ================= result count (عدد المواد المعروضة) =================
     The customer had no idea how many items a company tab or
     quick filter actually matched (v248: search box deleted at
     owner request, count stays for browsing). Small muted line
     under the sort row:
     «عرض X مادة», read from the page's own filtered list (the
     grid renders in chunks, so counting cards would undercount).
     Updates on every grid re-render. Pure UI: no data, no
     prices, no orders touched. */
  /* === result count start === */
  (function resultCount() {
    window.__synergyCountLabel = function (n) {
      return 'عرض ' + (n === 1 ? 'مادة وحدة' : n === 2 ? 'مادتين' :
        n + (n >= 3 && n <= 10 ? ' مواد' : ' مادة'));
    };
    let observing = false;
    function update() {
      try {
        const grid = document.getElementById('productsGrid');
        if (!grid) return false;
        let label = document.getElementById('synergyResultCount');
        if (!label) {
          const row = document.querySelector('.search-and-sort-row');
          if (!row || !row.parentElement) return false;
          if (!document.getElementById('synergyResultCountStyles')) {
            const style = document.createElement('style');
            style.id = 'synergyResultCountStyles';
            style.textContent =
              '#synergyResultCount{display:flex;align-items:center;' +
              'gap:10px;flex-wrap:wrap;font-size:0.8rem;' +
              'font-weight:700;color:var(--text-muted,#888);' +
              'padding:2px 4px 0;min-height:1.1em}' +
              '#synergyClearFilters404{background:transparent;' +
              'color:#b3261e;border:1px solid #e3b8b4;' +
              'border-radius:999px;padding:5px 13px;font:inherit;' +
              'font-size:0.8rem;font-weight:800;cursor:pointer;' +
              'min-height:32px}' +
              'body.dark-theme #synergyClearFilters404{' +
              'color:#f2b8b5;border-color:#7a3a36}';
            document.head.appendChild(style);
          }
          label = document.createElement('div');
          label.id = 'synergyResultCount';
          label.setAttribute('aria-live', 'polite');
          /* v404 preview 76: «✕ امسح الفلترة» beside the count,
             only while a company tab or quick filter is active;
             one tap back to all items. */
          const countSpan = document.createElement('span');
          countSpan.id = 'synergyResultCountText';
          label.appendChild(countSpan);
          const clearBtn = document.createElement('button');
          clearBtn.type = 'button';
          clearBtn.id = 'synergyClearFilters404';
          clearBtn.textContent = '✕ امسح الفلترة';
          clearBtn.style.display = 'none';
          clearBtn.addEventListener('click', () => {
            try {
              if (typeof setQuickFilter === 'function' &&
                  typeof activeQuickFilter !== 'undefined' &&
                  activeQuickFilter !== 'all') {
                setQuickFilter('all');
              }
            } catch (_) {}
            try {
              if (typeof activeCompanyTab !== 'undefined' &&
                  activeCompanyTab !== 'all' &&
                  typeof selectCompanyTab === 'function') {
                let allBtn = null;
                document.querySelectorAll(
                  '.company-tab').forEach((b) => {
                  if ((b.getAttribute('onclick') || '')
                      .includes("selectCompanyTab('all'")) {
                    allBtn = b;
                  }
                });
                selectCompanyTab('all', allBtn);
              }
            } catch (_) {}
            setTimeout(update, 60);
          });
          label.appendChild(clearBtn);
          row.parentElement.insertBefore(label, row.nextSibling);
        }
        if (!observing && 'MutationObserver' in window) {
          observing = true;
          new MutationObserver(update).observe(grid, { childList: true });
        }
        let count = null;
        try {
          if (typeof currentFilteredItems !== 'undefined' &&
              Array.isArray(currentFilteredItems)) {
            count = currentFilteredItems.length;
          }
        } catch (_) { count = null; }
        const loading = !!document.getElementById('initialBrowserHintBox');
        const text = (!loading && count !== null)
          ? window.__synergyCountLabel(count) : '';
        const span = label.querySelector(
          '#synergyResultCountText');
        if (span && span.textContent !== text) {
          span.textContent = text;
        }
        const clearBtn = label.querySelector(
          '#synergyClearFilters404');
        if (clearBtn) {
          let filtered = false;
          try {
            filtered =
              (typeof activeCompanyTab !== 'undefined' &&
                !!activeCompanyTab &&
                activeCompanyTab !== 'all') ||
              (typeof activeQuickFilter !== 'undefined' &&
                !!activeQuickFilter &&
                activeQuickFilter !== 'all');
          } catch (_) { filtered = false; }
          const show = filtered && !loading && count !== null;
          const disp = show ? '' : 'none';
          if (clearBtn.style.display !== disp) {
            clearBtn.style.display = disp;
          }
        }
        return true;
      } catch (_) { return true; /* never break the storefront */ }
    }
    if (!update()) {
      let tries = 0;
      const timer = setInterval(() => {
        if (update() || ++tries > 20) clearInterval(timer);
      }, 500);
    }
    /* Catalog may finish loading after the grid settles. */
    let ticks = 0;
    const poll = setInterval(() => {
      update();
      if (++ticks > 20) clearInterval(poll);
    }, 1000);
    window.__synergyResultCount = { update };
  })();
  /* === result count end === */

  /* ================= company tab scroll (تبويب الشركة) =================
     The tabs bar is sticky, so a customer deep in the list could
     tap a company and stay deep — landing mid-list (or past the
     end of a short company) instead of on its first items.
     After a real company-tab tap, jump back to the top of the
     grid, just under the sticky controls. Only tabs that call
     selectCompanyTab; rep tools sharing the class are untouched.
     Pure UI: no data, no prices, no orders touched. */
  /* === company tab scroll start === */
  (function companyTabScroll() {
    try {
      document.addEventListener('click', (event) => {
        try {
          const btn = event.target.closest &&
            event.target.closest('button.company-tab');
          if (!btn) return;
          const handler = btn.getAttribute('onclick') || '';
          if (!handler.includes('selectCompanyTab')) return;
          /* Let the page's own handler re-render first. */
          setTimeout(() => {
            try {
              const grid = document.getElementById('productsGrid');
              if (!grid) return;
              const offset = 64;
              const target = Math.max(0,
                grid.getBoundingClientRect().top +
                (window.scrollY || 0) - offset - 4);
              if ((window.scrollY || 0) > target + 8) {
                window.scrollTo({ top: target, behavior: 'auto' });
              }
            } catch (_) { /* never break the storefront */ }
          }, 60);
        } catch (_) { /* never break the storefront */ }
      });
      window.__synergyTabScroll = true;
    } catch (_) { /* never break the storefront */ }
  })();
  /* === company tab scroll end === */

  /* ================= quantity keypad (خانة الكمية) =================
     Quantity boxes are type=number with no inputmode, so phones
     open the full keyboard and typing appends to the existing 0.
     Give them the numeric keypad and select the current value on
     focus so typing replaces it. Cards re-render in chunks, so a
     MutationObserver tags new boxes. Pure UI: no data, prices,
     exchange rate or orders touched. */
  /* === quantity keypad start === */
  (function quantityKeypad() {
    try {
      const tag = root => {
        try {
          const boxes = root.classList &&
            root.classList.contains('input-qty-box')
            ? [root]
            : (root.querySelectorAll
              ? root.querySelectorAll('input.input-qty-box') : []);
          boxes.forEach(el => {
              if (!el.getAttribute('inputmode')) {
                el.setAttribute('inputmode', 'decimal');
              }
              if (!el.getAttribute('enterkeyhint')) {
                el.setAttribute('enterkeyhint', 'done');
              }
              if (!el.getAttribute('aria-label')) {
                el.setAttribute('aria-label', 'الكمية');
              }
            });
        } catch (_) { /* never break the storefront */ }
      };
      tag(document);
      new MutationObserver(mutations => {
        mutations.forEach(m => m.addedNodes.forEach(node => {
          if (node.nodeType === 1) tag(node);
        }));
      }).observe(document.body, { childList: true, subtree: true });
      document.addEventListener('focusin', event => {
        try {
          const el = event.target;
          if (el && el.classList &&
              el.classList.contains('input-qty-box')) {
            setTimeout(() => { try { el.select(); } catch (_) {} }, 0);
          }
        } catch (_) { /* never break the storefront */ }
      });
      document.addEventListener('keydown', event => {
        try {
          const el = event.target;
          if (event.key === 'Enter' && el && el.classList &&
              el.classList.contains('input-qty-box')) {
            event.preventDefault();
            el.blur();
          }
        } catch (_) { /* never break the storefront */ }
      });
      window.__synergyQtyKeypad = true;
    } catch (_) { /* never break the storefront */ }
  })();
  /* === quantity keypad end === */

  /* ================= record items display (أصناف السجل) =================
     Owner: «بس افتح الاصناف بالسجل بيطلعو بطريقة بشعة». Opening
     an order's items in the record showed the full invoice sheet:
     banner + meta + a 5-column table squeezed on the phone.
     Display-only restyle scoped to .history-invoice-img-wrap:
     hide the redundant banner/meta (the card already shows name,
     date, totals) and turn each table row into a clean stacked
     line — name, qty badge, unit price, line total aligned.
     Invoice studio, print and HD image render elsewhere and are
     untouched. No data, prices, rate or orders touched. */
  /* === record items display start === */
  (function recordItemsDisplay() {
    try {
      const style = document.createElement('style');
      style.id = 'synergyRecordItemsStyle';
      style.textContent = `
.history-invoice-img-wrap{padding:10px !important;overflow:hidden !important}
.history-invoice-img-wrap .inv-header-banner,
.history-invoice-img-wrap .inv-meta-grid{display:none !important}
.history-invoice-img-wrap .inv-table{display:block !important;width:100% !important;margin:0 !important;font-size:0.9rem !important}
.history-invoice-img-wrap .inv-table thead{display:none !important}
.history-invoice-img-wrap .inv-table tbody{display:block !important}
.history-invoice-img-wrap .inv-table tr{display:grid !important;grid-template-columns:26px 1fr auto;grid-template-areas:"num name total" "num qty unit";column-gap:8px;row-gap:3px;align-items:center;padding:9px 8px;border-bottom:1px solid #e2e8f0;border-radius:10px}
.history-invoice-img-wrap .inv-table tr:nth-child(even){background:#f8fafc}
.history-invoice-img-wrap .inv-table tr:last-child{border-bottom:none}
.history-invoice-img-wrap .inv-table td{display:block !important;border:none !important;background:transparent !important;padding:0 !important;white-space:normal !important;word-break:break-word !important;line-height:1.45 !important}
.history-invoice-img-wrap .inv-table td:nth-child(1){grid-area:num;align-self:start;text-align:center;font-size:0.78rem;font-weight:800;color:#94a3b8;background:#f1f5f9 !important;border-radius:999px;padding:2px 0 !important}
.history-invoice-img-wrap .inv-table td:nth-child(2){grid-area:name;font-size:0.92rem}
.history-invoice-img-wrap .inv-table td:nth-child(3){grid-area:qty;justify-self:start;font-size:0.85rem;font-weight:900;color:#ea580c;background:rgba(255,120,40,0.12) !important;border-radius:999px;padding:1px 10px !important;white-space:nowrap !important}
.history-invoice-img-wrap .inv-table td:nth-child(4){grid-area:unit;justify-self:end;text-align:left;font-size:0.8rem;font-weight:700;color:#64748b;white-space:nowrap !important;font-variant-numeric:tabular-nums}
.history-invoice-img-wrap .inv-table td:nth-child(4)::before{content:"القطعة: ";font-weight:700;color:#94a3b8}
.history-invoice-img-wrap .inv-table td:nth-child(4) div{display:inline !important}
.history-invoice-img-wrap .inv-table td:nth-child(4) div + div::before{content:" · "}
.history-invoice-img-wrap .inv-table td:nth-child(5){grid-area:total;justify-self:end;text-align:left;font-size:0.98rem;font-weight:900;color:#059669;white-space:nowrap !important;font-variant-numeric:tabular-nums}
.history-invoice-img-wrap .inv-table td:nth-child(5) div + div{font-size:0.75rem !important}
.history-invoice-img-wrap .inv-totals-box{margin-top:10px !important}
`;
      (document.head || document.documentElement).appendChild(style);
      window.__synergyRecordItems = true;
    } catch (_) { /* never break the storefront */ }
  })();
  /* === record items display end === */

  /* ================= invoice image pages (دقة صورة الفاتورة) =================
     Owner: «بس ابعتها لصورة وتكون كتيرة المواد بتطلع دقة زبالة».
     One very tall PNG gets crushed by WhatsApp's photo resize
     (longest side capped), so text turns to mush on long orders.
     For orders over 14 items, render the same HD canvas then slice
     it into page-height images at row borders and share/download
     them as several crisp pages. Short orders keep the original
     single-image flow untouched. No data/prices/rate/orders. */
  /* === invoice image pages start === */
  (function invoiceImagePages() {
    const PAGE_ITEMS_MIN = 15;
    function toast(msg) {
      try { if (typeof showToast === 'function') showToast(msg); }
      catch (_) {}
    }
    function findCutY(canvas, targetY) {
      /* Nearest full-width row-border line (#cbd5e1) to targetY. */
      try {
        const ctx = canvas.getContext('2d');
        const from = Math.max(0, targetY - 500);
        const h = Math.min(canvas.height - from, 1000);
        const data = ctx.getImageData(0, from, canvas.width, h).data;
        let best = null;
        for (let y = 0; y < h; y++) {
          let hit = 0, total = 0;
          for (let x = 0; x < canvas.width; x += 8) {
            const i = (y * canvas.width + x) * 4;
            total++;
            if (Math.abs(data[i] - 203) < 14 &&
                Math.abs(data[i + 1] - 213) < 14 &&
                Math.abs(data[i + 2] - 225) < 14) hit++;
          }
          if (total && hit / total > 0.72) {
            const absY = from + y;
            if (best === null ||
                Math.abs(absY - targetY) < Math.abs(best - targetY)) {
              best = absY;
            }
          }
        }
        return best;
      } catch (_) { return null; }
    }
    function sliceCanvas(canvas) {
      const pageH = Math.round(canvas.width * 1.25);
      if (canvas.height <= pageH * 1.15) return [canvas];
      const parts = [];
      let y = 0;
      while (y < canvas.height) {
        let end = Math.min(canvas.height, y + pageH);
        if (end < canvas.height) {
          const cut = findCutY(canvas, end);
          if (cut && cut > y + pageH * 0.45) end = cut;
        }
        const part = document.createElement('canvas');
        part.width = canvas.width;
        part.height = end - y;
        const pctx = part.getContext('2d');
        pctx.fillStyle = '#ffffff';
        pctx.fillRect(0, 0, part.width, part.height);
        pctx.drawImage(canvas, 0, y, canvas.width, end - y,
          0, 0, canvas.width, end - y);
        parts.push(part);
        y = end;
      }
      return parts;
    }
    function toBlob(canvas) {
      return new Promise(resolve => {
        try {
          if (canvas.toBlob) {
            canvas.toBlob(b => resolve(b), 'image/png');
          } else resolve(null);
        } catch (_) { resolve(null); }
      });
    }
    async function makePageFiles(ord, opts) {
      const canvas = await renderInvoiceToCanvasAsync(ord, {
        phone: opts && opts.phone !== undefined ? opts.phone : '',
        notes: opts && opts.notes !== undefined ? opts.notes : ''
      });
      const parts = sliceCanvas(canvas);
      const base = (typeof getSanitizedInvoiceFileName === 'function')
        ? getSanitizedInvoiceFileName('png', ord, true)
        : 'فاتورة_سينرجي_HD.png';
      const files = [];
      for (let i = 0; i < parts.length; i++) {
        const blob = await toBlob(parts[i]);
        if (!blob) continue;
        const name = parts.length > 1
          ? base.replace(/\.png$/i, '_صفحة' + (i + 1) + '.png')
          : base;
        files.push({ blob, file: new File([blob], name,
          { type: 'image/png' }), name });
      }
      return files;
    }
    function install() {
      let ok = true;
      try {
        const origShare = window.shareInvoiceImageToWhatsApp;
        if (typeof origShare === 'function' &&
            !origShare.__synergyInvoicePages) {
          const shareWrapper = async function (ord, opts = {}) {
            if (!ord || !Array.isArray(ord.items) ||
                ord.items.length < PAGE_ITEMS_MIN ||
                typeof renderInvoiceToCanvasAsync !== 'function') {
              return origShare.apply(this, arguments);
            }
            try {
              toast('⏳ جارٍ تجهيز صور الفاتورة بدقة عالية…');
              const pages = await makePageFiles(ord, opts);
              if (!pages.length) throw new Error('no pages');
              const files = pages.map(p => p.file);
              if (navigator.canShare &&
                  navigator.canShare({ files })) {
                try {
                  await navigator.share({
                    title: 'فاتورة سينرجي - ' + (ord.name || 'زبون'),
                    files
                  });
                  try { triggerHaptic(25); } catch (_) {}
                  toast('✅ انبعتت الفاتورة ' + pages.length +
                    ' صور واضحة');
                  return;
                } catch (shareErr) {
                  if (shareErr && shareErr.name === 'AbortError') {
                    return;
                  }
                }
              }
              pages.forEach(p => {
                try { downloadBlob(p.blob, p.name); } catch (_) {}
              });
              const summary = (typeof formatHistoryOrderSummaryText ===
                'function') ? formatHistoryOrderSummaryText(ord) : '';
              const phone = (typeof normalizeWhatsAppPhone ===
                'function')
                ? normalizeWhatsAppPhone(
                    opts.phone || opts.fallbackPhone || '') : '';
              window.open(phone
                ? 'https://wa.me/' + phone + '?text=' +
                  encodeURIComponent(summary)
                : 'https://wa.me/?text=' +
                  encodeURIComponent(summary),
                '_blank', 'noopener,noreferrer');
              toast('🖼️ انحفظت الفاتورة ' + pages.length +
                ' صور واضحة — أرفقها بالواتساب');
            } catch (err) {
              if (err && err.name === 'AbortError') return;
              return origShare.apply(this, arguments);
            }
          };
          shareWrapper.__synergyInvoicePages = true;
          window.shareInvoiceImageToWhatsApp = shareWrapper;
        } else if (typeof origShare !== 'function') ok = false;
      } catch (_) { ok = false; }
      try {
        const origDl = window.downloadHistoryOrderInvoiceImage;
        if (typeof origDl === 'function' &&
            !origDl.__synergyInvoicePages) {
          const dlWrapper = async function (orderId) {
            let ord = null;
            try {
              ord = (typeof ordersHistoryList !== 'undefined' &&
                Array.isArray(ordersHistoryList))
                ? ordersHistoryList.find(o =>
                    String(o.id) === String(orderId)) : null;
            } catch (_) {}
            if (!ord || !Array.isArray(ord.items) ||
                ord.items.length < PAGE_ITEMS_MIN ||
                typeof renderInvoiceToCanvasAsync !== 'function') {
              return origDl.apply(this, arguments);
            }
            try {
              toast('⏳ جارٍ تجهيز صور الفاتورة بدقة عالية…');
              const pages = await makePageFiles(ord, {
                phone: ord.phone || '', notes: ord.notes || ''
              });
              if (!pages.length) throw new Error('no pages');
              pages.forEach(p => {
                try { downloadBlob(p.blob, p.name); } catch (_) {}
              });
              try { triggerHaptic(22); } catch (_) {}
              toast('✅ انحفظت الفاتورة ' + pages.length +
                ' صور واضحة');
            } catch (_) {
              return origDl.apply(this, arguments);
            }
          };
          dlWrapper.__synergyInvoicePages = true;
          window.downloadHistoryOrderInvoiceImage = dlWrapper;
        } else if (typeof origDl !== 'function') ok = false;
      } catch (_) { ok = false; }
      return ok;
    }
    let tries = 0;
    const boot = () => {
      if (!install() && ++tries < 20) setTimeout(boot, 500);
      else window.__synergyInvoicePages = true;
    };
    boot();
  })();
  /* === invoice image pages end === */

  /* ================= how to order (كيف بطلب؟) =================
     Owner liked the idea («ظريفة فكرت الزر»): a prominent
     «كيف بطلب؟» pill for customers opening a simple 3-step guide.
     First visit only: pill shows once (pulsing), then stays hidden. Customer mode
     only (hidden in rep mode). Pure UI, no data touched. */
  /* === how to order start === */
  (function howToOrder() {
    try {
      const SEEN_KEY = 'synergy_howto_seen_v1';
      /* Seen-flag in localStorage AND a cookie: the catalog cache
         can fill localStorage quota, making setItem throw silently
         (caught below) so the flag never persisted and the pill
         reappeared on every load. The cookie is not subject to
         that quota. Either store counts as seen. */
      const readSeen = () => {
        try {
          if (window.localStorage.getItem(SEEN_KEY)) return true;
        } catch (_) {}
        try {
          return document.cookie.split(';').some(part =>
            part.trim().indexOf(SEEN_KEY + '=') === 0);
        } catch (_) { return false; }
      };
      const markSeen = () => {
        try { window.localStorage.setItem(SEEN_KEY, '1'); }
        catch (_) {}
        try {
          document.cookie = SEEN_KEY +
            '=1; max-age=31536000; path=/; SameSite=Lax';
        } catch (_) {}
      };
      const seenBefore = readSeen();
      if (seenBefore) return;
      const style = document.createElement('style');
      style.id = 'synergyHowtoStyle';
      style.textContent = `
#synergyHowtoBtn{position:fixed;inset-inline-start:calc(12px + var(--synergy-safe-right,env(safe-area-inset-right,0px)));bottom:92px;z-index:95;border:none;border-radius:999px;background:linear-gradient(135deg,#ff7828,#ea580c);color:#fff;font:inherit;font-size:0.92rem;font-weight:900;padding:11px 18px;box-shadow:0 8px 22px rgba(234,88,12,0.45);cursor:pointer;touch-action:manipulation}
#synergyHowtoBtn:active{transform:scale(0.96)}
#synergyHowtoBtn.synergy-howto-pulse{animation:synergyHowtoPulse 1.6s ease-in-out infinite}
@keyframes synergyHowtoPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.07)}}
@media (prefers-reduced-motion:reduce){#synergyHowtoBtn.synergy-howto-pulse{animation:none}}
#synergyHowtoOverlay{position:fixed;inset:0;z-index:10003;display:none;align-items:center;justify-content:center;background:rgba(2,6,23,0.72);padding:16px;backdrop-filter:none;-webkit-backdrop-filter:none}
#synergyHowtoOverlay.active{display:flex}
#synergyHowtoPanel{width:min(380px,100%);max-height:calc(100dvh - 24px);overflow-y:auto;overscroll-behavior:contain;box-sizing:border-box;background:linear-gradient(160deg,#0f172a,#1e293b);color:#f8fafc;border:1px solid rgba(255,120,40,0.45);border-radius:20px;padding:22px 20px;direction:rtl;font-family:inherit;box-shadow:0 18px 50px rgba(0,0,0,0.5)}
#synergyHowtoPanel h2{font-size:1.2rem;font-weight:900;margin:0 0 16px;text-align:center}
.synergy-howto-step{display:flex;align-items:center;gap:12px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);border-radius:14px;padding:13px 14px;margin-bottom:10px}
.synergy-howto-num{flex-shrink:0;width:36px;height:36px;border-radius:999px;background:linear-gradient(135deg,#ff7828,#ea580c);color:#fff;font-weight:900;font-size:1.05rem;display:flex;align-items:center;justify-content:center}
.synergy-howto-step b{display:block;font-size:1rem}
.synergy-howto-step span{font-size:0.85rem;color:#cbd5e1}
#synergyHowtoClose{width:100%;border:none;border-radius:12px;background:linear-gradient(135deg,#ff7828,#ea580c);color:#fff;font:inherit;font-size:1rem;font-weight:900;padding:13px;margin-top:6px;cursor:pointer}
`;
      if (seenBefore) {
        style.textContent +=
          '\n#synergyHowtoBtn{display:none!important}';
      }
      (document.head || document.documentElement).appendChild(style);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'synergyHowtoBtn';
      btn.textContent = '❓ كيف بطلب؟';
      btn.setAttribute('aria-label', 'كيف بطلب؟ شرح الطلب بثلاث خطوات');
      const firstVisit = !seenBefore;
      if (firstVisit) btn.classList.add('synergy-howto-pulse');

      const overlay = document.createElement('div');
      overlay.id = 'synergyHowtoOverlay';
      overlay.className = 'modal-overlay';
      overlay.innerHTML =
        '<section id="synergyHowtoPanel" role="dialog" ' +
        'aria-modal="true" aria-label="كيف بطلب؟">' +
        '<h2>الطلب سهل، ٣ خطوات 👇</h2>' +
        '<div class="synergy-howto-step">' +
        '<div class="synergy-howto-num">١</div><div>' +
        '<b>🛒 اختر المادة</b>' +
        '<span>تصفّح الشركات واختار المادة يلي بدك ياها</span>' +
        '</div></div>' +
        '<div class="synergy-howto-step">' +
        '<div class="synergy-howto-num">٢</div><div>' +
        '<b>🔢 حدّد الكمية</b>' +
        '<span>اكتب الكمية تحت كل مادة، والسعر بيبين بالدولار والليرة</span>' +
        '</div></div>' +
        '<div class="synergy-howto-step">' +
        '<div class="synergy-howto-num">٣</div><div>' +
        '<b>📤 ابعت الطلب</b>' +
        '<span>اكبس زر الإرسال تحت، وبيوصلنا طلبك واتساب مباشرة</span>' +
        '</div></div>' +
        '<button type="button" id="synergyHowtoClose">' +
        'يلا نبلّش ✅</button></section>';

      function close() { overlay.classList.remove('active'); }
      btn.addEventListener('click', () => {
        overlay.classList.add('active');
        btn.classList.remove('synergy-howto-pulse');
        markSeen();
      });
      overlay.addEventListener('click', event => {
        if (event.target === overlay) close();
      });
      document.addEventListener('keydown', event => {
        if (event.key === 'Escape') close();
      });

      function mount() {
        if (!document.body) return false;
        if (!document.getElementById('synergyHowtoBtn')) {
          document.body.appendChild(btn);
          document.body.appendChild(overlay);
          const closeBtn =
            document.getElementById('synergyHowtoClose');
          if (closeBtn) closeBtn.addEventListener('click', close);
        }
        /* Customers only: hide while rep mode is active. */
        const syncVisibility = () => {
          let customer = true;
          try {
            customer = (typeof isCustomerMode === 'undefined') ||
              Boolean(isCustomerMode);
          } catch (_) {}
          if (customer && firstVisit) {
            btn.style.removeProperty('display');
          } else {
            btn.style.setProperty('display', 'none', 'important');
          }
          if (!customer) close();
        };
        syncVisibility();
        /* First visit only: shown this load, hidden from the next. */
        if (firstVisit) markSeen();
        try {
          new MutationObserver(syncVisibility).observe(
            document.body, { attributes: true, attributeFilter: ['class'] });
        } catch (_) {}
        window.__synergyHowto = true;
        return true;
      }
      if (!mount()) {
        let tries = 0;
        const retry = setInterval(() => {
          if (mount() || ++tries > 20) clearInterval(retry);
        }, 500);
      }
    } catch (_) { /* never break the storefront */ }
  })();
  /* === how to order end === */

  /* ================= stepper tap feedback =================
     Quantity steppers are the most-tapped controls in the
     catalog. Give each tap instant visible press feedback and,
     on phones that support it, a tiny haptic tick, so the
     customer feels the quantity change registered. Pure UI:
     no quantities, prices or orders are touched here. */
  /* === stepper tap feedback start === */
  (function stepperTapFeedback() {
    try {
      const style = document.createElement('style');
      style.id = 'synergyStepperTapStyles';
      style.textContent =
        '.btn-stepper,.btn-qty-step{transition:transform 0.08s ease}' +
        '.btn-stepper:active,.btn-qty-step:active{' +
        'transform:scale(0.88)}' +
        '@media (prefers-reduced-motion: reduce){' +
        '.btn-stepper,.btn-qty-step{transition:none}' +
        '.btn-stepper:active,.btn-qty-step:active{transform:none}}';
      document.head.appendChild(style);
      document.addEventListener('click', event => {
        try {
          const btn = event.target && event.target.closest &&
            event.target.closest('.btn-stepper,.btn-qty-step');
          if (btn && !btn.disabled && navigator.vibrate) navigator.vibrate(8);
        } catch (_) {}
      }, { capture: true, passive: true });
      window.__synergyStepperTapFeedback = true;
    } catch (_) { /* never break the storefront */ }
  })();
  /* === stepper tap feedback end === */

  /* ================= Chrome hint (جرّبه بجوجل كروم) =================
     Owner: customers where the site hangs should be told to try
     Google Chrome, and forced to Chrome if possible. A web page
     cannot force-exit WhatsApp's in-app browser reliably, but on
     Android auto-redirects via intent:// to Chrome (no button).
     Small dismissible hint under the sort row, customers only.
     Pure UI: no data or orders touched. */
  /* === chrome hint start === */
  (function chromeHint() {
    try {
      const KEY = 'synergy_chrome_hint_dismissed_v1';
      try { if (window.localStorage.getItem(KEY)) return; } catch (_) {}
      const ua = navigator.userAgent || '';
      const isAndroid = /Android/i.test(ua);
      const inApp = /FBAN|FBAV|Instagram|WhatsApp|Line\/|MicroMessenger/i.test(ua);
      const otherBrowser = /SamsungBrowser|EdgA|OPR\/|YaBrowser|MiuiBrowser/i.test(ua);
      const isChrome = /Chrome\/\d+/i.test(ua) && !inApp && !otherBrowser;
      /* Auto-open in Chrome on Android non-Chrome browsers (owner:
         «مو زر»). WhatsApp in-app may block intent links, so the
         note below stays as fallback. Guarded against loops: one
         attempt per session, and at most once a day on this device
         if Chrome is missing/blocked and we land back here. */
      if (isAndroid && !isChrome) {
        try {
          const TRY_KEY = 'synergy_chrome_redirect_try_v1';
          const last = Number(window.localStorage.getItem(TRY_KEY) || 0);
          const triedSession =
            window.sessionStorage.getItem(TRY_KEY) === '1';
          if (!triedSession && Date.now() - last > 86400000) {
            window.sessionStorage.setItem(TRY_KEY, '1');
            window.localStorage.setItem(TRY_KEY, String(Date.now()));
            const target = window.location.href.split('#')[0];
            const noScheme = target.replace(/^https?:\/\//i, '');
            window.location.href = 'intent://' + noScheme +
              '#Intent;scheme=https;package=com.android.chrome;' +
              'S.browser_fallback_url=' +
              encodeURIComponent(target) + ';end';
          }
        } catch (_) {}
      }
      function init() {
        try {
          /* v184: hint only where Chrome can actually help. */
          if (!isAndroid || isChrome) return true;
          if (document.getElementById('synergyChromeHint')) return true;
          const row = document.querySelector('.search-and-sort-row');
          if (!row || !row.parentElement) return false;
          const style = document.createElement('style');
          style.id = 'synergyChromeHintStyles';
          style.textContent =
            '#synergyChromeHint{display:flex;flex-wrap:wrap;gap:6px;' +
            'align-items:center;padding:6px 4px 0;font-size:0.78rem;' +
            'font-weight:700;color:var(--text-muted,#888)}' +
            '#synergyChromeHint button{border:none;background:none;' +
            'color:var(--text-muted,#888);padding:5px 6px;cursor:pointer;' +
            'font:inherit}';
          document.head.appendChild(style);
          const box = document.createElement('div');
          box.id = 'synergyChromeHint';
          const text = document.createElement('span');
          text.textContent = '💡 إذا علّق الموقع عندك، جرّبه بجوجل كروم';
          box.appendChild(text);
          const dismiss = document.createElement('button');
          dismiss.type = 'button';
          dismiss.textContent = '×';
          dismiss.setAttribute('aria-label', 'إخفاء التنبيه');
          dismiss.addEventListener('click', () => {
            box.dataset.dismissed='1'; box.style.display = 'none';
            try { window.localStorage.setItem(KEY, '1'); } catch (_) {}
          });
          box.appendChild(dismiss);
          row.parentElement.insertBefore(box, row.nextSibling);
          const syncVisibility = () => {
            let customer = true;
            try {
              customer = (typeof isCustomerMode === 'undefined') ||
                Boolean(isCustomerMode);
            } catch (_) {}
            if (box.dataset.dismissed) { box.style.display='none'; return; }
            box.style.display = customer ? '' : 'none';
          };
          syncVisibility();
          try{new MutationObserver(syncVisibility).observe(document.body,{attributes:true,attributeFilter:['class']});}catch(_){}
          window.__synergyChromeHint = true;
          return true;
        } catch (_) { return true; }
      }
      if (!init()) {
        let tries = 0;
        const retry = setInterval(() => {
          if (init() || ++tries > 20) clearInterval(retry);
        }, 500);
      }
    } catch (_) { /* never break the storefront */ }
  })();
  /* === chrome hint end === */

  /* ================= end of catalog (آخر المواد) =================
     A customer who scrolled to the end of the list (or of a
     filtered result) used to hit a dead end. Give that spot a
     clear next step: back to the companies, or share the site with
     another customer. Pure UI: no data or orders touched, and
     the share button reuses the existing share control. */
  /* === end of catalog start === */
  (function endOfCatalog() {
    function init() {
      try {
        const grid = document.getElementById('productsGrid');
        if (!grid || !grid.parentElement) return false;
        if (document.getElementById('synergyCatalogEnd')) return true;
        const style = document.createElement('style');
        style.id = 'synergyCatalogEndStyles';
        style.textContent =
          '#synergyCatalogEnd{margin:18px 10px 96px;padding:18px 14px;' +
          'text-align:center;border:1px solid rgba(234,88,12,0.35);' +
          'background:rgba(255,120,40,0.08);border-radius:16px}' +
          '#synergyCatalogEnd .synergy-end-title{font-size:1rem;' +
          'font-weight:900;margin-bottom:6px}' +
          '#synergyCatalogEnd .synergy-end-sub{font-size:0.85rem;' +
          'font-weight:700;color:var(--text-muted,#888);' +
          'margin-bottom:14px;line-height:1.6}' +
          '#synergyCatalogEnd .synergy-end-actions{display:flex;' +
          'flex-wrap:wrap;gap:8px;justify-content:center}' +
          '#synergyCatalogEnd button{border:1px solid ' +
          'rgba(234,88,12,0.45);background:rgba(255,120,40,0.12);' +
          'color:#ea580c;border-radius:999px;padding:10px 18px;' +
          'font-size:0.9rem;font-weight:900;cursor:pointer;' +
          'min-height:44px;font-family:inherit}';
        document.head.appendChild(style);
        const box = document.createElement('section');
        box.id = 'synergyCatalogEnd';
        box.setAttribute('aria-label', 'نهاية المواد المعروضة');
        const title = document.createElement('div');
        title.className = 'synergy-end-title';
        title.textContent = 'وصلت لآخر المواد المعروضة ✅';
        box.appendChild(title);
        const sub = document.createElement('div');
        sub.className = 'synergy-end-sub';
        sub.textContent = 'ما لقيت اللي بدك ياه؟ تصفّح الشركات.';
        box.appendChild(sub);
        const actions = document.createElement('div');
        actions.className = 'synergy-end-actions';
        const companiesBtn = document.createElement('button');
        companiesBtn.type = 'button';
        companiesBtn.textContent = '🏢 تصفّح الشركات';
        companiesBtn.addEventListener('click', () => {
          try {
            const tabs = document.getElementById('companyTabsBar');
            if (tabs) tabs.scrollIntoView({ block: 'center' });
            else window.scrollTo({ top: 0, behavior: 'smooth' });
          } catch (_) {}
        });
        actions.appendChild(companiesBtn);
        /* v403: the end share surface is created ONLY by the
           share guard, only in rep mode (single owner). This
           creator used to add it unconditionally and the guard
           detached/restored it — two owners, and it kept
           showing for customers live. */
        box.appendChild(actions);
        grid.parentElement.insertBefore(box, grid.nextSibling);
        try { if (window.__synergyShareGuard386) window.__synergyShareGuard386.sync(); } catch (_) {}
        const syncVisibility = () => {
          try {
            box.style.display =
              grid.querySelector('.product-card') ? '' : 'none';
          } catch (_) {}
        };
        syncVisibility();
        /* v184: react to grid renders only, no 1.5s timer. */
        try {
          let visTimer = null;
          new MutationObserver(() => {
            if (visTimer) return;
            visTimer = setTimeout(() => {
              visTimer = null; syncVisibility();
            }, 400);
          }).observe(grid, { childList: true });
        } catch (_) {}
        window.__synergyCatalogEnd = true;
        return true;
      } catch (_) { return true; /* never break the storefront */ }
    }
    if (!init()) {
      let tries = 0;
      const retry = setInterval(() => {
        if (init() || ++tries > 20) clearInterval(retry);
      }, 500);
    }
  })();
  /* === end of catalog end === */


})();

/* === customer visibility guard start === */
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
          // Remembered session: access token expires ~1h, but the
          // refresh token keeps the owner logged in offline and is
          // refreshed when net returns. repViewing() also requires
          // rep mode actually on (isCustomerMode false), which only
          // the stored-session restore/login path sets — a customer
          // device without a session never reaches it.
          if (session.refresh_token) return true;
          if (!expiry || expiry > Date.now() - 5 * 60 * 1000) return true;
        } catch (_) {}
      }
    }
    return false;
  }

  // Rep viewing = rep mode is active in this page. The live state
  // in the rep-login layer is the single source: it only turns rep
  // mode on after a fresh login or a remembered-session restore.
  // v321 root fix (owner 2026-12-23 «الكبسات على تاب متل سجل ما عم
  // يكبسو»): this guard used to re-derive rep viewing from the
  // STORED session (refresh token / unexpired access token) plus
  // isCustomerMode===false, and withVisibleOnly/enforceCustomerView
  // silently forced isCustomerMode=true whenever that derivation
  // failed — e.g. a tablet session whose access token had expired
  // with no refresh token, or template init (isCustomerMode=true)
  // finishing after the restore. The body kept the rep shape
  // (سجل visible) while the variable said customer, so every rep
  // button returned silently. Now: live rep mode wins, and any
  // desync heals back to rep instead of flipping to customer.
  function liveRepMode() {
    try {
      var rl = window.__synergyRepLogin;
      return !!(rl && rl.isRepMode && rl.isRepMode() &&
        rl.isLoggedIn && rl.isLoggedIn());
    } catch (_) {
      return false;
    }
  }

  function reconcileRepState() {
    if (!liveRepMode()) return false;
    try {
      if (typeof isCustomerMode !== 'undefined' &&
          isCustomerMode) {
        isCustomerMode = false;
        if (typeof applyCustomerModeUI === 'function') {
          applyCustomerModeUI();
        } else if (document.body) {
          document.body.classList.remove('customer-mode');
        }
      }
    } catch (_) {}
    return true;
  }

  function repViewing() {
    if (reconcileRepState()) return true;
    try {
      return hasValidRepSession() &&
        typeof isCustomerMode !== 'undefined' &&
        isCustomerMode === false;
    } catch (_) {
      return false;
    }
  }

  // Force-visible override (2026-12-15): عيسى confirmed from the stock
  // report that these 3 products are in stock and approved returning
  // them from hiding («رجّع التلاتة من الإخفاء»). Their cloud records
  // still carry isHidden=true (no admin write from here), so customer
  // render/search treats exactly these ids as visible. Reversible:
  // delete this list (or unhide them in admin and delete it). The
  // other hidden products stay hidden.
  // 2026-12-17: عيسى قال «لا تخلي شي ظاهر إجباري» — list emptied
  // (داريلو + بيكتول ليمون/نعنع removed). Visibility now follows
  // the cloud isHidden flag only; داريلو is force-hidden below.
  var FORCE_VISIBLE_IDS = {};

  // Force-hidden override (2026-12-16): عيسى confirmed blue سمينت
  // must not show to customers on any device («سمنت الزرقة لسه
  // طالعة عالتاب»). Both variants are already isHidden=true in
  // the cloud; this guard also covers stale device caches whose
  // local copy predates the hide. Admin/rep still see them (this
  // filter only runs in customer view). Reversible: delete list.
  var FORCE_HIDDEN_IDS = {
    '1795526297792': true, // ايتي داريلو ويفر شوكلا داكنة 50غ — عيسى 2026-12-17 «نفّذ إخفاء داريلو» (cloud flag still false)
    '1795182691805_1': true, // سمينت عبوة معدن - بالنعناع الازرق
    '1796233063226_1': true  // سمينت عبوة بلاستيك ضغط - بالنعناع الازرق
  };

  function visibleOnly(products) {
    var out = [];
    (Array.isArray(products) ? products : []).forEach(function (p) {
      if (!p) return;
      if (FORCE_HIDDEN_IDS[String(p.id)]) return;
      if (!p.isHidden) { out.push(p); return; }
      if (FORCE_VISIBLE_IDS[String(p.id)]) {
        // Copy with isHidden cleared so no «🙈 مخفية» badge renders
        // (and the purge below does not remove the card). The full
        // list in memory is never mutated.
        var copy = {};
        for (var k in p) copy[k] = p[k];
        copy.isHidden = false;
        out.push(copy);
      }
    });
    return out;
  }

  // Added flavors (2026-12-15): عيسى approved adding the 8 new أحب
  // 415غ flavors from the stock report («ضيفون ك نكهات»). No admin
  // write path from here, so they are cloned from the existing
  // sibling products (أحب قطتي دجاج 246_0 / أحب كلبي عجل 246_1) with
  // identical price/pack/category/brand/image, stable ids, and
  // injected into the full list before every render so search,
  // counter and cart work like the siblings. A later rep publish
  // writes them into the cloud catalog as regular products.
  // Reversible: remove this block (and, if already rep-published,
  // delete/hide them in admin).
  var AHAB_FLAVORS = [
    ['ahab-cat-turkey-kidney-415', '246_0', 'أحب قطتي (حبش وكلى)', 182.01],
    ['ahab-cat-lamb-415', '246_0', 'أحب قطتي (خروف)', 182.02],
    ['ahab-cat-beef-415', '246_0', 'أحب قطتي (عجل)', 182.03],
    ['ahab-cat-fish-415', '246_0', 'أحب قطتي (سمك)', 182.04],
    ['ahab-cat-tuna-415', '246_0', 'أحب قطتي (تونا)', 182.05],
    ['ahab-dog-lamb-415', '246_1', 'أحب كلبي (خروف)', 183.01],
    ['ahab-dog-chicken-415', '246_1', 'أحب كلبي (دجاج)', 183.02],
    ['ahab-dog-turkey-415', '246_1', 'أحب كلبي (حبش)', 183.03]
  ];

  // Name spelling unification (2026-12-15): عيسى approved fixing
  // product names («الاسماء زبطها»); prices untouched. Display-name
  // override only — ids, pack sizes, flavors and prices unchanged.
  // Applied in place before every render so cards, search, counter,
  // cart and order text all use the corrected spelling; a later rep
  // publish persists it to the cloud. Idempotent and reversible:
  // remove this block (cloud names stay as they were until a publish).
  function fixProductName(name) {
    if (typeof name !== 'string') return name;
    var n = name.replace(/\s+/g, ' ').trim();
    n = n.replace(/شوكلة/g, 'شوكولا').replace(/شوكلا/g, 'شوكولا');
    n = n.replace(/بالوز(?![\u0600-\u06FF])/g, 'باللوز');
    n = n.replace(/(^|\s)ايتي(?=\s|\/|$)/g, '$1إيتي');
    n = n.replace(/(^|\s)اركو(?=\s|\/|$)/g, '$1أركو');
    n = n.replace(/النعنع/g, 'النعناع')
         .replace(/بالنعنع/g, 'بالنعناع')
         .replace(/(^|[^\u0600-\u06FF])نعنع(?![\u0600-\u06FF])/g, '$1نعناع');
    n = n.replace(/\s+\.+\s+/g, ' ')
         .replace(/-\s*-\s*/g, '- ')
         .replace(/-\s*\.\s*/g, '- ')
         .replace(/\s+/g, ' ').trim();
    return n;
  }

  function fixProductNames(products) {
    if (!Array.isArray(products)) return;
    products.forEach(function (p) {
      if (!p || String(p.id).indexOf('ahab-') === 0) return;
      if (typeof p.name === 'string') p.name = fixProductName(p.name);
      if (typeof p._srcFlavor === 'string') {
        p._srcFlavor = fixProductName(p._srcFlavor);
      }
    });
  }

  function ensureAhabFlavors(products) {
    if (!Array.isArray(products) || !products.length) return;
    AHAB_FLAVORS.forEach(function (def) {
      var id = def[0], templateId = def[1], flavor = def[2];
      var name = 'طعام حيوانات / قطع لحم علبة تنك 415 غ - ' + flavor;
      var exists = products.some(function (p) {
        return p && (String(p.id) === id || p.name === name);
      });
      if (exists) return;
      var template = null;
      for (var i = 0; i < products.length; i++) {
        if (products[i] && String(products[i].id) === templateId) {
          template = products[i];
          break;
        }
      }
      if (!template) return;
      var clone = JSON.parse(JSON.stringify(template));
      clone.id = id;
      clone.name = name;
      /* v328: each flavour its own original can, not the
         sibling's (single map in catalog-loader). */
      if (window.__synergyImageFix &&
          window.__synergyImageFix[id]) {
        clone.image = window.__synergyImageFix[id];
      }
      clone._srcFlavor = flavor;
      clone.sortOrder = def[3];
      clone.isHidden = false;
      clone.orderedQty = 0;
      clone.selectedFlavor = null;
      clone.flavorQuantities = {};
      products.push(clone);
    });
  }

  function withVisibleOnly(fn, thisArg, args) {
    try {
      if (typeof currentProducts !== 'undefined' &&
          Array.isArray(currentProducts)) {
        fixProductNames(currentProducts);
        if (window.__synergyNormalizeVisibility) {
          window.__synergyNormalizeVisibility(currentProducts);
        }
        ensureAhabFlavors(currentProducts);
      }
    } catch (_) {}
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
  /* 18:20: with roots, only those added nodes (and the card each
     sits in) are checked; no roots = one full pass (open/enforce).
     Removals never re-trigger: observer ignores removed-only
     mutations, so deleting a hidden card costs no second scan.
     50ms coalesce kept (not 400): a hidden card must not flash. */
  function purgeHiddenCards(roots) {
    if (repViewing() || !document.body) return;
    var badgeSel = '.hidden-status-pill, .badge-hidden, .is-hidden-card';
    var cards = [];
    var seen = ('Set' in window) ? new Set() : null;
    function addCard(card) {
      if (!card) return;
      if (seen) { if (seen.has(card)) return; seen.add(card); }
      cards.push(card);
    }
    function checkBadge(badge) {
      var card = badge.closest
        ? badge.closest('.product-card') : null;
      if (card) addCard(card);
      else if (badge.parentNode) badge.parentNode.removeChild(badge);
    }
    if (roots && roots.length) {
      roots.forEach(function (root) {
        if (!root || root.nodeType !== 1) return;
        if (root.matches && root.matches(badgeSel)) checkBadge(root);
        if (root.querySelectorAll) {
          root.querySelectorAll(badgeSel).forEach(checkBadge);
          root.querySelectorAll('.product-card').forEach(addCard);
        }
        if (root.matches && root.matches('.product-card')) addCard(root);
        if (root.closest) addCard(root.closest('.product-card'));
      });
    } else {
      document.querySelectorAll(badgeSel).forEach(checkBadge);
      document.querySelectorAll('.product-card').forEach(addCard);
    }
    cards.forEach(function (card) {
      if (!card.parentNode) return;
      var badged = card.querySelector && card.querySelector(badgeSel);
      if (badged ||
          (card.textContent &&
           card.textContent.indexOf('🙈 مخفية') !== -1)) {
        card.parentNode.removeChild(card);
      }
    });
  }

  var purgeQueued = false;
  var purgePendingRoots = [];
  var purgePendingFull = false;
  function queuePurge(roots) {
    if (roots && roots.length) {
      roots.forEach(function (r) { purgePendingRoots.push(r); });
    } else {
      purgePendingFull = true;
    }
    if (purgeQueued) return;
    purgeQueued = true;
    window.setTimeout(function () {
      purgeQueued = false;
      var full = purgePendingFull;
      var pending = purgePendingRoots;
      purgePendingFull = false;
      purgePendingRoots = [];
      purgeHiddenCards(full ? null : pending);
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
    if (window.MutationObserver) {
      var attachHiddenObserver = function () {
        var grid = document.getElementById('productsGrid');
        if (!grid) return false;
        new MutationObserver(function (mutations) {
          var added = [];
          mutations.forEach(function (m) {
            Array.prototype.forEach.call(m.addedNodes || [],
              function (n) {
                if (n.nodeType === 1) added.push(n);
                else if (n.nodeType === 3 && n.parentElement) {
                  added.push(n.parentElement);
                }
              });
          });
          if (added.length) queuePurge(added);
        }).observe(grid, { childList: true, subtree: true });
        queuePurge();
        return true;
      };
      if (!attachHiddenObserver()) {
        /* Grid not in DOM yet: watch body childList only (no
           subtree) until it appears, then narrow to the grid. */
        var waitGrid = function () {
          if (!document.body) return;
          var waiter = new MutationObserver(function () {
            if (attachHiddenObserver()) waiter.disconnect();
          });
          waiter.observe(document.body, { childList: true });
        };
        if (document.body) waitGrid();
        else document.addEventListener('DOMContentLoaded', waitGrid);
      }
    }
  } catch (_) {}

  // Exposed for local logic tests; harmless in production.
  window.__synergyCustomerVisibility = {
    visibleOnly: visibleOnly,
    repViewing: repViewing,
    hasValidRepSession: hasValidRepSession
  };
})();
/* === customer visibility guard end === */

/* === no plus-one-box button guard start === */
// رنا's UI note: remove the «+1 علبة» button from item cards and the
// item-details lightbox; keep only the quantity counter (+/−), with
// the stepper buttons fixed/stable so they do not move when tapped.
// The current catalog template already renders only the stepper, but
// older published snapshots created a card min/box button
// (id="card-min-btn-*", label like "+12 (العلبة)"). This guard removes
// any such button wherever it appears (cards + lightbox) and pins the
// stepper buttons to a fixed size so tapping never shifts layout.
// It never touches the +/− counter itself or price columns.
(function () {
  'use strict';
  if (window.__synergyNoPlusOneBoxGuard) return;
  window.__synergyNoPlusOneBoxGuard = true;

  var BOX_BUTTON_TEXT = /^\+\s*\d+\s*\(\s*(العلبة|الطرد|الرزمة|الكيس)\s*\)$/;
  var PLUS_ONE_BOX_TEXT = /^\+\s*1\s*(علبة|طرد|رزمة|كيس)$/;

  function isPlusOneBoxButton(el) {
    if (!el || el.tagName !== 'BUTTON') return false;
    if (el.classList && el.classList.contains('btn-stepper')) return false;
    var id = el.id || '';
    if (id.indexOf('card-min-btn-') === 0) return true;
    var onclick = el.getAttribute ? (el.getAttribute('onclick') || '') : '';
    if (onclick.indexOf('addBoxesQty(') !== -1) return true;
    var text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    return BOX_BUTTON_TEXT.test(text) || PLUS_ONE_BOX_TEXT.test(text);
  }

  function purgePlusOneBoxButtons(root) {
    var scope = root && root.querySelectorAll ? root : document;
    if (scope !== document && isPlusOneBoxButton(scope) &&
        scope.parentNode) {
      scope.parentNode.removeChild(scope);
      return;
    }
    var buttons = scope.querySelectorAll('button');
    buttons.forEach(function (btn) {
      if (isPlusOneBoxButton(btn) && btn.parentNode) {
        btn.parentNode.removeChild(btn);
      }
    });
  }

  function installStableStepperCss() {
    if (document.getElementById('synergy-stable-stepper-css')) return;
    var style = document.createElement('style');
    style.id = 'synergy-stable-stepper-css';
    style.textContent =
      /* v236: no size pin here. This 44px min-size was a second
         owner fighting the card geometry above and squeezed the
         quantity number out on narrow phones. Sizes live in the
         template + the ux layer's card stepper rules only. */
      '.stepper-bar{display:flex;align-items:center;gap:4px}' +
      '.btn-stepper{flex:0 0 auto;touch-action:manipulation}' +
      '.stepper-input-wrap{flex:1 1 auto;min-width:0}';
    (document.head || document.documentElement).appendChild(style);
  }

  function run() {
    try { installStableStepperCss(); } catch (_) {}
    try { purgePlusOneBoxButtons(document); } catch (_) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run);
  } else {
    run();
  }

  /* 18:30: body scope stays (lightbox lives outside the grid) but
     only added elements are checked, never all ~500 buttons.
     Removal-only mutations are ignored, so deleting the button
     cannot retrigger a scan. 50ms coalesce kept (not 400): the
     cancelled button must not flash on a new card/lightbox. */
  try {
    if (window.MutationObserver && document.body) {
      var queued = false;
      var pendingRoots = [];
      new MutationObserver(function (mutations) {
        mutations.forEach(function (m) {
          Array.prototype.forEach.call(m.addedNodes || [],
            function (n) {
              if (n.nodeType === 1) pendingRoots.push(n);
              else if (n.nodeType === 3 && n.parentElement) {
                pendingRoots.push(n.parentElement);
              }
            });
        });
        if (!pendingRoots.length || queued) return;
        queued = true;
        window.setTimeout(function () {
          queued = false;
          var roots = pendingRoots;
          pendingRoots = [];
          var seen = ('Set' in window) ? new Set() : null;
          roots.forEach(function (root) {
            if (seen) {
              if (seen.has(root)) return;
              seen.add(root);
            }
            purgePlusOneBoxButtons(root);
          });
        }, 50);
      }).observe(document.body, { childList: true, subtree: true });
    }
  } catch (_) {}

  // Exposed for local logic tests; harmless in production.
  window.__synergyNoPlusOneBox = {
    isPlusOneBoxButton: isPlusOneBoxButton,
    purgePlusOneBoxButtons: purgePlusOneBoxButtons
  };
})();
/* === no plus-one-box button guard end === */

/* === orders + distribution areas (owner approved 2026-12-15) ===
   «انا باخد طلبيات» + WhatsApp order button. Owner's own
   day classification (2026-12-15). Footer card after the
   product grid. v326: owner number removed from every
   visible text (2026-12-22 «الغيلي رقمي من الموقع»); it
   stays only inside the wa.me order destination. Static,
   non-floating (owner disliked floating badges), idempotent.
   Remove this block to revert. */
(function () {
  'use strict';
  var WA_LINK = 'https://wa.me/963937281077?text=' +
    encodeURIComponent('يسعد أوقاتكم، بدي أطلب من كتالوج سينرجي');
  var DAYS = [
    ['الثلاثاء', 'التل، منين، صيدنايا، معرة، حلبون، دريج'],
    ['الخميس', 'النبك، دير عطية، قارة، يبرود'],
    ['السبت', 'قطيفة وما حولها'],
    ['الأحد', 'دوما، حرستا']
  ];

  function installCss() {
    if (document.getElementById('synergy-contact-css')) return;
    var style = document.createElement('style');
    style.id = 'synergy-contact-css';
    style.textContent =
      '#synergyContact{box-sizing:border-box;max-width:640px;' +
      'margin:22px auto 120px;padding:20px 18px;text-align:center;' +
      'border-radius:18px;direction:rtl;font:inherit;' +
      'background:rgba(34,197,94,0.08);' +
      'border:1px solid rgba(34,197,94,0.35)}' +
      '#synergyContact h2{margin:0 0 14px;font-size:1.05rem;' +
      'font-weight:900;text-align:center}' +
      '#synergyContact .sc-wa{display:flex;align-items:center;' +
      'justify-content:center;gap:8px;max-width:420px;margin:0 auto;' +
      'min-height:44px;padding:10px 14px;' +
      'border-radius:12px;background:#22c55e;color:#fff;' +
      'font-weight:900;font-size:1rem;text-decoration:none}' +
      '#synergyContact .sc-wa:active{background:#16a34a}' +
      '#synergyContact .sc-areas{margin:16px 0 0;font-size:0.92rem;' +
      'line-height:1.9;text-align:center}' +
      '#synergyContact .sc-day{display:grid;' +
      'grid-template-columns:72px 1fr;gap:8px;max-width:460px;' +
      'margin:0 auto;text-align:right}' +
      '#synergyContact .sc-day b{color:#16a34a}' +
      '#synergyContact .sc-areas b.sc-head{display:block;' +
      'margin-bottom:4px}';
    (document.head || document.documentElement).appendChild(style);
  }

  function build() {
    var section = document.createElement('section');
    section.id = 'synergyContact';
    section.setAttribute('aria-label', 'للطلبات ومناطق التوزيع');
    var h = document.createElement('h2');
    h.textContent = '🛒 للطلبات — مناخد طلبيات واتساب';
    section.appendChild(h);
    var a = document.createElement('a');
    a.className = 'sc-wa';
    a.href = WA_LINK;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = '💬 اطلب واتساب';
    section.appendChild(a);
    var areas = document.createElement('p');
    areas.className = 'sc-areas';
    var b = document.createElement('b');
    b.className = 'sc-head';
    b.textContent = 'مناطق وأيام التوزيع:';
    areas.appendChild(b);
    DAYS.forEach(function (d) {
      var line = document.createElement('span');
      line.className = 'sc-day';
      var day = document.createElement('b');
      day.textContent = d[0] + ': ';
      line.appendChild(day);
      line.appendChild(document.createTextNode(d[1]));
      areas.appendChild(line);
    });
    section.appendChild(areas);
    return section;
  }

  function inject() {
    if (!document.body) return false;
    installCss();
    // Footer placement: directly after the product grid. The grid
    // element itself is stable (re-renders only replace its inner
    // cards), so the card stays at the bottom through search
    // filtering and re-renders, never duplicated.
    var grid = document.getElementById('productsGrid');
    var existing = document.getElementById('synergyContact');
    if (existing) {
      if (grid && grid.parentNode &&
          existing.previousElementSibling !== grid) {
        grid.parentNode.insertBefore(existing, grid.nextSibling);
      }
      return true;
    }
    var section = build();
    if (grid && grid.parentNode) {
      grid.parentNode.insertBefore(section, grid.nextSibling);
      return true;
    }
    document.body.appendChild(section);
    return true;
  }

  function run() {
    inject();
    var tries = 0;
    var timer = window.setInterval(function () {
      tries += 1;
      if (inject() || tries >= 20) window.clearInterval(timer);
    }, 500);
    try {
      if (window.MutationObserver && document.body) {
        var _co=new MutationObserver(function () { inject(); var e=document.getElementById('synergyContact'),g=document.getElementById('productsGrid'); if(e&&g&&e.previousElementSibling===g)_co.disconnect(); });
        _co.observe(document.body, { childList: true, subtree: true });
      }
    } catch (_) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run);
  } else {
    run();
  }
  window.__synergyContact = { inject: inject, waLink: WA_LINK };
})();
/* === orders + distribution areas end === */

/* redeploy: Pages deploy step failed for 072cd8f, retrigger */

/* redeploy: retrigger Pages for name spelling a5c7497 */

/* ================= customer polish batch (2026-12-15) =================
   عيسى: «حسن موقع». Audited first: meta/OG, share button, lazy
   images, back-to-top,
   focus-visible and reduced-motion already exist — not duplicated.
   This batch adds only what was missing, pure UI, no data/prices/
   names/orders touched, nothing floating over products:
   1) bigger tap targets (cart actions 36px -> 44px, company tabs,
      sort select);
   2) company-tabs edge fade so customers see the row scrolls;
   3) share + back-to-top buttons inside the footer contact card.
   Reversible: remove this block. */
/* === customer polish batch start === */
(function customerPolishBatch() {
  try {
    if (window.__synergyPolishBatch) return;
    window.__synergyPolishBatch = true;

    var style = document.createElement('style');
    style.id = 'synergyPolishStyles';
    style.textContent =
      '#mainCartFloatingBar .cart-actions-group button{min-height:44px !important}' +
      '.company-tab{min-height:42px}' +
      '.sort-select{min-height:44px}' +
      '#synergyContact .sc-actions{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:16px}' +
      '#synergyContact .sc-actions button{min-height:44px;padding:8px 18px;border-radius:999px;border:1.5px solid rgba(34,197,94,0.55);background:transparent;color:inherit;font:inherit;font-weight:800;cursor:pointer;touch-action:manipulation}';
    (document.head || document.documentElement).appendChild(style);

    /* 3) Footer share + back-to-top (inside contact card). */
    function ensureFooterActions() {
      try {
        var card = document.getElementById('synergyContact');
        if (!card) return false;
        if (card.querySelector('.sc-actions')) return true;
        var row = document.createElement('div');
        row.className = 'sc-actions';
        /* v403: footer share surface is created ONLY by the
           share guard, only in rep mode (single owner). */
        var top = document.createElement('button');
        top.type = 'button';
        top.textContent = '⬆️ ارجع لفوق';
        top.setAttribute('aria-label', 'ارجع لأعلى الصفحة');
        top.addEventListener('click', function () {
          var reduce = window.matchMedia &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
        });
        row.appendChild(top);
        card.appendChild(row);
        try { if (window.__synergyShareGuard386) window.__synergyShareGuard386.sync(); } catch (_) {}
        return true;
      } catch (_) { return false; }
    }

    function tick() { ensureFooterActions(); }
    /* 18:00: no whole-page observer. Footer
       actions watch the grid's parent childList only and stop
       for good once placed; 
       The bounded startup interval also stops as soon as the
       footer is placed and the tabs row exists. */
    var polishAttached = false;
    function attachPolishObservers() {
      if (polishAttached || !window.MutationObserver) return;
      var grid = document.getElementById('productsGrid');
      if (!grid) return;
      polishAttached = true;
      if (!ensureFooterActions() && grid.parentNode) {
        var footerObs = new MutationObserver(function () {
          if (ensureFooterActions()) footerObs.disconnect();
        });
        footerObs.observe(grid.parentNode, { childList: true });
      }
    }
    var tries = 0;
    var timer = window.setInterval(function () {
      attachPolishObservers();
      var footerDone = ensureFooterActions();
      var tabsReady = !!document.querySelector(
        '.company-tabs-container');
      if ((footerDone && tabsReady) || ++tries > 40) {
        window.clearInterval(timer);
      }
    }, 500);
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        tick();
        attachPolishObservers();
      });
    } else { tick(); attachPolishObservers(); }
  } catch (_) { /* never break the storefront */ }
})();
/* === customer polish batch end === */

/* redeploy: retrigger Pages for customer polish f59e13a */

/* ================= next distribution day (2026-12-15) =================
   عيسى: «خليك عم تفكر». The footer already lists distribution
   days; customers still had to work out which one is next. Add one
   clear line inside the existing footer card — today's route, or
   the nearest upcoming route — using Syria time, and highlight
   that day's row. Static/in-flow, nothing floating, no product,
   price, name or order data touched. Reversible: remove block. */
/* === next distribution day start === */
(function nextDistributionDay() {
  try {
    if (window.__synergyNextDistribution) return;
    window.__synergyNextDistribution = true;

    var SCHEDULE = [
      { day: 0, name: 'الأحد', areas: 'دوما، حرستا' },
      { day: 2, name: 'الثلاثاء', areas: 'التل، منين، صيدنايا، معرة، حلبون، دريج' },
      { day: 4, name: 'الخميس', areas: 'النبك، دير عطية، قارة، يبرود' },
      { day: 6, name: 'السبت', areas: 'قطيفة وما حولها' }
    ];

    function installCss() {
      if (document.getElementById('synergy-next-distribution-css')) return;
      var style = document.createElement('style');
      style.id = 'synergy-next-distribution-css';
      style.textContent =
        '#synergyContact .sc-next{box-sizing:border-box;max-width:460px;' +
        'margin:14px auto 0;padding:10px 12px;border-radius:12px;' +
        'background:rgba(34,197,94,0.14);' +
        'border:1px solid rgba(34,197,94,0.4);font-size:0.95rem;' +
        'font-weight:900;line-height:1.7;text-align:center}' +
        '#synergyContact .sc-day.sc-next-day{box-sizing:border-box;' +
        'padding:2px 8px;border-radius:10px;' +
        'background:rgba(34,197,94,0.14);font-weight:900}';
      (document.head || document.documentElement).appendChild(style);
    }

    function syriaDayIndex() {
      try {
        var weekday = new Intl.DateTimeFormat('en-US', {
          timeZone: 'Asia/Damascus', weekday: 'short'
        }).format(new Date());
        var map = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
        if (Object.prototype.hasOwnProperty.call(map, weekday)) {
          return map[weekday];
        }
      } catch (_) {}
      return new Date().getDay();
    }

    function nearestRoute() {
      var today = syriaDayIndex();
      var best = null;
      SCHEDULE.forEach(function (route) {
        var offset = (route.day - today + 7) % 7;
        if (!best || offset < best.offset) {
          best = { route: route, offset: offset };
        }
      });
      return best;
    }

    function statusText(next) {
      if (next.offset === 0) {
        return '📍 توزيع اليوم (' + next.route.name + '): ' +
          next.route.areas;
      }
      if (next.offset === 1) {
        return '📍 أقرب توزيع بكرا (' + next.route.name + '): ' +
          next.route.areas;
      }
      return '📍 أقرب توزيع يوم ' + next.route.name + ': ' +
        next.route.areas;
    }

    function tick() {
      try {
        var card = document.getElementById('synergyContact');
        if (!card) return;
        installCss();
        var next = nearestRoute();
        var text = statusText(next);
        var status = card.querySelector('.sc-next');
        if (!status) {
          status = document.createElement('p');
          status.className = 'sc-next';
          status.setAttribute('role', 'status');
          var areas = card.querySelector('.sc-areas');
          if (areas) card.insertBefore(status, areas);
          else card.appendChild(status);
        }
        if (status.textContent !== text) status.textContent = text;

        Array.prototype.forEach.call(
          card.querySelectorAll('.sc-day'),
          function (row) {
            var label = row.querySelector('b');
            var isNext = !!label &&
              label.textContent.indexOf(next.route.name) === 0;
            if (isNext && !row.classList.contains('sc-next-day')) {
              row.classList.add('sc-next-day');
              row.setAttribute('aria-current', 'date');
            } else if (!isNext && row.classList.contains('sc-next-day')) {
              row.classList.remove('sc-next-day');
              row.removeAttribute('aria-current');
            }
          }
        );
      } catch (_) { /* never break the storefront */ }
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', tick);
    } else {
      tick();
    }
    try{var _obs=new MutationObserver(function(){tick();if(document.querySelector('.sc-next'))_obs.disconnect();});if(document.body)_obs.observe(document.body,{childList:true,subtree:true});}catch(_){}
    (function(){var now=new Date();var mid=new Date(now);mid.setHours(24,0,5,0);setTimeout(tick,mid-now);})();
    window.__synergyNextDistributionTick = tick;
  } catch (_) { /* never break the storefront */ }
})();
/* === next distribution day end === */

/* === visit counter start (2026-12-15, عيسى: «بين اذا حدا زار الموقع») ===
   Privacy-friendly counting via Abacus (free, no account, no cookies).
   Counts each browser once per day (Asia/Damascus), stores nothing about
   the visitor on our side, and skips devices with an admin/rep session so
   عيسى's own visits don't inflate the number. Shows a discreet
   «زوار اليوم» line ONLY on devices with an admin/rep session
   (عيسى: «بس الي يبين عدد زوار») — never on the customer page.
   Muse can read the same numbers any time from the Abacus get endpoints. */
(function () {
  try {
    var NS = 'synergy-visits-6ab29dcfafbe4881';
    var API = 'https://abacus.jasoncameron.dev';

    function damascusDay() {
      try {
        return new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Damascus',
          year: 'numeric', month: '2-digit', day: '2-digit'
        }).format(new Date());
      } catch (_) {
        return new Date().toISOString().slice(0, 10);
      }
    }

    var day = damascusDay();
    var dailyKey = 'visits-' + day;
    var countedFlag = 'synergy_visit_counted_' + day;
    var todayCount = null;

    function isAdminDevice() {
      try {
        return !!(localStorage.getItem('synergy_admin_session') ||
          localStorage.getItem('synergy_supabase_admin_session_v1'));
      } catch (_) { return false; }
    }

    function render() {
      try {
        if (todayCount == null) return;
        if (!isAdminDevice()) return; /* count is private to عيسى */
        var card = document.getElementById('synergyContact');
        if (!card) return;
        var line = card.querySelector('.sc-visits');
        if (!line) {
          line = document.createElement('p');
          line.className = 'sc-visits';
          line.style.cssText = 'margin:10px 0 0;font-size:13px;opacity:.75;text-align:center';
          card.appendChild(line);
        }
        var text = '👀 زوار اليوم: ' + todayCount;
        if (line.textContent !== text) line.textContent = text;
      } catch (_) { /* never break the storefront */ }
    }

    function fetchCount(path) {
      return fetch(API + path, { cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          return j && typeof j.value === 'number' ? j.value : null;
        })
        .catch(function () { return null; });
    }

    function start() {
      var already = false;
      try { already = !!localStorage.getItem(countedFlag); } catch (_) {}
      if (!already && !isAdminDevice()) {
        fetchCount('/hit/' + NS + '/' + dailyKey).then(function (v) {
          if (v != null) {
            todayCount = v;
            try { localStorage.setItem(countedFlag, '1'); } catch (_) {}
            render();
          }
        });
        fetchCount('/hit/' + NS + '/total-visits');
      } else {
        fetchCount('/get/' + NS + '/' + dailyKey).then(function (v) {
          if (v != null) { todayCount = v; render(); }
        });
      }
      try{if(isAdminDevice()){var _vo=new MutationObserver(function(){render();if(document.querySelector('.sc-visits'))_vo.disconnect();});if(document.body)_vo.observe(document.body,{childList:true,subtree:true});}}catch(_){}
    }

    var _idle=function(){if(window.requestIdleCallback)requestIdleCallback(start,{timeout:4000});else setTimeout(start,1500);};
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',_idle); else _idle();
  } catch (_) { /* never break the storefront */ }
})();
/* === visit counter end === */

/* redeploy retrigger 2026-12-15 visit counter */

/* === structured WhatsApp order: name only, no area ===
   Customer cart already collects items/quantities/total and a name
   field; this remembers the name on the device, requires it in
   customer mode before sending, and keeps the composed WhatsApp
   message USD-only (owner 2026-12-17: cart/invoice in dollars,
   catalog cards stay SYP). Owner 2026-12-17:
   area selection cancelled entirely («مابدي ياه»): no picker
   in customer OR rep mode, sending never asks for an area, and
   no «المنطقة | يوم التوزيع» line goes into any order message
   or HD invoice. Prices/names
   untouched; hidden items already excluded by
   sendOrderDirectlyToWhatsApp in customer mode. Reversible:
   delete this block. */
(function () {
  try {
    /* v197: dead region-picker data deleted at root; old key purged once. */
    try { localStorage.removeItem('synergy_order_area_v1'); } catch (_) {}
    var NAME_KEY = 'synergy_order_name_v1';

    function customerMode() {
      try { return typeof isCustomerMode === 'undefined' || !!isCustomerMode; }
      catch (_) { return true; }
    }
    function store(k, v) { try { localStorage.setItem(k, v); } catch (_) {} }
    function recall(k) { try { return localStorage.getItem(k) || ''; } catch (_) { return ''; } }
    /* v192 single source for shop name: synergy_current_order_meta_v1
       (written by saveCurrentOrderMeta on every change/clear).
       Legacy synergy_order_name_v1 is read once, migrated, deleted. */
    var META_KEY = 'synergy_current_order_meta_v1';
    function recallName() {
      try {
        var meta = JSON.parse(localStorage.getItem(META_KEY) || 'null');
        if (meta && typeof meta.name === 'string') {
          try { localStorage.removeItem(NAME_KEY); } catch (_) {}
          return meta.name;
        }
      } catch (_) {}
      var legacy = recall(NAME_KEY);
      if (legacy) storeName(legacy);
      return legacy;
    }
    function storeName(v) {
      try {
        var meta = {};
        try { meta = JSON.parse(localStorage.getItem(META_KEY) || '{}') || {}; } catch (_) {}
        meta.name = v || '';
        if (!('editingId' in meta)) meta.editingId = null;
        localStorage.setItem(META_KEY, JSON.stringify(meta));
        localStorage.removeItem(NAME_KEY);
      } catch (_) {}
    }

    function removeStaleArea() {
      /* Owner 2026-12-17 «مابدي ياه»: the area picker is gone
         entirely — never injected, and any leftover node from a
         previous version is removed, in every mode.
         v244 owner 2026-12-21: no name field inside the cart
         either («ينزل يسال عن اسمو بنافذة لحال متل زر الحفظ»);
         the separate name modal on the send tap is the only
         name gate, so nothing here reads a drawer field. */
      var stale = document.getElementById('synergyOrderArea');
      if (stale) {
        var wrap = stale.closest ? stale.closest('.synergy-order-area-wrap') : null;
        (wrap || stale).remove();
      }
    }

    function rewriteUrl(url) {
      try {
        var u = new URL(url);
        if (!/wa\.me$/.test(u.hostname)) return url;
        var text = u.searchParams.get('text') || '';
        var lines = text.split('\n');
        /* Owner 2026-12-17 «مابدي ياه»: every order (customer
           and rep) carries name, items and total only — strip
           any area/day line even if another path or a previously
           saved area put one there, and never add one. */
        lines = lines.filter(function (l) {
          return l.indexOf('المنطقة:') === -1 &&
            l.indexOf('يوم التوزيع:') === -1;
        });
        /* Owner 2026-12-17: cart + invoice prices in USD only
           («السلة والفاتورة الاسعار دولار»); catalog cards stay
           SYP. Strip any SYP amount from the order message —
           total parenthesis and any per-item SYP price — and
           never add one (the v41 always-add is cancelled). */
        lines = lines.map(function (l) {
          return l
            .replace(/\s*\(\s*[\d,٬]+\s*(?:ل\.س|ليرة(?:\s*سورية)?)\s*\)/g, '')
            .replace(/\s*[|·/]\s*[\d,٬]+\s*(?:ل\.س|ليرة(?:\s*سورية)?)/g, '')
            .replace(/[\d,٬]+\s*(?:ل\.س|ليرة(?:\s*سورية)?)/g, '')
            .replace(/\s{2,}/g, ' ').trim();
        }).filter(function (l) { return l !== ''; });
        u.searchParams.set('text', lines.join('\n'));
        return u.toString();
      } catch (_) { return url; }
    }

    function wrapSend() {
      if (typeof window.sendOrderDirectlyToWhatsApp !== 'function' ||
          window.sendOrderDirectlyToWhatsApp.__synergyAreaWrapped) return;
      var orig = window.sendOrderDirectlyToWhatsApp;
      var wrapped = function () {
        removeStaleArea();
        var realOpen = window.open;
        window.open = function (url) {
          var args = Array.prototype.slice.call(arguments);
          args[0] = rewriteUrl(String(url || ''));
          return realOpen.apply(window, args);
        };
        try { return orig.apply(this, arguments); }
        finally { window.open = realOpen; }
      };
      wrapped.__synergyAreaWrapped = true;
      window.sendOrderDirectlyToWhatsApp = wrapped;
    }

    function start() {
      removeStaleArea(); wrapSend();
      var tries = 0;
      var t = setInterval(function () {
        removeStaleArea(); wrapSend();
        if (++tries > 20) clearInterval(t);
      }, 1000);
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', start);
    } else { start(); }
    window.__synergyOrderArea = { rewriteUrl: rewriteUrl };
  } catch (_) { /* never break ordering */ }
})();
/* === structured WhatsApp order end === */

/* redeploy retrigger 2026-12-16 structured order */

/* === invoice preview sync (2026-12-16; search part deleted
   v248 at owner request «مربع البحث مالو استخدام» عند الكل) ===
   «معاينة الفاتورة» showed the item and total but no
   area/distribution-day line, and its customer-name field
   was empty despite the cart name being filled. The preview
   now mirrors the cart name (same value as the WhatsApp
   message), exactly once, updating in place on reopen/reload.
   Reversible: delete this block. */
(function () {
  'use strict';
  try {
    if (window.__synergyInvoicePreviewFix) return;
    window.__synergyInvoicePreviewFix = true;

    /* ---------- invoice preview mirrors cart ---------- */
    function cartName() {
      try {
        if (typeof currentOrderName !== 'undefined' &&
            String(currentOrderName || '').trim()) {
          return String(currentOrderName).trim();
        }
      } catch (_) {}
      try {
        var meta = JSON.parse(localStorage.getItem('synergy_current_order_meta_v1') || 'null');
        return (meta && typeof meta.name === 'string') ? meta.name.trim() : '';
      } catch (_) { return ''; }
    }
    function viewingHistoryInvoice() {
      try {
        return typeof activeInvoiceOrderRecord !== 'undefined' &&
          !!activeInvoiceOrderRecord &&
          !!activeInvoiceOrderRecord._fromHistory;
      } catch (_) { return false; }
    }

    var lastSyncedName = '';
    function syncInvoicePreview() {
      try {
        var invName = document.getElementById('invCustomerNameInput');
        if (!invName || viewingHistoryInvoice()) return;
        // Name: fill when empty, or follow cart edits while the
        // field still holds the value we last synced. A name the
        // user typed into the preview itself is never overridden.
        var name = cartName();
        if (name && (!invName.value.trim() ||
            invName.value.trim() === lastSyncedName)) {
          if (invName.value !== name) {
            invName.value = name;
            try {
              invName.dispatchEvent(
                new Event('input', { bubbles: true }));
              invName.dispatchEvent(
                new Event('change', { bubbles: true }));
            } catch (_) {}
          }
          lastSyncedName = name;
        }
        // v197: region picker deleted at root — remove any stale
        // area/day line left by an old version, never rebuild it.
        document.querySelectorAll('#synergyInvoiceAreaLine').forEach(function (el) { el.remove(); });
      } catch (_) { /* never break ordering */ }
    }

    var syncTimer = null;
    function scheduleSync() {
      if (syncTimer) clearTimeout(syncTimer);
      syncTimer = setTimeout(syncInvoicePreview, 80);
    }

    function start() {
      syncInvoicePreview();
      document.addEventListener('click', function (event) {
        try {
          var btn = event.target && event.target.closest
            ? event.target.closest('button,a') : null;
          if (btn && btn.textContent &&
              btn.textContent.indexOf('معاينة') !== -1) {
            setTimeout(syncInvoicePreview, 50);
            setTimeout(syncInvoicePreview, 300);
            setTimeout(syncInvoicePreview, 800);
          }
        } catch (_) {}
      }, true);
      document.addEventListener('input', function (event) {
        if (event.target &&
            event.target.id === 'synergyCustomerNameInput') {
          scheduleSync();
        }
      });
    }

    window.__synergyInvoicePreviewSync = { sync: syncInvoicePreview };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        try { start(); } catch (_) {}
      });
    } else {
      try { start(); } catch (_) {}
    }
  } catch (_) { /* never break the storefront */ }
})();
/* === invoice preview sync end === */

/* combo offer stopped by owner 2026-12-22 («وقف عرض كامبو»): badge block removed at root, price/name unchanged. */

/* === instant catalog sync (owner 2026-12-16) ===
   «خلي المزامنة فورية بس اخفي شغلة»: when the owner hides (or
   unhides/edits) an item in admin and publishes, customer views
   must update immediately instead of showing the stale
   localStorage cache until the next visit.

   How: poll the tiny catalog_state.updated_at stamp every 15s
   while the page is visible (plus instantly on focus /
   visibilitychange / online). Only when the stamp changes do we
   fetch the full payload (no-store) and swap it in mid-session,
   preserving the customer's cart quantities; items that became
   hidden are zeroed out of the cart. On open we also apply the
   loader's fresh copy if it differs from what rendered from
   cache. Rep mode syncs too; only an open edit modal blocks the swap.
   No name/price changes of our own, no reload loops.
   Reversible: delete this block. */
(function () {
  'use strict';
  try {
    if (window.__synergyInstantSync) return;
    window.__synergyInstantSync = true;

    var SB_URL = 'https://bxnthcgjqmfsbclgnohc.supabase.co';
    var SB_KEY = 'sb_publishable_Uz4sLkMCZQACedWAHDoTmg_rSTxwt1e';
    var CACHE_KEY = 'synergy_cloud_catalog_cache_v1';
    var POLL_MS = 15000;
    var lastStamp = null;
    var checking = false;
    var lastSignature = '';

    function headers() {
      return { apikey: SB_KEY,
        Authorization: 'Bearer ' + (window.__synergyCatalogAuth
          ? window.__synergyCatalogAuth() : SB_KEY),
        'Content-Type': 'application/json' };
    }
    function rpcBody() {
      return JSON.stringify({
        p_token: window.__synergyShareToken || null });
    }
    function repEditing() {
      /* Owner 2026-12-16 («طبعا صلحها»): rep mode must sync the
         catalog too — blocking all of rep mode left the phone on a
         stale cache (9 hidden vs cloud/tablet 11). Only an actually
         open product-edit modal blocks the swap, so an in-progress
         edit is never overwritten mid-typing. */
      try {
        var modal = document.getElementById('productEditModal');
        if (modal) {
          var style = window.getComputedStyle(modal);
          if (style && style.display !== 'none' &&
              style.visibility !== 'hidden') return true;
        }
      } catch (_) {}
      return false;
    }
    function signature(products) {
      var h = 0;
      /* v184: every catalog field counts (image/company/offer/
         order...), except the customer's own cart fields.
         Long image strings enter as a light fingerprint. */
      var str = products.map(function (p) {
        if (!p) return '';
        var parts = [];
        Object.keys(p).sort().forEach(function (k) {
          if (k === 'orderedQty' || k === 'selectedFlavor' ||
              k === 'flavorQuantities' || k.charAt(0) === '_') return;
          var v = p[k];
          if (typeof v === 'string' && v.length > 200) {
            v = v.length + ':' + v.slice(0, 60) + ':' +
              v.slice(-60);
          } else if (v && typeof v === 'object') {
            try { v = JSON.stringify(v); } catch (_) { v = ''; }
            if (v.length > 400) {
              v = v.length + ':' + v.slice(0, 120) + ':' +
                v.slice(-120);
            }
          }
          parts.push(k + '=' + v);
        });
        return parts.join('|');
      }).join(';');
      for (var i = 0; i < str.length; i++) {
        h = ((h << 5) - h + str.charCodeAt(i)) | 0;
      }
      return products.length + ':' + h;
    }
    var writeCachePending = null, writeCacheScheduled = false;
    function writeCache(products) {
      writeCachePending = products;
      if (writeCacheScheduled) return;
      writeCacheScheduled = true;
      var run = function () {
        writeCacheScheduled = false;
        var pending = writeCachePending;
        writeCachePending = null;
        if (!pending) return;
        writeCacheNow(pending);
      };
      if (window.requestIdleCallback) {
        window.requestIdleCallback(run, { timeout: 3000 });
      } else setTimeout(run, 1000);
    }
    function writeCacheNow(products) {
      try {
        window.localStorage.setItem(CACHE_KEY,
          JSON.stringify({ savedAt: Date.now(), products: products }));
      } catch (_) {
        try {
          var slim = products.map(function (p) {
            if (p && typeof p.image === 'string' &&
                p.image.indexOf('data:') === 0) {
              var copy = {};
              for (var k in p) copy[k] = p[k];
              copy.image = '';
              return copy;
            }
            return p;
          });
          window.localStorage.setItem(CACHE_KEY,
            JSON.stringify({ savedAt: Date.now(), products: slim }));
        } catch (__) {}
      }
    }
    function applyProducts(products) {
      if (!Array.isArray(products) || !products.length) return false;
      if (repEditing()) return false;
      /* v210 root: an unpublished rep edit on this device is the
         single source until it reaches the cloud. Applying the
         cloud copy over it silently reverted owner edits (Bictol
         5 -> 6) whenever auto-publish had not landed yet. */
      try {
        if (window.localStorage.getItem(
            'synergy_rep_publish_pending_v1')) return false;
      } catch (_) {}
      /* Visibility normalization: single source in
         catalog-loader.js (داريلو hidden 2026-12-17, إيتي
         بسكويت سادة بالحليب 200غ shown 2026-12-22, كراكس
         أصابع مملحة hidden 2026-12-23 out of stock), so live
         sync agrees with cloud fetch/cache on every device.
         A later rep publish writes the flags to the cloud. */
      if (window.__synergyNormalizeVisibility) {
        window.__synergyNormalizeVisibility(products);
      } else {
        products.forEach(function (p) {
          if (p && String(p.id) === '1795526297792') p.isHidden = true;
          if (p && String(p.id) === '1796402466335') p.isHidden = false;
          if (p && String(p.id) === '38') p.isHidden = true;
        });
      }
      try {
        if (window.__synergyMigrateBalloonImages) {
          window.__synergyMigrateBalloonImages(products);
        }
      } catch (_) {}
      var sig = signature(products);
      if (sig === lastSignature) return false;
      var old = [];
      try {
        if (typeof currentProducts !== 'undefined' &&
            Array.isArray(currentProducts)) old = currentProducts;
      } catch (_) {}
      if (old.length && signature(old) === sig) {
        lastSignature = sig;
        return false;
      }
      var cartById = {};
      old.forEach(function (p) {
        if (p && (Number(p.orderedQty) > 0 || p.selectedFlavor ||
            (p.flavorQuantities &&
             Object.keys(p.flavorQuantities).length))) {
          cartById[String(p.id)] = p;
        }
      });
      products.forEach(function (p) {
        if (!p) return;
        var prev = cartById[String(p.id)];
        if (p.isHidden) {
          p.orderedQty = 0;
          p.flavorQuantities = {};
          p.selectedFlavor = null;
        } else if (prev) {
          p.orderedQty = prev.orderedQty;
          p.flavorQuantities = prev.flavorQuantities;
          p.selectedFlavor = prev.selectedFlavor;
        }
      });
      try { currentProducts = products; } catch (_) { return false; }
      lastSignature = sig;
      writeCache(products);
      try {
        if (typeof rebuildProductIndex === 'function') {
          rebuildProductIndex();
        }
      } catch (_) {}
      try {
        if (typeof buildCompanyTabs === 'function') buildCompanyTabs();
      } catch (_) {}
      try {
        if (typeof renderCatalog === 'function') renderCatalog();
      } catch (_) {}
      return true;
    }
    function timeoutSignal(ms) {
      try {
        if (!window.AbortController) return undefined;
        var c = new AbortController();
        setTimeout(function () {
          try { c.abort(); } catch (_) {}
        }, ms);
        return c.signal;
      } catch (_) { return undefined; }
    }
    function fetchPayload() {
      return fetch(SB_URL + '/rest/v1/rpc/get_catalog',
        { method: 'POST', headers: headers(), body: rpcBody(),
          cache: 'no-store', signal: timeoutSignal(20000) })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        })
        .then(function (rows) {
          var row = rows && rows[0];
          if (!row) return;
          if (row.updated_at) lastStamp = row.updated_at;
          var products = row.payload && row.payload.products;
          window.__synergyCatalogMinBuild = Number(
            (row.payload && row.payload.minBuild) || 0);
          try { window.__synergyApplyPublishedRate && window.__synergyApplyPublishedRate(row.payload && row.payload.exchangeRate, row.payload && row.payload.rateVersion); } catch (_) {}
          applyProducts(products);
          try {
            if (window.__synergyRepLogin &&
                window.__synergyRepLogin.ensureCatalogLocked) {
              window.__synergyRepLogin.ensureCatalogLocked();
            }
          } catch (_) {}
        });
    }
    function check() {
      if (checking || repEditing()) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (document.hidden) return;
      checking = true;
      fetch(SB_URL + '/rest/v1/rpc/get_catalog_stamp',
        { method: 'POST', headers: headers(), body: rpcBody(),
          cache: 'no-store', signal: timeoutSignal(8000) })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        })
        .then(function (rows) {
          var stamp = (typeof rows === 'string') ? rows
            : (rows && rows[0] && rows[0].updated_at);
          if (!stamp) return null;
          if (lastStamp === null) {
            /* 18:25: the loader already downloaded the full catalog
               fresh on open and start() applies it, so the first
               check only records the stamp — no second download.
               Fetch the payload only if the loader copy is missing
               or the catalog changed after the loader fetched it
               (fresh stamp differs from the stamp just read). */
            lastStamp = stamp;
            var fresh = window.__synergyCloudCatalogFreshPromise;
            if (fresh && typeof fresh.then === 'function') {
              return fresh.then(function (products) {
                var freshStamp =
                  window.__synergyCloudCatalogFreshStamp;
                if (products && products.length &&
                    (!freshStamp || freshStamp === stamp)) {
                  return null;
                }
                return fetchPayload();
              }).catch(function () { return fetchPayload(); });
            }
            return fetchPayload();
          }
          if (stamp !== lastStamp) return fetchPayload();
          return null;
        })
        .catch(function () {})
        .then(function () { checking = false; });
    }
    function start() {
      /* Apply the loader's fresh copy on open if the page rendered
         from a stale cache (the old behaviour stored it for the
         next visit only). */
      try {
        var fresh = window.__synergyCloudCatalogFreshPromise;
        if (fresh && typeof fresh.then === 'function') {
          fresh.then(function (products) {
            if (products) {
              /* Wait a beat so first render/cart restore settles. */
              window.setTimeout(function () {
                applyProducts(products);
              }, 600);
            }
          }).catch(function () {});
        }
      } catch (_) {}
      check();
      window.setInterval(check, POLL_MS);
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden) check();
      });
      window.addEventListener('focus', check);
      window.addEventListener('online', check);
      window.__synergyInstantSyncCheck = check;
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', start);
    } else {
      start();
    }
  } catch (_) { /* never break the storefront */ }
})();
/* === instant catalog sync end === */

(function () { try {
  /* NO auto-reload at all (owner 2026-12-17: «حتى بدون مواد
     ما بدي أحدث»): always blocked, empty cart or not, idle
     or not. Manual rep update button is unaffected. */
  window.__synergyAutoReloadBlocked = function () { return true; };
} catch (_) {} })();
/* === NO force-update (owner 2026-12-17) ===
   «حتى بدون مواد ما بدي أحدث»: no version check, no focus/
   visibility/online/interval check, and no automatic reload
   ever while the page is open — empty cart included. A new
   shell applies on the next manual open, or via the manual
   rep/public update button (performSiteUpdate). Catalog data
   sync without reload is untouched. Build stamp only: */
(function () {
  try {
    /* Keep the loader's current build stamp; never overwrite
       it with a stale hardcoded one (it read v61 on v65). */
    if (!window.__synergyBuild) {
      window.__synergyBuild = 'synergy-sw-v285';
    }
  } catch (_) { /* never break the storefront */ }
})();
/* === no force-update end === */

/* === admin hidden-badge guard (2026-12-16) ===
   عيسى tablet photo: blue+green سمينت both shown with admin
   controls (إخفاء/تعديل/حذف) = rep/admin mode, where hidden
   items legitimately show — but the «🙈 مخفية» pill was too
   small to notice, so it looked like a sync failure. In rep
   mode only: make the badge big and explicit
   («🙈 مخفية عن الزبائن»), dim the card with a dashed outline,
   and add the badge if the page render missed it. Customer
   view untouched (hidden cards are purged there anyway). */
(function () {
  try {
    var FORCE_VISIBLE = {}; // emptied 2026-12-17, owner: nothing force-visible
    function repMode() {
      try {
        return typeof isCustomerMode !== 'undefined' &&
          isCustomerMode === false;
      } catch (_) { return false; }
    }
    function injectStyle() {
      if (document.getElementById('synergy-hidden-badge-style')) return;
      var st = document.createElement('style');
      st.id = 'synergy-hidden-badge-style';
      st.textContent =
        '.hidden-status-pill,.badge-hidden{' +
        'font-size:1rem !important;font-weight:900 !important;' +
        'padding:8px 14px !important;border-radius:999px !important;' +
        'background:#dc2626 !important;color:#fff !important;' +
        'display:inline-flex !important;align-items:center;' +
        'gap:6px;box-shadow:0 2px 8px rgba(220,38,38,.45)}' +
        '.synergy-admin-hidden-card{opacity:.72 !important;' +
        'outline:3px dashed #dc2626 !important;' +
        'outline-offset:-3px}' +
        '.synergy-admin-hidden-badge{' +
        'display:flex;align-items:center;justify-content:center;' +
        'gap:6px;background:#dc2626;color:#fff;font-weight:900;' +
        'font-size:1rem;padding:10px 14px;border-radius:12px;' +
        'margin:8px;min-height:44px;text-align:center}';
      (document.head || document.documentElement).appendChild(st);
    }
    function hiddenTitles() {
      var titles = {};
      try {
        if (typeof currentProducts !== 'undefined' &&
            Array.isArray(currentProducts)) {
          currentProducts.forEach(function (p) {
            if (p && p.isHidden && !FORCE_VISIBLE[String(p.id)] &&
                p.name) titles[String(p.name).trim()] = true;
          });
        }
      } catch (_) {}
      return titles;
    }
    function scan() {
      if (!document.body || !repMode()) return;
      /* Normalize returned-from-hiding items in the live list too:
         a device whose catalog swap was blocked (stale cache) still
         counted بيكتول/داريلو hidden (tablet 11 vs phone 9). */
      try {
        if (typeof currentProducts !== 'undefined' &&
            Array.isArray(currentProducts)) {
          var changed = false;
          currentProducts.forEach(function (p) {
            if (p && p.isHidden && FORCE_VISIBLE[String(p.id)]) {
              p.isHidden = false;
              changed = true;
            }
          });
          if (changed) {
            if (typeof updateHiddenCountsUI === 'function') {
              updateHiddenCountsUI();
            }
            if (typeof renderCatalog === 'function') renderCatalog();
          }
        }
      } catch (_) {}
      if (!repMode()) return;
      injectStyle();
      var titles = hiddenTitles();
      document.querySelectorAll('.product-card').forEach(function (card) {
        var pill = card.querySelector(
          '.hidden-status-pill, .badge-hidden');
        var titleEl = card.querySelector('.card-title');
        var title = titleEl ? titleEl.textContent.trim() : '';
        var isHiddenCard = !!pill || !!titles[title] ||
          card.classList.contains('is-hidden-card');
        if (!isHiddenCard) return;
        card.classList.add('synergy-admin-hidden-card');
        if (pill) {
          if (pill.textContent.indexOf('عن الزبائن') === -1) {
            pill.textContent = '🙈 مخفية عن الزبائن';
          }
        } else if (!card.querySelector('.synergy-admin-hidden-badge')) {
          var badge = document.createElement('div');
          badge.className = 'synergy-admin-hidden-badge';
          badge.textContent = '🙈 مخفية عن الزبائن';
          card.insertBefore(badge, card.firstChild);
        }
      });
    }
    var queued = false;
    function queue() {
      if (queued) return;
      queued = true;
      window.setTimeout(function () { queued = false; scan(); }, 80);
    }
    window.__synergyHiddenBadgeScan = scan;
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', queue);
    } else {
      queue();
    }
    try {
      new MutationObserver(queue).observe(document.documentElement,
        { childList: true, subtree: true });
    } catch (_) {}
  } catch (_) { /* never break the storefront */ }
})();
/* === admin hidden-badge guard end === */
/* === tablet layout + order-log redesign guard start ===
   Owner 2026-12-16: tablet cards huge (zoom look), order log
   ugly, save log numbers in cloud. Cloud: history already syncs
   to Supabase orders (admin-only RLS) — summary below reads the
   synced local list; export is copy/WhatsApp of today's numbers.
   No names/prices touched. */
(function () {
  try {
    var st = document.createElement('style');
    st.id = 'synergyTabletLogStyle';
    st.textContent = [
      '@media (min-width:641px) and (max-width:899px){',
      ' .catalog-grid:not(.xl-feed-view):not(.list-view){display:grid !important;grid-template-columns:repeat(3,minmax(0,1fr)) !important;gap:12px !important}',
      ' .card-hero-image-stage{max-height:none !important}',
      '}',
      '@media (min-width:900px) and (max-width:1400px){',
      ' .catalog-grid:not(.xl-feed-view):not(.list-view){display:grid !important;grid-template-columns:repeat(4,minmax(0,1fr)) !important;gap:14px !important}',
      ' .card-hero-image-stage{max-height:none !important}',
      '}',
      '#orderHistoryModal{direction:rtl}',
      '#orderHistoryModal .modal-content,#orderHistoryModal>div{max-width:min(760px,96vw) !important;border-radius:18px !important}',
      '#orderHistoryModal button{min-height:44px !important;border-radius:12px !important;font-weight:800 !important;padding:8px 14px !important}',
      '#orderHistoryModal input,#orderHistoryModal select{min-height:44px !important;border-radius:12px !important;font-size:1rem !important}',
      '#synergyRepOrdersList>div{border-radius:14px !important}',
      '.synergy-log-summary{background:linear-gradient(135deg,#0f766e,#059669);color:#fff;border-radius:16px;padding:14px;margin:10px 0;direction:rtl;font-family:inherit}',
      '.synergy-log-summary .nums{display:flex;gap:10px;flex-wrap:wrap;margin-top:8px}',
      '.synergy-log-summary .num{background:rgba(255,255,255,.16);border-radius:12px;padding:8px 12px;min-width:104px}',
      '.synergy-log-summary .num b{display:block;font-size:1.25rem;line-height:1.2}',
      '.synergy-log-summary .num span{font-size:.78rem;opacity:.92}',
      '.synergy-log-summary .acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}',
      '.synergy-log-summary .acts button,.synergy-log-summary .acts a{min-height:44px;border:0;border-radius:12px;padding:10px 16px;font:inherit;font-weight:900;cursor:pointer;background:#fff;color:#065f46;text-decoration:none;display:inline-flex;align-items:center}',
      '.synergy-log-summary .cloud{font-size:.8rem;opacity:.95;margin-top:8px}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(st);

    var __dayFmt = null, __dayCache = {};
    function damascusDay(ts) {
      /* v57: one formatter + hour-bucket cache. Old code built
         a new Intl.DateTimeFormat for EVERY order on EVERY
         scan (256+ x every 4s/mutation) — main log jank. */
      var bucket = Math.floor(ts / 3600000);
      if (__dayCache[bucket]) return __dayCache[bucket];
      try {
        if (!__dayFmt) __dayFmt = new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Damascus', year: 'numeric',
          month: '2-digit', day: '2-digit'
        });
        __dayCache = {};
        __dayCache[bucket] = __dayFmt.format(new Date(ts));
        return __dayCache[bucket];
      } catch (_) { return new Date(ts).toDateString(); }
    }
    function orderTs(o) {
      var t = Number(o && o.timestamp);
      if (t > 0) return t;
      var m = String((o && o.id) || '').match(/^ord_(\d{13})/);
      if (m) return Number(m[1]);
      var p = Date.parse((o && o.createdAt) || '');
      return p > 0 ? p : 0;
    }
    function normOrderName339(name) {
      /* v339: live names carry a source prefix («🌐 طلب #321»),
         so strip emoji/symbols and collapse spaces before any
         comparison; letters, digits and # survive. */
      return String(name || '')
        .replace(/[^\p{L}\p{N}#\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
    }
    function isTestOrder338(o) {
      /* v338/v339: the two confirmed name-autocomplete test
         orders (2026-12-24) stay in the log itself, but never
         count in the daily dashboard, its totals or top list.
         v339 matches on the normalised name: the live prefix
         «🌐 » defeated the v338 literal match. */
      return /^طلب\s+#32[13](\s|$)/.test(
        normOrderName339(o && o.name));
    }
    function todayOrders() {
      /* v372: one cleaned source for every dashboard line —
         the v359 cleaned view (id + content-fingerprint dedupe,
         tests/anonymous companions out) filtered to today.
         The local copy below is only a pre-v359 fallback. */
      try {
        if (typeof window.__synergyCleanOrders359 ===
            'function') {
          var today359 = damascusDay(Date.now());
          return window.__synergyCleanOrders359()
            .filter(function (o) {
              return damascusDay(orderTs(o)) === today359;
            });
        }
      } catch (_) {}
      var list = [];
      try {
        if (typeof ordersHistoryList !== 'undefined' &&
            Array.isArray(ordersHistoryList)) list = ordersHistoryList;
      } catch (_) {}
      var today = damascusDay(Date.now());
      var cutoff = Date.now() - 48 * 3600000; /* v57 prefilter */
      /* Dedupe by id (keep the completed copy): a duplicated
         local row must not double-count orders or totals. */
      var byId = {};
      /* v339: an anonymous companion row saved with a test
         (same total, same minute) is that test's duplicate,
         not a sale. Anonymous orders in general still count;
         only a total+minute match with an excluded test drops. */
      var testKeys339 = {};
      list.forEach(function (o) {
        var ts = o && orderTs(o);
        if (!o || !ts || ts < cutoff ||
            damascusDay(ts) !== today) return;
        if (isTestOrder338(o)) {
          testKeys339[(Number(o.totalUSD) || 0).toFixed(2) +
            '|' + Math.floor(ts / 60000)] = true;
        }
      });
      list.forEach(function (o) {
        var ts = o && orderTs(o);
        if (!o || !ts || ts < cutoff ||
            damascusDay(ts) !== today ||
            isTestOrder338(o)) return;
        if (normOrderName339(o.name) === 'زبون بدون اسم' &&
            testKeys339[(Number(o.totalUSD) || 0).toFixed(2) +
              '|' + Math.floor(ts / 60000)]) return;
        var id = String(o.id != null ? o.id : orderTs(o));
        if (!byId[id] || (o.isCompleted && !byId[id].isCompleted)) {
          byId[id] = o;
        }
      });
      /* v338 second pass: the same order saved twice under two
         ids (seen live: «طلب #321» twice in أكبر طلبات اليوم)
         dedupes by name + total + minute, keeping a completed
         copy. Dashboard accounting only; the log is untouched. */
      var byKey = {};
      Object.keys(byId).forEach(function (id) {
        var o = byId[id];
        var key = normOrderName339(o.name) +
          '|' + (Number(o.totalUSD) || 0).toFixed(2) +
          '|' + Math.floor(orderTs(o) / 60000);
        if (!byKey[key] ||
            (o.isCompleted && !byKey[key].isCompleted)) {
          byKey[key] = o;
        }
      });
      return Object.keys(byKey).map(function (k) { return byKey[k]; });
    }
    function totals(orders) {
      var usd = 0, syp = 0;
      orders.forEach(function (o) {
        var u = Number(o.totalUSD) || 0;
        var s = Number(o.totalSYP) || 0;
        if (!s && u) s = u * (Number(o.exchangeRate) || RATE_DEFAULT);
        usd += u; syp += s;
      });
      return { usd: usd, syp: syp };
    }
    function summaryText() {
      var orders = todayOrders();
      var done = orders.filter(function (o) { return o.isCompleted; });
      /* v338: «تم الطلب» is a manual rep move, customer orders
         never reach it alone, so sales = all of today's orders
         (deduped, tests out); done stays a labelled subset. */
      var t = totals(orders);
      var td = totals(done);
      var lines = ['📒 سجل طلبات سينرجي — اليوم ' + damascusDay(Date.now()),
        'الطلبات: ' + orders.length + ' (تم الطلب: ' + done.length + ')',
        'مجموع طلبات اليوم: $' + t.usd.toFixed(2) + ' | ' +
          Math.round(t.syp).toLocaleString('en-US') + ' ل.س',
        'منها تم الطلب: $' + td.usd.toFixed(2)];
      try {
        var unsent337 = window.__synergyUnsentOrders &&
          window.__synergyUnsentOrders.count
          ? window.__synergyUnsentOrders.count() || 0 : 0;
        lines.push('طلبات ما انبعتت: ' + unsent337);
      } catch (_) {}
      lines.push('');
      orders.forEach(function (o, i) {
        lines.push((i + 1) + '. ' + String(o.name || 'زبون') +
          ' — $' + (Number(o.totalUSD) || 0).toFixed(2) +
          (o.isCompleted ? ' ✅' : ''));
      });
      return lines.join('\n');
    }
    function renderSummary(host) {
      if (!host) return;
      /* v338: signature from the deduped, test-free today list
         itself, so a duplicate/test row cannot stale the box. */
      var __orders0 = todayOrders();
      var __done = 0, __sum = 0;
      __orders0.forEach(function (o) {
        __sum += Number(o.totalUSD) || 0;
        if (o.isCompleted) __done++;
      });
      /* v337 daily rep dashboard: unsent-queue count (v332
         counter, same device) joins the signature so the box
         refreshes when a queued order lands or sticks. */
      var __unsent = 0;
      try {
        if (window.__synergyUnsentOrders &&
            window.__synergyUnsentOrders.count) {
          __unsent = window.__synergyUnsentOrders.count() || 0;
        }
      } catch (_) {}
      var __sig = __orders0.length + '|' + __done + '|' +
        __sum.toFixed(2) + '|' + __unsent + '|' +
        damascusDay(Date.now());
      var __box0 = host.querySelector(':scope > .synergy-log-summary');
      if (__box0 && __box0.__sig57 === __sig) return;
      var orders = __orders0;
      var done = orders.filter(function (o) { return o.isCompleted; });
      /* v338: sales = all today's orders; «تم الطلب» is only
         the manually-moved subset shown in the header count. */
      var t = totals(orders);
      var box = host.querySelector(':scope > .synergy-log-summary');
      if (!box) {
        box = document.createElement('div');
        box.className = 'synergy-log-summary';
        host.insertBefore(box, host.firstChild);
      }
      /* v51 owner-approved declutter: two lines only. Full
         numbers stay in copy/WhatsApp text (summaryText). */
      var sypShort = t.syp >= 1e6
        ? (t.syp / 1e6).toFixed(2) + ' مليون ل.س'
        : t.syp >= 1e3
          ? (t.syp / 1e3).toFixed(1) + ' ألف ل.س'
          : Math.round(t.syp).toLocaleString('en-US') + ' ل.س';
      /* v337: biggest orders today (rep only, local history,
         names escaped) + unsent count beside the totals. */
      var esc337 = function (s) {
        return String(s == null ? '' : s)
          .replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;',
              '"': '&quot;', "'": '&#39;' }[c];
          });
      };
      var top337 = orders.slice().sort(function (a, b) {
        return (Number(b.totalUSD) || 0) -
          (Number(a.totalUSD) || 0);
      }).slice(0, 3).filter(function (o) {
        return (Number(o.totalUSD) || 0) > 0;
      });
      var topHtml337 = top337.length
        ? '<div class="synergy-daily-top" style="margin-top:8px;' +
          'font-size:.85rem;line-height:1.7">🏆 أكبر طلبات اليوم: ' +
          top337.map(function (o) {
            return esc337(String(o.name || 'زبون').trim() ||
              'زبون') + ' $' +
              (Number(o.totalUSD) || 0).toFixed(2);
          }).join(' · ') + '</div>'
        : '';
      var html = '<b style="font-size:1.05rem">📊 لوحة اليوم: ' +
        orders.length + ' طلبات · تم الطلب ' + done.length + '</b>' +
        '<div class="nums">' +
        '<div class="num"><b>$' + t.usd.toFixed(2) + '</b><span>مجموع طلبات اليوم</span></div>' +
        '<div class="num"><b>' + sypShort + '</b><span>بالليرة</span></div>' +
        '<div class="num"><b>' +
        (__unsent ? '⚠️ ' + __unsent : '✅ 0') +
        '</b><span>طلبات ما انبعتت</span></div>' +
        '</div>' + topHtml337 +
        '<div class="cloud">☁️ السجل بينحفظ وبينزامن بالسحابة لحاله</div>' +
        '<div class="acts"><button type="button" class="synergy-log-copy">📋 انسخ الأرقام</button>' +
        '<a class="synergy-log-wa" target="_blank" rel="noopener">💬 ابعت واتساب</a></div>';
      box.__sig57 = __sig;
      if (box.__html !== html) {
        box.__html = html;
        /* v373: rewriting the headline used to wipe the
           dashboard hosts (dash359/361/370/371) appended by
           the later guards; they only came back on the next
           debounced mutation sync, so the board could show
           a stale/missing mix beside a fresh headline.
           Preserve the hosts across the rewrite. */
        var __dashHosts = Array.prototype.slice.call(
          box.querySelectorAll(':scope > .synergy-dash359,' +
            ':scope > .synergy-dash361,' +
            ':scope > .synergy-dash370,' +
            ':scope > .synergy-dash371,' +
            ':scope > .synergy-dash378'));
        box.innerHTML = html;
        __dashHosts.forEach(function (h) {
          box.appendChild(h);
        });
        var wa = box.querySelector('.synergy-log-wa');
        if (wa) wa.href = 'https://wa.me/?text=' +
          encodeURIComponent(summaryText());
        var cp = box.querySelector('.synergy-log-copy');
        if (cp) cp.addEventListener('click', function () {
          var txt = summaryText();
          function doneToast() {
            try {
              if (typeof showToast === 'function') {
                showToast('📋 اننسخت أرقام السجل');
              }
            } catch (_) {}
          }
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(txt).then(doneToast, doneToast);
          } else { doneToast(); }
        });
      }
    }
    /* v56: owner «عم يصير خطا وانا بقلب سجل عم قلب» — guards
       must never write DOM while he is scrolling the log.
       Shared busy flag: modal open + scroll/touch/wheel in the
       last 700ms. Other log guards check it and defer (their
       intervals retry); zero writes mid-scroll = no jump. */
    if (!window.__synergyModalBusy) {
      window.__synergyModalScrollAt = 0;
      /* 18:40: scroll/touch/wheel listeners exist only while the
         order log is open (rep mode). Customer scrolling pays
         nothing; markScroll itself is now a bare timestamp. */
      var markScroll = function () {
        window.__synergyModalScrollAt = Date.now();
      };
      var scrollBound = false;
      var bindScrollGuard = function (open) {
        if (open === scrollBound) return;
        scrollBound = open;
        try {
          if (open) {
            document.addEventListener('scroll', markScroll, true);
            document.addEventListener('touchmove', markScroll,
              { capture: true, passive: true });
            document.addEventListener('wheel', markScroll,
              { capture: true, passive: true });
          } else {
            document.removeEventListener('scroll', markScroll, true);
            document.removeEventListener('touchmove', markScroll,
              { capture: true, passive: true });
            document.removeEventListener('wheel', markScroll,
              { capture: true, passive: true });
          }
        } catch (_) {}
      };
      try {
        var watchModal = function () {
          var modal = document.getElementById('orderHistoryModal');
          if (!modal) return false;
          var syncBound = function () {
            bindScrollGuard(modal.classList.contains('active'));
          };
          syncBound();
          if (window.MutationObserver) {
            /* Class of this one element only — never the page. */
            new MutationObserver(syncBound).observe(modal, {
              attributes: true, attributeFilter: ['class']
            });
          }
          return true;
        };
        if (!watchModal() && window.MutationObserver) {
          var waitModal = function () {
            if (!document.body) return;
            var waiter = new MutationObserver(function () {
              if (watchModal()) waiter.disconnect();
            });
            waiter.observe(document.body, { childList: true });
          };
          if (document.body) waitModal();
          else document.addEventListener(
            'DOMContentLoaded', waitModal);
        }
      } catch (_) {}
      window.__synergyModalBusy = function () {
        var m = document.getElementById('orderHistoryModal');
        return !!(m && m.classList.contains('active') &&
          Date.now() - (window.__synergyModalScrollAt || 0) < 700);
      };
      window.__synergyModalOpen = function () {
        var m = document.getElementById('orderHistoryModal');
        return !!(m && m.classList.contains('active'));
      };
    }
    function scan() {
      /* v337: daily dashboard is rep-only. In customer mode
         (or before rep mode is proven) never render it, and
         remove any box a mode switch left behind. */
      var rep337 = false;
      try {
        rep337 = typeof isCustomerMode !== 'undefined' &&
          isCustomerMode === false &&
          !(document.body &&
            document.body.classList.contains('customer-mode'));
      } catch (_) {}
      if (!rep337) {
        document.querySelectorAll('.synergy-log-summary')
          .forEach(function (box) { box.remove(); });
        return;
      }
      if (window.__synergyModalBusy()) return;
      var modal = document.getElementById('orderHistoryModal');
      if (modal && modal.classList.contains('active')) {
        renderSummary(modal.querySelector('.modal-box,.modal-content') || modal);
      }
      var rep = document.getElementById('synergyRepOrdersList');
      if (rep && rep.parentNode) renderSummary(rep.parentNode);
    }
    var queued = false;
    function queue() {
      if (queued) return;
      queued = true;
      window.setTimeout(function () { queued = false; scan(); }, 120);
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', queue);
    } else { queue(); }
    try {
      new MutationObserver(queue).observe(document.documentElement,
        { childList: true, subtree: true });
    } catch (_) {}
  } catch (_) { /* never break the storefront */ }
})();
/* === tablet layout + order-log redesign guard end === */

/* === order-log simplify guard start ===
   Owner 2026-12-16: «كتير معجوق لسا، تم الطلب وسجل».
   Drastic declutter, functions kept: compact one-line summary,
   copy/WhatsApp/cloud behind «⋯ المزيد», تم الطلب primary big,
   سجل secondary, rep-panel secondary actions behind one menu. */
(function () {
  try {
    var st = document.createElement('style');
    st.id = 'synergyLogSimpleStyle';
    st.textContent = [
      /* compact summary: one row, no big boxes */
      '.synergy-log-summary{padding:10px 12px !important;border-radius:14px !important}',
      '.synergy-log-summary>b{font-size:.95rem !important}',
      '.synergy-log-summary .nums{gap:6px !important;margin-top:6px !important;flex-wrap:nowrap !important;overflow-x:auto}',
      '.synergy-log-summary .num{min-width:0 !important;flex:1;padding:6px 8px !important;border-radius:10px !important;text-align:center}',
      '.synergy-log-summary .num b{font-size:1rem !important;display:inline !important}',
      '.synergy-log-summary .num span{font-size:.7rem !important;display:block}',
      '.synergy-log-summary .cloud{display:none !important}',
      '.synergy-log-summary .acts{display:none !important;margin-top:8px !important}',
      '.synergy-log-summary.open .acts{display:flex !important}',
      '.synergy-log-summary.open .cloud{display:block !important}',
      '.synergy-log-more{float:left;background:rgba(255,255,255,.2);color:#fff;border:0;border-radius:10px;min-height:36px;padding:6px 12px;font:inherit;font-weight:900;cursor:pointer}',
      /* تم الطلب primary, neighbours quiet */
      '#activeInvoiceQuickBar{gap:8px !important;align-items:stretch !important}',
      '#btnQuickCompleteOrder{flex:2 !important;min-height:52px !important;font-size:1.1rem !important;font-weight:900 !important;border-radius:14px !important;background:#059669 !important;color:#fff !important;border:0 !important}',
      '#activeInvoiceQuickBar button:not(#btnQuickCompleteOrder){flex:1;opacity:.75;font-size:.85rem !important;border-radius:12px !important}',
      /* log modal: calm, roomy list, quiet secondary buttons */
      '#orderHistoryModal .modal-content,#orderHistoryModal>div{max-width:min(560px,96vw) !important;padding:12px !important}',
      '#orderHistoryModal button{min-height:40px !important;padding:6px 10px !important;font-size:.9rem !important}',
      '#synergyHistSyncStatus{font-size:.7rem !important;opacity:.7;padding:2px 4px !important}',
      /* rep panel: سجل secondary clear, rest behind المزيد */
      '#synergyRepOrders{border:2px solid #059669 !important;color:#065f46 !important;font-weight:900 !important;min-height:48px !important}',
      '.synergy-panel-more{width:100%;min-height:44px;border:0;border-radius:12px;background:#f1f5f9;color:#475569;font:inherit;font-weight:800;cursor:pointer;margin-top:8px}',
      '.synergy-secondary-hidden{display:none !important}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(st);

    function declutterSummary() {
      document.querySelectorAll('.synergy-log-summary').forEach(function (box) {
        if (box.querySelector('.synergy-log-more')) return;
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'synergy-log-more';
        b.textContent = '⋯ المزيد';
        b.addEventListener('click', function () {
          box.classList.toggle('open');
          b.textContent = box.classList.contains('open') ? 'إخفاء' : '⋯ المزيد';
        });
        box.insertBefore(b, box.firstChild);
      });
    }
    function declutterPanel() {
      var orders = document.getElementById('synergyRepOrders');
      if (!orders || document.getElementById('synergyPanelMore')) return;
      var ids = ['synergyRepOffline','synergyRepDeleted',
                 'synergyRepUpdate','synergyRepOpen','synergyRepLogout'];
      var els = ids.map(function (id) { return document.getElementById(id); })
                   .filter(Boolean);
      if (!els.length) return;
      els.forEach(function (el) { el.classList.add('synergy-secondary-hidden'); });
      var more = document.createElement('button');
      more.type = 'button'; more.id = 'synergyPanelMore';
      more.className = 'synergy-panel-more'; more.textContent = '⋯ المزيد';
      more.addEventListener('click', function () {
        var open = els[0].classList.toggle('synergy-secondary-hidden') === false;
        els.slice(1).forEach(function (el) {
          el.classList.toggle('synergy-secondary-hidden', !open);
        });
        more.textContent = open ? 'إخفاء' : '⋯ المزيد';
      });
      orders.parentNode.insertBefore(more, orders.nextSibling);
    }
    function scan() { declutterSummary(); declutterPanel(); }
    var queued = false;
    function queue() {
      if (queued) return; queued = true;
      window.setTimeout(function () { queued = false; scan(); }, 120);
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', queue);
    } else { queue(); }
    try {
      new MutationObserver(queue).observe(document.documentElement,
        { childList: true, subtree: true });
    } catch (_) {}
  } catch (_) {}
})();
/* === order-log simplify guard end === */

/* v399 root fix: the v58 declutter layer is REMOVED. It
   classified every non-primary button on a card as
   extra-btn hidden once per fresh card.
   mergeDone rerenders the pending list, rowify then adds
   the folded «تم ✓» button, and the v58 observer (microtask,
   after tidy) classified that new button — text «تم ✓» does
   not match its primary regex — as extra/hidden. WhatsApp
   is an <a>, so it stayed big and visible: exactly the live
   symptom on v393-v398. The v392 amount card is the single
   owner of folded actions; folded body is hidden by its
   own rule, expanded body shows original actions. */

/* === invoice items grouped by company start ===
   Owner 2026-12-16: «ترتيب المواد حسب الشركة بالفاتورة».
   Invoice preview + order-log details: item rows sorted/grouped
   by brand (text before « / ») with a company header. WhatsApp
   order text: numbered lines regrouped under company headers,
   renumbered. Totals/prices untouched. */
(function () {
  try {
    var st = document.createElement('style');
    st.id = 'synergyCompanyGroupStyle';
    st.textContent = [
      '.synergy-company-head{font-weight:900;background:#ecfdf5;color:#065f46;padding:6px 10px;border-radius:10px;margin:10px 0 4px;font-size:.95rem}',
      'tr.synergy-company-head td{font-weight:900;background:#ecfdf5;color:#065f46;padding:6px 10px}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(st);

    function brandOf(text) {
      /* v56: invoice row textContent glues cells («1مينتوس /…»,
         no dot/space after the number) — strip a bare leading
         number too, else every row became its own «company» */
      var m = String(text || '').match(
        /^\s*(?:\d+[.)]?\s*)?([^\/\n\d]{1,40}?)\s*\//);
      return m ? m[1].trim() : '';
    }
    function regroupText(text) {
      /* v92: tidy two-line order text must pass untouched;
         regrouping dropped qty/price lines of brand items
         (owner: الكستانيا والايتي quantities missing). */
      if (String(text || '').indexOf('الكمية:') !== -1) return text;
      var lines = String(text || '').split('\n');
      var idx = [];
      lines.forEach(function (l, i) {
        if (/^\s*\d+[.)]\s+/.test(l) && brandOf(l)) idx.push(i);
      });
      if (idx.length < 2) return text;
      var items = idx.map(function (i) {
        return { brand: brandOf(lines[i]),
                 line: lines[i].replace(/^\s*\d+[.)]\s+/, '') };
      });
      var order = [];
      items.forEach(function (it) {
        if (order.indexOf(it.brand) === -1) order.push(it.brand);
      });
      var out = [], n = 0;
      order.forEach(function (b) {
        out.push('*' + b + '*');
        items.filter(function (it) { return it.brand === b; })
          .forEach(function (it) { out.push((++n) + '. ' + it.line); });
      });
      var head = lines.slice(0, idx[0]);
      var tail = lines.slice(idx[idx.length - 1] + 1);
      return head.concat(out, tail).join('\n');
    }
    var origOpen = window.open;
    window.open = function (url) {
      try {
        if (typeof url === 'string' && url.indexOf('wa.me') !== -1 &&
            url.indexOf('text=') !== -1) {
          var parts = url.split('text=');
          var decoded = decodeURIComponent(parts.slice(1).join('text='));
          url = parts[0] + 'text=' +
            encodeURIComponent(regroupText(decoded));
        }
      } catch (_) {}
      return origOpen.apply(window, [url].concat(
        Array.prototype.slice.call(arguments, 1)));
    };

    function sortRows(container) {
      if (!container) return;
      var rows = Array.prototype.slice.call(
        container.querySelectorAll('tr, .inv-item, .invoice-item, [class*=order-item]'));
      rows = rows.filter(function (r) {
        /* v56 owner «اصناف فاتورة»: never regroup invoice items
           inside the order log — moving rows there broke row
           numbers, company heads rendered as squeezed grid rows
           under record-items CSS, and repeated moves fought
           scrolling. Log items keep shell order + clean record
           display; grouping stays in invoice preview + WhatsApp
           text only. Totals untouched either way. */
        if (r.closest && r.closest(
          '#orderHistoryModal,.history-invoice-img-wrap')) return false;
        return brandOf(r.textContent) &&
          !r.classList.contains('synergy-company-head');
      });
      if (rows.length < 2) return;
      var parent = rows[0].parentNode;
      if (!parent || rows.some(function (r) { return r.parentNode !== parent; })) return;
      var order = [];
      rows.forEach(function (r) {
        var b = brandOf(r.textContent);
        if (order.indexOf(b) === -1) order.push(b);
      });
      /* v56 ROOT CAUSE of log scroll error: old sig stored ALL
         children text (heads included) but compared against
         rows-only text, so it never matched — every scan
         removed heads and re-inserted every row (DOM moves),
         retriggering the MutationObserver forever: reflow +
         scroll jump while flipping the log. Now: compute the
         grouped row order first; if rows already in that order
         with heads present, ZERO writes. Store grouped sig. */
      var grouped = [];
      order.forEach(function (b) {
        rows.filter(function (r) { return brandOf(r.textContent) === b; })
          .forEach(function (r) { grouped.push(r); });
      });
      var groupedSig = grouped.map(function (r) {
        return r.textContent.trim();
      }).join('|');
      var heads = parent.querySelectorAll('.synergy-company-head');
      if (parent.__synergyGroupSig === groupedSig &&
          heads.length === order.length) return;
      var alreadyGrouped = grouped.every(function (r, i) {
        return rows[i] === r;
      });
      if (alreadyGrouped && heads.length === order.length) {
        parent.__synergyGroupSig = groupedSig;
        return;
      }
      parent.querySelectorAll('.synergy-company-head').forEach(function (h) { h.remove(); });
      var anchor = rows[rows.length - 1].nextSibling;
      order.forEach(function (b) {
        var head;
        if (rows[0].tagName === 'TR') {
          head = document.createElement('tr');
          head.innerHTML = '<td colspan="10">' + b + '</td>';
        } else {
          head = document.createElement('div');
          head.textContent = b;
        }
        head.className = 'synergy-company-head';
        parent.insertBefore(head, anchor);
        rows.filter(function (r) { return brandOf(r.textContent) === b; })
          .forEach(function (r) { parent.insertBefore(r, anchor); });
      });
      parent.__synergyGroupSig = groupedSig;
    }
    function scan() {
      if (window.__synergyModalBusy &&
          window.__synergyModalBusy()) return;
      var inv = document.getElementById('invCustomerNameInput');
      if (inv) sortRows(inv.closest('.modal-overlay,.modal,section,div'));
      /* v56: no sortRows(orderHistoryModal) — see filter above.
         One-time cleanup of heads v55 may have left in log items. */
      var modal = document.getElementById('orderHistoryModal');
      if (modal && !modal.__synergyHeadsCleaned) {
        modal.__synergyHeadsCleaned = true;
        modal.querySelectorAll('.synergy-company-head')
          .forEach(function (h) { h.remove(); });
      }
    }
    var queued = false;
    function queue() {
      if (queued) return; queued = true;
      window.setTimeout(function () { queued = false; scan(); }, 200);
    }
    try {
      new MutationObserver(queue).observe(document.documentElement,
        { childList: true, subtree: true });
    } catch (_) {}
    window.__synergyCompanyGroup = { regroupText: regroupText, brandOf: brandOf };
  } catch (_) {}
})();
/* === invoice items grouped by company end === */

/* === WhatsApp status image, ALL products (owner 2026-12-16) ===
   «بدي لكل المنتجات»: rep/admin button on every product
   card/details; canvas 1080x1920 with the product's REAL
   catalog image unchanged (contain, no crop/redesign), exact
   name, pack text. No prices («بلا أسعار»), no phone number («شيل الرقم»).
   Combo keeps its approved فخامة image below.
   «إذا في عرض اعمل صورة مع شرح العرض», then «مو نفس يلي بعتها
   ما دخلها بالمنتج، بدي ما تغير تفاصيل»: for an offer with an
   approved image, the «📸 صورة حالة واتساب» button (rep/admin
   mode only) shares/downloads THAT EXACT approved image — no
   redraw, no changed details (format conversion webp->jpg only,
   at native size, for WhatsApp). The approved combo image is
   stored byte-exact (base64) in the repo at
   status-images/eti-combo-status.webp.b64.txt and fetched on tap.
   Future offers: set approvedImageUrl to their exact approved
   image; without one, the fallback canvas uses the actual
   product image + the exact offer details from OFFERS only.
   Customers never see the button. Reversible: delete block. */
(function () {
  'use strict';
  try {
    if (window.__synergyStatusImage) return;
    window.__synergyStatusImage = true;

    var OFFERS = []; /* combo offer stopped 2026-12-22 */

    function repMode() {
      /* URGENT 2026-12-16 «الغي بوضع الزبون بسرعة»: status button
         ONLY when rep/admin mode is explicitly active. A saved
         session alone must NOT show it in customer view. */
      try {
        return typeof isCustomerMode !== 'undefined' &&
          isCustomerMode === false;
      } catch (_) { return false; }
    }
    function rate() {
      try {
        if (typeof exchangeRate !== 'undefined' &&
            Number(exchangeRate) > 0) return Number(exchangeRate);
      } catch (_) {}
      return window.__synergyRateValue();
    }
    function boxUsd(card) {
      var found = ((card && card.textContent) || '')
        .match(/\$\s*([0-9]+(?:\.[0-9]+)?)/g) || [];
      var max = 0;
      found.forEach(function (m) {
        var n = Number(m.replace(/[^0-9.]/g, ''));
        if (n > max) max = n;
      });
      return max > 0 ? max : 8.62;
    }
    function fmt(n) {
      return Math.round(n).toLocaleString('en-US');
    }
    function toast(msg) {
      try {
        if (typeof showToast === 'function') { showToast(msg); return; }
      } catch (_) {}
    }

    function loadProductImage(card, explicitSrc) {
      return new Promise(function (resolve) {
        var img = card ? card.querySelector('img') : null;
        var src = explicitSrc || (img && (img.currentSrc || img.src));
        if (!src) { resolve(null); return; }
        fetch(src).then(function (r) {
          if (!r.ok) throw new Error('img');
          return r.blob();
        }).then(function (blob) {
          var url = URL.createObjectURL(blob);
          var im = new Image();
          im.onload = function () { resolve(im); };
          im.onerror = function () { resolve(null); };
          im.src = url;
        }).catch(function () {
          var im = new Image();
          im.crossOrigin = 'anonymous';
          im.onload = function () { resolve(im); };
          im.onerror = function () { resolve(null); };
          im.src = src;
        });
      });
    }

    function normName(x) {
      return String(x || '').toLowerCase()
        .replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه')
        .replace(/شوكولا/g, 'شوكلا').replace(/نعناع/g, 'نعنع')
        .replace(/[^\u0600-\u06FFa-z0-9.]+/g, ' ')
        .replace(/\s+/g, ' ').trim();
    }
    function productForTitle(title) {
      try {
        if (typeof currentProducts === 'undefined' ||
            !Array.isArray(currentProducts)) return null;
        var nt = normName(title), best = null;
        currentProducts.forEach(function (pr) {
          if (!pr || !pr.name) return;
          var np = normName(pr.name);
          if (np === nt) best = pr;
          else if (!best && nt && (np.indexOf(nt) !== -1 ||
              nt.indexOf(np) !== -1)) best = pr;
        });
        return best;
      } catch (_) { return null; }
    }
    function productPrices(pr) {
      var unit = Number(pr && (pr.unitPriceUSD || pr.priceUSD)) || 0;
      var qty = Number(pr && pr.customBoxQty) ||
        Number(pr && pr.piecesBox) || 0;
      if (!qty) {
        var m = String((pr && pr.pack) || '')
          .match(/(?:العلبة|الرزمة|الكيس)\s*:\s*(\d+)/);
        if (m) qty = parseInt(m[1], 10);
      }
      var box = Number(pr && (pr.customBoxPriceUSD ||
        pr.priceBox || pr.boxPriceUSD)) || 0;
      if (!box && unit && qty > 1) box = unit * qty;
      return { unit: unit, qty: qty, box: box };
    }
    function fmtUsd(n) {
      return '$' + (Math.round(n * 1000) / 1000).toString();
    }
    function wrapLines(ctx, text, maxW, maxLines) {
      var words = String(text || '').split(/\s+/), lines = [],
        line = '';
      words.forEach(function (w) {
        var t = line ? line + ' ' + w : w;
        if (ctx.measureText(t).width > maxW && line) {
          lines.push(line); line = w;
        } else line = t;
      });
      if (line) lines.push(line);
      return lines.slice(0, maxLines);
    }

    /* Premium فخامة style matching approved combo status image:
       dark-green/orange swoosh, gold title, glowing product,
       orange price badge, green footer. Product image itself
       is drawn contain, never cropped/redrawn/altered. */
    var statusTheme = null;
    /* Owner 2026-12-16 «نوع الخلفية كتير بتخري»: ONLY the
       approved combo style — dark green + orange/gold waves.
       No random colors/patterns, just subtle wave variation. */
    var STATUS_THEMES = [
      { dark:'#021f0e', mid:'#064d24', light:'#0e6b34', a:'#ff6a00', b:'#ffc400' },
      { dark:'#03240f', mid:'#075c2a', light:'#128a43', a:'#ff7a00', b:'#ffd54d' },
      { dark:'#021a0c', mid:'#05401f', light:'#0b5c2e', a:'#f96302', b:'#ffb300' }
    ];
    /* Owner 2026-12-16: background colors same/close to the
       product's own colors. Extract dominant saturated colors
       from the product image, darken for contrast. */
    function shade(hex, f) {
      var n = parseInt(hex.slice(1), 16);
      var r = Math.min(255, Math.round((n >> 16) * f));
      var g = Math.min(255, Math.round(((n >> 8) & 255) * f));
      var b = Math.min(255, Math.round((n & 255) * f));
      return '#' + ((1 << 24) + (r << 16) + (g << 8) + b)
        .toString(16).slice(1);
    }
    function productTheme(img) {
      try {
        var c = document.createElement('canvas');
        c.width = 48; c.height = 48;
        var x = c.getContext('2d');
        x.drawImage(img, 0, 0, 48, 48);
        var d = x.getImageData(0, 0, 48, 48).data;
        var buckets = {};
        for (var i = 0; i < d.length; i += 4) {
          var r = d[i], g = d[i+1], b = d[i+2], a = d[i+3];
          if (a < 200) continue;
          var mx = Math.max(r,g,b), mn = Math.min(r,g,b);
          if (mx > 242 && mn > 242) continue; /* white bg */
          if (mx < 18) continue;
          var sat = mx ? (mx - mn) / mx : 0;
          if (sat < 0.22) continue; /* grays */
          var key = (r >> 5) + '-' + (g >> 5) + '-' + (b >> 5);
          var bk = buckets[key] || (buckets[key] =
            { n:0, r:0, g:0, b:0, w:0 });
          var w = 1 + sat * 2;
          bk.n++; bk.r += r*w; bk.g += g*w; bk.b += b*w; bk.w += w;
        }
        var list = Object.keys(buckets).map(function (k) {
          var bk = buckets[k];
          return { n: bk.n,
            hex: '#' + [bk.r/bk.w, bk.g/bk.w, bk.b/bk.w].map(
              function (v) {
                return ('0' + Math.round(v).toString(16)).slice(-2);
              }).join('') };
        }).sort(function (a,b) { return b.n - a.n; });
        if (!list.length) return null;
        var main = list[0].hex;
        var accent = list.length > 1 ? list[1].hex : shade(main, 1.5);
        return { dark: shade(main, 0.16), mid: shade(main, 0.42),
          light: shade(main, 0.72),
          a: shade(accent, 1.15), b: shade(accent, 1.7) };
      } catch (_) { return null; }
    }
    function premiumBg(ctx, W, H, img) {
      /* Combo-style only: dark green + orange/gold swoosh waves,
         subtle variation in wave position. Product never altered. */
      var th = (img && productTheme(img)) ||
        STATUS_THEMES[Math.floor(Math.random()*STATUS_THEMES.length)];
      statusTheme = th;
      var pattern = 0;
      var waveJitter = Math.floor(Math.random()*90) - 45;
      var g = ctx.createRadialGradient(W/2, H*0.42, 120, W/2, H*0.5, H*0.78);
      g.addColorStop(0, th.light); g.addColorStop(0.45, th.mid);
      g.addColorStop(1, th.dark);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      function accentGrad(x0,y0,x1,y1){
        var sg = ctx.createLinearGradient(x0,y0,x1,y1);
        sg.addColorStop(0, th.a); sg.addColorStop(1, th.b); return sg;
      }
      { /* swooshes — combo style */
        [120+waveJitter,40+waveJitter].concat([H-60-waveJitter,H+30-waveJitter]).forEach(function(y,i){
          var flip = y > H/2 ? -1 : 1;
          ctx.save(); ctx.globalAlpha = i%2 ? 0.35 : 0.95;
          ctx.fillStyle = accentGrad(0,y,W,y+420*flip);
          ctx.beginPath(); ctx.moveTo(-80,y);
          ctx.bezierCurveTo(W*0.35,y-260*flip,W*0.72,y+240*flip,W+80,y-180*flip);
          ctx.lineTo(W+80,y-40*flip);
          ctx.bezierCurveTo(W*0.7,y+330*flip,W*0.32,y-120*flip,-80,y+150*flip);
          ctx.closePath(); ctx.fill(); ctx.restore();
        });
      }
      /* sparkles, random places */
      ctx.save(); ctx.fillStyle = th.b;
      for (var sp=0;sp<26;sp++){
        ctx.globalAlpha = 0.35 + Math.random()*0.6;
        ctx.beginPath();
        ctx.arc(Math.random()*W, Math.random()*H, 3+Math.random()*7, 0, Math.PI*2);
        ctx.fill();
      }
      ctx.restore();
      /* floor glow */
      var fg = ctx.createRadialGradient(W/2, 1330, 40, W/2, 1330, 520);
      fg.addColorStop(0, th.a); fg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save(); ctx.globalAlpha=0.5; ctx.fillStyle = fg;
      ctx.beginPath(); ctx.ellipse(W/2, 1330, 520, 130, 0, 0, Math.PI*2); ctx.fill();
      ctx.restore();
    }
    function premiumHeader(ctx, W) {
      ctx.save(); ctx.textAlign='center'; ctx.direction='rtl';
      var hg = ctx.createLinearGradient(0, 55, 0, 205);
      hg.addColorStop(0, statusTheme ? statusTheme.mid : '#0a5c2e'); hg.addColorStop(1, statusTheme ? statusTheme.dark : '#043d1c');
      ctx.shadowColor='rgba(0,0,0,0.55)'; ctx.shadowBlur=24; ctx.shadowOffsetY=10;
      ctx.fillStyle=hg; roundRect(ctx, W/2-360, 55, 720, 150, 75); ctx.fill();
      ctx.shadowBlur=0; ctx.shadowOffsetY=0;
      ctx.lineWidth=5; ctx.strokeStyle=statusTheme ? statusTheme.b : '#ffb300';
      roundRect(ctx, W/2-360, 55, 720, 150, 75); ctx.stroke();
      ctx.fillStyle='#ffffff'; ctx.font='900 88px Arial, sans-serif';
      ctx.fillText('سينرجي للتوزيع', W/2, 162);
      ctx.restore();
    }
    function goldTitle(ctx, W, lines, size, y) {
      ctx.save(); ctx.textAlign='center'; ctx.direction='rtl';
      lines.forEach(function(l, i){
        var ty = y + i*(size+16);
        ctx.font='900 '+size+'px Arial, sans-serif';
        ctx.shadowColor='rgba(0,0,0,0.65)'; ctx.shadowBlur=18; ctx.shadowOffsetY=8;
        ctx.lineWidth=Math.max(6, size/9); ctx.strokeStyle='#3d1e00';
        ctx.strokeText(l, W/2, ty);
        var tg = ctx.createLinearGradient(0, ty-size, 0, ty+10);
        tg.addColorStop(0,'#fff3b0'); tg.addColorStop(0.45,'#ffd54d');
        tg.addColorStop(1,'#ff8f00');
        ctx.fillStyle=tg; ctx.fillText(l, W/2, ty);
      });
      ctx.restore();
      return y + lines.length*(size+16);
    }
    /* Owner 2026-12-16 «الخلفية البيضا كتير سيئة»: flood-fill
       remove near-white background connected to image borders,
       feathered alpha, so product floats on premium background
       with no white rectangle. Interior whites untouched. */
    function cutoutWhite(img, dw, dh) {
      try {
        var c = document.createElement('canvas');
        c.width = Math.max(2, Math.round(dw));
        c.height = Math.max(2, Math.round(dh));
        var x2 = c.getContext('2d');
        x2.drawImage(img, 0, 0, c.width, c.height);
        var id = x2.getImageData(0, 0, c.width, c.height);
        var d = id.data, w = c.width, h = c.height;
        var seen = new Uint8Array(w * h), stack = [];
        function light(i) {
          var r=d[i],g=d[i+1],b=d[i+2];
          var mn=Math.min(r,g,b), mx=Math.max(r,g,b);
          return mn > 232 && (mx-mn) < 28;
        }
        function push(px,py){
          if(px<0||py<0||px>=w||py>=h) return;
          var idx=py*w+px;
          if(seen[idx]) return;
          if(!light(idx*4)) return;
          seen[idx]=1; stack.push(idx);
        }
        for(var bx=0;bx<w;bx++){push(bx,0);push(bx,h-1);}
        for(var by=0;by<h;by++){push(0,by);push(w-1,by);}
        var removed=0;
        while(stack.length){
          var idx=stack.pop(); removed++;
          var px=idx%w, py=(idx-px)/w, i=idx*4;
          var mn=Math.min(d[i],d[i+1],d[i+2]);
          d[i+3]=Math.max(0,Math.min(255,(248-mn)*14));
          push(px+1,py);push(px-1,py);push(px,py+1);push(px,py-1);
        }
        if(removed < w*h*0.02 || removed > w*h*0.92) return null;
        x2.putImageData(id,0,0);
        return c;
      } catch(_) { return null; }
    }
    function drawPremiumProduct(ctx, W, img, top, height) {
      if (!img) return;
      var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
      if (!iw || !ih) return;
      /* transparent corners -> float product; opaque -> gold frame */
      var transparent = false;
      try {
        var t = document.createElement('canvas'); t.width=8; t.height=8;
        var tc = t.getContext('2d'); tc.drawImage(img,0,0,8,8);
        var d = tc.getImageData(0,0,8,8).data;
        transparent = d[3] < 40 && d[28] < 40 && d[224] < 40 && d[252] < 40;
      } catch (_) {}
      var maxW = W-170, maxH = height;
      var scale = Math.min(maxW/iw, maxH/ih);
      var dw = iw*scale, dh = ih*scale, x=(W-dw)/2, y=top+(height-dh)/2;
      /* glow behind */
      var gg = ctx.createRadialGradient(W/2, top+height/2, 60, W/2, top+height/2, 560);
      gg.addColorStop(0,'rgba(255,193,7,0.5)'); gg.addColorStop(1,'rgba(255,193,7,0)');
      ctx.fillStyle=gg; ctx.beginPath();
      ctx.ellipse(W/2, top+height/2, 560, height/2+40, 0, 0, Math.PI*2); ctx.fill();
      ctx.save();
      ctx.shadowColor='rgba(0,0,0,0.7)'; ctx.shadowBlur=45; ctx.shadowOffsetY=26;
      var cut = transparent ? null : cutoutWhite(img, dw, dh);
      if (cut) {
        ctx.drawImage(cut, x, y, dw, dh);
      } else if (!transparent) {
        /* fallback only if white-removal unsafe: soft rounded mask */
        ctx.save(); roundRect(ctx, x, y, dw, dh, 44); ctx.clip();
        ctx.drawImage(img, x, y, dw, dh); ctx.restore();
        ctx.shadowBlur=0; ctx.shadowOffsetY=0;
        ctx.lineWidth=5; ctx.strokeStyle='rgba(255,179,0,0.85)';
        roundRect(ctx, x, y, dw, dh, 44); ctx.stroke();
      } else {
        ctx.drawImage(img, x, y, dw, dh);
      }
      ctx.restore();
    }
    function priceBadge(ctx, x, y, r, big, small) {
      ctx.save(); ctx.textAlign='center'; ctx.direction='rtl';
      ctx.shadowColor='rgba(0,0,0,0.55)'; ctx.shadowBlur=26; ctx.shadowOffsetY=12;
      var bg = ctx.createRadialGradient(x-r*0.35, y-r*0.4, 20, x, y, r);
      bg.addColorStop(0,'#ffb300'); bg.addColorStop(0.6,'#ff8a00'); bg.addColorStop(1,'#e65100');
      ctx.fillStyle=bg; ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
      ctx.shadowBlur=0; ctx.shadowOffsetY=0;
      ctx.lineWidth=6; ctx.strokeStyle='#fff3b0'; ctx.setLineDash([14,10]);
      ctx.beginPath(); ctx.arc(x,y,r-16,0,Math.PI*2); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle='#ffffff'; ctx.font='900 54px Arial, sans-serif';
      ctx.fillText(small, x, y-r*0.28);
      ctx.font='900 92px Arial, sans-serif';
      ctx.shadowColor='rgba(0,0,0,0.45)'; ctx.shadowBlur=10; ctx.shadowOffsetY=5;
      ctx.fillText(big, x, y+r*0.32);
      ctx.restore();
    }
    function premiumFooter(ctx, W, H) {
      /* Owner 2026-12-16 «بلا هل جملة»: no footer sentence
         on status images at all. */
    }
    function pricePanel(ctx, W, y, rows) {
      ctx.save(); ctx.textAlign='center'; ctx.direction='rtl';
      var h = 78 + rows.length*104;
      var pg = ctx.createLinearGradient(0, y, 0, y+h);
      pg.addColorStop(0, statusTheme ? statusTheme.mid : '#075e2c');
      pg.addColorStop(1, statusTheme ? statusTheme.dark : '#033d1b');
      ctx.shadowColor='rgba(0,0,0,0.55)'; ctx.shadowBlur=26; ctx.shadowOffsetY=12;
      ctx.fillStyle=pg; roundRect(ctx, 80, y, W-160, h, 42); ctx.fill();
      ctx.shadowBlur=0; ctx.shadowOffsetY=0;
      ctx.lineWidth=5; ctx.strokeStyle=statusTheme ? statusTheme.b : '#ffb300';
      roundRect(ctx, 80, y, W-160, h, 42); ctx.stroke();
      rows.forEach(function(row, i){
        ctx.font='900 '+(row.size||78)+'px Arial, sans-serif';
        ctx.fillStyle=row.color||'#ffffff';
        ctx.shadowColor='rgba(0,0,0,0.5)'; ctx.shadowBlur=8; ctx.shadowOffsetY=4;
        ctx.fillText(row.text, W/2, y+104+i*104);
      });
      ctx.restore();
      return y+h;
    }

    function drawProductImage(pr, title, productImg) {
      var W = 1080, H = 1920;
      var canvas = document.createElement('canvas');
      canvas.width = W; canvas.height = H;
      var ctx = canvas.getContext('2d');
      premiumBg(ctx, W, H, productImg);
      premiumHeader(ctx, W);
      var name = title || (pr && pr.name) || '';
      var size = 92, lines = [];
      while (size > 46) {
        ctx.font = '900 ' + size + 'px Arial, sans-serif';
        lines = wrapLines(ctx, name, W - 150, 3);
        if (lines.length <= 3 && lines.every(function (l) {
          return ctx.measureText(l).width <= W - 150;
        })) break;
        size -= 8;
      }
      var afterTitle = goldTitle(ctx, W, lines, size, 330);
      var imgTop = Math.max(afterTitle + 26, 470);
      /* Owner 2026-12-16 «وبلا أسعار» + «شيل الرقم»: no prices
         and no phone number on status images. */
      var rows = [];
      if (pr && pr.pack) {
        /* v220: was measured at 48 but drawn at 72, so long
           packing lines overflowed the panel. Measure at draw
           size and shrink only when needed, like the name. */
        var packText = String(pr.pack), packSize = 72;
        while (packSize > 40) {
          ctx.font = '900 ' + packSize + 'px Arial, sans-serif';
          if (ctx.measureText(packText).width <= W - 240) break;
          packSize -= 4;
        }
        rows.push({ text: packText, size: packSize,
          color: '#c8e6c9' });
      }
      var panelH = 78 + rows.length * 104;
      var panelY = H - 80 - panelH;
      drawPremiumProduct(ctx, W, productImg, imgTop,
        panelY - imgTop - 36);
      if (rows.length) pricePanel(ctx, W, panelY, rows);
      premiumFooter(ctx, W, H);
      return canvas;
    }
    function makeProductStatus(pr, title, card, btn) {
      var old = btn.textContent;
      btn.disabled = true;
      btn.textContent = '⏳ عم تجهز الصورة...';
      var src = pr && typeof pr.image === 'string' && pr.image
        ? pr.image : null;
      loadProductImage(card, src).then(function (img) {
        var canvas = drawProductImage(pr, title, img);
        return new Promise(function (resolve) {
          canvas.toBlob(function (blob) {
            if (!blob) { resolve(false); return; }
            var pr2 = productPrices(pr), r = rate();
            var pseudo = {
              id: 'product-' + String((pr && pr.id) || 'item')
                .replace(/[^a-zA-Z0-9_-]/g, ''),
              headline: title,
              offerLine: '', /* بلا أسعار */
              note: ''
            };
            resolve(shareBlob(blob, pseudo, 'png'));
          }, 'image/png');
        });
      }).then(function (ok) {
        btn.disabled = false; btn.textContent = old;
        toast(ok ? '📸 صورة الحالة جاهزة' :
          'ما قدرت جهز الصورة، جرّب مرة تانية');
      }).catch(function () {
        btn.disabled = false; btn.textContent = old;
        toast('ما قدرت جهز الصورة، جرّب مرة تانية');
      });
    }

    function roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function drawImage(offer, card, productImg) {
      var W = 1080, H = 1920;
      var canvas = document.createElement('canvas');
      canvas.width = W; canvas.height = H;
      var ctx = canvas.getContext('2d');
      premiumBg(ctx, W, H, productImg);
      premiumHeader(ctx, W);
      goldTitle(ctx, W, ['🎁 ' + offer.headline], 96, 350);
      drawPremiumProduct(ctx, W, productImg, 430, 650);
      var box = boxUsd(card), r = rate();
      var totalBoxes = offer.buy + offer.free;
      var pieceNormal = box * r / offer.piecesPerBox;
      var pieceEffective = box * offer.buy / totalBoxes * r /
        offer.piecesPerBox;
      var boxEffective = box * offer.buy / totalBoxes * r;
      var saving = offer.free * box * r;
      priceBadge(ctx, W - 215, 620, 175,
        offer.buy + ' + ' + offer.free, 'علب مجانًا');
      ctx.save(); ctx.textAlign='center'; ctx.direction='rtl';
      ctx.font='900 112px Arial, sans-serif'; ctx.fillStyle='#ffffff';
      ctx.shadowColor='rgba(0,0,0,0.65)'; ctx.shadowBlur=18; ctx.shadowOffsetY=8;
      ctx.fillText(offer.offerLine, W/2, 1205); ctx.restore();
      pricePanel(ctx, W, 1260, [
        { text: offer.note, size: 72, color: '#c8e6c9' }
      ]);
      premiumFooter(ctx, W, H);
      return canvas;
    }

    function shareCanvas(canvas, offer) {
      return new Promise(function (resolve) {
        canvas.toBlob(function (blob) {
          if (!blob) { resolve(false); return; }
          var file = null;
          try {
            file = new File([blob],
              'synergy-' + offer.id + '-status.png',
              { type: 'image/png' });
          } catch (_) {}
          if (file && navigator.share && navigator.canShare &&
              navigator.canShare({ files: [file] })) {
            navigator.share({
              files: [file],
              title: offer.headline + ' — سينرجي للتوزيع',
              text: offer.headline + ': ' + offer.offerLine +
                (offer.note ? ' · ' + offer.note : '')
            }).then(function () { resolve(true); })
              .catch(function () { resolve(false); });
            return;
          }
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url;
          a.download = 'synergy-' + offer.id + '-status.png';
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
          resolve(true);
        }, 'image/png');
      });
    }

    function shareBlob(blob, offer, ext) {
      var file = null;
      try {
        file = new File([blob],
          'synergy-' + offer.id + '-status.' + ext,
          { type: blob.type || 'image/jpeg' });
      } catch (_) {}
      if (file && navigator.share && navigator.canShare &&
          navigator.canShare({ files: [file] })) {
        return navigator.share({
          files: [file],
          title: offer.headline + ' — سينرجي للتوزيع',
          text: offer.headline + ': ' + offer.offerLine +
            (offer.note ? ' · ' + offer.note : '')
        }).then(function () { return true; })
          .catch(function () { return false; });
      }
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'synergy-' + offer.id + '-status.' + ext;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      return Promise.resolve(true);
    }

    /* Exact approved image: fetch stored bytes, convert format
       only (webp -> jpg at native size) so WhatsApp accepts it.
       No redraw of content, no detail changes. */
    function approvedImageBlob(offer) {
      return fetch(offer.approvedImageUrl, { cache: 'no-store' })
        .then(function (r) {
          if (!r.ok) throw new Error('approved image fetch');
          return r.text();
        }).then(function (text) {
          var b64 = text.split('\n').filter(function (l) {
            return l && l.charAt(0) !== '#';
          }).join('').replace(/\s+/g, '');
          var bin = atob(b64);
          var bytes = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) {
            bytes[i] = bin.charCodeAt(i);
          }
          var webp = new Blob([bytes], { type: 'image/webp' });
          return new Promise(function (resolve, reject) {
            var url = URL.createObjectURL(webp);
            var im = new Image();
            im.onload = function () {
              try {
                var canvas = document.createElement('canvas');
                canvas.width = im.naturalWidth;
                canvas.height = im.naturalHeight;
                canvas.getContext('2d').drawImage(im, 0, 0);
                URL.revokeObjectURL(url);
                canvas.toBlob(function (jpg) {
                  if (jpg) resolve(jpg); else resolve(webp);
                }, 'image/jpeg', 0.95);
              } catch (e) { resolve(webp); }
            };
            im.onerror = function () {
              URL.revokeObjectURL(url);
              resolve(webp);
            };
            im.src = url;
          });
        });
    }

    function makeStatusImage(offer, card, btn) {
      var old = btn.textContent;
      btn.disabled = true;
      btn.textContent = '⏳ عم تجهز الصورة...';
      var job = offer.approvedImageUrl
        ? approvedImageBlob(offer).then(function (blob) {
            return shareBlob(blob, offer,
              blob.type === 'image/webp' ? 'webp' : 'jpg');
          })
        : loadProductImage(card).then(function (img) {
            return shareCanvas(drawImage(offer, card, img), offer);
          });
      job.then(function (ok) {
        btn.disabled = false;
        btn.textContent = old;
        toast(ok ? '📸 صورة الحالة جاهزة' :
          'ما قدرت جهز الصورة، جرّب مرة تانية');
      }).catch(function () {
        btn.disabled = false;
        btn.textContent = old;
        toast('ما قدرت جهز الصورة، جرّب مرة تانية');
      });
    }

    function apply() {
      try {
        var isRep = repMode();
        document.querySelectorAll('.synergy-status-btn')
          .forEach(function (b) { if (!isRep) b.remove(); });
        if (!isRep) return;
        var targets = [];
        document.querySelectorAll('.product-card .card-title')
          .forEach(function (t) { targets.push(t); });
        document.querySelectorAll(
          '[class*="lightbox"] h1,[class*="lightbox"] h2,' +
          '[id*="detail" i] h1,[id*="detail" i] h2,' +
          '[class*="detail"] h1,[class*="detail"] h2')
          .forEach(function (t) {
            if (targets.indexOf(t) === -1 &&
                productForTitle((t.textContent || '').trim())) {
              targets.push(t);
            }
          });
        targets.forEach(function (t) {
          var title = (t.textContent || '').trim();
          if (!title) return;
          var offer = null;
          OFFERS.forEach(function (o) {
            if (!offer && o.match(title)) offer = o;
          });
          var card = t.closest('.product-card') ||
            t.closest('[class*="lightbox"],[id*="detail" i],' +
              '[class*="detail"],.modal') || t.parentNode;
          var host = t.parentNode;
          if (!host) return;
          /* Bug fix 2026-12-16 «كل عيادتهم كومبو»: cards/lightbox
             DOM is reused for other products, so a button created
             for combo stayed with its old closure and gave the
             combo image for every product. Replace stale buttons
             whose title no longer matches, and re-read the title
             at click time below. Approved combo image ONLY when
             current title is combo 44.5. */
          var existing = host.querySelector(
            ':scope > .synergy-status-btn');
          if (existing) {
            if (existing.dataset.title === title) {
              if (!existing.dataset.styled) { existing.dataset.styled = '1';
              existing.style.cssText =
                'display:inline-flex;align-items:center;' +
                'justify-content:center;width:auto;max-width:100%;' +
                'height:36px;min-height:36px;max-height:44px;' +
                'margin:6px 0 2px;padding:4px 12px;' +
                'white-space:nowrap;border:1px solid #128c4a;' +
                'border-radius:999px;background:#e9f9ef;' +
                'color:#063d1e;cursor:pointer;text-align:center;' +
                'font-weight:700;font-size:0.82rem;line-height:1'; }
              return;
            }
            existing.remove();
          }
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'synergy-status-btn';
          btn.textContent = '📸 صورة حالة واتساب';
          btn.style.cssText = 'display:inline-flex;align-items:center;' +
            'justify-content:center;width:auto;max-width:100%;' +
            'height:36px;min-height:36px;max-height:44px;' +
            'margin:6px 0 2px;padding:4px 12px;white-space:nowrap;' +
            'border:1px solid #128c4a;border-radius:999px;' +
            'background:#e9f9ef;color:#063d1e;cursor:pointer;' +
            'text-align:center;font-weight:700;font-size:0.82rem;' +
            'line-height:1';
          btn.dataset.title = title; btn.dataset.styled = '1';
          btn.addEventListener('click', function (ev) {
            ev.preventDefault();
            ev.stopPropagation();
            /* Re-read CURRENT product at click time — never trust
               the closure from when the button was created. */
            var curTitle = (t.textContent || '').trim() || title;
            var curCard = t.closest('.product-card') ||
              t.closest('[class*="lightbox"],[id*="detail" i],' +
                '[class*="detail"],.modal') || card;
            var curOffer = null;
            OFFERS.forEach(function (o) {
              if (!curOffer && o.match(curTitle)) curOffer = o;
            });
            if (curOffer && curOffer.approvedImageUrl) {
              makeStatusImage(curOffer, curCard, btn);
            } else {
              makeProductStatus(productForTitle(curTitle), curTitle,
                curCard, btn);
            }
          });
          var anchor = card && card.querySelector(
            '.card-hero-image-stage');
          if (anchor && anchor.nextSibling) {
            host.insertBefore(btn, anchor.nextSibling);
          } else if (anchor) {
            host.appendChild(btn);
          } else {
            host.insertBefore(btn, t.nextSibling);
          }
        });
      } catch (_) { /* never break the storefront */ }
    }

    var timer = null;
    function schedule() {
      if (timer) clearTimeout(timer);
      timer = setTimeout(apply, 400);
    }
    function start() {
      apply();
      try {
        if (window.MutationObserver && document.body) {
          /* v184: customers never trigger page scans; only
             rep-mode page changes and mode flips schedule. */
          new MutationObserver(function () {
            if (repMode()) schedule();
          }).observe(document.body, {
            childList: true, subtree: true
          });
          new MutationObserver(schedule).observe(document.body, {
            attributes: true, attributeFilter: ['class']
          });
        }
      } catch (_) {}
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', start);
    } else {
      start();
    }
    window.__synergyStatusImageApply = apply;
  } catch (_) { /* never break the storefront */ }
})();
/* === WhatsApp status offer image end === */



/* === cart drawer (v244, owner approved preview 2026-12-21) ===
   Owner: «ال يو اي تبع سلة كتير بشع» then approved the new
   preview («يعني هي احلا») with two decisions: cart total
   stays in USD («بالون سلة ضل بالدولار») and the name is
   asked in its own window on the send tap («ينزل يسال عن
   اسمو بنافذة لحال متل زر الحفظ») — so there is NO name
   field inside the cart; the template name box node is
   removed at root below (rep save/phone/edit-indicator are
   moved out first, save prompts for a name separately).
   White bottom sheet, «سلة الطلب» + items badge + subtitle,
   one card per item (real thumb, name, pack/unit price,
   USD line total, −/qty/+ pill with the number visible),
   green USD total box, big green «إرسال الطلبية واتساب»,
   outlined «متابعة التسوق», quiet red «تصفير السلة».
   «إرسال نص» stays removed (2026-12-17); «معاينة الفاتورة»
   and «حفظ بالسجل» rep-only. Names/prices/hidden items
   untouched. */
(function () {
  'use strict';
  try {
    if (window.__synergyCartTidy) return;
    window.__synergyCartTidy = true;

    function injectStyles() {
      if (document.getElementById('synergyCartTidyStyles')) return;
      var st = document.createElement('style');
      st.id = 'synergyCartTidyStyles';
      st.textContent = [
        '#quickCartDrawer .bottom-sheet-box{max-height:92dvh !important;border-radius:28px 28px 0 0 !important;background:var(--bg-body) !important}',
        '#quickCartDrawer .bottom-sheet-drag-handle{width:44px !important;height:5px !important;border-radius:99px !important;background:var(--border-color) !important;margin:10px auto 2px !important;flex:0 0 auto !important}',
        '#quickCartDrawer .bottom-sheet-header{padding:10px 18px 8px !important;border-bottom:none !important;align-items:flex-start !important;gap:10px !important}',
        '#quickCartDrawer .synergy-cart-title{font-size:1.45rem !important;font-weight:900 !important;line-height:1.25 !important;white-space:nowrap;display:inline-block !important;vertical-align:middle}',
        '#quickCartDrawer .synergy-cart-badge{display:inline-block !important;vertical-align:middle;margin-inline-start:8px;padding:3px 11px;border-radius:99px;background:var(--success-light,rgba(22,185,129,.14)) !important;color:var(--success) !important;font-size:.8rem !important;font-weight:900 !important;white-space:nowrap}',
        '#quickCartDrawer .synergy-cart-subtitle{font-size:.86rem !important;font-weight:700 !important;color:var(--text-secondary) !important;margin-top:3px;line-height:1.5}',
        '#quickCartDrawer .synergy-cart-counts{display:none !important}',
        '#quickCartDrawer .synergy-cart-close{display:inline-flex !important;align-items:center !important;justify-content:center !important;line-height:1 !important;width:40px !important;height:40px !important;min-width:40px !important;padding:0 !important;border-radius:50% !important;background:var(--bg-card) !important;border:1px solid var(--border-color) !important;box-shadow:none !important;font-size:1rem !important;color:var(--text-primary) !important}',
        /* v276: modal ✕ buttons share .btn-action-base (inline-flex,
           no centering), so in RTL the glyph sat on the start edge
           and clipped; center it at the one shared layer. */
        '.modal-top .btn-action-base{justify-content:center !important;line-height:1 !important}',
        '#quickCartDrawer .bottom-sheet-content{padding:8px 16px 12px !important;gap:10px !important;min-height:0 !important}',
        '#quickCartDrawer .drawer-item-row{background:var(--bg-card) !important;border:1px solid var(--border-color) !important;border-radius:18px !important;padding:12px !important;box-shadow:none !important;align-items:stretch !important;gap:10px !important}',
        '#quickCartDrawer .drawer-item-info{display:flex !important;gap:10px !important;flex:1 1 auto !important;min-width:0 !important;align-items:flex-start !important}',
        '#quickCartDrawer .drawer-item-thumb{width:58px !important;height:58px !important;flex:0 0 58px !important;border-radius:14px !important;border:1px solid var(--border-color) !important;object-fit:contain !important;background:#fff !important;padding:2px !important}',
        '#quickCartDrawer .drawer-item-details{min-width:0 !important;flex:1 1 auto !important}',
        '#quickCartDrawer .drawer-item-title{font-size:.98rem !important;font-weight:900 !important;line-height:1.4 !important;white-space:normal !important;overflow:visible !important;text-overflow:clip !important}',
        '#quickCartDrawer .drawer-item-sub{font-size:.8rem !important;line-height:1.6 !important;color:var(--text-secondary) !important}',
        '#quickCartDrawer .drawer-item-sub .usd-inline{font-size:.95rem !important;color:var(--success) !important;font-weight:900 !important;direction:ltr;unicode-bidi:embed;white-space:nowrap !important}',
        '#quickCartDrawer .drawer-item-controls{display:flex !important;flex-direction:column !important;justify-content:space-between !important;align-items:flex-end !important;gap:8px !important;flex:0 0 auto !important}',
        '#quickCartDrawer .btn-unit-mode{padding:4px 9px !important;border-radius:99px !important;font-size:.72rem !important}',
        '#quickCartDrawer .drawer-item-controls .btn-stepper{width:36px !important;height:36px !important;min-width:36px !important;border-radius:50% !important;background:var(--bg-card) !important;border:1.5px solid var(--border-color) !important;color:var(--success) !important;font-size:1.15rem !important;box-shadow:none !important}',
        '#quickCartDrawer .drawer-item-controls span{min-width:38px !important;max-width:100% !important;overflow-wrap:anywhere !important;text-align:center !important;font-size:1rem !important;font-weight:900 !important}',
        '#quickCartDrawer .bottom-sheet-footer{display:flex !important;flex-direction:column !important;gap:10px !important;padding:10px 16px calc(14px + env(safe-area-inset-bottom,0px)) !important;border-top:none !important;background:transparent !important}',
        '#quickCartDrawer .synergy-cart-total{display:flex !important;flex-wrap:wrap !important;justify-content:space-between !important;align-items:center !important;gap:10px !important;border:1px solid rgba(22,185,129,.4) !important;background:rgba(22,185,129,.12) !important;border-radius:18px !important;padding:15px 16px !important;margin:0 !important;box-shadow:none !important;font-size:1rem !important;font-weight:900 !important}',
        '#quickCartDrawer #drawerTotalUSD{flex:0 1 auto !important;min-width:0 !important;white-space:nowrap !important;font-size:clamp(.95rem,4.8vw,1.5rem) !important;font-weight:900 !important;color:var(--success) !important;direction:ltr;unicode-bidi:embed}',
        '#quickCartDrawer #drawerTotalSYP{display:none !important}',
        '#quickCartDrawer .synergy-cart-line-syp{display:none !important}',
        '#quickCartDrawer .synergy-cart-save{width:100% !important;min-height:44px !important;padding:8px 12px !important;border-radius:14px !important;background:var(--bg-card) !important;border:1px solid var(--border-color) !important;box-shadow:none !important;font-size:.88rem !important;font-weight:800 !important;color:var(--text-primary) !important;order:4}',
        'body.customer-mode #quickCartDrawer .synergy-cart-save{display:none !important}',
        '#quickCartDrawer .synergy-order-area-wrap{display:none !important}',
        '#quickCartDrawer .synergy-cart-primary{display:flex !important;align-items:center !important;justify-content:center !important;gap:10px !important;width:100% !important;min-height:58px !important;padding:14px 18px !important;border-radius:16px !important;background:#16a34a !important;background-image:none !important;color:#fff !important;border:none !important;box-shadow:0 8px 24px rgba(22,163,74,.35) !important;font-size:1.12rem !important;font-weight:900 !important;cursor:pointer !important}',
        '#quickCartDrawer .synergy-cart-primary svg{width:26px !important;height:26px !important;flex:0 0 auto !important}',
        '#quickCartDrawer .synergy-cart-secondary{display:block !important;flex:1 1 auto !important;order:1;min-height:50px !important;border-radius:14px !important;background:var(--bg-card) !important;background-image:none !important;border:1.5px solid var(--border-color) !important;box-shadow:none !important;font-weight:900 !important;color:var(--text-primary) !important}',
        '#quickCartDrawer .synergy-cart-quiet{background:transparent !important;background-image:none !important;border:none !important;box-shadow:none !important;font-weight:900 !important;min-height:50px !important;padding:10px 8px !important}',
        '#quickCartDrawer .synergy-cart-clear{color:#dc2626 !important;flex:0 1 auto !important;order:2}',
        'body.dark-theme #quickCartDrawer .synergy-cart-clear{color:#fca5a5 !important}',
        '#quickCartDrawer .synergy-cart-removed{display:none !important}',
        '#bulkReorderBar{top:auto !important;bottom:calc(84px + env(safe-area-inset-bottom,0px)) !important;left:calc(10px + var(--synergy-safe-left,env(safe-area-inset-left,0px))) !important;right:calc(10px + var(--synergy-safe-right,env(safe-area-inset-right,0px))) !important}',
        /* Owner 2026-12-17 + v244 2026-12-21: cart total and
           lines stay USD («بالون سلة ضل بالدولار»); catalog
           cards stay SYP. Scoped to drawer, cart bar, invoice. */
        '#quickCartDrawer .cart-syp-total,#quickCartDrawer .price-syp-val,#quickCartDrawer .box-syp-val{display:none !important}',
        '#mainCartFloatingBar .cart-syp-total{display:none !important}',
        '.inv-table .price-syp-val,.inv-table .box-syp-val,.inv-totals-box .price-syp-val,.inv-totals-box .box-syp-val{display:none !important}'
      ].join('\n');
      (document.head || document.documentElement).appendChild(st);
    }

    function cleanText(el) {
      return String(el && el.textContent || '')
        .replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF\uFE0F]/gu, '')
        .replace(/\s+/g, ' ').trim();
    }
    function smallestWith(drawer, needle, extra) {
      var best = null;
      drawer.querySelectorAll('h1,h2,h3,h4,div,span,p,label').forEach(function (el) {
        var t = cleanText(el);
        if (t.indexOf(needle) === -1) return;
        if (extra && t.indexOf(extra) === -1) return;
        if (!best || t.length < cleanText(best).length) best = el;
      });
      return best;
    }
    function setText(el, text) {
      if (el && String(el.textContent || '').trim() !== text) {
        el.textContent = text;
      }
    }
    /* USD-only cart/invoice (owner 2026-12-17): remove SYP
       amounts from text nodes inside the given root only.
       Catalog cards are never passed here, so their SYP
       prices stay untouched. */
    var SYP_AMOUNT = /\s*\(\s*[\d,٬]+\s*(?:ل\.س|ليرة(?:\s*سورية)?)\s*\)|\s*[|·/]\s*[\d,٬]+\s*(?:ل\.س|ليرة(?:\s*سورية)?)|[\d,٬]+\s*(?:ل\.س|ليرة(?:\s*سورية)?)/g;
    function stripSypText(root, isInvoice) {
      if (!root || !document.createTreeWalker) return;
      var walker = document.createTreeWalker(root, 4 /* text */);
      var nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      nodes.forEach(function (n) {
        /* v245 owner: hide-USD is local-only and hides even the
           cart balloon/total, showing SYP instead. Cart SYP
           total nodes are preserved here and shown/hidden by
           the single html.synergy-hide-usd state; invoice SYP
           stripping is unchanged. */
        if (n.parentElement && n.parentElement.closest &&
            n.parentElement.closest(
              '#hubTotalSYP,#drawerTotalSYP,.synergy-cart-line-syp')) return;
        if (n.nodeValue && /ل\.س|ليرة/.test(n.nodeValue)) {
          var cleaned = n.nodeValue.replace(SYP_AMOUNT, '')
            .replace(/\s{2,}/g, ' ');
          if (cleaned !== n.nodeValue) n.nodeValue = cleaned;
        }
      });
      /* Leaf elements left holding only a SYP label/amount:
         remove the node so no SYP text reaches the HD image. */
      root.querySelectorAll('div,span,td,b,small').forEach(function (el) {
        var t = el.textContent || '';
        if (!el.children.length &&
            (/^\s*(?:المجموع\s*)?(?:ل\.س|ليرة(?:\s*سورية)?)\s*$/.test(t) ||
             /* invoice only: SYP total line left as bare label
                (the cart total label must stay) */
             (isInvoice && /^\s*المجموع\s*:?\s*$/.test(t)))) {
          el.remove();
        }
      });
    }
    function stripInvoiceSyp() {
      document.querySelectorAll(
        '.inv-table,.inv-totals-box,.history-invoice-img-wrap'
      ).forEach(function (el) { stripSypText(el, true); });
    }
    var COUNTS_RE =
      /^[\d,٬]+\s*(?:أصناف|صنف)\s*[|·]\s*[\d,٬]+\s*قطعة$/;
    function removeCounts(root) {
      if (!root) return;
      var found = [];
      root.querySelectorAll('div,span,p,small,label').forEach(
        function (el) {
          if (el.classList.contains('synergy-cart-counts') ||
              COUNTS_RE.test(cleanText(el))) found.push(el);
        });
      /* Keep only the smallest matches so a wrapper holding
         other cart content is never cleared. */
      found.filter(function (el) {
        return !found.some(function (other) {
          return other !== el && el.contains(other);
        });
      }).forEach(function (el) {
        el.classList.add('synergy-cart-counts',
          'synergy-cart-removed');
        el.setAttribute('aria-hidden', 'true');
        if (el.textContent) el.textContent = '';
      });
    }

    var applying = false;
    function tidy() {
      if (applying) return;
      var drawer = document.getElementById('quickCartDrawer');
      if (!drawer) return;
      applying = true;
      try {
        injectStyles();
        drawer.classList.add('synergy-cart-tidy');

        var title = smallestWith(drawer, 'القطع والكميات') ||
          drawer.querySelector('.synergy-cart-title');
        if (title) {
          title.classList.add('synergy-cart-title');
          setText(title, 'سلة الطلب');
          /* v244 approved preview: items badge beside the
             title + review subtitle; template ✅ icon removed. */
          var header = drawer.querySelector('.bottom-sheet-header');
          if (header) {
            var icon = header.querySelector('span');
            if (icon && cleanText(icon) === '' &&
                icon.textContent.indexOf('✅') !== -1) icon.remove();
          }
          var badge = drawer.querySelector('.synergy-cart-badge');
          if (!badge) {
            badge = document.createElement('span');
            badge.className = 'synergy-cart-badge';
            title.parentNode.insertBefore(badge, title.nextSibling);
          }
          var nItems = drawer.querySelectorAll('.drawer-item-row').length;
          setText(badge, nItems === 0 ? 'فارغة'
            : nItems + ' ' + (nItems === 1 ? 'مادة' : 'مواد'));
          if (!drawer.querySelector('.synergy-cart-subtitle')) {
            var sub = document.createElement('div');
            sub.className = 'synergy-cart-subtitle';
            sub.textContent = 'راجع طلبك، واكتب الاسم قبل الإرسال';
            title.parentNode.appendChild(sub);
          }
        }
        /* v244 owner: no name field inside the cart — remove
           the template name box node at root (not hidden).
           Rep save button, phone fields and the edit indicator
           move out first; rep save then prompts for the name
           in its own window, customer send asks «شو اسمك؟». */
        var nameBox = drawer.querySelector('.order-name-box');
        if (nameBox) {
          var footer0 = drawer.querySelector('.bottom-sheet-footer');
          var saveBtn0 = nameBox.querySelector('#btnSaveOrderLog');
          if (saveBtn0 && footer0) footer0.appendChild(saveBtn0);
          var phoneWrap0 = nameBox.querySelector('.synergy-rep-save-fields');
          if (phoneWrap0 && footer0) footer0.appendChild(phoneWrap0);
          var indicator0 = nameBox.querySelector('#activeOrderEditIndicator');
          if (indicator0 && title && title.parentNode) {
            title.parentNode.appendChild(indicator0);
          }
          nameBox.remove();
        }
        /* Owner 2026-12-17: items/pieces counter cancelled.
           Remove the counts line under the title (and the same
           counter if the floating bar ever shows it). Item
           quantities and their +/− buttons are untouched: only
           an element whose whole text is the counter pattern
           («N أصناف | N قطعة») is cleared. Re-applied on every
           re-render via the drawer observer. */
        removeCounts(drawer);
        removeCounts(document.getElementById('mainCartFloatingBar'));


        var total = smallestWith(drawer, 'مجموع الكمية المختارة') ||
          drawer.querySelector('.synergy-cart-total');
        if (total) {
          var box = total;
          for (var i = 0; i < 3 && box.parentElement &&
               cleanText(box).indexOf('$') === -1; i++) {
            box = box.parentElement;
          }
          box.classList.add('synergy-cart-total');
          if (cleanText(total).indexOf('مجموع الكمية المختارة') !== -1) {
            total.childNodes.forEach(function (n) {
              if (n.nodeType === 3 &&
                  n.textContent.indexOf('مجموع الكمية المختارة') !== -1) {
                n.textContent = n.textContent
                  .replace('مجموع الكمية المختارة', 'المجموع');
              }
            });
            if (cleanText(total).indexOf('مجموع الكمية المختارة') !== -1) {
              setText(total, cleanText(total)
                .replace('مجموع الكمية المختارة', 'المجموع'));
            }
          }
        }

        drawer.querySelectorAll('button,a,[role="button"]')
          .forEach(function (btn) {
            var t = cleanText(btn);
            if (!t && !btn.dataset.synergyInvoicePreview) return;
            if (btn.dataset.synergyInvoicePreview ||
                t.indexOf('معاينة الفاتورة') !== -1) {
              btn.dataset.synergyInvoicePreview = '1';
              if (document.body.classList.contains('customer-mode')) {
                btn.classList.add('synergy-cart-removed');
                btn.setAttribute('aria-hidden', 'true');
                try { btn.disabled = true; } catch (_) {}
                btn.textContent = '';
              } else {
                btn.classList.remove('synergy-cart-removed');
                btn.removeAttribute('aria-hidden');
                try { btn.disabled = false; } catch (_) {}
                if (!btn.textContent.trim())
                  btn.textContent = '📄 معاينة الفاتورة';
              }
            } else if (t.indexOf('إرسال نص') !== -1) {
              /* Owner: both cancelled (2026-12-17). Hide + disable
                 + clear so they are gone for customers and never
                 fire; the node stays so page code referencing it
                 cannot break. Re-applied on every re-render. */
              btn.classList.add('synergy-cart-removed');
              btn.setAttribute('aria-hidden', 'true');
              try { btn.disabled = true; } catch (_) {}
              btn.textContent = '';
            } else if (t.indexOf('إرسال الفاتورة') !== -1 ||
                t.indexOf('إرسال الطلب') !== -1 ||
                btn.classList.contains('synergy-cart-primary')) {
              /* Owner 2026-12-17: send button was not clear.
                 Same HD-invoice WhatsApp action, only clearer:
                 big green sticky full-width button, bold label
                 «إرسال الطلب واتساب» + WhatsApp icon. */
              btn.classList.add('synergy-cart-primary');
              /* v352: unify with the name-modal send button
                 (v351) — drawer send also shows the actual item
                 count, both modes, never an amount (customer
                 total stays hidden, rep total stays in place). */
              var sendN = drawer.querySelectorAll(
                '.drawer-item-row').length;
              try {
                if (typeof currentProducts !== 'undefined' &&
                    Array.isArray(currentProducts)) {
                  sendN = currentProducts.filter(function (p) {
                    return p.orderedQty > 0 && !p.isHidden;
                  }).length;
                }
              } catch (_) {}
              var sendLabel = 'إرسال الطلبية واتساب' + (sendN
                ? ' (' + (sendN === 1 ? 'مادة واحدة'
                  : sendN === 2 ? 'مادتين' : sendN + ' مواد') + ')'
                : '');
              btn.setAttribute('aria-label', sendLabel);
              if (t.indexOf('إرسال الطلبية') === -1 ||
                  !btn.querySelector('svg')) {
                btn.innerHTML =
                  '<svg viewBox="0 0 24 24" aria-hidden="true" ' +
                  'focusable="false"><path fill="currentColor" d="' +
                  'M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 ' +
                  '1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01' +
                  'c5.46 0 9.9-4.45 9.9-9.91 0-2.65-1.03-5.14-2.9-7.01' +
                  'A9.83 9.83 0 0 0 12.04 2zm0 18.13a8.2 8.2 0 0 1-4.19-' +
                  '1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-' +
                  '1.26-4.38c0-4.54 3.7-8.24 8.25-8.24 2.2 0 4.27.86 ' +
                  '5.82 2.42a8.18 8.18 0 0 1 2.41 5.83c0 4.54-3.7 8.23-' +
                  '8.24 8.23zm4.52-6.16c-.25-.13-1.47-.72-1.69-.81-.23-' +
                  '.08-.39-.12-.56.13-.16.24-.64.8-.78.97-.14.16-.29.' +
                  '18-.54.06-.25-.13-1.05-.39-1.99-1.23-.74-.66-1.23-' +
                  '1.47-1.38-1.72-.14-.25-.01-.38.11-.51.11-.11.25-.29' +
                  '.37-.43.12-.15.16-.25.25-.41.08-.17.04-.31-.02-.43' +
                  '-.06-.13-.56-1.35-.77-1.84-.2-.48-.41-.42-.56-.43' +
                  'h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07' +
                  's.88 2.4 1.01 2.56c.12.17 1.74 2.66 4.22 3.73.59.' +
                  '26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 ' +
                  '1.47-.6 1.68-1.18.21-.58.21-1.07.14-1.18-.06-.1-' +
                  '.22-.16-.47-.28z"/></svg>' +
                  '<span></span>';
              }
              var sendSpan = btn.querySelector('span');
              if (sendSpan) setText(sendSpan, sendLabel);
              if (btn.parentElement) {
                btn.parentElement.style.margin = '0';
              }
            } else if (t.indexOf('حفظ بالسجل') !== -1) {
              btn.classList.add('synergy-cart-save');
              setText(btn, 'حفظ بالسجل');
            } else if (t === 'متابعة' || t.indexOf('متابعة التسوق') !== -1) {
              btn.classList.add('synergy-cart-secondary');
              btn.classList.remove('synergy-cart-quiet');
              setText(btn, 'متابعة التسوق');
            } else if (t.indexOf('تصفير') !== -1) {
              btn.classList.add('synergy-cart-quiet', 'synergy-cart-clear');
              setText(btn, 'تصفير السلة');
            } else if (t.indexOf('إغلاق') !== -1) {
              btn.classList.add('synergy-cart-close');
              btn.setAttribute('aria-label', 'إغلاق');
              setText(btn, '×');
            }
          });

        /* Tag each line's SYP total so local hide-USD can swap
           the cart lines/total to SYP (v245); default USD only. */
        drawer.querySelectorAll('.drawer-item-sub > span').forEach(
          function (sp) {
            if (/ل\.س|ليرة/.test(sp.textContent || '') &&
                !sp.classList.contains('synergy-cart-line-syp')) {
              sp.classList.add('synergy-cart-line-syp');
            }
          });
        stripSypText(drawer);
        stripSypText(document.getElementById('mainCartFloatingBar'));
        stripInvoiceSyp();
      } catch (_) { /* presentation only — never break ordering */ }
      finally { applying = false; }
    }

    var scheduled = false;
    function schedule() {
      if (scheduled) return;
      scheduled = true;
      var run = function () { scheduled = false; tidy(); };
      if ('requestAnimationFrame' in window) {
        requestAnimationFrame(run);
      } else { setTimeout(run, 16); }
    }

    /* Strip SYP from the invoice DOM synchronously before the
       HD canvas render captures it (the invoice image shares
       this DOM), whenever the renderer appears. */
    function wrapInvoiceRender() {
      if (typeof window.renderInvoiceToCanvasAsync !== 'function' ||
          window.renderInvoiceToCanvasAsync.__synergyUsdOnly) return;
      var orig = window.renderInvoiceToCanvasAsync;
      var wrapped = function () {
        try { stripInvoiceSyp(); } catch (_) {}
        return orig.apply(this, arguments);
      };
      wrapped.__synergyUsdOnly = true;
      window.renderInvoiceToCanvasAsync = wrapped;
    }
    function start() {
      tidy();
      wrapInvoiceRender();
      var drawer = document.getElementById('quickCartDrawer');
      if (drawer && 'MutationObserver' in window) {
        new MutationObserver(schedule).observe(drawer, {
          childList: true, characterData: true, subtree: true
        });
        if (document.body) {
          /* 18:35: only added invoice/preview nodes are stripped;
             browsing/search/quantity taps schedule nothing. Roots
             are deduped in a Set (signature), 400ms debounce kept,
             and stripping text inside a root cannot retrigger a
             page scan (added text nodes are ignored here). Full
             stripInvoiceSyp still runs in tidy()/before HD render. */
          var __stripT = null;
          var __stripRoots = ('Set' in window) ? new Set() : null;
          var INV_SEL = '.inv-table,.inv-totals-box,' +
            '.history-invoice-img-wrap';
          var queueStrip = function () {
            if (__stripT) return;
            __stripT = setTimeout(function () {
              __stripT = null;
              if (window.__synergyModalBusy &&
                  window.__synergyModalBusy()) {
                queueStrip();
                return;
              }
              var roots = __stripRoots
                ? Array.from(__stripRoots) : [];
              if (__stripRoots) __stripRoots.clear();
              roots.forEach(function (root) {
                if (root && root.isConnected !== false) {
                  stripSypText(root, true);
                }
              });
            }, 400);
          };
          new MutationObserver(function (mutations) {
            var found = false;
            mutations.forEach(function (m) {
              Array.prototype.forEach.call(m.addedNodes || [],
                function (n) {
                  if (n.nodeType !== 1) return;
                  var hit = false;
                  if (n.matches && n.matches(INV_SEL)) {
                    if (__stripRoots) __stripRoots.add(n);
                    hit = true;
                  }
                  if (n.querySelectorAll) {
                    n.querySelectorAll(INV_SEL).forEach(
                      function (el) {
                        if (__stripRoots) __stripRoots.add(el);
                        hit = true;
                      });
                  }
                  if (!hit && n.closest) {
                    var host = n.closest(INV_SEL);
                    if (host) {
                      if (__stripRoots) __stripRoots.add(host);
                      hit = true;
                    }
                  }
                  if (hit) found = true;
                });
            });
            if (!found) return;
            wrapInvoiceRender();
            queueStrip();
          }).observe(document.body, {
            childList: true, subtree: true
          });
        }
        return true;
      }
      return false;
    }
    if (!start()) {
      var tries = 0;
      var timer = setInterval(function () {
        if (start() || ++tries > 60) clearInterval(timer);
      }, 500);
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', schedule);
    }
    window.__synergyCartTidyRun = tidy;
    window.__synergyUsdOnly = {
      stripSypText: stripSypText,
      stripInvoiceSyp: stripInvoiceSyp
    };
  } catch (_) { /* never break the storefront */ }
})();
/* === cart drawer tidy end === */

/* === order-log mobile simplify v51 (owner approved 2026-12-17) ===
   «كتير معجوقة على الجوال... زرار كتير على الفاضي» + «تصرف».
   Preview approved: summary 2 lines (renderSummary above),
   tabs الحالي/تم الطلب + search visible, one big ✅ تم الطلب
   on unfinished orders, finished orders no visible buttons,
   per-order actions behind tap (inside declutter above),
   rare tools behind one ⋯, sync line small «متزامن HH:MM».
   Rep mode ONLY (isCustomerMode===false): customer DOM/CSS
   untouched. Functions untouched, no auto-reload. */
(function () {
  try {
    function repMode() {
      try {
        return typeof isCustomerMode !== 'undefined' &&
          isCustomerMode === false;
      } catch (_) { return false; }
    }
    function injectStyle() {
      if (document.getElementById('synergyLogV51Style')) return;
      var st = document.createElement('style');
      st.id = 'synergyLogV51Style';
      st.textContent = [
        /* rare tools hidden until ⋯ opened */
        '#orderHistoryModal:not(.synergy-tools-open) #orderHistoryPeriodFilterBar,' +
        '#orderHistoryModal:not(.synergy-tools-open) #orderHistoryCompanySummaryBox,' +
        '#orderHistoryModal:not(.synergy-tools-open) #orderHistoryListSummaryBanner,' +
        '#orderHistoryModal:not(.synergy-tools-open) #btnExportHistoryCSV,' +
        '#orderHistoryModal:not(.synergy-tools-open) #btnCopyHistoryListSummary,' +
        '#orderHistoryModal:not(.synergy-tools-open) #btnClearHistoryList,' +
        '#orderHistoryModal:not(.synergy-tools-open) #btnToggleTodaySummary,' +
        '#orderHistoryModal:not(.synergy-tools-open) button[onclick*="saveCurrentOrderFromHistoryModal"]' +
        '{display:none !important}',
        '#orderHistoryModal #orderHistorySubtitle{display:none !important}',
        '.synergy-log-tools-btn{min-height:40px !important;min-width:44px;border:0;border-radius:12px;background:rgba(148,163,184,.18);color:inherit;font:inherit;font-weight:900;cursor:pointer;padding:6px 12px}',
        /* tabs as two clear chips */
        '#orderHistoryModal .history-tabs-switcher{display:flex !important;gap:6px !important;margin:8px 0 !important}',
        '#orderHistoryModal .history-tab-btn{flex:1 !important;min-height:46px !important;border-radius:999px !important;font-weight:900 !important}',
        /* search roomy */
        '#orderHistoryModal #orderHistorySearchInput{width:100% !important;min-height:48px !important;border-radius:12px !important;font-size:1rem !important;margin:4px 0 8px !important;box-sizing:border-box}',
        /* one big done button, unfinished orders only */
        '#orderHistoryListContainer .synergy-done-big{display:flex !important;width:100% !important;min-height:52px !important;align-items:center;justify-content:center;background:#059669 !important;color:#fff !important;border:0 !important;border-radius:14px !important;font-size:1.05rem !important;font-weight:900 !important;margin-top:10px !important}',
        '#orderHistoryModal .synergy-log-hint{text-align:center !important;font-size:.75rem !important;opacity:.75}',
        '#orderHistoryModal #synergyHistSyncStatus{text-align:center !important;font-size:.72rem !important;opacity:.7;padding:4px !important}',
        '#orderHistoryModal.active{display:flex !important;visibility:visible !important;opacity:1 !important}',
        '@media (max-width:640px){#orderHistoryModal .modal-box{max-width:96vw !important;max-height:94vh !important}' +
        '#orderHistoryModalIcon{display:none !important}}',
        /* v52/v53 owner approved: phone exactly 2/row, big image so customer sees it; tablet 3/4 untouched.
           v53: shell 132px rule body.customer-mode .catalog-grid:not.. .card-hero (0,5,1) and
           card-size-custom rules (0,5,1)/(0,6,1) beat v52 selectors, so cards never grew on device.
           Selectors below outrank every shell combo (customer/rep x custom-size on/off). */
        '@media (max-width:640px){html body .catalog-grid:not(.xl-feed-view):not(.list-view){grid-template-columns:repeat(2,minmax(0,1fr)) !important;gap:6px !important;padding:6px !important;width:100% !important;max-width:none !important;box-sizing:border-box !important}' +
        'html body .catalog-grid:not(.xl-feed-view):not(.list-view) .product-card .card-hero-image-stage,' +
        'html body.card-size-custom .catalog-grid:not(.xl-feed-view):not(.list-view) .product-card .card-hero-image-stage,' +
        'html body.card-size-custom.customer-mode .catalog-grid:not(.xl-feed-view):not(.list-view) .product-card .card-hero-image-stage' +
        '{width:100% !important;padding:0 !important}' +
        'html body .catalog-grid:not(.xl-feed-view):not(.list-view) .product-card .card-hero-image-stage .product-hero-img{height:100% !important;width:100% !important;object-fit:contain !important}' +
        '}',
        /* v55 owner «قلنالك 2 وكبار»: photo device is tablet-width and still
           showed 3/row because v52-v54 guard was phone-only (<=640) while the
           older tablet guard forces 3 cols 641-899 / 4 cols 900-1400.
           Now exactly 2/row + big image on phone AND tablet (<=1200);
           desktop >1200 untouched. Inline guard below is primary. */
        '@media (min-width:641px) and (max-width:1200px){html body .catalog-grid:not(.xl-feed-view):not(.list-view){grid-template-columns:repeat(2,minmax(0,1fr)) !important;gap:6px !important;padding:6px !important;width:100% !important;max-width:none !important;box-sizing:border-box !important}' +
        'html body .catalog-grid:not(.xl-feed-view):not(.list-view) .product-card .card-hero-image-stage,' +
        'html body.card-size-custom .catalog-grid:not(.xl-feed-view):not(.list-view) .product-card .card-hero-image-stage,' +
        'html body.card-size-custom.customer-mode .catalog-grid:not(.xl-feed-view):not(.list-view) .product-card .card-hero-image-stage' +
        '{width:100% !important;padding:0 !important}' +
        'html body .catalog-grid:not(.xl-feed-view):not(.list-view) .product-card .card-hero-image-stage .product-hero-img{height:100% !important;width:100% !important;object-fit:contain !important}' +
        '}'
      ].join('\n');
      (document.head || document.documentElement).appendChild(st);
    }
    function shortenSync(modal) {
      var el = modal.querySelector('#synergyHistSyncStatus');
      if (!el) return;
      var t = (el.textContent || '').trim();
      /* warnings/pending stay full — never hide a sync problem */
      if (/⚠️|📴|⏳|بانتظار|ما بينزامن/.test(t)) return;
      var m = t.match(/متزامن\s*(\d{1,2}:\d{2})?/);
      /* v56: cooldown — don't fight the status writer in a
         textContent ping-pong that retriggers observers */
      if (m && t !== 'متزامن' + (m[1] ? ' ' + m[1] : '') &&
          Date.now() - (el.__synergyShortAt || 0) > 10000) {
        el.__synergyShortAt = Date.now();
        el.textContent = 'متزامن' + (m[1] ? ' ' + m[1] : '');
      }
    }
    function scan() {
      if (window.__synergyModalBusy &&
          window.__synergyModalBusy()) return;
      if (!repMode()) return;
      var modal = document.getElementById('orderHistoryModal');
      if (!modal || !modal.classList.contains('active')) return;
      injectStyle();
      if (!modal.querySelector('.synergy-log-tools-btn')) {
        var top = modal.querySelector('.modal-top');
        if (top) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'synergy-log-tools-btn';
          b.textContent = '⋯ المزيد';
          b.title = 'المزيد: فترة، تصدير، نسخ، مسح';
          b.addEventListener('click', function () {
            modal.classList.toggle('synergy-tools-open');
          });
          top.appendChild(b);
        }
      }
      shortenSync(modal);
    }
    /* v54/v55: owner device still «ما كبرت» / «لسعتو 3 صفوف... قلنالك
       2 وكبار». Photo device is tablet-width: v54 guard was phone-only
       (<=640) so tablet kept older guard's 3 cols (641-899) / 4 cols
       (900-1400). Inline !important beats every stylesheet rule, so
       phone (<=640, image 185px) AND tablet (641-1200, image 250px)
       get exactly 2/row + big image regardless of cascade/saved size.
       Desktop >1200 untouched: our inline props removed there.
       Re-applied on rerender (MutationObserver), resize, slow interval;
       style element re-injected if removed. No reload, no data. */
    function setImp(el, prop, val) {
      if (el.style.getPropertyValue(prop) !== val ||
          el.style.getPropertyPriority(prop) !== 'important') {
        el.style.setProperty(prop, val, 'important');
      }
    }
    function applyCards() {
      /* v56: log open = catalog hidden behind modal; touching
         169 cards every mutation/3s only costs reflow while
         owner flips the log. Defer until modal closes. */
      if (window.__synergyModalOpen &&
          window.__synergyModalOpen()) return;
      injectStyle();
      var phone = false, big = false;
      try {
        phone = window.matchMedia('(max-width:640px)').matches;
        big = window.matchMedia('(max-width:1200px)').matches;
      } catch (_) {
        phone = window.innerWidth <= 640;
        big = window.innerWidth <= 1200;
      }
      /* v73 owner approved preview: 2 cols phone+tablet eating
         max screen width (6px margins), square image at full
         column width, no crop (contain). */
      var gap = '6px';
      var grids = document.querySelectorAll(
        '.catalog-grid:not(.xl-feed-view):not(.list-view)');
      for (var g = 0; g < grids.length; g++) {
        var grid = grids[g];
        if (big) {
          setImp(grid, 'grid-template-columns', 'repeat(2,minmax(0,1fr))');
          setImp(grid, 'gap', gap);
          setImp(grid, 'padding', gap);
          setImp(grid, 'width', '100%');
          setImp(grid, 'max-width', 'none');
          setImp(grid, 'box-sizing', 'border-box');
          if (grid.getAttribute('data-synergy-cards') !== 'v73') grid.setAttribute('data-synergy-cards', 'v73');
        } else if (grid.getAttribute('data-synergy-cards')) {
          grid.style.removeProperty('grid-template-columns');
          grid.style.removeProperty('gap');
          grid.style.removeProperty('padding');
          grid.style.removeProperty('width');
          grid.style.removeProperty('max-width');
          grid.style.removeProperty('box-sizing');
          grid.removeAttribute('data-synergy-cards');
        }
      }
    }
    injectStyle(); /* card CSS must reach customers too; modal rules stay modal-scoped */
    applyCards();
    var queued = false;
    function queue() {
      if (queued) return; queued = true;
      window.setTimeout(function () {
        queued = false; applyCards(); scan();
      }, 150);
    }
    /* Preview 30: this guard's work only concerns the product
       grid (applyCards) and the order-log modal (scan), yet it
       observed the whole document, so every qty tap / toast /
       cart-bar change anywhere queued applyCards+scan 150ms
       later. Filter mutation batches to grid/modal changes
       (plus our style element being removed, so injectStyle
       can restore it); everything else is ignored. The 150ms
       debounce in queue() and the no-op guards in
       setImp/scan keep our own writes from retriggering a
       storm: applyCards touches style/attributes only, and
       scan's button/text writes settle in one extra pass.
       class attribute is watched so opening the log (class
       toggle, no childList change) and grid view toggles
       (xl-feed/list) are caught directly. */
    function nodeRelevant(node) {
      if (!node || node.nodeType !== 1) return false;
      if (node.id === 'synergyLogV51Style') return true;
      try {
        return node.matches('.catalog-grid,#orderHistoryModal') ||
          !!node.querySelector('.catalog-grid,#orderHistoryModal');
      } catch (_) { return false; }
    }
    function mutationsRelevant(mutations) {
      for (var i = 0; i < mutations.length; i++) {
        var m = mutations[i];
        var t = m.target;
        if (t && t.nodeType === 1) {
          if (m.type === 'attributes') {
            if (t.id === 'orderHistoryModal' ||
                (t.classList && t.classList.contains('catalog-grid'))) {
              return true;
            }
            continue;
          }
          try {
            if (t.closest &&
                t.closest('.catalog-grid,#orderHistoryModal')) {
              return true;
            }
          } catch (_) {}
        }
        var j;
        if (m.addedNodes) {
          for (j = 0; j < m.addedNodes.length; j++) {
            if (nodeRelevant(m.addedNodes[j])) return true;
          }
        }
        if (m.removedNodes) {
          for (j = 0; j < m.removedNodes.length; j++) {
            if (nodeRelevant(m.removedNodes[j])) return true;
          }
        }
      }
      return false;
    }
    try {
      new MutationObserver(function (mutations) {
        if (mutationsRelevant(mutations)) queue();
      }).observe(document.documentElement,
        { childList: true, subtree: true,
          attributes: true, attributeFilter: ['class'] });
    } catch (_) {}
    try { window.addEventListener('resize', queue); } catch (_) {}
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', queue);
    }
    window.__synergyLogV51 = { scan: scan, repMode: repMode };
    window.__synergyCardsV55 = { apply: applyCards };
    window.__synergyCardsV54 = window.__synergyCardsV55;
  } catch (_) { /* never break the storefront */ }
})();
/* === order-log mobile simplify v51 end === */

/* === order-log speed v57 (owner «ليش صار كتير بطيء السجل؟») ===
   Cause: shell renders ALL 256+ orders (each ~7 buttons) in one
   innerHTML + company breakdown over all; browser then lays out
   /paints the whole tall list on open and every scroll frame,
   while several whole-document guards rescanned every 3-4s.
   Fix (rep log only, data/counts/totals untouched):
   1) content-visibility:auto on cards — offscreen cards skip
      layout/paint until scrolled near.
   2) Show first 30 cards, «عرض المزيد» +30 per tap. Hidden
      cards stay in DOM (search/counts/banner from shell stay
      correct); day groups with no visible card hide too.
      Limit resets when list signature (count+search+tab) changes.
   3) Summary cached + log guard intervals throttled (above);
      catalog image/status scans skip while log open (above).
   No deletion, تم الطلب intact, no auto-reload. */
(function () {
  try {
    var PAGE = 30, limit = PAGE, lastSig = '';
    var st = document.createElement('style');
    st.id = 'synergyLogSpeedStyle';
    st.textContent = [
      '#orderHistoryListContainer .history-card{content-visibility:auto;contain-intrinsic-size:auto 190px}',
      '#orderHistoryListContainer .history-invoice-img-wrap{content-visibility:auto;contain-intrinsic-size:auto 420px}',
      '.synergy-log-more-cards{display:block;width:100%;min-height:52px;border:0;border-radius:14px;background:#059669;color:#fff;font:inherit;font-size:1.05rem;font-weight:900;cursor:pointer;margin:14px 0}',
      '.synergy-card-hidden57{display:none !important}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(st);
    function repMode() {
      try {
        return typeof isCustomerMode !== 'undefined' &&
          isCustomerMode === false;
      } catch (_) { return false; }
    }
    /* v420: THE filter-visible predicate for the log list —
       pager (here), done separator (here) and search summary
       (v379) all read this one scope. */
    function filterHidden420(card) {
      return card.classList.contains('syn-search416-hide') ||
        card.classList.contains('synergy-hidden370') ||
        card.classList.contains('synergy-hidden371');
    }
    window.__synergyLogFilterHidden420 = filterHidden420;
    function apply() {
      if (!repMode()) return;
      var modal = document.getElementById('orderHistoryModal');
      if (!modal || !modal.classList.contains('active')) return;
      var list = document.getElementById('orderHistoryListContainer');
      if (!list) return;
      var cards = list.querySelectorAll('.history-card');
      var search = document.getElementById('orderHistorySearchInput');
      var tab = modal.querySelector('.history-tab-btn.active,' +
        '.history-tab-btn[aria-selected="true"]');
      /* v420 root fix: pagination scope is the FILTER-VISIBLE
         cards only. Live v419 search «322» narrowed the list
         to 1 card while the summary counted 4 and «عرض المزيد
         (293)» / «تم الطلب (320)» stayed unfiltered: this
         pager counted every card in DOM order, so matching
         completed cards (appended after all pending) sat past
         the 30 limit and never showed. One scope now: cards
         no filter hides (search 416, chips 370/371); the
         pager, the remaining count and the done separator
         all derive from that same set. */
      var visible420 = [];
      cards.forEach(function (card) {
        if (!filterHidden420(card)) visible420.push(card);
      });
      var sig = cards.length + '|' + visible420.length + '|' +
        (search ? search.value : '') + '|' +
        (tab ? tab.textContent.trim() : '');
      if (sig !== lastSig) { lastSig = sig; limit = PAGE; }
      var writes = 0;
      var rank420 = new Map();
      visible420.forEach(function (card, i) {
        rank420.set(card, i);
      });
      for (var i = 0; i < cards.length; i++) {
        var r = rank420.get(cards[i]);
        var hide = r == null || r >= limit;
        var has = cards[i].classList.contains('synergy-card-hidden57');
        if (hide && !has) { cards[i].classList.add('synergy-card-hidden57'); writes++; }
        else if (!hide && has) { cards[i].classList.remove('synergy-card-hidden57'); writes++; }
      }
      /* hide day groups with no card left visible */
      list.querySelectorAll('.history-day-group').forEach(function (g) {
        var vis = g.querySelector(
          '.history-card:not(.synergy-card-hidden57)' +
          ':not(.syn-search416-hide)' +
          ':not(.synergy-hidden370):not(.synergy-hidden371)');
        var hideG = !vis && g.querySelector('.history-card');
        var hasG = g.classList.contains('synergy-card-hidden57');
        if (hideG && !hasG) { g.classList.add('synergy-card-hidden57'); writes++; }
        else if (!hideG && hasG) { g.classList.remove('synergy-card-hidden57'); writes++; }
      });
      /* done separator counts the same filter-visible scope */
      var doneWrap420 = list.querySelector(
        ':scope > .synergy-oc-done-wrap392');
      if (doneWrap420) {
        var doneVisible420 = 0;
        doneWrap420.querySelectorAll('.history-card')
          .forEach(function (card) {
            if (!filterHidden420(card)) doneVisible420++;
          });
        var sep420 = doneWrap420.querySelector(
          '.synergy-oc-sep392');
        if (sep420) {
          var sepText420 = '✅ تم الطلب (' +
            doneVisible420 + ')';
          if (sep420.textContent !== sepText420) {
            sep420.textContent = sepText420; writes++;
          }
          var sepDisplay420 = doneVisible420 ? '' : 'none';
          if (sep420.style.display !== sepDisplay420) {
            sep420.style.display = sepDisplay420; writes++;
          }
        }
      }
      var btn = list.querySelector(':scope > .synergy-log-more-cards');
      var remaining = visible420.length - limit;
      if (remaining > 0) {
        if (!btn) {
          btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'synergy-log-more-cards';
          btn.addEventListener('click', function () {
            limit += PAGE; apply();
          });
          list.appendChild(btn); writes++;
        }
        var label = 'عرض المزيد (' + remaining + ' طلب)';
        if (btn.textContent !== label) { btn.textContent = label; writes++; }
      } else if (btn) { btn.remove(); writes++; }
      return writes;
    }
    var queued = false;
    function queue() {
      if (queued) return; queued = true;
      window.setTimeout(function () { queued = false; apply(); }, 60);
    }
    try {
      /* v420: chip toggles only flip classes, so watch class
         too or the pager scope goes stale (apply is a no-op
         write-wise once settled, so no loop). */
      new MutationObserver(queue).observe(document.documentElement,
        { childList: true, subtree: true, attributes: true,
          attributeFilter: ['class'] });
    } catch (_) {}
    window.__synergyLogSpeed = { apply: apply, page: PAGE };
  } catch (_) {}
})();
/* === order-log speed v57 end === */

/* === route prep list v59 (rep only) ===
   Aggregate today's تم الطلب quantities per item for loading.
   One stable button+panel in log modal, signature-gated zero
   writes when unchanged, no writes while scrolling. */
(function () {
  try {
    function repMode(){try{return typeof isCustomerMode!=='undefined'&&isCustomerMode===false;}catch(_){return false;}}
    function day(ts){try{return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Damascus',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(ts));}catch(_){return new Date(ts).toDateString();}}
    function ts(o){var t=Number(o&&o.timestamp);if(t>0)return t;var m=String((o&&o.id)||'').match(/^ord_(\d{13})/);return m?Number(m[1]):(Date.parse((o&&o.createdAt)||'')||0);}
    function aggregate(list,now,includePending){
      /* v361 #26/#27: rows carry brand + box size (from the
         order line, else the live catalog by id/name) and are
         grouped by company in the site's fixed company order
         (first appearance in currentProducts); quantity order
         stays inside each company. */
      var today=day(now||Date.now()),byId={},map={},custMap={},orders=0,pendingToday=0;
      var prods=[];try{if(typeof currentProducts!=='undefined'&&Array.isArray(currentProducts))prods=currentProducts;}catch(_){}
      var prodById={},prodByName={},brandRank={};
      prods.forEach(function(p){if(!p)return;prodById[String(p.id)]=p;
        var pn=String(p.name||'').trim();if(pn&&!prodByName[pn])prodByName[pn]=p;
        var b=String(p.brand||p.category||'').trim();if(b&&!(b in brandRank))brandRank[b]=Object.keys(brandRank).length;});
      (list||[]).forEach(function(o){if(!o)return;var t=ts(o);if(!t||day(t)!==today)return;if(!o.isCompleted){pendingToday++;if(!includePending)return;}var id=String(o.id!=null?o.id:t);if(byId[id])return;byId[id]=1;orders++;
        (Array.isArray(o.items)?o.items:[]).forEach(function(i){var q=Number(i&&(i.orderedQty!=null?i.orderedQty:i.qty))||0;var n=String((i&&i.name)||'').trim();if(!n||q<=0)return;
          var p=(i&&i.id!=null&&prodById[String(i.id)])||prodByName[n]||null;
          var brand=String((i&&i.brand)||(p&&(p.brand||p.category))||'').trim()||'أخرى';
          var boxQty=Number(i&&(i.boxQty||i.customBoxQty||i.piecesBox))||0;
          if(!boxQty&&p){try{if(typeof getBoxInfo==='function')boxQty=Number(getBoxInfo(p).qty)||0;}catch(_){}}
          if(!boxQty&&p)boxQty=Number(p.customBoxQty)||Number(p.piecesBox)||0;
          if(!map[n])map[n]={name:n,qty:0,brand:brand,boxQty:boxQty};
          map[n].qty+=q;if(!map[n].boxQty&&boxQty)map[n].boxQty=boxQty;
          /* v371 #46: same pass, per-customer rows */
          var cname=String(o.name||'').replace(/^[^\p{L}\p{N}]+/u,'').trim()||'زبون بدون اسم';
          if(!custMap[cname])custMap[cname]={name:cname,orders:0,map:{},seen:{}};
          var cust=custMap[cname];
          if(!cust.seen[id]){cust.seen[id]=1;cust.orders++;}
          if(!cust.map[n])cust.map[n]={name:n,qty:0,brand:brand,boxQty:boxQty};
          cust.map[n].qty+=q;if(!cust.map[n].boxQty&&boxQty)cust.map[n].boxQty=boxQty;});});
      var rows=Object.keys(map).map(function(n){return map[n];}).sort(function(a,b){
        var ra=(a.brand in brandRank)?brandRank[a.brand]:999,rb=(b.brand in brandRank)?brandRank[b.brand]:999;
        return ra-rb||a.brand.localeCompare(b.brand,'ar')||b.qty-a.qty||a.name.localeCompare(b.name,'ar');});
      var customers=Object.keys(custMap).map(function(k){var c=custMap[k];
        return{name:c.name,orders:c.orders,rows:Object.keys(c.map).map(function(n){return c.map[n];}).sort(function(a,b){return b.qty-a.qty||a.name.localeCompare(b.name,'ar');})};})
        .sort(function(a,b){return a.name.localeCompare(b.name,'ar');});
      return{orders:orders,pendingToday:pendingToday,rows:rows,customers:customers,pieces:rows.reduce(function(s,r){return s+r.qty;},0)};
    }
    function prepQtyText(r){
      /* v361 #26: «3 علب + 2 قطعة» from the pack size;
         unknown pack keeps the plain piece count. */
      var q=Number(r.qty)||0,b=Number(r.boxQty)||0;
      if(!(b>1))return '× '+q;
      var boxes=Math.floor(q/b),rem=q-boxes*b;
      var pl=function(n,one,two,many){return n===1?one:n===2?two:n+' '+many;};
      if(!boxes)return pl(rem,'قطعة واحدة','قطعتين','قطع');
      return pl(boxes,'علبة واحدة','علبتين','علب')+(rem?' + '+pl(rem,'قطعة واحدة','قطعتين','قطع'):'');
    }
    function prepGroups(rows){
      var groups=[],byBrand={};
      (rows||[]).forEach(function(r){if(!byBrand[r.brand]){byBrand[r.brand]={brand:r.brand,rows:[]};groups.push(byBrand[r.brand]);}byBrand[r.brand].rows.push(r);});
      return groups;
    }
    function esc(s){return String(s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
    function apply(){
      if(!repMode())return 0;
      if(window.__synergyModalBusy&&window.__synergyModalBusy())return 0;
      var modal=document.getElementById('orderHistoryModal');
      if(!modal||!modal.classList.contains('active'))return 0;
      var host=modal.querySelector('.modal-box,.modal-content')||modal;
      var list=[];try{if(typeof ordersHistoryList!=='undefined'&&Array.isArray(ordersHistoryList))list=ordersHistoryList;}catch(_){}
      /* v370 #43: same cleaned view as dashboard (tests/dupes out) */
      try{if(typeof window.__synergyCleanOrders359==='function'){var cl=window.__synergyCleanOrders359();if(cl&&cl.length)list=cl;}}catch(_){}
      var box0=host.querySelector(':scope > .synergy-prep');
      var includePending=!!(box0&&box0.__includePending370);
      var agg=aggregate(list,Date.now(),includePending),sig=(includePending?'P':'')+(box0?box0.__prepMode371||'company':'company')+'|'+agg.orders+'|'+agg.pendingToday+'|'+agg.pieces+'|'+agg.rows.map(function(r){return r.name+':'+r.qty;}).join(',')+'|'+(function(){try{return localStorage.getItem('synergy_prep_checked_371')||'';}catch(_){return '';}})();
      var box=host.querySelector(':scope > .synergy-prep');
      if(box&&box.__sig59===sig)return 0;
      var writes=0;
      if(!box){box=document.createElement('div');box.className='synergy-prep';box.style.cssText='direction:rtl;margin:8px 0';
        var sum=host.querySelector(':scope > .synergy-log-summary');
        if(sum&&sum.nextSibling)host.insertBefore(box,sum.nextSibling);else host.insertBefore(box,host.firstChild);writes++;}
      var open=box.__open59?'flex':'none';
      /* v374: host class drives the modal height budget below */
      try{host.classList.toggle('prep-open374',!!box.__open59);}catch(_){}
      /* v371 #22/#36/#46/#49: checklist (saved for today only),
         total load, by-customer mode, most-boxes-first mode.
         One aggregate above feeds every mode + copy/WhatsApp. */
      var mode=box.__prepMode371||'company';
      var CHECK_KEY='synergy_prep_checked_371';
      var checked={};
      try{var savedCheck=JSON.parse(localStorage.getItem(CHECK_KEY)||'null');
        if(savedCheck&&savedCheck.day===day(Date.now())&&Array.isArray(savedCheck.keys))
          savedCheck.keys.forEach(function(k){checked[k]=1;});}catch(_){}
      function saveChecked(){try{localStorage.setItem(CHECK_KEY,
        JSON.stringify({day:day(Date.now()),keys:Object.keys(checked)}));}catch(_){}}
      function boxesOf(r){return r.boxQty>1?Math.floor(r.qty/r.boxQty):0;}
      function remOf(r){return r.boxQty>1?(r.qty%r.boxQty):r.qty;}
      var totalBoxes=agg.rows.reduce(function(sum,r){return sum+boxesOf(r);},0);
      var totalRem=agg.rows.reduce(function(sum,r){return sum+remOf(r);},0);
      var pl=function(n,one,two,many){return n===1?one:n===2?two:n+' '+many;};
      var loadText='🚚 الحمل كله: '+(totalBoxes?pl(totalBoxes,'علبة واحدة','علبتين','علب'):'بلا علب كاملة')+(totalRem?' + '+pl(totalRem,'قطعة مفردة','قطعتين مفردتين','قطع مفردة'):'');
      function rowHtml(r,num,key){
        var done=!!checked[key];
        return '<button type="button" class="synergy-prep-row" data-check-key="'+esc(key)+'" style="display:flex;justify-content:space-between;gap:8px;width:100%;text-align:right;background:transparent;border:0;border-bottom:1px solid rgba(148,163,184,.25);padding:7px 2px;font:inherit;color:inherit;cursor:pointer;min-height:40px;align-items:center;box-sizing:border-box"><span style="'+(done?'text-decoration:line-through;opacity:.55':'')+'">'+(done?'✓ ':'')+num+'. '+esc(r.name)+'</span><b style="white-space:nowrap;'+(done?'opacity:.55':'')+'">'+esc(prepQtyText(r))+'</b></button>';
      }
      var num=0,lineKeys=[];
      var rowsHtml='';
      if(mode==='customer'){
        rowsHtml=agg.customers.map(function(c){
          var cb=c.rows.reduce(function(sum,r){return sum+boxesOf(r);},0);
          var cr=c.rows.reduce(function(sum,r){return sum+remOf(r);},0);
          return '<div style="font-weight:900;margin:8px 0 2px">👤 '+esc(c.name)+' — '+(cb?pl(cb,'علبة واحدة','علبتين','علب'):'')+(cr?(cb?' + ':'')+pl(cr,'قطعة','قطعتين','قطع'):'')+'</div>'+
            c.rows.map(function(r){num++;var key='cust|'+c.name+'|'+r.name;lineKeys.push(key);return rowHtml(r,num,key);}).join('');
        }).join('');
      }else if(mode==='boxes'){
        var sorted=agg.rows.slice().sort(function(a,b){
          return boxesOf(b)-boxesOf(a)||b.qty-a.qty||a.name.localeCompare(b.name,'ar');});
        rowsHtml=sorted.map(function(r){num++;var key='item|'+r.name;lineKeys.push(key);return rowHtml(r,num,key);}).join('');
      }else{
        rowsHtml=prepGroups(agg.rows).map(function(g){
          /* v404 preview 78: copy this company only */
          return '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin:8px 0 2px"><span style="font-weight:900">🏭 '+esc(g.brand)+' ('+g.rows.length+')</span><button type="button" class="synergy-prep-copy-company404" data-brand="'+esc(g.brand)+'" style="border:0;background:#1d7a3a;color:#fff;border-radius:8px;padding:7px 13px;font:inherit;font-size:.85rem;font-weight:900;cursor:pointer;min-height:36px;white-space:nowrap">📋 نسخ '+esc(g.brand)+'</button></div>'+
            g.rows.map(function(r){num++;var key='item|'+r.name;lineKeys.push(key);return rowHtml(r,num,key);}).join('');
        }).join('');
      }
      var doneCount=lineKeys.filter(function(k){return checked[k];}).length;
      var progressHtml=lineKeys.length?('<div class="synergy-prep-progress" style="margin-bottom:8px;font-weight:900">✅ انحمّل '+doneCount+' من '+lineKeys.length+'<div style="height:10px;border-radius:99px;background:rgba(148,163,184,.3);margin-top:5px;overflow:hidden"><div style="height:100%;width:'+Math.round(doneCount*100/lineKeys.length)+'%;background:#059669;border-radius:99px"></div></div></div>'):'';
      var modeBtn=function(m,label){return '<button type="button" class="synergy-prep-mode" data-mode="'+m+'" style="flex:1;min-height:40px;border-radius:12px;border:1px solid rgba(15,118,110,.55);background:'+(mode===m?'#0f766e':'transparent')+';color:'+(mode===m?'#fff':'inherit')+';font:inherit;font-size:.82rem;font-weight:900;cursor:pointer;padding:6px 4px">'+label+'</button>';};
      var modesHtml='<div style="display:flex;gap:6px;margin-bottom:8px">'+modeBtn('company','حسب الشركة')+modeBtn('customer','حسب الزبون')+modeBtn('boxes','الأكثر علبًا أولًا')+'</div>';
      var loadHtml=agg.rows.length?('<div class="synergy-prep-load" style="font-weight:900;margin-bottom:8px">'+esc(loadText)+'</div>'):'';
      var broken=agg.rows.filter(function(r){return r.boxQty>1&&(r.qty%r.boxQty)>0;});
      var brokenHtml=broken.length?('<div class="synergy-prep-broken" style="background:rgba(245,158,11,.16);border:1px solid rgba(245,158,11,.55);color:#92400e;border-radius:10px;padding:8px 10px;font-weight:800;line-height:1.7;margin-bottom:8px">⚠️ '+broken.length+' مادة فيها كسر علبة اليوم:<br>'+broken.map(function(r){return esc(r.name)+' — '+esc(prepQtyText(r));}).join('<br>')+'</div>'):'';
      var toggleHtml='<button type="button" class="synergy-prep-include" style="width:100%;min-height:42px;height:auto;line-height:1.6;padding:8px 10px;box-sizing:border-box;flex:none;margin-bottom:8px;border:1px solid rgba(245,158,11,.6);border-radius:12px;background:'+(includePending?'#f59e0b':'transparent')+';color:'+(includePending?'#fff':'inherit')+';font:inherit;font-weight:900;cursor:pointer">⏳ ضمّن «قيد الانتظار» بالتحضير: '+(includePending?'مشتغل':'مطفي')+(agg.pendingToday?' ('+agg.pendingToday+' عالقة اليوم)':'')+'</button>';
      var title=includePending?'🧺 قائمة التحضير — اليوم مع قيد الانتظار':'🧺 قائمة التحضير — تم الطلب اليوم';
      var html='<button type="button" class="synergy-prep-btn" style="width:100%;min-height:48px;height:auto;line-height:1.6;padding:10px 12px;box-sizing:border-box;border:0;border-radius:12px;background:#0f766e;color:#fff;font:inherit;font-weight:900;cursor:pointer">'+title+' ('+agg.orders+' طلب · '+agg.rows.length+' صنف)</button>'+
        '<div class="synergy-prep-panel" style="display:'+open+';flex-direction:column;background:rgba(15,118,110,.12);border-radius:12px;padding:10px;margin-top:6px">'+toggleHtml+modesHtml+loadHtml+progressHtml+brokenHtml+
        (agg.rows.length?rowsHtml:'<div>لا طلبات خالصة اليوم بعد</div>')+
        '<div style="display:flex;gap:8px;margin-top:8px"><button type="button" class="synergy-prep-copy" style="flex:1;min-height:44px;border:0;border-radius:12px;background:#fff;color:#065f46;font:inherit;font-weight:900;cursor:pointer">📋 انسخ قائمة التحضير</button>'+
        '<button type="button" class="synergy-prep-wa" style="flex:1;min-height:44px;border:0;border-radius:12px;background:#22c55e;color:#fff;font:inherit;font-weight:900;cursor:pointer">💬 ابعتها واتساب</button></div></div>';
      box.__sig59=sig;
      if(box.__html59!==html){box.__html59=html;box.innerHTML=html;writes++;
        box.querySelector('.synergy-prep-btn').addEventListener('click',function(){box.__open59=!box.__open59;box.__sig59=null;apply();});
        box.querySelector('.synergy-prep-include').addEventListener('click',function(){box.__includePending370=!box.__includePending370;box.__open59=true;box.__sig59=null;apply();});
        box.querySelectorAll('.synergy-prep-mode').forEach(function(btn){
          btn.addEventListener('click',function(){box.__prepMode371=btn.getAttribute('data-mode');box.__open59=true;box.__sig59=null;apply();});});
        box.querySelectorAll('.synergy-prep-row').forEach(function(row){
          row.addEventListener('click',function(){
            var key=row.getAttribute('data-check-key');
            if(checked[key])delete checked[key];else checked[key]=1;
            saveChecked();box.__open59=true;box.__sig59=null;apply();});});
        function prepText(){
          var n2=0,lines=[loadText];
          if(mode==='customer'){
            agg.customers.forEach(function(c){lines.push('👤 '+c.name);
              c.rows.forEach(function(r){n2++;lines.push(n2+'. '+r.name+' — '+prepQtyText(r));});});
          }else if(mode==='boxes'){
            agg.rows.slice().sort(function(a,b){return boxesOf(b)-boxesOf(a)||b.qty-a.qty||a.name.localeCompare(b.name,'ar');})
              .forEach(function(r){n2++;lines.push(n2+'. '+r.name+' — '+prepQtyText(r));});
          }else{
            prepGroups(agg.rows).forEach(function(g){lines.push('🏭 '+g.brand+' ('+g.rows.length+')');
              g.rows.forEach(function(r){n2++;lines.push(n2+'. '+r.name+' — '+prepQtyText(r));});});
          }
          return '🧺 قائمة تحضير سينرجي — '+day(Date.now())+(includePending?' (مع قيد الانتظار)':'')+'\n'+lines.join('\n');
        }
        box.querySelectorAll('.synergy-prep-copy-company404').forEach(function(btn){
          btn.addEventListener('click',function(){
            var brand=btn.getAttribute('data-brand');
            var g=prepGroups(agg.rows).filter(function(x){return x.brand===brand;})[0];
            if(!g)return;
            var n3=0,lines=['🏭 '+g.brand+' ('+g.rows.length+')'];
            g.rows.forEach(function(r){n3++;lines.push(n3+'. '+r.name+' — '+prepQtyText(r));});
            var txt='🧺 قائمة تحضير سينرجي — '+day(Date.now())+(includePending?' (مع قيد الانتظار)':'')+'\n'+lines.join('\n');
            if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(txt);
            try{if(typeof showToast==='function')showToast('📋 اننسخت مواد '+brand);}catch(_){}
          });});
        box.querySelector('.synergy-prep-copy').addEventListener('click',function(){
          var txt=prepText();
          if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(txt);
          try{if(typeof showToast==='function')showToast('📋 اننسخت قائمة التحضير');}catch(_){}
        });
        /* v370 #50: WhatsApp share, owner picks recipient, no auto-send */
        box.querySelector('.synergy-prep-wa').addEventListener('click',function(){
          window.open('https://wa.me/?text='+encodeURIComponent(prepText()),'_blank','noopener');
        });}
      return writes;
    }
    var q=false;function queue(){if(q)return;q=true;window.setTimeout(function(){q=false;apply();},120);}
    try{new MutationObserver(queue).observe(document.documentElement,{childList:true,subtree:true});}catch(_){}
    window.__synergyPrep={apply:apply,aggregate:aggregate,qtyText:prepQtyText,groups:prepGroups};
  }catch(_){}
})();
/* === route prep list v59 end === */

/* === invoice save name+phone v60 (rep only) ===
   v59 bug: guard was !getElementById('invCustomerPhoneInput'),
   but the shell already owns a hidden #invCustomerPhoneInput in
   the invoice modal, so the drawer field was NEVER injected
   (prep list injected fine — different host/guard).
   v60: own id synergyRepPhoneInput inside the drawer, synced to
   activeInvoiceCustomerPhone + shell field; name+phone both
   forced visible in rep drawer (created if shell rerender drops
   them), removed in customer mode. Stable: existing nodes kept,
   repeat apply = zero writes. */
(function () {
  try {
    function repMode(){try{return typeof isCustomerMode!=='undefined'&&isCustomerMode===false;}catch(_){return false;}}
    function cleanPhone(v){return String(v||'').replace(/[^\d+]/g,'').slice(0,20);}
    function show(el){var w=0;
      if(el.style.getPropertyValue('display')!=='block'||el.style.getPropertyPriority('display')!=='important'){el.style.setProperty('display','block','important');w++;}
      if(el.style.getPropertyValue('visibility')!=='visible'){el.style.setProperty('visibility','visible','important');w++;}
      if(el.hidden){el.hidden=false;w++;}
      return w;}
    function apply(){
      var drawer=document.getElementById('quickCartDrawer');
      if(!repMode()){
        var stale=document.querySelectorAll('.synergy-rep-save-fields');
        stale.forEach(function(n){n.remove();});
        return stale.length;
      }
      if(!drawer)return 0;var writes=0;
      /* v244: cart has no name field in any mode; rep phone
         lives in the footer, rep save prompts for the name. */
      var host=drawer.querySelector('.bottom-sheet-footer')||drawer;
      var wrap=drawer.querySelector('.synergy-rep-save-fields');
      if(!wrap){
        wrap=document.createElement('div');
        wrap.className='synergy-rep-save-fields';
        wrap.style.cssText='direction:rtl;margin:0;order:5';
        wrap.innerHTML=
          '<label style="display:block;font-weight:800;margin:0 0 4px">رقم الهاتف (اختياري)</label>'+
          '<input id="synergyRepPhoneInput" type="tel" inputmode="tel" autocomplete="tel" placeholder="09xxxxxxxx" style="width:100%;min-height:44px;border-radius:12px;box-sizing:border-box;padding:8px 12px;font:inherit">';
        host.appendChild(wrap);writes++;
        var phone=wrap.querySelector('#synergyRepPhoneInput');
        try{phone.value=sessionStorage.getItem('synergyInvoicePhone')||'';}catch(_){}
        var syncPhone=function(){var v=cleanPhone(phone.value);
          try{window.activeInvoiceCustomerPhone=v;}catch(_){}
          var shell=document.getElementById('invCustomerPhoneInput');
          if(shell&&shell!==phone&&shell.value!==v)shell.value=v;
          try{sessionStorage.setItem('synergyInvoicePhone',v);}catch(_){}};
        phone.addEventListener('input',syncPhone);syncPhone();
      }
      writes+=show(wrap);
      var p2=wrap.querySelector('#synergyRepPhoneInput');
      if(p2)writes+=show(p2);
      /* show phone in log cards, once per card */
      var modal=document.getElementById('orderHistoryModal');
      if(modal&&modal.classList.contains('active')&&!(window.__synergyModalBusy&&window.__synergyModalBusy())){
        var list=[];try{if(typeof ordersHistoryList!=='undefined'&&Array.isArray(ordersHistoryList))list=ordersHistoryList;}catch(_){ }
        var byName={};list.forEach(function(o){var p=o&&(o._syncPhone||o.phone||o.customer_phone);var n=String((o&&o.name)||'').trim();
          if(p&&n&&!byName[n])byName[n]=cleanPhone(p);});
        modal.querySelectorAll('#orderHistoryListContainer .history-card').forEach(function(card){
          if(card.__phone60)return;card.__phone60=1;
          var txt=card.textContent||'';
          Object.keys(byName).forEach(function(n){if(txt.indexOf(n)!==-1&&txt.indexOf(byName[n])===-1){
            var d=document.createElement('div');d.className='synergy-order-phone';
            d.style.cssText='direction:ltr;text-align:right;opacity:.85;font-size:.85rem;margin-top:4px';
            d.textContent='📞 '+byName[n];card.appendChild(d);writes++;}});
        });
      }
      return writes;
    }
    var q=false;function queue(){if(q)return;q=true;window.setTimeout(function(){q=false;apply();},60);}
    try{new MutationObserver(queue).observe(document.documentElement,{childList:true,subtree:true});}catch(_){}
    apply();
    window.__synergyInvoicePhone={apply:apply,cleanPhone:cleanPhone};
  }catch(_){}
})();
/* === invoice save name+phone v60 end === */


/* === order-log narrow containment + items stabilizer v60 ===
   (2) Narrow viewport: invoice card overflowed left, clipping
   $/digits/date. Cause: shell card/table/flex children keep
   min-content width (long $/date strings, fixed table) wider
   than modal-box; RTL pushes overflow to the left edge.
   Fix: rep-log-scoped containment only (body not customer-mode,
   #orderHistoryModal): border-box, max-width:100%, min-width:0,
   wrap anywhere, fixed table layout, media capped.
   (3) Deep completed order ⋯ -> الأصناف jumped/re-windowed:
   shell rerenders list; expanded state lost, >30 cards painted
   then re-hidden (v57 debounce, fixed above), scroll height
   collapsed. Fix: on الأصناف click record card index + its
   viewport offset + scroller; keep window covering that index,
   re-expand same-index card after rerender, restore scroll so
   the card stays put. Order/data untouched, no reload. */
(function () {
  try {
    var st=document.createElement('style');st.id='synergyLogV60Style';
    var R='html body:not(.customer-mode) #orderHistoryModal';
    st.textContent=[
      R+' .modal-box,'+R+' .modal-content{max-width:96vw !important;box-sizing:border-box !important;overflow-x:hidden !important}',
      R+' #orderHistoryListContainer,'+R+' .history-day-group,'+R+' .history-card,'+R+' .synergy-order-card{max-width:100% !important;box-sizing:border-box !important;min-width:0 !important;overflow-x:hidden !important}',
      R+' .history-card *{max-width:100% !important;box-sizing:border-box !important;min-width:0 !important;overflow-wrap:anywhere !important;word-break:break-word !important}',
      R+' .history-card table{width:100% !important;table-layout:fixed !important}',
      R+' .history-card img{max-width:100% !important;height:auto !important}',
      R+' .history-card [style*="display:flex"],'+R+' .history-card [style*="display: flex"]{flex-wrap:wrap !important}',
      R+' .history-card.synergy-expanded{content-visibility:visible !important}',
      '@media (max-width:640px){'+R+' .modal-box{width:96vw !important;padding-inline:8px !important}'+
        R+' .history-card{padding-inline:8px !important;font-size:.92rem !important}}'
    ].join('\n');
    (document.head||document.documentElement).appendChild(st);

    function scrollerOf(el){
      var n=el;
      while(n&&n!==document.body){
        try{var cs=getComputedStyle(n);
          if(/(auto|scroll)/.test(cs.overflowY)&&n.scrollHeight>n.clientHeight)return n;
        }catch(_){}
        n=n.parentElement;
      }
      return document.scrollingElement||document.documentElement;
    }
    var pending=null;
    document.addEventListener('click',function(ev){
      try{
        var btn=ev.target&&ev.target.closest?ev.target.closest('button,a'):null;
        if(!btn)return;
        var modal=document.getElementById('orderHistoryModal');
        if(!modal||!modal.contains(btn))return;
        if((btn.textContent||'').indexOf('الأصناف')===-1)return;
        var list=document.getElementById('orderHistoryListContainer');
        var card=btn.closest('.history-card');
        if(!list||!card)return;
        var cards=Array.prototype.slice.call(list.querySelectorAll('.history-card'));
        var idx=cards.indexOf(card);
        var sc=scrollerOf(card);
        pending={idx:idx,sc:sc,top:card.getBoundingClientRect().top,
          scrollTop:sc?sc.scrollTop:0,at:Date.now()};
        if(window.__synergyLogSpeed&&window.__synergyLogSpeed.ensureVisible&&idx>=0)
          window.__synergyLogSpeed.ensureVisible(idx);
        var restore=function(){
          if(!pending)return;
          var l=document.getElementById('orderHistoryListContainer');
          if(!l)return;
          var cs=l.querySelectorAll('.history-card');
          var c=cs[pending.idx];
          if(!c)return;
          if(window.__synergyLogSpeed&&window.__synergyLogSpeed.ensureVisible)
            window.__synergyLogSpeed.ensureVisible(pending.idx);
          if(!c.classList.contains('synergy-expanded'))
            c.classList.add('synergy-expanded');
          var delta=c.getBoundingClientRect().top-pending.top;
          if(pending.sc&&Math.abs(delta)>1)pending.sc.scrollTop+=delta;
        };
        if('requestAnimationFrame' in window)
          requestAnimationFrame(function(){requestAnimationFrame(restore);});
        window.setTimeout(restore,150);
        window.setTimeout(function(){restore();pending=null;},450);
      }catch(_){}
    },true);
    window.__synergyLogV60={scrollerOf:scrollerOf};
  }catch(_){}
})();
/* === order-log v60 end === */


/* === order-log compact header v61 (look only, narrow widths) ===
   Labels the ⋯ buttons, one-line summary, slim collapsible prep bar,
   one-line title, hides duplicate hint, tighter sync line and bottom.
   CSS only: no handler, data, storage, export or message change.
   Goal: order list gets at least 55% of the screen height. */
(function () {
  try {
    if (document.getElementById('synergyLogCompactV61Style')) return;
    var st = document.createElement('style');
    st.id = 'synergyLogCompactV61Style';
    st.textContent = [
      '@media (max-width:700px){',
      '#orderHistoryModal .modal-top{flex-wrap:nowrap !important;align-items:center !important;gap:6px !important;margin-bottom:4px !important}',
      '#orderHistoryModal .modal-top>div:first-child{flex:1 1 auto !important;min-width:0 !important}',
      '#orderHistoryModal .modal-top>div:last-child{flex:0 0 auto !important;flex-wrap:nowrap !important;gap:6px !important}',
      '#orderHistoryModal #orderHistoryModalMainTitle{white-space:nowrap !important;overflow:hidden !important;text-overflow:ellipsis !important;font-size:.95rem !important;line-height:1.3 !important}',
      '#orderHistoryModal .modal-top>div:first-child>div:last-child{min-width:0 !important}',
      '#orderHistoryModal .synergy-log-tools-btn{min-height:40px !important;padding:6px 10px !important;white-space:nowrap !important}',
      '#orderHistoryModal .synergy-log-summary{display:flex !important;flex-wrap:wrap !important;align-items:center !important;gap:6px !important;padding:6px 8px !important;margin:6px 0 !important;border-radius:12px !important}',
      '#orderHistoryModal .synergy-log-summary.open{flex-wrap:wrap !important}',
      '#orderHistoryModal .synergy-log-summary>b{font-size:.8rem !important;line-height:1.3 !important;white-space:nowrap !important;flex:0 0 auto !important}',
      '#orderHistoryModal .synergy-log-summary .synergy-log-more{min-height:40px !important;padding:4px 10px !important;font-size:.78rem !important;border-radius:10px !important;border:0 !important;background:#fff !important;color:#065f46 !important;font-weight:900 !important;flex:0 0 auto !important;white-space:nowrap !important}',
      '#orderHistoryModal .synergy-log-summary .nums{display:flex !important;flex-wrap:nowrap !important;gap:4px !important;margin:0 !important;flex:1 1 auto !important;overflow-x:auto !important}',
      '#orderHistoryModal .synergy-log-summary .num{padding:3px 6px !important;min-width:0 !important;border-radius:8px !important;white-space:nowrap !important;flex:0 0 auto !important}',
      '#orderHistoryModal .synergy-log-summary .num b{display:inline !important;font-size:.85rem !important;line-height:1.2 !important}',
      '#orderHistoryModal .synergy-log-summary .num span{display:inline !important;font-size:.66rem !important;margin-inline-start:3px !important}',
      '#orderHistoryModal .synergy-log-summary .acts{width:100% !important;margin-top:4px !important}',
      '#orderHistoryModal .synergy-log-summary .cloud{width:100% !important}',
      '#orderHistoryModal .synergy-prep{margin:4px 0 !important}',
      '#orderHistoryModal .synergy-prep-btn{min-height:36px !important;height:36px !important;padding:4px 10px !important;font-size:.82rem !important;border-radius:10px !important;white-space:nowrap !important;overflow:hidden !important;text-overflow:ellipsis !important}',
      '#orderHistoryModal .synergy-prep-panel{max-height:32vh !important;overflow:auto !important;margin-top:4px !important;padding:8px !important}',
      '#orderHistoryModal .synergy-prep-copy{min-height:40px !important;margin-top:6px !important}',
      '#orderHistoryModal .synergy-log-hint{display:none !important}',
      '#orderHistoryModal #synergyHistSyncStatus{font-size:.68rem !important;line-height:1.2 !important;padding:0 !important;margin:0 !important;opacity:.7 !important}',
      '#orderHistoryModal .history-tabs-switcher{margin:6px 0 !important}',
      '#orderHistoryModal .history-tab-btn{min-height:42px !important}',
      '#orderHistoryModal .modal-box{padding-top:8px !important;padding-bottom:8px !important}',
      '#orderHistoryModal .modal-body-content{padding:8px 10px !important}',
      '#orderHistoryModal .modal-bottom{padding:6px 10px !important;gap:6px !important}',
      '#orderHistoryModal .modal-bottom button{min-height:42px !important}',
      '}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(st);
  } catch (_) {}
})();
/* === order-log compact header v61 end === */


/* === order clarity v65 (owner-approved preview 2026-12-18) ===
   Customers did not know where to tap to order. Customer mode only:
   a big green «➕ أضف علبة/قطعة للطلب» button under every empty
   card (label follows the selected price column), the −/+ stepper
   takes its place after the first add, an instant «انضافت للطلب ✓»
   toast + light vibration, a fixed bottom bar «🛒 سلتك: … — $
   — أكمل الطلب» opening the same cart drawer, and a 3-step guide
   above the products on first visit only (✕ closes it for good).
   No names/prices/hidden items touched; cart stays name-only,
   dollar-only, same green WhatsApp send button inside the drawer.
   Rep mode: every injected element is removed. No auto-reload. */
(function orderClarityV65() {
  try {
    if (window.__synergyOrderClarityV65) return;
    window.__synergyOrderClarityV65 = true;
    var GUIDE_KEY = 'synergy_order_guide_v65_seen';

    var style = document.createElement('style');
    style.id = 'synergyOrderClarityV65Style';
    style.textContent = [
      '.synergy-add-big{display:none;width:100%;min-height:52px;border:0;border-radius:14px;background:#16a34a;color:#fff;font:inherit;font-size:1.12rem;font-weight:900;cursor:pointer;touch-action:manipulation;margin-top:8px;box-shadow:0 6px 18px rgba(22,163,74,.35)}',
      '.synergy-add-big:active{transform:scale(.98)}',
      'body.customer-mode .product-card.synergy-clarity-empty .synergy-add-big{display:block}',
      'body.customer-mode .product-card.synergy-clarity-empty .stepper-bar{display:none !important}',
      /* v350 (owner chose preview 1): added-confirmation sits
         ABOVE the cart bar, names the item, never shows any
         amount (cart value stays hidden from customers), and
         pointer-events:none so it never blocks taps. */
      '#synergyAddedToast{position:fixed;bottom:calc(env(safe-area-inset-bottom,0px) + 80px);left:50%;transform:translateX(-50%) translateY(8px);z-index:10004;background:#16a34a;color:#fff;font-weight:900;font-size:1rem;line-height:1.35;text-align:center;padding:10px 22px;border-radius:999px;box-shadow:0 10px 28px rgba(22,163,74,.5);opacity:0;pointer-events:none;transition:opacity .22s ease,transform .22s ease;direction:rtl;max-width:calc(100vw - 24px);box-sizing:border-box}',
      '#synergyAddedToast.show{opacity:1;transform:translateX(-50%) translateY(0)}',      /* v253 UI option 2 (owner «بلش»): 3 steps in ONE row,
         numbered green circles + short labels, far less height
         than the old mostly-empty dark box (rules replaced). */
      '#synergyOrderGuideV65{margin:8px 12px 4px;background:linear-gradient(135deg,#052e22,#0b3d2e);border:1px solid #14532d;border-radius:14px;padding:10px 12px;color:#fff;direction:rtl;position:relative}',
      '#synergyOrderGuideV65 .synergy-guide-steps{display:flex;align-items:flex-start;gap:6px;padding-inline-end:36px}',
      '#synergyOrderGuideV65 .synergy-guide-step{flex:1 1 0;min-width:0;text-align:center;font-size:.8rem;font-weight:800;line-height:1.35;position:relative}',
      '#synergyOrderGuideV65 .synergy-guide-step:not(:last-child)::after{content:"";position:absolute;top:14px;right:calc(50% + 18px);width:calc(100% - 30px);height:2px;background:rgba(255,255,255,.35);border-radius:2px}',
      '#synergyOrderGuideV65 .synergy-guide-num{display:flex;align-items:center;justify-content:center;width:30px;height:30px;margin:0 auto 4px;border-radius:50%;background:#16a34a;color:#fff;font-size:.95rem;font-weight:900;box-shadow:0 0 0 3px rgba(22,163,74,.25);position:relative;z-index:1}',
      '#synergyOrderGuideV65 .synergy-guide-close{position:absolute;top:8px;inset-inline-end:8px;width:30px;height:30px;background:rgba(255,255,255,.14);border:0;border-radius:999px;color:#fff;font-size:1rem;font-weight:900;cursor:pointer;padding:0;touch-action:manipulation}',
      'body:not(.customer-mode) #synergyOrderGuideV65{display:none !important}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(style);

    function isCustomer() {
      try {
        if (typeof isCustomerMode !== 'undefined') return Boolean(isCustomerMode);
      } catch (_) {}
      return !document.body || document.body.classList.contains('customer-mode');
    }
    function guideSeen() {
      try { if (window.localStorage.getItem(GUIDE_KEY)) return true; } catch (_) {}
      try {
        return document.cookie.split(';').some(function (part) {
          return part.trim().indexOf(GUIDE_KEY + '=') === 0;
        });
      } catch (_) { return false; }
    }
    function markGuideSeen() {
      try { window.localStorage.setItem(GUIDE_KEY, '1'); } catch (_) {}
      try {
        document.cookie = GUIDE_KEY + '=1; max-age=31536000; path=/; SameSite=Lax';
      } catch (_) {}
    }

    var toast = null, toastTimer = null;
    function showAdded(card) {
      if (!toast) {
        toast = document.createElement('div');
        toast.id = 'synergyAddedToast';
        toast.setAttribute('aria-live', 'polite');
        document.body.appendChild(toast);
      }
      /* v350: name the item, no amount ever. textContent keeps
         the name HTML-escaped. One shared toast: rapid taps
         replace the text and restart the 2s timer, no stacking. */
      var name = '';
      try {
        var title = card && card.querySelector('.card-title');
        name = title ? title.textContent.trim() : '';
      } catch (_) {}
      toast.textContent = name ? '✅ انضافت: ' + name : '✅ انضافت للطلب';
      toast.classList.add('show');
      try { if (navigator.vibrate) navigator.vibrate(30); } catch (_) {}
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { toast.classList.remove('show'); }, 2000);
    }

    function ensureGuide() {
      if (!isCustomer() || guideSeen()) return;
      if (document.getElementById('synergyOrderGuideV65')) return;
      var grid = document.getElementById('productsGrid');
      if (!grid || !grid.parentNode) return;
      var guide = document.createElement('div');
      guide.id = 'synergyOrderGuideV65';
      guide.innerHTML =
        '<button type="button" class="synergy-guide-close" aria-label="إغلاق الإرشاد">×</button>' +
        '<div class="synergy-guide-steps" aria-label="الطلب بثلاث خطوات">' +
        '<span class="synergy-guide-step"><span class="synergy-guide-num">1</span>اختر المواد</span>' +
        '<span class="synergy-guide-step"><span class="synergy-guide-num">2</span>اكتب اسمك</span>' +
        '<span class="synergy-guide-step"><span class="synergy-guide-num">3</span>أرسل طلبك واتساب</span>' +
        '</div>';
      guide.querySelector('.synergy-guide-close')
        .addEventListener('click', function () {
          markGuideSeen();
          guide.remove();
        });
      grid.parentNode.insertBefore(guide, grid);
    }

    function cardQty(card) {
      if (card.classList.contains('has-order')) return 1;
      var input = card.querySelector('.input-qty-box');
      var value = input ? parseFloat(input.value) : 0;
      return isNaN(value) ? 0 : value;
    }
    function cardMode(card) {
      var box = card.querySelector('.price-col-box');
      return box && box.classList.contains('active-unit-col') ? 'box' : 'piece';
    }
    function unitLabel(card, mode) {
      if (mode === 'piece') return 'قطعة';
      var tag = card.querySelector('.stepper-unit-tag');
      var label = tag ? tag.textContent.trim() : 'علبة';
      return label || 'علبة';
    }

    function scanCards() {
      var customer = isCustomer();
      var cards = document.querySelectorAll('.product-card[id^="card-p-"]');
      cards.forEach(function (card) {
        var id = card.id.slice('card-p-'.length);
        var existing = card.querySelector(':scope .synergy-add-big');
        if (!customer) {
          card.classList.remove('synergy-clarity-empty');
          if (existing) existing.remove();
          return;
        }
        var qty = cardQty(card);
        card.classList.toggle('synergy-clarity-empty', qty <= 0);
        if (qty > 0) {
          if (existing) existing.remove();
          return;
        }
        var controls = card.querySelector('.controls-block');
        var stepper = card.querySelector('.stepper-bar');
        if (!controls || !stepper) return;
        var mode = cardMode(card);
        var label = '➕ أضف ' + unitLabel(card, mode) + ' للطلب';
        if (!existing) {
          existing = document.createElement('button');
          existing.type = 'button';
          existing.className = 'synergy-add-big';
          existing.addEventListener('click', function (event) {
            event.stopPropagation();
            var currentMode = cardMode(card);
            try {
              if (typeof selectUnitAndAdd === 'function') {
                selectUnitAndAdd(id, currentMode);
              } else if (typeof modifyQty === 'function') {
                modifyQty(id, 1);
              }
            } catch (_) {}
            showAdded(card);
            setTimeout(scan, 60);
          });
          controls.insertBefore(existing, stepper);
        }
        if (existing.textContent !== label) existing.textContent = label;
      });
    }

    var scanning = false, scanTimer = null, lastScanSig = '';
    function scan() {
      if (scanning || !document.body) return;
      var bar = document.getElementById('mainCartFloatingBar');
      var sig = document.querySelectorAll('.product-card').length + '|' +
        document.body.className + '|' + (bar ? bar.textContent : '');
      if (sig === lastScanSig) return;
      lastScanSig = sig;
      scanning = true;
      try {
        scanCards();
        ensureGuide();
        if (!isCustomer()) {
          var guide = document.getElementById('synergyOrderGuideV65');
          if (guide) guide.remove();
        }
      } catch (_) {}
      scanning = false;
    }

    /* Toast also when the price column itself is tapped to add
       (piece/box). v350: both modes — rep sees it too, harmless,
       and it never carries an amount.
       v352 root fix: the card «+» stepper (modifyQty +1) never
       showed it — only price columns and the big add button did.
       Every card add/increase now confirms: big add, piece/box
       price, and card +. Drawer −/+ stays silent: the drawer is
       open and the row quantity itself is the feedback, a toast
       above the bar would sit behind/under the sheet. */
    document.addEventListener('click', function (event) {
      if (!event.target.closest) return;
      var col = event.target.closest('.price-col-unit,.price-col-box');
      var card = col && col.closest('.product-card');
      if (!card) {
        var plus = event.target.closest('.btn-stepper');
        if (plus && (plus.textContent || '').trim() === '+' &&
            !plus.closest('#quickCartDrawer')) {
          card = plus.closest('.product-card');
        }
      }
      if (card) {
        showAdded(card);
        setTimeout(scan, 60);
      }
    }, true);

    function boot() {
      if (!document.body) { setTimeout(boot, 300); return; }
      scan();
      var observer = new MutationObserver(function () {
        if (scanTimer) clearTimeout(scanTimer);
        scanTimer = setTimeout(scan, 400);
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }
    boot();
  } catch (_) {}
})();
/* === order clarity v65 end === */

/* === v351 cart grouped by company (owner «شوف المناسب») ===
   Drawer rows regrouped under light company headers with item
   counts, companies in the site's fixed order (first appearance
   in the catalog), no-company items under «أخرى» last. Rows
   themselves untouched: same image, qty, −/+ and unit buttons,
   cart value still hidden from customers / kept for rep, and
   WhatsApp text + order saving unchanged (display only). */
(function cartGroupByCompanyV351() {
  try {
    if (window.__synergyCartGroupV351) return;
    window.__synergyCartGroupV351 = true;
    var style = document.createElement('style');
    style.id = 'synergyCartGroupV351Style';
    style.textContent =
      '#quickCartItemsList .synergy-cart-company{display:flex;align-items:center;gap:8px;padding:10px 4px 2px;font-size:.85rem;font-weight:900;color:var(--text-secondary,#475569);direction:rtl}' +
      '#quickCartItemsList .synergy-cart-company::after{content:"";flex:1;height:1px;background:var(--border-color,#e2e8f0)}' +
      '#quickCartItemsList .synergy-cart-company .synergy-cart-company-count{font-size:.75rem;font-weight:800;opacity:.85;white-space:nowrap}';
    (document.head || document.documentElement).appendChild(style);

    function groupDrawer() {
      var list = document.getElementById('quickCartItemsList');
      if (!list || typeof currentProducts === 'undefined' ||
          !Array.isArray(currentProducts)) return;
      var rows = Array.prototype.slice.call(
        list.querySelectorAll(':scope > .drawer-item-row'));
      if (rows.length < 2) {
        list.querySelectorAll(':scope > .synergy-cart-company')
          .forEach(function (h) { h.remove(); });
        return;
      }
      var byId = {}, rank = {}, next = 0;
      currentProducts.forEach(function (p) {
        byId[String(p.id)] = p;
        var brand = String(p.brand || p.category || '').trim();
        if (brand && !(brand in rank)) rank[brand] = next++;
      });
      function rowBrand(row) {
        var id = '';
        var img = row.querySelector('img[id^="drawer-img-"]');
        if (img) id = img.id.slice('drawer-img-'.length);
        if (!id) {
          var btn = row.querySelector('[onclick*="modifyQty"]');
          var m = btn && String(btn.getAttribute('onclick') || '')
            .match(/modifyQty\('([^']+)'/);
          if (m) id = m[1];
        }
        var p = byId[String(id)];
        var brand = p ? String(p.brand || p.category || '').trim() : '';
        return brand || 'أخرى';
      }
      var tagged = rows.map(function (row, i) {
        var brand = rowBrand(row);
        return { row: row, brand: brand, i: i,
          r: brand === 'أخرى' ? 1e9 : (rank[brand] != null ? rank[brand] : 1e8) };
      });
      tagged.sort(function (a, b) {
        return a.r - b.r || a.i - b.i;
      });
      list.querySelectorAll(':scope > .synergy-cart-company')
        .forEach(function (h) { h.remove(); });
      var counts = {};
      tagged.forEach(function (t) {
        counts[t.brand] = (counts[t.brand] || 0) + 1;
      });
      var last = null;
      tagged.forEach(function (t) {
        if (t.brand !== last) {
          last = t.brand;
          var n = counts[t.brand];
          var head = document.createElement('div');
          head.className = 'synergy-cart-company';
          var name = document.createElement('span');
          name.textContent = t.brand;
          var count = document.createElement('span');
          count.className = 'synergy-cart-company-count';
          count.textContent = n === 1 ? 'مادة واحدة'
            : n === 2 ? 'مادتين' : n + ' مواد';
          head.appendChild(name);
          head.appendChild(count);
          list.appendChild(head);
        }
        list.appendChild(t.row);
      });
    }

    var tries = 0;
    var boot = function () {
      var orig = window.renderQuickCartDrawer;
      if (typeof orig !== 'function') {
        if (++tries < 40) setTimeout(boot, 500);
        return;
      }
      if (orig.__synergyCartGroupV351) return;
      var wrapped = function () {
        var out = orig.apply(this, arguments);
        try { groupDrawer(); } catch (_) {}
        return out;
      };
      wrapped.__synergyCartGroupV351 = true;
      window.renderQuickCartDrawer = wrapped;
    };
    boot();
  } catch (_) {}
})();
/* === v351 cart grouped by company end === */

/* v65 deploy retrigger: Pages Deploy step intermittent failure */


/* === customer order send = text to owner WhatsApp v86 ===
   Owner 2026-12-18: «إرسال الطلب خلي نص، مهم يصل على رقمي
   واتس بكبسة زر». The big green send button used the HD
   invoice image share, where the customer picks the recipient
   and the order may never reach the owner. In customer mode it
   now sends the order as text straight to the owner number
   the rep via sendOrderDirectlyToWhatsApp (wa.me link,
   message ready, one tap). Rep mode keeps the invoice image.
   Names/prices untouched. Small warning given: customer mode.
   Reversible: delete this block. */
(function () {
  try {
    if (window.__synergyOrderTextSend) return;
    window.__synergyOrderTextSend = true;
    function customerMode() {
      try {
        return typeof isCustomerMode === 'undefined' || !!isCustomerMode;
      } catch (_) { return true; }
    }
    function install() {
      var orig = window.shareCurrentOrderInvoiceImageWhatsApp;
      if (typeof orig !== 'function') return false;
      if (orig.__synergyTextSend) return true;
      function qtyText(p, qtyPieces) {
        try {
          var boxInfo = getBoxInfo(p);
          var bQty = boxInfo.qty || 1;
          if (bQty > 1) {
            var boxes = Math.floor(qtyPieces / bQty);
            var rem = qtyPieces % bQty;
            if (boxes > 0 && rem === 0) {
              return formatBoxCountLabel(boxes, boxInfo.unitTitle) +
                ' (' + qtyPieces + ' قطعة)';
            }
            if (boxes > 0 && rem > 0) {
              return formatBoxCountLabel(boxes, boxInfo.unitTitle) +
                ' + ' + rem + ' قطعة (' + qtyPieces + ' قطعة)';
            }
          }
        } catch (_) {}
        return qtyPieces + ' قطعة';
      }
      /* v243 owner 2026-12-21: «بدي تسالو على اسم» +
         «منشان بس تنحفظ تكون باسم». Every customer send tap
         asks «شو اسمك؟» first (saved name prefilled to confirm
         or change); empty/cancel sends and saves nothing and
         the cart stays. One name source: the confirmed name is
         written to synergy_current_order_meta_v1 (the v192 single
         source; v244 removed the drawer name field), used in
         the WhatsApp text and
         passed to the order record, so all three match exactly. */
      var NAME_META_KEY = 'synergy_current_order_meta_v1';
      function cleanName(v) {
        return String(v || '').replace(/\s+/g, ' ').trim().slice(0, 120);
      }
      function savedName() {
        try {
          var meta = JSON.parse(localStorage.getItem(NAME_META_KEY) || 'null');
          if (meta && typeof meta.name === 'string') return cleanName(meta.name);
        } catch (_) {}
        try {
          if (typeof currentOrderName !== 'undefined') {
            return cleanName(currentOrderName);
          }
        } catch (_) {}
        return '';
      }
      function rememberName(name) {
        /* v244: no drawer name field; the template meta writer
           is the single source (name + editingId). */
        try {
          if (typeof onCurrentOrderNameChanged === 'function') {
            onCurrentOrderNameChanged(name);
            return;
          }
        } catch (_) {}
        try { window.currentOrderName = name; } catch (_) {}
        try {
          var meta = {};
          try { meta = JSON.parse(localStorage.getItem(NAME_META_KEY) || '{}') || {}; } catch (_) {}
          meta.name = name;
          if (!('editingId' in meta)) meta.editingId = null;
          localStorage.setItem(NAME_META_KEY, JSON.stringify(meta));
          localStorage.removeItem('synergy_order_name_v1');
        } catch (_) {}
      }
      var nameModal = null, nameInput = null, nameError = null;
      var nameConfirmBtn = null, pendingNameCb = null;
      var sendGuardUntil = 0;
      function ensureNameModal() {
        if (nameModal) return nameModal;
        var st = document.createElement('style');
        st.id = 'synergyCustomerNameStyles';
        st.textContent =
          /* v289 owner photo again «لسعتون مو مبينين»: cross-sell was the ONLY shrinkable flex child (flex:1+min-height:0+overflow auto) so keyboard-height sheet clipped it to image row. Now strip is flex:none fixed-height, box scrolls as fallback, hint hides and rows shrink on short viewports. v288 owner photo «لسعتون مو مبينين»: fixed rows shrunk (title/hint/input/buttons) so the complete cross-sell cards fit above the keyboard instead of being clipped to the image row. v287 owner: «لسعتا» + «صغر نافذة الاسم». v286 bottom-anchored tall sheet still hid behind keyboard on Redmi/MIUI (visualViewport resize late/absent + focus scroll). Now compact sheet anchored to TOP of visual viewport, smaller padding/title/input/buttons, focus preventScroll. v286 owner: «زبطا بحيث ماتختفي بالكيبورد». Root
             cause: the sheet was anchored to the layout
             viewport bottom (inset:0 + flex-end), so the
             on-screen keyboard covered it; 100dvh alone does
             not shrink on every phone. The modal now tracks
             the VISUAL viewport (syncNameModalViewport sets
             --synergy-name-vv-h/-top from visualViewport), so
             its bottom always sits above the keyboard, and
             the box is a flex column whose cross-sell middle
             scrolls internally while title/input/total/send
             stay reachable. */
          '#synergyCustomerNameModal{position:fixed;left:0;right:0;top:var(--synergy-name-vv-top,0px);height:var(--synergy-name-vv-h,100dvh);z-index:1300;display:none;align-items:flex-start;justify-content:center;bottom:auto;overscroll-behavior:contain;background:rgba(2,6,23,.62);padding:calc(8px + env(safe-area-inset-top,0px)) calc(10px + var(--synergy-safe-right,env(safe-area-inset-right,0px))) 8px calc(10px + var(--synergy-safe-left,env(safe-area-inset-left,0px)));box-sizing:border-box}' +
          '#synergyCustomerNameModal.active{display:flex}' +
          '#synergyCustomerNameBox{display:flex;flex-direction:column;overflow-y:auto;overscroll-behavior:contain;width:min(440px,100%);max-height:100%;box-sizing:border-box;background:var(--bg-card,#fff);color:var(--text-primary,#0f172a);border:1px solid var(--border-color,#e2e8f0);border-radius:18px;padding:10px 12px 10px;direction:rtl;box-shadow:0 18px 50px rgba(0,0,0,.45);animation:synergyNameUp .22s ease-out}' +
          '#synergyCustomerNameTitle,#synergyCustomerNameHint,#synergyCustomerNameInput,#synergyCustomerNameError,#synergyCustomerNameTotal,#synergyCustomerNameBtns{flex:0 0 auto}' +
          '#synergyCustomerNameCrossSell{flex:0 0 auto;overflow:visible}' +
          /* v330 owner 2026-12-24 «بدي تكملة اسما الزبائن
             اوتوماتيك بنافذة الحفظ»: name suggestions under
             the input, from this device's order history only. */
          /* v413 owner voice: «بس عم يكتب اسمه عم يختفي زر
             الارسال». Root: every row flex:none in a scrolling
             box; typing 2+ chars adds the v330 suggest row
             (wrap = up to 2 rows) on top of the v359 note row
             added after v289 sized the sheet, so content
             outgrew the keyboard-height visual viewport and
             the send row fell below the box fold. The compact
             @media (max-height:560px) never fired: it reads
             the LAYOUT viewport, which the keyboard does not
             shrink. Fix at the source: suggest is ONE
             horizontal row (never grows the sheet), the
             buttons row is sticky to the box bottom so it is
             always visible/tappable, and short mode is driven
             by the VISUAL viewport height class. */
          '#synergyCustomerNameSuggest{flex:0 0 auto;display:none;flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden;gap:6px;margin-top:6px;padding-bottom:2px;scrollbar-width:none}' +
          '#synergyCustomerNameSuggest::-webkit-scrollbar{display:none}' +
          '#synergyCustomerNameSuggest button{flex:0 0 auto}' +
          '#synergyCustomerNameSuggest.active{display:flex}' +
          '#synergyCustomerNameSuggest button{min-height:38px;border-radius:999px;border:1.5px solid var(--border-color,#cbd5e1);background:var(--bg-body,#f8fafc);color:var(--text-primary,#0f172a);font:inherit;font-size:.9rem;font-weight:800;padding:6px 12px;cursor:pointer;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
          '#synergyCustomerNameModal.synergy-name-short413 #synergyCustomerNameHint{display:none}' +
          '#synergyCustomerNameModal.synergy-name-short413 #synergyCustomerNameTitle{font-size:.92rem}' +
          '#synergyCustomerNameModal.synergy-name-short413 #synergyCustomerNameInput{min-height:40px;padding:6px 10px}' +
          '#synergyCustomerNameModal.synergy-name-short413 #synergyCustomerNoteInput359{min-height:38px;padding:6px 10px;margin-top:6px}' +
          '#synergyCustomerNameModal.synergy-name-short413 #synergyCustomerNameSuggest button{min-height:34px;padding:4px 10px}' +
          '#synergyCustomerNameModal.synergy-name-short413 #synergyCustomerNameBtns{margin-top:5px;flex-wrap:nowrap}' +
          '#synergyCustomerNameModal.synergy-name-short413 #synergyCustomerNameBtns button{min-height:42px;padding:7px 8px;font-size:.9rem;white-space:nowrap}' +
          '#synergyCustomerNameModal.synergy-name-short413 #synergyCustomerNameTotal{margin-top:4px!important;font-size:.88rem!important}' +
          '@keyframes synergyNameUp{from{transform:translateY(26px);opacity:.4}to{transform:none;opacity:1}}' +
          '@media (min-width:641px){#synergyCustomerNameModal{align-items:center}}' +
          '#synergyCustomerNameTitle{font-size:1rem;font-weight:900;margin:0}' +
          '#synergyCustomerNameHint{font-size:.72rem;font-weight:700;line-height:1.3;color:var(--text-secondary,#475569);margin:1px 0 6px}' +
          '#synergyCustomerNameInput{width:100%;min-height:44px;box-sizing:border-box;border-radius:12px;border:1.5px solid var(--border-color,#cbd5e1);background:var(--bg-body,#f8fafc);color:var(--text-primary,#0f172a);padding:8px 12px;font:inherit;font-size:16px;font-weight:800}' +
          '#synergyCustomerNameError{display:none;margin-top:8px;font-size:.85rem;font-weight:900;color:#dc2626}' +
          'body.dark-theme #synergyCustomerNameError{color:#fca5a5}' +
          '#synergyCustomerNameBtns{display:flex;gap:8px;flex-wrap:wrap;margin-top:7px;position:sticky;bottom:0;z-index:3;background:var(--bg-card,#fff);padding:6px 0 2px}' +
          '#synergyCustomerNameBtns button{flex:1 1 130px;min-height:44px;border-radius:12px;font:inherit;font-weight:900;cursor:pointer;padding:10px 12px}' +
          '#synergyCustomerNameCancel{border:1.5px solid var(--border-color,#cbd5e1);background:transparent;color:var(--text-primary,#0f172a)}' +
          '#synergyCustomerNameConfirm{border:1.5px solid #16a34a;background:#16a34a;color:#fff}' +
          '@media (prefers-reduced-motion:reduce){#synergyCustomerNameBox{animation:none}}';
        document.head.appendChild(st);
        nameModal = document.createElement('div');
        nameModal.id = 'synergyCustomerNameModal';
        nameModal.className = 'modal-overlay';
        nameModal.setAttribute('role', 'dialog');
        nameModal.setAttribute('aria-modal', 'true');
        nameModal.setAttribute('aria-labelledby', 'synergyCustomerNameTitle');
        nameModal.innerHTML =
          '<div id="synergyCustomerNameBox">' +
          '<h2 id="synergyCustomerNameTitle">شو اسمك؟</h2>' +
          '<p id="synergyCustomerNameHint">اكتب اسمك أو اسم المحل، منشان تنحفظ الطلبية باسمك.</p>' +
          '<input id="synergyCustomerNameInput" type="text" autocomplete="off" enterkeyhint="send" maxlength="120" placeholder="اسمك أو اسم المحل">' +
          '<div id="synergyCustomerNameSuggest"></div>' +
          '<div id="synergyCustomerNameError" role="alert">✍️ اكتب الاسم قبل الإرسال</div>' +
          '<div id="synergyCustomerNameCrossSell"></div>' +
          '<div id="synergyCustomerNameTotal" style="margin-top:6px;font-weight:900;font-size:.95rem;color:var(--success,#059669)"></div>' +
          '<div id="synergyCustomerNameBtns">' +
          '<button type="button" id="synergyCustomerNameCancel" aria-label="إغلاق">إلغاء</button>' +
          '<button type="button" id="synergyCustomerNameConfirm">إرسال الطلبية واتساب</button>' +
          '</div></div>';
        document.body.appendChild(nameModal);
        nameInput = nameModal.querySelector('#synergyCustomerNameInput');
        nameError = nameModal.querySelector('#synergyCustomerNameError');
        nameConfirmBtn = nameModal.querySelector('#synergyCustomerNameConfirm');
        function syncNameModalViewport() {
          try {
            var vv = window.visualViewport;
            if (vv) {
              nameModal.style.setProperty(
                '--synergy-name-vv-h', vv.height + 'px');
              nameModal.style.setProperty(
                '--synergy-name-vv-top', vv.offsetTop + 'px');
              /* v413: compact rows keyed to the visual
                 viewport (keyboard), not layout max-height. */
              nameModal.classList.toggle(
                'synergy-name-short413', vv.height < 560);
            }
          } catch (_) {}
        }
        nameModal._syncViewport = syncNameModalViewport;
        try {
          if (window.visualViewport) {
            window.visualViewport.addEventListener(
              'resize', syncNameModalViewport);
            window.visualViewport.addEventListener(
              'scroll', syncNameModalViewport);
          }
          window.addEventListener('resize', syncNameModalViewport);
          window.addEventListener(
            'orientationchange', syncNameModalViewport);
        } catch (_) {}
        function closeNameModal() {
          nameModal.classList.remove('active');
          pendingNameCb = null;
        }
        nameModal.querySelector('#synergyCustomerNameCancel')
          .addEventListener('click', closeNameModal);
        nameModal.addEventListener('click', function (ev) {
          if (ev.target === nameModal) closeNameModal();
        });
        nameModal.addEventListener('keydown', function (ev) {
          if (ev.key === 'Escape') closeNameModal();
          if (ev.key === 'Enter' && ev.target === nameInput) {
            ev.preventDefault();
            nameConfirmBtn.click();
          }
        });
        /* v330: autocomplete from this device's order history
           (ordersHistoryList + its localStorage log + saved
           name). Read-only, nothing leaves the device. */
        var nameSuggest = nameModal.querySelector(
          '#synergyCustomerNameSuggest');
        function normName(v) {
          return String(v || '').toLowerCase()
            .replace(/[ً-ٰٟ]/g, '')
            .replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه')
            .replace(/ى/g, 'ي').replace(/[._\-،,]/g, ' ')
            .replace(/\s+/g, ' ').trim();
        }
        function knownNames() {
          var seen = {}, out = [];
          function add(v) {
            var n = cleanName(v), k = normName(n);
            if (!n || !k || seen[k] || n === 'زبون الموقع' ||
                n === '.' || /اختبار|test/i.test(n)) return;
            seen[k] = 1; out.push(n);
          }
          try {
            if (typeof ordersHistoryList !== 'undefined' &&
                Array.isArray(ordersHistoryList)) {
              ordersHistoryList.forEach(function (o) {
                if (o) add(o.name);
              });
            }
          } catch (_) {}
          try {
            var raw = JSON.parse(localStorage.getItem(
              'synergy_orders_history_log_v1') || 'null');
            var list = Array.isArray(raw) ? raw
              : (raw && Array.isArray(raw.orders) ? raw.orders : []);
            list.forEach(function (o) { if (o) add(o.name); });
          } catch (_) {}
          add(savedName());
          return out;
        }
        function renderNameSuggest() {
          var q = normName(nameInput.value);
          nameSuggest.innerHTML = '';
          nameSuggest.classList.remove('active');
          if (q.length < 2) return;
          var hits = knownNames().filter(function (n) {
            var k = normName(n);
            return k !== q && (k.indexOf(q) === 0 ||
              k.indexOf(' ' + q) > -1);
          }).slice(0, 5);
          hits.forEach(function (n) {
            var b = document.createElement('button');
            b.type = 'button';
            b.textContent = n;
            b.addEventListener('click', function () {
              nameInput.value = n;
              nameError.style.display = 'none';
              renderNameSuggest();
              try { nameInput.focus({preventScroll:true}); } catch (_) {}
            });
            nameSuggest.appendChild(b);
          });
          if (hits.length) nameSuggest.classList.add('active');
        }
        nameModal._renderSuggest = renderNameSuggest;
        nameInput.addEventListener('input', function () {
          nameError.style.display = 'none';
          renderNameSuggest();
        });
        nameConfirmBtn.addEventListener('click', function () {
          var name = cleanName(nameInput.value);
          if (!name) {
            nameError.style.display = 'block';
            try { nameInput.focus(); } catch (_) {}
            return;
          }
          var cb = pendingNameCb;
          closeNameModal();
          rememberName(name);
          if (cb) cb(name);
        });
        return nameModal;
      }
      /* v285 owner: cross-sell strip moved here from the cart
         drawer (send never opens the cart). Single renderer in
         the template (renderCrossSellStrip); أضف adds a box and
         this total refreshes; doSendTidyText re-reads
         currentProducts, so additions are sent. */
      function renderNameTotal() {
        /* v351 (owner chose preview 2): send button shows the
           item count, never an amount — «إرسال الطلبية واتساب
           (5 مواد)». Refreshes here because cross-sell adds
           already call renderNameTotal. Both modes, harmless. */
        try {
          var btn = document.getElementById(
            'synergyCustomerNameConfirm');
          if (btn && typeof currentProducts !== 'undefined') {
            var n = currentProducts.filter(function (p) {
              return p.orderedQty > 0 && !p.isHidden;
            }).length;
            btn.textContent = 'إرسال الطلبية واتساب' + (n
              ? ' (' + (n === 1 ? 'مادة واحدة'
                : n === 2 ? 'مادتين' : n + ' مواد') + ')'
              : '');
          }
        } catch (_) {}
        var el = document.getElementById('synergyCustomerNameTotal');
        if (!el) return;
        /* v349: v340 hid the cart value from customers in the
           bar/drawer/lines, but this name-modal total still
           showed it before sending — same owner rule («اخفيها
           عن الزبون بس، وخليها عندي مندوب»): customer gets
           no amount here, rep keeps it, WhatsApp text after
           sending unchanged. */
        if (document.body.classList.contains('customer-mode')) {
          el.textContent = '';
          el.style.display = 'none';
          return;
        }
        el.style.display = '';
        try {
          var usd = 0, syp = 0;
          currentProducts.forEach(function (p) {
            if (p.orderedQty > 0 && !p.isHidden) {
              var t = getProductOrderTotals(p);
              usd += t.lineUSD; syp += t.lineSYP;
            }
          });
          var hide = document.documentElement.classList
            .contains('synergy-hide-usd');
          el.textContent = 'المجموع: ' + (hide
            ? formatSYP(Math.round(syp)) : formatUSD(usd));
        } catch (_) { el.textContent = ''; }
      }
      function askCustomerName(cb) {
        if (Date.now() < sendGuardUntil) return;
        ensureNameModal();
        if (nameModal.classList.contains('active')) return;
        pendingNameCb = cb;
        nameInput.value = savedName();
        nameError.style.display = 'none';
        if (nameModal._renderSuggest) nameModal._renderSuggest();
        nameModal.classList.add('active');
        if (nameModal._syncViewport) nameModal._syncViewport();
        try {
          if (typeof renderCrossSellStrip === 'function') {
            renderCrossSellStrip(
              document.getElementById('synergyCustomerNameCrossSell'),
              renderNameTotal);
          }
        } catch (_) {}
        renderNameTotal();
        setTimeout(function () {
          try { nameInput.focus({preventScroll:true}); nameInput.select(); } catch (_) { try{nameInput.focus();}catch(__){} }
          /* Keyboard opening shrinks the visual viewport a
             beat later; re-sync so the sheet rides above it. */
          [120, 350, 700].forEach(function (ms) {
            setTimeout(function () {
              if (nameModal._syncViewport) {
                nameModal._syncViewport();
              }
            }, ms);
          });
        }, 80);
      }
      /* v87: tidy order text, one item per two lines so Arabic
         names and USD prices do not scramble in WhatsApp bidi. */
      function sendTidyText() {
        var items = currentProducts.filter(function (p) {
          return p.orderedQty > 0 && !p.isHidden;
        });
        if (!items.length) {
          if (typeof showToast === 'function') {
            showToast('⚠️ السلة فارغة! اختر كميات أولاً لإرسال الطلبية');
          }
          return;
        }
        askCustomerName(function (orderTitle) {
          doSendTidyText(orderTitle);
        });
      }
      function doSendTidyText(orderTitle) {
        var items = currentProducts.filter(function (p) {
          return p.orderedQty > 0 && !p.isHidden;
        });
        if (!items.length) return;
        /* v187: warn (not block) on below-minimum items. */
        var belowMin = items.filter(function (p) {
          return (Number(p.minSaleQty) || 1) > 1 &&
            (Number(p.orderedQty) || 0) <
              (Number(p.minSaleQty) || 1);
        });
        if (belowMin.length) {
          var msg = 'في مواد تحت الحد الأدنى:\n' +
            belowMin.map(function (p) {
              return '- ' + p.name + ': طلبت ' + p.orderedQty +
                ' والحد الأدنى ' + (p.minSaleNote || p.minSaleQty);
            }).join('\n') +
            '\n\nتبعت الطلبية متل ما هي؟';
          if (!window.confirm(msg)) return;
        }
        var totalUSD = 0;
        var totalPieces = 0, totalBoxes = 0, boxedPieces = 0;
        var lines = ['*طلبية سينرجي للتوزيع*',
          'الزبون: ' + orderTitle];
        /* v359 #15: optional note, only when written. */
        var note359 = (typeof window.__synergyPendingOrderNote359 ===
            'string')
          ? window.__synergyPendingOrderNote359.trim().slice(0, 500)
          : '';
        if (note359) lines.push('ملاحظة الزبون: ' + note359);
        lines.push('——————');
        /* v358 owner «ساوي المناسب» #16: group the WhatsApp
           text by company (fixed site order = first appearance
           in the catalog, no-company last under «أخرى») with a
           header + item count per company, like the drawer
           (v351). Quantities/prices/total lines unchanged. */
        var rank358 = {}, next358 = 0;
        currentProducts.forEach(function (p) {
          var b = String(p.brand || p.category || '').trim();
          if (b && !(b in rank358)) rank358[b] = next358++;
        });
        function brand358(p) {
          return String(p.brand || p.category || '').trim() ||
            'أخرى';
        }
        var counts358 = {};
        items.forEach(function (p) {
          var b = brand358(p);
          counts358[b] = (counts358[b] || 0) + 1;
        });
        var sorted358 = items.map(function (p, i) {
          var b = brand358(p);
          return { p: p, i: i, b: b,
            r: b === 'أخرى' ? 1e9
              : (rank358[b] != null ? rank358[b] : 1e8) };
        }).sort(function (a, b) {
          return a.r - b.r || a.i - b.i;
        });
        var lastBrand358 = null;
        sorted358.forEach(function (t, i) {
          var p = t.p;
          if (t.b !== lastBrand358) {
            lastBrand358 = t.b;
            var n358 = counts358[t.b];
            lines.push('🏭 ' + t.b + ' (' + (n358 === 1
              ? 'مادة واحدة' : n358 === 2 ? 'مادتين'
              : n358 + ' مواد') + ')');
          }
          var totals = getProductOrderTotals(p);
          totalUSD += totals.lineUSD;
          totalPieces += Number(p.orderedQty) || 0;
          var perBox = Number(p.piecesBox) || 0;
          if (perBox > 1) {
            var bx = Math.floor((Number(p.orderedQty) || 0) / perBox);
            totalBoxes += bx;
            boxedPieces += bx * perBox;
          }
          lines.push((i + 1) + ') ' + p.name);
          if (p.flavorQuantities &&
              Object.keys(p.flavorQuantities).length > 0) {
            Object.keys(p.flavorQuantities).forEach(function (f) {
              var q = p.flavorQuantities[f];
              if (q > 0) lines.push('   ' + f + ': ' + qtyText(p, q));
            });
          }
          lines.push('الكمية: ' + qtyText(p, p.orderedQty) +
            ' | السعر: ' + formatUSD(totals.lineUSD));
          lines.push('');
        });
        lines.push('——————');
        var remPieces = totalPieces - boxedPieces;
        var countText = items.length + ' أصناف | ' +
          (totalBoxes > 0
            ? totalBoxes + ' علبة' +
              (remPieces > 0 ? ' + ' + remPieces + ' قطعة' : '') +
              ' (' + totalPieces + ' قطعة)'
            : totalPieces + ' قطعة');
        lines.push('*المجموع: ' + formatUSD(totalUSD) +
          ' | ' + countText + '*');
        var url = 'https://wa.me/963937281077?text=' +
          encodeURIComponent(lines.join('\n'));
        /* Record first (write-ahead queue), under the same
           confirmed name, then open WhatsApp. Guard repeats so
           double taps cannot send/save the same order twice. */
        sendGuardUntil = Date.now() + 3000;
        try {
          if (typeof window.__synergyCaptureOrder === 'function') {
            window.__synergyCaptureOrder(orderTitle);
          }
        } catch (_) {}
        /* v244 owner: send goes straight out, cart is not
           opened/reopened; if it was already open, close it. */
        try {
          if (typeof closeQuickCartDrawer === 'function') {
            closeQuickCartDrawer();
          }
        } catch (_) {}
        window.open(url, '_blank', 'noopener,noreferrer');
        /* v359 #6: remember this exact cart so returning from
           WhatsApp offers «تصفير لطلب جديد / خليها» — never
           auto-clear. #15 note is consumed by capture+text. */
        try {
          if (typeof window.__synergyMarkAfterSend359 ===
              'function') window.__synergyMarkAfterSend359();
          window.__synergyPendingOrderNote359 = '';
          var noteEl359 = document.getElementById(
            'synergyCustomerNoteInput359');
          if (noteEl359) noteEl359.value = '';
        } catch (_) {}
        if (typeof showToast === 'function') {
          showToast('💬 جاري فتح واتساب لإرسال الطلبية');
        }
      }
      var wrapped = function () {
        if (customerMode()) {
          try {
            if (typeof currentProducts !== 'undefined' &&
                typeof getProductOrderTotals === 'function' &&
                typeof formatUSD === 'function') {
              return sendTidyText();
            }
          } catch (_) {}
          if (typeof window.sendOrderDirectlyToWhatsApp === 'function') {
            askCustomerName(function (name) {
              sendGuardUntil = Date.now() + 3000;
              try {
                if (typeof window.__synergyCaptureOrder === 'function') {
                  window.__synergyCaptureOrder(name);
                }
              } catch (_) {}
              try {
                if (typeof closeQuickCartDrawer === 'function') {
                  closeQuickCartDrawer();
                }
              } catch (_) {}
              try {
                if (typeof window.__synergyMarkAfterSend359 ===
                    'function') {
                  window.__synergyMarkAfterSend359();
                }
                window.__synergyPendingOrderNote359 = '';
                var noteEl359b = document.getElementById(
                  'synergyCustomerNoteInput359');
                if (noteEl359b) noteEl359b.value = '';
              } catch (_) {}
              window.sendOrderDirectlyToWhatsApp();
            });
            return;
          }
        }
        return orig.apply(this, arguments);
      };
      wrapped.__synergyTextSend = true;
      window.__synergySendTidyText = sendTidyText;
      window.shareCurrentOrderInvoiceImageWhatsApp = wrapped;
      /* v92: drawer text button uses same tidy format */
      var origDirect = window.sendOrderDirectlyToWhatsApp;
      if (typeof origDirect === 'function' &&
          !origDirect.__synergyTextSend) {
        var wrappedDirect = function () {
          if (customerMode()) return sendTidyText();
          return origDirect.apply(this, arguments);
        };
        wrappedDirect.__synergyTextSend = true;
        window.sendOrderDirectlyToWhatsApp = wrappedDirect;
      }
      return true;
    }
    /* v244 owner 2026-12-21: «وبعدا بتنبعت بدون ماتفتح
       السلة». The send button opens the name window directly
       and the order then goes out without opening/reopening
       the cart; tapping the cart bar itself still opens the
       cart for review (template onclick, untouched). The
       v243 capsule-tap intercept is deleted at root. */
    var tries = 0;
    var boot = function () {
      if (!install() && ++tries < 40) setTimeout(boot, 500);
    };
    boot();
  } catch (_) {}
})();
/* === customer order send text v86 end === */
/* === v93 owner: Cairo font + Tabler-style SVG icons (customer look) === */
(function () {
  try {
    if (window.__synergyLookV93) return;
    window.__synergyLookV93 = true;
    /* font embedded below, no external request */
    var st = document.createElement('style');
    st.textContent = '@font-face{font-family:Cairo;font-weight:500 700;font-display:swap;src:url(data:font/woff2;base64,d09GMgABAAAAADZIABAAAAAAoYwAADXkAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGoQSG6NcHJFGBmA/U1RBVEAAiiIRCAqBvXSBoUcLhhQAATYCJAOMJAQgBYRqB6VgDAcbM48XxJsdCegOxD24VREcidDtlAIkzTCKPA4PTEdk//+fknSMIRt9oKqZVTeRyMwiqK0PUdVGMpk8atgzAgQlwiuoFj0SlBAoEAmLmRYSEchS0LIQRdAhtw4PT9RzXbidN4gIRERKuddDK5xYTZYT38cGCYfo52i2m439YDzL5vf5qySnTBJTD1bw9UzygtgyuS8d8Aj6JN2dijnh+r2/3Uy9Qz2t/PBtm4lWOcaGdUShR2jsk1yeh98Pd+77E/e2trTkQBxVTEIdkUTpHvFsqdLfz/Nz+3PfewseYwyYg3aSg3YMPgIiVcqIGlkDRsZHomw+UqJf+diUXYhRfMWIomxm6zzL5kzDxFhFhXr479uvx991TnXfmTCprDcBFA5QI+lIIMmeQEWFVVjFEdL/90HX8Pw2eysJE5GUKD8h0h/p/0GiBR6tIIjRS1dx5aLddpXtRZTetZfMXftRbu8MctnHki9Vld0Mnk/FFK7JraoK5XRrBFBP7Lm99w25U5KkUIQUZC3BP9/f6J73K+GMGg+0yQJeYFuNdEqKL5UM/GgXACbauywZmGfOk31y6FqBy0bXRQdOgN6L/OC8kvPkg6oPg9rn31r7VwLR+JsFlEk2KevKN/uIPt2VtGr0hz8CbkrKu1pO+P29qmX7nwDMgiLlJRa7d6dzEleji7ElHULoUuvpif9AfHyAEAkqnEhspi5ww8UIgBQXDOJqL8gpRDnHVMZQhliu69qtW3e9XXUuyitKlx7Df7SsnUz1Lpc6wOkBoZIzML3dQ/qXS5JUCHFmdknJpSgMwmJRCnj+3VuzP7nbkuwCD7qQGNesmUloyaP+qEmgy1JdqWqKRCqO52BEqRInEQblJPCvptr3lTU8qwQq4TC0IvTcY30nVv4+ub2nvYNZjAhCCGGMMMY1QwhD/nUe5tIqQ5Dc3i0YBDQCE2Z/we9qgSUr0AfyvjdyC3sFQtWTI9gEd40VbqEcZDUkQOIDFDQgBrfKJNYryYQhEfpzonHivwCGcDb9IBvkJWSsvaRMmUqGY2GgQ82vWnkF5WAIYcUnXMxuMUe8kKbl2cIS+sKhYWQRFCBKetzIPKWQCmegKAImYAL23y6WQJHhSZUannR14RAMOAB6IOpBwUKFi5AqnViWbBI5chUoVKxEmXIVKlX5W43latWFkAkSIoxIpAyZ8hUpDQFdfNXA965zJwT3dZev0H2Wnz3ARgCqlIECT5koL3acu++TByw2y+iHcoj2a/y+reZUCBTdtAEE0Mc+Qh34NV2J/Inpj4mKBSEhKEGCQl5hUDfuqlGnHbXfkB369OqwVqt61Urly5IqXqQQQt5cObCBFCwmZOPuQhK3P6Tk0A6pOOJDnB8lerpBj5dnFwWWKcVKVpfrExQrG/TAK9Wwb64HiFZj1Tq8lrybnR6KgfplvVpai1cgVZJK483FK2H1KfQLdWBH3R2oAINAbIdpeAPP4DaMwdn023AQRqAfNkEbrIRGp6Y45RkKQbKF0leHzYTAIDTSCNF0aZ5XdxyxRYAZPLTRgAOC0jq34XBKIw6xslAMYr/SPm4qLWOnUlV+S1zGeKlE1d0dmBeCxbafhXfwCC7DSRiAnu6alxkoX+8BdEBy12EAxiiFd/eXc9vqHqpBArFvOWETNKPGJL7np3yRoznahDmS27I1C1Oc8embzmmSnGQQGD7pN57wqI97rzu+oBzEEC+5gz2YgDYoEiyGfYdPcJkcNWyu+oF2aIVyyIV4CABP4pDI0Q8YmUlXbBHoZ3yJV/EgbsZoHIyB6I2VURn5kRhB4R2OzMErCAhiGZ44o4g1FhiBsGu5FALseU0XLVSC9Qjxq28r6S89WyjJOu3iL9GQLe8SN9HQeF1goKUn08B0GQzYuj2NTvvBgMQuT8engyD8X1vy1E3vXQi9GLuZhp8tz3tsaGI56pMldEc8BfYdklY7FZN8Oj66eH3I5xytCfnRe2AvW81kP/haSJmVJlDctaPCJu/J9ZgBSrT79Oy56yyVLqMdf9xESZaxDos6bNHnJo1h/UlloqY0JiaNrt7Xo+XaJmib4voyzF9yrLact1QxC+nYWuT2IbXpuyG1jxG2C4juJ1U9TjystAuYhk9TQIIoOg4SgkikUycTiwiEvTbRGbyUPV7uYMBFrZdDAkJHhibAgAVJFcuk3lj1VIXFZRP04w1qINjirWjAMR0HEGSPY4K1uC41y9hrjDrc2wHuGm7ralSmmjuLWvWl25e74tA3x90+XL9QoTpVvlCj0P4s7joEYRvBG1u61CxVnOO3a6z6egW/XfviPk3guEkfbuvvKK/smGjtnF9FeAkvUe6fBtZB1rjYjELGPmMHw+Jm28KG41tQcx4Ka97NdQBfMxTNWY4P4DHDWVMA40OJUxBjcXRn17po5YdGHl8NdqMS06NeR/zO2WUYq756eYYwCBLShRiIQceF+ndKd6D+RCKjO1hbYixtzb4LZ3+uVHpytfJ0iOz1PY12zG4H5D72V5Gzti49EZ0GNqPW18I2rGT1tglbpxtQjbom0nuMZHwc79kmrNh8GUnwlummYkUt2d31j28IfDVG9LcVjlAZYvR1tFnNgSMoqhnjhFbRj+7g+QvkRgRf8dzJa1awBUP9sLFIzJkbWV/UCsVAlKT9m4zV7IgpVf9hZgJxuO9A+9TLnwa1AwYc7ek9sUf3sJsUoEZ3X9W9h0mOqm0XqGadp9p2bdWsa6i2naOwOjlKWKptrgugfm+T6ocuUF+1SfVJF/B7dXzcelfbKKmn21Ef7P3wwR4C3wEF74NC7W0d0lpohXq1upVK+ZBVS23xLRIKNaQJVe/myh2g4DZQqPxmouo3LleDgrOhUJkU+hKMKijmbxDqbBc85S/5Ll/ko5zIm3k5z+dJ4DDshQFvW26G2pPtfDUUvBkKXgsFr4RCLc5cSawmZ7samyI1KJepnulsAOzB2rNII6i6qaWqpKLKIKhLAP95QU/7k/qm88xnHK+z2mQ3K8/SD3zb1z3msz7ugx7Bvne535vc5TZYCY1Q45W7MHkSp1shEaJz2eyOFZYGHKD42h0cwXa5oLNs5pp3BZ6n3XnIWZi2RsMcM0XiRJY191iw75oEQVn1vYrFtLoyhgQOA7dR4dhXAofZPxw8Al12k7z4vmfj+HgHHdmagZ0KY5fu0AfsNuLYDW5sEGUzMNpbWX1OrVqVbNUR2OGl3VQcK25T3Ybe0aR4OY4jBS64Wueb1epv9pqP5lF+SJIqF4wwas4h7aDqy8HISN6I2ujYNLNRvm1JOEK/dAT6rfi0z9gGwoyLLsH4zPqe5zY8gizsr/shH3RPpZjdsTJDddycQkpI9yMWhdvowKgtqWUO0URr097tEyKST0PilpUUsGl123DFBavspqhYv5RwFd7IwAVzrLTBod2bNoB2uvdc1OcruB3TMvHSzizLzopklrVTbqcUdDgV4eSn7npxLiNswWHIHMfvwH82TGmLLStkSLrF1G/ZKBlD7VHKpxoBesr3a9ERpKSn+Y83ncOcSL8pxr7PHxm6cdQNNXqXDVZtuFVhe8Qr1a66Ahub484yvEZSpbZpFKTUvdak3PXbsdhvyXG+Szk11a2YuQMrPLfZfX6M+CRqXUcDsyKOVTknnBLXegAm8h8qQA8IIQh5Zya4ggPYAB9MQB+4oLaODURVTodgMvw+Dv8B8AfHbyjBO/iGf1ZgAt6CV+A8PMefFTzuPAbngQz3w32qyh3X4FAsKrJ81yGpmLqU+LQ3r0HXTi2+9VLcCzCaqrlTQULTyjj6raPXCL02uqYiprKOfG+79uxrp17cN/+fTiGkClUrpebCkursC9S7ojCUnxkBDPm5c5NNvqrY7VEXF4YOocOwEcAGLQgGEDgEh51h82AXHkr/rNZwJnrI57YDbFXL0yL+XBNOnLlw5cadB09iEvlKXXHVbXc88NAzz73x1iefzTIuCiEcEYiCWCiaUQkIIWQ6qGjpYGQNCWZEkL2C7BfMQUGOCnJSkNNHIxiCWBCJIPmClF5Ap3UORDuII+xPO9KAzt97C0hQpfrJnU5BPV9vcf8aAY434Wna1ef+I0Gv6vvZKiP3922f4/h8ePUe2w8beYbgPXH7JhPNjvQqzSAlEJgSSJ+T9PH2tnvnowdnf2xz3bixEPP5vKh5ROl4/ehd4mW7iNjVtU38WDjtmWZhOI3brFo0E9QHSsPtbMyxNtesR3glOqtZ9sZCcQ5LWRuCPMLpR86KzIxqYcHUmr+pwlN9WQ39GL+jIQvQQxcu2ugspV+9a2hZrYbjsjDhlowwNmPA6CwknBc6nF1FdTMfTf5nnEtc5ALn3hEY5Z6Ip2VcNffIQCLQMeEW7WeHegs7NSUHZtvvKlwnJxsaKg45wlYoYMie8d2CN+fNej/f57eZHyCkfOPXyj/BvE/V9Ac+8KZMovriOvk7PjPDR94yxddV7wPa58FrXvGMF6temnnIU57wgEcne8wd7nOP20yc7C5XuckNrnCN6/8KQuSvCK1adEGUUChTt4AeH778CAUKEipMi1brDNvn0NVvxMmpxrE2Bl1A+l3MYaI75H9JEgMTC4caLl08JiwI2LDnwJEzV+48eVsmQAiRaPGSpcuSq1CxSjXqNVtprQ5dem3Wb4ddBgwZsddBR5102jkXXHTJ/8a99d5Hn30lNhOeBIRwREE0JINkkRySRwqoaBhYWnHxQ0QoaGTIkiNvHlXz6TBgzJylv9hZbAknLtx48LKUv2DhosRJkiZTjgJFKvytTpMV1vhHpw3+9Z/tdtpt0LA9DjjihFPOOm/UmMtueeOdDz75gqnDXV9FqCACUREdkYiBmIilWQs6JjYO3tAfbqNHYZq/z5Cphaws4sNPoFARYiRIkSFbnhJVlmvQYpV12nXbaIutNOc9fwzfS0iPEhUatOkzYobPmi1fQkHCRIqVKPVM/vur1WrUarU26/XYpM82WvY77DhEb7A+1PqjbOgVG6Av4LeDAY8fJ8IQPF58+C7tUBSTzff2I5cdtk27Wrli6dOAEMkNi/jQIzvXpsjfs1KqXClQpRSrUApVKyVq7PTGNtWklMlzMndCNWRJYqEqXSJURvMdQkV6tlCenmPnx+rLm4xyCo1hdOEtlxNUkAjZfVnYJ9RsKAuR/ZUIO/NXIOyi17x0v/DyiEZhslFAeZ2XgrP3PRfip+yzt3DZDUWHN9j2LXngJO7vd2v4PwdaF8Z6gn/oIP/nWWABAc3KAyM3svICPP0ePAsCePm49SwAwbJUIG1tDyRAiRYUu/F6OJQVopX5v8vfqlEJcTnZ5FTYthdVMbXyLWm9GPaXD6M6adEarPcXHf38GQqNsz+eSGWKtfQMrOz9wTJZHW6Pv/lyrdHK+r+1aNkSJfbbuI6gGEHSDCdIiqbd7Q+ny+0Rc+1FWdVN2/V8Y7OQbqRdRVgK/BrzSzgpwbdnTaZyVGS6Uuu8LCM7P/nbZTzbnO5/csXqU/b1p0shr5xQ7gBwoBzc8qKsetnG8/X+TKUNkqIZluOJ/PWOto2jMQC0ZyNww3XDCYAN07/uA/PA3D1vnw/Me+fB+fp8cZ6Yb8/359fA/BlYD85jfC7mgdKfh55g/gCgKQCtQ3auZJLx6WZ7/pM92Z1dpG9L6tkt/DWrHSNnBXkVlDHFzZuetHUfDeVLp0VD0i/vm2m1uxlffugiSrciZk2CYG3miFBWyPgW3g7LZTa1y2tZ9MT/mZ4TIEy0ROl14Rq58SRyi5hEvmJRKy+lctVqNWq1WpsOPTbps82ugO15zAXxEWTRDJJxAMU824/qUeNTEF+FHtfeGWmv8KDWdtbuIzr0cBlTe+Q87QwpFrEoJ6+g9OQOdWvnmfg+W1RqNKjjMWIoi0Q2C3wL1ai1XL1GDXptslG/bbY6XaAgocJEiBROlBZNRx13zK006Bmgl8UN11x34/WGRx57cmn0xtM8eb3f6oR9XBzMZs0wxHqQ8P7AA8P/PSlj9c0KRwoddNghHCqUcWlbQJc+PSbMmBKwZsWGrUW8+fKxjJCfAEEChQgTSiRShGixYsRLlCBZqhTpxDIUK1WiUrUqzVq1WGm1VdZqs06XHt322m+fMZecd8Goi846B0G17AjIaUAzFORdMP4Fcx/Q+yxo/wFQYLVqJQheP9N91URKaWgWVUlmNfW8KgRqhhUG4/IbqKNd2pgH29yEWGskfke1Y5K/BeUsB+PqwbBVXwu01JKjTkPrdx+xCqrYfQ6zF4uhV5rpW+i+cbsemZUAb97EIWkjuz3XVZWl7Zz4Ah4V88+eDQvFVaCM0Wsw3tjihlVDU71oiA5SfAFOIU7YwqF7LuXhBZogmtGIa+hapN+JXN/ttPBUo0Z26PRtcKknaM7ayWqxhkvGRrNTGWIHJoArPSXKu3+9UQ58wMPbhaIiP/ChgGAWWLXyGc/Sc18EcMVFecHiuwBr+Ye/4l3pSiiqaniKV+cQ/cxRWQTtOYfBCX7m2lJME3v+fRhbeoOmAQMvbWlOWl93UJfwrzELnmFWZcESFZWh+SRrg7k8YSFfdr6dlqF7pukYFL9M8ImurATiYU7b/v/dZj165zD3RqYZ07cjogFNXWD2eSPSaR/ySVbzZLa7t3HZZ7TcCdxBG93e8pBVbswIUkpeIC7iSgUB7GwuzJUPSlQYdTesCVFEwCCVFAOTJBWMsvbR+lPkZ082tPuSUys/b76XocMIOQyKZftpbeCYVvfwcNE/CGIMK4rwbjhent8KKiv8gOSrZHxkUw3gIjpUxrkPzXPLVKNdTFjWLzrac1e8iEjqwQIGSNfyICUjuM0IAvhbYL7Ew+09oIJRKpqDl4V2mJ1WQ08MZnRhtWot0bi3z053ghOopE6c5ysrEwGYrMYU31kktm0sxc/ru9T6VQPZXyLAHEWkAEpgUB3yV5SUn6q0tB41jMbr33IYIRJTfuxqc5YZVFS4H7vL3MsrYJjiSgs5DvPeWcugLex+6Ly6plBleseVhNUqRqf6GxAZceh741D4fNyIB9QoIrbja9qmj/vrVSf3Jv7bzqnbmelNp/TbnOkcQkxxMX/dxaowQiupZsN4BcPxYmHOSxx5UUSUzyC/zUqos4gT+pT6WTot7EYnmWjvgdSPwXNR+63g8G46NbHjw3SsvxVm+0WeO0neah0K4YgVzE9VW4NL9vGUBu07d+9cvXPPbklome8uTVrXFCE3t6SUGV2IvjdZx7pfrjvEr3GmhYfLehKu/gxyRilU7c9mkQbqTmh/M7th+N0xho9Lu4WNmpww9rOgv/RbbOqWsqDXa1hms3hkdIY1z65iOY24gg2+X5MfSrlydPC2p712vNbIdGmB3TNWx3iJFg8FXU59OJMzKkLATcMPavRFMT3mJq70nHzpeOtVlkOAafPI9hRD+8g6Tnd8hp1BvvR5qydpxh7E+2MKpuu63K7mL5O4jag9UYS5Q18HH0+eaZQ86CYwa3jz2s09JGP6dH1zoKjU9GLLP8b312Uiv8vGpemjgcZqDWwLrqHvcn1NPg/ONEGhNXpm2Nukz9F2FHzovBF62P1NlEgPMlHVG9y0Jtb44plMREGs6XDgzJmEPQGt0+vD443nnIfi3JzeuXx35MZ4GLMzS5+b6OdenLR8gE11kPtPbmt5jWgC1fVe1QV0OZf01KZPVUf/5w5XjHJnflatftjRhCvPcaSFcDeTApOam9dPeYy5K30uDr4imNXv5X7RU35DBbe+YRDMwCm+ecTBhcatBcSUrWp5cyzrowHyvppuMQ4PHhNsXdtmTNQ6fzmLMSKMuG47Q7H/ZcqH5McdHUvW6P84n9eo0Hv8uf97+L28HKwfGrNFU9489CGyvzwPEMsqM8uaXGz+2pZiI3ma79vylLPaofhRW3Eluwsu+TfNiiIybzMYiQfR/DJ5Rr1aL1bYkYaO1TNnsu3sKRS3XbGhaFNrSdstRT3aLnamldfBVNvKnGgxM1tvONuX7NuuBL9PL1W1DQ+tCLnx3OZICW6XuuQNikHZ07qqnu18jrOpLgbqfo2tYRo0PjLNVNLmbHSNCt/s9W3m20iu1z2MI0CLGLSkOnq7GiejulHH3ntzDFpLsxlcn58v6V65TjQlxcz+GxWcnrUM0iUa77Ebmsu0R78cEODl/HMXPLaLIG8zEC4Y1kj/U6eN7ae5R3feMluVLLcCk9bsC4CoptjcyGIfdZHDMwSdk62fL3jD085lzd0/uljBCYPZ/fbmwX2NPppIy9P+kwoeA+256b0Ug3ycq4noRLfk/hfSmooxuv6V1VEbYx1BDlkX0zxkPGRVbrqSjNLR2Uok6RgF47q1WDDCwjoTgM0/xBTiUPtW1oULZHuqHeDPr9w4c+7J7GdSzV441bl5c0r2rl+2B/qsmCGPIX4dJdcu3VP++saRBvsOXXtkds7ksRK50w4Xeqv2T1Oet2+Njty4ovzmGIXg2UwXTR7jGeB4JyrBRNv/T4vAOAhTYpR4jz9JiucrLp5HPHlzRg/59t69cN+S7zMLnw++/Pw6FQKrGPaGy1f2xDH3nqDc3KqT+HZVCxwvCWwKz5drRog71spkI+RaO8GbnOHOaaeXlEd7XSdVbG8rxSU6s1zowVQ9C9JdpZehVW+A29+ox3AGI9idbjYgPxGMBa0v6HOdtNmkW0E2stZqyNPHs7pOhe6jHsFV1uRYhZY3RFBz1y0adnZKsThvUAnzmt+wv3EosnBT8xoMNA83vYj3to+R0dt99KaFHN4hODS1x44lbjdPrt679fsntbeO7zlO9Za3Xg475Luda/CWGvmfPL+ZUS24vvEQktPrJSmnPSPSIT7qXSp3+GaWsgtButoljz3xjA9+BEFxrjAHjsDN8J1Hdv6FdtW0WUUmqS3TID84o3GXw8yhs6cZ+Sb1tZdy2qaFsQYr76piFUzAcfhdbjZYqGbazCOT+JZp8GLdV8NQM23hk+qF+4gQXlx9IbiL9+BaCPaj0YDcNF2oAiAvvJg6DkAcee/oLdtzfSKYmDkVmlJZ8xhuzU2pwidfxboxyCoQfKTgRaWGjugaraPYJfwtFrBazQFrN+Wqt2q7Kx7Qc91nc965Tvl8Vxw8noP3HXAcgtSMrlMn39dp6cyZp/kmvHYfyuHGn5rS66He+Wl96NsoWUI9CU+S3TXLu4o5zWOiIBT8YAMocBy+SDv3i/NL+i6rcAKWK7d23/vfYNE1x+0ldJJC+/oYwW5O1PcPBu6w4CAABIWqkO9vIIPrvI5XAgIYEGHxZBxOG+ybh74AQ3AC/pEenajp39dN8/VPfU5IfL6H2GHssq8qrsK0fSkUPAp3w3Y097d5e87/0bsUP8sSHHPTarrIsC6V6a0nu5vWEWMtSnVXBrFYYpLLldcUr/EFBrcZn1migGGR+CPLQmEhLi6H5djnEjf7n1vjOPXeme+bCXhdYmu+oVKfIkaYNLAPjkPL62d4B1pgkQhNYb0nXV6igfwoaKBG2A+kbzsRHh9KFo4COCKifmRZKC7EJeWQHNNz6i2fsYDLnbkntycVSf9hBxKBBbswiiNaZZCLa0Y/oLMjT6GuTU55lKHz5tVohNarXASJcAKajp4RG2imd/kbHIeFpv10v4WBBbsg6kS07SHuL1tepI7P4GqP2nCfhxNXFa6aTnivV4BqztcJx93MFngly5NojbCd0TBWbHNEX4yGEpsKm8BjcALSSYPQ+NG2S9E/kcvvW/7m0crty27yBfhCX2Ibh5rvvbM9kc71Tous7POVEBPXVfshN7r5DN0QUSnjqFaWxIe03+4GJOm38/dHA20edY7vQuzq4ORqjsEwxZlUB+1iUcQRStoH2zpn4d7ojHYyEe2X98ut1+V5uUaZPNuY411nNauKoVDecvfsf7wbKWN7zkEsAVuU6atZNj9YPNcAXtI50JayO0LiiNiuDh6a4hj0U5wdErKLoj3kmgO6qlNwf19uUJFpzJtyZZ1sygaHRI+6JeOcsddrjN61vOz1lZHO/u95g/qoqv3o0mSssQue6RnluQEjU/GvxMWkC0uXGW+k+zweuu9GozM90K4YTKcUUwPG9DtVOgzH4aM3wem72ApN9Lw6X1r8k0l8kDw4kKlcd8WYeXs2gCzS1LrXDkoKbe309eM0go+cqs8me+pIXZQ1xAS947GoEP0ODfDHZKf5AA1oU5vgpr1puBjoXwe5x9s3rfECEZyAmT/ndYo0Y9oUrV5anIsbLQxcgy790p+KP/6uUbY7JvsIK3akrz4YfDGifEi6+WpVzv4pBhUqT0tS9inr7AFxQSfcgD3UHFt7ULVRsH/c3xiXJAd4pOQfOYpKJf9geIGR2dqH8YRC7aHuHkzAQzgOF2mDgL8lvb00MShyIviLqu4Vb3PWiOCECtnsullrl1B8ZHputi9l8kIcwecc3SvmOSMi2F7r5yQu//DiKMO5RD5wec9Ttz0cGSvVT4ufPkiBPByHO7C30ixVy03ACThFf5obE3OFubfhJvhi03c2HUc2QTu/Kjx0fsNgm1vT32PAKLbujOKa952cgJ+PyePk0ZkM2V8Tl8lrug8oMkzb48SsXkvqrQulR0oUqxFSn99GSaBVRbnXR2nKKtIqpL50AOjhOOwVOHdZyEq6VI7e2O3eAK03v+biBHx8hyJeOzqTrvUREnI5oftiRZZpu52Y02mJgh+qLbVOa5oqnm6FTabttWMhxMq2WdhB9JhkP5XM69fpU+m1+vw8ln66Tv7tDd8+6eF0+wUY5hNwuz2gYejbRSqtWF1Bv4PPF07ELkUfYPi9Hob3RiMGgcEn4wc93+HcoHe7b2WMvGUmQ/bVxGuiC9fixIxORyzUB9PZ8pas/elbXayCX9Zybarv9cMi4b6HTEm+dGOUSuu7NPbMUJrY4fRQ7hNc3XuNwxRaK7jpbziuquXKdeFv9L1P3dRrXD9lTLXBmji5pdZ1KtHcX6/GNwuLUdO5A3OlhF+jjie1BjShVcc1/rSfd+tNnNa5x7j+5+dRz4Xsr5xyckCffPv+5C743Cvjl3WOgnP/es7Cn5gftRu8K7nuXokxwZwBlesvgq8sqzRsFzo3y+t2U49pPdvm4PkXTsjxIyXRD6sANXwQRz7YhW51G8x8WfucK+l03s/tPArzgTs2/EZ0N9Lqr7t1TGh50wJkcMZmmLwRJGtiZAl5z1CLonGtJv5Q64MZeA2Ow2bmNhsXrreIFAJBsga7BvqinbFL58ht0rTR40bMLvs2/DAviZK/qw96PKtYMb/V/G62BhrTM2ueX5SbcGt+UgW+hOOwxNLSssL7k5xryTYkDNsUUNtSg5NjYz21ZGfdGL1d7Uy1mVoDwUhMuu3V3d2Qc91HaswQ75d5RTlSpI4U8RJ6iXzlhgvFHN15d47XhwQFjkfnNY2N2SIcN0bD4oKY7MstLLUFGhGD+/2Lf6c9B8F64ycCmd+5u1SyeS12u4/Ld3VuK2xDOelXSgJfdCAgyp96EDFDjNU9cCJj69H5oPWv9htYV3/Zi8tuLMztSnxf+B44w3F47kHLoVLvYm58iNCAbhG3tdF7xpjHEpF42P+84sSp92wtg9vZBYxaR/LdpKNaqN4nhfpV8B0QkTt6tvc3pYITnry5/l8WcG7lGs2CumY3mHOzHDaTJ3XBcuhIXlktVkHg5h4lIOr8KKh/c0H/HQBOwBR+RofoRP0ovIMjbmq/34dMLHsHo2e3ToDlntfBfr6iTdt807Cy2ToFT3fc5iq4LLERxncKkqzIXWQGIsbtpP6LmtLF77WxDWlcO2fvUTS/D82rut3AAhZPZaSx2njwH6R+uKp4lTfocy+3G3Qj1kXnKyxw//xevARsW+xYswc6VEBs6U5O/PK3eRd4//JreEO18MLCxfAye/Ld5ClRfYkiA72Oew1eAa/OaN+kqRZfqAqep2/RCr1fd58uFUsz/wlBqc1GGQe3kYofjyw57kyMK5bDcPKFK1y6OSTcHNdj+ogk0GguJBlPvuIz4su7fLow/SachgU4BrG53rl7smfhmW93+H2aDQp6iYfuEok6+FK+4EyD+/ICb52Xlziu5ifqvd4LfqM3nFl4/SW2Q7TyoT3SPRw4pfQx8Tfx7orq7wLdzSNdDaw7UTgxvYZ3w4xuA3gH6wjzbnabf+1jsb54T3J14WqTpNsnu9QxW5hFHUgXfcPtP9bSmb8msfctB+oFzoEOU9pqN6UqKox+z/2exm5vlml1WQwGl8mx/CysojJlrDZTakDlhA6X2YC6TFZmds1HmPuBe5rV0AVBegVaEkU8yiG3smVYMYynMwaTKavH04ph6ojSrRwKe8oiQ6Iz1qHMOTt5Y7oUbhAJcYMuzRsz4spcTAX4Oz02HyycAH+9N1t+bNKnnJx8dqr06Sz4c3bHp7OlZ6cml1nv720ZJDaf3pGIOx2OLkcXCzmPHr/XReTGK1ZVEXXaCuv1sYtOgB1KRz/brWsLqq4oXGFKWXPWIFuEDBYGMXt2WlVQniiceCB40uM2OZJ+F+P+5Htr37mL2P4tIvlGCR6lqhd7nxd7tJv6JrsMor+7vAoXNahVHWxsjJI09Q04y9HQcLkG06yO95ch1ejenvbHUlilbdIm/Wj7jyoKm+Xa1wT2icyAz3drv832OHH6Nc+naDF6jm7r8t97FPbpug2Ba/dkU9CSdWt25/fwoRuCgZdRJOnWtDOfVo/08dAkGuNj9+LoXHPLK4vsl4HKS7NZ5p3YpnYIqLlysQxWecq9ZfM4BSgXb5XeE6X7xSNL5pKAvVssvcaq3FX7CP/hw3b+f/HYomJx2L0Ibmrki6OeReSunZWdQPJSRMi/6u6+Ne8pbUp/XuBmf/dJZpWva2wjDb9Rw37Gy71v7xiTeqzm7crWCtizDYj7eOuo22w26i7eJvHQity3gvHWLU1bjGjTxtb1gqF5INmWmxcMsddTNqJGyhb2FsH4t7nfJUO8TdRdNht1G2+dpA/wN8sXR9yL4OWUdOtwBBsJDwW0Q2Fk2yyydSew7QLSLeA1KvbG7RqRo1KpHDxY6a8A07e8l9lcHvllnqnlZUbDKy0NIdRYNb6HHjEfASYb71UWl0d6lWeivcSgfURLGdAqCqhv7ZHuAcFvN3c7cims5+U+eFTuTrY/mkbeeG0EHtjcFBM2hK/5kJqr+03Xi8Q7L3Tv+6HKOrP3Upr+Kwgp7ff6DMP3+5Q7XScWT+0L2ftDjfVtTmnHQ/0AILI8p+/M4qz5mM21MzuecRwB8tyChKdV65tU1GYaVVX3Fqsyt5xXN+8jrcGTSX/8NgYORxZUuOUmY4Vm8o4fVv+Srca4dA7yr5z36hc5qnFkqpY3Kfyrxl6ggL23D6ujaHz5GPieiH9+6A/I4DILTxD10kNg/nuitu/ypwLO+W5tsMH49DB9EAATquc/vIepDXQJlJQYVhhkUpkc38IYGIZra5EHDAw7pdVs0BgE+VRgOG6+zWSJCnFCM5UE+ZSI79LBTBYoku7uPldEtrmbZ1FraTMoGd5loYExxqCGHkLKFWZfFsEsSwyJiANyiWGnVF7jwZKkoODQI7EVKvQ6Vp0KR1qtkbfqh1yGIiuOpUG5Xq9aBUyyUvbVl5nWtp1fCTxnJmqfHLswgn3BPsHGvJOl7+Koc3KcbjbDnnDW9kzoVSP2IvkIvMhU0QFYprfoEw/rTF/BPxWoHzWdGSAGxqM+LYhQCv+lrdIICOGpwAirmVYRpAjimnPAGtsT5eMozqQYHw+QEgQsM1HMiWs4M1fMi4dSZr6TMxYhrTUXYl6cS5n5QoEaGo8yC8W8OHcy84WylDhw6bXp5TUqVAGzVT3ABP8MIq2+1g4CBdKts6IXlMpqKijeiR4VOisInSkxu0l1epnQJW0sD5W5VurRYwq7nC6CjlA5s9fZXcfurNo6kIThVGgs3sQXjQBFVBxkweafNDbzDItrttQZWPeqeP+RXNEQhmFkBnXFE4MojBuFkwzGpbNKPt2Z55g8sIUxIDZ1VHuq8BUWdkumnVs6Efprt7Jt8y0TV8adPh6GatwajjEt6hBXbJhBwRjOmTGgVbMAY4iea583ONT7wxeZtdbWv88bqXGN503SYofkV7MLF7CtAdbk+kIjDBl2Q1AW11PReLGVxBXrNCgYYE2udkT44p7hKiM0fhURpiFjCBMY+nmHOjHYmvcs+ubAjr4trZN3bnQqYS1WGcESAuNCIn5gSZfFVaBd+F6YxEbYLXzA9qECizESkSJkkDFZXAV7DxfCbayvujQR2Ij485KOt9BvW4cMK5AD56ZkygqkUblVFgJWDVRfNQoCMHEViBK+b6UPbUNgCmomWl0hT1aPZ1erLANSXIX1Ia4as7G+6gjsng89YiPjLFxHF4KlwCG1uKqIOkCVAcMyIMKRA2ti1GOHxdUI3/zD9gzIRJO4EwT9EXGISBVX/rioynrGsJPYuoToiSEoMCSpKInIttsEe2Gx4CA4Cy7gSpdWgS2faiDPYINcL4Np2LyDwotzKhT056JaBIzff7VBstFmXTpaOmeSsFVN0ymZUEn94iQmuR/AkoVQmby6GAKwIjgKq3GkoR9/OaqhK4OKunLI70+4YOD8KpVvkT7lD1B33COGYu8r0HKiXfwhQ2UAa6XhJR9ac/y339RR4ceBYq3E8TJRF48bWgNL/SX/ysWNTxePCldEyt7x6fiz9ug5mrReXfL68psbVjVI93ynQmUpmTeOhPpWUvnX69qO0vp983CcVu7QeLHyv+afA4DdALm5OyfXoLsj/+KX+8NjN+MtM9hYLDx2TwMIBi4GD1BUafgO8Ngtr1w0ETOyQ+X6kAjPEhcld5yKkHRUx4OIxJJToTwOWBOADMgKkYEsmLxIDYFo5yBNiBNx880F5CCdFE6qnmZXlM2JNKGCiPmZCDrPKhEzVSloUyarqWedCrQBcszE4DlDEbgFyBPmnMzKNVHq3PQoDYR/StOcugeBFKq6+ZZ/1OmiZxPJjU4x4QY4dM1L1CDIC0Q+BwOaTO3QGGzxuGwHtNgsYKK9rIvXGiJZbSg5nSOF78R63IdpIhdpYtcFpJ4wP2F+DkS9Bm/M4n8Nou1mL5uZNKZH8ob1P5n8THurSqQYkLv6zHSvzIv6jMNWZNQkxy1HYrIca5xVVjyyXEjj0su1duKSwfti1pR6PGuh1K+46vCy3wps8HE7x1YEIikRlXWQ0oWGmGyP1RLkLMybS328ejiuXqlrIAqz9yiKI3jOdkTfqd2Nt3LWGJxCLaHHFGi1tFZnWnUxQ9jDBnrKYTGoNMUMEA7JaRRnrJZ1yjs4TqkZs74SbiqKUn5d7wib5HoL0mwQwlEENGGrhIYMy6T5pFv9q46QzWd8Q2Y3jpmc39kqkVaJHBhvx3pzu72ApFYKhoT5iCDXvQnzcyQYaxitdULukJpA6jU8lnoTacRaTkcUW2VkSl6n0uTUR3Ko0Gyot5Fa0pCeVCrWC/VYWwdyJCRDs3xmS0lOb0qUU1AYKxKyKmx2Uq/U29prxRScuRCjoVsmLZf1mhQI6Zf067n/BbcaGKEQYShxMMrIBXhdbYjFZCoThBVfrzagEMLuj8FdVD+5UGXZu3awsLBsCc2D789Ks2xCHtThR3YU6WyrY7JjEjvl1Z48hZfoIY9e5x2cjkEslG02d3BIMWRNafxIGuLALiQDT9Qs154YAvh5YG79iJ38wN6QqRifHLdUaJX2LMX2R+pdXrbXIAC84JRXp6IoMTva/0vH8TcAfLHP8TJ6VoceM5NODK++058B+j8+kIe/gtbt6wPyTFPw88miiffMU3hin/ZtCC9UiQ7LbAbddF2gAY0oZtmFdeDZZVchqA/hCcpEPyhFlXneQQsn0TNI7QxqED1ZS2WVy4qbZy1ELF4TjfBcU66JWDwGsGpJ3UtHy2vwclq7cF59cEA4YACuQ9TFtNMYogPbRkX95vJo6hgyhadqeB0Xx/doyQTr1MNVPZdk0tGcCc8rMTKTYAG4IDRgA5SBQSdPDrfIsKwtss7J4RiL+VBBemVtn1SDxmaNZKwClVwFjbDU7JZsLeTgQ0SXJ7Rlq7q2lbPImvMyi23CWZa9arFr2CppAnKUjBSquXoCjGUz6JX1+LmENbC7YVRyauLb3vwDXhaUSWIejrWFF8ZQCHOFqtRKSszXIGSiSs4u3m2xr8fIDEADHgI1IJkn1BJag1lBBPm57LZnEMJArAszc4Gs52mc2Hi0BGRX5BhRihTKbCQdqsbakP91TomF1+LhBYc3uM7iRgRhTuVuXrk7VGY3me+23PtIa5vT/nYzqbEt7nbm+/ZXbj3lhMc5S4ntT8V9kK4WI9AG7elDz9tsO1riFVNSOKZT9Lo6frzynIHVC92fataCgRmqVxf6nXWqSx0WcW7qD+SlcHUCk8pIHeuAdNJju41OiZoEwz8KOT/shlf6DDxbLd6Vb9MtI4hGRI7F0s8RHN9oOjFCYWvlCJWG3BEmAYcRFpKAK5hcmz0ggB4qLkISmZeJqFzLeV2APUmSxSkgli+QWJws+UIlSZMi9SkLzzRlZ9lRLZGLOCCX3hbOJ2HLnLk8CY6SRpItipk8Ls48Wzwluks/7nyd7U2r8hBr53qyPK9ZuCyZWciSBTspkuXLNtXyRLDw+aLxrvgEokjLNR9B3PcNt4EAL0VBt9FcUyfurZZNokTGMGpcfBZ9bRGuoAUkBdy2MPN0z04wlp0UyE4dAs+zBd7QnLzXXoo0tVwgXjyhimc63MNuSGIpPh6PS74GVUOY2sMNqz34kjlt9YqLX3n0olARDdGRDCKRLGIgOcRE8l+D9NpqQUPHwHxALHYrh8vjC4QisaQNkX51b0zBlbvTq9Qare6DtP/qGjtNZovVZndgOABCMIJiOEFSNMNyvCBKsqJqumFatuN6fhBGcZJmeVFWdfOlyTdjmj9QnH15cuR2/s9oimZYjhdESVZUTTdMy3Zczw/CKE7SLC/Kqm5a7U631x8MR+PJdDZfLFfrzXa3PxwBRJhQxoVU2ljn+UEYxUma5UVZ1U3b9cM4zcu67cd53c/7EYvuYx73/SwJgUCUZEXVdMO0bMf1UDSjakFDx8DEwtaKg4uHT0BIREyiDUJKRk6hnVIHFTUNLR09A5RRJxMzCysbOwcMDgCCwBAoDI5AotAYLC5YH4FIIlOoNDqDyWJzuDy+QBh2ZOsXS6QyuUKpUmu0Or3BaDJbrDY7ewdHJ2cXVzd3D0+vYlicwvfRr9FG185UMDrpi4cKJ97vklgcnoQxsxB1oBd1JPBucLD5Sq5mp/42rmcO0cmmLtuC/bOsFg3CGmVpliKrBCMtHVZEZEvOuWhvEDnwQFLUQAAyVKwVIVLhpTZk7KBMFlI4ghGJIvJacTBykE2lpgKUUoku4QZulai1pUhZQ4vJzCKqyNqqApIQ2OKRI1mtQAEkIh6AQIKxk0IsOhk5lNaWoGVCgWUImqYiZVCgRacpFEqAWw1hpoi00LtoD20tC6DLTmoPuWshU5LVYwikO+LuIhiXl/YnQHxQ34/CDi0WgIT6KZf3YUk8a6mikoWVR3KiccbOSoLMOxtzzpZQEtLhiI4g7KK2xxwhgUAsOoPRIqPIqoAYkpWKwuyidkktkGl2WiiQaYUJpXRzy5Edb+wztmKKpWVwxikUWQ5R+0D2JIJgIkECFfuNQgpCsurNYvYdxGygRigQUkQkMoD/dzhYBqteXY7GP+vHstZ3dIQCJCAFvlQu+6Np7+949nNd/as/ZqNdx13oR0rhlHvGWNt/bRx/z7uTB2v/Ku39beuXl4nzxP7HH3Xx0b2fz/yduBxVn4gqQWNxX+AvW2oCkQz8Nl6103ipKI5iiDcF911HaD3t/B6Q7I6nD/9PnFJO8k1GHT+tHKHTk2m3XvP886N0f+g0re9aVzejgad8l3c/cp2ePtoZ4Ka8pLBBHYDZVoryPrwOZ8T9Wug6Y0TdkPO4/REMz3TwX7lJ6ekmoc6NDlHjpeedHXQl4aX3CWvmpKEXoC6PRwHtWu1E28MdDStDhj36ELGkPbmTYQpG7L64uXjST9kEw5EnECYUeF2ugA9nfvq8nbcHiJe4Thtv3m4v0jvO6mR17l5wgxox290P6XFe/jkvMQ+si6wTDM6CB4cnkt7Nz44ZteYcEXMY3N+09WO6GI2WixchglBoDBaHJxBJll0UGoPF4QlEUuRd0vNN9z7sdqZiKrxegdoedq3Z9X/pp9KMnThvf7+Y5Y9fWpPCIWmZkMvWr6Uv572pze2h059zU5/Xv6gmEfamZKKZ4+hezzqH+SZP4dkni4pCY2KyGErpa8MyFkUTWI/4jd9ndoLiLMKHjAu/w/eObzspVapyBd2bCV9Rh1ysfRmEKLDJskfoPdS+9xq9w56mUi1VrkgT5GndNQb717RVo64dNYP6unUdT89P7f6vee7sLf9L30OsAAAA) format(woff2)}@font-face{font-family:Cairo;font-weight:800 900;font-display:swap;src:url(data:font/woff2;base64,d09GMgABAAAAADZAABAAAAAAoawAADXcAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGoQSG6NKHJFGBmA/U1RBVEAAiiIRCAqBvhyBoF8LhhQAATYCJAOMJAQgBYRyB6VgDAcbwY4XxNt3UtwO4Hi6eq0Ktk160J1Uh4UfCVEEGwcKMPsq2f//JyWVMTQNmrSAOnHb/ijBWVlBcFdlKFQls8kwldCrz6PObpyVmOWWCcHBMBwFw0PIKAlC4syUonDJpSA+8PK9rie8iYLIJ4goiCgMjPHkl/pin5ZEbvRrqLAwb8eJGb7jTfXeq/5apugNMYsc0URBGyVR2mrs2shigsIyO3CxHP++6wljfz8spjlDX6gdP3gx0a6GY4Vni5seobFPcn+en9ufc99b8N5YwyjHwDFGpx2gU7CSj40JJthFlIVVtEH2wIyPXdvw/DZ7qKANClIGtNgg6pChEh/QRgTBwokBKCVioM1bhgsWdy7jKr3IRV7Goq69sbUek+v76owKhcF/337/ueucqu73Bl1I4g2gz/JhoVlFuMiwRbAkWQGhmggL/KeLglgL69m9gAJUiOWjAMgiOFbxiQwbEYcWbZwDeuCf7+/Zr31eUxBxRGGTJVFSEkPGCTTzwf4tgPzBdZWSTtSLw+C8kvPkg6qPAATclJR3tZzwg6r315Lmlpr5au8QkchykoSBeeY82ScHTgcuu+9VJiVS9IdB7fNv2soSiKa/sVkuJdkK1ylvfMT/vxuqq4S/hbZ098BJNK//DzcNQ0+wurX9cHaA8K6V2hBwxTDo7rirEUGC/6/lN+QP72xuRXB6CqGSMzA93T9e8pObFCGkmdnNClyKwiAsFqVwFh74v3fa79pPJMKlOCdG8QRd42GOHZ8mcYFEggFm1H6v9u9t6C64AVKZuMgI962EC73bEF9ZkYwrkMrUOgRVoSpkZf9PZ1Va3yXvlNo9oCX24iGk1jHlHMSSyla5LKtldbP9ZprfPXcvdC+hSoYut2RY8gEghgScYzhJemFyQXZhcFF2QbhJeO/8R6e5SmC5cvVfWlUa9nj7Au/LRehwhUvpkNbaut+WMcMeeHR801f+qe5khJiuwa4f2QXR9vUk1b3nNQyLaYZGGhEjRoy8nT1/Q37GVv0+nbjYaDfGBASUJ6A96nhe/r/xXwMizQVACPCNTgszPutqDpYl7Yqal82lEV/glYhOtBWZAWigF8gNv+lJJO09bHBG6YT9EyBo5WkAri3d1DLLNL3sRGYIJSbAh+MfeLSG5UO0ap5wzDaGIZBgiw/tZK/ystVCsGgSSEYGmVkBZaUPYS8Igvy6pIhahDYrq9BiWoKCCIC+AAgg6+rTZ6ix5qz1ZM+ZK3d9eRposOF8jTbWeBNNNp0/2OKWQEyRNWSsqZZ6c+RtqBEoAIzB/KiduwdHQv594eQpwH5OjpsLBDQAMBoZAEHZbGzqmeWVG5cWzgX+UTL+VS4B8/XfHFMLReOshR4BIJD/GXFn3RQH7vIGTQcIcYkhBsIi00F5ScCaXqNqpYrluuCUo9Idssc2G6yxgpeTlVmLBhoVECUCoVVjhlLnhNB9EGL1IQhJVoOQ5mWpoIh6oa505wVLlagp7dL/2qjJelK3BR/W/f5V+Bb0uu53Lvf6DYkKylWnfLpGLfYWAUG5Dpma7JOA1eFgDRyXLoirHvsN7+EpdEAzlEM+XMosh+OQCftgB6yDBFjizk9uzAnTYEKXxuwOWwmCPWATm2CCtTUvaV+6E4wv7mixxwZzEDZ2yQGrdty/QtW20lzjbLl0HZvFwDoz0P4D68hwI9X9o38zfITncBvqoRDOQSpsibdsm4HztR7ABzS9jgCIYBbah39qYa1/gylww6Jnpqn8ci4h/TPf5/OsPhnNmyhfzEO5OgfTnuasSnlmpXkKaEJ9dqdvu9rX/bK3AWNgB3NSBRJwBXuQIqKSn/Ae6lGxHfN1ANgCq2EMPGAGLZShksGs/piRu9SSi8bf8TFexv1ojerIjxPxXKyNifBGZ+iiIqQY4CU0RDKU/vREij+eOIOUiF4ADaG2qkaJRbCEGNrJx7AC8oZaQkipT4/HhBjrc9ZiYvKWIKDU43lunoWAXB2zeuZCgCH18/p8HaSMvtWmW31l11DJ8mjIAf10f8Wn997e5/q9KfFx/5r8hOElzWGQHrGqEWoDDDHoZxHr3anI9yscJ2JPYZLgMGHC3WWcFRO5e6Q6rZo3b+G5GtlX2Xz/NLn3NTb2qj2HYdpozbSY3L02U8jj76C9zdf2pnnH/VTtvacpK63dcylxoqzUxsJxSjNtzBqnGVPAhPHeY59xPDgCvsL7OSagm9qYTyTTjoAZTCJqSnUPYQX/OKZIBQEVViMBBhDvLwIExDDcWGXVm3bqsaHCIOCKBgasQKgtxaOXiAsKOLAuOlEH6iJcp7pzrzp9AHhM7xtUVu3bMnAk0XC/r3sTPnL8Er1hh4E1+xJ2EbDETXbDoxleLzKQW064cXJCJ2oRb8q1JkVAbojJ/GR9kIAGVR0fKDv5rCCvAwMmV1tD6pzhxm/O1AJ2r7xmoE5N5gF0bIlrjJ5SupLvHVMVhcxR7dcnUM719Rn03ClFf33alFMLCKtR5ttiHrRCXlz666wL+m9+34b4L1Fvzc0pYD4xMDKLC/R4yQq2cjuZXyc+XFu5rWzLfbvyeK5dSs31SyOWvXs/0vDQ6kocu3Ln6H7femH/HGRjNdYgD5wWj3ULTvY2QA5FeQ6co9Bn1Isjt6h5010YWruLOqWaVco179WB2+mzEfpMWxy0fJy1rMKqDArmGHZau5LMjgHiQ3/8AnMYwi9q3eJNi4NhONbcNgnDH4b79pdzX5/ixC/j8aNO1k2Ip8ZcMgv07b6Vd3/EbMDdgACKh3FoR9VQvfGlUCfG+gJUDvGGPdkMc9IOcYRjiEhotnEM9XP4OVLW22EPvazHdHfYW30CthFgq/tsqT1ZXK8Knaojb+D28QbuOew2gN0IoNW1VE3JEeklZ1mVWbZcbShNVQAIqRIKLG/rCrAaAKnKiuQltHyAJQiCnWehj/naPhdgHwLCt7M167Py7ptZmC/nCWSOzJHZdmcfhA7kertSgE0C2AmAXQYgT9pVNy3K9dSUOqqp56is8npIuQw96Z+ekHOqSZkWJE3BEpcGDdRvf6X3w3zQyQNlqMfDJn2u3/qp77vDza51ua/7dVZf8jEf8Ky3Yx92YHn1e0zroN1R9GDaxlkn2Cj9WlVZBSnEy/llsPuBtR54lTnMWY9s5vZtnO6LzVB0HZLhHeSnPoOQ0NufxZifOiFiK+Yexq2DaZj3TG09X4CrHtU2ZdfGVX3/+q6EpuF1pmTnhwJ9Dz0cT1qboiLkZjf2mNzVyVF7vD+F/Qvwj0qqY7Qoyviu3IOKNTaTyKCwNCZE3lp2sUU7ZTJsLV9rkz27JfZgj6pT2hhOvR+Z1fyLQ/IMuey7Eo4h6RahqJMPjKVMnMoRCUge7OkPtWBCQA2bR39PXwCjX/SJUvtYPR8br0wc+Igkju2W+86JbZqJdLTvZ/L7ySWdsXxhKpT2PDiKQyc9OzmLR6XJvmt0Vg+CQ12gbHBGyAWeLysbSlvmiOqtbtPQdkBNTV1yXm9c4und8Y3fwOVh+hDUdou2rT1q94j+Wii91nNt6LDNYn2GmeVjjWHInHhn+TyKbX4PecYnZNhwZvlBoga4/3gXYg1KKO8tFcqabOYeoaQc26YDaBzuXYJb0t+dH8oHvPxvMJ/XenV1pNCRC7avZtYX2SLeg6MZdSR/m9amlMLUxw8cjV2idvlxZvqPeAKFFL1tca4MHIBHoRpYsRPh2ARvbIQGS2H1YB7AGQr++wdAfxF8R/DR5s/Zw2s8bx4m3EYr6lGJm02h4MrOOXZyTmQjtRz4o3e4viCMveS0oZWk5nJlB4ntd+JRN3L+c5ekzJFwJSmERkG63gXvZXK/wJwuXWeUw05rbO1kKdnhpJOoY6cmc/GzdzmZkjTUJCJ/lDmqOesgBIj6vkd0cU0iNN0SKoTtJh9Zo/i8lhIiAABwdeI2gb7rwC4tTs2XxLBx3YTMLRgyWq3L+Hdd9SCngFBSUStj5+Y14pxGHW6574Gnnun0ynsffGdcRJBCGjkoLr6E8NFjxI1XdjkJysPR2IiIS0JXhHJF5AsVC90UKl2JCFqsUOYLJU4oK3ZQqzgzE7xOKQm/l0qGp473VgEDjEZjLadycPf91fPfpEF4EK7yLlyYMx90D676n1QOQfVD2idA+pw3NRbE/7XIY5D/jp09E7I48i5XQXaJJKZhB2z7JwC8qXf3xVOJU96dIBM6Mbp6/i6OD8m2i1v6aB/FYwRpnH2DeeB3L4pbmTEivWxrTJCFO3+EqsoJ7XrZu0IbHlRQdCWBeibUnvKbS6zPMI9yZzSfhdkh92UitebGO52fma/JkXbkkE06mWS9kb/QPiqVNSRH9RJq0yW1FwLVRYxK8ZUfHOJyo0nRTq9OjSoVKxCToiLDIYSIOpJJQhEvEemYtxY0FBfGLk6MkChieCgMV/4oaFixQkUKD0QjTPmZBDFD7Hvs4Tl/mf2CYvTDo+A/ZLH3A/Ps3uqs/wsDH7nyv/bB/9555T+fQm8QJp+l3PDSU1dDL5g98KvH7vsp3yO3fO+uDt/ku6PRZS0aXND8LYguAG2brZIhGQ4Fa3YcDFKllkY9HQOjVbbZ66KrChZ6feZeQUZmYIQtJI+JQlEd5F+SISAkZs6KipqWK0++AoUK150cQqVMhRpaDZqYmHXr4eQxaNgEvw222GGPQ5Kly3bcKWecc8ElV+QrdlOpClVq1Gmn98ob73zwiTpM+AowpJCDPDRBFk1RhJLwJUaKUlIp0aAoaDwmWKZEzFiy1ZUjFx58BAgRppseFJTUylWro9eoVbsuNg59BgwZN229zbbbbb/D0mQ55qTTzjrvosvyFLmhRLlK1WrVa9Pptbfe+0hsl3tSBzggjVzkI4MCFKK4hAgRI0ctuVSrz3M4kFTm85y48eInyCC16hk0a9PBopdLP59J0EZb7bTXASkyHHFCl+o+vAbXGo5DxoINexrO3HnzF2wwDR2jFot0so7Jnz8lySbb7LLPQakyHZVDKVeh65CDZdfbcqNdxYILCF8hQDUsWRooVAOqrKrRppNie++H6hXKcUCShRbhsoHoFgopdtBLTIxa2nShaEVjWtykljWuJU1peX7H5Gwuk+Lr35kT4ho4+2O5ut3NVde9HFzZ7mJCe5/jcIX+M+hVYwu0qIn1IaWbruDMemLdo3go7K8d7Ph1g4f2zcjqYXhpIHocPdJxAHk0GAEY5D1oPC2vLNd7qQ5TVL63mdc5si+8R/X/txT/VgDO0mHhUqANH+A3FQNQoWFVVQDkD0j9Mty6OTcOUQBLH7PiEAASs8wATqf6AdIAJGUFAPYOxVuhoKfRU4T/u2y2BtdwdD3MKolss12+65No4ga9GPaXD8IqbpDW2/XR0f+ojqHQOPvDkVgiW6pUW11+kHmyOtwef+PpXKH0/yQCR2VnlUJ9NqwDIISgOEExnCDJiqoZluPBXHtRVnXTdj2fIYjHz4A2yUxjSK83v4SXFnwXrMlUjhqN12L5a9I6fdVjxXi2Od3/xJLZM+P+p4qOJTHSlYQDYMBcuqRZXvSaddN2vam0QVI0w3Kcoc/va41ZCkQNxuDP5Q/yRwYA4M/p4T3w65PrrOajn2I2WV7Brz/w+0q/47pEv9eByRtPk/4NAXBmA87LePer9yXeAOjnk82TnZMdk+3cbwm9alS2ssVDRn6A9wGygODj4zc0E5+zP36olIxOsrJS6isx3kK+4pyFqPVQitwzGH0WF8dEWxmPr6eyKfFiNr05VTXySf5P92DajJnqrEcuXHQuL9qOb8+dt+FYUz/AjTXV4pa3uvXNtK2dzbavQx0DAPgK4OnMwrB4zjORh8PMSba6chkFrV3ocF350OxddqAuH3Z2iA4dXEZaPOQ8594sFSWuHdbiesQO6oXTY+JHbONR2bCm5czJXG4ufN68rJMk0QabbJQuU4bjcpxQWkS6DBlrrqXGmqTqoth117Rlk7D8ChaLy02ateyXH3rk8aKxoq/LyFv5q0fYp2Qe2XcjguKZROUfzBj+70kRxQ8zCiXyFSpgzoKCij07ahoOXLlz48ufn0DBggxUpVINjVpaOvUaGBk0adHMZJE2Zp06dLOy6GHXa9gInwlTVltpm6122GWnPfbZK1mqFFfkuqpWnUpVqtUoVwHh/+04AMCHAICaA/A1UHyB8gbA9AHA+wIAgCD/91oEUf9fW+F5Ry8lQ7OceZLeTmkUJUGQKbwKYC9+BTljisz8Yj63IuavjT9S+bG4YB6Wn3ki3iwymleihDzN5ErTUPnxA5cnifHTmp3YWb1c5l1ouH72LGb2KvibV+GJ9NUbytpEbe+IGwAeki9Y9cxaNHYbEEZoD6bnrOGGSaNMtbBRiBAhgODVFzsOGQE8MRmFsSIU4gpfxRauHHTF63czPEnnTjW17/ZIRY/pzPZRmBmljcm0kxtmd63AnV41eRr//CqP6J57o8WL3nn3zGyexN57PfFkP11LgG81U4nk+8CsfvnVyqUvY14k57Mvz7CmQZ03C8X7Hj3TwD1blHlW/rWNpKZACxCIMtuT9FDUuPb4ZzagOxpXTqRNyRtWMtrM93y6QUKfznax4KC+s6KpU/oMgQ9qyvIsrnuq6vU7LRqacWRoQloH+q9RLAGsOmcYKEG1+SDvl0J5m6+WE2bNRqV/k184fCAfkduWyYwouo2+QVhiXiM2QCc5XjL+cgGKxEmwRkiRgEEV70kG4vBhKOhD+0w9On4iLSND4fbxmQc/Z2raWRsj6s8sVeOFtJa0z44nk5Ox5A6yxBCSxIcCXcIWmTkQBywGqr0Mkn9h6fTkWHCJGA96Z0+LN9kOND25BxRPNliObl9OJ2lGHZjGAdHVXpDRDFkzHIG+C0szvLl7BBiHkXpwjJvl56KDVxCRpuOweFqq1i7OSfZ82YOVFIFJwZQIIAu1jOEvBStXiAgT9R061psa3WqwYcMUSQH0LIOWgTST2p1csPO4Zev0QF9a2udV98sYI+op6fTTeXVHkEElxr4cJViPFSxynu1QatryCBkNZJZ28QexW03fqxc9cj3jfJ3ZYfVXkCnXTN+cFMGG3gB6y9YozXs9SfNNi6wMtzVVkrVlRW96yvp0vu2IaynueUOMaH3TaYTO6xF4meHd2sylSGq5N5AczLJRRk+upN08UdO70XEC3BUQ9XvwTB0OA4+bQjd9crqhB+9NZZeR3ee2cpL+SgUsaWmXYobmOsov8y4ElawRlQ7pryvll+ozUHwdGQ8TPrK9vbSV3ZIyrWdMMTLWezp1dfCWe9D2y7WH+MlJsZP49QUzfZUlYwjDfuOsMdHfNHoVDykCQiKWN2pzRucZD7WXzVVIWpSlQac38bSz8sh4FyVFsmUJdZviu2Iar00LGZPp0ajMw52Jz1iIcwuMj1QxqiVqvOa+h3O5wzYC4sbpRYW+IE7M7uIyF5czX7gwXoDAtTZZzzEMMmVhhyDkgeK7fRzX5nwP9GYdyTnbqvbH2aOXhSZ2T2KsqfMk7iJeaSTruuz3QAcf7brQKHl4HWMXDG9ltR7K4jCYZSYHSMPWV1v+qpaSdiD/asSFvGYPQztkXdyUPtbKmoykEUmhpdcYdeM2v95jRDRRBM4eyEkeW5LNVu7JX/RgBxnZ9Aa3aok7YZuicH7ZdURzIuwe6QlWKFmW2TEYjJ3Pj+/rRE+CNwizY6aKOuisi41aAcTP0HAZnmJ8fQZIeFyoPTkFsGMnNKPKgrdg/FiBzrD9t3x2C9hg5TkKZcmow3BvuxTSPTWvHfELQPtGiOXWxIbCTA6YjLehYMwELaEYSiEdtZvHLM40+gaympgSGKle6BUe+WsFJPb7mGAhbXMZU/h8lvZ1JsXMzdO04Y9lWNv3M2q8pOLwKFH/KeY5UDgFVx0+wZb2+WBtPnuyWNBp5YPebxxjQZzVHLJah7JYs8olpSIoqNHZhOkaVUPrqSmDxhHnaUdPkSyJEbX9wKHUSxst69Uy0IlYPTIQKZk4oz1nTtF23U0LinVkmqy7jNSheLmNVl6EVNvWtlo5jZ1uuHvn7NtvBkGbXoHiY68bWinmuhOblIm4XIrJCxQ7ZXOrut1FAm/7/iwiA8XfpGuYAvUfmRrNaC0bXb3FXfP61vgykpsee7Qz0AoGraqO5tJkSuo2rGW87m5PswamLy7N6P65RS0tl9N+vVkWpUhMzzoFsirVo2MJpjLr235ZkFBp+7ULHpVhg2Y/8csZw4xu/KxiHC7Kn0eX7uzOJe0U0qArjyS1k5psHTyVu+432GBltH4+7Yt8w7kMzkMzc3h+objqILknxvdQDGzn9yL5n1Y4B7ij+ZUoBtl4CJ/6UyMu6UeH963+Z76R8Y/J26vUYJq6CtsEbbQySI5mjpZpO6NNc988QmWSylEGx3VnpWQLVx5yBnweN38fWxgPdJAD5vGjN6zz5fXSfUXnXtW1ZxmwwUtJURxmDp9kQ4Tly9aR+s39zNwsvsL49lSy+SE6J7/YynH0pIKQd8CcTkwsNw4v7fASgnrtEfcU4+1UiJC75oxYyBl3ADdfqQSRR75aJBAH7nlbanSaRv7Uu8jwUsMnxvAXY7YaA7DdnFH9/JiTTteHs1DwowzD3TB5xQWpWhov1fYujjnbUA23KXGyJE44qoHORiaZviH31EQpc25WPrPJnfPFbJRbHRuuJWBKl/F6DghbyrCLkdk4aMRqzENf5nyMUCBFkPmP2TC020zYKzKetxN7RORR7TRagRG9FO05LKMiNjRnofDz3YOHirxUhTNxnuJwwYZKMX1bX834UsNY5RTjZ2gpsOdLrPnEzQzXKzYxU5d7VKrUwwMbJmuXOuux3XzwDHrbVhTK7gl70qDfVYt/zcrwIWCM/UAbK3zwApLLBUcoJ3iN+QsymssV7ZwFGXWJV6SOopVEjuMaO7mu554LRkJgnNs2B/6GysM3o/xOi7FKSVishdQKxpxbxdX9enL9pJcyk5zzfCc5bWNKWVRuiDcQBBW0wdhEI/gJQQ/z07BYLX8YoKAN9mCsfB6WIFkXDuHHLVXvE++pHPohyFa+RIljxwA4OE7Z6DEAttKA4DOZOt7W3bZ/i26iUNmlVmejvpF0Rp+4TKIhV2MwwiV3muKy9NOSCmft438UFwSCC4ro3Qz01OWQh+BQz4uH1OlvKyLgB91fEGiFwL9YuVDJX18tr7bKquRVkVe+hp7fomvcKj3K868SfZ/VRXHTjkIj072SlWEFDHcs8FiqD/IGu3F60/usqt4j46ANDpXTSwXhkbI9YrVEQyxHvxI7FGiITde5QpOIBxi8OCk/lYAHrR36rcqkyqeiOljXvqRUudT+EfgYWiE6VrbW75/GHFT0Z0BP4S6Fcw4vQAfQ6iKnpRg8gdOwBnojUXzn/tgSbFwlre0rJ6ClkbUxOsMWfKQ8zh5ekcApVKbkFfy0kb4psKmi0rFYcj6IfjUt4bTklcArJsFg14La+CwdvbalLbUEP1df/i0W0z1GO7KF2BHTGFlLSgA/Qyssmb0vWtC91A2Nd96K/iL/SKJ014Q5LdqMY42+p7PhH4/AegDVtJB8UKc8Xladbuf16rJu1Jq7PQw8/G+mmxP204UXitmZVSz5gnWHL9Is+2XanZ+W4/NkpkxJdUqn6BewBFphEbgvUrAeEOSxBr3Ow7RX5ZfUB7Xd7w14bf463pw0PfF+U90KAX7C8aQn37hIs7xR3lqNtLBLT1pxdfIXmoBfEpCAeWiD5bQiLn72sStMgfQTtlsWaqCIVmmvNT0H53oO5/9h5VdgvxHHtywszjZXq7u4RbRH32aMFhoSMj5MTmedexOcf4U40vu8kDKx2VaiDOdumcz09tLk6mFqT1Jubs5Tb3/e8hSK7N29ylT2VXi0ZpnAoa0xp5vTRQc7GB24jAwzrpNxUCTIaC3XmZDC/u/vLGOQkyppOb9ISSo0qqgyHr2/OEjqS+fJshTZ+5Nl519Crqfb8IV8emM4hmsEEzWvGaLloDnLp/BAzx2zzDVPNFUa/W3mKNeA512JmU/3zmm6A/6d+DfX2QErR9g/QJ8pzbzlSvuIxS9gXkjz6Ty5op6GOpHLI9bdCkIbtMIXvgn1GsSZe/rwSS1PfMAkBWv1nLSR+mUl1U4VAS2P0sToW+VLg+0NryRwE2TUnLs5B+dYRx7M48k4Ia8W1ur7Coqc6w/jRa4+sf4mvqysZ1pcD1qhDXrOepZGVk99E59jtLVUrQjM7etPFi7AJH9qxV+He999wkof7Ycmf37nBMI9PKWGlxTTLEXxS7LmdHFFUtuCL9O2Dag9k2wbdzpROjGctdChF2K3Z0jRSjj5GxPq/l+F08r1O0h+BAELoRWmccpWdUvzYdsXl3KmXOJSZZSEXXm4KEvgmksJV63gmA3xfR+ll8L6X8wyplyiUWfU/nflUUwmLMb4hAtXpP4oAq1VD09SK5OXpXihZGnmUoLBO24Q07H9R76dPgh88HADILTBtbQ9RcFC+yBi9twZPiqnfy4wFwFdcE7jusKSC9e5NJVWLo7r4mmlQ4MyDZYjRLK/fyGbY8xnV0dZ2wyWKBW6gs5Ely1PX8+rmQvXCwQRzbEVDYctOImqLekiLaaCF8wxGeRxOGNGQw47xjQJOqAVrhTYO1+pIxg3vPeaAD982nFcoFTmpldFGk0GfZQSU8VmYMqXUyRDw5fTElupH7bGl7YMCySutvu9WWdRnJ01TmjEKm2cVoQ/ed7PHaUjY0UtLWNFJSMdP28tUSvWqRQ7RHjFeH7+OF4hAjydp0DkqNeJ+jxFulunAupbLubFzgVCwU+cOgg0ReBJ9VW+xdcV5mRURVnnU0QimGoWA60uhwMi9Py8yKVhS7y0Gf4MTMH4uFJL7KD2u8hyHjdC8WLlmhxOL0IgG2bq2vXdtRGZ/JK81LltH1dKGofTXomD1rxa3jmZ+9N+rVd/tJ5nbsws5zSGGtF52E5bC94cmysbZZrrxCss3/j9PIGgrkFQUKAT8OsEPC+PJJzHE8KEJN6X06JvOe9RfZHLI6q/NUObgsGS8qrt6R+GCh6dKOKbF8nCtISnV/cy5brUDS655FUYhZocO5qkuMWJkOJ3L0BGYuDrCOJBINoqtbCo5kmzmqSPp1Ifn28KiovUeqNf6226BZVkjvEih3DkW5Z8Bh9JDhBiZnYsEdeiagEPBgqOjciwBdfZCB3JETyN9SBAA+fBCsPjwxSPcOBPaIU56c844K8Bt4EFgSihLKKKgAIh4CmwunlPTmiDWsO94CCKWxf1OdGHRtBkZE5w6FojvFUN1NTRfCKPn93jhSAeWuFUipbM4ewv7uagwsPRKXKbCvCNkZW9W/C7oloIrMGyVEFSyfaFNIExZ76ZdfiNDIWkwZVZyTZFVkfiJsvDmyJozLFIQryh/cmh9XreTIqKX65w+UrrhR22oygtwGX5UjTBvEZiT0Pvw1VXEm9CYI1fDaB4uHKD16Xu0BbksoXZy7YtyyM3ShBrWq1CLmtkFcquJhXDy1syQXtUj/VhfbROGwSZLc9Oib+8ULV6cWDugv+FwAtgDNrgOyH5+arxAX/m7uSQoeA4JtxTOHRCenLHjYXN/M39elk4lLMc3S1au/IzIqnDLr60GBvcFoTE09joLYvzW3kN2jS+TbXtIQx3gEJBSH7NrCtnI9RfQ0qhve49GaA3GBDOlubXk55e+h8qsM8CaIOt4L4Csq1+Tes0gO4s3tXaUGnHgSsJ+a5DXx33Sp3r95uNFeql9/vPv6+QuFYxMgkX+kfMFXMyqpe0pc1SyNcVY/JWGC98oYlED2uGl6H1qpa/38coVDZ3ASLh9I8DdpZrV9usifcfblZ7A951I2Ympr/F0bc/GmDxPu4OqrS9daLwtZkaeZeBBRTvn82guX8pTBq/WjeCh95vrvoYXopbfGnxa7gmgfpZo8nRXm8/wzuwJtAl/WCA4keS+3KPW32niYK00e2jp7gYmZQb+E/wTubp7aGqv3lZgsHA+y1VH0N7f6jfCkG/9NsgHEvdoOmsmfksW/yQGjDpl/aJKWB6AjthAJqgb27bnD7j2Ib5c0TmKZUo54UbOca1FDD5TPb92MQbx27G1bGadwmzUVff3HmDEHufff+LZIEl8rt1gnUM/PI8P0iIfaSPJwo/BrVha59fC+wz22aAfWYvHOxpsoNIVkEb+6LL+OcP5njHbvqubbvkfFOT4CprJjCTyhI00c/2tPzwJh4/vsFPBN44zQJAjlY5BSUtxcUlzfY8JOGlT4URo1cQPO8qmz2fGboVsedt1vd3ljNPBTPn2eyrPDxyOWJE+OlLsQRYBoEltMjC1Cpzu5HMRGu2BWkw5UskJqGyIcuSaM1CzMgzkhG9s0T+7It0mSCH0syrSCaRUngVlKYcAV16CRAHfZ0euH4GzH+9aceuykXi2QbJnuodP20C/206VPI71LD5Wcdw/1XvAFVN+rKpEntu7uf8hM0Ia3K/NJyicYgXdBQj8o7hQu2HM2APDumjaYuydfmz22b5tbm1RVLCm/SuQJdK3bW0cAtuZtvMq/UfVCrFpfVqGZ6Dx1XU5TExLGlqai0L3EDhL+zJTyzjlywcdg/UiIrlTxSqDClelZN2IzGG+fCqe2r+NTMad5+Xnd5Y1mwyabvttS3NFc0FzcltwnxiVed75yUUFO8lhmCvCAXywlUOQek/6oc0/uoNX8bkq+oE3jybHZb538rRGVlzYfP4JoA7Lu4bzvNGRvPgVRCmvRHq3jbSv5Dy99B7JyflQ7dBis3q8GSPKP4RPeE6SD/du1uTLdSdC0F2xUjyCsBob9+zQpgngfj1WdtY7jt+FBvGQKD+muCUVnzItpi76cHn5P7ssOfhxU61O3FVBPjsc34Qtj6UkZ4BPb9eTsVEv+OS8Nqzl5tmvLrcVsXKj1nKeZaoS5F33t5sx4Ovbw4RycRX2O+f2Z8OS7OSD8tqTRlImJTJE6ZSPKw27OqPU7rJg1ifSJQNDF3xEdjpW/0RU5TBuFaL81EmP16N7TI6je6SXDZkDB7GagVE99/kw/wbM93ZrC6saJO1yQorm1U0V2My1+EJNXlCuQ5wlXLlh/wv0ip8S3zfjfuW+kDxGWboWiZzbSgTIT6zqP7k4gzFJcSSYPFuZDcoVjPD1jCZa8KYCOkpmfyU1O6fGuA/X8dfB+q/+WNNTdyeWswim7e/eWtCaoAi6R/8v2n8Jj4a249uFPOGw9Unb57+a029c3plJP8GH+CJ/Ot80E58v3Fh2i5W1EcTr+/7ZnBthBs7Nx8LfhIB+4spt99NSnnnbnLKnRMpSSduX1D8SST9RSI9U/TPoBFztrDBcHuUQBw9/UvZkm4O+UwWGHdT/72XjMmkXY9Jw+D+p1L/x0UkUm/mJmGSr/8Lh250UCcHljHAkTuFSi4NbQqj4JJTcZH1eGjbstipAfhW8iUAshoC4LVBErPTRpsxJx0LW6iey/zUP78xGAcm/Z/7x2AcOPv/QAEsSkdU88/verEiSdHpZViUjvLfWqoXgxRx/Tnr1ZW7EJ/HFBWAzC4+UOev9Z4Zxk66PS65xOK7RLvFlDEYvS2njANn+Uu2oEmJFqUiKdcoWl2/UfGBVn9cP3Blqz+uT0g7SdjqS9JPW02g94cQxPW3KDQz1A3pCPO8UAF9sUckcU3uqW6PNw4tPtjz6GSYLDtFz8gMJBiAeOXhMNEPVAalytUPxiPSEcPvzPUjlYhUnoxIZHjsr622Cbhj3WG7zlujNBmNjLkC0LArmuJkSfkjOQXP66cmp+ELyoLUsFW/UFmU8lQf5y6YC5a0LkRZlLJXH4cX76TrnH6JsijliD4Ox6djwxpfzEyoYmA1UGCNIe7+DrV7603rIQUJ4hZO9u7J0jQGpA9jZSocroAPp2MdleSmG7wtmTH14Zrdm0zN9olXuckCQ6G+Pt09W8fZXrX1nOKLaZGqC+7/xh0uqQcminQPLA5+ZMhZyYGxHWx/AVdSHatkGQWMmgUuNVBbubEH0jbzbirYJsu1qVzWVzB/8OAzI8vywKRL4p7lEnuzZfb1y8ZCs+tbLx88M8pmP+yj4ZRNWeq6yIZLysYmKjr2hJZwZJur2HOQK9oXHW84EkM5Uzi3bfBadM6mdK3oqpu9ubitL9yhbW1YkxvSxTgu7A3FMindUVw2m6ZsbFDRsWFNrnN0DNEr41qjde1aok2hhiE4AhO83l+Qtr4xcuetLb9KrZ8fXvmL0lqsMoUphfYL++lbpllf2YR27Cq0VTarMJX46C8OvLYMntG9ob6yCaPXVjEmjhUuY0FmxEEzKZn/xjB6E4+ZOPdCz2LGrtzKgkk6Qj8DegoI3sRewq+t/KktR6QTRW81HWAso50H9CwweAsdQ9nqi7GxajjskQ+9ZyW9EfOsiMJUuKU2o6DU4MpQXBlwVYHQJnY9dltch4mDH+zKoEZxTXkn1hwcG8+RpGzBfmk25WjXRaZtzBUKQ3QYW7g4HckJOXAoDsPhuCfuBb2trdXg5Ij5CB5g9uA5pS3AQZkM31FBB9Or0XD//jo2PaNBm7kYuurHzBY4ud5Ss2fVcjjwGLPlfEC2LMGa+dPLEMJlZTPOUeyffzARp+ittIomc/TvJ9Z3TL/1jt8mLsffwl1sZCyXnfwB7wx2yD5jbzzAudOD2f7FfkzL9ebAJb/MTsnmZm2dXVgvxQN9bSz/PWq2nQJgnrTirgvz/2PQkXu5gWfs6zfeyNi4cedG49qXZIhP978Za2oH24j9spuOG/vxvav7XHts+Q2kJx4nAGAPoCn2nasn6AqEgz96izpWSQ66IRat6l9ADPYasaiBJXn4ulzUqW2VVfFDpNX77VysSog3WbsjFkO5MuNnlnfHSAZEtwOBdWCmXYg0VnqkhsFJDIFVEYbA4yO6KLGPo1XOOzHMpT3VtZXFE0bAsri4Hq8XKU8ViBMoKbVVHyKEqJlFRQ8T9RC2gbs9YVn/t1YoPBa1Z98ol7ZBpgFa4tZkT68Xmp+PpF7RIPdT0hk5Wq9zhKQh3UVFHtJj3UA++EoDuVpQG+AaRkmBrL0igYob8XHgT+C2PIdRyZ1XcODxEYYuSXCPW9d3j2e+d7fUrFTdcHPQPd0bTEgYrVCi9lA3mJUZyYPINx7tyLrG0rJIJEbcs8qHenWJaD1XON1VVbb3rZcYUUriwNPfvs/ROyN43dt1VO2weMSIFWPYhBzL6bp4vVu+KPErNcr6Xrlf0xw1RQ0nDdHWw8kEW/B+daySIUFz8pfJqbCUtknB7lzQ3/ihZjfKnK09uD+9O0eGrI1JPWu5X6VL95vIAiImCYnJKnd0xrEWEW/1hGulicg/3CpQQy+y7vFiol3kHwBGrL0WMmrjB9ns1yrIe0H5lmOA9iArBIsoeIPA45m3rSntiqrwa2N6rY2wTdmcz5paJ9fqNRV3QV4fenH/zWwparih8i5K0/nE9p3yIbVUg1Gar9fkW65tYJuyuRrrvFcLlWcdu2oGtrcj79iV/upUnsr7Ki9q9O2Ve3uAiaw78DQ1AWjanklZm+kXV9E74RGHGB5o+BB7iQWCJvtQJYIZcAtsMuORfCBenEfvgHPwiayI28gyztAH1lPR/IIUbRLzkKGOqTGu861WyuMdvTUm59ERRIJINO3hQ4RB36x1HUnuQuVkPVEJUtadhyj4TVJJH1MhHH5dsnP/jGOBsyWyI9SMKoJxXfBOhVSKcLIbr5kIEADbXVmfW3enDSv5k09RnQCcOCMtXl/QhanuxrfLcfZLEsD4XwGK8F/D+tMnQDtMET88g9jMG8wUg8nnix6KJvozJtqMCl0zupJ+YGBaZGlwHtah9ebzipi+G3XQH+0UPbm/FNNy4aLUibLe/hpoC9FcomSipX3WQNT4itzCz6qu/4tVWWDb5jboirJGW/3kPNzYb30yFJLVar6DhMusM0gHIvd47sdl6bpKPdAqC56jEeGyIu3wzxDxlc3luYp7zHel5E7mwTTYTDGBKsiGVRFHrGoB6iSqInpLYr4ag+A4qiO6Oa6UHFs1FXsXLM/X2gzL83lC7EgtzEP5VyXiib19jxZ3ZDRXyiJOpGUncfVm57FdMgXYIban8BxH0GuzgmZSw+9WVRl6UT/lzv7y+cJyFNr8f4ql4ygejpRMIksvLOehLWuJ9YSyOiEcW1IqMk3J9LFPGzK2kXExC80By0pCI2E1WJTQ5SQrs6cJeCMdAy7rbwNbq6R+YfMxE7Bx2DlSr9fEx/OohM61rvK3ONcF7fBDGyQKgUIzRaWG52afTLFbBMzocw5zRu+hUs5WNp9vbSl5xJ95fVCr9OoP3XiKY9LZT6TuAL1OAPIkmyl58RQd5R4KlMVz6SybdlP3NxuNFEeSntZuDtMNAUDFZZO7YdREVqPIzobxJ6MgRQVOwTZ20qHxCxHjzyEHf0jw+UbbTyB8cChbFjr31Z+Y6C6HyrLGc+M4mBAGB1N81ct0/mCOYHsO5lKK48LeZPeDxRj+B0lIqY+FAAIWwlEU4ZUi/yNDSQigty7d2g2w86pn187Jy6CLjYWVl9IwL492ci52nRTa2Xi4cr/qXm5iHjws0sHDxs2rX45FbOxyzONhkWsYlarCqOy6yw26eIpechcnOh/uvPjwFGKmbl6ukCFaMz4Pyvfqzdd4edx4GURHZWEj0FYsBkaWPbFo+puqi5tP7KlU6bx5vlWDqEQ20CWUO8NP3uM5HcGpHgbEsc6C91tPOzu3/3llJlt2aoBZ+NQu7nB4PzvVRXh12ruRcxvMpyM+3DhjKm8jr99/9z0RvSXRK9LBfbgv92PD4ApbrnLtbYreXAAiTCjjQiptrPNxkmZvpKuWvF5O2Xb9MP5H1/9w120/zut+3u8HQAhGUAwnSIpmWI4XRElWVE03TMt2XM8PwihO0iwvyqpu3sL4Vqb5P/wOvpWxdNv/OxqCERTDCZKiGZbjBVGSFVXTDdOyHdfzgzCKkzTLi7Kqm7brh3Gal3Xbj/O6HwARJpRxIZU21nl+EEZxkmZ5UVZ103b9ME7zsm77cV73835LdJ9rHu9nNYZAIEqyomq6YVq243oCoQgAIRhBMZwgKZphOV4skcrkCqVKrdHq9AajyWyx2uwOp8vt8fr8ACAIDIHC4AgkCo3B4oL1EYgkMoVKozOYLDaHy+MLhOE4W79YIpXJFUqVWqPV6Q1Gk9litdnZOzg6Obu4url7eHoVRukRvg9/DbfadqqC0V4iLkqB4l8YLA4PYMwsRu3kZS2Hsu+MO2+ZNTgo3y1rzzFc7tRFQxhOqxqo3BJSZgaelIeRzpyiCCSDUFJW3tBTYAAUcxAIGynW8hAl21wbthJQmSxCWKZIQhaXWg5o5JDVXFMBgebeJdYwWCVubeCQcmgVMbNEypOOKgOIwOYSOZHNZRQAiHgQhghWAivEYmAjR25tAMMzbAmGZzh7CTK85DSZTHZ0uyE6yeKc633q81rLIup8ENtD6lpIX1L+GALwTNyfB6O8bj6Qw3v1/cRtpMWCsEg9pfKeiheSliLlOKw8yMnGWQlFSUDelQFzoVhC9oBphGXCfahbbImwQoFYDAXFTtJyibVjBJKA5GYf6iW1yGZwUAOnklbkkXM3t5SNtMx232lUTNY0D844BZIlF+UHkyURBOOAHpz1N3bJgKS8L2XjDyhmnTSgIFgRABKI/3s4WgTLbl0MRz/rx6LWd1jmgB5Eptwp173hpPs3X/9cl//qR8uo1/Eg/D1DOBeeKM4fbgY77+mwd3T+X6XuP7Jar7uXkf+3P+r8o33fz/7tXm9WHY/KQ2Nxn+Gvm9QEIgn8ZbppJtuDWRXPhvmSkD/oCF+AvU/nkcyx+/g1CooJ0TYJGnY6ewJXx5N2tWL/y1C8mpxHtX3Xzfnm0JO/SfsfuUq7Tw4q2pgUcxxAA2HSlazkp1zCC+Y2JXQbs0nVkJu0+xEMdjp6yecxOp5HaJzrGAZW2u8i0MwIL+0nnDdnA60IdR3eDOqg1TG8OzjaoDBg0KIOEQuczJ0NorPJ7oubj2ftKQfOxhAARR6ZUjssN8hrc8uX7Tw4QMS4jbKmrvJVtGAsIU64jLgDJifzsVaPE/81KTpyV9p50h4GZyEEhycCb6dXw2y25iyLOXZe7jT1YzIfDhezFxHAKDQGi8MTiIClIAqNweLwBCLgaZ/1Zqd9H7QH/RiJDytUu4OuKXb5Ej+4zIH1y+b32pz5+NwzldselRi5rn12mWrfHjlgnpx/uJpyX36+mcjYGpGYZk+93ewawXSexvBkkyXFrskzWQo597VuC2SSkHXZb/0esyMoVoX74OHc7/lP5TedvBa5WAoUvOn6gpo4XKcrBJMpJmc8uD6Aku+djt7z7ebXYi6WggyQ7NZaY7B/hJ0atc2w06+bneV4fN61/xl2nu0u/hvBmO0AAA==) format(woff2)}'+'body,body *:not(svg):not(path){font-family:"Cairo",system-ui,-apple-system,"Segoe UI",Tahoma,Arial,sans-serif !important}' +
      '.card-title,.product-name,.item-name{font-family:Cairo,system-ui,Tahoma,Arial,sans-serif !important;font-weight:700 !important;letter-spacing:0}'+'body{font-weight:600}button,input,select,textarea{font-weight:700 !important}.brand-title,h1,h2{font-weight:800 !important}'+'.syn-ic{width:1.05em;height:1.05em;vertical-align:-0.18em;display:inline-block;flex:none}';
    document.head.appendChild(st);
    var P = {
      '🛒': '<circle cx="6" cy="19" r="2"/><circle cx="17" cy="19" r="2"/><path d="M17 17h-11v-14h-2"/><path d="M6 5l14 1l-1 7h-13"/>',
      '🔍': '<path d="M10 10m-7 0a7 7 0 1 0 14 0a7 7 0 1 0 -14 0"/><path d="M21 21l-6 -6"/>',
      '🔄': '<path d="M20 11a8.1 8.1 0 0 0 -15.5 -2m-.5 -4v4h4"/><path d="M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4"/>',
      '📷': '<path d="M14 3v4a1 1 0 0 0 1 1h4"/><path d="M17 21h-10a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2z"/><circle cx="12" cy="14" r="3"/>',
      '🔐': '<rect x="5" y="11" width="14" height="10" rx="2"/><circle cx="12" cy="16" r="1"/><path d="M8 11v-4a4 4 0 0 1 8 0v4"/>',
      '📤': '<path d="M12 15v-12"/><path d="M8 7l4 -4l4 4"/><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-4"/>',
      '🔥': '<path d="M12 12c2 -2.67 0 -7 -1 -8 0 3.038 -1.773 4.741 -3 6-1.226 1.26 -2 2.791 -2 5a6 6 0 1 0 12 0c0 -3 -2 -4.5 -3 -6.5 0 1 -0.5 2.5 -3 3.5"/>',
      '🏢': '<path d="M3 21l18 0"/><path d="M9 8l1 0"/><path d="M9 12l1 0"/><path d="M9 16l1 0"/><path d="M14 8l1 0"/><path d="M14 12l1 0"/><path d="M14 16l1 0"/><path d="M5 21v-16a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v16"/>',
      '💬': '<path d="M8 9h8"/><path d="M8 13h6"/><path d="M18 4a3 3 0 0 1 3 3v8a3 3 0 0 1 -3 3h-5l-5 3v-3h-2a3 3 0 0 1 -3 -3v-8a3 3 0 0 1 3 -3h12z"/>',
      '📦': '<path d="M12 3l8 4.5v9l-8 4.5l-8 -4.5v-9z"/><path d="M12 12l8 -4.5"/><path d="M12 12v9"/><path d="M12 12l-8 -4.5"/>'
    };
    var keys = Object.keys(P);
    function svg(e) {
      return '<svg class="syn-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + P[e] + '</svg>';
    }
    function swap(root) {
      if (!root || !root.querySelectorAll) return;
      var els = root.querySelectorAll('button,a,span,div,h1,h2,h3,li,label');
      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        if (el.children.length || el.dataset.synIc) continue;
        var t = el.textContent || '';
        for (var k = 0; k < keys.length; k++) {
          if (t.indexOf(keys[k]) !== -1 && t.length < 90) {
            el.innerHTML = t.split(keys[k]).join(svg(keys[k]));
            el.dataset.synIc = '1';
            break;
          }
        }
      }
    }
    var tick = function () {
      swap(document.body);
      /* v184: after one full pass, swap only added nodes
         (debounced) instead of 15 more full-page scans. */
      try {
        var roots = [], timer = null;
        new MutationObserver(function (records) {
          records.forEach(function (r) {
            r.addedNodes.forEach(function (n) {
              if (n.nodeType === 1) roots.push(n);
            });
          });
          if (!roots.length || timer) return;
          timer = setTimeout(function () {
            timer = null;
            var rs = roots; roots = [];
            rs.forEach(function (n) {
              if (n.children && !n.children.length &&
                  !n.dataset.synIc) {
                var wrap = document.createElement('div');
                /* swap() scans descendants; include leaf itself
                   via a detached check on its text. */
                var t = n.textContent || '';
                for (var k = 0; k < keys.length; k++) {
                  if (t.indexOf(keys[k]) !== -1 && t.length < 90 &&
                      /^(BUTTON|A|SPAN|DIV|H1|H2|H3|LI|LABEL)$/
                        .test(n.tagName)) {
                    n.innerHTML =
                      t.split(keys[k]).join(svg(keys[k]));
                    n.dataset.synIc = '1';
                    break;
                  }
                }
              }
              swap(n);
            });
          }, 400);
        }).observe(document.body,
          { childList: true, subtree: true });
      } catch (_) {}
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', tick);
    } else { tick(); }
  } catch (_) {}
})();
/* === v93 look end === */
/* === v111 owner: research batch ===
   zero-result WhatsApp help, bigger qty targets. v248: search
   box deleted at owner request; help now fires on any empty
   filtered view (company/filter), not only a search. */
(function () {
  try {
    var st = document.createElement('style');
    st.textContent =
      '.btn-qty-step{min-width:44px !important;min-height:44px !important}' +
      '.sticky-controls{box-shadow:0 6px 18px rgba(0,0,0,.18)}';
    document.head.appendChild(st);
    var tickTimer = null, lastTickSig = '';
    function tick() {
      var grid = document.getElementById('productsGrid');
      var empty = null;
      if (grid) {
        Array.prototype.forEach.call(grid.children, function (el) {
          if (!empty && el.textContent &&
              el.textContent.indexOf('لا توجد قطع مطابقة') !== -1)
            empty = el;
        });
      }
      var sig = !!empty + '|' +
        !!document.getElementById('synergyZeroHelp');
      if (sig === lastTickSig) return;
      lastTickSig = sig;
      if (empty && !document.getElementById('synergyZeroHelp')) {
        var a = document.createElement('a');
        a.id = 'synergyZeroHelp';
        a.href = 'https://wa.me/963937281077?text=' +
          encodeURIComponent('مرحبا، عم دوّر على مادة وما لقيتها بالكتالوج');
        a.target = '_blank'; a.rel = 'noopener';
        a.textContent = 'ما لقيتها؟ اسألنا واتساب';
        a.style.cssText = 'display:block;margin:12px auto;padding:12px;' +
          'max-width:320px;text-align:center;border-radius:14px;' +
          'background:#16a34a;color:#fff;font-weight:800;text-decoration:none';
        empty.appendChild(a);
      }
    }
    tick();
    try{new MutationObserver(function(){if(tickTimer)clearTimeout(tickTimer);tickTimer=setTimeout(tick,400);}).observe(document.body,{childList:true,subtree:true});}catch(_){}
  } catch (_) {}
})();
/* === v111 end === */
/* === v135 consolidated card panel (replaces v112-v134) === */
(function () {
  try {
    var st = document.createElement('style');
    st.textContent =
      '#synergyRepeatOrder{display:none !important}' +
      '.catalog-grid .product-card .price-col-unit .price-syp-val,.catalog-grid .product-card .price-col-box .box-syp-val{display:none !important}' +
      '.card-hero-image-stage{position:relative !important}' +
      /* v199 owner preferred previous badge: calm pill on image,
         soft background, light border, static soft glow. */
      '.synergy-syp-badge{position:absolute;top:8px;inset-inline-end:8px;z-index:5;background:rgba(15,23,42,.88);color:#fff;font-size:11px;font-weight:800;padding:3px 8px;border:1px solid rgba(255,255,255,.85);border-radius:14px;white-space:pre-line;text-align:center;line-height:1.25;max-width:calc(100% - 16px);box-shadow:0 0 8px rgba(255,255,255,.35),0 2px 6px rgba(0,0,0,.3);pointer-events:none;transform-origin:center;animation:synergySypBadgePulse 1.8s ease-in-out infinite}@keyframes synergySypBadgePulse{0%,100%{transform:scale(1);box-shadow:0 0 8px rgba(255,255,255,.35),0 2px 6px rgba(0,0,0,.3)}50%{transform:scale(1.12);box-shadow:0 0 16px rgba(255,255,255,.75),0 3px 10px rgba(0,0,0,.35)}}@media (prefers-reduced-motion:reduce){.synergy-syp-badge{animation:none}}@media (min-width:600px){.synergy-syp-badge{top:10px;inset-inline-end:10px;font-size:15px;line-height:1.25;padding:5px 12px;white-space:pre-line;max-width:calc(100% - 20px)}}' +
      '.card-hero-image-stage{transition:none !important;overflow:hidden;height:258px !important;max-height:258px !important;min-height:258px !important;aspect-ratio:auto !important}' +
      '.product-hero-img{transition:none !important;animation:none !important;width:100% !important;height:100% !important;object-fit:contain !important}' +
      /* v255 owner chose preview shape 4 «بطاقتان براديو»
         after rejecting segmented-strip colours twice: two
         radio cards, selection read from the filled radio +
         green frame, never colour alone. Segmented strip
         rules deleted at root; same rules in catalog-loader
         critical CSS (first paint). */
      '.price-badge-block{display:grid !important;grid-template-columns:minmax(0,1fr) minmax(0,1fr) !important;gap:8px !important;padding:0 !important;margin-bottom:8px !important;border-radius:0 !important;background:transparent !important;border:none !important;align-items:stretch !important}' +
      '.price-col-unit,.price-col-box{position:relative !important;display:flex !important;flex-direction:column !important;justify-content:center !important;align-items:center !important;text-align:center !important;min-height:58px !important;padding:7px 3px 6px !important;max-width:100% !important;border:2px solid #d7dee8 !important;border-radius:14px !important;background:#ffffff !important;color:#0f172a !important;cursor:pointer !important;min-width:0 !important;box-shadow:none !important;transition:background .15s ease,box-shadow .15s ease !important}' +
      '.price-col-unit::before,.price-col-box::before{content:none !important;display:none !important}' +
      '.price-col-unit.active-unit-col,.price-col-box.active-unit-col{background:#14532d !important;border-color:#14532d !important;color:#ffffff !important;box-shadow:0 4px 12px rgba(20,83,45,.28) !important}' +
      '.price-col-unit.active-unit-col::before,.price-col-box.active-unit-col::before{content:none !important;display:none !important}' +
      '.price-col-unit .price-small-label,.price-col-box .box-small-label{font-size:10px !important;font-weight:800 !important;letter-spacing:.02em !important;line-height:1.25 !important;color:#7c8aa0 !important;text-align:center !important;max-width:100% !important;white-space:nowrap !important}' +
      '.price-col-box .box-header-top{display:flex !important;align-items:center !important;justify-content:center !important;gap:4px !important;width:100% !important;margin:0 !important}' +
      /* v418 owner «عرض الخط» (price font): weight already
         900, so wider = bigger clamp + letter-spacing +
         font-stretch, same single rule loader+sync. */
      '.price-col-unit .price-usd-val,.price-col-box .box-usd-val{color:inherit !important;font-family:ui-rounded,"SF Pro Rounded",system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif !important;font-size:clamp(12px,3.4vw,15px) !important;font-weight:900 !important;line-height:1.3 !important;letter-spacing:.01em !important;font-stretch:112% !important;font-variant-numeric:tabular-nums !important;white-space:nowrap !important;text-align:center !important;max-width:100% !important}' +
      '.price-col-unit .price-syp-val,.price-col-box .box-syp-val{color:inherit !important;font-family:ui-rounded,"SF Pro Rounded",system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif !important;font-weight:900 !important;font-size:clamp(12px,3.4vw,15px) !important;line-height:1.3 !important;letter-spacing:.01em !important;font-stretch:112% !important;font-variant-numeric:tabular-nums !important;white-space:pre-line !important;text-align:center !important;max-width:100% !important}' +
      'body.dark-theme .price-badge-block{background:transparent !important;border:none !important}body.dark-theme .price-col-unit,body.dark-theme .price-col-box{background:#1e293b !important;border-color:#334155 !important;color:#f8fafc !important;box-shadow:none !important}' +
      'body.dark-theme .price-col-unit::before,body.dark-theme .price-col-box::before{border-color:#64748b !important}' +
      'body.dark-theme .price-col-unit.active-unit-col,body.dark-theme .price-col-box.active-unit-col{background:#166534 !important;border-color:#22c55e !important;color:#ffffff !important;box-shadow:0 2px 8px rgba(0,0,0,.35) !important}' +
      'body.dark-theme .price-col-unit.active-unit-col::before,body.dark-theme .price-col-box.active-unit-col::before{content:none !important;display:none !important}' +
      'body.dark-theme .price-col-unit .price-usd-val,body.dark-theme .price-col-box .box-usd-val,body.dark-theme .price-col-unit .price-syp-val,body.dark-theme .price-col-box .box-syp-val{color:inherit !important}' +
      '.price-col-unit.active-unit-col .price-small-label,.price-col-box.active-unit-col .box-small-label{color:#a7f3d0 !important}' +
      '.price-col-box.active-unit-col .synergy-box-syp380{color:#bbf7d0 !important}' +
      /* v197 root fix: panel values as CSS variables, not inline
         styles on each card. Reset/re-render creates fresh cards
         with no inline styles, and the signature-gated apply()
         never re-ran (same card count/cfg), so sizes fell back
         to defaults. Variables inherit into every new card. */
      /* v201: balanced-title sizing lives in the v196 title rule
         below (single source). v200 put a fixed height+overflow
         here that ignored that rule's 8px+6px padding, so the
         second line was clipped behind the image stage. */
      '.card-hero-image-stage{height:var(--syn-card-image,258px) !important;max-height:var(--syn-card-image,258px) !important;min-height:var(--syn-card-image,258px) !important}' +
      '.product-card .card-pack-badge,.product-card .min-sale-badge{font-size:var(--syn-card-pack,10px) !important}' +
      '.product-card .synergy-add-big{font-size:var(--syn-card-add,12px) !important}' +
      '[id^="card-offer-wrap-"],#quickOfferPreviewWrap{max-width:100%;min-width:0}' +
      '[id^="card-offer-wrap-"] .offer-ribbon-badge,#quickOfferPreviewWrap .offer-ribbon-badge{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '#invoiceStudioModal .inv-table{display:block !important;width:100% !important;margin:0 !important;font-size:0.9rem !important}' +
      '#invoiceStudioModal .inv-table thead{display:none !important}' +
      '#invoiceStudioModal .inv-table tbody{display:block !important}' +
      '#invoiceStudioModal .inv-table tr{display:grid !important;grid-template-columns:26px 1fr auto;grid-template-areas:"num name total" "num qty unit";column-gap:8px;row-gap:3px;align-items:center;padding:9px 8px;border-bottom:1px solid #e2e8f0;border-radius:10px}' +
      '#invoiceStudioModal .inv-table td{display:block !important;border:none !important;background:transparent !important;padding:0 !important;white-space:normal !important;word-break:break-word !important;line-height:1.45 !important}' +
      '#invoiceStudioModal .inv-table td:nth-child(1){grid-area:num;text-align:center}' +
      '#invoiceStudioModal .inv-table td:nth-child(2){grid-area:name}' +
      '#invoiceStudioModal .inv-table td:nth-child(3){grid-area:qty;justify-self:start;white-space:nowrap !important}' +
      '#invoiceStudioModal .inv-table td:nth-child(4){grid-area:unit;justify-self:end;white-space:nowrap !important}' +
      '#invoiceStudioModal .inv-table td:nth-child(5){grid-area:total;justify-self:end;white-space:nowrap !important}';
    document.head.appendChild(st);
    try { localStorage.removeItem('synergy_custom_company_order_v1'); } catch (_) {}
    try { localStorage.removeItem('synergy_name_size_v1'); } catch (_) {}
    window.applyCustomCompanyOrder = function () {};
    var KEY = 'synergy_card_settings_v1';
    var def = { title: 10, image: 258, pack: 10, price: 17, add: 12 }; /* v346 owner: عنوان 10 */
    function cfg() {
      var c = Object.assign({}, def);
      try { Object.assign(c, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (_) {}
      return c;
    }
    function buildPanel() {
      var c = cfg();
      var panel = document.createElement('div');
      panel.id = 'synergyCardSettingsPanel';
      panel.style.cssText = 'position:fixed;left:calc(12px + var(--synergy-safe-left,env(safe-area-inset-left,0px)));bottom:128px;z-index:99999;width:min(300px,calc(100vw - 24px - var(--synergy-safe-left,env(safe-area-inset-left,0px)) - var(--synergy-safe-right,env(safe-area-inset-right,0px))));max-height:calc(100dvh - 148px);overflow-y:auto;overscroll-behavior:contain;padding:16px;border-radius:18px;background:#0f172a;color:#f8fafc;border:1px solid #334155;box-shadow:0 18px 50px rgba(0,0,0,.5);display:none;direction:rtl';
      panel.innerHTML = '<div style="font-weight:900;margin-bottom:10px">تعديل بطاقات المواد</div>';
      [['title','حجم خط العنوان',10,22],['image','حجم الصورة',140,420],
       ['pack','حجم شرح التعبئة',10,18],['price','حجم السعر',11,24],
       ['add','حجم كبسة الإضافة',12,22]].forEach(function (r) {
        var wrap = document.createElement('label');
        wrap.style.cssText = 'display:block;margin:10px 0;font-size:13px;font-weight:700';
        wrap.textContent = r[1] + ' ';
        var val = document.createElement('span'); val.textContent = c[r[0]];
        var input = document.createElement('input');
        input.type = 'range'; input.min = r[2]; input.max = r[3]; input.value = c[r[0]];
        input.style.cssText = 'width:100%;margin-top:5px';
        input.addEventListener('input', function () {
          c[r[0]] = Number(input.value); val.textContent = input.value;
          try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (_) {}
          apply(c);
        });
        wrap.appendChild(val); wrap.appendChild(input); panel.appendChild(wrap);
      });
      var copy = document.createElement('button');
      copy.textContent = 'انسخ القيم وابعتها للعبد';
      copy.style.cssText = 'margin-top:10px;padding:10px 13px;border-radius:11px;border:0;background:#ff7828;color:#fff;font:inherit;font-weight:800;cursor:pointer;width:100%';
      copy.addEventListener('click', function () {
        var txt = 'قيم البطاقة: عنوان ' + c.title + '، صورة ' + c.image +
          '، تعبئة ' + c.pack + '، سعر ' + c.price + '، إضافة ' + c.add;
        if (navigator.clipboard) navigator.clipboard.writeText(txt);
        copy.textContent = 'اننسخت، ابعتها هون';
      });
      panel.appendChild(copy);
      return panel;
    }
    function apply(c, badgeToo) {
      var root = document.documentElement.style;
      [['--syn-card-title', c.title], ['--syn-card-image', c.image],
       ['--syn-card-pack', c.pack], ['--syn-card-price', c.price],
       ['--syn-card-add', c.add]].forEach(function (kv) {
        var v = kv[1] + 'px';
        if (root.getPropertyValue(kv[0]) !== v) root.setProperty(kv[0], v);
      });
      if (!badgeToo) return;
      var offerById = {};
      try {
        if (typeof currentProducts !== 'undefined' &&
            Array.isArray(currentProducts))
          currentProducts.forEach(function (p) {
            if (p && p.offerBadge && String(p.offerBadge).trim() &&
                !/وصل\s+حديث/.test(String(p.offerBadge)))
              offerById[String(p.id)] = p; /* v266 */
          });
      } catch (_) {}
      document.querySelectorAll('.product-card').forEach(function (card) {
        /* v220: card template never had card-offer-wrap, so the
           offer badge only showed in the lightbox. Create the
           element the template update path expects, inside the
           wrapping badges row. */
        try {
          var pid = card.id.replace('card-p-', '');
          var prod = offerById[pid];
          var wrap = card.querySelector('[id^="card-offer-wrap-"]');
          if (prod) {
            if (!wrap) {
              var row = card.querySelector('.card-meta-badges-row');
              if (row) {
                wrap = document.createElement('span');
                wrap.id = 'card-offer-wrap-' + pid;
                row.appendChild(wrap);
              }
            }
            if (wrap && typeof buildProductOfferBadgeHtml === 'function') {
              var html = buildProductOfferBadgeHtml(prod);
              if (wrap.innerHTML !== html) wrap.innerHTML = html;
            }
          } else if (wrap && wrap.innerHTML) wrap.innerHTML = '';
        } catch (_) {}
        var img = card.querySelector('.card-hero-image-stage');
        var syp = card.querySelector('.price-col-unit .price-syp-val');
        var txt = syp && syp.textContent.trim();
        /* v410: balloon text through the one formatter, so
           «ل.س» lands under the number here too. */
        if (txt && window.__synergySypUnder410)
          txt = window.__synergySypUnder410(txt);
        if (!txt) {
          /* New template: badge is in the stage, no SYP span.
             Recompute from USD x current rate on rate change. */
          var usd = card.querySelector('.price-col-unit .price-usd-val');
          var rate = window.__synergyRateValue();
          var usdVal = usd ? parseFloat(String(usd.textContent).replace(/[^\d.]/g, '')) : NaN;
          if (isFinite(usdVal) && typeof formatSYP === 'function' && typeof roundSYP === 'function') {
            txt = formatSYP(roundSYP(usdVal * rate));
          }
        }
        if (img && txt) {
          var badge = img.querySelector('.synergy-syp-badge');
          if (!badge) { badge = document.createElement('span'); badge.className = 'synergy-syp-badge'; img.appendChild(badge); }
          if (window.__synergySypUnder410)
            txt = window.__synergySypUnder410(txt);
          if (badge.textContent !== txt) badge.textContent = txt;
        }
      });
    }
    var _panelSig='';
    setInterval(function () {
      if (!document.body) return;
      /* v234 freeze fix: full all-cards badge scan every 700ms
         kept weak phones busy. Scan only when card count/rate
         changed or a card is actually missing its badge (covers
         same-count re-render, the old signature-gate failure). */
      var _cards=document.querySelectorAll('.product-card').length;
      var _badges=document.querySelectorAll('.product-card .synergy-syp-badge').length;
      var _rate=window.__synergyRateValue();
      var _badgeSig=_cards+'|'+_rate;
      var _needBadge=_badges<_cards||_badgeSig!==window.__synergyBadgeSig;
      window.__synergyBadgeSig=_badgeSig;
      apply(cfg(), _needBadge);
      var _sb=document.getElementById('bulkReorderBar');
      var _sig=(document.body.classList.contains('customer-mode')?'c':'r')+(document.documentElement.classList.contains('synergy-site-stopped')?'s':'')+document.querySelectorAll('.product-card').length+JSON.stringify(cfg())+window.__synergyRateValue()+((_sb&&_sb.offsetHeight)||0)+((document.getElementById('synergyUndoBar')||{}).offsetHeight||0)+((document.getElementById('synergyStaleCartBar')||{}).offsetHeight||0);
      if(_sig===_panelSig)return; _panelSig=_sig;
      /* v335: while the stop/old-version gate blanks the page,
         this button's inline display !important leaked through
         as the only visible element on the white page. The gate
         is the single source: no card button/panel while stopped. */
      var rep = !document.body.classList.contains('customer-mode') &&
        !document.documentElement.classList.contains('synergy-site-stopped');
      var b = document.getElementById('synergyCardSettingsBtn');
      var p = document.getElementById('synergyCardSettingsPanel');
      if (rep && !b) {
        b = document.createElement('button');
        b.id = 'synergyCardSettingsBtn';
        b.textContent = 'تعديل البطاقة';
        /* v348: in-flow row under the header, never floating —
           v347 shrink/translucency still covered content on the
           owner's phone. Static = covers nothing at any scroll. */
        b.style.cssText = 'display:block;margin:8px 12px 0;padding:8px 14px;border-radius:999px;border:1px solid #ff7828;background:#1e293b;color:#fff;font:inherit;font-size:13px;font-weight:800;cursor:pointer';
        b.addEventListener('click', function () {
          var panel = document.getElementById('synergyCardSettingsPanel');
          if (panel) panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
        });
        var _hdr = document.querySelector('.app-header');
        if (_hdr && _hdr.parentNode) {
          _hdr.parentNode.insertBefore(b, _hdr.nextSibling);
        } else document.body.appendChild(b);
      }
      if (rep && !p) document.body.appendChild(buildPanel());
      if (b) b.style.setProperty('display', rep ? 'block' : 'none', 'important');
      /* v302: sync dock deleted; stack above sort/undo bars. */
      try {
        var sortBar = document.getElementById('bulkReorderBar');
        var sortH = (sortBar && sortBar.offsetHeight &&
            getComputedStyle(sortBar).display !== 'none')
          ? sortBar.offsetHeight + 16 : 0;
        var barsH = 0;
        ['synergyUndoBar','synergyStaleCartBar'].forEach(function(id){
          var bar = document.getElementById(id);
          if (bar && bar.style.display !== 'none' && bar.offsetHeight)
            barsH += bar.offsetHeight + 10;
        });
        var dockH = sortH + (barsH ? barsH + 20 : 0);
        if (p) {
          p.style.bottom = 'calc(' + (128 + dockH) + 'px + var(--synergy-safe-bottom,0px))';
          p.style.maxHeight = 'calc(100dvh - ' + (148 + dockH) +
            'px - var(--synergy-safe-bottom,0px))';
        }
      } catch (_) {}
      if (p && !rep) p.style.setProperty('display', 'none', 'important');
      apply(cfg(), true); /* panel values reflect customer too */
    }, 700);
  } catch (_) {}
})();
/* === v135 end === */

/* === v140 PROPOSAL (daily improve 2026-12-19, NOT published,
   awaiting owner approval — customer mode) ===
   1) Speed: first 4 card hero images load eager + high priority
      (all card images are lazy today, so the first screen waits);
      the rest stay lazy. One-shot, no interval, observer
      disconnects after it fires.
   2) Shape (mobile <=640px): compact welcome strip padding/font
      so the first product rises higher; nothing removed.
   3) Back-to-top button slightly smaller (44->40px) so it covers
      less of a card title; position above cart bar unchanged.
   Pure UI: no product names, prices, hidden items, cart or
   WhatsApp order logic touched. No auto-reload. */
(function () {
  try {
    if (window.__synergyV140Proposal) return;
    window.__synergyV140Proposal = true;

    var st = document.createElement('style');
    st.id = 'synergyV140ProposalStyle';
    st.textContent =
      '#synergyTopBtn{width:40px !important;height:40px !important}' +
      '@media (max-width:640px){' +
      'body.customer-mode .customer-welcome-strip{' +
      'padding:6px 10px !important;font-size:0.78rem !important;' +
      'margin-top:6px !important;margin-bottom:6px !important}}';
    (document.head || document.documentElement).appendChild(st);

    var done = false;
    function prioritiseFirstImages() {
      if (done) return true;
      var imgs = document.querySelectorAll(
        '.product-card .product-hero-img');
      if (!imgs.length) return false;
      done = true;
      for (var i = 0; i < Math.min(4, imgs.length); i++) {
        imgs[i].loading = 'eager';
        imgs[i].setAttribute('fetchpriority', 'high');
        if (!imgs[i].getAttribute('src') &&
            imgs[i].dataset && imgs[i].dataset.src) {
          imgs[i].src = imgs[i].dataset.src;
        }
      }
      return true;
    }
    if (!prioritiseFirstImages() && window.MutationObserver) {
      var obs = new MutationObserver(function () {
        if (prioritiseFirstImages()) obs.disconnect();
      });
      obs.observe(document.documentElement,
        { childList: true, subtree: true });
      setTimeout(function () { obs.disconnect(); }, 15000);
    }
  } catch (_) { /* never break the storefront */ }
})();
/* === v140 proposal end === */
/* v192 balloon images: single source in catalog-loader.js
   (__synergyMigrateBalloonImages) migrates product data itself;
   embedded data-URI override + DOM observer deleted. This only
   migrates an already-loaded embedded/local catalog once. */
(function(){try{var tries=0;var t=setInterval(function(){tries++;
  try{
    if(typeof currentProducts!=='undefined'&&Array.isArray(currentProducts)&&currentProducts.length&&window.__synergyMigrateBalloonImages){
      if(window.__synergyMigrateBalloonImages(currentProducts)&&typeof renderCatalog==='function')renderCatalog();
      clearInterval(t);return;
    }
  }catch(_){}
  if(tries>40)clearInterval(t);
},500);}catch(_){}})();
/* v146 one image source retry: raw github image fetches retry */
(function(){try{if(window.__synergyImgRetry)return;window.__synergyImgRetry=true;
var orig=window.fetch;
window.fetch=function(u,o){var url=String(u&&u.url||u||'');
if(url.indexOf('raw.githubusercontent.com')===-1)return orig.apply(this,arguments);
var args=arguments,self=this,tries=0;
function go(){return orig.apply(self,args).then(function(r){
if(!r.ok&&tries<3){tries++;return new Promise(function(res){setTimeout(res,800*tries)}).then(go);}
return r;}).catch(function(e){if(tries<3){tries++;
return new Promise(function(res){setTimeout(res,800*tries)}).then(go);}throw e;});}
return go();};}catch(_){}})();
/* v155 broken image auto-retry */
(function(){try{if(window.__synergyImgFix)return;window.__synergyImgFix=true;
function retryImg(i){var n=+(i.dataset.retry||0);
if(n<3&&i.src){i.dataset.retry=n+1;var src=i.src.split('?')[0];
setTimeout(function(){i.src=src+'?r='+Date.now();},600*(n+1));}}
document.addEventListener('error',function(e){var i=e.target;if(i&&i.tagName==='IMG'&&i.closest&&i.closest('.product-card'))retryImg(i);},true);
/* v220: images already broken before this listener existed
   never fire error again; scan for them at start. */
function scanBroken(){document.querySelectorAll('.product-card img').forEach(function(i){
if(i.complete&&i.src&&!i.naturalWidth)retryImg(i);});}
scanBroken();setTimeout(scanBroken,3000);}catch(_){}})();
/* v156 keep images on device */
/* v185: persist request consolidated above. */
/* v157 precache all product images for offline */
(function(){try{if(window.__synergyPrecache)return;window.__synergyPrecache=true;
var seen={};function run(){if(!navigator.onLine)return;
var srcs={};document.querySelectorAll('.product-card img').forEach(function(i){
var s=i.currentSrc||i.src;if(s&&s.indexOf('data:')!==0)srcs[s]=1;});
Object.keys(srcs).filter(function(s){if(seen[s])return false;seen[s]=1;return true;}).forEach(function(s,i){setTimeout(function(){
fetch(s).catch(function(){});},i*120);});}
setTimeout(run,4000);setInterval(run,60000);}catch(_){}})();
/* v159 customer uses rep cart bar, no green bar */
(function(){try{var st=document.createElement('style');
st.textContent='body.customer-mode #mainCartFloatingBar:not(.cart-empty){display:flex !important}';
(document.head||document.documentElement).appendChild(st);}catch(_){}})();
/* === v189: selected counter + barcode camera leak guard === */
(function () {
  try {
    function fixSelectedCount() {
      try {
        var el = document.getElementById('tabCartCount');
        if (!el || typeof currentProducts === 'undefined' ||
            !Array.isArray(currentProducts)) return;
        var n = currentProducts.filter(function (p) {
          return p && p.orderedQty > 0 && !p.isHidden;
        }).length;
        if (el.textContent !== String(n)) {
          el.textContent = String(n);
        }
      } catch (_) {}
    }
    var fixTimer = null;
    function scheduleFix() {
      if (fixTimer) return;
      fixTimer = setTimeout(function () {
        fixTimer = null; fixSelectedCount();
      }, 400);
    }
    fixSelectedCount();
    document.addEventListener('click', scheduleFix,
      { capture: true, passive: true });
    try {
      var tabs = document.querySelector('.company-tabs-container');
      if (tabs && window.MutationObserver) {
        new MutationObserver(scheduleFix)
          .observe(tabs, { childList: true });
      }
    } catch (_) {}

    function stopBarcodeTracks() {
      try {
        var v = document.getElementById('barcodeVideo');
        if (v && v.srcObject) {
          v.srcObject.getTracks().forEach(function (t) {
            try { t.stop(); } catch (_) {}
          });
          v.srcObject = null;
        }
      } catch (_) {}
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        stopBarcodeTracks();
        try {
          if (typeof closeBarcodeScanner === 'function') {
            closeBarcodeScanner();
          }
        } catch (_) {}
      }
    });
    try {
      var modal = document.getElementById('barcodeScannerModal');
      if (modal && window.MutationObserver) {
        new MutationObserver(function () {
          if (!modal.classList.contains('active')) {
            /* Late getUserMedia may land after close: keep
               stopping tracks for a few seconds. */
            stopBarcodeTracks();
            var tries = 0;
            var iv = setInterval(function () {
              stopBarcodeTracks();
              if (++tries > 10 ||
                  modal.classList.contains('active')) {
                clearInterval(iv);
              }
            }, 300);
          }
        }).observe(modal,
          { attributes: true, attributeFilter: ['class'] });
      }
    } catch (_) {}
  } catch (_) {}
})();

/* v193 cart single source across windows + flush on hide.
   Storage event never fires in the writing window, so no loop.
   Pagehide writes the same shape saveOrders() debounces by 40ms,
   so the last tap survives tab discard on weak phones. */
(function(){try{
  if(window.__synergyCartSync)return;window.__synergyCartSync=true;
  var KEY='synergy_piece_orders_v10';
  function flush(){
    try{
      if(typeof currentProducts==='undefined'||!Array.isArray(currentProducts))return;
      var toSave=currentProducts.filter(function(p){return p&&(p.orderedQty>0||p.orderUnitMode);})
        .map(function(p){return{id:p.id,orderedQty:p.orderedQty||0,flavorQuantities:p.flavorQuantities,selectedFlavor:p.selectedFlavor,orderUnitMode:p.orderUnitMode};});
      localStorage.setItem(KEY,JSON.stringify(toSave));
    }catch(_){}
  }
  window.addEventListener('pagehide',flush);
  document.addEventListener('visibilitychange',function(){if(document.hidden)flush();});
  window.addEventListener('storage',function(e){
    try{
      if(!e||e.key!==KEY)return;
      if(typeof currentProducts==='undefined'||!Array.isArray(currentProducts))return;
      var list=JSON.parse(e.newValue||'[]');
      if(!Array.isArray(list))return;
      var byId={};
      list.forEach(function(it){if(it)byId[String(it.id)]=it;});
      currentProducts.forEach(function(p){
        if(!p)return;
        var it=byId[String(p.id)];
        if(typeof isCustomerMode!=='undefined'&&isCustomerMode&&p.isHidden){
          p.orderedQty=0;p.flavorQuantities={};return;
        }
        p.orderedQty=it?(it.orderedQty||0):0;
        p.flavorQuantities=it&&it.flavorQuantities?it.flavorQuantities:{};
        if(it&&it.selectedFlavor&&p.flavors&&p.flavors.indexOf(it.selectedFlavor)!==-1)p.selectedFlavor=it.selectedFlavor;
        if(it&&(it.orderUnitMode==='box'||it.orderUnitMode==='piece'))p.orderUnitMode=it.orderUnitMode;
      });
      if(typeof renderCatalog==='function')renderCatalog();
      if(typeof updateHubTotals==='function')updateHubTotals();
    }catch(_){}
  });
}catch(_){}})();

/* v261 owner chose name layout 2 (اسم كبير وشركة/نكهة صغيرة
   تحته); v263 root fix: the block was born UNDER the image
   in the template body and only lifted by this observer +
   CSS order, so a desktop/shell mismatch showed the plain
   name under the image with no small line. The template DOM
   now emits .card-name-block above the hero stage itself
   (single source, every width); this block only styles it
   and guards old cached templates. Panel title value scales
   both lines proportionally. */
(function(){try{
  if(window.__synergyV196)return;window.__synergyV196=true;
  var st=document.createElement('style');
  st.textContent=
    /* card display:flex lives ONLY in loader critical CSS; no duplicate here. */
    '.catalog-grid .product-card>.card-name-block{order:-1 !important;position:static !important;display:block !important;flex:0 0 auto !important;width:100% !important;box-sizing:border-box !important;margin:0 !important;padding:8px 8px 6px !important;text-align:center !important;z-index:auto !important;transform:none !important}'+
    '.catalog-grid .product-card .card-name-block .card-title{display:block !important;margin:0 !important;padding:0 !important;text-align:center !important;text-wrap:balance;font-family:"Noto Naskh Arabic","Traditional Arabic","Amiri",serif !important;font-size:calc(var(--syn-card-title,10px)*1.5) !important;font-weight:600 !important;line-height:1.5 !important;letter-spacing:0 !important;color:#0f172a !important;overflow:visible !important}'+
    '.catalog-grid .product-card .card-name-block .card-subtitle{display:block !important;margin:0 0 1px !important;padding:0 !important;text-align:center !important;font-size:calc(var(--syn-card-title,10px)*0.92) !important;font-weight:500 !important;line-height:1.35 !important;color:#64748b !important}'+
    'body.dark-theme .catalog-grid .product-card .card-name-block .card-title{color:#ffffff !important}'+
    'body.dark-theme .catalog-grid .product-card .card-name-block .card-subtitle{color:#94a3b8 !important}'+
    '.catalog-grid .product-card>.card-hero-image-stage{flex:0 0 auto !important;margin-top:0 !important}'+
    '.card-title,.synergy-contact-card,#quickCartDrawer .drawer-item-name,.inv-table td,.inv-totals-box{user-select:text !important;-webkit-user-select:text !important;-webkit-touch-callout:default !important}';
  (document.head||document.documentElement).appendChild(st);
  /* v272 owner chose preview 4 (نسخي ناعم) + «واسم شركة من
     فوق»: company small ABOVE the soft Naskh product name. Zip template renders it; this guard covers old cached
     templates/shells by moving the stripped company prefix
     into .card-subtitle. Display only, cart/WhatsApp untouched. */
  var COMPANY_PREFIXES=['سمينت','Smint','مينتوس','Mentos','ايتي','إيتي','ETI','تشوبا تشوبس','Chupa Chups','كيدز مينيا','Kidsmania','اركو','أركو','Erko','كاستانيا','Castania','لندن تي','London Tea','ماريتي','Maretti','دامل','Damel Pectol','كوبيكو','سكاكر كوبيكو','سانتيفيري','دافيدوف','تشيبو','قهوة ومشروبات'];
  function stripCompanyTitle(el){
    if(!el)return '';
    var out=(el.textContent||'').trim(),company='';
    for(var i=0;i<COMPANY_PREFIXES.length;i++){
      var a=COMPANY_PREFIXES[i];
      if(out.indexOf(a)===0){
        var rest=out.slice(a.length).replace(/^[\s.\/|\-–—:]+/,'').trim();
        if(rest){company=a;out=rest;break;}
      }
    }
    var slash=out.indexOf(' / ');
    if(slash>0&&slash<=28){var r2=out.slice(slash+3).trim();if(r2){if(!company)company=out.slice(0,slash).trim();out=r2;}}
    if(out&&out!==el.textContent)el.textContent=out;
    return company;
  }
  function fixTitle(card){
    try{
      var title=card.querySelector('.card-title');
      if(!title)return;
      var company=stripCompanyTitle(title);
      var t=card.querySelector('.card-name-block');
      if(!t){
        /* Old cached template: plain .card-title under the image.
           Wrap it into the one name block above the image. */
        t=document.createElement('div');t.className='card-name-block';
        card.insertBefore(t,card.firstElementChild);
        t.appendChild(title);
      }else if(t.parentNode!==card)card.insertBefore(t,card.firstElementChild);
      else if(card.firstElementChild!==t&&
        !(card.firstElementChild&&card.firstElementChild.classList&&
          card.firstElementChild.classList.contains('synergy-admin-hidden-badge')))
        card.insertBefore(t,card.firstElementChild);
      var existingSub=card.querySelector('.card-subtitle');
      if(existingSub&&title.previousElementSibling!==existingSub)title.before(existingSub);
      if(company){
        var sub=card.querySelector('.card-subtitle');
        if(!sub){
          sub=document.createElement('div');sub.className='card-subtitle';
          title.before(sub);sub.textContent=company;
        }else if(sub.textContent.indexOf(company)===-1){
          sub.textContent=company+(sub.textContent.trim()?' · '+sub.textContent.trim():'');
        }
      }
    }catch(_){}
  }
  document.querySelectorAll('.product-card').forEach(fixTitle);
  /* MutationObserver callbacks run before next paint: title is
     moved synchronously on insert, so reset never shows it below. */
  new MutationObserver(function(muts){
    muts.forEach(function(m){
      m.addedNodes.forEach(function(n){
        if(!n||n.nodeType!==1)return;
        if(n.classList&&n.classList.contains('product-card'))fixTitle(n);
        if(n.querySelectorAll)n.querySelectorAll('.product-card').forEach(fixTitle);
      });
    });
  }).observe(document.body,{childList:true,subtree:true});
  var COPYABLE='.card-title,.synergy-contact-card,#quickCartDrawer .drawer-item-name,.inv-table td,.inv-totals-box';
  ['selectstart','contextmenu'].forEach(function(type){
    document.addEventListener(type,function(e){
      try{
        if(e.target&&e.target.closest&&e.target.closest(COPYABLE))e.stopPropagation();
      }catch(_){}
    },true);
  });
  var origOpen=window.open;
  window.open=function(url){
    var win=origOpen.apply(window,arguments);
    try{
      if(!win&&typeof url==='string'&&url.indexOf('https://wa.me/')===0){
        window.location.href=url;
        return window;
      }
    }catch(_){}
    return win;
  };
}catch(_){}})();

/* v197 batch (owner approved all 11 previews 2026-12-20):
   orphan image-cache cleanup, drawer unit buttons 38px, stale-cart
   prompt, drawer qty input, undo clear, 16px inputs,
   swipe-down drawer, dvh heights. (Stamp-failure and
   light-mode root fixes are in catalog-loader.js; dead region
   code deleted above.) */
(function(){try{
  if(window.__synergyV197)return;window.__synergyV197=true;
  var st=document.createElement('style');
  st.textContent=
    '#quickCartDrawer .btn-unit-mode{min-height:38px !important;padding:8px 14px !important;font-size:0.8rem !important}'+
    '#quickCartDrawer .drawer-item-controls>div:first-child{gap:6px !important}'+
    '@media (max-width:768px){input,select,textarea{font-size:16px !important}}'+
    '.bottom-sheet-box{max-height:82vh !important;max-height:82dvh !important}'+
    '.modal-box{max-height:90vh !important;max-height:90dvh !important}'+
    '.invoice-modal-box{max-height:94vh !important;max-height:94dvh !important}'+
    '#quickCartDrawer .synergy-drawer-qty{width:52px;min-height:38px;text-align:center;font-weight:900;border-radius:10px;border:1px solid rgba(148,163,184,.4);background:transparent;color:inherit;box-sizing:border-box}'+
    '.synergy-drawer-qty,.input-qty-box{-moz-appearance:textfield;appearance:textfield}'+
    '.synergy-drawer-qty::-webkit-outer-spin-button,.synergy-drawer-qty::-webkit-inner-spin-button,.input-qty-box::-webkit-outer-spin-button,.input-qty-box::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}';
  (document.head||document.documentElement).appendChild(st);

  function products(){try{return (typeof currentProducts!=='undefined'&&Array.isArray(currentProducts))?currentProducts:[];}catch(_){return[];}}
  function rerender(){try{if(typeof renderCatalog==='function')renderCatalog();}catch(_){}
    try{if(typeof updateHubTotals==='function')updateHubTotals();}catch(_){}
    try{if(typeof renderQuickCartDrawer==='function')renderQuickCartDrawer();}catch(_){}}

  /* 1) orphan image-cache cleanup: idle, once per image-set,
     current catalog images (incl. flavors/hidden) never touched */
  function cleanupOrphans(){
    try{
      if(!window.caches)return;
      var keep=new Set();
      products().forEach(function(p){if(!p)return;
        [p.image].concat(p.flavorImages?Object.values(p.flavorImages):[]).forEach(function(v){
          if(typeof v==='string'&&v&&v.indexOf('data:')!==0){
            try{var u=new URL(v,location.href);keep.add(u.origin+u.pathname);}catch(_){}
          }});
      });
      if(keep.size<50)return; /* catalog not ready: never guess */
      var hash=keep.size+':'+[...keep].sort().join('|').length;
      try{if(localStorage.getItem('synergy_img_cleanup_v1')===hash)return;}catch(_){}
      caches.keys().then(function(names){
        var name=names.find(function(n){return n.endsWith('-images');});
        if(!name)return;
        return caches.open(name).then(function(cache){
          return cache.keys().then(function(reqs){
            var dels=reqs.filter(function(r){
              try{var u=new URL(r.url);
                return /\.(webp|png|jpe?g|gif|avif)$/i.test(u.pathname)&&!keep.has(u.origin+u.pathname);
              }catch(_){return false;}
            }).map(function(r){return cache.delete(r);});
            return Promise.all(dels).then(function(){
              try{localStorage.setItem('synergy_img_cleanup_v1',hash);}catch(_){}
            });
          });
        });
      }).catch(function(){});
    }catch(_){}
  }
  if(window.requestIdleCallback)requestIdleCallback(function(){setTimeout(cleanupOrphans,4000);},{timeout:15000});
  else setTimeout(cleanupOrphans,9000);

  /* 5) stale cart >3 days: timestamp on every cart save */
  var TS_KEY='synergy_cart_saved_at_v1';
  function cartHasItems(){return products().some(function(p){return p&&p.orderedQty>0;});}
  try{
    var prevTs=Number(localStorage.getItem(TS_KEY)||0);
    var ageDays=prevTs?Math.floor((Date.now()-prevTs)/86400000):0;
    if(cartHasItems()&&prevTs&&ageDays>3){
      setTimeout(function(){
        if(!cartHasItems())return;
        var bar=document.createElement('div');bar.id='synergyStaleCartBar';
        bar.setAttribute('dir','rtl');
        bar.style.cssText='position:fixed;left:calc(12px + var(--synergy-safe-left,env(safe-area-inset-left,0px)));right:calc(12px + var(--synergy-safe-right,env(safe-area-inset-right,0px)));bottom:96px;z-index:99999;background:#0f172a;color:#fff;border:1px solid rgba(148,163,184,.4);border-radius:16px;padding:14px;font-weight:800;box-shadow:0 10px 30px rgba(0,0,0,.35)';
        bar.innerHTML='<div style="margin-bottom:10px">سلتك محفوظة من قبل '+ageDays+' أيام، الأسعار ممكن تغيّرت — راجعها</div>'+
          '<div style="display:flex;gap:8px"><button type="button" data-a="clear" style="flex:1;min-height:44px;border-radius:12px;border:none;background:#dc2626;color:#fff;font-weight:900">صفّرها</button>'+
          '<button type="button" data-a="keep" style="flex:1;min-height:44px;border-radius:12px;border:none;background:#16b981;color:#04150e;font-weight:900">كمّل فيها</button></div>';
        document.body.appendChild(bar);
        bar.addEventListener('click',function(e){
          var a=e.target&&e.target.dataset&&e.target.dataset.a;if(!a)return;
          if(a==='clear'){products().forEach(function(p){p.orderedQty=0;p.flavorQuantities={};});
            try{if(typeof saveOrders==='function')saveOrders();}catch(_){} rerender();}
          try{localStorage.setItem(TS_KEY,String(Date.now()));}catch(_){}
          bar.remove();
        });
      },1500);
    }else if(cartHasItems()&&!prevTs){
      try{localStorage.setItem(TS_KEY,String(Date.now()));}catch(_){}
    }
  }catch(_){}
  (function wrapSave(){
    try{
      if(typeof window.saveOrders==='function'&&!window.saveOrders.__synergyTs){
        var orig=window.saveOrders;
        var wrapped=function(){try{localStorage.setItem(TS_KEY,String(Date.now()));}catch(_){}
          return orig.apply(this,arguments);};
        wrapped.__synergyTs=true;window.saveOrders=wrapped;
      }else setTimeout(wrapSave,1000);
    }catch(_){}
  })();

  /* 6) drawer qty numeric input (flavor items excluded) */
  function upgradeDrawerQty(){
    try{
      document.querySelectorAll('#quickCartDrawer .drawer-item-controls').forEach(function(ctrl){
        var steppers=ctrl.querySelectorAll('.btn-stepper');
        if(steppers.length<2)return;
        var span=steppers[0].parentElement.querySelector('span');
        if(!span||span.dataset.synergyQty)return;
        var oc=steppers[0].getAttribute('onclick')||'';
        var m=oc.match(/modifyQty\('([^']+)'/);if(!m)return;
        var id=m[1];
        var p=products().find(function(x){return String(x.id)===String(id);});
        if(p&&p.flavors&&p.flavors.length)return; /* flavor distribution: card only */
        var val=parseFloat(String(span.textContent).replace(/[^\d.]/g,''))||0;
        var inp=document.createElement('input');
        inp.type='number';inp.inputMode='numeric';inp.min='0';inp.value=val;
        inp.className='synergy-drawer-qty';inp.dataset.synergyQty='1';
        inp.setAttribute('aria-label','الكمية');
        inp.addEventListener('change',function(){
          try{if(typeof setExplicitQty==='function')setExplicitQty(id,inp.value);}catch(_){}
          try{if(typeof renderQuickCartDrawer==='function')renderQuickCartDrawer();}catch(_){}
        });
        inp.addEventListener('click',function(e){e.stopPropagation();});
        span.replaceWith(inp);
      });
    }catch(_){}
  }
  try{
    var list=document.getElementById('quickCartItemsList');
    if(list)new MutationObserver(function(){upgradeDrawerQty();}).observe(list,{childList:true});
    upgradeDrawerQty();
  }catch(_){}

  /* 7) undo 6s after clear item/cart */
  var snapshot=null,undoShown=false;
  function takeSnapshot(){
    snapshot=products().filter(function(p){return p&&(p.orderedQty>0||p.orderUnitMode);})
      .map(function(p){return{id:p.id,q:p.orderedQty||0,fq:p.flavorQuantities?JSON.parse(JSON.stringify(p.flavorQuantities)):{},sf:p.selectedFlavor,om:p.orderUnitMode};});
    undoShown=false;
  }
  function totalQty(){return products().reduce(function(a,p){return a+((p&&p.orderedQty)||0);},0);}
  function showUndo(){
    if(undoShown||!snapshot||!snapshot.length)return;undoShown=true;
    var snap=snapshot;
    var bar=document.createElement('div');bar.id='synergyUndoBar';
    bar.setAttribute('dir','rtl');
    bar.style.cssText='position:fixed;left:calc(12px + var(--synergy-safe-left,env(safe-area-inset-left,0px)));right:calc(12px + var(--synergy-safe-right,env(safe-area-inset-right,0px)));bottom:96px;z-index:99999;background:#0f172a;color:#fff;border:1px solid rgba(148,163,184,.4);border-radius:16px;padding:12px 14px;font-weight:800;display:flex;align-items:center;gap:10px;box-shadow:0 10px 30px rgba(0,0,0,.35)';
    bar.innerHTML='<span style="flex:1">انصفّرت الكمية</span><button type="button" style="min-height:44px;padding:0 20px;border-radius:12px;border:none;background:#16b981;color:#04150e;font-weight:900">تراجع</button>';
    document.body.appendChild(bar);
    var timer=setTimeout(function(){bar.remove();},6000);
    bar.querySelector('button').addEventListener('click',function(){
      clearTimeout(timer);
      snap.forEach(function(s){
        var p=products().find(function(x){return String(x.id)===String(s.id);});
        if(p){p.orderedQty=s.q;p.flavorQuantities=s.fq;p.selectedFlavor=s.sf;if(s.om)p.orderUnitMode=s.om;}
      });
      try{if(typeof saveOrders==='function')saveOrders();}catch(_){}
      rerender();bar.remove();
    });
  }
  document.addEventListener('click',function(e){
    try{
      var btn=e.target&&e.target.closest?e.target.closest('button'):null;
      if(!btn)return;
      var oc=btn.getAttribute('onclick')||'';
      if(btn.classList.contains('btn-reset-item-qty')){
        takeSnapshot();var before=totalQty();
        setTimeout(function(){if(totalQty()<before)showUndo();},60);
      }else if(oc.indexOf('confirmClearCart')!==-1){
        takeSnapshot();var b2=totalQty();var tries=0;
        var iv=setInterval(function(){
          if(totalQty()<b2){clearInterval(iv);showUndo();}
          else if(++tries>60)clearInterval(iv);
        },500);
      }
    }catch(_){}
  },true);

  /* 10) swipe-down close drawer (handle/header only) */
  try{
    var drawer=document.getElementById('quickCartDrawer');
    var box=drawer?drawer.querySelector('.bottom-sheet-box'):null;
    if(drawer&&box){
      var startY=null,dy=0;
      var zone=function(t){return t&&t.closest&&t.closest('.bottom-sheet-drag-handle,.bottom-sheet-header')&&!t.closest('button');};
      drawer.addEventListener('touchstart',function(e){
        if(!zone(e.target))return;startY=e.touches[0].clientY;dy=0;
        box.style.transition='none';
      },{passive:true});
      drawer.addEventListener('touchmove',function(e){
        if(startY===null)return;dy=Math.max(0,e.touches[0].clientY-startY);
        box.style.transform='translateY('+dy+'px)';
      },{passive:true});
      var endSwipe=function(){
        if(startY===null)return;startY=null;
        box.style.transition='transform .2s ease';box.style.transform='';
        if(dy>90){try{if(typeof closeQuickCartDrawer==='function')closeQuickCartDrawer();}catch(_){}}
        dy=0;
      };
      drawer.addEventListener('touchend',endSwipe,{passive:true});
      drawer.addEventListener('touchcancel',endSwipe,{passive:true});
    }
  }catch(_){}
}catch(_){}})();

/* v202: published USD rate reaches customers; image filters
   are rep-only. (Send-button label moved to the single v406
   owner at the end of this file — this debounced tick starved
   on a constantly-mutating page, so the HD label stayed up
   for customers live on v405.) */
(function(){try{
  if(window.__synergyV202)return;window.__synergyV202=true;
  window.__synergyApplyPublishedRate=function(rate,version){
    try{
      /* Pre-v246 payloads may carry a stale device rate stamped
         authoritative by a routine catalog publish (15900/15000
         overwrote the owner's rate live): ignore pre-v325 payloads,
         the owner's 14600 stands until a deliberate rep edit. */
      if(Number(version||0)<8)return;
      rate=Number(rate); if(!isFinite(rate)||rate<=0)return;
      var cur=Number(localStorage.getItem('synergy_exchange_rate_val'));
      localStorage.setItem('synergy_exchange_rate_val',String(rate));
      localStorage.setItem('synergy_rate_version_applied',String(Number(version)));
      localStorage.removeItem('synergy_rate_manual_v9');
      localStorage.removeItem('synergy_rate_manual_v8');
      localStorage.removeItem('synergy_rate_manual_v7');
      localStorage.removeItem('synergy_rate_manual_v6');
      localStorage.removeItem('synergy_rate_manual_v5');
      localStorage.removeItem('synergy_rate_manual_v4');
      if(window.__synergyRateValue()!==rate)window.__synergySetRateDisplay(rate);
      if(cur!==rate&&typeof onRateInputChanged==='function')onRateInputChanged(String(rate));
    }catch(_){}
  };
  var st=document.createElement('style');
  st.textContent='body.customer-mode #chip-filter-hasImages,body.customer-mode #chip-filter-noImages{display:none !important}';
  (document.head||document.documentElement).appendChild(st);
  function tick(){
    try{
      var cust=document.body.classList.contains('customer-mode');
      if(cust){
        /* v234: once per customer-mode entry; calling
           setQuickFilter (full renderCatalog) on every debounced
           mutation re-rendered the whole catalog forever. */
        if(!window.__synergyCustFilterReset){
          window.__synergyCustFilterReset=true;
          var active=document.querySelector('[id^="chip-filter-"].active:not(#chip-filter-all)');
          if(active&&typeof setQuickFilter==='function')setQuickFilter('all');
        }
      }else window.__synergyCustFilterReset=false;
    }catch(_){}
  }
  tick();
  new MutationObserver(function(){clearTimeout(window.__synergyV202T);window.__synergyV202T=setTimeout(tick,300);})
    .observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
}catch(_){}})();

/* v203: hide trivial min-qty badge for customers; theme-color follows mode. */
(function(){try{
  if(window.__synergyV203)return;window.__synergyV203=true;
  function tick(){
    try{
      var cust=document.body.classList.contains('customer-mode');
      document.querySelectorAll('.product-card .min-sale-badge').forEach(function(el){
        var strong=el.querySelector('strong');
        var trivial=strong&&/^\s*1\s*قطعة\s*$/.test(strong.textContent);
        var hide=cust&&trivial;
        var want=hide?'none':'';
        if(el.style.display!==want)el.style.display=want;
      });
      var dark=document.body.classList.contains('dark-theme');
      var color=dark?'#030712':'#ffffff';
      var meta=document.querySelector('meta[name="theme-color"]');
      if(!meta){meta=document.createElement('meta');meta.name='theme-color';document.head.appendChild(meta);}
      if(meta.getAttribute('content')!==color)meta.setAttribute('content',color);
    }catch(_){}
  }
  tick();
  new MutationObserver(function(){clearTimeout(window.__synergyV203T);window.__synergyV203T=setTimeout(tick,300);})
    .observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
}catch(_){}})();

/* v205 bottom-screen coordinator (owner: overlaps fixed immediately,
   stability first). Root cause: install card, how-to pill, undo bar
   and stale-cart bar were each fixed independently at bottom:92-96px,
   so any two covered each other. One coordinator now owns the zone:
   undo first, stale stacked above it, how-to above both, and the
   optional install card hidden while any of them is up (returns
   after). No element's look or text changes. */
(function(){try{
  if(window.__synergyV205)return;window.__synergyV205=true;
  /* v217: single safe-area source for the whole bottom zone.
     Cart bar already used env(safe-area-inset-bottom) but this
     coordinator stacked at fixed 92/96px, so on iPhone the cart
     bar rose by the inset and covered undo/howto. Measure the
     inset once (probe) and add it to every stacked offset. */
  var safeCache=null;
  function safeBottom(){
    if(safeCache!==null)return safeCache;
    try{
      var p=document.createElement('div');
      p.style.cssText='position:fixed;bottom:0;left:0;width:0;height:0;padding-bottom:var(--synergy-safe-bottom,0px);visibility:hidden;pointer-events:none';
      document.body.appendChild(p);
      safeCache=parseFloat(getComputedStyle(p).paddingBottom)||0;
      p.remove();
    }catch(_){safeCache=0;}
    return safeCache;
  }
  function visible(el){return el&&el.isConnected&&el.style.display!=='none';}
  function sync(){
    try{
      var undo=document.getElementById('synergyUndoBar');
      var stale=document.getElementById('synergyStaleCartBar');
      var howto=document.getElementById('synergyHowtoBtn');
      var install=document.getElementById('synergyInstallPrompt');
      var safe=safeBottom(),base=96+safe,gap=10,top=base;
      var overlayOpen=document.body.classList.contains('synergy-overlay-open');
      if(stale){
        if(overlayOpen&&stale.style.display!=='none'){
          stale.dataset.synergyCoordHidden='1';stale.style.display='none';
        }else if(!overlayOpen&&stale.dataset.synergyCoordHidden){
          delete stale.dataset.synergyCoordHidden;stale.style.display='';
        }
      }
      if(visible(undo)){undo.style.bottom=base+'px';top=base+undo.offsetHeight+gap;}
      if(visible(stale)){stale.style.bottom=top+'px';top=top+stale.offsetHeight+gap;}
      var barUp=visible(undo)||visible(stale);
      /* v231: undo/stale bars covered the rep reorder bar;
         lift it above them, restore 84 when they go. */
      var reorderBar=document.getElementById('bulkReorderBar');
      if(reorderBar){
        if(barUp)reorderBar.style.setProperty('bottom',top+'px','important');
        else reorderBar.style.removeProperty('bottom');
      }
      if(howto){
        var want=(barUp?top:92+safe)+'px';
        if(howto.style.bottom!==want)howto.style.bottom=want;
      }
      /* v208: back-to-top (right, bottom:84) shared the corner
         with the how-to pill (inset-inline-start=right in RTL,
         bottom:92) and covered its edge on first visit. Stack
         it above the pill whenever the pill is visible. */
      var topBtn=document.getElementById('synergyTopBtn');
      if(topBtn){
        var howtoUp=visible(howto)&&howto.offsetHeight>0;
        var wantPx=howtoUp?((barUp?top:92+safe)+howto.offsetHeight+gap):0;
        /* v225: bars cover back-to-top when how-to pill absent;
           reorder bar covers its للأول button (rep). Lift above both. */
        if(barUp)wantPx=Math.max(wantPx,top);
        var reorder=document.getElementById('bulkReorderBar');
        if(visible(reorder)&&reorder.offsetHeight&&getComputedStyle(reorder).display!=='none')
          wantPx=Math.max(wantPx,(barUp?top:84+safe)+reorder.offsetHeight+gap);
        /* v221: install card must not cover back-to-top. */
        if(visible(install)&&!install.dataset.synergyCoordHidden&&install.offsetHeight)
          wantPx=Math.max(wantPx,96+safe+install.offsetHeight+gap);
        var wantTop=wantPx?wantPx+'px':'';
        if(topBtn.style.bottom!==wantTop)topBtn.style.bottom=wantTop;
      }
      if(install){
        var overlay=document.body.classList.contains('synergy-overlay-open');
        var hide=barUp||visible(howto);
        if(hide&&install.style.display!=='none'){
          install.dataset.synergyCoordHidden='1';install.style.display='none';
        }else if(!hide&&install.dataset.synergyCoordHidden&&!overlay){
          delete install.dataset.synergyCoordHidden;install.style.display='';
        }
      }
    }catch(_){}
  }
  sync();
  /* All four are direct body children: childList only, no subtree
     scan, signature-free because sync() is idempotent and cheap. */
  new MutationObserver(sync).observe(document.body,{childList:true,attributes:true,attributeFilter:['class']});
  window.addEventListener('resize',function(){safeCache=null;sync();});
  var scrollQueued=false;
  window.addEventListener('scroll',function(){
    if(scrollQueued)return;scrollQueued=true;
    requestAnimationFrame(function(){scrollQueued=false;sync();});
  },{passive:true});
}catch(_){}})();

/* === v248 search box deleted at root (owner 2026-12-21:
   «مربع البحث ترتيبي مالو طعمة» / «مالو استخدام», chose
   عند الكل لا الزبون فقط) ===
   The template (inside the catalog zip) still ships the
   search wrapper + barcode-scan button, whose scan result
   only fed the search box; both nodes are removed here for
   customer AND rep, never hidden-and-kept. Dead search code
   in this layer (clear button, recent searches, Arabic
   retry, multi-word matching, suggestion chips, search
   keyboard) was deleted in the same release. Browsing stays:
   company tabs, quick-filter chips and the sort select (now
   full width) are untouched; result count and the zero-result
   WhatsApp help now serve filter/company empty views.
   Hide-USD moved to the rate bar (its own block below).
   Critical CSS in catalog-loader.js prevents a first-paint
   flash of the row before this runs. */
(function () {
  try {
    if (window.__synergySearchDeleted) return;
    window.__synergySearchDeleted = true;
    try { localStorage.removeItem('synergyRecentSearches'); } catch (_) {}
    function removeSearch() {
      var changed = false;
      document.querySelectorAll('.search-wrapper').forEach(function (el) {
        el.remove(); changed = true;
      });
      document.querySelectorAll('.btn-scan-barcode').forEach(function (el) {
        el.remove(); changed = true;
      });
      /* Floating pill said «الشركات والبحث»; search is gone. */
      var pill = document.querySelector('.floating-quick-top-pill');
      if (pill && pill.textContent.indexOf('والبحث') !== -1) {
        pill.innerHTML = '<span>🏢 الشركات</span><span>⬆️</span>';
        pill.title = 'العودة لشريط الشركات';
        changed = true;
      }
      /* A stale query must never keep filtering invisibly. */
      try {
        if (typeof searchQuery !== 'undefined' && searchQuery) {
          searchQuery = '';
          if (typeof renderCatalog === 'function') renderCatalog();
          changed = true;
        }
      } catch (_) {}
      return changed;
    }
    removeSearch();
    /* Template renders controls once, but mode switches can
       re-show rows; a debounced observer keeps the deletion
       rooted without the v234 freeze pattern (writes only
       when a search node actually reappears). */
    var t = null;
    try {
      new MutationObserver(function () {
        if (t) return;
        t = setTimeout(function () { t = null; removeSearch(); }, 400);
      }).observe(document.body, { childList: true, subtree: true });
    } catch (_) {}
  } catch (_) {}
})();

/* === hide USD toggle (customer + rep), local-only ===
   v245 owner 2026-12-21: «زر اخفاء دولار بس محلي بدي ياه ما
   ياثر على موقع عند كل» + «ويخفي حتى ببالون سلة». State is
   localStorage on this device only (synergy_hide_usd_v1):
   toggling never publishes/syncs (publish payload is products
   + exchange rate only; auto-publish triggers on catalog edits
   via saveProductsList, never on this toggle), so each device
   has its own state. Hides USD piece/box on cards, USD lines
   in the enlarged view, and the cart balloon/total + cart
   lines, showing the SYP total instead; SYP balloon on the
   image stays. Off = cart total back in USD. Critical CSS in
   catalog-loader.js applies it before first paint
   (html.synergy-hide-usd, single state source), this block
   owns the button. */
(function () {
  try {
    var KEY = 'synergy_hide_usd_v1';
    var st = document.createElement('style');
    st.textContent =
      'html.synergy-hide-usd body .catalog-grid .product-card .price-usd-val,html.synergy-hide-usd body .catalog-grid .product-card .box-usd-val{display:none !important}' +
      'html.synergy-hide-usd body .catalog-grid .product-card .price-col-unit .price-syp-val,html.synergy-hide-usd body .catalog-grid .product-card .price-col-box .box-syp-val{display:block !important}' +
      'html.synergy-hide-usd .lightbox-price-banner .price-usd-val,html.synergy-hide-usd .lightbox-price-banner .box-usd-val,html.synergy-hide-usd body .product-card .usd-inline,html.synergy-hide-usd body .lightbox-price-banner .usd-inline,html.synergy-hide-usd body [id^="card-order-summary-"] .usd-inline{display:none !important}' +
      /* v274: cart totals keyed off single html state (template
         body.hide-usd rules are dead — killOld strips that class);
         rate bar + this button rep-only, hidden from customers. */
      'html.synergy-hide-usd body #mainCartFloatingBar #hubTotalUSD,html.synergy-hide-usd body #quickCartDrawer #drawerTotalUSD{display:none !important}' +
      /* v411 root fix: hide-USD cart total broke INSIDE the
         number («744,45 / 4 ل.س» live v410) — a later v348 rule
         set white-space:normal+overflow-wrap:anywhere
         on #hubTotalSYP, defeating the v410 pre-line sweep.
         One rule (loader critical + sync identical): the
         number is unbreakable, «ل.س» under it on its own
         line, font scales with vw so it fits narrow phones. */
      'html.synergy-hide-usd body #mainCartFloatingBar #hubTotalSYP{display:inline-block !important;flex:0 1 auto !important;min-width:0 !important;max-width:100% !important;white-space:pre-line !important;overflow-wrap:normal !important;word-break:keep-all !important;text-align:center !important;line-height:1.15 !important;font-size:clamp(.72rem,3.2vw,.98rem) !important;font-weight:900 !important;color:#34d399 !important}' +
      /* v412 root fix: live v411 the green HD button covered
         the leading «74» of 744,454 — template caps
         .cart-prices-box/.cart-meta-row at 118px with
         overflow:hidden and the summary flex-shrank under
         the flex-shrink:0 send button, so the unbreakable
         number was clipped/overpainted. Hide-USD rep bar
         geometry, one rule loader+sync: meta row becomes a
         column (pieces, full number, «ل.س» under it), no
         width cap, no clipping, summary never shrinks. */
      'html.synergy-hide-usd body:not(.customer-mode) #mainCartFloatingBar .cart-summary-col{flex:0 0 auto !important}' +
      'html.synergy-hide-usd body:not(.customer-mode) #mainCartFloatingBar .cart-prices-box{max-width:none !important;overflow:visible !important}' +
      'html.synergy-hide-usd body:not(.customer-mode) #mainCartFloatingBar .cart-meta-row{display:flex !important;flex-direction:column !important;align-items:center !important;gap:0 !important;max-width:none !important;overflow:visible !important}' +
      'html.synergy-hide-usd body #quickCartDrawer #drawerTotalSYP{display:inline !important;font-size:1.3rem !important;font-weight:900 !important;color:var(--success) !important}' +
      'body.customer-mode #mainRateBar{display:none !important}' +
      /* v340 owner: cart value hidden from customers only
         (bar + drawer), rep keeps totals, WhatsApp order text
         still carries the total after sending. Same rule in
         catalog-loader.js critical CSS (no flash). Placed after
         hide-USD rules so a customer device with hide-USD on
         does not leak the SYP total instead. */
      'html body.customer-mode #mainCartFloatingBar #hubTotalUSD,html body.customer-mode #mainCartFloatingBar #hubTotalSYP,html body.customer-mode #mainCartFloatingBar #floatingOrderNameLabel{display:none !important}' +
      'html body.customer-mode #quickCartDrawer .synergy-cart-total,html body.customer-mode #quickCartDrawer #drawerTotalUSD,html body.customer-mode #quickCartDrawer #drawerTotalSYP{display:none !important}' +
      /* v341: per-line totals in the drawer also hidden from
         customers (one line = whole cart value; lines sum to
         it). Unit/box prices in the line stay, as on the card. */
      'html body.customer-mode #quickCartDrawer .drawer-item-sub .usd-inline,html body.customer-mode #quickCartDrawer .drawer-item-sub .synergy-cart-line-syp{display:none !important}' +
      'html body.customer-mode #synergyCustomerNameTotal{display:none !important}' +
      /* v353: same leak on the card + lightbox selected-qty
         row (template buildCardOrderSummaryHtml /
         refreshLightboxContent): line USD+SYP totals sum to
         the cart value, one item = the whole cart. Hide the
         money for customers only; selected qty + reset stay,
         rep keeps the totals. Same rule in catalog-loader.js
         critical CSS so nothing flashes before sync loads. */
      'html body.customer-mode .card-total-price-highlight,html body.customer-mode #lightboxControlsContainer .usd-inline{display:none !important}' +
      'html.synergy-hide-usd #quickCartDrawer .drawer-item-sub > span:not(.synergy-cart-line-syp){display:none !important}' +
      /* v348 owner «مايبن مبلغ»: rep cart amount must always
         show (customer-only hiding above untouched). USD
         normally, SYP when hide-USD is on; never squeezed. */
      'html:not(.synergy-hide-usd) body:not(.customer-mode) #mainCartFloatingBar #hubTotalUSD{display:inline !important;flex:0 1 auto !important;min-width:0 !important;white-space:nowrap !important;font-size:clamp(.74rem,3.4vw,1rem) !important;font-weight:900 !important}' +
      '#mainCartFloatingBar .cart-fab-shell{flex-wrap:wrap !important;justify-content:center !important;max-width:calc(100vw - 20px) !important}' +
      '.catalog-grid .product-card .input-qty-box{max-width:100% !important;min-width:0 !important}' +
      'html.synergy-hide-usd #quickCartDrawer .synergy-cart-line-syp{display:inline !important;font-size:.95rem !important;font-weight:900 !important;color:var(--success) !important}' +
      '#synergyHideUsdBtn{flex:0 0 auto;min-height:38px;padding:8px 12px;border-radius:999px;border:1.5px solid #cbd5e1;background:#fff;color:#0f172a;font:inherit;font-size:13px;font-weight:800;cursor:pointer;white-space:nowrap}' +
      'body.dark-theme #synergyHideUsdBtn{background:#1e293b;border-color:#475569;color:#f8fafc}' +
      '#synergyHideUsdBtn[aria-pressed="true"]{background:#0f172a;border-color:#0f172a;color:#fff}' +
      'body.dark-theme #synergyHideUsdBtn[aria-pressed="true"]{background:#f8fafc;border-color:#f8fafc;color:#0f172a}' +
      '';
    document.head.appendChild(st);
    function hidden() {
      try { return localStorage.getItem(KEY) === '1'; } catch (_) { return false; }
    }
    function apply() {
      var on = hidden();
      /* v234 freeze root fix: write only on change. Unconditional
         setAttribute/class writes on every DOM mutation fed the
         other body observers and kept the phone busy forever. */
      if (document.documentElement.classList.contains('synergy-hide-usd') !== on)
        document.documentElement.classList.toggle('synergy-hide-usd', on);
      var b = document.getElementById('synergyHideUsdBtn');
      if (b) {
        var label = on ? 'إظهار الدولار' : 'إخفاء الدولار';
        if (b.textContent !== label) b.textContent = label;
        var pressed = on ? 'true' : 'false';
        if (b.getAttribute('aria-pressed') !== pressed)
          b.setAttribute('aria-pressed', pressed);
      }
    }
    function killOld() {
      try {
        var oldMode = localStorage.getItem('synergy_catalog_price_mode_v2');
        if (oldMode !== null) {
          if (oldMode === 'syp' && localStorage.getItem(KEY) === null)
            localStorage.setItem(KEY, '1');
          localStorage.removeItem('synergy_catalog_price_mode_v2');
        }
      } catch (_) {}
      if (document.body.classList.contains('hide-usd') ||
          document.body.classList.contains('hide-syp') ||
          document.body.classList.contains('hide-all-prices'))
        document.body.classList.remove('hide-usd','hide-syp','hide-all-prices');
      try { if (localStorage.getItem('synergy_view_mode_v3_large') !== null)
        localStorage.removeItem('synergy_view_mode_v3_large'); } catch (_) {}
      document.querySelectorAll('.catalog-grid.list-view,.catalog-grid.xl-feed-view').forEach(function(g){g.classList.remove('list-view','xl-feed-view');});
      var ob = document.getElementById('btnToggleUSD');
      if (ob) ob.remove();
      /* v241: duplicate hideAll checkbox in rep customer-lock
         modal deleted; only hide-USD checkbox remains. Its
         saved flag is cleared in catalog-loader <head>. */
      var hb = document.getElementById('autoHideAllPricesOnLockCheck');
      if (hb) hb.remove();
      try { localStorage.removeItem('synergy_customer_auto_hide_all_prices_v1'); } catch (_) {}
      if (!window.__synergyPriceModeKilled) {
        window.__synergyPriceModeKilled = true;
        /* Template lock/unlock still calls setCatalogPriceMode:
           route 'syp'/'both' to the single hide-USD toggle,
           cancelled 'hideAll'/'usd' do nothing. */
        window.setCatalogPriceMode = function (mode) {
          if (mode === 'syp') { try { localStorage.setItem(KEY, '1'); } catch (_) {} apply(); }
          else if (mode === 'both') { try { localStorage.setItem(KEY, '0'); } catch (_) {} apply(); }
        };
      }
      try { window.toggleUSDVisibility = function(){}; window.cycleCatalogPriceMode = function(){}; window.applyCatalogPriceModeUI = function(){}; window.applyUSDVisibilityUI = function(){}; } catch (_) {}
    }
    function ensure() {
      killOld();
      /* v274 owner: hide-USD button hidden from customers
         («وزر اخفاء دولار يكون مخفي»); rep toggles it, the
         local state keeps applying in customer mode. */
      if (document.body.classList.contains('customer-mode')) {
        var cb = document.getElementById('synergyHideUsdBtn');
        if (cb) cb.remove();
        apply(); return;
      }
      if (document.getElementById('synergyHideUsdBtn')) { apply(); return; }
      /* v248: search row deleted at owner request; the toggle
         lives in the rate bar, before the hint, wrapping under
         on narrow screens (rate bar is flex-wrap). */
      var bar = document.getElementById('mainRateBar');
      if (!bar) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.id = 'synergyHideUsdBtn';
      b.title = 'إخفاء أسعار الدولار وترك سعر السوري على الصورة';
      b.addEventListener('click', function () {
        try { localStorage.setItem(KEY, hidden() ? '0' : '1'); } catch (_) {}
        apply();
      });
      var hint = bar.querySelector('.rate-hint');
      if (hint) bar.insertBefore(b, hint); else bar.appendChild(b);
      apply();
    }
    ensure();
    var t = null;
    try {
      /* v234: was synchronous killOld()+apply() on
         EVERY mutation in the whole body subtree (localStorage +
         querySelectorAll each time) — during catalog render that
         is thousands of runs and the page froze (owner: جامدة).
         Debounce 400ms like every other block; ensure() is
         idempotent and writes only on change. */
      new MutationObserver(function () {
        if (t) return;
        t = setTimeout(function () { t = null; ensure(); }, 400);
      }).observe(document.body, { childList: true, subtree: true,
        attributes: true, attributeFilter: ['class'] });
    } catch (_) {}
  } catch (_) {}
})();

/* v235: mobile back button closes the open drawer/modal instead
   of exiting the site. Single coordinator: one history entry
   while any overlay is open; popstate closes the topmost only;
   closing via UI consumes the entry so the next back exits
   normally. Narrow observer (overlay class changes only). */
(function () {
  'use strict';
  try {
    var pushed = false, consuming = false, timer = null;
    function openOverlays() {
      return Array.prototype.slice.call(document.querySelectorAll(
        '.modal-overlay.active,.bottom-sheet-overlay.active'));
    }
    function sync() {
      var open = openOverlays().length > 0;
      if (open && !pushed) {
        try { history.pushState({ synergyOverlay: 1 }, ''); pushed = true; } catch (_) {}
      } else if (!open && pushed && !consuming) {
        pushed = false; consuming = true;
        try { history.back(); } catch (_) { consuming = false; }
      }
    }
    function schedule() {
      if (timer) return;
      timer = setTimeout(function () { timer = null; sync(); }, 120);
    }
    function closeTop(el) {
      try {
        if (el.id === 'quickCartDrawer' &&
            typeof window.closeQuickCartDrawer === 'function') {
          window.closeQuickCartDrawer(); return;
        }
        var btn = el.querySelector(
          '.modal-close,.bottom-sheet-close,[data-close],' +
          'button[onclick*="close" i],button[aria-label*="إغلاق"]');
        if (btn) { btn.click(); if (!el.classList.contains('active')) return; }
      } catch (_) {}
      el.classList.remove('active');
      document.body.classList.remove('synergy-overlay-open');
    }
    window.addEventListener('popstate', function () {
      if (consuming) { consuming = false; return; }
      var open = openOverlays();
      if (!open.length) { pushed = false; return; }
      pushed = false;
      closeTop(open[open.length - 1]);
      schedule();
    });
    if ('MutationObserver' in window && document.body) {
      var obs = new MutationObserver(schedule);
      var watch = function (el) {
        try { obs.observe(el, { attributes: true, attributeFilter: ['class'] }); } catch (_) {}
      };
      document.querySelectorAll('.modal-overlay,.bottom-sheet-overlay').forEach(watch);
      new MutationObserver(function (ms) {
        ms.forEach(function (m) {
          m.addedNodes.forEach(function (n) {
            if (n.nodeType !== 1) return;
            if (n.classList && (n.classList.contains('modal-overlay') ||
                n.classList.contains('bottom-sheet-overlay'))) watch(n);
            if (n.querySelectorAll) n.querySelectorAll(
              '.modal-overlay,.bottom-sheet-overlay').forEach(watch);
          });
        });
        schedule();
      }).observe(document.body, { childList: true });
    }
    schedule();
  } catch (_) {}
})();

/* v238 owner 2026-12-20: «بدي بس الي اذا تغير صرف» +
   «الغي تعديل بوضع الزبون» + «دولار صار 14800», then v239
   20:11: «ماعدت تغطي؟ الغيا من جذورها».
   One clear «تعديل الدولار» button for rep mode only, beside the
   rate in #mainRateBar. The template's rate input and +/- steppers
   are removed from the DOM outright — no cover layer, no
   pointer-events shield, no read-only field — and the rate itself
   is a plain text span for everyone, customer and rep alike. The
   rep editor opened by the button is the single place a rate can
   be typed. Saving writes the same rate source the page already
   uses (exchangeRate + synergy_exchange_rate_val +
   onRateInputChanged, so SYP prices/balloon/cart update instantly)
   and schedules the existing rep auto-publish; the snapshot
   includes the rate, so a rate-only edit publishes to customers
   and is cached for offline. Invalid/empty values change and
   publish nothing. */
(function () {
  'use strict';
  try {
    if (window.__synergyV239RateBtn) return;
    window.__synergyV239RateBtn = true;
    var st = document.createElement('style');
    st.textContent =
      /* Narrow phones: button wraps to its own line instead of
         clipping at the edge (template .rate-group has no wrap). */
      '#mainRateBar .rate-group{flex-wrap:wrap}' +
      '#synergyEditRateBtn{flex:0 0 auto;min-height:38px;padding:8px 14px;border-radius:999px;border:1.5px solid #fdba74;background:#ea580c;color:#fff;font:inherit;font-size:13px;font-weight:900;cursor:pointer;white-space:nowrap}' +
      '#synergyEditRateBtn:active{transform:scale(0.97)}' +
      'body.customer-mode #synergyEditRateBtn,body.customer-mode #synergyRateEditor{display:none !important}' +
      '#mainRateBar .synergy-rate-value{font-weight:900;font-variant-numeric:tabular-nums;white-space:nowrap}' +
      '#synergyRateEditor{flex:1 1 100%;display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:4px 0 2px}' +
      '#synergyRateEditor label{font-size:13px;font-weight:900}' +
      '#synergyRateEditorInput{width:130px;min-height:42px;padding:8px 10px;border-radius:10px;border:1.5px solid #fdba74;background:#fff;color:#0f172a;font:inherit;font-size:16px;font-weight:900;text-align:center}' +
      '#synergyRateEditor button{min-height:42px;padding:8px 16px;border-radius:999px;border:1.5px solid #cbd5e1;background:#fff;color:#0f172a;font:inherit;font-size:13px;font-weight:900;cursor:pointer}' +
      '#synergyRateEditorSave{background:#16a34a !important;border-color:#16a34a !important;color:#fff !important}' +
      '#synergyRateEditorMsg{font-size:12px;font-weight:800;color:#fca5a5}' +
      'body:not(.dark-theme) #synergyRateEditorMsg{color:#b91c1c}';
    (document.head || document.documentElement).appendChild(st);

    function isCustomer() {
      return document.body.classList.contains('customer-mode');
    }
    function currentRate() {
      return window.__synergyRateValue();
    }
    function closeEditor() {
      var ed = document.getElementById('synergyRateEditor');
      if (ed) ed.remove();
    }
    function saveRate() {
      var field = document.getElementById('synergyRateEditorInput');
      var msg = document.getElementById('synergyRateEditorMsg');
      var v = field ? Number(String(field.value).replace(/[^\d.]/g, '')) : 0;
      if (!isFinite(v) || v < 100 || v > 1000000) {
        if (msg) msg.textContent = 'اكتب سعر صرف صحيح، متل 14600';
        if (field) field.focus();
        return;
      }
      v = Math.round(v);
      try {
        localStorage.setItem('synergy_rate_manual_v9', String(v));
        localStorage.setItem('synergy_exchange_rate_val', String(v));
        localStorage.setItem('synergy_rate_version_applied', '8');
        localStorage.removeItem('synergy_rate_manual_v8');
        localStorage.removeItem('synergy_rate_manual_v7');
        localStorage.removeItem('synergy_rate_manual_v6');
        localStorage.removeItem('synergy_rate_manual_v5');
        localStorage.removeItem('synergy_rate_manual_v4');
      } catch (_) {}
      window.__synergySetRateDisplay(v);
      try {
        if (typeof onRateInputChanged === 'function')
          onRateInputChanged(String(v));
      } catch (_) {}
      closeEditor();
      try {
        if (window.__synergyRepLogin &&
            typeof window.__synergyRepLogin.scheduleAutoPublish === 'function')
          window.__synergyRepLogin.scheduleAutoPublish();
      } catch (_) {}
      try {
        if (typeof showToast === 'function')
          showToast('💵 صار الدولار ' + v.toLocaleString('en-US') +
            ' ل.س — عم يننشر للزبائن');
      } catch (_) {}
    }
    function openEditor() {
      if (isCustomer()) return;
      var bar = document.getElementById('mainRateBar');
      if (!bar) return;
      if (document.getElementById('synergyRateEditor')) {
        closeEditor();
        return;
      }
      var ed = document.createElement('form');
      ed.id = 'synergyRateEditor';
      ed.innerHTML =
        '<label for="synergyRateEditorInput">سعر الدولار الجديد:</label>' +
        '<input id="synergyRateEditorInput" type="number" ' +
        'inputmode="numeric" min="100" step="25" value="' +
        currentRate() + '">' +
        '<span style="font-size:13px;font-weight:800">ل.س / $</span>' +
        '<button type="submit" id="synergyRateEditorSave">حفظ ونشر</button>' +
        '<button type="button" id="synergyRateEditorCancel">إلغاء</button>' +
        '<span id="synergyRateEditorMsg" role="alert"></span>';
      ed.addEventListener('submit', function (e) {
        e.preventDefault();
        saveRate();
      });
      ed.querySelector('#synergyRateEditorCancel')
        .addEventListener('click', closeEditor);
      ed.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') closeEditor();
      });
      bar.appendChild(ed);
      var field = ed.querySelector('#synergyRateEditorInput');
      if (field) { field.focus(); field.select(); }
    }
    function ensure() {
      /* Root removal, not covering: template steppers and the rate
         input leave the DOM; a plain text span shows the number.
         The span keeps the legacy id + a value accessor only so
         template promo code reading #exchangeRateInput.value sees
         the same single-source number — it is not a field, has no
         spinbutton role and cannot take focus or typing. */
      document.querySelectorAll('#mainRateBar .rate-step-btn')
        .forEach(function (b) { b.remove(); });
      var inp = document.getElementById('exchangeRateInput');
      if (inp && inp.tagName === 'INPUT') {
        var span = document.createElement('span');
        span.id = 'exchangeRateInput';
        span.className = 'synergy-rate-value';
        span.textContent = String(window.__synergyRateValue());
        Object.defineProperty(span, 'value', {
          get: function () { return span.textContent; },
          set: function (val) {
            var n = Number(String(val).replace(/[^\d.]/g, ''));
            if (isFinite(n) && n > 0) span.textContent = String(n);
          }
        });
        inp.replaceWith(span);
        var control = span.parentElement;
        if (control && control.classList.contains('rate-control'))
          control.replaceWith(span);
      }
      if (isCustomer()) {
        closeEditor();
        var old = document.getElementById('synergyEditRateBtn');
        if (old) old.remove();
        return;
      }
      if (document.getElementById('synergyEditRateBtn')) return;
      var bar = document.getElementById('mainRateBar');
      var group = bar && bar.querySelector('.rate-group');
      if (!group) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.id = 'synergyEditRateBtn';
      b.textContent = '💵 تعديل الدولار';
      b.title = 'تعديل سعر الدولار ونشره للزبائن';
      b.addEventListener('click', openEditor);
      group.appendChild(b);
    }
    ensure();
    var t = null;
    try {
      new MutationObserver(function () {
        if (t) return;
        t = setTimeout(function () { t = null; ensure(); }, 400);
      }).observe(document.body, { childList: true, subtree: true,
        attributes: true, attributeFilter: ['class'] });
    } catch (_) {}
  } catch (_) {}
})();

/* === v250 companies grid, collapsible (owner chose preview 2
   «2 عجبني اكتر», 2026-12-21: «عنا كتير بدي ساعة للاقي
   شركة») ===
   The long swipe row is replaced at the root by one visible
   grid: general filters (كل المواد/المختارة/الأكثر مبيعًا) on
   their own row, then «الشركات» + طيّ/إظهار toggle, then every
   company in a 4-column grid (3 on very narrow phones, 6 on
   tablet+) in the existing fixed order. Same buttons, same
   selectCompanyTab handlers, same badges — restructured once,
   never duplicated. Fold state is local to this device only.
   The old row's reveal/edge-fade code was deleted in this
   release; controls are no longer sticky so the open grid
   never eats the screen while scrolling products. */
(function () {
  try {
    if (window.__synergyCompaniesGrid) return;
    window.__synergyCompaniesGrid = true;
    var KEY = 'synergy_companies_collapsed_v1';
    var style = document.createElement('style');
    style.id = 'synergyCompaniesGridStyles';
    style.textContent =
      '.sticky-controls{position:static !important;top:auto !important}' +
      '#companyTabsBar{display:block !important;overflow:visible !important;padding:4px 2px 8px !important}' +
      '.synergy-general-filters{display:flex !important;flex-wrap:wrap !important;gap:6px !important;margin-bottom:8px !important}' +
      '.synergy-general-filters .company-tab{flex:1 1 0 !important;min-width:0 !important;min-height:44px !important;justify-content:center !important;white-space:normal !important;text-align:center !important;border-radius:999px !important;padding:6px 8px !important}' +
      '.synergy-companies-head{display:flex !important;align-items:center !important;justify-content:space-between !important;gap:8px !important;margin:2px 0 6px !important}' +
      '.synergy-companies-title{font-weight:900 !important;font-size:0.95rem !important;color:var(--text-primary) !important}' +
      '.synergy-companies-toggle{min-height:40px !important;padding:6px 18px !important;border-radius:999px !important;border:1.5px solid var(--border-color) !important;background:var(--bg-card) !important;color:var(--text-secondary) !important;font:inherit !important;font-weight:800 !important;cursor:pointer !important;touch-action:manipulation}' +
      '.synergy-company-grid{display:grid !important;grid-template-columns:repeat(4,minmax(0,1fr)) !important;gap:6px !important}' +
      '.synergy-company-grid.synergy-collapsed{display:none !important}' +
      '.synergy-company-grid .company-tab{width:100% !important;min-width:0 !important;min-height:48px !important;display:flex !important;flex-direction:column !important;align-items:center !important;justify-content:center !important;gap:2px !important;white-space:normal !important;text-align:center !important;line-height:1.2 !important;border-radius:12px !important;padding:6px 4px !important;font-size:0.78rem !important}' +
      '.synergy-company-grid .company-tab>span:first-child{min-width:0 !important;overflow-wrap:anywhere !important}' +
      '.synergy-company-grid .tab-badge{font-size:0.65rem !important;line-height:1.2 !important;padding:0 6px !important}' +
      '.synergy-company-grid .tab-badge:empty{display:none !important}' +
      '.synergy-company-grid .company-tab.active{background:linear-gradient(135deg,#10b981,#059669) !important;border-color:#059669 !important;color:#ffffff !important;box-shadow:0 3px 10px rgba(5,150,105,0.35) !important}' +
      'body.dark-theme .synergy-companies-toggle{background:#1e293b !important;border-color:#334155 !important;color:#e2e8f0 !important}' +
      '@media (max-width:380px){.synergy-company-grid{grid-template-columns:repeat(3,minmax(0,1fr)) !important}}' +
      '@media (min-width:641px){.synergy-company-grid{grid-template-columns:repeat(6,minmax(0,1fr)) !important}}' +
      '@media (min-width:1024px){.synergy-company-grid{grid-template-columns:repeat(8,minmax(0,1fr)) !important}}';
    (document.head || document.documentElement).appendChild(style);

    function isGeneral(btn) {
      var h = btn.getAttribute('onclick') || '';
      return /selectCompanyTab\('(all|cart|bestSellers)'/.test(h);
    }
    function collapsed() {
      try { return localStorage.getItem(KEY) === '1'; }
      catch (_) { return false; }
    }
    function applyState(bar) {
      var grid = bar.querySelector('.synergy-company-grid');
      var toggle = bar.querySelector('.synergy-companies-toggle');
      if (!grid || !toggle) return;
      var off = collapsed();
      if (grid.classList.contains('synergy-collapsed') !== off)
        grid.classList.toggle('synergy-collapsed', off);
      var label = off ? 'إظهار' : 'طيّ';
      if (toggle.textContent !== label) toggle.textContent = label;
      var expanded = off ? 'false' : 'true';
      if (toggle.getAttribute('aria-expanded') !== expanded)
        toggle.setAttribute('aria-expanded', expanded);
    }
    function ensure() {
      var bar = document.getElementById('companyTabsBar');
      if (!bar) return false;
      bar.classList.remove('ui-off');
      var general = bar.querySelector('.synergy-general-filters');
      var grid = bar.querySelector('.synergy-company-grid');
      if (!general || !grid) {
        general = document.createElement('div');
        general.className = 'synergy-general-filters';
        var head = document.createElement('div');
        head.className = 'synergy-companies-head';
        var title = document.createElement('span');
        title.className = 'synergy-companies-title';
        title.textContent = 'الشركات';
        var toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'synergy-companies-toggle';
        toggle.addEventListener('click', function () {
          try {
            localStorage.setItem(KEY, collapsed() ? '0' : '1');
          } catch (_) {}
          applyState(bar);
        });
        head.appendChild(title);
        head.appendChild(toggle);
        grid = document.createElement('div');
        grid.className = 'synergy-company-grid';
        bar.insertBefore(general, bar.firstChild);
        bar.insertBefore(head, general.nextSibling);
        bar.insertBefore(grid, head.nextSibling);
      }
      /* Move any tab that (re)appears as a direct child into
         its one home, preserving DOM order = fixed order. */
      var moved = false;
      Array.prototype.slice.call(bar.children).forEach(function (el) {
        if (el === general || el === grid ||
            el.classList.contains('synergy-companies-head')) return;
        if (el.classList && el.classList.contains('company-tab')) {
          (isGeneral(el) ? general : grid).appendChild(el);
          moved = true;
        } else if (el.classList &&
            el.classList.contains('company-tab-reorder-trigger')) {
          /* Rep reorder tool stays reachable in the head row. */
          bar.querySelector('.synergy-companies-head')
            .insertBefore(el,
              bar.querySelector('.synergy-companies-toggle'));
          moved = true;
        }
      });
      applyState(bar);
      return true;
    }
    ensure();
    var t = null;
    try {
      new MutationObserver(function () {
        if (t) return;
        t = setTimeout(function () { t = null; ensure(); }, 400);
      }).observe(document.body, { childList: true, subtree: true });
    } catch (_) {}
  } catch (_) { /* never break the storefront */ }
})();

/* === order-log amount cards v392 (owner 2026-12-25
   «السجل بدو سجل جديد» + «فرقو عن لوحة», 👍 on preview 2
   «بطاقات المبلغ البارز»): root change — the v345
   WhatsApp-row shape is gone (hooks renamed synergy-oc392,
   no old+new). One card per order: name, time + coloured
   status pill, big amount, items line, clear «واتساب» /
   «تم ✓» actions. Pending first, then done, newest first
   inside each (base render order). Card tap expands the
   original card body (details + every existing action);
   «تم» clicks the original move button and never expands.
   The log is its own screen, fully separate from the
   today board: one switcher owns both panes — log pane
   (search/tools/chips/cards) or board pane (summary)
   — never both together. Rep log only; data/actions/
   prices/gate untouched. */
(function () {
  try {
    if (document.getElementById('synergyLogV392Style')) return;
    var R = 'html body:not(.customer-mode) #orderHistoryModal';
    var st = document.createElement('style');
    st.id = 'synergyLogV392Style';
    st.textContent = [
      /* v411 root fix: log card white in dark, name/total
         white-on-white live v410. The card base rule carries
         three :not() filter exclusions, so it out-specified
         the dark override (1,5,2 vs 1,3,2) and #fff always
         won. One theme source now: --syn-log-* variables
         on the modal, dark flips the variables only; no
         per-surface dark overrides to lose a specificity
         war. Name/amount inherit --syn-log-text. */
      R + '{--syn-log-card:#ffffff;--syn-log-text:#0f172a;--syn-log-modal:#e9eef2}',
      'html body.dark-theme:not(.customer-mode) #orderHistoryModal{--syn-log-card:#1e293b;--syn-log-text:#f8fafc;--syn-log-modal:#0f172a}',
      /* v365: explicit height — with rows body basis 0 (v364)
         an auto-height box shrank to header+board+close and
         the rows collapsed to 0px. Full-height log (WhatsApp
         list) gives rows the leftover. */
      R + ' .modal-box{display:flex !important;flex-direction:column !important;width:min(560px,96vw) !important;max-width:min(560px,96vw) !important;height:94dvh !important;max-height:94dvh !important;border-radius:22px !important;padding:14px !important;box-sizing:border-box !important;background:var(--syn-log-modal) !important;color:var(--syn-log-text) !important}',
      R + ' .modal-top{order:1 !important;margin-bottom:2px !important;flex:none !important}',
      R + ' #orderHistoryModalMainTitle{font-size:1.15rem !important;font-weight:900 !important;white-space:nowrap !important}',
      /* one-line header, no boxes */
      /* v367: summary flex row never wrapped, so the 100%-basis
         dashboard hosts (dash359/dash361) squeezed beside the
         title and dash361 lines were not visibly rendered.
         flex-wrap here is the single source; hosts keep their
         order/basis and the 22dvh internal scroll stays. */
      /* v363: dashboard lines (v359/v361/v362) grow this header
         unbounded outside the scrolling body, squeezing the
         order rows to a 65px strip (0px with prep open) on a
         short viewport. Cap it and scroll inside; rows keep
         a guaranteed visible area below. */
      /* v369: summary is its own RTL scroll box; its left
         scrollbar clipped the acts buttons (نسخ/إحصائيات الشركات)
         the same way v368 fixed in the rows body. Reserve the
         gutter and pad the left edge here and in prep panel. */
      /* v376: a dvh cap on the collapsed board never matches
         whole line heights, so the third line (متوسط الطلب)
         showed half-cut at the scroll boundary live on v375.
         Collapsed board is structural instead: headline +
         toggle + the pending line only, auto height, no
         internal scroll, so no half line can show at any
         viewport. Every other dashboard line lives in the
         expanded board (48dvh, visible internal scroll). */
      /* v392: log and board are separate screens. The
         switcher is the single owner: default log pane,
         .board392 shows only the summary board pane. */
      R + ' .synergy-log-switch392{order:2 !important;display:flex !important;gap:8px !important;margin:8px 0 10px !important;flex:none !important}',
      R + ' .synergy-log-switch392 button{flex:1 !important;min-height:42px !important;border:0 !important;border-radius:999px !important;background:var(--syn-log-card) !important;color:var(--syn-log-text) !important;font:inherit !important;font-weight:900 !important;cursor:pointer !important;box-shadow:0 1px 4px rgba(0,0,0,.08) !important}',
      R + ' .synergy-log-switch392 button.on{background:#14532d !important;color:#fff !important}',
      R + ' .modal-box:not(.board392) > .synergy-log-summary{display:none !important}',
      R + ' .modal-box.board392 > .synergy-prep,' +
      R + ' .modal-box.board392 > .synergy-log-tools370,' +
      R + ' .modal-box.board392 > .synergy-company-chips371,' +
      R + ' .modal-box.board392 > .synergy-drafts-bar371,' +
      R + ' .modal-box.board392 > .modal-body-content{display:none !important}',
      R + ' .synergy-log-summary{order:2 !important;background:var(--syn-log-card) !important;color:var(--syn-log-text) !important;border-radius:18px !important;box-shadow:0 2px 8px rgba(0,0,0,.06) !important;padding:14px 14px 14px 22px !important;margin:0 0 6px !important;display:flex !important;flex-wrap:wrap !important;align-items:flex-start !important;gap:8px !important;flex:1 1 0 !important;min-height:0 !important;overflow-y:auto !important;scrollbar-gutter:stable !important;scrollbar-width:thin !important;box-sizing:border-box !important}',
      R + ' .synergy-log-summary::-webkit-scrollbar{width:8px}',
      R + ' .synergy-log-summary::-webkit-scrollbar-thumb{background:rgba(100,116,139,.55);border-radius:99px}',
      R + ' .synergy-log-summary .nums,' + R + ' .synergy-log-summary .cloud,' + R + ' .synergy-log-summary .synergy-daily-top,' + R + ' .synergy-log-summary .synergy-log-more,' + R + ' .synergy-log-summary .synergy-log-wa{display:none !important}',
      R + ' .synergy-log-summary>b{flex:1 !important;min-width:0 !important;font-size:.95rem !important;font-weight:900 !important;white-space:normal !important;line-height:1.6 !important}',
      R + ' .synergy-log-summary .acts{display:flex !important;margin:0 !important;flex:none !important}',
      R + ' .synergy-log-summary .acts button{min-height:36px !important;padding:4px 12px !important;font-size:.85rem !important;background:transparent !important;color:inherit !important;border:1px solid rgba(100,116,139,.4) !important;border-radius:10px !important}',
      R + ' .synergy-prep{order:3 !important;margin:0 0 8px !important;flex:none !important}',
      R + ' .synergy-prep-panel{max-height:34dvh !important;overflow-y:auto !important;scrollbar-gutter:stable !important;scrollbar-width:thin !important;padding-left:10px !important;box-sizing:border-box !important}',
      /* v374 root fix: fixed rows (board 26dvh + prep panel 16dvh
         + tools + wrapping company chips + drafts) summed past
         the 94dvh modal, so rows body hit 0 and modal-bottom
         (close) spilled/clipped, and the prep panel was too
         short to show its first controls. One height budget:
         board cap 20dvh (48 expanded), chips/tools single
         scrolling rows, and while prep is open the tools/chips/
         drafts rows yield and the board shrinks to 12dvh so the
         prep panel gets 34dvh with every control reachable by
         its own visible internal scroll; panel children never
         flex-shrink (toggle cannot collapse to a strip). */
      R + ' .modal-box{overflow:hidden !important}',
      R + ' .synergy-prep-panel>*{flex:none !important}',
      R + ' .synergy-prep-panel::-webkit-scrollbar{width:8px}',
      R + ' .synergy-prep-panel::-webkit-scrollbar-thumb{background:rgba(15,118,110,.55);border-radius:99px}',
      R + ' .synergy-prep-include{min-height:42px !important;height:auto !important;line-height:1.6 !important}',
      R + ' .synergy-log-tools370,' + R + ' .synergy-company-chips371{flex-wrap:nowrap !important;overflow-x:auto !important;overflow-y:hidden !important;scrollbar-width:thin !important}',
      R + ' .synergy-log-tools370 button,' + R + ' .synergy-company-chips371 button{flex:none !important;white-space:nowrap !important}',
      R + ' .modal-box.prep-open374 > .synergy-log-tools370,' +
      R + ' .modal-box.prep-open374 > .synergy-company-chips371,' +
      R + ' .modal-box.prep-open374 > .synergy-drafts-bar371{display:none !important}',
      R + ' .modal-box.prep-open374 > .synergy-prep{display:block !important}',
      '@media (max-height:640px){' +
      R + ' .synergy-prep-panel{max-height:28dvh !important}}',
      /* v366: old compact layer pinned this button to height:36px
         + nowrap/ellipsis, squeezing its Arabic label (letters
         overlapped live). This layer is the single source now:
         auto height, normal wrap, roomy line-height. */
      R + ' .synergy-prep-btn{height:auto !important;min-height:38px !important;padding:6px 10px !important;font-size:.88rem !important;line-height:1.6 !important;white-space:normal !important;overflow:visible !important;text-overflow:clip !important;background:transparent !important;color:inherit !important;border:1px solid rgba(100,116,139,.4) !important;border-radius:12px !important}',
      /* v364: body basis 0 so it takes only the leftover;
         summary/prep flex:none at their caps (v363 let flex
         shrink crush the summary to a 25px strip). */
      /* v368: RTL scrollbar sits on the left where the row-end
         buttons (نسخ/حذف) are flush, so it covered/clipped
         them live. Reserve the gutter and pad the left edge;
         rows keep full width minus the scrollbar. */
      R + ' .modal-body-content{order:4 !important;padding:0 2px 0 10px !important;overflow-y:auto !important;scrollbar-gutter:stable !important;flex:1 1 0 !important;min-height:0 !important;box-sizing:border-box !important}',
      R + ' .modal-bottom{order:5 !important;flex:none !important}',
      /* v421 root fix, owner «سجل صفحة بيضة» + «مبين طلب
         واحد من العجقة» + «مختفي من العجقة» + «وكترة
         الزرار»: on a phone the fixed rows above the list
         (top, switcher, prep, 4 tool chips, 17 company
         chips, drafts, search) summed ~428px of the 94dvh
         modal, leaving ~164px — one card — for the orders.
         One layout budget here: only the essentials stay
         visible (title/close/⋯, log/board switcher, prep,
         pending-only chip, search); secondary buttons fold
         behind the existing ⋯ المزيد (synergy-tools-open,
         same owner as period/export/clear) instead of
         stacking. An ACTIVE secondary filter stays visible
         (.on / company-filter) so no filter ever hides
         orders invisibly, and the clear-filters chip below
         shows whenever any filter is on. Nothing deleted:
         sort/today/old/company/drafts all return with ⋯. */
      R + ' .modal-box{padding:10px !important}',
      R + ' .modal-top{padding:2px 2px 0 !important}',
      R + ' .synergy-log-switch392{margin:6px 0 !important}',
      R + ' .synergy-log-switch392 button{min-height:38px !important}',
      R + ' .synergy-prep{margin:0 0 6px !important}',
      R + ' .synergy-prep-btn{min-height:38px !important;padding:6px 10px !important}',
      R + ' .synergy-log-tools370{margin:0 0 6px !important}',
      R + ' .synergy-log-tools370 button{min-height:38px !important;padding:4px 10px !important}',
      R + ' .modal-box:not(.synergy-tools-open) > .synergy-log-tools370 button:not(.synergy-pending416):not(.on):not(.synergy-clear421){display:none !important}',
      R + ' .modal-box:not(.synergy-tools-open):not(:has(.synergy-companyfilter371)) > .synergy-company-chips371{display:none !important}',
      R + ' .modal-box:not(.synergy-tools-open) > .synergy-drafts-bar371{display:none !important}',
      R + ' .synergy-clear421{border-color:rgba(245,158,11,.7) !important;color:#92400e !important}',
      'html body.dark-theme:not(.customer-mode) #orderHistoryModal .synergy-clear421{color:#fcd34d !important}',
      R + ' .history-search-bar{margin-bottom:6px !important}',
      R + ' .modal-bottom{padding:6px 2px 0 !important}',
      R + ' .modal-bottom button{min-height:40px !important}',
      /* tabs gone: pending + done live in one list */
      R + ' .history-tabs-switcher,' + R + ' .synergy-log-hint{display:none !important}',
      R + ' #orderHistorySearchInput{width:100% !important;min-height:40px !important;margin:0 !important;border-radius:12px !important;font-size:1rem !important;box-sizing:border-box !important}',
      R + ' .history-day-group{border:0 !important;background:transparent !important;margin:0 !important;overflow:visible !important}',
      R + ' .history-day-header{display:none !important}',
      R + ' .history-day-body{padding:0 !important}',
      R + ' .synergy-oc-sep392{font-size:.8rem !important;font-weight:900 !important;opacity:.65 !important;padding:14px 4px 2px !important}',
      /* the card. v391 root fix kept: this display rule
         (R = html body:not(.customer-mode)
         #orderHistoryModal) out-specifies every log-filter
         hide rule (.synergy-hidden370 today/old,
         .synergy-hidden371 company, .synergy-card-hidden57
         pagination), so the one display source excludes
         filtered-out cards outright — they never take the
         card display, no specificity war. */
      R + ' .history-card:not(.synergy-hidden370):not(.synergy-hidden371):not(.synergy-card-hidden57):not(.syn-search416-hide){display:block !important;background:var(--syn-log-card) !important;color:var(--syn-log-text) !important;border:0 !important;border-right:6px solid #e8a13a !important;border-radius:18px !important;box-shadow:0 2px 8px rgba(0,0,0,.06) !important;padding:14px !important;margin:0 0 12px !important;box-sizing:border-box !important}',
      R + ' .history-card.synergy-oc-isdone392:not(.synergy-hidden370):not(.synergy-hidden371):not(.synergy-card-hidden57){border-right-color:#2f9e57 !important}',
      R + ' .synergy-oc392{display:block !important;width:100% !important;background:transparent !important;border:0 !important;color:inherit !important;font:inherit !important;text-align:right !important;cursor:pointer !important;box-sizing:border-box !important}',
      R + ' .synergy-oc-top392{display:flex !important;justify-content:space-between !important;align-items:flex-start !important;gap:10px !important}',
      R + ' .synergy-oc-main392{flex:1 !important;min-width:0 !important;display:block !important}',
      R + ' .synergy-oc-name392{display:block !important;font-size:1.06rem !important;font-weight:900 !important;overflow-wrap:anywhere !important}',
      R + ' .synergy-oc-meta392{display:block !important;font-size:.82rem !important;opacity:.75 !important;margin-top:4px !important;line-height:1.7 !important}',
      R + ' .synergy-oc-pill392{display:inline-block !important;border-radius:999px !important;padding:1px 9px !important;font-size:.75rem !important;font-weight:900 !important;background:#fff3d6 !important;color:#8a5a00 !important}',
      R + ' .synergy-oc-pill392.done{background:#e2f4e7 !important;color:#146c37 !important}',
      R + ' .synergy-oc-amt392{flex:none !important;font-size:1.65rem !important;font-weight:900 !important;line-height:1.15 !important;white-space:nowrap !important;font-variant-numeric:tabular-nums !important;direction:ltr !important;unicode-bidi:embed !important}',
      R + ' .synergy-oc-foot392{display:flex !important;justify-content:space-between !important;align-items:center !important;gap:10px !important;margin-top:12px !important;flex-wrap:wrap !important}',
      R + ' .synergy-oc-items392{font-size:.9rem !important;opacity:.85 !important}',
      R + ' .synergy-oc-acts392{display:flex !important;align-items:center !important;gap:8px !important;flex:none !important;margin-inline-start:auto !important}',
      R + ' .synergy-oc-done392{min-height:48px !important;min-width:96px !important;padding:10px 22px !important;border:0 !important;border-radius:12px !important;background:#14532d !important;color:#fff !important;font:inherit !important;font-size:.95rem !important;font-weight:900 !important;cursor:pointer !important}',
      R + ' .synergy-oc-acts392 .synergy-wa-customer{display:inline-flex !important;min-height:48px !important;min-width:96px !important;justify-content:center !important;font-size:.95rem !important;padding:10px 16px !important;border-radius:12px !important;background:#e2f4e7 !important;color:#146c37 !important;font-weight:900 !important;align-items:center !important;text-decoration:none !important;cursor:pointer !important}',
      R + ' .synergy-oc-acts392 .synergy-wa-customer.synergy-oc-nophone393{display:none !important}',
      R + ' .synergy-oc-done392.synergy-oc-done-off394{opacity:.45 !important;cursor:default !important}',
      /* original card body = expanded details only */
      R + ' .history-card:not(.synergy-expanded)>:not(.synergy-oc392){display:none !important}',
      R + ' .history-card.synergy-expanded .history-card-top,' + R + ' .history-card.synergy-expanded .history-totals-banner{display:none !important}',
      R + ' .synergy-done-big{display:none !important}',
      R + ' .history-actions-row{display:flex !important;flex-wrap:wrap !important;gap:8px !important;margin-top:8px !important}',
    ].join('\n');
    (document.head || document.documentElement).appendChild(st);

    var merging = false;
    function esc(s) {
      return String(s == null ? '' : s)
        .replace(/[&<>"']/g, function (c) {
          return { '&': '&amp;', '<': '&lt;', '>': '&gt;',
            '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    /* v396 root fix: folded card live on v394/v395 still had
       no «تم ✓» (only dim WhatsApp) although rowify renders
       it — the __synergyOc392 flag was trusted forever, so a
       card whose row was built by an older layer / cloned /
       stripped after first rowify never got its actions back.
       The row itself is now the single source: every tidy
       pass re-ensures both big actions on the folded card. */
    function ensureActs396(card, row) {
      var acts = row.querySelector('.synergy-oc-acts392');
      if (!acts) {
        var foot = row.querySelector('.synergy-oc-foot392');
        if (!foot) {
          foot = document.createElement('span');
          foot.className = 'synergy-oc-foot392';
          row.appendChild(foot);
        }
        acts = document.createElement('span');
        acts.className = 'synergy-oc-acts392';
        foot.appendChild(acts);
      }
      if (!acts.querySelector('.synergy-wa-customer')) {
        var wa = document.createElement('a');
        wa.className =
          'synergy-wa-customer synergy-oc-wa393 ' +
          'synergy-oc-nophone393';
        wa.target = '_blank';
        wa.rel = 'noopener noreferrer';
        wa.setAttribute('aria-disabled', 'true');
        wa.textContent = '✅ تأكيد للزبون';
        wa.style.display = 'none';
        wa.addEventListener('click', function (ev) {
          ev.stopPropagation();
          if (!wa.getAttribute('href')) ev.preventDefault();
        });
        acts.insertBefore(wa, acts.firstChild);
      }
      var doneBtn = acts.querySelector('.synergy-oc-done392');
      if (!doneBtn) {
        doneBtn = document.createElement('button');
        doneBtn.type = 'button';
        doneBtn.className = 'synergy-oc-done392';
        doneBtn.textContent = 'تم ✓';
        doneBtn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          var mb = card.querySelector('.move-to-completed');
          if (mb) mb.click();
        });
        acts.appendChild(doneBtn);
      }
      var hasMove = !!card.querySelector('.move-to-completed');
      doneBtn.disabled = !hasMove;
      doneBtn.classList.toggle(
        'synergy-oc-done-off394', !hasMove);
    }
    function rowify(card) {
      if (!card) return;
      var existingRow = card.querySelector('.synergy-oc392');
      if (existingRow) {
        card.__synergyOc392 = true;
        ensureActs396(card, existingRow);
        return;
      }
      card.__synergyOc392 = true;
      var titleEl = card.querySelector('.history-order-title');
      var name = titleEl
        ? titleEl.textContent.replace(/🏷️/g, '')
            .replace(/مفتوح حالياً/g, '').trim()
        : 'زبون';
      if (!name) name = 'زبون';
      var banner = card.querySelector('.history-totals-banner');
      var amtEl = banner ? banner.querySelector('strong') : null;
      /* amount is the last strong in the banner */
      var strongs = banner ? banner.querySelectorAll('strong') : [];
      if (strongs.length) amtEl = strongs[strongs.length - 1];
      var species = strongs.length > 1
        ? strongs[0].textContent.trim() : '';
      var dateEl = card.querySelector('.history-order-date');
      var when = dateEl
        ? dateEl.textContent.replace(/📅/g, '')
            .split('•')[0].replace(/\s+/g, ' ').trim()
        : '';
      var moveBtn = card.querySelector('.move-to-completed');
      var done = !moveBtn;
      if (done) card.classList.add('synergy-oc-isdone392');
      var row = document.createElement('div');
      row.className = 'synergy-oc392';
      row.setAttribute('role', 'button');
      row.innerHTML =
        '<span class="synergy-oc-top392">' +
          '<span class="synergy-oc-main392">' +
            '<span class="synergy-oc-name392">' +
              esc(name) + '</span>' +
            '<span class="synergy-oc-meta392">' +
              esc(when) + (when ? ' · ' : '') +
              '<span class="synergy-oc-pill392' +
                (done ? ' done' : '') + '">' +
                (done ? 'تم' : 'قيد الانتظار') +
              '</span></span>' +
          '</span>' +
          '<span class="synergy-oc-amt392">' +
            esc(amtEl ? amtEl.textContent.trim() : '') +
          '</span>' +
        '</span>' +
        '<span class="synergy-oc-foot392">' +
          '<span class="synergy-oc-items392">' +
            esc(species ? species + ' مواد' : '') +
          '</span>' +
          '<span class="synergy-oc-acts392">' +
            '<a class="synergy-wa-customer synergy-oc-wa393"' +
            ' target="_blank" rel="noopener noreferrer">' +
            '✅ تأكيد للزبون</a>' +
            '<button type="button" class="synergy-oc-done392' +
            (done ? ' synergy-oc-done-off394" disabled' : '"') +
            '>تم ✓</button>' +
          '</span>' +
        '</span>';
      row.addEventListener('click', function () {
        card.classList.toggle('synergy-expanded');
      });
      var waBtn = row.querySelector('.synergy-oc-wa393');
      if (waBtn) {
        var pm = (card.textContent || '').match(
          /(?:00963|\+963|963|0)(9\d{8})\b/);
        if (pm) {
          var ctext0 = 'أهلًا ' + name + ' 👋\n' +
            'وصلتنا طلبيتك' +
            (species ? ' (' + species + ' مواد)' : '') +
            (amtEl ? ' بمجموع ' +
              amtEl.textContent.trim() : '') +
            '، ومنجهّزها إلك.\nسينرجي للتوزيع';
          waBtn.setAttribute('href',
            'https://wa.me/963' + pm[1] + '?text=' +
            encodeURIComponent(ctext0));
        } else {
          waBtn.classList.add('synergy-oc-nophone393');
          waBtn.setAttribute('aria-disabled', 'true');
          waBtn.style.display = 'none';
        }
        waBtn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          if (!waBtn.getAttribute('href')) ev.preventDefault();
        });
      }
      var doneBtn = row.querySelector('.synergy-oc-done392');
      if (doneBtn) {
        doneBtn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          var mb = card.querySelector('.move-to-completed');
          if (mb) mb.click();
        });
      }
      card.insertBefore(row, card.firstChild);
      ensureActs396(card, row);
    }
    function mergeDone(list) {
      /* Base renders one tab at a time; capture the done tab
         once per signature and append it under pending, so
         both live in one list with no tab switcher. Inline
         onclick actions keep working in the appended HTML. */
      if (merging) return;
      var search = document.getElementById('orderHistorySearchInput');
      var sig = list.querySelectorAll('.history-card').length +
        '|' + (search ? search.value : '') + '|' +
        (typeof orderHistoryPeriodFilter !== 'undefined'
          ? orderHistoryPeriodFilter : '');
      var existing = list.querySelector(':scope > .synergy-oc-done-wrap392');
      if (existing && existing.__sig392 === sig) return;
      if (typeof renderOrderHistoryList !== 'function' ||
          typeof activeOrderHistoryTab === 'undefined') return;
      merging = true;
      try {
        var prevTab = activeOrderHistoryTab;
        activeOrderHistoryTab = 'completed';
        renderOrderHistoryList();
        var doneHtml = list.innerHTML;
        var doneCount =
          list.querySelectorAll('.history-card').length;
        activeOrderHistoryTab = 'active';
        renderOrderHistoryList();
        if (prevTab !== 'active' &&
            typeof switchOrderHistoryTab === 'function') {
          /* keep bulk bar etc. in pending state */
        }
        if (doneCount) {
          var wrap = document.createElement('div');
          wrap.className = 'synergy-oc-done-wrap392';
          wrap.__sig392 = sig;
          wrap.innerHTML =
            '<div class="synergy-oc-sep392">✅ تم الطلب (' +
            doneCount + ')</div>' + doneHtml;
          list.appendChild(wrap);
        } else {
          var empty = document.createElement('div');
          empty.className = 'synergy-oc-done-wrap392';
          empty.__sig392 = sig;
          list.appendChild(empty);
        }
      } catch (_) {
      } finally { merging = false; }
    }
    /* v421: one visible clear-filters chip whenever any log
       filter is on (search, persisted period, company,
       pending/today/old/sort chips) so a stuck filter can
       never hide orders invisibly behind the folded rows. */
    function ensureClear421(modal) {
      var tools = modal.querySelector('.synergy-log-tools370');
      if (!tools) return;
      var btn = tools.querySelector('.synergy-clear421');
      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'synergy-clear421';
        btn.textContent = '✕ امسح الفلاتر';
        btn.addEventListener('click', function () {
          if (btn.__busy421) return;
          btn.__busy421 = true;
          try {
            tools.querySelectorAll('button.on').forEach(
              function (b) { b.click(); });
            var allChip = modal.querySelector(
              '.synergy-company-chips371 ' +
              'button[data-company=""]');
            if (allChip &&
                !allChip.classList.contains('on')) {
              allChip.click();
            }
            if (typeof setOrderHistoryPeriodFilter ===
                'function' &&
                typeof orderHistoryPeriodFilter !==
                  'undefined' &&
                orderHistoryPeriodFilter !== 'all') {
              setOrderHistoryPeriodFilter('all');
            }
            var search = document.getElementById(
              'orderHistorySearchInput');
            if (search && search.value) {
              search.value = '';
              search.dispatchEvent(new Event('input',
                { bubbles: true }));
            }
          } catch (_) {}
          btn.__busy421 = false;
          queue();
        });
        tools.appendChild(btn);
      }
      var search = document.getElementById(
        'orderHistorySearchInput');
      var companyOn = modal.querySelector(
        '.synergy-company-chips371 button.on' +
        ':not([data-company=""])');
      var active = !!(
        (search && search.value.trim()) ||
        companyOn ||
        tools.querySelector('button.on') ||
        (typeof orderHistoryPeriodFilter !== 'undefined' &&
          orderHistoryPeriodFilter !== 'all'));
      var want = active ? '' : 'none';
      if (btn.style.display !== want) btn.style.display = want;
    }
    function tidy() {
      try {
        if (merging) return;
        if (typeof isCustomerMode === 'undefined' ||
            isCustomerMode !== false) return;
        var modal = document.getElementById('orderHistoryModal');
        if (!modal) return;
        var modalBox = modal.querySelector('.modal-box');
        if (!modal.classList.contains('active')) {
          if (modalBox) modalBox.classList.remove('board392');
          return;
        }
        if (window.__synergyModalBusy &&
            window.__synergyModalBusy()) return;
        /* v392 one switcher, two separate screens */
        if (modalBox &&
            !modalBox.querySelector('.synergy-log-switch392')) {
          var sw = document.createElement('div');
          sw.className = 'synergy-log-switch392';
          sw.innerHTML =
            '<button type="button" class="on" ' +
            'data-pane="log">🧾 سجل الطلبات</button>' +
            '<button type="button" ' +
            'data-pane="board">📊 لوحة اليوم</button>';
          sw.addEventListener('click', function (ev) {
            var btn = ev.target.closest('button[data-pane]');
            if (!btn) return;
            var board = btn.getAttribute('data-pane') ===
              'board';
            modalBox.classList.toggle('board392', board);
            sw.querySelectorAll('button').forEach(
              function (b) {
                b.classList.toggle('on', b === btn);
              });
            var tt = modal.querySelector(
              '#orderHistoryModalMainTitle');
            if (tt) {
              tt.textContent = board
                ? 'لوحة اليوم' : 'سجل الطلبات';
            }
          });
          var top = modalBox.querySelector('.modal-top');
          if (top && top.nextSibling) {
            modalBox.insertBefore(sw, top.nextSibling);
          } else { modalBox.appendChild(sw); }
        }
        var t = modal.querySelector('#orderHistoryModalMainTitle');
        var wantTitle = modalBox &&
          modalBox.classList.contains('board392')
          ? 'لوحة اليوم' : 'سجل الطلبات';
        if (t && t.textContent !== wantTitle) {
          t.textContent = wantTitle;
        }
        ensureClear421(modal);
        /* header one-liner from the summary's own numbers */
        var box = modal.querySelector('.synergy-log-summary');
        if (box) {
          var b = box.querySelector(':scope > b');
          var nums = box.querySelectorAll('.nums .num b');
          if (b && nums.length >= 3) {
            var m = b.textContent.match(/(\d+)\s*طلبات/);
            var line = 'اليوم ' + (m ? m[1] : '0') +
              ' طلبات · ' + nums[0].textContent.trim() +
              ' · ما انبعت ' +
              nums[2].textContent.replace(/[⚠️✅]/g, '').trim();
            if (b.textContent !== line) b.textContent = line;
          }
          var cp = box.querySelector('.synergy-log-copy');
          if (cp && cp.textContent !== '📋 نسخ') {
            cp.textContent = '📋 نسخ';
          }
        }
        var list = document.getElementById(
          'orderHistoryListContainer');
        if (!list) return;
        /* collapsed day groups render no cards: expand them
           so no order hides behind a hidden header */
        var collapsed = list.querySelectorAll(
          '.history-day-group.is-collapsed .history-day-header');
        if (collapsed.length && !list.__ocExpanding392) {
          list.__ocExpanding392 = true;
          collapsed.forEach(function (h) { h.click(); });
          window.setTimeout(function () {
            list.__ocExpanding392 = false; tidy();
          }, 60);
          return;
        }
        mergeDone(list);
        list.querySelectorAll('.history-card').forEach(rowify);
      } catch (_) {}
    }
    var queued = false;
    function queue() {
      if (queued) return; queued = true;
      window.setTimeout(function () { queued = false; tidy(); }, 120);
    }
    try {
      new MutationObserver(queue).observe(document.documentElement,
        { childList: true, subtree: true });
    } catch (_) {}
    /* v421: chip toggles flip classes only (no childList),
       so refresh the clear-filters chip on tap/typing too */
    try {
      document.addEventListener('click', queue, true);
      document.addEventListener('input', queue, true);
    } catch (_) {}
    tidy();
  } catch (_) { /* never break the storefront */ }
})();
/* === order-log amount cards v392 end === */

/* === v354 close-glyph fix, completed v355: template buttons
   use ✕ (U+2715), which the embedded Cairo subset / some
   system fonts render as an empty tofu box (seen live
   2026-12-24 in the order-log header). × (U+00D7) renders
   everywhere. v354 only normalised static close buttons at
   startup, so ✕ survived in «✕ تصفير» on product cards
   (rendered later, customer-visible), «✕ إنهاء»,
   «✕ إزالة الشارة» and the fullscreen icon (set dynamically).
   Now every button + that icon is normalised, including
   nodes added later; the observer only touches added nodes
   whose text actually contains ✕. Text only.
   v357: the fullscreen icon's idle glyph ⛶ (U+26F6) is the
   same tofu box in this font stack (seen live 2026-12-25
   beside «ملء الشاشة»); the label alone is clear, so the
   glyph is dropped and only × shows while fullscreen. === */
(function () {
  try {
    function fixOne(el) {
      if (!el) return;
      var t = el.textContent || '';
      if (t.indexOf('✕') !== -1 || t.indexOf('⛶') !== -1) {
        el.textContent = t.replace(/✕/g, '×').replace(/⛶/g, '');
      }
    }
    function fixWithin(root) {
      if (!root || root.nodeType !== 1) return;
      if (root.tagName === 'BUTTON' ||
          root.id === 'fullscreenModeIcon') fixOne(root);
      root.querySelectorAll('button,#fullscreenModeIcon')
        .forEach(fixOne);
    }
    function fixCloseGlyphs() { fixWithin(document.body); }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fixCloseGlyphs);
    } else { fixCloseGlyphs(); }
    new MutationObserver(function (muts) {
      muts.forEach(function (m) {
        m.addedNodes.forEach(function (n) {
          if (n.nodeType === 3) {
            if (/[✕⛶]/.test(n.nodeValue || '')) {
              var p = n.parentElement;
              if (p && (p.tagName === 'BUTTON' ||
                  p.id === 'fullscreenModeIcon')) fixOne(p);
            }
          } else if (n.nodeType === 1 &&
              /[✕⛶]/.test(n.textContent || '')) {
            fixWithin(n);
          }
        });
      });
    }).observe(document.documentElement,
      { childList: true, subtree: true });
  } catch (_) {}
})();

/* === v358 owner «ساوي المناسب» batch (previews 1,2,3,5,12,
   13,14; #16 WhatsApp grouping is in doSendTidyText above):
   1) share controls rep-only — a customer sharing sends the
      stopped plain link, receiver sees a blank page. Header,
      end-of-catalog and footer share buttons hidden in
      customer mode (critical CSS in catalog-loader.js too);
      rep keeps generating the one-session link.
   2) order-log search by customer name already exists in the
      template (#orderHistorySearchInput, filters pending and
      done via renderOrderHistoryList + v345 merge); only its
      placeholder is set to «دوّر باسم الزبون…». Rep log only.
   3) per-company subtotal in the drawer company header,
      rep only; customer never gets an amount.
   5) small «🗑 حذف» per cart line; class btn-reset-item-qty
      so the existing undo snapshot/bar (v197) covers it.
   12) boxes+pieces total line above the drawer send button,
      no amount for anyone.
   13) card image tap opens the existing showcase/lightbox;
      small «🔍 كبس للتكبير» badge, camera button untouched.
   14) below-minimum warning inside the drawer line before
      sending; the send-time confirm stays as final guard.
   No name/price/hidden/gate change; cart value still hidden
   from customers everywhere and kept for rep. === */
(function synergyV358() {
  try {
    if (window.__synergyV358) return;
    window.__synergyV358 = true;
    var style = document.createElement('style');
    style.id = 'synergyV358Style';
    style.textContent =
      'html body.customer-mode .synergy-cart-company-subtotal' +
      '{display:none !important}' +
      '#quickCartItemsList .synergy-cart-company-subtotal{' +
      'font-size:.8rem;font-weight:900;color:var(--success,#059669);' +
      'white-space:nowrap;direction:ltr;unicode-bidi:embed}' +
      '#quickCartDrawer .synergy-cart-line-delete{' +
      'min-height:34px;padding:4px 12px;border-radius:99px;' +
      'font-size:.78rem;font-weight:900;cursor:pointer}' +
      '#quickCartDrawer .synergy-below-min{margin-top:6px;' +
      'background:rgba(245,158,11,.14);border:1px solid ' +
      'rgba(245,158,11,.55);color:var(--warning,#b45309);' +
      'border-radius:10px;padding:6px 9px;font-size:.78rem;' +
      'font-weight:800;line-height:1.5}' +
      '#quickCartDrawer .synergy-cart-boxes-total{' +
      'text-align:center;font-size:.92rem;font-weight:900;' +
      'color:var(--text-secondary,#475569);padding:2px 4px}' +
      '.card-hero-image-stage:has(img.product-hero-img)::after{' +
      'content:"🔍 كبس للتكبير";position:absolute;bottom:6px;' +
      'inset-inline-start:6px;z-index:5;pointer-events:none;' +
      'background:rgba(15,23,42,.72);color:#fff;font-size:.68rem;' +
      'font-weight:800;padding:2px 9px;border-radius:99px}' +
      'img.product-hero-img{cursor:zoom-in}';
    (document.head || document.documentElement).appendChild(style);

    function isRep() {
      try {
        return typeof isCustomerMode !== 'undefined' &&
          isCustomerMode === false;
      } catch (_) { return false; }
    }
    function products() {
      try {
        return (typeof currentProducts !== 'undefined' &&
          Array.isArray(currentProducts)) ? currentProducts : [];
      } catch (_) { return []; }
    }
    function plural(n, one, two, many) {
      return n === 1 ? one : n === 2 ? two : n + ' ' + many;
    }

    /* 1+2) share sub-text follows mode; log search label. */
    function syncChrome() {
      try {
        var sub = document.querySelector(
          '#synergyCatalogEnd .synergy-end-sub');
        if (sub) {
          var want = isRep()
            ? 'ما لقيت اللي بدك ياه؟ تصفّح الشركات، ' +
              'أو شارك الموقع مع زبون تاني.'
            : 'ما لقيت اللي بدك ياه؟ تصفّح الشركات.';
          if (sub.textContent !== want) sub.textContent = want;
        }
        var search = document.getElementById(
          'orderHistorySearchInput');
        if (search &&
            search.placeholder !== 'دوّر باسم الزبون…') {
          search.placeholder = 'دوّر باسم الزبون…';
          search.setAttribute('aria-label', 'بحث بسجل الطلبات');
        }
      } catch (_) {}
    }
    var chromeQueued = false;
    function queueChrome() {
      if (chromeQueued) return;
      chromeQueued = true;
      window.setTimeout(function () {
        chromeQueued = false; syncChrome();
      }, 250);
    }
    try {
      new MutationObserver(queueChrome).observe(
        document.documentElement,
        { childList: true, subtree: true,
          attributes: true, attributeFilter: ['class'] });
    } catch (_) {}
    syncChrome();

    /* 13) card image tap -> existing showcase/lightbox. The
       camera button is a sibling, never the img, so rep
       upload stays independent; reorder mode is untouched. */
    document.addEventListener('click', function (e) {
      try {
        var img = e.target && e.target.closest
          ? e.target.closest('img.product-hero-img') : null;
        if (!img || !img.id ||
            img.id.indexOf('hero-img-') !== 0) return;
        var card = img.closest('.product-card');
        if (card && card.querySelector(
            '.reorder-place-here-btn,.reorder-bar')) return;
        if (typeof openProductShowcase !== 'function') return;
        e.preventDefault();
        openProductShowcase(img.id.slice('hero-img-'.length));
      } catch (_) {}
    });

    /* 3+5+12+14) drawer post-process after v351 grouping. */
    function rowProduct(row, byId) {
      var id = '';
      var img = row.querySelector('img[id^="drawer-img-"]');
      if (img) id = img.id.slice('drawer-img-'.length);
      if (!id) {
        var btn = row.querySelector('[onclick*="modifyQty"]');
        var m = btn && String(btn.getAttribute('onclick') || '')
          .match(/modifyQty\('([^']+)'/);
        if (m) id = m[1];
      }
      return byId[String(id)] || null;
    }
    function enhanceDrawer() {
      var drawer = document.getElementById('quickCartDrawer');
      var list = document.getElementById('quickCartItemsList');
      if (!drawer || !list) return;
      var byId = {};
      products().forEach(function (p) { byId[String(p.id)] = p; });
      var rows = Array.prototype.slice.call(
        list.querySelectorAll(':scope > .drawer-item-row'));
      var totalBoxes = 0, totalRem = 0, brandTotals = {};
      rows.forEach(function (row) {
        var p = rowProduct(row, byId);
        if (!p) return;
        var totals = (typeof getProductOrderTotals === 'function')
          ? getProductOrderTotals(p)
          : { lineUSD: 0, boxes: 0, remPieces: p.orderedQty || 0 };
        totalBoxes += totals.boxes || 0;
        totalRem += totals.remPieces || 0;
        var brand = String(p.brand || p.category || '').trim() ||
          'أخرى';
        brandTotals[brand] =
          (brandTotals[brand] || 0) + (totals.lineUSD || 0);

        /* 5) delete whole line; undo snapshot via the
           btn-reset-item-qty capture listener (v197). */
        var controls = row.querySelector('.drawer-item-controls');
        if (controls &&
            !controls.querySelector('.synergy-cart-line-delete')) {
          var del = document.createElement('button');
          del.type = 'button';
          del.className =
            'btn-reset-item-qty synergy-cart-line-delete';
          del.textContent = '🗑 حذف';
          del.setAttribute('aria-label', 'حذف المادة من السلة');
          del.addEventListener('click', function () {
            try {
              p.orderedQty = 0;
              p.flavorQuantities = {};
              if (typeof saveOrders === 'function') saveOrders();
              if (typeof renderCatalog === 'function') {
                renderCatalog();
              }
              if (typeof updateHubTotals === 'function') {
                updateHubTotals();
              }
              if (typeof renderQuickCartDrawer === 'function') {
                renderQuickCartDrawer();
              }
            } catch (_) {}
          });
          controls.appendChild(del);
        }

        /* 14) below-minimum warning inside the line. */
        var min = Number(p.minSaleQty) || 1;
        var qty = Number(p.orderedQty) || 0;
        var details = row.querySelector('.drawer-item-details');
        if (details && min > 1 && qty > 0 && qty < min &&
            !details.querySelector('.synergy-below-min')) {
          var warn = document.createElement('div');
          warn.className = 'synergy-below-min';
          warn.textContent = '⚠️ تحت الحد الأدنى: طلبت ' + qty +
            ' والحد الأدنى ' + (p.minSaleNote || min) +
            ' — زيدها أو احذفها';
          details.appendChild(warn);
        }
      });

      /* 3) company subtotal, rep only. */
      if (isRep() &&
          typeof formatUSD === 'function') {
        list.querySelectorAll(':scope > .synergy-cart-company')
          .forEach(function (head) {
            if (head.querySelector(
                '.synergy-cart-company-subtotal')) return;
            var nameEl = head.querySelector('span');
            var brand = nameEl ? nameEl.textContent.trim() : '';
            if (!(brand in brandTotals)) return;
            var sub = document.createElement('span');
            sub.className = 'synergy-cart-company-subtotal';
            sub.textContent = formatUSD(brandTotals[brand]);
            var count = head.querySelector(
              '.synergy-cart-company-count');
            if (count && count.nextSibling) {
              head.insertBefore(sub, count.nextSibling);
            } else { head.appendChild(sub); }
          });
      }

      /* 12) boxes + pieces total above the send button. */
      var footer = drawer.querySelector('.bottom-sheet-footer');
      if (!footer) return;
      var line = footer.querySelector('.synergy-cart-boxes-total');
      if (!rows.length) { if (line) line.remove(); return; }
      if (!line) {
        line = document.createElement('div');
        line.className = 'synergy-cart-boxes-total';
        var primary = footer.querySelector('.synergy-cart-primary');
        var anchor = primary;
        while (anchor && anchor.parentElement !== footer) {
          anchor = anchor.parentElement;
        }
        if (anchor) footer.insertBefore(line, anchor);
        else footer.appendChild(line);
      }
      var text = '📦 المجموع: ' + (totalBoxes > 0
        ? plural(totalBoxes, 'علبة واحدة', 'علبتين', 'علب') +
          (totalRem > 0
            ? ' + ' + plural(totalRem, 'قطعة واحدة',
                'قطعتين', 'قطع')
            : '')
        : plural(totalRem, 'قطعة واحدة', 'قطعتين', 'قطع'));
      if (line.textContent !== text) line.textContent = text;
    }
    var tries = 0;
    var boot = function () {
      var orig = window.renderQuickCartDrawer;
      if (typeof orig !== 'function') {
        if (++tries < 40) setTimeout(boot, 500);
        return;
      }
      if (orig.__synergyV358) return;
      var wrapped = function () {
        var out = orig.apply(this, arguments);
        try { enhanceDrawer(); } catch (_) {}
        return out;
      };
      wrapped.__synergyV358 = true;
      window.renderQuickCartDrawer = wrapped;
      try { enhanceDrawer(); } catch (_) {}
    };
    boot();
  } catch (_) { /* never break the storefront */ }
})();
/* === v358 batch end === */

/* === v359 owner «كمل مناسب» batch 2 (previews 4,6,11,15,
   19,23,24,28,29,30; #15 note line + save field and #6
   after-send mark are wired in the send path above):
   4) «الشركة التالية» at the end of a company-filtered list.
   6) after-send bar on return: clear for a new order or keep,
      never auto-clear, no amount.
   11) cart bar «5 مواد · من 3 شركات», no amount for customer.
   15) optional note in «شو اسمك؟» -> WhatsApp text + saved
      order notes; empty sends exactly as before.
   19) customer WhatsApp tap in the rep log (no auto-send).
   23) pending-today value + 30) new-customers-today lines in
      the rep daily dashboard, hidden at zero.
   24) per-piece-in-box line: REMOVED v370 by owner
      («انا عامل سعر للقطعة» ثم «الغي») — do not re-add.
   28) second-order-today badge + 29) last-order-gap badge in
      the rep log, deduped and test orders excluded.
   No name/price/hidden/gate change; cart value still hidden
   from customers everywhere and kept for rep. === */
(function synergyV359() {
  try {
    if (window.__synergyV359) return;
    window.__synergyV359 = true;
    var style = document.createElement('style');
    style.id = 'synergyV359Style';
    style.textContent =
      'html body.customer-mode .synergy-wa-customer,' +
      'html body.customer-mode .synergy-log-badge359,' +
      'html body.customer-mode .synergy-dash359{display:none !important}' +
      '#synergyCatalogEnd .synergy-next-company{flex:1 1 100%;' +
      'min-height:52px;border:0 !important;border-radius:14px !important;' +
      'background:#059669 !important;color:#fff !important;' +
      'font-size:1rem !important}' +
      '#synergyAfterSend359{position:fixed;inset-inline:10px;' +
      'bottom:calc(env(safe-area-inset-bottom,0px) + 104px);' +
      'z-index:1250;background:#052e22;color:#fff;border-radius:16px;' +
      'padding:14px;box-shadow:0 10px 30px rgba(0,0,0,.3);direction:rtl}' +
      '#synergyAfterSend359 b{display:block;font-size:1rem;margin-bottom:4px}' +
      '#synergyAfterSend359 p{margin:0 0 12px;font-size:.88rem;' +
      'color:#bbf7d0;line-height:1.5}' +
      '#synergyAfterSend359 .row{display:flex;gap:8px}' +
      '#synergyAfterSend359 button{flex:1;min-height:48px;' +
      'border-radius:12px;font:inherit;font-weight:900;cursor:pointer}' +
      '#synergyAfterSend359 .clear{border:0;background:#16a34a;color:#fff}' +
      '#synergyAfterSend359 .keep{border:1.5px solid #34d399;' +
      'background:transparent;color:#fff}' +
      '#synergyCustomerNoteInput359{width:100%;min-height:44px;' +
      'box-sizing:border-box;border-radius:12px;margin-top:8px;' +
      'border:1.5px solid #86efac;background:var(--bg-body,#f8fafc);' +
      'color:var(--text-primary,#0f172a);font:inherit;font-size:16px;' +
      'font-weight:700;padding:8px 12px}' +
      '#orderHistoryModal .synergy-log-badge359{display:inline-block;' +
      'margin-top:4px;background:rgba(245,158,11,.16);color:#92400e;' +
      'border:1px solid rgba(245,158,11,.45);border-radius:999px;' +
      'padding:2px 9px;font-size:.72rem;font-weight:900;line-height:1.4;' +
      'white-space:normal}' +
      'body.dark-theme #orderHistoryModal .synergy-log-badge359{color:#fcd34d}' +
      'body.dark-theme #orderHistoryModal .synergy-wa-customer{color:#4ade80}' +
      '#orderHistoryModal .synergy-log-summary{flex-wrap:wrap !important}' +
      '#orderHistoryModal .synergy-dash359{flex:1 1 100%;order:3;' +
      'display:flex;flex-direction:column;gap:6px;margin-top:6px}' +
      '#orderHistoryModal .synergy-dash359 .line{border-radius:12px;' +
      'padding:8px 11px;font-size:.86rem;font-weight:900;line-height:1.5}' +
      '#orderHistoryModal .synergy-dash359 .pending{' +
      'background:rgba(245,158,11,.16);color:#92400e;' +
      'border:1px solid rgba(245,158,11,.5)}' +
      '#orderHistoryModal .synergy-dash359 .newcust{' +
      'background:rgba(5,150,105,.13);color:#065f46;' +
      'border:1px solid rgba(5,150,105,.4)}' +
      '#orderHistoryModal .synergy-dash359 .absent{' +
      'background:rgba(79,70,229,.13);color:#3730a3;' +
      'border:1px solid rgba(79,70,229,.45)}' +
      'body.dark-theme #orderHistoryModal .synergy-dash359 .pending{color:#fcd34d}' +
      'body.dark-theme #orderHistoryModal .synergy-dash359 .newcust{color:#6ee7b7}' +
      'body.dark-theme #orderHistoryModal .synergy-dash359 .absent{color:#a5b4fc}';
    (document.head || document.documentElement).appendChild(style);

    function isRep() {
      try {
        return typeof isCustomerMode !== 'undefined' &&
          isCustomerMode === false &&
          !(document.body &&
            document.body.classList.contains('customer-mode'));
      } catch (_) { return false; }
    }
    function products() {
      try {
        return (typeof currentProducts !== 'undefined' &&
          Array.isArray(currentProducts)) ? currentProducts : [];
      } catch (_) { return []; }
    }
    function cartItems() {
      return products().filter(function (p) {
        return p && Number(p.orderedQty) > 0 && !p.isHidden;
      });
    }
    function plural(n, one, two, many) {
      return n === 1 ? one : n === 2 ? two : n + ' ' + many;
    }
    function brandOf(p) {
      return String((p && (p.brand || p.category)) || '').trim() ||
        'أخرى';
    }

    /* ---------- orders: one cleaned view for 19/23/28/29/30 */
    function orderTs(o) {
      var t = Number(o && o.timestamp);
      if (t > 0) return t;
      var m = String((o && o.id) || '').match(/^ord_(\d{13})/);
      if (m) return Number(m[1]);
      var p = Date.parse((o && o.createdAt) || '');
      return p > 0 ? p : 0;
    }
    function normName(name) {
      return String(name || '')
        .replace(/[^\p{L}\p{N}#\s]/gu, ' ')
        .replace(/\s+/g, ' ').trim().toLowerCase();
    }
    function isTest(o) {
      return /^طلب\s+#32[13](\s|$)/.test(normName(o && o.name));
    }
    var dayFmt = null;
    function damascusDay(ts) {
      try {
        if (!dayFmt) dayFmt = new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Damascus', year: 'numeric',
          month: '2-digit', day: '2-digit'
        });
        return dayFmt.format(new Date(ts));
      } catch (_) { return new Date(ts).toDateString(); }
    }
    function rawOrders() {
      try {
        return (typeof ordersHistoryList !== 'undefined' &&
          Array.isArray(ordersHistoryList))
          ? ordersHistoryList : [];
      } catch (_) { return []; }
    }
    /* Dedupe like the daily dashboard (v338/v339): by id, then
       name+total+minute, keeping a completed copy; the two
       confirmed test orders and their anonymous companion
       never count. Log rows themselves are untouched.
       v372: synced copies of one order can land under fresh
       ids minutes/hours apart (seen live 2026-12-25: one
       33.43 order counted 10x in the dashboard), so the
       minute key missed them. Copies now also collapse on a
       content fingerprint (name + total + item ids/names and
       quantities) within 12 hours; a genuine identical repeat
       after that window still counts, and log rows (with the
       #57 possible-duplicate badge for same-amount repeats
       with different items) are untouched. */
    function cleanOrders() {
      var list = rawOrders(), testKeys = {}, testPrints = [];
      function itemsPrint(o) {
        var items = Array.isArray(o && o.items) ? o.items : [];
        var parts = [];
        items.forEach(function (i) {
          if (!i) return;
          var q = Number(i.orderedQty != null
            ? i.orderedQty : i.qty) || 0;
          if (q <= 0) return;
          parts.push(String(i.id != null ? i.id
            : normName(i.name)) + ':' + q);
        });
        return parts.sort().join(',');
      }
      function printOf(o) {
        var items = itemsPrint(o);
        if (!items) return '';
        return normName(o.name) + '|' +
          (Number(o.totalUSD) || 0).toFixed(2) + '|' + items;
      }
      /* v414: an anonymous companion copy is not only a test
         artefact — seen live 2026-12-25 12:57, one $50.99
         order saved named and again «زبون بدون اسم» in the
         same minute, and the dashboard counted both because
         the fingerprint carries the name. Collect every named
         order's total+items so the anonymous twin collapses
         against it (dashboard accounting only, log untouched);
         a genuine anonymous order with different items, total
         or time still counts. */
      var namedPrints414 = [];
      list.forEach(function (o) {
        var ts = o && orderTs(o);
        if (!o || !ts) return;
        if (!isTest(o) &&
            normName(o.name) !== 'زبون بدون اسم' &&
            normName(o.name)) {
          namedPrints414.push({ ts: ts,
            total: (Number(o.totalUSD) || 0).toFixed(2),
            items: itemsPrint(o) });
        }
        if (!isTest(o)) return;
        testKeys[(Number(o.totalUSD) || 0).toFixed(2) + '|' +
          Math.floor(ts / 60000)] = true;
        var p = itemsPrint(o);
        if (p) testPrints.push({ ts: ts,
          total: (Number(o.totalUSD) || 0).toFixed(2), items: p });
      });
      var byId = {};
      list.forEach(function (o) {
        var ts = o && orderTs(o);
        if (!o || !ts || isTest(o)) return;
        if (normName(o.name) === 'زبون بدون اسم' &&
            (testKeys[(Number(o.totalUSD) || 0).toFixed(2) + '|' +
              Math.floor(ts / 60000)] ||
             testPrints.some(function (t) {
               return t.total ===
                   (Number(o.totalUSD) || 0).toFixed(2) &&
                 t.items === itemsPrint(o) &&
                 Math.abs(ts - t.ts) <= 12 * 3600000;
             }) ||
             namedPrints414.some(function (t) {
               return t.total ===
                   (Number(o.totalUSD) || 0).toFixed(2) &&
                 t.items === itemsPrint(o) &&
                 Math.abs(ts - t.ts) <= 120000;
             }))) return;
        var id = String(o.id != null ? o.id : ts);
        if (!byId[id] || (o.isCompleted && !byId[id].isCompleted)) {
          byId[id] = o;
        }
      });
      var sorted = Object.keys(byId).map(function (id) {
        return byId[id];
      }).sort(function (a, b) { return orderTs(a) - orderTs(b); });
      var kept = [], clusters = {};
      sorted.forEach(function (o) {
        var ts = orderTs(o);
        var print = printOf(o);
        var key = print || (normName(o.name) + '|' +
          (Number(o.totalUSD) || 0).toFixed(2) + '|' +
          Math.floor(ts / 60000));
        var cluster = clusters[key];
        var windowMs = print ? 12 * 3600000 : 60000;
        if (cluster && ts - cluster.lastTs <= windowMs) {
          cluster.lastTs = ts;
          if (o.isCompleted && !cluster.order.isCompleted) {
            kept[cluster.index] = o;
            cluster.order = o;
          }
          return;
        }
        clusters[key] = { lastTs: ts, order: o,
          index: kept.length };
        kept.push(o);
      });
      return kept;
    }
    /* v361 reuses this one cleaned view (single source). */
    window.__synergyCleanOrders359 = cleanOrders;
    window.__synergyOrderTs359 = orderTs;
    window.__synergyDamascusDay359 = damascusDay;
    window.__synergyNormName359 = normName;
    /* v370 reuses this one phone normaliser (single source). */
    window.__synergyPhoneOf359 = null; /* set below, after phoneOf */
    function namedKey(o) {
      var k = normName(o && o.name);
      return (!k || k === 'زبون بدون اسم') ? '' : k;
    }

    /* ---------- 4) next company at the end of the list */
    function companyTabs() {
      var tabs = [];
      document.querySelectorAll(
        '.synergy-company-grid .company-tab').forEach(function (btn) {
        if (btn.id === 'tabBtnHiddenProducts') return;
        var m = String(btn.getAttribute('onclick') || '')
          .match(/selectCompanyTab\('([^']*)'/);
        if (!m) return;
        var comp = m[1];
        if (comp === 'all' || comp === 'cart' ||
            comp === 'bestSellers' || comp === 'hidden') return;
        tabs.push({ comp: comp, btn: btn });
      });
      return tabs;
    }
    function syncNextCompany() {
      var box = document.getElementById('synergyCatalogEnd');
      if (!box) return;
      var actions = box.querySelector('.synergy-end-actions');
      if (!actions) return;
      var tabs = companyTabs();
      var active = '';
      try {
        if (typeof activeCompanyTab !== 'undefined') {
          active = String(activeCompanyTab || '');
        }
      } catch (_) {}
      var idx = -1;
      tabs.forEach(function (t, i) {
        if (t.comp === active) idx = i;
      });
      var next = (idx >= 0 && idx + 1 < tabs.length)
        ? tabs[idx + 1] : null;
      var btn = actions.querySelector('.synergy-next-company');
      if (!next) { if (btn) btn.remove(); return; }
      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'synergy-next-company';
        btn.addEventListener('click', function () {
          var target = btn.__nextTab359;
          if (target) target.click();
        });
        actions.insertBefore(btn, actions.firstChild);
      }
      btn.__nextTab359 = next.btn;
      var label = 'الشركة التالية: ' + next.comp + ' ←';
      if (btn.textContent !== label) btn.textContent = label;
    }

    /* ---------- 11) cart bar: items + companies, no amount */
    function syncCartBar() {
      var el = document.getElementById('hubTotalPieces');
      if (!el) return;
      var items = cartItems();
      if (!items.length) return; /* template owns the empty text */
      var brands = {};
      items.forEach(function (p) { brands[brandOf(p)] = 1; });
      var nc = Object.keys(brands).length;
      var text = plural(items.length, 'مادة واحدة', 'مادتين',
          'مواد') + ' · من ' +
        plural(nc, 'شركة واحدة', 'شركتين', 'شركات');
      if (el.textContent !== text) el.textContent = text;
    }
    var hubTries = 0;
    (function wrapHub() {
      var orig = window.updateHubTotals;
      if (typeof orig !== 'function') {
        if (++hubTries < 40) setTimeout(wrapHub, 500);
        return;
      }
      if (orig.__synergyV359) return;
      var wrapped = function () {
        var out = orig.apply(this, arguments);
        try { syncCartBar(); } catch (_) {}
        return out;
      };
      wrapped.__synergyV359 = true;
      window.updateHubTotals = wrapped;
    })();

    /* ---------- 15) optional note in «شو اسمك؟» */
    function syncNoteInput() {
      var box = document.getElementById('synergyCustomerNameBox');
      if (!box || box.querySelector('#synergyCustomerNoteInput359')) {
        return;
      }
      var input = document.createElement('input');
      input.id = 'synergyCustomerNoteInput359';
      input.type = 'text';
      input.maxLength = 500;
      input.autocomplete = 'off';
      input.placeholder =
        'ملاحظة للطلبية؟ مثال: بدي ياها الخميس، بلا تبديل نكهة';
      input.setAttribute('aria-label', 'ملاحظة اختيارية للطلبية');
      input.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          var confirm = document.getElementById(
            'synergyCustomerNameConfirm');
          if (confirm) confirm.click();
        }
      });
      var cross = box.querySelector('#synergyCustomerNameCrossSell');
      if (cross) box.insertBefore(input, cross);
      else box.appendChild(input);
      /* Capture before the existing confirm handler runs the
         send, so text + saved order carry the same note. */
      var modal = document.getElementById('synergyCustomerNameModal');
      if (modal && !modal.__note359) {
        modal.__note359 = true;
        modal.addEventListener('click', function (ev) {
          if (ev.target && ev.target.id ===
              'synergyCustomerNameConfirm') {
            var el = document.getElementById(
              'synergyCustomerNoteInput359');
            window.__synergyPendingOrderNote359 = el
              ? String(el.value || '').trim().slice(0, 500) : '';
          }
        }, true);
      }
    }

    /* ---------- 6) after-send bar on return, never auto-clear */
    var AFTER_KEY = 'synergy_after_send_359';
    function cartSig() {
      return cartItems().map(function (p) {
        return String(p.id) + ':' + Number(p.orderedQty);
      }).join('|');
    }
    window.__synergyMarkAfterSend359 = function () {
      try {
        var sig = cartSig();
        if (!sig) return;
        localStorage.setItem(AFTER_KEY, JSON.stringify({
          at: Date.now(), sig: sig
        }));
      } catch (_) {}
    };
    function hideAfterSend() {
      var bar = document.getElementById('synergyAfterSend359');
      if (bar) bar.remove();
    }
    function syncAfterSend() {
      if (isRep()) { hideAfterSend(); return; }
      var raw = null;
      try { raw = localStorage.getItem(AFTER_KEY); } catch (_) {}
      if (!raw) { hideAfterSend(); return; }
      var data = null;
      try { data = JSON.parse(raw); } catch (_) {}
      var sig = cartSig();
      if (!data || !sig || data.sig !== sig ||
          Date.now() - (Number(data.at) || 0) > 24 * 3600000) {
        try { localStorage.removeItem(AFTER_KEY); } catch (_) {}
        hideAfterSend();
        return;
      }
      /* Not over an open drawer/modal/name window. */
      if (document.querySelector(
          '.modal-overlay.active,.bottom-sheet-overlay.active')) {
        hideAfterSend();
        return;
      }
      if (document.getElementById('synergyAfterSend359')) return;
      var bar = document.createElement('div');
      bar.id = 'synergyAfterSend359';
      bar.setAttribute('role', 'status');
      var title = document.createElement('b');
      title.textContent = '💬 فتحنا واتساب لطلبيتك';
      var sub = document.createElement('p');
      sub.textContent = 'إذا بعتّها، صفّر السلة منشان ما تنبعت ' +
        'مرة تانية بالغلط. وإذا لسا ما بعتّها، خليها متل ما هي.';
      var row = document.createElement('div');
      row.className = 'row';
      var clear = document.createElement('button');
      clear.type = 'button';
      clear.className = 'clear';
      clear.textContent = '🧹 تصفير لطلب جديد';
      clear.addEventListener('click', function () {
        try {
          products().forEach(function (p) {
            p.orderedQty = 0;
            p.flavorQuantities = {};
          });
          if (typeof saveOrders === 'function') saveOrders();
          if (typeof renderCatalog === 'function') renderCatalog();
          if (typeof updateHubTotals === 'function') {
            updateHubTotals();
          }
          if (typeof renderQuickCartDrawer === 'function') {
            renderQuickCartDrawer();
          }
          if (typeof showToast === 'function') {
            showToast('🧹 تصفّرت السلة، جاهز لطلب جديد');
          }
        } catch (_) {}
        try { localStorage.removeItem(AFTER_KEY); } catch (_) {}
        hideAfterSend();
      });
      var keep = document.createElement('button');
      keep.type = 'button';
      keep.className = 'keep';
      keep.textContent = 'خليها';
      keep.addEventListener('click', function () {
        try { localStorage.removeItem(AFTER_KEY); } catch (_) {}
        hideAfterSend();
      });
      row.appendChild(clear);
      row.appendChild(keep);
      bar.appendChild(title);
      bar.appendChild(sub);
      bar.appendChild(row);
      document.body.appendChild(bar);
    }
    ['visibilitychange', 'pageshow', 'focus'].forEach(function (ev) {
      window.addEventListener(ev, function () {
        if (document.hidden) return;
        setTimeout(function () {
          try { syncAfterSend(); } catch (_) {}
        }, 600);
      });
    });

    /* ---------- 23+30+33) dashboard lines, rep only.
       33) absent customers: ordered 2+ times in the cleaned
       log and last order 14+ days ago; hidden when none,
       sends nothing by itself. */
    function syncDashboard(clean) {
      var boxes = document.querySelectorAll(
        '#orderHistoryModal .synergy-log-summary');
      /* v373: one board only — the rep-panel summary used to
         get its own duplicate dashboard hosts, whose stale
         lines polluted the page text beside the modal board. */
      document.querySelectorAll('.synergy-dash359').forEach(
        function (h) {
          if (!h.closest('#orderHistoryModal')) h.remove();
        });
      if (!isRep()) {
        boxes.forEach(function (box) {
          var old = box.querySelector('.synergy-dash359');
          if (old) old.remove();
        });
        return;
      }
      if (!boxes.length) return;
      var today = damascusDay(Date.now());
      var todays = clean.filter(function (o) {
        return damascusDay(orderTs(o)) === today;
      });
      var pending = todays.filter(function (o) {
        return !o.isCompleted;
      });
      var pendingUSD = pending.reduce(function (sum, o) {
        return sum + (Number(o.totalUSD) || 0);
      }, 0);
      var firstDay = {};
      clean.forEach(function (o) {
        var k = namedKey(o);
        if (!k) return;
        var d = damascusDay(orderTs(o));
        if (!firstDay[k] || d < firstDay[k]) firstDay[k] = d;
      });
      var newNames = {};
      todays.forEach(function (o) {
        var k = namedKey(o);
        if (k && firstDay[k] === today && !newNames[k]) {
          /* v371 #54: keep the display name beside the count */
          newNames[k] = String(o.name || '')
            .replace(/^[^\p{L}\p{N}]+/u, '').trim() || k;
        }
      });
      var newCount = Object.keys(newNames).length;
      var lines = [];
      if (pending.length && pendingUSD > 0) {
        lines.push({ cls: 'pending', text:
          '⏳ لسا قيد الانتظار: ' +
          plural(pending.length, 'طلب واحد', 'طلبين', 'طلبات') +
          ' بقيمة $' + pendingUSD.toFixed(2) });
      }
      if (newCount) {
        var newList = Object.keys(newNames).map(function (k) {
          return newNames[k];
        });
        lines.push({ cls: 'newcust', text:
          '🌱 زبائن جدد اليوم: ' + newCount + ' — ' +
          newList.slice(0, 3).join('، ') +
          (newList.length > 3
            ? ' وغيرهم ' + (newList.length - 3) : '') +
          ' (أول طلبية إلهم بالسجل)' });
      }
      var byCustomer = {};
      clean.forEach(function (o) {
        var k = namedKey(o);
        if (!k) return;
        if (!byCustomer[k]) {
          byCustomer[k] = { count: 0, lastDay: '', name: '' };
        }
        var c = byCustomer[k];
        c.count++;
        var d = damascusDay(orderTs(o));
        if (d >= c.lastDay) {
          c.lastDay = d;
          c.name = String(o.name || '')
            .replace(/^[^\p{L}\p{N}]+/u, '').trim() || k;
        }
      });
      var absent = Object.keys(byCustomer).map(function (k) {
        var c = byCustomer[k];
        var gap = Math.round(
          (Date.parse(today + 'T00:00:00Z') -
            Date.parse(c.lastDay + 'T00:00:00Z')) / 86400000);
        return { name: c.name, count: c.count, gap: gap };
      }).filter(function (c) {
        return c.count >= 2 && c.gap >= 14;
      }).sort(function (a, b) {
        return b.gap - a.gap ||
          a.name.localeCompare(b.name, 'ar');
      });
      if (absent.length) {
        lines.push({ cls: 'absent', text:
          '🌙 زبائن غايبين: ' + absent.length +
          ' كانوا يطلبوا وما طلبوا من 14 يوم وأكتر' +
          ' — أطولهم ' + absent[0].name +
          ' من ' + absent[0].gap + ' يوم' });
      }
      boxes.forEach(function (box) {
        var host = box.querySelector('.synergy-dash359');
        if (!lines.length) { if (host) host.remove(); return; }
        if (!host) {
          host = document.createElement('div');
          host.className = 'synergy-dash359';
          box.appendChild(host);
        }
        var sig = lines.map(function (l) {
          return l.cls + ':' + l.text;
        }).join('|');
        if (host.__sig359 === sig) return;
        host.__sig359 = sig;
        host.innerHTML = '';
        lines.forEach(function (l) {
          var div = document.createElement('div');
          div.className = 'line ' + l.cls;
          div.textContent = l.text;
          host.appendChild(div);
        });
      });
    }

    /* ---------- 19+28+29) log row badges + customer WhatsApp */
    function phoneOf(o) {
      var raw = String((o && (o._syncPhone || o.phone ||
        o.customer_phone)) || '').trim();
      var digits = raw.replace(/[^\d]/g, '');
      if (digits.indexOf('00963') === 0) digits = digits.slice(2);
      else if (digits.indexOf('09') === 0 && digits.length === 10) {
        digits = '963' + digits.slice(1);
      } else if (digits.indexOf('9') === 0 && digits.length === 9) {
        digits = '963' + digits;
      }
      if (digits.length < 10 || digits.length > 15) return null;
      return { wa: digits, label: raw };
    }
    window.__synergyPhoneOf359 = phoneOf;
    function badgeFor(order, clean) {
      var k = namedKey(order);
      if (!k || isTest(order)) return '';
      var ts = orderTs(order);
      var day = damascusDay(ts);
      var mine = clean.filter(function (o) {
        return namedKey(o) === k;
      });
      var before = mine.filter(function (o) {
        return orderTs(o) < ts ||
          (orderTs(o) === ts && String(o.id) < String(order.id));
      });
      var sameDay = before.filter(function (o) {
        return damascusDay(orderTs(o)) === day;
      });
      if (sameDay.length) {
        var ordinals = { 2: 'ثاني', 3: 'ثالث', 4: 'رابع',
          5: 'خامس' };
        var n = sameDay.length + 1;
        return '🔁 طلب ' + (ordinals[n] || ('رقم ' + n)) +
          ' اليوم — الأولى $' +
          (Number(sameDay[0].totalUSD) || 0).toFixed(2);
      }
      if (!before.length) return '✨ أول طلبية بالسجل';
      var prevDay = damascusDay(orderTs(before[before.length - 1]));
      var gap = Math.round(
        (Date.parse(day + 'T00:00:00Z') -
          Date.parse(prevDay + 'T00:00:00Z')) / 86400000);
      if (!(gap >= 1)) return '';
      return '🕐 آخر طلبية قبلها بـ' +
        plural(gap, 'يوم واحد', 'يومين', 'أيام');
    }
    var lastLogSig = '';
    function syncLog(clean) {
      var modal = document.getElementById('orderHistoryModal');
      if (!modal || !modal.classList.contains('active')) return;
      if (!isRep()) return;
      if (window.__synergyModalBusy &&
          window.__synergyModalBusy()) return;
      var list = document.getElementById('orderHistoryListContainer');
      if (!list) return;
      var cards = list.querySelectorAll('.history-card');
      var search = document.getElementById('orderHistorySearchInput');
      var sig = clean.length + '|' + cards.length + '|' +
        (search ? search.value : '') + '|' +
        (clean.length ? orderTs(clean[clean.length - 1]) : 0) +
        '|' + damascusDay(Date.now());
      var allDone359 = cards.length > 0;
      cards.forEach(function (card) {
        if (!card.__v359done) allDone359 = false;
      });
      if (sig === lastLogSig && allDone359) return;
      var byId = {};
      rawOrders().forEach(function (o) {
        if (o && o.id != null) byId[String(o.id)] = o;
      });
      var cleanById = {};
      clean.forEach(function (o) {
        if (o && o.id != null) cleanById[String(o.id)] = o;
      });
      cards.forEach(function (card) {
        var row = card.querySelector('.synergy-oc392');
        if (!row) return;
        var order = null;
        var onclicks = [];
        card.querySelectorAll('[onclick]').forEach(function (el) {
          onclicks.push(el.getAttribute('onclick') || '');
        });
        var joined = onclicks.join(' ');
        var cands = joined.match(/'([^']{3,90})'/g) || [];
        for (var i = 0; i < cands.length && !order; i++) {
          var id = cands[i].slice(1, -1);
          if (byId[id]) order = byId[id];
        }
        card.__v359done = true;
        if (!order) return;
        var cleanOrder = cleanById[String(order.id)] || order;
        /* 28+29 badge under the name */
        var main = row.querySelector('.synergy-oc-main392');
        var badgeText = badgeFor(cleanOrder, clean);
        var badge = main &&
          main.querySelector('.synergy-log-badge359');
        if (main && badgeText) {
          if (!badge) {
            badge = document.createElement('span');
            badge.className = 'synergy-log-badge359';
            main.appendChild(badge);
          }
          if (badge.textContent !== badgeText) {
            badge.textContent = badgeText;
          }
        } else if (badge) { badge.remove(); }
        /* 19 customer WhatsApp tap, no auto-send */
        var end = row.querySelector('.synergy-oc-acts392');
        var phone = phoneOf(order);
        var link = end && end.querySelector('.synergy-wa-customer');
        if (end && phone) {
          if (!link) {
            link = document.createElement('a');
            link.className = 'synergy-wa-customer';
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.addEventListener('click', function (ev) {
              ev.stopPropagation();
            });
            var doneBtn = end.querySelector('.synergy-oc-done392');
            if (doneBtn) end.insertBefore(link, doneBtn);
            else end.appendChild(link);
          }
          /* v404 preview 77: «✅ تأكيد للزبون» opens the
             customer's WhatsApp with the confirmation text
             ready; the rep taps send himself, no auto-send.
             Name/items/total from the order itself. */
          var cname = String(order.name || '').trim() ||
            'زبوننا';
          var nItems = Array.isArray(order.items)
            ? order.items.length : 0;
          var ctext = 'أهلًا ' + cname + ' 👋\n' +
            'وصلتنا طلبيتك' +
            (nItems ? ' (' + plural(nItems, 'مادة واحدة',
              'مادتين', 'مواد') + ')' : '') +
            ' بمجموع $' +
            (Number(order.totalUSD) || 0).toFixed(2) +
            '، ومنجهّزها إلك.\nسينرجي للتوزيع';
          var href = 'https://wa.me/' + phone.wa +
            '?text=' + encodeURIComponent(ctext);
          if (link.getAttribute('href') !== href) {
            link.setAttribute('href', href);
          }
          if (link.textContent !== '✅ تأكيد للزبون') {
            link.textContent = '✅ تأكيد للزبون';
          }
          link.classList.remove('synergy-oc-nophone393');
          link.removeAttribute('aria-disabled');
          link.style.display = '';
        } else if (link && !link.getAttribute('href')) {
          /* preview 77: no number, no confirm button */
          link.classList.add('synergy-oc-nophone393');
          link.setAttribute('aria-disabled', 'true');
          link.style.display = 'none';
        }
      });
      lastLogSig = sig;
    }

    /* ---------- one debounced sync, writes only on change */
    var timer = null;
    function sync() {
      try { syncNextCompany(); } catch (_) {}
      try { syncCartBar(); } catch (_) {}
      try { syncNoteInput(); } catch (_) {}
      try {
        var modal = document.getElementById('orderHistoryModal');
        var summary = document.querySelector('.synergy-log-summary');
        if ((modal && modal.classList.contains('active')) ||
            summary) {
          var clean = cleanOrders();
          syncDashboard(clean);
          syncLog(clean);
        }
      } catch (_) {}
    }
    function queue() {
      if (timer) return;
      timer = setTimeout(function () { timer = null; sync(); }, 350);
    }
    try {
      new MutationObserver(queue).observe(document.documentElement, {
        childList: true, subtree: true, attributes: true,
        attributeFilter: ['class']
      });
    } catch (_) {}
    sync();
    setTimeout(function () {
      try { syncAfterSend(); } catch (_) {}
    }, 900);
  } catch (_) { /* never break the storefront */ }
})();
/* === v359 batch end === */

/* === v361 owner «كمل» batch 3 (previews 7,8,9,18,25,26,
   27,31,32; #26/#27 prep boxes+company groups are in the
   v59 prep list above, its one source):
   7) pending-order age badge in the rep log, red from a
      previous day.
   8) day headers (day · count · total) above the log rows
      in DOM order — no reorder, search/status untouched;
      counts cover the rendered (searched) cards of each
      pending/done segment.
   9) average order today vs yesterday, 18) top company
      today, 25) top item today — rep dashboard lines,
      deduped/test-free via the v359 cleaned view.
   31) complete-the-box hint + one-tap top-up in the cart
      drawer line, no amount for anyone.
   32) customer lifetime total badge under the name in the
      rep log, deduped/test-free.
   No name/price/hidden/gate change; cart value still hidden
   from customers everywhere and kept for rep. === */
(function synergyV361() {
  try {
    if (window.__synergyV361) return;
    window.__synergyV361 = true;
    var style = document.createElement('style');
    style.id = 'synergyV361Style';
    style.textContent =
      'html body.customer-mode .synergy-log-badge361,' +
      'html body.customer-mode .synergy-dash361,' +
      'html body.customer-mode .synergy-day-head361' +
      '{display:none !important}' +
      '#orderHistoryModal .synergy-log-badge361{display:inline-block;' +
      'margin-top:4px;margin-inline-end:4px;' +
      'background:rgba(5,150,105,.13);color:#065f46;' +
      'border:1px solid rgba(5,150,105,.4);border-radius:999px;' +
      'padding:2px 9px;font-size:.72rem;font-weight:900;' +
      'line-height:1.4;white-space:normal}' +
      '#orderHistoryModal .synergy-age361{' +
      'background:rgba(245,158,11,.16);color:#92400e;' +
      'border-color:rgba(245,158,11,.5)}' +
      '#orderHistoryModal .synergy-age361.old{' +
      'background:rgba(220,38,38,.14);color:#b91c1c;' +
      'border-color:rgba(220,38,38,.55)}' +
      'body.dark-theme #orderHistoryModal .synergy-log-badge361' +
      '{color:#6ee7b7}' +
      'body.dark-theme #orderHistoryModal .synergy-age361' +
      '{color:#fcd34d}' +
      'body.dark-theme #orderHistoryModal .synergy-age361.old' +
      '{color:#fca5a5}' +
      '#orderHistoryModal .synergy-day-head361{' +
      'font-size:.82rem;font-weight:900;opacity:.85;' +
      'padding:14px 4px 2px}' +
      '#orderHistoryModal .synergy-dash361{flex:1 1 100%;order:4;' +
      'display:flex;flex-direction:column;gap:6px;margin-top:6px}' +
      '#orderHistoryModal .synergy-dash361 .line{border-radius:12px;' +
      'padding:8px 11px;font-size:.86rem;font-weight:900;' +
      'line-height:1.5;background:rgba(5,150,105,.13);' +
      'color:#065f46;border:1px solid rgba(5,150,105,.4)}' +
      'body.dark-theme #orderHistoryModal .synergy-dash361 .line' +
      '{color:#6ee7b7}' +
      '#quickCartDrawer .synergy-complete-box{margin-top:6px;' +
      'display:flex;align-items:center;gap:8px;flex-wrap:wrap;' +
      'background:rgba(5,150,105,.12);' +
      'border:1px solid rgba(5,150,105,.45);border-radius:10px;' +
      'padding:6px 9px;font-size:.8rem;font-weight:800;' +
      'color:#065f46;line-height:1.5}' +
      'body.dark-theme #quickCartDrawer .synergy-complete-box' +
      '{color:#6ee7b7}' +
      '#quickCartDrawer .synergy-complete-box button{' +
      'min-height:36px;padding:4px 14px;border:0;' +
      'border-radius:99px;background:#059669;color:#fff;' +
      'font:inherit;font-size:.8rem;font-weight:900;cursor:pointer}';
    (document.head || document.documentElement).appendChild(style);

    function isRep() {
      try {
        return typeof isCustomerMode !== 'undefined' &&
          isCustomerMode === false &&
          !(document.body &&
            document.body.classList.contains('customer-mode'));
      } catch (_) { return false; }
    }
    function products() {
      try {
        return (typeof currentProducts !== 'undefined' &&
          Array.isArray(currentProducts)) ? currentProducts : [];
      } catch (_) { return []; }
    }
    function plural(n, one, two, many) {
      return n === 1 ? one : n === 2 ? two : n + ' ' + many;
    }
    function cleanOrders() {
      return (typeof window.__synergyCleanOrders359 === 'function')
        ? window.__synergyCleanOrders359() : [];
    }
    function orderTs(o) {
      return (typeof window.__synergyOrderTs359 === 'function')
        ? window.__synergyOrderTs359(o) : 0;
    }
    function damascusDay(ts) {
      return (typeof window.__synergyDamascusDay359 === 'function')
        ? window.__synergyDamascusDay359(ts)
        : new Date(ts).toDateString();
    }
    function normName(name) {
      return (typeof window.__synergyNormName359 === 'function')
        ? window.__synergyNormName359(name)
        : String(name || '').trim().toLowerCase();
    }
    function namedKey(o) {
      var k = normName(o && o.name);
      return (!k || k === 'زبون بدون اسم') ? '' : k;
    }
    function isTest(o) {
      return /^طلب\s+#32[13](\s|$)/.test(normName(o && o.name));
    }
    function rawOrders() {
      try {
        return (typeof ordersHistoryList !== 'undefined' &&
          Array.isArray(ordersHistoryList))
          ? ordersHistoryList : [];
      } catch (_) { return []; }
    }
    function dayDiff(dayA, dayB) {
      return Math.round((Date.parse(dayA + 'T00:00:00Z') -
        Date.parse(dayB + 'T00:00:00Z')) / 86400000);
    }
    function dayLabel(day, today) {
      var d = dayDiff(today, day);
      if (d === 0) return 'اليوم';
      if (d === 1) return 'مبارح';
      return day;
    }

    /* ---------- 31) complete the box in the drawer line */
    function enhanceDrawer361() {
      var list = document.getElementById('quickCartItemsList');
      if (!list) return;
      var byId = {};
      products().forEach(function (p) { byId[String(p.id)] = p; });
      list.querySelectorAll(':scope > .drawer-item-row')
        .forEach(function (row) {
          var id = '';
          var img = row.querySelector('img[id^="drawer-img-"]');
          if (img) id = img.id.slice('drawer-img-'.length);
          if (!id) {
            var btn = row.querySelector('[onclick*="modifyQty"]');
            var m = btn &&
              String(btn.getAttribute('onclick') || '')
                .match(/modifyQty\('([^']+)'/);
            if (m) id = m[1];
          }
          var p = byId[String(id)];
          var details = row.querySelector('.drawer-item-details');
          if (!p || !details) return;
          var boxQty = 0;
          try {
            if (typeof getBoxInfo === 'function') {
              boxQty = Number(getBoxInfo(p).qty) || 0;
            }
          } catch (_) {}
          if (!boxQty) {
            boxQty = Number(p.customBoxQty) ||
              Number(p.piecesBox) || 0;
          }
          var qty = Number(p.orderedQty) || 0;
          var rem = boxQty > 1 ? qty % boxQty : 0;
          var missing = rem > 0 ? boxQty - rem : 0;
          /* near a full box only: missing a third or less */
          var show = missing > 0 && missing * 3 <= boxQty;
          var el = details.querySelector('.synergy-complete-box');
          if (!show) { if (el) el.remove(); return; }
          if (!el) {
            el = document.createElement('div');
            el.className = 'synergy-complete-box';
            var span = document.createElement('span');
            var add = document.createElement('button');
            add.type = 'button';
            add.addEventListener('click', function () {
              var n = Number(el.__missing361) || 0;
              if (!(n > 0)) return;
              try {
                if (typeof snapToMinOrAdd === 'function') {
                  snapToMinOrAdd(p.id, n);
                } else {
                  p.orderedQty = (Number(p.orderedQty) || 0) + n;
                  if (typeof saveOrders === 'function') {
                    saveOrders();
                  }
                  if (typeof renderCatalog === 'function') {
                    renderCatalog();
                  }
                  if (typeof updateHubTotals === 'function') {
                    updateHubTotals();
                  }
                }
                if (typeof renderQuickCartDrawer === 'function') {
                  renderQuickCartDrawer();
                }
              } catch (_) {}
            });
            el.appendChild(span);
            el.appendChild(add);
            details.appendChild(el);
          }
          el.__missing361 = missing;
          var text = '📦 زيد ' +
            plural(missing, 'قطعة وحدة', 'قطعتين', 'قطع') +
            ' وبيكمل صندوق';
          var spanEl = el.querySelector('span');
          if (spanEl && spanEl.textContent !== text) {
            spanEl.textContent = text;
          }
          var btnEl = el.querySelector('button');
          var btnText = '+' + missing;
          if (btnEl && btnEl.textContent !== btnText) {
            btnEl.textContent = btnText;
            btnEl.setAttribute('aria-label',
              'زيد ' + missing + ' ليكمل الصندوق');
          }
        });
    }
    var drawerTries = 0;
    (function wrapDrawer() {
      var orig = window.renderQuickCartDrawer;
      if (typeof orig !== 'function') {
        if (++drawerTries < 40) setTimeout(wrapDrawer, 500);
        return;
      }
      if (orig.__synergyV361) return;
      var wrapped = function () {
        var out = orig.apply(this, arguments);
        try { enhanceDrawer361(); } catch (_) {}
        return out;
      };
      wrapped.__synergyV361 = true;
      window.renderQuickCartDrawer = wrapped;
      try { enhanceDrawer361(); } catch (_) {}
    })();

    /* ---------- 9+18+25) dashboard lines, rep only */
    function syncDashboard361(clean) {
      var boxes = document.querySelectorAll(
        '#orderHistoryModal .synergy-log-summary');
      /* v373: one board only — the rep-panel summary used to
         get its own duplicate dashboard hosts, whose stale
         lines polluted the page text beside the modal board. */
      document.querySelectorAll('.synergy-dash361').forEach(
        function (h) {
          if (!h.closest('#orderHistoryModal')) h.remove();
        });
      if (!isRep()) {
        boxes.forEach(function (box) {
          var old = box.querySelector('.synergy-dash361');
          if (old) old.remove();
        });
        return;
      }
      if (!boxes.length) return;
      var today = damascusDay(Date.now());
      var todays = [], yesterdays = [];
      clean.forEach(function (o) {
        var d = damascusDay(orderTs(o));
        if (d === today) todays.push(o);
        else if (dayDiff(today, d) === 1) yesterdays.push(o);
      });
      var lines = [];
      if (todays.length) {
        var sum = function (arr) {
          return arr.reduce(function (s, o) {
            return s + (Number(o.totalUSD) || 0);
          }, 0);
        };
        var avgToday = sum(todays) / todays.length;
        var avgText = '🧾 متوسط الطلب اليوم: $' +
          avgToday.toFixed(2);
        if (yesterdays.length) {
          var avgY = sum(yesterdays) / yesterdays.length;
          var diff = avgToday - avgY;
          avgText += ' · أمس $' + avgY.toFixed(2) +
            (Math.abs(diff) < 0.005
              ? ' · نفس أمس'
              : ' · اليوم ' + (diff > 0 ? 'أكتر' : 'أقل') +
                ' بـ$' + Math.abs(diff).toFixed(2));
        }
        lines.push(avgText);

        /* item/company aggregates from today's lines; brand
           and box size from the line, else the live catalog. */
        var byId = {}, byName = {};
        products().forEach(function (p) {
          if (!p) return;
          byId[String(p.id)] = p;
          var n = String(p.name || '').trim();
          if (n && !byName[n]) byName[n] = p;
        });
        var compAgg = {}, itemAgg = {};
        todays.forEach(function (o) {
          var seenComp = {}, seenItem = {};
          (Array.isArray(o.items) ? o.items : [])
            .forEach(function (i) {
              var q = Number(i &&
                (i.orderedQty != null ? i.orderedQty : i.qty)) || 0;
              var name = String((i && i.name) || '').trim();
              if (!name || q <= 0) return;
              var p = (i && i.id != null &&
                  byId[String(i.id)]) || byName[name] || null;
              var brand = String((i && i.brand) ||
                (p && (p.brand || p.category)) || '').trim() ||
                'أخرى';
              var boxQty = Number(i &&
                (i.boxQty || i.customBoxQty || i.piecesBox)) || 0;
              if (!boxQty && p) {
                try {
                  if (typeof getBoxInfo === 'function') {
                    boxQty = Number(getBoxInfo(p).qty) || 0;
                  }
                } catch (_) {}
              }
              if (!boxQty && p) {
                boxQty = Number(p.customBoxQty) ||
                  Number(p.piecesBox) || 0;
              }
              if (!compAgg[brand]) {
                compAgg[brand] = { brand: brand, pieces: 0,
                  boxes: 0, orders: 0 };
              }
              compAgg[brand].pieces += q;
              if (boxQty > 1) {
                compAgg[brand].boxes += q / boxQty;
              }
              if (!seenComp[brand]) {
                seenComp[brand] = 1;
                compAgg[brand].orders++;
              }
              if (!itemAgg[name]) {
                itemAgg[name] = { name: name, qty: 0, orders: 0 };
              }
              itemAgg[name].qty += q;
              if (!seenItem[name]) {
                seenItem[name] = 1;
                itemAgg[name].orders++;
              }
            });
        });
        var topComp = Object.keys(compAgg).map(function (k) {
          return compAgg[k];
        }).sort(function (a, b) {
          return b.pieces - a.pieces ||
            a.brand.localeCompare(b.brand, 'ar');
        })[0];
        if (topComp) {
          var boxesText = topComp.boxes > 0
            ? ' — ' + (Math.round(topComp.boxes * 10) / 10) +
              ' علبة'
            : ' — ' + topComp.pieces + ' قطعة';
          lines.push('🏆 أكتر شركة اليوم: ' + topComp.brand +
            boxesText + ' من ' +
            plural(topComp.orders, 'طلب واحد', 'طلبين', 'طلبات'));
        }
        /* v404 preview 79: today's orders per company
           (an order with two companies counts for both),
           from the same cleaned today list. */
        var byComp = Object.keys(compAgg).map(function (k) {
          return compAgg[k];
        }).filter(function (c) { return c.orders > 0; })
          .sort(function (a, b) {
            return b.orders - a.orders ||
              a.brand.localeCompare(b.brand, 'ar');
          });
        if (byComp.length) {
          lines.push('🧾 طلبات اليوم حسب الشركة: ' +
            byComp.map(function (c) {
              return c.brand + ' ' + c.orders;
            }).join(' · '));
        }
        var topItem = Object.keys(itemAgg).map(function (k) {
          return itemAgg[k];
        }).sort(function (a, b) {
          return b.qty - a.qty ||
            a.name.localeCompare(b.name, 'ar');
        })[0];
        if (topItem) {
          lines.push('🔥 أكتر مادة اليوم: ' + topItem.name +
            ' × ' + topItem.qty + ' — من ' +
            plural(topItem.orders, 'طلب واحد', 'طلبين', 'طلبات'));
        }
      }
      boxes.forEach(function (box) {
        var host = box.querySelector('.synergy-dash361');
        if (!lines.length) { if (host) host.remove(); return; }
        if (!host) {
          host = document.createElement('div');
          host.className = 'synergy-dash361';
          box.appendChild(host);
        }
        var sig = lines.join('|');
        if (host.__sig361 === sig) return;
        host.__sig361 = sig;
        host.innerHTML = '';
        lines.forEach(function (text) {
          var div = document.createElement('div');
          div.className = 'line';
          div.textContent = text;
          host.appendChild(div);
        });
      });
    }

    /* ---------- 7+8+32) log badges + day headers, rep only */
    function ageText(order, today) {
      var ts = orderTs(order);
      if (!ts || order.isCompleted) return null;
      var day = damascusDay(ts);
      var d = dayDiff(today, day);
      if (d >= 2) {
        return { text: '⏳ من ' +
          plural(d, 'يوم', 'يومين', 'أيام'), old: true };
      }
      if (d === 1) return { text: '⏳ من مبارح', old: true };
      var mins = Math.max(0, Math.floor((Date.now() - ts) / 60000));
      if (mins < 60) {
        return { text: '⏳ من ' +
          (mins <= 1 ? 'دقيقة' : mins + ' دقيقة'), old: false };
      }
      var hours = Math.floor(mins / 60);
      return { text: '⏳ من ' +
        plural(hours, 'ساعة', 'ساعتين', 'ساعات'), old: false };
    }
    var lastLogSig361 = '';
    function syncLog361(clean) {
      var modal = document.getElementById('orderHistoryModal');
      if (!modal || !modal.classList.contains('active')) return;
      if (!isRep()) return;
      if (window.__synergyModalBusy &&
          window.__synergyModalBusy()) return;
      var list = document.getElementById(
        'orderHistoryListContainer');
      if (!list) return;
      var cards = Array.prototype.slice.call(
        list.querySelectorAll('.history-card'));
      var search = document.getElementById(
        'orderHistorySearchInput');
      var today = damascusDay(Date.now());
      var sig = clean.length + '|' + cards.length + '|' +
        (search ? search.value : '') + '|' +
        Math.floor(Date.now() / 60000) + '|' +
        (clean.length ? orderTs(clean[clean.length - 1]) : 0);
      var allDone = cards.length > 0;
      cards.forEach(function (card) {
        if (!card.__v361done) allDone = false;
      });
      if (sig === lastLogSig361 && allDone) return;

      var byId = {};
      rawOrders().forEach(function (o) {
        if (o && o.id != null) byId[String(o.id)] = o;
      });
      var cleanById = {};
      clean.forEach(function (o) {
        if (o && o.id != null) cleanById[String(o.id)] = o;
      });
      /* 32) lifetime totals per named customer */
      var lifetime = {};
      clean.forEach(function (o) {
        var k = namedKey(o);
        if (!k) return;
        if (!lifetime[k]) lifetime[k] = { sum: 0, count: 0 };
        lifetime[k].sum += Number(o.totalUSD) || 0;
        lifetime[k].count++;
      });

      function cardOrder(card) {
        var onclicks = [];
        card.querySelectorAll('[onclick]').forEach(function (el) {
          onclicks.push(el.getAttribute('onclick') || '');
        });
        var cands = onclicks.join(' ')
          .match(/'([^']{3,90})'/g) || [];
        for (var i = 0; i < cands.length; i++) {
          var id = cands[i].slice(1, -1);
          if (byId[id]) return byId[id];
        }
        return null;
      }

      var entries = cards.map(function (card) {
        var order = cardOrder(card);
        var cleanOrder = order
          ? (cleanById[String(order.id)] || order) : null;
        return { card: card, order: cleanOrder,
          /* v415: a card whose order the cleaned source
             collapsed (anonymous companion / test) stays
             visible in the log but must not count in the
             day header, or header and board disagree
             (live v414: header 3/$135.41 vs board 2/$84.42) */
          counted: !!(order &&
            cleanById[String(order.id)]),
          doneSeg: !!card.closest('.synergy-oc-done-wrap392'),
          visible: !card.classList
            .contains('synergy-card-hidden57') };
      });

      /* 7+32 badges under the name */
      entries.forEach(function (e) {
        e.card.__v361done = true;
        var row = e.card.querySelector('.synergy-oc392');
        var main = row && row.querySelector('.synergy-oc-main392');
        if (!main || !e.order) return;
        var age = isTest(e.order) ? null : ageText(e.order, today);
        var ageEl = main.querySelector('.synergy-age361');
        if (age) {
          if (!ageEl) {
            ageEl = document.createElement('span');
            ageEl.className =
              'synergy-log-badge361 synergy-age361';
            main.appendChild(ageEl);
          }
          ageEl.classList.toggle('old', !!age.old);
          if (ageEl.textContent !== age.text) {
            ageEl.textContent = age.text;
          }
        } else if (ageEl) { ageEl.remove(); }

        var k = namedKey(e.order);
        var life = (!isTest(e.order) && k) ? lifetime[k] : null;
        var lifeEl = main.querySelector('.synergy-life361');
        if (life && life.count > 0) {
          var lifeText = '💰 مجموع طلباته بالسجل: $' +
            life.sum.toFixed(2) + ' من ' +
            plural(life.count, 'طلب واحد', 'طلبين', 'طلبات');
          if (!lifeEl) {
            lifeEl = document.createElement('span');
            lifeEl.className =
              'synergy-log-badge361 synergy-life361';
            main.appendChild(lifeEl);
          }
          if (lifeEl.textContent !== lifeText) {
            lifeEl.textContent = lifeText;
          }
        } else if (lifeEl) { lifeEl.remove(); }
      });

      /* 8) day headers in DOM order, per pending/done
         segment; no card moves, search/status untouched.
         Counts cover every rendered card of the segment-day
         (pagination-hidden included), header sits above the
         first visible card of that segment-day. */
      var segments = {};
      entries.forEach(function (e) {
        if (!e.order) return;
        var day = damascusDay(orderTs(e.order));
        var key = (e.doneSeg ? 'done' : 'pending') + '|' + day;
        if (!segments[key]) {
          segments[key] = { day: day, count: 0, sum: 0,
            firstVisible: null };
        }
        if (e.counted) {
          segments[key].count++;
          segments[key].sum += Number(e.order.totalUSD) || 0;
        }
        if (e.visible && !segments[key].firstVisible) {
          segments[key].firstVisible = e.card;
        }
      });
      var wanted = {};
      Object.keys(segments).forEach(function (key) {
        var seg = segments[key];
        if (!seg.firstVisible) return;
        wanted[key] = '📅 ' + dayLabel(seg.day, today) +
          (dayDiff(today, seg.day) > 1 ? '' : ' ' + seg.day) +
          ' — ' + plural(seg.count, 'طلب واحد', 'طلبين',
            'طلبات') + ' · $' + seg.sum.toFixed(2);
      });
      list.querySelectorAll('.synergy-day-head361')
        .forEach(function (head) {
          var key = head.__dayKey361;
          var anchor = key && segments[key] &&
            segments[key].firstVisible;
          if (!key || !(key in wanted) || !anchor ||
              head.nextElementSibling !== anchor) {
            head.remove();
          }
        });
      Object.keys(wanted).forEach(function (key) {
        var anchor = segments[key].firstVisible;
        var prev = anchor.previousElementSibling;
        var head = (prev && prev.classList &&
            prev.classList.contains('synergy-day-head361') &&
            prev.__dayKey361 === key) ? prev : null;
        if (!head) {
          head = document.createElement('div');
          head.className = 'synergy-day-head361';
          head.__dayKey361 = key;
          anchor.parentNode.insertBefore(head, anchor);
        }
        if (head.textContent !== wanted[key]) {
          head.textContent = wanted[key];
        }
      });
      lastLogSig361 = sig;
    }

    var timer = null;
    function sync() {
      try {
        var modal = document.getElementById('orderHistoryModal');
        var summary = document.querySelector('.synergy-log-summary');
        if ((modal && modal.classList.contains('active')) ||
            summary) {
          var clean = cleanOrders();
          syncDashboard361(clean);
          syncLog361(clean);
        }
      } catch (_) {}
    }
    function queue() {
      if (timer) return;
      timer = setTimeout(function () { timer = null; sync(); }, 350);
    }
    try {
      new MutationObserver(queue).observe(document.documentElement, {
        childList: true, subtree: true, attributes: true,
        attributeFilter: ['class']
      });
    } catch (_) {}
    sync();
  } catch (_) { /* never break the storefront */ }
})();
/* === v361 batch end === */

/* === v370 owner «شوف مناسب» batch (previews 37,40,43,45,47,
   50,53,56,57,60,64; #43/#47/#50 prep toggle/broken-box/
   WhatsApp share are in the v59 prep list above, its one
   source). Rep only throughout; customer sees none of it.
   37) customer note under the name in the log row.
   40) today's pending names+amounts on the dashboard, tap
       opens that order in the log.
   45) today's orders without a phone on the dashboard.
   53) pending order containing a now-hidden item warning.
   56) sort log biggest-amount first, tap again = newest.
   57) possible-duplicate badge (same customer+amount <2h),
       warning only, nothing deleted/merged.
   60) catalog-health line (missing image/price/pack or all
       complete), tap lists the missing ones.
   64) «عالقة من مبارح وأقدم» filter chip in the log.
   Also v370: preview 24 per-piece-in-box line removed at
   the root by owner order — never re-add.
   Cleaned orders = v359 single source (tests/dupes out).
   No name/price/hidden/gate change; cart value still hidden
   from customers everywhere and kept for rep. === */
(function synergyV370() {
  try {
    if (window.__synergyV370) return;
    window.__synergyV370 = true;
    var style = document.createElement('style');
    style.id = 'synergyV370Style';
    style.textContent =
      'html body.customer-mode .synergy-dash370,' +
      'html body.customer-mode .synergy-log-tools370,' +
      'html body.customer-mode .synergy-note370,' +
      'html body.customer-mode .synergy-dup370' +
      '{display:none !important}' +
      '#orderHistoryModal .synergy-dash370{flex:1 1 100%;order:5;' +
      'display:flex;flex-direction:column;gap:6px;margin-top:6px}' +
      '#orderHistoryModal .synergy-dash370 .line{border-radius:12px;' +
      'padding:8px 11px;font-size:.86rem;font-weight:900;' +
      'line-height:1.6;text-align:right;width:100%;' +
      'box-sizing:border-box;font-family:inherit}' +
      '#orderHistoryModal .synergy-dash370 .pending-names{' +
      'background:rgba(245,158,11,.16);color:#92400e;' +
      'border:1px solid rgba(245,158,11,.5)}' +
      '#orderHistoryModal .synergy-dash370 .nophone{' +
      'background:rgba(234,88,12,.13);color:#9a3412;' +
      'border:1px solid rgba(234,88,12,.45)}' +
      '#orderHistoryModal .synergy-dash370 .hidden-pending{' +
      'background:rgba(220,38,38,.13);color:#b91c1c;' +
      'border:1px solid rgba(220,38,38,.5)}' +
      '#orderHistoryModal .synergy-dash370 .health-ok{' +
      'background:rgba(5,150,105,.13);color:#065f46;' +
      'border:1px solid rgba(5,150,105,.4)}' +
      '#orderHistoryModal .synergy-dash370 .health-bad{' +
      'background:rgba(220,38,38,.1);color:#b91c1c;' +
      'border:1px solid rgba(220,38,38,.45);cursor:pointer}' +
      '#orderHistoryModal .synergy-dash370 .health-list{' +
      'font-weight:700;font-size:.8rem;margin-top:4px}' +
      '#orderHistoryModal .synergy-chip370{display:inline-block;' +
      'margin:4px 2px 0;padding:5px 11px;border-radius:999px;' +
      'border:1px solid rgba(245,158,11,.65);background:#fff;' +
      'color:#92400e;font:inherit;font-size:.8rem;font-weight:900;' +
      'cursor:pointer;min-height:36px}' +
      'body.dark-theme #orderHistoryModal .synergy-dash370 .pending-names{color:#fcd34d}' +
      'body.dark-theme #orderHistoryModal .synergy-dash370 .nophone{color:#fdba74}' +
      'body.dark-theme #orderHistoryModal .synergy-dash370 .hidden-pending,' +
      'body.dark-theme #orderHistoryModal .synergy-dash370 .health-bad{color:#fca5a5}' +
      'body.dark-theme #orderHistoryModal .synergy-dash370 .health-ok{color:#6ee7b7}' +
      'body.dark-theme #orderHistoryModal .synergy-chip370' +
      '{background:transparent;color:#fcd34d}' +
      '#orderHistoryModal .synergy-log-tools370{order:3;' +
      'display:flex;flex-wrap:wrap;gap:8px;margin:0 0 8px;flex:none}' +
      '#orderHistoryModal .synergy-log-tools370 button{' +
      'flex:1 1 auto;min-height:40px;padding:6px 12px;' +
      'border-radius:12px;border:1px solid rgba(100,116,139,.45);' +
      'background:transparent;color:inherit;font:inherit;' +
      'font-size:.84rem;font-weight:900;cursor:pointer;' +
      'line-height:1.5;white-space:normal}' +
      '#orderHistoryModal .synergy-log-tools370 button.on{' +
      'background:#059669;border-color:#059669;color:#fff}' +
      '#orderHistoryModal .synergy-note370{display:block;' +
      'margin-top:4px;background:rgba(5,150,105,.12);' +
      'color:#065f46;border:1px solid rgba(5,150,105,.4);' +
      'border-radius:10px;padding:3px 9px;font-size:.76rem;' +
      'font-weight:800;line-height:1.55;white-space:normal;' +
      'overflow-wrap:anywhere}' +
      'body.dark-theme #orderHistoryModal .synergy-note370{color:#6ee7b7}' +
      '#orderHistoryModal .synergy-dup370{display:inline-block;' +
      'margin-top:4px;margin-inline-end:4px;' +
      'background:rgba(245,158,11,.2);color:#92400e;' +
      'border:1px solid rgba(245,158,11,.6);border-radius:999px;' +
      'padding:2px 9px;font-size:.72rem;font-weight:900;' +
      'line-height:1.4;white-space:normal}' +
      'body.dark-theme #orderHistoryModal .synergy-dup370{color:#fcd34d}' +
      '#orderHistoryListContainer .synergy-hidden370{display:none !important}' +
      '#orderHistoryListContainer.synergy-oldfilter370 ' +
      '.synergy-oc-done-wrap392,' +
      '#orderHistoryListContainer.synergy-oldfilter370 ' +
      '.synergy-day-head361,' +
      '#orderHistoryListContainer.synergy-todayfilter390 ' +
      '.synergy-day-head361,' +
      '#orderHistoryListContainer.synergy-todayfilter390 ' +
      '.synergy-oc-sep392,' +
      '#orderHistoryListContainer.synergy-pendingfilter416 ' +
      '.synergy-oc-done-wrap392,' +
      '#orderHistoryListContainer.synergy-pendingfilter416 ' +
      '.synergy-day-head361{display:none !important}' +
      '#orderHistoryListContainer .synergy-sort370-hide{display:none !important}';
    (document.head || document.documentElement).appendChild(style);

    function isRep() {
      try {
        return typeof isCustomerMode !== 'undefined' &&
          isCustomerMode === false &&
          !(document.body &&
            document.body.classList.contains('customer-mode'));
      } catch (_) { return false; }
    }
    function products() {
      try {
        return (typeof currentProducts !== 'undefined' &&
          Array.isArray(currentProducts)) ? currentProducts : [];
      } catch (_) { return []; }
    }
    function plural(n, one, two, many) {
      return n === 1 ? one : n === 2 ? two : n + ' ' + many;
    }
    function cleanOrders() {
      return (typeof window.__synergyCleanOrders359 === 'function')
        ? window.__synergyCleanOrders359() : [];
    }
    function orderTs(o) {
      return (typeof window.__synergyOrderTs359 === 'function')
        ? window.__synergyOrderTs359(o) : 0;
    }
    function damascusDay(ts) {
      return (typeof window.__synergyDamascusDay359 === 'function')
        ? window.__synergyDamascusDay359(ts)
        : new Date(ts).toDateString();
    }
    function normName(name) {
      return (typeof window.__synergyNormName359 === 'function')
        ? window.__synergyNormName359(name)
        : String(name || '').trim().toLowerCase();
    }
    function namedKey(o) {
      var k = normName(o && o.name);
      return (!k || k === 'زبون بدون اسم') ? '' : k;
    }
    function isTest(o) {
      return /^طلب\s+#32[13](\s|$)/.test(normName(o && o.name));
    }
    function rawOrders() {
      try {
        return (typeof ordersHistoryList !== 'undefined' &&
          Array.isArray(ordersHistoryList))
          ? ordersHistoryList : [];
      } catch (_) { return []; }
    }
    function dayDiff(a, b) {
      return Math.round((Date.parse(a + 'T00:00:00Z') -
        Date.parse(b + 'T00:00:00Z')) / 86400000);
    }
    function displayName(o) {
      return String((o && o.name) || '')
        .replace(/^[^\p{L}\p{N}]+/u, '').trim() || 'زبون';
    }
    function timeLabel(ts) {
      try {
        return new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Asia/Damascus', hour: '2-digit',
          minute: '2-digit', hour12: false
        }).format(new Date(ts));
      } catch (_) { return ''; }
    }
    function phoneOf(o) {
      if (typeof window.__synergyPhoneOf359 === 'function') {
        return window.__synergyPhoneOf359(o);
      }
      var raw = String((o && (o._syncPhone || o.phone ||
        o.customer_phone)) || '').replace(/[^\d]/g, '');
      return raw.length >= 9 ? { wa: raw, label: raw } : null;
    }
    function cardOrder(card, byId) {
      var onclicks = [];
      card.querySelectorAll('[onclick]').forEach(function (el) {
        onclicks.push(el.getAttribute('onclick') || '');
      });
      var cands = onclicks.join(' ').match(/'([^']{3,90})'/g) || [];
      for (var i = 0; i < cands.length; i++) {
        var id = cands[i].slice(1, -1);
        if (byId[id]) return byId[id];
      }
      return null;
    }
    function maps(clean) {
      var byId = {}, cleanById = {};
      rawOrders().forEach(function (o) {
        if (o && o.id != null) byId[String(o.id)] = o;
      });
      clean.forEach(function (o) {
        if (o && o.id != null) cleanById[String(o.id)] = o;
      });
      return { byId: byId, cleanById: cleanById };
    }

    var sortAmount = false, oldFilter = false, todayFilter = false,
      pendingFilter416 = false,
      healthOpen = false;

    /* ---------- 40) open an order from a dashboard chip */
    function openOrder(id, name, retry) {
      var list = document.getElementById('orderHistoryListContainer');
      if (!list) return;
      var m = maps(cleanOrders());
      var cards = list.querySelectorAll('.history-card');
      for (var i = 0; i < cards.length; i++) {
        var o = cardOrder(cards[i], m.byId);
        if (o && String(o.id) === String(id)) {
          if (oldFilter || todayFilter || pendingFilter416) {
            oldFilter = false; todayFilter = false;
            pendingFilter416 = false;
            syncTools(); applySortFilter();
          }
          cards[i].classList.remove('synergy-hidden370');
          cards[i].classList.remove('synergy-card-hidden57');
          cards[i].classList.add('synergy-expanded');
          cards[i].scrollIntoView({ block: 'center' });
          return;
        }
      }
      if (!retry) {
        var search = document.getElementById(
          'orderHistorySearchInput');
        if (search && name) {
          search.value = name;
          search.dispatchEvent(new Event('input',
            { bubbles: true }));
          setTimeout(function () {
            openOrder(id, name, true);
          }, 500);
        }
      }
    }

    /* ---------- 40+45+53+60) dashboard lines, rep only */
    function syncDashboard370(clean) {
      var boxes = document.querySelectorAll(
        '#orderHistoryModal .synergy-log-summary');
      /* v373: one board only — the rep-panel summary used to
         get its own duplicate dashboard hosts, whose stale
         lines polluted the page text beside the modal board. */
      document.querySelectorAll('.synergy-dash370').forEach(
        function (h) {
          if (!h.closest('#orderHistoryModal')) h.remove();
        });
      if (!isRep()) {
        boxes.forEach(function (box) {
          var old = box.querySelector('.synergy-dash370');
          if (old) old.remove();
        });
        return;
      }
      if (!boxes.length) return;
      var today = damascusDay(Date.now());
      var todays = clean.filter(function (o) {
        return damascusDay(orderTs(o)) === today;
      });
      var lines = [];

      /* 40 pending names today */
      var pendingToday = todays.filter(function (o) {
        return !o.isCompleted;
      });
      if (pendingToday.length) {
        lines.push({ cls: 'pending-names', chips: pendingToday,
          text: '⏳ لسا ما تم طلبن اليوم: ' +
            plural(pendingToday.length, 'طلب واحد', 'طلبين',
              'طلبات') + ' — كبسة الاسم بتفتح طلبيته' });
      }

      /* 45 no phone today */
      var noPhone = todays.filter(function (o) {
        return !phoneOf(o);
      });
      if (todays.length && noPhone.length) {
        lines.push({ cls: 'nophone', text:
          '📵 طلبات اليوم بلا رقم هاتف: ' + noPhone.length +
          ' من ' + todays.length + ' — أولهم: ' +
          displayName(noPhone[0]) });
      }

      /* 53 hidden item in a pending order (any day) */
      var hiddenById = {}, hiddenByName = {};
      products().forEach(function (p) {
        if (!p || !p.isHidden) return;
        hiddenById[String(p.id)] = p;
        var n = String(p.name || '').trim();
        if (n) hiddenByName[n] = p;
      });
      var hiddenHits = [];
      clean.forEach(function (o) {
        if (o.isCompleted) return;
        (Array.isArray(o.items) ? o.items : []).forEach(
          function (i) {
            var name = String((i && i.name) || '').trim();
            var p = (i && i.id != null &&
                hiddenById[String(i.id)]) || hiddenByName[name];
            if (!p) return;
            var q = Number(i &&
              (i.orderedQty != null ? i.orderedQty : i.qty)) || 0;
            hiddenHits.push(displayName(o) + ': ' + name +
              (q > 0 ? ' ×' + q : ''));
          });
      });
      if (hiddenHits.length) {
        lines.push({ cls: 'hidden-pending', text:
          '🙈 انتبه: طلبية قيد الانتظار فيها مادة صارت مخفية — ' +
          hiddenHits.slice(0, 5).join(' · ') +
          (hiddenHits.length > 5
            ? ' · وغيرها ' + (hiddenHits.length - 5) : '') });
      }

      /* 60 catalog health over visible products */
      var visible = products().filter(function (p) {
        return p && !p.isHidden;
      });
      if (visible.length) {
        var bad = [];
        visible.forEach(function (p) {
          var miss = [];
          if (!String(p.image || '').trim()) miss.push('بلا صورة');
          var unit = Number(p.unitPriceUSD) ||
            Number(p.priceUSD) || 0;
          var boxPrice = Number(p.customBoxPriceUSD) ||
            Number(p.priceBox) || Number(p.boxPriceUSD) || 0;
          if (!(unit > 0)) miss.push('بلا سعر قطعة');
          if (!(boxPrice > 0) && !(unit > 0)) {
            miss.push('بلا سعر علبة');
          }
          var packQty = Number(p.customBoxQty) ||
            Number(p.piecesBox) || 0;
          if (!String(p.pack || '').trim() && !(packQty > 0)) {
            miss.push('تعبئتها فاضية');
          }
          if (miss.length) {
            bad.push(String(p.name || p.id) +
              ' (' + miss.join('، ') + ')');
          }
        });
        if (!bad.length) {
          lines.push({ cls: 'health-ok', text:
            '🩺 صحة الكتالوج: ' + visible.length +
            ' مادة كاملة ✓' });
        } else {
          lines.push({ cls: 'health-bad', health: bad, text:
            '🩺 صحة الكتالوج: ' +
            plural(bad.length, 'مادة ناقصة', 'مادتين ناقصين',
              'مواد ناقصة') + ' — كبسة بتبيّنهن' });
        }
      }

      boxes.forEach(function (box) {
        var host = box.querySelector('.synergy-dash370');
        if (!lines.length) { if (host) host.remove(); return; }
        if (!host) {
          host = document.createElement('div');
          host.className = 'synergy-dash370';
          box.appendChild(host);
          host.addEventListener('click', function (ev) {
            var chip = ev.target.closest &&
              ev.target.closest('.synergy-chip370');
            if (chip) {
              openOrder(chip.getAttribute('data-order-id'),
                chip.getAttribute('data-order-name'));
              return;
            }
            if (ev.target.closest &&
                ev.target.closest('.health-bad')) {
              healthOpen = !healthOpen;
              host.__sig370 = null;
              syncDashboard370(cleanOrders());
            }
          });
        }
        var sig = lines.map(function (l) {
          return l.cls + ':' + l.text + ':' +
            (l.chips ? l.chips.map(function (o) {
              return o.id;
            }).join(',') : '') +
            (l.health && healthOpen ? ':open:' +
              l.health.join(',') : '');
        }).join('|');
        if (host.__sig370 === sig) return;
        host.__sig370 = sig;
        host.innerHTML = '';
        lines.forEach(function (l) {
          var div = document.createElement('div');
          div.className = 'line ' + l.cls;
          var span = document.createElement('span');
          span.textContent = l.text;
          div.appendChild(span);
          if (l.chips) {
            div.appendChild(document.createElement('br'));
            l.chips.forEach(function (o) {
              var chip = document.createElement('button');
              chip.type = 'button';
              chip.className = 'synergy-chip370';
              chip.setAttribute('data-order-id', String(o.id));
              chip.setAttribute('data-order-name',
                displayName(o));
              chip.textContent = displayName(o) + ' · $' +
                (Number(o.totalUSD) || 0).toFixed(2);
              div.appendChild(chip);
            });
          }
          if (l.health && healthOpen) {
            var list = document.createElement('div');
            list.className = 'health-list';
            list.textContent = l.health.join(' · ');
            div.appendChild(list);
          }
          host.appendChild(div);
        });
      });
    }

    /* ---------- 56+64) log toolbar, rep only */
    function oldPendingCount(clean, today) {
      return clean.filter(function (o) {
        return !o.isCompleted &&
          dayDiff(today, damascusDay(orderTs(o))) >= 1;
      }).length;
    }
    function syncTools(clean) {
      var modal = document.getElementById('orderHistoryModal');
      if (!modal) return;
      var tools = modal.querySelector('.synergy-log-tools370');
      if (!isRep() || !modal.classList.contains('active')) {
        if (tools && !isRep()) tools.remove();
        return;
      }
      var today = damascusDay(Date.now());
      var cleanList = clean || cleanOrders();
      var oldCount = oldPendingCount(cleanList, today);
      var todayCount = cleanList.filter(function (o) {
        return damascusDay(orderTs(o)) === today;
      }).length;
      if (!oldCount && oldFilter) oldFilter = false;
      if (!todayCount && todayFilter) todayFilter = false;
      /* v416 preview 95: pending-only chip, same toolbar */
      var pendingCount416 = cleanList.filter(function (o) {
        return !o.isCompleted;
      }).length;
      if (!pendingCount416 && pendingFilter416) {
        pendingFilter416 = false;
      }
      if (!tools) {
        tools = document.createElement('div');
        tools.className = 'synergy-log-tools370';
        var sortBtn = document.createElement('button');
        sortBtn.type = 'button';
        sortBtn.className = 'synergy-sort370';
        sortBtn.addEventListener('click', function () {
          sortAmount = !sortAmount;
          syncTools();
          applySortFilter();
        });
        var oldBtn = document.createElement('button');
        oldBtn.type = 'button';
        oldBtn.className = 'synergy-old370';
        oldBtn.addEventListener('click', function () {
          oldFilter = !oldFilter;
          if (oldFilter) todayFilter = false;
          syncTools();
          applySortFilter();
        });
        /* 75 «اليوم بس» chip, same toolbar, composes with
           search + company filter (their hiding is separate) */
        var todayBtn = document.createElement('button');
        todayBtn.type = 'button';
        todayBtn.className = 'synergy-today390';
        todayBtn.addEventListener('click', function () {
          todayFilter = !todayFilter;
          if (todayFilter) oldFilter = false;
          syncTools();
          applySortFilter();
        });
        var pendingBtn416 = document.createElement('button');
        pendingBtn416.type = 'button';
        pendingBtn416.className = 'synergy-pending416';
        pendingBtn416.addEventListener('click', function () {
          pendingFilter416 = !pendingFilter416;
          syncTools();
          applySortFilter();
        });
        tools.appendChild(sortBtn);
        tools.appendChild(pendingBtn416);
        tools.appendChild(todayBtn);
        tools.appendChild(oldBtn);
      }
      /* sit after the prep box, before the scrolling body */
      var box = modal.querySelector('.modal-box,.modal-content') ||
        modal;
      var body = box.querySelector('.modal-body-content');
      var prep = box.querySelector(':scope > .synergy-prep');
      var anchor = prep ? prep.nextSibling : body;
      if (tools.parentNode !== box ||
          tools.nextSibling !== anchor) {
        if (anchor) box.insertBefore(tools, anchor);
        else box.appendChild(tools);
      }
      var sb = tools.querySelector('.synergy-sort370');
      var sbText = sortAmount
        ? '💵 الأكبر مبلغًا أولًا ✓ — كبسة بترجع للأحدث'
        : '💵 الأكبر مبلغًا أولًا';
      if (sb.textContent !== sbText) sb.textContent = sbText;
      sb.classList.toggle('on', sortAmount);
      var ob = tools.querySelector('.synergy-old370');
      var obText = oldFilter
        ? 'الكل — رجّع كل الطلبات'
        : '⏳ عالقة من مبارح وأقدم (' + oldCount + ')';
      if (ob.textContent !== obText) ob.textContent = obText;
      ob.classList.toggle('on', oldFilter);
      ob.style.display = (oldCount || oldFilter) ? '' : 'none';
      var pb416 = tools.querySelector('.synergy-pending416');
      if (pb416) {
        var pbText416 = pendingFilter416
          ? 'الكل — رجّع كل الطلبات'
          : '⏳ المعلّقة بس (' + pendingCount416 + ')';
        if (pb416.textContent !== pbText416) {
          pb416.textContent = pbText416;
        }
        pb416.classList.toggle('on', pendingFilter416);
        pb416.style.display =
          (pendingCount416 || pendingFilter416) ? '' : 'none';
      }
      var tb = tools.querySelector('.synergy-today390');
      if (tb) {
        var tbText = todayFilter
          ? 'الكل — رجّع كل الطلبات'
          : '📅 اليوم بس (' + todayCount + ')';
        if (tb.textContent !== tbText) tb.textContent = tbText;
        tb.classList.toggle('on', todayFilter);
        tb.style.display =
          (todayCount || todayFilter) ? '' : 'none';
      }
    }

    function restoreSort(list) {
      var container = list.querySelector(
        ':scope > .synergy-sort370-box');
      if (!container) return;
      Array.prototype.slice.call(
        container.querySelectorAll('.history-card'))
        .forEach(function (card) {
          var parent = card.__origParent370;
          var next = card.__origNext370;
          if (parent && document.contains(parent)) {
            if (next && next.parentNode === parent) {
              parent.insertBefore(card, next);
            } else { parent.appendChild(card); }
          }
          card.__v361done = false;
        });
      container.remove();
      Array.prototype.slice.call(list.children).forEach(
        function (el) {
          el.classList.remove('synergy-sort370-hide');
        });
      /* day headers re-place themselves via v361 */
      list.querySelectorAll('.synergy-day-head361')
        .forEach(function (h) { h.remove(); });
    }
    function applySortFilter() {
      var list = document.getElementById(
        'orderHistoryListContainer');
      if (!list) return;
      var clean = cleanOrders();
      var m = maps(clean);
      var today = damascusDay(Date.now());
      if (!sortAmount) restoreSort(list);
      var cards = Array.prototype.slice.call(
        list.querySelectorAll('.history-card'));
      var entries = cards.map(function (card) {
        var raw = cardOrder(card, m.byId);
        var o = raw
          ? (m.cleanById[String(raw.id)] || raw) : null;
        return { card: card, order: o,
          done: !!card.closest('.synergy-oc-done-wrap392') ||
            !!(o && o.isCompleted) };
      });
      /* 64 old-pending + 75 today-only filters (exclusive) */
      list.classList.toggle('synergy-oldfilter370', oldFilter);
      list.classList.toggle('synergy-todayfilter390',
        todayFilter);
      list.classList.toggle('synergy-pendingfilter416',
        pendingFilter416);
      entries.forEach(function (e) {
        var match = true;
        if (pendingFilter416) {
          match = !!(e.order && !e.order.isCompleted);
        }
        if (match && oldFilter) {
          match = !!(e.order && !e.order.isCompleted &&
            dayDiff(today, damascusDay(orderTs(e.order))) >= 1);
        }
        if (match && todayFilter) {
          match = !!(e.order &&
            damascusDay(orderTs(e.order)) === today);
        }
        e.card.classList.toggle('synergy-hidden370', !match);
      });
      /* 56 biggest amount first, pending then done */
      if (sortAmount) {
        var container = list.querySelector(
          ':scope > .synergy-sort370-box');
        var outside = entries.some(function (e) {
          return !container || !container.contains(e.card);
        });
        if (outside) {
          restoreSort(list);
          container = document.createElement('div');
          container.className = 'synergy-sort370-box';
          entries.forEach(function (e) {
            e.card.__origParent370 = e.card.parentNode;
            e.card.__origNext370 = e.card.nextSibling;
          });
          var sorted = entries.slice().sort(function (a, b) {
            if (a.done !== b.done) return a.done ? 1 : -1;
            var diff = (Number(b.order && b.order.totalUSD) || 0) -
              (Number(a.order && a.order.totalUSD) || 0);
            if (diff) return diff;
            return orderTs(b.order || {}) -
              orderTs(a.order || {});
          });
          var sepDone = false;
          sorted.forEach(function (e) {
            if (e.done && !sepDone) {
              sepDone = true;
              var sep = document.createElement('div');
              sep.className = 'synergy-oc-sep392';
              sep.textContent = '✅ تم الطلب';
              container.appendChild(sep);
            }
            container.appendChild(e.card);
          });
          list.insertBefore(container, list.firstChild);
          Array.prototype.slice.call(list.children).forEach(
            function (el) {
              if (el !== container) {
                el.classList.add('synergy-sort370-hide');
              }
            });
        }
      }
    }

    /* ---------- 37+57) note + duplicate badge in log rows */
    var lastLogSig370 = '';
    function syncLog370(clean) {
      var modal = document.getElementById('orderHistoryModal');
      if (!modal || !modal.classList.contains('active')) return;
      if (!isRep()) return;
      if (window.__synergyModalBusy &&
          window.__synergyModalBusy()) return;
      var list = document.getElementById(
        'orderHistoryListContainer');
      if (!list) return;
      var cards = list.querySelectorAll('.history-card');
      var search = document.getElementById(
        'orderHistorySearchInput');
      var sig = clean.length + '|' + cards.length + '|' +
        (search ? search.value : '') + '|' +
        (clean.length ? orderTs(clean[clean.length - 1]) : 0);
      var allDone = cards.length > 0;
      cards.forEach(function (card) {
        if (!card.__v370done) allDone = false;
      });
      if (sig === lastLogSig370 && allDone) return;
      var m = maps(clean);
      /* 57 previous same customer+amount within 2 hours */
      var prevByKey = {}, dupOf = {};
      clean.forEach(function (o) {
        var k = namedKey(o);
        if (!k || isTest(o)) return;
        var key = k + '|' +
          (Number(o.totalUSD) || 0).toFixed(2);
        var prev = prevByKey[key];
        if (prev && orderTs(o) - orderTs(prev) > 0 &&
            orderTs(o) - orderTs(prev) <= 2 * 3600000) {
          dupOf[String(o.id)] = prev;
        }
        prevByKey[key] = o;
      });
      cards.forEach(function (card) {
        var raw = cardOrder(card, m.byId);
        var row = card.querySelector('.synergy-oc392');
        var main = row && row.querySelector('.synergy-oc-main392');
        /* only done once the WhatsApp row exists (v345 race) */
        if (!raw || !main) return;
        card.__v370done = true;
        var order = m.cleanById[String(raw.id)] || raw;
        /* 37 customer note */
        var note = String(order.notes || order._syncNotes ||
          raw.notes || raw._syncNotes || '').trim();
        var noteEl = main.querySelector('.synergy-note370');
        if (note && !isTest(order)) {
          if (!noteEl) {
            noteEl = document.createElement('span');
            noteEl.className = 'synergy-note370';
            main.appendChild(noteEl);
          }
          var noteText = '📝 ملاحظة الزبون: ' + note;
          if (noteEl.textContent !== noteText) {
            noteEl.textContent = noteText;
          }
        } else if (noteEl) { noteEl.remove(); }
        /* 57 possible duplicate */
        var dup = dupOf[String(order.id)];
        var dupEl = main.querySelector('.synergy-dup370');
        if (dup) {
          if (!dupEl) {
            dupEl = document.createElement('span');
            dupEl.className = 'synergy-dup370';
            main.appendChild(dupEl);
          }
          var dupText = '⚠️ ممكن مكررة: نفس الزبون ونفس ' +
            'المبلغ ' + timeLabel(orderTs(dup));
          if (dupEl.textContent !== dupText) {
            dupEl.textContent = dupText;
          }
        } else if (dupEl) { dupEl.remove(); }
      });
      lastLogSig370 = sig;
    }

    var timer = null;
    function sync() {
      try {
        var modal = document.getElementById('orderHistoryModal');
        var summary = document.querySelector('.synergy-log-summary');
        if ((modal && modal.classList.contains('active')) ||
            summary) {
          var clean = cleanOrders();
          syncDashboard370(clean);
          syncTools(clean);
          if (modal && modal.classList.contains('active') &&
              isRep()) {
            syncLog370(clean);
            /* v391: todayFilter was missing here, so a list
               re-render (search/company/merge) rebuilt cards
               without the hide class and nothing re-applied
               «اليوم بس» — same single filter source as
               sort + old-pending now. */
            if (sortAmount || oldFilter || todayFilter ||
                pendingFilter416) {
              applySortFilter();
            }
          }
        }
      } catch (_) {}
    }
    function queue() {
      if (timer) return;
      timer = setTimeout(function () { timer = null; sync(); }, 350);
    }
    try {
      new MutationObserver(queue).observe(document.documentElement, {
        childList: true, subtree: true, attributes: true,
        attributeFilter: ['class']
      });
    } catch (_) {}
    sync();
    window.__synergyV370test = {
      sync: sync, applySortFilter: applySortFilter
    };
  } catch (_) { /* never break the storefront */ }
})();
/* === v370 batch end === */

/* === v371 owner «كمل» batch (previews 20,21,22,36,46,48,49,
   54,61; #22/#36/#46/#49 prep checklist/total-load/by-customer/
   most-boxes are in the v59 prep list, #54 names are in the
   v359 dashboard line — single sources). Rep only:
   20) order drafts: suspend a customer cart by name, work
       another, resume; draft auto-deletes after its send.
   21) new-order sound+vibration beside the toast, mute
       button on the dashboard (toast always stays).
   48) today done-percent bar on the dashboard.
   61) log filter chips by company with order counts;
       composes with v370 sort/old-pending hiding classes.
   No name/price/hidden/gate change; cart value still hidden
   from customers everywhere and kept for rep. === */
(function synergyV371() {
  try {
    if (window.__synergyV371) return;
    window.__synergyV371 = true;
    var style = document.createElement('style');
    style.id = 'synergyV371Style';
    style.textContent =
      'html body.customer-mode .synergy-dash371,' +
      'html body.customer-mode .synergy-company-chips371,' +
      'html body.customer-mode .synergy-drafts-bar371,' +
      'html body.customer-mode #synergyDrafts371' +
      '{display:none !important}' +
      '#orderHistoryModal .synergy-dash371{flex:1 1 100%;order:6;' +
      'display:flex;flex-direction:column;gap:6px;margin-top:6px}' +
      '#orderHistoryModal .synergy-dash371 .line{border-radius:12px;' +
      'padding:8px 11px;font-size:.86rem;font-weight:900;' +
      'line-height:1.6;background:rgba(5,150,105,.13);' +
      'color:#065f46;border:1px solid rgba(5,150,105,.4)}' +
      '#orderHistoryModal .synergy-dash371 .bar{height:10px;' +
      'border-radius:99px;background:rgba(148,163,184,.3);' +
      'margin-top:5px;overflow:hidden}' +
      '#orderHistoryModal .synergy-dash371 .bar>div{height:100%;' +
      'background:#059669;border-radius:99px}' +
      '#orderHistoryModal .synergy-mute371{border-radius:12px;' +
      'padding:8px 11px;font:inherit;font-size:.86rem;' +
      'font-weight:900;line-height:1.6;text-align:right;' +
      'width:100%;box-sizing:border-box;cursor:pointer;' +
      'background:transparent;color:inherit;' +
      'border:1px solid rgba(100,116,139,.45);min-height:42px}' +
      'body.dark-theme #orderHistoryModal .synergy-dash371 .line{color:#6ee7b7}' +
      '#orderHistoryModal .synergy-company-chips371{order:3;' +
      'display:flex;flex-wrap:wrap;gap:6px;margin:0 0 8px;flex:none}' +
      '#orderHistoryModal .synergy-company-chips371 button{' +
      'min-height:38px;padding:5px 12px;border-radius:999px;' +
      'border:1px solid rgba(100,116,139,.45);background:transparent;' +
      'color:inherit;font:inherit;font-size:.8rem;font-weight:900;' +
      'cursor:pointer;line-height:1.5}' +
      '#orderHistoryModal .synergy-company-chips371 button.on{' +
      'background:#059669;border-color:#059669;color:#fff}' +
      '#orderHistoryModal .synergy-drafts-bar371{order:3;' +
      'margin:0 0 8px;flex:none}' +
      '#orderHistoryModal .synergy-drafts-bar371 button{width:100%;' +
      'min-height:42px;border-radius:12px;' +
      'border:1px solid rgba(79,70,229,.5);' +
      'background:rgba(79,70,229,.1);color:inherit;font:inherit;' +
      'font-size:.88rem;font-weight:900;cursor:pointer}' +
      '#orderHistoryListContainer .synergy-hidden371{display:none !important}' +
      '#orderHistoryListContainer.synergy-companyfilter371 ' +
      '.synergy-day-head361{display:none !important}' +
      '#synergyDrafts371{position:fixed;inset:0;z-index:1300;' +
      'background:rgba(2,6,23,.55);display:flex;align-items:flex-end;' +
      'justify-content:center;direction:rtl}' +
      '#synergyDrafts371 .sheet{background:var(--bg-body,#fff);' +
      'color:var(--text-primary,#0f172a);width:min(520px,100vw);' +
      'max-height:88dvh;overflow-y:auto;border-radius:20px 20px 0 0;' +
      'padding:16px;box-sizing:border-box;' +
      'scrollbar-gutter:stable}' +
      '#synergyDrafts371 h3{margin:0 0 4px;font-size:1.05rem}' +
      '#synergyDrafts371 p{margin:0 0 12px;font-size:.82rem;opacity:.75;line-height:1.6}' +
      '#synergyDrafts371 input{width:100%;box-sizing:border-box;' +
      'min-height:46px;border-radius:12px;font:inherit;font-size:16px;' +
      'font-weight:700;padding:8px 12px;margin-bottom:8px;' +
      'border:1.5px solid rgba(100,116,139,.5);' +
      'background:transparent;color:inherit}' +
      '#synergyDrafts371 .draft{display:flex;align-items:center;' +
      'gap:8px;border:1px solid rgba(100,116,139,.35);' +
      'border-radius:14px;padding:10px;margin-bottom:8px}' +
      '#synergyDrafts371 .draft .info{flex:1;min-width:0;line-height:1.55}' +
      '#synergyDrafts371 .draft button{min-height:42px;' +
      'border-radius:11px;border:0;font:inherit;font-weight:900;' +
      'cursor:pointer;padding:6px 13px}' +
      '#synergyDrafts371 .resume{background:#059669;color:#fff}' +
      '#synergyDrafts371 .del{background:transparent;color:#dc2626;' +
      'border:1px solid rgba(220,38,38,.5) !important}' +
      '#synergyDrafts371 .suspend{width:100%;min-height:50px;' +
      'border:0;border-radius:14px;background:#4f46e5;color:#fff;' +
      'font:inherit;font-weight:900;cursor:pointer;margin-bottom:8px}' +
      '#synergyDrafts371 .close{width:100%;min-height:46px;' +
      'border-radius:14px;background:transparent;color:inherit;' +
      'border:1px solid rgba(100,116,139,.45);font:inherit;' +
      'font-weight:900;cursor:pointer}';
    (document.head || document.documentElement).appendChild(style);

    function isRep() {
      try {
        return typeof isCustomerMode !== 'undefined' &&
          isCustomerMode === false &&
          !(document.body &&
            document.body.classList.contains('customer-mode'));
      } catch (_) { return false; }
    }
    function products() {
      try {
        return (typeof currentProducts !== 'undefined' &&
          Array.isArray(currentProducts)) ? currentProducts : [];
      } catch (_) { return []; }
    }
    function plural(n, one, two, many) {
      return n === 1 ? one : n === 2 ? two : n + ' ' + many;
    }
    function cleanOrders() {
      return (typeof window.__synergyCleanOrders359 === 'function')
        ? window.__synergyCleanOrders359() : [];
    }
    function orderTs(o) {
      return (typeof window.__synergyOrderTs359 === 'function')
        ? window.__synergyOrderTs359(o) : 0;
    }
    function damascusDay(ts) {
      return (typeof window.__synergyDamascusDay359 === 'function')
        ? window.__synergyDamascusDay359(ts)
        : new Date(ts).toDateString();
    }
    function rawOrders() {
      try {
        return (typeof ordersHistoryList !== 'undefined' &&
          Array.isArray(ordersHistoryList))
          ? ordersHistoryList : [];
      } catch (_) { return []; }
    }
    function esc(s) {
      return String(s == null ? '' : s)
        .replace(/[&<>"']/g, function (c) {
          return { '&': '&amp;', '<': '&lt;', '>': '&gt;',
            '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    /* ---------- 21) new-order sound + vibration, mutable */
    var MUTE_KEY = 'synergy_new_order_muted_371';
    function muted() {
      try { return localStorage.getItem(MUTE_KEY) === '1'; }
      catch (_) { return false; }
    }
    window.__synergyNewOrderAlert371 = function () {
      if (!isRep() || muted()) return;
      try {
        if (navigator.vibrate) navigator.vibrate([140, 70, 140]);
      } catch (_) {}
      try {
        var AC = window.AudioContext ||
          window.webkitAudioContext;
        if (!AC) return;
        if (!window.__synergyAlertCtx371) {
          window.__synergyAlertCtx371 = new AC();
        }
        var ctx = window.__synergyAlertCtx371;
        if (ctx.state === 'suspended') ctx.resume();
        [880, 1174].forEach(function (freq, i) {
          var osc = ctx.createOscillator();
          var gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = freq;
          gain.gain.setValueAtTime(0.0001,
            ctx.currentTime + i * 0.18);
          gain.gain.exponentialRampToValueAtTime(0.22,
            ctx.currentTime + i * 0.18 + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.0001,
            ctx.currentTime + i * 0.18 + 0.16);
          osc.connect(gain).connect(ctx.destination);
          osc.start(ctx.currentTime + i * 0.18);
          osc.stop(ctx.currentTime + i * 0.18 + 0.18);
        });
      } catch (_) {}
    };

    /* ---------- 48) done-percent + 21 mute, dashboard */
    function syncDashboard371(clean) {
      var boxes = document.querySelectorAll(
        '#orderHistoryModal .synergy-log-summary');
      /* v373: one board only — the rep-panel summary used to
         get its own duplicate dashboard hosts, whose stale
         lines polluted the page text beside the modal board. */
      document.querySelectorAll('.synergy-dash371').forEach(
        function (h) {
          if (!h.closest('#orderHistoryModal')) h.remove();
        });
      if (!isRep()) {
        boxes.forEach(function (box) {
          var old = box.querySelector('.synergy-dash371');
          if (old) old.remove();
        });
        return;
      }
      if (!boxes.length) return;
      var today = damascusDay(Date.now());
      var todays = clean.filter(function (o) {
        return damascusDay(orderTs(o)) === today;
      });
      var done = todays.filter(function (o) {
        return o.isCompleted;
      }).length;
      var pct = todays.length
        ? Math.round(done * 100 / todays.length) : 0;
      boxes.forEach(function (box) {
        var host = box.querySelector('.synergy-dash371');
        if (!host) {
          host = document.createElement('div');
          host.className = 'synergy-dash371';
          box.appendChild(host);
        }
        var sig = todays.length + '|' + done + '|' +
          (muted() ? 'm' : 's');
        if (host.__sig371 === sig) return;
        host.__sig371 = sig;
        host.innerHTML = '';
        if (todays.length) {
          var line = document.createElement('div');
          line.className = 'line';
          var span = document.createElement('span');
          span.textContent = '✅ تم الطلب ' + done + ' من ' +
            plural(todays.length, 'طلبية وحدة', 'طلبيتين',
              'طلبية') + ' اليوم (' + pct + '%) · باقي ' +
            (todays.length - done) + ' قيد الانتظار';
          var bar = document.createElement('div');
          bar.className = 'bar';
          var fill = document.createElement('div');
          fill.style.width = pct + '%';
          bar.appendChild(fill);
          line.appendChild(span);
          line.appendChild(bar);
          host.appendChild(line);
        }
        var muteBtn = document.createElement('button');
        muteBtn.type = 'button';
        muteBtn.className = 'synergy-mute371';
        muteBtn.textContent = muted()
          ? '🔇 تنبيه الطلبية الجديدة: صوت واهتزاز مكتمين — كبسة للتشغيل'
          : '🔊 تنبيه الطلبية الجديدة: صوت واهتزاز شغالين — كبسة للكتم';
        muteBtn.addEventListener('click', function () {
          try {
            localStorage.setItem(MUTE_KEY, muted() ? '0' : '1');
          } catch (_) {}
          host.__sig371 = null;
          syncDashboard371(cleanOrders());
        });
        host.appendChild(muteBtn);
      });
    }

    /* ---------- 61) company filter chips in the log */
    var companyFilter = '';
    function brandOfItem(i, byId, byName) {
      var name = String((i && i.name) || '').trim();
      var p = (i && i.id != null && byId[String(i.id)]) ||
        byName[name] || null;
      return String((i && i.brand) ||
        (p && (p.brand || p.category)) || '').trim() || 'أخرى';
    }
    function companyCounts(clean) {
      var byId = {}, byName = {}, counts = {}, order = [];
      products().forEach(function (p) {
        if (!p) return;
        byId[String(p.id)] = p;
        var n = String(p.name || '').trim();
        if (n && !byName[n]) byName[n] = p;
        var b = String(p.brand || p.category || '').trim();
        if (b && order.indexOf(b) === -1) order.push(b);
      });
      clean.forEach(function (o) {
        var seen = {};
        (Array.isArray(o.items) ? o.items : []).forEach(
          function (i) {
            var q = Number(i &&
              (i.orderedQty != null ? i.orderedQty : i.qty)) || 0;
            if (q <= 0) return;
            var b = brandOfItem(i, byId, byName);
            if (!seen[b]) { seen[b] = 1; counts[b] =
              (counts[b] || 0) + 1; }
          });
      });
      var brands = Object.keys(counts).sort(function (a, b) {
        var ra = order.indexOf(a), rb = order.indexOf(b);
        return (ra === -1 ? 999 : ra) - (rb === -1 ? 999 : rb) ||
          a.localeCompare(b, 'ar');
      });
      return { brands: brands, counts: counts,
        byId: byId, byName: byName };
    }
    function applyCompanyFilter(clean) {
      var list = document.getElementById(
        'orderHistoryListContainer');
      if (!list) return;
      list.classList.toggle('synergy-companyfilter371',
        !!companyFilter);
      var m = companyCounts(clean);
      var byId = {};
      rawOrders().forEach(function (o) {
        if (o && o.id != null) byId[String(o.id)] = o;
      });
      list.querySelectorAll('.history-card').forEach(
        function (card) {
          if (!companyFilter) {
            card.classList.remove('synergy-hidden371');
            return;
          }
          var onclicks = [];
          card.querySelectorAll('[onclick]').forEach(
            function (el) {
              onclicks.push(el.getAttribute('onclick') || '');
            });
          var cands = onclicks.join(' ')
            .match(/'([^']{3,90})'/g) || [];
          var order = null;
          for (var i = 0; i < cands.length && !order; i++) {
            var id = cands[i].slice(1, -1);
            if (byId[id]) order = byId[id];
          }
          var match = !!order &&
            (Array.isArray(order.items) ? order.items : [])
              .some(function (i) {
                return brandOfItem(i, m.byId, m.byName) ===
                  companyFilter;
              });
          card.classList.toggle('synergy-hidden371', !match);
        });
    }
    function syncCompanyChips(clean) {
      var modal = document.getElementById('orderHistoryModal');
      if (!modal) return;
      var host = modal.querySelector('.synergy-company-chips371');
      if (!isRep() || !modal.classList.contains('active')) {
        if (host && !isRep()) host.remove();
        return;
      }
      var m = companyCounts(clean);
      if (companyFilter &&
          m.brands.indexOf(companyFilter) === -1) {
        companyFilter = '';
      }
      var box = modal.querySelector('.modal-box,.modal-content') ||
        modal;
      if (!host) {
        host = document.createElement('div');
        host.className = 'synergy-company-chips371';
        host.addEventListener('click', function (ev) {
          var btn = ev.target.closest &&
            ev.target.closest('button[data-company]');
          if (!btn) return;
          companyFilter = btn.getAttribute('data-company') || '';
          host.__sig371 = null;
          syncCompanyChips(cleanOrders());
          applyCompanyFilter(cleanOrders());
        });
      }
      var tools = box.querySelector('.synergy-log-tools370');
      var anchor = tools ? tools.nextSibling
        : box.querySelector('.modal-body-content');
      if (host.parentNode !== box || host.nextSibling !== anchor) {
        if (anchor) box.insertBefore(host, anchor);
        else box.appendChild(host);
      }
      var sig = m.brands.map(function (b) {
        return b + ':' + m.counts[b];
      }).join('|') + '|' + companyFilter;
      if (host.__sig371 === sig) return;
      host.__sig371 = sig;
      host.innerHTML = '';
      var all = document.createElement('button');
      all.type = 'button';
      all.setAttribute('data-company', '');
      all.textContent = 'الكل';
      all.classList.toggle('on', !companyFilter);
      host.appendChild(all);
      m.brands.forEach(function (b) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('data-company', b);
        btn.textContent = b + ' (' + m.counts[b] + ')';
        btn.classList.toggle('on', companyFilter === b);
        host.appendChild(btn);
      });
    }

    /* ---------- 20) rep order drafts */
    var DRAFTS_KEY = 'synergy_rep_drafts_371';
    var ACTIVE_KEY = 'synergy_rep_active_draft_371';
    var META_KEY = 'synergy_current_order_meta_v1';
    function loadDrafts() {
      try {
        var list = JSON.parse(
          localStorage.getItem(DRAFTS_KEY) || '[]');
        return Array.isArray(list) ? list : [];
      } catch (_) { return []; }
    }
    function saveDrafts(list) {
      try {
        localStorage.setItem(DRAFTS_KEY, JSON.stringify(list));
      } catch (_) {}
    }
    function activeDraftId() {
      try { return localStorage.getItem(ACTIVE_KEY) || ''; }
      catch (_) { return ''; }
    }
    function setActiveDraftId(id) {
      try {
        if (id) localStorage.setItem(ACTIVE_KEY, id);
        else localStorage.removeItem(ACTIVE_KEY);
      } catch (_) {}
    }
    function metaName() {
      try {
        var meta = JSON.parse(
          localStorage.getItem(META_KEY) || 'null');
        return (meta && typeof meta.name === 'string')
          ? meta.name.trim() : '';
      } catch (_) { return ''; }
    }
    function setMetaName(name) {
      try {
        var meta = {};
        try {
          meta = JSON.parse(
            localStorage.getItem(META_KEY) || '{}') || {};
        } catch (_) {}
        meta.name = name || '';
        if (!('editingId' in meta)) meta.editingId = null;
        localStorage.setItem(META_KEY, JSON.stringify(meta));
      } catch (_) {}
      try {
        if (typeof currentOrderName !== 'undefined') {
          currentOrderName = name || '';
        }
      } catch (_) {}
    }
    function cartSnapshot() {
      return products().filter(function (p) {
        return p && Number(p.orderedQty) > 0;
      }).map(function (p) {
        return { id: p.id, orderedQty: Number(p.orderedQty) || 0,
          flavorQuantities: p.flavorQuantities
            ? JSON.parse(JSON.stringify(p.flavorQuantities)) : {},
          selectedFlavor: p.selectedFlavor || null,
          orderUnitMode: p.orderUnitMode || null };
      });
    }
    function cartTotalUSD() {
      return products().reduce(function (sum, p) {
        if (!p || !(Number(p.orderedQty) > 0)) return sum;
        try {
          if (typeof getProductOrderTotals === 'function') {
            return sum +
              (Number(getProductOrderTotals(p).lineUSD) || 0);
          }
        } catch (_) {}
        return sum + Number(p.orderedQty) *
          (Number(p.unitPriceUSD) || 0);
      }, 0);
    }
    function clearCart() {
      products().forEach(function (p) {
        p.orderedQty = 0;
        p.flavorQuantities = {};
      });
      refreshCart();
    }
    function refreshCart() {
      try {
        if (typeof saveOrders === 'function') saveOrders();
      } catch (_) {}
      try {
        if (typeof renderCatalog === 'function') renderCatalog();
      } catch (_) {}
      try {
        if (typeof updateHubTotals === 'function') {
          updateHubTotals();
        }
      } catch (_) {}
      try {
        if (typeof renderQuickCartDrawer === 'function') {
          renderQuickCartDrawer();
        }
      } catch (_) {}
    }
    function suspendCurrent(name) {
      var items = cartSnapshot();
      if (!items.length) return null;
      var draft = {
        id: 'draft_' + Date.now() + '_' +
          Math.floor(Math.random() * 100000),
        name: String(name || '').trim() || metaName() ||
          'زبون بدون اسم',
        at: Date.now(), items: items,
        totalUSD: cartTotalUSD(), count: items.length
      };
      var list = loadDrafts();
      list.unshift(draft);
      saveDrafts(list);
      return draft;
    }
    function resumeDraft(draft) {
      /* never lose the current cart: suspend it first */
      if (cartSnapshot().length) {
        suspendCurrent(metaName() || 'زبون بدون اسم');
      }
      var byId = {};
      products().forEach(function (p) { byId[String(p.id)] = p; });
      products().forEach(function (p) {
        p.orderedQty = 0;
        p.flavorQuantities = {};
      });
      (draft.items || []).forEach(function (it) {
        var p = byId[String(it.id)];
        if (!p) return;
        p.orderedQty = Number(it.orderedQty) || 0;
        p.flavorQuantities = it.flavorQuantities || {};
        if (it.selectedFlavor) p.selectedFlavor = it.selectedFlavor;
        if (it.orderUnitMode) p.orderUnitMode = it.orderUnitMode;
      });
      setMetaName(draft.name);
      setActiveDraftId(draft.id);
      refreshCart();
    }
    /* draft auto-deletes after its order is sent */
    (function wrapMarkAfterSend() {
      var orig = window.__synergyMarkAfterSend359;
      if (typeof orig !== 'function' || orig.__synergyV371) {
        setTimeout(wrapMarkAfterSend, 600);
        return;
      }
      var wrapped = function () {
        var out = orig.apply(this, arguments);
        try {
          var id = activeDraftId();
          if (id) {
            saveDrafts(loadDrafts().filter(function (d) {
              return String(d.id) !== String(id);
            }));
            setActiveDraftId('');
          }
        } catch (_) {}
        return out;
      };
      wrapped.__synergyV371 = true;
      window.__synergyMarkAfterSend359 = wrapped;
    })();

    function agoText(at) {
      var mins = Math.max(0,
        Math.floor((Date.now() - (Number(at) || 0)) / 60000));
      if (mins < 60) return 'معلّقة من ' +
        (mins <= 1 ? 'دقيقة' : mins + ' دقيقة');
      var hours = Math.floor(mins / 60);
      if (hours < 24) return 'معلّقة من ' +
        plural(hours, 'ساعة', 'ساعتين', 'ساعات');
      var days = Math.floor(hours / 24);
      return days === 1 ? 'معلّقة من مبارح'
        : 'معلّقة من ' + plural(days, 'يوم', 'يومين', 'أيام');
    }
    function closeDrafts() {
      var el = document.getElementById('synergyDrafts371');
      if (el) el.remove();
    }
    function openDrafts() {
      if (!isRep()) return;
      closeDrafts();
      var drafts = loadDrafts();
      var current = cartSnapshot();
      var overlay = document.createElement('div');
      overlay.id = 'synergyDrafts371';
      var rows = drafts.map(function (d) {
        return '<div class="draft"><div class="info"><b>' +
          esc(d.name) + '</b> · $' +
          (Number(d.totalUSD) || 0).toFixed(2) + '<br>' +
          plural(Number(d.count) || 0, 'مادة واحدة', 'مادتين',
            'مواد') + ' · ' + esc(agoText(d.at)) +
          (String(d.id) === activeDraftId()
            ? ' · عم تشتغل عليها هلق' : '') +
          '</div><button type="button" class="resume" ' +
          'data-resume="' + esc(d.id) + '">▶ كمّل هاي</button>' +
          '<button type="button" class="del" data-del="' +
          esc(d.id) + '">حذف</button></div>';
      }).join('');
      overlay.innerHTML = '<div class="sheet" role="dialog" ' +
        'aria-label="مسودات طلباتي"><h3>🗂️ مسودات طلباتي</h3>' +
        '<p>علّق سلة زبون، اشتغل لزبون تاني، وارجع كمّل — ' +
        'بلا ما تضيع ولا مادة. المسودة بتنمسح لحالها بعد ' +
        'ما تنبعت طلبيتها.</p>' +
        (current.length
          ? '<input id="synergyDraftName371" type="text" ' +
            'placeholder="اسم الزبون للسلة الحالية" value="' +
            esc(metaName()) + '">' +
            '<button type="button" class="suspend">' +
            '＋ علّق الحالية وبلّش طلبية جديدة (' +
            plural(current.length, 'مادة واحدة', 'مادتين',
              'مواد') + ' · $' + cartTotalUSD().toFixed(2) +
            ')</button>'
          : '<p>السلة الحالية فاضية — كمّل مسودة معلّقة:</p>') +
        (rows || '<p>ما في مسودات معلّقة بعد.</p>') +
        '<button type="button" class="close">سكّر</button></div>';
      document.body.appendChild(overlay);
      overlay.addEventListener('click', function (ev) {
        if (ev.target === overlay) { closeDrafts(); return; }
        var resume = ev.target.closest &&
          ev.target.closest('[data-resume]');
        var del = ev.target.closest &&
          ev.target.closest('[data-del]');
        if (resume) {
          var id = resume.getAttribute('data-resume');
          var draft = loadDrafts().filter(function (d) {
            return String(d.id) === String(id);
          })[0];
          if (draft) {
            resumeDraft(draft);
            closeDrafts();
            var modal = document.getElementById(
              'orderHistoryModal');
            if (modal) modal.classList.remove('active');
            try {
              if (typeof showToast === 'function') {
                showToast('🗂️ رجعت لمسودة ' + draft.name);
              }
            } catch (_) {}
            syncDraftsBar();
          }
          return;
        }
        if (del) {
          var delId = del.getAttribute('data-del');
          saveDrafts(loadDrafts().filter(function (d) {
            return String(d.id) !== String(delId);
          }));
          if (String(activeDraftId()) === String(delId)) {
            setActiveDraftId('');
          }
          openDrafts();
          syncDraftsBar();
          return;
        }
        if (ev.target.closest &&
            ev.target.closest('.suspend')) {
          var input = document.getElementById(
            'synergyDraftName371');
          var saved = suspendCurrent(
            input ? input.value : '');
          if (saved) {
            clearCart();
            setMetaName('');
            setActiveDraftId('');
            try {
              if (typeof showToast === 'function') {
                showToast('🗂️ تعلّقت مسودة ' + saved.name);
              }
            } catch (_) {}
          }
          openDrafts();
          syncDraftsBar();
          return;
        }
        if (ev.target.closest &&
            ev.target.closest('.close')) closeDrafts();
      });
    }
    function syncDraftsBar() {
      var modal = document.getElementById('orderHistoryModal');
      if (!modal) return;
      var bar = modal.querySelector('.synergy-drafts-bar371');
      if (!isRep() || !modal.classList.contains('active')) {
        if (bar && !isRep()) bar.remove();
        return;
      }
      var box = modal.querySelector('.modal-box,.modal-content') ||
        modal;
      if (!bar) {
        bar = document.createElement('div');
        bar.className = 'synergy-drafts-bar371';
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.addEventListener('click', openDrafts);
        bar.appendChild(btn);
      }
      var chips = box.querySelector('.synergy-company-chips371');
      var anchor = chips ? chips.nextSibling
        : box.querySelector('.modal-body-content');
      if (bar.parentNode !== box || bar.nextSibling !== anchor) {
        if (anchor) box.insertBefore(bar, anchor);
        else box.appendChild(bar);
      }
      var label = '🗂️ مسودات طلباتي (' + loadDrafts().length +
        ') — علّق سلة وارجع كمّلها';
      var btnEl = bar.querySelector('button');
      if (btnEl.textContent !== label) btnEl.textContent = label;
    }

    var timer = null;
    function sync() {
      try {
        var modal = document.getElementById('orderHistoryModal');
        var summary = document.querySelector('.synergy-log-summary');
        if ((modal && modal.classList.contains('active')) ||
            summary) {
          var clean = cleanOrders();
          syncDashboard371(clean);
          syncCompanyChips(clean);
          syncDraftsBar();
          if (modal && modal.classList.contains('active') &&
              isRep() && companyFilter) {
            applyCompanyFilter(clean);
          }
        }
      } catch (_) {}
    }
    function queue() {
      if (timer) return;
      timer = setTimeout(function () { timer = null; sync(); }, 350);
    }
    try {
      new MutationObserver(queue).observe(document.documentElement, {
        childList: true, subtree: true, attributes: true,
        attributeFilter: ['class']
      });
    } catch (_) {}
    sync();
    window.__synergyV371test = {
      sync: sync, openDrafts: openDrafts,
      loadDrafts: loadDrafts
    };
  } catch (_) { /* never break the storefront */ }
})();
/* === v371 batch end === */

/* === v386 share guard start === */
/* v386 root fix (owner «اي شي متداخل انهي من الجذر» /
   «مابدي ترقيع»): share/QR surfaces were created
   unconditionally by independent modules and merely hidden
   from customers by layered CSS + a late guard, so a footer
   surface could still show in customer mode (v385 live).
   One guard now OWNS every surface in the DOM: fail-closed
   unless rep mode is positively on, surfaces are DETACHED
   from the document for customers (nothing to show, tap or
   focus — no CSS hiding anywhere) and re-inserted at their
   original spot for the rep. Rep footer/end taps route
   through the header share control (one-session link),
   never the stopped plain link. */
(function synergyShareGuard386() {
  try {
    if (window.__synergyShareGuard386) return;
    var SURFACES = '#synergyShareBtn,#synergyQrBtn,' +
      '.synergy-end-share,.synergy-footer-share,' +
      '#synergyRepShare,#synergyRepShareRow,' +
      '#synergyQrOverlay';
    var detached = [];
    function isRep() {
      try {
        return typeof isCustomerMode !== 'undefined' &&
          isCustomerMode === false &&
          !document.body.classList.contains('customer-mode');
      } catch (_) { return false; }
    }
    function detach(el) {
      if (!el || !el.parentNode) return;
      detached.push({ el: el, parent: el.parentNode,
        next: el.nextSibling });
      el.parentNode.removeChild(el);
    }
    function restore() {
      var keep = [];
      detached.forEach(function (rec) {
        try {
          if (!rec.parent || !rec.parent.isConnected) {
            keep.push(rec); return;
          }
          if (rec.next && rec.next.parentNode === rec.parent) {
            rec.parent.insertBefore(rec.el, rec.next);
          } else {
            rec.parent.appendChild(rec.el);
          }
        } catch (_) { keep.push(rec); }
      });
      detached = keep;
    }
    /* v403 root fix: footer/end share kept showing for
       customers live on v401 although this guard detaches
       every surface — their creators added them
       unconditionally on retry intervals and this guard
       detached/restored them, so ownership was split and a
       recreated surface could sit attached in customer mode.
       Single owner now: the creators no longer add these
       surfaces at all; this guard creates them ONLY in rep
       mode (ensureShare403) and detaches them for customers.
       Fail-closed: no rep proof, no surface ever created. */
    function ensureShare403() {
      try {
        var row = document.querySelector(
          '#synergyContact .sc-actions');
        if (row && !row.querySelector('.synergy-footer-share')) {
          var share = document.createElement('button');
          share.type = 'button';
          share.className = 'synergy-footer-share';
          share.textContent = '🔗 شارك الكتالوج';
          share.setAttribute('aria-label', 'مشاركة الكتالوج');
          row.insertBefore(share, row.firstChild);
        }
        var actions = document.querySelector(
          '#synergyCatalogEnd .synergy-end-actions');
        if (actions &&
            !actions.querySelector('.synergy-end-share')) {
          var end = document.createElement('button');
          end.type = 'button';
          end.className = 'synergy-end-share';
          end.textContent = '📤 شارك الموقع';
          actions.appendChild(end);
        }
      } catch (_) {}
    }
    function sync() {
      try {
        if (isRep()) { restore(); ensureShare403(); return; }
        var overlay =
          document.getElementById('synergyQrOverlay');
        if (overlay) overlay.classList.remove('active');
        document.querySelectorAll(SURFACES).forEach(detach);
      } catch (_) {}
    }
    document.addEventListener('click', function (e) {
      try {
        var t = e.target && e.target.closest
          ? e.target.closest(SURFACES + ',#synergyQrShare,' +
              '#synergyQrDownload')
          : null;
        if (!t) return;
        if (!isRep()) {
          e.preventDefault();
          e.stopImmediatePropagation();
          sync();
          return;
        }
        if (t.classList.contains('synergy-footer-share') ||
            t.classList.contains('synergy-end-share')) {
          e.preventDefault();
          e.stopImmediatePropagation();
          var header =
            document.getElementById('synergyShareBtn');
          if (header && header !== t) header.click();
        }
      } catch (_) {}
    }, true);
    /* v396 root fix: footer share surfaces showed again in
       customer mode live on v395 although this guard detaches
       them. The observer watched document.body only, so a
       body/class swap outside that root (mode toggle +
       re-render in the same tick) could leave a recreated
       surface attached with no further mutation to catch it.
       One owner, wider root: observe the document element,
       re-sync after mutations settle, and on focus/return —
       a surface can never stay attached for a customer. */
    var settleTimer = null;
    function queueSync396() {
      sync();
      if (settleTimer) return;
      settleTimer = setTimeout(function () {
        settleTimer = null; sync();
      }, 60);
    }
    try {
      new MutationObserver(queueSync396).observe(
        document.documentElement, {
          childList: true, subtree: true,
          attributes: true, attributeFilter: ['class']
        });
    } catch (_) {}
    try {
      document.addEventListener(
        'visibilitychange', queueSync396);
      window.addEventListener('focus', queueSync396);
    } catch (_) {}
    sync();
    window.__synergyShareGuard386 = { sync: sync, isRep: isRep };
  } catch (_) { /* never break the storefront */ }
})();
/* === v386 share guard end === */

/* === v378 owner «فعل كل الاقتراحات» 2026-12-25: pending
   daily-dashboard previews 34,35,38,39,41,44,51,52,55,58,
   59,62,63,65,66,69 — rep only, expanded board only (the
   collapsed board stays headline + toggle + pending line,
   v376). Every line hides when it has no data. One cleaned
   source: v359 cleanOrders (content-fingerprint dedupe
   v372, tests #321/#323 out), Damascus days. Customer
   items 10/17/67/68 are NOT in this batch. No name/price/
   hidden/gate change; cart value still hidden from
   customers everywhere and kept for rep; share/QR stay
   behind the v377 guard. === */
(function synergyV378() {
  try {
    if (window.__synergyV378) return;
    window.__synergyV378 = true;

    /*378-compute-start*/
    function dash378Lines(clean, prods, now, rate) {
      var dayFmt = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Damascus', year: 'numeric',
        month: '2-digit', day: '2-digit' });
      var hourFmt = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Damascus', hour: '2-digit',
        hourCycle: 'h23' });
      var timeFmt = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Damascus', hour: '2-digit',
        minute: '2-digit', hour12: false });
      function day(ts) { return dayFmt.format(new Date(ts)); }
      function tsOf(o) {
        var t = Number(o && o.timestamp);
        if (t > 0) return t;
        var m = String((o && o.id) || '')
          .match(/^ord_(\d{13})/);
        if (m) return Number(m[1]);
        var p = Date.parse((o && o.createdAt) || '');
        return p > 0 ? p : 0;
      }
      function norm(s) {
        return String(s || '')
          .replace(/[^\p{L}\p{N}#\s]/gu, ' ')
          .replace(/\s+/g, ' ').trim().toLowerCase();
      }
      function namedKey(o) {
        var k = norm(o && o.name);
        return (!k || k === 'زبون بدون اسم') ? '' : k;
      }
      function disp(o) {
        return String((o && o.name) || '')
          .replace(/^[^\p{L}\p{N}]+/u, '').trim() || 'زبون';
      }
      function plural(n, one, two, many) {
        return n === 1 ? one : n === 2 ? two : n + ' ' + many;
      }
      function money(v) { return '$' + v.toFixed(2); }
      var today = day(now);
      function diff(dayStr) {
        return Math.round((Date.parse(today + 'T00:00:00Z') -
          Date.parse(dayStr + 'T00:00:00Z')) / 86400000);
      }
      var orders = (Array.isArray(clean) ? clean : [])
        .filter(function (o) { return o && tsOf(o) > 0; })
        .slice().sort(function (a, b) {
          return tsOf(a) - tsOf(b);
        });
      var todays = orders.filter(function (o) {
        return day(tsOf(o)) === today;
      });
      var visible = (Array.isArray(prods) ? prods : [])
        .filter(function (p) { return p && !p.isHidden; });
      var byId = {}, byName = {}, compOrder = [];
      visible.forEach(function (p) {
        byId[String(p.id)] = p;
        var n = String(p.name || '').trim();
        if (n && !byName[n]) byName[n] = p;
        var b = String(p.brand || p.category || '').trim();
        if (b && compOrder.indexOf(b) === -1) compOrder.push(b);
      });
      function itemsOf(o) {
        var out = [], seen = {};
        (Array.isArray(o && o.items) ? o.items : [])
          .forEach(function (i) {
            var q = Number(i &&
              (i.orderedQty != null ? i.orderedQty : i.qty)) || 0;
            var name = String((i && i.name) || '').trim();
            if (q <= 0 || (!name && !(i && i.id != null))) return;
            var p = (i && i.id != null &&
                byId[String(i.id)]) || byName[name] || null;
            var key = String(i && i.id != null ? i.id
              : norm(name));
            var brand = String((i && i.brand) ||
              (p && (p.brand || p.category)) || '').trim() ||
              'أخرى';
            if (!seen[key]) {
              seen[key] = 1;
              out.push({ key: key, name: name, brand: brand,
                qty: q, prod: p });
            }
          });
        return out;
      }
      function sumUSD(arr) {
        return arr.reduce(function (s, o) {
          return s + (Number(o.totalUSD) || 0);
        }, 0);
      }
      function capNames(list, cap) {
        return list.slice(0, cap).join(' · ') +
          (list.length > cap
            ? ' · وغيرهم ' + (list.length - cap) : '');
      }
      var lines = [];
      function push(n, text, extra) {
        var l = { n: n, text: text };
        if (extra) {
          Object.keys(extra).forEach(function (k) {
            l[k] = extra[k];
          });
        }
        lines.push(l);
      }

      /* 34 peak hour today, hidden under 3 orders */
      if (todays.length >= 3) {
        var hours = {};
        todays.forEach(function (o) {
          var h = Number(hourFmt.format(new Date(tsOf(o)))) % 24;
          hours[h] = (hours[h] || 0) + 1;
        });
        var peakH = -1, peakN = 0;
        Object.keys(hours).forEach(function (h) {
          h = Number(h);
          if (hours[h] > peakN ||
              (hours[h] === peakN && h < peakH)) {
            peakH = h; peakN = hours[h];
          }
        });
        var h12 = function (h) {
          var x = h % 12; return x === 0 ? 12 : x;
        };
        var period = peakH >= 5 && peakH < 12 ? 'الصبح'
          : peakH === 12 ? 'الظهر'
          : peakH > 12 && peakH < 17 ? 'بعد الظهر'
          : peakH >= 17 && peakH < 21 ? 'المسا'
          : peakH >= 21 ? 'الليل' : 'الفجر';
        push(34, '🕐 ساعة الذروة اليوم: ' + h12(peakH) + '–' +
          h12(peakH + 1) + ' ' + period + ' (' +
          plural(peakN, 'طلب واحد', 'طلبين', 'طلبات') + ')');
      }

      /* 35 companies with no order today, as chips */
      if (todays.length && compOrder.length) {
        var orderedComp = {};
        todays.forEach(function (o) {
          itemsOf(o).forEach(function (i) {
            orderedComp[i.brand] = 1;
          });
        });
        var missingComp = compOrder.filter(function (b) {
          return !orderedComp[b];
        });
        if (missingComp.length) {
          push(35, '🏭 شركات لسا ما إجاها طلب اليوم (' +
            missingComp.length + '):',
            { chips: missingComp });
        }
      }

      /* 38 biggest customer today (ordered 2+ times) */
      var custToday = {};
      todays.forEach(function (o) {
        var k = namedKey(o);
        if (!k) return;
        if (!custToday[k]) {
          custToday[k] = { name: disp(o), count: 0, sum: 0 };
        }
        custToday[k].count++;
        custToday[k].sum += Number(o.totalUSD) || 0;
        custToday[k].name = disp(o);
      });
      var repeaters = Object.keys(custToday).map(function (k) {
        return custToday[k];
      }).filter(function (c) { return c.count >= 2; })
        .sort(function (a, b) {
          return b.sum - a.sum || b.count - a.count ||
            a.name.localeCompare(b.name, 'ar');
        });
      if (repeaters.length) {
        var top38 = repeaters[0];
        push(38, '👑 أكبر زبون اليوم: ' + top38.name + ' — ' +
          money(top38.sum) + ' من ' +
          plural(top38.count, 'طلبية وحدة', 'طلبيتين',
            'طلبات'));
      }

      /* 39 distinct items ordered today of visible catalog */
      if (todays.length && visible.length) {
        var distinct = {};
        todays.forEach(function (o) {
          itemsOf(o).forEach(function (i) {
            distinct[i.key] = 1;
          });
        });
        var nd = Object.keys(distinct).length;
        if (nd) {
          push(39, '🧺 أصناف مختلفة انطلبت اليوم: ' + nd +
            ' مادة من أصل ' + visible.length);
        }
      }

      /* 41 smallest order today (3+ orders, under $30), tap
         opens it in the log */
      if (todays.length >= 3) {
        var smallest = todays.slice().sort(function (a, b) {
          return (Number(a.totalUSD) || 0) -
            (Number(b.totalUSD) || 0) || tsOf(a) - tsOf(b);
        })[0];
        var smallUSD = Number(smallest.totalUSD) || 0;
        if (smallUSD > 0 && smallUSD < 30) {
          push(41, '🐣 أصغر طلبية اليوم: ' + disp(smallest) +
            ' — ' + money(smallUSD) + ' · كبسة بتفتحها',
            { orderId: String(smallest.id),
              orderName: disp(smallest) });
        }
      }

      /* 44 last 7 days vs the 7 before, with percent */
      var last7 = orders.filter(function (o) {
        var d = diff(day(tsOf(o))); return d >= 0 && d < 7;
      });
      var prev7 = orders.filter(function (o) {
        var d = diff(day(tsOf(o))); return d >= 7 && d < 14;
      });
      if (last7.length) {
        var s7 = sumUSD(last7), sp7 = sumUSD(prev7);
        var t44 = '📈 آخر 7 أيام: ' + money(s7) + ' من ' +
          plural(last7.length, 'طلبية وحدة', 'طلبيتين',
            'طلبية');
        if (prev7.length && sp7 > 0) {
          var pct44 = Math.round((s7 - sp7) * 100 / sp7);
          t44 += ' · الأسبوع اللي قبله ' + money(sp7) +
            ' — ' + (pct44 > 0 ? 'طالع ' + pct44 + '%'
              : pct44 < 0 ? 'نازل ' + Math.abs(pct44) + '%'
              : 'نفسه');
        } else {
          t44 += ' · الأسبوع اللي قبله بلا طلبات بالسجل';
        }
        push(44, t44);
      }

      /* 51 stale visible items: not ordered for 14+ days */
      if (orders.length && visible.length) {
        var lastItemDay = {};
        orders.forEach(function (o) {
          var d = day(tsOf(o));
          itemsOf(o).forEach(function (i) {
            var pid = i.prod ? String(i.prod.id) : null;
            if (pid && (!lastItemDay[pid] ||
                d > lastItemDay[pid])) {
              lastItemDay[pid] = d;
            }
          });
        });
        var stale = visible.map(function (p) {
          var last = lastItemDay[String(p.id)];
          return { name: String(p.name || p.id),
            gap: last ? diff(last) : null };
        }).filter(function (x) {
          return x.gap === null || x.gap >= 14;
        }).sort(function (a, b) {
          var ga = a.gap === null ? 1e9 : a.gap;
          var gb = b.gap === null ? 1e9 : b.gap;
          return gb - ga || a.name.localeCompare(b.name, 'ar');
        });
        if (stale.length) {
          var old51 = stale[0];
          push(51, '💤 مواد ما انطلبت من 14 يوم: ' +
            plural(stale.length, 'مادة وحدة', 'مادتين',
              'مواد') + ' — أقدمها: ' + old51.name +
            (old51.gap === null
              ? ' (ما انطلبت أبدًا بالسجل)'
              : ' (آخر طلب قبل ' + old51.gap + ' يوم)'));
        }
      }

      /* 52 average items per order today + poorest order */
      var withItems = todays.map(function (o) {
        return { o: o, n: itemsOf(o).length };
      }).filter(function (x) { return x.n > 0; });
      if (withItems.length) {
        var avg52 = withItems.reduce(function (s, x) {
          return s + x.n;
        }, 0) / withItems.length;
        var poor = withItems.slice().sort(function (a, b) {
          return a.n - b.n ||
            (Number(a.o.totalUSD) || 0) -
              (Number(b.o.totalUSD) || 0) ||
            tsOf(a.o) - tsOf(b.o);
        })[0];
        push(52, '🧺 متوسط مواد الطلبية اليوم: ' +
          (Math.round(avg52 * 10) / 10) + ' مواد — أفقر ' +
          'طلبية: ' + disp(poor.o) + ' بـ' +
          plural(poor.n, 'مادة وحدة', 'مادتين', 'مواد'));
      }

      /* 55 today vs same weekday last week */
      var lastWeekDay = orders.filter(function (o) {
        return diff(day(tsOf(o))) === 7;
      });
      if (lastWeekDay.length) {
        var sToday = sumUSD(todays), sLW = sumUSD(lastWeekDay);
        var t55 = '📈 اليوم مقابل نفس اليوم الأسبوع الماضي: ' +
          money(sToday) + ' مقابل ' + money(sLW);
        if (sLW > 0) {
          var pct55 = Math.round((sToday - sLW) * 100 / sLW);
          t55 += ' (' + (pct55 > 0 ? '+' : '') + pct55 + '%)';
        }
        push(55, t55);
      }

      /* 58 returned today after 14+ days away */
      var prevDayByCust = {};
      orders.forEach(function (o) {
        var k = namedKey(o);
        if (!k) return;
        var d = day(tsOf(o));
        if (d < today && (!prevDayByCust[k] ||
            d > prevDayByCust[k])) {
          prevDayByCust[k] = d;
        }
      });
      var returned = [], returnedSeen = {};
      todays.forEach(function (o) {
        var k = namedKey(o);
        if (!k || returnedSeen[k]) return;
        var prev = prevDayByCust[k];
        if (prev && diff(prev) >= 14) {
          returnedSeen[k] = 1;
          returned.push({ name: disp(o), gap: diff(prev) });
        }
      });
      returned.sort(function (a, b) {
        return b.gap - a.gap ||
          a.name.localeCompare(b.name, 'ar');
      });
      if (returned.length) {
        push(58, '🔙 رجعوا اليوم بعد غياب: ' + capNames(
          returned.map(function (r) {
            return r.name + ' (آخر طلبية قبل ' + r.gap +
              ' يوم)';
          }), 5));
      }

      /* 59 today's orders from a single company only */
      var singleComp = [];
      todays.forEach(function (o) {
        var brands = {};
        itemsOf(o).forEach(function (i) {
          brands[i.brand] = 1;
        });
        var bs = Object.keys(brands);
        if (bs.length === 1) {
          singleComp.push(disp(o) + ' (' + bs[0] + ' فقط)');
        }
      });
      if (singleComp.length) {
        push(59, '🎯 من شركة وحدة بس اليوم: ' +
          capNames(singleComp, 6));
      }

      /* 62 first and last order today */
      if (todays.length) {
        var first = todays[0], last = todays[todays.length - 1];
        var minsAgo = Math.max(0,
          Math.floor((now - tsOf(last)) / 60000));
        var ago = minsAgo < 1 ? 'هلق'
          : minsAgo < 60 ? 'من ' + minsAgo + ' دقيقة'
          : 'من ' + plural(Math.floor(minsAgo / 60),
              'ساعة', 'ساعتين', 'ساعات');
        push(62, '🕐 أول طلبية اليوم ' +
          timeFmt.format(new Date(tsOf(first))) +
          ' · آخر طلبية ' +
          timeFmt.format(new Date(tsOf(last))) +
          ' (' + ago + ')');
      }

      /* 63 actual customers today + who ordered twice */
      var custKeys = Object.keys(custToday);
      if (custKeys.length) {
        var t63 = '👥 زباين اليوم: ' +
          plural(custKeys.length, 'زبون واحد', 'زبونين',
            'زباين') + ' من ' +
          plural(todays.length, 'طلبية وحدة', 'طلبيتين',
            'طلبات');
        if (repeaters.length) {
          t63 += ' — ' + capNames(repeaters.map(function (c) {
            return c.name + ' طلب ' + c.count + ' مرات';
          }), 4);
        }
        push(63, t63);
      }

      /* 65 single-item orders today */
      var singleItem = todays.filter(function (o) {
        return itemsOf(o).length === 1;
      });
      if (singleItem.length) {
        push(65, '🎯 طلبات بمادة وحدة بس اليوم: ' +
          singleItem.length + ' — ' + capNames(
            singleItem.map(disp), 6));
      }

      /* 66 big orders today over $100 */
      var big = todays.filter(function (o) {
        return (Number(o.totalUSD) || 0) > 100;
      });
      if (big.length) {
        push(66, '💰 طلبات كبيرة اليوم (فوق $100): ' +
          plural(big.length, 'طلبية وحدة', 'طلبيتين',
            'طلبات') + ' بمجموع ' + money(sumUSD(big)) +
          ' — ' + capNames(big.map(disp), 6));
      }

      /* 69 today's sales in SYP at the current rate (exact;
         the headline box only shows a shortened figure from
         the orders' stored rates) */
      var todayUSD = sumUSD(todays);
      if (todays.length && todayUSD > 0 && rate > 0) {
        push(69, '💵 مبيعات اليوم بالليرة ' +
          '(على سعر الصرف الحالي): ≈ ' +
          Math.round(todayUSD * rate)
            .toLocaleString('en-US') + '\nل.س');
      }

      /* 71 today's orders carrying a customer note, so a
         delivery/swap note is not lost before prep (rep only,
         expanded board; hides when none) */
      var noted = todays.filter(function (o) {
        return String(o.notes || o._syncNotes || '').trim();
      });
      if (noted.length) {
        push(71, '📝 طلبات اليوم اللي فيها ملاحظة: ' +
          noted.length + ' — ' +
          capNames(noted.map(disp), 6));
      }

      /* 100 (v416) today's genuinely anonymous orders
         (cleaned source already collapsed the anonymous
         twin of a named order, v414): name it before prep
         so it does not get lost; tap opens it in the log. */
      var anonToday416 = todays.filter(function (o) {
        return !namedKey(o);
      });
      if (anonToday416.length) {
        var anonFirst416 = anonToday416[0];
        push(100, '⚠️ طلبية اليوم بلا اسم: ' +
          plural(anonToday416.length, 'وحدة', 'تنتين',
            'طلبات') + ' — ' +
          money(sumUSD(anonToday416)) + ' (' +
          timeFmt.format(new Date(tsOf(anonFirst416))) +
          ') · كبسة بتفتحها بالسجل',
          { orderId: String(anonFirst416.id),
            orderName: disp(anonFirst416) });
      }

      return lines;
    }
    /*378-compute-end*/

    var style = document.createElement('style');
    style.id = 'synergyV378Style';
    style.textContent =
      'html body.customer-mode .synergy-dash378' +
      '{display:none !important}' +
      '#orderHistoryModal .synergy-dash378{flex:1 1 100%;' +
      'order:7;display:flex;flex-direction:column;gap:6px;' +
      'margin-top:6px}' +
      '#orderHistoryModal .synergy-dash378 .line{' +
      'white-space:pre-line;' +
      'border-radius:12px;padding:8px 11px;font-size:.86rem;' +
      'font-weight:900;line-height:1.6;text-align:right;' +
      'width:100%;box-sizing:border-box;font-family:inherit;' +
      'background:rgba(5,150,105,.13);color:#065f46;' +
      'border:1px solid rgba(5,150,105,.4)}' +
      'body.dark-theme #orderHistoryModal .synergy-dash378 ' +
      '.line{color:#6ee7b7}' +
      '#orderHistoryModal .synergy-dash378 .line-100{' +
      'background:rgba(245,158,11,.16);color:#92400e;' +
      'border-color:rgba(245,158,11,.55)}' +
      'body.dark-theme #orderHistoryModal .synergy-dash378 ' +
      '.line-100{color:#fcd34d}' +
      '#orderHistoryModal .synergy-dash378 button.line{' +
      'cursor:pointer}' +
      '#orderHistoryModal .synergy-chip378{display:inline-block;' +
      'margin:4px 2px 0;padding:5px 11px;border-radius:999px;' +
      'border:1px solid rgba(5,150,105,.5);' +
      'background:rgba(255,255,255,.55);color:inherit;' +
      'font-size:.8rem;font-weight:900;line-height:1.4}' +
      'body.dark-theme #orderHistoryModal .synergy-chip378' +
      '{background:transparent}';
    (document.head || document.documentElement)
      .appendChild(style);

    function isRep() {
      try {
        return typeof isCustomerMode !== 'undefined' &&
          isCustomerMode === false &&
          !(document.body &&
            document.body.classList.contains('customer-mode'));
      } catch (_) { return false; }
    }
    function cleanOrders() {
      return (typeof window.__synergyCleanOrders359 ===
          'function')
        ? window.__synergyCleanOrders359() : [];
    }
    function products() {
      try {
        return (typeof currentProducts !== 'undefined' &&
          Array.isArray(currentProducts)) ? currentProducts : [];
      } catch (_) { return []; }
    }
    function rawOrders() {
      try {
        return (typeof ordersHistoryList !== 'undefined' &&
          Array.isArray(ordersHistoryList))
          ? ordersHistoryList : [];
      } catch (_) { return []; }
    }
    function currentRate() {
      try {
        if (typeof window.__synergyRateValue === 'function') {
          return window.__synergyRateValue();
        }
      } catch (_) {}
      return 14600;
    }

    /* 41 tap opens the order in the log (same card lookup
       as the v370 pending chips) */
    function openOrder(id, name, retry) {
      var list = document.getElementById(
        'orderHistoryListContainer');
      if (!list) return;
      var byId = {};
      rawOrders().forEach(function (o) {
        if (o && o.id != null) byId[String(o.id)] = o;
      });
      var cards = list.querySelectorAll('.history-card');
      for (var i = 0; i < cards.length; i++) {
        var onclicks = [];
        cards[i].querySelectorAll('[onclick]').forEach(
          function (el) {
            onclicks.push(el.getAttribute('onclick') || '');
          });
        var cands = onclicks.join(' ')
          .match(/'([^']{3,90})'/g) || [];
        var found = null;
        for (var j = 0; j < cands.length && !found; j++) {
          var cid = cands[j].slice(1, -1);
          if (byId[cid]) found = byId[cid];
        }
        if (found && String(found.id) === String(id)) {
          cards[i].classList
            .remove('synergy-card-hidden57');
          cards[i].classList.add('synergy-expanded');
          cards[i].scrollIntoView({ block: 'center' });
          return;
        }
      }
      if (!retry) {
        var search = document.getElementById(
          'orderHistorySearchInput');
        if (search && name) {
          search.value = name;
          search.dispatchEvent(new Event('input',
            { bubbles: true }));
          setTimeout(function () {
            openOrder(id, name, true);
          }, 500);
        }
      }
    }

    function syncDashboard378(clean) {
      var boxes = document.querySelectorAll(
        '#orderHistoryModal .synergy-log-summary');
      document.querySelectorAll('.synergy-dash378').forEach(
        function (h) {
          if (!h.closest('#orderHistoryModal')) h.remove();
        });
      if (!isRep()) {
        boxes.forEach(function (box) {
          var old = box.querySelector('.synergy-dash378');
          if (old) old.remove();
        });
        return;
      }
      if (!boxes.length) return;
      var lines = dash378Lines(clean, products(), Date.now(),
        currentRate());
      boxes.forEach(function (box) {
        var host = box.querySelector('.synergy-dash378');
        if (!lines.length) {
          if (host) host.remove();
          return;
        }
        if (!host) {
          host = document.createElement('div');
          host.className = 'synergy-dash378';
          box.appendChild(host);
          host.addEventListener('click', function (ev) {
            var btn = ev.target.closest &&
              ev.target.closest('[data-order-id378]');
            if (btn) {
              openOrder(
                btn.getAttribute('data-order-id378'),
                btn.getAttribute('data-order-name378'));
            }
          });
        }
        var sig = lines.map(function (l) {
          return l.n + ':' + l.text + ':' +
            (l.chips ? l.chips.join(',') : '') + ':' +
            (l.orderId || '');
        }).join('|');
        if (host.__sig378 === sig) return;
        host.__sig378 = sig;
        host.innerHTML = '';
        lines.forEach(function (l) {
          var el = document.createElement(
            l.orderId ? 'button' : 'div');
          if (l.orderId) {
            el.type = 'button';
            el.setAttribute('data-order-id378', l.orderId);
            el.setAttribute('data-order-name378',
              l.orderName || '');
          }
          el.className = 'line line-' + l.n;
          var span = document.createElement('span');
          span.textContent = l.text;
          el.appendChild(span);
          if (l.chips && l.chips.length) {
            el.appendChild(document.createElement('br'));
            l.chips.forEach(function (c) {
              var chip = document.createElement('span');
              chip.className = 'synergy-chip378';
              chip.textContent = c;
              el.appendChild(chip);
            });
          }
          host.appendChild(el);
        });
      });
    }

    var timer = null;
    function sync() {
      try {
        var modal = document.getElementById(
          'orderHistoryModal');
        var summary = document.querySelector(
          '.synergy-log-summary');
        if ((modal && modal.classList.contains('active')) ||
            summary) {
          syncDashboard378(cleanOrders());
        }
      } catch (_) {}
    }
    function queue() {
      if (timer) return;
      timer = setTimeout(function () {
        timer = null; sync();
      }, 350);
    }
    try {
      new MutationObserver(queue).observe(
        document.documentElement, {
          childList: true, subtree: true, attributes: true,
          attributeFilter: ['class']
        });
    } catch (_) {}
    sync();
    window.__synergyDash378 = { lines: dash378Lines };
  } catch (_) { /* never break the storefront */ }
})();
/* === v378 dashboard batch end === */

/* === v379 preview 70 (owner «فعل كل الاقتراحات» batch,
   arrived after v378 pushed): log-search total, rep only.
   While searching the order log, one line under the search
   box: matching orders count + total + latest, from the
   v359 cleaned source (fingerprint dedupe, tests out),
   same match as the template filter (customer name, item
   name or brand) and same period filter, so the total
   reconciles with the rows shown. Clearing the search
   hides it. No order/price/hidden/gate change. === */
(function synergyV379() {
  try {
    if (window.__synergyV379) return;
    window.__synergyV379 = true;

    /* v419 root fix: ONE log-search matcher for the summary
       (here) and the visible list (v416 wrap below). Live
       v417: summary counted the query but the list never
       narrowed - the v392 card display rule out-specified
       the search-hide rule, and each side matched its own
       way. Matcher: name, order id/number, phone digits
       (4+), item name/brand. */
    function logSearchMatch419(o, query) {
      var q = String(query || '').trim().toLowerCase();
      if (!o || !q) return false;
      if (String(o.name || '').toLowerCase()
          .indexOf(q) !== -1) return true;
      var qNum = q.replace(/^#/, '');
      /* v420: order number lives in the name («طلب #322»,
         matched above); id substring matched any timestamp id
         containing the digits, inflating hits (live «322»
         counted 4). Id matches exactly only. */
      if (qNum && String(o.id == null ? '' : o.id)
          .toLowerCase() === qNum) return true;
      var core = function (s) {
        return String(s || '').replace(/[^0-9]/g, '')
          .replace(/^00963/, '').replace(/^963/, '')
          .replace(/^0/, '');
      };
      var qd = core(q);
      if (qd.length >= 4) {
        var ph = core(o._syncPhone || o.phone ||
          o.customer_phone || '');
        if (ph && ph.indexOf(qd) !== -1) return true;
      }
      return (Array.isArray(o.items) ? o.items : [])
        .some(function (i) {
          return String((i && i.name) || '')
              .toLowerCase().indexOf(q) !== -1 ||
            String((i && i.brand) || '')
              .toLowerCase().indexOf(q) !== -1;
        });
    }
    window.__synergyLogSearchMatch419 = logSearchMatch419;

    /*379-compute-start*/
    function searchTotal379(clean, query, now, period) {
      var q = String(query || '').trim().toLowerCase();
      if (!q) return null;
      var dayFmt = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Damascus', year: 'numeric',
        month: '2-digit', day: '2-digit' });
      function day(ts) { return dayFmt.format(new Date(ts)); }
      function tsOf(o) {
        var t = Number(o && o.timestamp);
        if (t > 0) return t;
        var m = String((o && o.id) || '')
          .match(/^ord_(\d{13})/);
        if (m) return Number(m[1]);
        var p = Date.parse((o && o.createdAt) || '');
        return p > 0 ? p : 0;
      }
      var today = day(now);
      var hits = (Array.isArray(clean) ? clean : [])
        .filter(function (o) {
          if (!o || !(tsOf(o) > 0)) return false;
          var d = day(tsOf(o));
          if (period === 'today' && d !== today) return false;
          if (period === 'this_month' &&
              d.slice(0, 7) !== today.slice(0, 7)) return false;
          return logSearchMatch419(o, q);
        })
        .sort(function (a, b) { return tsOf(a) - tsOf(b); });
      var sum = hits.reduce(function (s, o) {
        return s + (Number(o.totalUSD) || 0);
      }, 0);
      var lastLabel = '';
      if (hits.length) {
        var lastDay = day(tsOf(hits[hits.length - 1]));
        var gap = Math.round(
          (Date.parse(today + 'T00:00:00Z') -
            Date.parse(lastDay + 'T00:00:00Z')) / 86400000);
        lastLabel = gap <= 0 ? 'اليوم'
          : gap === 1 ? 'مبارح'
          : gap === 2 ? 'قبل يومين'
          : 'قبل ' + gap + ' يوم';
      }
      var plural = function (n, one, two, many) {
        return n === 1 ? one : n === 2 ? two : n + ' ' + many;
      };
      return {
        count: hits.length, sum: sum, lastLabel: lastLabel,
        text: '🔍 نتائج «' + String(query).trim() + '»: ' +
          (hits.length
            ? plural(hits.length, 'طلبية وحدة', 'طلبيتين',
                'طلبية') + ' · المجموع $' + sum.toFixed(2) +
              ' · آخرها ' + lastLabel
            : 'ما في طلبيات مطابقة')
      };
    }
    /*379-compute-end*/

    var style = document.createElement('style');
    style.id = 'synergyV379Style';
    style.textContent =
      'html body.customer-mode .synergy-search-total379' +
      '{display:none !important}' +
      '#orderHistoryModal .synergy-search-total379{' +
      'border-radius:12px;padding:8px 11px;margin:0 0 8px;' +
      'font-size:.86rem;font-weight:900;line-height:1.6;' +
      'background:rgba(5,150,105,.13);color:#065f46;' +
      'border:1px solid rgba(5,150,105,.4)}' +
      'body.dark-theme #orderHistoryModal ' +
      '.synergy-search-total379{color:#6ee7b7}';
    (document.head || document.documentElement)
      .appendChild(style);

    function isRep() {
      try {
        return typeof isCustomerMode !== 'undefined' &&
          isCustomerMode === false &&
          !(document.body &&
            document.body.classList.contains('customer-mode'));
      } catch (_) { return false; }
    }
    /* v420 root fix: summary scope = the list's own
       filter-visible cards (search + pending/today/company
       chips + period render), mapped to the cleaned source
       so twins/tests collapse in the count while their rows
       stay displayed (v414/v415). Before, summary counted
       clean+search+period only, a different scope from the
       list (live «322»: summary 4/$601.78, visible 1).
       Pagination-hidden cards still count: «عرض المزيد»
       remaining is the same set minus the page limit. */
    function visibleScopeTotal420(clean, query, now) {
      var list = document.getElementById(
        'orderHistoryListContainer');
      var filterHidden =
        window.__synergyLogFilterHidden420;
      if (!list || typeof filterHidden !== 'function') {
        return null;
      }
      var cards = list.querySelectorAll('.history-card');
      if (!cards.length) return null;
      var raw = [];
      try {
        raw = (typeof ordersHistoryList !== 'undefined' &&
          Array.isArray(ordersHistoryList))
          ? ordersHistoryList : [];
      } catch (_) {}
      var byId = {}, cleanById = {};
      raw.forEach(function (o) {
        if (o && o.id != null) byId[String(o.id)] = o;
      });
      clean.forEach(function (o) {
        if (o && o.id != null) cleanById[String(o.id)] = o;
      });
      var seen = {}, hits = [];
      cards.forEach(function (card) {
        if (filterHidden(card)) return;
        var onclicks = [];
        card.querySelectorAll('[onclick]').forEach(
          function (el) {
            onclicks.push(el.getAttribute('onclick') || '');
          });
        var cands = onclicks.join(' ')
          .match(/'([^']{3,90})'/g) || [];
        for (var i = 0; i < cands.length; i++) {
          var id = cands[i].slice(1, -1);
          if (!byId[id]) continue;
          var o = cleanById[id];
          if (o && !seen[id]) {
            seen[id] = true;
            hits.push(o);
          }
          break;
        }
      });
      /* reuse the one formatter/counter over the visible set:
         every hit is already in scope, so match-all query
         trick is avoided by filtering with the real matcher
         inside searchTotal379 via a period of 'all' and the
         hits as the clean list. */
      return searchTotal379(hits, query, now, 'all');
    }
    function syncSearchTotal() {
      var modal = document.getElementById('orderHistoryModal');
      var input = document.getElementById(
        'orderHistorySearchInput');
      var old = modal
        ? modal.querySelector('.synergy-search-total379')
        : null;
      if (!modal || !input || !isRep() ||
          !modal.classList.contains('active')) {
        if (old && !isRep()) old.remove();
        return;
      }
      var clean = (typeof window.__synergyCleanOrders359 ===
          'function')
        ? window.__synergyCleanOrders359() : [];
      var period = 'all';
      try {
        if (typeof orderHistoryPeriodFilter !== 'undefined') {
          period = String(orderHistoryPeriodFilter || 'all');
        }
      } catch (_) {}
      var res = visibleScopeTotal420(clean, input.value,
        Date.now()) ||
        searchTotal379(clean, input.value,
          Date.now(), period);
      if (!res) { if (old) old.remove(); return; }
      var el = old;
      if (!el) {
        el = document.createElement('div');
        el.className = 'synergy-search-total379';
        var anchor = input.parentNode;
        if (anchor && anchor.parentNode) {
          anchor.parentNode.insertBefore(el,
            anchor.nextSibling);
        } else {
          input.parentNode.insertBefore(el, input.nextSibling);
        }
      }
      if (el.textContent !== res.text) {
        el.textContent = res.text;
      }
    }
    document.addEventListener('input', function (ev) {
      if (ev.target &&
          ev.target.id === 'orderHistorySearchInput') {
        syncSearchTotal();
      }
    }, true);
    var timer = null;
    function queue() {
      if (timer) return;
      timer = setTimeout(function () {
        timer = null;
        try { syncSearchTotal(); } catch (_) {}
      }, 350);
    }
    try {
      new MutationObserver(queue).observe(
        document.documentElement, {
          childList: true, subtree: true, attributes: true,
          attributeFilter: ['class']
        });
    } catch (_) {}
    syncSearchTotal();
    window.__synergySearchTotal379 = searchTotal379;
  } catch (_) { /* never break the storefront */ }
})();
/* === v379 log-search total end === */

/* === v380 customer batch (owner «فعل كل الاقتراحات»
   2026-12-25): previews 10 + 17 + 67 + 68.
   10 sticky current-company bar under the header while
   scrolling (company + «مادة X من Y» in the current view,
   no amount, pointer-events none, leaves room for the
   floating companies pill, hidden over overlays/modals).
   17 «كمّل من وين وقفت»: deep scroll position is saved
   locally (product id + brand only); on return an in-flow
   bar offers «كنت عند [شركة] — كمّل من هنيك؟», tap-only
   navigation, × hides and clears, never auto-scrolls,
   never shows with no saved spot or a near-top spot.
   67/72/73 box-price band chips + counts + empty reset
   REMOVED v400, owner «فلترة سعر علبة الغي ماعجبني»:
   no band row, no band hiding; full filtered list shows.
   68 «≈ … ل.س» line under the box USD on the card, copied
   from the card's own box-SYP value (same number hide-USD
   mode shows, current rate), hidden while hide-USD is on
   (the full SYP value shows then instead), and with
   hide-SYP / hide-all-prices. Piece/box USD and the image
   balloon untouched. Cart value stays hidden from the
   customer on every surface; share/QR stay rep-only
   (v377 guard untouched); no phone, no search box, no
   auto-reload. === */
(function synergyV380() {
  try {
    if (window.__synergyV380) return;
    window.__synergyV380 = true;

    /*380-compute-start*/
    function position380(items, id) {
      var list = Array.isArray(items) ? items : [];
      var idx = -1;
      for (var i = 0; i < list.length; i++) {
        if (list[i] && String(list[i].id) === String(id)) {
          idx = i; break;
        }
      }
      if (idx < 0) return null;
      var brand = list[idx].brand || 'عام';
      var pos = 0, total = 0;
      list.forEach(function (p, i) {
        if (p && (p.brand || 'عام') === brand) {
          total++;
          if (i <= idx) pos++;
        }
      });
      return { brand: brand, pos: pos, total: total, index: idx };
    }
    function resumeShow380(saved, items) {
      if (!saved || !saved.id) return false;
      var p = position380(items, saved.id);
      if (!p) return false;
      return p.index >= 3;
    }
    /* v410: the one formatter lives at file top
       (__synergySypUnder410); no local copy here. */
    function boxSypText380(sypText) {
      var t = window.__synergySypUnder410(sypText);
      return t ? '≈ ' + t : '';
    }
    /*380-compute-end*/

    var RESUME_KEY = 'synergy_resume_pos_v1';
    var applying = false;
    var resumeDecided = false;
    var resumeReadyAt = 0;
    var lastSavedId = '';

    var style = document.createElement('style');
    style.id = 'synergyV380Style';
    style.textContent =
      '#synergyCompanyBar380{position:fixed;left:0;right:0;top:0;' +
      'z-index:90;pointer-events:none;display:flex;' +
      'justify-content:space-between;align-items:center;gap:10px;' +
      'padding:7px 14px;background:var(--bg-card,#fff);' +
      'color:var(--text-primary,#0f172a);' +
      'border-bottom:2px solid #059669;' +
      'box-shadow:0 4px 14px rgba(0,0,0,.12);font-size:.9rem;' +
      'transform:translateY(-115%);transition:transform .18s ease}' +
      '#synergyCompanyBar380.show380{transform:translateY(0)}' +
      '#synergyCompanyBar380 .brand380{font-weight:900;' +
      'white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '#synergyCompanyBar380 .pos380{font-weight:800;' +
      'color:#059669;white-space:nowrap;font-size:.82rem}' +
      '@media (max-width:480px){#synergyCompanyBar380{' +
      'font-size:.84rem}}' +
      /* v388 root fix, owner «اي شي متداخل انهي من الجذر» /
         «مابدي ترقيع»: the companies pill is not positioned
         near this bar at all — ensureCompanyBar ADOPTS the
         pill node as a flex child of the bar (one top-zone
         owner), so its box is inside the bar strip by layout
         and can never extend over the card grid or a quantity
         at any scroll depth. No offset var, no reserved
         padding, no second fixed surface. The bar stays
         pointer-events:none; only the pill takes taps. */
      '#synergyCompanyBar380 .brand380{flex:1 1 auto;' +
      'min-width:0}' +
      '#synergyCompanyBar380 .floating-quick-top-pill{' +
      'position:static !important;top:auto !important;' +
      'left:auto !important;transform:none !important;' +
      'opacity:1 !important;pointer-events:auto !important;' +
      'flex:0 0 auto;max-width:46vw}' +
      '#synergyResumeBar380{display:flex;align-items:center;gap:8px;' +
      'margin:8px 12px 2px;padding:10px 12px;border-radius:14px;' +
      'background:rgba(5,150,105,.12);' +
      'border:1px solid rgba(5,150,105,.45);' +
      'color:var(--text-primary,#0f172a);font-size:.95rem}' +
      '#synergyResumeBar380 .txt380{flex:1;font-weight:800;' +
      'line-height:1.5}' +
      '#synergyResumeBar380 .go380{background:#059669;color:#fff;' +
      'border:none;border-radius:10px;padding:9px 16px;' +
      'font-weight:900;font-size:.92rem;cursor:pointer;' +
      'font-family:inherit;white-space:nowrap}' +
      '#synergyResumeBar380 .x380{background:none;border:none;' +
      'font-size:1.15rem;color:var(--text-secondary,#475569);' +
      'cursor:pointer;padding:6px;font-family:inherit}' +
      '.synergy-box-syp380{display:block;font-size:clamp(9px,2.6vw,11px);' +
      'font-family:ui-rounded,"SF Pro Rounded",system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;' +
      'font-weight:900;color:#16a34a;letter-spacing:.01em;font-stretch:112%;margin-top:1px;' +
      'line-height:1.25;font-variant-numeric:tabular-nums;' +
      'max-width:100%;white-space:pre-line;text-align:center}' +
      'body.dark-theme .synergy-box-syp380{color:#6ee7b7}' +
      'html.synergy-hide-usd .synergy-box-syp380,' +
      'body.hide-syp .synergy-box-syp380,' +
      'body.hide-all-prices .synergy-box-syp380' +
      '{display:none !important}';
    (document.head || document.documentElement)
      .appendChild(style);

    function products() {
      try {
        return (typeof currentProducts !== 'undefined' &&
          Array.isArray(currentProducts)) ? currentProducts : [];
      } catch (_) { return []; }
    }
    function filtered() {
      try {
        return (typeof currentFilteredItems !== 'undefined' &&
          Array.isArray(currentFilteredItems))
          ? currentFilteredItems : [];
      } catch (_) { return []; }
    }
    function grid() {
      return document.getElementById('productsGrid');
    }

    /* --- 68: box SYP line under box USD --- */
    /* v410: every other SYP value surface through the one
       formatter — balloon badge, selected-qty line (card +
       lightbox), cart bar, drawer total + lines, name-modal
       total, dashboard headline, rep log rows. Leaf elements
       only; a container's SYP child span is rewritten, its
       USD sibling untouched. Idempotent, write-on-change. */
    function sypUnder410Sweep() {
      var fmt = window.__synergySypUnder410;
      var rewrite = function (el, block) {
        if (!el || el.children.length) return;
        if (!/ل\.س/.test(el.textContent || '')) return;
        var want = fmt(el.textContent);
        if (!want || el.textContent === want) return;
        el.style.whiteSpace = 'pre-line';
        if (!block) {
          el.style.display = 'inline-block';
          el.style.textAlign = 'center';
          el.style.verticalAlign = 'top';
        }
        el.textContent = want;
      };
      document.querySelectorAll(
        '.synergy-syp-badge,.card-total-price-highlight,' +
        '.drawer-item-sub span,#hubTotalSYP,#drawerTotalSYP,' +
        '#synergyCustomerNameTotal,' +
        '.synergy-log-summary .num b')
        .forEach(function (el) {
          if (el.children.length) {
            Array.prototype.forEach.call(el.children,
              function (ch) { rewrite(ch, false); });
          } else rewrite(el, false);
        });
      document.querySelectorAll('#synergyRepOrdersList > div,' +
        '#invoicePaperPreview td div,' +
        '#invoicePaperPreview .inv-totals-box div')
        .forEach(function (el) { rewrite(el, true); });
    }
    function applyBoxSyp() {
      sypUnder410Sweep();
      /* v409: lightbox SYP values same rule — abbreviation
         under the number (template rewrites on open/rate,
         observer reapplies). */
      document.querySelectorAll(
        '.lightbox-price-banner .price-syp-val,' +
        '.lightbox-price-banner .box-syp-val')
        .forEach(function (el) {
          var want = window.__synergySypUnder410(el.textContent);
          if (want && el.textContent !== want) {
            el.style.whiteSpace = 'pre-line';
            el.textContent = want;
          }
        });
      var g = grid();
      if (!g) return;
      /* v409: hide-USD card SYP values (the visible price
         then) also carry ل.س under the number. */
      g.querySelectorAll(
        '.product-card .price-syp-val,' +
        '.product-card .box-syp-val')
        .forEach(function (el) {
          var want = window.__synergySypUnder410(el.textContent);
          if (want && el.textContent !== want) {
            el.textContent = want;
          }
        });
      g.querySelectorAll('.product-card .price-col-box')
        .forEach(function (col) {
          var sypEl = col.querySelector('.box-syp-val');
          var line = col.querySelector('.synergy-box-syp380');
          var text = sypEl ? boxSypText380(sypEl.textContent) : '';
          if (!text) {
            if (line) line.remove();
            return;
          }
          if (!line) {
            line = document.createElement('span');
            line.className = 'synergy-box-syp380';
            var usdEl = col.querySelector('.box-usd-val');
            if (usdEl && usdEl.nextSibling) {
              col.insertBefore(line, usdEl.nextSibling);
            } else if (usdEl) {
              col.appendChild(line);
            } else {
              col.appendChild(line);
            }
          }
          if (line.textContent !== text) line.textContent = text;
        });
    }

    /* --- 10: current-company bar + 17: save position --- */
    function ensureCompanyBar() {
      var bar = document.getElementById('synergyCompanyBar380');
      if (!bar) {
        bar = document.createElement('div');
        bar.id = 'synergyCompanyBar380';
        var brand = document.createElement('span');
        brand.className = 'brand380';
        brand.setAttribute('aria-hidden', 'true');
        var pos = document.createElement('span');
        pos.className = 'pos380';
        pos.setAttribute('aria-hidden', 'true');
        bar.appendChild(brand);
        bar.appendChild(pos);
        document.body.appendChild(bar);
      }
      /* v388: adopt the template's floating pill into the bar
         (same node, same onclick) — layout, not coordinates,
         keeps it off the cards. Re-adopt if a re-render ever
         puts a fresh pill back in the page flow. */
      var pill = document.querySelector(
        '.floating-quick-top-pill');
      if (pill && pill.parentNode !== bar) {
        bar.appendChild(pill);
      }
      return bar;
    }
    function headerOffset() {
      var header = document.querySelector('.app-header');
      if (!header) return 0;
      try {
        var pos = getComputedStyle(header).position;
        if (pos !== 'sticky' && pos !== 'fixed') return 0;
        var bottom = header.getBoundingClientRect().bottom;
        return bottom > 0 ? Math.round(bottom) : 0;
      } catch (_) { return 0; }
    }
    function overlayOpen() {
      if (document.body &&
          document.body.classList.contains('synergy-overlay-open')) {
        return true;
      }
      return !!document.querySelector('.modal.active');
    }
    function updateCompanyBar() {
      var bar = ensureCompanyBar();
      var g = grid();
      var hide = function () {
        bar.classList.remove('show380');
      };
      if (!g || overlayOpen()) { hide(); return; }
      var offset = headerOffset();
      var barH = 36;
      var lineY = offset + barH + 10;
      var gRect = g.getBoundingClientRect();
      if (gRect.top > lineY) { hide(); return; }
      /* v408 root fix: past the grid (footer / instant jump to
         the bottom) the old branch kept the dock up but left
         the previous company/position text stale (live v407:
         bar still read ETI at the very bottom). Fall through
         to the same card scan instead: every card top is above
         the line there, so `current` resolves to the last card
         and the text updates from the one source. The dock
         still stays up via show380 below. */
      var pastGrid408 = gRect.bottom < lineY;
      var current = null, firstBelow = null;
      g.querySelectorAll(
        '.product-card[id^="card-p-"]')
        .forEach(function (card) {
          var r = card.getBoundingClientRect();
          if (r.height === 0) return;
          if (r.top <= lineY) current = card;
          else if (!firstBelow && r.top < window.innerHeight * 0.6) {
            firstBelow = card;
          }
        });
      var card = current || firstBelow;
      if (!card) {
        if (pastGrid408) {
          bar.style.top = offset + 'px';
          bar.classList.add('show380');
        } else { hide(); }
        return;
      }
      var id = card.id.slice('card-p-'.length);
      var p = position380(filtered(), id);
      if (!p) { hide(); return; }
      bar.style.top = offset + 'px';
      var brandEl = bar.querySelector('.brand380');
      var posEl = bar.querySelector('.pos380');
      var brandText = '🏢 ' + p.brand;
      var posText = 'مادة ' + p.pos + ' من ' + p.total;
      if (brandEl.textContent !== brandText) {
        brandEl.textContent = brandText;
      }
      if (posEl.textContent !== posText) {
        posEl.textContent = posText;
      }
      bar.classList.add('show380');
      /* 17: remember a deep spot (id + brand only, local).
         Save on deep scroll whatever the in-view index is
         (a chosen-company view restarts indices); whether
         the bar shows is decided on the all-catalog index. */
      if (window.scrollY > 400 &&
          lastSavedId !== String(id)) {
        lastSavedId = String(id);
        try {
          localStorage.setItem(RESUME_KEY, JSON.stringify({
            id: String(id), brand: p.brand, ts: Date.now()
          }));
        } catch (_) {}
      }
    }

    /* --- 17: resume bar on return --- */
    function readSaved() {
      try {
        var raw = localStorage.getItem(RESUME_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (_) { return null; }
    }
    function clearSaved() {
      try { localStorage.removeItem(RESUME_KEY); } catch (_) {}
      lastSavedId = '';
    }
    function visibleAll() {
      return products().filter(function (p) {
        return p && !p.isHidden;
      });
    }
    function maybeResume() {
      if (resumeDecided) return;
      if (!products().length) return;
      if (!resumeReadyAt) {
        resumeReadyAt = Date.now();
        setTimeout(queue, 1300);
        return;
      }
      if (Date.now() - resumeReadyAt < 1200) return;
      resumeDecided = true;
      if (window.scrollY >= 300 || overlayOpen()) return;
      var saved = readSaved();
      if (!saved || !saved.id) return;
      var items = visibleAll();
      var p = position380(items, saved.id);
      if (!p) return; /* gone/hidden: keep, retry next load */
      if (!resumeShow380(saved, items)) { clearSaved(); return; }
      var g = grid();
      if (!g || !g.parentNode) return;
      if (document.getElementById('synergyResumeBar380')) return;
      var bar = document.createElement('div');
      bar.id = 'synergyResumeBar380';
      var txt = document.createElement('span');
      txt.className = 'txt380';
      txt.textContent = '📍 كنت عند 🏭 ' + p.brand +
        ' — كمّل من هنيك؟';
      var go = document.createElement('button');
      go.type = 'button';
      go.className = 'go380';
      go.textContent = 'كمّل من هنيك';
      var x = document.createElement('button');
      x.type = 'button';
      x.className = 'x380';
      x.textContent = '×';
      x.setAttribute('aria-label', 'إغلاق');
      go.addEventListener('click', function () {
        bar.remove();
        resumeTo(saved, p.brand);
      });
      x.addEventListener('click', function () {
        bar.remove();
        clearSaved();
      });
      bar.appendChild(txt);
      bar.appendChild(go);
      bar.appendChild(x);
      g.parentNode.insertBefore(bar, g);
    }
    function resumeTo(saved, brand) {
      try {
        var tabBtn = null, allBtn = null;
        document.querySelectorAll('button.company-tab')
          .forEach(function (btn) {
            var m = String(btn.getAttribute('onclick') || '')
              .match(/selectCompanyTab\('([^']*)'/);
            if (!m) return;
            if (m[1] === brand) tabBtn = btn;
            if (m[1] === 'all') allBtn = btn;
          });
        if (typeof selectCompanyTab === 'function') {
          if (tabBtn) selectCompanyTab(brand, tabBtn);
          else if (allBtn) selectCompanyTab('all', allBtn);
        }
        var g = grid();
        var card = document.getElementById('card-p-' + saved.id);
        var guard = 0;
        while (!card && guard++ < 40 &&
            typeof catalogRenderState !== 'undefined' &&
            catalogRenderState &&
            catalogRenderState.renderedCount <
              catalogRenderState.items.length &&
            typeof renderNextCatalogChunk === 'function') {
          renderNextCatalogChunk(50);
          card = document.getElementById('card-p-' + saved.id);
        }
        if (!card) return;
        apply();
        var offset = headerOffset() + 44;
        var top = card.getBoundingClientRect().top +
          window.scrollY - offset;
        window.scrollTo({ top: Math.max(0, top),
          behavior: 'smooth' });
      } catch (_) {}
    }

    function apply() {
      if (applying) return;
      applying = true;
      try {
        applyBoxSyp();
        updateCompanyBar();
        maybeResume();
      } catch (_) {} finally {
        applying = false;
      }
    }
    var timer = null;
    function queue() {
      if (timer) return;
      timer = setTimeout(function () {
        timer = null;
        apply();
      }, 150);
    }
    try {
      new MutationObserver(queue).observe(
        document.documentElement, {
          childList: true, subtree: true,
          characterData: true, attributes: true,
          attributeFilter: ['class']
        });
    } catch (_) {}
    var scrollTick = false;
    window.addEventListener('scroll', function () {
      if (scrollTick) return;
      scrollTick = true;
      requestAnimationFrame(function () {
        scrollTick = false;
        try { updateCompanyBar(); } catch (_) {}
      });
    }, { passive: true });
    window.addEventListener('resize', queue);
    apply();
    setTimeout(apply, 900);
    setTimeout(apply, 2200);
    window.__synergyV380 = {
      position380: position380, resumeShow380: resumeShow380,
      boxSypText380: boxSypText380
    };
  } catch (_) { /* never break the storefront */ }
})();
/* === v380 customer batch end === */

/* === v406 send-label owner start === */
/* v406 root fix: cart-bar send button read «🖼️ إرسال فاتورة
   HD» in customer mode live on v405. Owner rule: customers
   send a WhatsApp TEXT order; HD invoice is rep-only. The
   old v202 writer owned the label from a 300ms-debounced
   MutationObserver tick that every page mutation reset, so
   on a constantly-mutating page it starved and never swapped
   the visible text (and it captured the rep text into
   dataset on first sight, a second fragile source). Single
   owner now, fail-closed: the static HTML label is the
   customer one, and this module writes the HD label ONLY in
   proven rep mode (isCustomerMode===false, no customer-mode
   class, rep login in rep mode when present — same proof as
   the v386 share guard). Sync is immediate on mutation (no
   debounce to starve) plus a settle pass; writes only on
   difference, so its own writes cannot loop. Mode toggles
   update the label in the same tick. */
(function synergySendLabel406() {
  try {
    if (window.__synergySendLabel406) return;
    function isRep() {
      try {
        if (typeof isCustomerMode === 'undefined' ||
            isCustomerMode !== false) return false;
        if (!document.body ||
            document.body.classList.contains('customer-mode')) {
          return false;
        }
        var rl = window.__synergyRepLogin;
        if (rl && typeof rl.isRepMode === 'function' &&
            !rl.isRepMode()) return false;
        return true;
      } catch (_) { return false; }
    }
    function setText(el, want) {
      if (el && el.textContent !== want) el.textContent = want;
    }
    function sync() {
      try {
        var rep = isRep();
        var icon = rep ? '🖼️' : '💬';
        var bar = document.getElementById('btnCartSendAlways');
        if (bar) {
          setText(bar.querySelector('.wa-btn-label'),
            rep ? 'إرسال فاتورة HD' : 'إرسال الطلبية واتساب');
          setText(bar.querySelector('span:first-child'), icon);
          var title = rep
            ? 'إرسال الفاتورة كصورة HD مباشرة عبر واتساب'
            : 'إرسال الطلبية واتساب';
          if (bar.title !== title) bar.title = title;
          if (bar.getAttribute('aria-label') !== title) {
            bar.setAttribute('aria-label', title);
          }
        }
        var drawerBtn = document.querySelector(
          '#quickCartDrawer .btn-inv-wa');
        if (drawerBtn) {
          setText(drawerBtn.querySelector('span:last-child'),
            rep ? 'إرسال الفاتورة صورة HD واتساب'
                : 'إرسال الطلبية واتساب');
          setText(drawerBtn.querySelector('span:first-child'),
            icon);
        }
      } catch (_) {}
    }
    var settleTimer = null;
    function queueSync406() {
      sync();
      if (settleTimer) return;
      settleTimer = setTimeout(function () {
        settleTimer = null; sync();
      }, 60);
    }
    try {
      new MutationObserver(queueSync406).observe(
        document.documentElement, {
          childList: true, subtree: true,
          attributes: true, attributeFilter: ['class']
        });
    } catch (_) {}
    try {
      document.addEventListener(
        'visibilitychange', queueSync406);
      window.addEventListener('focus', queueSync406);
    } catch (_) {}
    sync();
    window.__synergySendLabel406 = { sync: sync, isRep: isRep };
  } catch (_) { /* never break the storefront */ }
})();
/* === v406 send-label owner end === */

/* === v416 owner «خلص ساوي المناسب» batch 80+82+84+85+
   90+93+95+97+100+115 (84/93 in template filter + v379
   total, 95 in v370 toolbar, 100 in v378 dashboard —
   existing single sources). Here: 80 copy cart (rep),
   82 card company tap filters, 85 hidden-in-cart warn
   (rep), 90 20+ boxes warn, 97 restore order to cart
   (rep, add/replace choice), 115 drawer SYP total
   (rep, existing #drawerTotalSYP). Duplicates skipped:
   89 المختارة tab, 91 drawer tap jumps already, 98
   نسخ in details, 96/114 in dashboard 63/62. === */
(function synergyV416() {
  try {
    if (window.__synergyV416) return;
    window.__synergyV416 = true;
    var st = document.createElement('style');
    st.id = 'synergyV416Style';
    st.textContent =
      '.product-card .card-subtitle{cursor:pointer}' +
      '.product-card .card-subtitle::after{content:" ›";font-weight:900;opacity:.75}' +
      'html body:not(.customer-mode) #quickCartDrawer #drawerTotalSYP{display:inline-block !important;white-space:pre-line !important;text-align:center;font-weight:900;color:var(--success);margin-inline-start:8px;line-height:1.2}' +
      '#quickCartDrawer .syn-warn416{margin:8px 16px 0;padding:9px 12px;border-radius:12px;background:rgba(245,158,11,.16);color:#92400e;border:1px solid rgba(245,158,11,.55);font-size:.85rem;font-weight:900;line-height:1.6;white-space:pre-line}' +
      'body.dark-theme #quickCartDrawer .syn-warn416{color:#fcd34d}' +
      '#quickCartDrawer .syn-copy416{width:100%;min-height:46px;border-radius:14px;border:1px solid rgba(100,116,139,.45);background:transparent;color:inherit;font:inherit;font-weight:900;cursor:pointer}' +
      'html body.customer-mode #quickCartDrawer .syn-copy416{display:none !important}' +
      '#orderHistoryListContainer .syn-search416-hide{display:none !important}';
    (document.head || document.documentElement).appendChild(st);
    function isRep() {
      return !!(window.__synergySendLabel406 &&
        window.__synergySendLabel406.isRep());
    }
    function products() {
      try {
        return Array.isArray(currentProducts)
          ? currentProducts : [];
      } catch (_) { return []; }
    }
    function cartItems416() {
      var rep = isRep();
      return products().filter(function (p) {
        return p && p.orderedQty > 0 && (rep || !p.isHidden);
      });
    }
    /* 82 company tap */
    document.addEventListener('click', function (ev) {
      try {
        var sub = ev.target.closest &&
          ev.target.closest('.product-card .card-subtitle');
        if (!sub) return;
        var card = sub.closest('.product-card');
        var id = card.id.replace(/^card-p-/, '');
        var p = products().filter(function (x) {
          return String(x.id) === id;
        })[0];
        var brand = p && String(p.brand || '').trim();
        if (!brand || brand === 'عام' ||
            (typeof activeCompanyTab !== 'undefined' &&
             activeCompanyTab === brand)) return;
        ev.preventDefault(); ev.stopPropagation();
        var tab = null;
        document.querySelectorAll('.company-tab').forEach(
          function (b) {
            var m = String(b.getAttribute('onclick') || '')
              .match(/selectCompanyTab\('([^']*)'/);
            if (m && m[1] === brand) tab = b;
          });
        selectCompanyTab(brand, tab);
        setTimeout(function () {
          var f = document.querySelector(
            '.catalog-grid .product-card');
          if (f) f.scrollIntoView({ block: 'start' });
        }, 80);
      } catch (_) {}
    }, true);
    /* 80+85+90 drawer */
    function syncDrawer416() {
      var drawer = document.getElementById('quickCartDrawer');
      if (!drawer) return;
      var rep = isRep(), items = cartItems416(), warns = [];
      if (rep) {
        var hid = items.filter(function (p) {
          return p.isHidden;
        });
        if (hid.length) warns.push(
          '⚠️ بالسلة مادة مخفية عن الزبائن: ' +
          hid.map(function (p) { return p.name; }).join(' · ') +
          ' — انتبه قبل الإرسال/التحضير.');
      }
      items.forEach(function (p) {
        var bq = getBoxInfo(p).qty || 1;
        var boxes = bq > 1 ? Math.floor(p.orderedQty / bq) : 0;
        if (boxes >= 20) warns.push(
          '⚠️ كمية كبيرة — تأكد منها؟ ' + p.name +
          ' × ' + boxes + ' علبة');
      });
      var w = drawer.querySelector('.syn-warn416');
      if (!warns.length) { if (w) w.remove(); }
      else {
        if (!w) {
          w = document.createElement('div');
          w.className = 'syn-warn416';
          var list = document.getElementById(
            'quickCartItemsList');
          list.parentNode.insertBefore(w, list);
        }
        var wt = warns.join('\n');
        if (w.textContent !== wt) w.textContent = wt;
      }
      var btn = drawer.querySelector('.syn-copy416');
      if (!rep || !items.length) {
        if (btn) btn.remove();
        return;
      }
      if (btn) return;
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'syn-copy416';
      btn.textContent = '📋 نسخ السلة';
      btn.addEventListener('click', function () {
        var total = 0, lines = ['طلبية جديدة'];
        cartItems416().forEach(function (p) {
          var usd = getProductOrderTotals(p).lineUSD || 0;
          total += usd;
          var bq = getBoxInfo(p).qty || 1;
          var q = p.orderedQty, boxes = Math.floor(q / bq);
          var qt = bq > 1 && boxes
            ? boxes + ' علبة' +
              (q % bq ? ' + ' + (q % bq) + ' قطعة' : '')
            : q + ' قطعة';
          lines.push(p.name + ' × ' + qt +
            ' — $' + usd.toFixed(2));
        });
        lines.push('المجموع: $' + total.toFixed(2));
        var text = lines.join('\n');
        if (navigator.clipboard) {
          navigator.clipboard.writeText(text).then(
            function () { showToast('📋 اننسخت السلة'); },
            function () { copyTextFallback(text); });
        } else copyTextFallback(text);
      });
      var tot = drawer.querySelector('.synergy-cart-total');
      if (tot) tot.parentNode.insertBefore(btn, tot.nextSibling);
    }
    /* 97 restore order to cart */
    function applyRestore(order, replace) {
      var byId = {};
      products().forEach(function (p) {
        byId[String(p.id)] = p;
        if (replace) {
          p.orderedQty = 0; p.flavorQuantities = {};
        }
      });
      var added = 0, skipped = 0;
      (order.items || []).forEach(function (i) {
        var q = Number(i.orderedQty != null
          ? i.orderedQty : i.qty) || 0;
        var p = byId[String(i.id)];
        if (!p || q <= 0) { skipped++; return; }
        p.orderedQty = (p.orderedQty || 0) + q;
        if (i.flavorQuantities) {
          p.flavorQuantities = p.flavorQuantities || {};
          Object.keys(i.flavorQuantities).forEach(
            function (f) {
              p.flavorQuantities[f] =
                (p.flavorQuantities[f] || 0) +
                (Number(i.flavorQuantities[f]) || 0);
            });
        }
        added++;
      });
      ['saveOrders', 'renderCatalog', 'updateHubTotals',
       'renderQuickCartDrawer'].forEach(function (fn) {
        try { window[fn](); } catch (_) {}
      });
      showToast('↩ رجعت الطلبية للسلة (' + added + ' مواد)' +
        (skipped ? ' — تخطّيت ' + skipped + ' مو موجودة' : ''));
    }
    function syncRestore416() {
      var modal = document.getElementById('orderHistoryModal');
      if (!modal || !modal.classList.contains('active') ||
          !isRep()) return;
      var byId = {};
      (typeof ordersHistoryList !== 'undefined'
        ? ordersHistoryList : []).forEach(function (o) {
        if (o && o.id != null) byId[String(o.id)] = o;
      });
      modal.querySelectorAll('.history-card').forEach(
        function (card) {
          var acts = card.querySelector('.history-actions-row');
          if (!acts ||
              acts.querySelector('.syn-restore416')) return;
          var order = null;
          card.querySelectorAll('[onclick]').forEach(
            function (el) {
              var m = String(el.getAttribute('onclick') || '')
                .match(/copySingleHistoryOrder\('([^']+)'\)/);
              if (m && byId[m[1]]) order = byId[m[1]];
            });
          if (!order) return;
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'btn-hist-act syn-restore416';
          b.textContent = '↩ رجّعها للسلة';
          b.addEventListener('click', function (ev) {
            ev.stopPropagation();
            if (!cartItems416().length) {
              applyRestore(order, false);
            } else if (confirm(
              'السلة فيها مواد — أضيف الطلبية فوقها؟\n' +
              'موافق = إضافة · إلغاء = خيار الاستبدال')) {
              applyRestore(order, false);
            } else if (confirm(
              'أستبدل السلة الحالية بالطلبية؟')) {
              applyRestore(order, true);
            }
          });
          acts.appendChild(b);
        });
    }
    /* 84+93 (v419 root fix): template filter lives in the
       zip page, so wrap its render: render unfiltered, then
       hide cards the ONE shared matcher (v379 summary)
       rejects, so list and summary can never disagree. The
       v392 card display rule excludes .syn-search416-hide
       at its source; empty day groups hide with cards. */
    (function wrapSearch416() {
      var orig = window.renderOrderHistoryList;
      if (typeof orig !== 'function' || orig.__syn416) {
        if (typeof orig !== 'function') {
          setTimeout(wrapSearch416, 500);
        }
        return;
      }
      var wrapped = function () {
        var input = document.getElementById(
          'orderHistorySearchInput');
        var q = input ? input.value.trim().toLowerCase() : '';
        if (!q) return orig.apply(this, arguments);
        var match = window.__synergyLogSearchMatch419;
        if (typeof match !== 'function') {
          return orig.apply(this, arguments);
        }
        var orders = (typeof ordersHistoryList !== 'undefined'
          ? ordersHistoryList : []);
        input.value = '';
        var out = orig.apply(this, arguments);
        input.value = q;
        var byId = {};
        orders.forEach(function (o) {
          if (o && o.id != null) byId[String(o.id)] = o;
        });
        var list = document.getElementById(
          'orderHistoryListContainer');
        if (list) {
          list.querySelectorAll('.history-card').forEach(
            function (card) {
              var order = null;
              card.querySelectorAll('[onclick]').forEach(
                function (el) {
                  var m = String(
                    el.getAttribute('onclick') || '')
                    .match(/copySingleHistoryOrder\('([^']+)'\)/);
                  if (m && byId[m[1]]) order = byId[m[1]];
                });
              card.classList.toggle('syn-search416-hide',
                !(order && match(order, q)));
            });
          list.querySelectorAll('.history-day-group')
            .forEach(function (g) {
              var any = g.querySelector(
                '.history-card:not(.syn-search416-hide)');
              g.classList.toggle('syn-search416-hide', !any);
            });
          /* v420: done separator count/display is owned by
             the v57 pager scope sync, not here — one writer. */
        }
        return out;
      };
      wrapped.__syn416 = true;
      window.renderOrderHistoryList = wrapped;
    })();
    var timer = null;
    function sync() {
      try {
        var si = document.getElementById(
          'orderHistorySearchInput');
        if (si) si.placeholder =
          'ابحث باسم الزبون أو المادة أو رقم الطلبية أو الهاتف...';
        syncDrawer416(); syncRestore416();
      } catch (_) {}
    }
    try {
      new MutationObserver(function () {
        if (timer) return;
        timer = setTimeout(function () {
          timer = null; sync();
        }, 250);
      }).observe(document.documentElement, {
        childList: true, subtree: true, attributes: true,
        attributeFilter: ['class']
      });
    } catch (_) {}
    sync();
    window.__synergyV416 = { sync: sync };
  } catch (_) { /* never break the storefront */ }
})();
/* === v416 batch end === */
