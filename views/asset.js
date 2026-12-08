/* Asset page (DES-28). 1208 (owner): the same data as web's #/asset: the unit's equipment number, status, and
   "make model · serial · location"; Find parts for this unit (puts the unit in the parts search context, then opens
   its model's catalog page) and Manuals (n) (the model's documents); the unit record (serial, model, year, hours,
   location, last service, warranty); its open work orders (work order, issue, priority, assignee, due, status); and
   Recent orders: each work order of the unit that has purchase orders, with its POs (PO, supplier, placed, status,
   total) under it.
   State: #/asset?id=FL-094 (equipment number or serial) */
ARA.views.asset = function (el, p) {
  var D = ARA.data, UI = ARA.ui, esc = ARA.esc, icon = ARA.icon;
  var a = ARA.asset(p.id || '');
  ARA.chrome({ status: 'dark', indicator: 'dark' });
  if (!a) {
    el.innerHTML = '<section class="view screen">' + UI.nav({ back: 'Fleet', title: 'Unit not found' }) + '<div class="pane">' +
      UI.empty({ icon: 'exclamation', tone: 'warning', title: 'Unit not found', text: 'No unit in your fleet has this equipment number or serial.', action: { label: 'All units', attrs: ' data-go="fleet"' } }) + '</div></section>';
    el.addEventListener('click', ARA.kitClick);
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
  var today = ARA.tx.today(), wEnd = new Date(a.warranty);
  var warranty = isNaN(wEnd) ? esc(a.warranty) : wEnd >= today ? 'Until ' + esc(a.warranty) : 'Ended ' + esc(a.warranty);

  var woList = open.length ? '<div class="list">' + open.map(function (w) {
    return '<button class="row fa-wo" type="button" data-go="work-order" data-id="' + w.id + '"><span class="main"><b>#' + w.id + ' · ' + esc(w.issue) + '</b>' +
      '<small>' + esc(w.priority) + ' · ' + esc(w.assignee) + ' · Due ' + esc(w.due) + '</small></span><span class="end">' + UI.chip(status(w)) + '</span>' + icon('angle-small-right', 'chev') + '</button>';
  }).join('') + '</div>' : '<div class="list"><p class="fa-none">' + icon('check') + 'No open work orders for this unit.</p></div>';

  var withOrders = wos.filter(function (w) { return orders.some(function (o) { return o.wo === w.id; }); });
  var recent = !withOrders.length ? '<div class="list"><p class="fa-none">' + icon('receipt') + 'No purchase orders for this unit\'s work orders yet.</p></div>'
    : withOrders.map(function (w) {
      return '<div class="list fa-ro">' +
        '<button class="row fa-ro-wo" type="button" data-go="work-order" data-id="' + w.id + '"><span class="main"><b>#' + esc(w.id) + '</b><small>' + esc(w.issue) + '</small></span><span class="end">' + UI.chip(status(w)) + '</span>' + icon('angle-small-right', 'chev') + '</button>' +
        orders.filter(function (o) { return o.wo === w.id; }).map(function (o) {
          return '<button class="row fa-po" type="button" data-go="order" data-po="' + esc(o.po) + '"><span class="main"><b>' + esc(o.po) + '</b><small>' + esc(o.supplier) + ' · ' + esc(o.placed) + '</small></span>' +
            '<span class="end"><b>' + ARA.money(o.total) + '</b>' + UI.chip(o.status) + '</span>' + icon('angle-small-right', 'chev') + '</button>';
        }).join('') + '</div>';
    }).join('');

  el.innerHTML = '<section class="view screen fl-asset">' +
    UI.nav({ back: 'Fleet', title: a.equip }) +
    '<div class="pane">' +
      ARA.recallNote(a.equip) +
      '<div class="fa-head">' + UI.thumb(a.machine + ', unit ' + a.equip) + '<div class="fa-id"><h2 class="h-title">' + esc(a.equip) + '</h2><p class="h-sub">' + esc(a.machine) + ' · ' + esc(a.serial) + ' · ' + esc(a.location) + '</p></div>' + UI.chip(a.status) + '</div>' +
      '<button class="btn primary fa-find" type="button" data-find>' + icon('search') + 'Find parts for this unit</button>' +
      '<button class="btn-o fa-man" type="button" data-go="manuals" data-m="' + esc(a.model) + '">' + icon('book-alt') + 'Manuals (' + docs.length + ')</button>' +
      UI.overline('Unit') +
      UI.kv([
        ['Serial', '<span class="fa-mono">' + esc(a.serial) + '</span>'],
        ['Model', esc(a.make + ' ' + model)],
        ['Year', String(a.year)],
        ['Hours', a.hours.toLocaleString('en-US') + ' h'],
        ['Location', esc(a.location)],
        ['Last service', esc(a.lastService)],
        ['Warranty', warranty],
      ]) +
      UI.overline('Open work orders', '<span class="fa-n">' + open.length + '</span>') + woList +
      UI.overline('Recent orders') + recent +
    '</div></section>';

  el.addEventListener('click', function (e) {
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('button');
    if (!t || t.closest('[inert]')) return;
    if (t.hasAttribute('data-find')) { ARA.setContext({ equip: a.equip }); ARA.go('machine', { m: a.model, equip: a.equip }); }
  });
};
