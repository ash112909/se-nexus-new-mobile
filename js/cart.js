/* Cart (B3, legacy mobile 18 to 22, web 22). Lines grouped by supplier, 1 purchase order per supplier.
   - Stepper per line (min 1), trash removes with an Undo bar, work order tag when the line came from a WO.
   - Sarah has full permissions: Checkout submits directly, no approval step.
   - Empty state offers the catalog and search.
   - Cart actions (legacy mobile 19, the cart tools sheet): Save as Shopping List (a new list in B10 with these
     lines), Share Cart (a link for the team), Export as CSV. The plate in the nav bar opens them.
   - 1017 (V4 global branch): Compare sources on a line opens a sheet that costs every shelf transfer against the
     supplier purchase (ARA.ops.sources), in the destination branch's currency, and recommends 1; the summary
     shows how many items come from the fleet's own shelves.
   State: #/cart (content comes from ARA.state.cart)   #/cart?tools=1 (the actions sheet open)
          #/cart?fill=monterrey (2 seal kits for FL-117 at Monterrey Branch)   &sources=1 (its sources sheet open) */
ARA.views.cart = function (el, p) {
  var UI = ARA.ui, esc = ARA.esc, icon = ARA.icon, money = ARA.money;
  var removed = null, undoTimer = null, sheet = null, O = ARA.ops;
  // review link: the Monterrey branch orders 2 seal kits for FL-117
  if (p && p.fill === 'monterrey') {
    ARA.state.location = 'monterrey';
    ARA.state.cart = [{ pn: 'JLG-4120-118', qty: 2, wo: null, unit: 'FL-117', shipTo: 'monterrey' }];
    ARA.save();
  }
  ARA.tx.normalizeCart();

  function groups() {
    var list = [], by = {};
    ARA.state.cart.forEach(function (l) {
      var s = ARA.part(l.pn) ? (ARA.supplierOf(l.pn) || {}).name : 'Unrecognized part';
      if (!by[s]) { by[s] = { name: s, lines: [] }; list.push(by[s]); }
      by[s].lines.push(l);
    });
    return list;
  }
  function sum(lines) { return lines.reduce(function (t, l) { return t + ((ARA.part(l.pn) || {}).price || 0) * ARA.tx.alloc(l).buy; }, 0); }
  function line(l) {
    var p = ARA.part(l.pn) || {pn:l.pn,name:'Unknown part',price:0};
    var allocation=ARA.tx.alloc(l);
    var step = UI.stepper(l.qty, 'Quantity of ' + p.name).replace('class="stepper"', 'class="stepper small"');
    return '<div class="or-line" data-line="' + esc(l.id) + '">' +
      '<button class="or-line-main" type="button" data-go="part" data-pn="' + p.pn + '">' + UI.thumb() +
        '<span class="main"><b>' + esc(p.name) + '</b><small>' + esc(p.pn) + ' · ' + money(p.price) + ' per purchased item</small>' +
        (O.foreign(l.shipTo) ? '<small>' + O.money(p.price, l.shipTo) + ' per item at ' + esc(ARA.loc(l.shipTo).name) + '</small>' : '') +
        '<small>' + allocation.buy + ' purchase · ' + allocation.own + ' own shelf · ' + allocation.moved + ' transfer</small>' +
        '<span class="or-wo">' + esc((l.wo ? 'WO #' + l.wo + ' · ' : '') + (l.unit || l.serial || 'No unit') + ' · ' + ((ARA.loc(l.shipTo) || {}).name || l.shipTo || 'Choose destination')) + '</span></span></button>' + (p.serialPricing ? '<button class="btn-o slim" type="button" data-unit="' + esc(l.id) + '">Choose / change unit</button>' : '') +
      (O.sources(l).length > 1 ? '<button class="btn-o slim or-src" type="button" data-sources="' + esc(l.id) + '">' + icon('marker') + 'Compare sources</button>' : '') +
      '<div class="or-line-foot">' + step + '<b class="or-line-total">' + money(p.price * allocation.buy) + '</b>' +
        '<button class="or-trash" type="button" data-remove="' + esc(l.id) + '" aria-label="Remove ' + esc(p.name) + '">' + icon('trash') + '</button></div>' +
    '</div>';
  }
  function body() {
    var g = groups();
    if (!g.length) {
      return '<div class="empty or-empty"><span class="empty-ico neutral">' + icon('shopping-cart') + '</span><b>Your cart is empty</b>' +
        '<p>Add parts from the catalog or from search. Parts you order for a work order keep its number.</p>' +
        '<div class="or-empty-btns"><button class="btn-k" type="button" data-go="suppliers">Browse catalog</button>' +
        '<button class="btn-o" type="button" data-go="search">Search parts</button></div></div>';
    }
    var n = ARA.cartCount();
    return review() + '<p class="meta-line"><span><b>' + n + ' item' + (n === 1 ? '' : 's') + '</b> from ' + g.length + ' supplier' + (g.length === 1 ? '' : 's') + '</span></p>' +
      g.map(function (s) {
        return UI.overline(s.name) +
          '<div class="list or-group">' + s.lines.map(line).join('') +
          '<div class="or-subtotal"><span>Purchase subtotal, ' + esc(s.name) + '</span><b>' + money(sum(s.lines)) + '</b></div></div>';
      }).join('') +
      UI.overline('Summary') +
      '<div class="list totals">' + g.map(function (s) {
        return '<div class="kv-row"><span>' + esc(s.name) + '</span><span class="v">' + money(sum(s.lines)) + '</span></div>';
      }).join('') + (function () { var sh = O.internalShare(ARA.state.cart); return '<div class="kv-row"><span>From your branch shelves</span><span class="v">' + sh.internal + ' of ' + sh.items + ' item' + (sh.items === 1 ? '' : 's') + '</span></div>'; })() +
      '<div class="kv-row grand"><span>Estimated purchase total</span><span class="v">' + money(sum(ARA.state.cart)) + '</span></div></div>' +
      '<p class="or-note">Tax and freight are added by the supplier.</p>' +
      '<div class="or-perm">' + icon('shield-check') + '<p><b>You can approve your own orders.</b> Checkout sends them straight to the supplier.' +
        ' Each work order keeps its own line and destination.' + '</p></div>';
  }
  function review() {
    var issues = ARA.tx.issues(ARA.state.cart);
    if (!issues.length) return '';
    return UI.overline('Review before checkout') + '<div class="list" role="status">' + issues.map(function(i) {
      var l = ARA.tx.line(i.lineId), pt = l && ARA.part(l.pn), id = esc(i.lineId || '');
      return '<div class="or-notebox"><p><b>' + esc(i.pn || '') + ' · ' + esc(i.title || i.kind) + '</b><br>' + esc(i.text || '') + '</p>' +
      (pt && pt.supersededBy ? '<button class="btn-o slim" data-replace="' + id + '">Use replacement</button>' : '') +
      (pt && pt.serialPricing ? '<button class="btn-o slim" data-unit="' + id + '">Choose unit</button>' : '') +
      (l ? '<button class="btn-o slim" data-destination="' + id + '">Review destination</button><button class="btn-o slim" data-ack="' + id + '">Accept backorder</button><button class="btn-o slim" data-remove="' + id + '">Remove line</button>' : '') + '</div>';
    }).join('') + '</div>';
  }
  function pickUnit(id) {
    var l = ARA.tx.line(id), pt = l && ARA.part(l.pn); if (!pt) return;
    IOS.actionSheet({title:'Choose unit for this line',message:'The selected serial is saved with this draft line.',actions:ARA.assets().filter(function(a){return a.model === pt.machine;}).map(function(a){return {label:a.equip + ' · ' + a.serial,handler:function(){ l.unit=a.equip; l.serial=a.serial; ARA.save(); render(); }};}).concat([{label:'Cancel',style:'cancel'}])});
  }
  // V4: shelf transfers against the supplier purchase, in the destination's currency
  function sources(id) {
    var l = ARA.tx.line(id), p = l && ARA.part(l.pn);
    if (!p) return;
    var opts = O.sources(l), dest = ARA.loc(l.shipTo), fx = O.foreign(l.shipTo);
    sheet = IOS.sheet(el.querySelector('#layer'),
      '<div class="sheet-hd"><h2 id="src-t">Compare sources</h2><p>' + l.qty + ' × ' + esc(p.name) + ' to ' + esc(dest.name) + (fx ? '. Amounts in ' + esc(dest.currencyName) + '; orders settle in USD.' : '.') + '</p>' +
        '<button class="close" type="button" aria-label="Close" data-x>' + icon('cross-small') + '</button></div>' +
      '<div class="src-list scrollable" role="radiogroup" aria-label="Sources">' + opts.map(function (o) {
        return '<button class="src-row' + (o.recommended ? ' best' : '') + '" type="button" role="radio" aria-checked="' + o.current + '" data-src="' + esc(o.key) + '">' +
          '<span class="ck" aria-hidden="true">' + icon('check') + '</span>' +
          '<span class="main"><b>' + esc(o.label) + '</b><small>' + esc(o.note) + '</small>' +
            '<small class="src-when">Arrives ' + esc(o.arriveText) + (o.meets ? '' : ', after the work order is due') + '</small>' + (o.recommended ? '<span class="chip success">Lowest cost</span>' : '') + '</span>' +
          '<span class="end"><b>' + O.money(o.costUSD, l.shipTo) + '</b>' + (fx ? '<small>' + money(o.costUSD) + '</small>' : '') + '</span></button>';
      }).join('') + '</div>' +
      '<p class="src-note">Transfers keep ' + ((ARA.data.routing || {}).keepOnShelf || 0) + ' on each branch shelf. Cost is the purchase plus freight' + (fx ? ', customs broker and import' : '') + '.</p>',
      { label: 'src-t', onClose: function () { sheet = null; } });
  }
  function useSource(id, key) {
    var o = O.useSource(ARA.tx.line(id), key), done = function () { render(); if (o) ARA.toast(o.label + ': ' + O.money(o.costUSD, ARA.tx.line(id).shipTo), 'marker'); };
    if (sheet) sheet.close().then(done); else done();
  }
  var srcLine = null;
  function bar() {
    if (!ARA.state.cart.length) return '';
    return UI.bottomBar('<div class="or-bar-sum"><small>Estimated purchase total</small><b>' + money(sum(ARA.state.cart)) + '</b></div>' +
      '<button class="btn primary or-cta" type="button" data-checkout>Checkout</button>');
  }

  el.innerHTML = '<section class="view screen or-cart">' + UI.nav({ back: 'Back', title: 'Cart', right: '<button class="plate" type="button" data-tools aria-label="Cart actions">' + icon('share') + '</button>' }) +
    '<div class="pane" id="or-pane"></div><div id="or-bar"></div>' +
    '<div class="or-undo" id="or-undo" role="status" aria-live="polite" hidden></div></section><div class="layer" id="layer"></div>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });
  var pane = el.querySelector('#or-pane'), barEl = el.querySelector('#or-bar'), undoEl = el.querySelector('#or-undo');

  function render() {
    var top = pane.scrollTop;
    pane.innerHTML = body();
    pane.classList.toggle('with-bar', !!ARA.state.cart.length);
    barEl.innerHTML = bar();
    barEl.style.display = ARA.state.cart.length ? 'contents' : 'none';
    pane.scrollTop = top;
    undoEl.classList.toggle('over-bar', !!ARA.state.cart.length);
    el.querySelector('[data-tools]').hidden = !ARA.state.cart.length;
  }
  function tools() {
    var n = ARA.cartCount();
    IOS.actionSheet({
      title: 'Cart actions',
      message: n + ' item' + (n === 1 ? '' : 's') + ' · ' + money(sum(ARA.state.cart)),
      actions: [
        { label: 'Save as Shopping List', handler: function () {
          var lines = ARA.state.cart.map(function (l) { return { pn: l.pn, qty: l.qty }; });
          var first = ARA.part(lines[0].pn) || {}, id = 'sl-cart-' + (ARA.lists().length + 1);
          ARA.lists().unshift({ id: id, name: 'Saved cart, ' + lines.length + ' line' + (lines.length === 1 ? '' : 's'), description: 'Saved from the cart by Sarah Martinez.', tag: 'Repair', machine: first.machine || null, items: lines, updatedBy: 'Sarah Martinez', updatedAt: 'Today' });
          ARA.saveLists();
          ARA.toast('Saved as a shopping list', 'list');
          ARA.go('list', { id: id });
        } },
        { label: 'Share cart snapshot', handler: function () { var url = ARA.tx.shareCart(ARA.state.cart); IOS.actionSheet({title:'Read-only draft snapshot',message:'Anyone with this portable link can review a copy and explicitly import it. It does not synchronize carts.',actions:[{label:'Download snapshot link',handler:function(){ ARA.tx.download('cart-snapshot.txt',url,'text/plain'); }},{label:'Cancel',style:'cancel'}]}); } },
        { label: 'Export as CSV', handler: function () { try { ARA.tx.download('cart.csv',ARA.tx.exportCSV(ARA.state.cart),'text/csv'); ARA.toast('CSV download started','download'); } catch(err) { ARA.toast(err.message,'exclamation'); } } },
        { label: 'Cancel', style: 'cancel' },
      ],
    });
  }
  function hideUndo() { clearTimeout(undoTimer); undoEl.hidden = true; removed = null; }
  function remove(id) {
    var i = ARA.state.cart.findIndex(function (l) { return l.id === id; });
    if (i < 0) return;
    var row = pane.querySelector('[data-line="' + id + '"]');
    removed = { line: ARA.state.cart[i], index: i };
    ARA.state.cart.splice(i, 1);
    ARA.save();
    var go = function () {
      render();
      undoEl.innerHTML = '<span>Removed ' + esc((ARA.part(removed.line.pn) || {}).name || removed.line.pn) + '</span><button type="button" data-undo>Undo</button>';
      undoEl.hidden = false;
      clearTimeout(undoTimer);
      undoTimer = setTimeout(hideUndo, 5000);
    };
    if (row) ARA.animate(row, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(-24px)' }], { duration: 220 }).then(go); else go();
  }
  function step(btn) {
    var id = btn.closest('[data-line]').dataset.line, l = ARA.tx.line(id);
    if (!l) return;
    l.qty = Math.max(1, l.qty + (+btn.dataset.step));
    ARA.save();
    render();
  }

  el.addEventListener('click', function (e) {
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('button');
    if (!t || t.disabled || t.closest('[inert]')) return;
    if (t.dataset.sources) { srcLine = t.dataset.sources; sources(srcLine); return; }
    if (t.dataset.src && srcLine) { useSource(srcLine, t.dataset.src); return; }
    if (t.hasAttribute('data-x') && sheet) { sheet.close(); return; }
    if (t.dataset.unit) { pickUnit(t.dataset.unit); return; }
    if (t.dataset.replace) { var r=ARA.tx.line(t.dataset.replace); r.pn=ARA.part(r.pn).supersededBy; r.backorderAccepted=false; ARA.save(); render(); return; }
    if (t.dataset.ack) { var a=ARA.tx.line(t.dataset.ack); IOS.actionSheet({title:'Accept backorder?',message:'The current part may arrive after the requested date.',actions:[{label:'Accept backorder',handler:function(){a.backorderAccepted=true;ARA.save();render();}},{label:'Cancel',style:'cancel'}]}); return; }
    if (t.dataset.destination) { var d=ARA.tx.line(t.dataset.destination), expected=d.wo && ARA.tx.woBranch(d.wo), locations=d.wo ? ARA.data.locations.filter(function(loc){return loc.id===expected;}) : ARA.data.locations; IOS.actionSheet({title:d.wo ? 'Use work-order asset branch' : 'Destination for this line',message:d.wo ? 'Work-order demand must retain the asset branch.' : 'Choose where this unassigned demand is needed.',actions:locations.map(function(loc){return {label:loc.name,handler:function(){d.shipTo=loc.id;ARA.save();render();}};}).concat([{label:'Cancel',style:'cancel'}])}); return; }
    if (t.hasAttribute('data-tools')) { tools(); return; }
    if (t.dataset.step) { step(t); return; }
    if (t.dataset.remove) { remove(t.dataset.remove); return; }
    if (t.hasAttribute('data-undo') && removed) { ARA.state.cart.splice(removed.index, 0, removed.line); ARA.save(); hideUndo(); render(); return; }
    if (t.hasAttribute('data-checkout')) { if (ARA.tx.issues(ARA.state.cart).length) { ARA.toast('Resolve the draft issues above before checkout','exclamation'); pane.scrollTop=0; } else ARA.go('checkout', null, 'modal'); }
  });
  render();
  if (p && p.import) { try { var snapshot = ARA.tx.readSnapshot(p.import); IOS.actionSheet({title:'Import draft snapshot?',message:snapshot.length + ' lines. This is a read-only copy, not a shared live cart. Current availability and serials require review.',actions:[{label:'Import draft',handler:function(){ARA.tx.importCart(p.import);history.replaceState(null,'','#/cart');render();}},{label:'Cancel',style:'cancel',handler:function(){history.replaceState(null,'','#/cart');}}]}); } catch(err) { ARA.toast(err.message,'exclamation'); } }
  if (p && p.tools && ARA.state.cart.length) tools();
  if (p && p.sources && ARA.state.cart.length) { srcLine = ARA.state.cart[0].id; sources(srcLine); }
  return function () { clearTimeout(undoTimer); };
};
