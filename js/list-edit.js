/* New or edit a shopping list (DES-50, USE-CASES 2, fleet administrator: Sarah has full permissions).
   A full-screen modal sheet (anim 'modal'), edits a draft; Save writes it with ARA.saveLists().
   - Details: name (required), description, tag (capsules), machine (optional)
   - Parts in authored order, iOS edit mode: red minus removes, up and down move a member (position is
     content, not a sort), stepper sets the recommended quantity
   - Add Parts opens the same parts search in a write context ("Search parts to add"); a part is
     appended at the end; replaced parts show their replacement instead of an Add button
   - Delete List (existing lists): iOS action sheet, destructive; lines already in a cart stay there
   - Cancel with changes asks to discard them
   State: #/list-edit (new)  #/list-edit?id=sl-insp-1930  #/list-edit?id=..&sheet=add */
ARA.views['list-edit'] = function (el, p) {
  var D = ARA.data, UI = ARA.ui, esc = ARA.esc, icon = ARA.icon, money = ARA.money, LX = ARA.lx;
  var src = p.id ? ARA.list(p.id) : null;
  var isNew = !src;
  var draft = src ? JSON.parse(JSON.stringify(src)) : { id: null, name: '', description: '', tag: LX.tag && LX.tag !== 'all' ? LX.tag : D.listTags[0], machine: null, items: [] };
  var start = JSON.stringify(draft), sheet = null;

  // tag: 4 capsules that wrap (a segmented control would truncate "Maintenance" and "Consumables")
  function tagset() {
    return D.listTags.map(function (t) { return '<button class="pill-f" type="button" role="radio" aria-checked="' + (t === draft.tag) + '" aria-selected="' + (t === draft.tag) + '" data-tag="' + esc(t) + '"><span class="lbl">' + esc(t) + '</span></button>'; }).join('');
  }
  function machines() { return [[null, 'Any machine', 'Shop supplies, attachments']].concat(Object.keys(D.machines).map(function (k) { var m = D.machines[k]; return [k, m.name, m.units.length + ' units in your fleet']; })); }
  function member(it, i) {
    var part = ARA.part(it.pn), n = draft.items.length;
    var step = UI.stepper(it.qty, 'Recommended quantity of ' + part.name).replace('class="stepper"', 'class="stepper small"');
    return '<div class="le-m" data-m="' + i + '">' +
      '<div class="le-m-top">' +
        '<button class="le-del" type="button" data-remove="' + i + '" aria-label="Remove ' + esc(part.name) + '"><span class="le-minus"></span></button>' +
        '<span class="main"><b>' + esc(part.name) + '</b><small>' + esc(part.pn) + ' · ' + (ARA.priceVisible(part) ? money(part.price) : 'Priced by unit') + '</small>' +
          (LX.issue(part) ? '<span class="le-warn">' + esc(part.supersededBy ? 'Replaced by ' + part.supersededBy : part.stock === 'Backordered' ? part.eta : 'Needs a unit for pricing') + '</span>' : '') + '</span>' +
        '<span class="le-move">' +
          '<button type="button" data-up="' + i + '" aria-label="Move ' + esc(part.name) + ' up"' + (i ? '' : ' disabled') + '>' + icon('angle-small-down', 'up') + '</button>' +
          '<button type="button" data-down="' + i + '" aria-label="Move ' + esc(part.name) + ' down"' + (i < n - 1 ? '' : ' disabled') + '>' + icon('angle-small-down') + '</button></span>' +
      '</div>' +
      '<div class="le-m-foot"><span>Recommended</span>' + step + '</div></div>';
  }
  function parts() {
    return UI.overline('Parts · ' + draft.items.length, '<button class="link-btn" type="button" data-add>' + icon('plus-small') + 'Add Parts</button>') +
      (draft.items.length ? '<div class="list le-list">' + draft.items.map(member).join('') + '</div>' +
        '<p class="le-hint">Order is the order your team sees. Move parts up or down; quantities are what the fleet recommends.</p>'
        : '<div class="list le-empty"><button class="row" type="button" data-add><span class="sym">' + icon('search') + '</span><span class="main"><b>Search parts to add</b><small>Same parts search, added to the end of the list</small></span>' + icon('angle-small-right', 'chev') + '</button></div>');
  }

  el.innerHTML =
    '<section class="view screen le">' +
      UI.nav({ close: 'Cancel', title: isNew ? 'New List' : 'Edit List', right: '<button class="nav-txt" type="submit" form="le-form">Save</button>' }) +
      '<form class="pane" id="le-form" novalidate autocomplete="off">' +
        '<label class="form-lbl" for="le-name">Name</label>' +
        '<div class="field" id="le-fname"><input id="le-name" type="text" placeholder="For example: Annual inspection kit" value="' + esc(draft.name) + '" aria-describedby="le-err"></div>' +
        '<p class="field-err" id="le-err" hidden>Give the list a name.</p>' +
        '<label class="form-lbl" for="le-desc">Description (optional)</label>' +
        '<div class="field area"><textarea id="le-desc" rows="2" placeholder="What the list is for">' + esc(draft.description || '') + '</textarea></div>' +
        '<h2 class="form-lbl" id="le-tag-l">Tag</h2>' +
        '<div class="le-tagset" id="le-tags" role="radiogroup" aria-labelledby="le-tag-l">' + tagset() + '</div>' +
        '<h2 class="form-lbl" id="le-m-l">Machine</h2>' +
        '<div class="opt-group" role="radiogroup" aria-labelledby="le-m-l">' + machines().map(function (m) {
          return '<button class="opt" type="button" role="radio" aria-checked="' + (draft.machine === m[0]) + '" data-mach="' + (m[0] || '') + '"><span class="main"><b>' + esc(m[1]) + '</b><small>' + esc(m[2]) + '</small></span>' + icon('check', 'tick') + '</button>';
        }).join('') + '</div>' +
        '<div id="le-parts">' + parts() + '</div>' +
        (isNew ? '' : '<div class="list le-danger"><button class="row" type="button" data-delete>Delete List</button></div>') +
      '</form>' +
    '</section>' +
    '<div class="layer" id="layer"></div>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });
  var form = el.querySelector('#le-form'), name = el.querySelector('#le-name'), desc = el.querySelector('#le-desc'), partsEl = el.querySelector('#le-parts'), layer = el.querySelector('#layer');
  var detachKb = IOS.attachKeyboard(el.querySelector('.le'));

  function sync() { draft.name = name.value; draft.description = desc.value; }
  function renderParts() { partsEl.innerHTML = parts(); }
  function dirty() { sync(); return JSON.stringify(draft) !== start; }
  function cancel() {
    IOS.hideKeyboard(true);
    if (!dirty()) { ARA.close(isNew ? 'lists' : 'list?id=' + src.id); return; }
    IOS.actionSheet({
      title: isNew ? 'Discard this new list?' : 'Discard your changes?',
      actions: [
        { label: 'Discard Changes', style: 'destructive', handler: function () { ARA.close(isNew ? 'lists' : 'list?id=' + src.id); } },
        { label: 'Keep Editing', style: 'cancel' },
      ],
    });
  }
  function save() {
    IOS.hideKeyboard(true);
    sync();
    var ok = !!draft.name.trim();
    el.querySelector('#le-err').hidden = ok;
    el.querySelector('#le-fname').classList.toggle('invalid', !ok);
    name.setAttribute('aria-invalid', String(!ok));
    if (!ok) { form.scrollTo({ top: 0, behavior: ARA.reducedMotion ? 'auto' : 'smooth' }); return; }
    draft.name = draft.name.trim(); draft.description = draft.description.trim();
    draft.updatedBy = D.user.name; draft.updatedAt = LX.today();
    var lists = ARA.lists();
    if (isNew) { draft.id = 'sl-' + Date.now().toString(36); lists.unshift(draft); }
    else lists.splice(lists.indexOf(src), 1, draft);
    ARA.saveLists();
    ARA.toast(isNew ? 'List created' : 'List saved', 'check');
    if (isNew) ARA.replace('list', 'modal-down', { id: draft.id });
    else ARA.close('list?id=' + draft.id);
  }
  function del() {
    IOS.hideKeyboard(true);
    IOS.actionSheet({
      title: 'Delete "' + src.name + '"?',
      message: 'Your team stops seeing this list. Parts already in a cart stay there.',
      actions: [
        { label: 'Delete List', style: 'destructive', handler: function () {
          var lists = ARA.lists();
          lists.splice(lists.indexOf(src), 1);
          ARA.saveLists();
          ARA.toast('List deleted', 'trash');
          ARA.replace('lists', 'modal-down');
        } },
        { label: 'Cancel', style: 'cancel' },
      ],
    });
  }
  function move(i, d) {
    var j = i + d;
    if (j < 0 || j >= draft.items.length) return;
    var x = draft.items.splice(i, 1)[0];
    draft.items.splice(j, 0, x);
    renderParts();
    var row = partsEl.querySelector('[data-m="' + j + '"]');
    if (row) ARA.animate(row, [{ transform: 'translateY(' + (d > 0 ? -24 : 24) + 'px)', backgroundColor: 'var(--tint-info)' }, { transform: 'none', backgroundColor: 'var(--surface)' }], { duration: 420, easing: ARA.SPRING, fill: 'none' });
    var b = row && row.querySelector(d < 0 ? '[data-up]' : '[data-down]');
    if (b && !b.disabled && !ARA.flags.capture) b.focus({ preventScroll: true });
  }
  function remove(i) {
    var row = partsEl.querySelector('[data-m="' + i + '"]');
    var go = function () { draft.items.splice(i, 1); renderParts(); };
    if (row) ARA.animate(row, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(-24px)' }], { duration: 200 }).then(go); else go();
  }

  // ---------- Add Parts: the same parts search, in a write context
  function tokens(q) { return String(q || '').toLowerCase().split(/\s+/).filter(Boolean); }
  function find(q) {
    var tk = tokens(q);
    var pool = D.parts.filter(function (x) { return !tk.length ? (!draft.machine || x.machine === draft.machine) : true; });
    if (!tk.length) return pool.slice(0, 10);
    return pool.filter(function (x) {
      var m = x.machine ? ARA.machine(x.machine) : null;
      var hay = [x.name, x.pn, x.sub || '', x.type || '', m ? m.name : '', ARA.supplierOf(x.pn).name].join(' ').toLowerCase();
      return tk.every(function (t) { return hay.indexOf(t) >= 0; });
    });
  }
  function result(x) {
    var on = draft.items.some(function (i) { return i.pn === x.pn; });
    var btn = x.supersededBy ? '<span class="pk-rep">Use ' + esc(x.supersededBy) + '</span>'
      : on ? '<button class="pk-btn done" type="button" disabled aria-label="' + esc(x.name) + ' is on the list">' + icon('check') + 'Added</button>'
      : '<button class="pk-btn" type="button" data-pick="' + esc(x.pn) + '" aria-label="Add ' + esc(x.name) + '">' + icon('plus-small') + 'Add</button>';
    return '<div class="row pk-row">' + UI.thumb() +
      '<span class="main"><b>' + esc(x.name) + '</b><small>' + esc(x.pn) + ' · ' + esc(ARA.supplierOf(x.pn).name) + ' · ' + (ARA.priceVisible(x) ? money(x.price) : 'Priced by unit') + '</small>' + UI.stock(x) + '</span>' + btn + '</div>';
  }
  function results(q) {
    var r = find(q);
    var label = tokens(q).length ? r.length + ' result' + (r.length === 1 ? '' : 's') : draft.machine ? 'Parts for the ' + LX.machineName(draft.machine) : 'Parts';
    return '<p class="pk-label">' + esc(label) + '</p>' +
      (r.length ? '<div class="list">' + r.map(result).join('') + '</div>' : '<p class="pk-none">No parts match "' + esc(q) + '". Try a part number or a word like "filter".</p>');
  }
  function openAdd() {
    IOS.hideKeyboard(true);
    sheet = IOS.sheet(layer,
      '<div class="sheet-hd"><h2 id="pk-t">Search parts to add</h2><p>Added to the end of ' + esc(draft.name.trim() || 'the list') + '</p>' +
        '<button class="close" type="button" aria-label="Done" data-x>' + icon('cross-small') + '</button></div>' +
      '<form class="pk-form" role="search" novalidate><div class="field pk-field">' + icon('search') +
        '<input id="pk-q" type="text" enterkeyhint="search" placeholder="Part number, name or machine" aria-label="Search parts to add" autocomplete="off" autocapitalize="none" spellcheck="false"></div></form>' +
      '<div class="pk-results scrollable" id="pk-res">' + results('') + '</div>' +
      '<button class="btn primary pk-done" type="button" data-x>Done</button>',
      { label: 'pk-t', onClose: function () { sheet = null; renderParts(); if (p.sheet) history.replaceState(null, '', '#/list-edit' + (src ? '?id=' + src.id : '')); } });
    sheet.el.classList.add('pk-sheet');
    var q = sheet.el.querySelector('#pk-q'), res = sheet.el.querySelector('#pk-res'), timer;
    var detach = IOS.attachKeyboard(sheet.el);
    q.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(function () { res.innerHTML = results(q.value); }, 150); });
    sheet.el.querySelector('form').addEventListener('submit', function (e) { e.preventDefault(); IOS.hideKeyboard(true); res.innerHTML = results(q.value); });
    sheet.el.addEventListener('click', function (e) {
      var t = e.target.closest('button');
      if (!t || t.disabled) return;
      if (t.hasAttribute('data-x')) { detach(); sheet && sheet.close(); return; }
      if (t.dataset.pick) {
        draft.items.push({ pn: t.dataset.pick, qty: 1 });
        t.outerHTML = '<button class="pk-btn done" type="button" disabled>' + icon('check') + 'Added</button>';
        ARA.toast('Added to the end of the list', 'check');
      }
    });
  }

  el.addEventListener('click', function (e) {
    if (e.target.closest('.nav [data-close]')) { cancel(); return; }
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('button');
    if (!t || t.disabled || t.closest('[inert]') || t.closest('.layer')) return;
    var d = t.dataset;
    if (d.tag) { draft.tag = d.tag; el.querySelector('#le-tags').innerHTML = tagset(); return; }
    if (d.mach != null) { draft.machine = d.mach || null; t.parentNode.querySelectorAll('[data-mach]').forEach(function (b) { b.setAttribute('aria-checked', String(b === t)); }); return; }
    if (t.hasAttribute('data-add')) { sync(); openAdd(); return; }
    if (d.up != null) { move(+d.up, -1); return; }
    if (d.down != null) { move(+d.down, 1); return; }
    if (d.remove != null) { remove(+d.remove); return; }
    if (d.step) { var i = +t.closest('[data-m]').dataset.m; draft.items[i].qty = Math.max(1, draft.items[i].qty + (+d.step)); renderParts(); return; }
    if (t.hasAttribute('data-delete')) { del(); return; }
  });
  form.addEventListener('submit', function (e) { e.preventDefault(); save(); });
  name.addEventListener('input', function () { if (name.value.trim()) { el.querySelector('#le-err').hidden = true; el.querySelector('#le-fname').classList.remove('invalid'); } });
  function onKey(e) { if (e.key === 'Escape' && !document.querySelector('.as-host') && !sheet) cancel(); }
  document.addEventListener('keydown', onKey);
  if (p.sheet === 'add') openAdd();

  return function () { document.removeEventListener('keydown', onKey); detachKb(); };
};
