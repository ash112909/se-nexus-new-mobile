/* Fleet (DES-28 Fleet Asset Search, DES-26 scoped entry). 1208 (owner): the same data as web's #/fleet: the units
   at the chosen location (the profile's location; "<location> · N units" under the search), a search field scoped
   to the fleet, a status filter (All, In service, Operational) with counts for the current query, and 1 card per
   unit with web's table columns: equipment, make and model, serial, year, location, status and hours.
   Status as web: In service when the unit has a work order that is not Closed or Cancelled, else Operational.
   Search matches equipment number, serial (exact and partial: JL1930-044 finds every JL1930-044xx), model, make and
   location; every word must match; exact equipment or serial matches sort first.
   Query and status filter are kept for the session (ARA.state.search.fleet).
   State: #/fleet?q=JL1930-044&status=Operational */
ARA.views.fleet = function (el, p) {
  var D = ARA.data, UI = ARA.ui, esc = ARA.esc, icon = ARA.icon;
  var STATUS = ['All', 'In service', 'Operational'];
  var S = ARA.state.search || (ARA.state.search = {});
  var mem = S.fleet || (S.fleet = { q: '', status: 'All' });
  var q = p.q != null ? p.q : (mem.q || '');
  var status = STATUS.indexOf(p.status) >= 0 ? p.status : (STATUS.indexOf(mem.status) >= 0 ? mem.status : 'All');

  var openWOEquip = {};
  ARA.allWorkOrders().forEach(function (w) { if (w.status !== 'Closed' && w.status !== 'Cancelled') openWOEquip[w.equip] = true; });
  function assetStatus(equip) { return openWOEquip[equip] ? 'In service' : 'Operational'; }

  function tokens(s) { return String(s || '').toLowerCase().split(/\s+/).filter(Boolean); }
  function hay(a) { return [a.equip, a.serial, a.model, a.machine, a.make, a.location].join(' ').toLowerCase(); }
  function rank(a, query) {
    var s = query.trim().toLowerCase();
    if (a.equip.toLowerCase() === s || a.serial.toLowerCase() === s) return 0;
    if (a.equip.toLowerCase().indexOf(s) === 0 || a.serial.toLowerCase().indexOf(s) === 0) return 1;
    return 2;
  }
  function search(list, query) {
    var t = tokens(query);
    if (!t.length) return list.slice();
    return list.filter(function (a) { var h = hay(a); return t.every(function (w) { return h.indexOf(w) >= 0; }); })
      .sort(function (a, b) { return rank(a, query) - rank(b, query); });
  }
  function matches(st) { return search(ARA.assetsHere(), q).filter(function (a) { return st === 'All' || assetStatus(a.equip) === st; }); }
  function pills() { return UI.pills('Filter by status', STATUS.map(function (s) { return [s, s, matches(s).length]; }), status); }
  function sub() { return icon('marker') + '<span><b>' + esc(ARA.locationLabel().name) + '</b> · ' + ARA.assetsHere().length + ' units</span>'; }
  function row(a) {
    var st = assetStatus(a.equip);
    return '<button class="row fl-row" type="button" data-asset="' + esc(a.equip) + '">' +
      '<span class="main"><span class="fl-top"><b>' + esc(a.equip) + '</b>' + UI.chip(st, st === 'In service' ? 'warning' : 'success') + '</span>' +
        '<span class="fl-mm">' + esc(a.make) + ' ' + esc(a.machine.replace(a.make + ' ', '')) + ' · ' + a.year + '</span>' +
        '<small><span class="fl-serial">' + esc(a.serial) + '</span> · ' + esc(a.location) + '</small>' +
        '<small>' + a.hours.toLocaleString('en-US') + ' h</small></span>' +
      icon('angle-small-right', 'chev') + '</button>';
  }
  function body() {
    var rows = matches(status), here = ARA.state.location !== 'all';
    if (!rows.length) {
      var elsewhere = here ? search(ARA.assets(), q).filter(function (a) { return status === 'All' || assetStatus(a.equip) === status; }).length : 0;
      return UI.empty({ icon: 'search', tone: 'neutral', title: q.trim() ? 'No units match "' + q.trim() + '"' : 'No ' + status.toLowerCase() + ' units',
        text: (q.trim() ? 'Check the equipment number or try part of the serial, for example JL1930-044.' : 'Nothing has this status.') + (here ? ' Showing ' + ARA.locationLabel().name + ' only.' : ''),
        action: elsewhere ? { label: 'Show all locations (' + elsewhere + ' more)', attrs: ' data-all-loc' } : status !== 'All' ? { label: 'Show all statuses', attrs: ' data-pill="All"' } : q.trim() ? { label: 'Clear search', attrs: ' data-clear' } : null });
    }
    return UI.overline(q.trim() || status !== 'All' ? rows.length + ' of ' + ARA.assetsHere().length + ' units' : rows.length + ' units') +
      '<div class="list fl-list">' + rows.map(row).join('') + '</div>';
  }

  el.innerHTML = '<section class="view screen fl">' +
    UI.nav({ back: 'Home', title: 'Fleet', large: true, below: '<div class="nav-search"><label class="form-lbl fl-lbl" for="fl-q">Search fleet</label>' +
      '<div class="field fl-find">' + icon('search') + '<input type="text" id="fl-q" value="' + esc(q) + '" placeholder="Equipment, serial or model" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="search">' +
        '<button type="button" class="fl-x" data-clear aria-label="Clear search"' + (q ? '' : ' hidden') + '>' + icon('cross-small') + '</button></div></div><div id="fl-pills">' + pills() + '</div>' }) +
    '<div class="pane"><p class="meta-line fl-sub" id="fl-sub">' + sub() + '</p><div id="fl-body">' + body() + '</div></div></section>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });

  var input = el.querySelector('#fl-q');
  function save() { mem.q = q; mem.status = status; ARA.save(); }
  function sync() {
    var h = [];
    if (q.trim()) h.push('q=' + encodeURIComponent(q.trim()));
    if (status !== 'All') h.push('status=' + encodeURIComponent(status));
    history.replaceState(null, '', '#/fleet' + (h.length ? '?' + h.join('&') : ''));
  }
  function render() {
    el.querySelector('#fl-pills').innerHTML = pills();
    el.querySelector('#fl-sub').innerHTML = sub();
    el.querySelector('#fl-body').innerHTML = body();
    el.querySelector('.fl-x').hidden = !q;
    save(); sync();
  }
  var timer;
  input.addEventListener('input', function () { q = input.value; clearTimeout(timer); timer = setTimeout(render, 120); });
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { clearTimeout(timer); q = input.value; render(); IOS.hideKeyboard(true); } });
  el.addEventListener('click', function (e) {
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('button');
    if (!t || t.closest('[inert]')) return;
    if (t.dataset.pill) { status = t.dataset.pill; render(); el.querySelector('.pane').scrollTop = 0; return; }
    if (t.hasAttribute('data-clear')) { q = ''; input.value = ''; render(); return; }
    if (t.hasAttribute('data-all-loc')) { ARA.state.location = 'all'; render(); ARA.toast('Showing All locations', 'marker'); return; }
    if (t.dataset.asset) ARA.go('asset', { id: t.dataset.asset });
  });
  var detachKb = IOS.attachKeyboard(el);
  return function () { clearTimeout(timer); detachKb(); };
};
