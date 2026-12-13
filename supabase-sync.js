(function () {
  'use strict';
  const SB_URL = 'https://bxnthcgjqmfsbclgnohc.supabase.co';
  const SB_KEY = 'sb_publishable_Uz4sLkMCZQACedWAHDoTmg_rSTxwt1e';
  const SESSION_KEY = 'synergy_supabase_admin_session_v1';
  const BUCKET = 'synergy-catalog';
  let session = null;
  try { session = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null'); } catch (_) {}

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
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
      /* Keep the rep-mode editor (admin.html) session in sync so
         opening it from here never asks for a second login. */
      try {
        sessionStorage.setItem('synergy_admin_session',
          JSON.stringify(session));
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
    sessionStorage.removeItem(SESSION_KEY);
    try { sessionStorage.removeItem('synergy_admin_session'); } catch (_) {}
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
  if (!window.__synergyCloudCatalogPromise) {
    const CACHE_KEY = 'synergy_cloud_catalog_cache_v1';
    let cached = null;
    try {
      const parsed = JSON.parse(window.localStorage.getItem(CACHE_KEY) || 'null');
      if (parsed && Array.isArray(parsed.products) && parsed.products.length) {
        cached = parsed.products;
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
    const fresh = fetch(SB_URL + '/rest/v1/catalog_state?select=payload&id=eq.main', {
      method: 'GET',
      headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY },
      cache: 'no-cache'
    }).then(async response => {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const rows = await response.json();
      const products = rows && rows[0] && rows[0].payload && rows[0].payload.products;
      if (!Array.isArray(products) || !products.length) return null;
      writeCache(products);
      return products;
    }).catch(error => {
      console.warn('Supabase catalog startup fallback:', error.message);
      return null;
    });
    const after = (ms, value) => new Promise(resolve => setTimeout(() => resolve(value), ms));
    window.__synergyCloudCatalogFreshPromise = fresh;
    window.__synergyCloudCatalogPromise = cached
      ? Promise.race([fresh.then(products => products || cached), after(900, cached)])
      : Promise.race([fresh, after(4000, null)]);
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
  let lastCapturedOrder = { hash: '', at: 0 };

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
        ? Number(exchangeRate) : 15600;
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
  window.addEventListener('online', flushOrderQueue);
  /* Returning from WhatsApp is the common retry moment: the send
     tap backgrounds this page, so flush again when it resurfaces. */
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) flushOrderQueue();
  });
  window.addEventListener('pageshow', flushOrderQueue);
  flushOrderQueue();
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
          @media (max-width:380px){
            #mainCartFloatingBar .wa-btn-label{display:none !important}
          }
          /* --- prices + ease of ordering (2026-12-12) --- */
          .catalog-grid:not(.xl-feed-view):not(.list-view) .price-syp-val,
          .catalog-grid:not(.xl-feed-view):not(.list-view) .box-syp-val{font-size:0.78rem !important;font-weight:800 !important;line-height:1.25 !important}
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
            .catalog-grid:not(.xl-feed-view):not(.list-view) .box-usd-val{font-size:0.9rem !important}
            .catalog-grid:not(.xl-feed-view):not(.list-view) .price-syp-val,
            .catalog-grid:not(.xl-feed-view):not(.list-view) .box-syp-val{font-size:0.74rem !important}
            .btn-stepper{width:44px !important;height:44px !important;min-width:44px;min-height:44px}
            .stepper-bar{height:44px !important;min-height:44px}
            .input-qty-box{min-height:44px;font-size:1rem !important}
            .search-input{min-height:48px;font-size:1rem !important}
            .company-tab{min-height:44px}
            .floating-quick-top-pill{padding:4px 8px !important;font-size:0.68rem !important;max-width:46vw;opacity:0.94}
            #mainCartFloatingBar .cart-syp-total{font-size:0.74rem !important}
          }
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

      /* Default exchange rate 15600 (Damascus market 2026-12-13,
         buy 15625 / sell 15675): apply once per visitor so a later
         manual change is respected. */
      try {
        if (!localStorage.getItem('synergy_rate_default_15600_v1')) {
          localStorage.setItem('synergy_exchange_rate_val', '15600');
          localStorage.setItem('synergy_rate_default_15600_v1', '1');
          const rateInput = document.getElementById('exchangeRateInput');
          if (rateInput) rateInput.value = '15600';
          if (typeof onRateInputChanged === 'function') {
            onRateInputChanged('15600');
          }
        }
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
        grid.querySelectorAll('img.product-hero-img').forEach(img => {
          if (img.dataset.uxObserved) return;
          img.dataset.uxObserved = '1';
          img.decoding = 'async';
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

      /* --- theme toggle icon reflects current mode --- */
      const syncThemeIcon = () => {
        try {
          const btn = document.querySelector(
            'button[onclick*="toggleDarkMode"]');
          if (!btn) return;
          const dark = document.body.classList.contains('dark-theme');
          btn.textContent = dark ? '☀️' : '🌙';
          btn.setAttribute('aria-label',
            dark ? 'التبديل للوضع الفاتح' : 'التبديل للوضع الليلي');
          btn.title = dark ? 'الوضع الفاتح' : 'الوضع الليلي';
        } catch (_) {}
      };
      syncThemeIcon();

      /* --- hide floating pill/cart while any sheet or modal is open --- */
      const syncOverlayState = () => {
        try {
          const open = !!document.querySelector(
            '.modal-overlay.active, .bottom-sheet-overlay.active');
          document.body.classList.toggle('synergy-overlay-open', open);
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
        return fromInput > 0 ? fromInput : 15600;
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
    let repVerified = false;
    let repModeActive = false;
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
    let knownOrderIds = null;

    const repError = (message, code) => {
      const error = new Error(message);
      error.repCode = code || 'error';
      return error;
    };
    const readStoredSession = () => {
      for (const key of [EDITOR_SESSION_KEY, SESSION_KEY]) {
        try {
          const parsed = JSON.parse(
            window.sessionStorage.getItem(key) || 'null');
          if (parsed && parsed.access_token &&
              parsed.user && parsed.user.id) return parsed;
        } catch (_) {}
      }
      return null;
    };
    const storeSession = auth => {
      repSession = auth;
      session = auth;
      try {
        window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(auth));
        window.sessionStorage.setItem(EDITOR_SESSION_KEY,
          JSON.stringify(auth));
      } catch (_) {}
      try { showSession(); } catch (_) {}
    };
    /* Flip the page between customer view and rep mode in place.
       `isCustomerMode` is a top-level `let` in the page script, so it
       is assignable from here; applyCustomerModeUI() then toggles the
       body.customer-mode class that hides/shows every edit tool. */
    function setRepMode(on) {
      if (on && !repVerified) return false;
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
      stopOrderWatch();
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
        window.sessionStorage.removeItem(SESSION_KEY);
        window.sessionStorage.removeItem(EDITOR_SESSION_KEY);
      } catch (_) {}
      try { showSession(); } catch (_) {}
    };

    async function verifyRepAdmin(auth) {
      let response;
      try {
        response = await fetch(SB_URL +
          '/rest/v1/catalog_admins?select=user_id&user_id=eq.' +
          encodeURIComponent(auth.user.id), {
          headers: {
            apikey: SB_KEY,
            Authorization: 'Bearer ' + auth.access_token
          }
        });
      } catch (_) {
        throw repError('تعذر الاتصال لفحص صلاحية المندوب. ' +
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

    async function refreshRepSession(auth) {
      if (!auth || !auth.refresh_token) return null;
      let response;
      try {
        response = await fetch(SB_URL +
          '/auth/v1/token?grant_type=refresh_token', {
          method: 'POST',
          headers: { apikey: SB_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: auth.refresh_token })
        });
      } catch (_) { return null; }
      if (!response.ok) return null;
      let fresh = null;
      try { fresh = await response.json(); } catch (_) {}
      return (fresh && fresh.access_token && fresh.user && fresh.user.id)
        ? fresh : null;
    }

    async function attemptRepLogin(email, password) {
      const cleanEmail = String(email || '').trim();
      if (!cleanEmail || !password) {
        throw repError('أدخل البريد وكلمة المرور.', 'missing');
      }
      let response;
      try {
        response = await fetch(SB_URL +
          '/auth/v1/token?grant_type=password', {
          method: 'POST',
          headers: { apikey: SB_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleanEmail, password })
        });
      } catch (_) {
        throw repError('تعذر الاتصال بخدمة تسجيل الدخول. ' +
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
      storeSession(auth);
      repVerified = true;
      startOrderWatch();
      setRepMode(true);
      return auth;
    }

    async function restoreRepSession() {
      const candidate = readStoredSession();
      if (!candidate) { updateRepUI(); return false; }
      try {
        await verifyRepAdmin(candidate);
        storeSession(candidate);
        repVerified = true;
        startOrderWatch();
        updateRepUI();
        try { installCatalogHooks(); } catch (_) {}
        try { attemptPendingPublish(); } catch (_) {}
        return true;
      } catch (error) {
        if (error.repCode === 'expired') {
          const fresh = await refreshRepSession(candidate);
          if (fresh) {
            try {
              await verifyRepAdmin(fresh);
              storeSession(fresh);
              repVerified = true;
              startOrderWatch();
              updateRepUI();
              try { installCatalogHooks(); } catch (_) {}
              try { attemptPendingPublish(); } catch (_) {}
              return true;
            } catch (refreshError) {
              if (refreshError.repCode !== 'network') {
                clearStoredSession();
              }
              updateRepUI();
              return false;
            }
          }
          clearStoredSession();
          updateRepUI();
          return false;
        }
        if (error.repCode === 'not-admin') clearStoredSession();
        /* Network failure: keep the stored session for the next
           online visit, but grant nothing until it verifies. */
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
          await fetch(SB_URL + '/auth/v1/logout', {
            method: 'POST',
            headers: {
              apikey: SB_KEY,
              Authorization: 'Bearer ' + token
            }
          });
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
      if (!repVerified || !repModeActive) return false;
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
      if (!repVerified) return false;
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
        let rate = 15600;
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
        repButton.textContent = repVerified
          ? '🧑‍💼 وضع المندوب' : '🔐 دخول المندوب';
        repButton.title = repVerified
          ? 'أنت مسجل كمندوب — افتح وضع المندوب'
          : 'دخول المندوب / الإدارة';
      }
      const loginView = document.getElementById('synergyRepLoginView');
      const sessionView =
        document.getElementById('synergyRepSessionView');
      if (loginView) loginView.style.display =
        repVerified ? 'none' : 'block';
      if (sessionView) sessionView.style.display =
        repVerified ? 'block' : 'none';
      const who = document.getElementById('synergyRepWho');
      if (who && repVerified && repSession && repSession.user) {
        who.textContent = 'مسجل كمندوب' +
          (repSession.user.email ? ': ' + repSession.user.email : '') +
          (repModeActive ? ' — وضع المندوب مفعّل' :
            ' — عم تعرض وضع الزبون');
      }
      const toggle = document.getElementById('synergyRepToggle');
      if (toggle) {
        toggle.textContent = repModeActive
          ? '👁️ عرض وضع الزبون' : '🧑‍💼 تفعيل وضع المندوب';
      }
    }
    function openRepPanel() {
      if (!repOverlay) return;
      updateRepUI();
      if (ordersListOpen && repVerified) {
        refreshRepOrders();
        startOrdersAutoRefresh();
      }
      repStatus('');
      repOverlay.classList.add('active');
      if (!repVerified) {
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
       - list auto-refreshes every 15s while open (and on return
         to the tab / back online), with «آخر تحديث HH:MM:SS» and
         a manual 🔄 تحديث button;
       - a light 30s poll (id/created_at/customer_name/source,
         limit 5) while a verified admin session exists toasts
         «🔔 طلب جديد» when a new order id appears, and refreshes
         the open list immediately. Stops on logout; first poll
         only seeds known ids (no toast for old orders).
       Polling over Supabase Realtime: realtime needs the orders
       table in the realtime publication (a DB change we cannot
       make/verify from here) plus socket auth upkeep; a 30s
       tiny query is predictable and RLS-safe. Site must be open
       for the toast — there is no push channel. */
    const ORDERS_LIST_REFRESH_MS = 15000;
    const ORDERS_WATCH_MS = 30000;
    function ordersAuthHeaders() {
      return {
        apikey: SB_KEY,
        Authorization: 'Bearer ' + repSession.access_token
      };
    }
    async function fetchRepOrders(select, limit) {
      const response = await fetch(SB_URL +
        '/rest/v1/orders?select=' + select +
        '&deleted=eq.false&order=created_at.desc&limit=' + limit, {
        headers: ordersAuthHeaders()
      });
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
        row.textContent =
          (order.source === 'storefront' ? '🌐 الموقع' :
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
        const rows = await fetchRepOrders('*', 50);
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
        if (stamp) {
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
        if (!document.hidden) refreshRepOrders();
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
          !repSession.access_token || document.hidden) return false;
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
      `;
      document.head.appendChild(style);

      repButton = document.createElement('button');
      repButton.type = 'button';
      repButton.id = 'synergyRepBtn';
      repButton.className = 'btn-header';
      repButton.textContent = '🔐 دخول المندوب';
      repButton.title = 'دخول المندوب / الإدارة';
      repButton.addEventListener('click', openRepPanel);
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
        '<button type="submit" class="synergy-rep-primary" ' +
        'id="synergyRepSubmit">تسجيل الدخول وتفعيل وضع المندوب</button>' +
        '</form></div>' +
        '<div id="synergyRepSessionView" style="display:none">' +
        '<div id="synergyRepWho"></div>' +
        '<button type="button" class="synergy-rep-primary" ' +
        'id="synergyRepToggle">🧑‍💼 تفعيل وضع المندوب</button>' +
        '<button type="button" class="synergy-rep-ghost" ' +
        'id="synergyRepPublish">⬆️ نشر التعديلات على الموقع</button>' +
        '<button type="button" class="synergy-rep-ghost" ' +
        'id="synergyRepOffline">⬇️ نسخة أوفلاين</button>' +
        '<button type="button" class="synergy-rep-ghost" ' +
        'id="synergyRepOrders">📚 سجل الطلبات</button>' +
        '<div id="synergyRepOrdersList" ' +
        'style="display:none;max-height:300px;overflow:auto;' +
        'margin-top:10px;text-align:right"></div>' +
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
          submit.textContent = 'جارٍ التحقق...';
          repStatus('جارٍ التحقق من الحساب وصلاحية المندوب...');
          try {
            await attemptRepLogin(email.value, password.value);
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
      isLoggedIn: () => repVerified,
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
      ordersAutoRefreshActive: () => Boolean(ordersRefreshTimer)
    };

    try { initRepUI(); } catch (_) { /* never break the storefront */ }
    try { installCatalogHooks(); } catch (_) {}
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
          if (readPublishPending()) {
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
        navigator.serviceWorker
          .register('./sw.js', { scope: './' })
          .catch(() => { /* offline is an enhancement, never fatal */ });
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
        return !!(parsed && Array.isArray(parsed.products) &&
          parsed.products.length);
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
            'font-weight:900;pointer-events:none;display:none}';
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
          chipEl.style.display = navigator.onLine ? 'none' : 'block';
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
          state.shell = shellSet.has(root.origin + root.pathname) ||
            shellSet.has(root.origin + root.pathname + 'index.html');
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
        prefetchRunning = true;
        let cursor = 0;
        let done = 0;
        render(lastState, { done, total: list.length });
        const worker = async () => {
          while (cursor < list.length) {
            const url = list[cursor++];
            try { await fetch(url, { cache: 'force-cache' }); }
            catch (_) {}
            done++;
            if (done % 5 === 0 || done === list.length) {
              render(lastState, { done, total: list.length });
            }
          }
        };
        await Promise.all([worker(), worker(), worker()]);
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
        setTimeout(() => checkReadiness().catch(() => {}), 20000);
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

  showSession();
})();