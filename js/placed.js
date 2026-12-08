/* Orders placed (B3, legacy web 25 and 27). Shown after checkout with ARA.replace, so Back never returns
   to the submitted form. 1 card per purchase order, each opens its detail.
   State: #/placed?po=PO-7860,PO-7861 */
ARA.views.placed = function (el, p) {
  var UI = ARA.ui, esc = ARA.esc, icon = ARA.icon, money = ARA.money;
  var list = String(p.po || '').split(',').map(function (po) { return ARA.order(po.trim()); }).filter(Boolean);
  function card(o) {
    var n = o.items.reduce(function (t, i) { return t + i.qty; }, 0), l = ARA.loc(o.shipTo);
    return '<article class="list or-po">' +
      '<div class="or-po-head"><span><b>' + o.po + '</b><small>' + esc(o.supplier) + '</small></span>' + UI.chip(o.status) + '</div>' +
      '<div class="kv-row"><span>Items</span><span class="v">' + n + ' item' + (n === 1 ? '' : 's') + ', ' + o.items.length + ' line' + (o.items.length === 1 ? '' : 's') + '</span></div>' +
      '<div class="kv-row"><span>Ship to</span><span class="v">' + esc(l ? l.name : o.shipTo) + '</span></div>' +
      (o.needBy ? '<div class="kv-row"><span>Needed by</span><span class="v">' + esc(o.needBy) + '</span></div>' : '') +
      '<div class="kv-row"><span>Total</span><span class="v or-strong">' + money(o.total) + '</span></div>' +
      '<div class="or-po-foot"><button class="btn-o" type="button" data-go="order" data-po="' + o.po + '">View order</button></div>' +
    '</article>';
  }
  var head = list.length
    ? '<div class="or-success"><span class="or-ok">' + icon('check') + '</span><h2 class="h-title">' + list.length + ' order' + (list.length === 1 ? '' : 's') + ' submitted</h2>' +
      '<p class="h-sub">You get a notification when each one is confirmed.</p></div>'
    : UI.empty({ icon: 'receipt', tone: 'neutral', title: 'No orders to show', text: 'Open Order History to see every purchase order.', action: { label: 'Order History', attrs: ' data-go="orders"' } });

  el.innerHTML = '<section class="view screen or-placed">' + UI.nav({ title: 'Order submitted' }) +
    '<div class="pane with-bar">' + head + list.map(card).join('') + '</div>' +
    UI.bottomBar('<button class="btn-o" type="button" data-go="orders">Order History</button><button class="btn-k" type="button" data-home>Back to Home</button>') +
    '</section>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });
  if (list.length) ARA.animate(el.querySelector('.or-ok'), [{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 600, easing: ARA.SPRING, fill: 'none' });
  el.addEventListener('click', function (e) {
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('[data-home]');
    if (t && !t.closest('[inert]')) ARA.replace('home', 'fade');
  });
};
