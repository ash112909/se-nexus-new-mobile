/* Shopping list, quantity review (DES-50, USE-CASES 1 states 2 and 3). The list as authored, in its order,
   each member with the quantity the fleet recommends, editable for this order only. Members that went bad
   since the list was written are caught here, before the cart inherits them:
   - replaced (superseded): "Replaced by JLG-4120-329"; Use Replacement swaps it in for this order
   - priced by unit (serialPricing, no serial in context): "Needs a unit for pricing"; Choose Unit sets it
   - backordered: ship time, Keep or Skip
   Every member has an include check (iOS selection circle). "Add N items to cart" adds every included
   member in 1 action; skipped members are left out. Edit opens list-edit as a modal.
   1017 (V2 proactive maintenance): Prepare for a unit. The list is the template; the unit chosen for this order
   adjusts it from its service history (ARA.ops.kit): a part the history points at and the list lacks is added,
   with the reason, included like any member. The unit also prices serial-priced parts and goes on every line.
   State: #/list?id=sl-insp-1930   #/list?id=sl-insp-1930&unit=FL-118 (prepared for FL-118) */
ARA.views.list = function (el, p) {
  var UI = ARA.ui, esc = ARA.esc, icon = ARA.icon, money = ARA.money, LX = ARA.lx;
  var l = ARA.list(p.id);
  if (!l) {
    el.innerHTML = '<section class="view screen lr">' + UI.nav({ back: 'Lists', title: 'Shopping List' }) +
      '<div class="pane">' + UI.empty({ icon: 'list', tone: 'neutral', title: 'This list was deleted', text: 'Lines already in a cart stay there.', action: { label: 'All Lists', attrs: ' data-go="lists"' } }) + '</div></section>';
    ARA.chrome({ status: 'dark', indicator: 'dark' });
    el.addEventListener('click', function (e) { ARA.kitClick(e); });
    return;
  }
  // review lines: a draft for this order; the list itself does not change
  var lines = l.items.map(function (i) {
    var part = ARA.part(i.pn), bad = LX.issue(part);
    return { pn: i.pn, use: i.pn, qty: i.qty, on: bad !== 'superseded' && bad !== 'serial' && bad !== 'backordered' };
  });
  var added = 0, sheet = null;
  // V2: the unit this order is prepared for (the search context's unit when it fits the list's model)
  if (p.unit && ARA.asset(p.unit)) ARA.setContext({ equip: p.unit, wo: null });
  function kitUnit() { var c = ARA.ctx(), a = c.equip && ARA.asset(c.equip); return a && (!l.machine || a.model === l.machine) ? a : null; }
  function adjust() {
    lines = lines.filter(function (x) { return !x.extra; });
    var u = kitUnit(), k = u ? ARA.ops.kit(l, u.equip) : null;
    if (k) k.adds.forEach(function (a) { lines.push({ pn: a.pn, use: a.pn, qty: a.qty, on: true, extra: true, because: ARA.ops.because(a.events) }); });
    return k;
  }
  var kit = adjust();

  function lineIssue(x) { return x.use !== x.pn ? 'swapped' : LX.issue(ARA.part(x.pn)); }
  function included() { return lines.filter(function (x) { var k = lineIssue(x); return x.on && k !== 'superseded' && k !== 'serial'; }); }
  function count() { return included().reduce(function (n, x) { return n + x.qty; }, 0); }
  function total() { return included().reduce(function (t, x) { return t + ARA.part(x.use).price * x.qty; }, 0); }

  function issueBox(x, i) {
    var k = lineIssue(x), part = ARA.part(x.pn);
    if (x.extra) return '<div class="lr-issue info">' + icon('time-past') + '<div><b>Added for ' + esc(kit.unit.equip) + '</b><p>Its history: ' + esc(x.because) + '.</p></div></div>';
    if (k === 'superseded') {
      var rep = ARA.part(part.supersededBy);
      return '<div class="lr-issue warning">' + icon('swap') + '<div><b>Replaced by ' + esc(part.supersededBy) + '</b><p>' + esc(rep.name) + ', ' + money(rep.price) + '. The old number cannot be ordered.</p>' +
        '<button class="btn-o slim" type="button" data-use="' + i + '">Use Replacement</button></div></div>';
    }
    if (k === 'swapped') {
      return '<div class="lr-issue success">' + icon('check') + '<div><b>Using ' + esc(x.use) + ' for this order</b><p>Replaces ' + esc(x.pn) + '. The list keeps the old number until you edit it.</p>' +
        '<button class="btn-o slim" type="button" data-unuse="' + i + '">Undo</button></div></div>';
    }
    if (k === 'serial') {
      return '<div class="lr-issue warning">' + icon('lock') + '<div><b>Needs a unit for pricing</b><p>' + esc(ARA.supplierOf(x.pn).name) + ' prices this part by serial number. Choose the unit it is for.</p>' +
        '<button class="btn-o slim" type="button" data-unit="' + i + '">Choose Unit</button></div></div>';
    }
    if (k === 'backordered') {
      return '<div class="lr-issue warning">' + icon('time-past') + '<div><b>Backordered · ' + esc(part.eta) + '</b><p>Keep it on this order or skip it for now.</p>' +
        '<div class="lr-choice" role="radiogroup" aria-label="Backordered part">' +
          '<button type="button" role="radio" aria-checked="' + x.on + '" data-keep="' + i + '">Keep</button>' +
          '<button type="button" role="radio" aria-checked="' + !x.on + '" data-skip="' + i + '">Skip</button></div></div></div>';
    }
    return '';
  }
  function line(x, i) {
    var part = ARA.part(x.use), k = lineIssue(x), blocked = k === 'superseded' || k === 'serial';
    var on = x.on && !blocked;
    var step = UI.stepper(x.qty, 'Quantity of ' + part.name).replace('class="stepper"', 'class="stepper small"');
    var price = ARA.priceVisible(part) ? '<b>' + money(part.price) + '</b><small class="lr-each">each</small>' : '<b class="lr-np">No price</b>';
    return '<div class="lr-line' + (on ? '' : ' skipped') + '" data-line="' + i + '">' +
      '<div class="lr-top">' +
        '<button class="lr-check" type="button" role="checkbox" aria-checked="' + on + '"' + (blocked ? ' disabled' : '') + ' data-toggle="' + i + '" aria-label="Include ' + esc(part.name) + '">' + '<span class="ck">' + icon('check') + '</span></button>' +
        '<button class="lr-main" type="button" data-go="part" data-pn="' + esc(part.pn) + '">' + UI.thumb() +
          '<span class="main"><b>' + esc(part.name) + '</b><small>' + esc(part.pn) + ' · ' + esc(part.uom) + '</small>' + UI.stock(part) + '</span>' +
          '<span class="end">' + price + '</span></button>' +
      '</div>' +
      issueBox(x, i) +
      '<div class="lr-foot">' + step + '<b class="lr-sum">' + (on ? money(part.price * x.qty) : blocked ? 'Not added' : 'Skipped') + '</b></div>' +
    '</div>';
  }
  function head() {
    var mach = LX.machineName(l.machine), n = LX.issues(l), c = ARA.ctx();
    return '<h2 class="h-title lr-title">' + esc(l.name) + '</h2>' +
      (l.description ? '<p class="h-sub">' + esc(l.description) + '</p>' : '') +
      '<div class="lr-meta">' + UI.chip(l.tag, 'neutral') + (mach ? '<span>' + icon('truck-side') + esc(mach) + '</span>' : '') + '</div>' +
      '<p class="lr-by">Updated by ' + esc(l.updatedBy) + ', ' + esc(l.updatedAt) + '</p>' +
      (n ? UI.banner('<b>' + n + ' part' + (n === 1 ? ' has' : 's have') + ' changed since this list was written.</b> Check ' + (n === 1 ? 'it' : 'them') + ' before ' + (n === 1 ? 'it goes' : 'they go') + ' to the cart.', 'warning', 'exclamation') : '') +
      (c.serial && !kitUnit() ? '<p class="lr-unit">' + icon('marker') + '<span>Priced for unit <b>' + esc(c.equip || c.serial) + '</b>, serial ' + esc(c.serial) + '</span></p>' : '') + prep();
  }
  // V2: the unit this order is for, and what its history changed
  function prep() {
    if (!l.machine) return '';
    if (!kit) return '<div class="list lr-prep">' + UI.row({ title: 'Prepare for a unit', sub: 'Its service history adjusts this list', lead: '<span class="lead-ico">' + icon('marker') + '</span>', data: { prep: '1' } }) + '</div>';
    var h = kit.history.slice(0, 3);
    return '<div class="lr-for"><div class="lr-for-hd">' + icon('marker') + '<p><b>Prepared for ' + esc(kit.unit.equip) + '</b><small>' + esc(kit.unit.serial + ' · ' + kit.unit.location) + '</small></p>' +
        '<button class="btn-o slim" type="button" data-prep="1">Change</button></div>' +
      (h.length ? '<ul class="lr-hist">' + h.map(function (e) { return '<li><time>' + esc(e.date.replace(/, \d{4}$/, '')) + '</time><span>' + esc(e.event) + '</span></li>'; }).join('') + '</ul>' : '<p class="lr-hist-none">No service events recorded for this unit.</p>') +
      '<p class="lr-for-sum">' + (kit.adds.length ? kit.adds.length + ' part' + (kit.adds.length === 1 ? '' : 's') + ' added from its history, below.' : 'Its history adds nothing to this list.') + '</p></div>';
  }
  function choosePrep() {
    var hist = function (u) { return ARA.ops.history(u.equip).length; };
    var units = ARA.assetsHere().filter(function (a) { return a.model === l.machine; }).sort(function (a, b) { return hist(b) - hist(a) || (a.equip < b.equip ? -1 : 1); }).slice(0, 8);
    sheet = IOS.sheet(el.querySelector('#layer'),
      '<div class="sheet-hd"><h2 id="lp-t">Prepare for a unit</h2><p>' + esc(LX.machineName(l.machine)) + ' units, the ones with service history first.</p>' +
        '<button class="close" type="button" aria-label="Close" data-x>' + icon('cross-small') + '</button></div>' +
      '<div class="unit-pick scrollable" role="listbox" aria-label="Units">' + units.map(function (u) {
        var n = hist(u);
        return '<button class="up-row" type="button" role="option" aria-selected="' + (kit && kit.unit.equip === u.equip) + '" data-prep-unit="' + esc(u.equip) + '"><span class="main"><b>' + esc(u.equip) + '</b><small>' + esc(u.location) + ' · ' + (n ? n + ' service event' + (n === 1 ? '' : 's') : 'no service events') + '</small></span>' + UI.chip(u.status) + '</button>';
      }).join('') + '</div>',
      { label: 'lp-t', onClose: function () { sheet = null; } });
  }
  function prepareFor(equip) {
    ARA.setContext({ equip: equip, wo: null });
    kit = adjust(); added = 0;
    lines.forEach(function (x) { if (LX.issue(ARA.part(x.pn)) === 'serial') x.on = true; });
    var done = function () { render(); ARA.toast(kit.adds.length ? 'Adjusted for ' + equip + ': ' + kit.adds.length + ' part' + (kit.adds.length === 1 ? '' : 's') + ' added' : 'Prepared for ' + equip, 'check'); };
    if (sheet) sheet.close().then(done); else done();
  }
  function body() {
    if (!l.items.length) {
      return head() + UI.empty({ icon: 'list', tone: 'neutral', title: 'No parts on this list', text: 'Add parts from the same search you use to order.', action: { label: 'Edit List', attrs: ' data-edit' } });
    }
    var inc = included().length;
    return head() +
      UI.overline('Quantity review', '<span class="lr-count">' + inc + ' of ' + lines.length + ' included</span>') +
      '<div class="list lr-list">' + lines.map(line).join('') + '</div>' +
      '<p class="lr-note">Quantities here are for this order only. Edit the list to change what your fleet recommends.</p>';
  }
  function bar() {
    if (!l.items.length) return '';
    var n = count();
    if (added && n) {
      return '<div class="or-bar-sum"><small>Added to cart</small><b>' + added + ' item' + (added === 1 ? '' : 's') + '</b></div>' +
        '<button class="btn primary lr-cta" type="button" data-go="cart">View Cart</button>';
    }
    return '<div class="or-bar-sum"><small>' + (n ? 'Estimated total' : 'Nothing included') + '</small><b>' + money(total()) + '</b></div>' +
      '<button class="btn primary lr-cta" type="button" data-addall' + (n ? '' : ' disabled') + '>Add ' + n + ' item' + (n === 1 ? '' : 's') + ' to cart</button>';
  }

  el.innerHTML = '<section class="view screen lr">' +
    UI.nav({ back: 'Lists', title: 'Shopping List', right: '<button class="nav-txt" type="button" data-edit>Edit</button>' + UI.cartBtn() }) +
    '<div class="pane with-bar" id="lr-pane"></div>' + UI.bottomBar('<span id="lr-bar" class="lr-bar"></span>') + '</section>' +
    '<div class="layer" id="layer"></div>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });
  var pane = el.querySelector('#lr-pane'), barEl = el.querySelector('#lr-bar');
  if (!l.items.length) { el.querySelector('.bottom-bar').remove(); pane.classList.remove('with-bar'); }

  function render() {
    var top = pane.scrollTop;
    pane.innerHTML = body();
    barEl.innerHTML = bar();
    pane.scrollTop = top;
  }
  function chooseUnit(i) {
    var part = ARA.part(lines[i].pn), m = ARA.machine(part.machine);
    // units of this model at the chosen location, the ones with an open work order first, 5 at most
    var open = {};
    ARA.workOrders().forEach(function (w) { if (w.status !== 'Done' && !ARA.state.cancelled[w.id]) open[w.equip] = w.id; });
    var units = ARA.assetsHere().filter(function (a) { return a.model === part.machine; })
      .sort(function (a, b) { return (open[b.equip] ? 1 : 0) - (open[a.equip] ? 1 : 0); }).slice(0, 5);
    IOS.actionSheet({
      title: 'Price for which unit?',
      message: m.name + ' units, open work orders first',
      actions: units.map(function (u) {
        return { label: u.equip + (open[u.equip] ? ' · WO #' + open[u.equip] : ' · ' + u.location.replace(' Branch', '')), handler: function () {
          var was = lines.map(function (x) { return lineIssue(x) === 'serial'; });
          ARA.setContext({ equip: u.equip }); kit = adjust();
          lines.forEach(function (x, k) { if (was[k]) x.on = true; });
          render();
          ARA.toast('Priced for ' + u.equip, 'check');
        } };
      }).concat([{ label: 'Cancel', style: 'cancel' }]),
    });
  }
  function addAll() {
    var inc = included(), n = count();
    if (!n) return;
    inc.forEach(function (x) { ARA.addToCart(x.use, x.qty, null, { unit: ARA.catalog.unit() && ARA.catalog.unit().equip, backorderAccepted: lineIssue(x) === 'backordered' }); });
    added = n;
    ARA.toast('Added ' + n + ' item' + (n === 1 ? '' : 's') + ' to the cart', 'shopping-cart');
    var b = el.querySelector('.nav-cart [data-cart-badge]');
    if (b) ARA.animate(b, [{ transform: 'scale(1.5)' }, { transform: 'scale(1)' }], { duration: 480, easing: ARA.SPRING, fill: 'none' });
    render();
  }

  el.addEventListener('click', function (e) {
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('button');
    if (!t || t.disabled || t.closest('[inert]')) return;
    var d = t.dataset, row = t.closest('[data-line]'), i = row ? +row.dataset.line : -1;
    if (t.hasAttribute('data-edit')) { ARA.go('list-edit', { id: l.id }, 'modal'); return; }
    if (t.hasAttribute('data-addall')) { addAll(); return; }
    if (d.step) { lines[i].qty = Math.max(1, lines[i].qty + (+d.step)); added = 0; render(); return; }
    if (d.toggle != null) { lines[+d.toggle].on = !lines[+d.toggle].on; added = 0; render(); return; }
    if (d.use != null) { var x = lines[+d.use]; x.use = ARA.part(x.pn).supersededBy; x.on = true; added = 0; render(); ARA.toast('Using ' + x.use + ' for this order', 'swap'); return; }
    if (d.unuse != null) { var y = lines[+d.unuse]; y.use = y.pn; y.on = false; added = 0; render(); return; }
    if (d.keep != null) { lines[+d.keep].on = true; added = 0; render(); return; }
    if (d.skip != null) { lines[+d.skip].on = false; added = 0; render(); return; }
    if (d.unit != null) { chooseUnit(+d.unit); return; }
    if (d.prep) { choosePrep(); return; }
    if (d.prepUnit) { prepareFor(d.prepUnit); return; }
    if (t.hasAttribute('data-x') && sheet) { sheet.close(); return; }
  });
  render();
};
