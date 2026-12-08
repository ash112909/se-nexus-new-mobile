/* New or edit a shopping list (DES-50, USE-CASES 2, fleet administrator: Sarah has full permissions).
   1208 (owner): the same fields as web's list editor: name (required), description, tag, machine (optional),
   visibility (Private or Public), the parts in order (up, down, recommended quantity, remove) and "Browse catalog
   to add parts" (saves the list, then opens the catalog; parts go on it with Add to a list). Delete is on the list.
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
  var draft = src ? JSON.parse(JSON.stringify(src)) : { id: null, name: '', description: '', tag: LX.tag && LX.tag !== 'all' ? LX.tag : D.listTags[0], machine: null, items: [], ownerId: D.user.username, pinned: false, public: false };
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
        '<span class="main"><b>' + esc(part.name) + '</b><small>' + esc(part.pn) + '</small></span>' +
        '<span class="le-move">' +
          '<button type="button" data-up="' + i + '" aria-label="Move ' + esc(part.name) + ' up"' + (i ? '' : ' disabled') + '>' + icon('angle-small-down', 'up') + '</button>' +
          '<button type="button" data-down="' + i + '" aria-label="Move ' + esc(part.name) + ' down"' + (i < n - 1 ? '' : ' disabled') + '>' + icon('angle-small-down') + '</button></span>' +
      '</div>' +
      '<div class="le-m-foot"><span>Recommended</span>' + step + '</div></div>';
  }
  function parts() {
    return UI.overline('Parts · ' + draft.items.length) +
      (draft.items.length ? '<div class="list le-list">' + draft.items.map(member).join('') + '</div>'
        : '<p class="le-hint">No parts yet. Search below and add them; they keep the order you add them in.</p>') +
      '<h2 class="form-lbl">Add parts</h2><button class="btn-o le-browse" type="button" data-browse>' + icon('search') + 'Browse catalog to add parts</button>' +
      '<p class="le-hint">Go to any catalog page and use <b>Add to a list</b> on each part.</p>';
  }
  function visset() {
    return [['private', 'lock', 'Private'], ['public', 'share', 'Public']].map(function (v) {
      var on = (v[0] === 'public') === !!draft.public;
      return '<button class="segi-btn" type="button" role="radio" aria-checked="' + on + '" aria-selected="' + on + '" data-vis="' + v[0] + '"><span class="lbl">' + icon(v[1]) + v[2] + '</span></button>';
    }).join('');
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
        '<h2 class="form-lbl" id="le-vis-l">Visibility</h2>' +
        '<div class="segi le-vis" id="le-vis" role="radiogroup" aria-labelledby="le-vis-l"><span class="segi-thumb" aria-hidden="true"></span>' + visset() + '</div>' +
        '<div id="le-parts">' + parts() + '</div>' +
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

  // Browse catalog (web): the list is saved first (it needs a name), then the catalog opens
  function browse() {
    IOS.hideKeyboard(true); sync();
    if (!draft.name.trim()) { el.querySelector('#le-err').hidden = false; el.querySelector('#le-fname').classList.add('invalid'); name.setAttribute('aria-invalid', 'true'); name.focus(); return; }
    draft.name = draft.name.trim(); draft.description = draft.description.trim();
    draft.updatedBy = D.user.name; draft.updatedAt = LX.today();
    var lists = ARA.lists();
    if (isNew) { draft.id = 'sl-' + Date.now().toString(36); lists.unshift(draft); }
    else lists.splice(lists.indexOf(src), 1, draft);
    ARA.saveLists();
    ARA.toast('List saved. Add parts with Add to a list', 'list');
    ARA.replace('suppliers', 'modal-down');
  }

  el.addEventListener('click', function (e) {
    if (e.target.closest('.nav [data-close]')) { cancel(); return; }
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('button');
    if (!t || t.disabled || t.closest('[inert]') || t.closest('.layer')) return;
    var d = t.dataset;
    if (d.tag) { draft.tag = d.tag; el.querySelector('#le-tags').innerHTML = tagset(); return; }
    if (d.mach != null) { draft.machine = d.mach || null; t.parentNode.querySelectorAll('[data-mach]').forEach(function (b) { b.setAttribute('aria-checked', String(b === t)); }); return; }
    if (t.hasAttribute('data-browse')) { browse(); return; }
    if (d.vis) { draft.public = d.vis === 'public'; el.querySelector('#le-vis').querySelectorAll('[data-vis]').forEach(function (b) { var on = b.dataset.vis === d.vis; b.setAttribute('aria-checked', on); b.setAttribute('aria-selected', on); }); return; }
    if (d.up != null) { move(+d.up, -1); return; }
    if (d.down != null) { move(+d.down, 1); return; }
    if (d.remove != null) { remove(+d.remove); return; }
    if (d.step) { var i = +t.closest('[data-m]').dataset.m; draft.items[i].qty = Math.max(1, draft.items[i].qty + (+d.step)); renderParts(); return; }
  });
  form.addEventListener('submit', function (e) { e.preventDefault(); save(); });
  name.addEventListener('input', function () { if (name.value.trim()) { el.querySelector('#le-err').hidden = true; el.querySelector('#le-fname').classList.remove('invalid'); } });
  function onKey(e) { if (e.key === 'Escape' && !document.querySelector('.as-host')) cancel(); }
  document.addEventListener('keydown', onKey);

  return function () { document.removeEventListener('keydown', onKey); detachKb(); };
};
