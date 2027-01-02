// Early cloud-catalog loader.
//
// Injected into <head> by the Pages workflow so the Supabase request starts
// while the (large) catalog page is still downloading/parsing, instead of
// only after supabase-sync.js runs at the end of <body>.
//
// Behaviour:
// - A cached copy of the last cloud catalog is kept in localStorage.
// - On repeat visits we wait at most 450ms for a fresh copy; if the network
//   is slower than that, the page renders from cache immediately and the
//   fresh copy is stored for the next visit. No 5-second loading screen and
//   no mid-session catalog swap.
// - On a first visit (no cache) we wait up to 3s for the cloud copy, then
//   fall back to the catalog embedded in the page.
// - NO auto-update (owner 2026-12-17: «حتى بدون مواد ما بدي أحدث»):
//   the page NEVER reloads itself, with or without cart items. A new
//   shell applies on the next manual open, or via the manual rep
//   update button. Catalog DATA still syncs live without reload.
(function () {
  'use strict';
  try{['https://bxnthcgjqmfsbclgnohc.supabase.co','https://fonts.googleapis.com','https://fonts.gstatic.com'].forEach(function(h){var l=document.createElement('link');l.rel='preconnect';l.href=h;l.crossOrigin='anonymous';document.head.appendChild(l);});}catch(e){}
  /* v237: preload the supabase-sync.js layer from <head> so it
     downloads in parallel with the large catalog page instead
     of only starting at its async tag at the end of <body>.
     Sequential loading left the old template shape visible
     for seconds before the current layer landed (owner
     2026-12-20: «عم تظهر ثواني قبل الجديد»). On repeat opens
     the service worker serves it cache-first, so this costs
     no network; on a first/update open it overlaps the page
     download instead of adding to it. */
  try {
    var _pl = document.createElement('link');
    _pl.rel = 'preload';
    _pl.as = 'script';
    /* v331: the publish step versions the sync tag (?v=<sha>) but
       this preload had no query, so the browser downloaded the
       ~724KB layer twice on update opens. Reuse this loader's
       own ?v= so preload and tag are one request. */
    var _q = '';
    try {
      var _cs = document.currentScript;
      if (_cs && _cs.src) _q = new URL(_cs.src).search || '';
    } catch (e2) {}
    _pl.href = './supabase-sync.js' + _q;
    document.head.appendChild(_pl);
  } catch (e) {}
  /* v278: the static Cairo head stylesheet was deleted from
     the template itself (it blocked first paint and held the
     PWA splash on S); the template re-adds Cairo deferred. */
  /* v448 root fix (owner 2026-12-27 «كيف طلب زبون 3دي مع انو
     خافيها»): the template's applySavedHiddenIds() imposed a
     device-local hidden-id list over the cloud flags — its
     else-branch DELETED p.isHidden for every id not in the
     stale local list, so items the owner hid on 2026-12-24
     came back visible/orderable on a customer device whose
     list predated the hiding, and a real order went out with
     five hidden Mentos items. The cloud flag is the single
     visibility source (normalizeVisibility + rep toggle);
     the local list is deleted here in <head>, before the
     template init can read it, so it can never override the
     cloud again. Rep offline keeps flags from catalog cache. */
  try { window.localStorage.removeItem('synergy_hidden_product_ids_v1'); } catch (e) {}
  if (window.__synergyCloudCatalogPromise) return;

  /* MUST match VERSION in sw.js, bump both together. A stale BUILD
     here makes every new session reload once (owner 2026-12-16:
     «عم يطول الموقع ليفتح» — BUILD was v13 vs deployed v33). */
  /* v211 first-paint root fix: card layout (title above image,
     SYP badge only, panel sizes) used to arrive with
     supabase-sync.js at end of <body>, so reload flashed the old
     layout (name under image, SYP under USD) then swapped. This
     loader runs in <head>: inject the critical layout + the
     owner's panel values before first paint. display:contents
     lets the nested title flex-order above the stage with pure
     CSS, matching the post-sync layout exactly. */
  try {
    var _cfg = { title: 10, image: 258, pack: 10, price: 17, add: 12 }; /* v346 owner: عنوان 10 */
    try { Object.assign(_cfg, JSON.parse(localStorage.getItem('synergy_card_settings_v1') || '{}')); } catch (e) {}
    /* v346: one-time migration — devices that saved the old
       published title 12 move to owner's new 10 (other values
       kept); a later panel change is never overridden. */
    try {
      if (!localStorage.getItem('synergy_card_title10_v346')) {
        if (_cfg.title === 12) {
          _cfg.title = 10;
          localStorage.setItem('synergy_card_settings_v1', JSON.stringify(_cfg));
        }
        localStorage.setItem('synergy_card_title10_v346', '1');
      }
    } catch (e) {}
    var _root = document.documentElement.style;
    _root.setProperty('--syn-card-title', _cfg.title + 'px');
    _root.setProperty('--syn-card-image', _cfg.image + 'px');
    _root.setProperty('--syn-card-pack', _cfg.pack + 'px');
    _root.setProperty('--syn-card-price', _cfg.price + 'px');
    _root.setProperty('--syn-card-add', _cfg.add + 'px');
    var _g = '.catalog-grid:not(.list-view):not(.xl-feed-view) ';
    /* hide-USD toggle is local to this device only (v245
       owner: never publishes/affects others); apply
       before first paint so USD prices never flash. SYP badge
       on the image stays. */
    try { localStorage.removeItem('synergy_view_mode_v3_large'); } catch (e) {}
    /* v241: cancelled hideAll mode deleted at root; clear its
       saved flag in <head> before the template script reads it,
       so a previously-checked box can never hide all prices. */
    try { localStorage.removeItem('synergy_customer_auto_hide_all_prices_v1'); } catch (e) {}
    try {
      var _oldMode = localStorage.getItem('synergy_catalog_price_mode_v2');
      if (_oldMode !== null) {
        if (_oldMode === 'syp' && localStorage.getItem('synergy_hide_usd_v1') === null)
          localStorage.setItem('synergy_hide_usd_v1', '1');
        localStorage.removeItem('synergy_catalog_price_mode_v2');
      }
    } catch (e) {}
    try {
      if (localStorage.getItem('synergy_hide_usd_v1') === '1')
        document.documentElement.classList.add('synergy-hide-usd');
    } catch (e) {}
    var _st = document.createElement('style');
    _st.id = 'synergyCriticalCardCss';
    /* v273: embed Noto Naskh Arabic (subset, 47KB) — v272
       named a system Naskh stack only, so devices/browsers
       without it rendered Arabic title letters invisible.
       Single @font-face source here; supabase-sync guard
       only references the family. font-display:swap keeps
       first paint unblocked; sw.js precaches it offline. */
    _st.textContent =
      '@font-face{font-family:"Noto Naskh Arabic";src:url("fonts/noto-naskh-arabic-semibold.woff2") format("woff2");font-weight:600;font-style:normal;font-display:swap}' +
      _g + '.product-card{display:flex !important;flex-direction:column !important;justify-content:flex-start !important;gap:0 !important}' +
      _g + '.product-card-body,' + _g + '.product-card-body>div:first-child{display:contents !important}' +
      '.catalog-grid .product-card>.card-name-block{order:-1 !important;position:static !important;display:block !important;flex:0 0 auto !important;width:100% !important;box-sizing:border-box !important;margin:0 !important;padding:8px 8px 6px !important;text-align:center !important;z-index:auto !important;transform:none !important}' +
      '.catalog-grid .product-card .card-name-block .card-title{display:block !important;margin:0 !important;padding:0 !important;text-align:center !important;text-wrap:balance;min-height:3em;display:flex !important;align-items:center;justify-content:center;font-family:"Noto Naskh Arabic","Traditional Arabic","Amiri",serif !important;font-size:calc(var(--syn-card-title,10px)*1.5) !important;font-weight:600 !important;line-height:1.5 !important;letter-spacing:0 !important;color:#0f172a !important;overflow:visible !important}' +
      '.catalog-grid .product-card .card-name-block .card-subtitle{display:block !important;min-height:1.35em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin:0 0 1px !important;padding:0 !important;text-align:center !important;font-size:calc(var(--syn-card-title,10px)*0.92) !important;font-weight:500 !important;line-height:1.35 !important;color:#64748b !important}' +
      'body.dark-theme .catalog-grid .product-card .card-name-block .card-title{color:#ffffff !important}' +
      'body.dark-theme .catalog-grid .product-card .card-name-block .card-subtitle{color:#94a3b8 !important}' +
      _g + '.card-hero-image-stage{order:0 !important;flex:0 0 auto !important;margin-top:0 !important;position:relative !important;overflow:hidden;}' +
      _g + '.product-hero-img{width:100% !important;height:100% !important;object-fit:contain !important}' +
      _g + '.card-meta-badges-row,' + _g + '.bestseller-rank-pill{order:1 !important;margin:12px 14px 0 !important}' +
      _g + '.flavor-selector-box{order:1 !important;margin:8px 14px 0 !important}' +
      _g + '.product-card-body>div:last-child{order:2 !important;padding:8px 14px 14px !important}' +
      '.catalog-grid .product-card .price-col-unit .price-syp-val,.catalog-grid .product-card .price-col-box .box-syp-val{display:none !important}' +
      /* v255 owner chose preview shape 4 «بطاقتان براديو»
         after rejecting segmented-strip colours twice: two
         radio cards, selection read from the filled radio +
         green frame, never colour alone. Segmented strip
         rules deleted at root. Same rules in supabase-sync
         v135 block (first paint here). */
      _g + '.price-badge-block{display:grid !important;grid-template-columns:minmax(0,1fr) minmax(0,1fr) !important;gap:8px !important;padding:0 !important;margin-bottom:8px !important;border-radius:0 !important;background:transparent !important;border:none !important;align-items:stretch !important}' +
      _g + '.price-col-unit,' + _g + '.price-col-box{position:relative !important;display:flex !important;flex-direction:column !important;justify-content:center !important;align-items:center !important;text-align:center !important;min-height:58px !important;padding:7px 3px 6px !important;max-width:100% !important;border:2px solid #d7dee8 !important;border-radius:14px !important;background:#ffffff !important;color:#0f172a !important;cursor:pointer !important;min-width:0 !important;box-shadow:none !important;transition:background .15s ease,box-shadow .15s ease !important}' +
      _g + '.price-col-unit::before,' + _g + '.price-col-box::before{content:none !important;display:none !important}' +
      _g + '.price-col-unit.active-unit-col,' + _g + '.price-col-box.active-unit-col{background:#14532d !important;border-color:#14532d !important;color:#ffffff !important;box-shadow:0 4px 12px rgba(20,83,45,.28) !important}' +
      _g + '.price-col-unit.active-unit-col::before,' + _g + '.price-col-box.active-unit-col::before{content:none !important;display:none !important}' +
      _g + '.price-col-unit .price-small-label,' + _g + '.price-col-box .box-small-label{font-size:10px !important;white-space:nowrap !important;font-weight:800 !important;letter-spacing:.02em !important;line-height:1.25 !important;color:#7c8aa0 !important;text-align:center !important;max-width:100% !important;white-space:nowrap !important}' +
      _g + '.price-col-box .box-header-top{display:flex !important;align-items:center !important;justify-content:center !important;gap:4px !important;width:100% !important;margin:0 !important}' +
      /* v418 owner «عرض الخط» (price font): weight already
         900, so wider = bigger clamp + letter-spacing +
         font-stretch, same single rule loader+sync. */
      _g + '.price-col-unit .price-usd-val,' + _g + '.price-col-box .box-usd-val{color:inherit !important;font-family:ui-rounded,"SF Pro Rounded",Cairo,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif !important;font-size:clamp(12px,3.4vw,15px) !important;font-weight:900 !important;line-height:1.3 !important;letter-spacing:.01em !important;font-stretch:112% !important;font-variant-numeric:tabular-nums !important;white-space:nowrap !important;text-align:center !important;max-width:100% !important}' +
      _g + '.price-col-unit .price-syp-val,' + _g + '.price-col-box .box-syp-val{color:inherit !important;font-family:ui-rounded,"SF Pro Rounded",Cairo,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif !important;font-weight:900 !important;font-size:clamp(12px,3.4vw,15px) !important;line-height:1.3 !important;letter-spacing:.01em !important;font-stretch:112% !important;font-variant-numeric:tabular-nums !important;white-space:pre-line !important;text-align:center !important;max-width:100% !important}' +
      /* v499 owner «مربعات سعر رجعون متل صبح» + «قطعة تحتا سعر بخط عريض» + «وعلبة نفس شي»: morning flex-column boxes restored, label (قطعة/علبة) on top, bold price below it, SYP under, ل.س under number; pulse v495 + balloon top-left kept */
      /* v495 owner gentle pulse balloon + price boxes, transform
         only, staggered, off with reduced motion. Same sync. */
      '.synergy-syp-badge{transform-origin:top left !important;animation:synergyPricePulse495 1.6s ease-in-out infinite !important}' +
      _g + '.price-col-unit{transform-origin:center !important;animation:synergyPriceBoxPulse495 2.4s ease-in-out infinite !important}' +
      _g + '.price-col-box{transform-origin:center !important;animation:synergyPriceBoxPulse495 2.4s ease-in-out 1.2s infinite !important}' +
      '@keyframes synergyPricePulse495{0%,100%{transform:scale(1)}50%{transform:scale(1.07)}}' +
      '@keyframes synergyPriceBoxPulse495{0%,100%{transform:scale(1)}50%{transform:scale(1.025)}}' +
      '@media (prefers-reduced-motion:reduce){.synergy-syp-badge,' + _g + '.price-col-unit,' + _g + '.price-col-box{animation:none !important}}' +
      _g + '.price-col-box .synergy-box-syp380{white-space:pre !important;font-size:clamp(12px,3.4vw,15px) !important;line-height:1.5 !important;padding-bottom:2px !important}' +
      'body.dark-theme ' + _g + '.price-badge-block{background:transparent !important;border:none !important}' +
      'body.dark-theme ' + _g + '.price-col-unit,body.dark-theme ' + _g + '.price-col-box{background:#1e293b !important;border-color:#334155 !important;color:#f8fafc !important;box-shadow:none !important}' +
      'body.dark-theme ' + _g + '.price-col-unit::before,body.dark-theme ' + _g + '.price-col-box::before{border-color:#64748b !important}' +
      'body.dark-theme ' + _g + '.price-col-unit.active-unit-col,body.dark-theme ' + _g + '.price-col-box.active-unit-col{background:#166534 !important;border-color:#22c55e !important;color:#ffffff !important;box-shadow:0 2px 8px rgba(0,0,0,.35) !important}' +
      'body.dark-theme ' + _g + '.price-col-unit.active-unit-col::before,body.dark-theme ' + _g + '.price-col-box.active-unit-col::before{content:none !important;display:none !important}' +
      'body.dark-theme ' + _g + '.price-col-unit .price-usd-val,body.dark-theme ' + _g + '.price-col-box .box-usd-val,body.dark-theme ' + _g + '.price-col-unit .price-syp-val,body.dark-theme ' + _g + '.price-col-box .box-syp-val{color:inherit !important}' +
      _g + '.price-col-unit.active-unit-col .price-small-label,' + _g + '.price-col-box.active-unit-col .box-small-label{color:#a7f3d0 !important}' +
      _g + '.price-col-box.active-unit-col .synergy-box-syp380{color:#bbf7d0 !important}' +
      _g + '.product-card .card-pack-badge,' + _g + '.product-card .min-sale-badge{font-size:var(--syn-card-pack,10px) !important}' +
      '.synergy-best-badge527{position:absolute !important;bottom:8px !important;right:8px !important;left:auto !important;z-index:3 !important;display:flex !important;align-items:center !important;height:24px !important;padding:0 8px !important;box-sizing:border-box !important;border-radius:999px !important;background:#fef3c7 !important;color:#92400e !important;border:1px solid #f59e0b !important;font-size:11px !important;font-weight:900 !important;line-height:1 !important;white-space:nowrap !important;pointer-events:none !important}' +
      '.synergy-gram-badge507{position:absolute !important;top:8px !important;right:8px !important;left:auto !important;z-index:3 !important;display:flex !important;align-items:center !important;justify-content:center !important;min-width:46px !important;height:46px !important;padding:0 6px !important;box-sizing:border-box !important;border-radius:999px !important;background:#b45309 !important;color:#fff !important;border:2px solid #fff !important;box-shadow:0 2px 8px rgba(0,0,0,.25) !important;font-size:15px !important;font-weight:900 !important;line-height:1 !important;white-space:nowrap !important;pointer-events:none !important}' +
      '.synergy-syp-badge{display:block !important;background:rgba(15,23,42,.88);color:#fff;font-size:12px;font-weight:800;padding:3px 10px;border-radius:14px;white-space:pre !important;text-align:center;line-height:1.25;max-width:100%;pointer-events:none}' +
      'html.synergy-hide-usd body .catalog-grid .product-card .price-usd-val,html.synergy-hide-usd body .catalog-grid .product-card .box-usd-val{display:none !important}' +
      'html.synergy-hide-usd body .catalog-grid .product-card .price-col-unit .price-syp-val,html.synergy-hide-usd body .catalog-grid .product-card .price-col-box .box-syp-val{display:block !important}' +
      'html.synergy-hide-usd .lightbox-price-banner .price-usd-val,html.synergy-hide-usd .lightbox-price-banner .box-usd-val,html.synergy-hide-usd body .product-card .usd-inline,html.synergy-hide-usd body .lightbox-price-banner .usd-inline,html.synergy-hide-usd body [id^="card-order-summary-"] .usd-inline{display:none !important}' +
      /* v274 owner: cart bar/drawer totals follow hide-USD on
         tablet too («السلة لسعتا دولار بس اعمل اخفاء»);
         template CSS keyed off dead body.hide-usd (stripped by
         sync killOld) while state lives on html — key every
         cart rule off the single html state, out-specifying
         the cart-tidy SYP suppression. Rate bar (exchange
         rate + hide-USD button) is rep-only: hidden from
         customers («وزر اخفاء دولار يكون مخفي» + «وسعر
         الصرف كمان»), local hide state still applies. */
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
      'html.synergy-hide-usd body #quickCartDrawer #drawerTotalSYP{display:inline !important}' +
      /* v416 preview 115: rep drawer shows cart total in SYP beside USD (existing #drawerTotalSYP, «ل.س» under number via v410 sweep); customer rule below still hides it. Same rule in sync. */
      'html body:not(.customer-mode) #quickCartDrawer #drawerTotalSYP{display:inline-block !important;white-space:pre-line !important;text-align:center;font-weight:900;color:var(--success);margin-inline-start:8px;line-height:1.2}' +
      'body.customer-mode #mainRateBar{display:none !important}' +
      /* v340 owner 2026-12-24 («اخفي قيمة السلة خليا لبعد ما
         يبعت طلبية», confirmed customer-only, rep keeps it):
         cart value hidden from customers in the floating bar and
         the cart drawer; it still appears in the WhatsApp order
         text after sending. Critical CSS here + same rule in
         supabase-sync.src.js so no total flashes before sync. */
      'html body.customer-mode #mainCartFloatingBar #hubTotalUSD,html body.customer-mode #mainCartFloatingBar #hubTotalSYP,html body.customer-mode #mainCartFloatingBar #floatingOrderNameLabel{display:none !important}' +
      'html:not(.synergy-hide-usd) body:not(.customer-mode) #mainCartFloatingBar #hubTotalUSD{display:inline !important;flex:0 1 auto !important;min-width:0 !important;white-space:nowrap !important;font-size:clamp(.74rem,3.4vw,1rem) !important;font-weight:900 !important}' +
      'html body.customer-mode #quickCartDrawer .synergy-cart-total,html body.customer-mode #quickCartDrawer #drawerTotalUSD,html body.customer-mode #quickCartDrawer #drawerTotalSYP,html body.customer-mode #activeOrderEditIndicator{display:none !important}' +
      /* v341: per-line totals in the drawer also hidden from
         customers (one line = whole cart value; lines sum to
         it). Unit/box prices in the line stay, as on the card. */
      'html body.customer-mode #quickCartDrawer .drawer-item-sub .usd-inline,html body.customer-mode #quickCartDrawer .drawer-item-sub .synergy-cart-line-syp{display:none !important}' +
      'html body.customer-mode #synergyCustomerNameTotal{display:none !important}' +
      /* v353: same leak on the card + lightbox selected-qty
         row (buildCardOrderSummaryHtml / refreshLightboxContent
         in the template): line USD+SYP totals sum to the cart
         value, one item = the whole cart. Hide the money for
         customers only; selected qty + reset stay, rep keeps
         the totals, unit/box prices stay as on the card. */
      'html body.customer-mode .card-total-price-highlight,html body.customer-mode #lightboxControlsContainer .usd-inline{display:none !important}' +
      /* v386: share/QR surfaces are rep-only by DOM ownership
         in the one share guard (detached for customers), not
         by CSS hiding here — no second source. */
      'html.synergy-hide-usd #quickCartDrawer .drawer-item-sub > span:not(.synergy-cart-line-syp){display:none !important}' +
      /* v248 owner: search box deleted for everyone («مالو
         استخدام», chose عند الكل). Critical CSS stops the
         template search row flashing before supabase-sync.js
         removes the nodes at the root; sort select takes the
         freed width so no empty strip remains. */
      '.search-wrapper,.btn-scan-barcode:not(#reorderToggleBtn){display:none !important}' +
      /* v541 owner «مو مبين» زر ترتيب يدوي: الزر كان آخد كلاس زر المسح فانحذف مع البحث. هويته مستقلة الآن، للمندوب بس. */
      'body.customer-mode #reorderToggleBtn,body.customer-mode #companyReorderBtn543{display:none !important}' +
      '#reorderToggleBtn{min-height:44px !important;white-space:nowrap !important}' +
      '.search-and-sort-row .sort-select{flex:1 1 auto !important;min-width:0 !important;min-height:44px !important}' +
      /* v250 owner chose preview 2 «شبكة شركات قابلة للطي»:
         companies are a visible grid, never a long swipe row.
         Critical shape before supabase-sync restructures the
         same buttons into general filters + company grid. */
      '.sticky-controls{position:static !important;top:auto !important}' +
      '#companyTabsBar{display:grid !important;grid-template-columns:repeat(4,minmax(0,1fr)) !important;gap:6px !important;overflow:visible !important;padding:4px 2px 8px !important}' +
      '#companyTabsBar .company-tab{width:100% !important;min-width:0 !important;min-height:48px !important;white-space:normal !important;text-align:center !important;justify-content:center !important;border-radius:12px !important;padding:6px 4px !important}' +
      '@media (max-width:430px){#companyTabsBar{grid-template-columns:repeat(3,minmax(0,1fr)) !important}}' +
      '@media (min-width:641px){#companyTabsBar{grid-template-columns:repeat(6,minmax(0,1fr)) !important}}' +
      /* v253 owner said «بلش» on UI options 2 then 1: compact
         header, no empty middle. Critical geometry so first
         paint matches supabase-sync uxStyle (same rules). */
      '.app-header{padding:8px 12px !important;gap:10px}' +
      '.brand-box{gap:8px !important;min-width:0}' +
      '.brand-logo-icon{width:34px !important;height:34px !important;border-radius:10px !important;font-size:1.1rem !important;flex:0 0 34px}' +
      '.brand-subtitle{white-space:normal;overflow:visible;text-overflow:clip;max-width:52vw;line-height:1.35}' +
      /* v256 UI option 3: smart cart bar hidden at zero from
         first paint (same rule in index.html readable style;
         updateHubTotals owns .cart-empty). */
      '#mainCartFloatingBar.cart-empty{display:none !important}' +
      /* v395 owner «الاسعار كان ماعم تسع بمربعا» + «اول شي بس
         يكبر رقم بالسلة»: long cart/qty/price numbers must
         fit their box on a narrow phone. One layout source:
         price columns are minmax(0,1fr) with the radio reserve
         on the inline-start side only, values capped at the
         column width and SYP allowed to wrap; cart bar/drawer
         totals shrink and wrap instead of pushing the pill
         past the screen. Same rules in supabase-sync. */
      '#mainCartFloatingBar .cart-fab-shell{flex-wrap:wrap !important;justify-content:center !important;max-width:calc(100vw - 20px) !important}' +
      '#quickCartDrawer .synergy-cart-total{flex-wrap:wrap !important}' +
      '#quickCartDrawer #drawerTotalUSD{flex:0 1 auto !important;min-width:0 !important;white-space:nowrap !important;font-size:clamp(.95rem,4.8vw,1.5rem) !important}' +
      '#quickCartDrawer .drawer-item-sub .usd-inline{overflow-wrap:anywhere !important}' +
      '.catalog-grid .product-card .input-qty-box{max-width:100% !important;min-width:0 !important}' +
      '/* v488 owner approved card format batch + square image stage */html body .catalog-grid:not(.list-view):not(.xl-feed-view) .product-card .card-hero-image-stage{aspect-ratio:2/3 !important;height:auto !important;min-height:0 !important;max-height:calc(var(--syn-card-image,258px) * 1.65) !important;width:100% !important}.catalog-grid:not(.list-view):not(.xl-feed-view){gap:10px !important}.catalog-grid:not(.list-view):not(.xl-feed-view) .product-card{height:100% !important}.catalog-grid:not(.list-view):not(.xl-feed-view) .card-meta-badges-row{min-height:22px !important;margin:8px 12px 0 !important;display:flex !important;align-items:center !important;flex-wrap:wrap !important;gap:4px !important}.catalog-grid:not(.list-view):not(.xl-feed-view) .product-card-body>div:last-child{margin-top:auto !important;padding:8px 12px 12px !important}/* v492: price geometry single owner in card panel block above; duplicate v491 rules deleted */@media (max-width:640px){body .catalog-grid:not(.xl-feed-view):not(.list-view) .stepper-bar{height:44px !important;min-height:44px !important;gap:2px !important}body .catalog-grid:not(.xl-feed-view):not(.list-view) .btn-stepper{width:38px !important;height:44px !important;min-width:38px !important;min-height:44px !important;flex:0 0 38px !important;font-size:1.25rem !important}body .catalog-grid:not(.xl-feed-view):not(.list-view) .stepper-input-wrap{gap:2px !important}body .catalog-grid:not(.xl-feed-view):not(.list-view) .stepper-input-wrap .input-qty-box,body .catalog-grid:not(.xl-feed-view):not(.list-view) .product-card.has-order .input-qty-box{height:44px !important;min-height:44px !important;min-width:34px !important;font-size:1.05rem !important;font-weight:900 !important}@media (max-width:430px){body .catalog-grid:not(.xl-feed-view):not(.list-view) .btn-stepper{width:30px !important;min-width:30px !important;flex:0 0 30px !important}body .catalog-grid:not(.xl-feed-view):not(.list-view) .stepper-input-wrap{flex:1 1 auto !important;min-width:0 !important}body .catalog-grid:not(.xl-feed-view):not(.list-view) .stepper-unit-tag{font-size:0.55rem !important;padding:1px 2px !important}body .catalog-grid:not(.xl-feed-view):not(.list-view) .min-sale-badge{display:inline-flex !important;flex-wrap:wrap !important;white-space:normal !important;line-height:1.4 !important;gap:2px !important}}}/* v499 owner «طول صورة كمان» + «بالون سعر على صورة كبرو شوي وسرع النبضة»: stage lengthened 2/3, reserved 68px white strip above + 40px white below, product centred, bigger badge top-left in strip never over product, pulse 1.6s */html body .catalog-grid:not(.list-view):not(.xl-feed-view) .product-card .card-hero-image-stage{padding-top:68px !important;padding-bottom:40px !important;box-sizing:border-box !important;background:#fff !important}.catalog-grid:not(.list-view):not(.xl-feed-view) .card-hero-image-stage .product-hero-img{height:100% !important;max-height:100% !important}.catalog-grid:not(.list-view):not(.xl-feed-view) .card-hero-image-stage .synergy-syp-badge{position:absolute !important;top:8px !important;left:8px !important;right:auto !important;z-index:2 !important;white-space:pre !important;line-height:1.25 !important}';
    (document.head || document.documentElement).appendChild(_st);
  } catch (e) {}
  try {
    var _vp = document.querySelector('meta[name="viewport"]');
    if (_vp && _vp.content.indexOf('interactive-widget') === -1) {
      _vp.content += ', interactive-widget=resizes-content';
    }
  } catch (e) {}
  var BUILD = 'synergy-sw-v566';
  window.__synergyBuild = BUILD;
  /* v294: owner 2026-12-22 «وقف موقع خلي بس انا افتحو» —
     site stopped for customers; only rep/admin opens it.
     v299 owner correction: the plain link NEVER opens the
     site, even with a stored rep session. Only the rep link
     secret rep link (?rep=<secret>, hashes only in code;
     plain and ?admin=1 do NOT open) opens it. v307 owner
     2026-12-22 «ما عم يحفظ تسجيل الدخول»: a remembered rep
     session on this device is KEPT and restores/unlocks the
     gate automatically; only a device with no valid stored
     session is asked to log in. The plain link stays stopped
     even on the owner's device.
     No product/price data touched. */
  var _shareOkOuter = false;
  try {
    var _stopParams = new URLSearchParams(window.location.search);
    var _repTok = _stopParams.get('rep') || '';
    var _repSeeds = [[5381, 33], [52711, 31], [9113823, 37],
      [97266353, 39]];
    var _repExpect = [1882893355, 1840725601, 4289341409, 3639770691];
    var _repSecretOk = !!_repTok && _repSeeds.every(
      function (sm, i) {
        var h = sm[0];
        var str = _repTok + '.synergy-rep-v299';
        for (var j = 0; j < str.length; j++) {
          h = (((h * sm[1]) ^ str.charCodeAt(j)) >>> 0);
        }
        return h === _repExpect[i];
      });
    /* v304 root fix (owner 2026-12-22 19:00 «ما فتح»): the
       secret is stripped from the URL on first open, so the
       update button's reload (and any refresh) landed on the
       plain stopped link with no login at all. A tab-scoped
       marker set only after the secret validates keeps THIS
       tab on the rep gate across update/refresh, where the
       remembered session restores; a fresh tab / plain link
       has no marker and stays stopped. */
    var _repTabMarker = false;
    try {
      if (_repSecretOk) {
        window.sessionStorage.setItem(
          'synergy_rep_entry_tab_v1', '1');
      }
      _repTabMarker = window.sessionStorage.getItem(
        'synergy_rep_entry_tab_v1') === '1';
    } catch (e) {}
    /* v317 root fix (owner 2026-12-23 «وقف حتى عندي»): the
       plain link / installed-app icon has no tab marker, so
       the stop gate locked the OWNER out of his own device
       even with a remembered rep session saved on it — the
       v299 «plain never opens» rule defeated «خلي بس انا
       افتحو». A device holding a remembered rep session IS
       the owner's device: it opens (sync layer still
       verifies/restores rep mode, and a dead session is
       cleared there so the next plain open stops again).
       Customers hold no rep session and stay stopped; the
       secret link still bootstraps a new device. */
    var _rememberedRep = false;
    try {
      if (window.localStorage.getItem(
            'synergy_rep_remember_v1') !== '0') {
        var _sessKeys = ['synergy_admin_session',
          'synergy_supabase_admin_session_v1'];
        for (var _ki = 0; _ki < _sessKeys.length; _ki++) {
          var _sess = JSON.parse(window.localStorage
            .getItem(_sessKeys[_ki]) || 'null');
          if (_sess && _sess.access_token && _sess.user &&
              _sess.user.id) { _rememberedRep = true; break; }
        }
      }
    } catch (e) {}
    var _adminEntry = _repSecretOk || _repTabMarker ||
      _rememberedRep;
    if (_adminEntry) {
      /* Strip the secret from the address bar so it does not
         linger on screen or in screenshots; a refresh then
         falls back to the stopped plain link. */
      try {
        _stopParams.delete('rep');
        var _rqs = _stopParams.toString();
        window.history.replaceState(null, '',
          window.location.pathname + (_rqs ? '?' + _rqs : ''));
      } catch (e) {}
    }
    /* Gate stays locked until supabase-sync.js either restores
       the remembered session or a fresh login succeeds. */
    window.__synergyAdminLoginRequired = _adminEntry;
    /* v483 owner 2026-12-29 «خلص الغي المؤقت رابط خلي
       داىم»: the share link is PERMANENT — no time expiry,
       no burn on refresh/leave/order-sent, no device claim.
       The same link opens on any device forever; the token
       is also kept on this device so a plain reopen works.
       Gate unchanged: no rep session + no share link =
       blank page. Server side: supabase_share_permanent
       _v483.sql (nonce never expires, no device check). */
    var _shareClaimKey = 'synergy_share_claim_v443';
    var _shareTok = _stopParams.get('share') || '';
    if (!_shareTok) {
      try {
        _shareTok = window.localStorage.getItem(
          _shareClaimKey) || '';
      } catch (e) {}
    }
    var _shareParts = _shareTok.split('.');
    var _shareLegacy = _shareParts.length === 3;
    var _shareNonce = _shareLegacy ? (_shareParts[1] || '')
      : (_shareParts[0] || '');
    var _shareSig = _shareLegacy ? (_shareParts[2] || '')
      : (_shareParts[1] || '');
    var _shareHash = 5381;
    var _shareStr = (_shareLegacy
      ? (Number(_shareParts[0]) || 0) + '.' : '') + _shareNonce +
      '.c37d5002babc877db75a2fc3';
    for (var _si = 0; _si < _shareStr.length; _si++) {
      _shareHash = (((_shareHash * 33) ^ _shareStr.charCodeAt(_si)) >>> 0);
    }
    /* v333 price protection: server-minted tokens are
       nonce(24 hex).sig(32 hex); the secret lives only in the
       database, so the gate checks format and get_catalog()
       decides. Legacy client-signed tokens still pass the gate
       but the server rejects them (not minted). */
    var _shareServerFormat = /^[0-9a-f]{24}$/.test(_shareNonce) &&
      /^[0-9a-f]{32}$/.test(_shareSig);
    var _shareOk = !!_shareNonce &&
      (_shareParts.length === 2 || _shareLegacy) &&
      (_shareServerFormat || _shareSig === _shareHash.toString(36));
    if (_shareOk) {
      window.__synergyShareToken = _shareTok;
      try {
        window.localStorage.setItem(_shareClaimKey, _shareTok);
      } catch (e) {}
    }
    if (_shareOk) {
      _shareOkOuter = true;
      try {
        /* v442: strip the token from the address bar; it is
           kept on this device and the link stays permanent. */
        _stopParams.delete('share');
        var _qs = _stopParams.toString();
        window.history.replaceState(null, '',
          window.location.pathname + (_qs ? '?' + _qs : '') +
          window.location.hash);
      } catch (e) {}
    }
    var _repWatchdog = null;
    var _siteUnlocked = false;
    /* v322 root fix (owner 2026-12-23 «مابدي يلي عندو نسخة
       قديمة يفتح عندو»): an old cached shell is a complete
       catalog copy already on the device, so no server change
       can reach inside it while it stays offline. Two roots:
       (1) the cloud catalog payload is locked from v322 on
       (see publish transform in supabase-sync.js): every
       product ships blank+hidden with its real fields sealed
       in realV322, which only v322+ normalization restores —
       any older version that comes online and syncs gets an
       empty catalog, and its cache is overwritten empty too;
       (2) from v322 on, a page that learns a newer build is
       deployed (sw.js probe / new worker activation) blanks
       itself and never unlocks, so this generation cannot
       become the next stale opener. Offline current-version
       opens are untouched (probe failure = allow). */
    var _buildNum = Number((BUILD.match(/v(\d+)$/) || [])[1] || 0);
    var _deployedNewer = false;
    var _versionChecked = false;
    var _unlockPending = false;
    var _blankOldVersion = function (newerNum) {
      /* v436 root fix (owner 2026-12-25 19:31 «ليش الموقع
         فجىء بصير ابيض»): rapid deploys v428-v435 while the
         owner's page was open made the new worker activate
         and post SYNERGY_VERSION, and this v322 old-version
         lock blanked his WORKING rep page mid-use (same on
         open: cached old shell + newer deploy = white before
         the login gate). The lock exists for a customer with
         no session reopening a stale shell — never for the
         owner/rep entry and never for a page already
         unlocked. Those keep working; the update button
         glows (sync layer) and applying stays a manual tap.
         Returns true only when it actually blanked. */
      /* v442 root fix (owner 2026-12-25 «رابط المشاركة ما
         عم يفتح عند الزبون»): a valid share link on a cached
         older shell was blanked by this lock before unlock
         (deploys land every few minutes, so newer is almost
         always deployed) and the token was already burned.
         A server-minted share token is positive proof like
         rep entry: it opens, catalog comes fresh via
         get_catalog; plain no-session stays blank. */
      if (_adminEntry || _siteUnlocked || _shareOk) {
        try {
          window.__synergyUpdateReady436 =
            newerNum ? 'v' + newerNum : true;
        } catch (e) {}
        return false;
      }
      _deployedNewer = true;
      _siteUnlocked = false;
      try { document.title = ''; } catch (e) {}
      document.documentElement.classList.add(
        'synergy-site-stopped');
      var _bs = document.createElement('style');
      _bs.textContent =
        'html.synergy-site-stopped,html.synergy-site-stopped body{background:#fff !important}' +
        'html.synergy-site-stopped body>*{display:none !important}';
      (document.head || document.documentElement)
        .appendChild(_bs);
      var _sp2 = document.getElementById('synergyStopPage');
      if (_sp2) _sp2.remove();
      try {
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker.getRegistration('./')
            .then(function (reg) { if (reg) reg.update(); })
            .catch(function () {});
        }
      } catch (e) {}
      return true;
    };
    try {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.addEventListener('message',
          function (event) {
            var d = event && event.data;
            if (!d || d.type !== 'SYNERGY_VERSION') return;
            var n = Number((String(d.version || '')
              .match(/v(\d+)$/) || [])[1] || 0);
            if (n > _buildNum) _blankOldVersion(n);
          });
      }
    } catch (e) {}
    try {
      var _probeDone = false;
      var _probeTimer = setTimeout(function () {
        if (_probeDone) return;
        _probeDone = true;
        _versionChecked = true;
        if ((_shareOk || _unlockPending) && !_deployedNewer) {
          window.__synergyUnlockSite();
        }
      }, 5000);
      fetch('./sw.js?kill=' + Date.now(), { cache: 'no-store' })
        .then(function (r) { return r && r.ok ? r.text() : ''; })
        .then(function (text) {
          if (_probeDone) return;
          _probeDone = true;
          clearTimeout(_probeTimer);
          _versionChecked = true;
          var m = String(text || '')
            .match(/VERSION\s*=\s*'synergy-sw-v(\d+)'/);
          if (m && Number(m[1]) > _buildNum &&
              _blankOldVersion(Number(m[1]))) {
            return;
          }
          if ((_shareOk || _unlockPending) && !_deployedNewer) {
            window.__synergyUnlockSite();
          }
        })
        .catch(function () {
          if (_probeDone) return;
          _probeDone = true;
          clearTimeout(_probeTimer);
          _versionChecked = true;
          if ((_shareOk || _unlockPending) && !_deployedNewer) {
            window.__synergyUnlockSite();
          }
        });
    } catch (e) { _versionChecked = true; }
    var _applyStop = function () {
      document.documentElement.classList.add('synergy-site-stopped');
      var _stopStyle = document.createElement('style');
      /* v318 owner 2026-12-23 «ما يفتح عند الزبائن بنوب بلا
         شاشة»: a customer with no rep session and no valid
         share link gets a completely blank page — no logo,
         no text, no stop screen. Rep entry keeps its gate. */
      if (!_adminEntry) { try { document.title = 'الكتالوج'; } catch (e) {} }
      _stopStyle.textContent =
        'html.synergy-site-stopped body>*:not(#synergyStopPage):not(#synergyRepOverlay){display:none !important}' +
        '#synergyRepOverlay{z-index:2147483647 !important}' +
        (_adminEntry
          ? '#synergyStopPage{position:fixed;inset:0;z-index:2147483646;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#0b3d2e;color:#fff;font-family:system-ui,sans-serif;text-align:center;padding:24px;box-sizing:border-box}'
          : 'html.synergy-site-stopped,html.synergy-site-stopped body{background:#fff !important}' +
            /* v566 owner 2027-01-02 «غيرو» (Grok suggestion):
               private-catalog message instead of total blank,
               no phone number, no name/logo. */
            '#synergyStopPage{position:fixed;inset:0;z-index:2147483646;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#fff;color:#0b3d2e;font-family:system-ui,sans-serif;text-align:center;padding:24px;box-sizing:border-box}') +
        '#synergyStopPage .s-logo{width:84px;height:84px;border-radius:24px;background:#fff;color:#0b3d2e;font-size:52px;font-weight:900;display:flex;align-items:center;justify-content:center}' +
        '#synergyStopPage h1{margin:0;font-size:1.6rem}' +
        '#synergyStopPage p{margin:0;font-size:1rem;opacity:.9;line-height:1.8}';
      (document.head || document.documentElement).appendChild(_stopStyle);
      var _showStop = function () {
        /* v310 root fix (owner 2026-12-22): unlock can run
           before DOMContentLoaded (remembered session restores
           while the page is still parsing); this deferred
           _showStop then appended the «عم يفتح» gate AFTER the
           unlock removed it, leaving it stuck over a working
           catalog/rep mode. Never show the gate once unlocked. */
        if (_siteUnlocked || !document.body ||
            document.getElementById('synergyStopPage')) return;
        var _d = document.createElement('div');
        _d.id = 'synergyStopPage';
        _d.setAttribute('dir', 'rtl');
        /* v301: on the secret rep entry the stop page is only
           the gate behind the login panel; saying «متوقف»
           made the owner think the link failed while the
           716KB sync layer was still loading on a weak net.
           Show login-loading instead, and if the panel has
           not appeared in 15s offer the SW-exempt rescue
           page (secret kept only in memory for this button). */
        _d.innerHTML = _adminEntry
          ? '<h1>دخول المندوب</h1><p>عم يفتح… لحظة</p>' +
            '<button type="button" id="synergyRepRepair" ' +
            'style="background:#16a34a;color:#fff;' +
            'border:0;border-radius:12px;padding:14px 26px;' +
            'font-size:1.05rem;font-weight:900;cursor:pointer">' +
            '🆘 ما فتح؟ اكبس: إلغاء تسجيل + مسح كاش + فتح</button>'
          : '<h1>هاد الكتالوج خاص</h1>' +
            '<p>اطلب رابط المشاركة من المندوب لتقدر تشوف المواد وتطلب</p>';
        if (_adminEntry) {
          /* v309 root fix (owner 2026-12-22 «ما فتح»): the gate
             covers the whole page incl. the update button, and
             the rescue button used to stay hidden for 8s and
             only get its click handler inside the watchdog's
             second-failure branch — a stuck gate («عم يفتح»
             over v307 while v308 deploy had not landed) left
             no way out. The rescue button is now visible and
             bound from the first paint, single source for the
             manual tap and the watchdog: fix.html is SW-exempt
             and always fresh, tab marker survives it. */
          var _goRepair = function () {
            window.location.replace('./fix.html?r=' +
              Date.now() + (_repTok
                ? '&rep=' + encodeURIComponent(_repTok) : ''));
          };
          var _rb0 = _d.querySelector('#synergyRepRepair');
          if (_rb0) _rb0.addEventListener('click', _goRepair);
          _repWatchdog = setTimeout(function () {
            /* v308 root fix (owner 2026-12-22 «ما فتح» after
               v307): v307 auto-restores the remembered session
               and unlocks immediately, so the login panel is
               legitimately closed by the time this watchdog
               fires — it mistook success for a stuck gate and
               kicked the owner to fix.html 8s after opening.
               Rescue only while the gate is still locked. */
            if (!window.__synergyAdminLoginRequired ||
                !document.getElementById('synergyStopPage')) return;
            var ov = document.getElementById('synergyRepOverlay');
            if (ov && ov.classList.contains('active')) return;
            /* v304: do not leave the owner staring at «عم
               يفتح» when the sync layer is stale/mixed and the
               login panel never appears. Rescue once via the
               SW-exempt fix.html (tab marker survives it, the
               secret is passed when this load still has it);
               a second failure shows the manual button instead
               of looping. */
            var lastRescue = 0;
            try {
              lastRescue = Number(window.sessionStorage.getItem(
                'synergy_rep_rescue_at') || 0);
            } catch (e) {}
            if (Date.now() - lastRescue > 120000) {
              try {
                window.sessionStorage.setItem(
                  'synergy_rep_rescue_at', String(Date.now()));
              } catch (e) {}
              _goRepair();
              return;
            }
            /* Second failure: no auto-loop; the rescue button
               is already visible and bound (v309). */
          }, 8000);
        }
        document.body.appendChild(_d);
      };
      if (document.body) _showStop();
      else document.addEventListener('DOMContentLoaded', _showStop);
    };
    window.__synergyUnlockSite = function () {
      if (_deployedNewer) { _blankOldVersion(); return; }
      if (!_versionChecked) { _unlockPending = true; return; }
      _unlockPending = false;
      _siteUnlocked = true;
      window.__synergyAdminLoginRequired = false;
      if (_repWatchdog) {
        clearTimeout(_repWatchdog);
        _repWatchdog = null;
      }
      document.documentElement.classList.remove(
        'synergy-site-stopped');
      var _sp = document.getElementById('synergyStopPage');
      if (_sp) _sp.remove();
    };
    if (_shareOk) {
      /* v322: hold the blank gate until the deployed-version
         probe settles (unlock fires from the probe above), so
         a superseded share page never flashes the catalog. */
      if (!_versionChecked) _applyStop();
      else if (!_deployedNewer) window.__synergyUnlockSite();
      /* v305: no time expiry — only refresh/leave burns it. */
      window.addEventListener('pageshow', function (e) {
        if (e && e.persisted && !_siteUnlocked) _applyStop();
        else if (e && e.persisted) document.documentElement.classList.remove('synergy-site-stopped');
      });
    }
    else if (_adminEntry) {
      /* v319 root fix (owner 2026-12-23 «فتح موقع بدون تسجيل
         دخول»): v317 unlocked the catalog immediately on any
         device merely HOLDING a stored session token — before
         any verification, even a dead/forged one — so the site
         opened with no login at all. A stored token is not a
         login: the gate now stays up on the owner's device too
         until the sync layer VERIFIES the session against the
         server (or a fresh login succeeds); only then does it
         lift. Dead session -> login panel; customer with no
         session and no share link -> blank page (v318). */
      _applyStop();
      /* v311 root fix (owner 2026-12-22): the gate covered the
         update button while the deployed shell was still v309,
         and unlock depended solely on the sync layer calling
         __synergyUnlockSite — a stale/mixed sync layer that
         restored rep mode behind the gate never lifted it.
         Independent poll: once the sync layer reports a logged-in
         rep session, lift the gate here. */
      var _gatePoll = setInterval(function () {
        if (_siteUnlocked) { clearInterval(_gatePoll); return; }
        try {
          var rl = window.__synergyRepLogin;
          /* v323 root fix (owner 2026-12-23 «ما فتحو الموقع
             اوف لاين على تاب»): v319 required server
             verification before ANY unlock, so a remembered
             rep tablet offline could never open — verify
             cannot run without net. Online still requires
             verification (stored token alone never opens);
             offline, a remembered rep session on this device
             (only ever stored after a verified login) opens
             locally. Customers hold no session: still blank. */
          if (rl && ((rl.isVerified && rl.isVerified()) ||
              (!navigator.onLine && rl.isOfflineTrusted &&
               rl.isOfflineTrusted()))) {
            clearInterval(_gatePoll);
            window.__synergyUnlockSite();
          }
        } catch (e) {}
      }, 500);
      /* v312: poll while gate locked, no 60s expiry */
    }
    else _applyStop();
  } catch (e) {
    /* v320 fail-closed (owner 2026-12-23: plain link opened
       the catalog on a device with no session): any error in
       the gate above used to be swallowed here and the
       catalog rendered ungated. Only a validated share link
       may open without login; on any gate error, blank. */
    if (!_shareOkOuter) {
      try {
        document.documentElement.classList.add(
          'synergy-site-stopped');
        document.title = '';
        var _fs = document.createElement('style');
        _fs.textContent =
          'html.synergy-site-stopped,html.synergy-site-stopped body{background:#fff !important}' +
          'html.synergy-site-stopped body>*{display:none !important}';
        (document.head || document.documentElement)
          .appendChild(_fs);
      } catch (_) {}
    }
  }
  /* v449: assert the owner's 14300 (2026-12-27) before the
     template reads the stored rate, only when no published
     rate was ever applied on this device. A deliberate button
     edit (manual v9) or a rateVersion>=8 published rate is
     the single source and is never reset to a hardcoded
     value — that reset reverted 14300 to 14600. */
  try {
    window.localStorage.removeItem('synergy_rate_manual_v8');
    window.localStorage.removeItem('synergy_rate_manual_v7');
    window.localStorage.removeItem('synergy_rate_manual_v6');
    if (!window.localStorage.getItem('synergy_rate_manual_v9') &&
        Number(window.localStorage.getItem(
          'synergy_rate_version_applied') || 0) < 8) {
      window.localStorage.setItem('synergy_exchange_rate_val', '14300');
    }
  } catch (e) {}

  /* v71: never hang silently. Capture any JS error and show it
     on screen in the placeholder (owner stuck with no clue). */
  window.__synergyErrors = [];
  try {
    window.addEventListener('error', function (e) {
      try {
        var msg = (e && (e.message || (e.error && e.error.message))) || 'خطأ غير معروف';
        window.__synergyErrors.push(String(msg));
        var hint = document.getElementById('initialBrowserHintBox');
        if (hint && !document.querySelector('.product-card')) {
          hint.innerHTML =
            '<div style="font-weight:900;font-size:1.05rem;margin-bottom:8px">صار خطأ بالتحميل</div>' +
            '<div style="font-size:.85rem;line-height:1.7;direction:ltr;text-align:left;word-break:break-word">' +
            String(msg).replace(/</g, '&lt;') + '</div>' +
            '<div style="font-size:.85rem;margin-top:8px">ابعت صورة هالشاشة لعيسى.</div>';
        }
      } catch (_) {}
    });
    window.addEventListener('unhandledrejection', function (e) {
      try { window.__synergyErrors.push(String(e && e.reason && e.reason.message || e && e.reason || 'rejection')); } catch (_) {}
    });
  } catch (_) {}

  /* v70 decisive CDN block (owner still stuck 2026-12-18 after
     fix.html: original «استعادة النسخة الأصلية» placeholder and
     old brand name = DOMContentLoaded never fired = parser still
     blocked on the unused jsdelivr Supabase bundle; removing the
     script node via MutationObserver does not stop a
     parser-inserted script fetch). This loader runs in <head>
     BEFORE that tag is parsed, so write a CSP meta now: external
     scripts are refused instantly by the browser and parsing
     continues straight to the embedded catalog. Only script-src
     is restricted: same-origin + inline + blob workers keep
     working; images/fonts/connections are untouched. */
  try {
    if (document.readyState === 'loading' && document.write) {
      document.write('<meta http-equiv="Content-Security-Policy" ' +
        'content="script-src \'self\' \'unsafe-inline\' blob:; ' +
        'worker-src \'self\' blob:">');
    }
  } catch (_) {}

  /* Catalog-cache keys that are safe to wipe when repairing a
     stuck device: regenerable catalog copies only. Rep session,
     cart, order log, hidden ids and settings are NOT in here. */
  var CATALOG_CACHE_KEYS = [
    'synergy_cloud_catalog_cache_v1',
    'synergy_cloud_catalog_stamp_v1',
    'synergy_custom_products_v10',
    'synergy_custom_products_backup_v1',
    'synergy_products_saved_at_v1',
    'synergy_catalog_build_id_v1'
  ];
  window.__synergyClearCatalogCache = function () {
    CATALOG_CACHE_KEYS.forEach(function (k) {
      try { window.localStorage.removeItem(k); } catch (_) {}
    });
  };

  /* NO auto-reload at all (owner 2026-12-17: «حتى بدون مواد
     ما بدي أحدث»): auto-reload is always blocked, empty cart
     or not, idle or not. Kept as a named guard so any future
     code asking gets «blocked». Manual rep update unaffected. */
  window.__synergyAutoReloadBlocked = function () { return true; };

  /* NO-HANG guard (owner photo 2026-12-18: site stuck on
     «جارٍ تحضير الكتالوج واستعادة النسخة الأصلية…» on his
     phone in Syria while it opened fine from the cloud).
     Diagnosis: the shell loads a parser-blocking Supabase
     JS bundle from cdn.jsdelivr.net before its inline
     catalog script. That bundle is unused — the inline
     catalog_data branch reads a config name that is never
     set, and supabase-sync.js talks REST directly — but a
     slow/blocked CDN still freezes parsing before any
     product renders, and DOMContentLoaded never fires.
     Defences, smallest first:
     1. Neutralise that script element the moment the
        parser inserts it (type=text/plain + remove), so
        parsing continues to the embedded catalog.
     2. Register the service worker from <head> instead of
        waiting for supabase-sync.js at the end of <body>:
        sw.js answers the unused CDN script with an empty
        stub instantly and bounds shell fetches, so even a
        page that starts blocked installs the fix and the
        next manual open cannot hang the same way.
     3. Watchdog: if the placeholder is still up after 8s
        with no cards, swap it for a clear manual retry
        (never an automatic reload). */
  try {
    var killUnusedCdn = function (node) {
      try {
        if (!node || node.tagName !== 'SCRIPT') return false;
        var src = node.getAttribute('src') || '';
        if (src.indexOf('cdn.jsdelivr.net') === -1 ||
            src.indexOf('@supabase/supabase-js') === -1) return false;
        node.type = 'text/plain';
        node.removeAttribute('src');
        if (node.parentNode) node.parentNode.removeChild(node);
        return true;
      } catch (_) { return false; }
    };
    var scanForCdn = function () {
      try {
        document.querySelectorAll('script[src]').forEach(killUnusedCdn);
      } catch (_) {}
    };
    scanForCdn();
    if (window.MutationObserver && document.documentElement) {
      var cdnObserver = new MutationObserver(function (records) {
        records.forEach(function (record) {
          record.addedNodes.forEach(function (node) {
            if (killUnusedCdn(node)) return;
            if (node.querySelectorAll) {
              node.querySelectorAll('script[src]').forEach(killUnusedCdn);
            }
          });
        });
      });
      cdnObserver.observe(document.documentElement,
        { childList: true, subtree: true });
      var stopCdnWatch = function () {
        try { cdnObserver.disconnect(); } catch (_) {}
      };
      document.addEventListener('DOMContentLoaded', stopCdnWatch);
      window.setTimeout(stopCdnWatch, 20000);
    }
  } catch (_) {}
  try {
    if ('serviceWorker' in navigator &&
        /^https?:$/.test(window.location.protocol)) {
      navigator.serviceWorker
        .register('./sw.js?v=' + BUILD, { scope: './', updateViaCache: 'none' })
        .then(function (reg) {
          /* v187: explicit update check every open so a stuck
             old shell (v80 report) converges next open online.
             No reload is forced. */
          try { if (reg) reg.update(); } catch (_) {}
        })
        .catch(function () { /* offline is an enhancement */ });
    }
  } catch (_) {}
  try {
    window.setTimeout(function () {
      try {
        var hint = document.getElementById('initialBrowserHintBox');
        if (!hint) return;
        if (document.querySelector('.product-card')) return;
        scanForCdn();
        hint.innerHTML =
          '<div style="font-weight:900;font-size:1.05rem;margin-bottom:8px">' +
          'المواد تأخرت بالظهور</div>' +
          '<div style="font-size:.88rem;line-height:1.7;margin-bottom:12px">' +
          'اكبس الزر: بيمسح نسخة الكتالوج العالقة بس (جلستك وسلتك وسجلك ما بينمسّوا) وبيعرض المواد.</div>' +
          '<button type="button" id="synergyRepairBtn" ' +
          'style="background:#16a34a;color:#fff;border:0;border-radius:12px;' +
          'padding:14px 26px;font-size:1.05rem;font-weight:900;cursor:pointer">' +
          'إصلاح وعرض المواد</button>';
        var rb = document.getElementById('synergyRepairBtn');
        if (rb) rb.addEventListener('click', function () {
          /* v280 root fix: this button must NOT repair from
             inside the stuck shell. A stuck phone runs an
             old cached copy of this very file (cache-first),
             so any in-page wipe logic — 400ms in the old
             copy, bounded waits in v279 — may never be the
             version that runs, and its reopen navigation is
             intercepted by the still-registered old worker
             (ignoreSearch eats ?fix=, the 1.2s race loses
             against a heavy page, the stuck shell returns).
             fix.html is exempt from SW interception since
             v69, so it is always fetched fresh: hand over
             to it as the single rescue source. It unregisters,
             verifies no registration remains, wipes shell
             caches (images kept, cart/session/log untouched)
             and only then navigates back. */
          rb.disabled = true;
          rb.textContent = 'عم نصلّح…';
          window.location.replace('./fix.html?r=' + Date.now());
        });
      } catch (_) {}
    }, 8000);
  } catch (_) {}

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
    if (themeChoice === 'light') {
      /* v197: light choice must actually apply next open — the
         shell body ships with dark-theme hardcoded, so remove it
         as soon as body exists, with a light background from the
         first frame (no dark flash). Dark default untouched.
         v252 root fix: the light body background is scoped to
         body:not(.dark-theme) so toggling to dark in the same
         session is not stuck on the injected light background
         (welcome strip was cream with unreadable pale text). */
      var ls = document.createElement('style');
      ls.id = 'synergyLightChoiceStyle';
      ls.textContent =
        'html{background:#f8fafc}' +
        'html body:not(.dark-theme){background:#f8fafc}';
      (document.head || document.documentElement).appendChild(ls);
      var applyLight = function () {
        try {
          if (window.__synergyThemeChoice === 'light' && document.body) {
            document.body.classList.remove('dark-theme');
          }
        } catch (_) {}
      };
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', applyLight);
      } else { applyLight(); }
    }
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

  /* v500/v501 owner «الغي اسم سينرجي من موقع بشكل كامل» + «لا رابط
     ولا شعار»: no brand name, logo or brand link on any visible
     surface. Shell lives in a zip, so scrub here at the source:
     DOM text (incl. late-built theme button «برتقالي سينرجي»),
     canvas-drawn story/WhatsApp-preview/invoice text, share and
     wa.me text. Neutral «الكتالوج» only. Rep share link itself
     stays (functional, rep-only, customer never sees it). */
  try {
    var _scrub501 = function (s) {
      if (typeof s !== 'string' || s.indexOf('سينرجي') === -1) return s;
      return s
        /* v515: «كتالوج سينرجي (للتوزيع)» must collapse to the one
           neutral word, not «كتالوج الكتالوج» (welcome banner,
           share titles). Split-node case handled in _scrubNode501. */
        .replace(/لكتالوج سينرجي(?: للتوزيع)?/g, 'للكتالوج')
        .replace(/كتالوج سينرجي(?: للتوزيع)?/g, 'الكتالوج')
        .replace(/شكراً لتعاملكم مع سينرجي للتوزيع/g, 'شكراً لتعاملكم معنا')
        .replace(/برتقالي سينرجي/g, 'برتقالي')
        .replace(/\s*•\s*سينرجي(?![\u0600-\u06FF])/g, '')
        .replace(/سينرجي للتوزيع/g, 'الكتالوج')
        .replace(/سينرجي/g, 'الكتالوج');
    };
    /* Canvas: story + WhatsApp preview + invoice draw brand text
       with fillText; scrub at draw time so no generated image
       can carry the name. */
    if (window.CanvasRenderingContext2D) {
      ['fillText', 'strokeText'].forEach(function (m) {
        var orig = CanvasRenderingContext2D.prototype[m];
        if (orig && !orig.__scrub501) {
          var wrapped = function (text) {
            var args = Array.prototype.slice.call(arguments);
            args[0] = _scrub501(String(text == null ? '' : text));
            return orig.apply(this, args);
          };
          wrapped.__scrub501 = true;
          CanvasRenderingContext2D.prototype[m] = wrapped;
        }
      });
    }
    /* Share sheet + wa.me text built by shell strings. */
    if (navigator.share && !navigator.share.__scrub501) {
      var _share = navigator.share.bind(navigator);
      var _shareWrapped = function (data) {
        if (data) {
          data = Object.assign({}, data);
          if (data.title) data.title = _scrub501(String(data.title));
          if (data.text) data.text = _scrub501(String(data.text));
        }
        return _share(data);
      };
      _shareWrapped.__scrub501 = true;
      try { navigator.share = _shareWrapped; } catch (_) {}
    }
    if (window.open && !window.open.__scrub501) {
      var _open = window.open.bind(window);
      var _openWrapped = function (url) {
        var args = Array.prototype.slice.call(arguments);
        try {
          if (typeof url === 'string' && url.indexOf('text=') !== -1) {
            var u = new URL(url, location.href);
            var t = u.searchParams.get('text');
            if (t && t.indexOf('سينرجي') !== -1) {
              u.searchParams.set('text', _scrub501(t));
              args[0] = u.toString();
            }
          }
        } catch (_) {}
        return _open.apply(null, args);
      };
      _openWrapped.__scrub501 = true;
      window.open = _openWrapped;
    }
    document.title = 'الكتالوج';
    var _logoCss = document.createElement('style');
    _logoCss.textContent = '.brand-logo-icon,#synergyStopPage .s-logo{display:none !important}';
    document.head.appendChild(_logoCss);
    var _scrubNode501 = function (root) {
      if (!root) return;
      if (root.nodeType === 3) {
        if (root.textContent.indexOf('سينرجي') !== -1) {
          root.textContent = _scrub501(root.textContent);
        }
        return;
      }
      if (root.nodeType !== 1) return;
      if (root.classList && root.classList.contains('brand-logo-icon')) {
        root.remove();
        return;
      }
      ['title', 'aria-label', 'placeholder', 'alt'].forEach(function (a) {
        var v = root.getAttribute && root.getAttribute(a);
        if (v && v.indexOf('سينرجي') !== -1) root.setAttribute(a, _scrub501(v));
      });
      var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      var n, prevText = '';
      while ((n = walker.nextNode())) {
        if (n.textContent.indexOf('سينرجي') !== -1) {
          /* v515: welcome banner splits «في كتالوج » and the brand
             into separate text nodes (<strong>), so per-node scrub
             produced «كتالوج الكتالوج». If the previous text node
             already ends with «كتالوج» and this node is only the
             brand, drop it instead of repeating the word. */
          if (/^\s*سينرجي(?: للتوزيع)?\s*$/.test(n.textContent) &&
              /كتالوج\s*$/.test(prevText)) {
            n.textContent = '';
          } else {
            n.textContent = _scrub501(n.textContent);
          }
        }
        if (n.textContent.trim()) prevText = n.textContent;
      }
      root.querySelectorAll && root.querySelectorAll('.brand-logo-icon').forEach(function (el) { el.remove(); });
    };
    var rename = function () {
      document.title = 'الكتالوج';
      _scrubNode501(document.body);
      document.querySelectorAll('meta[name="description"],meta[property^="og:"],meta[name^="twitter:"]').forEach(function (el) {
        var c = el.getAttribute('content') || '';
        if (/سينرجي|essa332211|icon-512/.test(c)) el.remove();
      });
      document.querySelectorAll('link[rel="canonical"],link[rel="icon"],link[rel="apple-touch-icon"]').forEach(function (el) { el.remove(); });
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', rename);
    } else { rename(); }
    window.setTimeout(rename, 1500);
    /* Late-built surfaces (theme picker, story modal, dialogs)
       get scrubbed as they appear. */
    var _mo501 = new MutationObserver(function (muts) {
      muts.forEach(function (mu) {
        if (mu.type === 'characterData') _scrubNode501(mu.target);
        mu.addedNodes && mu.addedNodes.forEach(_scrubNode501);
      });
    });
    var _startMo501 = function () {
      if (document.body) {
        _mo501.observe(document.body, { childList: true, subtree: true, characterData: true });
      }
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', _startMo501);
    } else { _startMo501(); }
  } catch (_) {}

  var SB_URL = 'https://bxnthcgjqmfsbclgnohc.supabase.co';
  var SB_KEY = 'sb_publishable_Uz4sLkMCZQACedWAHDoTmg_rSTxwt1e';
  /* v192 single source: balloon product images live as files in the
     published catalog (assets/images/*-balloon.webp since v174).
     Cloud/local copies may still carry old image fields; migrate the
     product data itself at ingestion so card, story, promo and the
     next rep publish all use the same image. No DOM override.
     v247 owner approved preview 2026-12-21: the three Castania
     170g tins were the only visible products with no image. Their
     chosen files (mixed kernels = red 2B) already live in the repo
     as product-images/*.webp.b64.txt; fetched once, SW-cached
     cache-first (isHdImageB64), set on the product data itself so
     card/story/cart share one image, and a rep publish uploads the
     data URI to storage, making it permanent in the cloud. */
  var BALLOON_IMAGES = {
    '1796647229002_1': 'assets/images/mentos-jar32-balloon.webp',
    '1796647101160': 'assets/images/mentos-jar50-balloon.webp',
    '133_0': 'assets/images/mentos-nano10-mint-balloon.webp',
    '1795182409000': 'assets/images/mentos-nano10-bubble-balloon.webp',
    '1795182471283': 'assets/images/mentos-nano10-strawberry-balloon.webp'
  };
  var CASTANIA_B64 = {
    '1797135223045': 'castania-pistachios-tin-170g',
    '1797135223046': 'castania-mixed-kernels-tin-170g-red',
    '1797135223047': 'castania-cashews-tin-170g'
  };
  var castaniaCache = {};
  var castaniaBusy = false;
  function applyCastaniaImages(products) {
    if (!Array.isArray(products) || castaniaBusy) return;
    var targets = products.filter(function (p) {
      return p && CASTANIA_B64[String(p.id)] && !p.image;
    });
    if (!targets.length) return;
    castaniaBusy = true;
    Promise.all(targets.map(function (p) {
      var name = CASTANIA_B64[String(p.id)];
      if (castaniaCache[name]) {
        p.image = castaniaCache[name];
        return Promise.resolve(true);
      }
      return fetch('https://raw.githubusercontent.com/' +
        'synergy-syria/synergy/main/product-images/' + name +
        '.webp.b64.txt')
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.text();
        })
        .then(function (txt) {
          var b64 = String(txt || '').replace(/\s+/g, '');
          if (!/^[A-Za-z0-9+/=]+$/.test(b64)) return false;
          castaniaCache[name] =
            'data:image/webp;base64,' + b64;
          p.image = castaniaCache[name];
          return true;
        })
        .catch(function () { return false; });
    })).then(function (results) {
      castaniaBusy = false;
      if (results.some(Boolean)) {
        try {
          if (typeof renderCatalog === 'function') renderCatalog();
        } catch (_) {}
      }
    });
  }
  window.__synergyApplyCastaniaImages = applyCastaniaImages;
  /* Live-sync may replace the products array with image-less cloud
     copies; re-check lightly and re-apply from cache/SW. */
  window.setInterval(function () {
    try {
      if (typeof currentProducts !== 'undefined' &&
          Array.isArray(currentProducts)) {
        applyCastaniaImages(currentProducts);
      }
    } catch (_) {}
  }, 3000);
  /* v251 owner 2026-12-21: «افصل الدافيدوف وتشيبو عن سكاكر
     الكوبيكو». Davidoff (5), Tchibo (4) and Copico candies (4)
     all sat under the single brand «قهوة ومشروبات» in the cloud
     catalog, so the companies grid mixed coffee jars with candy.
     Split at the single data-normalization source every catalog
     path already runs (cloud fetch, cache, embedded template,
     live-sync replacement): brand is re-derived from the product
     name prefix only while it still says «قهوة ومشروبات», so a
     future manual reclassification is never overridden. A rep
     publish then stores the split brands in the cloud itself.
     Names/prices/packs/visibility untouched; the two remaining
     «قهوة ومشروبات» items (sugar-free coffee candy, Oatly) stay. */
  /* v510 owner «ادمج دافيدوف وتشيبو»: one coffee section
     «قهوة» for Tchibo + Davidoff; Kopiko is coffee candy,
     not drinking coffee, and stays «سكاكر كوبيكو» apart. */
  var COFFEE_BRAND_SPLIT = [
    [/^تشيبو\s*\//, 'قهوة'],
    [/^دافيدوف\s*\//, 'قهوة'],
    [/^كوبيكو\s*\//, 'سكاكر كوبيكو'],
    /* v514: oat-milk barista joins the coffee section. */
    [/حليب شوفان|أوتلي/, 'قهوة']
  ];
  window.__synergyMigrateBalloonImages = function (products) {
    var changed = false;
    if (!Array.isArray(products)) return false;
    products.forEach(function (prod) {
      if (!prod) return;
      /* v259 owner 2026-12-21: «الغي بالونات .. وصل حديثا..».
         Delete the badge from the product data itself at the
         single normalization source every catalog path runs
         (cloud fetch, cache, embedded template, live-sync,
         publish), so no card/lightbox element is ever built
         for it and a rep publish stores the deletion in the
         cloud. Other offer badges are untouched. */
      if (prod.offerBadge &&
          /وصل\s+حديث/.test(String(prod.offerBadge))) {
        delete prod.offerBadge;
        delete prod.offerStyle;
        changed = true;
      }
      if (prod.brand === 'قهوة ومشروبات' && prod.name) {
        for (var i = 0; i < COFFEE_BRAND_SPLIT.length; i++) {
          if (COFFEE_BRAND_SPLIT[i][0].test(prod.name)) {
            prod.brand = COFFEE_BRAND_SPLIT[i][1];
            changed = true;
            break;
          }
        }
      }
      var img = BALLOON_IMAGES[String(prod.id)];
      if (!img) return;
      /* v477: a rep-published server image (storage URL or a
         fresh data: upload pending publish) is the single
         source of truth and beats the bundle balloon file;
         the bundle only fills empty/bundle-asset slots. */
      var repImg477 = function (v) {
        return typeof v === 'string' && v &&
          v.indexOf('assets/') !== 0;
      };
      if (!repImg477(prod.image) && prod.image !== img) {
        prod.image = img; changed = true;
      }
      if (prod.flavorImages && typeof prod.flavorImages === 'object') {
        Object.keys(prod.flavorImages).forEach(function (f) {
          if (!repImg477(prod.flavorImages[f]) &&
              prod.flavorImages[f] !== img) {
            prod.flavorImages[f] = img; changed = true;
          }
        });
      }
    });
    return changed;
  };
  var CACHE_KEY = 'synergy_cloud_catalog_cache_v1';
  var STAMP_KEY = 'synergy_cloud_catalog_stamp_v1';

  /* Raw products JSON of the cache as read/written, so writeCache
     can skip an identical rewrite without re-serializing the
     cached copy. Null when there is no usable cache. */
  var cachedProductsJson = null;

  /* Single visibility-normalization source (v291): every catalog
     entry path (cloud fetch, device cache, live sync, embedded
     fallback via supabase-sync) runs this, so all devices agree
     even while the cloud flag lags. A later rep publish writes
     the normalized flags back to the cloud.
     - داريلو hidden by owner 2026-12-17 (cloud flag still false).
     - إيتي بسكويت سادة بالحليب 200غ shown by owner 2026-12-22
       («وصلتنا بسكوت سادة» / «اي معناتاة بس اظهار»); cloud
       flag still true.
     - v447: إيتي كراكس أصابع مملحة 32غ (المالح) force-hide
       REMOVED at the root: owner pressed «👁️ إظهار» 2026-12-27
       and every normalize/publish re-hid id 38, so unhide could
       never stick. Its visibility now follows the cloud flag
       and the rep toggle only, like every other product.
       Nothing else is force-shown/hidden. */
  /* v509 owner «ماعجبني الاكثر شراء» + «لاقي ترتيب يخدم
     هدفنا» + «وادمج سمينت مع مينتوس» + «وتشبا شوبس علكة
     ومصاص مع مينتوس»: shelf order that makes the customer
     order more, replacing strict most-bought (v503/v505) at
     the root — one ordering owner, old function deleted.
     Company head stays Mentos (now including سمينت and Chupa
     Chups gum/lollipop, merged in normalize below) then ETI,
     pet food last. Inside a company whole families adjacent
     so the customer sees the full assortment and adds
     sisters, family order by hero strength + family breadth
     with a price-tier variety penalty so expensive/cheap
     families do not cluster.
     v511 owner «يلي نفس مادة غير نكهات حطون ورا بعض مو
     كل وحدة بديرة»: the v509 hero row pulled the best
     flavour of up to 3 families away from its sisters, and
     in-family price-tier alternation scattered same-product
     flavours — both deleted at the root. The hero now stays
     first inside its own flavour block, and inside a family
     items group by product stem (name minus flavour/size)
     so every flavour of one product sits directly behind
     the next, never split by another product.
     get_top_products rank is a signal inside the score, not
     a strict ruler; unranked keep the prior sales order.
     Hidden last in their company, never shown. */
  window.__synergyShelfOrder509 = function (products, rank) {
    if (!Array.isArray(products)) return products;
    rank = rank || {};
    var score509 = function (p) {
      var r = rank[String(p && p.id)];
      return r == null ? 0 : Math.max(1, 36 - r);
    };
    var price509 = function (p) {
      var v = Number(p && (p.customBoxPriceUSD || p.boxUSD)) || 0;
      if (!(v > 0)) {
        v = (Number(p && p.unitPriceUSD) || 0) *
          (Number(p && p.customBoxQty) || 1);
      }
      return v;
    };
    var tier509 = function (v) {
      return v > 0 && v < 7 ? 0 : (v <= 12 ? 1 : 2);
    };
    var family509 = function (p) {
      var b = String((p && p.brand) || '');
      var n = String((p && p.name) || '');
      /* v518 owner «رتب علك مطربان ناح بعض»: jar gum is one
         family first — nano/3D/smint/chupa wording in a jar
         name used to pull it into those families and split
         the jars. Size blocks inside keep 10/32/50 together. */
      if (/علك/.test(n) && /مرطبان|مطربان/.test(n)) return 'jar';
      if (/سمينت|Smint/i.test(n)) return 'smint';
      if (/تشوبا|Chupa/i.test(n) && /علكة|بابل/.test(n)) {
        return 'chupa-gum';
      }
      if (/تشوبا|Chupa/i.test(n) && /مصاص/.test(n)) {
        return 'chupa-lollipop';
      }
      if (b === 'ETI') {
        if (/بوب كيك/.test(n)) return 'pop';
        /* v538 owner «الاصناف اللي بيشبهوا بعض نح بعض»:
           combo + wanted are the same chocolate-bar shelf. */
        if (/كومبو|وانتد/.test(n)) return 'bars';
        if (/كراكس/.test(n)) return 'crax';
        if (/أديكتو/.test(n)) return 'addicto';
        if (/ويف أب/.test(n)) return 'wave';
        if (/غونغ/.test(n)) return 'gong';
        if (/باف/.test(n)) return 'puff';
        /* v514: digestive/nero ARE biscuits — own families let
           gong land between biscuit blocks. One biscuit family. */
        if (/دايجستيف|نيرو/.test(n)) return 'biscuit';
        if (/داريلو/.test(n)) return 'darilo';
        return 'biscuit';
      }
      if (b === 'Mentos') {
        /* v514: pure-fresh (with or without نانو in the name)
           is one nano family — the smint tin landed between
           its flavours when they split across families. */
        if (/بيور فريش|نانو/.test(n)) return 'nano';
        if (/3D|٣د/i.test(n)) return '3d';
        if (/مرطبان|مطربان/.test(n)) return 'jar';
        if (/وايت|فليب توب/.test(n)) return 'white';
        if (/آيس|ايس/.test(n)) return 'ice';
        if (/حلوى/.test(n)) return 'candy';
        if (/بلاست/.test(n)) return 'blast';
        if (/ستاند/.test(n)) return 'stand';
        return 'nano';
      }
      if (b === 'Chupa Chups') {
        if (/جيليه/.test(n)) return 'jelly';
        if (/قشاط|ساور بيلت/.test(n)) return 'sourbelt';
        return 'other';
      }
      if (b === 'جيليه ومارشميلو' || b === 'Erko') {
        /* v514: two blocks only — jelly (incl. sour belt)
           together, marshmallow together. Sub-families let
           the strength/tier order interleave them. Stem
           blocks inside keep each product's flavours adjacent. */
        if (/جيليه|قشاط|ساور بيلت|مجدولة/.test(n)) return 'jelly';
        return 'marshmallow';
      }
      if (b === 'Castania') {
        /* v514: tins are one family (450 block then 170 block
           inside it), never split by other nut blocks. */
        if (/تنك/.test(n)) return 'tin';
        /* v514: عباد الشمس is sunflower seed too — it sat in
           nuts, split from its دوار الشمس sisters. */
        if (/دوار الشمس|عباد الشمس|يقطين|بزر|بذور/.test(n)) {
          return 'seeds';
        }
        return 'nuts';
      }
      if (b === 'سانتيفيري') {
        if (/كعك الارز/.test(n)) return 'ricecake';
        if (/مغطس/.test(n)) return 'coated';
        return 'light';
      }
      /* v538: one family each — stem wording split their
         look-alikes (Kidsmania shapes, Maretti flavours,
         London teas) into interleaved mini-families. */
      if (b === 'Kidsmania') return 'kids-candy';
      if (b === 'Maretti') return 'maretti';
      if (b === 'London Tea') return 'tea';
      if (b === 'Damel Pectol') {
        return 'pectol';
      }
      if (b === 'سكاكر كوبيكو') {
        return 'kopiko';
      }
      if (b === 'قهوة') {
        if (/تشيبو/.test(n)) return 'tchibo';
        if (/دافيدوف/.test(n)) return 'davidoff';
        return 'coffee-other';
      }
      if (b === 'أغذية حيوانات') {
        if (/أحب قطتي/.test(n)) return 'cattin';
        if (/للقطط/.test(n)) return 'catwanpy';
        if (/أحب كلبي/.test(n)) return 'dogtin';
        if (/للكلاب/.test(n)) return 'dogwanpy';
        return 'other';
      }
      var stem = n.split(' - ')[0]
        .replace(/^(تشيبو|دافيدوف|لندن تي|ماريتي|دامل|كاستانيا|أركو|اركو|تشوبا تشوبس|كيدز مينيا|وانبي|طعام حيوانات)\s*\/?\s*/, '')
        .replace(/[0-9٠-٩]+([.,][0-9]+)?\s*(غ|غرام|مل|حبة|حبات|قطعة|ظرف)?/g, '')
        .replace(/\s+/g, ' ').trim();
      var words = stem.split(' ');
      return words.slice(0, 2).join(' ') || 'all';
    };
    /* v511: product stem = same product, flavours/sizes
       stripped, for grouping sisters inside a family. */
    var stem511 = function (p) {
      var n = String((p && p.name) || '');
      n = n.split(' - ')[0].split(' بنكهة')[0];
      n = n.replace(/^(ايتي|إيتي|مينتوس|تشوبا تشوبس|أركو|اركو|دامل|لندن تي|ماريتي|كاستانيا|تشيبو|دافيدوف|كوبيكو|أوتلي|سمينت|كيدز مينيا|كيدز|وانبي|طعام حيوانات)\s*\/?\s*/, '');
      /* v514: same product, wording variants must not split
         the stem block — pop caramel «محشي صوص» joins the
         60غ flavours, pure-fresh نانو joins pure-fresh,
         sunflower عباد/بزر joins دوار/بذر, jar spelling one. */
      n = n.replace(/محشي صوص/g, ' ')
        .replace(/(^|\s)نانو(?=\s|$)/g, ' ')
        .replace(/عباد الشمس/g, 'دوار الشمس')
        .replace(/(^|\s)بزر(?=\s|$)/g, ' بذر')
        .replace(/(^|\s)منكه(?=\s|$)/g, ' ')
        .replace(/مطربان/g, 'مرطبان')
        .replace(/مجدولة|خالي من السكر|(^|\s)كيس(?=\s|$)/g, ' ');
      n = n.replace(/[^\s]*(شوكولا|شوكلا|بندق|كارميل|كراميل)[^\s]*/g, ' ');
      n = n.replace(/(^|\s)(نعنع|نعناع|فريز|توت|توتي|فروتي|بابل|كولا|بطيخ|ليمون|موز|كاكاو|دارك|داكنة|حليب|جبنة|حار|حر|أعشاب|عسل|خردل|عادي|مملحة|مملح|ازرق|أزرق|اخضر|أخضر|اسود|أسود|برتقال|كرز|عنب|بابونج|زنجبيل|قرفة|صغيرة|صغير|كبيرة|كبير|حبة|حبات|قطعة|ظرف|غ|غرام|مل|و)(?=\s|$)/g, ' ');
      n = n.replace(/[0-9٠-٩]+([.,][0-9]+)?/g, ' ');
      n = n.replace(/[().،/\-]/g, ' ').replace(/\s+/g, ' ').trim();
      return n || 'all';
    };
    /* v514 team check «في شي مو زباط بترتيب المواد»: stem
       alone still split sisters by size/flavour wording —
       tin 450 cut by tin 170, jar 32 cut by jar 50, pop
       caramel after mini, green tea cut by red, Kopiko
       flavours alternating, Tchibo sizes 50/180/100.
       One block key + intra-block order in this same owner:
       size blocks where size is the shelf divider (tin, jar,
       pop), flavour blocks where flavour repeats across
       sizes (Kopiko, green tea), sizes ascending inside a
       block (Tchibo gold 50/100/180). */
    var size514 = function (p) {
      var m = String((p && p.name) || '')
        .match(/([0-9]+(?:[.,][0-9]+)?)\s*(غ|غرام|مل|حبة|حبات)/);
      return m ? parseFloat(m[1].replace(',', '.')) : 0;
    };
    var flavour514 = function (p) {
      var n = String((p && p.name) || '');
      var parts = n.split(' - ');
      if (parts.length > 1) return parts[parts.length - 1].trim();
      var m = n.match(/بنكهة\s+(.+)$/);
      return m ? m[1].trim() : '';
    };
    var block514 = function (p) {
      var n = String((p && p.name) || '');
      var b = String((p && p.brand) || '');
      if (/بوب كيك/.test(n)) {
        return 'pop-' + (/ميني/.test(n) ? 'mini' : '60');
      }
      if (b === 'Castania' && /تنك/.test(n)) {
        return 'tin-' + size514(p);
      }
      if (/علك/.test(n) && /مرطبان|مطربان/.test(n)) {
        return 'jar-' + size514(p);
      }
      if (/لندن تي/.test(n) &&
          /شاي أخضر/.test(flavour514(p))) {
        return 'london-green';
      }
      if (b === 'سكاكر كوبيكو') {
        return 'kopiko-' +
          (/كابوتشينو/.test(n) ? 'cappuccino' : 'coffee');
      }
      return stem511(p);
    };
    /* Explicit block order where score order would re-split
       a size run; everything else keeps best-seller order. */
    var blockRank514 = function (key) {
      if (key === 'pop-60') return 0;
      if (key === 'pop-mini') return 1;
      if (key.indexOf('tin-') === 0) {
        return 100 - parseFloat(key.slice(4)) / 1000;
      }
      if (key.indexOf('jar-') === 0) {
        return 200 + parseFloat(key.slice(4)) / 1000;
      }
      return null;
    };
    var brandOrder = [], byBrand = {};
    products.forEach(function (p, i) {
      var b = String((p && p.brand) || '');
      if (!byBrand[b]) { byBrand[b] = []; brandOrder.push(b); }
      byBrand[b].push({ p: p, i: i });
    });
    var out = [];
    brandOrder.forEach(function (b) {
      var entries = byBrand[b];
      var visible = entries.filter(function (e) {
        return !(e.p && e.p.isHidden);
      });
      var hidden = entries.filter(function (e) {
        return e.p && e.p.isHidden;
      });
      var fams = {}, famList = [];
      visible.forEach(function (e, local) {
        var key = family509(e.p);
        if (!fams[key]) {
          fams[key] = { key: key, items: [], first: local,
            strength: 0, tier: 1 };
          famList.push(fams[key]);
        }
        fams[key].items.push(e);
      });
      famList.forEach(function (fam) {
        fam.items.sort(function (a, c) {
          var d = score509(c.p) - score509(a.p);
          return d !== 0 ? d : a.i - c.i;
        });
        var hero = score509(fam.items[0].p);
        var rest = 0;
        fam.items.slice(1).forEach(function (e) {
          rest += score509(e.p);
        });
        fam.strength = hero * 2 + Math.min(20, rest) +
          Math.min(6, fam.items.length) * 0.5 +
          Math.max(0, 10 - fam.first * 0.3);
        var prices = fam.items.map(function (e) {
          return price509(e.p);
        }).filter(function (v) { return v > 0; })
          .sort(function (a, c) { return a - c; });
        fam.tier = prices.length
          ? tier509(prices[Math.floor(prices.length / 2)]) : 1;
      });
      var byStrength = famList.slice().sort(function (a, c) {
        var d = c.strength - a.strength;
        return d !== 0 ? d : a.first - c.first;
      });
      /* v511: no hero row — the hero stays first inside its
         own flavour block (strongest family still opens the
         company, so the eye-catcher is still first). */
      /* Family blocks: strongest first, then greedy with a
         same-price-tier penalty for shelf variety. */
      /* v540 owner «ماحبيت الترتيب» + «اسال الشباب على
         ازبط ترتيب»: fixed similarity family order (v538)
         deleted at the root. Families are whole adjacent
         blocks (look-alikes never split), ordered hero
         strength first with a same-price-tier variety
         penalty — the shelf the owner kept since v510. */
      var remaining = byStrength.filter(function (fam) {
        return fam.items.length;
      });
      var prevTier = null;
      while (remaining.length) {
        var pick = 0, pickVal = -Infinity;
        remaining.forEach(function (fam, idx) {
          var val = fam.strength -
            (prevTier !== null && fam.tier === prevTier ? 6 : 0);
          if (val > pickVal) { pickVal = val; pick = idx; }
        });
        var fam = remaining.splice(pick, 1)[0];
        prevTier = fam.tier;
        /* v511 inside the family: product-stem blocks —
           every flavour/size of one product directly behind
           the next. Blocks order by their best seller (hero
           first inside its block), flavours inside a block
           by rank then prior sales order. No tier alternation
           here: it scattered sisters. */
        var groups511 = {}, groupList511 = [];
        fam.items.forEach(function (e, idx) {
          var key = block514(e.p);
          if (!groups511[key]) {
            groups511[key] = { key: key, items: [],
              first: idx, best: 0 };
            groupList511.push(groups511[key]);
          }
          groups511[key].items.push(e);
          if (score509(e.p) > groups511[key].best) {
            groups511[key].best = score509(e.p);
          }
        });
        groupList511.sort(function (a, c) {
          var ra = blockRank514(a.key);
          var rc = blockRank514(c.key);
          if (ra !== null && rc !== null) return ra - rc;
          var d = c.best - a.best;
          return d !== 0 ? d : a.first - c.first;
        });
        groupList511.forEach(function (g) {
          /* v514: sizes ascending inside the block (Tchibo
             gold 50/100/180, Kopiko flavour sizes), then
             rank, then prior sales order. Same-size flavours
             keep their seller order. */
          g.items.sort(function (a, c) {
            var sa = size514(a.p), sc = size514(c.p);
            if (sa && sc && sa !== sc) return sa - sc;
            var d = score509(c.p) - score509(a.p);
            return d !== 0 ? d : a.i - c.i;
          });
          g.items.forEach(function (e) { out.push(e.p); });
        });
      }
      hidden.forEach(function (e) { out.push(e.p); });
    });
    out.forEach(function (p, i) {
      products[i] = p;
      if (p) p.sortOrder = i;
    });
    return products;
  };
  window.__synergyNormalizeVisibility = function (products) {
    if (!Array.isArray(products)) return products;
    products.forEach(function (p) {
      if (!p) return;
      /* v322: unseal the locked cloud payload (see gate note
         above). Older versions never run this, so for them
         every product stays blank+hidden. */
      if (p.realV322 && typeof p.realV322 === 'object') {
        Object.assign(p, p.realV322);
        delete p.realV322;
      }
      /* v509 owner «وادمج سمينت مع مينتوس» + «وتشبا شوبس
         علكة ومصاص مع مينتوس»: سمينت and Chupa Chups gum/
         lollipop live in the Mentos section (one section, no
         separate company between Mentos and ETI); Chupa jelly/
         sour-belt stay Chupa Chups. Single normalization
         source, so every path and a rep publish agree; names,
         prices and hidden flags untouched. */
      if (String(p.brand || '') === 'سمينت' ||
          String(p.brand || '') === 'Smint' ||
          (String(p.brand || '') === 'Chupa Chups' &&
           /علكة|مصاص/.test(String(p.name || '')))) {
        p.brand = 'Mentos';
        if (String(p.category || '') === 'سمينت' ||
            String(p.category || '') === 'Smint' ||
            String(p.category || '') === 'Chupa Chups') {
          p.category = 'Mentos';
        }
      }
      /* v510 owner «ادمج دافيدوف وتشيبو»: already-split
         cloud brands merge into the one «قهوة» section here
         in the single normalization source; Kopiko candy
         (سكاكر كوبيكو) is not drinking coffee, untouched. */
      if (String(p.brand || '') === 'تشيبو' ||
          String(p.brand || '') === 'دافيدوف') {
        p.brand = 'قهوة';
        if (String(p.category || '') === 'تشيبو' ||
            String(p.category || '') === 'دافيدوف') {
          p.category = 'قهوة';
        }
      }
      /* v514 team check: oat-milk barista sat alone in
         «قهوة ومشروبات» (1) far from «قهوة» (9) — it is the
         coffee section's milk, merge it and the spare
         section goes. Names/prices/hidden untouched. */
      if (/حليب شوفان|أوتلي|Oatly/i.test(String(p.name || '')) ||
          /أوتلي|Oatly/i.test(String(p.brand || ''))) {
        p.brand = 'قهوة';
        if (String(p.category || '') === 'قهوة ومشروبات' ||
            /أوتلي|Oatly/i.test(String(p.category || ''))) {
          p.category = 'قهوة';
        }
      }
      /* v510 owner «مارشميلو مع جيليه احسن»: Erko marshmallow
         and Chupa jelly (incl. sour-belt gummy strips) share
         one «جيليه ومارشميلو» section in the single
         normalization source; names/prices/hidden untouched. */
      if (String(p.brand || '') === 'Erko' ||
          (String(p.brand || '') === 'Chupa Chups' &&
           /جيليه|قشاط|ساور/.test(String(p.name || '')))) {
        p.brand = 'جيليه ومارشميلو';
        if (String(p.category || '') === 'Erko' ||
            String(p.category || '') === 'Chupa Chups') {
          p.category = 'جيليه ومارشميلو';
        }
      }
      /* v539: old cached copies still brand Tchibo/Davidoff/
         Kopiko «قهوة ومشروبات»; the split ran after ordering,
         so they sorted as a leftover section at the end.
         Split here, before ordering, in the same owner. */
      if (String(p.brand || '') === 'قهوة ومشروبات') {
        if (/^(تشيبو|دافيدوف)\s*\//.test(String(p.name || '')) ||
            /حليب شوفان|أوتلي/.test(String(p.name || ''))) {
          p.brand = 'قهوة';
        } else if (/^كوبيكو\s*\//.test(String(p.name || ''))) {
          p.brand = 'سكاكر كوبيكو';
        }
        if (String(p.category || '') === 'قهوة ومشروبات' &&
            String(p.brand || '') !== 'قهوة ومشروبات') {
          p.category = p.brand;
        }
      }
      /* v538: sugar-free coffee candy is coffee candy —
         it sat alone in «قهوة ومشروبات» away from Kopiko. */
      if (/سكاكر قهوة/.test(String(p.name || ''))) {
        p.brand = 'سكاكر كوبيكو';
        if (String(p.category || '') === 'قهوة ومشروبات') {
          p.category = 'سكاكر كوبيكو';
        }
      }
      if (String(p.id) === '1795526297792') p.isHidden = true;
    });
    /* v542 owner «عم اقلب بس ما تغير شي» + «وفي ثقل»:
       manual rank is its own field (manualRank), written only
       by the rep reorder tools. When present it wins outright
       and the shelf never rewrites it; shelf is the fallback
       only. Signature skip: normalize runs on every render,
       so an unchanged catalog skips the heavy shelf pass. */
    var _sig542 = products.length + '|' + products.map(function (p) {
      return p ? (p.id + ':' + (p.brand || '') + ':' + (p.isHidden ? 1 : 0) + ':' +
        (typeof p.manualRank === 'number' ? p.manualRank : '')) : '';
    }).join(',');
    if (window.__synergyNormSig542 === _sig542 &&
        window.__synergyNormRef542 === products) return products;
    window.__synergyNormSig542 = _sig542;
    window.__synergyNormRef542 = products;
    var _manual542 = products.some(function (p) {
      return p && typeof p.manualRank === 'number';
    });
    if (_manual542) {
      products.sort(function (a, c) {
        var ma = (a && typeof a.manualRank === 'number') ? a.manualRank : 1e6;
        var mc = (c && typeof c.manualRank === 'number') ? c.manualRank : 1e6;
        if (ma !== mc) return ma - mc;
        return String((a && a.id) || '') < String((c && c.id) || '') ? -1 : 1;
      });
      products.forEach(function (p, i) { if (p) p.sortOrder = i; });
      return products;
    }
    /* v522 canonical input before every ordering partition
       below (sales/head/crax/pet/shelf all stable partitions
       of this order), so cache-vs-cloud array order can
       never arrange devices differently. */
      products.sort(function (a, b) {
        var sa = (a && typeof a.sortOrder === 'number')
          ? a.sortOrder : 1e6;
        var sb = (b && typeof b.sortOrder === 'number')
          ? b.sortOrder : 1e6;
        if (sa !== sb) return sa - sb;
        return String((a && a.id) || '') <
          String((b && b.id) || '') ? -1 : 1;
      });
    /* v517 owner «راحت الكستانيا ال170غ»: a publish from a
       device whose catalog copy lacked these three tins
       replaced the whole cloud payload and deleted them
       everywhere (publish had no merge). Restore absent-only
       with their exact pre-loss cloud data, and only on the
       full product set (hidden items present) so a customer
       visible-only subset can never resurrect a later owner
       hide (v513). Next rep publish writes them back to
       cloud; publish merge below stops any repeat. */
    if (products.some(function (p) { return p && p.isHidden; })) {
      var _castania170 = [
        ['1797135223045','كاستانيا / علبة تنك فستق حلبي 170 غ',4.2083,101],
        ['1797135223046','كاستانيا / علبة تنك قلوبات مشكلة 170 غ',3.6979,88.75],
        ['1797135223047','كاستانيا / علبة تنك كاجو 170 غ',3.6979,88.75]
      ];
      _castania170.forEach(function (c) {
        if (products.some(function (p) {
          return p && String(p.id) === c[0];
        })) return;
        products.push({
          id: c[0], name: c[1], brand: 'Castania',
          category: 'Castania', code: '',
          pack: 'الطرد: 24 علبة تنك',
          unitPriceUSD: c[2], customBoxPriceUSD: c[3],
          customBoxQty: 24, minSaleQty: 1,
          image: 'https://bxnthcgjqmfsbclgnohc.supabase.co' +
            '/storage/v1/object/public/synergy-catalog' +
            '/products/' + c[0] + '/main.webp',
          flavors: [], flavorImages: {}, isHidden: false,
          orderedQty: 0, flavorQuantities: {}
        });
      });
    }
    products.forEach(function (p) {
      if (!p) return;
      if (String(p.id) === '1796402466335') p.isHidden = false;
    });

    /* v312 owner 2026-12-22 «ضيف الجديد»: tablet-photo Mentos
       items missing from cloud catalog, tablet box prices,
       original pack images in assets/images. Existing prices
       untouched; appended only when absent, rep publish writes
       them to cloud. */
    /* v327 owner 2026-12-23 «السكاكر والآيس الجداد فيهم خطأ»
       (box price): v312 wrote pack as bare '24 قطعة' with
       minSaleQty 1 and no customBoxQty, so getBoxInfo fell
       back to qty 1 — the box card showed the full tablet
       box price (candies 4.90 / Ice 4.44) for ONE piece and
       a box tap added a single piece. Carry the box qty
       explicitly and normalize the cloud copies too, not
       only appended ones. Prices stay the tablet prices;
       only filled when missing so a later rep price edit
       is never reverted by this normalization.
       v329 owner «والحد الأدنى علب»: the minimum IS one
       box (stepper already adds whole boxes); the label
       said '24 قطعة', now reads '1 علبة'. Internal
       minSaleQty stays pieces for validation/stepper. */
    var _newMentos = [
      ['mentos-rainbow-297','مينتوس حلوى قوس قزح 29.7غ',24,0.2042,4.90],
      ['mentos-ice-green','مينتوس آيس علكة بنكهة النعنع الأخضر',12,0.37,4.44],
      ['mentos-ice-blue','مينتوس آيس علكة بنكهة النعنع الأزرق',12,0.37,4.44],
      ['mentos-candy-tutti','مينتوس حلوى توتي فروتي 11 قطعة',24,0.2042,4.90],
      ['mentos-candy-strawberry','مينتوس حلوى فريز 11 قطعة',24,0.2042,4.90],
      ['mentos-candy-fruit','مينتوس حلوى فواكه 11 قطعة',24,0.2042,4.90],
      ['mentos-candy-mint','مينتوس حلوى نعنع 11 قطعة',24,0.2042,4.90],
      ['mentos-blast-fruit','مينتوس علكة بلاست بنكهة الفواكه',12,0.3867,4.64],
      ['mentos-white-tutti','مينتوس علكة وايت بنكهة التوتي فروتي',12,0.3867,4.64],
      ['mentos-white-mint','مينتوس علكة وايت بنكهة النعنع',12,0.3867,4.64]
    ];
    var _newMentosById = {};
    _newMentos.forEach(function (n) { _newMentosById[n[0]] = n; });
    products.forEach(function (p) {
      if (!p) return;
      var n = _newMentosById[String(p.id)];
      if (!n) return;
      p.pack = 'العلبة: ' + n[2] + ' قطعة';
      p.customBoxQty = n[2];
      p.minSaleQty = n[2];
      p.minSaleNote = '1 علبة';
      p.orderUnitMode = 'box';
      if (!(Number(p.unitPriceUSD) > 0)) p.unitPriceUSD = n[3];
      if (!(Number(p.customBoxPriceUSD) > 0)) {
        p.customBoxPriceUSD = n[4];
      }
    });
    /* v313 White Mint + v328 owner «نفذ الباقي»: White Tutti
       (pink 12-piece box) and Blast (red fruit-lime pack) from
       the approved preview, and each أحب 415g flavour gets its
       own original can (the 8 added flavours were cloned from
       the chicken-cat / beef-dog sibling image, so tuna etc.
       all showed the sibling). New URLs so the fixed image
       cache cannot keep serving the wrong pack. Single map:
       supabase-sync ensureAhabFlavors reads it for clones. */
    var _imageFix = window.__synergyImageFix = {
      /* v475 owner 2026-12-28 «بدّلها بالموقع»: his own cleaned
         photo of the lemon mini bag replaces the shared pack
         image on بوب كيك ميني 144غ - ليمون only (new URL in the
         separated-images bundle, never embedded). */
      /* v504 owner 2026-12-30 «فريز اعتمدها»: approved web
         photo of Mentos 3D strawberry-apple-raspberry box,
         white bg, excess white trimmed, pack shape/colors
         unchanged, separate bundle webp, never embedded. */
      /* v506 owner 2026-12-30 «اعتمد صورة بطيخ»: approved web
         photo of Mentos 3D watermelon box, white bg, excess
         white trimmed, pack shape/colors unchanged, separate
         bundle webp, never embedded. */
      '152_0': 'assets/images/mentos-3d-watermelon-v506.webp',
      /* v508 owner «وزبط الباقي» images like Mentos 3D:
         41 pack photos whitened to pure white, excess white
         trimmed, upscaled+sharpened from originals, pack
         shape/colors unchanged, separate bundle webp files,
         never embedded. Cloud checked first (no storage-image
         override on these ids; rep tablet image would win). */
      '28': 'assets/images/adicto-mini144-v508.webp',
      '16_3': 'assets/images/waveup-classic-cacao40-v508.webp',
      '1795183324939_1': 'assets/images/light-original190-v508.webp',
      '1795183253097_0': 'assets/images/light-cacao200-v508.webp',
      '164': 'assets/images/tchibo-gold50-v508.webp',
      '163': 'assets/images/tchibo-gold100-v508.webp',
      '162': 'assets/images/tchibo-gold180-v508.webp',
      '165': 'assets/images/tchibo-decaf100-v508.webp',
      '3': 'assets/images/kombo44-v508.webp',
      '111_2': 'assets/images/erko-mallow-choco80-v508.webp',
      '111_0': 'assets/images/erko-mallow-strawberry80-v508.webp',
      '111_1': 'assets/images/erko-mallow-grape80-v508.webp',
      '114_0': 'assets/images/pectol-vitc-orange-v508.webp',
      '114_1': 'assets/images/pectol-vitc-cherry-v508.webp',
      '114_2': 'assets/images/pectol-vitc-lemon-v508.webp',
      '114_3': 'assets/images/pectol-vitc-mint-v508.webp',
      '118_0': 'assets/images/pectol38-mint-v508.webp',
      '118_1': 'assets/images/pectol38-lemon-v508.webp',
      '41_0': 'assets/images/londontea-chamomile-v508.webp',
      '41_1': 'assets/images/londontea-mixed-v508.webp',
      '41_2': 'assets/images/londontea-redfruit-v508.webp',
      '41_3': 'assets/images/londontea-green-v508.webp',
      '41_4': 'assets/images/londontea-greencinnamon-v508.webp',
      '41_5': 'assets/images/londontea-greenginger-v508.webp',
      '41_6': 'assets/images/londontea-greenlemon-v508.webp',
      '41_7': 'assets/images/londontea-greenmint-v508.webp',
      '41_8': 'assets/images/londontea-mint-v508.webp',
      '31_0': 'assets/images/gong-plain32-v508.webp',
      '31_1': 'assets/images/gong-honeymustard34-v508.webp',
      '31_2': 'assets/images/gong-herbs34-v508.webp',
      '32': 'assets/images/gong-cheesehot34-v508.webp',
      '16_0': 'assets/images/waveup-classic-milk40-v508.webp',
      '16_1': 'assets/images/waveup-classic-strawberry40-v508.webp',
      '16_2': 'assets/images/waveup-classic-hazelnut40-v508.webp',
      '23_0': 'assets/images/waveup-extra-hazelnut29-v508.webp',
      '20_0': 'assets/images/waveup-wafer-milk142-v508.webp',
      '20_1': 'assets/images/waveup-wafer-cacao142-v508.webp',
      '20_2': 'assets/images/waveup-wafer-hazelnut142-v508.webp',
      '174_1': 'assets/images/kopiko-coffee17-v508.webp',
      '174_0': 'assets/images/kopiko-cappuccino17-v508.webp',
      '173': 'assets/images/oatly1000-v508.webp',
      '152_1': 'assets/images/mentos-3d-strawberry-v504.webp',
      '11_0_1': 'assets/images/popkek-mini-lemon-v475.webp',
      /* v476 owner 2026-12-28 «تمام حطا بالموقع»: Chupa Chups
         stand photo replaces bag image on بيست أوف 120 only.
         v482: same stand photo, Canva-upscaled (owner saw
         before/after and approved «اي»); new URL so the fixed
         image cache cannot keep serving the softer copy. */
      '183': 'assets/images/chupa-stand120-v482.webp',
      /* v482 owner 2026-12-29 «يحسن دقة صور الموقع» + «على كل
         الصور» + saw before/after «اي»: Canva-upscaled pack
         photos (Leonardo for mini144), white background, pack
         shapes/colors unchanged, separate bundle files. */
      '1796660758786_0': 'assets/images/chupa-cola-v482.webp',
      '1796660758786_1': 'assets/images/chupa-strawberry-v482.webp',
      '26': 'assets/images/adicto-gold-v482.webp',
      '27': 'assets/images/adicto-200g-v482.webp',
      '25': 'assets/images/adicto-180g-v482.webp',
      '29': 'assets/images/adicto-brownie35-v482.webp',
      /* v484 owner «وين تحسينات الموقع» + «وكمل» all images:
         next 8 weakest pack photos upscaled 1.5x + sharpened
         from the originals, shapes/colors unchanged, separate
         bundle webp files, new URLs beat the image cache. */
      '197': 'assets/images/chupa-sourbelt10-v484.webp',
      '1795185048828_1': 'assets/images/chupa-bubble-strawberry-v484.webp',
      '1795185048828_0': 'assets/images/chupa-bubble-tutti-v484.webp',
      '23_1': 'assets/images/waveup-extra-cacao29-v484.webp',
      '1794645022971': 'assets/images/eti-wanted-caramel32-v484.webp',
      '1796647618590': 'assets/images/eti-biscuit-hazelnut270-v484.webp',
      '166_4': 'assets/images/davidoff-decaf90-v484.webp',
      '166_1': 'assets/images/davidoff-cream90-v484.webp',
      /* v480 owner «ما مشي الحال»: his caramel photo DID upload
         to storage (file verified live) but the catalog link was
         lost — a later publish from a copy whose image slot was
         empty overwrote the URL, so the card went blank. Point
         the empty slot at the uploaded storage file itself; the
         next rep publish stores this URL in the cloud, and the
         publish guard in supabase-sync now refuses to blank a
         server image ever again. */
      '1792001432286_0': 'https://bxnthcgjqmfsbclgnohc.supabase.co/storage/v1/object/public/synergy-catalog/products/1792001432286_0/main.webp',
      'mentos-white-mint': 'assets/images/mentos-white-mint-v313.webp',
      'mentos-white-tutti': 'assets/images/mentos-white-tutti-v328.webp',
      'mentos-blast-fruit': 'assets/images/mentos-blast-fruit-v328.webp',
      'ahab-cat-turkey-kidney-415': 'assets/images/ahab-cat-turkey-kidney-v328.webp',
      'ahab-cat-lamb-415': 'assets/images/ahab-cat-lamb-v328.webp',
      'ahab-cat-beef-415': 'assets/images/ahab-cat-beef-v328.webp',
      'ahab-cat-fish-415': 'assets/images/ahab-cat-fish-v328.webp',
      'ahab-cat-tuna-415': 'assets/images/ahab-cat-tuna-v328.webp',
      'ahab-dog-lamb-415': 'assets/images/ahab-dog-lamb-v328.webp',
      'ahab-dog-chicken-415': 'assets/images/ahab-dog-chicken-v328.webp',
      'ahab-dog-turkey-415': 'assets/images/ahab-dog-turkey-v328.webp'
    };
    products.forEach(function (p) {
      /* v477 owner «اي تلقائي بلا زر»: rep-uploaded image
         published to the server wins over the bundle fix map
         forever; fix map only replaces empty/bundle images,
         so a tablet upload is never reverted by normalize
         or by the next routine publish. */
      if (p && _imageFix[String(p.id)] &&
          !(typeof p.image === 'string' && p.image &&
            p.image.indexOf('assets/') !== 0)) {
        p.image = _imageFix[String(p.id)];
      }
    });
    /* v513 root fix (periodic check 2026-12-30): customer
       preview counted Mentos 30 vs rep 20. All ten _newMentos
       ARE in the live cloud now (verified by id 2026-12-30,
       all hidden by the owner's flags), but normalize also
       runs on the customer visible-only subset, where hidden
       ids are absent - so the old append re-added all ten as
       visible copies in customer view only. Append deleted at
       the root: the cloud is the one product-set source for
       both modes; pack normalization above stays. Same for
       the v475 caramel append (in cloud, visible): if the
       owner hides it later it must stay hidden, not be
       re-appended visible to the customer subset. */
    /* v315 owner 2026-12-22 «رتب المواد بترتيب بتحسو ممكن
       يساعدني بالبيع»: sales order for EVERY brand in the
       single normalization source (replaces the v314
       Mentos-only order at the root). Logic: company blocks
       keep their current sequence; inside each company the
       strongest-selling families come first (family strength
       = its best seller in the 225-order history, then the
       family total), and inside each family the most-ordered
       item first, so a hero product leads and its flavours
       follow for cross-selling. Hidden items go last inside
       their company (never unhidden). Brand-new items with
       no order history get a small visibility boost so they
       can start selling (new Mentos 15, new Castania 170g
       tins and new pet tins 6). sortOrder is rewritten to
       match, because the catalog renders by sortOrder, not
       array order. One-time: the _salesOrderV315 marker
       rides the catalog, so a later manual reorder by the
       rep is never undone. No name/price/hidden change. */
    if (!products.some(function (p) { return p && p._salesOrderV463; })) {
      var _salesScores = {"152_1":9,"1796661336415":10,"1796647229002_1":19,"1795182691805_0":28,"1795182691805_1":4,"1795182471283":22,"1795182409000":24,"35_1":5,"35_2":4,"114_1":7,"118_1":4,"133_0":24,"138_0_0_0_0":4,"138_0_0_0_1":12,"138_0_1":15,"152_0":12,"174_1":5,"1796647101160":14,"1795526230286_0_0_0":22,"1795526230286_0_0_1":18,"1793179914236":9,"1793179869118":8,"1792671719540":13,"1792671654212":10,"1792001432286_1_0":11,"3":10,"29":6,"38":6,"114_0":6,"162":8,"1795526230286_1":20,"1795182036208":10,"1794645022971":7,"31_1":4,"164":5,"1792658567994":3,"1792658511673":3,"74":5,"177_1":4,"246_0":10,"246_1":4,"1795240833664_1":2,"1795183324939_0":7,"1795183324939_1":9,"1795183253097_0":8,"1795183253097_2":6,"1793059300196":3,"1793059209144":2,"4":1,"1796660758786_0":3,"1796660758786_1":4,"1795185048828_0":4,"1795185048828_1":4,"1795182274549":12,"1795182237334":14,"1795182199834":10,"1793179786397":10,"1793179682801":9,"1793179589311":5,"1793057424781":2,"35_0":2,"41_0":3,"41_1":3,"41_2":2,"41_3":2,"41_4":3,"41_5":2,"41_6":1,"41_7":1,"41_8":1,"106":1,"111_0":8,"111_1":7,"111_2":9,"114_2":4,"114_3":3,"174_0":2,"177_0":3,"180_0":1,"183":2,"192_0":5,"192_1":5,"248_0":1,"248_1":1,"251_0":1,"251_1":1,"253_0":2,"253_1":2,"255_0":1,"255_1":1,"257":1,"258_0":2,"258_1":2,"258_2":1,"258_3":1,"258_4":1,"263_1":1,"25":9,"27":14,"28":10,"1796647229002_0":1,"1795183253097_1":4,"11_1":6,"166_0":2,"166_1":2,"166_2":2,"166_3":2,"173":1,"69_4":1,"16_3":6,"197":5,"69_0":2,"69_5":1,"11_0_0":2,"11_0_1":2,"163":3,"76":4,"1792001432286_1_1":5,"1792001432286_2":3,"39":5,"20_0":2,"20_1":3,"20_2":2,"75":4,"1796647618590":2,"77":4,"118_0":4,"16_1":3,"23_0":2,"23_1":2,"79_0":4,"1794939902044":3,"1793057779554":2,"81_0":1,"1796402466335":5,"26":1,"78":1,"79_1":2,"201":1,"206":2,"208":2,"210":2,"69_2":1,"69_3":1,"31_0":2,"212":2,"31_2":1,"1793058041126":1,"16_0":2,"16_2":1,"165":1,"166_4":1,"32":1};
      var _salesScore = function (p) {
        var id = String((p && p.id) || '');
        if (_salesScores[id]) return _salesScores[id];
        if (/^mentos-/.test(id)) return 4;
        if (/^ahab-/.test(id)) return 2;
        if (id === '1797135223045' || id === '1797135223046' ||
            id === '1797135223047') return 3;
        return 0;
      };
      var _salesFamily = function (p) {
        var b = String((p && p.brand) || '');
        var n = String((p && p.name) || '');
        if (b === 'ETI') {
          if (/بوب كيك ميني/.test(n)) return ['popmini', 3];
          if (/بوب كيك/.test(n)) return ['pop', 1];
          if (/كومبو/.test(n)) return ['combo', 2];
          if (/كراكس/.test(n)) return ['crax', 4];
          if (/أديكتو/.test(n)) return ['addicto', 5];
          if (/وانتد/.test(n)) return ['wanted', 6];
          if (/ويف أب كلاسيك/.test(n)) return ['waveclassic', 7];
          if (/ويف أب إكسترا/.test(n)) return ['waveextra', 8];
          if (/ويف أب ويفر/.test(n)) return ['wavewafer', 9];
          if (/غونغ/.test(n)) return ['gong', 10];
          if (/باف/.test(n)) return ['puff', 11];
          if (/دايجستيف/.test(n)) return ['digestive', 12];
          if (/نيرو/.test(n)) return ['nero', 13];
          if (/داريلو/.test(n)) return ['darilo', 14];
          return ['biscuit', 15];
        }
        if (b === 'Mentos') {
          if (/سمينت|Smint/i.test(n)) return ['smint', 8];
          if (/تشوبا|Chupa/i.test(n) && /علكة|بابل/.test(n)) return ['chupa-gum', 10];
          if (/تشوبا|Chupa/i.test(n) && /مصاص/.test(n)) return ['chupa-lollipop', 11];
          if (/ستاند/.test(n)) return ['stand', 9];
          if (/نانو/.test(n)) return ['nano', 1];
          if (/وايت|فليب توب/.test(n)) return ['white', 2];
          if (/آيس|ايس/.test(n)) return ['ice', 3];
          if (/حلوى/.test(n)) return ['candy', 4];
          if (/بلاست/.test(n)) return ['blast', 5];
          if (/3D|٣د/i.test(n)) return ['3d', 6];
          if (/مرطبان|مطربان/.test(n)) return ['jar', 7];
          return ['purefresh', 8];
        }
        if (b === 'Chupa Chups') {
          if (/جيليه/.test(n)) return ['jelly', 1];
          if (/قشاط|ساور بيلت/.test(n)) return ['sourbelt', 2];
          if (/علكة بابل|كاسات/.test(n)) return ['bubble', 3];
          if (/مصاص/.test(n)) return ['lollipop', 4];
          return ['other', 5];
        }
        if (b === 'جيليه ومارشميلو' || b === 'Erko') {
          if (/جيليه/.test(n)) return ['jelly', 1];
          if (/قشاط|ساور بيلت/.test(n)) return ['sourbelt', 2];
          if (/مستطيل|مجدولة/.test(n)) return ['rect', 3];
          if (/حبيبات/.test(n)) return ['granules', 2];
          if (/بوظة/.test(n)) return ['icecream', 3];
          if (/محشي/.test(n)) return ['stuffed', 4];
          if (/عصا/.test(n)) return ['stick', 5];
          return ['other', 6];
        }
        if (b === 'Castania') {
          if (/تنك/.test(n)) return ['tin', 2];
          if (/دوار الشمس/.test(n)) return ['sunflower', 3];
          if (/يقطين/.test(n)) return ['pumpkin', 4];
          return ['mixedbag', 1];
        }
        if (b === 'سانتيفيري') {
          if (/كعك الارز/.test(n)) return ['ricecake', 2];
          if (/مغطس/.test(n)) return ['coated', 3];
          return ['light', 1];
        }
        if (b === 'Damel Pectol') {
          if (/ظرف/.test(n)) return ['envelope', 1];
          return ['head', 2];
        }
        if (b === 'سكاكر كوبيكو') {
          if (/كابوتشينو/.test(n)) return ['cappuccino', 2];
          return ['coffee', 1];
        }
        if (b === 'قهوة') {
          if (/تشيبو/.test(n)) return ['tchibo', 1];
          if (/دافيدوف/.test(n)) return ['davidoff', 2];
          return ['coffee-other', 3];
        }
        if (b === 'أغذية حيوانات') {
          if (/أحب قطتي/.test(n)) return ['cattin', 1];
          if (/للقطط/.test(n)) return ['catwanpy', 2];
          if (/أحب كلبي/.test(n)) return ['dogtin', 3];
          if (/للكلاب/.test(n)) return ['dogwanpy', 4];
          return ['other', 5];
        }
        return ['all', 1];
      };
      /* v463 owner 2026-12-27 «بدك تزبط ترتيب المواد» +
         «حتى ترتيب الشركات» + «مهم تخدم هدفنا» (customer
         orders more): companies themselves now rank by sales
         strength (sum of visible-item order frequency in the
         latest 119 deduplicated sheet orders, 795/811 items
         matched), strongest company first, so the first thing
         a customer sees is what customers actually order most.
         This replaces the old fixed company sequence by the
         owner's explicit order. Scores above are that same
         frequency per item; family logic unchanged. */
      var _brandOld = {}, _brandScore = {};
      products.forEach(function (p, i) {
        var b = String((p && p.brand) || '');
        var so = (p && typeof p.sortOrder === 'number')
          ? p.sortOrder : 1e6 + i;
        if (_brandOld[b] === undefined || so < _brandOld[b]) {
          _brandOld[b] = so;
        }
        if (p && !p.isHidden) {
          _brandScore[b] = (_brandScore[b] || 0) + _salesScore(p);
        }
      });
      var _brandRank = {};
      Object.keys(_brandOld).sort(function (a, b) {
        var d = (_brandScore[b] || 0) - (_brandScore[a] || 0);
        return d !== 0 ? d : _brandOld[a] - _brandOld[b];
      }).forEach(function (b, i) { _brandRank[b] = i; });
      var _famStats = {};
      products.forEach(function (p) {
        if (!p || p.isHidden) return;
        var key = String(p.brand || '') + '|' + _salesFamily(p)[0];
        var st = _famStats[key] || (_famStats[key] = { max: 0, total: 0 });
        var sc = _salesScore(p);
        if (sc > st.max) st.max = sc;
        st.total += sc;
      });
      var _salesSorted = products.map(function (p, i) {
        return { p: p, i: i };
      }).sort(function (a, b) {
        var pa = a.p || {}, pb = b.p || {};
        var ba = _brandRank[String(pa.brand || '')] || 0;
        var bb = _brandRank[String(pb.brand || '')] || 0;
        if (ba !== bb) return ba - bb;
        var ha = pa.isHidden ? 1 : 0, hb = pb.isHidden ? 1 : 0;
        if (ha !== hb) return ha - hb;
        var fa = _salesFamily(pa), fb = _salesFamily(pb);
        var sa = _famStats[String(pa.brand || '') + '|' + fa[0]] ||
          { max: 0, total: 0 };
        var sb = _famStats[String(pb.brand || '') + '|' + fb[0]] ||
          { max: 0, total: 0 };
        if (sa.max !== sb.max) return sb.max - sa.max;
        if (sa.total !== sb.total) return sb.total - sa.total;
        if (fa[1] !== fb[1]) return fa[1] - fb[1];
        var sca = _salesScore(pa), scb = _salesScore(pb);
        if (sca !== scb) return scb - sca;
        return a.i - b.i;
      });
      _salesSorted.forEach(function (entry, rank) {
        products[rank] = entry.p;
        if (entry.p) entry.p.sortOrder = rank;
      });
      if (products.length && products[0]) {
        products[0]._salesOrderV315 = 1;
        products[0]._salesOrderV463 = 1;
      }
    }
    /* v473 owner 2026-12-28 «بدي المينتوس اول شي بعدا سمينت
       بعدا ايتي بترتيب شركات»: fixed head of the company
       order inside this same ordering owner — Mentos (سمينت + Chupa gum/lollipop
       merged in v509), then ETI; every other company/item keeps its
       current order (stable partition), pet food still last
       by the v464 rule below. */
    var _head473 = ['Mentos', 'ETI'];
    var _headRank473 = {};
    _head473.forEach(function (b, i) { _headRank473[b] = i; });
    var _headItems473 = products.filter(function (p) {
      return p && _headRank473[String(p.brand || '')] !== undefined;
    }).sort(function (a, b) {
      return _headRank473[String(a.brand || '')] -
        _headRank473[String(b.brand || '')];
    });
    if (_headItems473.length && _headItems473.length < products.length) {
      var _rest473 = products.filter(function (p) {
        return !p || _headRank473[String(p.brand || '')] === undefined;
      });
      _headItems473.concat(_rest473).forEach(function (p, rank) {
        products[rank] = p;
        if (p) p.sortOrder = rank;
      });
    }
    /* v474 owner 2026-12-28 «كراكس خليون ناح بعض»: every
       Crax item sits next to the others inside ETI, at the
       slot of the first Crax in the current order, keeping
       their relative order. Stable partition inside this same
       ordering owner; no visibility/price/name change. */
    var _crax474 = products.filter(function (p) {
      return p && String(p.brand || '') === 'ETI' &&
        /كراكس/.test(String(p.name || ''));
    });
    if (_crax474.length > 1) {
      var _firstCrax474 = products.indexOf(_crax474[0]);
      var _withoutCrax474 = products.filter(function (p) {
        return _crax474.indexOf(p) === -1;
      });
      var _grouped474 = _withoutCrax474.slice(0, _firstCrax474)
        .concat(_crax474, _withoutCrax474.slice(_firstCrax474));
      _grouped474.forEach(function (p, rank) {
        products[rank] = p;
        if (p) p.sortOrder = rank;
      });
    }
    /* v464 owner «بس اكل الحيوانات خليا اخر شي»: pet food
       is always the last company, one fixed exception inside
       this same ordering owner; every other company/item
       keeps its v463 sales order (stable partition). */
    var _pet464 = products.filter(function (p) {
      return p && String(p.brand || '') === 'أغذية حيوانات';
    });
    if (_pet464.length && _pet464.length < products.length) {
      var _rest464 = products.filter(function (p) {
        return !p || String(p.brand || '') !== 'أغذية حيوانات';
      });
      _rest464.concat(_pet464).forEach(function (p, rank) {
        products[rank] = p;
        if (p) p.sortOrder = rank;
      });
    }
    /* v522 owner «على جوال مبينة مينتوس 3دي فريز وغير
       ترتيبة التاب»: shelf order must be identical on every
       device. It used each device's own cached top-products
       rank (synergy_top485, up to 6h old, different per
       device) and the input array order (cache vs cloud),
       so phone and tablet arranged the same catalog
       differently. One deterministic owner now: canonical
       input by cloud sortOrder then id, and NO device-local
       rank signal in the shelf order (the rank still drives
       the «الأكثر طلبًا» strip only). Same cloud = same
       order everywhere. */
    /* v540 team shelf (owner «اسال الشباب على ازبط
       ترتيب» after rejecting v539 similarity grouping):
       a shopping journey, not look-alike sections —
       Mentos/ETI head, coffee+Kopiko+tea right after ETI
       biscuits as their complement, premium light/nuts,
       salty Maretti break, kids corner jelly/Kidsmania,
       functional Pectol late, pet food last. One owner. */
    var _brandOrder540 = ['Mentos', 'ETI', 'قهوة',
      'سكاكر كوبيكو', 'London Tea', 'سانتيفيري',
      'Castania', 'Maretti', 'جيليه ومارشميلو',
      'Kidsmania', 'Damel Pectol', 'أغذية حيوانات'];
    var _brandRank540 = {};
    _brandOrder540.forEach(function (b, i) {
      _brandRank540[b] = i;
    });
    products.sort(function (a, c) {
      var ra = _brandRank540[String((a && a.brand) || '')];
      var rc = _brandRank540[String((c && c.brand) || '')];
      if (ra == null) ra = 50;
      if (rc == null) rc = 50;
      if (ra !== rc) return ra - rc;
      var sa = (a && typeof a.sortOrder === 'number')
        ? a.sortOrder : 1e6;
      var sc = (c && typeof c.sortOrder === 'number')
        ? c.sortOrder : 1e6;
      return sa - sc;
    });
    products.forEach(function (p, i) {
      if (p) p.sortOrder = i;
    });
    try {
      window.__synergyShelfOrder509(products, {});
    } catch (_) {}
    return products;
  };

  function readCache() {
    try {
      var raw = window.localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      if (raw.length > 6000000) {
        try { window.localStorage.removeItem(CACHE_KEY); } catch (_) {}
        return null;
      }
      var parsed = JSON.parse(raw);
      var products = parsed && parsed.products;
      if (!Array.isArray(products) || !products.length) return null;
      /* v469 root fix (owner: «طلبية بريمو بترجع بلا اسم بعد
         التصفير»): the catalog cache carried cart quantities
         (applyProducts preserved the cart, then cached those
         same objects), so a cleared cart came back unnamed on
         reopen — name meta was cleared, cache qty was not.
         Cart has ONE owner (synergy_piece_orders_v10); catalog
         cache/cloud copies never carry cart fields. */
      products.forEach(function (p) {
        if (!p) return;
        p.orderedQty = 0;
        p.flavorQuantities = {};
        p.selectedFlavor = null;
      });
      window.__synergyNormalizeVisibility(products);
      window.__synergyMigrateBalloonImages(products);
      applyCastaniaImages(products);
      /* Cache format is {"savedAt":...,"products":[...]} written
         below; keep the products slice verbatim for comparison.
         Any other shape just leaves it null (write proceeds). */
      var marker = '"products":';
      var at = raw.indexOf(marker);
      if (at !== -1 && raw.charAt(raw.length - 1) === '}') {
        cachedProductsJson = raw.slice(at + marker.length, -1);
      }
      return products;
    } catch (_) {
      return null;
    }
  }

  /* Preview 29: most opens fetch a catalog identical to the
     cached one, yet the full JSON.stringify + synchronous
     localStorage write froze the main thread during first
     paint. Now the write is deferred to browser idle, and
     skipped entirely when the fresh products serialize to
     exactly what is already cached. A changed catalog still
     lands in cache (idle, forced within 3s), so offline
     behaviour is unchanged. */
  var cacheWritePending = null;
  function writeCache(products, stamp) {
    cacheWritePending = products;
    if (stamp !== undefined) writeCache.stamp = stamp;
    if (writeCache.scheduled) return;
    writeCache.scheduled = true;
    var run = function () {
      writeCache.scheduled = false;
      var pending = cacheWritePending;
      cacheWritePending = null;
      var stamp = writeCache.stamp;
      writeCache.stamp = undefined;
      if (!pending) return;
      try {
        var productsJson = JSON.stringify(pending,
          function (k, v) {
            return (k === 'orderedQty' ||
              k === 'flavorQuantities' ||
              k === 'selectedFlavor') ? undefined : v;
          });
        if (productsJson === cachedProductsJson) {
          if (stamp) try {
            window.localStorage.setItem(STAMP_KEY, stamp);
          } catch (_) {}
          return;
        }
        window.localStorage.setItem(
          CACHE_KEY,
          '{"savedAt":' + Date.now() + ',"products":' + productsJson + '}'
        );
        cachedProductsJson = productsJson;
        if (stamp) try {
          window.localStorage.setItem(STAMP_KEY, stamp);
        } catch (_) {}
      } catch (_) {
        // Quota or private-mode failure: retry without embedded data: images,
        // which are by far the largest part of the payload.
        try {
          var slim = pending.map(function (p) {
            if (!p) return p;
            var copy = null;
            for (var k in p) {
              var v = p[k];
              var isData = typeof v === 'string' &&
                v.indexOf('data:') === 0;
              var arrData = Array.isArray(v) && v.some(
                function (x) {
                  return typeof x === 'string' &&
                    x.indexOf('data:') === 0;
                });
              if (isData || arrData) {
                if (!copy) {
                  copy = {};
                  for (var k2 in p) copy[k2] = p[k2];
                }
                copy[k] = Array.isArray(v)
                  ? v.map(function (x) {
                      return (typeof x === 'string' &&
                        x.indexOf('data:') === 0) ? '' : x;
                    })
                  : '';
              }
            }
            return copy || p;
          });
          var slimJson = JSON.stringify(slim);
          if (slimJson === cachedProductsJson) return;
          window.localStorage.setItem(
            CACHE_KEY,
            '{"savedAt":' + Date.now() + ',"products":' + slimJson + '}'
          );
          cachedProductsJson = slimJson;
          /* Slim cache (images stripped) must not shortcut. */
          try { window.localStorage.removeItem(STAMP_KEY); }
          catch (_) {}
        } catch (__) {}
      }
    };
    try {
      if (window.requestIdleCallback) {
        window.requestIdleCallback(run, { timeout: 3000 });
      } else {
        window.setTimeout(run, 1000);
      }
    } catch (_) {
      window.setTimeout(run, 1000);
    }
  }

  var cached = readCache();

  /* v184: each request gets its own abort timer, so a slow
     stamp check cannot eat the full download's budget. */
  function timeoutSignal(ms) {
    try {
      if (!window.AbortController) return undefined;
      var c = new AbortController();
      window.setTimeout(function () {
        try { c.abort(); } catch (_) {}
      }, ms);
      return c.signal;
    } catch (_) { return undefined; }
  }
  /* v333: catalog only via get_catalog() — rep session or a
     server-minted share token. Plain anon read is revoked in
     step 2, so no token/session means no catalog download. */
  window.__synergyCatalogAuth = function () {
    try {
      var keys = ['synergy_supabase_admin_session_v1',
        'synergy_admin_session'];
      for (var i = 0; i < keys.length; i++) {
        var sess = JSON.parse(window.localStorage.getItem(keys[i]) || 'null');
        if (sess && sess.access_token) return sess.access_token;
      }
    } catch (e) {}
    return SB_KEY;
  };
  window.__synergyCatalogRpc = function (fn, ms) {
    return fetch(SB_URL + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: { apikey: SB_KEY,
        Authorization: 'Bearer ' + window.__synergyCatalogAuth(),
        'Content-Type': 'application/json' },
      body: JSON.stringify({
        p_token: window.__synergyShareToken || null }),
      cache: 'no-store',
      signal: timeoutSignal(ms || 8000)
    });
  };
  function fetchFull() {
    return window.__synergyCatalogRpc('get_catalog', 8000)
    .then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    })
    .then(function (rows) {
      var products = rows && rows[0] && rows[0].payload && rows[0].payload.products;
      window.__synergyCatalogMinBuild = Number(
        (rows && rows[0] && rows[0].payload &&
         rows[0].payload.minBuild) || 0);
      if (!Array.isArray(products) || !products.length) return null;
      /* Stamp of this fresh copy, so instant-sync's first check can
         tell "same catalog" from "changed since the loader fetch"
         without downloading the payload a second time. */
      window.__synergyCloudCatalogFreshStamp =
        (rows[0] && rows[0].updated_at) || null;
      /* Visibility normalization: single source above (داريلو
         hidden, بسكويت سادة بالحليب shown; بيكتول and everything
         else follow the cloud flag). */
      window.__synergyNormalizeVisibility(products);
      try{var _p=rows[0].payload;if(Number(_p.rateVersion||0)>=8){var _r=Number(_p.exchangeRate);if(_r>0){window.localStorage.setItem('synergy_exchange_rate_val',String(_r));window.localStorage.setItem('synergy_rate_version_applied',String(Number(_p.rateVersion)));window.localStorage.removeItem('synergy_rate_manual_v9');window.localStorage.removeItem('synergy_rate_manual_v8');window.localStorage.removeItem('synergy_rate_manual_v7');window.localStorage.removeItem('synergy_rate_manual_v6');window.localStorage.removeItem('synergy_rate_manual_v5');window.localStorage.removeItem('synergy_rate_manual_v4');}}else if(!window.localStorage.getItem('synergy_rate_manual_v9')&&Number(window.localStorage.getItem('synergy_rate_version_applied')||0)<8){window.localStorage.setItem('synergy_exchange_rate_val','14300');window.localStorage.removeItem('synergy_rate_manual_v8');window.localStorage.removeItem('synergy_rate_manual_v7');window.localStorage.removeItem('synergy_rate_manual_v6');window.localStorage.removeItem('synergy_rate_manual_v5');window.localStorage.removeItem('synergy_rate_manual_v4');}}catch(_){}
      window.__synergyMigrateBalloonImages(products);
      applyCastaniaImages(products);
      writeCache(products, (rows[0] && rows[0].updated_at) || null);
      return products;
    })
    .catch(function (error) {
      if (window.console) console.warn('Supabase catalog startup fallback:', error.message);
      return null;
    });
  }
  var cachedStamp = null;
  try { cachedStamp = window.localStorage.getItem(STAMP_KEY); }
  catch (_) {}
  /* v442: a fresh share nonce is unused, so get_catalog_stamp
     raises 'link expired' for it and the catch silently kept
     the stale cache without ever consuming/validating the
     token. Share opens fetch the full catalog first. */
  /* v522: always fetch the full cloud catalog on open.
     The stamp shortcut trusted that the device cache still
     equalled the cloud copy for that stamp; a locally
     mutated/stale cache (owner phone still showing hidden
     3D strawberry, cloud flag hidden) then never refreshed
     because the stamp matched and instant-sync saw nothing
     to fetch. Cache still renders first (300ms race below)
     and instant-sync swaps the fresh copy in, so speed and
     offline behaviour are unchanged; only the shortcut is
     gone. */
  var fresh = fetchFull();
  function after(ms, value) {
    return new Promise(function (resolve) {
      setTimeout(function () { resolve(value); }, ms);
    });
  }

  window.__synergyCloudCatalogFreshPromise = fresh;
  /* v70: never hold first render for the cloud. Cached copy (or
     the embedded catalog) renders immediately; the fresh copy
     lands in cache and supabase-sync live-syncs data in the
     background without reload. 300ms grace only so an already-
     arrived fresh copy wins on a fast connection. */
  window.__synergyCloudCatalogPromise = cached
    ? Promise.race([
        fresh.then(function (products) { return products || cached; }),
        after(300, cached)
      ])
    : Promise.race([fresh, after(300, null)]);

  /* No stale-shell auto-reload (owner 2026-12-17): a newer
     deployed shell never forces this open page to reload.
     It applies on the next manual open / manual update. */
})();

/* --- customer app install prompt (owner 2026-12-16, options 1+3) ---
   A small, dismissible «ثبّت تطبيق الكتالوج» card for customers who have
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
    var watchObserver = null;
    var lastWatchSig = '';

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
        if (window.__synergyAdminLoginRequired) return true;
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
      if (watchObserver) {
        watchObserver.disconnect();
        watchObserver = null;
      }
      window.removeEventListener('resize', syncCardSoft);
      window.removeEventListener('storage', syncCardForce);
      window.removeEventListener('hashchange', syncCardForce);
    }
    /* 18:15: no 500ms polling. The card reacts to actual changes:
       body class tokens (overlay open / customer-mode off = rep),
       resize across the width limit, storage/hash changes. The
       token signature means unrelated body-class churn costs
       nothing and eligible() storage reads stay rare. */
    function watchSig() {
      var cls = (document.body && document.body.className) || '';
      return (cls.indexOf('synergy-overlay-open') !== -1 ? 'o' : '-') +
        (cls.indexOf('customer-mode') !== -1 ? 'c' : '-') +
        (window.innerWidth <= 1024 ? 'w' : '-');
    }
    function syncCard(force) {
      if (!card) return;
      var sig = watchSig();
      if (!force && sig === lastWatchSig) return;
      lastWatchSig = sig;
      if (!eligible()) { removeCard(); return; }
      /* Never cover the cart/order sheet or any open overlay. */
      var overlayOpen = document.body.classList
        .contains('synergy-overlay-open');
      var display = (overlayOpen ||
        card.dataset.synergyCoordHidden) ? 'none' : '';
      if (card.style.display !== display) {
        card.style.display = display;
      }
    }
    function syncCardSoft() { syncCard(false); }
    function syncCardForce() { syncCard(true); }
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
      card.setAttribute('aria-label', 'تثبيت تطبيق الكتالوج');
      card.style.cssText =
        'position:fixed;inset-inline-start:calc(12px + var(--synergy-safe-right,env(safe-area-inset-right,0px)));inset-inline-end:calc(12px + var(--synergy-safe-left,env(safe-area-inset-left,0px)));' +
        'bottom:calc(96px + env(safe-area-inset-bottom,0px));' +
        'max-width:380px;margin-inline:auto;z-index:2147483000;' +
        'background:#0f172a;color:#fff;border:1px solid rgba(255,255,255,.18);' +
        'border-radius:16px;padding:12px 14px;box-shadow:0 10px 30px rgba(0,0,0,.35);' +
        'font-family:inherit;text-align:start';
      card.innerHTML =
        '<div style="display:flex;align-items:center;gap:10px">' +
          '<div style="flex:1;min-width:0">' +
             '<strong style="display:block;font-size:15px">تطبيق الكتالوج (اختياري)</strong>' +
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
      /* If rep mode turns on while the card is up, take it away;
         hide while an overlay/cart sheet is open. Event-driven
         only (see syncCard) — no timer. Body class only, no
         subtree, so this never scans the page. */
      lastWatchSig = '';
      if (window.MutationObserver) {
        watchObserver = new MutationObserver(syncCardSoft);
        watchObserver.observe(document.body, {
          attributes: true, attributeFilter: ['class']
        });
      }
      window.addEventListener('resize', syncCardSoft);
      window.addEventListener('storage', syncCardForce);
      window.addEventListener('hashchange', syncCardForce);
      syncCardForce();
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
