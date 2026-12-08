/* ARA prototype runtime, shared by the mobile and web builds.
   Classic script on purpose: ES modules and fetch() are blocked when the prototype is opened from file://.
   Routes are hashes with optional state, so any screen state can be deep-linked:
     #/splash?phase=boot&msg=3&hold=1   #/login?state=error   #/home?sheet=locations
   Query flags on the page URL: ?capture=1 (artboard at 1:1, no frame, no motion), ?device=1 (force phone layout), ?hour=9 (greeting)
   Navigation animates: the old page stays mounted (inert) while the new one comes in, then is removed.
   #app[data-view] changes only when a transition has finished. */
(function () {
  'use strict';
  var D = window.ARA_DATA;
  // demo state survives a reload within the tab (sessionStorage); a fresh tab starts clean
  function fresh() { return { location: 'all', signedIn: false, cart: [], approved: {}, returned: {}, read: {}, placed: [], cancelled: {}, newWOs: [], nextPO: null, ctx: {}, lists: null, pushAsked: false, search: {}, stockUsed: {}, submissions: {}, nextLine: 1, nextPick: 0, transfers: 4410, returnTo: null, woCart: {}, woEdits: {}, archived: {} }; }
  function load() {
    try { var s = JSON.parse(sessionStorage.getItem('ara-1015-m-state')); if (s) return Object.assign(fresh(), s); } catch (e) { /* private mode */ }
    return fresh();
  }
  var page = new URLSearchParams(location.search);
  var ARA = window.ARA = {
    data: D,
    views: {},
    state: load(),
    flags: { capture: page.has('capture'), device: page.has('device'), hour: page.has('hour') ? +page.get('hour') : null },
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches || page.has('capture'),
    platform: 'mobile',
  };
  // iOS motion: the UIKit sheet and navigation curve, and 2 springs (sampled damped springs)
  ARA.EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';
  ARA.SPRING = 'linear(0, 0.0367, 0.127, 0.2463, 0.3765, 0.505, 0.6235, 0.7272, 0.8142, 0.8842, 0.9382, 0.9779, 1.0056, 1.0234, 1.0335, 1.0379, 1.0381, 1.0357, 1.0316, 1.0268, 1.0218, 1.017, 1.0126, 1.0089, 1.0059, 1.0035, 1.0016, 1.0003, 0.9994, 0.9989, 0.9986, 0.9985, 0.9986, 0.9987, 0.9989, 0.9991, 1)';
  var current = null, pendingAnim = null;


  // review links (hub, tests): ?review=1 opens signed in as Sarah; &cart=1 pre-fills 2 cart lines if empty
  if (page.has('review')) { ARA.state.signedIn = true; ARA.state.pushAsked = true; }
  if (page.has('cart') && !ARA.state.cart.length) { ARA.state.cart = [{ pn: 'JLG-4120-118', qty: 2, wo: '100118' }, { pn: 'SKJ-103100', qty: 1, wo: null }]; }
  ARA.save = function () { try { sessionStorage.setItem('ara-1015-m-state', JSON.stringify(ARA.state)); } catch (e) { /* private mode */ } };
  ARA.reset = function () { ARA.state = fresh(); ARA.save(); };
  ARA.signOut = function () { ARA.state.signedIn = false; ARA.save(); };
  // presenter: fresh demo data but still signed in (Back to root, walkthroughs)
  ARA.resetDemo = function () { ARA.state = fresh(); ARA.state.signedIn = true; ARA.state.pushAsked = true; ARA.save(); };

  // ---------- data lookups shared by every view
  ARA.part = function (pn) { return D.parts.find(function (p) { return p.pn === pn; }); };
  ARA.machine = function (key) { return D.machines[key]; };
  ARA.supplier = function (id) { return D.suppliers.find(function (s) { return s.id === id || s.name === id; }); };
  ARA.supplierOf = function (pn) { var p = ARA.part(pn); return ARA.supplier(p.machine ? ARA.machine(p.machine).supplier : p.supplier); };
  // 1016 (review F05): the recall that touches a unit or a part, with what is known about the unit's fitted lot.
  //   status 'affected' (the recalled lot is fitted), 'unknown' (lot not recorded), 'clear' (another lot is fitted)
  ARA.recallFor = function (unit) {
    var n = (D.news || []).find(function (x) { return x.kind === 'Recall' && x.units && x.units.indexOf(unit) >= 0; });
    if (!n) return null;
    var lot = n.lots ? n.lots[unit] : null;
    return { item: n, unit: unit, lot: lot, status: !lot ? 'unknown' : lot === n.lot ? 'affected' : 'clear' };
  };
  ARA.recallPart = function (pn) { return (D.news || []).find(function (x) { return x.kind === 'Recall' && x.parts && x.parts.indexOf(pn) >= 0; }) || null; };
  // the note for a unit (asset, work order) or for an order that carries a recalled part (approval)
  ARA.recallNote = function (unit, items) {
    var link = function (n) { return ' <button type="button" class="link" data-go="article" data-id="' + n.id + '">Read the recall</button>'; };
    var r = unit && ARA.recallFor(unit), part = items && items.map(function (it) { return ARA.recallPart(it.pn); }).filter(Boolean)[0];
    if (part) {
      var pn = part.parts[0], st = r && r.item === part ? r.status : null;
      return ARA.ui.banner('<b>Recall replacement in this order.</b> ' + '<span class="nw">' + ARA.esc(pn) + '</span>' + (st === 'affected' ? ' replaces the lot ' + part.lot + ' valve fitted to <span class="nw">' + ARA.esc(unit) + '</span>.' : st === 'unknown' ? ' is for <span class="nw">' + ARA.esc(unit) + '</span>, whose fitted lot is not recorded.' : '.') +
        (part.replacementLot ? ' New stock ships from lot ' + part.replacementLot + ', which the recall does not cover.' : '') + link(part), 'warning', 'exclamation');
    }
    if (!r || r.status === 'clear') return '';
    var n = r.item;
    return ARA.ui.banner('<b>Recall: ' + ARA.esc(n.title.replace(/^Part recall: /, '')).replace(/([A-Z]{2,4}-\d+)/g, '<span class="nw">$1</span>') + '.</b> ' + (r.status === 'affected'
      ? 'The valve on <span class="nw">' + ARA.esc(unit) + '</span> is from lot ' + n.lot + ', which may stick open. Replace it at no charge.'
      : 'The lot of the valve on <span class="nw">' + ARA.esc(unit) + '</span> is not recorded. Check the number stamped on the valve body: lot ' + n.lot + ' needs replacing.') + link(n), 'danger', 'exclamation');
  };
  ARA.loc = function (id) { return D.locations.find(function (l) { return l.id === id; }); };
  ARA.wo = function (id) { return ARA.allWorkOrders().find(function (w) { return w.id === id; }); };
  // 1208 (owner, as web SE.allWorkOrders): edits made on the work order (status, priority, assignee, due,
  // submitted orders) lay over the record
  ARA.allWorkOrders = function () {
    var ed = ARA.state.woEdits || {};
    return ARA.state.newWOs.concat(D.workOrders).map(function (w) { return ed[w.id] ? Object.assign({}, w, ed[w.id].set) : w; });
  };
  // 1208 (owner, as web): each work order has its own cart (state.woCart[id]), seeded from the record's cart
  ARA.woCart = function (id) {
    var wc = ARA.state.woCart || (ARA.state.woCart = {});
    if (!wc[id]) { var w = D.workOrders.concat(ARA.state.newWOs).find(function (x) { return x.id === id; }); wc[id] = w && w.cart ? JSON.parse(JSON.stringify(w.cart)) : []; }
    return wc[id];
  };
  ARA.approval = function (id) { return D.approvals.find(function (a) { return a.order === id; }); };
  ARA.pendingApprovals = function () { return D.approvals.filter(function (a) { return !ARA.state.approved[a.order] && !ARA.state.returned[a.order]; }); };
  ARA.orders = function () { return ARA.state.placed.concat(D.orders); };
  ARA.order = function (po) { return ARA.orders().find(function (o) { return o.po === po; }); };
  ARA.unread = function () { return D.notifications.filter(function (n) { return n.unread && !ARA.state.read[n.id]; }).length; };
  // cart: lines are { pn, qty, wo }
  ARA.cartCount = function () { return ARA.state.cart.reduce(function (n, l) { return n + l.qty; }, 0); };
  ARA.cartTotal = function () { return ARA.state.cart.reduce(function (n, l) { return n + ARA.part(l.pn).price * l.qty; }, 0); };
  ARA.addToCart = function (pn, qty, wo) {
    var l = ARA.state.cart.find(function (x) { return x.pn === pn; });
    if (l) l.qty += qty; else ARA.state.cart.push({ pn: pn, qty: qty, wo: wo || null });
    ARA.save();
    var n = ARA.cartCount();
    document.querySelectorAll('[data-cart-badge]').forEach(function (b) { b.hidden = !n; if (b.parentNode) b.parentNode.setAttribute('aria-label', 'Cart, ' + n + ' items'); });
  };


  // place an order: 1 PO per supplier from lines [{pn, qty, wo}], newest first in order history.
  // Used by checkout (Sarah orders directly) and by approvals (approving a technician's request).
  // o: { shipTo, needBy, note, wo, from } ; returns the new orders
  ARA.placeOrder = function (lines, o) {
    o = o || {};
    var bySup = {};
    lines.forEach(function (l) { var s = ARA.supplierOf(l.pn).name; (bySup[s] = bySup[s] || []).push({ pn: l.pn, qty: l.qty }); });
    var now = new Date(), when = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ', ' + now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    var made = Object.keys(bySup).map(function (sup) {
      var n = (ARA.state.nextPO || ARA.data.nextPO); ARA.state.nextPO = n + 1;
      var items = bySup[sup];
      return { po: 'PO-' + n, wo: o.wo || (lines.find(function (l) { return l.wo; }) || {}).wo || null, supplier: sup, status: 'Submitted', tone: 'info',
        placed: now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }), eta: 'Awaiting supplier confirmation', carrier: 'Pending', tracking: null,
        shipTo: o.shipTo || 'austin', needBy: o.needBy || null, note: o.note || '', from: o.from || 'cart', isNew: true,
        items: items, steps: [['Submitted', when], ['Confirmed by ' + sup, null], ['Shipped', null], ['Delivered', null]],
        total: Math.round(items.reduce(function (t, i) { return t + ARA.part(i.pn).price * i.qty; }, 0) * 100) / 100 };
    });
    ARA.state.placed = made.concat(ARA.state.placed);
    ARA.save();
    return made;
  };

  // ---------- 1008: fleet assets, search context, shopping lists (Design issues DES-28, DES-44 to 52)
  // every unit in the fleet with its model: { equip, serial, location, hours, status, year, lastService, warranty, model, machine, make }
  ARA.assets = function () {
    var out = [];
    Object.keys(D.machines).forEach(function (k) { var m = D.machines[k]; m.units.forEach(function (u) { out.push(Object.assign({ model: k, machine: m.name, make: m.make }, u)); }); });
    return out;
  };
  ARA.asset = function (equip) { return ARA.assets().find(function (a) { return a.equip === equip || a.serial === equip; }); };
  // assets at the chosen location (fleet supervisor sees all; a branch choice scopes it)
  ARA.assetsHere = function () {
    if (ARA.state.location === 'all') return ARA.assets();
    var name = ARA.loc(ARA.state.location).name;
    return ARA.assets().filter(function (a) { return a.location === name; });
  };
  // search context (the filter bar): { wo, equip, serial, model }. A work order fills equip, serial and
  // model; a serial is what unlocks price and availability for serial-priced parts on the part card.
  ARA.ctx = function () { return ARA.state.ctx || {}; };
  ARA.setContext = function (o) {
    var c = Object.assign({}, ARA.ctx(), o);
    if (o.wo) { var w = ARA.wo(o.wo); var a = w && ARA.asset(w.equip); if (a) { c.equip = a.equip; c.serial = a.serial; c.model = a.model; } }
    if (o.equip && !o.wo) { var a2 = ARA.asset(o.equip); if (a2) { c.serial = a2.serial; c.model = a2.model; } }
    Object.keys(c).forEach(function (k) { if (c[k] == null || c[k] === '') delete c[k]; });
    ARA.state.ctx = c; ARA.save(); return c;
  };
  ARA.clearContext = function (key) {
    if (!key) ARA.state.ctx = {};
    else { var c = Object.assign({}, ARA.ctx()); delete c[key]; if (key === 'wo') { delete c.equip; delete c.serial; } if (key === 'equip') delete c.serial; ARA.state.ctx = c; }
    ARA.save();
  };
  // part card condition: serial-priced parts show price only with a serial in context
  // the serial must belong to a unit of the part's own model (a work order's unit counts)
  ARA.priceVisible = function (p) { var c = ARA.ctx(); return !p.serialPricing || (!!c.serial && (!p.machine || c.model === p.machine)); };
  // parts that share an identity across suppliers form 1 search group
  ARA.partGroup = function (p) { return p.identity ? D.parts.filter(function (x) { return x.identity === p.identity; }) : [p]; };
  // shopping lists: the fleet's curated lists, editable by Sarah (full permissions); edits persist in the session
  ARA.lists = function () {
    if (!ARA.state.lists) ARA.state.lists = JSON.parse(JSON.stringify(D.shoppingLists));
    return ARA.state.lists;
  };
  ARA.list = function (id) { return ARA.lists().find(function (l) { return l.id === id; }); };
  ARA.saveLists = function () { ARA.save(); };
  // ---------- helpers
  ARA.esc = function (s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  };
  ARA.icon = function (name, cls) {
    return '<svg class="i ' + (cls || '') + '" aria-hidden="true" focusable="false"><use href="#i-' + name + '"/></svg>';
  };
  ARA.money = function (n) {
    return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };
  // branch locale (DES-47 use case 5 state 2): a branch outside the US shows catalog prices in its currency
  ARA.branchCurrency = function () {
    var l = ARA.state.location !== 'all' && ARA.loc(ARA.state.location);
    if (!l || !l.currency || l.currency === 'USD') return null;
    return { code: l.currency, name: l.currencyName, branch: l.name, fmt: function (n) { return '$' + (n * l.rate).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); } };
  };
  // 1017: SmartEquip artwork from the brand registry (_src/branding, built into window.ARA_BRAND). on = the surface:
  // 'light' (positive art), 'dark' (negative art) or 'auto' (follows the theme, switches live). kind 'symbol' = the
  // compact mark where the full wordmark does not fit. Drawn straight on the surface with its clear space (theme.css
  // .se-logo); never recolored, dimmed or boxed (draft guideline 2340:5010).
  ARA.seLogo = function (on, label, kind) {
    var B = window.ARA_BRAND, keys = kind === 'symbol' ? ['symbol', 'symbolReverse'] : ['fullColor', 'negative'];
    function art(key, cls) { var a = B[key]; return '<svg class="se-art ' + cls + '" viewBox="' + a.viewBox + '" aria-hidden="true" focusable="false">' + a.svg + '</svg>'; }
    var inner = on === 'light' ? art(keys[0], 'v-light') : on === 'dark' ? art(keys[1], 'v-dark') : art(keys[0], 'v-light') + art(keys[1], 'v-dark');
    return '<span class="se-logo' + (kind === 'symbol' ? ' se-symbol' : '') + (on === 'auto' ? ' se-auto' : '') + '" role="img" aria-label="' + ARA.esc(label || 'SmartEquip') + '">' + inner + '</span>';
  };
  // Mid-County Rental wordmark (midcnt/, A360Z's final mark): the fleet's identity on the splash and in the
  // "Powered by" lines. text = the wordmark colour for the background, accent = the roof chevron
  ARA.mcLogo = function (text, accent, label) {
    var p = window.ARA_MC.paths.map(function (x) { return '<path d="' + x.d + '" fill="' + (x.accent ? accent : text) + '"/>'; }).join('');
    return '<svg class="logo mc-logo" viewBox="' + window.ARA_MC.viewBox + '" role="img" aria-label="' + (label || 'Mid-County Rental') + '">' + p + '</svg>';
  };
  // Mid-County Rental icon: the roof chevron of the wordmark on the dark plate (app icon, location rows)
  ARA.mark = function (plate, fg) {
    var c = window.ARA_MC.paths.find(function (x) { return x.accent; });
    return '<svg class="mark" viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="11" fill="' + (plate || '#1E1E1E') + '"/>' +
      '<svg x="7" y="12" width="34" height="24" viewBox="176 3 42 25"><path d="' + c.d + '" fill="' + (fg || 'var(--brand)') + '"/></svg></svg>';
  };

  // brand spinner (design system Core/Spinner: track + arc), used on the boot screen
  ARA.spinner = function (cls) {
    return '<svg class="spinner ' + (cls || '') + '" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="13" fill="none" class="track"/><path d="M16 3 A13 13 0 0 1 29 16" fill="none" class="arc"/></svg>';
  };
  // iOS activity indicator: 8 spokes, stepped rotation (UIActivityIndicatorView, medium)
  ARA.activity = function (cls) {
    var s = '';
    for (var k = 0; k < 8; k++) s += '<rect x="10.8" y="1.5" width="2.4" height="6" rx="1.2" transform="rotate(' + (k * 45) + ' 12 12)" opacity="' + (0.22 + k * 0.11).toFixed(2) + '"/>';
    return '<svg class="activity ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor">' + s + '</g></svg>';
  };
  ARA.greeting = function () {
    var h = ARA.flags.hour != null ? ARA.flags.hour : new Date().getHours();
    return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  };
  ARA.locationLabel = function () {
    if (ARA.state.location === 'all') return { name: 'All locations', sub: D.locations.length + ' branches' };
    var l = D.locations.find(function (x) { return x.id === ARA.state.location; });
    return { name: l.name, sub: l.units + ' units' };
  };
  // work orders visible for the chosen location (unit location comes from the machine records)
  ARA.workOrders = function () {
    if (ARA.state.location === 'all') return ARA.allWorkOrders();
    var loc = D.locations.find(function (x) { return x.id === ARA.state.location; }).name;
    var where = {};
    Object.keys(D.machines).forEach(function (k) { D.machines[k].units.forEach(function (u) { where[u.equip] = u.location; }); });
    return ARA.allWorkOrders().filter(function (w) { return where[w.equip] === loc; });
  };
  ARA.animate = function (el, frames, o) {
    if (ARA.reducedMotion || !el.animate) return Promise.resolve();
    return el.animate(frames, Object.assign({ duration: 400, easing: ARA.EASE, fill: 'both' }, o)).finished.catch(function () {});
  };

  // ---------- toast. Mobile: the Dynamic Island expands with the message. Web: a toast at the bottom.
  var toastTimer;
  ARA.toast = function (msg, icon) {
    var t = document.getElementById('toast');
    t.innerHTML = '<span class="t-ico">' + ARA.icon(icon || 'info') + '</span><span class="t-msg">' + ARA.esc(msg) + '</span>';
    t.classList.remove('show');
    void t.offsetWidth;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2600);
  };
  ARA.notBuilt = function (what) { ARA.toast(what + ' is in the next build', 'time-past'); };

  // ---------- chrome (mobile status bar and home indicator colours follow the screen)
  ARA.chrome = function (o) {
    var dev = document.getElementById('device');
    if (!dev) return;
    // signed-in screens: the status bar area is the header's black with white icons (splash and sign in keep theirs)
    var route = location.hash.replace(/^#\/?/, '').split('?')[0] || ARA.initial;
    // 1017: Home (image 2) has its own status band in the page color, so it keeps the status style it asks for
    var own = route === 'splash' || route === 'login' || route === 'push' || route === 'home';
    dev.dataset.status = own ? (o.status || 'dark') : 'light';
    dev.dataset.top = own ? 'light' : 'black';
    dev.dataset.indicator = o.indicator || 'dark';
  };

  // ---------- page transitions
  var ANIMS = {
    // app launch hand-off: the brand plate zooms through, the next screen settles in
    launch: { out: [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.12)' }], in: [{ opacity: 0, transform: 'scale(0.96)' }, { opacity: 1, transform: 'scale(1)' }], d: 520 },
    // sign in: cross-dissolve to the signed-in root, content rises slightly
    signin: { out: [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.98)' }], in: [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], d: 480 },
    fade: { out: [{ opacity: 1 }, { opacity: 0 }], in: [{ opacity: 0 }, { opacity: 1 }], d: 320 },
    // UINavigationController push and pop: the new page slides over, the old one parallaxes and dims
    push: { out: [{ transform: 'none', filter: 'brightness(1)' }, { transform: 'translateX(-30%)', filter: 'brightness(.88)' }], in: [{ transform: 'translateX(100%)', boxShadow: '-10px 0 30px rgba(0,0,0,0)' }, { transform: 'none', boxShadow: '-10px 0 30px rgba(0,0,0,.12)' }], d: 460 },
    pop: { out: [{ transform: 'none' }, { transform: 'translateX(100%)' }], in: [{ transform: 'translateX(-30%)', filter: 'brightness(.88)' }, { transform: 'none', filter: 'brightness(1)' }], d: 420, under: true },
    // modal: a full-screen sheet rises (checkout, new work order); dismissed with modal-down
    modal: { out: [{ transform: 'none' }, { transform: 'scale(.96)', opacity: .7 }], in: [{ transform: 'translateY(100%)' }, { transform: 'none' }], d: 480 },
    'modal-down': { out: [{ transform: 'none' }, { transform: 'translateY(100%)' }], in: [{ transform: 'scale(.96)', opacity: .7 }, { transform: 'none', opacity: 1 }], d: 420, under: true },
  };
  function parse() {
    var h = location.hash.replace(/^#\/?/, '');
    var q = h.indexOf('?');
    var name = (q < 0 ? h : h.slice(0, q)) || ARA.initial;
    var params = {};
    if (q >= 0) new URLSearchParams(h.slice(q + 1)).forEach(function (v, k) { params[k] = v; });
    if (!ARA.state.signedIn && name !== 'login' && name !== 'splash' && ARA.views[name]) { ARA.state.returnTo = h; ARA.save(); name = 'login'; }
    if (ARA.state.signedIn && name === 'home' && ARA.state.returnTo) { var target = ARA.state.returnTo; ARA.state.returnTo = null; ARA.save(); history.replaceState(null, '', '#/' + target); return parse(); }
    return { name: ARA.views[name] ? name : ARA.initial, params: params };
  }
  // history stack of hashes: going to the previous entry is a pop, anything else a push
  var stack = [];
  // 1017 (owner): the back button says where it goes. Every nav bar records its screen's title by hash; the back
  // label is the title of the previous screen in this session's stack (as iOS does), "Back" when that title is long.
  // Opened directly (no previous screen), the label is the screen's logical parent and the button goes there.
  var titles = {};
  var ROUTE_TITLES = { home: 'Home', search: 'Search', suppliers: 'Catalog', supplier: 'Supplier', machine: 'Model', category: 'Parts', part: 'Part', cart: 'Cart', checkout: 'Checkout', 'wo-order': 'Place order', placed: 'Orders',
    orders: 'Orders', order: 'Order', 'work-orders': 'Work Orders', 'work-order': 'Work Order', 'wo-new': 'New Work Order', approvals: 'Approvals', approval: 'Approval', notifications: 'Notifications', diagnostics: 'Diagnostic Assistant',
    manuals: 'Manuals', manual: 'Document', kb: 'Knowledge Base', article: 'Article', notice: 'Notice', fleet: 'Fleet', asset: 'Unit', lists: 'Lists', list: 'List', 'list-edit': 'List', recommended: 'Recommended', scan: 'Scan', push: 'Notifications' };
  function routeTitle(h) { var n = (h || '').replace(/^#\/?/, '').split('?')[0]; return ROUTE_TITLES[n] || 'Back'; }
  ARA.setTitle = function (t) { if (t) titles[location.hash || '#/' + ARA.initial] = t; };
  // { label, route }: label to show, route to go to when there is no previous screen
  ARA.backTarget = function (fallbackLabel, fallbackRoute) {
    if (stack.length > 1) { var prev = stack[stack.length - 2], t = titles[prev] || routeTitle(prev); return { label: t.length <= 14 ? t : 'Back', prev: true }; }
    return { label: !fallbackLabel || fallbackLabel === 'Back' ? routeTitle('#/' + (fallbackRoute || 'home')) : fallbackLabel, route: fallbackRoute || 'home', prev: false };
  };
  // 1016 (review F04): where each list was scrolled, by hash, so Back lands where the person left
  var scrollMemo = {};
  function scroller(el) { return el.querySelector('.pane, #home-body, .scroll'); }
  function mount(anim) {
    var r = parse(), app = document.getElementById('app');
    var h = location.hash || '#/' + ARA.initial;
    if (current && current.hash) { var sc = scroller(current.el); if (sc) scrollMemo[current.hash] = sc.scrollTop; }
    if (stack.length > 1 && stack[stack.length - 2] === h) { stack.pop(); if (!anim || anim === 'push') anim = 'pop'; }
    else if (anim === 'replace') { stack[stack.length - 1] = h; anim = 'fade'; }
    else { stack.push(h); if (!anim && current) anim = 'push'; }
    var el = document.createElement('div');
    el.className = 'page';
    app.appendChild(el);
    var old = current;
    if (old) {
      old.el.inert = true;
      if (old.cleanup) { try { old.cleanup(); } catch (e) { console.error(e); } }
    }
    current = { el: el, name: r.name, hash: h, cleanup: ARA.views[r.name](el, r.params) || null };
    if (anim === 'pop' || anim === 'modal-down') { var back = scroller(el); if (back && scrollMemo[h]) back.scrollTop = scrollMemo[h]; }
    function done() {
      if (old) old.el.remove();
      app.dataset.view = r.name;
      var first = el.querySelector('[data-autofocus]');
      if (first && !ARA.flags.capture) first.focus({ preventScroll: true });
    }
    var A = ANIMS[anim];
    if (!old || !A || ARA.reducedMotion) { done(); return; }
    old.el.style.zIndex = A.under ? 1 : 0;
    el.style.zIndex = A.under ? 0 : 1;
    ARA.animate(old.el, A.out, { duration: A.d });
    ARA.animate(el, A.in, { duration: A.d }).then(function () { el.getAnimations().forEach(function (a) { a.cancel(); }); done(); });
  }
  ARA.go = function (name, params, anim) {
    if (typeof params === 'string') { anim = params; params = null; }
    var target = '#/' + name + (params ? '?' + new URLSearchParams(params).toString() : '');
    pendingAnim = anim || 'push';
    if (location.hash === target) { var a = pendingAnim; pendingAnim = null; mount(a); } else location.hash = target;
  };
  // 1016 (review F04): a view changes its own state (a filter) in the address without a new history entry, and the
  // back stack keeps the new address, so Back from the next screen returns to the same state
  ARA.setParams = function (params) {
    var h = '#/' + current.name + (params && Object.keys(params).length ? '?' + new URLSearchParams(params).toString() : '');
    history.replaceState(history.state, '', location.pathname + location.search + h);
    if (stack.length) { if (titles[stack[stack.length - 1]]) titles[h] = titles[stack[stack.length - 1]]; stack[stack.length - 1] = h; }
    if (current) current.hash = h;
  };
  ARA.replace = function (name, anim, params) {
    history.replaceState(null, '', '#/' + name + (params ? '?' + new URLSearchParams(params).toString() : ''));
    stack = [];
    mount(anim || 'fade');
  };
  // back: pop to the previous screen, or to a fallback when the screen was opened directly
  ARA.back = function (fallback) {
    if (stack.length > 1) { pendingAnim = 'pop'; history.back(); }
    else { history.replaceState(null, '', '#/' + (fallback || 'home')); stack = []; mount('pop'); }
  };
  ARA.close = function (fallback) {
    if (stack.length > 1) { pendingAnim = 'modal-down'; history.back(); }
    else { history.replaceState(null, '', '#/' + (fallback || 'home')); stack = []; mount('modal-down'); }
  };
  function onHash() { var a = pendingAnim; pendingAnim = null; mount(a); }

  // ---------- stage: framed artboard on a desktop or booth screen, full bleed on a phone
  function fit() {
    var stage = document.getElementById('stage');
    var art = stage.firstElementChild;
    var W = ARA.platform === 'mobile' ? 402 : 1440, H = ARA.platform === 'mobile' ? 874 : 900;
    var narrow = Math.min(window.screen.width, document.documentElement.clientWidth) <= 500;
    var device = ARA.platform === 'mobile' && (ARA.flags.device || (narrow && !ARA.flags.capture));
    ARA.isDevice = device;
    document.body.classList.toggle('device', device);
    document.body.classList.toggle('capture', ARA.flags.capture);
    if (device) { art.style.transform = ''; stage.style.width = stage.style.height = ''; return; }
    var pad = ARA.flags.capture ? 0 : 24;
    var k = ARA.flags.capture ? 1 : Math.min((window.innerWidth - pad * 2) / W, (window.innerHeight - pad * 2) / H);
    if (ARA.platform === 'mobile' && !ARA.flags.capture) k = Math.min(k, 1.6);
    // snap so the scaled width is a whole, even number of pixels: the screen then sits on whole
    // pixels when centred, and full-bleed edges (the black header) never anti-alias into a seam
    if (!ARA.flags.capture) k = Math.floor(W * k / 2) * 2 / W;
    art.style.transform = 'scale(' + k + ')';
    stage.style.width = W * k + 'px';
    stage.style.height = H * k + 'px';
  }

  ARA.start = function (o) {
    ARA.platform = o.platform;
    ARA.initial = o.initial;
    document.body.insertAdjacentHTML('afterbegin', window.ARA_SPRITE);
    document.addEventListener('touchstart', function () {}, { passive: true }); // enables :active on iOS Safari
    window.addEventListener('resize', fit);
    window.addEventListener('hashchange', onHash);
    fit();
    mount(null);
  };
})();
