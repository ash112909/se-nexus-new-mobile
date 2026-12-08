/* Supplier (B2, DES-44 and DES-48/49 enhanced catalog). The supplier's marketing image slot (only on this
   screen), then its 2 halves: Machines (the model tree) and the supplier's own lines (consumables,
   attachments, tires) that belong to the supplier rather than to any model. A line opens as a list of
   items with add to cart; those items never appear in a machine category. Documents, orders and the latest
   bulletin follow.
   #/supplier?sup=JLG   #/supplier?sup=SKJ   #/supplier?sup=JLG&line=consumables   (+ &wo= from a work order) */
ARA.views.supplier = function (el, p) {
  var D = ARA.data, esc = ARA.esc, icon = ARA.icon, UI = ARA.ui, C = ARA.catalog;
  var s = ARA.supplier(p.sup);
  if (!s || !s.active) { el.innerHTML='<section class="view screen">'+UI.nav({back:'Catalog',title:'Supplier'})+'<div class="pane">'+UI.empty({icon:'exclamation',title:'Supplier unavailable',text:'Choose an available supplier from the catalog.',action:{label:'Browse catalog',attrs:' data-go="suppliers"'}})+'</div></section>'; ARA.chrome({status:'dark',indicator:'dark'}); el.addEventListener('click',ARA.kitClick); return; }
  var keys = s.machines;
  var lines = (D.enhancedCategories[s.id] || []);
  var line = lines.find(function (l) { return l[0] === p.line; }) || null;
  if (p.line && !line) { el.innerHTML='<section class="view screen">'+UI.nav({back:'Catalog',title:'Supplier line'})+'<div class="pane">'+UI.empty({icon:'exclamation',title:'Supplier line not found',text:'Choose an available supplier line.',action:{label:'Browse catalog',attrs:' data-go="suppliers"'}})+'</div></section>'; el.addEventListener('click',ARA.kitClick); return; }
  function items(id) { return D.parts.filter(function (x) { return !x.machine && x.supplier === s.id && x.enhanced === id; }); }

  if (line) {
    var list = items(line[0]), unit = C.unit(p.wo);
    el.innerHTML =
      '<section class="view screen">' + UI.nav({ back: s.name, backTo: 'supplier?sup=' + s.id, title: line[1] }) +
        '<div class="pane"' + (p.wo ? ' data-wo-ctx="' + esc(p.wo) + '"' : '') + '>' +
          C.path(['Catalog', s.name, line[1]]) +
          C.woBanner(p.wo) +
          '<div class="line-head">' + C.badge(s) + '<div><h2 class="h-title">' + esc(s.name) + ' ' + esc(line[1].toLowerCase()) + '</h2><p class="h-sub">' + esc(line[2]) + '</p></div></div>' +
          '<p class="line-note">' + esc(s.name) + '\'s own line. These items are not tied to a model, so they are not in any machine catalog.</p>' +
          UI.overline(list.length + ' items') +
          '<div class="list">' + list.map(function (x) {
            return C.partRow(x, { add: true, unit: unit, wo: p.wo, from: line[1], sub: C.per(x) });
          }).join('') + '</div>' +
        '</div>' +
      '</section>';
    ARA.chrome({ status: 'dark', indicator: 'dark' });
    el.addEventListener('click', function (e) { C.click(e); });
    return;
  }

  var docs = D.manuals.filter(function (m) { return keys.indexOf(m.machine) >= 0; });
  var latest = docs.find(function (m) { return m.type === 'Bulletin'; }) || docs[0];
  var orders = ARA.orders().filter(function (o) { return o.supplier === s.name; });

  el.innerHTML =
    '<section class="view screen">' + UI.nav({ back: 'Catalog', title: s.name, below: '<div class="nav-search"><button class="fake-field" type="button" data-go="search">' + icon('search') + '<span>Search ' + esc(s.name) + ' parts by name or number</span></button></div>' }) +
      '<div class="pane">' +
        C.path(['Catalog', s.name]) +
        C.woBanner(p.wo) +
        '<div class="sup-head">' + C.badge(s) + '<div><h2 class="h-title">' + esc(s.name) + '</h2><p class="h-sub">' + esc(s.tagline) + ' · OEM</p></div></div>' +
        UI.overline('Machines · ' + keys.length + ' model' + (keys.length === 1 ? '' : 's')) +
        '<div class="list">' + keys.map(function (k) {
          var m = ARA.machine(k), live = m.categories.filter(function (c) { return c.live; }).length;
          return '<button class="row mach-row" type="button" data-go="machine" data-m="' + k + '"' + C.woAttr(p.wo) + '>' + UI.thumb() +
            '<span class="main"><b>' + esc(m.name) + '</b><small>' + esc(m.type) + '</small><small>' + m.categories.length + ' assembly groups · ' + live + ' live</small></span>' +
            '<span class="fm-count"><b>' + m.units.length + '</b><small>units</small></span>' + icon('angle-small-right', 'chev') + '</button>';
        }).join('') + '</div>' +
        UI.overline(s.name + ' lines · not tied to a model') +
        '<div class="list">' + lines.map(function (l) {
          var n = items(l[0]).length;
          return '<button class="row line-row" type="button" data-go="supplier" data-sup="' + s.id + '" data-line="' + l[0] + '"' + C.woAttr(p.wo) + '>' +
            '<span class="main"><b>' + esc(l[1]) + '</b><small>' + esc(l[2]) + '</small></span><span class="end-txt">' + n + ' item' + (n === 1 ? '' : 's') + '</span>' + icon('angle-small-right', 'chev') + '</button>';
        }).join('') + '</div>' +
        UI.overline('Documents and orders') +
        '<div class="sup-actions">' +
          '<button class="sup-act" type="button" data-go="manuals" data-m="' + keys[0] + '">' + icon('book-alt') + '<span>Manuals</span></button>' +
          (latest ? '<button class="sup-act" type="button" data-go="manual" data-id="' + latest.id + '">' + icon('megaphone') + '<span>' + (latest.type === 'Bulletin' ? 'Bulletins' : 'Latest doc') + '</span></button>' : '') +
          '<button class="sup-act" type="button" data-go="orders">' + icon('receipt') + '<span>Orders · ' + orders.length + '</span></button>' +
        '</div>' +
        (latest ? UI.overline('Latest from ' + s.name) +
          '<div class="list"><button class="row" type="button" data-go="manual" data-id="' + latest.id + '"><span class="lead-ico">' + icon(latest.type === 'Bulletin' ? 'megaphone' : 'book-alt') + '</span>' +
          '<span class="main"><b>' + esc(latest.title) + '</b><small>' + esc(latest.edition) + '</small></span>' + icon('angle-small-right', 'chev') + '</button></div>' : '') +
      '</div>' +
    '</section>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });
  el.addEventListener('click', function (e) { C.click(e); });
};
