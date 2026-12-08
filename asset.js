/* Asset detail (DES-28). A unit's record: hatched image stand-in, status, serial, model, year, hours,
   location, last service, warranty; its open work orders; the 2 actions, Find parts for this unit (puts
   the unit in the parts search context, then opens its model's catalog) and Manuals (the model's
   documents); recent purchase orders raised against the unit's work orders.
   State: #/asset?id=FL-094 (equipment number or serial) */
ARA.views.asset = function (el, p) {
  var D = ARA.data, UI = ARA.ui, esc = ARA.esc, icon = ARA.icon;
  var a = ARA.asset(p.id || '');
  ARA.chrome({ status: 'dark', indicator: 'dark' });
  if (!a) {
    el.innerHTML = '<section class="view screen">' + UI.nav({ back: 'Fleet', title: 'Unit' }) + '<div class="pane">' +
      UI.empty({ icon: 'exclamation', tone: 'warning', title: 'Unit not found', text: 'No unit in your fleet has this equipment number or serial.', action: { label: 'All units', attrs: ' data-go="fleet"' } }) + '</div></section>';
    el.addEventListener('click', function (e) { if (e.target.closest('[data-back]')) { ARA.back('fleet'); return; } ARA.kitClick(e); });
    return;
  }
  var W = ARA.work;
  var status = function (w) { return W && W.status ? W.status(w) : w.status; };
  var wos = ARA.allWorkOrders().filter(function (w) { return w.equip === a.equip; });
  var open = wos.filter(function (w) { var s = status(w); return s !== 'Done' && s !== 'Cancelled'; });
  var woIds = wos.map(function (w) { return w.id; });
  var orders = ARA.orders().filter(function (o) { return o.wo && woIds.indexOf(o.wo) >= 0; });
  var docs = D.manuals.filter(function (d) { return d.machine === a.model; });
  var model = a.machine.replace(a.make + ' ', '');
  var today = ARA.tx.today(), wEnd = ARA.tx.parse(a.warranty);
  var warranty = !wEnd ? esc(a.warranty || 'Not recorded') : wEnd >= today ? 'Until ' + esc(a.warranty) : 'Ended ' + esc(a.warranty);

  el.innerHTML = '<section class="view screen fl-asset">' +
    UI.nav({ back: 'Fleet', title: a.equip }) +
    '<div class="pane">' +
      '<div class="fa-head">' + UI.thumb(a.machine + ', unit ' + a.equip) + '<div class="fa-id"><h2 class="h-title">' + esc(a.equip) + '</h2><p class="h-sub">' + esc(a.machine) + ' · ' + a.year + '</p></div>' + UI.chip(a.status) + '</div>' +
      ARA.recallNote(a.equip) +
      '<button class="btn primary fa-find" type="button" data-find>' + icon('search') + 'Find parts for this unit</button>' +
      '<div class="list fa-links">' +
        UI.row({ title: 'Manuals', sub: docs.length + ' document' + (docs.length === 1 ? '' : 's') + ' for the ' + model, lead: '<span class="sym">' + icon('book-alt') + '</span>', data: { go: 'manuals', m: a.model } }) +
      '</div>' +
      UI.overline('Unit') +
      UI.kv([
        ['Status', UI.chip(a.status)],
        ['Serial', '<span class="fa-mono">' + esc(a.serial) + '</span>'],
        ['Model', esc(a.make + ' ' + model)],
        ['Year', String(a.year)],
        ['Hours', a.hours.toLocaleString('en-US') + ' h'],
        ['Location', esc(a.location)],
        ['Last service', esc(a.lastService)],
        ['Warranty', warranty],
      ]) +
      UI.overline('Open work orders', open.length ? '<span class="fa-n">' + open.length + '</span>' : '') +
      (open.length ? '<div class="list">' + open.map(function (w) {
        return '<button class="row fa-wo" type="button" data-go="work-order" data-id="' + w.id + '"><span class="main"><b>#' + w.id + ' ' + esc(w.issue) + '</b><small>' + esc(w.priority) + ' priority · ' + esc(w.assignee) + ' · due ' + esc(w.due) + '</small></span>' +
          '<span class="end">' + UI.chip(status(w)) + '</span>' + icon('angle-small-right', 'chev') + '</button>';
      }).join('') + '</div>' : '<div class="list"><p class="fa-none">' + icon('check') + 'No open work orders for this unit.</p></div>') +
      UI.overline('Recent orders') +
      (orders.length ? '<div class="list">' + orders.map(function (o) {
        return '<button class="row fa-po" type="button" data-go="order" data-po="' + o.po + '"><span class="main"><b>' + o.po + ' · ' + esc(o.supplier) + '</b><small>Placed ' + esc(o.placed) + ' · work order #' + esc(o.wo) + ' · ' + o.items.length + ' line' + (o.items.length === 1 ? '' : 's') + '</small></span>' +
          '<span class="end">' + UI.chip(o.status) + '</span>' + icon('angle-small-right', 'chev') + '</button>';
      }).join('') + '</div>' : '<div class="list"><p class="fa-none">' + icon('receipt') + 'No orders for this unit\'s work orders yet.</p></div>') +
    '</div></section>';
  // opened by a deep link, Back returns to the fleet list

  el.addEventListener('click', function (e) {
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('button');
    if (!t || t.closest('[inert]')) return;
    if (t.hasAttribute('data-find')) {
      ARA.setContext({ equip: a.equip });
      ARA.go('machine', { m: a.model, equip: a.equip });
    }
  });
};
