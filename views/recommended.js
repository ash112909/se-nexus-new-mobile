/* Recommended parts (B2; legacy mobile 60 high, 61 medium, 62 part detail from a recommendation).
   Parts the fleet is likely to need soon, from its own records (service due, reported faults, hours,
   what is often ordered together), never from a model. Priority chips (High, Medium, Low) with counts;
   each card says why, names the units, opens the part card, and adds 1 per unit to the cart.
   State: #/recommended   #/recommended?priority=Medium */
ARA.views.recommended = function (el, p) {
  var D = ARA.data, UI = ARA.ui, esc = ARA.esc, icon = ARA.icon;
  var PRI = ['All', 'High', 'Medium', 'Low'];
  var pri = PRI.indexOf(p.priority) >= 0 ? p.priority : 'All';
  var TONE = { High: 'danger', Medium: 'warning', Low: 'neutral' };
  function list(f) { return D.recommended.filter(function (r) { return f === 'All' || r.priority === f; }); }
  function pills() { return UI.pills('Priority', PRI.map(function (f) { return [f, f, list(f).length]; }), pri); }
  function card(r) {
    var pt = ARA.part(r.pn), n = Math.max(1, r.units.length);
    return '<div class="rc-card">' +
      '<button class="rc-main" type="button" data-go="part" data-pn="' + pt.pn + '" data-from="Recommended">' + UI.thumb() +
        '<span class="main"><span class="rc-pri">' + UI.chip(r.priority, TONE[r.priority]) + '</span><b>' + esc(pt.name) + '</b><small>' + esc(pt.pn) + ' · ' + esc(ARA.supplierOf(pt.pn).name) + '</small></span>' +
        '<span class="end"><b>' + ARA.money(pt.price) + '</b>' + UI.stock(pt) + '</span></button>' +
      '<p class="rc-why">' + icon('info') + '<span>' + esc(r.reason) + (r.units.length ? ' <b>' + esc(r.units.join(', ')) + '</b>' : '') + '</span></p>' +
      '<div class="rc-acts"><button class="btn-o slim" type="button" data-go="part" data-pn="' + pt.pn + '" data-from="Recommended">View</button>' +
        '<button class="btn primary slim" type="button" data-add="' + pt.pn + '" data-qty="' + n + '">' + icon('plus-small') + 'Add ' + n + '</button></div></div>';
  }
  function body() {
    var l = list(pri);
    if (!l.length) return UI.empty({ icon: 'check', title: 'Nothing at this priority', text: 'Your fleet has no ' + pri.toLowerCase() + ' priority recommendations right now.', action: { label: 'Show all', attrs: ' data-pill="All"' } });
    return '<p class="rc-note">From your fleet records: service due, reported faults, hours and parts ordered together.</p>' + l.map(card).join('');
  }
  el.innerHTML = '<section class="view screen rc">' +
    UI.nav({ back: 'Home', title: 'Recommended Parts', large: true, below: '<div id="rc-pills">' + pills() + '</div>' }) +
    '<div class="pane" id="rc-body">' + body() + '</div></section>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });
  function render() {
    el.querySelector('#rc-pills').innerHTML = pills();
    el.querySelector('#rc-body').innerHTML = body();
    history.replaceState(null, '', '#/recommended' + (pri === 'All' ? '' : '?priority=' + pri));
  }
  el.addEventListener('click', function (e) {
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('button');
    if (!t || t.closest('[inert]')) return;
    if (t.dataset.pill) { pri = t.dataset.pill; ARA.setParams(pri === 'All' ? null : { priority: pri }); render(); return; }
    if (t.dataset.add) {
      var q = +t.dataset.qty, pt = ARA.part(t.dataset.add);
      ARA.addToCart(pt.pn, q);
      ARA.toast(q + ' x ' + pt.name + ' added to cart', 'shopping-cart');
      t.disabled = true; t.innerHTML = icon('check') + 'Added';
    }
  });
};
