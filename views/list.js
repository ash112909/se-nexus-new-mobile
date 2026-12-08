/* A list (DES-51). 1208 (owner): the same as web's list panel (#/lists, the selected list):
   - header: name, Private or Public, rename (pencil, your lists), item count; Add all to cart, Make public or
     private, Edit and Delete (your lists)
   - 1 card per part, in the list's order: part number, ×qty when more than 1, name, supplier and unit of measure,
     sub-assembly; Add to cart, View part (the part card), Move to… (another of your lists) and Remove (your lists)
   - Add to cart and Add all to cart ask for the work order (open work orders, or Create new work order); the
     parts go on that work order's cart with the list's quantities
   - an empty list: "This list is empty." and Edit list
   Price and availability show on the part card only (owner, 1208).
   State: #/list?id=sl-insp-1930 */
ARA.views.list = function (el, p) {
  var D = ARA.data, UI = ARA.ui, esc = ARA.esc, icon = ARA.icon, LX = ARA.lx;
  var l = ARA.list(p.id);
  if (!l) {
    el.innerHTML = '<section class="view screen lr">' + UI.nav({ back: 'Lists', title: 'List' }) +
      '<div class="pane">' + UI.empty({ icon: 'list', tone: 'neutral', title: 'This list was deleted', text: 'Parts already added to a work order stay there.', action: { label: 'All Lists', attrs: ' data-go="lists"' } }) + '</div></section>';
    ARA.chrome({ status: 'dark', indicator: 'dark' });
    el.addEventListener('click', ARA.kitClick);
    return;
  }
  var renaming = false;
  function can() { return LX.canEdit(l); }
  function others() { return ARA.lists().filter(function (o) { return o.id !== l.id && LX.canEdit(o); }); }

  function head() {
    var vis = l.public ? '<span class="wl-vis pub">' + icon('share') + 'Public</span>' : '<span class="wl-vis priv">' + icon('lock') + 'Private</span>';
    var name = renaming
      ? '<div class="wl-ren"><div class="field"><input id="wl-ren" type="text" value="' + esc(l.name) + '" aria-label="List name" enterkeyhint="done"></div>' +
        '<button type="button" class="btn-o slim" data-ren-cancel>Cancel</button><button type="button" class="btn primary slim" data-ren-save>' + icon('check') + 'Save</button></div>'
      : '<div class="wl-title"><h2 class="h-title">' + esc(l.name) + '</h2>' + (can() ? '<button type="button" class="wl-ren-btn" data-ren aria-label="Rename list">' + icon('pencil') + '</button>' : '') + '</div>';
    return name + '<p class="wl-sub">' + vis + '<span>' + l.items.length + ' item' + (l.items.length !== 1 ? 's' : '') + '</span></p>' +
      (can() ? '<div class="wl-acts">' +
        (l.items.length ? '<button type="button" class="btn primary wl-all" data-add-all>' + icon('shopping-cart') + 'Add all to cart</button>' : '') +
        '<div class="wl-acts-row"><button type="button" class="btn-o" data-pub>' + icon(l.public ? 'lock' : 'share') + (l.public ? 'Make private' : 'Make public') + '</button>' +
        '<button type="button" class="btn-o" data-edit>' + icon('pencil') + 'Edit</button>' +
        '<button type="button" class="btn-o danger" data-del>' + icon('trash') + 'Delete</button></div></div>' : '');
  }
  function card(item) {
    var part = ARA.part(item.pn);
    if (!part) return '';
    var sup = ARA.supplierOf(item.pn), mv = can() && others().length;
    return '<li class="wl-item">' +
      '<div class="wl-item-top"><span class="wl-pn">' + esc(part.pn) + '</span>' + (item.qty > 1 ? '<span class="wl-qty">×' + item.qty + '</span>' : '') + '</div>' +
      '<div class="wl-item-desc">' + esc(part.name) + '</div>' +
      '<div class="wl-item-meta"><span>' + esc(sup.name) + '</span>' + (part.uom ? '<span class="uom-badge">' + esc(part.uom) + '</span>' : '') + (part.sub ? '<span class="wl-item-sub">' + esc(part.sub) + '</span>' : '') + '</div>' +
      '<div class="wl-item-acts">' +
        '<button type="button" class="btn-o slim" data-add="' + esc(part.pn) + '">' + icon('shopping-cart') + 'Add to cart</button>' +
        '<button type="button" class="btn-o slim" data-go="part" data-pn="' + esc(part.pn) + '">' + icon('search') + 'View part</button>' +
        (mv ? '<button type="button" class="btn-o slim icon-only" data-move="' + esc(part.pn) + '" aria-label="Move ' + esc(part.name) + ' to another list">' + icon('arrow-small-right') + 'Move to…</button>' : '') +
        (can() ? '<button type="button" class="wl-del" data-rm="' + esc(part.pn) + '" aria-label="Remove ' + esc(part.name) + ' from list">' + icon('trash') + '</button>' : '') +
      '</div></li>';
  }
  function body() {
    return '<div class="wl-head">' + head() + '</div>' +
      (!l.items.length
        ? '<div class="wl-empty"><p>This list is empty.</p><p>Add parts using <b>Add to a list</b> on any part.</p>' + (can() ? '<button type="button" class="btn-o" data-edit>' + icon('pencil') + 'Edit list</button>' : '') + '</div>'
        : '<ul class="wl-items">' + l.items.map(card).join('') + '</ul>');
  }

  el.innerHTML = '<section class="view screen lr wl">' + UI.nav({ back: 'Lists', title: l.name }) + '<div class="pane" id="wl-pane"></div></section><div class="layer" id="wl-layer"></div>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });
  var pane = el.querySelector('#wl-pane'), layer = el.querySelector('#wl-layer');
  function render() {
    pane.innerHTML = body();
    if (renaming) { var i = pane.querySelector('#wl-ren'); if (i) { i.focus(); i.select(); } }
  }

  // the work order the parts go to (web's woPickDlg): open work orders, or Create new work order
  function woPick(confirmLabel, items, onDone) {
    var wos = ARA.allWorkOrders().filter(function (w) { return w.status !== 'Done' && !(ARA.state.cancelled || {})[w.id]; }), pick = null;
    function toNew() {
      ARA.diagPending = items.map(function (i) { var pt = ARA.part(i.pn); return { partNo: i.pn, qty: i.qty, desc: pt ? pt.name : i.pn, price: pt ? pt.price : 0 }; });
      ARA.diagPendingFrom = '"' + l.name + '"';
      ARA.go('wo-new', { diag: '1' }, 'modal');
    }
    if (!wos.length) { toNew(); return; }
    var sh = IOS.sheet(layer, '<div class="dg-sh"><div class="sheet-hd util wo-sh-hd"><div><h2 id="wl-sh-t">Add to work order</h2></div><button class="close" type="button" aria-label="Close" data-sh-x>' + icon('cross-small') + '</button></div>' +
      '<div class="dg-sh-scroll dg-ctx-opts">' + wos.map(function (w) {
        return '<button type="button" class="dg-opt" data-pick="' + esc(w.id) + '" aria-pressed="false">' + icon('clipboard-list') + '<span><b>#' + esc(w.id) + '</b><small>' + esc((w.issue || w.equip) + ' · ' + w.equip) + '</small></span><span class="dg-radio" aria-hidden="true"></span></button>';
      }).join('') + '<button type="button" class="btn-o dg-sh-new" data-pick-new>' + icon('plus-small') + 'Create new work order</button></div>' +
      '<div class="wo-sh-btns"><button type="button" class="btn-o" data-sh-x>Cancel</button><button type="button" class="btn primary" data-pick-ok>' + icon('shopping-cart') + esc(confirmLabel) + '</button></div></div>', { label: 'wl-sh-t' });
    sh.el.classList.add('wo-sheet', 'tall');
    sh.el.querySelectorAll('.dg-sh-scroll').forEach(function (n) { n.addEventListener('pointerdown', function (e) { e.stopPropagation(); }); });
    sh.el.addEventListener('click', function (e) {
      var t = e.target.closest('button'); if (!t) return;
      if (t.hasAttribute('data-sh-x')) { sh.close(); return; }
      if (t.dataset.pick) { pick = t.dataset.pick; sh.el.querySelectorAll('[data-pick]').forEach(function (b) { var on = b.dataset.pick === pick; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); return; }
      if (t.hasAttribute('data-pick-new')) { sh.close().then(toNew); return; }
      if (t.hasAttribute('data-pick-ok')) {
        if (!pick) { ARA.toast('Select a work order first', 'exclamation'); return; }
        var id = pick; sh.close().then(function () { items.forEach(function (i) { ARA.addToCart(i.pn, i.qty, id, {}); }); onDone(id); });
      }
    });
  }

  el.addEventListener('keydown', function (e) {
    if (!renaming) return;
    if (e.key === 'Enter') { e.preventDefault(); var b = el.querySelector('[data-ren-save]'); if (b) b.click(); }
    if (e.key === 'Escape') { renaming = false; render(); }
  });
  el.addEventListener('click', function (e) {
    if (layer.contains(e.target)) return;
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('button');
    if (!t || t.closest('[inert]')) return;
    var d = t.dataset;
    if (t.hasAttribute('data-ren')) { renaming = true; render(); return; }
    if (t.hasAttribute('data-ren-cancel')) { renaming = false; render(); return; }
    if (t.hasAttribute('data-ren-save')) {
      var nm = (pane.querySelector('#wl-ren').value || '').trim();
      if (nm) { l.name = nm; l.updatedBy = D.user.name; l.updatedAt = LX.today(); ARA.saveLists(); el.querySelector('.nav-title').textContent = nm; }
      renaming = false; render(); return;
    }
    if (t.hasAttribute('data-pub')) { l.public = !l.public; ARA.saveLists(); render(); return; }
    if (t.hasAttribute('data-edit')) { ARA.go('list-edit', { id: l.id }, 'modal'); return; }
    if (t.hasAttribute('data-del')) {
      IOS.actionSheet({ title: 'Delete "' + l.name + '"?', message: 'Your team stops seeing this list. Parts already in a cart stay there. This cannot be undone.',
        actions: [{ label: 'Delete list', style: 'destructive', handler: function () { var ls = ARA.lists(); ls.splice(ls.indexOf(l), 1); ARA.saveLists(); ARA.toast('List deleted', 'trash'); ARA.replace('lists', 'fade'); } }, { label: 'Keep it', style: 'cancel' }] });
      return;
    }
    if (t.hasAttribute('data-add-all')) {
      var all = l.items.slice();
      woPick('Add all to cart', all, function (wo) { ARA.toast('Added ' + all.length + ' item' + (all.length !== 1 ? 's' : '') + ' to cart · WO #' + wo, 'shopping-cart'); });
      return;
    }
    if (d.add) {
      var it = l.items.filter(function (i) { return i.pn === d.add; })[0], part = ARA.part(d.add);
      woPick('Add to cart', [{ pn: d.add, qty: it ? it.qty : 1 }], function (wo) { ARA.toast(part.name + ' added to cart · WO #' + wo, 'shopping-cart'); });
      return;
    }
    if (d.move) {
      var pn = d.move;
      IOS.actionSheet({ title: 'Move to…', actions: others().map(function (o) {
        return { label: o.name, handler: function () {
          var item = l.items.filter(function (i) { return i.pn === pn; })[0];
          if (!item) return;
          if (!o.items.some(function (i) { return i.pn === pn; })) o.items.push({ pn: pn, qty: item.qty });
          l.items = l.items.filter(function (i) { return i.pn !== pn; });
          ARA.saveLists(); render(); ARA.toast('Moved to "' + o.name + '"', 'check');
        } };
      }).concat([{ label: 'Cancel', style: 'cancel' }]) });
      return;
    }
    if (d.rm) { l.items = l.items.filter(function (i) { return i.pn !== d.rm; }); ARA.saveLists(); render(); }
  });
  render();
};
