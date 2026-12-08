/* Machine (B2, DES-44 model landing page). The model is a destination, not just a tree node: image slot,
   specs, a summary of your units (status and branches, the ones that need attention, a link to all of them
   in Fleet), the assembly groups (only the hydraulic system is live, the others are greyed "Coming soon"),
   how its parts can be viewed (interactive diagram or image with callouts) and the manuals.
   #/machine?m=1930ES   #/machine?m=SJIII3219&wo=100094 (from a work order: banner, its unit first, wo kept on every link) */
ARA.views.machine = function (el, p) {
  var D = ARA.data, esc = ARA.esc, icon = ARA.icon, UI = ARA.ui, C = ARA.catalog;
  var key = p.m, m = ARA.machine(key);
  if (!m) { el.innerHTML = '<section class="view screen">' + UI.nav({back:'Catalog',title:'Model'}) + '<div class="pane">' + UI.empty({icon:'exclamation',title:'Model not found',text:'Choose a model from the catalog.',action:{label:'Browse catalog',attrs:' data-go="suppliers"'}}) + '</div></section>'; el.addEventListener('click',ARA.kitClick); return; }
  var s = ARA.supplier(m.supplier);
  var docs = D.manuals.filter(function (x) { return x.machine === key; });
  var w = p.wo && ARA.wo(p.wo) ? ARA.wo(p.wo) : null;
  function count(cat) { return D.parts.filter(function (x) { return x.machine === key && x.cat === cat.id; }).length || cat.parts; }
  function n(st) { return m.units.filter(function (u) { return u.status === st; }).length; }
  var where = {};
  m.units.forEach(function (u) { var l = u.location.replace(' Branch', ''); where[l] = (where[l] || 0) + 1; });
  // units shown here: the work order's unit, then the ones that are down or due; the full list lives in Fleet
  var rank = { Down: 0, 'Service due': 1 };
  var show = m.units.filter(function (u) { return (w && w.equip === u.equip) || rank[u.status] != null; })
    .sort(function (a, b) { return ((w && w.equip === a.equip) ? -1 : rank[a.status]) - ((w && w.equip === b.equip) ? -1 : rank[b.status]); }).slice(0, 3);
  var view = m.schematic ? 'Interactive diagram' : 'Image with numbered callouts';

  el.innerHTML =
    '<section class="view screen">' + UI.nav({ back: s.name, backTo: 'supplier?sup=' + s.id, title: m.name }) +
      '<div class="pane">' +
        C.path(['Catalog', s.name, m.model]) +
        C.woBanner(p.wo) +
        '<div class="specs">' + m.specs.map(function (x) { return '<div><b>' + esc(x[1]) + '</b><small>' + esc(x[0]) + '</small></div>'; }).join('') + '</div>' +
        UI.overline('Your units · ' + m.units.length) +
        '<div class="unit-sum">' +
          '<div class="us-stats"><div><b>' + n('In service') + '</b><small>In service</small></div><div class="warn"><b>' + n('Service due') + '</b><small>Service due</small></div><div class="bad"><b>' + n('Down') + '</b><small>Down</small></div></div>' +
          '<p class="us-where">' + Object.keys(where).map(function (l) { return esc(l) + ' ' + where[l]; }).join(' · ') + '</p>' +
        '</div>' +
        (show.length ? '<div class="list unit-list">' + show.map(function (u) {
          return '<div class="row unit-row' + (w && w.equip === u.equip ? ' hl' : '') + '"><span class="main"><b>' + esc(u.equip) + (w && w.equip === u.equip ? ' · WO #' + w.id : '') + '</b><small>' + esc(u.serial) + ' · ' + esc(u.location) + '</small></span>' + UI.chip(u.status) + '</div>';
        }).join('') + '</div>' : '') +
        '<div class="list"><button class="row" type="button" data-go="fleet" data-q="' + esc(m.model) + '"><span class="lead-ico">' + icon('truck-side') + '</span><span class="main"><b>All ' + m.units.length + ' units in Fleet</b></span>' + icon('angle-small-right', 'chev') + '</button></div>' +
        UI.overline('Parts catalog · ' + m.categories.length + ' assembly groups') +
        '<div class="list">' + m.categories.map(function (c) {
          if (!c.live) return '<div class="row cat-row off" aria-disabled="true"><span class="main"><b>' + esc(c.name) + '</b><small>' + c.parts + ' parts</small></span>' + UI.chip('Coming soon', 'neutral') + '</div>';
          return '<button class="row cat-row" type="button" data-go="category" data-m="' + key + '" data-cat="' + c.id + '"' + C.woAttr(p.wo) + '><span class="main"><b>' + esc(c.name) + '</b><small>' + esc(view) + '</small></span>' +
            '<span class="end-txt">' + count(c) + ' parts</span>' + icon('angle-small-right', 'chev') + '</button>';
        }).join('') + '</div>' +
        '<p class="dg-avail">' + icon(m.schematic ? 'layers' : 'picture') + '<span>' + (m.schematic ? 'Diagram available: tap a numbered area of the schematic to see its parts.' : 'No interactive diagram for this model: parts are shown on a supplier image with a numbered callout list.') + '</span></p>' +
        UI.overline('Documents') +
        '<div class="list"><button class="row" type="button" data-go="manuals" data-m="' + key + '"><span class="lead-ico">' + icon('book-alt') + '</span>' +
          '<span class="main"><b>Manuals</b><small>' + docs.length + ' documents for the ' + esc(m.model) + '</small></span>' + icon('angle-small-right', 'chev') + '</button></div>' +
      '</div>' +
    '</section>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });
  el.addEventListener('click', function (e) { C.click(e); });
};
