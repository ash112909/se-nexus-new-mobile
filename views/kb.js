/* Knowledge Base (B7; DES-26), mobile. 1208 (owner): the same library logic as web's #/kb (views/kb.js there):
   recalls, service bulletins and supplier notices (data.news) and how-to articles (data.kb) in 1 list, filtered by
   Type, Date (All time, last 30, 60 or 90 days, a custom range) and Supplier (the machine's supplier), and by the
   search words in title, summary, kind and meta. Rows open the item (#/article). Viewing only: no article manager,
   editor or CMS-posted items on mobile.
   State: #/kb   #/kb?kind=Recall   #/kb?date=30d   #/kb?date=custom&cfrom=2026-10-01&cto=2026-10-07   #/kb?by=JLG   #/kb?q=lowering */
ARA.views.kb = function (el, p) {
  var D = ARA.data, UI = ARA.ui, esc = ARA.esc, icon = ARA.icon;
  var KINDS = [['all', 'All'], ['Recall', 'Recalls'], ['Bulletin', 'Bulletins'], ['Notice', 'Notices'], ['Article', 'Articles']];
  var DATES = [['all', 'All time'], ['30d', 'Last 30 days'], ['60d', 'Last 60 days'], ['90d', 'Last 90 days'], ['custom', 'Custom range']];
  var TONE = { Recall: 'danger', Bulletin: 'warning', Notice: 'neutral', Article: 'info' };
  var kind = KINDS.some(function (k) { return k[0] === p.kind; }) ? p.kind : 'all';
  var date = DATES.some(function (d) { return d[0] === p.date; }) ? p.date : 'all';
  var by = D.suppliers.some(function (s) { return s.id === p.by; }) ? p.by : 'all';
  var q = p.q || '', customFrom = p.cfrom || '', customTo = p.cto || '';

  function supplierId(machineId) {
    if (!machineId || !D.machines[machineId]) return null;
    return D.machines[machineId].supplier || null;
  }
  function parseItemDate(str) {
    if (!str) return null;
    var d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(str) ? str + 'T00:00:00' : str);
    return isNaN(d.getTime()) ? null : d;
  }
  function dateInRange(dateStr) {
    if (date === 'all') return true;
    var d = parseItemDate(dateStr);
    if (!d) return false;
    var now = ARA.tx.today(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (date === '30d') return d >= new Date(+today - 30 * 86400000);
    if (date === '60d') return d >= new Date(+today - 60 * 86400000);
    if (date === '90d') return d >= new Date(+today - 90 * 86400000);
    if (date === 'custom') {
      if (customFrom && d < new Date(customFrom + 'T00:00:00')) return false;
      if (customTo && d > new Date(customTo + 'T23:59:59')) return false;
      return true;
    }
    return true;
  }
  // news items and articles in 1 list, as on web
  function items() {
    return D.news.map(function (n) {
      var mc = n.machine ? ARA.machine(n.machine) : null;
      return { id: n.id, kind: n.kind, title: n.title, summary: n.summary, meta: (mc ? mc.name + ' · ' : '') + n.date, dateStr: n.date || null, supplier: supplierId(n.machine) };
    }).concat(D.kb.map(function (a) {
      return { id: a.id, kind: 'Article', title: a.title, summary: a.summary, meta: a.topic + ' · ' + a.minutes + ' min read', dateStr: null, supplier: supplierId(a.machine) };
    }));
  }
  function match(x, k) {
    if (k !== 'all' && x.kind !== k) return false;
    if (date !== 'all' && !dateInRange(x.dateStr)) return false;
    if (by !== 'all' && x.supplier !== by) return false;
    return !q.trim() || ARA.hitTokens([x.title, x.summary, x.kind, x.meta].join(' '), ARA.qTokens(q));
  }

  function pills() { return UI.pills('Type', KINDS.map(function (k) { return [k[0], k[1]]; }), kind); }
  function tools() {
    var dl = date === 'custom' ? (customFrom || customTo ? UI.dateRangeLabel(customFrom, customTo) : 'Custom range') : DATES.find(function (d) { return d[0] === date; })[1];
    var sup = by === 'all' ? 'All suppliers' : D.suppliers.find(function (s) { return s.id === by; }).name;
    return '<div class="kb-tools">' +
      '<button class="ord-date' + (date !== 'all' ? ' on' : '') + '" type="button" data-kb-date aria-haspopup="dialog" aria-label="Date range: ' + esc(dl) + '">' + icon('calendar') + esc(dl) + icon('angle-small-down') + '</button>' +
      '<button class="ord-date' + (by !== 'all' ? ' on' : '') + '" type="button" data-kb-by aria-haspopup="dialog" aria-label="Supplier: ' + esc(sup) + '">' + icon('building') + esc(sup) + icon('angle-small-down') + '</button></div>';
  }
  function row(x) {
    return '<button class="row kb-row" type="button" data-go="article" data-id="' + esc(x.id) + '">' +
      '<span class="main"><span class="kb-kind">' + UI.chip(x.kind, TONE[x.kind] || 'neutral') + '<small>' + esc(x.meta) + '</small></span>' +
      '<b>' + esc(x.title) + '</b><small class="kb-sum">' + esc(x.summary) + '</small></span>' + icon('angle-small-right', 'chev') + '</button>';
  }
  function list() {
    var l = items().filter(function (x) { return match(x, kind); });
    if (!l.length) return UI.empty({ icon: 'search', tone: 'neutral', title: 'Nothing matches' + (q.trim() ? ' "' + q.trim() + '"' : ''), text: 'Try another word, or show every kind.', action: { label: 'Clear search and filters', attrs: ' data-clear' } });
    return UI.overline(l.length + ' item' + (l.length === 1 ? '' : 's')) + '<div class="list">' + l.map(row).join('') + '</div>';
  }

  el.innerHTML = '<section class="view screen kbase">' +
    UI.nav({ back: 'Home', title: 'Knowledge Base', large: true, below: '<div class="nav-search"><label class="form-lbl" for="kb-q">Search the knowledge base</label>' +
      '<div class="field">' + icon('search') + '<input type="text" id="kb-q" value="' + esc(q) + '" placeholder="Search bulletins, recalls and articles" autocomplete="off" enterkeyhint="search">' +
      '<button type="button" class="fl-x" data-qx aria-label="Clear search"' + (q ? '' : ' hidden') + '>' + icon('cross-small') + '</button></div></div><div id="kb-pills">' + pills() + '</div>' }) +
    '<div class="pane"><p class="meta-line"><span>' + esc(D.news.length + ' bulletins, recalls and notices · ' + D.kb.length + ' how-to articles') + '</span></p>' +
      '<div id="kb-tools">' + tools() + '</div><div id="kb-list">' + list() + '</div></div></section>' +
    '<div class="layer" id="kb-layer"></div>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });

  var input = el.querySelector('#kb-q'), X_DELAY = ARA.reducedMotion ? 0 : 320;
  function render() {
    el.querySelector('#kb-pills').innerHTML = pills();
    el.querySelector('#kb-tools').innerHTML = tools();
    el.querySelector('#kb-list').innerHTML = list();
    el.querySelector('[data-qx]').hidden = !q;
    var h = [];
    if (kind !== 'all') h.push('kind=' + kind);
    if (date !== 'all') h.push('date=' + encodeURIComponent(date));
    if (date === 'custom' && customFrom) h.push('cfrom=' + customFrom);
    if (date === 'custom' && customTo) h.push('cto=' + customTo);
    if (by !== 'all') h.push('by=' + encodeURIComponent(by));
    if (q.trim()) h.push('q=' + encodeURIComponent(q.trim()));
    history.replaceState(null, '', '#/kb' + (h.length ? '?' + h.join('&') : ''));
  }
  function chooseRange() {
    UI.rangePicker(el.querySelector('#kb-layer'), { from: customFrom, to: customTo, title: 'Date range',
      onPick: function (a, b) { date = 'custom'; customFrom = a || ''; customTo = b || ''; render(); } });
  }
  function chooseDate() {
    IOS.actionSheet({ title: 'Date range', actions: DATES.map(function (d) {
      return { label: d[1] + (d[0] === 'custom' ? '…' : '') + (date === d[0] ? ' ✓' : ''), handler: function () {
        if (d[0] === 'custom') { setTimeout(chooseRange, X_DELAY); return; }
        date = d[0]; customFrom = ''; customTo = ''; render(); } };
    }).concat([{ label: 'Cancel', style: 'cancel' }]) });
  }
  function chooseBy() {
    IOS.actionSheet({ title: 'Supplier', actions: [['all', 'All suppliers']].concat(D.suppliers.map(function (s) { return [s.id, s.name]; })).map(function (s) {
      return { label: s[1] + (by === s[0] ? ' ✓' : ''), handler: function () { by = s[0]; render(); } };
    }).concat([{ label: 'Cancel', style: 'cancel' }]) });
  }
  input.addEventListener('input', function () { q = input.value; render(); });
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } });
  el.addEventListener('click', function (e) {
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('button');
    if (!t || t.closest('[inert]')) return;
    if (t.dataset.pill) { kind = t.dataset.pill; render(); return; }
    if (t.hasAttribute('data-kb-date')) { chooseDate(); return; }
    if (t.hasAttribute('data-kb-by')) { chooseBy(); return; }
    if (t.hasAttribute('data-qx')) { q = ''; input.value = ''; render(); input.focus(); return; }
    if (t.hasAttribute('data-clear')) { q = ''; input.value = ''; kind = 'all'; date = 'all'; by = 'all'; customFrom = ''; customTo = ''; render(); }
  });
};
