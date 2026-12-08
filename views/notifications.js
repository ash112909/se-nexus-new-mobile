/* Notifications (B6, legacy mobile 63 to 66). Large-title list with filter pills in the header,
   tinted icon rows, unread dot. Tapping a row marks it read and opens what it is about (n.go).
   Mark all read in the nav bar; pull to refresh reports a local prototype refresh.
   Notices (milestone, visit) are about no record: they open their own detail page (notice).
   State: #/notifications?filter=all|unread|approval|order|bulletin|notice */
ARA.views.notifications = function (el, p) {
  var D = ARA.data, esc = ARA.esc, icon = ARA.icon;
  var FILTERS = [['all', 'All'], ['unread', 'Unread'], ['approval', 'Approvals'], ['order', 'Orders'], ['bulletin', 'Bulletins'], ['notice', 'News']];
  var filter = FILTERS.some(function (f) { return f[0] === p.filter; }) ? p.filter : 'all';

  function isUnread(n) { return n.unread && !ARA.state.read[n.id]; }
  function match(n, f) { return f === 'all' ? true : f === 'unread' ? isUnread(n) : n.kind === f; }
  function pills() {
    return ARA.ui.pills('Filter notifications', FILTERS.map(function (f) {
      return [f[0], f[1], D.notifications.filter(function (n) { return match(n, f[0]); }).length];
    }), filter);
  }
  function row(n) {
    var u = isUnread(n);
    return '<button class="row nt-row' + (u ? ' unread' : '') + '" type="button" data-note="' + n.id + '" aria-label="' + esc((u ? 'Unread. ' : '') + n.title + '. ' + n.sub + '. ' + n.time) + '">' +
      '<span class="nt-ico ' + n.tone + '">' + icon(n.icon) + '</span>' +
      '<span class="main"><b>' + esc(n.title) + '</b><small>' + esc(n.sub) + '</small></span>' +
      '<span class="nt-end"><time>' + esc(n.time) + '</time><span class="nt-dot"' + (u ? '' : ' hidden') + '></span></span></button>';
  }
  function list() {
    var items = D.notifications.filter(function (n) { return match(n, filter); });
    if (!items.length) {
      return filter === 'unread'
        ? ARA.ui.empty({ icon: 'check', title: 'All caught up', text: 'You have read every notification.', action: { label: 'Show all', attrs: ' data-pill="all"' } })
        : ARA.ui.empty({ icon: 'bell', tone: 'neutral', title: 'Nothing here yet', text: 'New items of this kind will show up here.' });
    }
    return '<div class="list">' + items.map(row).join('') + '</div>';
  }
  function markBtn() {
    return '<button class="nav-txt" type="button" data-markall' + (ARA.unread() ? '' : ' disabled') + '>Mark all read</button>';
  }

  el.innerHTML = '<section class="view screen nt">' +
    ARA.ui.nav({ back: 'Home', title: 'Notifications', large: true, right: markBtn(), below: '<div id="nt-pills">' + pills() + '</div>' }) +
    '<div class="scroll-wrap"><div class="ptr" aria-hidden="true">' + ARA.activity() + '</div>' +
      '<div class="pane" id="nt-pane"><div id="nt-list">' + list() + '</div></div></div>' +
    '</section><div class="layer" id="layer"></div>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });

  function render() {
    el.querySelector('#nt-pills').innerHTML = pills();
    el.querySelector('#nt-list').innerHTML = list();
    var m = el.querySelector('[data-markall]');
    if (m) m.disabled = !ARA.unread();
  }
  function setFilter(f) {
    filter = f;
    history.replaceState(null, '', '#/notifications' + (f === 'all' ? '' : '?filter=' + f));
    render();
  }

  el.addEventListener('click', function (e) {
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('button');
    if (!t || t.closest('[inert]')) return;
    if (t.dataset.pill) { setFilter(t.dataset.pill); return; }
    if (t.hasAttribute('data-markall')) {
      D.notifications.forEach(function (n) { ARA.state.read[n.id] = true; });
      ARA.save();
      render();
      ARA.toast('All notifications marked read', 'check');
      return;
    }
    if (t.dataset.note) {
      var n = D.notifications.find(function (x) { return x.id === t.dataset.note; });
      ARA.state.read[n.id] = true;
      ARA.save();
      var dot = t.querySelector('.nt-dot'); if (dot) dot.hidden = true;
      var parts = n.go.split('?'), params = {};
      new URLSearchParams(parts[1] || '').forEach(function (v, k) { params[k] = v; });
      ARA.go(parts[0], Object.keys(params).length ? params : null);
    }
  });
  var detach = IOS.pullToRefresh(el.querySelector('#nt-pane'), el.querySelector('.ptr'), function () {
    return new Promise(function (r) { setTimeout(r, ARA.reducedMotion ? 0 : 1000); }).then(function () { ARA.toast('Up to date', 'check'); });
  });
  return function () { detach(); };
};
