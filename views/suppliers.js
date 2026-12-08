/* Parts catalog root (B2, DES-44 fleet view). The models you own come first with their unit counts, then
   the connected suppliers (JLG and Skyjack) and the 6 others greyed "Not connected" (they do not open).
   #/suppliers  (a ?wo= param is passed down the tree)
   Also defines ARA.catalog, the helpers every catalog view shares: supplier badge, work order banner, the
   compact path line, the unit in context (serial pricing, DES-47), part rows that respect serial pricing
   and offer a quick add, and navigation that carries every data-* attribute as a route parameter. */
(function () {
  'use strict';
  var esc = ARA.esc, icon = ARA.icon;
  var C = ARA.catalog = {};
  C.badge = function (s, small) {
    return '<span class="sup-badge' + (s.active ? '' : ' off') + (small ? ' sm' : '') + '" aria-hidden="true">' + esc(s.id) + '</span>';
  };
  // slim banner when the catalog was opened from a work order
  C.woBanner = function (id) {
    var w = id && ARA.wo(id);
    if (!w) return '';
    return '<button class="wo-strip" type="button" data-go="work-order" data-id="' + w.id + '">' + icon('clipboard-list') +
      '<span>Finding parts for work order <b>#' + w.id + '</b> · ' + esc(w.machine) + ' ' + esc(w.equip) + '</span>' + icon('angle-small-right', 'chev') + '</button>';
  };
  // compact path line under the nav bar: where this screen sits in the catalog tree
  C.path = function (segs) {
    return '<p class="cat-path" aria-label="Catalog path">' + segs.map(function (s, i) {
      return (i ? icon('angle-small-right') : '') + '<span' + (i === segs.length - 1 ? ' class="cur"' : '') + '>' + esc(s) + '</span>';
    }).join('') + '</p>';
  };
  C.units = function (s) { return s.machines.reduce(function (n, k) { return n + ARA.machine(k).units.length; }, 0); };
  // the unit a part is being bought for: the work order's unit, else the unit chosen in the search context
  C.unit = function (wo) {
    var w = wo && ARA.wo(wo);
    if (w) return ARA.asset(w.equip) || null;
    var c = ARA.ctx();
    return c.equip ? ARA.asset(c.equip) || null : c.serial ? ARA.asset(c.serial) || null : null;
  };
  // serial-priced parts show price and availability only with a serial of their own model in context
  // (a work order's unit counts: a WO-scoped route resolves the price, as the part card contract says)
  C.priceOk = function (part, unit) {
    if (!part.serialPricing) return true;
    return !!(unit && unit.model === part.machine);
  };
  // "per kit", "per gal", but "each"
  C.per = function (part) { return part.uom === 'each' ? 'each' : 'per ' + part.uom; };
  // can this row be added straight to the cart
  C.addable = function (part, unit) { return !part.supersededBy && C.priceOk(part, unit); };
  // a part row: opens the part; price respects serial pricing; o.add draws a 44pt add button beside it
  C.partRow = function (x, o) {
    o = o || {};
    var ok = C.priceOk(x, o.unit);
    var end = !ok ? '<span class="end"><small class="pr-need">Serial needed</small></span>'
      : '<span class="end"><b>' + ARA.money(x.price) + '</b>' + ARA.ui.stock(x) + '</span>';
    var open = '<button class="pr-open" type="button" data-go="part" data-pn="' + x.pn + '"' + (o.wo ? ' data-wo="' + esc(o.wo) + '"' : '') + (o.from ? ' data-from="' + esc(o.from) + '"' : '') + '>' +
      (o.n != null ? '<span class="co-num" aria-hidden="true">' + o.n + '</span>' : ARA.ui.thumb()) +
      '<span class="main"><b>' + esc(x.name) + '</b><small>' + esc(x.pn) + (o.sub ? ' · ' + esc(o.sub) : '') + '</small></span>' + end + '</button>';
    var add = !o.add ? '' : C.addable(x, o.unit)
      ? '<button class="pr-add" type="button" data-quick="' + x.pn + '" aria-label="Add ' + esc(x.name) + ' to a work order or list">' + icon('plus-small') + '</button>'
      : '<span class="pr-add off" aria-hidden="true">' + icon('angle-small-right') + '</span>';
    return '<div class="row prow' + (o.add ? ' has-add' : '') + '">' + open + add + '</div>';
  };
  // quick add from a row (1208, owner): the Add part sheet, as on Search and the part card: this or the current
  // work order in 1 tap, a different or new work order, a list or a new list
  C.quickAdd = function (pn, wo, accepted) {
    var pt=ARA.part(pn), unit=C.unit(wo);
    if (!pt || !C.addable(pt,unit)) { ARA.go('part',{pn:pn,wo:wo}); return; }
    if (pt.stock === 'Backordered' && !accepted) { IOS.actionSheet({title:'Accept backorder?',message:pt.name + ' · ' + pt.eta,actions:[{label:'Accept backorder and add',handler:function(){C.quickAdd(pn,wo,true);}},{label:'Cancel',style:'cancel'}]}); return; }
    ARA.addSheet(pn, { wo: wo || null });
  };
  // route from a [data-go] element: every data-* attribute except go and anim becomes a parameter
  C.go = function (t) {
    var params = {};
    Object.keys(t.dataset).forEach(function (k) { if (k !== 'go' && k !== 'anim' && t.dataset[k] !== '') params[k] = t.dataset[k]; });
    ARA.go(t.dataset.go, Object.keys(params).length ? params : null, t.dataset.anim);
  };
  C.click = function (e) {
    var q = e.target.closest('[data-quick]');
    if (q && !q.closest('[inert]')) { C.quickAdd(q.dataset.quick, q.closest('[data-wo-ctx]') ? q.closest('[data-wo-ctx]').dataset.woCtx : null); return true; }
    var t = e.target.closest('[data-go],[data-back],[data-close]');
    if (!t || t.closest('[inert]')) return false;
    if (t.dataset.go) { C.go(t); return true; }
    return ARA.kitClick(e);
  };
  C.woAttr = function (wo) { return wo ? ' data-wo="' + esc(wo) + '"' : ''; };
})();

ARA.views.suppliers = function (el, p) {
  var D = ARA.data, esc = ARA.esc, icon = ARA.icon, UI = ARA.ui, C = ARA.catalog;
  var live = D.suppliers.filter(function (s) { return s.active; }), off = D.suppliers.filter(function (s) { return !s.active; });
  var models = Object.keys(D.machines).sort(function (a, b) { return D.machines[b].units.length - D.machines[a].units.length; });
  var total = ARA.assets().length;

  el.innerHTML =
    '<section class="view screen">' + UI.nav({ back: 'Home', title: 'Parts Catalog' }) +
      '<div class="pane">' +
        C.woBanner(p.wo) +
        UI.overline('Your fleet · ' + total + ' units') +
        '<div class="list fleet-models">' + models.map(function (k) {
          var m = D.machines[k], s = ARA.supplier(m.supplier);
          return '<button class="row fm-row" type="button" data-go="machine" data-m="' + k + '"' + C.woAttr(p.wo) + '>' + UI.thumb() +
            '<span class="main"><b>' + esc(m.name) + '</b><small>' + esc(m.type) + ' · ' + esc(s.name) + '</small></span>' +
            '<span class="fm-count"><b>' + m.units.length + '</b><small>units</small></span>' + icon('angle-small-right', 'chev') + '</button>';
        }).join('') + '</div>' +
        UI.overline('Connected suppliers · ' + live.length) +
        '<div class="list">' + live.map(function (s) {
          return '<button class="row sup-row" type="button" data-go="supplier" data-sup="' + s.id + '"' + C.woAttr(p.wo) + '>' + C.badge(s) +
            '<span class="main"><b>' + esc(s.name) + '</b><small>' + esc(s.tagline) + ' · ' + C.units(s) + ' units in fleet</small></span>' + icon('angle-small-right', 'chev') + '</button>';
        }).join('') + '</div>' +
        UI.overline('Other suppliers') +
        '<div class="list sup-off">' + off.map(function (s) {
          return '<div class="row sup-row off" aria-disabled="true">' + C.badge(s) +
            '<span class="main"><b>' + esc(s.name) + '</b><small>' + esc(s.tagline) + '</small></span>' + UI.chip('Not connected', 'neutral') + '</div>';
        }).join('') + '</div>' +
      '</div>' +
    '</section>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });
  el.addEventListener('click', function (e) { C.click(e); });
};
