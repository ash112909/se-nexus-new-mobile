/* Fleet (DES-28 Fleet Asset Search, DES-26 scoped entry). Section root: large title, status filter under
   the header plate, the chosen location (the same choice as the profile sheet), a search field scoped to
   the fleet, recent fleet searches, 1 grouped row per unit.
   Search matches equipment number, serial (exact and partial: JL1930-044 finds every JL1930-044xx),
   model, make and location; every word must match; exact equipment or serial matches sort first.
   Query and status filter are kept for the session (ARA.state.search.fleet).
   State: #/fleet?q=JL1930-044&status=Down */
ARA.views.fleet = function (el, p) {
  var D = ARA.data, UI = ARA.ui, esc = ARA.esc, icon = ARA.icon;
  var STATUS = ['All', 'In service', 'Service due', 'Down'];
  var S = ARA.state.search || (ARA.state.search = {});
  var mem = S.fleet || (S.fleet = { q: '', status: 'All', recent: [] });
  var q = p.q != null ? p.q : (mem.q || '');
  var status = STATUS.indexOf(p.status) >= 0 ? p.status : (STATUS.indexOf(mem.status) >= 0 ? mem.status : 'All');

  function tokens(s) { return String(s || '').toLowerCase().split(/\s+/).filter(Boolean); }
  // escape text and mark every query word inside it
  function hl(text, query) {
    text = String(text); var t = tokens(query);
    if (!t.length) return esc(text);
    var low = text.toLowerCase(), on = [];
    t.forEach(function (w) { var i = low.indexOf(w); while (i >= 0) { for (var k = i; k < i + w.length; k++) on[k] = 1; i = low.indexOf(w, i + w.length); } });
    var out = '', open = false;
    for (var i = 0; i < text.length; i++) {
      if (on[i] && !open) { out += '<mark class="mark-hl">'; open = true; }
      if (!on[i] && open) { out += '</mark>'; open = false; }
      out += esc(text[i]);
    }
    return out + (open ? '</mark>' : '');
  }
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
  function matches(st) { return search(ARA.assetsHere(), q).filter(function (a) { return st === 'All' || a.status === st; }); }
  function pills() { return UI.pills('Filter by status', STATUS.map(function (s) { return [s, s, matches(s).length]; }), status); }
  function locLine() {
    var l = ARA.locationLabel(), n = ARA.assetsHere().length;
    return '<button class="fl-loc" type="button" data-loc-open aria-label="Location: ' + esc(l.name) + ', ' + n + ' units. Change location">' +
      icon('marker') + '<span><b>' + esc(l.name) + '</b> · ' + n + ' units</span><span class="fl-loc-chg">Change</span></button>';
  }
  function recents() {
    var seen = {}, list = (mem.recent || []).concat(D.recentSearches.fleet || []).filter(function (r) { var k = r.toLowerCase(); if (seen[k]) return false; seen[k] = 1; return true; }).slice(0, 5);
    if (!list.length) return '';
    return UI.overline('Recent fleet searches') + '<div class="list fl-recent">' + list.map(function (r) {
      return '<button class="row fl-recent-row" type="button" data-recent="' + esc(r) + '">' + icon('time-past') + '<span class="main"><b>' + esc(r) + '</b></span>' + icon('angle-small-right', 'chev') + '</button>';
    }).join('') + '</div>';
  }
  function row(a) {
    return '<button class="row fl-row" type="button" data-asset="' + esc(a.equip) + '">' + UI.thumb() +
      '<span class="main"><span class="fl-top"><b>' + hl(a.equip, q) + '</b>' + UI.chip(a.status) + '</span>' +
        '<span class="fl-mm">' + hl(a.make, q) + ' ' + hl(a.machine.replace(a.make + ' ', ''), q) + ' · ' + a.year + '</span>' +
        '<small>' + hl(a.serial, q) + ' · ' + hl(a.location, q) + '</small>' +
        '<small>' + a.hours.toLocaleString('en-US') + ' hours</small></span>' +
      icon('angle-small-right', 'chev') + '</button>';
  }
  function body() {
    var items = matches(status), h = '';
    if (!q.trim()) h += recents();
    if (!items.length) {
      var elsewhere = ARA.state.location !== 'all' ? search(ARA.assets(), q).filter(function (a) { return status === 'All' || a.status === status; }).length : 0;
      var where = ARA.locationLabel().name;
      h += UI.empty({ icon: 'search', tone: 'neutral', title: q.trim() ? 'No units match "' + q.trim() + '"' : 'No ' + status.toLowerCase() + ' units',
        text: (q.trim() ? 'Check the equipment number or try part of the serial, for example JL1930-044.' : 'Nothing has this status') + (ARA.state.location !== 'all' ? ' Showing ' + where + ' only.' : ''),
        action: elsewhere ? { label: elsewhere + ' at other locations: show all locations', attrs: ' data-all-loc' } : status !== 'All' ? { label: 'Show all statuses', attrs: ' data-pill="All"' } : q.trim() ? { label: 'Clear search', attrs: ' data-clear' } : null });
      return h;
    }
    h += UI.overline(q.trim() || status !== 'All' ? items.length + ' of ' + ARA.assetsHere().length + ' units' : items.length + ' units') +
      '<div class="list fl-list">' + items.map(row).join('') + '</div>';
    return h;
  }

  el.innerHTML = '<section class="view screen fl">' +
    UI.nav({ back: 'Home', title: 'Fleet', large: true, right: '<button class="plate" type="button" data-go="scan" aria-label="Scan asset tag">' + icon('barcode-read') + '</button>' + UI.cartBtn(), below: '<div class="nav-search">' + '<label class="form-lbl fl-lbl" for="fl-q">Search fleet by equipment, serial, model</label>' +
      '<div class="field fl-find">' + icon('search') + '<input type="text" id="fl-q" value="' + esc(q) + '" placeholder="Search fleet by equipment or serial" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="search">' +
        '<button type="button" class="fl-x" data-clear aria-label="Clear search"' + (q ? '' : ' hidden') + '>' + icon('cross-small') + '</button></div>' + '</div>' + '<div id="fl-pills">' + pills() + '</div>' }) +
    '<div class="pane">' +
      
      '<div id="fl-loc">' + locLine() + '</div>' +
      '<div id="fl-body">' + body() + '</div>' +
    '</div></section><div class="layer" id="layer"></div>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });

  var input = el.querySelector('#fl-q'), layer = el.querySelector('#layer'), sheet = null;
  function save() { mem.q = q; mem.status = status; ARA.save(); }
  function sync() {
    var h = [];
    if (q.trim()) h.push('q=' + encodeURIComponent(q.trim()));
    if (status !== 'All') h.push('status=' + encodeURIComponent(status));
    history.replaceState(null, '', '#/fleet' + (h.length ? '?' + h.join('&') : ''));
  }
  function render() {
    el.querySelector('#fl-pills').innerHTML = pills();
    el.querySelector('#fl-loc').innerHTML = locLine();
    el.querySelector('#fl-body').innerHTML = body();
    el.querySelector('.fl-x').hidden = !q;
    save(); sync();
  }
  function remember() {
    var s = q.trim();
    if (s.length < 2) return;
    mem.recent = [s].concat((mem.recent || []).filter(function (r) { return r.toLowerCase() !== s.toLowerCase(); })).slice(0, 5);
    ARA.save();
  }
  var timer;
  input.addEventListener('input', function () { q = input.value; clearTimeout(timer); timer = setTimeout(render, 120); });
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { clearTimeout(timer); q = input.value; render(); remember(); IOS.hideKeyboard(true); } });

  function openLocations() {
    var rows = [{ id: 'all', name: 'All locations', sub: ARA.assets().length + ' units' }].concat(D.locations.map(function (l) {
      return { id: l.id, name: l.name, sub: ARA.assets().filter(function (a) { return a.location === l.name; }).length + ' units · ' + l.address };
    }));
    sheet = IOS.sheet(layer,
      '<div class="sheet-hd"><h2 id="fl-loc-t">Location</h2><p>The same choice as in your profile</p><button class="close" type="button" aria-label="Close" data-x>' + icon('cross-small') + '</button></div>' +
      '<div class="group" role="radiogroup" aria-labelledby="fl-loc-t" data-select="manual">' + rows.map(function (r) {
        var on = ARA.state.location === r.id;
        return '<button class="loc" type="button" role="radio" aria-checked="' + on + '" data-loc="' + r.id + '">' +
          (r.id === 'all' ? ARA.mark() : '<span class="pin">' + icon('marker') + '</span>') +
          '<span class="txt"><b>' + esc(r.name) + '</b><small>' + esc(r.sub) + '</small></span>' + icon('check', 'tick') + '</button>';
      }).join('') + '</div>', { label: 'fl-loc-t', onClose: function () { sheet = null; } });
  }

  el.addEventListener('click', function (e) {
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('button');
    if (!t || t.closest('[inert]')) return;
    if (t.dataset.pill) { status = t.dataset.pill; render(); el.querySelector('.pane').scrollTop = 0; return; }
    if (t.hasAttribute('data-clear')) { q = ''; input.value = ''; render(); return; }
    if (t.dataset.recent) { q = t.dataset.recent; input.value = q; render(); remember(); return; }
    if (t.hasAttribute('data-loc-open')) { openLocations(); return; }
    if (t.hasAttribute('data-x')) { sheet && sheet.close(); return; }
    if (t.hasAttribute('data-all-loc')) { ARA.state.location = 'all'; render(); ARA.toast('Showing all locations', 'marker'); return; }
    if (t.dataset.loc) {
      layer.querySelectorAll('.loc').forEach(function (b) { b.setAttribute('aria-checked', String(b === t)); });
      ARA.state.location = t.dataset.loc;
      setTimeout(function () { sheet && sheet.close(); render(); }, ARA.reducedMotion ? 0 : 220);
      return;
    }
    if (t.dataset.asset) { remember(); ARA.go('asset', { id: t.dataset.asset }); }
  });
  var detachKb = IOS.attachKeyboard(el);
  return function () { clearTimeout(timer); detachKb(); };
};
