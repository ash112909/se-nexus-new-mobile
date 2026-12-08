/* Shopping Lists (DES-50, PRO-6 company catalog): the fleet's curated lists, a menu section of its own,
   separate from parts search (USE-CASES 1 and 2). Sarah is a Fleet Supervisor with full permissions, so
   she both uses the lists (open, review, add all to the cart) and manages them (New, Edit, Delete).
   - Tag filter: chips (5 options do not fit a segmented control untruncated).
   - Each list: name, tag, member count, total, updated by and when; a "to review" count when a member
     has gone bad since the list was written (replaced, backordered, priced by unit).
   - New opens list-edit as a modal.
   State: #/lists  #/lists?tag=Repair
   ARA.lx holds the helpers shared by lists, list and list-edit. */
(function () {
  'use strict';
  var LX = ARA.lx = {};
  // a member is bad when it can no longer go to the cart as written
  LX.issue = function (p) {
    if (!p) return null;
    if (p.supersededBy) return 'superseded';
    if (!ARA.priceVisible(p)) return 'serial';
    if (p.stock === 'Backordered') return 'backordered';
    return null;
  };
  LX.issues = function (l) { return l.items.filter(function (i) { return LX.issue(ARA.part(i.pn)); }).length; };
  LX.total = function (l) {
    return l.items.reduce(function (t, i) { var p = ARA.part(i.pn); return t + (ARA.priceVisible(p) ? p.price * i.qty : 0); }, 0);
  };
  LX.unpriced = function (l) { return l.items.filter(function (i) { return !ARA.priceVisible(ARA.part(i.pn)); }).length; };
  LX.machineName = function (key) { var m = key && ARA.machine(key); return m ? m.name : null; };
  LX.today = function () { return ARA.tx.today().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); };
  LX.parts = function (n) { return n + ' part' + (n === 1 ? '' : 's'); };
})();

ARA.views.lists = function (el, p) {
  var D = ARA.data, UI = ARA.ui, esc = ARA.esc, icon = ARA.icon, LX = ARA.lx;
  var tag = D.listTags.indexOf(p.tag) >= 0 ? p.tag : (LX.tag || 'all');

  function shown() { return ARA.lists().filter(function (l) { return tag === 'all' || l.tag === tag; }); }
  function row(l) {
    var n = LX.issues(l), un = LX.unpriced(l), mach = LX.machineName(l.machine);
    return '<button class="row ls-row" type="button" data-go="list" data-id="' + esc(l.id) + '">' +
      '<span class="main"><span class="ls-top"><b>' + esc(l.name) + '</b></span>' +
        '<span class="ls-meta">' + UI.chip(l.tag, 'neutral') + '<span>' + LX.parts(l.items.length) + (mach && l.name.indexOf(mach.replace(/^\S+ /, '')) < 0 ? ' · ' + esc(mach) : '') + '</span></span>' +
        '<small>Updated by ' + esc(l.updatedBy) + ', ' + esc(l.updatedAt) + '</small>' +
        (n ? '<span class="ls-flag">' + icon('exclamation') + n + ' to review before ordering</span>' : '') + '</span>' +
      '<span class="end"><b>' + ARA.money(LX.total(l)) + '</b>' + (un ? '<small class="ls-un">+ ' + un + ' by unit</small>' : '') + '</span>' +
      icon('angle-small-right', 'chev') + '</button>';
  }
  function body() {
    var all = ARA.lists(), list = shown();
    var items = [['all', 'All', all.length]].concat(D.listTags.map(function (t) { return [t, t, all.filter(function (l) { return l.tag === t; }).length]; }));
    return '<div id="ls-tags">' + UI.pills('Filter lists by tag', items, tag) + '</div>' +
      '<p class="ls-intro">' + icon('building') + '<span>Company catalog. Lists your fleet keeps for kits and restocks, separate from parts search.</span></p>' +
      (list.length
        ? UI.overline(tag === 'all' ? 'All lists' : tag, '<span class="ls-n">' + list.length + '</span>') + '<div class="list">' + list.map(row).join('') + '</div>'
        : UI.empty({ icon: 'list', tone: 'neutral', title: 'No ' + tag + ' lists yet', text: 'Make one for the parts your team orders together.', action: { label: 'New List', attrs: ' data-new' } }));
  }

  el.innerHTML = '<section class="view screen ls">' +
    UI.nav({ back: 'Home', title: 'Shopping Lists', right: '<button class="plate ls-add" type="button" aria-label="New list" data-new>' + icon('plus-small') + '</button>' + UI.cartBtn() }) +
    '<div class="pane" id="ls-pane"></div></section><div class="layer" id="layer"></div>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });
  var pane = el.querySelector('#ls-pane');
  function render() { pane.innerHTML = body(); }

  el.addEventListener('click', function (e) {
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('button');
    if (!t || t.closest('[inert]')) return;
    if (t.dataset.pill) { tag = LX.tag = t.dataset.pill; render(); return; }
    if (t.hasAttribute('data-new')) ARA.go('list-edit', null, 'modal');
  });
  render();
};
