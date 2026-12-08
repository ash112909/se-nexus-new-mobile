/* Knowledge Base (B7; DES-26 Knowledge Base and News & Bulletins surfaces; legacy mobile 58 and 59).
   1 library for what the fleet should know: recalls, service bulletins, supplier notices and how-to
   articles. Large title, a search field in the header group, kind chips that scroll, rows that open the
   item (article view). Manuals stay in their own library; a row at the foot links there.
   State: #/kb   #/kb?kind=Recall   #/kb?q=lowering */
ARA.views.kb = function (el, p) {
  var D = ARA.data, UI = ARA.ui, esc = ARA.esc, icon = ARA.icon;
  var KINDS = [['all', 'All'], ['Recall', 'Recalls'], ['Bulletin', 'Bulletins'], ['Notice', 'Notices'], ['Article', 'Articles']];
  var kind = KINDS.some(function (k) { return k[0] === p.kind; }) ? p.kind : 'all';
  var q = p.q || '';

  // news items and articles in 1 list: { id, kind, title, summary, meta }
  function items() {
    return D.news.map(function (n) {
      var m = n.machine ? ARA.machine(n.machine) : null;
      return { id: n.id, kind: n.kind, title: n.title, summary: n.summary, meta: (m ? m.name + ' · ' : '') + n.date };
    }).concat(D.kb.map(function (a) {
      return { id: a.id, kind: 'Article', title: a.title, summary: a.summary, meta: a.topic + ' · ' + a.minutes + ' min read' };
    }));
  }
  function match(x, k) {
    if (k !== 'all' && x.kind !== k) return false;
    return !q.trim() || ARA.hitTokens([x.title, x.summary, x.kind, x.meta].join(' '), ARA.qTokens(q));
  }
  var TONE = { Recall: 'danger', Bulletin: 'warning', Notice: 'neutral', Article: 'info' };
  function pills() { return UI.pills('Kind', KINDS.map(function (k) { return [k[0], k[1], items().filter(function (x) { return match(x, k[0]); }).length]; }), kind); }
  function row(x) {
    return '<button class="row kb-row" type="button" data-go="article" data-id="' + x.id + '">' +
      '<span class="main"><span class="kb-kind">' + UI.chip(x.kind === 'Article' ? 'Article' : x.kind, TONE[x.kind]) + '<small>' + esc(x.meta) + '</small></span>' +
      '<b>' + ARA.hl(x.title, q) + '</b><small class="kb-sum">' + ARA.hl(x.summary, q) + '</small></span>' + icon('angle-small-right', 'chev') + '</button>';
  }
  function list() {
    var list = items().filter(function (x) { return match(x, kind); });
    if (!list.length) return UI.empty({ icon: 'search', tone: 'neutral', title: 'Nothing matches' + (q.trim() ? ' "' + q.trim() + '"' : ''), text: 'Try another word, or show every kind.', action: { label: 'Clear search and filters', attrs: ' data-clear' } });
    return UI.overline(list.length + ' item' + (list.length === 1 ? '' : 's')) + '<div class="list">' + list.map(row).join('') + '</div>';
  }

  el.innerHTML = '<section class="view screen kbase">' +
    UI.nav({ back: 'Home', title: 'Knowledge Base', large: true, below: '<div class="nav-search"><label class="form-lbl" for="kb-q">Search the knowledge base</label>' +
      '<div class="field">' + icon('search') + '<input type="text" id="kb-q" value="' + esc(q) + '" placeholder="Search bulletins, recalls and articles" autocomplete="off" enterkeyhint="search">' +
      '<button type="button" class="fl-x" data-qx aria-label="Clear search"' + (q ? '' : ' hidden') + '>' + icon('cross-small') + '</button></div></div><div id="kb-pills">' + pills() + '</div>' }) +
    '<div class="pane"><div id="kb-list">' + list() + '</div>' +
      UI.overline('Manuals') + '<div class="list">' + UI.row({ title: 'Manuals & Docs', sub: D.manuals.length + ' manuals and bulletins by machine', lead: '<span class="lead-ico">' + icon('book-alt') + '</span>', data: { go: 'manuals' } }) + '</div>' +
    '</div></section>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });

  var input = el.querySelector('#kb-q');
  function render() {
    el.querySelector('#kb-pills').innerHTML = pills();
    el.querySelector('#kb-list').innerHTML = list();
    el.querySelector('[data-qx]').hidden = !q;
    var h = [];
    if (kind !== 'all') h.push('kind=' + kind);
    if (q.trim()) h.push('q=' + encodeURIComponent(q.trim()));
    history.replaceState(null, '', '#/kb' + (h.length ? '?' + h.join('&') : ''));
  }
  input.addEventListener('input', function () { q = input.value; render(); });
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } });
  el.addEventListener('click', function (e) {
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('button');
    if (!t || t.closest('[inert]')) return;
    if (t.dataset.pill) { kind = t.dataset.pill; var kp = {}; if (kind !== 'all') kp.kind = kind; if (q) kp.q = q; ARA.setParams(kp); render(); return; }
    if (t.hasAttribute('data-qx')) { q = ''; input.value = ''; render(); input.focus(); return; }
    if (t.hasAttribute('data-clear')) { q = ''; input.value = ''; kind = 'all'; render(); }
  });
};
