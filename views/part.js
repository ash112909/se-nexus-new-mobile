/* Part card (B2, DES-47). Generic part graphic, name, number and catalog path; OEM or non-OEM status;
   unit price with currency and unit of measure ("$96.40 USD per kit"); availability and ship time; branch
   shelf; cross-references (count and a link to each); the fleet units it fits; manual page; work order.
   Conditions that change what the card may say:
     serial pricing (JLG-4120-204, JLG-4120-311, SKJ-104210): without a unit of that model in context, a
       notice "Requires serial context for pricing" replaces price and availability, with the way out:
       choose 1 of your units (sets the search context), then price shows. Add to cart is blocked until then.
     unit in context (work order or chosen unit): "For FL-094 · SJ3219-00847" on the card.
     superseded (JLG-4120-327): the notice is a link to the replacement, "View replacement" replaces Add.
     replacement (JLG-4120-329): "Replaces JLG-4120-327", a link back to the retired number.
     backordered (JLG-4120-204): "Backordered, ships in 5 days" and an optional alternate (JLG-4120-204R).
     enhanced item (JLG-7000-032): the path is the supplier's line ("JLG consumables"), no "fits your units".
     branch locale (use case 5 state 2): with a branch outside the US chosen (Monterrey Branch), the price shows
       in that branch's currency (MXN) with a note that orders settle in USD.
     published comments (use case 5 state 5): notes technicians published on the part, newest first.
   Quantity and "Add to cart · $total" in the bottom bar; after adding, a toast, the cart badge updates and
   the button turns into "View cart" for a moment.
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
  var alt = part.alternate ? ARA.part(part.alternate) : null;
  var replaces = D.parts.find(function (x) { return x.supersededBy === part.pn; });
  var manual = part.manualRef ? D.manuals.find(function (x) { return x.id === part.manualRef.id; }) : null;
  var total = ARA.assets().length;
  var qty = 1, revert = null, sheet = null, unit, ok;

  function cap(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function pathSegs() { return m ? [s.name, m.model, cat ? cat.name : 'Parts', part.sub] : [s.name + ' ' + (line ? line[1].toLowerCase() : 'lines')]; }
  function forStrip() {
    var mine = unit && (!m || unit.model === part.machine);
    if (!mine && !wo) return '';
    return '<div class="wo-for">' + icon(wo ? 'clipboard-list' : 'truck-side') + '<span>' +
      (mine ? 'For <b>' + esc(unit.equip) + '</b> · ' + esc(unit.serial) : '') + (wo ? (mine ? '<br>' : '') + 'Work order <b>#' + wo.id + '</b> · ' + esc(wo.machine) : '') + '</span>' +
      (mine && !wo && part.serialPricing ? '<button class="for-change" type="button" data-pick-unit>Change</button>' : '') + '</div>';
  }
  function priceBlock() {
    if (!ok) return '<div class="serial-need" role="note">' + icon('lock') + '<div><b>Requires serial context for pricing</b>' +
      '<p>Price and availability for this ' + esc(part.type.toLowerCase()) + ' depend on the unit it goes on. Choose 1 of your ' + m.units.length + ' ' + esc(m.model) + ' units.</p>' +
      '<button class="btn-o slim" type="button" data-pick-unit>Choose your unit</button></div></div>';
    var fx = ARA.branchCurrency();
    if (fx) return '<p class="price' + (repl ? ' old' : '') + '"><b>' + fx.fmt(part.price) + '</b><span>' + esc(fx.code) + ' ' + esc(C.per(part)) + '</span></p>' +
      '<p class="fx-note">' + icon('info') + '<span>' + esc(fx.branch) + ' sees prices in ' + esc(fx.name) + ' (' + ARA.money(part.price) + ' USD). Orders settle in USD.</span></p>';
    return '<p class="price' + (repl ? ' old' : '') + '"><b>' + ARA.money(part.price) + '</b><span>' + esc(part.currency) + ' ' + esc(C.per(part)) + '</span></p>';
  }
  function stockCard() {
    if (repl || !ok) return '';
    var good = part.stock === 'In stock', back = part.stock === 'Backordered';
    return '<div class="list stock-card">' +
      '<div class="row st-row ' + (good ? 'ok' : 'warn') + '">' + icon(good ? 'check' : 'clock') + (back ? '<span class="main"><b>Backordered, ' + esc(part.eta.toLowerCase()) + '</b><small>At ' + esc(s.name) + '</small></span>' : '<span class="main"><b>' + esc(part.stock) + ' at ' + esc(s.name) + '</b></span><span class="end-txt">' + esc(part.eta) + '</span>') + '</div>' +
      (part.shelf ? '<div class="row st-row">' + icon('marker') + '<span class="main"><b class="w5">' + esc(part.shelf) + '</b></span></div>' : '') +
    '</div>';
  }
  function supersede() {
    if (!repl) return '';
    return '<button class="banner warning sup-link" type="button" data-go="part" data-pn="' + repl.pn + '" data-from="' + esc(part.pn) + '"' + C.woAttr(p.wo) + '>' + icon('exclamation') +
      '<p><b>Superseded by ' + esc(repl.pn) + '.</b> The old number can no longer be ordered.</p>' + icon('angle-small-right', 'chev') + '</button>';
  }
  function replacesLink() {
    if (!replaces) return '';
    return '<button class="banner info sup-link" type="button" data-go="part" data-pn="' + replaces.pn + '" data-from="' + esc(part.pn) + '">' + icon('swap') +
      '<p><b>Replaces ' + esc(replaces.pn) + '.</b> Order this number for the retired part.</p>' + icon('angle-small-right', 'chev') + '</button>';
  }
  function alternate() {
    if (!alt) return '';
    return UI.overline('Optional alternate') +
      '<div class="alt-card"><div class="alt-top">' + UI.thumb() + '<span class="main"><b>' + esc(alt.name) + '</b><small>' + esc(alt.pn) + ' · ' + (alt.reman ? 'Non-OEM, remanufactured' : 'OEM') + '</small>' +
        '<small class="ok">' + esc(alt.stock) + ', ' + esc(alt.eta.toLowerCase()) + '</small></span><b class="alt-price">' + ARA.money(alt.price) + '</b></div>' +
        '<p class="alt-note">' + (ok ? 'Ships 3 days sooner and costs ' + ARA.money(part.price - alt.price) + ' less. You can still order the original.' : 'Ships 3 days sooner and is priced without a serial. You can still order the original.') + '</p>' +
        '<button class="btn-o slim alt-btn" type="button" data-go="part" data-pn="' + alt.pn + '" data-from="' + esc(part.pn) + '"' + C.woAttr(p.wo) + '>Use alternate</button></div>';
  }
  function xrefs() {
    var list = (part.xrefs || []).map(ARA.part).filter(Boolean);
    if (!list.length) return '';
    return UI.overline('Cross-references · ' + list.length) +
      '<div class="list">' + list.map(function (x) {
        var xs = ARA.supplierOf(x.pn);
        return '<button class="row" type="button" data-go="part" data-pn="' + x.pn + '" data-from="' + esc(part.pn) + '"' + C.woAttr(p.wo) + '>' + UI.thumb() +
          '<span class="main"><b>' + esc(x.pn) + '</b><small>' + esc(x.name) + ' · ' + esc(xs.name) + '</small></span>' + icon('angle-small-right', 'chev') + '</button>';
      }).join('') + '</div>';
  }
  function details() {
    var pairs = [
      ['Unit of measure', esc(cap(part.uom))],
      ['Currency', ARA.branchCurrency() ? esc(ARA.branchCurrency().code) + ' (' + esc(ARA.branchCurrency().branch) + ')' : esc(part.currency)],
      ['Status', part.oem === false || part.reman ? 'Non-OEM, remanufactured' : 'OEM'],
      ['Cross-references', String((part.xrefs || []).length)],
    ];
    if (m) pairs.push(['Fits your units', m.units.length + ' of ' + total + ' · ' + esc(m.name)]);
    else pairs.push(['Catalog', esc(s.name) + ' ' + esc(line ? line[1].toLowerCase() : 'lines') + ', not tied to a model']);
    if (manual) pairs.push(['Manual', '<button type="button" class="kv-link" data-go="manual" data-id="' + manual.id + '" data-page="' + part.manualRef.page + '">' +
      esc(part.manual ? part.manual.replace(/^Service manual, /, '').replace(/^s/, 'S').replace(', page ', ', p. ') : 'Page ' + part.manualRef.page) + icon('angle-small-right') + '</button>']);
    if (wo) pairs.push(['Work order', '<button type="button" class="kv-link" data-go="work-order" data-id="' + wo.id + '">#' + wo.id + icon('angle-small-right') + '</button>']);
    return UI.overline('Details') + UI.kv(pairs);
  }
  function comments() {
    var c = part.comments || [];
    if (!c.length) return '';
    return UI.overline('Published comments · ' + c.length) + '<div class="pc-comments">' + c.map(function (x) {
      return '<article class="pc-cmt"><header><b>' + esc(x.by) + '</b><span>' + esc(x.role) + ' · ' + esc(x.date) + '</span><span class="pub">Published</span></header><p>' + esc(x.text) + '</p></article>';
    }).join('') + '</div>';
  }
  // 1208 (owner): no cart; parts go to the work order this card was opened for, else the current one
  function addLabel() { var tw = (wo && wo.id) || (ARA.currentWO() || {}).id; return (tw ? 'Add to #' + tw : 'Add to work order') + ' · ' + ARA.money(part.price * qty); }
  function bar() {
    if (repl) return UI.bottomBar('<button class="btn primary" type="button" data-go="part" data-pn="' + repl.pn + '" data-from="' + esc(part.pn) + '"' + C.woAttr(p.wo) + '>View replacement' + icon('arrow-small-right') + '</button>');
    if (!ok) return UI.bottomBar('<button class="btn primary" type="button" data-pick-unit>' + icon('lock') + 'Choose your unit to order</button>');
    // 1208 (owner): 1 tap adds to the open work order; the arrow opens Add part (a different or new work order, a list), as web
    return UI.bottomBar(UI.stepper(qty) + '<div class="pc-split"><button class="btn primary" type="button" data-add>' + addLabel() + '</button>' +
      '<button class="btn primary pc-more" type="button" data-add-more aria-label="More ways to add: another work order, a new work order or a list">' + icon('angle-small-down') + '</button></div>');
  }

  function render() {
    unit = C.unit(p.wo); ok = C.priceOk(part, unit);
    el.innerHTML =
      '<section class="view screen">' + UI.nav({ back: 'Catalog', title: '' }) +
        '<div class="pane with-bar">' +
          forStrip() +
          '<div class="id-head"><div class="part-graphic ph thumb" role="img" aria-label="' + esc(part.name) + ' image"></div>' +
          '<div class="fa-id"><h2 class="h-title part-name">' + esc(part.name) + '</h2><p class="h-sub">' + esc(part.pn) + '</p></div></div>' +
          C.path(pathSegs()) +
          '<div class="chips part-chips">' + (part.reman ? UI.chip('Non-OEM', 'warning') : UI.chip('OEM', 'neutral')) +
            (m ? UI.chip('Fits ' + m.name, 'info') : UI.chip(s.name + ' ' + (line ? line[1] : 'line'), 'info')) + (repl ? UI.chip('Superseded', 'warning') : '') + '</div>' +
          priceBlock() + supersede() + replacesLink() + stockCard() + alternate() + xrefs() + details() + comments() +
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
