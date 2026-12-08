/* Manuals and documents (B7; DES-31 Manuals Search, DES-26 scoped entry). A search field scoped to manuals and
   web's 4 filters (1208, owner: the same as web's #/manuals): Supplier (All suppliers, then each supplier with
   manuals), Machine (All machines, then each model), Type (All types, then Service, Operator, Bulletin and Parts
   with counts of what the other filters and the search leave; empty types cannot be chosen) and Language (All
   languages, English, Spanish). Changing supplier, machine or language drops a type that no longer has documents.
   Recent manual searches, then the documents.
   Search matches titles, the machine, section headings and section text (sections[].text). Each result
   shows its document type badge (Text, Scanned, Mixed) and language. Text documents list up to 2 matching
   sections with a highlighted snippet and "Section 4.3 · page 4"; choosing one opens the viewer at that
   page. Scanned and mixed documents match at document level only and open at page 1.
   Query and filters are kept for the session (ARA.state.search.manuals).
   State: #/manuals?sup=JLG&m=1930ES&type=Service&lang=es&q=seal */
ARA.views.manuals = function (el, p) {
  var D = ARA.data, esc = ARA.esc, icon = ARA.icon, UI = ARA.ui;
  var MACHINES = [['all', 'All machines']].concat(Object.keys(D.machines).map(function (k) { return [k, D.machines[k].name]; }));
  var TYPES = ['Service', 'Operator', 'Bulletin', 'Parts'];
  var TONE = { Service: 'info', Operator: 'neutral', Bulletin: 'warning', Parts: 'success' };
  var LANGS = [['any', 'All languages'], ['en', 'English'], ['es', 'Spanish']];
  var LANG = { en: 'English', es: 'Spanish' };
  var FORMAT = { text: 'Text', scan: 'Scanned', mixed: 'Mixed' };
  var supMap = {};
  D.manuals.forEach(function (d) { var mc = D.machines[d.machine]; if (mc && !supMap[mc.supplier]) supMap[mc.supplier] = mc.make || mc.supplier; });
  var SUPS = [['any', 'All suppliers']].concat(Object.keys(supMap).sort().map(function (k) { return [k, supMap[k]]; }));
  var S = ARA.state.search || (ARA.state.search = {});
  var mem = S.manuals || (S.manuals = { q: '', m: 'all', type: null, lang: 'any', sup: 'any', recent: [] });
  var fromUrl = p.m != null || p.type != null || p.lang != null || p.q != null || p.sup != null;
  var sup = supMap[p.sup] ? p.sup : fromUrl ? 'any' : (mem.sup || 'any');
  var m = D.machines[p.m] ? p.m : fromUrl ? 'all' : (mem.m || 'all');
  var type = TYPES.indexOf(p.type) >= 0 ? p.type : fromUrl ? null : mem.type;
  var lang = LANG[p.lang] ? p.lang : fromUrl ? 'any' : (mem.lang || 'any');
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
  function has(h, t) { h = h.toLowerCase(); return t.every(function (w) { return h.indexOf(w) >= 0; }); }
  var searchable = function (d) { return d.format === 'text'; };
  // { doc, sections: [matching sections, text documents only], page: where the viewer opens }
  function hit(d) {
    var t = tokens(q), mc = D.machines[d.machine];
    if (!t.length) return { doc: d, sections: [], page: 1 };
    var secs = d.sections || [];
    var docHay = [d.title, mc.name, d.type, FORMAT[d.format], LANG[d.language]].concat(secs.map(function (s) { return s.title + ' ' + (searchable(d) ? s.text : ''); })).join(' ');
    if (!has(docHay, t)) return null;
    var found = searchable(d) ? secs.filter(function (s) { return has(s.title + ' ' + s.text, t); }) : [];
    return { doc: d, sections: found.slice(0, 2), page: found.length ? found[0].page : 1 };
  }
  // as web: machine, language and supplier, then the search; type on top
  function inSupplier(d) { return sup === 'any' || (D.machines[d.machine] && D.machines[d.machine].supplier === sup); }
  function base() { return D.manuals.filter(function (d) { return (m === 'all' || d.machine === m) && (lang === 'any' || d.language === lang) && inSupplier(d); }).map(hit).filter(Boolean); }
  function pick() { return base().filter(function (h) { return !type || h.doc.type === type; }); }
  function typeCount(t) { return base().filter(function (h) { return h.doc.type === t; }).length; }
  function dropType() { if (type && !base().some(function (h) { return h.doc.type === type; })) type = null; }
  function chip(key, label, on, name) {
    return '<button class="ord-date' + (on ? ' on' : '') + '" type="button" data-flt="' + key + '" aria-haspopup="dialog" aria-label="' + esc(name + ': ' + label) + '">' + esc(label) + icon('angle-small-down') + '</button>';
  }
  function filters() {
    var lbl = function (list, v) { return list.find(function (x) { return x[0] === v; })[1]; };
    return '<div class="mn-flts" role="group" aria-label="Filters">' +
      chip('sup', lbl(SUPS, sup), sup !== 'any', 'Supplier') + chip('m', lbl(MACHINES, m), m !== 'all', 'Machine') +
      chip('type', type ? type + ' (' + typeCount(type) + ')' : 'All types', !!type, 'Document type') + chip('lang', lbl(LANGS, lang), lang !== 'any', 'Language') + '</div>';
  }
  function choose(key) {
    var opts, cur, title;
    if (key === 'sup') { opts = SUPS; cur = sup; title = 'Supplier'; }
    else if (key === 'm') { opts = MACHINES; cur = m; title = 'Machine'; }
    else if (key === 'lang') { opts = LANGS; cur = lang; title = 'Language'; }
    else { title = 'Document type'; cur = type || ''; opts = [['', 'All types']].concat(TYPES.filter(function (t) { return typeCount(t) || type === t; }).map(function (t) { return [t, t + ' (' + typeCount(t) + ')']; })); }
    IOS.actionSheet({ title: title, actions: opts.map(function (o) {
      return { label: o[1] + (o[0] === cur ? ' ✓' : ''), handler: function () {
        if (key === 'type') type = o[0] || null;
        else { if (key === 'sup') sup = o[0]; else if (key === 'm') m = o[0]; else lang = o[0]; dropType(); }
        render();
      } };
    }).concat([{ label: 'Cancel', style: 'cancel' }]) });
  }
  function secLabel(s) { var n = /^(\d+(?:\.\d+)*)\s/.exec(s.title); return (n ? 'Section ' + n[1] : s.title) + ' · page ' + s.page; }
  function snippet(text) {
    var t = tokens(q), low = text.toLowerCase(), at = -1;
    t.forEach(function (w) { var i = low.indexOf(w); if (i >= 0 && (at < 0 || i < at)) at = i; });
    if (at < 0) at = 0;
    var start = Math.max(0, at - 36);
    if (start > 0) { var sp = text.indexOf(' ', start); if (sp >= 0 && sp < at) start = sp + 1; }
    var end = Math.min(text.length, start + 120);
    if (end < text.length) { var sp2 = text.lastIndexOf(' ', end); if (sp2 > at) end = sp2; }
    return (start > 0 ? '…' : '') + hl(text.slice(start, end), q) + (end < text.length ? '…' : '');
  }
  function badges(d) {
    return '<span class="mn-meta">' + UI.chip(d.type, TONE[d.type]) + '<span class="mn-fmt f-' + d.format + '">' + FORMAT[d.format] + '</span>' +
      '<span>' + LANG[d.language] + ' · ' + d.pages + ' pages</span></span>';
  }
  function row(h) {
    var d = h.doc, qq = tokens(q).length;
    var note = qq && !searchable(d) ? '<span class="mn-scan">' + icon('picture') + (d.format === 'scan' ? 'Scanned' : 'Mixed') + ', opens at page 1</span>' : '';
    return '<button class="row mn-row" type="button" data-doc="' + d.id + '"' + (h.page > 1 ? ' data-page="' + h.page + '"' : '') + '>' +
      '<span class="mn-ico ' + TONE[d.type] + '">' + icon(d.type === 'Bulletin' ? 'megaphone' : 'document') + '</span>' +
      '<span class="main"><b>' + hl(d.title, q) + '</b><small>' + hl(D.machines[d.machine].name, q) + ' · ' + esc(d.edition) + '</small>' + badges(d) + note + '</span>' +
      icon('angle-small-right', 'chev') + '</button>' +
      h.sections.map(function (s) {
        return '<button class="row mn-sec" type="button" data-doc="' + d.id + '" data-page="' + s.page + '">' +
          '<span class="main"><b>' + hl(s.title, q) + '</b><span class="mn-snip">' + snippet(s.text) + '</span><small>' + esc(secLabel(s)) + '</small></span>' +
          icon('angle-small-right', 'chev') + '</button>';
      }).join('');
  }
  function recents() {
    var seen = {}, list = (mem.recent || []).concat(D.recentSearches.manuals || []).filter(function (r) { var k = r.toLowerCase(); if (seen[k]) return false; seen[k] = 1; return true; }).slice(0, 5);
    if (!list.length) return '';
    return UI.overline('Recent manual searches') + '<div class="list fl-recent">' + list.map(function (r) {
      return '<button class="row fl-recent-row" type="button" data-recent="' + esc(r) + '">' + icon('time-past') + '<span class="main"><b>' + esc(r) + '</b></span>' + icon('angle-small-right', 'chev') + '</button>';
    }).join('') + '</div>';
  }
  function list() {
    var items = pick(), h = q.trim() ? '' : recents();
    if (!items.length) return h + UI.empty({ icon: 'document', tone: 'neutral', title: q.trim() ? 'No manuals match "' + q.trim() + '"' : 'No documents match',
      text: q.trim() ? 'Try a section name such as seal replacement, or another machine or language.' : 'Try another machine, language or type.', action: { label: 'Clear search and filters', attrs: ' data-clear' } });
    var n = items.length + ' document' + (items.length === 1 ? '' : 's');
    return h + UI.overline(q.trim() ? n + ' match' + (items.length === 1 ? 'es' : '') : n) +
      (q.trim() ? items.map(function (x) { return '<div class="list mn-hit">' + row(x) + '</div>'; }).join('') : '<div class="list">' + items.map(row).join('') + '</div>');
  }

  el.innerHTML = '<section class="view screen mn">' +
    UI.nav({ back: 'Home', title: 'Manuals & Docs', large: true, below: '<div class="nav-search">' + '<label class="form-lbl sx-lbl" for="mn-q">Search manuals</label>' +
      '<div class="field sx-find mn-find">' + icon('search') + '<input type="text" id="mn-q" value="' + esc(q) + '" placeholder="Search manuals by title or section" autocomplete="off" enterkeyhint="search">' +
        '<button type="button" class="fl-x" data-qx aria-label="Clear search"' + (q ? '' : ' hidden') + '>' + icon('cross-small') + '</button></div>' + '</div>' + '<div id="mn-flts">' + filters() + '</div>' }) +
    '<div class="pane">' +
      
      '<div id="mn-list">' + list() + '</div>' +
      '<p class="mn-note">' + icon('info') + 'Bulletins also reach you in Notifications.</p>' +
    '</div></section><div class="layer" id="layer"></div>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });

  function save() { mem.q = q; mem.m = m; mem.type = type; mem.lang = lang; mem.sup = sup; ARA.save(); }
  function sync() {
    var h = [];
    if (sup !== 'any') h.push('sup=' + sup);
    if (m !== 'all') h.push('m=' + m);
    if (type) h.push('type=' + type);
    if (lang !== 'any') h.push('lang=' + lang);
    if (q.trim()) h.push('q=' + encodeURIComponent(q.trim()));
    history.replaceState(null, '', '#/manuals' + (h.length ? '?' + h.join('&') : ''));
  }
  function render() {
    el.querySelector('#mn-flts').innerHTML = filters();
    el.querySelector('#mn-list').innerHTML = list();
    el.querySelector('[data-qx]').hidden = !q;
    save(); sync();
  }
  function remember() {
    var s = q.trim();
    if (s.length < 2) return;
    mem.recent = [s].concat((mem.recent || []).filter(function (r) { return r.toLowerCase() !== s.toLowerCase(); })).slice(0, 5);
    ARA.save();
  }
  var input = el.querySelector('#mn-q'), timer;
  input.addEventListener('input', function () { q = input.value; clearTimeout(timer); timer = setTimeout(function () { render(false); }, 120); });
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { clearTimeout(timer); q = input.value; render(false); remember(); IOS.hideKeyboard(true); } });
  el.addEventListener('click', function (e) {
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('button');
    if (!t || t.closest('[inert]')) return;
    if (t.dataset.flt) { choose(t.dataset.flt); return; }
    if (t.hasAttribute('data-qx')) { q = ''; input.value = ''; render(false); return; }
    if (t.dataset.recent) { q = t.dataset.recent; input.value = q; render(false); remember(); return; }
    if (t.hasAttribute('data-clear')) { m = 'all'; type = null; lang = 'any'; sup = 'any'; q = ''; input.value = ''; render(); return; }
    if (t.dataset.doc) {
      remember();
      var d = D.manuals.find(function (x) { return x.id === t.dataset.doc; });
      var pg = d && searchable(d) && t.dataset.page ? t.dataset.page : null;
      ARA.go('manual', pg ? { id: t.dataset.doc, page: pg } : { id: t.dataset.doc });
    }
  });
  var detachKb = IOS.attachKeyboard(el);
  return function () { clearTimeout(timer); detachKb(); };
};
