/* Approvals (B5, legacy mobile 29, web 44 to 46). Section root: Pending, Approved and Returned with counts.
   Pending orders are iOS/ApprovalCard (as on Home: "Needs approval" pill, Order #, amount, machine, lines,
   submitted by, Review and Approve). Approve here signs off in place and places the PO.
   No pending orders: "All caught up". Approved and Returned rows open the read-only approval.
   State: #/approvals?filter=Pending|Approved|Returned */
ARA.views.approvals = function (el, p) {
  var D = ARA.data, esc = ARA.esc, icon = ARA.icon, UI = ARA.ui, W = ARA.work;
  var TABS = ['Pending', 'Approved', 'Returned'];
  var filter = TABS.indexOf(p.filter) >= 0 ? p.filter : 'Pending', busy = {};

  function list(f) {
    return D.approvals.filter(function (a) { var s = W.apprState(a); return f === 'Pending' ? s === 'pending' : f === 'Approved' ? s === 'approved' : s === 'returned'; });
  }
  function card(a) {
    var w = ARA.wo(a.wo);
    // 1016 (review F03, F06): branch and the reason for sign-off on every card; 1019: every card offers Review and Approve
    var branch = (ARA.loc(a.shipTo) || {}).name || '';
    return '<article class="card ap-card" data-order="' + a.order + '" aria-label="Order #' + a.order + ', ' + esc(branch) + ', needs approval">' +
      '<div class="appr-top"><span class="pill">Needs approval</span><span class="when">' + esc(a.when) + icon('clock') + '</span></div>' +
      '<div class="appr-title"><b>Order #' + a.order + '</b><b>' + ARA.money(a.amount) + '</b></div>' +
      (a.why ? '<p class="appr-why"><span class="chip warning">' + esc(a.why.label) + '</span></p>' : '') +
      '<p class="ap-meta">' + esc(a.machine) + (w ? ' · ' + esc(w.equip) : '') + ', ' + a.lines + ' lines<br>' + esc(a.by) + ' · ' + esc(branch) + ' · Need by ' + esc(a.needBy) + '</p>' +
      '<div class="appr-actions"><button class="btn-o" type="button" data-go="approval" data-id="' + a.order + '">Review</button><button class="btn-k" type="button" data-approve="' + a.order + '">Approve</button>' +
      '</div></article>';
  }
  function doneRow(a) {
    var s = W.apprState(a), po = W.poFor(a);
    var sub = s === 'approved' ? (po ? po.po + ' · ' + po.supplier : 'Approved') : 'Returned to ' + a.by + ': ' + ARA.state.returned[a.order].reason;
    return UI.row({ title: 'Order #' + a.order + ' · ' + ARA.money(a.amount), sub: a.machine + ' · ' + sub, end: UI.chip(s === 'approved' ? 'Approved' : 'Returned'), data: { go: 'approval', id: a.order } });
  }
  function body() {
    var l = list(filter);
    if (filter === 'Pending') {
      if (!l.length) return UI.empty({ icon: 'check', title: 'All caught up', text: 'No orders are waiting for your approval. New requests from your technicians land here.', action: list('Approved').length ? { label: 'See approved orders', attrs: ' data-pill="Approved"' } : null });
      return '<p class="meta-line"><span>Approve requests to place their orders</span><b>' + ARA.money(l.reduce(function (t, a) { return t + a.amount; }, 0)) + '</b></p><div class="ap-cards">' + l.map(card).join('') + '</div>';
    }
    if (!l.length) return UI.empty({ icon: filter === 'Approved' ? 'shopping-cart-check' : 'undo', tone: 'neutral', title: 'Nothing ' + filter.toLowerCase() + ' yet', text: filter === 'Approved' ? 'Orders you approve show here with their purchase order.' : 'Orders you send back to a technician show here with your reason.' });
    return '<div class="list">' + l.map(doneRow).join('') + '</div>';
  }
  function pills() { return UI.pills('Approval status', TABS.map(function (t) { return [t, t, list(t).length]; }), filter); }
  function render() {
    el.querySelector('#ap-pills').innerHTML = pills();
    el.querySelector('#ap-body').innerHTML = body();
  }

  el.innerHTML =
    '<section class="view screen">' +
      UI.nav({ back: 'Home', title: 'Approvals', large: true, below: '<div id="ap-pills">' + pills() + '</div>' }) +
      '<div class="pane"><div id="ap-body">' + body() + '</div></div>' +
    '</section>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });

  function approve(btn) {
    var a = ARA.approval(btn.dataset.approve), c = btn.closest('.ap-card');
    if (!a || busy[a.order] || W.apprState(a) !== 'pending') return;
    busy[a.order]=true;
    btn.innerHTML = ARA.activity();
    btn.setAttribute('aria-busy', 'true');
    c.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
    setTimeout(function () {
      if (W.apprState(a) !== 'pending') { delete busy[a.order]; render(); return; }
      var w=ARA.wo(a.wo), unit=w && ARA.asset(w.equip), made;
      try {
        made=ARA.tx.fulfill(a.items.map(function(i){return {id:'approval-'+a.order+'-'+i.pn,pn:i.pn,qty:i.qty,wo:a.wo,unit:unit && unit.equip,serial:unit && unit.serial,shipTo:a.shipTo,backorderAccepted:false};}),{shipTo:a.shipTo,needBy:a.needBy,wo:a.wo,from:'approval',idempotencyKey:'approval:'+a.order});
      } catch(err) { delete busy[a.order]; render(); ARA.toast('Request remains pending. Review it: '+err.message,'exclamation'); return; }
      ARA.state.approved[a.order] = true; ARA.save(); delete busy[a.order];
      ARA.toast('Approved. '+made.map(function(o){return o.po;}).join(', ')+' submitted.','check');
      ARA.animate(c, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-8px) scale(.96)' }], { duration: 260 }).then(render);
    }, ARA.reducedMotion ? 0 : 650);
  }

  el.addEventListener('click', function (e) {
    if (e.target.closest('[data-back]')) { ARA.back('home'); return; }
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('button');
    if (!t || t.disabled || t.closest('[inert]')) return;
    if (t.dataset.approve) { approve(t); return; }
    if (t.dataset.pill) { filter = t.dataset.pill; ARA.setParams(filter === 'Pending' ? null : { filter: filter }); render(); }
  });
};
