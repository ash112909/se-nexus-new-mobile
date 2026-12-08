/* Approval detail (B5, legacy mobile 29 to 37, web 44 and 45). The technician's parts request as Sarah
   signs it off: order, amount, requester, work order, unit, need-by date, ship-to, requester note, line
   items with line totals, total. Approve places the PO and shows the success state on this screen
   (View order, Next approval). Return to technician opens a sheet with a required reason.
   Approved and returned requests are read only.
   State: #/approval?id=100094  #/approval?id=100118&sheet=return */
ARA.views.approval = function (el, p) {
  var D = ARA.data, esc = ARA.esc, icon = ARA.icon, UI = ARA.ui, W = ARA.work;
  var a = ARA.approval(p.id);
  if (!a) {
    el.innerHTML = '<section class="view screen">' + UI.nav({ back: 'Approvals', title: 'Approval' }) + '<div class="pane">' +
      UI.empty({ icon: 'exclamation', tone: 'warning', title: 'Approval not found', text: 'This request may have been withdrawn.', action: { label: 'All approvals', attrs: ' data-go="approvals"' } }) + '</div></section>';
    ARA.chrome({ status: 'dark', indicator: 'dark' });
    el.addEventListener('click', function (e) { if (e.target.closest('[data-back]')) { ARA.back('approvals'); return; } ARA.kitClick(e); });
    return;
  }
  var w = ARA.wo(a.wo) || {}, unit = W.unit(w.equip) || {}, ship = ARA.loc(a.shipTo);
  var REASONS = ['Wrong part', 'Quantity too high', 'Use stock on shelf', 'Other'];
  var justApproved = false, sheet = null, busy = false, backorderAccepted = false;

  function lines() {
    return '<div class="list">' + a.items.map(function (it) {
      var pt = ARA.part(it.pn);
      return '<button class="row part-row" type="button" data-go="part" data-pn="' + pt.pn + '">' + UI.thumb() +
        '<span class="main"><b>' + esc(pt.name) + '</b><small>' + esc(pt.pn) + '</small><small>' + it.qty + ' × ' + ARA.money(pt.price) + '</small></span>' +
        '<span class="end"><b>' + ARA.money(pt.price * it.qty) + '</b>' + UI.stock(pt) + '</span></button>';
    }).join('') + '</div>';
  }
  function total() { return a.items.reduce(function (t, it) { return t + ARA.part(it.pn).price * it.qty; }, 0); }
  function success(po) {
    var next = ARA.pendingApprovals()[0];
    return '<div class="ap-done" role="status">' +
      '<span class="ap-done-ico">' + icon('check') + '</span>' +
      '<h2>Approved</h2>' +
      '<p>' + (po ? '<b>' + po.po + '</b> sent to ' + esc(po.supplier) + ' for ' + ARA.money(po.total) + '.' : 'Order placed.') + '<br>' + esc(a.by) + ' can be informed separately about work order #' + a.wo + '.</p>' +
      '<div class="ap-done-btns">' + (po ? '<button class="btn secondary" type="button" data-go="order" data-po="' + po.po + '">View order</button>' : '') +
        '<button class="btn primary" type="button" data-next>' + (next ? 'Next approval' : 'Back to approvals') + '</button></div>' +
      (next ? '<p class="ap-next">Next: Order #' + next.order + ' · ' + esc(next.machine) + ' · ' + ARA.money(next.amount) + '</p>' : '<p class="ap-next">That was the last one. All caught up.</p>') +
    '</div>';
  }
  function render() {
    var s = W.apprState(a), po = W.poFor(a);
    var top = s === 'pending' ? '<span class="pill">Needs approval</span>' : UI.chip(s === 'approved' ? 'Approved' : 'Returned');
    var state = s === 'approved' && !justApproved ? UI.banner('<b>Approved.</b> ' + (po ? po.po + ' sent to ' + esc(po.supplier) + '. <button type="button" data-go="order" data-po="' + po.po + '">View order</button>' : 'Order placed.'), 'success', 'check')
      : s === 'returned' ? UI.banner('<b>Returned to ' + esc(a.by) + ':</b> ' + esc(ARA.state.returned[a.order].reason) + (ARA.state.returned[a.order].comment ? '. ' + esc(ARA.state.returned[a.order].comment) : ''), 'warning', 'undo') : '';
    el.innerHTML =
      '<section class="view screen">' +
        UI.nav({ back: 'Approvals', title: 'Order #' + a.order }) +
        '<div class="pane' + (s === 'pending' ? ' with-bar' : '') + '">' +
          (justApproved ? success(po) : '') +
          ARA.recallNote((ARA.wo(a.wo) || {}).equip, a.items) +
          '<div class="ap-head"><div class="appr-top">' + top + '<span class="when">' + esc(a.when) + icon('clock') + '</span></div>' +
            '<p class="ap-amount">' + ARA.money(a.amount) + '</p>' +
            '<p class="h-sub">' + a.lines + ' lines from ' + esc(a.supplier) + ' · Submitted by ' + esc(a.by) + '</p></div>' +
          state +
          (a.note ? '<figure class="ap-note"><span class="ap-av" aria-hidden="true">' + esc(a.by.split(' ').map(function (w) { return w[0]; }).join('').slice(0, 2)) + '</span>' +
          '<div class="ap-msg"><figcaption><b>' + esc(a.by) + '</b> · Technician · ' + esc(a.when) + '</figcaption><blockquote class="ap-bubble">' + esc(a.note) + '</blockquote></div></figure>' : '') +
          UI.overline('Request') +
          UI.kv([['Work order', '<button type="button" data-go="work-order" data-id="' + a.wo + '">#' + a.wo + '</button>'], ['Machine', esc(a.machine)], ['Asset', esc(w.equip || 'Unknown') + (unit.serial ? ' · ' + esc(unit.serial) : '')],
            ['Needed by', esc(a.needBy)], ['Ship to', esc(ship ? ship.name : a.shipTo)]]) +
          (s === 'pending' && a.items.some(function(i){return (ARA.part(i.pn)||{}).stock === 'Backordered';}) ? '<div class="list"><button class="row" type="button" data-ap-backorder aria-pressed="' + backorderAccepted + '"><span class="main"><b>' + (backorderAccepted ? 'Backorder accepted' : 'Accept current backorder lead time') + '</b><small>Review the listed availability before approval.</small></span></button></div>' : '') +
          UI.overline('Line items', '<span class="muted ap-count">' + a.items.length + ' lines</span>') + lines() +
          '<div class="list totals"><div class="kv-row"><span>Subtotal</span><span class="v">' + ARA.money(total()) + '</span></div>' +
            '<div class="kv-row"><span>Shipping</span><span class="v">Per supplier quote</span></div>' +
            '<div class="kv-row grand"><span>Total</span><span class="v">' + ARA.money(total()) + '</span></div></div>' +
        '</div>' +
        (s === 'pending' ? UI.bottomBar('<button class="btn secondary" type="button" data-return>Return</button><button class="btn primary" type="button" data-approve>Approve</button>') : '') +
      '</section>' +
      '<div class="layer" id="layer"></div>';
  }

  function approve(btn) {
    if (busy || W.apprState(a) !== 'pending') return;
    busy=true;
    btn.innerHTML = ARA.activity() + 'Approving';
    btn.setAttribute('aria-busy', 'true');
    el.querySelector('[data-return]').disabled = true;
    setTimeout(function () {
      if (W.apprState(a) !== 'pending') { busy=false; render(); return; }
      try {
        ARA.tx.fulfill(a.items.map(function(i){return {id:'approval-'+a.order+'-'+i.pn,pn:i.pn,qty:i.qty,wo:a.wo,unit:unit.equip,serial:unit.serial,shipTo:a.shipTo,backorderAccepted:backorderAccepted};}),{shipTo:a.shipTo,needBy:a.needBy,wo:a.wo,from:'approval',idempotencyKey:'approval:'+a.order});
      } catch(err) { busy=false; render(); ARA.toast(err.message + ' — request remains pending. Review parts or return it for correction.','exclamation'); return; }
      ARA.state.approved[a.order] = true;
      busy=false;
      ARA.save();
      justApproved = true;
      render();
      var d = el.querySelector('.ap-done');
      ARA.animate(d.querySelector('.ap-done-ico'), [{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 520, easing: ARA.SPRING, fill: 'none' });
    }, ARA.reducedMotion ? 0 : 700);
  }

  function openReturn() {
    if (busy || W.apprState(a) !== 'pending') return;
    var pick = null;
    sheet = IOS.sheet(el.querySelector('#layer'),
      '<div class="sheet-hd"><h2 id="ret-title">Return to technician</h2><p>' + esc(a.by) + ' gets order #' + a.order + ' back with your reason.</p>' +
        '<button class="close" type="button" aria-label="Close" data-sheet-close>' + icon('cross-small') + '</button></div>' +
      '<div class="ret-body">' +
        '<h3 class="form-lbl" id="ret-lbl">Reason</h3>' +
        '<div class="ret-reasons" role="radiogroup" aria-labelledby="ret-lbl" aria-describedby="ret-err">' + REASONS.map(function (r) {
          return '<button type="button" class="ret-chip" role="radio" aria-checked="false" data-reason="' + esc(r) + '">' + esc(r) + '</button>';
        }).join('') + '</div>' +
        '<p class="field-err" id="ret-err" hidden>Choose a reason so ' + esc(a.by.split(' ')[0]) + ' knows what to change.</p>' +
        '<label class="form-lbl" for="ret-comment">Comment (optional)</label>' +
        '<div class="field area"><textarea id="ret-comment" rows="3" placeholder="For example: 2 filters are on the shelf in Austin"></textarea></div>' +
        '<div class="ret-btns"><button class="btn secondary" type="button" data-sheet-close>Cancel</button><button class="btn dark" type="button" data-send>Return order</button></div>' +
      '</div>',
      { label: 'ret-title', onClose: function () { sheet = null; } });
    // the sheet drags to dismiss; keep taps and typing inside it from starting a drag
    sheet.el.addEventListener('click', function (e) {
      var t = e.target.closest('button');
      if (!t) return;
      if (t.hasAttribute('data-sheet-close')) { sheet.close(); return; }
      if (t.dataset.reason) {
        pick = t.dataset.reason;
        sheet.el.querySelectorAll('[data-reason]').forEach(function (b) { b.setAttribute('aria-checked', String(b === t)); });
        sheet.el.querySelector('#ret-err').hidden = true;
        sheet.el.querySelector('.ret-reasons').classList.remove('invalid');
        return;
      }
      if (t.hasAttribute('data-send')) {
        if (!pick) { sheet.el.querySelector('#ret-err').hidden = false; sheet.el.querySelector('.ret-reasons').classList.add('invalid'); return; }
        if (busy || W.apprState(a) !== 'pending') return;
        ARA.state.returned[a.order] = { reason: pick, comment: sheet.el.querySelector('#ret-comment').value.trim() };
        ARA.save();
        sheet.close().then(function () { render(); ARA.toast('Returned to ' + a.by, 'undo'); });
      }
    });
  }

  render();
  ARA.chrome({ status: 'dark', indicator: 'dark' });
  el.addEventListener('click', function (e) {
    if (e.target.closest('.layer')) return;
    if (e.target.closest('[data-back]')) { ARA.back('approvals'); return; }
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('button');
    if (!t) return;
    if (t.hasAttribute('data-ap-backorder')) { if (!busy && W.apprState(a)==='pending') { backorderAccepted=!backorderAccepted; render(); } return; }
    if (t.hasAttribute('data-approve')) { approve(t); return; }
    if (t.hasAttribute('data-return')) { openReturn(); return; }
    if (t.hasAttribute('data-next')) {
      var next = ARA.pendingApprovals()[0];
      if (next) ARA.go('approval', { id: next.order }); else ARA.go('approvals', { filter: 'Pending' });
    }
  });
  if (p.sheet === 'return' && W.apprState(a) === 'pending') openReturn();
  return function () { if (sheet) sheet.close(); };
};
