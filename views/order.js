/* Order detail (B3, legacy mobile 26, web 32 and 33). Status, tracking timeline, carrier, ship-to,
   line items, work order link and Reorder (adds the same lines to the cart).
   PO-7845 carries the backorder banner with the alternate part. New orders show only Submitted done.
   State: #/order?po=PO-7838 */
ARA.views.order = function (el, p) {
  var UI = ARA.ui, esc = ARA.esc, icon = ARA.icon, money = ARA.money;
  var o = ARA.order(p.po);
  if (!o) {
    el.innerHTML = '<section class="view screen">' + UI.nav({ back: 'Orders', title: 'Order' }) + '<div class="pane">' +
      UI.empty({ icon: 'receipt', tone: 'neutral', title: 'Order not found', text: 'This purchase order could not be found.', action: { label: 'Orders', attrs: ' data-go="orders"' } }) + '</div></section>';
    ARA.chrome({ status: 'dark', indicator: 'dark' });
    el.addEventListener('click', ARA.kitClick);
    return;
  }
  var l = ARA.loc(o.shipTo), n = o.items.reduce(function (t, i) { return t + i.qty; }, 0);
  var back = o.po === 'PO-7845' ? UI.banner('<b>JLG-4120-204 backordered</b>, new ETA Oct 9. <button type="button" data-go="part" data-pn="JLG-4120-204">See alternate part</button>', 'warning', 'exclamation') : '';
  var items = o.items.map(function (i) {
    var pt = ARA.part(i.pn);
    return '<button class="row or-item" type="button" data-go="part" data-pn="' + pt.pn + '">' + UI.thumb() +
      '<span class="main"><b>' + esc(pt.name) + '</b><small>' + esc(pt.pn) + ' · ' + i.qty + ' x ' + money(pt.price) + '</small></span>' +
      '<span class="end"><b>' + money(pt.price * i.qty) + '</b></span></button>';
  }).join('');

  el.innerHTML = '<section class="view screen or-order">' + UI.nav({ back: 'Orders', title: o.po }) +
    '<div class="pane with-bar">' +
      '<div class="or-ohead"><div><h2 class="h-title">' + o.po + '</h2><p class="h-sub">' + esc(o.supplier) + ' · Placed ' + esc(o.placed) + '</p></div>' + UI.chip(o.status) + '</div>' +
      (back ? '<div class="or-gap">' + back + '</div>' : '') +
      UI.overline('Tracking') + UI.timeline(o.steps) +
      '<div class="or-gap">' + UI.kv([
        ['Carrier', esc(o.carrier || 'Pending')],
        ['Tracking', o.tracking ? '<span class="or-mono">' + esc(o.tracking) + '</span>' : 'Pending'],
        ['ETA', esc(o.eta || 'Pending')],
      ].concat(o.needBy ? [['Needed by', esc(o.needBy)]] : [])) + '</div>' +
      UI.overline('Ship to') +
      UI.kv([['Branch', esc(l ? l.name : o.shipTo)], ['Address', esc(l ? l.address : '')]]) +
      UI.overline('Items', '<span class="or-ol-note">' + n + ' item' + (n === 1 ? '' : 's') + '</span>') +
      '<div class="list">' + items + '</div>' +
      '<div class="list totals or-gap"><div class="kv-row grand"><span>Total</span><span class="v">' + money(o.total) + '</span></div></div>' +
      (o.note ? UI.overline('Notes') + '<div class="list or-notebox"><p>' + esc(o.note) + '</p></div>' : '') +
      (o.wo ? UI.overline('Work order') + '<div class="list">' + UI.row({ title: 'Work order #' + o.wo, sub: (ARA.wo(o.wo) || {}).issue || '', lead: '<span class="thumb">' + icon('clipboard-list') + '</span>', data: { go: 'work-order', id: o.wo } }) + '</div>' : '') +
    '</div>' +
    UI.bottomBar('<button class="btn-k" type="button" data-reorder>' + 'Reorder ' + o.items.length + ' line' + (o.items.length === 1 ? '' : 's') + '</button>') +
    '</section>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });
  el.addEventListener('click', function (e) {
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('[data-reorder]');
    if (!t || t.closest('[inert]')) return;
    // a reorder goes to the order's own work order while it is open, else to the current one (or 1 chosen)
    var ow = o.wo && ARA.wo(o.wo), live = ow && ['Done', 'Cancelled'].indexOf(ARA.work.status(ow)) < 0;
    ARA.toWO(live ? o.wo : null, function (id) {
      o.items.forEach(function (i) { ARA.addToCart(i.pn, i.qty, id, { backorderAccepted: false }); });
      ARA.toast('Added to work order #' + id + '. Review current parts and availability.', 'clipboard-list');
      ARA.go('work-order', { id: id });
    });
  });
};
