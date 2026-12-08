/* New work order (B4, legacy web 56 and 57): a full-screen modal sheet opened with anim 'modal'.
   Asset (a compact row that opens a searchable picker sheet of every unit with machine and branch; layout review VR02), issue (required), priority, assignee, optional notes.
   Create without an asset or an issue shows the inline errors (legacy 57's validation branch).
   On create: id 100120 upward, status Open, newest first in state.newWOs, then its detail replaces
   the sheet (Back on it returns to the list).
   State: #/wo-new  #/wo-new?state=error (opens with the errors shown) */
ARA.views['wo-new'] = function (el, p) {
  var D = ARA.data, esc = ARA.esc, icon = ARA.icon, UI = ARA.ui;
  var units = [];
  Object.keys(D.machines).forEach(function (k) { D.machines[k].units.forEach(function (u) { units.push({ equip: u.equip, serial: u.serial, location: u.location, machine: D.machines[k].name }); }); });
  var f = { equip: null, priority: 'Normal', assignee: D.techs[0] };

  el.innerHTML =
    '<section class="view screen wo-new">' +
      UI.nav({ close: 'Cancel', title: 'New Work Order', right: '' }) +
      '<form class="pane with-bar" id="wo-form" novalidate autocomplete="off">' +
        '<h2 class="form-lbl" id="lbl-asset">Asset</h2>' +
        '<button class="field pick" type="button" id="f-asset" aria-haspopup="dialog" aria-labelledby="lbl-asset f-asset-v" aria-describedby="err-asset">' +
          '<span class="pick-v" id="f-asset-v"><b class="pick-ph">Choose an asset</b><small>' + units.length + ' units</small></span>' + icon('angle-small-right', 'chev') + '</button>' +
        '<p class="field-err" id="err-asset" hidden>Choose the asset this work is for.</p>' +
        '<label class="form-lbl" for="f-issue">Issue</label>' +
        '<div class="field" id="fld-issue"><input id="f-issue" type="text" placeholder="For example: platform drifts down under load" aria-describedby="err-issue"></div>' +
        '<p class="field-err" id="err-issue" hidden>Describe the issue.</p>' +
        '<h2 class="form-lbl" id="lbl-pri">Priority</h2>' +
        '<div class="wo-seg" role="radiogroup" aria-labelledby="lbl-pri">' + ['Normal', 'Medium', 'High'].map(function (x) {
          return '<button type="button" role="radio" aria-checked="' + (x === f.priority) + '" data-pri="' + x + '">' + x + '</button>';
        }).join('') + '</div>' +
        '<h2 class="form-lbl" id="lbl-asg">Assignee</h2>' +
        '<div class="opt-group" role="radiogroup" aria-labelledby="lbl-asg">' + D.techs.map(function (t) {
          return '<button class="opt" type="button" role="radio" aria-checked="' + (t === f.assignee) + '" data-tech="' + esc(t) + '"><span class="main"><b>' + esc(t) + '</b><small>Technician</small></span>' + icon('check', 'tick') + '</button>';
        }).join('') + '</div>' +
        '<label class="form-lbl" for="f-notes">Notes (optional)</label>' +
        '<div class="field area"><textarea id="f-notes" rows="3" placeholder="Fault codes, what the operator saw"></textarea></div>' +
      '</form>' +
      UI.bottomBar('<button class="btn primary" type="submit" form="wo-form">Create Work Order</button>') +
    '</section><div class="layer" id="layer"></div>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });
  var form = el.querySelector('#wo-form'), issue = el.querySelector('#f-issue');
  var detachKb = IOS.attachKeyboard(el);

  function radio(btn, attr) {
    btn.parentNode.querySelectorAll('[' + attr + ']').forEach(function (b) { b.setAttribute('aria-checked', String(b === btn)); });
  }
  function validate() {
    var okA = !!f.equip, okI = !!issue.value.trim();
    el.querySelector('#err-asset').hidden = okA;
    el.querySelector('#f-asset').classList.toggle('invalid', !okA);
    el.querySelector('#err-issue').hidden = okI;
    el.querySelector('#fld-issue').classList.toggle('invalid', !okI);
    issue.setAttribute('aria-invalid', String(!okI));
    return okA && okI;
  }
  function showAsset() {
    var u = units.find(function (x) { return x.equip === f.equip; });
    el.querySelector('#f-asset-v').innerHTML = u ? '<b>' + esc(u.equip) + ' · ' + esc(u.machine) + '</b><small>' + esc(u.location) + ' · ' + esc(u.serial) + '</small>'
      : '<b class="pick-ph">Choose an asset</b><small>' + units.length + ' units</small>';
  }
  function pickAsset() {
    IOS.hideKeyboard(true);
    var sheet = IOS.sheet(el.querySelector('#layer'),
      '<div class="ap-pick">' +
        '<div class="sheet-hd util"><h2 id="ap-t">Asset</h2><button class="close" type="button" aria-label="Close" data-ap-x>' + icon('cross-small') + '</button></div>' +
        '<label class="sr-only" for="ap-q">Search assets</label>' +
        '<div class="field ap-q">' + icon('search') + '<input id="ap-q" type="search" placeholder="Unit, machine, branch or serial" autocomplete="off"></div>' +
        '<div class="ap-list"><div class="opt-group" role="radiogroup" aria-labelledby="ap-t">' + units.map(function (u) {
          return '<button class="opt" type="button" role="radio" aria-checked="' + (u.equip === f.equip) + '" data-equip="' + u.equip + '" data-q="' + esc((u.equip + ' ' + u.machine + ' ' + u.location + ' ' + u.serial).toLowerCase()) + '">' +
            '<span class="main"><b>' + esc(u.equip) + ' · ' + esc(u.machine) + '</b><small>' + esc(u.location) + ' · ' + esc(u.serial) + '</small></span>' + icon('check', 'tick') + '</button>';
        }).join('') + '</div><p class="ap-none" hidden>No asset matches.</p></div>' +
      '</div>', { label: 'ap-t', onClose: function () { var b = el.querySelector('#f-asset'); if (b && !ARA.flags.capture) b.focus({ preventScroll: true }); } });
    var s = sheet.el, q = s.querySelector('#ap-q');
    q.addEventListener('input', function () {
      var v = q.value.trim().toLowerCase(), n = 0;
      s.querySelectorAll('[data-equip]').forEach(function (b) { var on = !v || b.dataset.q.indexOf(v) >= 0; b.hidden = !on; if (on) n++; });
      s.querySelector('.ap-none').hidden = n > 0;
    });
    s.addEventListener('click', function (e) {
      var t = e.target.closest('button');
      if (!t) return;
      if (t.hasAttribute('data-ap-x')) { sheet.close(); return; }
      if (t.dataset.equip) {
        f.equip = t.dataset.equip; radio(t, 'data-equip'); showAsset();
        el.querySelector('#err-asset').hidden = true; el.querySelector('#f-asset').classList.remove('invalid');
        sheet.close();
      }
    });
    // the draggable sheet must not swallow the list's own scrolling
    s.querySelector('.ap-list').addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    return sheet;
  }
  function addDays(n) { var d = ARA.tx.today(); d.setDate(d.getDate() + n); return ARA.tx.short(d); }
  function create() {
    IOS.hideKeyboard(true);
    if (!validate()) {
      var first = el.querySelector('.field-err:not([hidden])');
      if (first) form.scrollTo({ top: Math.max(0, first.offsetTop - 160), behavior: ARA.reducedMotion ? 'auto' : 'smooth' });
      return;
    }
    var u = units.find(function (x) { return x.equip === f.equip; });
    var prior = D.workOrders.find(function (w) { return w.equip === u.equip; });
    var id = String(100120 + ARA.state.newWOs.length);
    var w = { id: id, issue: issue.value.trim(), equip: u.equip, machine: u.machine, status: 'Open', tone: 'danger', updated: 'Just now',
      assignee: f.assignee, due: addDays(f.priority === 'High' ? 2 : f.priority === 'Medium' ? 5 : 10), priority: f.priority,
      warranty: prior ? prior.warranty : null, opened: ARA.tx.today().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      kind: 'equipment', desc: el.querySelector('#f-notes').value.trim(), log: [['Today', 'Opened by ' + D.user.name + ', assigned to ' + f.assignee]] };
    ARA.state.newWOs.unshift(w);
    ARA.save();
    ARA.toast('Work order #' + id + ' created', 'check');
    ARA.replace('work-order', 'fade', { id: id });
  }

  el.addEventListener('click', function (e) {
    if (e.target.closest('[data-close]')) { ARA.close('work-orders'); return; }
    var t = e.target.closest('button');
    if (!t) return;
    if (t.id === 'f-asset') { pickAsset(); return; }
    if (t.dataset.pri) { f.priority = t.dataset.pri; radio(t, 'data-pri'); return; }
    if (t.dataset.tech) { f.assignee = t.dataset.tech; radio(t, 'data-tech'); return; }
  });
  issue.addEventListener('input', function () { if (issue.value.trim()) { el.querySelector('#err-issue').hidden = true; el.querySelector('#fld-issue').classList.remove('invalid'); } });
  form.addEventListener('submit', function (e) { e.preventDefault(); create(); });
  if (p.state === 'error') validate();

  return detachKb;
};
