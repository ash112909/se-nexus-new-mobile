/* New order (owner, 2026-12: the same fields as web's New order dialog, js/views/work-orders.js W.newDialog), a
   full-screen modal sheet opened with anim 'modal' from Orders' +.
   Order Type (Equipment Repair, Scheduled PM, Stock / Parts, Other / General); Equipment # (typed, or chosen from the
   fleet; a known unit fills Make, Model and Serial # and says so); Make; Model; Serial #; Fault / Issue; Priority
   (High, Medium, Low); Due Date; Assignee (Unassigned or a technician); Order ID (RentalMan / ERP, optional).
   Equipment Repair and Scheduled PM require Equipment #, Fault / Issue and Due Date; the other types require none.
   Choices open sheets (Order Type, Assignee, the fleet) and Due Date the calendar sheet, as the rest of the app does.
   Create Order: id 100120 upward, status Open, newest first in state.newWOs, then its detail replaces the sheet.
   State: #/wo-new  #/wo-new?state=error (opens with the errors shown) */
ARA.views['wo-new'] = function (el, p) {
  var D = ARA.data, esc = ARA.esc, icon = ARA.icon, UI = ARA.ui;
  var TYPES = [['equipment', 'Equipment Repair'], ['pm', 'Scheduled PM'], ['stock', 'Stock / Parts'], ['other', 'Other / General']];
  var PRI = [['High', 'High'], ['Medium', 'Medium'], ['Normal', 'Low']];
  var units = [];
  Object.keys(D.machines).forEach(function (k) { var m = D.machines[k]; m.units.forEach(function (u) { units.push({ equip: u.equip, serial: u.serial, location: u.location, machine: m.name, make: m.make || m.supplier, model: m.model }); }); });
  var byEquip = {}; units.forEach(function (u) { byEquip[u.equip.toUpperCase()] = u; });
  var f = { type: 'equipment', priority: 'Medium', due: '', assignee: D.techs.indexOf(D.user.name) >= 0 ? D.user.name : '' };
  function label(list, v) { return (list.find(function (x) { return x[0] === v; }) || [])[1]; }
  function star(on) { return on ? ' <span class="req" aria-hidden="true">*</span>' : ''; }

  el.innerHTML =
    '<section class="view screen wo-new">' +
      UI.nav({ close: 'Cancel', title: 'New Order', right: '' }) +
      '<form class="pane with-bar" id="wo-form" novalidate autocomplete="off">' +
        (p.addpn && ARA.part(p.addpn) ? '<p class="or-wohead wn-adds">' + icon('box') + '<span>Adds <b>' + Math.max(1, +p.addqty || 1) + ' × ' + esc(ARA.part(p.addpn).name) + '</b> once created</span></p>' : '') +
        (p.diag && ARA.diagPending && ARA.diagPending.length ? '<p class="or-wohead wn-adds">' + icon('box') + '<span>Adds <b>' + ARA.diagPending.length + ' part' + (ARA.diagPending.length === 1 ? '' : 's') + ' from ' + esc(ARA.diagPendingFrom || 'Diagnostics') + '</b> once created</span></p>' : '') +
        '<h2 class="form-lbl" id="lbl-type">Order Type <span class="req" aria-hidden="true">*</span></h2>' +
        '<button class="field pick" type="button" id="f-type" aria-haspopup="dialog" aria-labelledby="lbl-type f-type-v"><span class="pick-v" id="f-type-v"><b></b></span>' + icon('angle-small-down', 'chev') + '</button>' +
        '<label class="form-lbl" for="f-equip" id="lbl-equip"></label>' +
        '<div class="field with-act" id="fld-equip"><input id="f-equip" type="text" placeholder="e.g. FL-094" autocapitalize="characters" spellcheck="false" aria-describedby="err-equip f-auto">' +
          '<button class="fld-act" type="button" id="f-equip-pick" aria-label="Choose from fleet">' + icon('truck-side') + '</button></div>' +
        '<p class="field-err" id="err-equip" hidden>Equipment # is required.</p>' +
        '<p class="field-note" id="f-auto" hidden></p>' +
        '<div class="form-2"><div><label class="form-lbl" for="f-make">Make</label><div class="field"><input id="f-make" type="text" placeholder="e.g. Skyjack"></div></div>' +
          '<div><label class="form-lbl" for="f-model">Model</label><div class="field"><input id="f-model" type="text" placeholder="e.g. SJIII 3219"></div></div></div>' +
        '<label class="form-lbl" for="f-serial">Serial #</label>' +
        '<div class="field"><input id="f-serial" type="text" placeholder="e.g. SJ3219-00847" autocapitalize="characters" spellcheck="false"></div>' +
        '<label class="form-lbl" for="f-issue" id="lbl-issue"></label>' +
        '<div class="field" id="fld-issue"><input id="f-issue" type="text" placeholder="Describe the fault or maintenance task" aria-describedby="err-issue"></div>' +
        '<p class="field-err" id="err-issue" hidden>Please describe the issue.</p>' +
        '<h2 class="form-lbl" id="lbl-pri">Priority</h2>' +
        '<div class="wo-seg" role="radiogroup" aria-labelledby="lbl-pri">' + PRI.map(function (x) {
          return '<button type="button" role="radio" aria-checked="' + (x[0] === f.priority) + '" data-pri="' + x[0] + '">' + x[1] + '</button>';
        }).join('') + '</div>' +
        '<h2 class="form-lbl" id="lbl-due"></h2>' +
        '<button class="field pick" type="button" id="f-due" aria-haspopup="dialog" aria-labelledby="lbl-due f-due-v" aria-describedby="err-due"><span class="pick-v" id="f-due-v"></span>' + icon('calendar', 'chev') + '</button>' +
        '<p class="field-err" id="err-due" hidden>A due date is required.</p>' +
        '<h2 class="form-lbl" id="lbl-asg">Assignee</h2>' +
        '<button class="field pick" type="button" id="f-asg" aria-haspopup="dialog" aria-labelledby="lbl-asg f-asg-v"><span class="pick-v" id="f-asg-v"></span>' + icon('angle-small-down', 'chev') + '</button>' +
        '<label class="form-lbl" for="f-oid">Order ID <span class="lbl-hint">(RentalMan / ERP, optional)</span></label>' +
        '<div class="field"><input id="f-oid" type="text" placeholder="e.g. RM-10122" autocapitalize="characters" spellcheck="false"></div>' +
      '</form>' +
      UI.bottomBar('<button class="btn primary" type="submit" form="wo-form">Create Order</button>') +
    '</section><div class="layer" id="layer"></div>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });
  var form = el.querySelector('#wo-form'), $ = function (s) { return el.querySelector(s); };
  var equip = $('#f-equip'), issue = $('#f-issue'), layer = $('#layer');
  var detachKb = IOS.attachKeyboard(el);
  var tried = p.state === 'error';

  function needs() { return f.type === 'equipment' || f.type === 'pm'; }
  function show() {
    var eq = needs();
    $('#f-type-v b').textContent = label(TYPES, f.type);
    $('#lbl-equip').innerHTML = 'Equipment #' + (eq ? star(true) + ' <span class="lbl-hint">(fills make, model, serial)</span>' : ' <span class="lbl-hint">(optional)</span>');
    $('#lbl-issue').innerHTML = eq ? 'Fault / Issue' + star(true) : 'Fault / Issue / Description';
    $('#lbl-due').innerHTML = 'Due Date' + star(eq);
    $('#f-due-v').innerHTML = f.due ? '<b>' + esc(UI.dateLabel(f.due)) + '</b>' : '<b class="pick-ph">Choose a date</b>';
    $('#f-asg-v').innerHTML = f.assignee ? '<b>' + esc(f.assignee) + '</b>' : '<b class="pick-ph">Unassigned</b>';
  }
  function setErr(fld, err, ok) { $(err).hidden = ok; $(fld).classList.toggle('invalid', !ok); }
  function validate() {
    var eq = needs();
    var okE = !eq || !!equip.value.trim(), okI = !eq || !!issue.value.trim(), okD = !eq || !!f.due;
    setErr('#fld-equip', '#err-equip', okE); setErr('#fld-issue', '#err-issue', okI); setErr('#f-due', '#err-due', okD);
    return okE && okI && okD;
  }
  // a known unit fills make, model and serial, as web's Equipment # does on leaving the field
  function autofill() {
    var u = byEquip[equip.value.trim().toUpperCase()];
    if (!u) return;
    equip.value = u.equip;
    $('#f-make').value = u.make || ''; $('#f-model').value = u.model || ''; $('#f-serial').value = u.serial || '';
    var n = $('#f-auto'); n.textContent = 'Filled from ' + u.equip + ': ' + [u.make, u.model].join(' ') + ' · ' + u.serial; n.hidden = false;
    if (tried) validate();
  }
  // a sheet of choices (Order Type, Assignee)
  function choose(title, list, value, done) {
    IOS.hideKeyboard(true);
    var sh = IOS.sheet(layer, '<div class="sheet-hd util"><h2 id="ch-t">' + esc(title) + '</h2><button class="close" type="button" aria-label="Close" data-ch-x>' + icon('cross-small') + '</button></div>' +
      '<div class="opt-group" role="radiogroup" aria-labelledby="ch-t">' + list.map(function (x) {
        return '<button class="opt" type="button" role="radio" aria-checked="' + (x[0] === value) + '" data-ch="' + esc(x[0]) + '"><span class="main"><b>' + esc(x[1]) + '</b>' + (x[2] ? '<small>' + esc(x[2]) + '</small>' : '') + '</span>' + icon('check', 'tick') + '</button>';
      }).join('') + '</div>', { label: 'ch-t' });
    sh.el.addEventListener('click', function (e) {
      var t = e.target.closest('button');
      if (!t) return;
      if (t.hasAttribute('data-ch-x')) { sh.close(); return; }
      if (t.dataset.ch != null) { done(t.dataset.ch); show(); if (tried) validate(); sh.close(); }
    });
  }
  function pickUnit() {
    IOS.hideKeyboard(true);
    var sheet = IOS.sheet(layer,
      '<div class="ap-pick">' +
        '<div class="sheet-hd util"><h2 id="ap-t">Equipment</h2><button class="close" type="button" aria-label="Close" data-ap-x>' + icon('cross-small') + '</button></div>' +
        '<label class="sr-only" for="ap-q">Search fleet</label>' +
        '<div class="field ap-q">' + icon('search') + '<input id="ap-q" type="search" placeholder="Unit, machine, branch or serial" autocomplete="off"></div>' +
        '<div class="ap-list"><div class="opt-group" role="radiogroup" aria-labelledby="ap-t">' + units.map(function (u) {
          return '<button class="opt" type="button" role="radio" aria-checked="' + (u.equip === equip.value.trim().toUpperCase()) + '" data-equip="' + u.equip + '" data-q="' + esc((u.equip + ' ' + u.machine + ' ' + u.location + ' ' + u.serial).toLowerCase()) + '">' +
            '<span class="main"><b>' + esc(u.equip) + ' · ' + esc(u.machine) + '</b><small>' + esc(u.location) + ' · ' + esc(u.serial) + '</small></span>' + icon('check', 'tick') + '</button>';
        }).join('') + '</div><p class="ap-none" hidden>No unit matches.</p></div>' +
      '</div>', { label: 'ap-t' });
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
      if (t.dataset.equip) { equip.value = t.dataset.equip; autofill(); sheet.close(); }
    });
    s.querySelector('.ap-list').addEventListener('pointerdown', function (e) { e.stopPropagation(); });
  }
  function addDays(n) { var x = ARA.tx.today(); x.setDate(x.getDate() + n); return x; }
  function long(d) { return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }
  function create() {
    IOS.hideKeyboard(true);
    tried = true;
    if (!validate()) {
      var first = el.querySelector('.field-err:not([hidden])');
      if (first) form.scrollTo({ top: Math.max(0, first.offsetTop - 160), behavior: ARA.reducedMotion ? 'auto' : 'smooth' });
      return;
    }
    var ev = equip.value.trim(), u = byEquip[ev.toUpperCase()] || { equip: ev, machine: ev };
    var make = $('#f-make').value.trim() || u.make || '', model = $('#f-model').value.trim() || u.model || '';
    var machine = make && model ? make + ' ' + model : u.machine || ev || label(TYPES, f.type);
    var due = f.due ? long(new Date(f.due + 'T12:00:00')) : long(addDays(f.priority === 'High' ? 2 : f.priority === 'Medium' ? 5 : 10));
    var prior = D.workOrders.find(function (w) { return w.equip === u.equip; });
    var id = String(1 + ARA.allWorkOrders().reduce(function (m, x) { return Math.max(m, +x.id || 0); }, 100000));
    var w = { id: id, issue: issue.value.trim() || label(TYPES, f.type), equip: u.equip || '', machine: machine, serial: $('#f-serial').value.trim() || u.serial || null,
      status: 'Open', tone: 'danger', updated: 'Just now', assignee: f.assignee || null, due: due, priority: f.priority,
      warranty: prior ? prior.warranty : null, opened: long(ARA.tx.today()), kind: f.type, externalId: $('#f-oid').value.trim() || null,
      desc: '', log: [['Today', 'Opened by ' + D.user.name + (f.assignee ? ', assigned to ' + f.assignee : '')]] };
    ARA.state.newWOs.unshift(w);
    ARA.save();
    // opened from Add part's Create new work order: the part goes on the new work order, which becomes current
    if (p.addpn && ARA.part(p.addpn)) {
      ARA.state.currentWo = id; ARA.save();
      ARA.addToCart(p.addpn, Math.max(1, +p.addqty || 1), id, {});
      ARA.toast('Order #' + id + ' created with ' + p.addpn, 'check');
    } else if (p.diag && ARA.diagPending && ARA.diagPending.length) {
      // opened from the Diagnostic Assistant's cart: its parts go on the new work order (web shape for parts outside the catalog)
      ARA.state.currentWo = id;
      ARA.diagPending.forEach(function (it) { var line = ARA.addToCart(it.partNo, it.qty, id, {}); if (line && !ARA.part(it.partNo)) { line.description = it.desc; line.vendor = 'Skyjack'; line.price = it.price || 0; } });
      ARA.diagPending = null; ARA.diagPendingFrom = null; ARA.save();
      ARA.toast('Work order #' + id + ' created', 'check');
    } else ARA.toast('Order #' + id + ' created', 'check');
    ARA.replace('work-order', 'fade', { id: id });
  }

  el.addEventListener('click', function (e) {
    if (e.target.closest('[data-close]')) { ARA.close('work-orders'); return; }
    var t = e.target.closest('button');
    if (!t || layer.contains(t)) return;
    if (t.id === 'f-type') { choose('Order Type', TYPES, f.type, function (v) { f.type = v; }); return; }
    if (t.id === 'f-asg') { choose('Assignee', [['', 'Unassigned']].concat(D.techs.map(function (x) { return [x, x, 'Technician']; })), f.assignee, function (v) { f.assignee = v; }); return; }
    if (t.id === 'f-equip-pick') { pickUnit(); return; }
    if (t.id === 'f-due') { IOS.hideKeyboard(true); UI.datePicker(layer, { value: f.due, min: ARA.tx.iso ? ARA.tx.iso(ARA.tx.today()) : '', title: 'Due Date', onPick: function (v) { f.due = v; show(); if (tried) validate(); } }); return; }
    if (t.dataset.pri) { f.priority = t.dataset.pri; t.parentNode.querySelectorAll('[data-pri]').forEach(function (b) { b.setAttribute('aria-checked', String(b === t)); }); }
  });
  equip.addEventListener('blur', autofill);
  equip.addEventListener('input', function () { $('#f-auto').hidden = true; if (tried) validate(); });
  issue.addEventListener('input', function () { if (tried) validate(); });
  form.addEventListener('submit', function (e) { e.preventDefault(); create(); });
  show();
  if (tried) validate();
  return detachKb;
};
