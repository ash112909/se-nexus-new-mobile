/* Work order detail (B4, legacy mobile 55, web 18 and 30). Status and priority, the unit (asset, serial,
   branch from the machine records), issue and description, the parts request and what happened to it,
   the activity log (seed log plus what Sarah did in this session), and the 2 actions:
   Find parts (catalog keeps the work order) and Cancel work order (destructive action sheet).
   Done and cancelled work orders are read only.
   State: #/work-order?id=100118 */
ARA.views['work-order'] = function (el, p) {
  var D = ARA.data, esc = ARA.esc, icon = ARA.icon, UI = ARA.ui, W = ARA.work;
  var w = ARA.wo(p.id);
  if (!w) {
    el.innerHTML = '<section class="view screen">' + UI.nav({ back: 'Work Orders', title: 'Work order' }) + '<div class="pane">' +
      UI.empty({ icon: 'exclamation', tone: 'warning', title: 'Work order not found', text: 'It may have been removed, or the link is out of date.', action: { label: 'All work orders', attrs: ' data-go="work-orders"' } }) + '</div></section>';
    ARA.chrome({ status: 'dark', indicator: 'dark' });
    el.addEventListener('click', function (e) { if (e.target.closest('[data-back]')) { ARA.back('work-orders'); return; } ARA.kitClick(e); });
    return;
  }
  var unit = W.unit(w.equip) || {};

  function log() {
    var rows = w.log.slice();
    var a = W.approvalFor(w.id);
    if (a) {
      var s = W.apprState(a);
      if (s === 'approved') { var po = W.poFor(a); rows.push(['Today', 'Parts approved by ' + D.user.name + (po ? ', ' + po.po + ' sent to ' + po.supplier : '')]); }
      if (s === 'returned') rows.push(['Today', 'Parts returned to ' + a.by + ': ' + ARA.state.returned[a.order].reason]);
    }
    if (ARA.state.cancelled[w.id]) rows.push(['Today', 'Cancelled by ' + D.user.name + ': ' + ARA.state.cancelled[w.id]]);
    return '<ol class="wo-log">' + rows.slice().reverse().map(function (r, i) {
      return '<li' + (i ? '' : ' class="now"') + '><span class="dot" aria-hidden="true"></span><b>' + esc(r[1]) + '</b><small>' + esc(r[0]) + '</small></li>';
    }).join('') + '</ol>';
  }
  function parts() {
    var a = W.approvalFor(w.id), h = '';
    if (a) {
      var s = W.apprState(a), po = W.poFor(a);
      var head = s === 'pending' ? UI.banner('<b>Awaiting your approval.</b> ' + esc(a.by) + ' sent ' + a.lines + ' lines, ' + ARA.money(a.amount) + '.', 'warning', 'shopping-cart-check')
        : s === 'approved' ? UI.banner('<b>Approved.</b> ' + (po ? po.po + ' sent to ' + esc(po.supplier) + '.' : 'Order placed.'), 'success', 'check')
        : UI.banner('<b>Returned to ' + esc(a.by) + '.</b> ' + esc(ARA.state.returned[a.order].reason) + (ARA.state.returned[a.order].comment ? ': ' + esc(ARA.state.returned[a.order].comment) : ''), 'warning', 'undo');
      h += head + '<div class="list wo-parts">' + a.items.map(function (it) {
        var pt = ARA.part(it.pn);
        return '<button class="row part-row" type="button" data-go="part" data-pn="' + pt.pn + '">' + UI.thumb() +
          '<span class="main"><b>' + esc(pt.name) + '</b><small>' + esc(pt.pn) + ' · Qty ' + it.qty + '</small></span>' +
          '<span class="end"><b>' + ARA.money(pt.price * it.qty) + '</b></span></button>';
      }).join('') +
      (s === 'pending' ? '<button class="row wo-link-row" type="button" data-go="approval" data-id="' + a.order + '"><span class="main"><b>Review approval</b><small>Order #' + a.order + '</small></span>' + icon('angle-small-right', 'chev') + '</button>'
        : s === 'approved' && po ? '<button class="row wo-link-row" type="button" data-go="order" data-po="' + po.po + '"><span class="main"><b>View ' + po.po + '</b><small>Order history</small></span>' + icon('angle-small-right', 'chev') + '</button>'
        : '<button class="row wo-link-row" type="button" data-go="approval" data-id="' + a.order + '"><span class="main"><b>View returned request</b><small>Order #' + a.order + '</small></span>' + icon('angle-small-right', 'chev') + '</button>') +
      '</div>';
    }
    // purchase orders already placed against this work order (seed history and this session's checkouts)
    var pos = ARA.orders().filter(function (o) { return o.wo === w.id && !(a && o.from === 'approval'); });
    if (pos.length) h += '<div class="list">' + pos.map(function (o) {
      return UI.row({ title: o.po + ' · ' + o.supplier, sub: o.items.length + ' lines · ' + ARA.money(o.total), end: UI.chip(o.status), data: { go: 'order', po: o.po } });
    }).join('') + '</div>';
    // 1017 (V3): a recall work order carries the part it replaces
    if (!a && (w.parts || []).length) h += '<div class="list wo-parts">' + w.parts.map(function (it) { var pt = ARA.part(it.pn); return UI.partRow(pt, { wo: w.id, sub: 'Qty ' + it.qty + ' · recall replacement, no charge' }); }).join('') + '</div>';
    if (!h) h = '<div class="list"><div class="wo-none">' + icon('box') + '<span>No parts requested yet.</span></div></div>';
    return h;
  }
  // 1208 (owner): no cart. Parts added for this work order wait here until they are ordered (Order parts opens the
  // review and checkout for this work order only)
  function toOrder(live) {
    var ls = ARA.woLines(w.id);
    if (!ls.length) return live ? '<div class="list"><div class="wo-none">' + icon('box') + '<span>Nothing waiting to order. Find parts adds them here.</span></div></div>' : '';
    var total = ls.reduce(function (t, l) { var pt = ARA.part(l.pn); return t + (pt ? pt.price * ARA.tx.alloc(l).buy : 0); }, 0);
    return '<div class="list wo-parts">' + ls.map(function (l) {
      var pt = ARA.part(l.pn) || { pn: l.pn, name: l.pn, price: 0 };
      return '<button class="row part-row" type="button" data-go="part" data-pn="' + esc(pt.pn) + '" data-wo="' + w.id + '">' + UI.thumb() +
        '<span class="main"><b>' + esc(pt.name) + '</b><small>' + esc(pt.pn) + ' · Qty ' + l.qty + '</small></span>' +
        '<span class="end"><b>' + ARA.money(pt.price * l.qty) + '</b></span></button>';
    }).join('') +
    '<button class="row wo-link-row" type="button" data-go="cart" data-wo="' + w.id + '"><span class="main"><b>Review and order</b><small>' + ls.length + ' line' + (ls.length === 1 ? '' : 's') + ' · estimated ' + ARA.money(total) + '</small></span>' + icon('angle-small-right', 'chev') + '</button></div>';
  }
  // 1017 (V1 fault to fix): the work order's fault code finds the article written for it; the article opens for
  // this work order, so its parts deep-link to the catalog filtered to the unit
  function troubleshoot(live) {
    var kb = live && ARA.ops.faultArticle(w);
    if (!kb) return '';
    return UI.overline('Troubleshooting') + '<div class="list">' + UI.row({ title: kb.title, sub: 'Fault code ' + kb.fault + ' · ' + kb.minutes + ' min read · ' + kb.steps.length + ' steps', lead: '<span class="lead-ico">' + icon('book-alt') + '</span>', data: { go: 'article', id: kb.id, wo: w.id } }) + '</div>';
  }
  function render() {
    var st = W.status(w), live = st !== 'Done' && st !== 'Cancelled';
    // the work order Sarah is in: the nav bars' work order plate opens it (ui/kit.js UI.woBtn)
    if (live && ARA.state.currentWo !== w.id) { ARA.state.currentWo = w.id; ARA.save(); }
    var key = W.machineKey(w);
    el.innerHTML =
      '<section class="view screen">' +
        // 1016 (review F11): cancelling is occasional and destructive, so it sits under More actions, not in the task bar
        UI.nav({ back: 'Work Orders', title: '#' + w.id, right: (live ? '<button class="plate" type="button" aria-label="More actions" data-more>' + icon('menu-dots') + '</button>' : '') + UI.woBtn(w.id) }) +
        '<div class="pane' + (live ? ' with-bar' : '') + '">' +
          '<div class="wo-head"><div class="chips">' + UI.chip(st) + W.priority(w.priority) + '</div>' +
            '<h2 class="h-title">' + esc(w.issue) + '</h2>' +
            '<p class="h-sub">' + esc(w.machine) + ' · Asset ' + esc(w.equip) + '</p></div>' +
          ARA.recallNote(w.equip) +
          (st === 'Cancelled' ? UI.banner('<b>Cancelled.</b> ' + esc(ARA.state.cancelled[w.id]), 'danger', 'cross-small') : '') +
          (w.desc ? '<p class="wo-desc">' + esc(w.desc) + '</p>' : '') +
          troubleshoot(live) +
          UI.overline('Unit') +
          UI.kv([['Machine', esc(w.machine)], ['Asset', esc(w.equip)], ['Serial', esc(unit.serial || 'Unknown')], ['Branch', esc(unit.location || 'Unknown')]]) +
          UI.overline('Work') +
          UI.kv([['Assignee', esc(w.assignee || 'Unassigned')], ['Opened', esc(w.opened)], ['Due', esc(w.due || 'Not set')], ['Warranty', w.warranty ? 'Until ' + esc(w.warranty) : '<span class="muted">Expired</span>']]) +
          (live || ARA.woLines(w.id).length ? UI.overline('Parts to order') + toOrder(live) : '') +
          UI.overline(live ? 'Ordered and requested' : 'Parts') + parts() +
          UI.overline('Activity') + log() +
        '</div>' +
        (live ? UI.bottomBar((function () {
          var n = ARA.woLines(w.id).length, find = key ? ' data-go="machine" data-m="' + key + '" data-wo="' + w.id + '"' : ' data-go="search" data-type="parts"';
          return n ? '<button class="btn-o wo-find" type="button"' + find + '>' + icon('search') + 'Find parts</button><button class="btn primary" type="button" data-go="cart" data-wo="' + w.id + '">Order parts (' + n + ')</button>'
            : '<button class="btn primary" type="button"' + find + '>' + icon('search') + 'Find parts</button>';
        })()) : '') +
      '</section>';
  }
  function more() {
    IOS.actionSheet({
      title: 'Work order #' + w.id,
      actions: [{ label: 'Cancel Work Order', style: 'destructive', handler: function () { setTimeout(cancel, ARA.reducedMotion ? 0 : 80); } }, { label: 'Close', style: 'cancel' }],
    });
  }
  // the reason is the choice: each destructive action is 1 reason, the same list as the web dialog
  var REASONS = ['Duplicate work order', 'Fixed without parts', 'Unit sold or retired'];
  function cancel() {
    IOS.actionSheet({
      title: 'Cancel work order #' + w.id + '?',
      message: 'Choose why. ' + (w.assignee || 'The assignee') + ' can be informed separately. Parts already ordered stay ordered.',
      actions: REASONS.map(function (r) {
        return { label: r, style: 'destructive', handler: function () {
          ARA.state.cancelled[w.id] = r;
          ARA.save();
          render();
          ARA.toast('Work order #' + w.id + ' cancelled', 'check');
        } };
      }).concat([{ label: 'Keep Work Order', style: 'cancel' }]),
    });
  }

  render();
  ARA.chrome({ status: 'dark', indicator: 'dark' });
  el.addEventListener('click', function (e) {
    if (e.target.closest('[data-back]')) { ARA.back('work-orders'); return; }
    if (ARA.kitClick(e)) return;
    if (e.target.closest('[data-more]')) more();
  });
};
