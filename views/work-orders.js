/* Work Orders (B4, legacy mobile 27). Section root: large title, filter pills under the header plate,
   the chosen location in a sub line, 1 card row per work order. Cancelled ones sort last.
   Also defines ARA.work, the small status helpers shared by the work order and approval views
   (this file loads before work-order.js, wo-new.js, approvals.js and approval.js).
   State: #/work-orders?filter=All|Open|In progress|Awaiting approval|Done */
(function () {
  'use strict';
  var W = ARA.work = {};
  // the approval that belongs to a work order, if any
  W.approvalFor = function (woId) { return ARA.data.approvals.find(function (a) { return a.wo === woId; }); };
  // approval state: 'pending' | 'approved' | 'returned'
  W.apprState = function (a) { return ARA.state.approved[a.order] ? 'approved' : ARA.state.returned[a.order] ? 'returned' : 'pending'; };
  // the PO an approval created in this session (placeOrder with from: 'approval')
  W.poFor = function (a) { return ARA.state.placed.find(function (o) { return o.from === 'approval' && o.wo === a.wo; }); };
  // status shown for a work order, after what Sarah did in this session
  W.status = function (w) {
    if (ARA.state.cancelled[w.id]) return 'Cancelled';
    var a = W.approvalFor(w.id);
    if (a && w.status === 'Awaiting approval') { var s = W.apprState(a); if (s === 'approved') return 'In progress'; if (s === 'returned') return 'Open'; }
    return w.status;
  };
  W.machineKey = function (w) { return Object.keys(ARA.data.machines).find(function (k) { return ARA.data.machines[k].name === w.machine; }); };
  W.unit = function (equip) {
    var u = null;
    Object.keys(ARA.data.machines).forEach(function (k) { ARA.data.machines[k].units.forEach(function (x) { if (x.equip === equip) u = x; }); });
    return u;
  };
  // work order list for the chosen location, cancelled last
  W.list = function () {
    var l = ARA.workOrders().slice();
    return l.filter(function (w) { return !ARA.state.cancelled[w.id]; }).concat(l.filter(function (w) { return ARA.state.cancelled[w.id]; }));
  };
  W.FILTERS = ['All', 'Open', 'In progress', 'Awaiting approval', 'Done'];
  W.priority = function (p) { return '<span class="wo-pri p-' + p.toLowerCase() + '">' + ARA.esc(p) + '</span>'; };
})();

ARA.views['work-orders'] = function (el, p) {
  var esc = ARA.esc, icon = ARA.icon, UI = ARA.ui, W = ARA.work;
  var filter = W.FILTERS.indexOf(p.filter) >= 0 ? p.filter : 'All';

  function count(f) { return W.list().filter(function (w) { return f === 'All' || W.status(w) === f; }).length; }
  function rows() {
    var list = W.list().filter(function (w) { return filter === 'All' || W.status(w) === filter; });
    if (!list.length) return UI.empty({ icon: 'clipboard-list', tone: 'neutral', title: 'No ' + filter.toLowerCase() + ' work orders', text: 'Nothing matches this filter at ' + ARA.locationLabel().name + '.', action: { label: 'Show all', attrs: ' data-pill="All"' } });
    return '<div class="list wo-list">' + list.map(function (w) {
      var st = W.status(w), off = st === 'Cancelled';
      return '<button class="row wo-row' + (off ? ' cancelled' : '') + '" type="button" data-go="work-order" data-id="' + w.id + '">' +
        '<span class="main"><span class="wo-top"><b class="wo-id">#' + w.id + '</b>' + UI.chip(st) + '</span>' +
          '<b class="wo-issue">' + esc(w.issue) + '</b>' +
          '<small>' + esc(w.machine) + ' · ' + esc(w.equip) + '</small>' +
          '<span class="wo-foot">' + W.priority(w.priority) + '<span>' + icon('user') + esc(w.assignee) + '</span><span>' + icon('clock') + esc(w.updated) + '</span></span></span>' +
        icon('angle-small-right', 'chev') + '</button>';
    }).join('') + '</div>';
  }
  function pills() { return UI.pills('Filter work orders', W.FILTERS.map(function (f) { return [f, f, count(f)]; }), filter); }
  function render() {
    el.querySelector('#wo-pills').innerHTML = pills();
    el.querySelector('#wo-body').innerHTML = rows();
  }

  var loc = ARA.locationLabel();
  el.innerHTML =
    '<section class="view screen wo-screen">' +
      UI.nav({ back: 'Home', title: 'Work Orders', large: true,
        right: '<button class="plate wo-add" type="button" aria-label="New work order" data-new>' + icon('plus-small') + '</button>' + UI.cartBtn(),
        below: '<div id="wo-pills">' + pills() + '</div>' }) +
      '<div class="pane">' +
        '<p class="meta-line"><span>' + icon('marker') + ' <b>' + esc(loc.name) + '</b></span><span>' + W.list().length + ' work orders</span></p>' +
        '<div id="wo-body">' + rows() + '</div>' +
      '</div>' +
    '</section>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });

  el.addEventListener('click', function (e) {
    var b = e.target.closest('[data-back]');
    if (b) { ARA.back('home'); return; }
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('button');
    if (!t) return;
    if (t.hasAttribute('data-new')) { ARA.go('wo-new', null, 'modal'); return; }
    if (t.dataset.pill) {
      // the address keeps the filter (ARA.setParams updates the back stack too), so Back from a work order returns to it
      filter = t.dataset.pill;
      ARA.setParams(filter === 'All' ? null : { filter: filter });
      render();
    }
  });
};
