/* Lists (DES-51, PRO-6 company catalog). 1208 (owner): the same as web's #/lists: "Company catalog: lists your
   fleet keeps for kits and restocks." Lists in 3 groups: Pinned, My Lists (yours, not pinned) and Shared with me
   (public lists of other people). Each row: name, PUB when public, part count, and a pin star on your own lists.
   New list opens the editor (list-edit). A row opens the list (#/list).
   State: #/lists   ARA.lx holds the helpers shared by lists, list and list-edit. */
(function () {
  'use strict';
  var LX = ARA.lx = {};
  LX.issue = function (p) {
    if (!p) return null;
    if (p.supersededBy) return 'superseded';
    if (!ARA.priceVisible(p)) return 'serial';
    if (p.stock === 'Backordered') return 'backordered';
    return null;
  };
  LX.issues = function (l) { return l.items.filter(function (i) { return LX.issue(ARA.part(i.pn)); }).length; };
  LX.total = function (l) { return l.items.reduce(function (t, i) { var p = ARA.part(i.pn); return t + (ARA.priceVisible(p) ? p.price * i.qty : 0); }, 0); };
  LX.unpriced = function (l) { return l.items.filter(function (i) { return !ARA.priceVisible(ARA.part(i.pn)); }).length; };
  LX.machineName = function (key) { var m = key && ARA.machine(key); return m ? m.name : null; };
  LX.today = function () { return ARA.tx.today().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); };
  LX.parts = function (n) { return n + ' part' + (n === 1 ? '' : 's'); };
  LX.me = function () { return ARA.data.user.username; };
  LX.canEdit = function (l) { return !l.ownerId || l.ownerId === LX.me(); };
})();

ARA.views.lists = function (el, p) {
  var UI = ARA.ui, esc = ARA.esc, icon = ARA.icon, LX = ARA.lx;

  function row(l) {
    var can = LX.canEdit(l);
    return '<div class="row ls-row' + (l.pinned ? ' pinned' : '') + '">' +
      '<button class="ls-open" type="button" data-go="list" data-id="' + esc(l.id) + '">' + '<span class="ls-ico">' + icon('list') + '</span>' +
        '<span class="main"><b>' + esc(l.name) + '</b></span>' + (l.public ? '<span class="ls-pub">PUB</span>' : '') +
        '<span class="ls-cnt" aria-label="' + LX.parts(l.items.length) + '">' + l.items.length + '</span></button>' +
      (can ? '<button class="ls-pin" type="button" data-pin="' + esc(l.id) + '" aria-pressed="' + !!l.pinned + '" aria-label="' + (l.pinned ? 'Unpin ' : 'Pin ') + esc(l.name) + '">' + icon('star') + '</button>' : '') +
    '</div>';
  }
  function group(label, ic, ls) { return '<div class="overline ls-grp"><h2>' + icon(ic) + esc(label) + '</h2></div><div class="list">' + ls.map(row).join('') + '</div>'; }
  function body() {
    var all = ARA.lists(), me = LX.me();
    var pinned = all.filter(function (l) { return l.pinned; });
    var mine = all.filter(function (l) { return !l.pinned && (!l.ownerId || l.ownerId === me); });
    var shared = all.filter(function (l) { return !l.pinned && l.ownerId && l.ownerId !== me && l.public; });
    return '<p class="ls-intro">Company catalog: lists your fleet keeps for kits and restocks.</p>' +
      (pinned.length ? group('Pinned', 'star', pinned) : '') +
      (mine.length ? group('My Lists', 'user', mine) : '<div class="overline ls-grp"><h2>' + icon('user') + 'My Lists</h2></div><div class="list"><p class="ls-none">No lists yet.</p></div>') +
      (shared.length ? group('Shared with me', 'share', shared) : '') +
      '<button class="btn-o ls-new" type="button" data-new>' + icon('plus-small') + 'New list</button>';
  }

  el.innerHTML = '<section class="view screen ls">' +
    UI.nav({ back: 'Home', title: 'Lists', right: '<button class="plate ls-add" type="button" aria-label="New list" data-new>' + icon('plus-small') + '</button>' + UI.cartBtn() }) +
    '<div class="pane" id="ls-pane"></div></section>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });
  var pane = el.querySelector('#ls-pane');
  function render() { pane.innerHTML = body(); }
  el.addEventListener('click', function (e) {
    var pin = e.target.closest('[data-pin]');
    if (pin) { var l = ARA.list(pin.dataset.pin); if (l) { l.pinned = !l.pinned; ARA.saveLists(); render(); } return; }
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('button');
    if (!t || t.closest('[inert]')) return;
    if (t.hasAttribute('data-new')) ARA.go('list-edit', null, 'modal');
  });
  render();
};
