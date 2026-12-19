(function () {
  'use strict';
  const SB_URL = 'https://bxnthcgjqmfsbclgnohc.supabase.co';
  const SB_KEY = 'sb_publishable_Uz4sLkMCZQACedWAHDoTmg_rSTxwt1e';
  const SESSION_KEY = 'synergy_supabase_admin_session_v1';
  const BUCKET = 'synergy-catalog';
  let session = null;
  /* Remembered-device session (localStorage) wins over the
     tab-scoped one. Trusted devices only: anyone holding the
     unlocked device can open rep mode until logout. */
  try {
    session = JSON.parse(
      localStorage.getItem(SESSION_KEY) ||
      sessionStorage.getItem(SESSION_KEY) || 'null');
  } catch (_) {}

  const style = document.createElement('style');
  style.textContent = '#sbSyncDock{position:fixed;left:12px;bottom:105px;z-index:9999;direction:rtl;font-family:inherit}#sbSyncPanel{display:none;width:min(340px,calc(100vw - 24px));margin-bottom:8px;padding:14px;background:#fff;color:#0f172a;border:1px solid #cbd5e1;border-radius:15px;box-shadow:0 8px 32px #0003}#sbSyncPanel input{box-sizing:border-box;width:100%;margin:5px 0 9px;padding:10px;border:1px solid #cbd5e1;border-radius:9px;font:inherit}#sbSyncPanel button,#sbSyncMain{border:0;border-radius:9px;padding:9px 11px;margin:3px 2px;font:inherit;font-weight:800;cursor:pointer;background:#e2e8f0;color:#0f172a}#sbSyncPanel button.primary,#sbSyncMain{background:#0369a1;color:#fff}#sbSyncStatus{font-size:12px;line-height:1.6;margin:8px 0;color:#475569}#sbSyncMain{box-shadow:0 4px 16px #0003}';
  document.head.appendChild(style);

  const dock = document.createElement('div');
  dock.id = 'sbSyncDock';
  dock.innerHTML = '<section id="sbSyncPanel"><strong>☁️ مزامنة كتالوج سينرجي</strong><div id="sbSyncStatus">الاتصال غير مفحوص بعد.</div><div id="sbAuthFields"><input id="sbEmail" type="email" autocomplete="username" placeholder="بريد حساب الإدارة"><input id="sbPassword" type="password" autocomplete="current-password" placeholder="كلمة مرور حساب الإدارة"><button class="primary" id="sbLogin">تسجيل دخول الإدارة</button></div><div><button id="sbPull">⬇️ جلب آخر نسخة</button><button class="primary" id="sbPush">⬆️ نشر تعديلات الكتالوج</button><button id="sbLogout">تسجيل خروج</button></div><small>الكتالوج متاح للزوار، والتعديل محصور بحساب الإدارة المعتمد.</small></section><button id="sbSyncMain">☁️ مزامنة الكتالوج</button>';
  document.body.appendChild(dock);
  const adminMode = new URLSearchParams(window.location.search).get('admin') === '1' || window.location.hash === '#admin';
  if (!adminMode) dock.style.display = 'none';

  const $ = id => document.getElementById(id);
  const status = message => { const el = $('sbSyncStatus'); if (el) el.textContent = message; };
  const authFields = () => $('sbAuthFields');
  const headers = token => ({ apikey: SB_KEY, Authorization: 'Bearer ' + (token || SB_KEY), 'Content-Type': 'application/json' });
  async function request(path, options = {}) {
    const response = await fetch(SB_URL + path, { ...options, headers: { ...headers(session && session.access_token), ...(options.headers || {}) } });
    const raw = await response.text();
    let data = null; try { data = raw ? JSON.parse(raw) : null; } catch (_) {}
    if (!response.ok) throw new Error((data && (data.message || data.msg || data.error)) || raw || ('HTTP ' + response.status));
    return data;
  }
  function showSession() {
    authFields().style.display = session && session.access_token ? 'none' : 'block';
    if (session && session.access_token) status('جلسة إدارة محفوظة. عند انتهاء صلاحيتها سجّل الدخول مجدداً.');
  }
  $('sbSyncMain').addEventListener('click', () => {
    const panel = $('sbSyncPanel');
    panel.style.display = panel.style.display === 'block' ? 'none' : 'block';
  });

  $('sbLogin').addEventListener('click', async () => {
    const email = $('sbEmail').value.trim(), password = $('sbPassword').value;
    if (!email || !password) { status('أدخل البريد وكلمة المرور.'); return; }
    status('جارٍ التحقق من الحساب...');
    try {
      const response = await fetch(SB_URL + '/auth/v1/token?grant_type=password', {
        method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const auth = await response.json();
      if (!response.ok) throw new Error(auth.msg || auth.message || 'تعذر تسجيل الدخول');
      session = auth;
      const admins = await request('/rest/v1/catalog_admins?select=user_id&user_id=eq.' + encodeURIComponent(auth.user.id));
      if (!admins || !admins.length) {
        session = null;
        throw new Error('هذا الحساب غير مضاف إلى قائمة مديري الكتالوج.');
      }
      try {
        localStorage.setItem(SESSION_KEY, JSON.stringify(session));
        /* Keep the rep-mode editor (admin.html) session in sync so
           opening it from here never asks for a second login. */
        localStorage.setItem('synergy_admin_session',
          JSON.stringify(session));
        sessionStorage.removeItem(SESSION_KEY);
        sessionStorage.removeItem('synergy_admin_session');
      } catch (_) {}
      showSession();
      status('تم تسجيل الدخول والتحقق من صلاحية الإدارة.');
      $('sbPassword').value = '';
    } catch (error) {
      session = null;
      sessionStorage.removeItem(SESSION_KEY);
      status('فشل الدخول: ' + error.message);
    }
  });

  $('sbLogout').addEventListener('click', () => {
    session = null;
    try {
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem('synergy_admin_session');
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem('synergy_admin_session');
    } catch (_) {}
    showSession();
    $('sbPassword').value = '';
    status('تم تسجيل الخروج من المزامنة.');
  });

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

  async function pullCatalog(ask = true) {
    if (ask && !confirm('سيتم استبدال بيانات المواد الحالية على هذا الجهاز بآخر نسخة سحابية. هل تريد المتابعة؟')) return false;
    status('جارٍ جلب الكتالوج من قاعدة البيانات...');
    const rows = await request('/rest/v1/catalog_state?select=payload,updated_at&id=eq.main');
    if (!rows || !rows.length) { status('لا توجد نسخة منشورة في قاعدة البيانات بعد.'); return false; }
    const products = rows[0].payload && rows[0].payload.products;
    if (!Array.isArray(products)) throw new Error('بنية بيانات قاعدة البيانات غير متوافقة.');
    const previous = currentProducts;
    currentProducts = products;
    const saved = await saveProductsList(true);
    if (!saved) {
      currentProducts = previous;
      throw new Error('فشل حفظ النسخة على هذا الجهاز؛ لم يتم اعتماد التغيير.');
    }
    if (typeof rebuildProductIndex === 'function') rebuildProductIndex();
    if (typeof buildCompanyTabs === 'function') buildCompanyTabs();
    if (typeof renderCatalog === 'function') renderCatalog();
    status('اكتمل الجلب: ' + products.length + ' مادة.');
    return true;
  }
  $('sbPull').addEventListener('click', async () => {
    try { await pullCatalog(true); } catch (error) { status('تعذر الجلب: ' + error.message); }
  });

  /* Publish the page's current catalog to catalog_state in the exact
     shape admin.html uses. Shared by the ?admin=1 dock and the in-page
     rep mode; the page's own saveProductsList() is local-only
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
        return copy;
      });
      const imageCount = await externalizeImages(products);
      const payload = {
        products,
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
  $('sbPush').addEventListener('click', () => {
    publishCatalogFromPage(status);
  });

  // catalog-loader.js (injected into <head> by the Pages workflow) normally
  // starts this request early. When it did not run, do the same work here:
  // render from the cached cloud catalog after at most 900ms instead of
  // blocking first paint on a slow network, and store the fresh copy for
  // the next visit. First visit (no cache) waits up to 4s, then falls back
  // to the catalog embedded in the page.
  /* Pectol correction (essa, 2026-12-14): the large Damel Pectol box
     holds 24 sachets, not 38, and costs $6 (unit $6 / 24 = $0.25).
     Applied to cached/fresh cloud catalog and,
     via the interval below, to the embedded fallback. The next rep
     publish writes the corrected values back to catalog_state. */
  const fixLargePectolBox = products => {
    if (!Array.isArray(products)) return false;
    let changed = false;
    products.forEach(p => {
      if (!p || !String(p.name || '').includes('بيكتول')) return;
      /* رأس بيكتول (114_*): box holds 24 sachets (owner
         2026-12-16 «زبط البيكتول العلبة 24»). Lemon/mint had
         piecesBox/customBoxQty = 18 (carton count) in cloud.
         Pack text already says العلبة: 24 ظرف; prices/names
         untouched. */
      if (p.id === '114_0' || p.id === '114_1' ||
          p.id === '114_2' || p.id === '114_3') {
        const before = JSON.stringify([p.piecesBox, p.customBoxQty,
          p.minSaleQty]);
        p.piecesBox = 24;
        p.customBoxQty = 24;
        p.minSaleQty = 24;
        if (!p.minSaleNote) p.minSaleNote = '24 قطعة';
        if (JSON.stringify([p.piecesBox, p.customBoxQty,
          p.minSaleQty]) !== before) changed = true;
        return;
      }
      if (p.id !== '118_0' && p.id !== '118_1') return;
      const before = JSON.stringify([p.name, p.pack, p.customBoxQty,
        p.customBoxPriceUSD, p.unitPriceUSD]);
      p.name = String(p.name).replace('38 ظرف', '24 ظرف');
      p.pack = 'الطرد: 12 علبة / العلبة: 24 ظرف';
      p.packDetail = p.pack;
      p.piecesBox = 24;
      p.customBoxQty = 24;
      p.minSaleQty = 24;
      p.minSaleNote = '24 قطعة (علبة)';
      p.customBoxPriceUSD = 6;
      p.unitPriceUSD = 0.25;
      if (JSON.stringify([p.name, p.pack, p.customBoxQty,
        p.customBoxPriceUSD, p.unitPriceUSD]) !== before) changed = true;
    });
    return changed;
  };
  window.__synergyFixLargePectolBox = fixLargePectolBox;
  let pectolFixTries = 0;
  const pectolFixTimer = setInterval(() => {
    pectolFixTries += 1;
    try {
      if (typeof currentProducts !== 'undefined' &&
          Array.isArray(currentProducts) && currentProducts.length) {
        if (fixLargePectolBox(currentProducts) &&
            typeof onFilterOrSortChanged === 'function') {
          onFilterOrSortChanged(true);
        }
        clearInterval(pectolFixTimer);
        return;
      }
    } catch (_) {}
    if (pectolFixTries > 40) clearInterval(pectolFixTimer);
  }, 500);

  if (!window.__synergyCloudCatalogPromise) {
    const CACHE_KEY = 'synergy_cloud_catalog_cache_v1';
    let cached = null;
    try {
      const parsed = JSON.parse(window.localStorage.getItem(CACHE_KEY) || 'null');
      if (parsed && Array.isArray(parsed.products) && parsed.products.length) {
        cached = parsed.products;
        fixLargePectolBox(cached);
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
    const fresh = fetch(SB_URL + '/rest/v1/catalog_state?select=payload&id=eq.main', {
      method: 'GET',
      headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY },
      cache: 'no-cache',
      signal: freshController ? freshController.signal : undefined
    }).then(async response => {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const rows = await response.json();
      const products = rows && rows[0] && rows[0].payload && rows[0].payload.products;
      if (!Array.isArray(products) || !products.length) return null;
      fixLargePectolBox(products);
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
    try {
      window.localStorage.setItem(SHEET_QUEUE_KEY, JSON.stringify(queue.slice(-50)));
    } catch (_) {}
  }
  function sheetPayload(row) {
    return {
      id: row.id,
      customer: row.customer_name || 'زبون الموقع',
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
  let sheetFlushInFlight = false;
  async function flushSheetQueue() {
    if (sheetFlushInFlight || !navigator.onLine) return;
    const queue = readSheetQueue();
    if (!queue.length) return;
    sheetFlushInFlight = true;
    try {
      const remaining = [];
      for (const payload of queue) {
        try { await postSheetOrder(payload); }
        catch (_) { remaining.push(payload); }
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
        writeSheetQueue(readSheetQueue().filter(q => q.id !== payload.id));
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
        totalSyp = totalUsd * (Number(order.exchangeRate) || 15900);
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
    try {
      window.localStorage.setItem(ORDER_QUEUE_KEY, JSON.stringify(queue.slice(-50)));
    } catch (_) {}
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
  function buildStorefrontOrder() {
    try {
      if (typeof currentProducts === 'undefined' || !Array.isArray(currentProducts)) return null;
      const items = currentProducts.filter(p => p && Number(p.orderedQty) > 0 && !p.isHidden);
      if (!items.length) return null;
      const rateValue = (typeof exchangeRate !== 'undefined' && Number(exchangeRate) > 0)
        ? Number(exchangeRate) : 15900;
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
      const name = fieldValue(['currentOrderNameInput', 'invCustomerNameInput'],
        typeof currentOrderName !== 'undefined' ? currentOrderName : '');
      const phone = fieldValue(['invCustomerPhoneInput'],
        typeof activeInvoiceCustomerPhone !== 'undefined' ? activeInvoiceCustomerPhone : '');
      const notes = fieldValue(['invNotesInput'],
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
  function captureStorefrontOrder() {
    const row = buildStorefrontOrder();
    if (!row) return false;
    const hash = JSON.stringify([row.customer_name, row.lines, row.total_usd]);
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
  document.addEventListener('click', event => {
    try {
      const btn = event.target && event.target.closest
        ? event.target.closest('button,a') : null;
      if (!btn) return;
      const onclick = (btn.getAttribute && btn.getAttribute('onclick')) || '';
      const isSend = btn.id === 'btnCartSendAlways' ||
        /(sendOrderDirectlyToWhatsApp|shareCurrentOrderInvoiceImageWhatsApp|shareInvoiceViaWhatsApp|sendInvoiceTextToWhatsApp)\s*\(/.test(onclick);
      if (!isSend) return;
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

  /* ================= customer storefront UX fixes =================
     Targeted presentation tweaks only (no catalog/order logic):
     - company tabs were present in the DOM but permanently hidden by
       the `ui-off` class on #companyTabsBar, so customers had no
       company navigation; show them (existing body.customer-mode CSS
       already hides the admin-only tabs) as a swipeable pill row on
       mobile instead of a tall wrapping block.
     - floating "الشركات والبحث" pill + bottom cart capsule overlapped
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
  /* Rep-adjustable product-name size (essa 2026-12-15): slider in
     rep panel, saved per device; price size untouched. */
  window.__synergyNameSize = (function () {
    const KEY = 'synergy_name_size_v1';
    const clamp = v => Math.min(1.10, Math.max(0.60, Math.round(v * 100) / 100));
    let val = 0.86;
    try { const raw = parseFloat(localStorage.getItem(KEY)); if (isFinite(raw)) val = clamp(raw); } catch (_) {}
    const apply = v => { val = clamp(v); document.documentElement.style.setProperty('--synergy-name-size', val + 'rem'); return val; };
    apply(val);
    return { get: () => val, set: v => { const r = apply(v); try { localStorage.setItem(KEY, String(r)); } catch (_) {} return r; } };
  })();

  (function customerUxFixes() {
    try {
      if (!document.getElementById('synergyCustomerUxStyles')) {
        const uxStyle = document.createElement('style');
        uxStyle.id = 'synergyCustomerUxStyles';
        uxStyle.textContent = `
          html{scroll-padding-top:calc(env(safe-area-inset-top,0px) + 72px);scroll-padding-bottom:calc(env(safe-area-inset-bottom,0px) + 124px)}
          body{padding-bottom:calc(118px + env(safe-area-inset-bottom,0px)) !important}
          #productsGrid{padding-bottom:calc(36px + env(safe-area-inset-bottom,0px)) !important}
          .product-card{scroll-margin-top:76px;scroll-margin-bottom:124px}
          .floating-quick-top-pill{top:calc(env(safe-area-inset-top,0px) + 8px) !important;left:calc(env(safe-area-inset-left,0px) + 8px) !important;padding:5px 10px !important;font-size:0.72rem !important;max-width:calc(100vw - 16px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
          #mainCartFloatingBar.cart-floating-bar{bottom:calc(env(safe-area-inset-bottom,0px) + 10px) !important;left:calc(env(safe-area-inset-left,0px) + 10px) !important;max-width:calc(100vw - 20px) !important}
          body.dark-theme .card-title{color:#ffffff !important;font-weight:900 !important}
          body.dark-theme .card-pack{color:#e2e8f0 !important}
          body.dark-theme .card-pack-badge{color:#e2e8f0 !important;background:rgba(148,163,184,0.14) !important;border-color:rgba(148,163,184,0.30) !important}
          body.dark-theme .company-tab{color:#e2e8f0;background:#1e293b;border-color:#334155}
          body.dark-theme .company-tab.active{color:#ffffff}
          body.dark-theme .drawer-item-title{color:#ffffff}
          body.customer-mode:not(.bars-collapsed) #mainRateBar{display:flex !important}
          .card-hero-image-stage{background:radial-gradient(ellipse 90% 70% at 50% 45%,#ffffff 0%,#f1f5f9 72%,#e8eef5 100%) !important}
          img.product-hero-img{opacity:0;transition:opacity 0.25s ease}
          img.product-hero-img.synergy-ux-img-loaded{opacity:1}
          .synergy-ux-empty-pending{display:none !important}
          #synergyUxLoading{grid-column:1 / -1;text-align:center;padding:42px 20px;color:var(--text-secondary,#cbd5e1);font-weight:800}
          #synergyUxLoading .synergy-ux-spinner{display:block;width:34px;height:34px;margin:0 auto 12px;border-radius:50%;border:4px solid rgba(255,120,40,0.25);border-top-color:#ff7828;animation:synergyUxSpin 0.8s linear infinite}
          @keyframes synergyUxSpin{to{transform:rotate(360deg)}}
          @media (prefers-reduced-motion:reduce){#synergyUxLoading .synergy-ux-spinner{animation:none}img.product-hero-img{transition:none}}
          @media (max-width:640px){
            .company-tabs-container{flex-wrap:nowrap !important;overflow-x:auto !important;overflow-y:hidden;-webkit-overflow-scrolling:touch;scrollbar-width:none;padding:4px 2px 8px !important}
            .company-tabs-container::-webkit-scrollbar{display:none}
            .company-tab{flex:0 0 auto}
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
          @media (max-width:380px){
            #mainCartFloatingBar .wa-btn-label{font-size:0.82rem !important}
            #mainCartFloatingBar{gap:6px !important}
          }
          /* --- prices + ease of ordering (2026-12-12) --- */
          .catalog-grid:not(.xl-feed-view):not(.list-view) .price-syp-val,
          .catalog-grid:not(.xl-feed-view):not(.list-view) .box-syp-val{font-size:0.95rem !important;font-weight:900 !important;line-height:1.25 !important}
          .catalog-grid:not(.xl-feed-view):not(.list-view) .price-usd-val,
          .catalog-grid:not(.xl-feed-view):not(.list-view) .box-usd-val{font-size:1.05rem !important;font-weight:900 !important;line-height:1.2 !important}
          .min-sale-badge{font-size:0.62rem !important;padding:2px 6px !important;line-height:1.25 !important;border-radius:6px !important}
          body.dark-theme .price-syp-val,body.dark-theme .box-syp-val{color:#cbd5e1 !important}
          body:not(.dark-theme) .price-syp-val,body:not(.dark-theme) .box-syp-val{color:#334155 !important}
          body.customer-mode .price-col-unit,body.customer-mode .price-col-box{min-height:58px;border-radius:10px}
          body.customer-mode .price-col-unit::after,body.customer-mode .price-col-box::after{content:'+ اضغط للإضافة';display:block;margin-top:3px;font-size:0.6rem;font-weight:800;line-height:1.2;color:#ff7828;text-align:center}
          body.customer-mode .price-col-unit.active-unit-col,body.customer-mode .price-col-box.active-unit-col{box-shadow:inset 0 0 0 2px rgba(16,185,129,0.75),0 2px 10px rgba(16,185,129,0.18) !important}
          body.customer-mode .price-col-unit.active-unit-col::after,body.customer-mode .price-col-box.active-unit-col::after{content:'✓ مختار';color:#10b981}
          body.customer-mode .customer-welcome-strip{margin:10px 10px 4px;padding:11px 14px;font-size:0.84rem}
          .company-tab{min-height:40px}
          body.synergy-overlay-open .floating-quick-top-pill,body.synergy-overlay-open #mainCartFloatingBar{opacity:0 !important;pointer-events:none !important;transform:translateY(14px) !important}
          #mainCartFloatingBar{transition:transform 0.25s ease,opacity 0.2s ease}
          /* light mode: header + rate bar follow the theme */
          body:not(.dark-theme) .app-header{background:linear-gradient(135deg,#ffffff,#fff7ed) !important;color:#0f172a !important;box-shadow:0 2px 14px rgba(15,23,42,0.10) !important}
          body:not(.dark-theme) .brand-title{color:#0f172a !important}
          body:not(.dark-theme) .brand-subtitle{color:#475569 !important}
          body:not(.dark-theme) .btn-header{background:rgba(15,23,42,0.05) !important;border-color:rgba(15,23,42,0.16) !important;color:#0f172a !important}
          body:not(.dark-theme) #mainRateBar{background:linear-gradient(135deg,#fff7ed,#ffffff) !important;color:#0f172a !important}
          body:not(.dark-theme) #mainRateBar .rate-label{color:#c2410c !important}
          body:not(.dark-theme) #mainRateBar .rate-group>span:not(.rate-label){color:#c2410c !important}
          body:not(.dark-theme) #mainRateBar .rate-control{background:rgba(15,23,42,0.06) !important}
          body:not(.dark-theme) #mainRateBar .rate-input{color:#0f172a !important}
          body:not(.dark-theme) #mainRateBar .rate-step-btn{background:rgba(15,23,42,0.10) !important;color:#0f172a !important}
          body:not(.dark-theme) #mainRateBar .rate-hint{color:#475569 !important}
          @media (max-width:640px){
            .catalog-grid:not(.xl-feed-view):not(.list-view) .price-usd-val,
            .catalog-grid:not(.xl-feed-view):not(.list-view) .box-usd-val{font-size:1.08rem !important;font-weight:900 !important}
            .catalog-grid:not(.xl-feed-view):not(.list-view) .price-syp-val,
            .catalog-grid:not(.xl-feed-view):not(.list-view) .box-syp-val{font-size:0.94rem !important;font-weight:900 !important}
            .min-sale-badge{font-size:0.6rem !important;padding:1px 5px !important}
            .btn-stepper{width:44px !important;height:44px !important;min-width:44px;min-height:44px}
            .stepper-bar{height:44px !important;min-height:44px}
            .input-qty-box{min-height:44px;font-size:1rem !important}
            .search-input{min-height:48px;font-size:1rem !important}
            .company-tab{min-height:44px}
            .floating-quick-top-pill{padding:4px 8px !important;font-size:0.68rem !important;max-width:46vw;opacity:0.94}
            #mainCartFloatingBar .cart-syp-total{font-size:0.74rem !important}
          }
          /* --- smaller text, price stays biggest (2026-12-14.24) --- */
          .card-title{font-size:var(--synergy-name-size,0.86rem) !important;line-height:1.35 !important}
          .card-pack,.card-pack-badge{font-size:0.7rem !important;line-height:1.35 !important}
          .brand-title{font-size:1.02rem !important}
          .brand-subtitle{font-size:0.7rem !important}
          .company-tab{font-size:0.8rem !important}
          .btn-header{font-size:0.78rem !important}
          body.customer-mode .customer-welcome-strip{font-size:0.78rem !important}
          #mainRateBar{font-size:0.78rem !important}
          .price-col-unit,.price-col-box{font-size:0.7rem !important}
          body.customer-mode .price-col-unit::after,body.customer-mode .price-col-box::after{font-size:0.56rem !important}
          .min-sale-badge{font-size:0.58rem !important}
          .catalog-grid:not(.xl-feed-view):not(.list-view) .price-usd-val,
          .catalog-grid:not(.xl-feed-view):not(.list-view) .box-usd-val{font-size:1.14rem !important;font-weight:900 !important;line-height:1.15 !important}
          .catalog-grid:not(.xl-feed-view):not(.list-view) .price-syp-val,
          .catalog-grid:not(.xl-feed-view):not(.list-view) .box-syp-val{font-size:0.98rem !important;font-weight:900 !important;line-height:1.2 !important}
          @media (max-width:640px){
            .card-title{font-size:calc(var(--synergy-name-size,0.86rem) - 0.02rem) !important}
            .catalog-grid:not(.xl-feed-view):not(.list-view) .price-usd-val,
            .catalog-grid:not(.xl-feed-view):not(.list-view) .box-usd-val{font-size:1.16rem !important}
            .catalog-grid:not(.xl-feed-view):not(.list-view) .price-syp-val,
            .catalog-grid:not(.xl-feed-view):not(.list-view) .box-syp-val{font-size:0.98rem !important}
          }
          /* --- price column colours (owner 2026-12-17, dark
             preview approved; light twin for saved-light users).
             Presentation only: prices untouched. --- */
          body.customer-mode .price-col-unit,body.customer-mode .price-col-box{border:1.5px solid #e2e8f0 !important;background:#f8fafc !important;color:#0f172a !important}
          body.customer-mode .price-col-unit .price-usd-val,body.customer-mode .price-col-box .box-usd-val{color:#0f172a !important;font-weight:900 !important}
          body.customer-mode .price-col-unit .price-syp-val,body.customer-mode .price-col-box .box-syp-val{color:#64748b !important}
          body.customer-mode .price-col-unit::after,body.customer-mode .price-col-box::after{color:#ea580c !important}
          body.customer-mode .price-col-unit.active-unit-col,body.customer-mode .price-col-box.active-unit-col{border-color:#10b981 !important;background:#ecfdf5 !important;color:#0f172a !important}
          body.customer-mode .price-col-unit.active-unit-col .price-usd-val,body.customer-mode .price-col-box.active-unit-col .box-usd-val{color:#047857 !important}
          body.customer-mode .price-col-unit.active-unit-col .price-syp-val,body.customer-mode .price-col-box.active-unit-col .box-syp-val{color:#0f172a !important}
          body.customer-mode .price-col-unit.active-unit-col::after,body.customer-mode .price-col-box.active-unit-col::after{color:#059669 !important}
          body.dark-theme.customer-mode .price-col-unit,body.dark-theme.customer-mode .price-col-box{border-color:#334155 !important;background:#1e293b !important;color:#ffffff !important}
          body.dark-theme.customer-mode .price-col-unit .price-usd-val,body.dark-theme.customer-mode .price-col-box .box-usd-val{color:#ffffff !important}
          body.dark-theme.customer-mode .price-col-unit .price-syp-val,body.dark-theme.customer-mode .price-col-box .box-syp-val{color:#cbd5e1 !important}
          body.dark-theme.customer-mode .price-col-unit::after,body.dark-theme.customer-mode .price-col-box::after{color:#fb923c !important}
          body.dark-theme.customer-mode .price-col-unit.active-unit-col,body.dark-theme.customer-mode .price-col-box.active-unit-col{border-color:#10b981 !important;background:#052e22 !important;color:#ffffff !important}
          body.dark-theme.customer-mode .price-col-unit.active-unit-col .price-usd-val,body.dark-theme.customer-mode .price-col-box.active-unit-col .box-usd-val{color:#34d399 !important}
          body.dark-theme.customer-mode .price-col-unit.active-unit-col .price-syp-val,body.dark-theme.customer-mode .price-col-box.active-unit-col .box-syp-val{color:#ffffff !important}
          body.dark-theme.customer-mode .price-col-unit.active-unit-col::after,body.dark-theme.customer-mode .price-col-box.active-unit-col::after{color:#34d399 !important}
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
        const RATE_MANUAL_KEY = 'synergy_rate_manual_v2';
        const RATE_DEFAULT = 15900;
        const RATE_OLD_DEFAULTS = [15600, 13900];
        let rateGuardApplying = false;
        const rateStored = () => {
          const v = Number(localStorage.getItem(RATE_VAL_KEY));
          return isFinite(v) && v > 0 ? v : 0;
        };
        const rateManual = () => {
          const v = Number(localStorage.getItem(RATE_MANUAL_KEY));
          return isFinite(v) && v > 0 ? v : 0;
        };
        const rateDesired = () => rateManual() || RATE_DEFAULT;
        const applyRate = value => {
          rateGuardApplying = true;
          try {
            localStorage.setItem(RATE_VAL_KEY, String(value));
            localStorage.setItem('synergy_rate_default_15900_v1', '1');
            localStorage.setItem('synergy_rate_default_15900_v2', '1');
            const rateInput = document.getElementById('exchangeRateInput');
            if (rateInput) rateInput.value = String(value);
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
            const rateInput = document.getElementById('exchangeRateInput');
            const shown = rateInput
              ? Number(String(rateInput.value).replace(/[^\d.]/g, ''))
              : 0;
            const stale = v => !v || RATE_OLD_DEFAULTS.includes(v);
            /* Respect a pre-existing non-default stored rate as manual. */
            if (!rateManual() && stored && !stale(stored) &&
                stored !== RATE_DEFAULT) {
              localStorage.setItem(RATE_MANUAL_KEY, String(stored));
              return;
            }
            if (desired !== RATE_OLD_DEFAULTS[0] &&
                (stale(stored) || RATE_OLD_DEFAULTS.includes(shown))) {
              if (stored !== desired || shown !== desired) {
                applyRate(desired);
              }
            }
          } catch (_) {}
        };
        const noteManualRate = () => {
          if (rateGuardApplying) return;
          try {
            const rateInput = document.getElementById('exchangeRateInput');
            const v = rateInput
              ? Number(String(rateInput.value).replace(/[^\d.]/g, ''))
              : rateStored();
            if (isFinite(v) && v > 0) {
              localStorage.setItem(RATE_MANUAL_KEY, String(v));
              localStorage.setItem(RATE_VAL_KEY, String(v));
            }
          } catch (_) {}
        };
        document.addEventListener('input', event => {
          if (event.isTrusted && event.target &&
              event.target.id === 'exchangeRateInput') noteManualRate();
        }, { capture: true, passive: true });
        document.addEventListener('change', event => {
          if (event.isTrusted && event.target &&
              event.target.id === 'exchangeRateInput') noteManualRate();
        }, { capture: true, passive: true });
        document.addEventListener('click', event => {
          if (!event.isTrusted || !event.target ||
              !event.target.closest) return;
          const btn = event.target.closest(
            '.rate-step-btn, [onclick*="Rate"], [onclick*="rate"]');
          if (btn) setTimeout(noteManualRate, 0);
        }, { capture: true, passive: true });
        assertRate();
        document.addEventListener('DOMContentLoaded', assertRate);
        window.addEventListener('load', assertRate);
        window.addEventListener('pageshow', assertRate);
        let rateGuardChecks = 0;
        const rateGuardTimer = setInterval(() => {
          rateGuardChecks += 1;
          assertRate();
          if (rateGuardChecks >= 60) clearInterval(rateGuardTimer);
        }, 1000);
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
      if ('IntersectionObserver' in window) {
        imageObserver = new IntersectionObserver(entries => {
          entries.forEach(entry => {
            if (entry.isIntersecting) {
              loadImage(entry.target);
              imageObserver.unobserve(entry.target);
            }
          });
        }, { rootMargin: '900px 0px' });
      }
      const scanImages = () => {
        if (!grid) return;
        grid.querySelectorAll('input.input-qty-box:not([aria-label])').forEach(el=>el.setAttribute('aria-label','الكمية'));
        grid.querySelectorAll('.btn-stepper:not([aria-label])').forEach(el=>{const t=(el.textContent||'').trim();el.setAttribute('aria-label',t.includes('-')||t.includes('−')?'إنقاص الكمية':'زيادة الكمية');});
        const cartBar=document.getElementById('mainCartFloatingBar'); if(cartBar&&!cartBar.getAttribute('aria-live'))cartBar.setAttribute('aria-live','polite');
        grid.querySelectorAll('img.product-hero-img').forEach(img => {
          if (img.dataset.uxObserved) return;
          img.dataset.uxObserved = '1';
          img.decoding = 'async';
          if (!img.loading) img.loading = 'lazy';
          if (!img.alt) { const t = img.closest('.product-card')?.querySelector('.card-title'); if (t && t.textContent.trim()) img.alt = t.textContent.trim(); }
          if (img.complete && img.naturalWidth > 0) markLoaded(img);
          else {
            img.addEventListener('load', () => markLoaded(img), { once: true });
            img.addEventListener('error', () => markLoaded(img), { once: true });
          }
          if (imageObserver && img.dataset.src && !img._loadedLazy) {
            imageObserver.observe(img);
          }
        });
      };

      /* --- cold-load empty state --- */
      const bootAt = Date.now();
      let userInteracted = false;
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
        if (!grid) return;
        const hasCards = !!grid.querySelector('.product-card');
        const productsReady = (typeof currentProducts !== 'undefined' &&
          Array.isArray(currentProducts) && currentProducts.length > 0);
        if (hasCards || productsReady || userInteracted ||
            Date.now() - bootAt > 7000) {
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
      setTimeout(clearEmptyPending, 7200);

      scanImages();
      checkEmptyState();
      if (grid && 'MutationObserver' in window) {
        new MutationObserver(() => { scanImages(); checkEmptyState(); })
          .observe(grid, { childList: true });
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

      /* --- floating send label text (owner 2026-12-17) --- */
      try {
        const fixFloatingLabel = () => {
          try {
            document.querySelectorAll(
              '#mainCartFloatingBar .wa-btn-label').forEach(el => {
              if (el.textContent.trim() !== 'إرسال الطلب') {
                el.textContent = 'إرسال الطلب';
              }
            });
          } catch (_) {}
        };
        fixFloatingLabel();
        const bar = document.getElementById('mainCartFloatingBar');
        if (bar && 'MutationObserver' in window) {
          new MutationObserver(fixFloatingLabel)
            .observe(bar, { childList: true, subtree: true,
                            characterData: true });
        }
      } catch (_) {}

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
        new MutationObserver(mutations => {
          const relevant = mutations.some(m =>
            m.target === document.body ||
            (m.target.classList &&
              (m.target.classList.contains('modal-overlay') ||
               m.target.classList.contains('bottom-sheet-overlay'))));
          if (relevant) { syncThemeIcon(); syncOverlayState(); }
        }).observe(document.body,
            { attributes: true, attributeFilter: ['class'], subtree: true });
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
        const input = document.getElementById('exchangeRateInput');
        const fromInput = input ? Number(String(input.value)
          .replace(/[^\d.]/g, '')) : 0;
        return fromInput > 0 ? fromInput : 15900;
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
      const rewriteUnitPrices = () => {
        if (rewritingPrices) return;
        if (!document.body.classList.contains('customer-mode')) return;
        rewritingPrices = true;
        try {
          const rate = currentExchangeRate();
          document.querySelectorAll('.price-col-unit, .price-col-box')
            .forEach(col => {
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
              if (next !== current) usdEl.textContent = next;
            });
        } catch (_) {
        } finally {
          rewritingPrices = false;
        }
      };
      let priceRewriteScheduled = false;
      const schedulePriceRewrite = () => {
        if (priceRewriteScheduled) return;
        priceRewriteScheduled = true;
        const run = () => {
          priceRewriteScheduled = false;
          rewriteUnitPrices();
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
          const relevant = mutations.some(m => {
            const node = m.target.nodeType === 1
              ? m.target : m.target.parentElement;
            if (node && node.closest &&
                node.closest('.price-col-unit, .price-col-box')) {
              return true;
            }
            return Array.from(m.addedNodes || []).some(added =>
              added.nodeType === 1 &&
              (added.classList.contains('price-col-unit') ||
               added.classList.contains('price-col-box') ||
               (added.querySelector &&
                added.querySelector('.price-col-unit, .price-col-box'))));
          });
          if (relevant) schedulePriceRewrite();
        }).observe(document.body,
            { childList: true, characterData: true, subtree: true });
        /* Returning from admin to customer mode re-enables rewriting. */
        new MutationObserver(schedulePriceRewrite)
          .observe(document.body,
            { attributes: true, attributeFilter: ['class'] });
      }
      document.addEventListener('input', event => {
        if (event.target && event.target.id === 'exchangeRateInput') {
          schedulePriceRewrite();
        }
      }, { capture: true, passive: true });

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
      try { showSession(); } catch (_) {}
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
      try { showSession(); } catch (_) {}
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
      repOfflineTrusted = false;
      startOrderWatch();
      startHistorySync();
      setRepMode(true);
      return auth;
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
        try { installCatalogHooks(); } catch (_) {}
        try { attemptPendingPublish(); } catch (_) {}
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
              try { installCatalogHooks(); } catch (_) {}
              try { attemptPendingPublish(); } catch (_) {}
              return true;
            } catch (refreshError) {
              if (refreshError.repCode !== 'network') {
                clearStoredSession();
              } /* network: keep offline-trusted rep mode */
              updateRepUI();
              return false;
            }
          }
          if (refreshed.error === 'network') {
            /* Transient/offline: keep stored session + offline
               rep mode; refresh retries when net returns. */
            updateRepUI();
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
        const text = JSON.stringify(currentProducts, (key, value) =>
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
        ok = await publishCatalogFromPage(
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
        repStatus('⚠️ ما اننشرت التعديلات — بتنعاد المحاولة بس ' +
          'يرجع النت، أو كبس «نشر التعديلات» يدوياً.', true);
        repToast('⚠️ ما اننشرت، كبس نشر التعديلات');
      }
      if (autoPublishQueued) {
        autoPublishQueued = false;
        scheduleAutoPublish();
      }
      return ok;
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
      /* Company order lives only in localStorage in the page, so a
         manual publish never conveyed it to customers either.
         Translate it into product sortOrder (preserving the order
         inside each company), then let the save hook auto-publish. */
      if (!companyOrderHookInstalled) {
        try {
          const original = (typeof applyCustomCompanyOrder === 'function')
            ? applyCustomCompanyOrder : null;
          if (original && original.__synergyAutoPublishHook) {
            companyOrderHookInstalled = true;
          } else if (original) {
            const wrapper = function (...args) {
              const result = original.apply(this, args);
              try {
                if (repVerified && repModeActive &&
                    typeof currentProducts !== 'undefined' &&
                    Array.isArray(currentProducts)) {
                  const order = JSON.parse(window.localStorage
                    .getItem('synergy_custom_company_order_v1') || '[]');
                  if (Array.isArray(order) && order.length) {
                    const rank = brand => {
                      const i = order.indexOf(brand || 'عام');
                      return i === -1 ? 999 : i;
                    };
                    const pos = new Map(
                      currentProducts.map((p, i) => [p, i]));
                    const key = p => (typeof p.sortOrder === 'number'
                      ? p.sortOrder : 1e6 + pos.get(p));
                    [...currentProducts]
                      .sort((a, b) =>
                        (rank(a.brand || a.category) -
                         rank(b.brand || b.category)) ||
                        (key(a) - key(b)))
                      .forEach((p, i) => { p.sortOrder = i; });
                    if (typeof saveProductsList === 'function') {
                      saveProductsList();
                    }
                  }
                }
              } catch (_) {}
              return result;
            };
            wrapper.__synergyAutoPublishHook = true;
            applyCustomCompanyOrder = wrapper;
            companyOrderHookInstalled = true;
          }
        } catch (_) {}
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
        let rate = 15900;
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
        repLoggedIn() ? 'none' : 'block';
      if (sessionView) sessionView.style.display =
        repLoggedIn() ? 'block' : 'none';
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
      repOverlay.classList.add('active');
      if (!repLoggedIn()) {
        const email = document.getElementById('synergyRepEmail');
        if (email) setTimeout(() => email.focus(), 50);
      }
    }
    function closeRepPanel() {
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
            Number(row.exchange_rate) || 15900,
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
      const rate = Number(row.exchange_rate) || 15900;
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
        /* Unregister the service worker(s) so the reload
           navigation is not intercepted by a worker whose
           network-first fetch can still answer from a stale
           HTTP cache / shell. Offline is not lost: the
           offlineSite block re-registers ./sw.js on every
           load, and the fresh SW install re-caches the shell
           (from the just-refreshed HTTP cache) while the
           images cache below is kept. */
        if ('serviceWorker' in navigator) {
          const sw = navigator.serviceWorker;
          let registrations = [];
          if (typeof sw.getRegistrations === 'function') {
            registrations = await sw.getRegistrations();
          } else if (typeof sw.getRegistration ===
              'function') {
            const registration = await sw.getRegistration();
            if (registration) registrations = [registration];
          }
          await Promise.all(registrations.map(registration =>
            registration.unregister().catch(() => false)));
        }
      } catch (_) { /* unregister failure must not block the
                       shell refresh + reload below; the HTTP
                       cache is already fresh either way */ }
      try {
        if (window.caches) {
          const names = await caches.keys();
          await Promise.all(names
            .filter(name => /^synergy-sw-.*-shell$/.test(name))
            .map(name => caches.delete(name)));
        }
      } catch (_) {}
      try {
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

    function initVersionStamp() {
      if (!document.body ||
          document.getElementById('synergyVersionStamp')) return;
      const style = document.createElement('style');
      style.id = 'synergyVersionStyles';
      style.textContent =
        /* Owner 2026-12-13: stamp looked ugly — keep it a tiny,
           quiet corner label; tap still fetches the latest. */
        '#synergyVersionStamp{position:static;' +
        'direction:rtl;display:inline-flex;vertical-align:middle;' +
        'margin-inline-start:8px;' +
        'align-items:center;gap:5px;min-height:22px;' +
        'padding:2px 8px;border-radius:999px;border:0;' +
        'background:rgba(15,23,42,0.35);color:rgba(203,213,225,0.75);' +
        'font:inherit;font-size:0.62rem;font-weight:600;' +
        'cursor:pointer;opacity:0.75}' +
        '#synergyVersionStamp b{color:rgba(253,186,116,0.9);font-weight:800}' +
        /* v90 owner: one version number only, hide catalog badge */
        '#catalogVersionBadge{display:none !important}' +
        '#synergyVersionStamp:disabled{opacity:0.6;cursor:wait}';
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

    function initRepUI() {
      if (document.getElementById('synergyRepBtn')) return;
      const style = document.createElement('style');
      style.id = 'synergyRepStyles';
      style.textContent = `
        #synergyRepBtn{white-space:nowrap;border-color:rgba(255,120,40,0.55) !important}
        #synergyRepOverlay{z-index:10000}
        #synergyRepPanel{width:min(360px,calc(100vw - 24px));background:linear-gradient(160deg,#0f172a,#1e293b);color:#f8fafc;border:1px solid rgba(255,120,40,0.45);border-radius:18px;padding:20px 18px;direction:rtl;font-family:inherit;box-shadow:0 18px 50px rgba(0,0,0,0.5)}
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
        .synergy-name-size{margin-top:14px;border:1.5px solid #334155;border-radius:12px;padding:10px 12px}
        .synergy-name-size-head{display:flex;justify-content:space-between;align-items:center;font-size:0.85rem;font-weight:900}
        .synergy-name-size-head span{color:#fdba74}
        .synergy-name-size-row{display:flex;align-items:center;gap:8px;margin-top:8px;direction:ltr}
        .synergy-name-size-row button{width:44px;height:44px;flex:0 0 44px;border:0;border-radius:10px;background:#334155;color:#fff;font:inherit;font-size:1.2rem;font-weight:900;cursor:pointer}
        .synergy-name-size-row input{flex:1;min-height:44px;accent-color:#ff7828;padding:0;border:0;background:transparent}
        .synergy-name-size-preview{margin-top:6px;font-weight:800;line-height:1.35}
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
        '</form></div>' +
        '<div id="synergyRepSessionView" style="display:none">' +
        '<div id="synergyRepWho"></div>' +
        '<button type="button" class="synergy-rep-primary" ' +
        'id="synergyRepToggle">🧑‍💼 تفعيل وضع المندوب</button>' +
        '<div class="synergy-name-size">' +
        '<div class="synergy-name-size-head">🔤 حجم اسم المادة' +
        '<span id="synergyNameSizeVal"></span></div>' +
        '<div class="synergy-name-size-row">' +
        '<button type="button" id="synergyNameMinus" aria-label="تصغير">−</button>' +
        '<input type="range" id="synergyNameRange" min="0.60" max="1.10" step="0.01" aria-label="حجم اسم المادة">' +
        '<button type="button" id="synergyNamePlus" aria-label="تكبير">+</button></div>' +
        '<div class="synergy-name-size-preview card-title">مثال: اسم المادة هيك بيطلع</div>' +
        '<button type="button" class="synergy-rep-ghost" id="synergyNameReset">↩️ الحجم الافتراضي</button>' +
        '</div>' +
        '<button type="button" class="synergy-rep-ghost" ' +
        'id="synergyRepPublish">⬆️ نشر التعديلات على الموقع</button>' +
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
      (function wireNameSize() {
        const range = document.getElementById('synergyNameRange');
        const valEl = document.getElementById('synergyNameSizeVal');
        const show = v => { range.value = v; valEl.textContent = Math.round(v / 0.86 * 100) + '%'; };
        show(window.__synergyNameSize.get());
        range.addEventListener('input', () => show(window.__synergyNameSize.set(parseFloat(range.value))));
        document.getElementById('synergyNameMinus').addEventListener('click', () => show(window.__synergyNameSize.set(window.__synergyNameSize.get() - 0.02)));
        document.getElementById('synergyNamePlus').addEventListener('click', () => show(window.__synergyNameSize.set(window.__synergyNameSize.get() + 0.02)));
        document.getElementById('synergyNameReset').addEventListener('click', () => show(window.__synergyNameSize.set(0.86)));
      })();
      document.getElementById('synergyRepPublish')
        .addEventListener('click', async () => {
          if (!repVerified) {
            repStatus('سجّل دخول المندوب أولاً.', true);
            return;
          }
          const btn = document.getElementById('synergyRepPublish');
          btn.disabled = true;
          const snap = catalogSnapshot();
          try {
            const ok = await publishCatalogFromPage(
              message => repStatus(message));
            if (ok && snap) {
              baselineCatalogText = snap.text;
              const pending = readPublishPending();
              if (pending && pending.hash === snap.hash) {
                clearPublishPending();
              }
            }
          } finally {
            btn.disabled = false;
          }
        });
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
      rememberDevice: () => repRememberDevice,
      openPanel: openRepPanel,
      closePanel: closeRepPanel,
      generateOffline: generateOfflineCopy,
      scheduleAutoPublish,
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
    restoreRepSession().catch(() => {});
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
    let chipEl = null;

    try {
      if (!document.querySelector('link[rel="manifest"]')) {
        const link = document.createElement('link');
        link.rel = 'manifest';
        link.href = './manifest.webmanifest';
        document.head.appendChild(link);
      }
      if (!document.querySelector('meta[name="theme-color"]')) {
        const meta = document.createElement('meta');
        meta.name = 'theme-color';
        meta.content = '#0f172a';
        document.head.appendChild(meta);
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
        navigator.serviceWorker
          .register('./sw.js',
            { scope: './', updateViaCache: 'none' })
          .then(registration => {
            const checkForUpdate = () => {
              registration.update().catch(() => {});
            };
            checkForUpdate();
            /* No visibility/hourly update checks (owner
               2026-12-17: no auto-update at all while open). */
          })
          .catch(() => { /* offline is an enhancement, never fatal */ });
      }
      /* Ask the browser to keep our caches (downloaded images)
         instead of evicting them under storage pressure. */
      if (navigator.storage && navigator.storage.persist) {
        navigator.storage.persist().catch(() => {});
      }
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

    /* --- UI: rep-panel status + offline chip --- */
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
            '#synergyOfflineChip{position:fixed;left:12px;' +
            'bottom:calc(84px + env(safe-area-inset-bottom,0px));' +
            'z-index:9000;background:rgba(15,23,42,0.92);' +
            'color:#fdba74;border:1px solid rgba(255,120,40,0.55);' +
            'border-radius:99px;padding:6px 12px;font-size:0.78rem;' +
            'font-weight:900;pointer-events:none;display:none!important}';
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
        if (!chipEl && document.body) {
          chipEl = document.createElement('div');
          chipEl.id = 'synergyOfflineChip';
          chipEl.textContent = '📴 وضع أوفلاين';
          document.body.appendChild(chipEl);
        }
      } catch (_) {}
    }
    function render(state, progress) {
      ensureUi();
      try {
        if (chipEl) {
          const installed = window.matchMedia &&
            window.matchMedia('(display-mode: standalone)').matches;
          const rep = window.__synergyRepLogin &&
            window.__synergyRepLogin.isLoggedIn();
          if (!navigator.onLine) {
            chipEl.textContent = state && state.ready
              ? '📴 أوفلاين — جاهز ✅' : '📴 وضع أوفلاين';
            chipEl.style.display = 'block';
          } else if ((installed || rep) && progress && progress.total) {
            chipEl.textContent = '⏳ عم ينزّل للأوفلاين… الصور ' +
              progress.done + '/' + progress.total;
            chipEl.style.display = 'block';
          } else if ((installed || rep) && state && state.ready) {
            chipEl.textContent = '📴 الأوفلاين: جاهز ✅ (الصور ' +
              state.imagesCached + '/' + state.imagesTotal + ')';
            chipEl.style.display = 'block';
          } else if ((installed || rep) && state && state.imagesTotal) {
            chipEl.textContent = '⏳ عم ينزّل للأوفلاين… الصور ' +
              state.imagesCached + '/' + state.imagesTotal;
            chipEl.style.display = 'block';
          } else {
            chipEl.style.display = 'none';
          }
        }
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
        !isDismissed() && !store.get(INSTALLED_KEY);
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
        #synergyInstallPanel{width:min(360px,calc(100vw - 24px));background:linear-gradient(160deg,#0f172a,#1e293b);color:#f8fafc;border:1px solid rgba(255,120,40,0.45);border-radius:18px;padding:20px 18px;direction:rtl;font-family:inherit;box-shadow:0 18px 50px rgba(0,0,0,0.5)}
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
      chipDismiss.textContent = '✕';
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
          #synergyQrPanel{width:min(360px,calc(100vw - 24px));background:linear-gradient(160deg,#0f172a,#1e293b);color:#f8fafc;border:1px solid rgba(255,120,40,0.45);border-radius:18px;padding:20px 18px;direction:rtl;font-family:inherit;box-shadow:0 18px 50px rgba(0,0,0,0.5);text-align:center}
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
      if (!el.getAttribute('content')) {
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
      setMeta('name', 'theme-color', '#0f172a');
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
      if (!document.head.querySelector('link[rel="canonical"]')) {
        const link = document.createElement('link');
        link.rel = 'canonical';
        link.href = url;
        document.head.appendChild(link);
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
        '#synergyTopBtn{position:fixed;right:12px;' +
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
      let ticking = false;
      function update() {
        ticking = false;
        btn.classList.toggle('synergy-top-show',
          (window.scrollY || 0) > 600);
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

  /* ================= clear search (✕ مسح البحث) =================
     After searching, clearing meant selecting all text by hand.
     Small ✕ inside the search box (left side; the 🔍 sits right
     in RTL), shown only while there is text. Tap clears the box,
     re-runs the normal filter, and keeps focus for the next
     search. Pure UI: no data, no prices, no orders touched. */
  /* === clear search start === */
  (function clearSearch() {
    function init() {
      try {
        const input = document.getElementById('searchInput');
        if (!input || document.getElementById('synergySearchClear')) {
          return !!input;
        }
        const wrap = input.parentElement;
        if (!wrap) return false;
        if (getComputedStyle(wrap).position === 'static') {
          wrap.style.position = 'relative';
        }
        const style = document.createElement('style');
        style.id = 'synergySearchClearStyles';
        style.textContent =
          '#synergySearchClear{position:absolute;left:6px;top:50%;' +
          'transform:translateY(-50%);width:34px;height:34px;' +
          'border:none;border-radius:50%;cursor:pointer;' +
          'background:rgba(255,120,40,0.16);color:#ea580c;' +
          'font-size:1rem;font-weight:900;line-height:1;' +
          'display:none;align-items:center;justify-content:center;' +
          'z-index:5;padding:0}' +
          '#synergySearchClear.synergy-clear-show{display:flex}' +
          '#searchInput.synergy-has-text{padding-left:46px !important}';
        document.head.appendChild(style);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 'synergySearchClear';
        btn.textContent = '✕';
        btn.title = 'مسح البحث';
        btn.setAttribute('aria-label', 'مسح البحث');
        wrap.appendChild(btn);
        function update() {
          const has = !!(input.value && input.value.trim());
          btn.classList.toggle('synergy-clear-show', has);
          input.classList.toggle('synergy-has-text', has);
        }
        btn.addEventListener('click', () => {
          input.value = '';
          update();
          if (typeof window.onFilterOrSortChanged === 'function') {
            window.onFilterOrSortChanged(true);
          } else {
            input.dispatchEvent(new Event('input', { bubbles: true }));
          }
          input.focus();
        });
        input.addEventListener('input', update);
        input.addEventListener('change', update);
        update();
        window.__synergySearchClear = { button: btn, update };
        return true;
      } catch (_) { return true; /* never break the storefront */ }
    }
    if (!init()) {
      let tries = 0;
      const timer = setInterval(() => {
        if (init() || ++tries > 20) clearInterval(timer);
      }, 500);
    }
  })();
  /* === clear search end === */

  /* ================= empty search: show all (عرض كل المواد) =================
     A search with no matches left the customer on a dead-end
     «لا توجد قطع مطابقة» message. Add one clear button inside
     that empty state (only while the search box has text, the
     case clearing actually fixes) that empties the search and
     re-runs the normal filter. Pure UI: no data, no prices,
     no orders touched. */
  /* === empty search show-all start === */
  (function emptySearchShowAll() {
    let observing = false;
    function scan() {
      try {
        const grid = document.getElementById('productsGrid');
        const input = document.getElementById('searchInput');
        if (!grid || !input) return false;
        if (!observing && 'MutationObserver' in window) {
          observing = true;
          new MutationObserver(scan).observe(grid, { childList: true });
        }
        if (!input.value || !input.value.trim()) return true;
        /* The page itself may already show a «عرض كل المواد»
           button in this state — never stack a duplicate. */
        const existing = Array.from(grid.querySelectorAll('button'))
          .some(b => !b.classList.contains('synergy-show-all-btn') &&
            b.textContent && b.textContent.includes('عرض كل المواد'));
        if (existing) return true;
        Array.from(grid.children).forEach(el => {
          if (!el.textContent ||
              !el.textContent.includes('لا توجد قطع مطابقة في هذا التبويب') ||
              el.querySelector('.synergy-show-all-btn')) return;
          if (!document.getElementById('synergyShowAllStyles')) {
            const style = document.createElement('style');
            style.id = 'synergyShowAllStyles';
            style.textContent =
              '.synergy-show-all-btn{display:block;margin:14px auto 4px;' +
              'padding:10px 22px;border:none;border-radius:999px;' +
              'background:#ea580c;color:#fff;font-size:1rem;' +
              'font-weight:800;cursor:pointer;min-height:44px}';
            document.head.appendChild(style);
          }
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'synergy-show-all-btn';
          btn.textContent = 'عرض كل المواد';
          btn.addEventListener('click', () => {
            input.value = '';
            if (window.__synergySearchClear &&
                typeof window.__synergySearchClear.update === 'function') {
              window.__synergySearchClear.update();
            }
            if (typeof window.onFilterOrSortChanged === 'function') {
              window.onFilterOrSortChanged(true);
            } else {
              input.dispatchEvent(new Event('input', { bubbles: true }));
            }
          });
          el.appendChild(btn);
        });
        return true;
      } catch (_) { return true; /* never break the storefront */ }
    }
    if (!scan()) {
      let tries = 0;
      const timer = setInterval(() => {
        if (scan() || ++tries > 20) clearInterval(timer);
      }, 500);
    }
    window.__synergyShowAll = { scan };
  })();
  /* === empty search show-all end === */

  /* ================= result count (عدد المواد المعروضة) =================
     The customer had no idea how many items a search or company
     tab actually matched. Small muted line under the search row:
     «عرض X مادة», read from the page's own filtered list (the
     grid renders in chunks, so counting cards would undercount).
     Updates on every grid re-render. Pure UI: no data, no
     prices, no orders touched. */
  /* === result count start === */
  (function resultCount() {
    let observing = false;
    function update() {
      try {
        const grid = document.getElementById('productsGrid');
        const input = document.getElementById('searchInput');
        if (!grid || !input) return false;
        let label = document.getElementById('synergyResultCount');
        if (!label) {
          const row = input.closest('.search-and-sort-row') ||
            input.parentElement;
          if (!row || !row.parentElement) return false;
          if (!document.getElementById('synergyResultCountStyles')) {
            const style = document.createElement('style');
            style.id = 'synergyResultCountStyles';
            style.textContent =
              '#synergyResultCount{font-size:0.8rem;font-weight:700;' +
              'color:var(--text-muted,#888);padding:2px 4px 0;' +
              'min-height:1.1em}';
            document.head.appendChild(style);
          }
          label = document.createElement('div');
          label.id = 'synergyResultCount';
          label.setAttribute('aria-live', 'polite');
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
          ? 'عرض ' + count + ' مادة' : '';
        if (label.textContent !== text) label.textContent = text;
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

  /* ================= search keyboard (كيبورد البحث) =================
     On phones the keyboard covered the results and its Enter key
     did nothing useful. Give the search box a «بحث» enter key,
     stop autocorrect mangling product names, and close the
     keyboard on Enter so the customer sees the matches.
     Pure UI: no data, no prices, no orders touched. */
  /* === search keyboard start === */
  (function searchKeyboard() {
    function init() {
      try {
        const input = document.getElementById('searchInput');
        if (!input) return false;
        if (input.dataset.synergyKeyboard) return true;
        input.dataset.synergyKeyboard = '1';
        input.setAttribute('enterkeyhint', 'search');
        input.setAttribute('autocomplete', 'off');
        input.setAttribute('autocorrect', 'off');
        input.setAttribute('autocapitalize', 'off');
        input.setAttribute('spellcheck', 'false');
        input.setAttribute('aria-label', 'ابحث عن مادة');
        input.addEventListener('keydown', (event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            input.blur();
          }
        });
        window.__synergySearchKeyboard = { input };
        return true;
      } catch (_) { return true; /* never break the storefront */ }
    }
    if (!init()) {
      let tries = 0;
      const timer = setInterval(() => {
        if (init() || ++tries > 20) clearInterval(timer);
      }, 500);
    }
  })();
  /* === search keyboard end === */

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
              const controls =
                document.getElementById('topControlsSection');
              const offset = 64 + (controls
                ? controls.getBoundingClientRect().height : 0);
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
          (root.querySelectorAll
            ? root.querySelectorAll('input.input-qty-box')
            : []).forEach(el => {
              if (!el.getAttribute('inputmode')) {
                el.setAttribute('inputmode', 'decimal');
              }
              if (!el.getAttribute('enterkeyhint')) {
                el.setAttribute('enterkeyhint', 'done');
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

  /* ================= Arabic search retry (بحث عربي) =================
     Customers often type قهوه for قهوة or حلوي for حلوى and land
     on «لا توجد قطع مطابقة». Only when a search yields zero
     results, retry once with the common Arabic spelling variants
     swapped (word-final ة/ه and ي/ى, hamza forms to ا, ؤ/ئ,
     Arabic-Indic digits to Latin, diacritics/tatweel dropped).
     If the retry also finds nothing, the customer's own text is
     restored exactly. Each typed query is tried at most once, so
     this can never loop. Pure UI: no data, prices, exchange rate
     or orders touched. */
  /* === arabic search retry start === */
  (function arabicSearchRetry() {
    try {
      const tried = new Set();
      let timer = null;
      let busy = false;
      function alternate(query) {
        let q = String(query || '')
          .replace(/[ً-ٰٟ]/g, '')
          .replace(/ـ/g, '')
          .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
          .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
          .replace(/[إأآٱ]/g, 'ا')
          .replace(/ؤ/g, 'و')
          .replace(/ئ/g, 'ي')
          .replace(/\s+/g, ' ')
          .trim();
        /* One spelling fix at a time: إيتي -> ايتي must not also
           swap its final ي, or the retry misses too. */
        if (q !== String(query || '').trim()) return q;
        q = q.split(' ').map(word => {
          if (word.endsWith('ة')) return word.slice(0, -1) + 'ه';
          if (word.endsWith('ه')) return word.slice(0, -1) + 'ة';
          if (word.endsWith('ى')) return word.slice(0, -1) + 'ي';
          if (word.endsWith('ي') && word.length > 2) {
            return word.slice(0, -1) + 'ى';
          }
          return word;
        }).join(' ');
        return q;
      }
      function resultCount() {
        try {
          if (typeof currentFilteredItems !== 'undefined' &&
              Array.isArray(currentFilteredItems)) {
            return currentFilteredItems.length;
          }
        } catch (_) {}
        return null;
      }
      function catalogReady() {
        try {
          return typeof currentProducts !== 'undefined' &&
            Array.isArray(currentProducts) &&
            currentProducts.length > 0;
        } catch (_) { return false; }
      }
      function rerun(input) {
        if (window.__synergySearchClear &&
            typeof window.__synergySearchClear.update === 'function') {
          window.__synergySearchClear.update();
        }
        if (typeof window.onFilterOrSortChanged === 'function') {
          window.onFilterOrSortChanged(true);
        } else {
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }
      function check() {
        try {
          if (busy) return;
          const input = document.getElementById('searchInput');
          if (!input || !catalogReady()) return;
          const query = (input.value || '').trim();
          if (!query || tried.has(query)) return;
          if (resultCount() !== 0) return;
          const alt = alternate(query);
          tried.add(query);
          if (!alt || alt === query) return;
          busy = true;
          input.value = alt;
          rerun(input);
          setTimeout(() => {
            try {
              /* Restore the customer's text if the retry also
                 found nothing and they have not typed since. */
              if (resultCount() === 0 && input.value === alt) {
                input.value = query;
                rerun(input);
              }
            } catch (_) { /* never break the storefront */ }
            busy = false;
          }, 350);
        } catch (_) { busy = false; }
      }
      function schedule() {
        if (timer) clearTimeout(timer);
        timer = setTimeout(check, 450);
      }
      function init() {
        const input = document.getElementById('searchInput');
        const grid = document.getElementById('productsGrid');
        if (!input || !grid) return false;
        if (input.dataset.synergyArabicRetry) return true;
        input.dataset.synergyArabicRetry = '1';
        input.addEventListener('input', schedule);
        if ('MutationObserver' in window) {
          new MutationObserver(schedule)
            .observe(grid, { childList: true });
        }
        window.__synergyArabicSearch = { alternate, check };
        return true;
      }
      if (!init()) {
        let tries = 0;
        const retry = setInterval(() => {
          if (init() || ++tries > 20) clearInterval(retry);
        }, 500);
      }
    } catch (_) { /* search retry must never break the storefront */ }
  })();
  /* === arabic search retry end === */

  /* ================= company tab reveal (تبويب الشركة) =================
     On phones the company tabs are one swipeable row, so the tab
     a customer taps is often half-cut at the edge — after the
     list re-renders they cannot see which company they picked.
     If the tapped tab is not fully inside the tabs row, scroll
     the row (never the page) just enough to reveal it whole.
     Fully visible tabs do nothing, so there is no jitter.
     Only tabs that call selectCompanyTab; rep tools sharing
     the class are untouched. Pure UI: no data, prices,
     exchange rate or orders touched. */
  /* === company tab reveal start === */
  (function companyTabReveal() {
    try {
      document.addEventListener('click', (event) => {
        try {
          const btn = event.target.closest &&
            event.target.closest('button.company-tab');
          if (!btn) return;
          const handler = btn.getAttribute('onclick') || '';
          if (!handler.includes('selectCompanyTab')) return;
          const row = btn.closest('.company-tabs-container');
          if (!row || row.scrollWidth <= row.clientWidth) return;
          /* Let the page's own handler mark it active first. */
          setTimeout(() => {
            try {
              const btnRect = btn.getBoundingClientRect();
              const rowRect = row.getBoundingClientRect();
              const margin = 8;
              let delta = 0;
              if (btnRect.left < rowRect.left + margin) {
                delta = btnRect.left - (rowRect.left + margin);
              } else if (btnRect.right > rowRect.right - margin) {
                delta = btnRect.right - (rowRect.right - margin);
              }
              if (!delta) return;
              const reduceMotion = window.matchMedia &&
                window.matchMedia(
                  '(prefers-reduced-motion: reduce)').matches;
              row.scrollBy({
                left: delta,
                behavior: reduceMotion ? 'auto' : 'smooth'
              });
            } catch (_) { /* never break the storefront */ }
          }, 80);
        } catch (_) { /* never break the storefront */ }
      });
      window.__synergyTabReveal = true;
    } catch (_) { /* never break the storefront */ }
  })();
  /* === company tab reveal end === */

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
      const style = document.createElement('style');
      style.id = 'synergyHowtoStyle';
      style.textContent = `
#synergyHowtoBtn{position:fixed;inset-inline-start:12px;bottom:92px;z-index:95;border:none;border-radius:999px;background:linear-gradient(135deg,#ff7828,#ea580c);color:#fff;font:inherit;font-size:0.92rem;font-weight:900;padding:11px 18px;box-shadow:0 8px 22px rgba(234,88,12,0.45);cursor:pointer;touch-action:manipulation}
#synergyHowtoBtn:active{transform:scale(0.96)}
#synergyHowtoBtn.synergy-howto-pulse{animation:synergyHowtoPulse 1.6s ease-in-out infinite}
@keyframes synergyHowtoPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.07)}}
@media (prefers-reduced-motion:reduce){#synergyHowtoBtn.synergy-howto-pulse{animation:none}}
#synergyHowtoOverlay{position:fixed;inset:0;z-index:10003;display:none;align-items:center;justify-content:center;background:rgba(2,6,23,0.72);padding:16px}
#synergyHowtoPanel{width:min(380px,100%);background:linear-gradient(160deg,#0f172a,#1e293b);color:#f8fafc;border:1px solid rgba(255,120,40,0.45);border-radius:20px;padding:22px 20px;direction:rtl;font-family:inherit;box-shadow:0 18px 50px rgba(0,0,0,0.5)}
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
      overlay.innerHTML =
        '<section id="synergyHowtoPanel" role="dialog" ' +
        'aria-modal="true" aria-label="كيف بطلب؟">' +
        '<h2>الطلب سهل، ٣ خطوات 👇</h2>' +
        '<div class="synergy-howto-step">' +
        '<div class="synergy-howto-num">١</div><div>' +
        '<b>🛒 اختر المادة</b>' +
        '<span>تصفّح الشركات أو ابحث عن المادة يلي بدك ياها</span>' +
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

      function close() { overlay.style.display = 'none'; }
      btn.addEventListener('click', () => {
        overlay.style.display = 'flex';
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
        setInterval(syncVisibility, 1500);
        try {
          new MutationObserver(syncVisibility).observe(
            document.body, { childList: true });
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

  /* ================= recent searches (آخر بحثاتك) =================
     Repeat customers search the same items every order. Remember
     the last few successful searches on this device only and
     show them as tappable chips under the search box while it is
     empty; one tap re-runs the search, ✕ forgets them all.
     New customers with no history yet get popular-search chips
     instead (بحثات شائعة), so a first visit still starts with
     one tap. Pure UI + localStorage: no data or orders touched. */
  /* === recent searches start === */
  (function recentSearches() {
    const KEY = 'synergyRecentSearches';
    function load() {
      try {
        const list = JSON.parse(window.localStorage.getItem(KEY) || '[]');
        return Array.isArray(list)
          ? list.filter(s => typeof s === 'string' && s.trim()).slice(0, 5)
          : [];
      } catch (_) { return []; }
    }
    function save(list) {
      try { window.localStorage.setItem(KEY, JSON.stringify(list)); }
      catch (_) {}
    }
    function init() {
      try {
        const input = document.getElementById('searchInput');
        if (!input) return false;
        if (document.getElementById('synergyRecentSearches')) return true;
        const row = input.closest('.search-and-sort-row') ||
          input.parentElement;
        if (!row || !row.parentElement) return false;
        const style = document.createElement('style');
        style.id = 'synergyRecentSearchStyles';
        style.textContent =
          '#synergyRecentSearches{display:none;flex-wrap:wrap;gap:6px;' +
          'align-items:center;padding:4px 4px 0}' +
          '#synergyRecentSearches.synergy-recent-show{display:flex}' +
          '#synergyRecentSearches .synergy-recent-label{' +
          'font-size:0.75rem;font-weight:700;color:var(--text-muted,#888)}' +
          '#synergyRecentSearches button{border:1px solid ' +
          'rgba(234,88,12,0.35);background:rgba(255,120,40,0.10);' +
          'color:#ea580c;border-radius:999px;padding:5px 12px;' +
          'font-size:0.82rem;font-weight:800;cursor:pointer;' +
          'min-height:32px;max-width:100%;overflow:hidden;' +
          'text-overflow:ellipsis;white-space:nowrap}' +
          '#synergyRecentSearches .synergy-recent-clear{' +
          'border:none;background:none;color:var(--text-muted,#888);' +
          'padding:5px 6px}';
        document.head.appendChild(style);
        const box = document.createElement('div');
        box.id = 'synergyRecentSearches';
        const count = document.getElementById('synergyResultCount');
        if (count && count.parentElement === row.parentElement) {
          row.parentElement.insertBefore(box, count.nextSibling);
        } else {
          row.parentElement.insertBefore(box, row.nextSibling);
        }
        const POPULAR = ['قهوة', 'علكة', 'كاستانيا',
          'بسكويت', 'مينتوس', 'شوكولا'];
        function render() {
          const list = load();
          const empty = !(input.value && input.value.trim());
          const popular = list.length === 0;
          const terms = popular ? POPULAR : list;
          box.textContent = '';
          box.classList.toggle('synergy-recent-show', empty);
          if (!empty) return;
          const label = document.createElement('span');
          label.className = 'synergy-recent-label';
          label.textContent = popular
            ? '🔥 بحثات شائعة:' : '🕘 آخر بحثاتك:';
          box.appendChild(label);
          terms.forEach(term => {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.textContent = term;
            chip.setAttribute('aria-label', 'ابحث عن ' + term);
            chip.addEventListener('click', () => {
              input.value = term;
              if (window.__synergySearchClear &&
                  typeof window.__synergySearchClear.update === 'function') {
                window.__synergySearchClear.update();
              }
              if (typeof window.onFilterOrSortChanged === 'function') {
                window.onFilterOrSortChanged(true);
              } else {
                input.dispatchEvent(new Event('input', { bubbles: true }));
              }
              render();
            });
            box.appendChild(chip);
          });
          if (!popular) {
            const clear = document.createElement('button');
            clear.type = 'button';
            clear.className = 'synergy-recent-clear';
            clear.textContent = '✕ مسح';
            clear.setAttribute('aria-label', 'مسح آخر البحثات');
            clear.addEventListener('click', () => { save([]); render(); });
            box.appendChild(clear);
          }
        }
        let timer = null;
        input.addEventListener('input', () => {
          render();
          if (timer) clearTimeout(timer);
          timer = setTimeout(() => {
            try {
              const term = (input.value || '').trim().slice(0, 40);
              if (term.length < 2) return;
              let found = true;
              try {
                if (typeof currentFilteredItems !== 'undefined' &&
                    Array.isArray(currentFilteredItems)) {
                  found = currentFilteredItems.length > 0;
                }
              } catch (_) {}
              if (!found) return;
              const list = load().filter(s =>
                s.toLowerCase() !== term.toLowerCase());
              list.unshift(term);
              save(list.slice(0, 5));
            } catch (_) {}
          }, 1500);
        });
        input.addEventListener('focus', render);
        render();
        window.__synergyRecentSearches = { render, load };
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
  /* === recent searches end === */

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
      document.addEventListener('pointerdown', event => {
        try {
          const btn = event.target && event.target.closest &&
            event.target.closest('.btn-stepper,.btn-qty-step');
          if (btn && navigator.vibrate) navigator.vibrate(8);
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
     Small dismissible hint under the search row, customers only.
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
          const input = document.getElementById('searchInput');
          if (!input) return false;
          if (document.getElementById('synergyChromeHint')) return true;
          const row = input.closest('.search-and-sort-row') || input.parentElement;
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
          dismiss.textContent = '✕';
          dismiss.setAttribute('aria-label', 'إخفاء التنبيه');
          dismiss.addEventListener('click', () => {
            box.style.display = 'none';
            try { window.localStorage.setItem(KEY, '1'); } catch (_) {}
          });
          box.appendChild(dismiss);
          const recent = document.getElementById('synergyRecentSearches');
          if (recent && recent.parentElement === row.parentElement) {
            row.parentElement.insertBefore(box, recent.nextSibling);
          } else {
            row.parentElement.insertBefore(box, row.nextSibling);
          }
          const syncVisibility = () => {
            let customer = true;
            try {
              customer = (typeof isCustomerMode === 'undefined') ||
                Boolean(isCustomerMode);
            } catch (_) {}
            if (box.style.display !== 'none' || customer) {
              box.style.display = customer ? '' : 'none';
            }
          };
          syncVisibility();
          setInterval(syncVisibility, 1500);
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
     clear next step: search by name, or share the site with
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
        sub.textContent = 'ما لقيت اللي بدك ياه؟ ابحث بالاسم، ' +
          'أو شارك الموقع مع زبون تاني.';
        box.appendChild(sub);
        const actions = document.createElement('div');
        actions.className = 'synergy-end-actions';
        const searchBtn = document.createElement('button');
        searchBtn.type = 'button';
        searchBtn.textContent = '🔍 ابحث عن مادة';
        searchBtn.addEventListener('click', () => {
          try {
            const input = document.getElementById('searchInput');
            if (input) {
              input.scrollIntoView({ block: 'center' });
              input.focus({ preventScroll: true });
            } else {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          } catch (_) {}
        });
        actions.appendChild(searchBtn);
        const shareBtn = document.createElement('button');
        shareBtn.type = 'button';
        shareBtn.textContent = '📤 شارك الموقع';
        shareBtn.addEventListener('click', () => {
          try {
            const existing =
              document.getElementById('synergyShareBtn');
            if (existing) { existing.click(); return; }
            const url = window.location.href.split('#')[0];
            if (navigator.share) {
              navigator.share({
                title: 'سينرجي للتوزيع', url
              }).catch(() => {});
            } else if (navigator.clipboard) {
              navigator.clipboard.writeText(url).then(() => {
                sub.textContent = '✅ اننسخ رابط الموقع';
              }).catch(() => {});
            }
          } catch (_) {}
        });
        actions.appendChild(shareBtn);
        box.appendChild(actions);
        grid.parentElement.insertBefore(box, grid.nextSibling);
        const syncVisibility = () => {
          try {
            box.style.display =
              grid.querySelector('.product-card') ? '' : 'none';
          } catch (_) {}
        };
        syncVisibility();
        setInterval(syncVisibility, 1500);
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

  /* ================= net notice (تنبيه النت) =================
     In the market the connection drops mid-order and the customer
     cannot tell whether the site froze or the net did. A small
     pill (taps pass through it) says the net is out and work can
     continue — orders and edits already queue on-device and sync
     when it returns — then confirms «رجع النت» briefly on
     reconnect. Pure UI: no data, prices, rate or orders touched. */
  /* === net notice start === */
  (function netNotice() {
    try {
      if (document.getElementById('synergyNetNotice')) return;
      const style = document.createElement('style');
      style.id = 'synergyNetNoticeStyles';
      style.textContent =
        '#synergyNetNotice{position:fixed;left:50%;' +
        'transform:translateX(-50%) translateY(16px);' +
        'bottom:calc(env(safe-area-inset-bottom,0px) + 148px);' +
        'z-index:9000;max-width:92vw;width:max-content;' +
        'padding:10px 16px;border-radius:999px;' +
        'background:#111827;color:#fff;font-size:0.85rem;' +
        'font-weight:800;line-height:1.5;text-align:center;' +
        'border:1px solid rgba(255,120,40,0.65);' +
        'box-shadow:0 10px 28px rgba(2,6,23,0.45);' +
        'opacity:0;pointer-events:none;' +
        'transition:opacity 0.25s ease,transform 0.25s ease}' +
        '#synergyNetNotice.show{opacity:1;' +
        'transform:translateX(-50%) translateY(0)}' +
        '#synergyNetNotice.online{border-color:' +
        'rgba(16,185,129,0.7)}';
      document.head.appendChild(style);
      const pill = document.createElement('div');
      pill.id = 'synergyNetNotice';
      pill.setAttribute('role', 'status');
      pill.setAttribute('aria-live', 'polite');
      document.body.appendChild(pill);
      let hideTimer = null;
      let wasOffline = false;
      const showOffline = () => {
        try {
          wasOffline = true;
          if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
          pill.classList.remove('online');
          pill.textContent = '📴 انقطع النت — فيك تكمل تصفح ' +
            'وتجهيز طلبك، وكلشي بينزامن بس يرجع النت';
          pill.classList.add('show');
        } catch (_) {}
      };
      const showOnline = () => {
        try {
          if (!wasOffline) return;
          wasOffline = false;
          pill.classList.add('online');
          pill.textContent = '✅ رجع النت';
          pill.classList.add('show');
          if (hideTimer) clearTimeout(hideTimer);
          hideTimer = setTimeout(() => {
            pill.classList.remove('show');
          }, 2500);
        } catch (_) {}
      };
      window.addEventListener('offline', showOffline);
      window.addEventListener('online', showOnline);
      if (navigator.onLine === false) showOffline();
      window.__synergyNetNotice = { showOffline, showOnline };
    } catch (_) { /* never break the storefront */ }
  })();
  /* === net notice end === */

  showSession();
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

  // Search synonyms: customers typing the old spelling (شوكلا، نعنع،
  // ايتي، اركو، بالوز) still find the corrected names.
  function normalizeSearchQuery(q) {
    if (typeof q !== 'string') return q;
    return q.replace(/شوكلة/g, 'شوكولا')
            .replace(/شوكلا/g, 'شوكولا')
            .replace(/بالوز/g, 'باللوز')
            .replace(/ايتي/g, 'إيتي')
            .replace(/اركو/g, 'أركو')
            .replace(/النعنع/g, 'النعناع')
            .replace(/بالنعنع/g, 'بالنعناع')
            .replace(/نعنع/g, 'نعناع');
  }

  function wrapSearch() {
    try {
      var original = window.onFilterOrSortChanged;
      if (typeof original !== 'function') return false;
      if (original.__synergyNameSearch) return true;
      var wrapper = function () {
        var result = original.apply(this, arguments);
        try {
          if (typeof searchQuery !== 'undefined' &&
              typeof searchQuery === 'string') {
            var normalized = normalizeSearchQuery(searchQuery);
            if (normalized !== searchQuery) {
              searchQuery = normalized;
              if (typeof renderCatalog === 'function') renderCatalog();
            }
          }
        } catch (_) {}
        return result;
      };
      wrapper.__synergyNameSearch = true;
      window.onFilterOrSortChanged = wrapper;
      return true;
    } catch (_) {
      return false;
    }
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
    var c = wrapSearch();
    if ((a && b && c) || tries > 120) {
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
      '.stepper-bar{display:flex;align-items:center;gap:4px}' +
      '.btn-stepper{flex:0 0 auto;width:44px;height:44px;' +
      'min-width:44px;min-height:44px;touch-action:manipulation}' +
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

  try {
    if (window.MutationObserver && document.body) {
      var queued = false;
      new MutationObserver(function () {
        if (queued) return;
        queued = true;
        window.setTimeout(function () {
          queued = false;
          purgePlusOneBoxButtons(document);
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
   «انا باخد طلبيات» + WhatsApp 0937 281 077. Owner's own
   day classification (2026-12-15). Footer card after the
   product grid (owner: «حطلي رقمي تحت بشكل مرتب»). Static,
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
      'min-height:52px;padding:10px 14px;' +
      'border-radius:12px;background:#22c55e;color:#fff;' +
      'font-weight:900;font-size:1rem;text-decoration:none}' +
      '#synergyContact .sc-wa:active{background:#16a34a}' +
      '#synergyContact .sc-num{direction:ltr;unicode-bidi:embed}' +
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
    a.innerHTML = '💬 اطلب واتساب <span class="sc-num">0937 281 077</span>';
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
        new MutationObserver(function () { inject(); })
          .observe(document.body, { childList: true, subtree: true });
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
   images, search clear, empty-search show-all, back-to-top,
   focus-visible and reduced-motion already exist — not duplicated.
   This batch adds only what was missing, pure UI, no data/prices/
   names/orders touched, nothing floating over products:
   1) bigger tap targets (cart actions 36px -> 44px, company tabs,
      sort select, search input);
   2) company-tabs edge fade so customers see the row scrolls;
   3) popular-search suggestion chips in the no-results state;
   4) share + back-to-top buttons inside the footer contact card.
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
      '#searchInput{min-height:44px}' +
      '.company-tabs-container.synergy-fade-end{-webkit-mask-image:linear-gradient(to left,transparent 0,#000 28px);mask-image:linear-gradient(to left,transparent 0,#000 28px)}' +
      '.company-tabs-container.synergy-fade-start{-webkit-mask-image:linear-gradient(to right,transparent 0,#000 28px);mask-image:linear-gradient(to right,transparent 0,#000 28px)}' +
      '.company-tabs-container.synergy-fade-both{-webkit-mask-image:linear-gradient(to right,transparent 0,#000 28px,#000 calc(100% - 28px),transparent 100%);mask-image:linear-gradient(to right,transparent 0,#000 28px,#000 calc(100% - 28px),transparent 100%)}' +
      '.synergy-suggest-wrap{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin:14px auto 4px;max-width:420px}' +
      '.synergy-suggest-chip{min-height:44px;padding:8px 16px;border-radius:999px;border:1.5px solid rgba(234,88,12,0.55);background:rgba(234,88,12,0.08);color:inherit;font:inherit;font-weight:800;cursor:pointer;touch-action:manipulation}' +
      '.synergy-suggest-chip:active{transform:scale(0.97)}' +
      '#synergyContact .sc-actions{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:16px}' +
      '#synergyContact .sc-actions button{min-height:44px;padding:8px 18px;border-radius:999px;border:1.5px solid rgba(34,197,94,0.55);background:transparent;color:inherit;font:inherit;font-weight:800;cursor:pointer;touch-action:manipulation}';
    (document.head || document.documentElement).appendChild(style);

    /* 2) Tabs edge fade. RTL: scroll starts at the right edge;
       |scrollLeft| grows as the customer swipes toward the left. */
    function updateTabsFade() {
      try {
        var row = document.querySelector('.company-tabs-container');
        if (!row) return;
        var max = row.scrollWidth - row.clientWidth;
        row.classList.remove('synergy-fade-start',
          'synergy-fade-end', 'synergy-fade-both');
        if (max <= 4) return;
        var pos = Math.abs(row.scrollLeft || 0);
        var atStart = pos <= 4;
        var atEnd = pos >= max - 4;
        if (!atStart && !atEnd) row.classList.add('synergy-fade-both');
        else if (atStart) row.classList.add('synergy-fade-end');
        else if (atEnd) row.classList.add('synergy-fade-start');
      } catch (_) {}
    }

    /* 3) No-results suggestions. */
    var SUGGESTIONS = ['كومبو', 'مينتوس', 'مارشميلو', 'قهوة', 'شوكولا'];
    function scanEmpty() {
      try {
        var grid = document.getElementById('productsGrid');
        var input = document.getElementById('searchInput');
        if (!grid || !input || !input.value.trim()) return;
        Array.prototype.forEach.call(grid.children, function (el) {
          if (!el.textContent ||
              el.textContent.indexOf('لا توجد قطع مطابقة') === -1 ||
              el.querySelector('.synergy-suggest-wrap')) return;
          var wrap = document.createElement('div');
          wrap.className = 'synergy-suggest-wrap';
          wrap.setAttribute('aria-label', 'اقتراحات بحث');
          SUGGESTIONS.forEach(function (word) {
            var chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'synergy-suggest-chip';
            chip.textContent = word;
            chip.addEventListener('click', function () {
              input.value = word;
              if (window.__synergySearchClear &&
                  typeof window.__synergySearchClear.update === 'function') {
                window.__synergySearchClear.update();
              }
              if (typeof window.onFilterOrSortChanged === 'function') {
                window.onFilterOrSortChanged(true);
              } else {
                input.dispatchEvent(new Event('input', { bubbles: true }));
              }
            });
            wrap.appendChild(chip);
          });
          el.appendChild(wrap);
        });
      } catch (_) {}
    }

    /* 4) Footer share + back-to-top (inside contact card). */
    function ensureFooterActions() {
      try {
        var card = document.getElementById('synergyContact');
        if (!card || card.querySelector('.sc-actions')) return;
        var row = document.createElement('div');
        row.className = 'sc-actions';
        var share = document.createElement('button');
        share.type = 'button';
        share.textContent = '🔗 شارك الكتالوج';
        share.setAttribute('aria-label', 'مشاركة الكتالوج');
        share.addEventListener('click', function () {
          var url = 'https://essa332211-source.github.io/synergy-catalog-site/';
          var data = { title: 'سينرجي للتوزيع', text: 'كتالوج سينرجي للتوزيع — للطلبات واتساب 0937 281 077', url: url };
          if (navigator.share) {
            navigator.share(data).catch(function () {});
          } else if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(url).then(function () {
              if (typeof showToast === 'function') showToast('🔗 انتسخ رابط الكتالوج');
            }).catch(function () {});
          }
        });
        var top = document.createElement('button');
        top.type = 'button';
        top.textContent = '⬆️ ارجع لفوق';
        top.setAttribute('aria-label', 'ارجع لأعلى الصفحة');
        top.addEventListener('click', function () {
          var reduce = window.matchMedia &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
        });
        row.appendChild(share);
        row.appendChild(top);
        card.appendChild(row);
      } catch (_) {}
    }

    function tick() { updateTabsFade(); scanEmpty(); ensureFooterActions(); }
    var tries = 0;
    var timer = window.setInterval(function () {
      tick();
      if (++tries > 40) window.clearInterval(timer);
    }, 500);
    document.addEventListener('scroll', function (e) {
      if (e.target && e.target.classList &&
          e.target.classList.contains('company-tabs-container')) {
        updateTabsFade();
      }
    }, true);
    window.addEventListener('resize', updateTabsFade);
    try {
      if (window.MutationObserver && document.body) {
        var queued = false;
        new MutationObserver(function () {
          if (queued) return;
          queued = true;
          window.setTimeout(function () { queued = false; tick(); }, 120);
        }).observe(document.body, { childList: true, subtree: true });
      }
    } catch (_) {}
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', tick);
    } else { tick(); }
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
    window.setInterval(tick, 5000);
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
      window.setInterval(render, 5000);
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', start);
    } else {
      start();
    }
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
    var AREAS = [
      ['الثلاثاء', ['التل', 'منين', 'صيدنايا', 'معرة', 'حلبون', 'دريج']],
      ['الخميس', ['النبك', 'دير عطية', 'قارة', 'يبرود']],
      ['السبت', ['قطيفة وما حولها']],
      ['الأحد', ['دوما', 'حرستا']]
    ];
    var OTHER = 'منطقة تانية';
    var AREA_KEY = 'synergy_order_area_v1';
    var NAME_KEY = 'synergy_order_name_v1';

    function dayFor(area) {
      for (var i = 0; i < AREAS.length; i++) {
        if (AREAS[i][1].indexOf(area) !== -1) return AREAS[i][0];
      }
      return area === OTHER ? 'حسب الاتفاق' : '';
    }
    function customerMode() {
      try { return typeof isCustomerMode === 'undefined' || !!isCustomerMode; }
      catch (_) { return true; }
    }
    function store(k, v) { try { localStorage.setItem(k, v); } catch (_) {} }
    function recall(k) { try { return localStorage.getItem(k) || ''; } catch (_) { return ''; } }

    function inject() {
      var box = document.querySelector('#quickCartDrawer .order-name-box');
      if (!box) return false;
      /* Owner 2026-12-17 «مابدي ياه»: the area picker is gone
         entirely — never injected, and any leftover node from a
         previous version is removed, in every mode. */
      var stale = document.getElementById('synergyOrderArea');
      if (stale) {
        var wrap = stale.closest ? stale.closest('.synergy-order-area-wrap') : null;
        (wrap || stale).remove();
      }
      var nameInp = document.getElementById('currentOrderNameInput');
      if (nameInp && customerMode() && !nameInp.dataset.synergyNameWired) {
        nameInp.dataset.synergyNameWired = '1';
        if (!nameInp.value && recall(NAME_KEY)) {
          nameInp.value = recall(NAME_KEY);
          try { nameInp.dispatchEvent(new Event('input', { bubbles: true })); } catch (_) {}
        }
        nameInp.addEventListener('input', function () { store(NAME_KEY, nameInp.value.trim()); });
      }
      return true;
    }

    function missingField() {
      /* Owner 2026-12-17: only the name is required; area
         selection is cancelled entirely and must never
         block sending. */
      var nameInp = document.getElementById('currentOrderNameInput');
      if (nameInp && !nameInp.value.trim()) return { el: nameInp, msg: '✍️ اكتب اسم المحل أو الزبون قبل الإرسال' };
      return null;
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
        inject();
        if (customerMode()) {
          var hasItems = false;
          try {
            hasItems = typeof currentProducts !== 'undefined' &&
              currentProducts.some(function (p) { return p.orderedQty > 0 && !p.isHidden; });
          } catch (_) {}
          var miss = hasItems ? missingField() : null;
          if (miss) {
            try { if (typeof openQuickCartDrawer === 'function') openQuickCartDrawer(); } catch (_) {}
            if (typeof showToast === 'function') showToast(miss.msg);
            setTimeout(function () {
              try { miss.el.focus(); miss.el.scrollIntoView({ block: 'center' }); } catch (_) {}
            }, 350);
            return;
          }
        }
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
      inject(); wrapSend();
      var tries = 0;
      var t = setInterval(function () {
        inject(); wrapSend();
        if (++tries > 20) clearInterval(t);
      }, 1000);
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', start);
    } else { start(); }
    window.__synergyOrderArea = { dayFor: dayFor, rewriteUrl: rewriteUrl };
  } catch (_) { /* never break ordering */ }
})();
/* === structured WhatsApp order end === */

/* redeploy retrigger 2026-12-16 structured order */

/* === multi-word search + invoice preview sync (2026-12-16) ===
   Live customer check after the structured WhatsApp order:
   1) «كومبو إيتي» (words reversed vs the product name) found
      nothing, while «كومبو» alone found it. Multi-word search
      now matches every word separately, in any order (AND),
      after the existing old-spelling normalization
      (شوكلا/نعنع/ايتي/اركو). Single-word search is untouched,
      hidden items stay hidden (the native render still runs
      through the customer-visibility guard), names/prices
      untouched.
   2) «معاينة الفاتورة» showed the item and total but no
      area/distribution-day line, and its customer-name field
      was empty despite the cart name being filled. The preview
      now mirrors the cart name + chosen area/day (same values
      as the WhatsApp message), exactly once, updating in place
      on reopen/reload. Reversible: delete this block. */
(function () {
  'use strict';
  try {
    if (window.__synergySearchInvoiceFix) return;
    window.__synergySearchInvoiceFix = true;

    /* ---------- shared Arabic normalization ---------- */
    // Existing old-spelling synonyms (same as normalizeSearchQuery
    // in the customer-visibility guard above).
    function synonymNormalize(q) {
      return String(q == null ? '' : q)
        .replace(/شوكلة/g, 'شوكولا')
        .replace(/شوكلا/g, 'شوكولا')
        .replace(/بالوز/g, 'باللوز')
        .replace(/ايتي/g, 'إيتي')
        .replace(/اركو/g, 'أركو')
        .replace(/النعنع/g, 'النعناع')
        .replace(/بالنعنع/g, 'بالنعناع')
        .replace(/نعنع/g, 'نعناع');
    }
    // Folded form for AND matching, applied identically to the
    // query words and to product/card text: hamza forms, ة/ه,
    // ى/ي, diacritics/tatweel and Arabic-Indic digits.
    function fold(q) {
      return synonymNormalize(q)
        .replace(/[ً-ٰٟ]/g, '')
        .replace(/ـ/g, '')
        .replace(/[٠-٩]/g, function (d) {
          return '٠١٢٣٤٥٦٧٨٩'.indexOf(d);
        })
        .replace(/[۰-۹]/g, function (d) {
          return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d);
        })
        .replace(/[إأآٱ]/g, 'ا')
        .replace(/ؤ/g, 'و')
        .replace(/ئ/g, 'ي')
        .replace(/ى/g, 'ي')
        .replace(/ة/g, 'ه')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
    }
    function queryWords(q) {
      return fold(q).split(' ').filter(function (w) { return !!w; });
    }
    function productHaystack(p) {
      if (!p) return '';
      var parts = [p.name, p.brand, p.category, p._srcFlavor];
      if (Array.isArray(p.flavors)) parts = parts.concat(p.flavors);
      return fold(parts.filter(function (s) {
        return typeof s === 'string';
      }).join(' '));
    }
    function matchesAll(haystack, words) {
      for (var i = 0; i < words.length; i++) {
        if (haystack.indexOf(words[i]) === -1) return false;
      }
      return true;
    }

    /* ---------- 1) multi-word AND search ---------- */
    var applying = false;
    var activeWords = null; // folded words while AND results show

    function currentQuery() {
      try {
        if (typeof searchQuery !== 'undefined' &&
            typeof searchQuery === 'string' && searchQuery.trim()) {
          return searchQuery;
        }
      } catch (_) {}
      var input = document.getElementById('searchInput');
      return input ? (input.value || '') : '';
    }

    function hideNonMatchingCards() {
      if (!activeWords) return;
      var grid = document.getElementById('productsGrid');
      if (!grid) return;
      Array.prototype.forEach.call(
        grid.querySelectorAll('.product-card'), function (card) {
          var ok = matchesAll(fold(card.textContent || ''), activeWords);
          if (!ok && card.style.display !== 'none') {
            card.style.display = 'none';
            card.setAttribute('data-synergy-mw-hidden', '1');
          } else if (ok &&
              card.getAttribute('data-synergy-mw-hidden') === '1') {
            card.style.display = '';
            card.removeAttribute('data-synergy-mw-hidden');
          }
        });
    }

    var gridObserved = false;
    function observeGrid() {
      if (gridObserved || !window.MutationObserver) return;
      var grid = document.getElementById('productsGrid');
      if (!grid) return;
      gridObserved = true;
      // Chunked rendering appends more cards on scroll; hide the
      // non-matching ones as they arrive.
      new MutationObserver(function () { hideNonMatchingCards(); })
        .observe(grid, { childList: true });
    }

    function updateResultCount(n) {
      var label = document.getElementById('synergyResultCount');
      if (label) {
        var text = 'عرض ' + n + ' مادة';
        if (label.textContent !== text) label.textContent = text;
      }
    }

    function wrapRenderCatalog() {
      var original = window.renderCatalog;
      if (typeof original !== 'function') return false;
      if (original.__synergyMultiWordSearch) return true;
      var wrapper = function () {
        var rawQuery = currentQuery();
        var words = queryWords(rawQuery);
        if (applying || words.length < 2) {
          if (words.length < 2) activeWords = null;
          return original.apply(this, arguments);
        }
        // Pick the rarest word (native spelling) so the page's own
        // filter renders a small superset of the AND matches,
        // respecting the company tab and hidden-item guard.
        var nativeWords = synonymNormalize(rawQuery)
          .replace(/\s+/g, ' ').trim().split(' ')
          .filter(function (w) { return !!w; });
        var products = [];
        try {
          if (typeof currentProducts !== 'undefined' &&
              Array.isArray(currentProducts)) {
            products = currentProducts;
          }
        } catch (_) {}
        var rarest = null;
        var rarestCount = Infinity;
        nativeWords.forEach(function (w) {
          var lw = w.toLowerCase();
          var count = 0;
          products.forEach(function (p) {
            var hay = ((p && p.name) || '') + ' ' +
              ((p && p.brand) || '') + ' ' +
              ((p && p.category) || '');
            if (hay.toLowerCase().indexOf(lw) !== -1) count++;
          });
          if (count > 0 && count < rarestCount) {
            rarestCount = count;
            rarest = w;
          }
        });
        if (!rarest) {
          // No word matches natively: let the page show its own
          // empty state (and the Arabic-spelling retry run).
          activeWords = null;
          return original.apply(this, arguments);
        }
        applying = true;
        var result;
        try {
          try { searchQuery = rarest; } catch (_) {}
          result = original.apply(this, arguments);
          var filtered = [];
          try {
            if (typeof currentFilteredItems !== 'undefined' &&
                Array.isArray(currentFilteredItems)) {
              filtered = currentFilteredItems;
            }
          } catch (_) {}
          var matched = filtered.filter(function (p) {
            return matchesAll(productHaystack(p), words);
          });
          if (!matched.length) {
            // Native empty state for the full phrase.
            activeWords = null;
            try { searchQuery = synonymNormalize(rawQuery); }
            catch (_) {}
            result = original.apply(this, arguments);
          } else {
            activeWords = words;
            try { currentFilteredItems = matched; } catch (_) {}
            observeGrid();
            hideNonMatchingCards();
            updateResultCount(matched.length);
          }
        } finally {
          try { searchQuery = synonymNormalize(rawQuery); }
          catch (_) {}
          applying = false;
        }
        return result;
      };
      wrapper.__synergyMultiWordSearch = true;
      window.renderCatalog = wrapper;
      return true;
    }

    // Safety net: if some search path bypasses renderCatalog and
    // a multi-word query lands on zero while AND matches exist,
    // re-render once per query through the wrapped renderer.
    var lastForcedQuery = '';
    var forceTimer = null;
    function scheduleForceCheck() {
      if (forceTimer) clearTimeout(forceTimer);
      forceTimer = setTimeout(function () {
        try {
          var input = document.getElementById('searchInput');
          if (!input) return;
          var q = (input.value || '').trim();
          var words = queryWords(q);
          if (words.length < 2 || q === lastForcedQuery) return;
          var count = null;
          try {
            if (typeof currentFilteredItems !== 'undefined' &&
                Array.isArray(currentFilteredItems)) {
              count = currentFilteredItems.length;
            }
          } catch (_) {}
          if (count !== 0) return;
          var any = false;
          try {
            if (typeof currentProducts !== 'undefined' &&
                Array.isArray(currentProducts)) {
              any = currentProducts.some(function (p) {
                return p && !p.isHidden &&
                  matchesAll(productHaystack(p), words);
              });
            }
          } catch (_) {}
          if (!any) return;
          lastForcedQuery = q;
          try { searchQuery = q; } catch (_) {}
          if (typeof window.renderCatalog === 'function') {
            window.renderCatalog();
          }
        } catch (_) {}
      }, 600);
    }

    /* ---------- 2) invoice preview mirrors cart ---------- */
    var AREAS = [
      ['الثلاثاء', ['التل', 'منين', 'صيدنايا', 'معرة', 'حلبون', 'دريج']],
      ['الخميس', ['النبك', 'دير عطية', 'قارة', 'يبرود']],
      ['السبت', ['قطيفة وما حولها']],
      ['الأحد', ['دوما', 'حرستا']]
    ];
    var OTHER = 'منطقة تانية';
    function dayFor(area) {
      try {
        if (window.__synergyOrderArea &&
            typeof window.__synergyOrderArea.dayFor === 'function') {
          return window.__synergyOrderArea.dayFor(area);
        }
      } catch (_) {}
      for (var i = 0; i < AREAS.length; i++) {
        if (AREAS[i][1].indexOf(area) !== -1) return AREAS[i][0];
      }
      return area === OTHER ? 'حسب الاتفاق' : '';
    }
    function recall(key) {
      try { return localStorage.getItem(key) || ''; }
      catch (_) { return ''; }
    }
    function cartName() {
      var inp = document.getElementById('currentOrderNameInput');
      if (inp && inp.value.trim()) return inp.value.trim();
      try {
        if (typeof currentOrderName !== 'undefined' &&
            String(currentOrderName || '').trim()) {
          return String(currentOrderName).trim();
        }
      } catch (_) {}
      return recall('synergy_order_name_v1').trim();
    }
    function cartArea() {
      /* Owner 2026-12-17 «مابدي ياه»: no area/day line on any
         invoice (the HD invoice shares this DOM), customer or
         rep. Returning '' makes syncInvoicePreview remove any
         existing area line. */
      return '';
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
        // Area/day line: one element, updated in place.
        var lines = document.querySelectorAll(
          '#synergyInvoiceAreaLine');
        var line = lines.length ? lines[0] : null;
        for (var i = 1; i < lines.length; i++) {
          if (lines[i].parentNode) {
            lines[i].parentNode.removeChild(lines[i]);
          }
        }
        var area = cartArea();
        var day = area ? dayFor(area) : '';
        if (!area || !day) {
          if (line && line.parentNode) {
            line.parentNode.removeChild(line);
          }
          return;
        }
        var text = 'المنطقة: ' + area + ' | يوم التوزيع: ' + day;
        if (!line) {
          line = document.createElement('div');
          line.id = 'synergyInvoiceAreaLine';
          line.style.cssText = 'grid-column:1/-1;margin-top:6px;' +
            'font-weight:800;font-size:0.92rem;line-height:1.6';
          var meta = invName.closest
            ? invName.closest('.inv-meta-grid') : null;
          if (meta) {
            meta.appendChild(line);
          } else if (invName.parentNode) {
            invName.parentNode.insertBefore(
              line, invName.nextSibling);
          } else {
            return;
          }
        }
        if (line.textContent !== text) line.textContent = text;
      } catch (_) { /* never break ordering */ }
    }

    var syncTimer = null;
    function scheduleSync() {
      if (syncTimer) clearTimeout(syncTimer);
      syncTimer = setTimeout(syncInvoicePreview, 80);
    }

    function start() {
      observeGrid();
      syncInvoicePreview();
      var input = document.getElementById('searchInput');
      if (input && !input.dataset.synergyMultiWord) {
        input.dataset.synergyMultiWord = '1';
        input.addEventListener('input', scheduleForceCheck);
      }
      try {
        if (window.MutationObserver && document.body) {
          new MutationObserver(scheduleSync).observe(document.body, {
            childList: true, subtree: true
          });
        }
      } catch (_) {}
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
            event.target.id === 'currentOrderNameInput') {
          scheduleSync();
        }
      });
      document.addEventListener('change', function (event) {
        if (event.target &&
            event.target.id === 'synergyOrderArea') {
          scheduleSync();
        }
      });
    }

    var tries = 0;
    var installTimer = window.setInterval(function () {
      tries += 1;
      var wrapped = false;
      try { wrapped = wrapRenderCatalog(); } catch (_) {}
      if (wrapped || tries > 120) window.clearInterval(installTimer);
    }, 250);
    try { wrapRenderCatalog(); } catch (_) {}

    // Exposed for local logic tests; harmless in production.
    window.__synergyMultiWordSearch = {
      fold: fold,
      queryWords: queryWords,
      matchesAll: matchesAll,
      productHaystack: productHaystack
    };
    window.__synergyInvoicePreviewSync = {
      sync: syncInvoicePreview,
      dayFor: dayFor
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        try { start(); } catch (_) {}
      });
    } else {
      try { start(); } catch (_) {}
    }
  } catch (_) { /* never break the storefront */ }
})();
/* === multi-word search + invoice preview sync end === */

/* === combo offer badge (owner 2026-12-16) ===
   إيتي كومبو 44.5غ: «10 علب + 2 مجانًا», adopted by عيسى.
   Attractive in-flow offer strip under the combo title (card
   and detail), showing the saving computed from the live box
   price and exchange rate. Combo stays in its normal place
   (owner: «والكومبو خليا مكانها») — no pinning/reordering.
   Nothing floating, no price/name changes, idempotent.
   Reversible: delete this block. */
(function () {
  'use strict';
  try {
    if (window.__synergyComboOffer) return;
    window.__synergyComboOffer = true;

    function isComboTitle(text) {
      return !!text && text.indexOf('كومبو') !== -1 &&
        text.indexOf('44.5') !== -1;
    }
    function rate() {
      try {
        if (typeof exchangeRate !== 'undefined' &&
            Number(exchangeRate) > 0) return Number(exchangeRate);
      } catch (_) {}
      var inp = document.getElementById('exchangeRateInput');
      var v = inp ? Number(inp.value) : 0;
      return v > 0 ? v : 15900;
    }
    function boxUsd(card) {
      var text = (card && card.textContent) || '';
      var found = text.match(/\$\s*([0-9]+(?:\.[0-9]+)?)/g) || [];
      var max = 0;
      found.forEach(function (m) {
        var n = Number(m.replace(/[^0-9.]/g, ''));
        if (n > max) max = n;
      });
      return max > 0 ? max : 8.62;
    }
    function fmt(n) {
      return n.toFixed(2) + '$';
    }
    function offerHtml(card) {
      /* v84 (owner 2026-12-18): offer amounts in USD, not SYP. */
      var box = boxUsd(card);
      var normal = box;
      var effective = box * 10 / 12;
      var saving = 2 * box;
      var pieceNormal = normal / 24;
      var pieceEffective = effective / 24;
      return '<div style="font-weight:900;font-size:0.98rem;' +
        'line-height:1.5">🎁 عرض: 10 علب + 2 مجانًا</div>' +
        '<div style="font-size:0.84rem;line-height:1.6;' +
        'font-weight:700">وفّر ' + fmt(saving) +
        ' — العلبة بتوقف عليك ' + fmt(effective) +
        ' بدل ' + fmt(normal) + '</div>' +
        '<div style="font-size:0.84rem;line-height:1.6;' +
        'font-weight:700">والقطعة بتوقف عليك ' +
        fmt(pieceEffective) + ' بدل ' + fmt(pieceNormal) +
        ' · بلا حسم نقدي</div>';
    }
    var expanded = false;
    function badgeFor(titleEl, card) {
      var parent = titleEl.parentNode;
      if (!parent) return;
      var existing = parent.querySelector(
        ':scope > .synergy-combo-offer');
      var details = offerHtml(card || parent);
      if (!existing) {
        existing = document.createElement('div');
        existing.className = 'synergy-combo-offer';
        existing.style.cssText = 'margin:8px 0 4px';
        parent.insertBefore(existing, titleEl.nextSibling);
      }
      var btn = existing.querySelector('.synergy-combo-offer-btn');
      var body = existing.querySelector('.synergy-combo-offer-body');
      if (!btn || !body) {
        existing.innerHTML =
          '<button type="button" class="synergy-combo-offer-btn" ' +
          'aria-expanded="false" style="display:block;width:100%;' +
          'min-height:44px;padding:10px 12px;border:0;cursor:pointer;' +
          'border-radius:14px;background:linear-gradient(135deg,#ff8a00,#e65100);' +
          'color:#fff;text-align:center;font-weight:900;font-size:0.98rem;' +
          'box-shadow:0 4px 14px rgba(230,81,0,0.35)">' +
          '🎁 عرض الكومبو ▾</button>' +
          '<div class="synergy-combo-offer-body" hidden style="' +
          'margin-top:6px;padding:10px 12px;border-radius:14px;' +
          'background:linear-gradient(135deg,#ff8a00,#e65100);' +
          'color:#fff;text-align:center;' +
          'box-shadow:0 4px 14px rgba(230,81,0,0.35)"></div>';
        btn = existing.querySelector('.synergy-combo-offer-btn');
        body = existing.querySelector('.synergy-combo-offer-body');
        btn.addEventListener('click', function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          expanded = !expanded;
          syncOffer(existing);
        });
      }
      if (body.innerHTML !== details) body.innerHTML = details;
      syncOffer(existing);
    }
    function syncOffer(root) {
      var btn = root.querySelector('.synergy-combo-offer-btn');
      var body = root.querySelector('.synergy-combo-offer-body');
      if (!btn || !body) return;
      body.hidden = !expanded;
      btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      var label = expanded ? '🎁 عرض الكومبو ▴' : '🎁 عرض الكومبو ▾';
      if (btn.textContent !== label) btn.textContent = label;
    }

    function apply() {
      if (window.__synergyModalOpen && window.__synergyModalOpen()) return; /* v57 */
      try {
        var titles = document.querySelectorAll('.card-title');
        titles.forEach(function (t) {
          if (isComboTitle(t.textContent)) {
            badgeFor(t, t.closest('.product-card') || t.parentNode);
          }
        });
      } catch (_) { /* never break the storefront */ }
    }

    var timer = null;
    function schedule() {
      if (timer) clearTimeout(timer);
      timer = setTimeout(apply, 120);
    }
    function start() {
      apply();
      try {
        if (window.MutationObserver && document.body) {
          new MutationObserver(schedule).observe(document.body, {
            childList: true, subtree: true
          });
        }
      } catch (_) {}
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', start);
    } else {
      start();
    }
    window.__synergyComboOfferApply = apply;
  } catch (_) { /* never break the storefront */ }
})();
/* === combo offer badge end === */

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
      return { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY };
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
      var str = products.map(function (p) {
        return p ? [p.id, p.isHidden ? 1 : 0, p.name,
          p.unitPriceUSD, p.customBoxPriceUSD, p.piecesBox,
          p.customBoxQty, p.pack].join('|') : '';
      }).join(';');
      for (var i = 0; i < str.length; i++) {
        h = ((h << 5) - h + str.charCodeAt(i)) | 0;
      }
      return products.length + ':' + h;
    }
    function writeCache(products) {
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
      /* داريلو hidden by owner 2026-12-17; cloud flag still false
         (his admin hide was overwritten by the old force-visible
         normalization), so normalize to hidden on every device:
         customer filter + rep badge/count agree. A later rep
         publish writes isHidden=true to the cloud. */
      products.forEach(function (p) {
        if (p && String(p.id) === '1795526297792') p.isHidden = true;
      });
      try {
        if (typeof window.__synergyFixLargePectolBox === 'function') {
          window.__synergyFixLargePectolBox(products);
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
    function fetchPayload() {
      return fetch(SB_URL +
        '/rest/v1/catalog_state?select=payload,updated_at&id=eq.main',
        { method: 'GET', headers: headers(), cache: 'no-store' })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        })
        .then(function (rows) {
          var row = rows && rows[0];
          if (!row) return;
          if (row.updated_at) lastStamp = row.updated_at;
          var products = row.payload && row.payload.products;
          applyProducts(products);
        });
    }
    function check() {
      if (checking || repEditing()) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (document.hidden) return;
      checking = true;
      fetch(SB_URL +
        '/rest/v1/catalog_state?select=updated_at&id=eq.main',
        { method: 'GET', headers: headers(), cache: 'no-store' })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        })
        .then(function (rows) {
          var stamp = rows && rows[0] && rows[0].updated_at;
          if (!stamp) return null;
          if (lastStamp === null) {
            /* First check after open: always fetch the payload once
               and apply if it differs from what rendered (stale
               tablet caches showed hidden items the phone did not).
               applyProducts no-ops when signature matches. */
            lastStamp = stamp;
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
      window.__synergyBuild = 'synergy-sw-v147';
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
      if (!document.body) return;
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
    window.setInterval(queue, 3000);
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
      ' .card-hero-image-stage{max-height:210px !important}',
      '}',
      '@media (min-width:900px) and (max-width:1400px){',
      ' .catalog-grid:not(.xl-feed-view):not(.list-view){display:grid !important;grid-template-columns:repeat(4,minmax(0,1fr)) !important;gap:14px !important}',
      ' .card-hero-image-stage{max-height:230px !important}',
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
    function todayOrders() {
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
      list.forEach(function (o) {
        var ts = o && orderTs(o);
        if (!o || !ts || ts < cutoff ||
            damascusDay(ts) !== today) return;
        var id = String(o.id != null ? o.id : orderTs(o));
        if (!byId[id] || (o.isCompleted && !byId[id].isCompleted)) {
          byId[id] = o;
        }
      });
      return Object.keys(byId).map(function (id) { return byId[id]; });
    }
    function totals(orders) {
      var usd = 0, syp = 0;
      orders.forEach(function (o) {
        var u = Number(o.totalUSD) || 0;
        var s = Number(o.totalSYP) || 0;
        if (!s && u) s = u * (Number(o.exchangeRate) || 15900);
        usd += u; syp += s;
      });
      return { usd: usd, syp: syp };
    }
    function summaryText() {
      var orders = todayOrders();
      var done = orders.filter(function (o) { return o.isCompleted; });
      var t = totals(done); /* always تم الطلب, never jumps meaning */
      var lines = ['📒 سجل طلبات سينرجي — اليوم ' + damascusDay(Date.now()),
        'الطلبات: ' + orders.length + ' (تم الطلب: ' + done.length + ')',
        'مجموع تم الطلب: $' + t.usd.toFixed(2) + ' | ' +
          Math.round(t.syp).toLocaleString('en-US') + ' ل.س', ''];
      orders.forEach(function (o, i) {
        lines.push((i + 1) + '. ' + String(o.name || 'زبون') +
          ' — $' + (Number(o.totalUSD) || 0).toFixed(2) +
          (o.isCompleted ? ' ✅' : ''));
      });
      return lines.join('\n');
    }
    function renderSummary(host) {
      if (!host) return;
      /* v57: cheap signature; unchanged list = zero work */
      var __list = [];
      try {
        if (typeof ordersHistoryList !== 'undefined' &&
            Array.isArray(ordersHistoryList)) __list = ordersHistoryList;
      } catch (_) {}
      var __done = 0, __sum = 0;
      __list.forEach(function (o) {
        if (o && o.isCompleted) { __done++; __sum += Number(o.totalUSD) || 0; }
      });
      var __sig = __list.length + '|' + __done + '|' +
        __sum.toFixed(2) + '|' + damascusDay(Date.now());
      var __box0 = host.querySelector(':scope > .synergy-log-summary');
      if (__box0 && __box0.__sig57 === __sig) return;
      var orders = todayOrders();
      var done = orders.filter(function (o) { return o.isCompleted; });
      var t = totals(done); /* always تم الطلب, never jumps meaning */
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
      var html = '<b style="font-size:1.05rem">اليوم: ' +
        orders.length + ' طلبات · تم الطلب ' + done.length + '</b>' +
        '<div class="nums">' +
        '<div class="num"><b>$' + t.usd.toFixed(2) + '</b><span>مجموع تم الطلب</span></div>' +
        '<div class="num"><b>' + sypShort + '</b><span>بالليرة</span></div>' +
        '</div><div class="cloud">☁️ السجل بينحفظ وبينزامن بالسحابة لحاله</div>' +
        '<div class="acts"><button type="button" class="synergy-log-copy">📋 انسخ الأرقام</button>' +
        '<a class="synergy-log-wa" target="_blank" rel="noopener">💬 ابعت واتساب</a></div>';
      box.__sig57 = __sig;
      if (box.__html !== html) {
        box.__html = html;
        box.innerHTML = html;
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
      var markScroll = function () {
        var m = document.getElementById('orderHistoryModal');
        if (m && m.classList.contains('active')) {
          window.__synergyModalScrollAt = Date.now();
        }
      };
      try {
        document.addEventListener('scroll', markScroll, true);
        document.addEventListener('touchmove', markScroll,
          { capture: true, passive: true });
        document.addEventListener('wheel', markScroll,
          { capture: true, passive: true });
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
    window.setInterval(queue, 10000); /* v57 throttle */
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
      '#activeInvoiceQuickBar{display:flex !important;gap:8px !important;align-items:stretch !important}',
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
      var ids = ['synergyRepPublish','synergyRepOffline','synergyRepDeleted',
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
    window.setInterval(queue, 10000); /* v57 throttle */
  } catch (_) {}
})();
/* === order-log simplify guard end === */

/* === order-log inside declutter start ===
   v58 owner: «شغلة تخفي الازرار ما حلوة. حط كبسة وحدة مبينة.
   عم يختفوا ويطلعوا بشكل عشوائي».
   Flicker root cause: shell rerenders list innerHTML -> fresh
   buttons painted visible, old guard classified them only after
   150ms debounce and skipped while scrolling (busy flag), so
   buttons appeared then vanished at random times.
   Stable design: per order ONE visible row = big primary
   (✅ تم الطلب, or ↩️ إرجاع when done) + one ⋯ button; ⋯ toggles
   a stable expanded panel with the rest. Classification runs
   synchronously inside MutationObserver (pre-paint microtask,
   no debounce, no scroll/busy skip), each card marked once;
   repeat scans do zero DOM writes. CSS does the hiding.
   Card-tap toggle removed (random-feeling). Functions untouched. */
(function () {
  try {
    var st = document.createElement('style');
    st.id = 'synergyLogInsideStyle';
    st.textContent = [
      '#orderHistoryModal .synergy-extra-btn{display:none !important}',
      '#orderHistoryModal .synergy-expanded .synergy-extra-btn{display:inline-flex !important}',
      '#orderHistoryModal .synergy-order-card{border-radius:14px !important;padding:10px 12px !important;margin:8px 0 !important}',
      '#orderHistoryModal .synergy-done-big{display:block !important;width:100% !important;min-height:52px !important;font-size:1.05rem !important;font-weight:900 !important;border-radius:14px !important;margin:8px 0 0 !important}',
      '#orderHistoryModal .synergy-more-one{display:block !important;width:100% !important;min-height:44px !important;font-size:1.1rem !important;font-weight:900 !important;border-radius:14px !important;margin:6px 0 0 !important;opacity:.85}',
      '.synergy-log-hint{font-size:.78rem;color:#64748b;font-weight:700;padding:4px 2px}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(st);
    var PRIMARY = /✅ تم الطلب|↩️?\s*إرجاع/;
    function cardOf(btn, list) {
      var el = btn.closest ? btn.closest('.history-card') : null;
      if (el) return el;
      el = btn.parentElement;
      var best = el, hops = 0;
      while (el && el !== list && hops < 4) {
        if (el.querySelectorAll('button').length >= 2 &&
            (el.textContent || '').length > 20) best = el;
        el = el.parentElement; hops++;
      }
      return best;
    }
    function processCard(card) {
      if (!card || card.__synergyV58) return 0;
      card.__synergyV58 = true;
      var writes = 0;
      if (!card.classList.contains('synergy-order-card')) {
        card.classList.add('synergy-order-card'); writes++;
      }
      var primary = null;
      card.querySelectorAll('button').forEach(function (btn) {
        if (btn.classList.contains('synergy-more-one')) return;
        if (!primary && PRIMARY.test((btn.textContent || '').trim())) {
          primary = btn;
          if (!btn.classList.contains('synergy-done-big')) {
            btn.classList.add('synergy-done-big'); writes++;
          }
          if (btn.classList.contains('synergy-extra-btn')) {
            btn.classList.remove('synergy-extra-btn'); writes++;
          }
        } else if (!btn.classList.contains('synergy-extra-btn')) {
          btn.classList.add('synergy-extra-btn'); writes++;
        }
      });
      if (!card.querySelector(':scope .synergy-more-one')) {
        var more = document.createElement('button');
        more.type = 'button';
        more.className = 'synergy-more-one';
        more.textContent = '⋯ المزيد';
        more.setAttribute('aria-label', 'المزيد');
        more.addEventListener('click', function (ev) {
          ev.stopPropagation();
          card.classList.toggle('synergy-expanded');
        });
        card.appendChild(more); writes++;
      }
      return writes;
    }
    function scan() {
      var modal = document.getElementById('orderHistoryModal');
      if (!modal || !modal.classList.contains('active')) return 0;
      var list = document.getElementById('orderHistoryListContainer');
      if (!list) return 0;
      var writes = 0;
      if (!modal.querySelector('.synergy-log-hint')) {
        var hint = document.createElement('div');
        hint.className = 'synergy-log-hint';
        hint.textContent = '⋯ للمزيد بكل طلب';
        var box = modal.querySelector('.modal-content,.modal-box') || modal;
        box.insertBefore(hint, box.children[1] || null); writes++;
      }
      var cards = list.querySelectorAll('.history-card');
      if (cards.length) {
        cards.forEach(function (c) { writes += processCard(c); });
      } else {
        /* fallback shell without .history-card: group by button card */
        var seen = [];
        list.querySelectorAll('button').forEach(function (btn) {
          var c = cardOf(btn, list);
          if (c && seen.indexOf(c) === -1) { seen.push(c); writes += processCard(c); }
        });
      }
      return writes;
    }
    /* Synchronous in observer callback = before next paint, so a
       rerendered list is classified before buttons can flash.
       No debounce, no busy/scroll skip, no interval. */
    try {
      new MutationObserver(function (records) {
        var list = document.getElementById('orderHistoryListContainer');
        if (!list) return;
        for (var i = 0; i < records.length; i++) {
          var t = records[i].target;
          if (t === list || (t && list.contains && list.contains(t))) {
            scan(); return;
          }
        }
      }).observe(document.documentElement, { childList: true, subtree: true });
    } catch (_) {}
    /* safety net only (modal class-open with pre-rendered list);
       stable state = zero writes, so nothing flickers */
    window.setInterval(scan, 8000);
    scan();
    window.__synergyLogV58 = { scan: scan };
  } catch (_) {}
})();
/* === order-log inside declutter end === */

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
    window.setInterval(queue, 10000); /* v57 throttle */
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

    var OFFERS = [
      {
        id: 'eti-combo',
        match: function (title) {
          return title.indexOf('كومبو') !== -1 &&
            title.indexOf('44.5') !== -1;
        },
        headline: 'عرض كومبو إيتي',
        offerLine: '10 علب + 2 مجانًا',
        buy: 10, free: 2, piecesPerBox: 24,
        note: 'بلا حسم نقدي',
        approvedImageUrl: 'https://raw.githubusercontent.com/' +
          'essa332211-source/synergy-catalog-site/main/' +
          'status-images/eti-combo-status.webp.b64.txt'
      }
    ];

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
      var inp = document.getElementById('exchangeRateInput');
      var v = inp ? Number(inp.value) : 0;
      return v > 0 ? v : 15900;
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
        ctx.font = '800 48px Arial, sans-serif';
        var packLines = wrapLines(ctx, String(pr.pack), W - 240, 1);
        if (packLines[0]) rows.push({ text: packLines[0], size: 72,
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
              existing.style.cssText =
                'display:inline-flex;align-items:center;' +
                'justify-content:center;width:auto;max-width:100%;' +
                'height:36px;min-height:36px;max-height:44px;' +
                'margin:6px 0 2px;padding:4px 12px;' +
                'white-space:nowrap;border:1px solid #128c4a;' +
                'border-radius:999px;background:#e9f9ef;' +
                'color:#063d1e;cursor:pointer;text-align:center;' +
                'font-weight:700;font-size:0.82rem;line-height:1';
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
          btn.dataset.title = title;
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
      timer = setTimeout(apply, 150);
    }
    function start() {
      apply();
      try {
        if (window.MutationObserver && document.body) {
          new MutationObserver(schedule).observe(document.body, {
            childList: true, subtree: true
          });
        }
      } catch (_) {}
      window.setInterval(apply, 4000);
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

/* === Mentos watermelon HD image (owner approved 2026-12-16) ===
   Enhanced same product photo, no details changed. Hosted as b64
   in repo (Pages workflow does not copy new assets); fetched once,
   swapped for product 152_0 old image wherever rendered. */
(function () {
  try {
    var OLD = '1e6e4ef47165d4ad.webp';
    var url = 'https://raw.githubusercontent.com/' +
      'essa332211-source/synergy-catalog-site/main/' +
      'product-images/mentos-watermelon-hd.webp.b64.txt';
    var blobUrl = null;
    function swap() {
      if (window.__synergyModalOpen && window.__synergyModalOpen()) return; /* v57 */
      if (!blobUrl) return;
      document.querySelectorAll('img').forEach(function (img) {
        var src = img.getAttribute('src') || '';
        if (src.indexOf(OLD) !== -1) img.src = blobUrl;
      });
    }
    fetch(url, { cache: 'no-store' }).then(function (r) {
      return r.text();
    }).then(function (b64) {
      var bin = atob(b64.replace(/\s+/g, ''));
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      blobUrl = URL.createObjectURL(
        new Blob([bytes], { type: 'image/webp' }));
      swap();
      if (window.MutationObserver && document.body) {
        new MutationObserver(swap).observe(document.body, {
          childList: true, subtree: true,
          attributes: true, attributeFilter: ['src']
        });
      }
      window.setInterval(swap, 3000);
    }).catch(function () {});
  } catch (_) {}
})();

/* === Enhanced product images batch1+2+3+4+5 (owner approved 2026-12-16) ===
   Same product photos, higher resolution, no details changed.
   Lazy: each HD file fetched only when its old image is on page. */
(function () {
  try {
    var MAP = {
      '5b6d96b971a08b42.webp': 'hd-1794939902044.webp.b64.txt',
      '0bfdeefd7adc567e.webp': 'hd-26.webp.b64.txt',
      'bc2c1d25834890d7.webp': 'hd-1795182691805_0.webp.b64.txt',
      '2a72a2779c6b69e0.webp': 'hd-1795526230286_0_0_0.webp.b64.txt',
      'fe6e3463ba8d701e.webp': 'hd-82.webp.b64.txt',
      '97931097e796b2fb.webp': 'hd-1796661336415.webp.b64.txt',
      '3dbf019356247528.webp': 'hd-1795183324939_1.webp.b64.txt',
      'c1a41a80e957e0ea.webp': 'hd-79_0.webp.b64.txt',
      'b091cf374050ca1e.webp': 'hd-138_0_1.webp.b64.txt',
      'fbcdcc1b6433638f.webp': 'hd-1793059300196.webp.b64.txt',
      '770463b34ac00a2b.webp': 'hd-1795182274549.webp.b64.txt',
      'c08f56c332598578.webp': 'hd-1795182199834.webp.b64.txt',
      '916d1128f1fa62d5.webp': 'hd-253_1.webp.b64.txt'
    };
    var BASE = 'https://raw.githubusercontent.com/' +
      'essa332211-source/synergy-catalog-site/main/product-images/';
    var blobs = {}, loading = {};
    function swap() {
      if (window.__synergyModalOpen && window.__synergyModalOpen()) return; /* v57 */
      document.querySelectorAll('img').forEach(function (img) {
        var src = img.getAttribute('src') || '';
        Object.keys(MAP).forEach(function (old) {
          if (src.indexOf(old) === -1) return;
          if (blobs[old]) { img.src = blobs[old]; return; }
          if (loading[old]) return;
          loading[old] = true;
          fetch(BASE + MAP[old], { cache: 'no-store' })
            .then(function (r) { return r.text(); })
            .then(function (b64) {
              var bin = atob(b64.replace(/\s+/g, ''));
              var bytes = new Uint8Array(bin.length);
              for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
              blobs[old] = URL.createObjectURL(
                new Blob([bytes], { type: 'image/webp' }));
              swap();
            }).catch(function () { loading[old] = false; });
        });
      });
    }
    function start() {
      swap();
      if (window.MutationObserver && document.body) {
        new MutationObserver(swap).observe(document.body, {
          childList: true, subtree: true,
          attributes: true, attributeFilter: ['src']
        });
      }
      window.setInterval(swap, 3000);
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', start);
    } else { start(); }
  } catch (_) {}
})();

/* === 5 sharper product photos (owner approved 2026-12-18) ===
   Same five products, new photo files under new names (-hd.webp) so
   phones that cached the old photo still get the new one. The cloud
   catalog keeps pointing at the old names, so any card showing an old
   name is switched to the new file in place. No other product touched. */
(function () {
  try {
    var MAP = {
      '2dfebcc2f8b207f2.webp': 'assets/images/2dfebcc2f8b207f2-hd.webp',
      '49de5cc20af4b560.webp': 'assets/images/49de5cc20af4b560-hd.webp',
      '6935c15d343ecdc6.webp': 'assets/images/6935c15d343ecdc6-hd.webp',
      '77a51040b5d817b6.webp': 'assets/images/77a51040b5d817b6-hd.webp',
      '0d86b525de2e29de.webp': 'assets/images/0d86b525de2e29de-hd.webp',
      '2bb14da396395b25.webp': 'assets/images/2bb14da396395b25-hd.webp',
      /* Mentos mint nano 10 pcs card (product 133_0; cloud title says نعناع).
         Only this product uses the tray photo. */
      '052558426628614c.webp': 'assets/images/2bb14da396395b25-hd.webp'
    };
    function swap() {
      if (window.__synergyModalOpen && window.__synergyModalOpen()) return;
      document.querySelectorAll('img').forEach(function (img) {
        var src = img.getAttribute('src') || '';
        /* The card loader reads data-src and then sets src, so keep
           both pointing at the sharper file. */
        var lazy = img.getAttribute('data-src') || '';
        Object.keys(MAP).forEach(function (old) {
          if (lazy.indexOf(old) !== -1 && lazy.indexOf(MAP[old]) === -1) {
            img.setAttribute('data-src', MAP[old]);
          }
          if (src.indexOf(old) === -1) return;
          if (src.indexOf(MAP[old]) !== -1) return;
          img.setAttribute('src', MAP[old]);
        });
      });
    }
    function start() {
      swap();
      if (window.MutationObserver && document.body) {
        new MutationObserver(swap).observe(document.body, {
          childList: true, subtree: true,
          attributes: true, attributeFilter: ['src']
        });
      }
      window.setInterval(swap, 3000);
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', start);
    } else { start(); }
  } catch (_) {}
})();

/* === Card image sharpness v61 (owner approved 2026-12-17) ===
   1) Card photo: drop mix-blend multiply + translateY transform
      (edge softening on some Android); shadow/background stay.
   2) Enhanced batch6: the 18 remaining small/soft visible card
      photos, same product photo 2x + edge clarity, hosted as
      b64 in synergy-syria/synergy product-images/. Lazy fetch
      only when the old image is on page; SW caches b64
      cache-first so each downloads once. Names/prices/hidden
      items untouched; Darilo excluded (hidden). */
(function () {
  try {
    if (!document.getElementById('synergyCardSharpStyles')) {
      var st = document.createElement('style');
      st.id = 'synergyCardSharpStyles';
      st.textContent =
        '.product-card .product-hero-img{mix-blend-mode:normal !important;transform:none !important}';
      (document.head || document.documentElement).appendChild(st);
    }
    var MAP = {
      '546669c9efc539b2.webp': 'hd-546669c9efc539b2.webp.b64.txt',
      '061113ef62c85546.webp': 'hd-061113ef62c85546.webp.b64.txt',
      'a86afde2c990266c.webp': 'hd-a86afde2c990266c.webp.b64.txt',
      '6a9461cbd0bcdc30.webp': 'hd-6a9461cbd0bcdc30.webp.b64.txt',
      '94cf7ea1fb624bc7.webp': 'hd-94cf7ea1fb624bc7.webp.b64.txt',
      '0d538ed2adb720ae.webp': 'hd-0d538ed2adb720ae.webp.b64.txt',
      'e5b82d62cb58f302.webp': 'hd-e5b82d62cb58f302.webp.b64.txt',
      'f86f3ff84ee81daf.webp': 'hd-f86f3ff84ee81daf.webp.b64.txt',
      'd32bfa504cf5586c.webp': 'hd-d32bfa504cf5586c.webp.b64.txt',
      '995362a9929c2f17.webp': 'hd-995362a9929c2f17.webp.b64.txt',
      'ebd6e586a594c388.webp': 'hd-ebd6e586a594c388.webp.b64.txt',
      'e5954f280d6bda95.webp': 'hd-e5954f280d6bda95.webp.b64.txt',
      '1713bf3ba6785041.webp': 'hd-1713bf3ba6785041.webp.b64.txt',
      'e76c4d1e9031a80b.webp': 'hd-e76c4d1e9031a80b.webp.b64.txt',
      '7c30e47050f998c5.webp': 'hd-7c30e47050f998c5.webp.b64.txt',
      '5d72c6f50adf89db.webp': 'hd-5d72c6f50adf89db.webp.b64.txt'
    };
    var BASE = 'https://raw.githubusercontent.com/' +
      'synergy-syria/synergy/main/product-images/';
    var blobs = {}, loading = {};
    function swap() {
      if (window.__synergyModalOpen && window.__synergyModalOpen()) return;
      document.querySelectorAll('img').forEach(function (img) {
        var src = img.getAttribute('src') || '';
        Object.keys(MAP).forEach(function (old) {
          if (src.indexOf(old) === -1) return;
          if (blobs[old]) { img.src = blobs[old]; return; }
          if (loading[old]) return;
          loading[old] = true;
          fetch(BASE + MAP[old])
            .then(function (r) { return r.text(); })
            .then(function (b64) {
              var bin = atob(b64.replace(/\s+/g, ''));
              var bytes = new Uint8Array(bin.length);
              for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
              blobs[old] = URL.createObjectURL(
                new Blob([bytes], { type: 'image/webp' }));
              swap();
            }).catch(function () { loading[old] = false; });
        });
      });
    }
    function start() {
      swap();
      if (window.MutationObserver && document.body) {
        new MutationObserver(swap).observe(document.body, {
          childList: true, subtree: true,
          attributes: true, attributeFilter: ['src']
        });
      }
      window.setInterval(swap, 3000);
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', start);
    } else { start(); }
  } catch (_) {}
})();
/* === card image sharpness v61 end === */
/* === Castania tin images v62, visibility fix v63, red mixed-kernels photo v64 (owner chose red) (owner approved 2026-12-18) ===
   The only 3 visible cards with no photo at all (Castania
   170g tins) get the exact product photo the owner previewed
   and approved, hosted as b64 in synergy-syria/synergy
   product-images/ like the v61 batch; SW caches b64
   cache-first so each downloads once. Matched by product id
   in the placeholder (name as fallback), placeholder replaced
   by a normal card hero image; lightbox filled by title.
   Names/prices/hidden items untouched; no auto-reload. */
(function () {
  try {
    var ITEMS = {
      '1797135223045': { file: 'castania-pistachios-tin-170g.webp.b64.txt',
        name: 'كاستانيا / علبة تنك فستق حلبي 170 غ' },
      '1797135223046': { file: 'castania-mixed-kernels-tin-170g-red.webp.b64.txt',
        name: 'كاستانيا / علبة تنك قلوبات مشكلة 170 غ' },
      '1797135223047': { file: 'castania-cashews-tin-170g.webp.b64.txt',
        name: 'كاستانيا / علبة تنك كاجو 170 غ' }
    };
    var BASE = 'https://raw.githubusercontent.com/' +
      'synergy-syria/synergy/main/product-images/';
    var blobs = {}, loading = {};
    function load(id, done) {
      if (blobs[id]) { done(blobs[id]); return; }
      if (loading[id]) return;
      loading[id] = true;
      fetch(BASE + ITEMS[id].file)
        .then(function (r) { return r.text(); })
        .then(function (b64) {
          var bin = atob(b64.replace(/\s+/g, ''));
          var bytes = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          blobs[id] = URL.createObjectURL(
            new Blob([bytes], { type: 'image/webp' }));
          done(blobs[id]);
          apply();
        }).catch(function () { loading[id] = false; });
    }
    function idForPlaceholder(ph) {
      var oc = ph.getAttribute('onclick') || '';
      var m = oc.match(/triggerQuickImageUpload\('([^']+)'\)/);
      if (m && ITEMS[m[1]]) return m[1];
      var card = ph.closest ? ph.closest('.product-card') : null;
      var title = card ? card.querySelector('.card-title') : null;
      var name = title ? title.textContent.trim() : '';
      var found = null;
      Object.keys(ITEMS).forEach(function (id) {
        if (ITEMS[id].name === name) found = id;
      });
      return found;
    }
    function apply() {
      if (window.__synergyModalOpen && window.__synergyModalOpen()) return;
      document.querySelectorAll('.thumb-placeholder').forEach(function (ph) {
        var id = idForPlaceholder(ph);
        if (!id) return;
        load(id, function (blobUrl) {
          if (!ph.parentNode) return;
          var img = document.createElement('img');
          img.id = 'hero-img-' + id;
          img.alt = ITEMS[id].name;
          img.className = 'product-hero-img';
          img.loading = 'lazy';
          img.decoding = 'async';
          /* v63 fix: hero imgs start opacity:0 until
             .synergy-ux-img-loaded; the grid observer watches
             direct children only, so this deep-inserted img is
             never scanned and stayed invisible. Mark it loaded
             ourselves on load/error (or if already complete). */
          var markLoaded = function () {
            img.classList.add('synergy-ux-img-loaded');
          };
          img.addEventListener('load', markLoaded, { once: true });
          img.addEventListener('error', markLoaded, { once: true });
          img.src = blobUrl;
          ph.parentNode.replaceChild(img, ph);
          if (img.complete && img.naturalWidth > 0) markLoaded();
        });
      });
      var lbTitle = document.getElementById('lightboxProductTitle');
      var lbImg = document.getElementById('lightboxImg');
      var lbPh = document.getElementById('lightboxNoImgPlaceholder');
      if (lbTitle && lbImg && lbPh &&
          lbPh.style.display !== 'none') {
        Object.keys(ITEMS).forEach(function (id) {
          if (ITEMS[id].name !== lbTitle.textContent.trim()) return;
          load(id, function (blobUrl) {
            lbImg.src = blobUrl;
            lbImg.style.display = 'block';
            lbPh.style.display = 'none';
          });
        });
      }
    }
    function start() {
      apply();
      if (window.MutationObserver && document.body) {
        new MutationObserver(apply).observe(document.body, {
          childList: true, subtree: true
        });
      }
      window.setInterval(apply, 3000);
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', start);
    } else { start(); }
  } catch (_) {}
})();
/* === Castania tin images v62 end === */


/* === cart drawer tidy (2026-12-17, owner approved preview) ===
   Presentation only: «سلة الطلب» header (items/pieces counts
   line cancelled per owner 2026-12-17), small close
   button, full-width name field, clear total bar, one green
   primary «إرسال الطلب واتساب» big green sticky button with
   WhatsApp icon (same HD invoice action, owner 2026-12-17),
   quiet «متابعة التسوق»/«تصفير السلة», and the «إرسال نص» and
   «معاينة الفاتورة» buttons removed per owner (2026-12-17).
   Area selection is cancelled entirely (no picker in any
   mode); «حفظ بالسجل» stays rep-only (hidden
   in customer mode), small and inside the frame. Names/prices/
   hidden items untouched. Reversible: delete this block. */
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
        '#quickCartDrawer .synergy-cart-title{font-size:1.3rem !important;font-weight:900 !important;line-height:1.3 !important;white-space:nowrap}',
        '#quickCartDrawer .synergy-cart-counts{display:none !important}',
        '#quickCartDrawer .synergy-cart-close{width:38px !important;height:38px !important;min-width:38px !important;padding:0 !important;border-radius:12px !important;background:rgba(148,163,184,0.14) !important;border:1px solid rgba(148,163,184,0.25) !important;box-shadow:none !important;font-size:1rem !important}',
        '#quickCartDrawer [class*="drawer-item"]{border-bottom:1px solid rgba(148,163,184,0.16) !important;box-shadow:none !important}',
        '#quickCartDrawer .order-name-box{border:1px solid rgba(148,163,184,0.25) !important;background:rgba(148,163,184,0.06) !important;border-radius:16px !important;padding:14px !important;box-shadow:none !important}',
        '#quickCartDrawer .synergy-cart-name-row{display:flex !important;flex-wrap:wrap !important;gap:8px !important}',
        '#quickCartDrawer #currentOrderNameInput{flex:1 1 100% !important;width:100% !important;min-height:48px !important;border-radius:12px !important;box-sizing:border-box !important}',
        '#quickCartDrawer #synergyOrderArea{width:100% !important;min-height:48px !important;border-radius:12px !important;box-sizing:border-box !important}',
        '#quickCartDrawer .synergy-cart-save{width:100% !important;min-height:40px !important;padding:8px 12px !important;border-radius:12px !important;background:rgba(148,163,184,0.14) !important;border:1px solid rgba(148,163,184,0.30) !important;box-shadow:none !important;font-size:0.85rem !important;font-weight:800 !important}',
        'body.customer-mode #quickCartDrawer .synergy-cart-save{display:none !important}',
        '#quickCartDrawer .synergy-order-area-wrap{display:none !important}',
        '#quickCartDrawer .synergy-cart-total{border:1px solid rgba(22,185,129,0.45) !important;background:rgba(22,185,129,0.10) !important;border-radius:16px !important;padding:14px !important;box-shadow:none !important}',
        '#quickCartDrawer .synergy-cart-primary{display:flex !important;align-items:center !important;justify-content:center !important;gap:10px !important;width:100% !important;min-height:56px !important;padding:14px 18px !important;border-radius:16px !important;background:#16b981 !important;background-image:none !important;color:#04150e !important;border:none !important;box-shadow:0 8px 24px rgba(22,185,129,0.40) !important;font-size:1.15rem !important;font-weight:900 !important;position:sticky !important;bottom:12px !important;z-index:6 !important;cursor:pointer !important}',
        '#quickCartDrawer .synergy-cart-primary svg{width:26px !important;height:26px !important;flex:0 0 auto !important}',
        '#quickCartDrawer .synergy-cart-primary-wrap{position:sticky !important;bottom:0 !important;z-index:6 !important;padding-bottom:12px !important}',
        '#quickCartDrawer .synergy-cart-secondary{display:block !important;width:100% !important;min-height:50px !important;border-radius:14px !important;background:rgba(148,163,184,0.14) !important;background-image:none !important;border:1px solid rgba(148,163,184,0.30) !important;box-shadow:none !important;font-weight:800 !important}',
        '#quickCartDrawer .synergy-cart-quiet{background:transparent !important;background-image:none !important;border:none !important;box-shadow:none !important;font-weight:800 !important;min-height:44px !important;padding:10px 6px !important}',
        '#quickCartDrawer .synergy-cart-clear{color:#ff8a8a !important}',
        '#quickCartDrawer .synergy-cart-removed{display:none !important}',
        /* Owner 2026-12-17: cart + invoice USD only; catalog
           cards stay SYP. Scoped to drawer, cart bar and
           invoice DOM only — never catalog cards. */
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

        var nameLabel = smallestWith(drawer, 'اسم الطلب') ||
          smallestWith(drawer, 'اسم الزبون أو المحل');
        if (nameLabel) setText(nameLabel, 'اسم الزبون أو المحل');

        var nameInp = document.getElementById('currentOrderNameInput');
        if (nameInp) {
          if (nameInp.placeholder !== 'اكتب الاسم…') {
            nameInp.placeholder = 'اكتب الاسم…';
          }
          if (nameInp.parentElement) {
            nameInp.parentElement.classList.add('synergy-cart-name-row');
          }
        }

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
            if (!t) return;
            if (t.indexOf('إرسال نص') !== -1 ||
                t.indexOf('معاينة الفاتورة') !== -1) {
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
              btn.setAttribute('aria-label', 'إرسال الطلب واتساب');
              if (t.indexOf('إرسال الطلب') === -1 ||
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
                  '<span>إرسال الطلب واتساب</span>';
              }
              if (btn.parentElement) {
                btn.parentElement.style.gridColumn = '1 / -1';
                btn.parentElement.classList.add(
                  'synergy-cart-primary-wrap');
              }
            } else if (t.indexOf('حفظ بالسجل') !== -1) {
              btn.classList.add('synergy-cart-save');
              setText(btn, 'حفظ بالسجل');
              if (btn.parentElement) {
                btn.parentElement.classList.add('synergy-cart-name-row');
              }
            } else if (t === 'متابعة' || t.indexOf('متابعة التسوق') !== -1) {
              btn.classList.add('synergy-cart-quiet');
              setText(btn, 'متابعة التسوق');
            } else if (t.indexOf('تصفير') !== -1) {
              btn.classList.add('synergy-cart-quiet', 'synergy-cart-clear');
              setText(btn, 'تصفير السلة');
            } else if (t.indexOf('إغلاق') !== -1) {
              btn.classList.add('synergy-cart-close');
              btn.setAttribute('aria-label', 'إغلاق');
              setText(btn, '✕');
            }
          });

        /* USD only in the cart: strip SYP amounts from item
           rows and the total bar (drawer + floating cart bar). */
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
          var __stripT = null;
          new MutationObserver(function () {
            wrapInvoiceRender();
            if (__stripT) return; /* v57 debounce */
            __stripT = setTimeout(function () {
              __stripT = null;
              if (window.__synergyModalBusy &&
                  window.__synergyModalBusy()) return;
              stripInvoiceSyp();
            }, 400);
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
        'html body .catalog-grid:not(.xl-feed-view):not(.list-view) .product-card .card-title,' +
        'html body.card-size-custom .catalog-grid:not(.xl-feed-view):not(.list-view) .product-card .card-title' +
        '{font-size:.95rem !important;line-height:1.35 !important}}',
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
        'html body .catalog-grid:not(.xl-feed-view):not(.list-view) .product-card .card-title,' +
        'html body.card-size-custom .catalog-grid:not(.xl-feed-view):not(.list-view) .product-card .card-title' +
        '{font-size:1.05rem !important;line-height:1.35 !important}}'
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
        var stages = grid.querySelectorAll('.card-hero-image-stage');
        for (var i = 0; i < stages.length; i++) {
          var st = stages[i];
          var img = st.querySelector('.product-hero-img,img');
          if (big) {
            setImp(st, 'height', 'auto');
            setImp(st, 'min-height', '0px');
            setImp(st, 'max-height', 'none');
            setImp(st, 'aspect-ratio', '1 / 1');
            setImp(st, 'width', '100%');
            setImp(st, 'padding', '0px');
            if (st.getAttribute('data-synergy-cards') !== 'v73') st.setAttribute('data-synergy-cards', 'v73');
            if (img) {
              setImp(img, 'height', '100%');
              setImp(img, 'width', '100%');
              setImp(img, 'object-fit', 'contain');
              if (img.getAttribute('data-synergy-cards') !== 'v73') img.setAttribute('data-synergy-cards', 'v73');
            }
          } else if (st.getAttribute('data-synergy-cards')) {
            st.style.removeProperty('height');
            st.style.removeProperty('min-height');
            st.style.removeProperty('max-height');
            st.style.removeProperty('aspect-ratio');
            st.style.removeProperty('width');
            st.style.removeProperty('padding');
            st.removeAttribute('data-synergy-cards');
            if (img && img.getAttribute('data-synergy-cards')) {
              img.style.removeProperty('height');
              img.style.removeProperty('width');
              img.style.removeProperty('object-fit');
              img.removeAttribute('data-synergy-cards');
            }
          }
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
    try {
      new MutationObserver(queue).observe(document.documentElement,
        { childList: true, subtree: true });
    } catch (_) {}
    window.setInterval(queue, 8000); /* v57 throttle */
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
      var sig = cards.length + '|' +
        (search ? search.value : '') + '|' +
        (tab ? tab.textContent.trim() : '');
      if (sig !== lastSig) { lastSig = sig; limit = PAGE; }
      var writes = 0;
      for (var i = 0; i < cards.length; i++) {
        var hide = i >= limit;
        var has = cards[i].classList.contains('synergy-card-hidden57');
        if (hide && !has) { cards[i].classList.add('synergy-card-hidden57'); writes++; }
        else if (!hide && has) { cards[i].classList.remove('synergy-card-hidden57'); writes++; }
      }
      /* hide day groups whose cards are all beyond the limit */
      list.querySelectorAll('.history-day-group').forEach(function (g) {
        var vis = g.querySelector(
          '.history-card:not(.synergy-card-hidden57)');
        var hideG = !vis && g.querySelector('.history-card');
        var hasG = g.classList.contains('synergy-card-hidden57');
        if (hideG && !hasG) { g.classList.add('synergy-card-hidden57'); writes++; }
        else if (!hideG && hasG) { g.classList.remove('synergy-card-hidden57'); writes++; }
      });
      var btn = list.querySelector(':scope > .synergy-log-more-cards');
      var remaining = cards.length - limit;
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
      new MutationObserver(queue).observe(document.documentElement,
        { childList: true, subtree: true });
    } catch (_) {}
    window.setInterval(queue, 8000);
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
    function aggregate(list,now){
      var today=day(now||Date.now()),byId={},map={},orders=0;
      (list||[]).forEach(function(o){if(!o||!o.isCompleted)return;var t=ts(o);if(!t||day(t)!==today)return;var id=String(o.id!=null?o.id:t);if(byId[id])return;byId[id]=1;orders++;
        (Array.isArray(o.items)?o.items:[]).forEach(function(i){var q=Number(i&&(i.orderedQty!=null?i.orderedQty:i.qty))||0;var n=String((i&&i.name)||'').trim();if(!n||q<=0)return;map[n]=(map[n]||0)+q;});});
      var rows=Object.keys(map).map(function(n){return{name:n,qty:map[n]};}).sort(function(a,b){return b.qty-a.qty||a.name.localeCompare(b.name,'ar');});
      return{orders:orders,rows:rows,pieces:rows.reduce(function(s,r){return s+r.qty;},0)};
    }
    function esc(s){return String(s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
    function apply(){
      if(!repMode())return 0;
      if(window.__synergyModalBusy&&window.__synergyModalBusy())return 0;
      var modal=document.getElementById('orderHistoryModal');
      if(!modal||!modal.classList.contains('active'))return 0;
      var host=modal.querySelector('.modal-box,.modal-content')||modal;
      var list=[];try{if(typeof ordersHistoryList!=='undefined'&&Array.isArray(ordersHistoryList))list=ordersHistoryList;}catch(_){}
      var agg=aggregate(list),sig=agg.orders+'|'+agg.pieces+'|'+agg.rows.map(function(r){return r.name+':'+r.qty;}).join(',');
      var box=host.querySelector(':scope > .synergy-prep');
      if(box&&box.__sig59===sig)return 0;
      var writes=0;
      if(!box){box=document.createElement('div');box.className='synergy-prep';box.style.cssText='direction:rtl;margin:8px 0';
        var sum=host.querySelector(':scope > .synergy-log-summary');
        if(sum&&sum.nextSibling)host.insertBefore(box,sum.nextSibling);else host.insertBefore(box,host.firstChild);writes++;}
      var open=box.__open59?'block':'none';
      var html='<button type="button" class="synergy-prep-btn" style="width:100%;min-height:48px;border:0;border-radius:12px;background:#0f766e;color:#fff;font:inherit;font-weight:900;cursor:pointer">🧺 قائمة التحضير — تم الطلب اليوم ('+agg.orders+' طلب · '+agg.rows.length+' صنف)</button>'+
        '<div class="synergy-prep-panel" style="display:'+open+';background:rgba(15,118,110,.12);border-radius:12px;padding:10px;margin-top:6px">'+
        (agg.rows.length?agg.rows.map(function(r,i){return '<div style="display:flex;justify-content:space-between;padding:5px 2px;border-bottom:1px solid rgba(148,163,184,.25)"><span>'+(i+1)+'. '+esc(r.name)+'</span><b>× '+r.qty+'</b></div>';}).join(''):'<div>لا طلبات خالصة اليوم بعد</div>')+
        '<button type="button" class="synergy-prep-copy" style="width:100%;min-height:44px;margin-top:8px;border:0;border-radius:12px;background:#fff;color:#065f46;font:inherit;font-weight:900;cursor:pointer">📋 انسخ قائمة التحضير</button></div>';
      box.__sig59=sig;
      if(box.__html59!==html){box.__html59=html;box.innerHTML=html;writes++;
        box.querySelector('.synergy-prep-btn').addEventListener('click',function(){box.__open59=!box.__open59;box.__sig59=null;apply();});
        box.querySelector('.synergy-prep-copy').addEventListener('click',function(){
          var txt='🧺 قائمة تحضير سينرجي — '+day(Date.now())+'\n'+agg.rows.map(function(r,i){return (i+1)+'. '+r.name+' × '+r.qty;}).join('\n');
          if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(txt);
          try{if(typeof showToast==='function')showToast('📋 اننسخت قائمة التحضير');}catch(_){}
        });}
      return writes;
    }
    var q=false;function queue(){if(q)return;q=true;window.setTimeout(function(){q=false;apply();},120);}
    try{new MutationObserver(queue).observe(document.documentElement,{childList:true,subtree:true});}catch(_){}
    window.setInterval(queue,10000);
    window.__synergyPrep={apply:apply,aggregate:aggregate};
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
      var name=drawer.querySelector('#currentOrderNameInput');
      var host=drawer.querySelector('.order-name-box')||
        (name&&name.parentNode)||drawer;
      var wrap=drawer.querySelector(':scope .synergy-rep-save-fields')||
        host.querySelector('.synergy-rep-save-fields');
      if(!wrap){
        wrap=document.createElement('div');
        wrap.className='synergy-rep-save-fields';
        wrap.style.cssText='direction:rtl;margin:8px 0';
        wrap.innerHTML=
          (name?'':'<label style="display:block;font-weight:800;margin:8px 0 4px">اسم الزبون أو المحل</label>'+
            '<input id="synergyRepNameInput" type="text" autocomplete="name" placeholder="اكتب الاسم…" style="width:100%;min-height:48px;border-radius:12px;box-sizing:border-box;padding:8px 12px;font:inherit">')+
          '<label style="display:block;font-weight:800;margin:8px 0 4px">رقم الهاتف (اختياري)</label>'+
          '<input id="synergyRepPhoneInput" type="tel" inputmode="tel" autocomplete="tel" placeholder="09xxxxxxxx" style="width:100%;min-height:48px;border-radius:12px;box-sizing:border-box;padding:8px 12px;font:inherit">';
        host.appendChild(wrap);writes++;
        var phone=wrap.querySelector('#synergyRepPhoneInput');
        try{phone.value=sessionStorage.getItem('synergyInvoicePhone')||'';}catch(_){}
        var syncPhone=function(){var v=cleanPhone(phone.value);
          try{window.activeInvoiceCustomerPhone=v;}catch(_){}
          var shell=document.getElementById('invCustomerPhoneInput');
          if(shell&&shell!==phone&&shell.value!==v)shell.value=v;
          try{sessionStorage.setItem('synergyInvoicePhone',v);}catch(_){}};
        phone.addEventListener('input',syncPhone);syncPhone();
        var repName=wrap.querySelector('#synergyRepNameInput');
        if(repName){
          var syncName=function(){var v=repName.value.trim();
            try{window.currentOrderName=v;}catch(_){}
            var inv=document.getElementById('invCustomerNameInput');
            if(inv&&inv.value!==v)inv.value=v;};
          repName.addEventListener('input',syncName);
        }
      }
      writes+=show(wrap);
      if(name)writes+=show(name);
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
    window.setInterval(queue,5000);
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
      '#orderHistoryListContainer .synergy-more-one{min-height:44px !important}',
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
      '#synergyAddedToast{position:fixed;top:calc(env(safe-area-inset-top,0px) + 70px);inset-inline-start:50%;transform:translateX(50%) translateY(-8px);z-index:10004;background:#16a34a;color:#fff;font-weight:900;font-size:1rem;padding:10px 22px;border-radius:999px;box-shadow:0 10px 28px rgba(22,163,74,.5);opacity:0;pointer-events:none;transition:opacity .22s ease,transform .22s ease;direction:rtl;white-space:nowrap}',
      '#synergyAddedToast.show{opacity:1;transform:translateX(50%) translateY(0)}',
      '#synergyCartBarV65{position:fixed;bottom:calc(env(safe-area-inset-bottom,0px) + 12px);inset-inline:12px;z-index:96;border:1.5px solid #22c55e;border-radius:16px;background:#14532d;color:#fff;font:inherit;font-weight:900;font-size:1.05rem;padding:15px 14px;text-align:center;cursor:pointer;touch-action:manipulation;box-shadow:0 12px 32px rgba(0,0,0,.45);display:none;direction:rtl}',
      '#synergyCartBarV65:active{transform:scale(.99)}',
      'body.customer-mode.synergy-clarity-has-items #synergyCartBarV65{display:block}',
      'body.customer-mode.synergy-clarity-has-items #mainCartFloatingBar{display:none !important}',
      'body.synergy-overlay-open #synergyCartBarV65{opacity:0 !important;pointer-events:none !important}',
      '#synergyOrderGuideV65{margin:10px 12px 4px;background:#172554;border:1.5px solid #3b82f6;border-radius:14px;padding:12px 14px;font-size:.95rem;line-height:1.9;color:#dbeafe;direction:rtl;position:relative}',
      '#synergyOrderGuideV65 b{color:#fff}',
      '#synergyOrderGuideV65 .synergy-guide-close{position:absolute;top:6px;inset-inline-end:8px;background:none;border:0;color:#93c5fd;font-size:1.15rem;font-weight:900;cursor:pointer;padding:6px 10px;touch-action:manipulation}',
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
    function showAdded() {
      if (!toast) {
        toast = document.createElement('div');
        toast.id = 'synergyAddedToast';
        toast.textContent = 'انضافت للطلب ✓';
        document.body.appendChild(toast);
      }
      toast.classList.add('show');
      try { if (navigator.vibrate) navigator.vibrate(30); } catch (_) {}
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { toast.classList.remove('show'); }, 1600);
    }

    var bar = null;
    function ensureBar() {
      if (bar && document.body.contains(bar)) return bar;
      bar = document.createElement('button');
      bar.type = 'button';
      bar.id = 'synergyCartBarV65';
      bar.setAttribute('aria-label', 'ابعت الطلب واتساب');
      bar.addEventListener('click', function () {
        try {
          if (typeof openQuickCartDrawer === 'function') openQuickCartDrawer();
        } catch (_) {}
      });
      document.body.appendChild(bar);
      return bar;
    }
    function updateBar() {
      var badge = document.getElementById('footerSelectedSpeciesBadge');
      var count = badge ? parseInt(badge.textContent, 10) || 0 : 0;
      var totalEl = document.getElementById('hubTotalUSD');
      var total = totalEl ? totalEl.textContent.trim() : '$0.00';
      var has = isCustomer() && count > 0;
      document.body.classList.toggle('synergy-clarity-has-items', has);
      if (has) {
        var barText = '🛒 سلتك: ' + count + (count === 1 ? ' مادة' : ' مواد') +
          ' — ' + total + ' — ابعت واتساب ←';
        var barEl = ensureBar();
        if (barEl.textContent !== barText) barEl.textContent = barText;
      }
    }

    function ensureGuide() {
      if (!isCustomer() || guideSeen()) return;
      if (document.getElementById('synergyOrderGuideV65')) return;
      var grid = document.getElementById('productsGrid');
      if (!grid || !grid.parentNode) return;
      var guide = document.createElement('div');
      guide.id = 'synergyOrderGuideV65';
      guide.innerHTML =
        '<button type="button" class="synergy-guide-close" aria-label="إغلاق الإرشاد">✕</button>' +
        '<b>الطلب بـ٣ خطوات:</b><br>' +
        '١- اكبس «أضف» تحت المادة<br>' +
        '٢- كمّل اختيار موادك<br>' +
        '٣- اكبس الشريط الأخضر تحت وابعت واتساب';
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
            showAdded();
            setTimeout(scan, 60);
          });
          controls.insertBefore(existing, stepper);
        }
        if (existing.textContent !== label) existing.textContent = label;
      });
    }

    var scanning = false;
    function scan() {
      if (scanning || !document.body) return;
      scanning = true;
      try {
        scanCards();
        ensureGuide();
        updateBar();
        if (!isCustomer()) {
          document.body.classList.remove('synergy-clarity-has-items');
          var guide = document.getElementById('synergyOrderGuideV65');
          if (guide) guide.remove();
        }
      } catch (_) {}
      scanning = false;
    }

    /* Toast also when the price column itself is tapped to add. */
    document.addEventListener('click', function (event) {
      if (!isCustomer()) return;
      var col = event.target.closest &&
        event.target.closest('.price-col-unit,.price-col-box');
      if (col && col.closest('.product-card')) {
        showAdded();
        setTimeout(scan, 60);
      }
    }, true);

    function boot() {
      if (!document.body) { setTimeout(boot, 300); return; }
      scan();
      var observer = new MutationObserver(function () { scan(); });
      observer.observe(document.body, { childList: true, subtree: true });
      setInterval(scan, 1200);
    }
    boot();
  } catch (_) {}
})();
/* === order clarity v65 end === */

/* v65 deploy retrigger: Pages Deploy step intermittent failure */

/* === cart shape v74 (owner request 2026-12-18) ===
   «شكل السلة ما حلوة» + «لا تبعتلي معاينة», warned twice it is
   customer mode. Presentation only, from the prepared preview:
   cart items as rounded cards with a small white thumb, bold
   name, muted unit line, green round −/+ steppers, clear dollar
   total box, big green WhatsApp button, and the bottom cart bar
   as a green pill. Functions untouched: name only, no area or
   phone, dollar-only totals, same send/save/clear actions, order
   log untouched. No names/prices/hidden items, no auto-reload,
   session/cart/log preserved. Reversible: delete this block. */
(function cartShapeV74() {
  try {
    if (window.__synergyCartShapeV74) return;
    window.__synergyCartShapeV74 = true;
    var style = document.createElement('style');
    style.id = 'synergyCartShapeV74Style';
    style.textContent = [
      '#quickCartDrawer .bottom-sheet-box{border-radius:24px 24px 0 0 !important}',
      '#quickCartDrawer .drawer-item-row{display:flex !important;gap:10px !important;align-items:center !important;background:rgba(148,163,184,0.08) !important;border:1px solid rgba(148,163,184,0.22) !important;border-radius:16px !important;padding:10px !important;margin:0 0 10px !important;box-shadow:none !important}',
      '#quickCartDrawer .drawer-item-info{display:flex !important;gap:10px !important;align-items:center !important;flex:1 1 auto !important;min-width:0 !important}',
      '#quickCartDrawer .drawer-item-thumb{width:58px !important;height:58px !important;min-width:58px !important;border-radius:12px !important;background:#ffffff !important;object-fit:contain !important;flex:0 0 auto !important}',
      '#quickCartDrawer .drawer-item-details{min-width:0 !important}',
      '#quickCartDrawer .drawer-item-title{font-weight:800 !important;font-size:0.95rem !important;line-height:1.45 !important}',
      '#quickCartDrawer .drawer-item-sub{color:var(--text-secondary,#94a3b8) !important;font-size:0.78rem !important;margin-top:3px !important;line-height:1.6 !important}',
      '#quickCartDrawer .drawer-item-controls{display:flex !important;flex-direction:column !important;gap:6px !important;align-items:flex-end !important;flex:0 0 auto !important}',
      '#quickCartDrawer .btn-stepper{width:36px !important;height:36px !important;min-width:36px !important;border-radius:999px !important;border:0 !important;background:#22c55e !important;background-image:none !important;color:#052e16 !important;font-size:1.15rem !important;font-weight:900 !important;box-shadow:0 4px 12px rgba(34,197,94,0.35) !important;cursor:pointer !important;touch-action:manipulation !important}',
      '#quickCartDrawer .btn-stepper:active{transform:scale(.94) !important}',
      '#quickCartDrawer .btn-unit-mode{border-radius:999px !important;padding:4px 10px !important;font-weight:800 !important}',
      '#quickCartDrawer .order-name-box{border-radius:16px !important;padding:12px !important}',
      '#quickCartDrawer #currentOrderNameInput{min-height:52px !important;border-radius:14px !important;font-size:1rem !important;padding:12px 14px !important}',
      '#quickCartDrawer .synergy-cart-total{border-radius:16px !important;padding:16px !important;font-size:1.05rem !important}',
      '#quickCartDrawer .synergy-cart-primary{border-radius:16px !important;min-height:60px !important;font-size:1.2rem !important;background:#22c55e !important;color:#052e16 !important}',
      '#synergyCartBarV65{border:0 !important;border-radius:999px !important;background:#22c55e !important;color:#052e16 !important;padding:15px 18px !important;box-shadow:0 8px 24px rgba(0,0,0,0.45) !important}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(style);
  } catch (_) { /* presentation only — never break ordering */ }
})();
/* === cart shape v74 end === */

/* === Card image sharpness v75 (owner: improve image quality,
   pull clearer matching photos from the net, 2026-12-18) ===
   48 weakest visible card photos replaced: matching
   clearer photos from the net where found, otherwise same photo
   upscaled + edge clarity. Lazy b64 from product-images/, SW
   cache-first. Names/prices/hidden untouched; Darilo excluded. */
(function () {
  try {
    var MAP = {
      'e5b82d62cb58f302.webp': 'hd75-e5b82d62cb58f302.webp.b64.txt',
      '1713bf3ba6785041.webp': 'hd75-1713bf3ba6785041.webp.b64.txt',
      'd32bfa504cf5586c.webp': 'hd75-d32bfa504cf5586c.webp.b64.txt',
      '995362a9929c2f17.webp': 'hd75-995362a9929c2f17.webp.b64.txt',
      '7c30e47050f998c5.webp': 'hd75-7c30e47050f998c5.webp.b64.txt',
      '061113ef62c85546.webp': 'hd75-061113ef62c85546.webp.b64.txt',
      '0d538ed2adb720ae.webp': 'hd75-0d538ed2adb720ae.webp.b64.txt',
      '566a9ac2cc46cdff.webp': 'hd75-566a9ac2cc46cdff.webp.b64.txt',
      '31a2768d9bece97a.webp': 'hd75-31a2768d9bece97a.webp.b64.txt',
      '0bfdeefd7adc567e.webp': 'hd75-0bfdeefd7adc567e.webp.b64.txt',
      '1a869c9914a240f0.webp': 'hd75-1a869c9914a240f0.webp.b64.txt',
      '99d27c2ac618e61e.webp': 'hd75-99d27c2ac618e61e.webp.b64.txt',
      '3c62aab9bbb11cb5.webp': 'hd75-3c62aab9bbb11cb5.webp.b64.txt',
      '963e7b7ef0666655.webp': 'hd75-963e7b7ef0666655.webp.b64.txt',
      'fe6e3463ba8d701e.webp': 'hd75-fe6e3463ba8d701e.webp.b64.txt',
      '80c951cf24678a8d.webp': 'hd75-80c951cf24678a8d.webp.b64.txt',
      '684644b00a19f353.webp': 'hd75-684644b00a19f353.webp.b64.txt',
      'f86f3ff84ee81daf.webp': 'hd75-f86f3ff84ee81daf.webp.b64.txt',
      'c299eb2fcb496e7d.webp': 'hd75-c299eb2fcb496e7d.webp.b64.txt',
      '424724474b8851f4.webp': 'hd75-424724474b8851f4.webp.b64.txt',
      'b1faf1c2ef7cc264.webp': 'hd75-b1faf1c2ef7cc264.webp.b64.txt',
      'b4e7d809a3a507dd.webp': 'hd75-b4e7d809a3a507dd.webp.b64.txt',
      '08b539b2087d173a.webp': 'hd75-08b539b2087d173a.webp.b64.txt',
      '208d0c94b9af3273.webp': 'hd75-208d0c94b9af3273.webp.b64.txt',
      '414ae32fec40b27a.webp': 'hd75-414ae32fec40b27a.webp.b64.txt',
      'def8a25df73a7920.webp': 'hd75-def8a25df73a7920.webp.b64.txt',
      '51ffd98b4cdb2d98.webp': 'hd75-51ffd98b4cdb2d98.webp.b64.txt',
      'ca78950674d7fb27.webp': 'hd75-ca78950674d7fb27.webp.b64.txt',
      '07193219c6112626.webp': 'hd75-07193219c6112626.webp.b64.txt',
      '056e2a81827b84dd.webp': 'hd75-056e2a81827b84dd.webp.b64.txt',
      '543aeea4a5670194.webp': 'hd75-543aeea4a5670194.webp.b64.txt',
      '7cd836f2df7e83b3.webp': 'hd75-7cd836f2df7e83b3.webp.b64.txt',
      '916d1128f1fa62d5.webp': 'hd75-916d1128f1fa62d5.webp.b64.txt',
      'cd2a3b343bf052cb.webp': 'hd75-cd2a3b343bf052cb.webp.b64.txt',
      'e12c201d5e6ca17b.webp': 'hd75-e12c201d5e6ca17b.webp.b64.txt',
      '4beea272ae44b355.webp': 'hd75-4beea272ae44b355.webp.b64.txt',
      'b5bb399b57fc3077.webp': 'hd75-b5bb399b57fc3077.webp.b64.txt',
      '9245afbeddaea068.webp': 'hd75-9245afbeddaea068.webp.b64.txt',
      '5b0e2720778dd041.webp': 'hd75-5b0e2720778dd041.webp.b64.txt',
      '7df2133b31971524.webp': 'hd75-7df2133b31971524.webp.b64.txt',
      '925409ce6af5e642.webp': 'hd75-925409ce6af5e642.webp.b64.txt',
      'a3c9edea21c5c46e.webp': 'hd75-a3c9edea21c5c46e.webp.b64.txt',
      'db13b85b5c3933a0.webp': 'hd75-db13b85b5c3933a0.webp.b64.txt',
      'adc4fb5870474446.webp': 'hd75-adc4fb5870474446.webp.b64.txt',
      '1b13ae7d07e26535.webp': 'hd75-1b13ae7d07e26535.webp.b64.txt',
      '13040c07d2384f32.webp': 'hd75-13040c07d2384f32.webp.b64.txt',
      '0f3f885757f8cae8.webp': 'hd75-0f3f885757f8cae8.webp.b64.txt',
      '5b9698531ffd8356.webp': 'hd75-5b9698531ffd8356.webp.b64.txt'
    };
    var BASE = 'https://raw.githubusercontent.com/' +
      'synergy-syria/synergy/main/product-images/';
    var blobs = {}, loading = {};
    function swap() {
      if (window.__synergyModalOpen && window.__synergyModalOpen()) return;
      document.querySelectorAll('img').forEach(function (img) {
        var src = img.getAttribute('src') || '';
        Object.keys(MAP).forEach(function (old) {
          if (src.indexOf(old) === -1) return;
          if (blobs[old]) { if (img.src !== blobs[old]) img.src = blobs[old]; return; }
          if (loading[old]) return;
          loading[old] = true;
          fetch(BASE + MAP[old])
            .then(function (r) { if (!r.ok) throw 0; return r.text(); })
            .then(function (b64) {
              var bin = atob(b64.replace(/\s+/g, ''));
              var bytes = new Uint8Array(bin.length);
              for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
              blobs[old] = URL.createObjectURL(new Blob([bytes], { type: 'image/webp' }));
              swap();
            }).catch(function () { loading[old] = false; });
        });
      });
    }
    function start() {
      swap();
      if (window.MutationObserver && document.body) {
        new MutationObserver(swap).observe(document.body, {
          childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
      }
      window.setInterval(swap, 3000);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
  } catch (_) {}
})();

/* v77: mentos jars poster removed (owner request 2026-12-18, warned twice customer mode) */
/* v76 deploy retrigger: Pages Deploy step intermittent failure */

/* v79: mentos jar card photos restored to original white-background (owner request 2026-12-18, warned twice customer mode); no poster, no badge */

/* === mentos blue32 jar card photo v81 fixed image (owner request 2026-12-18) ===
   Fixed v80 image: jar complete with no cut-out notch on the lower
   right, small speech-bubble sign reading 32 clear of the lid/logo,
   clean white background. Green 50 untouched, no poster. Matched by
   card id. Names/prices untouched. Warned twice: customer mode. */
(function mentosBlue32CardV81() {
  try {
    if (window.__synergyMentosBlue32CardV81) return;
    window.__synergyMentosBlue32CardV81 = true;
    var ID = 'card-p-1796647229002_1';
    var FILE = 'mentos-jar-blue32-v85.webp.b64.txt';
    var BASE = 'https://raw.githubusercontent.com/' +
      'synergy-syria/synergy/main/product-images/';
    var blob = null, loading = false;
    function swap() {
      if (window.__synergyModalOpen && window.__synergyModalOpen()) return;
      var card = document.getElementById(ID);
      if (!card) return;
      var img = card.querySelector('img');
      if (!img) return;
      if (blob) {
        if (img.src !== blob) img.src = blob;
        img.classList.add('synergy-ux-img-loaded');
        return;
      }
      if (loading) return;
      loading = true;
      fetch(BASE + FILE)
        .then(function (r) { if (!r.ok) throw 0; return r.text(); })
        .then(function (b64) {
          var bin = atob(b64.replace(/\s+/g, ''));
          var bytes = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          blob = URL.createObjectURL(new Blob([bytes], { type: 'image/webp' }));
          swap();
        }).catch(function () { loading = false; });
    }
    function start() {
      swap();
      if (window.MutationObserver && document.body) {
        new MutationObserver(swap).observe(document.body, {
          childList: true, subtree: true,
          attributes: true, attributeFilter: ['src'] });
      }
      window.setInterval(swap, 2000);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
  } catch (_) {}
})();
/* === mentos blue32 jar card photo v81 end === */

/* === mentos green50 jar card photo v82 (owner request 2026-12-18) ===
   Green 50 jar with a small green speech-bubble sign reading 50,
   matching the blue 32 v81 style, clean white background, bubble
   clear of the lid/logo. Blue 32 untouched, no poster. Matched by
   card id. Names/prices untouched. Warned twice: customer mode. */
(function mentosGreen50CardV82() {
  try {
    if (window.__synergyMentosGreen50CardV82) return;
    window.__synergyMentosGreen50CardV82 = true;
    var ID = 'card-p-1796647101160';
    var FILE = 'mentos-jar-green50-v85.webp.b64.txt';
    var BASE = 'https://raw.githubusercontent.com/' +
      'synergy-syria/synergy/main/product-images/';
    var blob = null, loading = false;
    function swap() {
      if (window.__synergyModalOpen && window.__synergyModalOpen()) return;
      var card = document.getElementById(ID);
      if (!card) return;
      var img = card.querySelector('img');
      if (!img) return;
      if (blob) {
        if (img.src !== blob) img.src = blob;
        img.classList.add('synergy-ux-img-loaded');
        return;
      }
      if (loading) return;
      loading = true;
      fetch(BASE + FILE)
        .then(function (r) { if (!r.ok) throw 0; return r.text(); })
        .then(function (b64) {
          var bin = atob(b64.replace(/\s+/g, ''));
          var bytes = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          blob = URL.createObjectURL(new Blob([bytes], { type: 'image/webp' }));
          swap();
        }).catch(function () { loading = false; });
    }
    function start() {
      swap();
      if (window.MutationObserver && document.body) {
        new MutationObserver(swap).observe(document.body, {
          childList: true, subtree: true,
          attributes: true, attributeFilter: ['src'] });
      }
      window.setInterval(swap, 2000);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
  } catch (_) {}
})();
/* === mentos green50 jar card photo v82 end === */

/* === mentos nano10 jar cards v83 (owner request 2026-12-18) ===
   Small "10" speech bubble in each flavour colour on the three
   nano 10 jars (mint, bubble, strawberry), matching the 32/50
   bubble style, clean white background. Other products untouched,
   no poster. Matched by card id. Names/prices untouched.
   Small warning given: customer mode. */
(function mentosNano10CardsV83() {
  try {
    if (window.__synergyMentosNano10CardsV83) return;
    window.__synergyMentosNano10CardsV83 = true;
    var ITEMS = {
      'card-p-133_0': 'mentos-nano10-mint-v85.webp.b64.txt',
      'card-p-1795182409000': 'mentos-nano10-bubble-v85.webp.b64.txt',
      'card-p-1795182471283': 'mentos-nano10-strawberry-v85.webp.b64.txt'
    };
    var BASE = 'https://raw.githubusercontent.com/' +
      'synergy-syria/synergy/main/product-images/';
    var blobs = {}, loading = {};
    function swap() {
      if (window.__synergyModalOpen && window.__synergyModalOpen()) return;
      Object.keys(ITEMS).forEach(function (id) {
        var card = document.getElementById(id);
        if (!card) return;
        var img = card.querySelector('img');
        if (!img) return;
        if (blobs[id]) {
          if (img.src !== blobs[id]) img.src = blobs[id];
          img.classList.add('synergy-ux-img-loaded');
          return;
        }
        if (loading[id]) return;
        loading[id] = true;
        fetch(BASE + ITEMS[id])
          .then(function (r) { if (!r.ok) throw 0; return r.text(); })
          .then(function (b64) {
            var bin = atob(b64.replace(/\s+/g, ''));
            var bytes = new Uint8Array(bin.length);
            for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            blobs[id] = URL.createObjectURL(new Blob([bytes], { type: 'image/webp' }));
            swap();
          }).catch(function () { loading[id] = false; });
      });
    }
    function start() {
      swap();
      if (window.MutationObserver && document.body) {
        new MutationObserver(swap).observe(document.body, {
          childList: true, subtree: true,
          attributes: true, attributeFilter: ['src'] });
      }
      window.setInterval(swap, 2000);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
  } catch (_) {}
})();
/* === mentos nano10 jar cards v83 end === */

/* === customer order send = text to owner WhatsApp v86 ===
   Owner 2026-12-18: «إرسال الطلب خلي نص، مهم يصل على رقمي
   واتس بكبسة زر». The big green send button used the HD
   invoice image share, where the customer picks the recipient
   and the order may never reach the owner. In customer mode it
   now sends the order as text straight to the owner number
   0937281077 via sendOrderDirectlyToWhatsApp (wa.me link,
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
        var nameInp = document.getElementById('currentOrderNameInput');
        var orderTitle = ((nameInp ? nameInp.value : '') || '').trim();
        if (!orderTitle) {
          try {
            if (typeof openQuickCartDrawer === 'function') openQuickCartDrawer();
          } catch (_) {}
          if (typeof showToast === 'function') {
            showToast('✍️ اكتب اسم المحل أو الزبون قبل الإرسال');
          }
          if (nameInp) {
            setTimeout(function () {
              try {
                nameInp.focus();
                nameInp.scrollIntoView({ block: 'center' });
              } catch (_) {}
            }, 350);
          }
          return;
        }
        var totalUSD = 0;
        var lines = ['*طلبية سينرجي للتوزيع*',
          'الزبون: ' + orderTitle, '——————'];
        items.forEach(function (p, i) {
          var totals = getProductOrderTotals(p);
          totalUSD += totals.lineUSD;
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
        lines.push('*المجموع: ' + formatUSD(totalUSD) + '*');
        var url = 'https://wa.me/963937281077?text=' +
          encodeURIComponent(lines.join('\n'));
        window.open(url, '_blank', 'noopener,noreferrer');
        if (typeof showToast === 'function') {
          showToast('💬 جاري فتح واتساب لإرسال الطلبية إلى 0937281077');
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
            return window.sendOrderDirectlyToWhatsApp();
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
    /* v88 owner: tapping the cart sends WhatsApp directly,
       no drawer, when items exist and shop name is saved.
       Empty name still opens drawer once to write it. */
    document.addEventListener('click', function (ev) {
      try {
        if (!customerMode()) return;
        var t = ev.target;
        var col = t && t.closest ? t.closest(
          '#mainCartFloatingBar .cart-summary-col, #synergyCartBarV65') : null;
        if (!col) return;
        var items = (typeof currentProducts !== 'undefined')
          ? currentProducts.filter(function (p) {
              return p.orderedQty > 0 && !p.isHidden;
            }) : [];
        if (!items.length) return;
        var nameInp = document.getElementById('currentOrderNameInput');
        var saved = '';
        try {
          saved = localStorage.getItem('synergy_order_name_v1') || '';
        } catch (_) {}
        var orderTitle = ((nameInp ? nameInp.value : '') || saved).trim();
        if (!orderTitle) return; /* drawer opens to write name */
        if (nameInp && !nameInp.value) nameInp.value = saved;
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        if (window.__synergySendTidyText) window.__synergySendTidyText();
      } catch (_) {}
    }, true);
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
    st.textContent = '@font-face{font-family:Cairo;font-weight:500 700;font-display:swap;src:url(data:font/woff2;base64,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) format(woff2)}@font-face{font-family:Cairo;font-weight:800 900;font-display:swap;src:url(data:font/woff2;base64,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) format(woff2)}'+'body,body *:not(svg):not(path){font-family:"Cairo",system-ui,-apple-system,"Segoe UI",Tahoma,Arial,sans-serif !important}' +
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
    var runs = 0;
    var tick = function () {
      swap(document.body);
      var bar=document.getElementById('synergyCartBarV65'); if(bar&&bar.innerHTML.indexOf('🛒')!==-1){bar.innerHTML=bar.innerHTML.split('🛒').join(svg('🛒'));} if (++runs < 16) setTimeout(tick, 1500);
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', tick);
    } else { tick(); }
  } catch (_) {}
})();
/* === v93 look end === */
/* === v100 owner: continuous improvement batch ===
   repeat last order, lazy images, bigger tap targets. */
(function () {
  try {
    if (window.__synergyV100) return;
    window.__synergyV100 = true;
    var KEY = 'synergy_last_sent_order_v1';
    function items() {
      return (typeof currentProducts !== 'undefined')
        ? currentProducts.filter(function (p) {
            return p.orderedQty > 0 && !p.isHidden;
          }) : [];
    }
    document.addEventListener('click', function (ev) {
      try {
        var t = ev.target;
        if (!t || !t.closest) return;
        if (!t.closest('#synergyCartBarV65,#mainCartFloatingBar')) return;
        var list = items().map(function (p) {
          return { id: p.id, name: p.name, qty: p.orderedQty };
        });
        if (list.length) localStorage.setItem(KEY, JSON.stringify(list));
      } catch (_) {}
    }, true);
    function addButton() {
      try {
        if (document.getElementById('synergyRepeatOrder')) return;
        var raw = localStorage.getItem(KEY);
        if (!raw) return;
        var saved = JSON.parse(raw);
        if (!saved || !saved.length) return;
        var anchor = document.querySelector(
          '.search-container,.search-box,#searchInput');
        if (!anchor || !anchor.parentNode) return;
        var btn = document.createElement('button');
        btn.id = 'synergyRepeatOrder';
        btn.type = 'button';
        btn.textContent = 'كرّر طلبي السابق (' + saved.length + ' مادة)';
        btn.style.cssText = 'display:block;width:100%;margin:8px 0;' +
          'padding:12px;border:1.5px solid #ff7828;border-radius:14px;' +
          'background:rgba(255,120,40,.12);color:inherit;' +
          'font:inherit;font-weight:800;cursor:pointer';
        btn.onclick = function () {
          var byId = {};
          (typeof currentProducts !== 'undefined'
            ? currentProducts : []).forEach(function (p) {
              byId[p.id] = p;
            });
          var done = 0;
          saved.forEach(function (s) {
            var p = byId[s.id];
            if (p && !p.isHidden) { p.orderedQty = s.qty; done++; }
          });
          if (typeof window.renderCatalog === 'function') {
            window.renderCatalog();
          }
          btn.textContent = done
            ? 'رجع طلبك السابق، عدّل الكميات وابعت'
            : 'مواد الطلب السابق مو متوفرة هلق';
        };
        anchor.parentNode.insertBefore(btn, anchor.nextSibling);
      } catch (_) {}
    }
    function lazy() {
      document.querySelectorAll('img:not([loading])').forEach(
        function (img) {
          img.loading = 'lazy';
          img.decoding = 'async';
        });
    }
    var st = document.createElement('style');
    st.textContent = 'button{min-height:40px}' +
      '.card-title{line-height:1.45}';
    document.head.appendChild(st);
    var runs = 0;
    var tick = function () {
      addButton(); lazy();
      if (++runs < 10) setTimeout(tick, 2000);
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', tick);
    } else { tick(); }
  } catch (_) {}
})();
/* === v100 end === */
/* === v101 owner: new cart bar look === */
(function () {
  try {
    var st = document.createElement('style');
    st.textContent =
      '#synergyCartBarV65{background:linear-gradient(135deg,#16a34a,#15803d) !important;' +
      'border-radius:20px !important;padding:16px 20px !important;' +
      'font-size:1.08rem !important;letter-spacing:.2px;' +
      'box-shadow:0 14px 34px rgba(22,163,74,.45),0 4px 10px rgba(0,0,0,.35) !important;' +
      'border:1px solid rgba(255,255,255,.25) !important}' +
      '#synergyCartBarV65 .syn-ic{width:1.35em;height:1.35em;vertical-align:-0.3em}';
    document.head.appendChild(st);
  } catch (_) {}
})();
/* === v101 end === */
/* === v102 owner: image first, quieter product names === */
(function () {
  try {
    var st = document.createElement('style');
    st.textContent =
      '.card-image-box{width:128px !important;height:128px !important;border-radius:16px !important}' +
      '.card-title{font-size:.86rem !important;font-weight:600 !important;opacity:.82;line-height:1.4 !important}';
    document.head.appendChild(st);
  } catch (_) {}
})();
/* === v102 end === */
/* === v103 owner: compact cart bar === */
(function () {
  try {
    var st = document.createElement('style');
    st.textContent =
      '#synergyCartBarV65{padding:11px 14px !important;font-size:.95rem !important;' +
      'border-radius:16px !important;white-space:nowrap;overflow:hidden;' +
      'text-overflow:ellipsis;max-height:52px}' +
      '#synergyCartBarV65 .syn-ic{width:1.15em;height:1.15em}';
    document.head.appendChild(st);
  } catch (_) {}
})();
/* === v103 end === */
/* === v104 owner: arranged product cards, image first === */
(function () {
  try {
    var st = document.createElement('style');
    st.textContent =
      '.product-card{border-radius:18px !important;padding:12px !important;gap:10px !important}' +
      '.card-main-info-row{flex-direction:column !important;align-items:center !important;gap:8px !important;margin-bottom:6px !important}' +
      '.card-image-box{width:100% !important;height:150px !important;border:0 !important;background:#fff !important}' +
      '.card-image-box img{max-height:150px;object-fit:contain}' +
      '.card-texts-box{text-align:center;width:100%}' +
      '.card-title{text-align:center}' +
      '.card-pack{justify-content:center}';
    document.head.appendChild(st);
  } catch (_) {}
})();
/* === v104 end === */
/* === v105 owner: card order name, image, price, details === */
(function () {
  try {
    var st = document.createElement('style');
    st.textContent =
      '.card-texts-box{order:1}' +
      '.card-image-box{order:2}' +
      '.card-title{margin-bottom:2px !important}';
    document.head.appendChild(st);
  } catch (_) {}
})();
/* === v105 end === */
/* === v106 owner: no offline balloon === */
(function () {
  try {
    function kill() {
      document.querySelectorAll('div,span').forEach(function (el) {
        if (!el.children.length &&
            /انقطع النت|انقطع الاتصال|لا يوجد اتصال/.test(el.textContent || '')) {
          var box = el.closest('[class*=toast],[class*=banner],[id*=toast],[id*=offline]') || el;
          box.style.display = 'none';
        }
      });
    }
    kill();
    setInterval(kill, 3000);
  } catch (_) {}
})();
/* === v106 end === */
/* === v107 owner: card name first, fixed image height === */
(function () {
  try {
    var st = document.createElement('style');
    st.textContent =
      '.card-image-box{height:180px !important;max-height:180px !important}' +
      '.card-image-box img{width:100% !important;height:100% !important;max-height:180px !important;object-fit:contain !important}';
    document.head.appendChild(st);
    function reorder() {
      document.querySelectorAll('.card-main-info-row').forEach(function (row) {
        var texts = row.querySelector('.card-texts-box');
        var img = row.querySelector('.card-image-box');
        if (texts && img && texts.compareDocumentPosition(img) & 4) {
          row.insertBefore(texts, img);
        }
      });
    }
    reorder();
    var runs = 0;
    var tick = function () {
      reorder();
      if (++runs < 20) setTimeout(tick, 1500);
    };
    tick();
  } catch (_) {}
})();
/* === v107 end === */
/* === v108 owner: hero card name first, shorter image === */
(function () {
  try {
    var st = document.createElement('style');
    st.textContent =
      '' +
      '.product-card>.card-title{padding:10px 12px 4px;text-align:center}';
    document.head.appendChild(st);
    function fix() {
      document.querySelectorAll('.product-card').forEach(function (card) {
        var stage = card.querySelector('.card-hero-image-stage');
        var title = card.querySelector('.card-title');
        if (stage && title && title.parentNode !== card) {
          card.insertBefore(title, stage);
        } else if (stage && title &&
            (title.compareDocumentPosition(stage) & 4)) {
          card.insertBefore(title, stage);
        }
      });
    }
    fix();
    var runs = 0;
    var tick = function () {
      fix();
      if (++runs < 20) setTimeout(tick, 1500);
    };
    tick();
  } catch (_) {}
})();
/* === v108 end === */
/* === v109 owner: image full focus === */
(function () {
  try {
    var st = document.createElement('style');
    st.textContent =
      '' +
      '.product-card>.card-title{font-size:.82rem !important;font-weight:600 !important;opacity:.75}';
    document.head.appendChild(st);
  } catch (_) {}
})();
/* === v109 end === */
/* === v110 owner: smaller name, calmer price === */
(function () {
  try {
    var st = document.createElement('style');
    st.textContent =
      '.product-card>.card-title{font-size:.78rem !important;opacity:.7}' +
      '.price-syp-val{font-size:.95rem !important;font-weight:700 !important}' +
      '.price-usd-val{font-size:.72rem !important;font-weight:600 !important;opacity:.75}' +
      '.price-badge-block{padding:6px 8px !important;margin-bottom:6px !important}' +
      '.price-calc-hint{font-size:.68rem !important;font-weight:600 !important;opacity:.8}';
    document.head.appendChild(st);
  } catch (_) {}
})();
/* === v110 end === */
/* === v111 owner: research batch ===
   zero-result WhatsApp help, search keyboard, bigger qty targets. */
(function () {
  try {
    var st = document.createElement('style');
    st.textContent =
      '.btn-qty-step{min-width:44px !important;min-height:44px !important}' +
      '.sticky-controls{box-shadow:0 6px 18px rgba(0,0,0,.18)}';
    document.head.appendChild(st);
    function tick() {
      var inp = document.querySelector('.search-input,#searchInput');
      if (inp) { inp.type = 'search'; inp.setAttribute('inputmode','search'); }
      var empty = document.querySelector(
        '.no-results,.empty-state,[class*=no-result]');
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
    setInterval(tick, 3000);
  } catch (_) {}
})();
/* === v111 end === */
/* === v135 consolidated card panel (replaces v112-v134) === */
(function () {
  try {
    var st = document.createElement('style');
    st.textContent =
      '#synergyRepeatOrder{display:none !important}' +
      '.card-hero-image-stage{transition:none !important;overflow:hidden}' +
      '.product-hero-img{transition:none !important;animation:none !important;width:100% !important;height:100% !important;object-fit:contain !important}' +
      '.price-badge-block{display:grid !important;grid-template-columns:1fr 1fr !important;gap:8px !important;padding:8px 10px !important;border-radius:12px !important;background:rgba(5,150,105,.08) !important;border:1.5px solid rgba(5,150,105,.28) !important;align-items:stretch !important}' +
      '.price-col-unit,.price-col-box{display:flex !important;flex-direction:column !important;justify-content:center !important;align-items:center !important;text-align:center !important;padding:8px 6px !important;min-height:64px;border-radius:9px !important}' +
      '.price-col-unit{background:rgba(34,197,94,.1) !important;border:1px solid rgba(34,197,94,.4) !important}' +
      '.price-col-box{background:rgba(251,146,60,.12) !important;border:1px solid rgba(251,146,60,.55) !important}' +
      '.price-col-unit .price-syp-val,.price-col-unit .price-usd-val{color:#22c55e !important}' +
      '.price-col-box .box-syp-val,.price-col-box .box-usd-val{color:#fb923c !important}';
    document.head.appendChild(st);
    try { localStorage.removeItem('synergy_custom_company_order_v1'); } catch (_) {}
    window.applyCustomCompanyOrder = function () {};
    var KEY = 'synergy_card_settings_v1';
    var def = { title: 13, image: 320, pack: 12, price: 15, add: 15 };
    function cfg() {
      var c = Object.assign({}, def);
      try { Object.assign(c, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (_) {}
      return c;
    }
    function buildPanel() {
      var c = cfg();
      var panel = document.createElement('div');
      panel.id = 'synergyCardSettingsPanel';
      panel.style.cssText = 'position:fixed;left:12px;bottom:128px;z-index:99999;width:min(300px,calc(100vw - 24px));padding:16px;border-radius:18px;background:#0f172a;color:#f8fafc;border:1px solid #334155;box-shadow:0 18px 50px rgba(0,0,0,.5);display:none;direction:rtl';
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
    function apply(c) {
      document.querySelectorAll('.product-card').forEach(function (card) {
        var t = card.querySelector('.card-title');
        if (t) {
          if (card.firstElementChild !== t) card.insertBefore(t, card.firstElementChild);
          t.style.setProperty('font-size', c.title + 'px', 'important');
        }
        var img = card.querySelector('.card-hero-image-stage');
        if (img) {
          img.style.setProperty('height', c.image + 'px', 'important');
          img.style.setProperty('max-height', c.image + 'px', 'important');
          img.style.setProperty('min-height', c.image + 'px', 'important');
          img.style.setProperty('aspect-ratio', 'auto', 'important');
        }
        card.querySelectorAll('.card-pack-badge,.min-sale-badge').forEach(function (e) {
          e.style.setProperty('font-size', c.pack + 'px', 'important');
        });
        card.querySelectorAll('.price-syp-val,.price-usd-val,.box-syp-val,.box-usd-val').forEach(function (e) {
          e.style.setProperty('font-size', c.price + 'px', 'important');
        });
        var add = card.querySelector('.synergy-add-big');
        if (add) add.style.setProperty('font-size', c.add + 'px', 'important');
      });
    }
    setInterval(function () {
      if (!document.body) return;
      var rep = !document.body.classList.contains('customer-mode');
      var b = document.getElementById('synergyCardSettingsBtn');
      var p = document.getElementById('synergyCardSettingsPanel');
      if (rep && !b) {
        b = document.createElement('button');
        b.id = 'synergyCardSettingsBtn';
        b.textContent = 'تعديل البطاقة';
        b.style.cssText = 'position:fixed;left:12px;bottom:76px;z-index:99998;padding:10px 14px;border-radius:999px;border:1px solid #ff7828;background:#1e293b;color:#fff;font:inherit;font-weight:800;cursor:pointer';
        b.addEventListener('click', function () {
          var panel = document.getElementById('synergyCardSettingsPanel');
          if (panel) panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
        });
        document.body.appendChild(b);
      }
      if (rep && !p) document.body.appendChild(buildPanel());
      if (b) b.style.setProperty('display', rep ? 'block' : 'none', 'important');
      if (p && !rep) p.style.setProperty('display', 'none', 'important');
      if (rep) apply(cfg()); else { try { localStorage.removeItem(KEY); } catch (_) {} document.querySelectorAll('.product-card .card-title').forEach(function(t){ var card=t.closest('.product-card'); if(card && card.firstElementChild!==t) card.insertBefore(t,card.firstElementChild); }); }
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
/* v144 balloon images embedded, no external fetch */
(function(){try{var M={};
M['card-p-1796647229002_1']='data:image/webp;base64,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';
M['card-p-1796647101160']='data:image/webp;base64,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';
M['card-p-133_0']='data:image/webp;base64,UklGRqSAAABXRUJQVlA4IJiAAABQ9QGdASqAAoACPmEwk0ckIyqhpVTqAVAMCU3bmHsH6RhSfg5bNNSEgoVOzaR1QQ2BiCthcr8Vqiov7y9+f7n/svFh6x/4f1LP756jmHp5d6gHGBzLvRinoeVT6+/5mSDdx8//a9cTJvvH9j/jv3R/xXvIcc9l/pT7x/mP9v/hPn3/edwHvH+9/ZT00fQv3n/q/478yvmB/1P+9/r/eH+mv/L/n/33+gr9bf+j/kf9L8Gv/R+3Hv9/dr1Mf2X/f/uN7tP/b/bT3v/0//iew3/Rf8//+OyL9EH94vV7/9H7tfEH/UP+X+5X/d97L/96vB249HXnR+/8Q/yn7n/i+sjh37gdTj59+dv7P+Q9on+j4O/P3UI/MP6d/uPVCi3OFPdr8H/4/8p6wn5vnF+9eoD5n+B1+P/8nsBf1b/Nerp/r+Uj7G9hD+ef4r04v//71v2d/+Xu6/tv/9iUj3i0+cNueAW4Ybc8Atww254BbhhtzwC3DDbngFuGG3PALcMGLgz2iV4YcsfiS0W6bixjnDbngD27Cpy+6+lOK0h7w5pg8PZqWfT4ScpbR2QiX6hJLuGThGioGycUVl/+7UwhaBpn6//h5um/LMjGadUvTLndZ/VPPq40JWshZ4buNww2517zKFHJKk+lkfclb4oIjvYoxlRmzsz9pKEdCTJzXzKbPRsT0/8Tfp8Cwo6bqpWcI8caZP4wm5Ymui0zSA7LTIIkJatNsE+z35w0ov17uI0sckhJsngNfcXq+SBnG/KvWAASQ/fWDRggF7qxliLNTPpu1Uq2rMnHdHA3J4U+0CAWqY4UVXk5TcZLSF4G9WIoHkGCD+3YqGus4XnfKEIATCcNBI3OOVaq8dJPcwXh5IzfGgpsHZVL8QjWxQXQkkbNJeI3yWMDDCNYYP5PZpapTZ9mIZvzhpMhK8rA+psUIqVis0yrwJzWjXyXI7sCLRWq0PhVn9Hn9Jv8N9msUXFYig+rCTBLBnfHgW84iq7u3PRwF2FkDdGFjzVQuLdtjzydrVPf3apB4OLTC/HVb08LV0w5VwYZ6KFxI364ONJyac4/sApBM1CQWIlDtVYzM6UDKMRqom4ePY9kN48+1Yy5I0pRUi5hwVN7h4RrHgma/k3/EA66+AW4SzX8Xwhv8WHlsH5Ycc6S8+AE8lcQ3bFe6/DT6Isxcy6MCVedPhnM4L6kWOM0M41gKGBUsmRpUXo2z2+cfd84bc7F0PSpgir2OhXeY1nG4auO+47llSgE2ceDG3ofFX+8+Yse/OZwjjdCcxO0j9AAo2Y1u1QpTAoLnCCMWtB/L0vI57ojRzW8KjjGRytww254BbblNvAyo/UtJH51eXUxkEOnjkZrWdUm3oLuEgT41dzea9uO4u7njVpnMlLmDZudqhp+GV/BLtV68e7J34w1WHOVlK7dQcWME8u+NueAW4Ybc78yemEr7xqR868iJd/e1F64iztF/959/Ffz2XSwZmdWBw5XNlfBgP0VK/8sIZaBnUUuV+ysjzySQDaPoS+WPr1pLmOxmaTaYFb0qQVWeFMFyFeIsZoj3KV/o3aa18wNcU5sjeM5M9tww254BbhhpPiy1nR1NV73xIKuObkp+kSnGRhPdeTSBVLJcpi524QtzlvgyVU6uKTLr1av6Te6boJLqifnVutXI6rC5iP6zSUamWZlf1d861pSHZYpxXX+NSzPN3SS8gpeX2fz55VIDQj/gHFQPDD698jXwC3DDbngFrb4tIP2n1CHR723S9YQbUbz78ToomYpJkPulq+nQNi1AZ07VcRtdnBSgUn/Ys3RQroq45biNSf7YJMMOqfmgeXu2/x96WxLj2TNIAQ97oWY35w254BbhhtiR0MiZ+XPpE5z2VhJN2tqEHiNYuXuW+B8aVFI95YQMYIEVeElxujQTx+imSaRrpRRFnzSj9jl/z8yH/yTWHvzhtzwC3DDSPlJosWYPpJDDlSmmubiUUi6Qb0jXhuzKLKWrUmnxBDxOF8Z6ojh6WcaUIfKz/KeQhNAYpUSbZFay8UIpRr4BbhhtzwC3DA3B3m/iMDtJdI0uMzz6gJbteKXklGxE4O49NdWYGuJ7vk26Ez1Y5FLkbKcgLLLJJ+1gCm/hJrsp8HqyHxaaEKSb414RfRnObOxGC1yAMu9fALcMNueAW4TMgx8z0f78CsZFpC4wb88dgNGCH5hp8Hm0yyZij/gvvf5AhwVOWl5T/uJHy2Z6kNBoeYADnWO/toK1Dq6RtmmXpZvScV4ScYqka9QTAB6jiRxdmVmu8Mqx/Dy9gGExRzaVB4bLcfHhtzwC3DDbnX4C8lKPbvXCG3orXL+NeeH6sDXx/FEaJyeESNqIB7yp3+PLKbUa/asT96JLtYhUgGSO8KwRV94mXzpMI4vvcaES2dDVegzzQ3WJ+MdqceTtgnEry3YYoxS/PIPbLF/JN54jnJfjeP9r0WHvzhtzwC3CYgOgMky7LGCfhRkecdVDfLpAFcvT+MPEKtY7RXMI45H4afUrehirIvli49gNfemN/2J/O/9pFDJBOT9WYxn4z/JTek4ZrjvK3VBEZBilv7CZsd5mCXKmOYla3HV50h2OUIzCDHn7Yk5v4XWNJkl26FJHoiH76Vw6ri0+cNueAW4S/aPRfrxuC3ollfiP3Csdjnb6MI1zYwPBRrBxIF8CLes7/bXrsav4f8ZuHOcq/9etv95G75U4r9g3NsOnyfaht/ljgC0dQ9rV3x7ZVR6Zp+XYbP15g8fT1L54HYDZAn8JUUCiaMazXMGrM24xmBCRtQpi0+cNueAQEfN9NzATx13QFsSAqTsep37VQW/86Q2/Z8F/O0wMl8gmn88T9X6dsbAL9vT5cqK8btkAueBQ5tDFffn5Mn5jHHH4uLtF+gS13fnGtL1eysvC/QbCF3XCGWLAecc/Uc+lzDzautsyAmZKnh3XIV7CNfD9hE6K1uwpi0+cNueAQP5QXzYrTEP3OaSI8dxKzafrUxH6npdRVPs1iXfzSHAuukEQyY7HuPWRvR/iAEc3EBrv+rx939/ovdNyuERSg7GBm7GxjvLzh9RrF3g36tN/zZcVvXcqq4pi+Y8h8o9M0UO5n4el7htKxA5acMZCdTkujb7RxJRQN9Iieww254BbhhtyuIx1NkQ+zt0rGfuUNBohIkbT1hLcF4b1nHv6yl5klGrr2CaHqadg/x3fUegB32lWOEdTF5wV0XwneKCZowyNtfA7oV4yg/1Z9nhuf6UnpBLgc3g1Edj7ZpgofdBLOvE+YGD8Lv1z/pEJGXDyK01/HYW5mlWD3i0+cNueAWgHMsjUUCgCWNLbrF1IBVENmC5ExU9GHcWg0QrfaSZUrVYnn2dewxM+6rfrnT3cYwQdDsi+6lb3Fj7l5vFu7NIqc/yX8Uu3vJ/c63V771yVtp69ieDeHoZutis+Jz5TDx08ZjoPwcLYau3DDbngFuGG3K2hNHibpgVh6HR6yldr1T1xRg5W3hym/1UqfG///99tOX5Z//4i60zaok1ZvuWThu/r9VwFBkU04jR2JfLiLknk+uiWjrbkmE5uRg70+J16rDoQh+ht54jZiw7fisX7N3jZ3/Y1kqrdINzwC3DDbngFtsYEV2c0jGzHsx4XN4W/2vP/+erSmf0wuzKt6vs7sov//OD4VTgQO1ULaoZNcXtPQsXoo8XlwePyEjEOlwqF4Zhu7O+wKZgpdpxCHqqga00CBr3IuRBAyQMbzV/lnxo5sb9133yC9PnDbngFuGG3K8u+KJSLhE2co6KAOmlX/dLpca7fjG717h+FCSqZdKAhX7hT4SIWdGLSMia85r71HKtfn+Hd5OVd3WvZ2Jz/+/DkFiIFdY8O2NqXJ6UG+epn0YHvw/DWfULBMIbgCU9PlsiKrydropi0+ZniuG5H6N31Hn5pU6tdE+emOXt3DuMiDlh3lEutYtcEAvhYloENzyUGjOrqxZ+ZqHKxKedpbmvCQBGlrnpADVQP5dWMY4c4uX+5yvhC/s+IphzODOol9lsQAewJZ1+bYBRY+qXQs2c/K7Ysppdropi0+cNudtT7cP0a9XkAMmPPGdQX1AxgGbsVfkchgCQyMbFVnqgy5rjbdt7Mx41wJ4+0OZDBsAbowvG7XW4RZqIC8wAmMuP/t3SVlhPuTcbS/FeTEz11P3PCVLBmBaO+ass4CbPlcVRFZpsnh8xKwsofPVQpBimLT5w254BZ7xNR+lDkyoFl2MAzYfU8dv//XjayjvFBihvkwYSlWMAQC3Y3Xn/enNELul1x5DZXF+SKDaQE/SKbSD99OpQS6zyqg0gU6fr54So1D/MCHMgCd1s9+cNueAW4YG2mmT0DfNWxA+q+ZKkJy+M97n+aNb25UebHQ4LX8nNyp7fErz+agafkzIHrLBPY/R1a/F7xk2j+tbqNSpUgb8cYgjj9urEPhncNrL89+cNueAW4YGrLrXb9ezDqFRIZvsb+eXaW1BKqmGFFzxk3e4unHOb4PqOTvf+Uek+RA62A4yXferx7k42IoIi1SVHjGO5ap7WxrKcUn51N5M+zZjO8//pzmyDx4jTDCRceGaByZjJl3pvAC3DDbngFuGBrRl1B0m8riomQZK1b5L+7b0qDtNpVveyIXfRU+mmUeJnfIWiniC48ONlpgU928jLVbPxkiJSEA4ODfJzszNyj8qzrpwS6nag9DFpfimBQAEeh2ixiQMz80REHfNHjTyIElWfx3xWMYO1+KNqf21C/qUP7WvNrKO41miJuZ7xafOG3PALS831YDYPjI56CM7Nokcofi9b1wksJdHXoade6QoC+0DIYOu9OyzqFfYEwn7npaIk/tsHUBUMUhy9cViIzXWkDG+06kFkMyMDgtJjm83C/AGflPSkDGmVozns5OR7s90VVtSj/38blk5j1BEmYvxv5A6ja8BVUayPRnx6PxWEqlYDRsSk7XRTFp84bcsF9MkpIW0l9cyNNrc6ePo9YKI0FtiHPG/4AvUbNH+uKEkY57wasn3zdMCdg7ZgDdnfzb5dykxsNBu6naa7Vp6/3lyDDI46tQxp3A1rdS95oormwvDHKpt/lgk/jlUge0PumKPEv8WnzhtzwC3DDRcuW6yEJMkHV3f0fqvC8ww6Y68pa8PN9VBlkdH0jfvRHrTVp8E03u9pPopVr9dguXs+GXEFz7neL//m2kSf6KDcWnzhtzwC3DDRdDgAYPXqJB4JBKbShb78ejdxdtaKRCP8TOc6A6BRVADpIYtaXu1MbPM8y50BPgUf/ZWNCDgFuGG3PALcMNueDMWd5ZH017BCW3iOX9tWqYuoQjpgZ4FZzMrRkvcyb21Rd03OvgFuGG3PALcMNueAXBlBueAW4Ybc8Atww25IAAD+/XEAAAAAAAAAAdx8JkJUys4sCLEjbgJzX4ex4HrLgbyA/zKzDYPYm7mqHMCnJgx0S5XnTAdEpbnXIvSOygKd1XW8H4+UcHlWfoBeNEWyiwV1tbuItQ6+OUmzppbf24UKP0GT3YjCTLwrwGwrTc0plbxzCNDhhe0J8MF2SOzvU72hFghtkwYkGj8uJ4CQHVLg+l5e9jUo361lJaNMtYM5s6fMQ3FyKuVnJozE1BAFhxJJlKwBbWeXbTj6GcZhfcWPGbTYyvyUlG7cUzsVJyn699FJVWWUHV1mBrl841b0rF0cU6mQcQkjwetihLr1o5Xg/LKwi5RcmNyq+V0lvO5rlNpllewNcqtq+CGNj/xl5l/TaKc2rSdnOa0TEC9Zf2kDpi97mK3/mydpMZszGw/LGIfQwG/yfAsJUw0vNwinTAe/L7D9RbeDRwufsUp0BVIjmZxF4AVo7lMEoUM0TanWmE5Uo8WruDVHlgB+OAKg+bzMtL6zGPoGUMcZPM3FY9Ie/T7pP+09yPtPhnlBf8t1cIE5oJYk3u38Gf7SA3BINwJfYpLvfbJhEkJLjfA/R+zxQWTsv02cmn6KIdCdc+hQ/Y72nZ3lYa9BT4WIdaeGvxLhoAcRzGeV7vtSdNP/vMbYNCF7vOS+YlW7LlvoD+MWGmWjySDABtiTPfsjXde8rtQwN2BZBUZxcumkF8q/xr/IDfDIpc/bdh6ufLqkpHqvDR+fcWvHHuZdFtNaRf7ueNSSrfEgACZTrX47UVWQrze/XJ/pi19gfKJe4ujGxq+DgyIePs4SlBCK+jJhksR1bPGBuS2r2CDxee126Gsk8xDRPNgw2r80NRCCWMDISv3Gvtta7k1h9suve65zFPr1T7t5UQ+yZcJ5+dhs1H3HJ51u96YqrtqNj5C6GyEAMgMN7/r4AG132GL4vcaPJjIblgv6M1bT5slVKCgPDJ50ZwEb30nW2GHTJsFArfuvZ/nQ7OskyrowqkqHSLNFhEQetvbIasnR94gJQPCe4k36P46OAELdbqNXdppnfurQelmDzNBFQrjiwAsZPX3hIUDS05lFzqPEtIuJJSgjP2wpjQhq2OhmZ/k0tIT0fbUsMUsNtsl4C1rJal170ayCPT/2+xXyZwpINZxMUPjvRnKT9ykQmsEsQ3jpmEvQ2q/JkIKqWAyGHkYQfeIXvCL+VpwMWT/7c3/S5+M2YfassMri70c1Y4Aho8MdYgXE9C5hh3+M1X8TJWKhDVsUnvnp5fBTF3ScBLA1F/fNQNTrGaH9wjBn5AipcHL6EMCY01ylK9tH0ZLAHo/dF0i1Li+xt8OVA7+PERssNOlIlT5RowAYt5au3mbQQs/ni2WdeiCSOuJJ16EjLS4uUkOyRJKT2CdVr/TK5123/S5W4fg/0CwaOqL+fhoRJBlpsZHdHPeTw4RyliXu7y8P6BEGeZDqv/msUTeOzdAOD9X428h6mXIfeJLQ3xu4qBfoEv/MwPok0QRN7JFkavh0VGe9RcSjkGJnFrHVhN3UCcxWSDkveCPzAW4y93frpx3ggBAAXys4DosQVwghV+6tuIrdhGM+ptpL8729e16LWAjSv2lYGo6T9MdZVkUEPT375vglUCpb3vZTgbfNgSzhFN4e6kN1clQKuAdDFdPFSHWI1OaaqMJ8AXqDt7krD/DM66JlNWbqRVnksMyw/7uDUDHcS+5wHNd1a9iub5Ti8mMHWqY6mrE/qJn16GzVsWq6rPtjflUvXVCjljHnsQQk+xQ/bxavCcgX/8YPf+AU9RNOfXksXy5hqjZepANC6+YH9znkn/gNnZJ0I//6l7f+/8CoFFj5vPxT5DdqPNDrZPBCzJWnwIHOIGsluw7l8stnf73OJKpWFk+34PIbw14fcXf7zLf4SUf/dU0dvkTBMwbtDV5B61KWzpYI8B+YwjlTVscbg7eMyduVhHRjAnZ9bNbrDDDEPCFcU69g7Gf/QjXb4Q7PmQv+s/IQ3EPY2zc4E0ibSv246vpaWQE2xtYVOLs9lTe7LlnzUz9V4OiGpIctKu1Y/WSbMVAqn1+05CTaAAHbtFP3V9gPDwb98ollHxyktao9FHD8yPxlhx+zY7UH7I1PT1r27fsSEgRJLBQPkBH+v5OD0A80G6rkAzcpBAWbxAIREjeWp2OVfNz602jkvsNxS2J9c+y9ByGRpaU8Dpr4yXGhK3ZTzPZChCV3iEdvgVkjtHxQQm0ndigXXJ1xgTBCYdXUmvOcsJWCmsUETXBwanUq1sJk8EW7OQXHFihfq5XfL9OMB4Ljt8JSr9YJ4VSUC+WXnNqyTztkOuX0eiok32lLuKD9esA0yJwqCOG3umb9zOUPEi2nueODhpc3nTeztiuuGgVWoFWzEX2NJ//+ouAT+aJFW1WTkgYYeKI6TussbWnlM3cZHKJgTpY+XBjTuPqEhmr2Ck5YqpkMZupxSc8vlZFG/aCokA1fd6mGlmD/WL0yP2uLRZBVL8GCSujukMJlpYpPc6IZnnJSWx88noowHRG5QbMCYaSnNLPPHwoL0a64xSycEHKNEN0bEbYZ8oMC5RuGjEwTa0tu9HCA2h0hO3X0hXhTc2czQ7pKv5tNIN/5g/r2KTosUAeLpD4kgZi09VlD+1COgjx9DyI9rqsd72/clahen2pRZQZsTtoOvwZIoXsuf1DyV/puC9Zn4O0jLUELQiyCQ41rFVlCac8uuQvisjHsZkxi6tUZSI/MbtnWzI5W5KJKn72h7YmZ4Nri+79rOJUCx9QiWY6P5vWV+O6Wv8LfrI8a5lAoohZP23HKb4Yyr0OPHT/pGRg7FGJ2h0c2oA5kJRD8kFct6N8BmDAS+ZOo0wn6znZW3GDjo8OjXWIpWitfIKAnRTXtLiBdim6U0LU8XS6wNEo8GDV+xWy/8sZ7FVVz8BmNVCVksqiNzalyWnfJDV0vqjjgtXUPFZo6b2wBU88VtI02Njr3ITRlBL4NtmyOq7gHOKRLuGoH3Rt4jcoJaZdhdnYuPaEwlZgbtLBLcJL4XWdhNvMGguW6Tmj710JVqsl0oqOvnC3B/5E86pV8BMNectBb/xK61ma/qaVzsh6NvmDsTBq6U5rZ2xGcPVE/NrzQqD3Y8+4xsRXkDb7g4kQDVza4ObLJhcHbjMs04K93cNaC+FWQdDTX9da1tvOuhGZ1Scl8bdfnunk/LA8thevA98APavhuhJMYvu4Oc6wzmAnOHscuqlYAHFDa0QZCRdipNLGXJRkcSboVClmIu1I7Rk+TIWZ01pMpUQP5JaMTR7ZvNgKVpNWYFmIZq4d93/01S+MON6Ti5kXOdLL8PBcrrEvjexYLBHw72GqUuJuqJ8azOp+9Vmlr4wZLrG7aEKtupgArCEIQF0fk/XU32Ziwl3QqMuT6+5SBxtJ1yllWAilKRM5Oqr4QCTT8UOHWZ2sMf3qn+zK+tI1YBCuBcsWMtGRwapP8q8zKs93GkWi5WbwPQr3KU33KFau9ylfTcYkhA6SkPkazhZbEDEUFFOWDh2Eh6C1u3usz9P6McgoGFCQrANBBBErhuyM4tDwdsd9tCIz9NBcBVTJwbDaEi2Qh0bNoZE6fMje1ZFGiu5QyqjhgPGZineTmw2OiKjSd2qA+jof2xByQ0XtdHQhVBhkGnnmBaBunPZO3IJru1BYiZeEx3oPHQVaOPbICNPhIXR8DjgeP4iXSqgZo8pYeNoLq6xyFaPKYVYJnqwX+4Y2suFp/8GL3Bwk/55idw3CvqoYt6zdtcvrHMidVkldnZUzYBrHnbhKTEX2KXkYGIHcBbHaFLw3rl+Hccv1AM2GMyW+dsAuCjaOBinVeSb2EkRYu3yn+4+7Q7DNgsJp9+KzZDDuU+y+uXHR2/pBJ74bEb2Zw/WX7Kamqsa2tysdrqPz+RgQyGSDqPwTkFc13NlaqRwMInCYP7TG31DuVnhh8E3mm8m4kzf3nW91zRZHG3+k5DlOYWTedGPeYskAjxkRI6uL5j1ccNKgQYlFwvCBBn38OKa5L7CMSC72sXldU9WNxsvFoxOD+Yq/KCFb+tmHb/wvbU7DUEIT9C8SPOnRQ8l5ImrOkj6sw3NBrDrrejyXAfRJgg0bZuskoo4Mg5NH/bxtha5cXCg1Kws1jQyWtgVqkHsaxOrCGR96cm9rUV3RJzqwVmYlHkAKryX1CpFrnY4IwA8XOZAsW6KflUrPKe+8H88uH0DrXE2wNnoeURr4tdOiJqv6whjGJM3tCzadrXRgFje1QL+FpFNK+xC/llDoxQ4qlTIYvWET9yiaKGABLNoCextMjbcjzMOAN6WOzFPuyoqoyWl39XsRH/iCXX9CujwbGZ7cXxRl9xvWoJVutXKoKnBd7gJ6mpvkTzUBkoDEglcQs2w9kMUggLeAavDZj6ADV5fo+CvtA5d2laI1QOLEQPzYHNLLal9jrbIVMxyYXxmK7FaKFz0CLv5JxjCaMD7yyMV9YqLvU0I4durna9oLfo0m1xHTGS24dLmbDnj9EKd8rdYSRb55PtEvJp2MSaAMnJ0eL8HYxYxibEguEyw79kdvUKxEbFvgKfSJ8aA+8z4AAABbV4Hmuvvs3ZSCp30NoyXG954RaA9fss4H8zxHSfO2JrpuEjc+fPkC0tS2eMQRZzRlM5SFj7yiZyij6GSM/uZnSzHw85QYO0B3XjLIt9guW5NDh6z/hN6bITnKQWwg0H8uEvDxCDEiz3pusUyo2BgTnQg4J9PF96TPnXpofTA7wlhaX7REOdMsRfU+TPm9GFzlvOG3AYQdoj3c2crQRGBosEoWod7Wtw6E5nfXs4voedrpD9C5mHDsjRGZbhx6+FEshU3259tzEBiCWVzW5063/Vlvro783klM8dpD8vIzGbNZH6GKmprn6QKJK3WHgTpNhen1v6DX81oF2HAcgpGO8yHv4B29Vfc5iGgicrgV7QoXxHaAPvYFvJAaaX44WKxhitU9jaG6oIoi1uqRRrcoxjZ99BbDVj5jOTYCZXNpygVjXCS223nWlGB4d6sZQBzR7fjpDHSmvqI4bEJ6CgiqA/j4Mbm60DIVzqAAEMTGZG6TbCV1xof5WRsLde2+4nJvwkDSfHI6EbvJrY6FIaZ3F0dZnPoYb5wp2aHqozQNos7YkWVeyLBTr/gT0RJjq6hs6ngpfb1bg4P8XjKKlVx8tGSq7+4J21NFtVqSKh//nxPVaxDoMxl3KUs98ZYJGV7AVkzo6Prx2RbDp2t8RfkjQ4mKnZwA3YtGIMSqXg6YJkPYRlktCqyQGm0CbOc73a024zkLaqY0dkFdRnf3K07gL0Qtx13EbSQjYeSZQ3hQLpzt0liHe1x0rrudyt+lP0AqPI2Y/SWawZAS+PMbDOQgVKbfx7cfF3Z8FD9/J1R3vBfQZGgA6D6nzDlOA4V3fHttKginKkq8atkzdNf+vfXYUu1v6j6juYjgiGohEd+2vXqzXm/y+4SXFU3jqH1BJDY7feUgYdJyxm9kj5+8+DUmq+oG7pmvtgGIVfj1Jlb4yLbHBxM7KkAIkYgvFGtbY5G6n2AxR3nLOpooACgwZTtXkUR5h1T3EjZ3FXeE4Mv76F75ixRNdu+LTEbjmY8dZL0mePa2RHponJXS3cYNPDiciQS2iOSmJCdK8VIhji6XTRfMglNs7ArTK00s0OkpxCBa0x83t6cvfzyupvUiy4UNKwHRG/XWylDBLzP1/bxH+l3PKqJJjxfujh/08RRvttpJk1biLIhjD99plW8tAQtVhS/+sR7akNEMgGm/I4YnkNYLnYIsiVRJLE53HoLadXz0pK/lTSiscsg3eGxSvIvr6RvPUU0vBJoPvn6Phdd+lc0RLkpIM94ZBEHF4oRdqOXX2+gX2ZSp7F2dh/a3Mr8lvH2bDroedVr+lFagwE59bqlO3vuqyXEJrP8VSdcx5scrSXSjV3R0LUfxyyeNq7ELIBNO9ypU61QpaooMUtZtn3dJTT+SRy0ZvmzQVvbHrwcvxNDISAKY447UJUt6DDo/5NfhUlu55czmla2rNOYvJo9G0ObYy6iVbT5mVyr8Ff770YahS3Pw19zjIAe/X29AK5NkQCZmOed1k8SbLh/jSL05vp7End4/LwAA4CcmBGB8YCVi9pZl1GakCR+1dbO7penMDbhYvtUVfd51JD7rx0vRsSKzROzvxrpYnwQpEUuQYUiDN39+bGUp/izQE6kJe+QtCkdeZNTLXl2eJotlbSsq0n48vSaBuB3vz6F2kwVKdWVozL7yrwyipLu5zQURPG6RDOThlVv22tRaIstSWoKoNtzTcAzcMMeuq8vS6W/wertl22TfahvzlPKJI5jZUV2mh4TrhxJJvPmt07FpC3KGqZZqXSJIdWFSmRU7ab6qs8ML5dI8r6mCXvc8+Vk1U5NZosoxyjv497yDXGAkuA5A6CXVSpvKv2PlchqAzbTc9sYxlTZMEQrb0Bm+Joyo/QkBagzMQHEpp7WxxJAVTlu9GHDYxyszLe52faFnc2h0KB2NJ7zfrztJ2YwZRYehWB+h4PPN+/Qzv8i5fxrbiPnd8Fgw01MMT21bf5bqdPENUX85Hhb++7hrcaakEWj1xgXR0bwuTrZo8PV6IscPUODXdgYsBPCMVRiG0ReFmNRL3mvRu10607GWHzcxSe8a6OMDg2hW8PP/Lqgvb4QQdE0/oTi4nUQrvELRwOi0UMIg4Fr+COwAVPv4L5S6rrLL/BQ6Zc93Mv4wjOaGg17EFtjwuqGUgeFZnbIpOUJ5lbEZW/Ipm1y8x06o0tPopJtcHbUhCHE93c38BBZwKGJ2bRK7Kp6kEeqyjjfhkc8smu92bfUl3rFsb4cnw5BOnj4e62kaBkIZrWdEwMFw64aXR2V8LeybEKUzJpf5F2ysB45Q49rXylKybX1FkhNHBzTWiL40QAD6uNyiagu71B0lhHELeuEzUrTxmjLbAAd+XcIi6bssHOTw0HiBIgLSQTS9izqaXNCRGAdJCWT7qo1hGHq0Mz7aiR875TKDA9s/7iCYBsHvNcIML18AYKFKoviv/lTsN9d5fiORUjOGJ7NyWjAV7NIjw6jxRZobG6Wf4/f8ChhvN3WTWvPgIwlcVS3QAWy/F7opIAEv61YPQFXETuD7GBymdf6qW5MYETBgb1ernWzAopbNhfwccT/ut44QxhTnDRayWySjPZtPJlwOvwKAZmValIr+8up1YSghxBUW4TzBWGGKL2HwYfNzOC/z6OWKVwP78afJxKHo+WB34GKjQuMiRR4ADI+E/H8IbqS5ZeaZ+PJcVZM3vqJzy4OeNDfbzIo9gpMf5QM5pTIxtDBu1fh8n81FsduPwatl+wbisdhDl2RlOHv9EMZGKJyDvtLyHtAacXE7Diwbm1LAPBVMfffxqn31z8WBoKt7ai/eCaQsOBGmagvek6QvQh4Lxj+KOgi7eSIoNCjRmr2s0nxP8VLwulxuzK1fqWsVhw5whUrRP0JnZWgyTmgBtKp//szqPXKSz+8jAplKSFLibtn4S9+c+wIpLVN62SQCfP2pwhqAEXcu09gEae6rts6c+mAMZK+gwHNH40wDYmoyXq83JiXqeO6DZh9A04FR4DSJmxr4yemJHm5ON/hm5WYEoK3Gg5nktUDCd0nqnUoJ41WTS7MjJrHS3TBSdqyiYNPsekoEYkRvmYm0ESRGUide/KdGnSDR6f4IgZ0Yqvt5FF1k6LRbL/SWcRa5Xn1o9RRjIs8EQr5usWEZGDhDSSa2oHHpXxEUGDSjgG0hgy3OpXO1knnj2uHfxIXzS/2wgI/jiJrias8c6ylZj/Plo650dEUj/qlkRnBrKj5y8b8xHGwTyN8W1TsmLb7MYMKk/SOXKYa5CMimpJmcg5r9zDk+4BJpUthhsg5XIwVqzx+9H0kdbjMj8snelnxYyBvhBChVEh7agmni/ZTVNId60eD5R8WNzUhbmt5r4ag/nzuDpIbKoBFp2KKrtaWvPZab6oxl4yp1BS5F7afpvqAqAACL5E6q+6J8Hty1A0J+D0TptxuBW9eV9X/+IYdUDxe2So1+64mSV4hfUwBkByYfcUTidKaCHJaExhl9XRZAB2S2srjt7ezqF1zUc1ub7PEhe3gXR3A+knQ3we0lzBFWfbrRUULzu3h+GTghMSjkUh8RzDTgh/R0DUB3appj6PNlGnoROBlq3mMZWHZ4KPn28wzyivxjuhRNDYACn9QCtHWO0y2Qrxy008T5fypWCMPMXAhKmU6A3yoz1GrvS8h6OG7QoIpWoMVCIQA74J/YgwgxK14QXY8OmOXwkDChwmTW+NKtGDQ5y1cUQy7N6XGEQ0pQvArynXnTHfez4VjpnsiB2x2oIx9+Bds4UDUvEeN9wi0S4zaZwTxxNjV2hRhNCwTXcbj9fdqiP7c8Rdp0dhINAp5FiyMCgnoUW0Ci3MxzEJfYfh9vxnq48mJoMuOz87E4pU+ieEL/7JPwxH54nPVLgQUoin9IOkkol2bTWfWbB21SXnWtKeyDNmVtXd/4x3B76SK11+1YqaEUENdtl2FnCeSz16ekwD23UCpD7Ff/1IxtMq3eQ5iKv5k80ksGZKptd8E3+mcUBBEgIVTv/PxUOy0LF0W+ZDdlIuHSqbGIi2YIsGFzx/1FhnrEMmVCEbttS9PnFXWy2CagnBmmFgRBcStQHNLWdzrmQxGSIeQu+d2+Eif4nnEril/aGQIcdostP4Vm+9/lSoBml/0EiDS+HnEH8Jdp1nZAYbYjWZqiHrpqmWJYzahUas5Bn68LEcLqEIb4KtAABKJmbAA7d2ajYCI0KrqwIO0i2n/9hGjurt06aaTcz+ldAt3htgPf1KeZKBPMriGwLtNfX+JHezKeSauPXp367mI/QRoZuzZvvQbi2EacPcTQ/nLCnoxnbnMoztdcoTqV31k0619WgTqGTGXon3jNQJI6qjmu59urHk74Hkyoc47nOLg34MtZenoyh03p6cSbGWX+b+cBtVMFWwc/2Wtoy33FTvSragBISBQS1cbGPLKHdElX+KIGKWoQ1VaU6qwsmXNES+2gMTKqEQLbGDzBIiZl09cHvZA05vi/oTE+RI8tn8zZ+F+NQuJo8M5ZYIDw0MI/xvLwirB+eC3UTM6TzEm18YtVS/u3bIo4CWzeGCsRDKkPQEGZG3ONguwTlKnmiZ5YyupzDgNI+2VIu/UBdZaw4tM34gFDMC0xy4tZF6mAkoBJgFNOtqI+DKVUJAXTX96d5hjpyGYNK1WdyEkqXXGbchC5rzaVTXpWxP0V4TF4QErti8B1j+9Q5UtPk462qe0eIlsL6u9n0Bx2SRkgz75NHJI2lMXJtxwRLkGQNYpbUPbqYrM1YmCfvfoI088F3qFpAjk4tSbcuzK93h//24oH9/Rlj14M9KpvhBbTyBCOtaZN/kwmHOqdXC3SvSiP6rvoW6vjZFcko06+h79h1RxMmQh/Qikc1bo10djJq07GM68lkqa//zviCpyCDrdKcGlqEugV6tpbrp+i6VaEG0eBizBOzuS8n/QP1bAGqVZlmfgAcs5p0T4opUKwwWxT4XeWNX3tvJWFzrPCajTVW0bUg0HofCkKn5HHYyiYBTOeV3aTZKSoIee7KnHiNVQAKV0PDeKRrJzMl6prriij5xt4y2lxjiJ5Fw/lTNvLxzb10xmAJ5tUhInm4+Hglg2BSHLKrIFRadpmsKKq9Jb6FklrOliUkM973NaK7H4B2AAwlPDAeEySDUVtwHoZZ+D1wMPZYMN47PHZxeyOkBvO9Ro9g9z2jC8olidSMWfq5QLFld/K5h3cr4IkvzCky/ryoB7MmuezLiVRcU3TDLyqQ3o2kph+v7fICwLHRbBCxXJUw+ACe1u421PSGMFmMIhuaFkywzO37gtgIYGMGxAu+BRi2bn0LF9NisAWor4p3ks60X80Q2sh8vBx3yNeUnCfj2hEyOs9QdHp+vxoc4RchcbWtGILJPa7Q8mJjgU9DNpERFbYCA+g5H46FOiqEGxUc/ZG9wB9soM485jzhdvshZTl6hD+PQtsXFH0hiL/FJTaQpetEPRhBKEyIMt5eZNoLmgcBufC8gwRK5ktIfxPrYq9ffetPWcn2cI9QrM30BeeWG7m/VhMTFoX2J11di4B5a5OtTuGNmOH2wyYwh9OzoMqrDSPQFCerpc9AFzwYDKKVMtAkEkS7IzB8ZjTtpR4/acq/LGe+ISHxlgIL8pyDWkl/rgHlRTGMC2dwbxiOlk+C9/K6pzMLsNtnMkDNg7lyrzJHEJYXGyHTsvLQaf+2NZk0o97+3jihnlq3jQ9VOoALefc0ztMfnT6D514juxoclaKjVB8bMYyvJChp+md6OBdolKOBUyPc0POr7lCKZo/KvzpZ9MZFiKx4DZcI3dm2rfQ0awOa/biY+/wgtpCPFQHKin25UTAmrX4kpol1P8OKQuhZ2PrDvnxrGxjdzwvvtH1CI8QWm6poFrm6h+Y6RqZq2qNKHr55qihk48A4pDoWGjxEHQEyi7HbwryZqHaBToJn9inekiUKJrUhJpm6Y8nyr+QQAeJKKddltqhP6J+Xq3U2ivrgnzD6OEOyqwlNpaLTpd5amgE571+oFXWKvhY2RL71IdJ8MYOTlcdD/VvWOlD2yVDGD8xDO7LNg7SxxR/B04SPLyOF10aKJ3jm0SWkDC8JB/W/F2oT2703td1YIbQqvKMs5NkAAgGrjzX9gX8K5tl14sDCtxO44pXmTXr9GFnQYMMOPkP3WJpe2wv8yQKvFu1gXgDYMJzcydGs2sAo3iLK82mfw6WtqW6MM07PH+uROwVmUSPX/aDTiqEYpZY18kgiGHE6Dr55G896rhhVQOKxaySluaqKqPGiVswVHpLBr9M+ifoz89nrtOEIjxIn2MLSQpq8I2Yz//OwOC2MAGpjpyfrHztwH/6ekULvwZF7ytSMa+KpxNbFT9GyQ2aMwdRTVfc3Fb4v1+TwahltgnCOk+8C+T8lVLNZKj16oXZsxdHYAGDAHLnzBLgL2Fdu4gVZiooIRNj3bM8qCagCMfN17txYmrMklpv8AuKcf9gW9qXFqCVIDuu7/rABw6ojB407e8Q52j44D9UoE2oAT/hdyNGNLOnzoDtMaEjvrxaGZTduLcrsnJv8De4mZf25BdsAqqdY+cyMjKTndgKWyJ4MgvNenn+kiJhLTdSHBlsh2qTm3ybiULwoPczkvMUwfQjZgQA5vZATXQ8IXIuZeBWNWh6fEXLkjyTMeHTnhYNPRfhMpwXyM4BTrf3Erq5LhKg5j2wDOeYywJR7QnzMZm/IzsVM64o53+9nXCVSaXR5PXuBpdml/hNxq8Ja6J2b9T4gqrLk9MsMK/3buqpKn2sfvclk59BrRA+Q4L7Ry5EzBMVJ00G+QLZSvbiO/h5xm9wtaAap/LlI3aNttDKiux8OEToQN9JPGYVKMDtdStMGyjdwbvzqX/2tDw1l8280C5H2HsNXCynjP/cJJTmUooagviFSfMuq+4C8WHbOezhplrDrirZNVbJzuMUf4w65xb86uPvKxFwFljG6MT59PgSn076TCt50e5vnM/SwRuxTgdD8YdrQa+PGf/tNG2MsxQ3GzmQi3ZHQZOMFkzp8dCplh+tZBoUKjZ8AUlwZVTmZbz43zvvMLgKTkIlqNHgUUEgEJBW1qMnUG22mLkF/8+8/dnoZ4Ztnd36JVchrnvXxbDq+ID/0r7gu+DxQguPr6ey05vNIKjQBoU3d69tjx3Nc6FOfGxQdq+NCIpbEavwjVt4XM5oJ9fvSYj2Ll5GEDh6QyuCccdnbQjugGy98ROyOUV9UIT7+d5OuJncV3hVajkbCslMjl/V8klepyt9gcVP1dFmJWA3IjsGv7R8XEGEUh3wOfSDw980NvY5rz8eZ2NfACZUGemnADAMY9gK5I733OZQ0zBCSMfHn9cdn9QV85xPrtWQBSwGTpXgtGnEzksgFN77wFeSOrFO/5lwITWD2XRKwEQv+WtPeMHXecNlU8ULhHsenS2VrR8kqqepxHsEHKTBs0R6kNIDKzstlxwqQZu9D+4RjZGIvA8OuSp1Z8pdzNf6KZJ3Ypr0r8XVOOIXpU2m7XSwjag/driM0C0GmbvKpGwAPoA3uxMlFC5NYafJQ4lIXco4IvH95tlmxdnJmFXYod+GX7oB8gv8TTkjYUBSfiUmj4OkmMSeanRKhMQRnb2HZpPDJB7SGJwpbE/MQ96CNawm+Pj0vqWlFTinj2zUWCJqGg9ntf3JGUmCkTXJqQUM3vPxCl+noZNPtN0jrwyMjLjExTTl9t53mqRMZ4TtKr11/+ybzz2cD5gypiU0HUjUgwPlSl4ey6sxDRhkpQrIuyZDXosjV2hLdefrVimoiOK1T93cfrqsrc5ATaOxez10zgRLDX8TzRE2z0Tr8Gzi3CNgQANfiwD+WWJLlk/xzDiqcuPeIPqe3pxt95UIsl9O0Y+q3/gSAA5vap8PvlQUKW4B177F3FDMOvQbRDaeHGhtyaa24hWPSq5O0ZyFWTgHJokrVsYtO5tCltjuCaTLXtWpewgGoeLLnvHr9IbRJkxtiurNclzfGsMCOHgsZoWuWvdnq/ra/kXRZ6NxPW4K7p2ujJFi5UEQtXfSpNkaPoladmkZ0QZqBvvSPxb6eAsnUOapv1dQUCkvbntWbah+ZeD/lsa3n6D1jwQTGB5mkL0wY9/ZpJ7XcAg+6o1MmBbJ8Z9xI/EdV9U2Qwf0q8H1mVsyqZ7MlCIgBkTlG3zf0xWMspaMDQgvcHpFHmdP1sSMywXR3sA8tBph8p/MUiHgVsWA6k/M/FT4bhPBgv8SZfp9k8C8AsB1s/jh+M5IhVZkenhbaAZ8Wclrv9FvB11gJIAG/4fkgk3GE1JFeyoVCPOeEVt0XqN9sPIftEgA/zwMPZ65M0fyu50ZxEksi6VpgrJnxIXD1YZ3w8sPJ489djN5VLmM1DfXlMud8IfRFV6RoGVALexQHg+Poun1i5gKdaypNT83PecMoM3CuNpVyGbe5Ld6ZLGhwSe+3jgJxBx8ZzUI2q9sQ6abz2x66YA4iCv6GkqcDqUZQqhGP7iK+lGcY+xNP2RYzuyZynfbstghUYAWjmjwjgkOyjdEWPJflFaBopV97zT+fbn1bfHYvIb6W6PDCPLpxDz+pXhVAc62iyoiO+GoGRE0YX2LrMjvcM9MFtUT3PRPCaxHukpT1/92qSV87mBgL8il/pNqLEqSsw7yXyr7vDARssV0VY/IJ8PwRHwSdMMq2p9SH6r1ZGMAkIFZdv4vClTSColQM09d9lb/nTmfwtjerqRtnGSjTQbYdhHesF8iUnI0jlMHnBTPrlC0wNd0lMiWl5SonGiSo98N7iGUpK1Ntt8VYVujq8ddSdjg5eCYQrBYBMydbM2XNfnJUzh7nrPYGxsAgSsVLYQZIAhlnmCIKA1I5Nayqxmw9Se1RvoutUFluUjAuxNAsVQOpDn1cTR8NckDzy7Z5KO5HYhO6rLCw1g6KCZMU0qcGmy9kHPWDczu85ixV7u2OQdIiRHl+zg7L4K9HEyM+nmCZYy8euuLpkHGRuvXdDrihYsUzKvcAUAeLObzm7pm77IsE1QsuE7+hYfsuctVJe7rE+OW+EDJ//xf5mqOBkpzoxLMfk1a+De5FTlNpIGo6QrlngiJKcX/Gvu7PRyWRtuQ0F/YfAuMrJbYG3JN4tfoIPcT7Ro+aC3iSXyKqNHao1HQfdfPt0hH4aMlOB+u2cau9/Yoa+gcRW4AYLoqnp6qoeukm2L9u+ayysYdo8T+4T2BiGPTHD7aRDFBw9rLTJn9w6ZJKadBSVfaucsqSKTyxS1qUQDy1Wcf1c8BC1lykHYMIlXYKe3/qtoyHNtjNe7+zgvcHDXUZGr3dxys8NbobyO8NTQu67djyy73e6UHZn4ZIs768AijLMYT+v4VM28i/8n6Um3LKAI10SZU3TUoX2u7f3K3sIyKspnWojoEwyp91renit6Izciyye+qm9qKy07hRr8z75Au4ANoZCVE01VvRNVIPtVTkam/GtZwdmEqAxfDvT8OHIcevkZ1MlC1A8/u/T37ixW6oRheqkPPQV2YCs0J6V/hmhZ+CwrNba6bAeIHRZxBMTeFFsj33ExwlOCp1nOm62xZrqd+bJonjr3YMAt/oIuDkDG35VPixgtm6Nqg3zo0PXIR3kO8EYapcBG/vVpMa+xqAT+lEtaytRKJs5liP6cpIWKNlOeiXAmkQ76besfZBKfbB88yHTV5tTA0XakEusJssfhUO4dh//Fvww2pKfx9Jvd4IXwv25BsLDCdvnxPnpkpAReqLMW+CXoF9D5eE65f//kEzWDTqj9f6arXuLoUBhwNLD5VEXoqpMjSU8nuPRKlzk6OfF67RWeQ5/FarnE8M4TVhgBoWVwfsviskgYvY9vbNmnwII0hMRippNQCfxg1Yd4iOkMZvwh1/gjLavb+PXdWL37tY4TIyCRxrbXTYKh+RLGifks00WIOiUA7Q2kBNYfeo7UmSdjAZNNzH8iaVIvKe25lKMWIePRdRsZ24QRIDR+wWpuRa/5y5sgW9LlcijDmJLOL7cz7QsJ48wcCRfrIVm6ZvoQJHr9wOEXRf+nlUzflcm6jZ2f8tQ8v3RHZyMGUBKia/Ugcldjr5tguGyM/e9IGG+6LhwmnP0c05AUauTznuOdT7SL3HHU00fgImS/+GjCvGQxeoeKk2CYdgMOi1x9jOgOtJuqmGHpx2BnCRxBa1RMqGOyQYJd8G0R8VX2lOanwQamxNiEyNpUcMJ80qPaQEtelKpKQBMARKJNKqRsVPgxNUf28h0SfpXw5gb9W3wjE9FsRaGjx5VARna35+ozBx07fzhMCaNjFpXZOrApVp+PmPmSHCZxrxkodaNGJ79wBjQGQLE8PajxS7eBL+7aaKz4TAZSsJTuApNBLVzRKXZy48qi7f8ssrzDSbBKNv31mmOdAnM6lHvDKtDY4EzyI9s8Tiki7EX8kleA4mdP/lgtlibI25SqtryvKbIX0q7I+8h+cbrVuYseDdW/LrFQnxYh3taQVy4lpTzJCwPW1L/5IVq2HvfOC/z+mAX3RPQh+8Lu36jeSyPMm9jMCV7v50g3zFfFv18Ja1rjAk2IyKoAX6N3KMXPo9IQ+Gi5LD16Z4zE1n4JueXTB27lr/hEMKkigXz2GTU3TG3dllfbZRwR1/DBZfIvggI5jbbYUuGjiho7DAB2dPqyVEzFrgLoomXA9g2goDBUtr4VhUAsqXSPPfieaB1yd+vDgMZZDB/qKUpXE2n14fP+wAd9PIL0eXOjoaJxzUMkSEJKpDVjO62UIO14LzvovVZLbgYJ0ahDxipZKZuqmGIwGejBmL3S2eZP8uYrCisNFu//c46lmEuXqMFo4jNAPJfhQjDBJXLq/jlwTbUry2A9Z/0vHGe08xXeaF09THsVfbbOWyFODFeifkaibZZcPDTeSqWnplzIpoVFMjfxGVKYoV02kniznaI09GQ2wBHISyaTNvE8F/tQkJMb8RqwBtoVuoXlkP4LfBGDqXP/Gv4FWnq9zcQYMq6W5lFRMobRNnQfv+hW1OTu+AGJGOH2UoAh4zVVhheUmITTAV24hOAexYsEEFHJCsmNMKL5Qz6NLkw/EMCsMC7P24pc5m4Gw6/dudUCbz8P0rfJqOjLk0A0iIMwa+GpKDDRAmbEDFzYXzRzC2RODldOpWZYx2sA2fcud3PxuN2xU0OlxXdfrkvkdQyE9BFbI4qMI322iHthrUG2R1LVNxepW6Lc/UQi/BazHt8iyhKuJRaKedsEpVPckLODNBlhU3bMMzgpwsMlR3rgLQ6L75Z+uoOcjj0Owq/14mF4NmLEE/FHOdeWFnak9VaWMhXrAMc7Iohh+tAyfasyWN+gBeKQEh66aBPcCTYRLKSRrXgcr3AVEaQ0wr3hoZBP8xZvfYwq1qjtc9hOuxBv8Zy/AAG8ph8GUe4l8+L8/yLc9CPNfn8pjZFLUk527rayq8gXJrW+gX+iZklo8Yr1V7tbAO5WsATX1pkkZ9o4bpXs9Dbh97cDnd7BERXFxhVj1osswc+mjnq0AHgOqtuIq4Zz7HpRTGUzMDHJQcALt2asd5MNMgNnsl8At6KULSJ/Btz0tt6+z7AYJBsE2+umt95jxa99Uw+mtHkCO6PS0H0oRCX02P/37/BHPP9+Mw7XDCSCzk33CpzQitSw/874sAJdyOkRg/9CadXeRj/z7WoUSMJhO5IMO6rFiL3alYxI+f2ZcQAihVzLmQ3C0IFBAtJxYCBUkp6XkO7LMDYqlAooyyXU4GcXu/djTg/ChhEC211RqeuY2DgK4I57PhMKLQPZgtFWsWqupdbOUmRBmdB7UkVaI3sru/TTjf0nZncn5Be9J/+o8824fTpEQxz9AwW3mnrifV8oPIf0tnvEwfwwJcof8cZ+ObE7MkWDLdJBRCa/KFbF59Ty4m5p2VitOUkeI09EkZpyX7yTCI4qHpbTuBGpAPdPj9xoYqoFvjZ/bKrf2qoFuIshkQUgGEvoUVm3KC4XsKhVGQYo71dnvWJoQM8cRsw3IP+5RT6VO0OLmc+gL0Tm6JyOYqfOvkmGZsB5DnXdgCl7pDXmvEv1/up0nVyPddSK491kSkmKqM2rzxjjNW75JSO8/SvgetkT/zGrvJ+AuibHvVgw6dk5ccQpFEIA/8n+quC7dzuT47J3kSYX4tBgiCMw+IeEndaPmCFMrdQ/YHTYEEBC+7k1sudn8D/drR1lgSCaCqxxTFKcqEkJiuYqLARzJ3jVfvsDW/2TsNyC6V+u6cyJTCn2nL99XrNFINvpGVE/fwr2iFROCxleagMa16K7kVA3/jTbatHDTkvZuM7sN6IFQcEjxhYeMt+iQqEIbY5AVC7LR7neZQJq5rM/jdQ4ZAbdROib6fDvnhY58cKxNQBFwzz1W6aEmoDxyrS4hxKR5J9EiVCJ4E9vMiTQ0KAIDc33E035JHHolSrGA0DUrxrCdd6BVP9Vh/kEhVn+718V8HIO6SAIS5FJyG2YqAQp2AB1mEtMEky6aJN+8VYCCmkbSb0kthVHW8838eZbv43toUQckdBdQZqUixR6Xq915Hr4gV1LqF6oOT7dUuBV/C1pYrvh6nnM71CTZav69MTlbn784l0jShOCa5OnrGNtAiTJzPviu38Wj4mCCCC/dsL05s2sgdj4Irs3WGF9bLTQwboRTtspOUFTbQyRy8wUltf6QSnUpgwjiKtZ9zjYElMQbYFKfkFiobH+OHrNSo2TqabXmSB4tCkPeVWx6iGpHOt1ytEy/9C807nfOpiDlmUpnDHQ0aP2/JJ6zfxb8SuOACKO1Jq32vFOIdpG54SiU4HZBAfil1pzEkV2YNyGKOhIQLbgyG1+WmZcQ2YeDLhn+L0sIjenyqZ/f42HmUwZ0tEgjtaNsAVI/Z+UgtNB9gu5ALIaOiyCdfpCbBQA9HGM8WLPoK3ZfXMLRXqqzT7cT5oLs9AV2pkLMkmTI2wi66mxFGMD0wW9twoaet7zJRiMbuPQrQvvdDg0w4lAQuj/8x3yJqmV3QwS+MG9f3pMHBzpffQogIBLBb0sVMv0H/1jXAvOd9WVSSNxNzjZ5peKUac/2+s9ETma3vfHveGtV8nKjb3q2T0e7Co8bEewBvTUIGwvt4gJ2EYdH68tp0t5yazCodePZNC4VY8qhJ8Qp4q61cxRz641nTnGl3I25nB06Tnd6glJ01ccyLbl/grK/A0RsvVMqaFhSuPmjzhjk5D8VJ0XTh376ioJebYFZbXJygwrferstY5jPRqV2zsXY8IHfJW/IfwiPLkiFxL0Fuck18iQkxxLwmDlDOubkHWC+zEIQJBL1CNOebyyzHoOlL9Kktob2k703yA4kRnz9rE3/id4UKyUrSPiRMO815TQtDBTls0fXS7Q8/7FZGnCYE3PGLZ103P76x7mNY6cE16i+8qd9IUtM1iD2ubsdixygECyk+dHpY0TaJOtVBQp4vrD2VMWPdlDRwvFAr0rSL/t2P/auKvukizuIpt6yuhtSSlepb66sQZ7J3Q0EJ8PKz0R2ssS2uoe6T48ilKAN7L0n4K/6cEwdcepGh1SEjmIoQyGQhWHM5hpnLCCZGPbrC3sQDHK1vGbB2jrUr5KwE4zYGLZhpCwQmiZqTG4ED99ul75Tv8wRZic/BZ/4OdDkXiWa9gTe1i7hMpFEw/oS24pshLd+t3paJuDnhbcWjD36PPMszDM+NLCC9PRvCrB8fqtXImsEbVaalFNjmHHXYUcU5DoKRO2ZHKoBXnRbPlySFOtKzXfnt1++6OD6iP7l1kDZ5T2mwIvM7Jg/jVd9IypkyeZ5fiNELr+O30ZWS7mxu843GWTJL4GPNKNrvmRK3dKWFGOMSqedvKhpbEXqhHF55qhTYQA4M6Nj0ZkgJFWYspZuulxrJBen5N86hAVivh1XapXCtxiRP/6N6zlcrFdB6JFjhq37d1YE8WsBwt2Rn4JMlzlc9+/80OOGknlsj1LoTULCk9pBUIVondwP4djNHqWlFSAVlEdm7yuyWKTgAb8XdU0qebiVvniR+ZthMA3VcedEOgQoWRM0r9EFs4GshwOIzxtMkXBb3Pnx3ZYD0+NMWTjsW6gipHkB0wHFcpLMu/Ibh9IgNx8uDVmqvz4tdLvWmMyNbB8MJxZ330QhTKb+DrXk5E0GQqjFwwfpwMdh0CUyQCLTJH9ihXBwaB39+SpyfWbfPX5DcFFX6crh57HlWlxLZYV+4aD0b8xmhqZfwjpWhkpYD+X6QKt1OqmtiGE1IZXZWceACkWlFi8YQ3zAisuJIqxJuDCW4Qbg3bVh0GawK7xjhs5kDtlaNT0rJoEX4rT5HunAexH/QNLFzlJWzaL7SaIEN5bNUHjVjRL5PTo1urjn4fHseUnim7OXRcJIz+p+p61tQOxiuraLB+sYX/cU7HAmPCWZFkgQXuqrhZk8p/oVYGGAmLdsnBmGS+SiFzpGb2mDWf5Ma3fTt7hInLKcx0R1/Ui+jdGJu/q1lrO5v3ZUFptQREIa8Gmj2s62GCDCPnjlXBFxXBbhosekfr2mLxpPcz7XLZuSktIXQ3eCV6vaT0He5e2DN7utbbaVXoNOomB8PkJmUhoXG87hN3hjmIiyC+yogYkwVrR8j1onTY8zLJjJJ5GijFzUiLZ/y/keP0j1JkR+9JNVhFAW4yVod3ppwgzGXJmSq2DY8++dq6XZUtT82GROIHembiw2ejhSqnPJ8mACPRhqL97yPYtsL/+SnfqOmnxV09fdPx642yozuEZkQgKm4EjZecfgLCtSdSVr3f8+2bI22ybCsgTn7vln/tr38s0S+gEpaBInp4TRSv2QYfOHWlWVQsRVOPygi+stPfjFKGdeTFfwrcRpgPW6j6X6gn1bvdyRpDyKmeGz/dTP3ieZJc2V5d52iUcIH7IdMOuRl1H8lfjo7lF70kTxlgNzNvIrt/DzvkN8VSBljhdNXtwi/zROJSCOQpImUoSBSDPX4sSz0Ws1RjEYPiyaAf93ZBcPRg0XiTWT7CEBD+VnAxs8Z7vQjE4xzddUkh1rojTrlk4JMpmpv5EiT+8gOYWiZBymgGjUaYlTC3zQ02cLpp7HLAstgFLW+SMn2DLh3058bvUPsVtx7r1QbMee8NbUe5e64NyOeGxGALuQd1sO/G0ONLXkk2FT3kz1FMuYgUn/IiGV/4GmSxM3a+JeBjJIbFaL/5thuV7DuA0u7ezMR84l24RZTYTS5wi/8w2LTdAxs4zsEM51j0iJBvxvp4wh4ZhfU2/UDOX6cUBeGew+bRYCUjs45ZRgnH41JgoXwPc+CijRbcDC1WtQCby9ot/pXt74w+hDlvqrs8qF22Aea25yoAMT4Qt43ZgslMrQv/LTFH3PN4SUVzJ7WO5nk6LG4CiqF484ULN019WrAzDlsbbVOnLq3xPPF6p9YxlenjkSO3vmnTUO+wGpRy2Kosp83MPBPMwuymUjPfb737V2h4DDhxhoU599At40kozHJOpyGreIHjvaQsdPvjtY1HTCrtXduIoe1qfXyEbeoNGBo2A3ob964FgFBdykIpxoAyv7RMdtBBb/UyjRkhNflfuRfuonsYJSEBVnRJOXDe3jnlOD7pPEpdxMv1tVRoxyHmruauPIAurLJsyln2u63No1HC76XGGLl2oY3nC1GG4XLGe6rAVZ6nyAnFW9j67FkZglVfJat7nbEx70DT/sc60fes87o7kKeHxT8sWXz2kpWNs/rh9pVaPkVicnUBAASZstfCmGHRgeEa19EasfcUGod6hpa58E5TEO772iYQ8BbUMpYny2v7F0a0RsvWqmEHOr4a6oY9Fei7wJLpB9XcjFwbLYJN3nhd33lCIUdV10yb8ROnv97GWw9BXjn6WkiOC6Wy4DWcbAPTshE60BAW5wJPJ3V+wwO9G4qmLJMks5dlHkXD44V0g2/EfzxAqLhJF9krwhQ22uUN68o84edIFL74C0yqfvr69XJuscCEwg3z8+3RLviqezJfN1k5qBfmRzBO2tbhL/THKJvmsj57Wv5UlEApk5Gh+i0XjlhFussFJ1eTsUkj78APY4tuvSFYZQO4zPDWAlDFfhNIpD/M6fXjNu1J2HaD6UhEH8STgApovkAvcp093mTOzrjiBnUA8BuzerKoorig3jFOQ1NIB4gXMmbKFYbFgi5hUAHFbLr/38kOa4w6FocNXB4LuS+RCfYIZz0Ek/HtU9M1b45sl0PeOOn0WG0h8lxxetWrp8CShp40eAPuHgP4H3YofCNEoxpQgtRuEghvV05AOTAqLUTEnNpBazaaEoiwUedrhBI6GQWv+2Wf13Ij3++isEKTGHVXz45X35Jza14MSOF72ca0ceoesCgjo3SKoNeLHJd5t5oJsDtAnqedb0Q1xG9GRFZzKsXfXaFKn+8YzyFXexKg5z1j1wHsBxK+NFtHVJOdWGuA2Fu2X0w42la4DlXwEbbT9OcnPUb94BYFP70fGLqSfKUvrbmZSck5JXepBXw/4yfVkS/UuihfgCP/Y91rb5N8n2Y3ax8HfL6KAVdGn1kqiWcc6Qk1zkLPgy4biD7A7ZVvanULBy+f/xWPu8dDLM3ePDS3SFbLMiD8EKpL5QbTaUNrTvOzDzYiw0ijQBYi6ChJMfHrsXIY7hmrMKfBeTBJXaB+EtaMPK3wo7xKfkrlqM6Xx6wX6LHDAf4RiCJz52O9cFW61RGCOKbyYaNdrQvClxBPPo2JemFson+GfB7zifQEHjjHTjCVDKQMS6sjX7SZuGsXV1mV+EqSd9A4O93muY+V/+8BqzXURIZJaond9TrmIfXB+MiL0mzN0RnwKvWdvjr9Q93m/88uKihSt7rZUkgZ6UcdpMM5uDRUDJb/8s7EQta61jgepUERaecMBVt8rXTC7POVXmvMOvAEb+aEbdD2PTB+FjAqnVQIKy4VLRAMJl1FlhT4ErV9I8W554pjepqVdueBeFnprnX5LxZb043EvwpN5DHh74hdDhFKEe/soNmpfdPD5zJxClrS1S7x+oYcuS++uCddQbv7w3rqJn0JZH6NRiVMxfK97CI0DMaLXeQynEt9wU10rtikr5EqxCANK2cPFbbpmTjuy2GGOYA9MLfUZ+O8bEjesk+Ax7kAM/wr8yBVZPHXi4JMqSaA/E4RZ7/VP7uSF1LPR0CqnHfd9gTyXt2LjKNfkPE0zBBt3wdTaEFrPbASCn7sluvLsW9o7CMTcxm0iwp7XuF3bh7NcpyJ7hGFsU0OB0sHBAhzdwI4C+vSoY9F9kpld0sja+qs/A82E/CvMHe8FmJ5Np2W2tc32y75w9LnufvCu2HgfCHuixw+Od3V433JUGyJROzo9FJCueoymLVKPcNx1sm9IPyxPyI/56I7Rxpr0P9pUGCRTKZJDtncuhr/rmo7UlGE4czjv8fQsJXqSZiIzfBRzoVi6kyydxLL46Msurv55GDMqxwGsiotvMSTjpYopWJlGxhqOelANfo1xgz+MYXc/dNTdhk4RJcHUdThCyKVleRD3u1tRJRwGEWZm/P7tqtybwWgkwe8w5UirUmVRH8ID+dpkTcSb3gehcRIxV1+WzLsJBs738MTDAdViZzjQAfycVaLSGhJeUQl7SGxNQqKSNFskFD7uCAOR4/FIQTqIQZab+JS0lLgCASEjoQjClyL7tgZjxkGv8lK/ih1Q54R+MggPCKbJjQM4XpeIoBXhr3PJgHD6+jskl8EjULmjoHcByOsCVBdqv/bqucSWHFIYjPJ5AAh1HhDgIEWWWQb3adqQYbLrYlL2NwX+mfa0Kiqyd3/AclvkvP03lSt8Il49+vHwT2PCbiIR8GFR0TuiNBSqenbzdkifmkmHkf2pe99Am9aQMBoMQu5nkQJ6hYEXBWc1JWVFyQJiCpWWWrvGTcWe5sVMahCPlvBf/8izkHb1HrVTW3uQ3FOKn7e0Li4J1impnKrLwTEyQjQMuyDLZcAQp27NzpZTdoJHmQfwMilpbEeA3ilaY5b2+c3YW1hTQ4E2mLH8J3NC6ftov6wO+djsrQDfHE8rYlk/ZTBqAGaG/s84OHCvCwgzpTNNiM+ynvOWg+8qbHxHr1BYlFBfDBdFf5i7jtAWcUzYotdRdiGumjahnADe9AZcZhUzhcwBcKFJpiZhsG9IYQJ9KBx19bUrjN9D62CLFUnnB2Lt4bXAMRvJjo7F+cR/5ODXTgYwHc8XTRiP3RFIKnWudaIq0p/5mpRT436ntj8DZcmScvODVJovXV3JunJ/emeSJ5H8tTCTOOrJXUEseTvgQvt3CDgPb5Ewapa5SsWGiuq/KJ8RyDPgjgeHFKEIHLF25xXm1qHDKpSR5knyIpafmIX/VfzfZpN0rxSO59mGRRVrqa6NMnWK8wZ+kBxjsjKodpk5YKvq4KUmbQQ3tg+DrGzGf9DKrPD3Yl6CeTGTOBkthXl2i/z3qVk+tt/TC0aB2iSgHI8lN3tfwqPZYD0ZdAhpr5wKCUhEMfbR76WogmuWr1ZJl7fb2+O/8xh3RAPat4k+rEtIEa9P7/dY7b+PvJH5oQdTXp1WhF9YRQqrO4BO5P6NdiTt3SjNWSSLuGSrTKKf3zrCMCCClU+/YTgvULCiQuXoFDGvI4nf2PmUzNzv5Wi7cJV3F5Ro+4rdiaBrH7hXEG/LUIxbtoOD7QgLoH7jJId9vRFFIOW/WWhMi0cDO4IVnFXTd64GMCLIRk68ruycRvzH1LFx/w7Gty7SayKajiefwCQS1UeyTIOfi9q0Gy3uUxJ9960rNtaj8fvodxQHxwXJ0twGYETmjfho8l1jupNIxf8dOu38xgqt/BbAii7gIma47b6dl6bOlGhb9cw+NfUGjlpUXASbKt3x83R/nrpC/wQXEUBFnO7dgPGXirSKpULAZRceet0QTQgxYW7iPG5WnATYxMsJS75X9sxOxIGUEfAJ2bdK4ngbN5Ebo6vy6QZMFRaLhl4AtpSpQ+Shxw6u7gY1bgeKyDkCh66Einz9jV05ks/Fa7QKs5TTIk7A2baJyudv/pAgBGTxWR2oAJczU7ydat6J312R+/ApHV/MixxCFSJMDoz0puag7bX/KxFzEj2zgoryZpGJIFEmcOHbLWY+MBoE6xGzORw+kjU//Y7JmN0hBX6S1RjvKXL785xbQAABggs0y9ueSjizUaqN/0C6JgCXKQWBMBuMgeNU+RgZnc3vAf8a8SI8LLXmhTnsJkHBR7/p4R0kTgu0RpAkAoK8p1Kchbp83M9TCQEY5aRzJYXz3bnN7Q4IE8Y0jQYnoKQg0Fk8hrJntHBIhWcez4aTAB0XiDM/lJN2+yRLFrSYsdj8XuxvIMBfeXIXhmsRzmoUAsCNONjJl7hIh4H2ejs3fZ48iQbvY4bhcyPda2aqXXhEFf4GghcXFkN8ajPi6Wv3FYZv5PfEmLsWbqDf+zFpik+hygFaL5FAUgvXZ+SQ8m09zWQNOen9YbmCub5wu21RLJ7PpCssvtsI4Lm7UoZcEq9TaOZGjzwLCVtiuqY23YjHu8IdmQWwCOAaI4ylqpxG3/Togu6r6rXbUsWh+C0lG4qNl3qwWAL/Am19CJdKGQONt8TlQv65qeG2tqimwTPFkeN1x+sivJF7t9fifc2ENCGf7C/v2SOgoKpkT2wYj7UFasBjcKwgIiFISuRpM8swmQKZ0i3lcDGqrdH0id5HDYjE+1EAsOQqVQ+WdlPnCjWwYqHgYUEBu5zqvKYpYVRDjAO4HcgELb0qvy1PKLoqs55Q89efJIfcoOzyFBOgaYldMfJlvN8lssh2oFEtkXaEratrSWQwqOdQzhaNpsRbrqBl8L/TDODbtwAGibFWU5NQfUYRc2BMvuvcyiCSXx+JI9DXQBF3EGLIra8dPvwnNgs6iXYQ79Vf0JfkF8hkAZEjZQuH2ACH8KyCIGVgJVwKIWzYfXeKEJWQMg7QQm1XIbYqgQWmJqWYi09tJ4qX298iWDLvab9ieA+NJAEbP1Y5o/A0wk69/IPP9iW+T+eCp1/+gi4QkooDu3U2oCLIsHsYuWkuycVPckTc47amDDCogdsuoBvKLAGn8U9Q1+hsSfaYRb4GUKIQ/FpELlYsEK1xhgCGjSL8iA26bz0Vh9jFQynnEgCAan8GjoHaYiU1DxAcQyYWmC4dz4o3NEqPOHKAfNqMWVcZzVXnhKjvo+bhza0Q1L4ew2cp9K+y+tighwUlpUZ61WgxL5Or9ce+/ZJHNQydsIHp9/WyxKgq3qSs7c9ClpiLICP8CY0KfLGaZ/P2jRuz656/f2uE6X/HSR4h7TuCJLcKKWor3575EJL8kWBUYSCaHACeIZR4QKo3gZQdcCZSYc0Bfr36zvaqFq7hzxAIfbeyWN0icMXQ9EGdmBwAB91jZjQMFI0mu6oF9FP0VhGCMdcRgJcEAZZ1IXKG6TX+jQ8ZQ+xTKc+PE4L6XUyvpr81oxGFErji/KXf3xClyG91gKxrD78WOxQEIfkxxmQwG6Q/Q0X53e+dJhuYzDzeanr7Oesf8WlPRebdtOg20Jc0vCjb9UqppBfdi4rWLvBaQPZDijoTNy9aykz3zQsFwLO7XbEQL4ahEMh3ANXp4mvZZ1IAuWEV+pf3kM5MAi5/HgXkYSeAOGtX+np3J0EOFVsIr+4+GVB05rYrlbOG3QJU4A/o0myGjGYY81b/rqmDcErXw5niup5U3SbbjF0DKauuSsbMsntXy6bBPm6iPI81gMy7B2/fOHxPR/ExU4yHY8tr2sia4qp5FWQiKo+6IJxvjArwbNRkq/2hcjEk2PdicuMM29zljUdgmyjTQFm0m03dQXuVkww+BYgH4yj5rF9fn0w7sgN6B7wu8feoUMLH83Qa6JJuycGbU4HmzWoJ7GZxo+qf9IAnga31FE5iKkD8Va6gxmNRrjeCePjfZjlAqyWJglmpBLnGiMnhm4KQwsAF4EQE/a2QdGj/jrLt36vtxSxzo0yUUBGUUN0WPJ9c5cyKdsy25/eXyq/jr3DNa/6KrZMB3eK9hVS1CkwJN7EGl6ZBH23M01aaywy4a44NSzp2Q5MK1hjR2SuFLeBv3g07koMcQ0m6X/0J0TNOlTvYCuv01pjm5M1h7S+Watrz6FXMI42V2Z4jHdTSx9NwCj+bcqwVOEj7YA8z1vMkaKIn+Gw6C4LWb4aFGnjSzkF9dm444m+Zpz/IoTWOn1fRUtgoOkW1F9PC6Fp+SazMHmIvYzde62pG+4btXQOx8xm6ffr/5cT25InEyXtfMby1XjK7mkFkkvNvF/CQvTc3IuePCH/a4xGI3RdldeRAfL2jIzWk0HNxFuuh/itl6HjkJa0AvLIRolaBB4IKScYsc1IixkBYUENfH+PamfhRJL3KE43m4lm9wJdz+I0mQtktk5CYHN370Q3D4+o+ScOeQqRus7/sGSGiQ45PeIKcAAmt2uD2qmu0nkBUmHv9q1+7+7+SNOR3u/uEdF3MUs1OiHXZcx2VTszUisTiB9s3b8hR4uMNkrqFGv31JtQERK5Kx0hL49hN4pyPqFql+H+Q4qkRE+kXaOIXAtbRk/D5raWdSTl3oYOKuAhYwgsZ4Zp04MLsa+aYpFd4OlG0yN/HG9Nmsd1eeCmQYQ/ib2dbRr2U1B9JgZszR1qJcAb6TUvj/yAk3fH23Y1lLWvtVBtC3/toz2FzyaKeTq4f7P9z0WqgJQ5tb/CWDlS+4zsRdyelwDM0cNeB8Ek5FAqWxHaU8VoLd8ihg7PHYMx6M7W6l3dipL6gRi3XjxQzAybs4VioO2IngDzVozBMu3h30l0gUDDveLaeegGiTPLE1tw6PVe73p9YY/sRixWrCXLTyNCg313Pfubo58C7To6YpHqky4Q5yFVC52tCg89S5vr3box5OiBXx/ngBLE7g1rfDPXj+ujXuT8lDmCoMBoXT2sKytLyneI95yhkAQ5GJoIm0hzc1h7xASp0kny6ilYG5xlz4a5MR9y4Svo6fLN3FrtLAw2BRDpNnHwWnxdqet1Niq2nf/GX6hWFACCHkCdh8i62m1ERr2GXvoeQsyTCPVL+9g/yAcPjJhW2+zlg4zIODuHKB26mPtaavxnMB0gLqy9ShZ2NMJfVyxx13QxRokwDLiyxCAZ0myC6+pU9AGMxkQ5pZzHh2UyQvpqxBTNzx8TXUme8kgozEaCrLOvo7+55J1AXkJ5xEqvLvV18A3xbyVs7G6knZrSK6SuyaUT81w8Ji3VUPSY7/A5KDYsJ20UIScqVxc1avA0zywQ2ksiULDBbWTqoFmldbHSWxnTVFEDj06p9me97NXM+2f4Nqj3gKNUgjKJeHci+/E6/ZwXUQa2J8DvbJjolTk5VLVORuOxQMWBcQJ6EKFrk84DIHbFpqiuIO0scMS4w3cmqB6dHJn2Rj5TqSmQC7og6Ydaph3cA8PicYfIEE5Cp083yesUIwWLjbGj/4lBOKnvi9Yyik3eRuSOb90sGJn2BYKfJC64adaRZPwxTr03hC8AEha8Z0Z3Vm55A9byHccim+FVhLF9kin6MEvlObxyzeXYMhWNmyogAAt1l6HE6Z8jdRkVlC3Kd+xPuLhfdrVKNE0YKRZdYYgHIg6iFof58w779SjpP9tP/acXpQ0RXfm9xP9ModwPgSg+umrp9U5vXiRzPEtPzLgAYbzNNBkj6CWhEiGAqpIlQ8mGXjgliBM8GhlTXBDdAMmNSZBX8SsPZza7kHJgCFfiFmRhGbyX1D6UndTWg388c/7hErfsCiMx/HPOJaE0vF34D3Rn7ng9Zu5U4yCcKy3Z4ZptXnUV8UykCRD/ZsAzTeRJbcDPnUkAK5nh2U6jR8k02NU0JAzgY5ql3aOXIuG7yye70v+UNQPgQqI+EfaLNMZ8x9NnEeGAmH9PlCvGwq2/b3slJtwiikxuWbF3TRSe4B+3Dzsf3OqOCZvNypd2xNtLuQRTy4YyQtBLWq7DFzTnoKWBNKdRhzkfAfr1jpL9VPo2//TWu8nGFnO7hkJ3ymtp+sk8F+Nz7i/HZgADze33GPw63VMxlgbkN2EVvAyna4k4KhUOi2na0lvdDrwg4p1t0Z2ADPlQhcOHM9MPtRcA1NrMMZUCzbXN4vJC3DPanURKrtI0SQ+7CxTqAGAD8U4AbjaJ/lAZning2vU6VL2azl9QcoX0VLiTv/0OHyfYbvYeaiSSn6+voa3nT5Malhn4HJuj8JVekdvQVbEIMBftpkTbc2O6Yo1IhA/cwxiXm2gp2iP9l+T89WRyMbIDc6cPsG/Gt8t/kJKdtG7enFE5pec3KwEtmy2eyt5KnxTkhWpWDISU+fPgrbaR9pFmobUS62TYd0Gc87Kr0xP4rjGiMg+ikxDtYjTQTLd4zpqwPm/2amzNjVrMnBZxTEfbwuZSXvyY13172qA++4j2d+dFXkJo1a96ec2uTfXO8lk4YlD/WwI1xMr1cC5ADq13fW9t0N9MGUUPoE6uEtYnSMiJXWv6GwkDlHadJQFj8Pr+TyiH4RkMnvDC8I5xYliM+IuqjP7rcbrOBge8aLrZX0R64nGTrMYPB1pC9K+1NNFC63Pz3Drjgc8ZRCUYS8Yv9OM/a6KgQVlY47soTweUFh/AxNKkei55mnM5N2IC3wAQJSa18XFppxNDxx+hUlwcuW0isZkRzxbLCpyOl3kyYc6zMCNPJJdjc3TzyU7BmBLCRHHIqTFiwyTcpnTqV7kqkXq4ZDW6MBS+yBGABEFhGMU/FBHupMqQc9gJoE3uj2jRyWGBQlU2QWn3F324sLHB0KvKkJOb9HWKE6eLU7maqynTVykiuSy6zVlKZxPGr7kG5ivhRYm6zcm5cX5nWmoELo6VcR1m/HGA+9cjRR7oxERdf3gVuHiaGUDlN0kvWhgwS2FhM3JTNBWXZ81nafpGGnu3pRUHb7UFidVKgbS8pm2VKHzwii6ALujyhMDSxMTfcX4zF0+SbTBDeNWtn64vW2GzKkaUZ4JOxToQD2EFwSdJ9cY1SW8WnialbLiD5izUMAflmXNzaPSvi27062hq1uf8erq7a1OATM9N8q1ZvfeWUQoUaqD7V0yOIKepXxIBx6mJz6HNv1FXv9XYZ3vIlxNnCjv4sqFToUm8WVghx1iHy8nf6bq3mqhC5alvJoEe8qUL3/wRdqVZz/ZIAae9ziv324uImfEfNBfAcylg2SRDIkZxIgghNFICZIOmoTgbBnD5rUbCjX/uh/SIiFkFUvLqnpElGGhbj4COT+2VFFLGmsWyEZeON+YpMR9KrSi2DYdlVs6WXpsqKq0bWfaiDBivZ0ZnqLEBPYJIIZqWSC2md3XT4q1cagUc3Yw/GJeMs2usfcTxP6VNEb4oAz0eJABhNyN/6YchZp+nCDuan90c+mDwOfJvXhrI1kglvdqUkFCqxBgtT+p0slb6+2LFtnPnXsdj8+/cPMDF2JuE9uGt9BdT0sG6dr9wp8dOozWYKXz9aYIy4/faODMESivC2UsLoF0CNKwG2xDhuj9Ne4LLfBpQhsCUNxXEezyOpAnJX7HeEIck2JlQoNHhDqOMoESN0gWC5OQsrMZ9IeZWLOHem8/ynq0wggnNNtlCUCC5MN6Zf26Ap03zUvreUaEP70pkcLEyaKqiub8npj+EGSm7Dz0Rigd6so0ADM3pCJ9tNov5U244dPkdm/y+yLThcRHjQaI+QQziiMgpBQpKfe+rWm8mRPlM1uN7abjvBcfhIKGpAK5ptPwkRR3DrRTXqiPNX6ShRe59I2N/hGF/sS8GccS158ga4d6iqKh5HysSse0k1wQnk/xE4li8wtIJFeahrVjQYtEItLYNIKpelPU7tjAzG77mF0+Bx5gIn4mxomCrns/asZWON1PXTfpxzWHVfsPGgdOz0OqtgltkPIaliHJU88mW108E+uJ2Fg1vnbCOOJPpOgNopixGQnqjO3e3tze2ZmY0sdCojznUYRvF9HvpFpn0hZnHTD9POy5kOtqC0O/Kw5XO/EXCQXextjHOXYhF/BhzboqA3HWxq/G2JemSjVaj332AhACZDytg4xaXkvYoRVl2xo7uf3oEo5o8XVwMGn+u6Ar7IF6lEpEEsA5JsR666DWEWtl6OpEgm3HgMOBd1eagy8rgZbzsphhxs47uVjq8GVr96UpS4BouQ//SMZp/zEZ9Q31y5q+Yg6dsfThnj2ZaWhLVFBLx/HCFMq8ENjodAXr7U76c+cJpBh53uWMOfWJnz+E6YTrS9M61CLjf5vmGL3tr8zwrVYPowfmYLO19uUkkx7RySks71GA+vB/TGPFG/692MrQOf78z+FapEFfOXW9OtBt9M7eXYsQfPCf7gBiWwHHIkhIzR9zJBL4PFoH3uGRpBKd7mugjNa45WK2A6ueGKASGlbezNXqNLeQzP/emz1pT7J39tjpU8h/0hF6z8KKnAwuqwe0JbOhas84V1kHayFUyKiVPjj0EbnY9r1iEU60PWhzODeMNlxESJsI3kQ1QhteoAurNOf9PYmk7Ane5OQ8meqEQA+WlyMUIvUINNAi6bgxN3l3BgPFfuRuM7t2QOYTcR3CEoAsCX3lY5yniMFADhQ/BHYWHDddwncynEOvf1YMbvHmtZm2piYVVT5s26HNJmGXDd0Vy4mr8rdf2UFAcJefGyj3gHvuhJ1J3IoPU+4iAB/34jMf+GtI8ed47j1Z/3YtXQ9+OB/16X+C34FyNlsbz1j/sF7mh3ww9tuqAgLn+NidCKPobllICupCNxuUJ0LndC/C1TfAAgjPx3frbsAGLV2q0+j/3NHfJpgRdfqPkWbL+sMyi8r0aRYVPeHosKwaGWXp2Lm1ISNURl+oCNoX82sBGWV1ExvWjwzZYhIj4XZkTDPCRNRlq4E7yBDKBdLicgwW+mEDlDM2mfkGgP1Z7nBI7FaQ0AmlDTwQTV2tyrB3qKsNdevnI+5vbvycnAUR/607OM4giulKO5NKxxU767fIj5nQVUxZwfQ4WsOz629xl2QXJiSNOwofPSHiYnGKghtoM8a0dVmsWGwqWsQRvPdBZcTfHAC58QFQyBdOiIH+ouOWPXuNIqHVvxzikd2bR3esWwm3ETFwT8DnKgLQJOGBh4ZtLyFfakeMWMf23kvmx1PnkLK+GqV7ICN4g3iDMYmpybDOG/45CQTpxVc3lCVHYjzzVxcmaO3pIB5cfL98p+NoueDCV88brv6sUOWJkPnPBXAWxvtjkIhK1lq3MEibtUR145CpOivXNs0zznyEotkIX29XsR6wb2MQcNaNdZkyDfhVBql314Tj85b4PFv0CV9TfjgS5oT6LojwX5KQjBTAwQ2WgOXETB4Tvr3G5DrrS0JVSqluMWA3wt6TwhWATs6k8lwYDjnPCb3F6xc1I/rUTaDs3/xHzz5TTBeJ+r2mT41zsIOxo84K3bO/n5Voy1y7muRQBMAPziq3HAksSMWEMKhrdA5TChYaf51LAxnu1Lnu9MrTAUhmt85wsFl25uIIG/p2m/qNAPiMRJjkdtyGJgAxBnl4PEzk8J6/KCGTYvV8LZ8xo6O/3u2HBfsaJV5ljmQORXSk1n2IMNgoGO7GIotpYpZYqIXtbK1FiirzP7pRzwztWsgg6Kmnf77Nn0N6KhW0ZH7aQRYJEDL7YQdRNh2cjnepgUtx8FxowLWidXUkmCFKoLAFsO9I+lDx8ynvKF+25XL31m8AZHS9QFzjxtCP9hBwsQXVoFvsTs5Wj3ak6LDFzQ9P9+1VtttK7p/9tvh2UG3W9n3EPPciW0VwADuuOjHr5vcVFkgHxTzQvX9STvEvroZuc/OXUPe7ILm32/9K5lsmu5B7XwGRuzVViIaK7cAVV4rbMP0Zs5+XSYui3B+Hn/SR6XOwaic99Pqv6NRJDLUBjH6yRqGAEvpMFjGsFQi+7Bwm1Rb8mwAKvs3H9UVWDolGx3X2ph8jlhXNMFR9m7MbbO3jO8S6f8kRezUcMAz/S4Cjh+EKfE/uzrYurtNR8qyEtnxAhUXMauNS6VZc6C3z2RAtLnTq5oyjvh0Q4O/do+nBpwk6JO3RaRhWTqjElYdtx/42/0qktNGaAvYjzFLVUIZlcS8MyrtubcZMjvw8gtkWOWYeVDsCjEsYi4n7z3tIZstXA9QuIKu9CQUDz+51GgZjkiwGNokcfxC1S4P29lGbOItopxJbbvbWq8/s3VBBM3358IvNJeuga9RBjNPr+y96mDJ0YsEdmubWsz8x3uMK+BGCqhb5ET3FNbAbfKngv22UFaSO//IRoFwlL8Clk3mAquiF3FtJhmRe8imzqKlD7iOr/aDPk036+NtiyrVJnACxr2X/yjH/w9NKAl4tQZIH0Vr8dg6TrvIeTaHLTj0Dtv8mAvpHRqm6JIzwG8lmuyHynVh1nqMDLrof8yx6lNteVQPojUB5qYKMrTWsbMEgpe/VvJsf/DmixZbbS+doNtli1RFWD+qwchfVUU0cjEkyU4N28ZqPocmEBbN4xCfPoLPK1PLPfnTG0WBMdPEjvLn7Vb5Hh/ttwfaoSAXYR3j6Q83tC6yc1nlBTEbfvaUMeZmCLCnynUZB3ivi3znq/58HvAiNUh99WoIQsUpS4Er5BcBUMh9zBgqy2zN//N0rm/9flsCphMjK4RHHhvqsNRjwfNO5fRi9bkl1r+taL9H71UfI0JZ1DY7OnsFFfL87+XreTf58vu/JwgPQazjN6Guxq6Zs881k06JwW0pleqbnNbG1DeTP8+Jt9v32Um88lQZFNfku5iv1Le2TL3Md8Xhu9daVOXAOf93d//V98cL52yX/Laas7tSr3YFD3s0UZeodN8nacpVV1eCWL0MYzd9giswfKwd6w6Gznz58jMdN8u9yw0NAXLJ1QIbrgKxinKb7PLwCpOkWDxFzVr6M+GcB7Uio/49L0Wfqi3xdkqTSvW+nzlj3OlEx1oPMI+uksDpeeWHlX1OWDFQ/dzjdCDoUfRDmJgLv0xHrbZKPJMyq15W7yMXz74j3L76OlZ+/0UZqIohvTzdhqtnGLtz+Wg+FLjEYzFHTXShSLFtYWZbiojmlhNaiIYrW/kWvZNBWMZgMj4GkcrJvtBhTcKbkVm5uMtDqcvnjK1VGsKwpEUT5Lp0Huzclli8miv701faMYROrNgJ0X2D3k8yN0PGBH6MhSskcYpgP5J9x4UNTvRlJhFAMtuuAgG+BH6TkzKa1lQ2Nt5lBpinYy/9MInSLh37vJdy0N6uHqC/V1YLbyAHSAeqODbz/1sLZWfye+/w7Ri+UJSPqOF5R5BYDnGVyWagkxGF50/dHtmR7+LdXuR7H9h0Q6jTLg8lBxznzWrAaWug1GjngzOkfJ83prmHDGhNi3V6k/3+S0udwNatzBC7dxZLeQ4PQyEAR6cYkZhTcMu7TczY1X4WqmWsiRh/4WzXEUFzL6nqzPBEIK1ezRKyHQJMtUwaUQOa5y0mEWs0KfYt6swFu2QwL9hwDvZvEt9HsaFOUmqKUnQsgoVSjvVyDBvTV32Vk6o2uD1hvVbx7XaU1xRpTf5abWcAOPET0XdlsPKb9mJkik2GkqRDyXgMplMnbsBjOnwFD4Ij4iNqEXT7hB8AslJ2aMOtSZky+RZgJylh1xX6GwK7uD6hEiGDyNqb84pDIbHCzRLRplJqq3kpkZQIypOyYCHyFDc68+OIwt1tc+lSng+0z3lz8XM81ZF5MaOhJ/S7KLN1o6qXHro7dedTfnt4MyZbxVzWoeE6Zlh2WifBsP7tSzlXgOAKxMNcx93neFMec/nsVAuyvxeDlV5bm35s6oO1Prm2rcVuwzYlN8c11u0HR069v3prpAoVUIDTpR8qNtVIy0a/mEa+7b5P+jl9MLSZbp7az/LVGndCcJQIEEW2yx4HHoXfm88bSM7OgOW2FafNlQBFPzZchrEsLnztExJpZfkI0aa8e6DW67aEfGI4KKCg/rFy/Cyv+IZ1b+nje2NK72Df+YevXNU1qRBSB3sgGSPL7fh//T7mUqhJiJEJPnpRb4iJChqgzL9O23rVEE05OBupUS1Oju6bmOSKp3r/hhU6wybfzTC9aFtrhME6sFZ+1EYwXHpY9EzbqioAvPxxvJmWzd1X980vMVB3ihnucYjrdKc8q9xj9ATPzEWdMoNJIZ/L8fkhTCLzVcApuu5Ne+KBS9weAw67IOI+OuTa5UYNMCdcx5I9TS8lank98pgx98+GAZas6jn5M8YCQy7GFkF/UwHF9zMbqbT1ziAfCXf3zcK1UH6OJy1JR2l7Cesml5QbYK0Na+iPivZlcTZhQY5sxMmEKIEU35AC/H/3rXCJTVpsIH62FDp4jJAu3sA0OztDTOP4eS/BA8X3Fm0X/3xIF66DKajfPNXPGaFh4CQ+tLOcac7/izL7jQ3NYN11BrBbP3B9yl+iSDWK+2KbrgiVgB7t6m4Rg9Jv8CfMyXnKgl0pVHRD5keUz74p2qbHh8s7hQ5kq5nmMWqvmzkoVjMrxsc8/Kgy47xEiWygLw3Rf7eGTAgNMsjQhF/3LvOYOuSafJD10re+se9F8JGlxZuDAg0mte9Hq3h6k8b8dcerBwFYN2Zlrejz12bO9jng+WcJXxiLivYoB4gTiyx/LyT7FJJoguYZisfr/McRGCHSIR7CMl5YGb2D2SnonGEEJbxOb4uplWsHrIiXNLRytABibTdzoylZf2g2gkqwh3QB0B/rrXjFkyOdhVAHfxBsxeiUAQfmzVDGQCWgjX2rl+lz99PKmWf902YBIiqMOSgapW0S4jN4Ti+ilqsgdfTnUbLzh6KrhhZrgHgABz6ythqHfhXKr+yaIuF22+zdonfbiOPO8xiQDf34QudSp5KfocEuqSSqQbNjQkFS1aD5x/EoElDFdaE/foULzStK84k2T61B7W/XZ6FLL5g+r3rHS1/yXd105W/rrEdN3UyLWh2Uw1ASXeRZrBT1rCTLpzHnT5iybY/6VLZe3SKLT73xREGbZtdt90GSMT9iNJgU20SP3f+qmdkKD9W+W/6tiOwXCHeJIaw6/bipUnQKzLnkc7S/BSAF+peebYIZKXs6SE4DmEJ6lGB765p40Ozlz0QVz0dN7hBI2B0DCcIW5slnxrV3O6EihRWsYLtl3sF+h/ECEWJ1XtHaIhDDJE60tciDeP3WqOquf8pl/qxf4hp78ZGZ82Mpeu4vhw3bbCRLPoYTl4Ygn4DG86s9Cy2Ga1Q8rCOX6pTeI0XrmHr34MIF556OIJaqVVA+TGAL0dTWRQKScq/uNKlWnLynubae10fSvzlfWg8W40lZVIYw6O6S1ULauIYnBL4Ll6JqmvtC6Knt7zCbGIgIl+4+8Z8IbTMD1jdkL5nSuT0ipDkY/0Yp/8U1/Xtv2oaK9siuprTLo5o66LGBYqKvmJAFECVBQ8pFXHIr6mCcGrX2IDmv5MucMzLp70mN5KFNG2fXIOu6oO1su0Gadw+ZhDrh56FCBjpHKL2D14BedmSCPqSkPszOFdWqkYgWJ2jchFUw+sc+maoUZy0/y9oKR/TE4yzyuS5sZyRyo1oYWQl8UcnyrxQn1hJafu+Y6gT/dzJGUPjo4cmqJMU1YEd0sh+kSeljsnZqH4Y7HOiEw1n7hyEV9yNrgY65uXIvZAj7ft+Xbm/6li6+eXvnrhWmzM3bLvY1mV7uK/pWniLcZqX1P+0dR39+du7Wo2FvLQkBj6o6CHjjwAHZtHBbmCcr8Wl61m1JiKN4ZfWDK0AxgsX4yaYKQLq7/2VXno3N+ethE75u68gr0XrQO9vahobbrqqExOIxjyFVSvhS7ay5MT32sxeOM4edAyZcjB8zOVj4L+6CIAMzn3mmx2LxWETaZuWb41vNUKtp2gwpg/2FRhs8p1M+6B5HPRW3PPdv9LxEwBaDLbNatE+SOKcLfhoJPj8rSgB6x0ntALDD2c9PuuN6+d4u84+irFtcQz3RS8Sjcz5gy48VuW4Rqz/OPct3yCabbetbd0uyntLVRr0998iPf/zKbARyGAaXEIAtSyv4JnRlF7jGuC2bxiYXrsPtOcGyMYIfonkX69eJ0Gj3EBMJJCgYQRxB+9WXD4fkbE61wn54V1EcPk6WSDnmsmReC5ge1zB5shOrJHQNul37mIMdrQe60V2+HP0Jt9KcO6qjnLfWsZ+4d157o0b8RGI5eNSq0suyym5GmyhOlL5Y3LDfQ1t8a+esZWWDSxUPN/vo0SQPCoSv06BpP73O8OtMkrji67qk1GDAJ+pcC68BgHUwSB35Mk4q2vseBvG4qcMlaIjQhNjeuJL+Yoxelhr59Lc/dwDzM31fQVuQdJNrehKoSb5+KUa7LHy7dgOK8RkpJsib6K/hTdYRSevBkYYapC++0ceevXnBA0frGQn1R1Zd0NUG2R6D4jx9JWwGQhDKSqyameMgMljalTzAGbakpvUUOu0/QvJLDGJezRaKQs/0FT7tC1SqX0YFINPA5DI/Oumxl3vnsatBfIxAKY0VkYhFA2ypce+Muwe3ZcVrzldyG9Lhxfvee9kqK5bTW7kKr8ggjmRHxUG3yj/oWxQDRa+uSNtg0S2lW4X/8YPSTwxihTSP2LOjnOZyRICBW5pCCowyZyGB1IG9xr74L2JF71xgCYp4ngxeuMUAb0OXDuLPMvD1BHLi48mHFuu4bMygn8LZoytk3vxY9K0Ni+NCYZx7D7q9sJvIbCJ8145YmCjLXr1teOmIcMz3o541svPfFkHi4bOtl1uRbowwehutViGlEUKub62hNMj6Ha5YN/p5tkRtEt6SbSSUQBjtVuvCn25y4ohEkAAAAs109937rci4Lm4xqx44+QQ0lnMoNlPda0EAualOcME9w/ifCtuJS5On5eVC+8oeQHt8TefLWasdb6teqRbb7hNULkwC24xy+ZhSurQR55hX0ZQlW4DXZyALDM4bsBVxOAKA9NDaDYUz2mNj/1ZxfJpXrBjaFCkzPZco1Uw8S24bX7h0qZVPqwfNu8dlGMoC7kEzCfVEdMHcggE1Ymq3pmnbdSDAgfi3c4VumNucdZ0RABnKbOEElAjOfUI1hZxRtQprR/BTENVYVlIC3F5Ky2ok/N2Co80p1DxHbC458PFKtBk4wvKOw6/HuP0Ph1jbiwizZph9ZNtLqYa9eVAL65Kp4VHHI+5Sy2egk9SQf+ZBCLq3+0gK8GdOFBsGg/bQW2pM3bQ3jY+ducrL3rod7LKjOeeqkArpXPNtzl8BRyIyKgyNkft9V5KPyu3CG5TFoMh5WlOc7Wsh67Bh6mBTagGkWf+/fzGQcaUGHjtJtwqD+ifw2HptqgFMZa9tQ/ddk6mIDYNsdqD5LqhcqeG4d/X05XwurG1DaRN22AWObmbw81KqFAz68YaV1LEttj1Q5DeyyqnaWvAKtSXAgfS1BI/hp6Gn4ExtSoZyNk/ILdv0+wQWqUwER0480KC26aULlTzCSe5dvLDbPk4Uebf+UkipBhhx/5J3yoE/LGeFTM1ETJyiB3Efers4L4z+XZoZ46uRXrdFtgI28Mm0UjnHQyZgzm0ija4IQWH8vRPIJlKDg2/oSXgnMMWNRE4LvzfWbJes0WJea1BcKZ0gej3M5XU/d3METuZvYhpa5Jm9mOp7J9kVh1yqr1C0KC6HbCD71pTG6jIEommMSjDcZL1qGgStVEq9oGQ5TetDrY1wWuLpCRhdcLigNLR0dXiDcEaR+nLeQwe+kpfvYerhOFOmbX5jKpLYABZwMVzqj5ytqtmz+uu8hQV5gRDPtY3Ug/IaGXO8Sx602xzN66PsA+YDeA9i9Ql7hezsq+70f+MLXGUAHOQdFs33PTOYbFTGm6nlEx3F+qV8cm5Dpq9pzzm9v+HKDEuH6PnJD+iSJzKmWMiJCLVGBwBqgf2fH51loNVHlzzr/Ny0QBJ2xmYkUJ6cpoKBUg+LTMT2nrblEfKU0zIc4dF0LLshDgROHYL7L2HTQVbZw2wvLjqNqyR7q41VPEjND10ibM05N+wRBCtFrbqzaoLF+Ty0c9mmeqCBERW9IvGqWSR6dL6Oz18cBQ7vn3ptMhDOjLw7QZo6cecvt34WSpbJnQn82+ZZQbb9qRE5oCe/H0eZdqfYDcokiaMCYzsRYxuHrSC/29VkZ9h4ODAT0Fw467zCTcc6YxFdSQfCZW82M0OfN5X4aR5Qs1JIN8oxdAMsKYxmQyaJUftuMUsHu8G6neJ8VsAvtXCDk0VniJhRaWAABspHTGsVuNQCv2oaEGxfI6lZPuhxSUV/9+KY1AIT1HgM5he1a7RC9GkLihYItJIB0oOcEMa2g6Um5fCJCvIVUuLAtog3zL0wKXxK15HABFUOl5kHiCvG/ajhgUfW2Jy+KmVVNk35HhNMuRZmL29kmDu6VVg1Scqcv20f0Dr1LWbddYkregIDxt7D/kTVcZjpaqeuqoKn1m/ASXJnEG4XDWB1Qs5sVknqJv2WjFqEFynhkGFSzkJeIOWfuKjuQF0/e2vC/30LeeWy7VlEvmMCHRt6SmIlamnNhp1PqjHCci6pX0VpwUvWsQPAiUe+jZrdqSdRZzRGJVvXXdgfIUardmXhY0nbUB5h2VzNXwjXkL4OrVdiX3bAlw3YKab8dyElyYX62AzidyhF6hLk+vp2kbiCw0e/rK8HdyHj9QcCfuCiC97Te7DIAw7FQG2TE0SGXdailnE3OZHd9iaZ4NxSsrENkawzXebSKvRoYQjJg+Ov7cfeegIrUBwsbN0fo/gBDXDnK6tvDq7wqRH5uqv4UakbArM9CLm5BW2gMaCsooCK+RAAAAEeQgAhTKNYN8OKphbhDAr/coe4rzPc44B6+zC/IIYnp4TtBUSalM6ogfXBQVAxQpxtRy7eC9Cmf+swutojIH3rUEk312YWkNobcGh3tJooicEIjVElPbHRxdUGi2++KFgZBP3NevQ0yloj0vFRNlLxNaup2ka3AYuK/0ffy9OzcWKckWrG2mfEIMX/PrQxHHm4R9ehiIPRj+4lRIsiOL6O+WutqDWx9+92ArgY4oj/K4NTQBuyoFq9fbCO/qNSWLtETU5K/RGixKmwf7Sxl7UU7ffYCPRp6L2qpayeGP0HCDELQCpfdFsZdPyr0SZCQj3B94ARcU43V0+ZxLICJLkmzyAbbngAAAAAAAAAAAAAA';
M['card-p-1795182409000']='data:image/webp;base64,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';
M['card-p-1795182471283']='data:image/webp;base64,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';
function apply(){Object.keys(M).forEach(function(id){var c=document.getElementById(id);if(!c)return;var i=c.querySelector('img');if(i&&i.src!==M[id])i.src=M[id];});}
apply();setInterval(apply,1500);}catch(_){}})();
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
/* v147 customer save-only button beside green bar */
(function(){try{if(window.__synergySaveOnly)return;window.__synergySaveOnly=true;
function ensure(){if(!document.body.classList.contains('customer-mode'))return;
if(document.getElementById('synergySaveOnlyBtn'))return;
var b=document.createElement('button');b.id='synergySaveOnlyBtn';
b.textContent='حفظ بس';
b.style.cssText='position:fixed;bottom:calc(env(safe-area-inset-bottom,0px) + 76px);inset-inline-start:12px;z-index:97;padding:10px 16px;border-radius:999px;border:1.5px solid #16a34a;background:#fff;color:#14532d;font:inherit;font-weight:900;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.25)';
b.addEventListener('click',function(ev){ev.preventDefault();ev.stopPropagation();
try{var snap={at:new Date().toISOString(),
name:(localStorage.getItem('synergy_customer_name')||''),
cart:localStorage.getItem('synergy_cart')||localStorage.getItem('cart')||''};
localStorage.setItem('synergy_saved_order_v1',JSON.stringify(snap));}catch(_){}
b.textContent='انحفظ ✓';setTimeout(function(){b.textContent='حفظ بس';},2500);});
document.body.appendChild(b);}
ensure();setInterval(ensure,1500);}catch(_){}})();
