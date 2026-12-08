/* Mobile component kit: HTML builders shared by every view, styled by styles/kit.css.
   Built from the batch-1 search and catalog screens (1006/ara/mobile/screens M09 to M18), which follow
   the Dev.fig iOS kit: black header plate, yellow back label, white grouped cards, 12px caps overlines,
   44px tap floor, tinted status chips.
   Every builder returns an HTML string. Behaviour hooks are data attributes handled by ARA.kitClick. */
(function () {
  'use strict';
  var esc = ARA.esc, icon = ARA.icon;
  var UI = ARA.ui = {};

  // status words used across work orders, orders and units, mapped to chip tones
  var TONES = {
    'In service': 'success', 'Done': 'success', 'Delivered': 'success', 'Approved': 'success', 'In stock': 'success',
    'Service due': 'warning', 'Awaiting approval': 'warning', 'Backordered': 'warning', 'Needs approval': 'warning', 'Returned': 'warning', 'Superseded': 'warning',
    'Down': 'danger', 'Open': 'danger', 'Cancelled': 'neutral',
    'In progress': 'info', 'Shipped': 'info', 'Submitted': 'info', 'Scheduled': 'neutral',
  };
  UI.tone = function (status) { return TONES[status] || 'neutral'; };
  UI.chip = function (text, tone) { return '<span class="chip ' + (tone || UI.tone(text)) + '">' + esc(text) + '</span>'; };
  // stock line under a price: green, amber or plain
  UI.stock = function (p) { return '<span class="stock ' + UI.tone(p.stock) + '">' + esc(p.stock) + '</span>'; };

  // 1208 (owner): no cart. All buying happens inside a work order, so the plate every nav bar carries opens the current
  // work order (the last open one Sarah opened, ARA.currentWO), or Orders' work orders to choose one when there is none.
  // On that work order's own page it is left out. UI.cartBtn stays as its old name for the screens that call it.
  ARA.currentWO = function () {
    var id = ARA.state.currentWo, w = id && ARA.wo(id);
    if (!w || !ARA.work) return null;
    var st = ARA.work.status(w);
    return st === 'Done' || st === 'Cancelled' ? null : w;
  };
  UI.woBtn = function (here) {
    var w = ARA.currentWO();
    if (w && w.id === here) return '';
    var ic = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4.5V3h6v1.5"/><path d="M9 11h6M9 15h4"/></svg>';
    return w ? '<button class="plate nav-wo" type="button" aria-label="Current work order #' + w.id + ', ' + esc(w.issue) + '" data-go="work-order" data-id="' + w.id + '">' + ic + '<span class="dot-badge" aria-hidden="true"></span></button>'
      : '<button class="plate nav-wo" type="button" aria-label="Choose a work order" data-go="work-orders" data-view="wo" data-wo-pick>' + ic + '</button>';
  };
  UI.cartBtn = function () { return UI.woBtn(); };
  // 1208 (owner): parts are only ever ordered for a work order. ARA.toWO(wo, fn) calls fn(id) with the work order to
  // add to: the given one, else the current one; with neither, a sheet lists the open work orders at the chosen
  // location (or New work order) and the 1 chosen becomes current. ARA.addToWO adds a part line to it (the line's unit
  // is the work order's unit) and says so.
  function sheetHost() {
    var page = document.querySelector('#app .page:not([inert])') || document.getElementById('app');
    var host = page.querySelector(':scope > .layer.wo-pick-host');
    if (!host) { host = document.createElement('div'); host.className = 'layer wo-pick-host'; page.appendChild(host); }
    return host;
  }
  ARA.toWO = function (wo, fn) {
    var w = (wo && ARA.wo(wo)) || ARA.currentWO();
    if (w) { fn(w.id); return; }
    var open = ARA.workOrders().filter(function (x) { var st = ARA.work.status(x); return st !== 'Done' && st !== 'Cancelled'; });
    var sh = IOS.sheet(sheetHost(),
      '<div class="sheet-hd util"><h2 id="wp-t">Add to which work order?</h2><button class="close" type="button" aria-label="Close" data-wp-x>' + icon('cross-small') + '</button></div>' +
      '<p class="wp-sub">Parts are ordered for a work order. ' + esc(ARA.locationLabel().name) + ' · ' + open.length + ' open</p>' +
      '<div class="wp-list scrollable"><div class="opt-group" role="radiogroup" aria-labelledby="wp-t">' + open.map(function (x) {
        return '<button class="opt" type="button" role="radio" aria-checked="false" data-wp="' + x.id + '"><span class="main"><b>#' + x.id + ' · ' + esc(x.issue) + '</b><small>' + esc(x.machine) + (x.equip ? ' · ' + esc(x.equip) : '') + '</small></span>' + icon('check', 'tick') + '</button>';
      }).join('') + '</div></div>' +
      '<button class="btn-o wp-new" type="button" data-wp-new>' + icon('plus-small') + 'New work order</button>', { label: 'wp-t' });
    sh.el.classList.add('wp-sheet');
    sh.el.querySelector('.wp-list').addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    sh.el.addEventListener('click', function (e) {
      var t = e.target.closest('button');
      if (!t) return;
      if (t.hasAttribute('data-wp-x')) { sh.close(); return; }
      if (t.hasAttribute('data-wp-new')) { sh.close().then(function () { ARA.go('wo-new', null, 'modal'); }); return; }
      if (t.dataset.wp) { var id = t.dataset.wp; ARA.state.currentWo = id; ARA.save(); sh.close().then(function () { fn(id); }); }
    });
  };
  ARA.addToWO = function (pn, qty, wo, opts, done) {
    ARA.toWO(wo, function (id) {
      var o = Object.assign({}, opts || {}); delete o.unit; delete o.equip;
      ARA.addToCart(pn, qty, id, o);
      ARA.toast('Added to work order #' + id, 'clipboard-list');
      document.querySelectorAll('.nav-wo').forEach(function (b) { if (b.animate && !ARA.reducedMotion) b.animate([{ transform: 'scale(1.15)' }, { transform: 'scale(1)' }], { duration: 420, easing: ARA.SPRING }); });
      if (done) done(id);
    });
  };
  // the lines waiting to be ordered for a work order
  ARA.woLines = function (id) { return (ARA.state.cart || []).filter(function (l) { return l.wo === id; }); };
  // 1208 (owner; web's part card: Add to work order and Save to list). ARA.addSheet(pn): 1 sheet for where a part goes.
  // Quantity, then Work order: Add to the current work order (1 tap), Add to a different work order (the open ones),
  // Create new work order (New order, then the part is added to it); List: Add to a list (each list, "On list" when
  // it is there), Create new list (a name, then Create and add).
  ARA.addSheet = function (pn, o) {
    o = o || {};
    var part = ARA.part(pn);
    if (!part) return;
    var qty = Math.max(1, +o.qty || 1), step = 'main', sh = IOS.sheet(sheetHost(), '<div class="as2"></div>', { label: 'as2-t' });
    sh.el.classList.add('as2-sheet');
    var box = sh.el.querySelector('.as2');
    var BACK = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="M11 18l-6-6 6-6"/></svg>';
    function hd(title, back) {
      return '<div class="as2-hd">' + (back ? '<button class="as2-btn" type="button" data-as-back aria-label="Back">' + BACK + '</button>' : '') +
        '<h2 id="as2-t">' + esc(title) + '</h2><button class="as2-btn" type="button" data-as-x aria-label="Close">' + icon('cross-small') + '</button></div>';
    }
    function row(attrs, ic, title, sub, end) {
      return '<button class="as2-row" type="button" ' + attrs + '><span class="as2-ic">' + icon(ic) + '</span><span class="main"><b>' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span>' + (end || '') + '</button>';
    }
    // the work order the screen is for (a part card opened from one), else the current one
    function woFor() { var w = o.wo && ARA.wo(o.wo); return w && ['Done', 'Cancelled'].indexOf(ARA.work.status(w)) < 0 ? w : ARA.currentWO(); }
    function openWOs() { return ARA.workOrders().filter(function (x) { var st = ARA.work.status(x); return st !== 'Done' && st !== 'Cancelled'; }); }
    function main() {
      var cur = woFor(), chev = icon('angle-small-right', 'chev');
      return hd('Add part', false) +
        '<div class="as2-part"><span class="main"><b>' + esc(part.name) + '</b><small>' + esc(part.pn) + (o.noPrice ? '' : ' · ' + ARA.money(part.price)) + '</small></span>' + UI.stepper(qty, 'Quantity of ' + part.name) + '</div>' +
        '<h3 class="as2-lbl">Work order</h3><div class="as2-group">' +
          (cur ? row('data-as-wo="' + cur.id + '"', 'clipboard-list', 'Add to work order #' + cur.id, esc(cur.issue) + ' · ' + esc(cur.machine), '<span class="as2-cur">Current</span>') : '') +
          row('data-as-step="wo"', 'swap', cur ? 'Add to a different work order' : 'Add to a work order', openWOs().length + ' open', chev) +
          row('data-as-newwo', 'plus-small', 'Create new work order', 'Then add this part to it') +
        '</div>' +
        '<h3 class="as2-lbl">List</h3><div class="as2-group">' +
          row('data-as-step="list"', 'list', 'Add to a list', ARA.lists().length + ' lists', chev) +
          row('data-as-step="newlist"', 'plus-small', 'Create new list', 'Then add this part to it') +
        '</div>';
    }
    function woStep() {
      var cur = woFor();
      return hd('Add to work order', true) + '<p class="as2-sub">' + qty + ' × ' + esc(part.name) + '</p>' +
        '<div class="as2-group as2-scroll scrollable">' + openWOs().map(function (w) {
          return row('data-as-wo="' + w.id + '"', 'clipboard-list', '#' + w.id + ' · ' + esc(w.issue), esc(w.machine) + (w.equip ? ' · ' + esc(w.equip) : ''), cur && cur.id === w.id ? '<span class="as2-cur">Current</span>' : '');
        }).join('') + '</div>';
    }
    function listStep() {
      var ls = ARA.lists();
      return hd('Add to a list', true) + '<p class="as2-sub">' + qty + ' × ' + esc(part.name) + '</p>' +
        '<div class="as2-group as2-scroll scrollable">' + (ls.length ? ls.map(function (l) {
          var on = l.items.some(function (i) { return i.pn === pn; });
          return row('data-as-list="' + esc(l.id) + '"', 'list', esc(l.name), l.items.length + ' part' + (l.items.length === 1 ? '' : 's'), on ? '<span class="as2-on">' + icon('check') + 'On list</span>' : '');
        }).join('') : '<p class="as2-none">No lists yet.</p>') + '</div>' +
        '<button class="btn-o as2-foot" type="button" data-as-step="newlist">' + icon('plus-small') + 'Create new list</button>';
    }
    function newListStep() {
      return hd('Create new list', true) + '<p class="as2-sub">' + qty + ' × ' + esc(part.name) + ' goes on it</p>' +
        '<label class="form-lbl" for="as2-name">List name</label><div class="field"><input id="as2-name" type="text" placeholder="e.g. FL-094 hydraulic repair" autocomplete="off"></div>' +
        '<p class="field-err" id="as2-err" hidden>Name the list.</p>' +
        '<button class="btn-y as2-foot" type="button" data-as-create>Create and add</button>';
    }
    function show() {
      box.innerHTML = step === 'wo' ? woStep() : step === 'list' ? listStep() : step === 'newlist' ? newListStep() : main();
      sh.el.classList.toggle('tall', step === 'wo' || step === 'list');
      box.querySelectorAll('.as2-scroll').forEach(function (x) { x.addEventListener('pointerdown', function (e) { e.stopPropagation(); }); });
      if (step === 'newlist' && !ARA.flags.capture) setTimeout(function () { var i = box.querySelector('#as2-name'); if (i) i.focus(); }, 60);
    }
    function toList(l) {
      var it = l.items.find(function (i) { return i.pn === pn; });
      if (it) it.qty += qty; else l.items.push({ pn: pn, qty: qty });
      l.updatedBy = ARA.data.user.name; l.updatedAt = 'Today';
      ARA.saveLists();
      sh.close();
      ARA.toast((it ? 'Updated on "' : 'Added to "') + l.name + '"', 'list');
    }
    box.addEventListener('click', function (e) {
      var t = e.target.closest('button');
      if (!t) return;
      if (t.hasAttribute('data-as-x')) { sh.close(); return; }
      if (t.hasAttribute('data-as-back')) { step = 'main'; show(); return; }
      if (t.dataset.step) { qty = Math.max(1, Math.min(99, qty + +t.dataset.step)); UI.stepper.sync(box.querySelector('.stepper'), qty); return; }
      if (t.dataset.asStep) { step = t.dataset.asStep; show(); return; }
      if (t.dataset.asWo) {
        var id = t.dataset.asWo;
        ARA.state.currentWo = id; ARA.save();
        sh.close().then(function () { ARA.addToWO(pn, qty, id, { backorderAccepted: part.stock === 'Backordered' }); if (o.onAdd) o.onAdd(id, qty); });
        return;
      }
      if (t.hasAttribute('data-as-newwo')) { var q = qty; sh.close().then(function () { ARA.go('wo-new', { addpn: pn, addqty: String(q) }, 'modal'); }); return; }
      if (t.dataset.asList) { toList(ARA.list(t.dataset.asList)); return; }
      if (t.hasAttribute('data-as-create')) {
        var name = box.querySelector('#as2-name').value.trim();
        if (!name) { box.querySelector('#as2-err').hidden = false; box.querySelector('.field').classList.add('invalid'); return; }
        var D = ARA.data, l = { id: 'sl-' + Date.now().toString(36), name: name, description: '', tag: (D.listTags || ['Repair'])[0], machine: part.machine || null, items: [], updatedBy: D.user.name, updatedAt: 'Today' };
        ARA.lists().unshift(l);
        toList(l);
      }
    });
    box.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'as2-name') { e.preventDefault(); box.querySelector('[data-as-create]').click(); } });
    show();
    return sh;
  };
  document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('[data-wo-pick]')) setTimeout(function () { ARA.toast('Choose a work order to work in', 'clipboard-list'); }, 350);
  }, true);
  // nav bar: o.back (label of the screen it returns to), o.title, o.right (html), o.close (modal: Cancel on the left)
  // o.back: the logical parent's name, o.backTo: its route (else derived from the name). The label shown is the
  // screen Back really returns to (ARA.backTarget, 1017): the previous screen, or the parent when opened directly
  var BACK_ROUTES = { Home: 'home', Catalog: 'suppliers', 'Work Orders': 'work-orders', Approvals: 'approvals', Notifications: 'notifications', Fleet: 'fleet', Lists: 'lists', Orders: 'orders', Manuals: 'manuals', 'Knowledge Base': 'kb' };
  UI.nav = function (o) {
    ARA.setTitle(o.title);
    var bt = o.back ? ARA.backTarget(o.back, o.backTo || BACK_ROUTES[o.back] || 'home') : null;
    var left = o.close ? '<button class="nav-back txt" type="button" data-close>' + esc(o.close) + '</button>'
      : bt ? '<button class="nav-back" type="button" data-back="' + esc(bt.route || '') + '" aria-label="Back to ' + esc(bt.label) + '">' + icon('angle-small-left') + '<span>' + esc(bt.label) + '</span></button>' : '';
    return '<header class="nav' + (o.large ? ' large' : '') + '"><div class="nav-row">' + left +
      '<h1 class="nav-title" tabindex="-1" data-autofocus>' + esc(o.title || '') + '</h1>' +
      '<span class="nav-right">' + (o.right != null ? o.right : UI.cartBtn()) + '</span></div>' + (o.below || '') + '</header>';
  };
  UI.overline = function (label, right) {
    return '<div class="overline"><h2>' + esc(label) + '</h2>' + (right || '') + '</div>';
  };
  // generic part graphic: no invented part photos in ARA
  // image stand-ins (parts, machines) are plain hatched grey, no icon; a type glyph (orders, manuals)
  // is drawn as a bare symbol, like an SF Symbol leading a list row
  var IMG = ['box', 'truck-side', 'layers', 'settings-sliders', 'picture'];
  UI.thumb = function (ic) { return !ic || IMG.indexOf(ic) >= 0 ? '<span class="thumb ph" aria-hidden="true"></span>' : '<span class="sym" aria-hidden="true">' + icon(ic) + '</span>'; };
  // 1016 (review F09): no photo yet, so a small hatched thumbnail beside the name instead of a large empty plate
  UI.thumb = function (label) { return '<div class="img-slot ph thumb" role="img" aria-label="' + esc(label) + '"></div>'; };
  UI.imgSlot = function (label, tall) {
    return '<div class="img-slot ph' + (tall ? ' tall' : '') + '" role="img" aria-label="' + esc(label) + '"></div>';
  };
  // a part row inside a .list: thumb, name, part number, price and stock
  UI.partRow = function (p, o) {
    o = o || {};
    return '<button class="row part-row" type="button" data-go="part" data-pn="' + p.pn + '"' + (o.wo ? ' data-wo="' + o.wo + '"' : '') + '>' + UI.thumb() +
      '<span class="main"><b>' + (o.html || esc(p.name)) + '</b><small>' + esc(p.pn) + (o.sub ? ' · ' + esc(o.sub) : '') + '</small></span>' +
      '<span class="end"><b>' + ARA.money(p.price) + '</b>' + UI.stock(p) + '</span></button>';
  };
  // a plain navigation row: title, optional subtitle, optional trailing text, chevron
  UI.row = function (o) {
    var attrs = Object.keys(o.data || {}).map(function (k) { return ' data-' + k + '="' + esc(o.data[k]) + '"'; }).join('');
    var tag = o.disabled ? 'div' : 'button';
    return '<' + tag + ' class="row nav-row-item' + (o.disabled ? ' off' : '') + '"' + (tag === 'button' ? ' type="button"' : ' aria-disabled="true"') + attrs + '>' +
      (o.lead || '') + '<span class="main"><b>' + esc(o.title) + '</b>' + (o.sub ? '<small>' + esc(o.sub) + '</small>' : '') + '</span>' +
      (o.end ? '<span class="end-txt">' + o.end + '</span>' : '') + (o.disabled ? '' : icon('angle-small-right', 'chev')) + '</' + tag + '>';
  };
  // label and value pairs (part detail, order detail)
  UI.kv = function (pairs) {
    return '<div class="list kv">' + pairs.map(function (r) {
      return '<div class="kv-row"><span>' + esc(r[0]) + '</span><span class="v">' + r[1] + '</span></div>';
    }).join('') + '</div>';
  };
  UI.empty = function (o) {
    return '<div class="empty"><span class="empty-ico ' + (o.tone || '') + '">' + icon(o.icon || 'check') + '</span><b>' + esc(o.title) + '</b>' +
      (o.text ? '<p>' + esc(o.text) + '</p>' : '') + (o.action ? '<button class="btn-o slim" type="button"' + o.action.attrs + '>' + esc(o.action.label) + '</button>' : '') + '</div>';
  };
  UI.banner = function (html, tone, ic) {
    return '<div class="banner ' + (tone || 'info') + '">' + icon(ic || 'info') + '<p>' + html + '</p></div>';
  };
  // filter pills (single choice). items: [[value, label, count]]
  // single-choice filter. iOS pattern: up to 4 options = segmented control (UISegmentedControl, equal
  // widths, sliding thumb); 5 or more = capsule chips in a row that scrolls edge to edge.
  // Both render [role=tab][data-pill] buttons, so views handle them the same way.
  UI.pills = function (name, items, value) {
    // segmented only when every label fits its equal-width segment untruncated (13pt is about 6.6px
    // a character, a count badge 23px, segment padding 12px); otherwise chips, as iOS would
    var segW = 354 / items.length;
    var seg = items.length <= 4 && items.every(function (it) { return String(it[1]).length * 6.6 + (it[2] != null ? 23 : 0) + 12 <= segW; });
    return '<div class="' + (seg ? 'segi' : 'pills') + '" role="tablist" aria-label="' + esc(name) + '">' + (seg ? '<span class="segi-thumb" aria-hidden="true"></span>' : '') + items.map(function (it) {
      var on = it[0] === value;
      return '<button class="' + (seg ? 'segi-btn' : 'pill-f') + '" type="button" role="tab" aria-selected="' + on + '" tabindex="' + (on ? 0 : -1) + '" data-pill="' + esc(it[0]) + '"><span class="lbl">' + esc(it[1]) + '</span>' +
        (it[2] != null ? '<span class="n">' + it[2] + '</span>' : '') + '</button>';
    }).join('') + '</div>';
  };
  // quantity stepper: minus is disabled at the minimum (1: a line is removed with its own control, never by
  // stepping to 0), plus at the maximum (99). UI.stepper.sync(el, val) keeps them right after a step.
  UI.stepper = function (val, label, o) {
    var min = o && o.min != null ? o.min : 1, max = o && o.max != null ? o.max : 99;
    return '<div class="stepper" role="group" aria-label="' + esc(label || 'Quantity') + '" data-min="' + min + '" data-max="' + max + '">' +
      '<button type="button" data-step="-1" aria-label="Decrease"' + (val <= min ? ' disabled' : '') + '>' + icon('minus-small') + '</button>' +
      '<output aria-live="polite">' + val + '</output>' +
      '<button type="button" data-step="1" aria-label="Increase"' + (val >= max ? ' disabled' : '') + '>' + icon('plus-small') + '</button></div>';
  };
  UI.stepper.sync = function (st, val) {
    st.querySelector('output').textContent = val;
    st.querySelector('[data-step="-1"]').disabled = val <= +st.dataset.min;
    st.querySelector('[data-step="1"]').disabled = val >= +st.dataset.max;
  };
  // steps: [[label, when or null]]; the first step without a time is the current one
  UI.timeline = function (steps) {
    var cur = steps.findIndex(function (s) { return !s[1]; });
    return '<ol class="timeline">' + steps.map(function (s, i) {
      var st = s[1] ? 'done' : i === cur ? 'now' : 'todo';
      return '<li class="' + st + '"><span class="tl-dot">' + (st === 'done' ? icon('check') : '') + '</span><b>' + esc(s[0]) + '</b><small>' + esc(s[1] || (i === cur ? 'Next' : 'Pending')) + '</small></li>';
    }).join('') + '</ol>';
  };
  UI.bottomBar = function (html) { return '<div class="bottom-bar">' + html + '</div>'; };

  // shared click handling for kit hooks, so views only handle their own actions
  ARA.kitClick = function (e) {
    var t = e.target.closest('[data-back],[data-close],[data-go]');
    if (!t || t.closest('[inert]')) return false;
    if (t.hasAttribute('data-back')) { ARA.back(t.dataset.back || 'home'); return true; }
    if (t.hasAttribute('data-close')) { ARA.close(t.dataset.close || 'home'); return true; }
    var params = {};
    ['pn', 'wo', 'id', 'po', 'sup', 'm', 'cat', 'q', 'filter', 'page', 'type', 'view'].forEach(function (k) { if (t.dataset[k]) params[k] = t.dataset[k]; });
    ARA.go(t.dataset.go, Object.keys(params).length ? params : null, t.dataset.anim);
    return true;
  };
  // menu destinations, shared by the home menu and any screen that offers it
  UI.MENU = [
    ['home', 'Home', 'home'], ['clipboard-list', 'Work Orders', 'work-orders'],
    ['shopping-cart-check', 'Approvals', 'approvals'], ['time-past', 'Orders', 'work-orders'], ['truck-side', 'Fleet', 'fleet'],
    ['barcode-read', 'Scan Asset Tag', 'scan'],
    ['#', 'Parts'], ['search', 'Search Parts', 'search'], ['grid-alt', 'Parts Catalog', 'suppliers'], ['star', 'Recommended Parts', 'recommended'], ['list', 'Shopping Lists', 'lists'], ['shopping-cart', 'Cart', 'cart'],
    ['#', 'Knowledge'], ['book-alt', 'Manuals & Docs', 'manuals'], ['notebook', 'Knowledge Base', 'kb'], ['bell', 'Notifications', 'notifications'], ['pulse', 'Diagnostics', null],
  ];
})();

/* Filter controls, iOS behaviour (builders above):
   - segmented control: the white thumb slides to the chosen segment, also across re-renders
     (views rebuild the control on every choice, so the thumb's last position is remembered by
     the control's container id)
   - chip rows (filter pills and the search filter bar, ROWS): native momentum scroll on touch; on a
     computer the wheel scrolls sideways and the row can be dragged; the chosen chip is scrolled into
     view; no arrows or fades, as on iOS. However many filters there are, the row scrolls to reach them
   - keyboard on both: Left and Right move between options, Home and End jump, Enter or Space chooses */
(function () {
  'use strict';
  var ROWS = '.pills, .fbar';
  var lastThumb = {};
  function key(ctl) { var h = ctl.closest('[id]'); return h ? h.id : ''; }
  function place(ctl) {
    var thumb = ctl.querySelector('.segi-thumb'), on = ctl.querySelector('[aria-selected="true"], [aria-checked="true"]');
    if (!thumb || !on) return;
    var x = on.offsetLeft, w = on.offsetWidth, k = key(ctl), was = lastThumb[k];
    thumb.style.width = w + 'px';
    thumb.style.transform = 'translateX(' + x + 'px)';
    if (was != null && was !== x && !ARA.reducedMotion && thumb.animate) {
      thumb.animate([{ transform: 'translateX(' + was + 'px)' }, { transform: 'translateX(' + x + 'px)' }], { duration: 380, easing: ARA.SPRING });
    }
    lastThumb[k] = x;
  }
  function centre(row) {
    var sel = row.querySelector('[aria-selected="true"]');
    if (sel) row.scrollLeft = Math.max(0, sel.offsetLeft - (row.clientWidth - sel.offsetWidth) / 2);
  }
  // 1017: iOS nav bar. Both sides take the wider of the back label and the right buttons, so the title stays centred
  // and truncates; a back label wider than 40% of the bar becomes "Back" (the accessible name keeps the destination)
  function fitBack() {
    document.querySelectorAll('#app .nav:not(.large):not(:has(.s-field, .field, .fake-field)) .nav-row').forEach(function (row) {
      var back = row.querySelector('.nav-back:not(.txt)'), right = row.querySelector('.nav-right'), cap = row.clientWidth * 0.4;
      var sp = back && back.querySelector('span'), bw = 0;
      row.style.removeProperty('--side');
      if (back) bw = back.scrollWidth + (sp ? Math.max(0, sp.scrollWidth - sp.clientWidth) : 0);
      if (sp && sp.textContent !== 'Back' && bw > cap) { sp.textContent = 'Back'; bw = back.scrollWidth; }
      row.style.setProperty('--side', Math.ceil(Math.min(cap, Math.max(96, bw, right ? right.scrollWidth : 0))) + 'px');
    });
  }
  function scan() {
    fitBack();
    document.querySelectorAll('#app .segi').forEach(function (c) { if (!c.dataset.done) { c.dataset.done = '1'; place(c); } });
    document.querySelectorAll('#app .pills').forEach(function (r) { if (!r.dataset.done) { r.dataset.done = '1'; centre(r); } });
  }
  var queued = false;
  function soon() { if (queued) return; queued = true; requestAnimationFrame(function () { queued = false; scan(); }); }
  function start() {
    var app = document.getElementById('app');
    if (!app) return;
    new MutationObserver(soon).observe(app, { childList: true, subtree: true });
    window.addEventListener('resize', function () { document.querySelectorAll('#app .segi').forEach(place); });
    soon();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  // a segmented control that stays mounted while its choice changes (Appearance) slides its thumb
  document.addEventListener('themechange', function (e) { var c = e.target.closest && e.target.closest('.segi'); if (c) place(c); });

  // computer: vertical wheel over a chip row scrolls it sideways
  document.addEventListener('wheel', function (e) {
    var row = e.target.closest && e.target.closest(ROWS);
    if (!row || row.scrollWidth <= row.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    e.preventDefault();
    row.scrollLeft += e.deltaY;
  }, { passive: false });
  // computer: drag a chip row; a drag is not a choice
  var drag = null;
  document.addEventListener('pointerdown', function (e) {
    var row = e.pointerType === 'mouse' && !e.button && e.target.closest && e.target.closest(ROWS);
    if (!row || row.scrollWidth <= row.clientWidth) return;
    drag = { row: row, x: e.clientX, s: row.scrollLeft, moved: false, k: row.getBoundingClientRect().width / row.offsetWidth || 1 };
  });
  window.addEventListener('pointermove', function (e) {
    if (!drag) return;
    var dx = (e.clientX - drag.x) / drag.k;
    if (Math.abs(dx) > 4) { drag.moved = true; drag.row.classList.add('dragging'); }
    if (drag.moved) drag.row.scrollLeft = drag.s - dx;
  });
  window.addEventListener('pointerup', function () {
    if (!drag) return;
    var d = drag; drag = null;
    d.row.classList.remove('dragging');
    if (d.moved) d.row.addEventListener('click', function stop(ev) { ev.stopPropagation(); ev.preventDefault(); }, { capture: true, once: true });
  });
  // a chosen chip scrolls fully into view (the row is rebuilt, so look it up after the view re-renders)
  document.addEventListener('click', function (e) {
    if (!(e.target.closest && e.target.closest('.pills [role="tab"]'))) return;
    setTimeout(function () { var r = document.querySelector('#app .page:not([inert]) .pills [aria-selected="true"]'); if (r) r.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: ARA.reducedMotion ? 'auto' : 'smooth' }); }, 30);
  }, true);
  document.addEventListener('keydown', function (e) {
    var t = e.target.closest && e.target.closest('.pills [role="tab"], .segi [role="tab"]');
    if (!t || ['ArrowLeft', 'ArrowRight', 'Home', 'End'].indexOf(e.key) < 0) return;
    var tabs = [].slice.call(t.parentNode.querySelectorAll('[role="tab"]')), i = tabs.indexOf(t);
    var j = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : Math.max(0, Math.min(tabs.length - 1, i + (e.key === 'ArrowRight' ? 1 : -1)));
    e.preventDefault();
    tabs.forEach(function (x, k) { x.tabIndex = k === j ? 0 : -1; });
    tabs[j].focus({ preventScroll: true });
    tabs[j].scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: ARA.reducedMotion ? 'auto' : 'smooth' });
  });
})();
