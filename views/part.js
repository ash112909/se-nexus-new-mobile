/* Part card (B2, DES-47), mobile. The same details as web's part card (SE.partDetail, owner 1208): name, then
   number · supplier · machine; Vendor, Category, Price, Availability, Weight and Dimensions when known; the
   catalog path; Manual References; Supplier & fleet notes; Related catalog parts. A work order or chosen unit
   in context shows as "For FL-094 · SJ3219-00847 / Work order #100118" above it.
   Bottom bar: quantity, "Add to #<work order> · $total" (1 tap) and the arrow for Add part (a different or new
   work order, a list or a new list). A superseded part (JLG-4120-327) offers "View replacement" instead.
   #/part?pn=JLG-4120-118   &wo=100118 (line is attached to the work order)   &from=<back label> */
ARA.views.part = function (el, p) {
  var D = ARA.data, esc = ARA.esc, icon = ARA.icon, UI = ARA.ui, C = ARA.catalog;
  var part = ARA.part(p.pn);
  if (!part) { el.innerHTML = '<section class="view screen">' + UI.nav({back:'Catalog',title:'Part'}) + '<div class="pane">' + UI.empty({icon:'exclamation',title:'Part not found',text:'Check the part number or browse the catalog.',action:{label:'Browse catalog',attrs:' data-go="suppliers"'}}) + '</div></section>'; ARA.chrome({status:'dark',indicator:'dark'}); el.addEventListener('click',ARA.kitClick); return; }
  var s = ARA.supplierOf(part.pn), m = part.machine ? ARA.machine(part.machine) : null;
  var cat = m ? m.categories.find(function (c) { return c.id === part.cat; }) : null;
  var line = !m ? (D.enhancedCategories[part.supplier] || []).find(function (l) { return l[0] === part.enhanced; }) : null;
  var wo = p.wo && ARA.wo(p.wo) ? ARA.wo(p.wo) : null;
  var repl = part.supersededBy ? ARA.part(part.supersededBy) : null;
  var manual = part.manualRef ? D.manuals.find(function (x) { return x.id === part.manualRef.id; }) : null;
  var qty = 1, revert = null, sheet = null, unit, ok;

  function pathSegs() { return m ? [s.name, m.model, cat ? cat.name : 'Parts', part.sub] : [s.name + ' ' + (line ? line[1].toLowerCase() : 'lines')]; }
  function forStrip() {
    var mine = unit && (!m || unit.model === part.machine);
    if (!mine && !wo) return '';
    return '<div class="wo-for">' + icon(wo ? 'clipboard-list' : 'truck-side') + '<span>' +
      (mine ? 'For <b>' + esc(unit.equip) + '</b> · ' + esc(unit.serial) : '') + (wo ? (mine ? '<br>' : '') + 'Work order <b>#' + wo.id + '</b> · ' + esc(wo.machine) : '') + '</span>' +
      (mine && !wo && part.serialPricing ? '<button class="for-change" type="button" data-pick-unit>Change</button>' : '') + '</div>';
  }
  // 1208 (owner): the same details as web's part card (SE.partDetail): Vendor, Category, Price, Availability,
  // Weight and Dimensions when known, the catalog path, Manual References, Supplier & fleet notes, and the
  // standalone page's Related catalog parts
  function webFields() {
    var good = part.stock === 'In stock', back = part.stock === 'Backordered';
    var pairs = [
      ['Vendor', esc(s.name)],
      ['Category', esc(cat ? cat.name : (line ? line[1] : s.name + ' line'))],
      ['Price', '<b class="pd-price">' + ARA.money(part.price) + '</b>'],
      ['Availability', '<span class="pd-avail ' + (good ? 'g' : 'a') + '"><span class="avdot"></span>' + esc(back ? 'Backordered' : part.stock) + '</span>'],
    ];
    if (part.weight) pairs.push(['Weight', esc(part.weight)]);
    if (part.dims) pairs.push(['Dimensions', esc(part.dims)]);
    return UI.kv(pairs);
  }
  function manualRefs() {
    if (!manual) return '';
    return UI.overline('Manual References') + '<div class="list"><button class="row pd-manref" type="button" data-go="manual" data-id="' + manual.id + '" data-page="' + part.manualRef.page + '">' +
      icon('book-alt') + '<span class="main"><b>' + esc(part.manual || manual.title) + '</b></span><span class="end-txt">p.' + part.manualRef.page + '</span>' + icon('angle-small-right', 'chev') + '</button></div>';
  }
  function related() {
    var list = D.parts.filter(function (x) {
      if (x.pn === part.pn || x.supersededBy || x.pn === part.supersededBy || x.pn === part.alternate) return false;
      return part.machine ? x.machine === part.machine && x.cat === part.cat : x.supplier === part.supplier && x.enhanced === part.enhanced;
    }).slice(0, 8);
    if (list.length < 2) return '';
    return UI.overline('Related catalog parts') + '<div class="list" data-wo-ctx="' + esc(p.wo || '') + '">' + list.map(function (x) { return C.partRow(x, { add: true, unit: unit, wo: p.wo, from: part.pn }); }).join('') + '</div>';
  }
  function comments() {
    var c = part.comments || [];
    if (!c.length) return '';
    return UI.overline('Supplier & fleet notes') + '<div class="pc-comments">' + c.map(function (x) {
      return '<article class="pc-cmt"><header><b>' + esc(x.by) + '</b><span>' + esc(x.role) + ' · ' + esc(x.date) + '</span></header><p>' + esc(x.text) + '</p></article>';
    }).join('') + '</div>';
  }
  // 1208 (owner): no cart; parts go to the work order this card was opened for, else the current one
  function addLabel() { var tw = (wo && wo.id) || (ARA.currentWO() || {}).id; return (tw ? 'Add to #' + tw : 'Add') + ' · ' + ARA.money(part.price * qty); }
  function bar() {
    if (repl) return UI.bottomBar('<button class="btn primary" type="button" data-go="part" data-pn="' + repl.pn + '" data-from="' + esc(part.pn) + '"' + C.woAttr(p.wo) + '>View replacement' + icon('arrow-small-right') + '</button>');
    if (!ok) return UI.bottomBar('<button class="btn primary" type="button" data-pick-unit>' + icon('lock') + 'Choose your unit to order</button>');
    // 1208 (owner): 1 tap adds to the open work order; the arrow opens Add part (a different or new work order, a list), as web
    return UI.bottomBar(UI.stepper(qty) + '<div class="pc-split"><button class="btn primary" type="button" data-add>' + addLabel() + '</button>' +
      '<button class="btn primary pc-more" type="button" data-add-more aria-label="More ways to add: another work order, a new work order or a list">' + icon('angle-small-down') + '</button></div>');
  }

  function render() {
    unit = C.unit(p.wo); ok = true; // web's card prices every part
    el.innerHTML =
      '<section class="view screen">' + UI.nav({ back: 'Catalog', title: '' }) +
        '<div class="pane with-bar">' +
          forStrip() +
          '<div class="id-head"><div class="part-graphic ph thumb" role="img" aria-label="' + esc(part.name) + ' image"></div>' +
          '<div class="fa-id"><h2 class="h-title part-name">' + esc(part.name) + '</h2><p class="h-sub">' + esc(part.pn) + ' · ' + esc(s.name) + ' · ' + esc(m ? m.name : (line ? line[1] : 'line')) + '</p></div></div>' +
          webFields() + '<div class="pd-path">' + C.path(pathSegs()) + '</div>' + manualRefs() + comments() + related() +
        '</div>' +
        bar() +
        '<div class="layer" id="layer"></div>' +
      '</section>';
    ARA.chrome({ status: 'dark', indicator: 'dark' });
  }
  render();

  // ---------- choose a unit: the way out of "Requires serial context for pricing"
  function openUnits() {
    var layer = el.querySelector('#layer');
    sheet = IOS.sheet(layer,
      '<div class="sheet-hd"><h2 id="pu-t">Choose your unit</h2><p>' + esc(m.name) + ' · ' + m.units.length + ' units. The serial sets the price.</p>' +
        '<button class="close" type="button" aria-label="Close" data-x>' + icon('cross-small') + '</button></div>' +
      '<div class="unit-pick scrollable" role="listbox" aria-label="Your units">' + m.units.map(function (u) {
        return '<button class="up-row" type="button" role="option" aria-selected="false" data-equip="' + esc(u.equip) + '"><span class="main"><b>' + esc(u.equip) + '</b><small>' + esc(u.serial) + ' · ' + esc(u.location) + '</small></span>' + UI.chip(u.status) + '</button>';
      }).join('') + '</div>',
      { label: 'pu-t', onClose: function () { sheet = null; } });
  }
  function chooseUnit(equip) {
    ARA.setContext({ equip: equip });
    var done = function () { render(); ARA.toast('Priced for ' + equip, 'check'); };
    if (sheet) sheet.close().then(done); else done();
  }
  function add2cart(accepted) {
    if (!ok || repl) return;
    if (part.stock === 'Backordered' && !accepted) { IOS.actionSheet({title:'Accept backorder?',message:part.name + ' is backordered. Its current lead time may run past your needed-by date.',actions:[{label:'Accept backorder and add',handler:function(){add2cart(true);}},{label:'Cancel',style:'cancel'}]}); return; }
    var add = el.querySelector('[data-add]');
    ARA.addToWO(part.pn, qty, wo ? wo.id : null, {backorderAccepted:!!accepted}, function (id) {
      if (!document.contains(add)) return;
      add.classList.add('done'); add.dataset.incart=id; add.innerHTML=icon('check')+'View #'+id;
      clearTimeout(revert); revert=setTimeout(function(){if(!document.contains(add))return;add.classList.remove('done');delete add.dataset.incart;add.textContent=addLabel();},4000);
    });
  }
  function moreAdd() {
    if (!ok || repl) return;
    ARA.addSheet(part.pn, { qty: qty, wo: wo && wo.id, onAdd: function (id) {
      var add = el.querySelector('[data-add]');
      if (!add) return;
      add.classList.add('done'); add.dataset.incart = id; add.innerHTML = icon('check') + 'View #' + id;
      clearTimeout(revert); revert = setTimeout(function () { if (!document.contains(add)) return; add.classList.remove('done'); delete add.dataset.incart; add.textContent = addLabel(); }, 4000);
    } });
  }
  el.addEventListener('click', function (e) {
    var t = e.target.closest('button');
    if (t && !t.closest('[inert]')) {
      if (t.hasAttribute('data-x')) { sheet && sheet.close(); return; }
      if (t.dataset.equip) { chooseUnit(t.dataset.equip); return; }
      if (t.hasAttribute('data-pick-unit')) { openUnits(); return; }
      if (t.dataset.step) { var add = el.querySelector('[data-add]'); qty = Math.max(1, Math.min(99, qty + +t.dataset.step)); UI.stepper.sync(el.querySelector('.stepper'), qty); if (!add.dataset.incart) add.textContent = addLabel(); return; }
      if (t.hasAttribute('data-add-more')) { moreAdd(); return; }
      if (t.hasAttribute('data-add')) { if (!t.dataset.incart && !((wo && wo.id) || ARA.currentWO())) { moreAdd(); return; } if (t.dataset.incart) ARA.go('work-order', { id: t.dataset.incart }); else add2cart(); return; }
    }
    C.click(e);
  });
  function onKey(e) { if (e.key === 'Escape' && sheet) sheet.close(); }
  document.addEventListener('keydown', onKey);
  return function () { clearTimeout(revert); document.removeEventListener('keydown', onKey); };
};
