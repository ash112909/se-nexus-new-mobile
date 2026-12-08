/* Manuals and documents (B7; DES-31 Manuals Search, DES-26 scoped entry). Machine pills under the header
   plate, a search field scoped to manuals, language (All, English, Spanish) and document type filters,
   recent manual searches, then the documents.
   Search matches titles, the machine, section headings and section text (sections[].text). Each result
   shows its document type badge (Text, Scanned, Mixed) and language. Text documents list up to 2 matching
   sections with a highlighted snippet and "Section 4.3 · page 4"; choosing one opens the viewer at that
   page. Scanned and mixed documents match at document level only and open at page 1.
   Query and filters are kept for the session (ARA.state.search.manuals).
   State: #/manuals?m=1930ES&type=Service&lang=es&q=seal */
ARA.views.manuals = function (el, p) {
  var D = ARA.data, esc = ARA.esc, icon = ARA.icon, UI = ARA.ui;
  var MACHINES = [['all', 'All']].concat(Object.keys(D.machines).map(function (k) { return [k, D.machines[k].name]; }));
  var TYPES = ['Service', 'Operator', 'Bulletin', 'Parts'];
  var TONE = { Service: 'info', Operator: 'neutral', Bulletin: 'warning', Parts: 'success' };
  var LANGS = [['any', 'All'], ['en', 'English'], ['es', 'Spanish']];
  var LANG = { en: 'English', es: 'Spanish' };
  var FORMAT = { text: 'Text', scan: 'Scanned', mixed: 'Mixed' };
  var S = ARA.state.search || (ARA.state.search = {});
  var mem = S.manuals || (S.manuals = { q: '', m: 'all', type: null, lang: 'any', recent: [] });
  var fromUrl = p.m != null || p.type != null || p.lang != null || p.q != null;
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
  function base() { return D.manuals.filter(function (d) { return (m === 'all' || d.machine === m) && (lang === 'any' || d.language === lang); }); }
  function pick() { return base().filter(function (d) { return !type || d.type === type; }).map(hit).filter(Boolean); }
  function typeChips() {
    var b = base().map(hit).filter(Boolean).map(function (h) { return h.doc; });
    return '<div class="mn-types" role="group" aria-label="Document type">' + TYPES.map(function (t) {
      var n = b.filter(function (d) { return d.type === t; }).length;
      return '<button type="button" class="mn-type" aria-pressed="' + (type === t) + '" data-type="' + t + '"' + (n || type === t ? '' : ' disabled') + '>' + t + ' <span>' + n + '</span></button>';
    }).join('') + '</div>';
  }
  function langSeg() {
    return UI.pills('Language', LANGS.map(function (l) {
      return [l[0], l[1], D.manuals.filter(function (d) { return (m === 'all' || d.machine === m) && (l[0] === 'any' || d.language === l[0]); }).map(hit).filter(Boolean).length];
    }), lang);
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
        '<button type="button" class="fl-x" data-qx aria-label="Clear search"' + (q ? '' : ' hidden') + '>' + icon('cross-small') + '</button></div>' + '</div>' + '<div id="mn-pills">' + UI.pills('Machine', MACHINES, m) + '</div>' }) +
    '<div class="pane">' +
      
      '<div class="mn-lang" id="mn-lang">' + langSeg() + '</div>' +
      '<div id="mn-types">' + typeChips() + '</div>' +
      '<div id="mn-list">' + list() + '</div>' +
      '<p class="mn-note">' + icon('info') + 'Bulletins also reach you in Notifications.</p>' +
    '</div></section><div class="layer" id="layer"></div>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });

  function save() { mem.q = q; mem.m = m; mem.type = type; mem.lang = lang; ARA.save(); }
  function sync() {
    var h = [];
    if (m !== 'all') h.push('m=' + m);
    if (type) h.push('type=' + type);
    if (lang !== 'any') h.push('lang=' + lang);
    if (q.trim()) h.push('q=' + encodeURIComponent(q.trim()));
    history.replaceState(null, '', '#/manuals' + (h.length ? '?' + h.join('&') : ''));
  }
  function render(all) {
    if (all) el.querySelector('#mn-pills').innerHTML = UI.pills('Machine', MACHINES, m);
    el.querySelector('#mn-lang').innerHTML = langSeg();
    el.querySelector('#mn-types').innerHTML = typeChips();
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
    if (t.dataset.pill && t.closest('#mn-lang')) { lang = t.dataset.pill; render(false); return; }
    if (t.dataset.pill) { m = t.dataset.pill; if (type && !base().some(function (d) { return d.type === type; })) type = null; render(true); return; }
    if (t.dataset.type) { type = type === t.dataset.type ? null : t.dataset.type; render(false); return; }
    if (t.hasAttribute('data-qx')) { q = ''; input.value = ''; render(false); return; }
    if (t.dataset.recent) { q = t.dataset.recent; input.value = q; render(false); remember(); return; }
    if (t.hasAttribute('data-clear')) { m = 'all'; type = null; lang = 'any'; q = ''; input.value = ''; render(true); return; }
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
