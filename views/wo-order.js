/* Place order, mobile (owner 1208: the same as web js/views/wo-order.js). Reached from a work order's Submit order.
   The work order's cart lines that can be ordered, split into 1 order per source: each branch a line takes stock
   from (Branch transfer, no charge) and each vendor (Purchase order). Tabs pick the order when there is more than 1.
   Each order: its lines (part, description, UOM, source, qty, unit, total, Return to cart), Addresses (ship to and
   bill to), Shipping (the recommendation with Use recommended, carrier, service level, ship option, freight terms,
   fleet carrier account #), Order details (full name, ordered by, phone, email, notify by, payment terms, order type,
   PO reference, needed by, comments). Place order (Submit transfer) places that order, files it under the work
   order's Orders submitted and takes its lines off the cart; when every order is placed, Orders submitted shows.
   State: #/wo-order?id=100110 */
ARA.views['wo-order'] = function (el, p) {
  var D = ARA.data, esc = ARA.esc, icon = ARA.icon, UI = ARA.ui, money = ARA.money;
  var w = ARA.wo(p.id);
  function itemStatus(c) {
    if (c.replacedBy) return 'replaced';
    if (c.replacesId) return c.inStock !== false ? 'orderable' : 'needs_attention';
    var mand = (c.crossRefs || []).some(function (r) { return r.mandatory; });
    if (!c.inStock && !(c.crossRefs || []).length) return 'unorderable';
    if (mand) return 'blocked';
    if (!c.inStock) return 'needs_attention';
    if ((c.localInventory || []).length && !c.selectedSource && !(c.selectedSources && c.selectedSources.length)) return 'needs_attention';
    return 'orderable';
  }
  function empty(title, text) {
    el.innerHTML = '<section class="view screen">' + UI.nav({ back: w ? '#' + w.id : 'Orders', title: 'Place order' }) + '<div class="pane">' +
      UI.empty({ icon: 'shopping-cart', tone: 'neutral', title: title, text: text, action: { label: w ? 'Back to work order' : 'All work orders', attrs: w ? ' data-go="work-order" data-id="' + w.id + '"' : ' data-go="work-orders"' } }) + '</div></section>';
    ARA.chrome({ status: 'dark', indicator: 'dark' });
    el.addEventListener('click', function (e) { if (e.target.closest('[data-back]')) { ARA.close(w ? 'work-order?id=' + w.id : 'work-orders'); return; } ARA.kitClick(e); });
  }
  if (!w) { empty('Work order not found', 'Could not load work order.'); return; }
  var all = ARA.woCart(w.id).filter(function (c) { if (c.replacedBy) return false; var s = itemStatus(c); return s === 'orderable' || s === 'needs_attention'; });
  if (!all.length) { empty('Nothing to order', 'All cart items have been submitted or removed.'); return; }

  function buildGroups(list) {
    var groups = [], ext = [];
    list.forEach(function (c) {
      var src = c.selectedSources || (c.selectedSource ? [c.selectedSource] : []);
      if (src.length) {
        src.forEach(function (s) {
          var k = s.locationName || s.locationId || 'Local', g = groups.find(function (x) { return x.type === 'local' && x.key === k; });
          if (!g) { g = { type: 'local', key: k, label: k, items: [] }; groups.push(g); }
          g.items.push(Object.assign({}, c, { qty: s.qty || c.qty || 1, selectedSources: [s], selectedSource: s }));
        });
        var rest = (c.qty || 1) - src.reduce(function (t, x) { return t + (x.qty || 0); }, 0);
        if (rest > 0) ext.push(Object.assign({}, c, { qty: rest, selectedSources: [], selectedSource: null }));
      } else ext.push(c);
    });
    var byV = {};
    ext.forEach(function (c) { var v = c.vendor || 'Unknown'; (byV[v] = byV[v] || []).push(c); });
    Object.keys(byV).sort(function (a, b) { return a.localeCompare(b); }).forEach(function (v) { groups.push({ type: 'vendor', key: v, label: v, items: byV[v] }); });
    return groups;
  }
  // shipping recommendation per order (as web)
  function rec(g) {
    var due = w.dueDate ? new Date(w.dueDate) : null, days = due ? Math.ceil((due - new Date()) / 86400000) : 99, pri = w.priority || 'medium';
    var inStock = g.items.every(function (c) { return c.inStock !== false; });
    if (g.type === 'local') return { carrier: 'Internal', service: 'Branch Transfer', reason: 'Fulfilling from ' + g.label, badge: 'Transfer' };
    if (pri === 'high' || days <= 3) return { carrier: 'FedEx', service: 'Priority Overnight', reason: pri === 'high' ? 'High priority work order' : 'Due in ' + days + ' days', badge: 'Urgent' };
    if (days <= 7 || !inStock) return { carrier: 'FedEx', service: '2-Day Air', reason: !inStock ? 'Some items are backordered' : 'Due in ' + days + ' days', badge: 'Expedited' };
    return { carrier: 'UPS', service: 'Ground', reason: 'Adequate lead time for standard delivery', badge: 'Standard' };
  }
  var user = D.user || {}, locId = ARA.state.location, loc = ARA.loc(locId) || D.locations[0];
  function parseAddr(s) {
    var str = (s || '').trim(), ci = str.lastIndexOf(','), a1 = ci >= 0 ? str.slice(0, ci).trim() : str, rest = ci >= 0 ? str.slice(ci + 1).trim() : '';
    var m = rest.match(/^(.*?)\s+([A-Z]{2})(?:\s+(\d[\d-]*))?$/);
    return { addr1: a1, city: m ? m[1].trim() : rest, state: m ? m[2] : '', zip: m ? (m[3] || '') : '' };
  }
  var pa = parseAddr(loc.address);
  function fresh(g) {
    var r = rec(g);
    return { submitted: false, poNum: '', requestedDate: w.dueDate || '', fullName: user.name || '', orderedBy: user.name || '', email: user.email || '', phone: user.phone || '',
      notifyBy: 'email', carrier: r.carrier, service: r.service, shipOption: 'ship-complete', freightTerms: '', carrierAccount: '', comments: '', rec: r,
      shipTo: { name: loc.name || '', attn: user.name || '', addr1: pa.addr1, addr2: '', city: pa.city, state: pa.state, zip: pa.zip, phone: '' },
      billTo: { name: loc.name || '', attn: 'Accounts Payable', addr1: pa.addr1, addr2: '', city: pa.city, state: pa.state, zip: pa.zip, phone: '' } };
  }
  var groups = buildGroups(all), gstate = groups.map(fresh), tab = 0, grand = all.reduce(function (s, c) { return s + (c.price || 0) * (c.qty || 1); }, 0);
  var OPTS = {
    carrier: [['UPS'], ['FedEx'], ['USPS'], ['DHL'], ['Internal'], ['Other']],
    service: [['Priority Overnight'], ['2-Day Air'], ['Express Saver'], ['Ground'], ['Branch Transfer'], ['Freight / LTL']],
    shipOption: [['ship-complete', 'Ship complete'], ['ship-available', 'Ship as available']],
    freightTerms: [['', '— (blank)'], ['collect', 'Collect'], ['prepaid', 'Prepaid']],
    notifyBy: [['email', 'Email'], ['sms', 'SMS'], ['both', 'Email + SMS'], ['none', 'None']],
  };
  var LABEL = { carrier: 'Carrier', service: 'Service level', shipOption: 'Ship option', freightTerms: 'Freight terms', notifyBy: 'Notify by' };
  function optLabel(f, v) { var o = OPTS[f].find(function (x) { return x[0] === v; }); return o ? (o[1] || o[0]) : v; }
  function gi() { return tab; }
  function sum(g) { return g.items.reduce(function (s, c) { return s + (c.price || 0) * (c.qty || 1); }, 0); }
  function gIcon(g) { return icon(g.type === 'local' ? 'map-marker' : 'building'); }

  function itemsList(g) {
    return '<ul class="wor-items">' + g.items.map(function (c) {
      var src = c.selectedSources || (c.selectedSource ? [c.selectedSource] : []);
      return '<li class="wor-item"><div class="wor-item-top"><span class="main"><b>' + esc(c.partNum || c.id) + '</b><small>' + esc(c.description || '') + '</small></span>' +
          '<button class="wor-rtc" type="button" data-rtc="' + esc(c.id) + '" aria-label="Return ' + esc(c.partNum) + ' to cart">' + icon('shopping-cart') + '</button></div>' +
        '<div class="wor-item-kv"><span><small>UOM</small>' + esc(c.uom || 'EA') + '</span><span><small>Source</small>' + (src.length ? src.map(function (s) { return esc(s.locationName || s.locationId); }).join(', ') : esc(c.vendor || '—')) + '</span>' +
          '<span><small>Qty</small>' + (c.qty || 1) + '</span><span><small>Unit</small>' + money(c.price || 0) + '</span><span><small>Total</small><b>' + money((c.price || 0) * (c.qty || 1)) + '</b></span></div></li>';
    }).join('') + '</ul>' +
    '<p class="wor-tfoot">' + (g.type === 'local' ? '<span>Internal transfer, no purchase charge</span><b>No charge</b>' : '<span>Subtotal</span><b>' + money(sum(g)) + '</b>') + '</p>';
  }
  function txt(label, f, val, o) {
    o = o || {};
    var id = 'wor-' + f + (o.addr ? '-' + o.addr : '');
    return '<div class="wor-f' + (o.half ? ' half' : '') + '"><label class="form-lbl" for="' + id + '">' + esc(label) + '</label><div class="field' + (o.ro ? ' ro' : '') + '">' +
      (o.area ? '<textarea id="' + id + '" rows="3" placeholder="' + esc(o.ph || '') + '" data-f="' + f + '">' + esc(val) + '</textarea>'
        : '<input id="' + id + '" type="' + (o.type || 'text') + '" value="' + esc(val) + '" placeholder="' + esc(o.ph || '') + '"' + (o.ro ? ' readonly' : '') + (o.addr ? ' data-addr="' + o.addr + '" data-key="' + f + '"' : ' data-f="' + f + '"') + '>') + '</div></div>';
  }
  function pick(f, val) {
    return '<div class="wor-f"><span class="form-lbl" id="wor-l-' + f + '">' + esc(LABEL[f]) + '</span><button type="button" class="field pick" data-pick="' + f + '" aria-haspopup="dialog" aria-labelledby="wor-l-' + f + ' wor-v-' + f + '"><span class="pick-v" id="wor-v-' + f + '"><b>' + esc(optLabel(f, val)) + '</b></span>' + icon('angle-small-down', 'chev') + '</button></div>';
  }
  function addr(prefix, a) {
    return '<div class="wor-addr"><h3 class="wor-addr-l">' + (prefix === 'shipTo' ? 'Ship to' : 'Bill to') + '</h3>' +
      txt('Company / location', 'name', a.name, { addr: prefix, ph: 'Company name' }) + txt('Attn', 'attn', a.attn, { addr: prefix, ph: 'Contact name' }) +
      txt('Address', 'addr1', a.addr1, { addr: prefix, ph: 'Street address' }) + txt('Line 2', 'addr2', a.addr2, { addr: prefix, ph: 'Suite, floor, PO Box' }) +
      '<div class="wor-csz">' + txt('City', 'city', a.city, { addr: prefix, ph: 'City' }) + txt('State', 'state', a.state, { addr: prefix, ph: 'ST' }) + txt('ZIP', 'zip', a.zip, { addr: prefix, ph: 'ZIP' }) + '</div>' +
      txt('Phone', 'phone', a.phone, { addr: prefix, ph: 'Phone number', type: 'tel' }) + '</div>';
  }
  function form() {
    var g = groups[tab], s = gstate[tab], local = g.type === 'local';
    if (s.submitted) return '<div class="wor-done">' + icon('check') + '<div><b>' + esc(s.poNum) + ' submitted</b><p class="muted">Order placed successfully.</p></div></div>';
    return '<section class="wor-sec"><h2 class="wor-h">' + gIcon(g) + (local ? 'Branch transfer' : 'Purchase order') + ' · ' + esc(g.label) + '<span class="wor-cnt">' + g.items.length + ' item' + (g.items.length === 1 ? '' : 's') + '</span></h2>' + itemsList(g) + '</section>' +
      '<section class="wor-sec"><h2 class="wor-h">' + icon('map-marker') + 'Addresses</h2>' + addr('shipTo', s.shipTo) + addr('billTo', s.billTo) + '</section>' +
      '<section class="wor-sec"><h2 class="wor-h">' + icon('truck-side') + (local ? 'Transfer details' : 'Shipping') + '</h2>' +
        '<div class="wor-rec"><span class="wor-badge b-' + s.rec.badge.toLowerCase() + '">' + esc(s.rec.badge) + '</span><p>Recommended: <b>' + esc(s.rec.carrier) + ' ' + esc(s.rec.service) + '</b>, ' + esc(s.rec.reason) + '</p>' +
          (s.rec.badge !== 'Transfer' ? '<button type="button" class="btn-o slim" data-use-rec>Use recommended</button>' : '') + '</div>' +
        pick('carrier', s.carrier) + pick('service', s.service) + pick('shipOption', s.shipOption) + pick('freightTerms', s.freightTerms) +
        txt('Fleet carrier account # (optional)', 'carrierAccount', s.carrierAccount, { ph: 'Enter carrier account number' }) + '</section>' +
      '<section class="wor-sec"><h2 class="wor-h">' + icon('document') + 'Order details</h2>' +
        txt('Full name', 'fullName', s.fullName) + txt('Ordered by', 'orderedBy', s.orderedBy, { ro: true }) +
        txt('Phone', 'phone', s.phone, { type: 'tel', ph: 'e.g. 512-555-0100' }) + txt('Email', 'email', s.email, { type: 'email', ph: 'notification email' }) + pick('notifyBy', s.notifyBy) +
        txt('Payment terms', 'pmt', 'MQ Terms', { ro: true }) + txt('Order type', 'otype', local ? 'Branch Transfer' : 'Standard', { ro: true }) +
        (!local ? txt('PO reference (optional)', 'poNum', s.poNum, { ph: 'Leave blank to auto-assign' }) : '') +
        '<div class="wor-f"><span class="form-lbl" id="wor-l-date">Needed by</span><button type="button" class="field pick" data-pick-date aria-haspopup="dialog" aria-labelledby="wor-l-date wor-v-date"><span class="pick-v" id="wor-v-date">' + (s.requestedDate ? '<b>' + esc(UI.dateLabel(s.requestedDate)) + '</b>' : '<b class="pick-ph">Choose a date</b>') + '</span>' + icon('calendar', 'chev') + '</button></div>' +
        txt('Comments', 'comments', s.comments, { area: true, ph: 'Notes for the supplier (optional)' }) + '</section>' +
      summary();
  }
  function summary() {
    return '<section class="wor-sec wor-sum"><h2 class="wor-h">Summary</h2><p class="wor-sum-wo">' + icon('clipboard-list') + '<span>Work order #' + esc(w.id) + '<b>' + esc(w.issue || '') + '</b></span></p>' +
      groups.map(function (g, i) { return '<div class="kv-row"><span>' + gIcon(g) + esc(g.label) + (gstate[i].submitted ? ' ' + icon('check', 'ok') : '') + '</span><span class="v">' + (g.type === 'local' ? 'No charge' : money(sum(g))) + '</span></div>'; }).join('') +
      '<div class="oc-grand"><span>Estimated total</span><b>' + money(grand) + '</b></div><p class="oc-note">Tax and freight added by supplier. Branch transfers carry no purchase cost.</p></section>';
  }
  function tabs() {
    if (groups.length <= 1) return '';
    return '<div class="wor-tabs" role="tablist" aria-label="Purchase orders">' + groups.map(function (g, i) {
      return '<button type="button" role="tab" class="wor-tab' + (i === tab ? ' on' : '') + (gstate[i].submitted ? ' done' : '') + '" aria-selected="' + (i === tab) + '" data-tab="' + i + '">' + gIcon(g) + esc(g.label) + '<span class="wor-tab-cnt">' + g.items.length + '</span>' + (gstate[i].submitted ? icon('check', 'ok') : '') + '</button>';
    }).join('') + '</div>';
  }
  function bar() {
    var g = groups[tab], s = gstate[tab], local = g.type === 'local';
    if (s.submitted) return UI.bottomBar('<button class="btn primary" type="button" data-go="work-order" data-id="' + w.id + '">Back to work order</button>');
    var second = tab < groups.length - 1 ? '<button class="btn-o" type="button" data-next>Skip to ' + esc(groups[tab + 1].label) + '</button>'
      : tab > 0 ? '<button class="btn-o" type="button" data-prev>Back</button>' : '<button class="btn-o" type="button" data-cancel>Cancel</button>';
    return UI.bottomBar(second + '<button class="btn primary" type="button" data-submit>' + icon('check') + (local ? 'Submit transfer' : 'Place order · ' + money(sum(g))) + '</button>');
  }
  function sub() {
    var left = groups.filter(function (g, i) { return !gstate[i].submitted; });
    return 'Work order #' + w.id + ' · ' + (left.length === 1 ? (left[0].type === 'local' ? '1 branch transfer' : '1 purchase order') : left.length + ' orders');
  }
  function render(keepScroll) {
    var pane = el.querySelector('.pane'), y = keepScroll && pane ? pane.scrollTop : 0;
    el.innerHTML = '<section class="view screen wor">' + UI.nav({ back: 'Back', title: 'Place order' }) +
      '<div class="pane with-bar"><p class="wor-sub">' + esc(sub()) + '</p>' + tabs() + '<div class="wor-main">' + form() + '</div></div>' + bar() +
      '<div class="layer" id="wor-layer"></div></section>';
    if (y) el.querySelector('.pane').scrollTop = y;
  }
  function place() {
    var g = groups[tab], s = gstate[tab], now = new Date();
    var n = ARA.state.nextPO || D.nextPO || 7900;
    ARA.state.nextPO = n + 1;
    var po = s.poNum && s.poNum.trim() ? s.poNum.trim() : 'PO-' + n, total = Math.round(sum(g) * 100) / 100;
    s.poNum = po;
    var date = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }), time = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    ARA.state.placed = [{ po: po, wo: w.id, supplier: g.type === 'local' ? 'Branch Transfer · ' + g.label : g.label, status: 'Submitted', tone: 'info', placed: date, eta: 'Awaiting confirmation',
      carrier: s.carrier, tracking: null, shipTo: loc.id, shipAddr: s.shipTo, billTo: s.billTo, locId: locId, needBy: s.requestedDate ? UI.dateLabel(s.requestedDate) : null, note: s.comments || '',
      fullName: s.fullName, phone: s.phone, notifyBy: s.notifyBy, freightTerms: s.freightTerms, carrierAccount: s.carrierAccount, from: 'wo-cart', kind: g.type === 'local' ? 'transfer' : 'purchase',
      items: g.items.map(function (c) { return { pn: c.partNum || c.id, qty: c.qty || 1, wo: w.id }; }),
      steps: [['Submitted', time], ['Confirmed', null], ['Shipped', null], ['Delivered', null]], total: total }].concat(ARA.state.placed);
    var ED = ARA.state.woEdits || (ARA.state.woEdits = {}), e = ED[w.id] || (ED[w.id] = { set: {}, log: [], notes: [] });
    e.set.submittedOrders = (e.set.submittedOrders || (w.submittedOrders ? w.submittedOrders.slice() : [])).concat([{ poNum: po, date: date, status: 'submitted', items: g.items, total: total, carrier: s.carrier, service: s.service }]);
    e.set.updated = 'Just now';
    var ids = g.items.map(function (c) { return c.id; }), wc = ARA.state.woCart;
    wc[w.id] = ARA.woCart(w.id).filter(function (c) { return ids.indexOf(c.id) < 0; });
    s.submitted = true;
    ARA.save();
    if (gstate.every(function (x) { return x.submitted; })) { ARA.replace('placed', 'fade', { po: gstate.map(function (x) { return x.poNum; }).join(',') }); return; }
    var nx = gstate.findIndex(function (x, i) { return !x.submitted && i > tab; });
    if (nx < 0) nx = gstate.findIndex(function (x) { return !x.submitted; });
    tab = nx >= 0 ? nx : tab;
    ARA.toast(po + ' submitted', 'check');
    render();
  }
  function returnToCart(id) {
    var active = groups.reduce(function (n, g, i) { return gstate[i].submitted ? n : n + g.items.length; }, 0);
    function go() {
      var i = all.findIndex(function (c) { return c.id === id; });
      if (i >= 0) all.splice(i, 1);
      var byKey = groups.reduce(function (m, g, k) { m[g.type + '|' + g.key] = gstate[k]; return m; }, {});
      groups = buildGroups(all); gstate = groups.map(function (g) { return byKey[g.type + '|' + g.key] || fresh(g); });
      if (tab >= groups.length) tab = Math.max(0, groups.length - 1);
      grand = all.reduce(function (s, c) { return s + (c.price || 0) * (c.qty || 1); }, 0);
      render(true); ARA.toast('Item returned to work order cart', 'shopping-cart');
    }
    if (active > 1) { go(); return; }
    IOS.actionSheet({ title: 'Cancel this order?', message: 'This is the only item left. Removing it will cancel the order and return you to the work order.',
      actions: [{ label: 'Remove & cancel', style: 'destructive', handler: function () { ARA.close('work-order?id=' + w.id); } }, { label: 'Keep it', style: 'cancel' }] });
  }

  render();
  ARA.chrome({ status: 'dark', indicator: 'dark' });
  el.addEventListener('click', function (e) {
    if (e.target.closest('[data-back]')) { ARA.close('work-order?id=' + w.id); return; }
    var t = e.target.closest('button');
    if (!t || t.disabled || t.closest('[inert]') || el.querySelector('#wor-layer').contains(t)) { if (!t) ARA.kitClick(e); return; }
    var s = gstate[tab];
    if (t.dataset.tab) { tab = +t.dataset.tab; render(); return; }
    if (t.hasAttribute('data-next')) { tab += 1; render(); return; }
    if (t.hasAttribute('data-prev')) { tab -= 1; render(); return; }
    if (t.hasAttribute('data-cancel')) { ARA.close('work-order?id=' + w.id); return; }
    if (t.hasAttribute('data-submit')) { place(); return; }
    if (t.hasAttribute('data-use-rec')) { s.carrier = s.rec.carrier; s.service = s.rec.service; render(true); ARA.toast('Using ' + s.rec.carrier + ' ' + s.rec.service, 'truck-side'); return; }
    if (t.dataset.rtc) { returnToCart(t.dataset.rtc); return; }
    if (t.dataset.pick) {
      var f = t.dataset.pick;
      IOS.actionSheet({ title: LABEL[f], actions: OPTS[f].map(function (o) { return { label: (o[1] || o[0]) + (o[0] === s[f] ? ' ✓' : ''), handler: function () { s[f] = o[0]; render(true); } }; }).concat([{ label: 'Cancel', style: 'cancel' }]) });
      return;
    }
    if (t.hasAttribute('data-pick-date')) { UI.datePicker(el.querySelector('#wor-layer'), { value: s.requestedDate, title: 'Needed by', onPick: function (iso) { s.requestedDate = iso; render(true); } }); return; }
    ARA.kitClick(e);
  });
  el.addEventListener('input', function (e) {
    var s = gstate[tab], t = e.target;
    if (t.dataset.addr) { s[t.dataset.addr][t.dataset.key] = t.value; return; }
    if (t.dataset.f && t.dataset.f in s) s[t.dataset.f] = t.value;
  });
};
