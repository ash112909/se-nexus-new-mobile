/* Work order detail, mobile (owner 1208: the same fields and cart as web js/views/work-order.js).
   Summary: status and priority chips, issue, machine · asset, cancelled banner, description.
   Active cart (the work order's own cart, ARA.woCart): count, Group by None | Sourcing | Status | Vendor, Add parts;
     1 card per line: status (orderable, needs attention, blocked, not orderable, replaced), part #, vendor and OEM,
     description, Replaces, cross-references (optional or mandatory: a sheet to swap), UOM, source / branch stock
     (a sheet with 1 stepper per location), quantity, unit, total, remove; a swapped line shows under its original
     with "Cross-ref applied, replaced by" and Undo. Summary: total per vendor, estimated total, Submit order
     (review sheet for lines that need a decision, then Place order, #/wo-order) and Cart actions.
   Orders submitted: 1 card per PO (number, date, status, total) that opens to its lines.
   Notes & activity: notes, then the log, newest first; Add note.
   Details: Status, Priority, Assignee and Due edit in place (saved to the log); ERP order, Type, Machine, Asset, Make,
     Model, Serial, Branch, Opened, Warranty. Archived and cancelled work orders are read only.
   More (…): Orders on this machine, Cancel work order, Archive or Un-archive.
   State: #/work-order?id=100110   &dialog=cancel */
ARA.views['work-order'] = function (el, p) {
  var D = ARA.data, esc = ARA.esc, icon = ARA.icon, UI = ARA.ui, W = ARA.work, money = ARA.money;
  var w = ARA.wo(p.id);
  if (!w) {
    el.innerHTML = '<section class="view screen">' + UI.nav({ back: 'Orders', title: 'Work order' }) + '<div class="pane">' +
      UI.empty({ icon: 'exclamation', tone: 'warning', title: 'Work order not found', text: 'It may have been removed, or the link is out of date.', action: { label: 'All work orders', attrs: ' data-go="work-orders"' } }) + '</div></section>';
    ARA.chrome({ status: 'dark', indicator: 'dark' });
    el.addEventListener('click', function (e) { if (e.target.closest('[data-back]')) { ARA.back('work-orders'); return; } ARA.kitClick(e); });
    return;
  }
  var unit = W.unit(w.equip) || {};
  var ED = ARA.state.woEdits || (ARA.state.woEdits = {});
  var groupBy = 'none', ordOpen = {}, sheet = null;
  var REASONS = ['Duplicate work order', 'Fixed without parts', 'Unit sold or retired', 'Other'];
  var ST_LABEL = { in_transit: 'In transit', backordered: 'Backordered', delivered: 'Delivered', submitted: 'Submitted' };
  var ST_TONE = { in_transit: 'info', backordered: 'warning', delivered: 'success', submitted: 'neutral' };

  function edits() { return ED[w.id] || (ED[w.id] = { set: {}, log: [], notes: [] }); }
  function items() { return ARA.woCart(w.id); }
  function editable(st) { return !W.archived(w) && st !== 'Cancelled'; }
  function layer() { return el.querySelector('#wo-layer'); }
  function refreshCart() { var cs = el.querySelector('#wo-cart-sec'); if (cs) cs.innerHTML = cart(); }
  function change(field, label, value, shown) {
    if (String(w[field]) === String(value)) return;
    var was = w[field], e = edits();
    e.set[field] = value; e.set.updated = 'Just now';
    e.log.push(['Today', label + ' ' + (was || 'not set') + ' to ' + shown + ', by ' + D.user.name]);
    ARA.save(); w = ARA.wo(w.id); render();
    ARA.toast(label + ' saved: ' + shown, 'check');
  }
  function warranty() {
    if (!w.warranty) return '<span class="muted">Expired</span>';
    if (typeof w.warranty === 'object') return w.warranty.active ? 'Active · Expires ' + esc(w.warranty.expiry) : 'Expired';
    return 'Until ' + esc(w.warranty);
  }

  // ---------- cart line status (as web)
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
  var ST_ICON = { replaced: ['swap', 'rep', 'Replaced'], blocked: ['lock', 'err', 'Blocked'], unorderable: ['cross-small', 'err', 'Not orderable'], needs_attention: ['exclamation', 'warn', 'Needs attention'], orderable: ['check', 'ok', 'Orderable'] };
  function statusIcon(c) { var s = ST_ICON[itemStatus(c)]; return '<span class="ci-st ci-' + s[1] + '" role="img" aria-label="' + s[2] + '">' + icon(s[0]) + '</span>'; }
  function xrefBadge(c) {
    if (c.replacedBy || c.replacesId) return '';
    var refs = c.crossRefs || [];
    if (!refs.length) return '';
    if (refs.some(function (r) { return r.mandatory; })) return '<button type="button" class="ci-xref mand" data-ci-openxref="' + esc(c.id) + '">' + icon('swap') + 'Mandatory cross-ref</button>';
    return '<button type="button" class="ci-xref" data-ci-openxref="' + esc(c.id) + '">' + icon('swap') + refs.length + ' optional cross-ref' + (refs.length !== 1 ? 's' : '') + '</button>';
  }
  function stockCell(c) {
    if (c.replacedBy) return '<span class="ci-dash">—</span>';
    var src = c.selectedSources || (c.selectedSource ? [c.selectedSource] : []);
    if (src.length) {
      var q = src.reduce(function (s, x) { return s + (x.qty || 0); }, 0), lbl = src.length === 1 ? src[0].locationName : src.length + ' locations';
      return '<span class="ci-src-grp"><button type="button" class="ci-local sel" data-ci-stock="' + esc(c.id) + '">' + icon('map-marker') + esc(lbl) + (q ? ' (' + q + ')' : '') + '</button>' +
        '<button type="button" class="ci-src-clr" data-ci-clrsrc="' + esc(c.id) + '" aria-label="Clear source">' + icon('cross-small') + '</button></span>';
    }
    var inv = c.localInventory || [];
    if (!inv.length) return '<span class="ci-dash">—</span>';
    return '<button type="button" class="ci-local" data-ci-stock="' + esc(c.id) + '">' + icon('map-marker') + inv.reduce(function (s, l) { return s + l.qty; }, 0) + ' avail</button>';
  }
  function line(c, edit) {
    var rep = !!c.replacedBy, orig = c.replacesId ? items().find(function (x) { return x.id === c.replacesId; }) : null, q = c.qty || 1;
    return '<li class="ci-line' + (rep ? ' dim' : '') + '">' +
      '<div class="ci-top">' + statusIcon(c) + '<div class="ci-id"><b class="ci-pn">' + esc(c.partNum) + '</b><span class="ci-vendor">' + esc(c.vendor || '') + (c.oemOnly ? ' <span class="oem-badge">OEM</span>' : '') + '</span></div>' +
        (edit && !rep ? '<button type="button" class="ci-rm" data-cart-rm="' + esc(c.id) + '" aria-label="Remove ' + esc(c.partNum) + '">' + icon('trash') + '</button>' : '') + '</div>' +
      '<p class="ci-desc">' + esc(c.description) + '</p>' +
      (orig ? '<p class="ci-replaces">' + icon('swap') + 'Replaces ' + esc(orig.partNum) + '</p>' : '') +
      (xrefBadge(c) ? '<div class="ci-xref-wrap">' + xrefBadge(c) + '</div>' : '') +
      '<div class="ci-meta"><span class="ci-k">UOM</span><span class="uom-badge">' + esc(c.uom || 'EA') + '</span><span class="ci-k">Source / stock</span>' + stockCell(c) + '</div>' +
      '<div class="ci-foot">' +
        (rep ? '<span class="ci-dash">—</span>' : edit ? '<div class="ci-qty" role="group" aria-label="Quantity of ' + esc(c.partNum) + '"><button type="button" data-cart-dec="' + esc(c.id) + '" aria-label="Decrease"' + (q <= 1 ? ' disabled' : '') + '>' + icon('minus-small') + '</button><output>' + q + '</output><button type="button" data-cart-inc="' + esc(c.id) + '" aria-label="Increase">' + icon('plus-small') + '</button></div>' : '<span class="ci-qtyv">Qty ' + q + '</span>') +
        '<span class="ci-unit"><small>Unit</small>' + money(c.price) + '</span>' +
        '<span class="ci-tot' + (rep ? ' orig' : '') + '"><small>Total</small>' + money(c.price * q) + '</span></div>' +
    '</li>';
  }
  // original + replacement side by side (as web)
  function lines(list, edit) {
    var done = {}, units = [];
    list.forEach(function (c) {
      if (done[c.id] || c.replacesId) return;
      done[c.id] = true;
      if (c.replacedBy) { var r = list.find(function (x) { return x.id === c.replacedBy; }); if (r) { done[r.id] = true; units.push([c, r]); return; } }
      units.push([c]);
    });
    list.forEach(function (c) { if (!done[c.id]) units.push([c]); });
    return '<ul class="ci-lines">' + units.map(function (u) {
      if (u.length === 2) return '<li class="ci-pair"><ul>' + line(u[0], edit) +
        '<li class="ci-xref-lbl">' + icon('swap') + '<span>Cross-ref applied, replaced by</span>' + (edit ? '<button type="button" class="ci-undo" data-ci-undoswap="' + esc(u[0].id) + '">' + icon('undo') + 'Undo</button>' : '') + '</li>' +
        line(u[1], edit) + '</ul></li>';
      return line(u[0], edit);
    }).join('') + '</ul>';
  }
  function grouped(list, edit) {
    var SOURCING = [['local', 'In-location stock'], ['nearby', 'Nearby branches'], ['external', 'External order']];
    var STATUS = [['available', 'Available'], ['backordered', 'Backordered'], ['not_orderable', 'Not orderable'], ['replaced', 'Replaced']];
    function sourcing(c) { var inv = c.localInventory || []; if (!inv.length) return 'external'; var here = ARA.locationLabel().name; return inv.some(function (l) { return l.locationName === here; }) ? 'local' : 'nearby'; }
    function status(c) { var s = itemStatus(c); return s === 'blocked' || s === 'unorderable' ? 'not_orderable' : s === 'replaced' ? 'replaced' : !c.inStock ? 'backordered' : 'available'; }
    var groups = groupBy === 'sourcing' ? SOURCING : groupBy === 'status' ? STATUS : (function () { var v = []; list.forEach(function (c) { if (v.indexOf(c.vendor) < 0) v.push(c.vendor); }); return v.sort().map(function (x) { return [x, x]; }); })();
    return groups.map(function (g) {
      var sub = list.filter(function (c) { return groupBy === 'sourcing' ? sourcing(c) === g[0] : groupBy === 'status' ? status(c) === g[0] : c.vendor === g[0]; });
      if (!sub.length) return '';
      var t = sub.filter(function (c) { return !c.replacedBy; }).reduce(function (s, c) { return s + c.price * (c.qty || 1); }, 0);
      return '<div class="ci-group"><h3 class="ci-group-hdr">' + esc(g[1]) + '<span class="ci-grp-cnt">' + sub.length + '</span><span class="ci-grp-tot">' + money(t) + '</span></h3>' +
        '<ul class="ci-lines">' + sub.map(function (c) { return line(c, edit); }).join('') + '</ul></div>';
    }).join('');
  }
  function cart() {
    var list = items(), st = W.status(w), edit = editable(st), key = W.machineKey(w);
    var submittable = list.filter(function (c) { return ['blocked', 'unorderable', 'replaced'].indexOf(itemStatus(c)) < 0; });
    var blocked = list.filter(function (c) { return ['blocked', 'unorderable'].indexOf(itemStatus(c)) >= 0; }).length;
    var total = submittable.reduce(function (s, c) { return s + c.price * (c.qty || 1); }, 0);
    var hdr = '<div class="cart-hdr"><h2 class="cart-title">' + icon('shopping-cart') + 'Active cart<span class="cart-badge">' + list.length + '</span></h2>' +
      (edit ? '<button class="btn-o slim cart-add" type="button"' + (key ? ' data-go="machine" data-m="' + key + '" data-wo="' + w.id + '"' : ' data-go="search" data-type="parts"') + '>' + icon('plus-small') + 'Add parts</button>' : '') + '</div>' +
      '<div class="cart-grp" role="group" aria-label="Group by"><span class="cart-grp-label">Group by</span>' + ['none', 'sourcing', 'status', 'vendor'].map(function (g) {
        return '<button type="button" class="cart-grp-chip' + (groupBy === g ? ' on' : '') + '" aria-pressed="' + (groupBy === g) + '" data-grp="' + g + '">' + (g === 'none' ? 'None' : g.charAt(0).toUpperCase() + g.slice(1)) + '</button>';
      }).join('') + '</div>';
    if (!list.length) return '<div class="ci-card">' + hdr + '<div class="cart-empty">' + icon('box') + '<span>No items in cart.</span></div></div>';
    var byV = {}, vs = [];
    list.filter(function (c) { return !c.replacedBy; }).forEach(function (c) { var v = c.vendor || 'Unknown'; if (!(v in byV)) { byV[v] = 0; vs.push(v); } byV[v] += c.price * (c.qty || 1); });
    return '<div class="ci-card">' + hdr + (groupBy === 'none' ? lines(list, edit) : grouped(list, edit)) + '</div>' +
      '<div class="ci-aside"><h3 class="ci-aside-h">Summary</h3>' + UI.kv(vs.map(function (v) { return [v, money(byV[v])]; })) +
        '<div class="oc-grand"><span>Estimated total</span><b>' + money(total) + '</b></div>' +
        '<p class="oc-note">Tax and freight are added by the supplier.</p>' +
        (edit ? '<div class="ci-cart-btns"><button type="button" class="btn primary" data-cart-submit' + (submittable.length ? '' : ' disabled') + '>' +
            (blocked ? 'Submit orderable items<span class="ci-unord">' + icon('exclamation') + blocked + ' unorderable</span>' : icon('check') + 'Submit order') + '</button>' +
          '<button type="button" class="btn-o" data-ci-tools>' + icon('share') + 'Cart actions</button></div>' : '') +
      '</div>';
  }

  // ---------- orders submitted (accordion)
  function submitted() {
    var ords = w.submittedOrders || [];
    if (!ords.length) return '<div class="list"><div class="wo-none">' + icon('receipt') + '<span>No orders submitted yet.</span></div></div>';
    return ords.map(function (o, i) {
      var open = ordOpen[i] !== false, its = o.items || [];
      var t = o.total != null ? o.total : its.filter(function (c) { return !c.replacedBy; }).reduce(function (s, c) { return s + c.price * (c.qty || 1); }, 0);
      return '<div class="ord-acc"><button type="button" class="ord-acc-hdr' + (open ? ' open' : '') + '" aria-expanded="' + open + '" data-ord-toggle="' + i + '">' + icon('angle-small-right', 'chev') +
          '<span class="ord-main"><b>' + esc(o.poNum) + '</b><small>' + esc(o.date) + '</small></span>' + UI.chip(ST_LABEL[o.status] || o.status, ST_TONE[o.status] || 'neutral') + '<b class="ord-tot">' + money(t) + '</b></button>' +
        '<div class="ord-acc-body"' + (open ? '' : ' hidden') + '>' + lines(its, false) +
          '<p class="ord-acc-foot">' + its.filter(function (c) { return !c.replacedBy; }).length + ' items · <b>' + money(t) + '</b></p></div></div>';
    }).join('');
  }

  // ---------- notes and activity
  function timeline(st) {
    var e = ED[w.id], notes = e && e.notes && e.notes.length ? e.notes : (w.notes || []);
    var rows = w.log.concat(e ? e.log : []);
    var a = W.approvalFor(w.id);
    if (a) {
      var s = W.apprState(a);
      if (s === 'approved') { var po = W.poFor(a); rows.push(['Today', 'Parts approved by ' + D.user.name + (po ? ', ' + po.po + ' sent to ' + po.supplier : '')]); }
      if (s === 'returned') rows.push(['Today', 'Parts returned to ' + a.by + ': ' + ARA.state.returned[a.order].reason]);
    }
    if (ARA.state.cancelled[w.id]) rows.push(['Today', 'Cancelled by ' + D.user.name + ': ' + ARA.state.cancelled[w.id]]);
    var ni = notes.slice().reverse().map(function (n) { return '<li class="tl-note now"><span class="dot" aria-hidden="true"></span><b>' + esc(n.text) + '</b><small>' + esc(n.author || D.user.name) + (n.time ? ' · ' + esc(n.time) : '') + '</small></li>'; });
    var li = rows.slice().reverse().map(function (r, i) { return '<li' + (i === 0 && !notes.length ? ' class="now"' : '') + '><span class="dot" aria-hidden="true"></span><b>' + esc(r[1]) + '</b><small>' + esc(r[0]) + '</small></li>'; });
    var list = ni.length || li.length ? '<ol class="wo-log">' + ni.join('') + li.join('') + '</ol>' : '<div class="list"><div class="wo-none">' + icon('time-past') + '<span>No activity yet.</span></div></div>';
    if (!editable(st)) return list;
    return list + '<div class="wo-note-row"><div class="field"><input type="text" id="wo-note-in" placeholder="Add a note…" aria-label="Note text" enterkeyhint="send"></div><button type="button" class="btn-o slim" data-add-note>' + icon('comment') + 'Add note</button></div>';
  }

  // ---------- details
  function pickField(field, label, value) {
    return '<div class="wo-ed"><span class="wo-ed-l" id="ed-l-' + field + '">' + esc(label) + '</span><button type="button" class="field pick" data-edit="' + field + '" aria-labelledby="ed-l-' + field + ' ed-v-' + field + '"><span class="pick-v" id="ed-v-' + field + '"><b>' + esc(value) + '</b></span>' + icon(field === 'due' ? 'calendar' : 'angle-small-down', 'chev') + '</button></div>';
  }
  function details(st) {
    var make = unit.make || w.make || '', model = unit.model || w.model || '';
    var base = [w.externalId ? ['ERP order', esc(w.externalId)] : null, ['Type', esc(w.kind || 'Equipment repair')]];
    var mach = [['Machine', esc(w.machine)], ['Asset', esc(w.equip)], make ? ['Make', esc(make)] : null, model ? ['Model', esc(model)] : null, ['Serial', esc(unit.serial || 'Unknown')], ['Branch', esc(unit.location || 'Unknown')]];
    if (editable(st)) {
      return '<div class="wo-edit">' + pickField('status', 'Status', st) + pickField('priority', 'Priority', w.priority) + pickField('assignee', 'Assignee', w.assignee || 'Unassigned') + pickField('due', 'Due', w.due || 'Not set') +
        '<p class="wo-ed-note">' + icon('check') + 'Changes save as you make them and go into the activity log.</p></div>' +
        UI.kv(base.concat(mach, [['Opened', esc(w.opened)], ['Warranty', warranty()]]).filter(Boolean));
    }
    return (W.archived(w) ? UI.banner('<b>Archived.</b> Read only. Un-archive it to make changes.', 'neutral', 'box') : '') +
      UI.kv(base.concat([['Status', UI.chip(st)], ['Priority', W.priority(w.priority)]], mach, [['Assignee', esc(w.assignee || 'Unassigned')], ['Opened', esc(w.opened)], ['Due', esc(w.due || 'Not set')], ['Warranty', warranty()]]).filter(Boolean));
  }
  function machineOrders() { return ARA.allWorkOrders().filter(function (x) { return x.equip === w.equip && x.id !== w.id && (x.submittedOrders || []).length; }); }

  function render() {
    var st = W.status(w), live = st !== 'Done' && st !== 'Cancelled';
    if (live && ARA.state.currentWo !== w.id) { ARA.state.currentWo = w.id; ARA.save(); }
    var y = el.querySelector('.pane') ? el.querySelector('.pane').scrollTop : 0;
    el.innerHTML =
      '<section class="view screen">' +
        UI.nav({ back: 'Orders', title: '#' + w.id, right: '<button class="plate" type="button" aria-label="More actions" data-more>' + icon('menu-dots') + '</button>' + UI.woBtn(w.id) }) +
        '<div class="pane">' +
          ARA.recallNote(w.equip) +
          '<div class="wo-head"><div class="chips">' + UI.chip(st) + W.priority(w.priority) + '</div>' +
            '<h2 class="h-title">' + esc(w.issue) + '</h2><p class="h-sub">' + esc(w.machine) + ' · Asset ' + esc(w.equip) + '</p></div>' +
          (st === 'Cancelled' ? UI.banner('<b>Cancelled.</b> ' + esc(ARA.state.cancelled[w.id]), 'danger', 'cross-small') : '') +
          (w.desc ? '<p class="wo-desc">' + esc(w.desc) + '</p>' : '') +
          '<section class="ci-sec" id="wo-cart-sec">' + cart() + '</section>' +
          UI.overline('Orders submitted') + submitted() +
          UI.overline('Notes & activity') + timeline(st) +
          UI.overline('Details') + details(st) +
        '</div>' +
        '<div class="layer" id="wo-layer"></div>' +
      '</section>';
    if (y) el.querySelector('.pane').scrollTop = y;
  }

  // ---------- sheets
  function openSheet(html, label, cls) {
    sheet = IOS.sheet(layer(), html, { label: label, onClose: function () { sheet = null; } });
    if (cls) cls.split(' ').forEach(function (k) { sheet.el.classList.add(k); });
    sheet.el.querySelectorAll('.scrollable').forEach(function (x) { x.addEventListener('pointerdown', function (e) { e.stopPropagation(); }); });
    return sheet;
  }
  function hd(title, sub) { return '<div class="sheet-hd util wo-sh-hd"><div><h2 id="wo-sh-t">' + esc(title) + '</h2>' + (sub ? '<p>' + sub + '</p>' : '') + '</div><button class="close" type="button" aria-label="Close" data-sh-x>' + icon('cross-small') + '</button></div>'; }
  function swapTo(c, ref) {
    var list = items();
    c.replacedBy = ref.partNum;
    list.splice(list.indexOf(c) + 1, 0, { id: ref.partNum, partNum: ref.partNum, description: ref.description, vendor: ref.vendor, price: ref.price, qty: c.qty || 1, uom: ref.uom || c.uom, inStock: true, oemOnly: false, localInventory: [], crossRefs: [], replacesId: c.id });
    ARA.save();
  }
  function crossRefs(id) {
    var c = items().find(function (x) { return x.id === id; }), refs = c && c.crossRefs || [];
    if (!refs.length) return;
    var mand = refs.some(function (r) { return r.mandatory; });
    var sh = openSheet(hd('Cross-references: ' + c.partNum) +
      '<p class="wo-sh-sub">' + (mand ? 'This item has a mandatory cross-reference. You must swap to an approved alternative before placing the order.' : 'These are optional alternatives. No action required. Swap if preferred.') + '</p>' +
      '<ul class="xr-list scrollable">' + refs.map(function (r, i) {
        return '<li class="xr-row"><div class="xr-info"><div class="xr-top">' + UI.chip(r.mandatory ? 'Required' : 'Optional', r.mandatory ? 'danger' : 'neutral') + '<b>' + esc(r.partNum) + '</b></div>' +
          '<span class="xr-desc">' + esc(r.description) + '</span><span class="xr-meta">' + esc(r.vendor) + ' · ' + esc(r.uom || 'EA') + ' · ' + money(r.price) + '</span></div>' +
          '<button type="button" class="btn primary slim xr-swap" data-xr-swap="' + i + '">' + icon('swap') + 'Swap</button></li>';
      }).join('') + '</ul>', 'wo-sh-t', 'wo-sheet');
    sh.el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-xr-swap]');
      if (!b) return;
      var r = refs[+b.dataset.xrSwap];
      swapTo(c, r); refreshCart(); sh.close();
      ARA.toast('Swapped to ' + r.partNum, 'check');
    });
  }
  function branchStock(id) {
    var c = items().find(function (x) { return x.id === id; }), inv = c && c.localInventory || [];
    if (!inv.length) return;
    var need = c.qty || 1, take = {};
    inv.forEach(function (l) { take[l.locationId] = (c.selectedSources || []).reduce(function (t, s) { return s.locationId === l.locationId ? s.qty : t; }, 0); });
    function total() { return Object.keys(take).reduce(function (t, k) { return t + take[k]; }, 0); }
    function rows() {
      return inv.map(function (l) {
        var dn = take[l.locationId] <= 0, up = take[l.locationId] >= l.qty || total() >= need;
        return '<li class="bs-row"><span class="bs-name"><b>' + esc(l.locationName) + '</b><small>' + l.qty + ' on shelf · ' + esc(l.distance) + '</small></span>' +
          '<div class="stepper sm" role="group" aria-label="Units from ' + esc(l.locationName) + '"><button type="button" data-bs="' + esc(l.locationId) + '" data-d="-1" aria-label="Fewer"' + (dn ? ' disabled' : '') + '>' + icon('minus-small') + '</button>' +
          '<output aria-live="polite">' + take[l.locationId] + '</output><button type="button" data-bs="' + esc(l.locationId) + '" data-d="1" aria-label="More"' + (up ? ' disabled' : '') + '>' + icon('plus-small') + '</button></div></li>';
      }).join('');
    }
    function summary() {
      var t = total(), buy = need - t;
      return '<b>' + t + ' of ' + need + ' from branch shelves</b>, ' + (buy > 0 ? buy + ' to order from ' + esc(c.vendor || 'supplier') + (!c.inStock ? ' (backordered)' : '') : 'nothing to buy') + (t > 0 ? '. Saves ' + money(t * c.price) + '.' : '.');
    }
    var sh = openSheet(hd('Branch stock: ' + c.description, esc(c.partNum) + ' · ' + need + ' needed. Units from another branch arrive via branch transfer.') +
      '<ul class="bs-list">' + rows() + '</ul><p class="bs-sum" aria-live="polite">' + summary() + '</p>' +
      '<div class="wo-sh-btns"><button type="button" class="btn-o" data-bs-clear>Clear</button><button type="button" class="btn primary" data-bs-save>Save sources</button></div>', 'wo-sh-t', 'wo-sheet');
    sh.el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-bs]');
      if (b && !b.disabled) { take[b.dataset.bs] = Math.max(0, take[b.dataset.bs] + +b.dataset.d); sh.el.querySelector('.bs-list').innerHTML = rows(); sh.el.querySelector('.bs-sum').innerHTML = summary(); return; }
      if (e.target.closest('[data-bs-clear]')) { Object.keys(take).forEach(function (k) { take[k] = 0; }); sh.el.querySelector('.bs-list').innerHTML = rows(); sh.el.querySelector('.bs-sum').innerHTML = summary(); return; }
      if (e.target.closest('[data-bs-save]')) {
        var sel = inv.filter(function (l) { return take[l.locationId] > 0; }).map(function (l) { return { locationId: l.locationId, locationName: l.locationName, qty: take[l.locationId] }; });
        c.selectedSources = sel.length ? sel : undefined;
        var t = total(); ARA.save(); refreshCart(); sh.close();
        ARA.toast(t > 0 ? t + ' from branch shelves' : 'Ordering all from supplier', 'map-marker');
      }
    });
  }
  // review before ordering (web's Cart review): each line that may benefit from action, with the system's recommendation
  function flagged() {
    var out = [];
    items().forEach(function (c) {
      var st = itemStatus(c);
      if (st === 'replaced' || st === 'orderable') return;
      var opt = (c.crossRefs || []).filter(function (r) { return !r.mandatory; }), inv = c.localInventory || [];
      var hasSrc = !!(c.selectedSources && c.selectedSources.length) || !!c.selectedSource;
      if (st === 'unorderable') out.push({ c: c, flag: 'unorderable', ic: 'cross-small', tone: 'err', msg: 'Not orderable: no supplier stock and no alternatives available.', rec: 'Remove this item from the order. It cannot be fulfilled at this time.', primary: 'Remove from cart' });
      else if (st === 'blocked') out.push({ c: c, flag: 'blocked', ic: 'lock', tone: 'warn', msg: 'Mandatory cross-reference unresolved: fleet policy requires a substitute.', rec: 'Open the cross-reference panel and select the required substitute part.', primary: 'Resolve cross-ref' });
      else if (!c.inStock && opt.length) out.push({ c: c, flag: 'backordered_alt', alt: opt[0], ic: 'clock', tone: 'warn', msg: 'Backordered: not in supplier stock. ' + opt.length + ' alternative' + (opt.length > 1 ? 's' : '') + ' available.', rec: 'Swap to ' + opt[0].partNum + ' (' + opt[0].vendor + ', ' + money(opt[0].price) + ') to avoid backorder delay.', primary: 'Swap to ' + opt[0].partNum, alt2: 'Accept backorder' });
      else if (inv.length && !hasSrc) {
        var best = inv.slice().sort(function (a, b) { return b.qty - a.qty; })[0], need = c.qty || 1;
        out.push({ c: c, flag: 'local_available', loc: best, ic: 'map-marker', tone: 'ok', msg: 'Local stock available at ' + inv.length + ' location' + (inv.length > 1 ? 's' : '') + ', no source selected.',
          rec: best.qty >= need ? 'Pull all ' + need + ' unit' + (need > 1 ? 's' : '') + ' from ' + best.locationName + ' (' + best.qty + ' available' + (best.distance ? ', ' + best.distance : '') + ').' : 'Split across available locations: ' + best.locationName + ' has the most (' + best.qty + ' units).',
          primary: 'Apply: ' + best.locationName, alt2: 'Order externally' });
      }
    });
    return out;
  }
  function review(flags, go) {
    var excluded = flags.filter(function (f) { return f.flag === 'unorderable' || f.flag === 'blocked'; }).length, done = {};
    var sh = openSheet(hd('Cart review: ' + flags.length + ' item' + (flags.length > 1 ? 's' : '') + ' to review') +
      '<div class="rv-body scrollable"><p class="rv-intro">' + icon('info') + '<span>System reviewed your cart and found <b>' + flags.length + ' item' + (flags.length > 1 ? 's' : '') + '</b> that may benefit from action before ordering.' +
        (excluded ? ' <b class="rv-excluded">' + excluded + ' will be excluded</b> from this order.' : '') + ' You can act on each item or proceed anyway.</span></p>' +
      '<ul class="rv-list">' + flags.map(function (f) {
        var id = esc(f.c.id);
        return '<li class="rv-card" data-rv="' + id + '"><div class="rv-top"><span class="rv-icon ' + f.tone + '">' + icon(f.ic) + '</span><div class="rv-info"><b>' + esc(f.c.partNum) + '</b><span class="muted">' + esc(f.c.description) + '</span><p class="rv-flag">' + esc(f.msg) + '</p></div></div>' +
          '<div class="rv-foot"><p class="rv-rec"><small>System recommendation</small>' + esc(f.rec) + '</p><div class="rv-btns"><button type="button" class="btn ' + (f.flag === 'unorderable' ? 'danger-soft' : 'primary') + ' slim" data-rv-apply="' + id + '">' + esc(f.primary) + '</button>' +
          '<button type="button" class="btn-o slim" data-rv-skip="' + id + '">' + esc(f.alt2 || 'Skip') + '</button></div></div></li>';
      }).join('') + '</ul><p class="rv-left" aria-live="polite"></p></div>' +
      '<div class="wo-sh-btns"><button type="button" class="btn-o" data-sh-x>Go back</button><button type="button" class="btn primary" data-rv-go>Continue with ready items</button></div>', 'wo-sh-t', 'wo-sheet tall');
    function mark(id) {
      done[id] = true;
      var card = sh.el.querySelector('[data-rv="' + id + '"]');
      if (card) { card.classList.add('done'); card.querySelector('.rv-foot').innerHTML = '<span class="rv-addressed">' + icon('check') + 'Addressed: applied when you proceed</span>'; }
      var left = flags.filter(function (f) { return !done[f.c.id]; }).length;
      sh.el.querySelector('.rv-left').textContent = left ? left + ' item' + (left > 1 ? 's' : '') + ' remaining.' : 'All items reviewed. Ready to proceed.';
    }
    sh.el.addEventListener('click', function (e) {
      if (e.target.closest('[data-rv-go]')) { sh.close().then(go); return; }
      var s = e.target.closest('[data-rv-skip]');
      if (s) { mark(s.dataset.rvSkip); return; }
      var a = e.target.closest('[data-rv-apply]');
      if (!a) return;
      var f = flags.find(function (x) { return x.c.id === a.dataset.rvApply; }), list = items(), c = f && list.find(function (x) { return x.id === f.c.id; });
      if (!c) return;
      if (f.flag === 'unorderable') { list.splice(list.indexOf(c), 1); ARA.save(); refreshCart(); mark(c.id); }
      else if (f.flag === 'blocked') { sh.close().then(function () { crossRefs(c.id); }); }
      else if (f.flag === 'backordered_alt') { swapTo(c, f.alt); refreshCart(); mark(c.id); ARA.toast('Swapped to ' + f.alt.partNum, 'check'); }
      else if (f.flag === 'local_available') { c.selectedSources = [{ locationId: f.loc.locationId, locationName: f.loc.locationName, qty: Math.min(c.qty || 1, f.loc.qty) }]; ARA.save(); refreshCart(); mark(c.id); }
    });
  }
  function showMachineOrders() {
    var rows = [];
    machineOrders().forEach(function (x) { (x.submittedOrders || []).forEach(function (o) { rows.push([o, x]); }); });
    openSheet(hd('Orders on ' + w.machine, 'Asset ' + esc(w.equip)) +
      '<div class="list scrollable mo-list">' + rows.map(function (r) {
        return '<div class="row mo-row"><span class="main"><b>' + esc(r[0].poNum) + '</b><small>' + esc(r[0].date) + ' · WO #' + r[1].id + ' · ' + esc(r[1].issue.slice(0, 40)) + '</small></span><span class="end">' + UI.chip(ST_LABEL[r[0].status] || r[0].status, ST_TONE[r[0].status] || 'neutral') + '<b>' + money(r[0].total || 0) + '</b></span></div>';
      }).join('') + '</div>', 'wo-sh-t', 'wo-sheet');
  }
  function cancel() {
    IOS.actionSheet({
      title: 'Cancel work order #' + w.id + '?',
      message: (w.assignee || 'The assignee') + ' sees the cancellation on the work order. Parts already ordered stay ordered. Choose a reason.',
      actions: REASONS.map(function (r) {
        return { label: r, style: 'destructive', handler: function () { ARA.state.cancelled[w.id] = r; ARA.save(); render(); ARA.toast('Work order #' + w.id + ' cancelled', 'check'); } };
      }).concat([{ label: 'Keep work order', style: 'cancel' }]),
    });
  }
  function archive(on) {
    if (on) ARA.state.archived[w.id] = true; else delete ARA.state.archived[w.id];
    edits().log.push(['Today', (on ? 'Archived' : 'Un-archived') + ' by ' + D.user.name]);
    ARA.save(); render();
    ARA.toast('Work order #' + w.id + (on ? ' archived' : ' back in the list'), 'box');
  }
  function more() {
    var st = W.status(w), acts = [], n = machineOrders().reduce(function (t, x) { return t + x.submittedOrders.length; }, 0);
    if (W.archived(w)) acts.push({ label: 'Un-archive', handler: function () { archive(false); } });
    else if (st === 'Done' || st === 'Cancelled') acts.push({ label: 'Archive', handler: function () { archive(true); } });
    else {
      if (n) acts.push({ label: 'Orders on this machine (' + n + ')', handler: function () { setTimeout(showMachineOrders, ARA.reducedMotion ? 0 : 80); } });
      acts.push({ label: 'Cancel work order', style: 'destructive', handler: function () { setTimeout(cancel, ARA.reducedMotion ? 0 : 80); } });
    }
    IOS.actionSheet({ title: 'Work order #' + w.id, actions: acts.concat([{ label: 'Close', style: 'cancel' }]) });
  }
  function tools() {
    IOS.actionSheet({ title: 'Cart actions', actions: [
      { label: 'Save as shopping list', handler: function () {
        var ls = items().filter(function (c) { return !c.replacedBy && ARA.part(c.partNum); }).map(function (c) { return { pn: c.partNum, qty: c.qty || 1 }; });
        var id = 'sl-wo-' + w.id + '-' + Date.now().toString(36);
        ARA.lists().unshift({ id: id, name: 'Work order #' + w.id + ' cart', description: 'Saved from work order #' + w.id + ' by ' + D.user.name + '.', tag: (D.listTags || ['Repair'])[0], machine: W.machineKey(w) || null, items: ls, updatedBy: D.user.name, updatedAt: 'Today' });
        ARA.saveLists(); ARA.toast('Saved as a shopping list', 'list');
      } },
      { label: 'Export as CSV', handler: function () {
        var csv = ['Part #,Description,UOM,Vendor,Unit price,Qty,Total'].concat(items().filter(function (c) { return !c.replacedBy; }).map(function (c) {
          return [c.partNum, '"' + (c.description || '').replace(/"/g, '""') + '"', c.uom || 'EA', c.vendor || '', c.price || 0, c.qty || 1, (c.price || 0) * (c.qty || 1)].join(',');
        })).join('\n');
        ARA.tx.download('wo-' + w.id + '-cart.csv', csv, 'text/csv;charset=utf-8');
        ARA.toast('CSV downloaded', 'download');
      } },
      { label: 'Close', style: 'cancel' },
    ] });
  }
  function editField(f) {
    if (f === 'due') {
      UI.datePicker(layer(), { value: ARA.tx.iso(w.due || '') || '', title: 'Due', onPick: function (iso) { var d = ARA.tx.parse(iso), l = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); change('due', 'Due', l, l); } });
      return;
    }
    var st = W.status(w), STATUS = ['Open', 'In progress', 'Done'];
    if (STATUS.indexOf(st) < 0) STATUS.unshift(st);
    var opts = f === 'status' ? STATUS : f === 'priority' ? ['Normal', 'Medium', 'High'] : D.techs, label = f.charAt(0).toUpperCase() + f.slice(1);
    var cur = f === 'status' ? st : w[f];
    IOS.actionSheet({ title: label, actions: opts.map(function (o) { return { label: o + (o === cur ? ' ✓' : ''), handler: function () { change(f, label, o, o); } }; }).concat([{ label: 'Cancel', style: 'cancel' }]) });
  }
  function addNote() {
    var inp = el.querySelector('#wo-note-in'), text = inp ? inp.value.trim() : '';
    if (!text) { if (inp) inp.focus(); return; }
    var e = edits();
    if (!e.notes || !e.notes.length) e.notes = (w.notes || []).slice();
    e.notes.push({ text: text, author: D.user.name, time: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) });
    ARA.save(); render(); ARA.toast('Note added', 'check');
  }

  render();
  ARA.chrome({ status: 'dark', indicator: 'dark' });
  el.addEventListener('click', function (e) {
    if (e.target.closest('[data-back]')) { ARA.back('work-orders'); return; }
    if (sheet && e.target.closest('[data-sh-x]')) { sheet.close(); return; }
    var t = e.target.closest('button');
    if (!t || t.disabled || t.closest('[inert]') || (layer() && layer().contains(t))) { if (!t) ARA.kitClick(e); return; }
    if (t.hasAttribute('data-more')) { more(); return; }
    if (t.dataset.grp) { groupBy = t.dataset.grp; refreshCart(); return; }
    var list = items(), c;
    if (t.dataset.cartInc) { c = list.find(function (x) { return x.id === t.dataset.cartInc; }); if (c) { c.qty = (c.qty || 1) + 1; ARA.save(); refreshCart(); } return; }
    if (t.dataset.cartDec) { c = list.find(function (x) { return x.id === t.dataset.cartDec; }); if (c && (c.qty || 1) > 1) { c.qty -= 1; ARA.save(); refreshCart(); } return; }
    if (t.dataset.cartRm) { var i = list.findIndex(function (x) { return x.id === t.dataset.cartRm; }); if (i >= 0) { var gone = list.splice(i, 1)[0]; ARA.save(); refreshCart(); ARA.toast('Removed ' + gone.partNum, 'trash'); } return; }
    if (t.dataset.ciOpenxref) { crossRefs(t.dataset.ciOpenxref); return; }
    if (t.dataset.ciStock) { branchStock(t.dataset.ciStock); return; }
    if (t.dataset.ciClrsrc) { c = list.find(function (x) { return x.id === t.dataset.ciClrsrc; }); if (c) { c.selectedSources = undefined; c.selectedSource = undefined; ARA.save(); refreshCart(); } return; }
    if (t.dataset.ciUndoswap) {
      c = list.find(function (x) { return x.id === t.dataset.ciUndoswap; });
      if (c && c.replacedBy) { var ri = list.findIndex(function (x) { return x.id === c.replacedBy; }); if (ri >= 0) list.splice(ri, 1); c.replacedBy = undefined; ARA.save(); refreshCart(); ARA.toast('Swap undone', 'undo'); }
      return;
    }
    if (t.hasAttribute('data-ci-tools')) { tools(); return; }
    if (t.hasAttribute('data-cart-submit')) {
      if (!list.some(function (x) { return ['blocked', 'unorderable', 'replaced'].indexOf(itemStatus(x)) < 0; })) { ARA.toast('No orderable items in cart', 'exclamation'); return; }
      var go = function () { ARA.go('wo-order', { id: w.id }); }, fl = flagged();
      if (fl.length) review(fl, go); else go();
      return;
    }
    if (t.dataset.ordToggle) {
      var k = t.dataset.ordToggle; ordOpen[k] = !t.classList.contains('open');
      t.classList.toggle('open', ordOpen[k]); t.setAttribute('aria-expanded', String(ordOpen[k]));
      t.nextElementSibling.hidden = !ordOpen[k];
      return;
    }
    if (t.hasAttribute('data-add-note')) { addNote(); return; }
    if (t.dataset.edit) { editField(t.dataset.edit); return; }
    ARA.kitClick(e);
  });
  el.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'wo-note-in') { e.preventDefault(); addNote(); } });
  if (p.dialog === 'cancel' && !/Done|Cancelled/.test(W.status(w))) cancel();
};
