/* Work Orders (B4, legacy mobile 27). Section root: large title, filter pills under the header plate,
   the chosen location in a sub line, 1 card row per work order. Cancelled ones sort last.
   Also defines ARA.work, the small status helpers shared by the work order and approval views
   (this file loads before work-order.js, wo-new.js, approvals.js and approval.js).
   State: #/work-orders?filter=All|Open|In progress|Awaiting approval|Done */
(function () {
  'use strict';
  var W = ARA.work = {};
  // the approval that belongs to a work order, if any
  W.approvalFor = function (woId) { return ARA.data.approvals.find(function (a) { return a.wo === woId; }); };
  // approval state: 'pending' | 'approved' | 'returned'
  W.apprState = function (a) { return ARA.state.approved[a.order] ? 'approved' : ARA.state.returned[a.order] ? 'returned' : 'pending'; };
  // the PO an approval created in this session (placeOrder with from: 'approval')
  W.poFor = function (a) { return ARA.state.placed.find(function (o) { return o.from === 'approval' && o.wo === a.wo; }); };
  // status shown for a work order, after what Sarah did in this session
  W.status = function (w) {
    if (ARA.state.cancelled[w.id]) return 'Cancelled';
    var a = W.approvalFor(w.id);
    if (a && w.status === 'Awaiting approval') { var s = W.apprState(a); if (s === 'approved') return 'In progress'; if (s === 'returned') return 'Open'; }
    return w.status;
  };
  W.machineKey = function (w) { return Object.keys(ARA.data.machines).find(function (k) { return ARA.data.machines[k].name === w.machine; }); };
  W.unit = function (equip) {
    var u = null;
    Object.keys(ARA.data.machines).forEach(function (k) { ARA.data.machines[k].units.forEach(function (x) { if (x.equip === equip) u = x; }); });
    return u;
  };
  // work order list for the chosen location, cancelled last
  W.list = function () {
    var l = ARA.workOrders().slice();
    return l.filter(function (w) { return !ARA.state.cancelled[w.id]; }).concat(l.filter(function (w) { return ARA.state.cancelled[w.id]; }));
  };
  W.archived = function (w) { return !!(ARA.state.archived || {})[w.id]; };
  W.FILTERS = ['All', 'Open', 'In progress', 'Awaiting approval', 'Done'];
  W.priority = function (p) { return '<span class="wo-pri p-' + p.toLowerCase() + '">' + ARA.esc(p) + '</span>'; };
})();

/* Orders (owner, 2026-12; web js/views/work-orders.js). 1 screen with a Work Orders / Purchase Orders toggle under the
   large title, as web has; the menu's Orders and Home's View all open it, and #/orders opens it on Purchase Orders.
   Work orders: All / Active / Pending / Closed with counts, as web groups them (Done and Cancelled are Closed; Awaiting
   approval reads Parts ordered while its approval is pending, else Pending; In progress reads Active and counts with
   Open), searched by number, machine, unit, issue or assignee, at the chosen location, with a Due date filter.
   Purchase orders: All / Pending / Confirmed / Shipped / Delivered / Cancelled with counts, searched by PO, work order,
   supplier or item, with a Placed date filter. Date filter: Any date, This week, This month, Custom range (From, To).
   + opens New work order. The address keeps the toggle, filter and search, so Back returns to them.
   State: #/work-orders?view=po&filter=Shipped&q=JLG  #/orders (= view=po) */
ARA.views['work-orders'] = function (el, p) {
  var esc = ARA.esc, icon = ARA.icon, UI = ARA.ui, W = ARA.work, money = ARA.money;
  var WO_F = ['All', 'Active', 'Pending', 'Closed'], PO_F = ['All', 'Pending', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled'];
  // the seed's PO statuses, grouped as web's filters (web shows a missing status as Pending)
  var PO_GROUP = { Recorded: 'Pending', Submitted: 'Pending', Requested: 'Pending', Pending: 'Pending', Confirmed: 'Confirmed', Backordered: 'Confirmed', Shipped: 'Shipped', Delivered: 'Delivered', Cancelled: 'Cancelled' };
  var DATES = [['any', 'Any date'], ['week', 'This week'], ['month', 'This month'], ['custom', 'Custom range']];
  var mem = ARA.state.ordersView || (ARA.state.ordersView = {});
  var view = p.view === 'po' || p.view === 'wo' ? p.view : (mem.view || 'wo');
  var st = { wo: { filter: 'All', date: 'any', from: '', to: '' }, po: { filter: 'All', date: 'any', from: '', to: '' } };
  var FL = function () { return view === 'po' ? PO_F : WO_F; };
  if (p.filter && FL().indexOf(p.filter) >= 0) st[view].filter = p.filter;
  var q = p.q || '';

  function today() { return ARA.tx.today(); }
  function parse(s) { if (!s) return null; var d = new Date(/\d{4}/.test(s) ? s : s + ', ' + today().getFullYear()); return isNaN(d) ? null : d; }
  function inRange(s, f) {
    if (f.date === 'any') return true;
    var d = parse(s), n = today();
    if (!d) return f.date !== 'custom';
    if (f.date === 'week') { var a = new Date(n); a.setDate(n.getDate() - n.getDay()); a.setHours(0, 0, 0, 0); var b = new Date(a); b.setDate(a.getDate() + 6); b.setHours(23, 59, 59); return d >= a && d <= b; }
    if (f.date === 'month') return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth();
    if (f.from && d < new Date(f.from + 'T00:00:00')) return false;
    if (f.to && d > new Date(f.to + 'T23:59:59')) return false;
    return true;
  }
  function hit(text) { var t = ARA.qTokens(q); return !t.length || ARA.hitTokens(text, t); }
  function hl(t) { return ARA.hl ? ARA.hl(t, q) : esc(t); }

  // ---------- work orders
  function woStatus(w) {
    var s = W.status(w);
    if (s === 'Done' || s === 'Cancelled') return 'Closed';
    if (s === 'Awaiting approval') { var a = W.approvalFor(w.id); return a && W.apprState(a) === 'pending' ? 'Parts ordered' : 'Pending'; }
    if (s === 'In progress') return 'Active';
    return s;
  }
  var WO_TONE = { Open: 'danger', Active: 'info', Pending: 'warning', 'Parts ordered': 'warning', Closed: 'neutral' };
  // as web: any other status (Scheduled) shows under All only
  function woGroup(w) { var d = woStatus(w); return d === 'Open' || d === 'Active' ? 'Active' : d === 'Parts ordered' || d === 'Pending' ? 'Pending' : d === 'Closed' ? 'Closed' : null; }
  function woBase() { return W.list().filter(function (w) { return hit([w.id, w.machine, w.equip, w.issue, w.assignee || ''].join(' ')) && inRange(w.due, st.wo); }); }
  function woCount(f) { return woBase().filter(function (w) { return f === 'All' || woGroup(w) === f; }).length; }
  function shortName(s) { if (!s) return 'Unassigned'; var x = s.split(' '); return x.length > 1 ? x[0] + ' ' + x[1].charAt(0) + '.' : s; }
  function woRow(w) {
    var cur = ARA.currentWO(), d = woStatus(w), due = parse(w.due), late = due && due < today() && d !== 'Closed';
    return '<button class="row wo-row' + (d === 'Closed' ? ' cancelled' : '') + '" type="button" data-go="work-order" data-id="' + w.id + '">' +
      '<span class="main"><span class="wo-top"><b class="wo-id">#' + hl(w.id) + (cur && cur.id === w.id ? '<span class="wo-cur">Current</span>' : '') + '</b>' + UI.chip(d, WO_TONE[d]) + '</span>' +
        '<b class="wo-issue">' + hl(w.issue) + '</b>' +
        '<small>' + hl(w.machine) + ' · ' + hl(w.equip) + '</small>' +
        '<span class="wo-foot">' + W.priority(w.priority) + '<span>' + icon('user') + esc(shortName(w.assignee)) + '</span>' +
          '<span class="' + (late ? 'ord-late' : '') + '">' + icon('calendar') + 'Due ' + esc(w.due || '—') + '</span></span></span>' +
      icon('angle-small-right', 'chev') + '</button>';
  }

  // ---------- purchase orders
  function poGroup(o) { return PO_GROUP[o.status] || 'Pending'; }
  function poHay(o) { return [o.po, o.po.replace(/-/g, ''), o.wo || '', o.supplier || ''].concat((o.items || []).map(function (i) { var pt = ARA.part(i.pn); return i.pn + ' ' + (pt ? pt.name : ''); })).join(' '); }
  function poBase() { return ARA.orders().filter(function (o) { return hit(poHay(o)) && inRange(o.placed, st.po); }); }
  function poCount(f) { return poBase().filter(function (o) { return f === 'All' || poGroup(o) === f; }).length; }
  function poRow(o) {
    var w = o.wo && ARA.wo(o.wo), n = (o.items || []).length;
    return '<article class="list or-ocard">' +
      '<button class="or-ocard-main" type="button" data-go="order" data-po="' + esc(o.po) + '">' +
        '<span class="or-ocard-top"><b>' + hl(o.po) + '</b>' + UI.chip(o.status || 'Pending') + '</span>' +
        '<span class="or-ocard-sub">' + hl(o.supplier || '—') + ' · Placed ' + esc(o.placed || '—') + '</span>' +
        (w ? '<span class="or-ocard-sub">' + esc(w.machine) + ' · ' + esc(w.equip) + '</span>' : '') +
        '<span class="or-ocard-meta"><span>' + n + ' item' + (n === 1 ? '' : 's') + '</span><b>' + (o.total ? money(o.total) : '—') + '</b></span>' +
      '</button>' +
      (o.wo ? '<button class="or-ocard-wo" type="button" data-go="work-order" data-id="' + o.wo + '">' + icon('clipboard-list') + '<span>Work order #' + hl(o.wo) + '</span>' + icon('angle-small-right', 'chev') + '</button>' : '') +
    '</article>';
  }

  // ---------- page
  function toggle() {
    return '<div class="segi ord-toggle" id="ord-toggle" role="tablist" aria-label="Show"><span class="segi-thumb" aria-hidden="true"></span>' +
      [['wo', 'Work Orders'], ['po', 'Purchase Orders']].map(function (v) {
        var on = v[0] === view;
        return '<button class="segi-btn" type="button" role="tab" aria-selected="' + on + '" tabindex="' + (on ? 0 : -1) + '" data-view="' + v[0] + '"><span class="lbl">' + v[1] + '</span></button>';
      }).join('') + '</div>';
  }
  function pills() { var c = view === 'po' ? poCount : woCount; return UI.pills('Filter ' + (view === 'po' ? 'purchase orders' : 'work orders'), FL().map(function (f) { return [f, f, c(f)]; }), st[view].filter); }
  function dateBar() {
    var f = st[view], lbl = (view === 'po' ? 'Placed: ' : 'Due: ') + (f.date === 'custom' ? UI.dateRangeLabel(f.from, f.to) : DATES.find(function (d) { return d[0] === f.date; })[1]);
    return '<div class="ord-tools"><span class="ord-count" aria-live="polite"></span>' +
      '<button class="ord-date' + (f.date !== 'any' ? ' on' : '') + '" type="button" data-date aria-haspopup="dialog">' + icon('calendar') + esc(lbl) + icon('angle-small-down') + '</button></div>' +
''; 
  }
  function list() {
    var f = st[view].filter, rows, nounOne = view === 'po' ? 'purchase order' : 'work order';
    if (view === 'po') rows = poBase().filter(function (o) { return f === 'All' || poGroup(o) === f; });
    else rows = woBase().filter(function (w) { return f === 'All' || woGroup(w) === f; });
    el.querySelector('.ord-count').textContent = rows.length + ' ' + nounOne + (rows.length === 1 ? '' : 's');
    if (!rows.length) {
      var filtered = q.trim() || f !== 'All' || st[view].date !== 'any';
      return UI.empty({ icon: view === 'po' ? 'receipt' : 'clipboard-list', tone: 'neutral',
        title: 'No ' + (f === 'All' ? '' : f.toLowerCase() + ' ') + nounOne + 's' + (q.trim() ? ' match “' + q.trim() + '”' : ''),
        text: view === 'po' ? 'Purchase orders placed from the cart or from approved work orders appear here.' : 'Nothing at ' + ARA.locationLabel().name + ' matches.',
        action: filtered ? { label: 'Clear search and filters', attrs: ' data-clear' } : null });
    }
    return view === 'po' ? rows.map(poRow).join('') : '<div class="list wo-list">' + rows.map(woRow).join('') + '</div>';
  }
  function render(first) {
    el.querySelector('#ord-toggle-host').innerHTML = toggle();
    el.querySelector('#ord-pills').innerHTML = pills();
    el.querySelector('#ord-dates').innerHTML = dateBar();
    el.querySelector('#ord-list').innerHTML = list();
    el.querySelector('#ord-q').placeholder = view === 'po' ? 'Search purchase orders' : 'Search work orders';
    el.querySelector('[data-qx]').hidden = !q;
    mem.view = view; ARA.save();
    var o = {};
    if (view !== 'wo') o.view = view;
    if (st[view].filter !== 'All') o.filter = st[view].filter;
    if (q.trim()) o.q = q.trim();
    // on first draw the address is already right (and the router has not switched to this screen yet)
    if (!first) ARA.setParams(o);
  }

  var loc = ARA.locationLabel();
  el.innerHTML =
    '<section class="view screen wo-screen ord-screen">' +
      UI.nav({ back: 'Home', title: 'Orders', large: true,
        right: '<button class="plate wo-add" type="button" aria-label="New work order" data-new>' + icon('plus-small') + '</button>' + UI.cartBtn(),
        below: '<div id="ord-toggle-host" class="ord-toggle-host"></div>' +
          '<div class="nav-search"><div class="field sx-find or-find">' + icon('search') +
            '<input type="text" id="ord-q" value="' + esc(q) + '" autocomplete="off" spellcheck="false" enterkeyhint="search" aria-label="Search orders">' +
            '<button type="button" class="fl-x" data-qx aria-label="Clear search" hidden>' + icon('cross-small') + '</button></div></div>' +
          '<div id="ord-pills"></div>' }) +
      '<div class="pane">' +
        '<p class="meta-line"><span>' + icon('marker') + ' <b>' + esc(loc.name) + '</b></span><span>' + W.list().length + ' work orders · ' + ARA.orders().length + ' POs</span></p>' +
        '<div id="ord-dates"></div>' +
        '<div id="ord-list"></div>' +
      '</div>' +
    '</section>' +
    '<div class="layer" id="ord-layer"></div>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });
  var X_DELAY = ARA.reducedMotion ? 0 : 320; // the action sheet leaves before the calendar rises
  render(true);

  var input = el.querySelector('#ord-q'), timer;
  input.addEventListener('input', function () { q = input.value; clearTimeout(timer); timer = setTimeout(render, 150); });
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { clearTimeout(timer); q = input.value; render(); IOS.hideKeyboard(true); } });
  // Custom range: the calendar sheet (ui/datepicker.js); the filter changes only on Apply
  function chooseRange() {
    var f = st[view];
    UI.rangePicker(el.querySelector('#ord-layer'), { from: f.from, to: f.to, title: view === 'po' ? 'Placed between' : 'Due between',
      onPick: function (a, b) { f.date = 'custom'; f.from = a; f.to = b; render(); } });
  }
  function chooseDate() {
    IOS.actionSheet({
      title: view === 'po' ? 'Placed date' : 'Due date',
      actions: DATES.map(function (d) {
        return { label: d[1] + (d[0] === 'custom' ? '…' : '') + (st[view].date === d[0] ? ' ✓' : ''), handler: function () {
          if (d[0] === 'custom') { setTimeout(chooseRange, X_DELAY); return; }
          st[view].date = d[0]; st[view].from = ''; st[view].to = ''; render(); } };
      }).concat([{ label: 'Cancel', style: 'cancel' }]),
    });
  }
  el.addEventListener('click', function (e) {
    var b = e.target.closest('[data-back]');
    if (b) { ARA.back('home'); return; }
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('button');
    if (!t || t.closest('[inert]')) return;
    if (t.hasAttribute('data-new')) { ARA.go('wo-new', null, 'modal'); return; }
    if (t.dataset.view) { if (t.dataset.view !== view) { view = t.dataset.view; q = ''; input.value = ''; render(); el.querySelector('.pane').scrollTop = 0; } return; }
    if (t.dataset.pill) { st[view].filter = t.dataset.pill; render(); el.querySelector('.pane').scrollTop = 0; return; }
    if (t.hasAttribute('data-date')) { chooseDate(); return; }
    if (t.hasAttribute('data-qx')) { q = ''; input.value = ''; render(); return; }
    if (t.hasAttribute('data-clear')) { q = ''; input.value = ''; st[view] = { filter: 'All', date: 'any', from: '', to: '' }; render(); }
  });
  var detachKb = IOS.attachKeyboard(el);
  return function () { clearTimeout(timer); detachKb(); };
};
// #/orders (Order History before): the same screen, on Purchase Orders unless the address says otherwise
ARA.views.orders = function (el, p) { return ARA.views['work-orders'](el, Object.assign({}, p, { view: p.view || 'po' })); };
