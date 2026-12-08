/* Home (M06), its menu (M08) and the profile sheet (M07). Layout and content follow the latest
   Figma frames "12 · Home · web search" and "13b · Drawer · header visible" (DesignHandoff-0925-Dev,
   exported 2026-09-29).
   - The black header with search stays put; the menu opens in place under it while the burger
     morphs into an X.
   - Approval cards page sideways with snap; Approve signs the order off, Review opens the approval.
   - 1007: every tile, header button and menu row goes to its branch (ui/kit.js UI.MENU).
   - 1008 (DES-41): search by type under the field (Parts, Fleet, Manuals, Orders), Fleet and Shopping
     Lists tiles; the Fleet count follows the location like Work Orders.
   - Profile (in the menu) holds the locations, which filter the work orders, and Sign out.
   - 1016 (second-opinion review F03, F06, F10, F16, F18): the chosen location sits under the greeting and opens the
     locations; approvals are labelled "All branches" (they are not filtered by location) and every card names its
     branch and why it needs sign-off. 1019 (owner): every request is the same simple case, Review and Approve (the
     warranty-only Review card is gone). Cards and rows grow with their text. (The 1016 summary and destination list were replaced in 1017.)
   - 1017 (owner, image 2): the landing matches the owner's reference screen: black header with rounded bottom
     corners over the status band, "+ Search SmartEquip" with a mic plate, a 2-line greeting with the first name in
     yellow, the approval card (Review, then Approve in identity yellow), a bar page indicator and 4 tiles (Work
     Orders, Browse Parts, Support Content, Scan), then Support & Knowledge and Recommended Parts (owner, 2nd request).
     The approved-frame version is kept as plan B in 1017/plan-b.
   State: #/home?sheet=profile|menu */
ARA.views.home = function (el, p) {
  var D = ARA.data, esc = ARA.esc, icon = ARA.icon;
  function pending() { return ARA.pendingApprovals(); }
  // ---------- recent orders & work orders, as web's Home table (web-full js/views/home.js renderOps): purchase orders
  // and active work orders in 1 feed, orders waiting for approval first, then the newest, 5 at most. Each card carries
  // the table's columns: WO# (or PO), issue with unit and machine (orders add priority and total), due, status and the
  // Approve action. Cards page sideways; a card opens its work order or order.
  var DBLCHEV = '<svg class="i ops-dblchev" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3,8.5 8,4 13,8.5"/><polyline points="3,13 8,8.5 13,13"/></svg>';
  function activeWOs() { return ARA.workOrders().filter(function (w) { return w.status !== 'Done' && !ARA.state.cancelled[w.id]; }); }
  function waitingAppr(o) { return D.approvals.find(function (ap) { return ap.wo === o.wo && !ARA.state.approved[ap.order] && !ARA.state.returned[ap.order]; }); }
  function woStatus(w) { return ARA.work ? ARA.work.status(w) : w.status; }
  // orders waiting for approval come first, each with Approve (owner): they are the pending approval requests, so
  // their work order's own card stands aside until the order is signed off
  function feed() {
    var ap = pending().map(function (a) { return { type: 'appr', item: a, date: 0, wait: true }; });
    var held = {}; ap.forEach(function (x) { held[x.item.wo] = true; });
    var po = ARA.orders().map(function (o) { return { type: 'po', item: o, date: new Date(o.placed), wait: !!waitingAppr(o) }; });
    var wo = activeWOs().filter(function (w) { return !held[w.id]; }).map(function (w) { return { type: 'wo', item: w, date: new Date(w.opened), wait: false }; });
    return ap.concat(po.concat(wo).sort(function (a, b) { return a.wait !== b.wait ? (a.wait ? -1 : 1) : b.date - a.date; })).slice(0, 5);
  }
  // owner's frame (2026-12): status pill and the priority chevrons on top, the order or WO number, then machine and
  // its reference beside Due and the date; Review and Approve on an order waiting for approval, View on the rest
  function apprCard(a) {
    var wo = ARA.wo(a.wo);
    return opsCard('approval', 'id', a.order, 'Order #' + a.order, wo ? wo.machine : a.machine, '#' + a.wo, a.needBy || (wo && wo.due) || '',
      ARA.ui.chip('Needs approval', 'danger'), apprActs(a.order));
  }
  function apprActs(order) {
    return '<button class="btn-o" type="button" data-review="' + esc(order) + '">Review</button><button class="btn-y" type="button" data-approve="' + esc(order) + '">Approve</button>';
  }
  function poCard(o) {
    var appr = waitingAppr(o);
    var wo = o.wo ? ARA.workOrders().find(function (w) { return w.id === o.wo; }) : null;
    var due = wo ? wo.due : o.placed;
    return opsCard('order', 'po', o.po, o.po, wo ? wo.machine : o.supplier, o.wo ? '#' + o.wo : '', due,
      appr ? ARA.ui.chip('Needs approval', 'danger') : ARA.ui.chip(o.status),
      appr ? apprActs(appr.order) : '<button class="btn-o" type="button" data-go="order" data-po="' + esc(o.po) + '">View order</button>');
  }
  function woCard(w) {
    return opsCard('work-order', 'id', w.id, 'WO #' + w.id, w.machine, w.equip, w.due, ARA.ui.chip(woStatus(w)),
      '<button class="btn-o" type="button" data-go="work-order" data-id="' + esc(w.id) + '">View work order</button>');
  }
  function opsCard(go, key, id, title, machine, ref, due, chip, acts) {
    return '<article class="card appr ops" data-card-go="' + go + '" data-card-' + key + '="' + esc(id) + '">' +
      '<div class="ops-top">' + chip + '<span class="ops-pri">' + DBLCHEV + '</span></div>' +
      '<button class="ops-id" type="button" data-go="' + go + '" data-' + key + '="' + esc(id) + '">' + esc(title) + '</button>' +
      '<div class="ops-grid"><span class="ops-m">' + esc(machine) + '</span><span class="ops-dl">Due</span>' +
        '<span class="ops-ref">' + esc(ref) + '</span><span class="ops-dd">' + esc(due) + '</span></div>' +
      '<div class="appr-actions ops-acts">' + acts + '</div>' +
    '</article>';
  }
  function cards() {
    var list = feed();
    if (!list.length) return '<article class="card appr done"><b>No recent activity</b></article>';
    return list.map(function (x) { return x.type === 'appr' ? apprCard(x.item) : x.type === 'po' ? poCard(x.item) : woCard(x.item); }).join('');
  }
  function dots() {
    var n = Math.max(1, feed().length);
    var h = '';
    for (var k = 0; k < n; k++) h += '<button type="button" class="dot' + (k ? '' : ' on') + '" data-dot="' + k + '" aria-label="Record ' + (k + 1) + ' of ' + n + '"></button>';
    return h;
  }
  // Quick actions, as on web (1021 branding reference web.svg): 4 count tiles, 2 x 2, the one that needs you in
  // yellow. They replace the 6 shortcut tiles; every one of those destinations stays in the menu (ui/kit.js UI.MENU).
  // Work orders and assets follow the location, and their accessible names say which.
  function where() { return ARA.state.location === 'all' ? 'all locations' : 'at ' + ARA.locationLabel().name; }
  function subline() {
    var d = ARA.tx.today();
    return d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' }) + ' • ' + ARA.locationLabel().name;
  }
  function tiles() {
    var n = pending().length, wos = activeWOs().length, units = ARA.assetsHere().length;
    return [
      ['approvals', 'shopping-cart-check', n, n === 1 ? 'Approval waiting' : 'Approvals waiting', n > 0, 'all branches'],
      ['work-orders', 'clipboard-list', wos, wos === 1 ? 'Active work order' : 'Active work orders', false, where()],
      ['fleet', 'truck-side', units, units === 1 ? 'Asset' : 'Assets', false, where()],
      ['suppliers', 'building', D.suppliers.length, 'Suppliers', false, ''],
    ].map(function (t) {
      return '<button class="card tile' + (t[4] ? ' on' : '') + '" type="button" data-go="' + t[0] + '" aria-label="' + esc(t[2] + ' ' + t[3].toLowerCase() + (t[5] ? ', ' + t[5] : '')) + '">' +
        '<span class="qt-top">' + icon(t[1]) + icon('angle-small-right', 'qt-chev') + '</span>' +
        '<b class="metric">' + t[2] + '</b><span class="tile-s">' + esc(t[3]) + '</span></button>';
    }).join('');
  }
  function renderTiles() { el.querySelector('#tiles').innerHTML = tiles(); }

  el.innerHTML =
    '<section class="view home">' +
      '<header class="hdr">' +
        // owner's frame (2026-12): the SmartEquip wordmark, then Search, Notifications and the menu as outlined plates
        '<div class="hdr-row">' + ARA.seLogo('dark') + '<span class="spacer"></span>' +
          '<button class="plate" type="button" aria-label="Search SmartEquip" data-go="search">' + icon('search') + '</button>' +
          '<button class="plate" type="button" aria-label="Notifications, ' + ARA.unread() + ' unread" data-go="notifications">' + icon('bell') + (ARA.unread() ? '<span class="dot-badge"></span>' : '') + '</button>' +
          '<button class="menu-btn plate" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="menu" data-open="menu">' +
            '<svg class="burger" viewBox="0 0 24 24" aria-hidden="true"><line class="b1" x1="2" y1="5" x2="22" y2="5"/><line class="b2" x1="2" y1="12" x2="22" y2="12"/><line class="b3" x1="2" y1="19" x2="22" y2="19"/></svg></button>' +
        '</div>' +
      '</header>' +
      '<div class="scroll-wrap"><div class="ptr" aria-hidden="true">' + ARA.activity() + '</div>' +
        '<div class="scroll" id="home-body">' +
          '<h1 class="greet">Welcome back, <span class="greet-name">' + esc(D.user.first) + '</span></h1>' +
          // today and the chosen location, as web's sub line under the greeting
          '<p class="greet-sub" id="greet-sub">' + esc(subline()) + '</p>' +
          '<div class="appr-sec" id="appr-sec">' +
            '<div class="ops-head"><h2 id="appr-h">Recent orders &amp; work orders</h2><button class="ops-all" type="button" data-go="work-orders">View all</button></div>' +
            '<div class="cards" id="cards" role="region" aria-roledescription="carousel" aria-labelledby="appr-h">' + cards() + '</div>' +
            '<div class="dots" id="dots">' + dots() + '</div></div>' +
          '<section class="qa-sec" aria-labelledby="qa-h">' +
            '<div class="ops-head"><h2 id="qa-h">Quick actions</h2>' +
              // News, as on web: opens Fleet news & updates in a sheet; the dot says there is news
              '<button class="ops-all news-btn" type="button" aria-label="News, fleet news and updates" aria-haspopup="dialog" data-open="news">News' + icon('newspaper') +
                (D.news.length ? '<span class="dot-badge" aria-hidden="true"></span>' : '') + '</button></div>' +
            '<div class="tiles" id="tiles">' + tiles() + '</div></section>' +
        '</div></div>' +
    '</section>' +
    '<div class="layer" id="layer"></div>';
  ARA.chrome({ status: 'light', indicator: 'dark' }); // 1021: white status icons over the black band (light) or #141416 (dark)

  var layer = el.querySelector('#layer'), scroll = el.querySelector('#home-body'), wrap = el.querySelector('.scroll-wrap');
  var track = el.querySelector('#cards'), dotsEl = el.querySelector('#dots');
  var open = null, lastFocus = null;

  // ---------- approval carousel: snap paging, dots follow, mouse drag on a computer
  function page() { return Math.round(track.scrollLeft / (track.firstElementChild.offsetWidth + 20)); }
  function syncDots() { var k = page(); dotsEl.querySelectorAll('.dot').forEach(function (d, i) { d.classList.toggle('on', i === k); }); }
  function goTo(k) { track.scrollTo({ left: k * (track.firstElementChild.offsetWidth + 20), behavior: ARA.reducedMotion ? 'auto' : 'smooth' }); }
  track.addEventListener('scroll', syncDots, { passive: true });
  (function mouseDrag() {
    var x0 = null, s0 = 0, moved = false;
    track.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse' || e.button) return; x0 = e.clientX; s0 = track.scrollLeft; moved = false; track.classList.add('dragging'); });
    window.addEventListener('pointermove', function (e) { if (x0 == null) return; var k = track.getBoundingClientRect().width / track.offsetWidth || 1; var dx = (e.clientX - x0) / k; if (Math.abs(dx) > 4) moved = true; track.scrollLeft = s0 - dx; });
    window.addEventListener('pointerup', function () {
      if (x0 == null) return;
      var start = Math.round(s0 / (track.firstElementChild.offsetWidth + 20)), delta = track.scrollLeft - s0;
      x0 = null; track.classList.remove('dragging');
      var n = track.children.length;
      goTo(Math.max(0, Math.min(n - 1, start + (delta > 40 ? 1 : delta < -40 ? -1 : 0))));
    });
    track.addEventListener('click', function (e) { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
  })();
  function approve(btn) {
    var order = btn.dataset.approve, c = btn.closest('.ops');
    if (btn.getAttribute('aria-busy') === 'true' || !ARA.pendingApprovals().some(function(a){return String(a.order)===String(order);})) return;
    btn.innerHTML = ARA.activity();
    btn.setAttribute('aria-busy', 'true');
    setTimeout(function () {
      var ap = ARA.approval(order);
      if (!ARA.pendingApprovals().some(function(a){return String(a.order)===String(order);})) return;
      var w=ARA.wo(ap.wo), unit=w && ARA.asset(w.equip);
      try { ARA.tx.fulfill(ap.items.map(function(i){return {id:'approval-'+ap.order+'-'+i.pn,pn:i.pn,qty:i.qty,wo:ap.wo,unit:unit && unit.equip,serial:unit && unit.serial,shipTo:ap.shipTo,backorderAccepted:!!ap.backorderAccepted};}),{shipTo:ap.shipTo,needBy:ap.needBy,wo:ap.wo,from:'approval',idempotencyKey:'approval:'+ap.order}); }
      catch(err) { btn.removeAttribute('aria-busy'); btn.textContent='Approve'; ARA.toast('Request remains pending. Open it to review: '+err.message,'exclamation'); return; }
      ARA.state.approved[order] = true; ARA.save();
      ARA.toast('Order #' + order + ' approved', 'check');
      renderTiles();
      ARA.animate(c, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-8px) scale(.96)' }], { duration: 260 }).then(function () {
        track.innerHTML = cards();
        dotsEl.innerHTML = dots();
        track.scrollLeft = 0;
        if (track.firstElementChild) ARA.animate(track.firstElementChild, [{ opacity: 0, transform: 'translateX(24px)' }, { opacity: 1, transform: 'none' }], { duration: 480, easing: ARA.SPRING, fill: 'none' });
      });
    }, ARA.reducedMotion ? 0 : 650);
  }

  // ---------- menu: in place under the fixed header, burger morphs into an X (owner's frame, 2026-12): a Menu title,
  // Profile and Location view as outlined cards with a chevron (each opens its sheet), then Operations, Parts and
  // Knowledge groups; the current screen sits on a brand-tint band, Approvals carries its count
  var menu = null, menuBtn = el.querySelector('.menu-btn');
  function MI(d) { return '<svg class="i" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; }
  var MICONS = {
    home: MI('<path d="M3.5 10.2 12 3.5l8.5 6.7V19a1.5 1.5 0 0 1-1.5 1.5h-4.2v-5.3a2.8 2.8 0 0 0-5.6 0v5.3H5A1.5 1.5 0 0 1 3.5 19Z"/>'),
    orders: MI('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h6"/>'),
    approvals: MI('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5"/><path d="m9 14.5 2 2 4-4"/>'),
    fleet: MI('<circle cx="7" cy="16.5" r="3.5"/><circle cx="7" cy="16.5" r="1"/><circle cx="18" cy="18" r="2"/><path d="M4 13V6h7l2 6"/><path d="M8 6v6"/><path d="M13 12h5.5a1.5 1.5 0 0 1 1.5 1.5V16"/><path d="M10.5 18H16"/><path d="M16 12V8"/>'),
    search: MI('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.9-4.9"/>'),
    lists: MI('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r=".6" fill="currentColor"/><circle cx="4.5" cy="12" r=".6" fill="currentColor"/><circle cx="4.5" cy="18" r=".6" fill="currentColor"/>'),
    manuals: MI('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5"/><path d="m9 14.5 2 2 4-4"/>'),
    bell: MI('<path d="M6 9.5a6 6 0 0 1 12 0c0 6.5 2.5 8 2.5 8h-17S6 16 6 9.5Z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>'),
    kb: MI('<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5Z"/><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v16h5.5a1.5 1.5 0 0 0 1.5-1.5Z"/><path d="M6.5 8h2M6.5 11h2M15.5 8h2M15.5 11h2"/>'),
    diag: MI('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5"/><path d="m12 12 3-3"/>'),
  };
  ARA.ui.MENU = [
    ['#', 'Operations'], ['home', 'Home', 'home'], ['orders', 'Orders', 'work-orders'], ['approvals', 'Approvals', 'approvals'], ['fleet', 'Fleet', 'fleet'],
    ['#', 'Parts'], ['search', 'Search parts', 'search'], ['lists', 'Lists', 'lists'],
    ['#', 'Knowledge'], ['manuals', 'Manuals & docs', 'manuals'], ['kb', 'Knowledge base', 'kb'], ['diag', 'Diagnostics', 'diagnostics'],
  ];
  function locInfo(id) {
    if (id === 'all') return { name: 'All locations', sub: D.locations.reduce(function (n, l) { return n + l.units; }, 0) + ' units • ' + D.locations.length + ' branches' };
    var l = ARA.loc(id); return { name: l.name, sub: l.units + ' units • ' + l.address.replace(/,\s*[^,]+$/, '') };
  }
  var PIN = MI('<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.3"/>');
  function menuHtml() {
    var L = locInfo(ARA.state.location), here = ARA.state.location === 'all' ? 'All locations' : L.name;
    return '<nav class="menu-panel" id="menu" aria-label="Menu">' +
      '<h1 class="m-title stag">Menu</h1>' +
      '<h3 class="m-label stag">Profile</h3>' +
      '<button class="m-card stag" type="button" data-open="profile" aria-haspopup="dialog"><span class="m-av">' + esc(D.user.initials) + '</span>' +
        '<span class="m-txt"><b>' + esc(D.user.short) + '</b><small>' + esc(here) + '</small></span>' + icon('angle-small-down', 'm-chev') + '</button>' +
      '<h3 class="m-label stag">Location view</h3>' +
      '<button class="m-card stag" type="button" data-open="locations" aria-haspopup="dialog"><span class="m-pin">' + PIN + '</span>' +
        '<span class="m-txt"><b>' + esc(L.name) + '</b><small>' + esc(L.sub) + '</small></span>' + icon('angle-small-down', 'm-chev') + '</button>' +
      ARA.ui.MENU.map(function (r) {
        if (r[0] === '#') return '<h3 class="m-group stag">' + r[1] + '</h3>';
        var n = r[2] === 'approvals' ? pending().length : 0;
        return '<button class="m-row stag" type="button"' + (r[2] === 'home' ? ' aria-current="page" data-menu-close' : r[2] ? ' data-menu-go="' + r[2] + '"' : ' data-nb="Diagnostics"') + '>' + MICONS[r[0]] + '<span>' + esc(r[1]) + '</span>' +
          (n ? '<span class="m-count">' + n + '</span>' : '') + '</button>';
      }).join('') +
    '</nav>';
  }
  function openMenu() {
    if (menu) return;
    wrap.insertAdjacentHTML('beforeend', menuHtml());
    menu = wrap.querySelector('.menu-panel');
    menuBtn.setAttribute('aria-expanded', 'true');
    menuBtn.setAttribute('aria-label', 'Close menu');
    scroll.inert = true;
    scroll.getAnimations().forEach(function (a) { a.cancel(); });
    ARA.animate(scroll, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(0.94) translateY(12px)' }], { duration: 300, fill: 'forwards' });
    ARA.animate(menu, [{ opacity: 0 }, { opacity: 1 }], { duration: 180, fill: 'none' });
    menu.querySelectorAll('.stag').forEach(function (n, i) {
      ARA.animate(n, [{ opacity: 0, transform: 'translateY(-12px)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: 60 + i * 22, easing: ARA.SPRING, fill: 'backwards' });
    });
    if (!ARA.flags.capture) { var f = menu.querySelector('[aria-current]'); if (f) f.focus({ preventScroll: true }); }
  }
  function closeMenu(quick) {
    if (!menu) return Promise.resolve();
    var m = menu, items = [].slice.call(m.querySelectorAll('.stag'));
    menu = null;
    menuBtn.setAttribute('aria-expanded', 'false');
    menuBtn.setAttribute('aria-label', 'Open menu');
    m.inert = true;
    items.forEach(function (n, i) {
      n.getAnimations().forEach(function (a) { a.cancel(); });
      ARA.animate(n, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-8px)' }], { duration: 160, delay: quick ? 0 : (items.length - i) * 8, fill: 'forwards' });
    });
    var gone = ARA.animate(m, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, delay: quick ? 60 : 120, fill: 'forwards' }).then(function () { m.remove(); });
    scroll.inert = false;
    scroll.getAnimations().forEach(function (a) { a.cancel(); });
    ARA.animate(scroll, [{ opacity: 0, transform: 'scale(0.94) translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 560, delay: 110, easing: ARA.SPRING, fill: 'backwards' });
    if (!ARA.flags.capture) menuBtn.focus({ preventScroll: true });
    return gone;
  }

  // ---------- profile sheet: who is signed in, locations, sign out
  function onClosed() {
    open = null;
    history.replaceState(null, '', '#/home');
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
  }
  function openProfile() {
    open = IOS.sheet(layer,
      '<div class="sheet-hd prof"><span class="avatar">' + esc(D.user.initials) + '</span><div><h2 id="prof-title">' + esc(D.user.name) + '</h2><p>' + esc(D.user.role + ' · ' + D.fleet.name) + '</p></div>' +
        '<button class="close" type="button" aria-label="Close" data-close>' + icon('cross-small') + '</button></div>' +
      appearance() +
      '<div class="group"><button class="row-danger" type="button" data-signout>Sign Out</button></div>',
      { label: 'prof-title', onClose: onClosed });
    window.ARATheme.bind(layer.querySelector('.appearance'));
  }
  // ---------- Locations (owner's frame): a centred title and "Select a location to view", rows with a pin, the
  // current one on a grey band with a check; the choice takes effect on Apply
  var pickLoc = null;
  function openLocations() {
    pickLoc = ARA.state.location;
    var ids = ['all'].concat(D.locations.map(function (l) { return l.id; }));
    open = IOS.sheet(layer,
      '<div class="lx-hd"><div><h2 id="lx-title">Locations</h2><p>Select a location to view</p></div>' +
        '<button class="lx-x" type="button" aria-label="Close" data-close><svg class="i" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>' +
      '<div class="lx-list scrollable" role="radiogroup" aria-labelledby="lx-title">' + ids.map(function (id) {
        var r = locInfo(id), on = id === pickLoc;
        return '<button class="lx-row' + (on ? ' on' : '') + '" type="button" role="radio" aria-checked="' + on + '" data-loc="' + id + '">' + PIN +
          '<span class="lx-txt"><b>' + esc(r.name) + '</b><small>' + esc(r.sub) + '</small></span>' + icon('check', 'tick') + '</button>';
      }).join('') + '</div>' +
      '<div class="lx-foot"><button class="btn-y lx-apply" type="button" data-loc-apply>Apply</button></div>',
      { label: 'lx-title', onClose: onClosed });
    open.el.classList.add('lx-sheet');
    var cur = layer.querySelector('.lx-row.on');
    if (cur) { cur.scrollIntoView({ block: 'nearest' }); if (!ARA.flags.capture) cur.focus({ preventScroll: true }); }
  }
  // ---------- Fleet news & updates (web's News dropdown, owner's sheet frame): recalls, bulletins and notices, then the
  // newest how-to; a kicker with its tone, the title and a 1-line summary; View all opens the Knowledge Base
  var TRIANGLE = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M10.3 3.9 2.4 17.6A2 2 0 0 0 4.1 20.6h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9.5v4.2"/><path d="M12 17h.01"/></svg>';
  function openNews() {
    var K = { Recall: ['Recall', 'danger', TRIANGLE], Bulletin: ['Service Bulletin', 'warning', icon('bell')], Notice: ['Fleet Update', 'neutral', icon('newspaper')] };
    var items = D.news.map(function (n) { return { id: n.id, k: K[n.kind] || K.Notice, title: n.title, text: n.summary }; })
      .concat(D.kb.slice(0, 1).map(function (a) { return { id: a.id, k: ['Knowledge Base', 'neutral', icon('notebook')], title: a.title, text: a.summary }; }));
    open = IOS.sheet(layer,
      '<div class="news-hd"><h2 id="news-title">Fleet news &amp; updates</h2><button class="news-x" type="button" aria-label="Close" data-close><svg class="i" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>' +
      '<ul class="news-list scrollable">' + items.map(function (x) {
        return '<li><button class="news-row" type="button" data-news-go="' + esc(x.id) + '"><span class="news-k t-' + x.k[1] + '">' + x.k[2] + esc(x.k[0]) + '</span>' +
          '<b>' + esc(x.title) + '</b><span class="news-t">' + esc(x.text) + '</span></button></li>';
      }).join('') + '</ul>' +
      '<div class="news-foot"><button class="btn-y news-all" type="button" data-news-all>View all</button></div>',
      { label: 'news-title', onClose: function () { if (leaving) open = null; else onClosed(); } });
    open.el.classList.add('news-sheet');
  }
  // a row or View all leaves Home: the sheet lets go of the page, then the route changes (no return to #/home)
  var leaving = false;
  function leaveNews(route, params) { leaving = true; open.close(); ARA.go(route, params); }
  // Appearance: System, Light, Dark as an iOS segmented control; shared/theme.js applies and saves the choice
  function appearance() {
    var T = window.ARATheme;
    return '<h3 class="grp-label" id="prof-appearance">Appearance</h3>' +
      '<div class="segi appearance" role="radiogroup" aria-labelledby="prof-appearance" aria-describedby="prof-appearance-foot"><span class="segi-thumb" aria-hidden="true"></span>' +
      T.prefs.map(function (p) {
        var on = T.pref() === p;
        return '<button class="segi-btn" type="button" role="radio" aria-checked="' + on + '" tabindex="' + (on ? 0 : -1) + '" data-theme-pref="' + p + '"><span class="lbl">' + T.labels[p] + '</span></button>';
      }).join('') + '</div>' +
      '<p class="grp-foot" id="prof-appearance-foot">System matches this iPhone’s Light or Dark setting.</p>';
  }
  function chooseLocation(btn) {
    pickLoc = btn.dataset.loc;
    layer.querySelectorAll('.lx-row').forEach(function (b) { var on = b === btn; b.setAttribute('aria-checked', String(on)); b.classList.toggle('on', on); });
    ARA.animate(btn.querySelector('.tick'), [{ transform: 'scale(0.4)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 420, easing: ARA.SPRING, fill: 'none' });
  }
  function applyLocation() {
    var changed = pickLoc && pickLoc !== ARA.state.location;
    if (changed) { ARA.state.location = pickLoc; ARA.save(); }
    open && open.close();
    if (!changed) return;
    // the menu behind the sheet shows the new location on its cards
    if (menu) { var tmp = document.createElement('div'); tmp.innerHTML = menuHtml(); menu.innerHTML = tmp.firstChild.innerHTML; }
    renderTiles();
    el.querySelector('#greet-sub').textContent = subline();
    track.innerHTML = cards(); dotsEl.innerHTML = dots(); track.scrollLeft = 0;
    ARA.toast('Viewing ' + locInfo(pickLoc).name, 'check');
    // the counts that follow the location pulse
    el.querySelectorAll('.tile[data-go="work-orders"] .metric, .tile[data-go="fleet"] .metric').forEach(function (m) {
      ARA.animate(m, [{ transform: 'scale(1.35)', color: 'var(--accent-text)' }, { transform: 'scale(1)', color: 'var(--ink)' }], { duration: 600, easing: ARA.SPRING, fill: 'none' });
    });
  }
  function signOut() {
    IOS.actionSheet({
      title: 'Sign out of Mid-County?',
      message: 'You will need your password to sign in again on this iPhone.',
      actions: [
        { label: 'Sign Out', style: 'destructive', handler: function () { ARA.signOut(); ARA.replace('login', 'fade'); } },
        { label: 'Cancel', style: 'cancel' },
      ],
    });
  }

  function onClick(e) {
    var t = e.target.closest('button');
    if (t && t.dataset.menuGo) { var dest = t.dataset.menuGo; closeMenu(true); ARA.go(dest); return; }
    if (t && t.hasAttribute('data-voice-go')) { ARA.go('search', { voice: ARA.state.micAsked ? (ARA.state.micAllowed ? '1' : 'denied') : 'ask' }); return; }
    if (t && t.dataset.out) { ARA.toast(t.dataset.out + ' is coming soon', 'time-past'); return; }
    if (t && t.dataset.go) { ARA.kitClick(e); return; }
    // a tap anywhere on a recent-record card opens it, as its WO# or PO link does
    var rec = !t && e.target.closest('[data-card-go]');
    if (rec) { ARA.go(rec.dataset.cardGo, rec.dataset.cardPo ? { po: rec.dataset.cardPo } : { id: rec.dataset.cardId }); return; }
    if (!t) return;
    if (t.hasAttribute('data-close')) { open && open.close(); return; }
    if (t.hasAttribute('data-menu-close')) { closeMenu(); return; }
    if (t.dataset.open === 'news') { lastFocus = t; leaving = false; openNews(); return; }
    if (t.dataset.newsGo) { leaveNews('article', { id: t.dataset.newsGo }); return; }
    if (t.hasAttribute('data-news-all')) { leaveNews('kb'); return; }
    if (t.dataset.open === 'menu') { if (menu) closeMenu(); else openMenu(); return; }
    if (t.dataset.open === 'profile') { lastFocus = t; openProfile(); return; }
    if (t.dataset.open === 'locations') { lastFocus = t; openLocations(); return; }
    if (t.dataset.loc) { chooseLocation(t); return; }
    if (t.hasAttribute('data-loc-apply')) { applyLocation(); return; }
    if (t.dataset.approve) { approve(t); return; }
    if (t.dataset.review) { ARA.go('approval', { id: t.dataset.review }); return; }
    if (t.dataset.dot) { goTo(+t.dataset.dot); return; }
    if (t.hasAttribute('data-signout')) { signOut(); return; }
    if (t.dataset.nb) ARA.notBuilt(t.dataset.nb);
  }
  function onKey(e) {
    if (e.key !== 'Escape' || document.querySelector('.as-host')) return;
    if (open) open.close(); else if (menu) closeMenu();
  }
  el.addEventListener('click', onClick);
  document.addEventListener('keydown', onKey);
  var detachPtr = IOS.pullToRefresh(scroll, el.querySelector('.ptr'), function () {
    return new Promise(function (r) { setTimeout(r, 1200); }).then(function () { ARA.toast('Up to date', 'check'); });
  });

  if (p.sheet === 'profile') openProfile();
  if (p.sheet === 'locations') openLocations();
  if (p.sheet === 'menu') openMenu();

  return function () { document.removeEventListener('keydown', onKey); detachPtr(); };
};
