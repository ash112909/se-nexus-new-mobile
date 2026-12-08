/* Command palette (DES-35 Search Navigation Controls; DES-34 Enter to the results page), iPhone and iPad
   with a hardware keyboard. Cmd+K or Ctrl+K anywhere after sign in opens it; it never shows on touch alone.
     typing        quick picks: pages, then records (work orders, parts, units, orders, manuals,
                   knowledge base) matched by every word, the query highlighted
     Up / Down     move the selection (wraps); the selection scrolls into view
     Enter         opens the selected pick; with no pick selected, a free-text query goes to the full
                   Parts search results page
     Esc           closes; focus returns to where it was
   ARA.palette.open(q) opens it from code (captures, presenter). */
(function () {
  'use strict';
  var X = window.ARA, esc = X.esc, icon = X.icon;
  var PAGES = [
    ['home', 'Home', 'home'], ['work-orders', 'Work Orders', 'clipboard-list'], ['approvals', 'Approvals', 'shopping-cart-check'],
    ['orders', 'Order History', 'time-past'], ['fleet', 'Fleet', 'truck-side'], ['search', 'Search Parts', 'search'],
    ['suppliers', 'Browse Catalog', 'grid-alt'], ['recommended', 'Recommended Parts', 'star'], ['lists', 'Shopping Lists', 'list'],
    ['cart', 'Cart', 'shopping-cart'], ['manuals', 'Manuals & Docs', 'book-alt'], ['kb', 'Knowledge Base', 'notebook'],
    ['notifications', 'Notifications', 'bell'], ['scan', 'Scan Asset Tag', 'barcode-read'],
  ];
  var host = null, sel = -1, items = [], lastFocus = null;

  function records(q) {
    var tk = X.qTokens(q), out = [];
    if (!tk.length) return out;
    var hit = function (s) { return X.hitTokens(s, tk); };
    X.allWorkOrders().filter(function (w) { return hit('#' + w.id + ' ' + w.id + ' ' + w.issue + ' ' + w.equip + ' ' + w.machine); }).slice(0, 3)
      .forEach(function (w) { out.push(['Work orders', 'clipboard-list', 'Work order #' + w.id + ' · ' + w.issue, w.equip + ' · ' + w.status, 'work-order', { id: w.id }]); });
    X.searchParts(q, {}).groups.slice(0, 3).forEach(function (g) { var r = X.partRoute(g.lead); out.push(['Parts', 'box', g.lead.name, g.lead.pn + ' · ' + X.supplierOf(g.lead.pn).name, r[0], r[1]]); });
    X.searchFleet(q).slice(0, 3).forEach(function (a) { out.push(['Fleet', 'truck-side', a.equip + ' · ' + a.machine, a.serial + ' · ' + a.location, 'asset', { id: a.equip }]); });
    X.searchOrders(q).slice(0, 2).forEach(function (o) { out.push(['Orders', 'receipt', o.po, o.supplier + ' · ' + o.status, 'order', { po: o.po }]); });
    X.searchManuals(q).slice(0, 2).forEach(function (h) { out.push(['Manuals', 'book-alt', h.m.title, h.sec ? h.sec.title + ' · page ' + h.page : 'Opens at page 1', 'manual', { id: h.m.id, page: String(h.page) }]); });
    X.searchNews(q).concat(X.searchKb(q)).slice(0, 3).forEach(function (k) { out.push(['Knowledge Base', k.kind === 'Article' ? 'notebook' : 'megaphone', k.title, k.kind + ' · ' + k.meta, 'article', { id: k.id }]); });
    return out;
  }
  function build(q) {
    var tk = X.qTokens(q);
    var pages = PAGES.filter(function (p) { return !tk.length || X.hitTokens(p[1], tk); }).slice(0, tk.length ? 4 : 14)
      .map(function (p) { return ['Go to', p[2], p[1], '', p[0], null]; });
    return pages.concat(records(q));
  }
  function render(q) {
    items = build(q);
    var list = host.querySelector('.cp-list'), group = null, html = '';
    items.forEach(function (it, i) {
      if (it[0] !== group) { group = it[0]; html += '<div class="cp-group" role="presentation">' + esc(group) + '</div>'; }
      html += '<button class="cp-item" type="button" role="option" id="cp-' + i + '" data-i="' + i + '" aria-selected="' + (i === sel) + '">' + icon(it[1]) +
        '<span class="main"><b>' + X.hl(it[2], q) + '</b>' + (it[3] ? '<small>' + X.hl(it[3], q) + '</small>' : '') + '</span></button>';
    });
    if (!items.length) html = '<div class="cp-group">No quick picks. Enter searches parts for "' + esc(q) + '"</div>';
    list.innerHTML = html;
    host.querySelector('input').setAttribute('aria-activedescendant', sel >= 0 ? 'cp-' + sel : '');
  }
  function move(d) {
    if (!items.length) return;
    sel = sel < 0 ? (d > 0 ? 0 : items.length - 1) : (sel + d + items.length) % items.length;
    host.querySelectorAll('.cp-item').forEach(function (b) { b.setAttribute('aria-selected', String(+b.dataset.i === sel)); });
    host.querySelector('input').setAttribute('aria-activedescendant', 'cp-' + sel);
    var b = host.querySelector('#cp-' + sel);
    if (b) b.scrollIntoView({ block: 'nearest' });
  }
  function choose(i) {
    var it = items[i];
    close();
    X.go(it[4], it[5]);
  }
  var release = null;
  function close() {
    if (!host) return;
    if (release) { release(); release = null; }
    host.remove(); host = null; sel = -1;
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
  }
  function open(q) {
    if (host) return;
    lastFocus = document.activeElement;
    var dev = document.getElementById('device') || document.body;
    host = document.createElement('div');
    host.className = 'cp-host';
    host.innerHTML = '<div class="cp-dim" data-cp-close></div><div class="cp" role="dialog" aria-modal="true" aria-label="Command palette">' +
      '<div class="cp-field">' + icon('search') + '<input type="text" role="combobox" aria-expanded="true" aria-controls="cp-list" aria-autocomplete="list" placeholder="Jump to a page or record" autocomplete="off" spellcheck="false"><kbd>esc</kbd></div>' +
      '<div class="cp-list" id="cp-list" role="listbox" aria-label="Quick picks"></div>' +
      '<div class="cp-foot"><span><kbd>↑</kbd> <kbd>↓</kbd> move</span><span><kbd>↵</kbd> open</span><span><kbd>esc</kbd> close</span></div></div>';
    dev.appendChild(host);
    var input = host.querySelector('input');
    input.value = q || '';
    render(input.value);
    input.addEventListener('input', function () { sel = -1; render(input.value.trim()); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'Enter') {
        e.preventDefault();
        if (sel >= 0) choose(sel);
        else if (input.value.trim()) { var v = input.value.trim(); close(); X.addRecent && X.addRecent('parts', v); X.go('search', { q: v }); }
      }
    });
    host.addEventListener('click', function (e) {
      if (e.target.closest('[data-cp-close]')) { close(); return; }
      var b = e.target.closest('.cp-item');
      if (b) choose(+b.dataset.i);
    });
    input.focus({ preventScroll: true });
    // 1016 (review F02): the rest of the screen is inert and Tab stays in the palette
    if (window.IOS && IOS.modal) release = IOS.modal(host.querySelector('.cp'), { onEscape: close });
  }
  X.palette = { open: open, close: close, isOpen: function () { return !!host; } };
  document.addEventListener('keydown', function (e) {
    if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'k') return;
    var route = location.hash.replace(/^#\/?/, '').split('?')[0];
    if (!X.state.signedIn || /^(splash|login|push)$/.test(route)) return;
    e.preventDefault();
    if (host) close(); else open('');
  });
})();
