/* Order History (B3, legacy mobile 25, web 31; DES-32 Orders Search, DES-26 scoped entry). Section root
   with a large title. Status pills: All, Open (Submitted, Backordered, Shipped), Shipped, Delivered,
   Backordered, each with its count for the current query. A search field scoped to orders matches the PO
   number, work order number, the part numbers and names of its items, and the supplier; every word must
   match. The status filter narrows in place together with the query; matches are highlighted and a
   matching item is named on the card. Query and filter are kept for the session (ARA.state.search.orders).
   Newest first: orders placed in this session, then the seeded history.
   State: #/orders?filter=Open&q=JLG-4120-415 */
ARA.views.orders = function (el, p) {
  var D = ARA.data, UI = ARA.ui, esc = ARA.esc, icon = ARA.icon, money = ARA.money;
  var F = { All: null, Open: ['Recorded', 'Submitted', 'Requested', 'Backordered', 'Shipped'], Shipped: ['Shipped'], Delivered: ['Delivered'], Backordered: ['Backordered'], Cancelled: ['Cancelled'] };
  var S = ARA.state.search || (ARA.state.search = {});
  var mem = S.orders || (S.orders = { q: '', filter: 'All', recent: [] });
  var fromUrl = p.filter != null || p.q != null;
  var filter = F.hasOwnProperty(p.filter) ? p.filter : fromUrl ? 'All' : (F.hasOwnProperty(mem.filter) ? mem.filter : 'All');
  var q = p.q != null ? p.q : fromUrl ? '' : (mem.q || '');

  function tokens(s) { return String(s || '').toLowerCase().split(/\s+/).filter(Boolean); }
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
  function itemText(i) { var pt = ARA.part(i.pn); return i.pn + ' ' + (pt ? pt.name : ''); }
  function hay(o) { return [o.po, o.wo || '', o.supplier].concat(o.items.map(itemText)).join(' ').toLowerCase(); }
  function found(o) { var t = tokens(q); if (!t.length) return true; var h = hay(o); return t.every(function (w) { return h.indexOf(w) >= 0; }); }
  function matchedItems(o) {
    var t = tokens(q);
    if (!t.length) return [];
    return o.items.filter(function (i) { var h = itemText(i).toLowerCase(); return t.some(function (w) { return h.indexOf(w) >= 0; }); });
  }
  function inFilter(o, f) { return !F[f] || F[f].indexOf(o.status) >= 0; }
  function rows(f) { return ARA.orders().filter(function (o) { return inFilter(o, f) && found(o); }); }
  function pills() { return UI.pills('Filter orders', Object.keys(F).map(function (k) { return [k, k, rows(k).length]; }), filter); }
  function card(o) {
    var lines = o.items.length, hit = matchedItems(o);
    return '<article class="list or-ocard">' +
      '<button class="or-ocard-main" type="button" data-go="order" data-po="' + o.po + '">' +
        '<span class="or-ocard-top"><b>' + hl(o.po, q) + '</b>' + UI.chip(o.status) + '</span>' +
        '<span class="or-ocard-sub">' + hl(o.supplier, q) + ' · Placed ' + esc(o.placed) + '</span>' +
        (hit.length ? '<span class="or-hit">' + hit.map(function (i) { var pt = ARA.part(i.pn); return '<span>' + hl(i.pn, q) + (pt ? ' ' + hl(pt.name, q) : '') + ' · Qty ' + i.qty + '</span>'; }).join('') + '</span>' : '') +
        '<span class="or-ocard-meta"><span>' + lines + ' line item' + (lines === 1 ? '' : 's') + '</span><b>' + money(o.total) + '</b></span>' +
      '</button>' +
      (o.wo ? '<button class="or-ocard-wo" type="button" data-go="work-order" data-id="' + o.wo + '">' + icon('clipboard-list') + '<span>Work order #' + hl(o.wo, q) + '</span>' + icon('angle-small-right', 'chev') + '</button>' : '') +
    '</article>';
  }
  function recents() {
    var seen = {}, list = (mem.recent || []).concat(D.recentSearches.orders || []).filter(function (r) { var k = r.toLowerCase(); if (seen[k]) return false; seen[k] = 1; return true; }).slice(0, 5);
    if (!list.length) return '';
    return UI.overline('Recent order searches') + '<div class="list fl-recent">' + list.map(function (r) {
      return '<button class="row fl-recent-row" type="button" data-recent="' + esc(r) + '">' + icon('time-past') + '<span class="main"><b>' + esc(r) + '</b></span>' + icon('angle-small-right', 'chev') + '</button>';
    }).join('') + '</div>';
  }
  function list() {
    var r = rows(filter), h = q.trim() ? '' : recents();
    if (!r.length) {
      var other = q.trim() && filter !== 'All' ? rows('All').length : 0;
      return h + UI.empty({ icon: 'receipt', tone: 'neutral',
        title: q.trim() ? 'No ' + (filter === 'All' ? '' : filter.toLowerCase() + ' ') + 'orders match "' + q.trim() + '"' : 'No ' + filter.toLowerCase() + ' orders',
        text: q.trim() ? 'Search by PO number, work order number, part number or supplier.' : 'Orders appear here once they are placed.',
        action: other ? { label: other + ' in all statuses: show all', attrs: ' data-pill="All"' } : q.trim() ? { label: 'Clear search', attrs: ' data-qx' } : null });
    }
    return h + (q.trim() ? UI.overline(r.length + (r.length === 1 ? ' order matches' : ' orders match')) : '') + r.map(card).join('');
  }

  el.innerHTML = '<section class="view screen or-orders">' + UI.nav({ back: 'Home', title: 'Order History', large: true, below: '<div class="nav-search">' + '<label class="form-lbl sx-lbl" for="or-q">Search orders by PO, work order, part or supplier</label>' +
      '<div class="field sx-find or-find">' + icon('search') + '<input type="text" id="or-q" value="' + esc(q) + '" placeholder="Search orders by PO, part or supplier" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="search">' +
        '<button type="button" class="fl-x" data-qx aria-label="Clear search"' + (q ? '' : ' hidden') + '>' + icon('cross-small') + '</button></div>' + '</div>' + '<div id="or-pills">' + pills() + '</div>' }) +
    '<div class="pane">' +
      
      '<div id="or-list">' + list() + '</div>' +
    '</div></section>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });

  var listEl = el.querySelector('#or-list'), input = el.querySelector('#or-q'), timer;
  function save() { mem.q = q; mem.filter = filter; ARA.save(); }
  function sync() {
    var h = [];
    if (filter !== 'All') h.push('filter=' + filter);
    if (q.trim()) h.push('q=' + encodeURIComponent(q.trim()));
    history.replaceState(null, '', '#/orders' + (h.length ? '?' + h.join('&') : ''));
  }
  function render() {
    el.querySelector('#or-pills').innerHTML = pills();
    listEl.innerHTML = list();
    el.querySelector('[data-qx]').hidden = !q;
    save(); sync();
  }
  function remember() {
    var s = q.trim();
    if (s.length < 2) return;
    mem.recent = [s].concat((mem.recent || []).filter(function (r) { return r.toLowerCase() !== s.toLowerCase(); })).slice(0, 5);
    ARA.save();
  }
  input.addEventListener('input', function () { q = input.value; clearTimeout(timer); timer = setTimeout(render, 120); });
  input.addEventListener('blur', remember);
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { clearTimeout(timer); q = input.value; render(); remember(); IOS.hideKeyboard(true); } });
  el.addEventListener('click', function (e) {
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('button');
    if (!t || t.closest('[inert]')) return;
    if (t.dataset.pill) { filter = t.dataset.pill; render(); el.querySelector('.pane').scrollTop = 0; return; }
    if (t.hasAttribute('data-qx')) { q = ''; input.value = ''; render(); return; }
    if (t.dataset.recent) { q = t.dataset.recent; input.value = q; render(); remember(); }
  });
  var detachKb = IOS.attachKeyboard(el);
  return function () { clearTimeout(timer); detachKb(); };
};
