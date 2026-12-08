/* Checkout (B3, legacy web 23 and 24, mobile 21): a full-screen modal over the cart.
   Ship to (3 branches; the work order's branch when a line carries a WO), Needed by (required,
   nothing chosen at first so the validation branch can be shown), PO reference (auto-assigned),
   notes, order summary per supplier. Submit places 1 PO per supplier and replaces itself with Placed.
   Opened with ARA.go('checkout', null, 'modal'); Cancel is ARA.close('work-order?id=' + WOID).
   State: #/checkout */
ARA.views.checkout = function (el, p) {
  // 1208 (owner): checkout is for 1 work order's parts (#/checkout?wo=100094); Cancel returns to its Order parts
  p = p || {};
  var WOID = p.wo && ARA.wo(p.wo) ? p.wo : (ARA.currentWO() || {}).id;
  function woLines() { return ARA.woLines(WOID); }
  function total() { return woLines().reduce(function (t, l) { var pt = ARA.part(l.pn); return t + (pt ? pt.price * ARA.tx.alloc(l).buy : 0); }, 0); }
  var UI = ARA.ui, D = ARA.data, esc = ARA.esc, icon = ARA.icon, money = ARA.money;
  var NEED = [
    ['standard', 'Standard', '3 to 5 business days', 'Standard, 3 to 5 business days'],
    ['next', 'Next day', ARA.tx.short(ARA.tx.window('next')[0]) + ', expedited freight', 'Next day, ' + ARA.tx.short(ARA.tx.window('next')[0])],
    ['date', 'Pick date', 'Choose a calendar date', 'Selected date'],
  ];
  // a work order's branch: its unit's location in the machine records
  function woBranch(id) {
    var w = ARA.wo(id), name = null;
    if (!w) return null;
    Object.keys(D.machines).forEach(function (k) { D.machines[k].units.forEach(function (u) { if (u.equip === w.equip) name = u.location; }); });
    var l = D.locations.find(function (x) { return x.name === name; });
    return l ? l.id : null;
  }
  ARA.tx.normalizeCart();
  var cart = woLines();
  if (cart.length && ARA.tx.issues(cart).length) {
    el.innerHTML='<section class="view screen">'+UI.nav({close:'Cancel',title:'Review draft'})+'<div class="pane">'+UI.empty({icon:'exclamation',title:'Review before checkout',text:'Resolve the part, unit, availability or destination issues on this work order.',action:{label:'Review order',attrs:' data-go="cart" data-wo="'+esc(WOID||'')+'"'}})+'</div></section>';
    ARA.chrome({status:'dark',indicator:'dark'}); el.addEventListener('click',ARA.kitClick); return;
  }
  var unbound = cart.filter(function(l){return !l.wo;});
  var destinations = cart.map(function(l){return l.shipTo;}).filter(function(x,i,a){return a.indexOf(x)===i;});
  var unboundDestinations=unbound.map(function(l){return l.shipTo;}).filter(function(x,i,a){return a.indexOf(x)===i;});
  var ship = unboundDestinations.length === 1 ? unboundDestinations[0] : null, need = null, busy = false;

  // Mirror fulfillment grouping, using only the vendor portion for purchase charges.
  function groups() {
    var list=[], by={};
    function add(line,kind,source,qty) {
      if (!qty) return;
      var supplier=kind === 'purchase' ? ARA.supplierOf(line.pn).name : kind === 'pick' ? 'Local shelf pick' : 'Branch transfer';
      var key=[kind,supplier,source || '',line.shipTo,line.wo || ''].join('|');
      if (!by[key]) { by[key]={kind:kind,name:supplier,source:source,shipTo:line.shipTo,wo:line.wo,lines:[]}; list.push(by[key]); }
      by[key].lines.push({line:line,qty:qty});
    }
    cart.forEach(function(l){var allocation=ARA.tx.alloc(l);add(l,'purchase',null,allocation.buy);Object.keys(allocation.from).forEach(function(branch){add(l,branch === l.shipTo ? 'pick' : 'transfer',branch,allocation.from[branch]);});});
    return list;
  }
  var g=groups();
  function purchaseCount() { return g.filter(function(s){return s.kind==='purchase';}).length; }
  function summary() {
    return g.map(function(s){
      var purchase=s.kind==='purchase', sub=s.lines.reduce(function(total,portion){return total+(purchase ? ARA.part(portion.line.pn).price*portion.qty : 0);},0);
      var destination=(ARA.loc(s.shipTo)||{}).name || s.shipTo;
      var route=(s.source ? ((ARA.loc(s.source)||{}).name || s.source) + ' → ' : '') + destination;
      return '<div class="list or-sum"><div class="or-sum-head"><b>'+esc(s.name)+'</b><span>'+ (purchase ? 'Purchase draft' : 'No purchase charge') +'</span></div><p class="or-note">'+esc(route + (s.wo ? ' · WO #'+s.wo : ''))+'</p>'+
      s.lines.map(function(portion){var l=portion.line,p=ARA.part(l.pn);return '<div class="or-sum-row"><span><b>'+esc(p.name)+'</b><small>'+esc(p.pn+' · '+(l.unit || 'No unit')+(l.serial ? ' · '+l.serial : ''))+'</small><small>'+portion.qty+(purchase ? ' × '+money(p.price)+' · supplier purchase' : s.kind==='pick' ? ' from own shelf at destination' : ' transferred from source shelf')+'</small></span><span class="v">'+(purchase ? money(p.price*portion.qty) : money(0))+'</span></div>';}).join('')+
      '<div class="or-subtotal"><span>'+(purchase ? 'Purchase subtotal' : 'Purchase charge')+'</span><b>'+money(sub)+'</b></div></div>';
    }).join('')+'<div class="list totals or-grand"><div class="kv-row grand"><span>Estimated purchase total</span><span class="v">'+money(total())+'</span></div></div>';
  }
  function poReference() { var count=purchaseCount();return count ? count+' purchase order'+(count===1 ? '' : 's')+' · references assigned on submit' : 'No purchase order · filled from branch stock'; }
  function refreshSummary() {
    g=groups();
    el.querySelector('#or-summary').innerHTML=summary();
    el.querySelector('#or-reference').textContent=poReference();
    el.querySelector('#or-purchase-total').textContent=money(total());
    el.querySelector('#or-record-count').textContent=g.length+' order'+(g.length===1 ? '' : 's');
  }

  function ctaLabel() { return 'Submit order' + (g.length > 1 ? 's' : ''); }
  function opt(kind, id, title, sub, on) {
    return '<button class="opt" type="button" role="radio" aria-checked="' + on + '" data-' + kind + '="' + id + '"><span class="main"><b>' + esc(title) + '</b><small>' + esc(sub) + '</small></span>' + icon('check', 'tick') + '</button>';
  }
  function form() {
    if (!cart.length) {
      return '<div class="empty"><span class="empty-ico neutral">' + icon('shopping-cart') + '</span><b>Nothing to check out</b><p>No parts are waiting to order on this work order.</p>' +
        '<button class="btn-o slim" type="button" data-close>Back</button></div>';
    }
    var woLines = cart.some(function (l) { return l.wo; });
    return (woLines ? '<p class="or-hint">' + icon('clipboard-list') + 'Work-order items ship to their unit’s branch.</p>' : '') +
      UI.overline(woLines ? 'Ship other items to' : 'Ship to') +
      '<div class="opt-group" role="radiogroup" aria-label="Ship to">' + D.locations.map(function (l) {
        return opt('ship', l.id, l.name, l.address, l.id === ship).replace('type="button"', 'type="button"' + (unbound.length ? '' : ' disabled aria-disabled="true"'));
      }).join('') + '</div>' +
      UI.overline('Needed by') +
      '<div class="opt-group" id="or-need" role="radiogroup" aria-label="Needed by" aria-required="true" aria-describedby="or-need-err">' + NEED.map(function (n) {
        return opt('need', n[0], n[1], n[2], n[0] === need);
      }).join('') + '</div>' +
      // 1017: an iOS calendar in a sheet (ui/datepicker.js), not the browser's date popup; #or-picked keeps the ISO value
      '<div id="or-picked-row"' + (need === 'date' ? '' : ' hidden') + '><label class="form-lbl" for="or-picked-btn">Needed by date</label>' +
        '<button type="button" class="field date-field" id="or-picked-btn" aria-haspopup="dialog" aria-describedby="or-need-err"' + (need === 'date' ? '' : ' disabled') + '><span class="df-val" id="or-picked-txt">Choose a date</span>' + icon('calendar') + '</button>' +
        '<input type="hidden" id="or-picked" value="" data-min="' + esc(ARA.tx.iso(ARA.tx.window('next')[0])) + '"></div><p class="field-err" id="or-need-err" role="alert" hidden>Choose when you need the parts.</p>' +
      UI.overline('Purchase order') +
      UI.kv([['PO reference', '<span class="or-auto" id="or-reference">'+esc(poReference())+'</span>'], ['Assigned', 'Automatically on submit']]) +
      '<label class="form-lbl" for="or-notes">Notes for the supplier (optional)</label>' +
      '<div class="field area"><textarea id="or-notes" rows="3" placeholder="Dock hours, contact on site"></textarea></div>' +
      UI.overline('Order summary') +
      '<div id="or-summary">'+summary()+'</div>' +
      '<p class="or-note">' + 'Orders are split by supplier, destination and work order. ' + 'Tax and freight are added by the supplier.</p>';
  }

  el.innerHTML = '<section class="view screen or-checkout">' + UI.nav({ close: 'Cancel', title: 'Checkout · #' + esc(WOID || ''), right: '' }) +
    '<div class="pane' + (cart.length ? ' with-bar' : '') + '" id="or-pane">' + form() + '</div>' +
    (cart.length ? UI.bottomBar('<div class="or-bar-sum"><small id="or-record-count">'+g.length+' order'+(g.length===1 ? '' : 's')+'</small><b id="or-purchase-total">'+money(total())+'</b></div>' +
      '<button class="btn primary or-cta" type="button" data-submit>' + ctaLabel() + '</button>') : '') +
    '</section><div class="layer" id="layer"></div>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });

  function choose(btn, kind) {
    if (busy) return;
    btn.parentNode.querySelectorAll('.opt').forEach(function (b) { b.setAttribute('aria-checked', String(b === btn)); });
    ARA.animate(btn.querySelector('.tick'), [{ transform: 'scale(0.4)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 420, easing: ARA.SPRING, fill: 'none' });
    if (kind === 'ship') { if (!unbound.length) return; ship = btn.dataset.ship; unbound.forEach(function(l){l.shipTo=ship;}); ARA.save(); refreshSummary(); }
    else {
      need = btn.dataset.need;
      el.querySelector('#or-picked-btn').disabled = need !== 'date'; el.querySelector('#or-picked-row').hidden = need !== 'date';
      if (need === 'date') el.querySelector('#or-picked-btn').focus();
      el.querySelector('#or-need').classList.remove('invalid');
      el.querySelector('#or-need-err').hidden = true;
      el.querySelector('#or-picked-row .field').classList.remove('invalid');
      el.querySelector('#or-picked-btn').setAttribute('aria-invalid', 'false');
    }
  }
  function submit(btn) {
    if (busy) return;
    var picked = el.querySelector('#or-picked').value;
    var problem = ARA.tx.guard(cart,need,picked);
    if (problem) {
      el.querySelector('#or-need-err').textContent = problem;
      el.querySelector('#or-need-err').hidden = false;
      // the field at fault carries the error outline: the date field when the date is missing, else the options
      var dateBad = need === 'date' && !picked;
      el.querySelector('#or-picked-row .field').classList.toggle('invalid', dateBad);
      el.querySelector('#or-picked-btn').setAttribute('aria-invalid', String(dateBad));
      el.querySelector('#or-need').classList.toggle('invalid', !dateBad);
      return;
    }
    try { ARA.tx.validate(cart); } catch(err) { ARA.toast(err.message,'exclamation'); ARA.close('work-order?id=' + WOID); return; }
    busy = true;
    btn.setAttribute('aria-busy', 'true');
    btn.innerHTML = ARA.activity() + '<span>Submitting</span>';
    var label = NEED.find(function (n) { return n[0] === need; })[3];
    var note = el.querySelector('#or-notes').value.trim();
    setTimeout(function () {
      try {
        var problem = ARA.tx.guard(woLines(),need,picked);
        if (problem) throw new Error(problem);
        var mine = woLines(), made = ARA.tx.fulfill(mine.slice(), { shipTo: ship, needBy: need === 'date' ? picked : label, need: need, picked: picked, note: note, from: 'cart' });
        // only this work order's lines were ordered; any other work order keeps its own
        ARA.state.cart = ARA.state.cart.filter(function (l) { return mine.indexOf(l) < 0; });
        ARA.save();
        ARA.replace('placed', 'fade', { po: made.map(function (o) { return o.po || o.id; }).join(',') });
      } catch(err) {
        busy=false; btn.removeAttribute('aria-busy'); btn.textContent=ctaLabel();
        el.querySelector('#or-need-err').textContent=err.message; el.querySelector('#or-need-err').hidden=false;
        ARA.toast('Draft retained. Review the issue before submitting again.','exclamation');
      }
    }, 700);
  }
  // the date: picked in the iOS calendar sheet; a chosen date clears the date error at once
  function pickDate() {
    var hid = el.querySelector('#or-picked');
    ARA.ui.datePicker(el.querySelector('#layer'), { value: hid.value, min: hid.dataset.min, title: 'Needed by', onPick: function (v) {
      hid.value = v;
      el.querySelector('#or-picked-txt').textContent = ARA.ui.dateLabel(v);
      el.querySelector('#or-picked-btn').classList.add('set');
      el.querySelector('#or-picked-row .field').classList.remove('invalid');
      el.querySelector('#or-picked-btn').setAttribute('aria-invalid', 'false');
      el.querySelector('#or-need-err').hidden = true;
      el.querySelector('#or-picked-btn').focus({ preventScroll: true });
    } });
  }
  el.addEventListener('click', function (e) {
    var c = e.target.closest('[data-close]');
    if (c && !c.closest('[inert]')) { if (!busy) ARA.close('work-order?id=' + WOID); return; }
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('button');
    if (!t || t.disabled || t.closest('[inert]')) return;
    if (t.dataset.ship) { choose(t, 'ship'); return; }
    if (t.dataset.need) { choose(t, 'need'); return; }
    if (t.id === 'or-picked-btn') { pickDate(); return; }
    if (t.hasAttribute('data-submit')) submit(t);
  });
};
