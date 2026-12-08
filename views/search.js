/* Search (B1, DES-26 / 33 / 34 / 35 / 45 / 52), mobile. Stories: 0929/research/REPORT.md, use cases 3 and 7.
   1 search surface, scoped to 1 type at a time (Parts, Fleet, Manuals, Orders; segmented control). The
   active type is in the placeholder, the control and the results line.
   States:
     #/search                         field focused, type control, filter bar (Parts), recent searches of the type,
                                      described-part examples, browse
     (typing, 2+ characters)          live results of the active type, debounced 250 ms; each settled query is 1
                                      attempt (T3); described words shown as the chips they will become
     #/search?q=seal%20kit            results page (Enter or the keyboard's search key submits at once)
     #/search?q=..&type=fleet         results of another type (rows open asset, manual at its page, order)
     #/search?type=parts&ctx=1        every part in the current filter context
     #/search?q=boom%20cylinder       no results: spelling and part-number suggestions, catalog, filter notice (T5)
   Parts: 1 row per part identity with its supplier options nested (T4); no price or availability (those are
   on the part card, owner 1208); supplier-line hits (no machine) open the supplier's line, not a machine tree.
   Described parts (NLQ, rule based): equipment numbers, serials, models and makes, work orders and part types
   inside free text become filter chips (ARA.setContext) and the rest stays the query.
   Voice (T6, DES-45 use case 7 state 2) is mobile only: the microphone asks for the microphone once (iOS alert),
   then a dictation sheet listens, shows the words as they are heard, and Done submits them as a described part.
     #/search?voice=1   listening, nothing heard yet      #/search?voice=2   the words heard, Done ready
     #/search?voice=ask the iOS microphone permission alert (first use)
   News & Bulletins and Knowledge Base (DES-26) are search types of their own; their rows open the item (article).
   Query, recent searches and the words-made chips live in ARA.state.search[type] (sessionStorage: per tab). */
(function () {
  'use strict';
  var X = window.ARA;

  // ================================================================ search core (same code on web, SE.*)
  var D = X.data;
  var TYPES = [['parts', 'Parts'], ['fleet', 'Fleet'], ['manuals', 'Manuals'], ['orders', 'Orders'], ['news', 'News & Bulletins'], ['kb', 'Knowledge Base']];
  X.SEARCH_TYPES = TYPES;
  X.searchLabel = function (t) { var r = TYPES.find(function (x) { return x[0] === t; }); return r ? r[1] : 'Parts'; };
  X.isSearchType = function (t) { return TYPES.some(function (x) { return x[0] === t; }); };
  // the section a screen belongs to decides which type its search field opens (T1)
  X.searchTypeFor = function (route) {
    if (/^(fleet|asset)$/.test(route)) return 'fleet';
    if (/^(manuals|manual)$/.test(route)) return 'manuals';
    if (/^(orders|order|placed)$/.test(route)) return 'orders';
    if (/^(kb|article)$/.test(route)) return 'kb';
    if (route === 'search' && X.state.search && X.isSearchType(X.state.search.type)) return X.state.search.type;
    return 'parts';
  };
  X.searchMem = function (type) {
    var S = X.state.search || (X.state.search = {});
    return S[type] || (S[type] = { q: '', recent: [] });
  };
  X.recentFor = function (type) {
    var seen = {}, seed = (D.recentSearches && D.recentSearches[type]) || [];
    return (X.searchMem(type).recent || []).concat(seed).filter(function (r) { var k = r.toLowerCase(); if (seen[k]) return false; seen[k] = 1; return true; }).slice(0, 5);
  };
  X.addRecent = function (type, q) {
    q = String(q || '').trim();
    if (q.length < 2) return;
    var m = X.searchMem(type);
    m.recent = [q].concat((m.recent || []).filter(function (r) { return r.toLowerCase() !== q.toLowerCase(); })).slice(0, 6);
    X.save();
  };
  X.countAttempt = function (type) { var m = X.searchMem(type); m.attempts = (m.attempts || 0) + 1; X.save(); };

  // ---------- highlight: escape, wrap every query word in <mark class="mark-hl">
  X.hl = function (text, q) {
    text = String(text == null ? '' : text);
    var low = text.toLowerCase(), on = [];
    for (var z = 0; z < text.length; z++) on.push(0);
    X.qTokens(q).forEach(function (t) {
      [t, t.replace(/-/g, '')].forEach(function (w) {
        if (w.length < 1) return;
        var i = low.indexOf(w);
        while (i >= 0) { for (var k = i; k < i + w.length; k++) on[k] = 1; i = low.indexOf(w, i + w.length); }
      });
    });
    for (var j = 1; j < text.length - 1; j++) if (text[j] === ' ' && on[j - 1] && on[j + 1]) on[j] = 1;
    var out = '', open = false;
    for (var n = 0; n < text.length; n++) {
      if (on[n] && !open) { out += '<mark class="mark-hl">'; open = true; }
      if (!on[n] && open) { out += '</mark>'; open = false; }
      out += X.esc(text[n]);
    }
    return out + (open ? '</mark>' : '');
  };

  // ---------- described part (NLQ), rule based
  var TYPE_WORDS = { seal: 'Seal', seals: 'Seal', 'o-ring': 'Seal', filter: 'Filter', filters: 'Filter', oil: 'Fluid', fluid: 'Fluid', valve: 'Valve', valves: 'Valve', hose: 'Hose', hoses: 'Hose', cylinder: 'Cylinder', cylinders: 'Cylinder' };
  var CONNECT = { for: 1, on: 1, fits: 1, fit: 1, with: 1 };
  function modelIndex() {
    var idx = {}, makes = {};
    Object.keys(D.machines).forEach(function (k) {
      var m = D.machines[k];
      idx[k.toLowerCase()] = k; idx[m.model.toLowerCase().replace(/\s+/g, '')] = k;
      var mk = (m.make || '').toLowerCase(); (makes[mk] = makes[mk] || []).push(k);
      String(m.model).split(/\s+/).forEach(function (w) { if (/\d{3,}/.test(w)) idx[w.toLowerCase()] = k; });
    });
    Object.keys(makes).forEach(function (mk) { if (mk && makes[mk].length === 1 && !idx[mk]) idx[mk] = makes[mk][0]; });
    return idx;
  }
  // returns { raw, text, ents: { wo, equip, serial, model, type }, described }
  X.parseQuery = function (raw) {
    raw = String(raw || '').trim();
    var toks = raw.split(/\s+/).filter(Boolean), used = [], ents = {}, typeWord = null, connect = false, idx = modelIndex();
    function clean(t) { return t.toLowerCase().replace(/^[("“]+|[)"”.,;:!?]+$/g, ''); }
    for (var i = 0; i < toks.length; i++) {
      var t = clean(toks[i]), nx = i + 1 < toks.length ? clean(toks[i + 1]) : '';
      var m;
      if ((t === 'wo' || t === '#' || t === 'order') && /^#?\d{5,6}$/.test(nx) && X.wo(nx.replace('#', ''))) { ents.wo = nx.replace('#', ''); used.push(i, i + 1); i++; continue; }
      if (t === 'work' && nx === 'order' && i + 2 < toks.length && X.wo(clean(toks[i + 2]).replace('#', ''))) { ents.wo = clean(toks[i + 2]).replace('#', ''); used.push(i, i + 1, i + 2); i += 2; continue; }
      if ((m = /^(?:wo)?#?(\d{6})$/.exec(t)) && X.wo(m[1])) { ents.wo = m[1]; used.push(i); continue; }
      if ((m = /^fl-?(\d{3})$/.exec(t)) && X.asset('FL-' + m[1])) { ents.equip = 'FL-' + m[1]; used.push(i); continue; }
      var a = X.assets().find(function (x) { return x.serial.toLowerCase() === t; });
      if (a) { ents.serial = a.serial; used.push(i); continue; }
      if (nx && idx[t + nx]) { ents.model = idx[t + nx]; used.push(i, i + 1); i++; continue; }
      if (idx[t]) { ents.model = idx[t]; used.push(i); continue; }
      if (CONNECT[t]) connect = true;
      if (!typeWord && TYPE_WORDS[t]) typeWord = TYPE_WORDS[t];
    }
    var hasEnt = Object.keys(ents).length > 0;
    var described = hasEnt || (connect && toks.length > 2);
    if (described && typeWord) ents.type = typeWord;
    // the words left: entity words out, connector words at the ends trimmed
    var rest = toks.filter(function (t, k) { return used.indexOf(k) < 0; });
    while (rest.length && X.SEARCH_STOP[clean(rest[rest.length - 1])]) rest.pop();
    while (rest.length && X.SEARCH_STOP[clean(rest[0])]) rest.shift();
    return { raw: raw, text: rest.join(' '), ents: ents, described: described };
  };
  // words-made chips: "on FL-094 (Skyjack SJIII 3219)"
  X.entPhrases = function (ents) {
    var out = [];
    if (ents.wo) { var w = X.wo(ents.wo); out.push(['wo', 'for work order #' + ents.wo + (w ? ' (' + w.equip + ')' : '')]); }
    if (ents.equip) { var a = X.asset(ents.equip); out.push(['equip', 'on ' + ents.equip + (a ? ' (' + a.machine + ')' : '')]); }
    if (ents.serial) { var b = X.asset(ents.serial); out.push(['serial', 'serial ' + ents.serial + (b ? ' (' + b.equip + ')' : '')]); }
    if (ents.model) out.push(['model', 'for the ' + X.machine(ents.model).name]);
    if (ents.type) out.push(['type', 'part type ' + ents.type]);
    return out;
  };
  // commit the words-made chips to the context; they replace the chips the previous described query made
  X.applyWords = function (parsed) {
    var e = parsed.ents, keys = Object.keys(e);
    if (!keys.length) return;
    var mem = X.searchMem('parts');
    (mem.fromWords || []).forEach(function (k) { if (!e[k] && X.ctx()[k]) X.ctxRemove(k); });
    if (e.wo) X.setContext({ wo: e.wo });
    else if (e.equip) X.setContext({ equip: e.equip, wo: null });
    else if (e.serial) { var a = X.asset(e.serial); X.setContext({ serial: e.serial, model: a ? a.model : null, equip: null, wo: null }); }
    else if (e.model && X.ctxModel() !== e.model) X.setContext({ model: e.model, equip: null, serial: null, wo: null });
    else if (e.model) X.setContext({ model: e.model });
    if (e.type) X.setContext({ type: e.type });
    mem.fromWords = keys;
    X.save();
  };

  // ---------- matching per type
  function rank(p, tk, q) {
    var pn = p.pn.toLowerCase(), name = p.name.toLowerCase(), ql = String(q || '').toLowerCase().trim();
    if (ql && pn === ql) return 0;
    if (ql && pn.indexOf(ql) === 0) return 1;
    if (tk.length && name.indexOf(tk[0]) === 0) return 2;
    return 3;
  }
  // parts: groups by identity; ctx scopes; returns { groups, outside, base }
  X.searchParts = function (q, ctx) {
    ctx = ctx || X.ctx();
    var tk = X.qTokens(q);
    var base = tk.length ? D.parts.filter(function (p) { return X.hitTokens(X.partHay(p), tk); }) : D.parts.slice();
    base.sort(function (a, b) { return rank(a, tk, q) - rank(b, tk, q); });
    var inCtx = base.filter(function (p) { return X.partInContext(p, ctx); });
    var g = X.groupParts(inCtx), all = X.groupParts(base);
    return { groups: g, outside: all.length - g.length, base: all.length };
  };
  X.groupParts = function (list) {
    var map = {}, out = [];
    list.forEach(function (p) {
      var k = p.identity || p.pn;
      if (!map[k]) { map[k] = { id: k, parts: [] }; out.push(map[k]); }
      map[k].parts.push(p);
    });
    out.forEach(function (g) { g.lead = g.parts[0]; g.suppliers = g.parts.map(function (p) { return X.supplierOf(p.pn); }); });
    return out;
  };
  X.searchFleet = function (q) {
    var tk = X.qTokens(q);
    if (!tk.length) return [];
    return X.assetsHere().filter(function (a) { return X.hitTokens([a.equip, a.serial, a.model, a.machine, a.make, a.location, a.status].join(' '), tk); });
  };
  X.searchManuals = function (q) {
    var tk = X.qTokens(q), out = [];
    if (!tk.length) return out;
    D.manuals.forEach(function (m) {
      var mach = X.machine(m.machine), head = [m.title, m.type, mach ? mach.name : ''].join(' ');
      // a section matches when every word is in the document head or the section, and 1 or more is in the section
      var sec = (m.sections || []).find(function (s) {
        var st = s.title + ' ' + (m.format === 'text' ? s.text : '');
        return X.hitTokens(head + ' ' + st, tk) && tk.some(function (t) { return X.hitTokens(st, [t]); });
      });
      // scanned documents have no searchable text inside: they open at page 1, with no snippet (DES-31)
      if (sec) out.push({ m: m, sec: m.format === 'text' ? sec : null, page: m.format === 'text' ? sec.page : 1 });
      else if (X.hitTokens(head, tk)) out.push({ m: m, sec: null, page: 1 });
    });
    return out;
  };
  X.searchOrders = function (q) {
    var tk = X.qTokens(q);
    if (!tk.length) return [];
    return X.orders().filter(function (o) {
      var items = (o.items || []).map(function (i) { var p = X.part(i.pn); return i.pn + ' ' + (p ? p.name : ''); }).join(' ');
      return X.hitTokens([o.po, o.po.replace(/-/g, ''), o.wo || '', o.supplier, o.status, items].join(' '), tk);
    });
  };
  // News & Bulletins (recalls, service bulletins, supplier notices) and Knowledge Base articles: 1 row shape
  function newsItem(n) { var m = n.machine ? X.machine(n.machine) : null; return { id: n.id, kind: n.kind, title: n.title, summary: n.summary, meta: (m ? m.name + ' · ' : '') + n.date }; }
  function kbItem(a) { return { id: a.id, kind: 'Article', title: a.title, summary: a.summary, meta: a.topic + ' · ' + a.minutes + ' min read' }; }
  function searchItems(list, q) {
    var tk = X.qTokens(q);
    if (!tk.length) return [];
    return list.filter(function (x) { return X.hitTokens([x.title, x.summary, x.kind, x.meta].join(' '), tk); });
  }
  X.searchNews = function (q) { return searchItems(D.news.map(newsItem), q); };
  X.searchKb = function (q) { return searchItems(D.kb.map(kbItem), q); };
  // count or list per type (kept for other screens)
  // the context a described query would make, on top of the current one (preview, counts)
  X.ctxFromEnts = function (ents, base) {
    var c = Object.assign({}, base || X.ctx());
    if (ents.wo) { var w = X.wo(ents.wo), a = w && X.asset(w.equip); c = { wo: ents.wo, type: c.type, keyword: c.keyword }; if (a) { c.equip = a.equip; c.serial = a.serial; c.model = a.model; } }
    else if (ents.equip) { var b = X.asset(ents.equip); c = { equip: b.equip, serial: b.serial, model: b.model, type: c.type, keyword: c.keyword }; }
    else if (ents.serial) { var s = X.asset(ents.serial); c = { serial: s.serial, model: s.model, type: c.type, keyword: c.keyword }; }
    else if (ents.model) c = { model: ents.model, type: c.type, keyword: c.keyword };
    if (ents.type) c.type = ents.type;
    Object.keys(c).forEach(function (k) { if (!c[k]) delete c[k]; });
    return c;
  };
  X.find = function (q, type) {
    if (type === 'parts') { var pq = X.parseQuery(q); return Object.keys(pq.ents).length ? X.searchParts(pq.text, X.ctxFromEnts(pq.ents)).groups : X.searchParts(q).groups; }
    if (type === 'fleet' || type === 'machines') return X.searchFleet(q);
    if (type === 'manuals') return X.searchManuals(q);
    if (type === 'orders') return X.searchOrders(q);
    if (type === 'news') return X.searchNews(q);
    if (type === 'kb') return X.searchKb(q);
    return [];
  };
  // ---------- no results (T5): spelling and part-number suggestions
  var VOCAB = null;
  function lev(a, b) {
    var d = [], i, j;
    for (i = 0; i <= a.length; i++) d[i] = [i];
    for (j = 0; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  X.suggest = function (q, type) {
    var tk = X.qTokens(q), out = [];
    if (!VOCAB) {
      VOCAB = {};
      D.parts.forEach(function (p) { p.name.toLowerCase().split(/[^a-z0-9-]+/).forEach(function (w) { if (w.length > 2) VOCAB[w] = 1; }); });
      D.manuals.forEach(function (m) { (m.title + ' ' + (m.sections || []).map(function (s) { return s.title + ' ' + (m.format === 'text' ? s.text : ''); }).join(' ')).toLowerCase().split(/[^a-z0-9-]+/).forEach(function (w) { if (w.length > 2) VOCAB[w] = 1; }); });
    }
    // spelling: replace each unknown word by its nearest known word
    var fixed = tk.map(function (t) {
      if (/\d/.test(t) || VOCAB[t]) return t;
      var best = null, bd = 9;
      Object.keys(VOCAB).forEach(function (w) { var dd = lev(t, w); if (dd < bd) { bd = dd; best = w; } });
      return best && bd <= Math.max(1, Math.floor(t.length / 4)) ? best : t;
    });
    if (fixed.join(' ') !== tk.join(' ') && X.find(fixed.join(' '), type).length) out.push(['spell', fixed.join(' ')]);
    // part numbers: the closest numbers by shared prefix
    if (type === 'parts') {
      var num = tk.find(function (t) { return /\d/.test(t); });
      if (num) {
        var n = num.toUpperCase().replace(/[^A-Z0-9]/g, '');
        D.parts.map(function (p) { var b = p.pn.replace(/-/g, ''), k = 0; while (k < b.length && b[k] === n[k]) k++; return [k, p.pn]; })
          .filter(function (r) { return r[0] >= 3; }).sort(function (a, b) { return b[0] - a[0]; }).slice(0, 3)
          .forEach(function (r) { out.push(['pn', r[1]]); });
      }
    }
    return out;
  };
  var TRY = { parts: ['JLG-4120-118', 'lift cylinder', 'seal kit for FL-094'], fleet: ['FL-094', 'JL1930-04', 'Kyle Branch'], manuals: ['lowering valve', 'seal replacement'], orders: ['PO-7838', '100094', 'JLG-4120-118'], news: ['recall', 'lowering valve'], kb: ['cylinder drift', 'battery'] };
  X.searchTry = function (type, q) { return TRY[type].filter(function (s) { return s.toLowerCase() !== String(q || '').toLowerCase() && X.find(s, type).length; }); };
  // where a part hit opens: the part card, or the supplier's own line for parts with no machine
  X.partRoute = function (p) { return p.machine ? ['part', { pn: p.pn }] : ['supplier', { sup: p.supplier, line: p.enhanced, pn: p.pn }]; };
  // ================================================================ end of core

  var esc = X.esc, icon = X.icon;
  function fits(p, short) {
    if (!p.machine) return (short ? '' : X.supplier(p.supplier).name + ' ') + X.lineName(p).toLowerCase() + ' line';
    // the category (assembly group) rides with the fit, so a row shows number, description, supplier, category (DES-33)
    var m = X.machine(p.machine), c = m.categories && m.categories.find(function (k) { return k.id === p.cat; });
    return short ? 'Fits ' + m.model : 'Fits ' + m.name + (c ? ' · ' + c.name : '') + ' · ' + m.units.length + ' in fleet';
  }
  function per(p) { return p.uom === 'each' ? 'each' : 'per ' + esc(p.uom); }
  function nParts(n) { return n + ' part' + (n === 1 ? ' matches' : 's match'); }
  function goAttrs(p) {
    var r = X.partRoute(p);
    // 1017 (V1): a work order in the filter bar rides to the part card, so Add keeps it on the cart line
    var c = X.ctx(), w = c.wo && X.wo(c.wo), a = w && X.asset(w.equip), wo = a && a.model === p.machine ? ' data-wo="' + w.id + '"' : '';
    return r[0] === 'part' ? ' data-go="part" data-pn="' + p.pn + '"' + wo : ' data-line="' + p.enhanced + '" data-sup="' + p.supplier + '" data-pn="' + p.pn + '"';
  }
  function priceHtml(p) {
    return X.priceVisible(p) ? '<b class="pr">' + X.money(p.price) + '</b><span class="uom">' + per(p) + '</span>'
      : '<span class="pr-gate">Requires serial context for pricing</span>';
  }
  function facts(p) {
    var f = [];
    f.push(p.oem ? '<span class="tag oem">OEM</span>' : '<span class="tag">' + (p.reman ? 'Reman' : 'Aftermarket') + '</span>');
    if ((p.xrefs || []).length) f.push('<span class="tag">' + p.xrefs.length + ' cross-ref' + (p.xrefs.length === 1 ? '' : 's') + '</span>');
    return f.join('');
  }

  // ================================================================ the search screen (owner's frames, 2026-12)
  // Black header: Back plate, then the field (microphone, a rule, the search key). Under it "Search for": the
  // category select (Orders, Parts, Fleet, Manuals, Knowledge Base) as a dropdown pill that opens a sheet, then the
  // category's own filter pills (Orders by status, Fleet by status, Knowledge Base by kind; Parts shows its context
  // chips). Parts and Manuals go 1 step further in the sheet: Select Suppliers / Select Machines, multi-select with
  // a search field, Apply (n) and Clear filter. Results: "Showing n results", View more in <category> (opens the
  // section with the query and filter; Parts shows every result in place), then 1 card per result: tinted icon
  // tile, title, reference, date or detail line, status pill. Nothing typed: "Start your search".
  //   #/search  #/search?q=PO78&type=orders  #/search?type=parts&ctx=1  #/search?voice=1
  var CATS = [['orders', 'Orders'], ['parts', 'Parts', 'suppliers'], ['fleet', 'Fleet'], ['manuals', 'Manuals', 'machines'], ['kb', 'Knowledge Base']];
  var PILLS = {
    orders: [['All', 'All'], ['Pending', 'Pending'], ['Confirmed', 'Confirmed'], ['Shipped', 'Shipped'], ['Delivered', 'Delivered'], ['Cancelled', 'Cancelled']],
    fleet: [['All', 'All'], ['In service', 'In service'], ['Service due', 'Service due'], ['Down', 'Down']],
    kb: [['all', 'All'], ['Recall', 'Recalls'], ['Bulletin', 'Bulletins'], ['Notice', 'Notices'], ['Article', 'Articles']],
  };
  // the same groups as the Orders screen's Purchase Orders filter (views/work-orders.js)
  var ORDER_F = { Pending: ['Recorded', 'Submitted', 'Requested', 'Pending'], Confirmed: ['Confirmed', 'Backordered'] };
  var SHOWN = 5, MAXSUP = 3;
  function needsSup(t) { return t === 'parts' || t === 'manuals'; }
  function catLabel(t) { var c = CATS.find(function (x) { return x[0] === t; }); return c ? c[1] : 'Parts'; }
  function SVG(d) { return '<svg class="i" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; }
  var X_ICON = SVG('<path d="M6 6l12 12M18 6 6 18"/>'), BACK_ICON = SVG('<path d="M19 12H5"/><path d="M11 18l-6-6 6-6"/>');

  X.views.search = function (el, p) {
    var UI = X.ui;
    var S = X.state.search || (X.state.search = {});
    var t0 = p.type === 'news' ? 'kb' : p.type === 'machines' ? 'fleet' : p.type;
    var isCat = function (t) { return CATS.some(function (c) { return c[0] === t; }); };
    var type = isCat(t0) ? t0 : isCat(S.type) ? S.type : 'orders';
    var F = S.facets || (S.facets = { pill: {} });
    // Parts and Manuals search within 1 to 3 chosen suppliers (owner, 2026-12)
    if (!F.sup) F.sup = { parts: (F.suppliers || []).slice(0, MAXSUP), manuals: [] };
    S.type = type; X.save();
    var submitted = p.q != null && p.q.trim() !== '' ? p.q.trim() : (p.ctx ? '' : null);
    // a described query arriving by link or by Enter: its words become context chips, the rest stays the query
    if (submitted && type === 'parts') {
      var pq = X.parseQuery(submitted);
      if (Object.keys(pq.ents).length) {
        X.applyWords(pq);
        submitted = pq.text;
        history.replaceState(null, '', '#/search?' + new URLSearchParams(submitted ? { q: submitted } : { ctx: '1' }).toString());
      }
    }
    if (submitted != null) X.searchMem(type).q = submitted;
    var bt = X.backTarget('Home', 'home');

    el.innerHTML =
      '<section class="view screen search-view sx">' +
        '<header class="sx-hdr">' +
          '<button class="sx-back" type="button" data-back="' + (bt.route || '') + '" aria-label="Back to ' + esc(bt.label) + '">' + BACK_ICON + '</button>' +
          '<form class="s-form sx-form" role="search" autocomplete="off">' +
            '<label class="sx-field"><span class="sr-only" id="s-lbl"></span>' +
              '<input id="s-q" type="text" name="q" enterkeyhint="search" autocapitalize="off" autocorrect="off" spellcheck="false" aria-labelledby="s-lbl" value="' + esc(submitted || '') + '"' + (submitted != null ? '' : ' data-autofocus') + '>' +
            '</label>' +
            '<button class="sx-mic s-mic" type="button" aria-label="Voice search">' + icon('microphone') + '</button><span class="sx-div" aria-hidden="true"></span>' +
            '<button class="sx-go" type="submit" aria-label="Search">' + icon('search') + '</button>' +
          '</form>' +
        '</header>' +
        '<div class="pane sx-body" id="s-body"></div>' +
        '<div class="layer" id="s-layer"></div>' +
      '</section>';
    X.chrome({ status: 'light', indicator: 'dark' });

    var body = el.querySelector('#s-body'), input = el.querySelector('#s-q'), mic = el.querySelector('.s-mic');
    var layer = el.querySelector('#s-layer');
    var timer = null, liveQ = '', showAll = false;

    function pill() { var d = PILLS[type]; return d ? (F.pill[type] || d[0][0]) : null; }
    function facetSel(t) { t = t || type; return needsSup(t) ? (F.sup[t] || []) : []; }
    function supNames(t) { return facetSel(t).map(function (id) { var x = D.suppliers.find(function (y) { return y.id === id; }); return x ? x.name : id; }); }

    // ---------- results of the category, as cards
    function card(o) {
      var c = '<button class="sx-card' + (o.add ? ' has-add' : '') + '" type="button"' + o.go + '><span class="sx-ico">' + icon(o.icon) + '</span>' +
        '<span class="sx-main"><b>' + o.title + '</b>' + (o.ref ? '<span class="sx-ref">' + o.ref + '</span>' : '') + (o.line ? '<span class="sx-line">' + o.line + '</span>' : '') + '</span>' +
        (o.chip ? '<span class="sx-chip">' + o.chip + '</span>' : '') + '</button>';
      // 1208 (owner): a part result adds to the current or another work order, or to a list (ARA.addSheet)
      return o.add ? '<div class="sx-cardw">' + c + '<button class="sx-add" type="button" data-addpart="' + esc(o.add) + '" aria-label="Add ' + esc(o.addName) + ' to a work order or list">' + icon('plus-small') + 'Add</button></div>' : c;
    }
    function partsList(q) {
      var r = X.searchParts(q), sel = facetSel('parts');
      var groups = r.groups.map(function (g) {
                var ps = g.parts.filter(function (x) { return sel.indexOf(X.supplierOf(x.pn).id) >= 0; });
        return ps.length ? { parts: ps, lead: ps[0] } : null;
      }).filter(Boolean);
      return groups.map(function (g) {
        var x = g.lead, sups = g.parts.map(function (y) { return X.supplierOf(y.pn).name; });
        return card({ go: goAttrs(x), icon: 'box', title: X.hl(x.name, q),
          ref: X.hl(x.pn, q) + ' · ' + esc(sups.length > 1 ? sups.length + ' suppliers' : sups[0]),
          // 1208 (owner): no price or availability in results; they are on the part card
          line: esc([x.machine && X.machine(x.machine) ? 'Fits ' + X.machine(x.machine).model : null, x.sub].filter(Boolean).join(' · ')),
          add: x.supersededBy ? null : x.pn, addName: x.name });
      });
    }
    function list(q) {
      if (type === 'parts') return partsList(q);
      var f = pill();
      if (type === 'orders') return X.find(q, 'orders').filter(function (o) { return f === 'All' || (ORDER_F[f] || [f]).indexOf(o.status) >= 0; }).map(function (o) {
        return card({ go: ' data-go="order" data-po="' + esc(o.po) + '"', icon: 'document', title: X.hl(o.po, q), ref: o.wo ? 'Work order #' + X.hl(o.wo, q) : X.hl(o.supplier, q), line: esc(o.placed), chip: UI.chip(o.status) });
      });
      if (type === 'fleet') return X.find(q, 'fleet').filter(function (a) { return f === 'All' || a.status === f; }).map(function (a) {
        return card({ go: ' data-go="asset" data-id="' + esc(a.equip) + '"', icon: 'truck-side', title: X.hl(a.equip, q) + ' · ' + X.hl(a.machine, q), ref: X.hl(a.serial, q), line: esc(a.location), chip: UI.chip(a.status) });
      });
      if (type === 'manuals') return X.find(q, 'manuals').filter(function (x) { var mc = X.machine(x.m.machine); return mc && facetSel('manuals').indexOf(mc.supplier) >= 0; }).map(function (x) {
        var m = x.m;
        return card({ go: ' data-go="manual" data-id="' + esc(m.id) + '" data-page="' + x.page + '"', icon: 'book-alt', title: X.hl(m.title, q),
          ref: esc(m.type + (m.language === 'es' ? ' · Spanish' : ' · English')), line: x.sec ? 'Page ' + x.page + ' · ' + X.hl(x.sec.title, q) : esc(m.edition || '') });
      });
      // Knowledge Base: recalls, bulletins and notices (News & Bulletins) with the how-to articles
      var TONE = { Recall: 'danger', Bulletin: 'warning', Notice: 'neutral', Article: 'neutral' };
      return X.find(q, 'news').concat(X.find(q, 'kb')).filter(function (x) { return f === 'all' || x.kind === f; }).map(function (x) {
        return card({ go: ' data-go="article" data-id="' + esc(x.id) + '"', icon: x.kind === 'Article' ? 'notebook' : 'megaphone', title: X.hl(x.title, q), ref: X.hl(x.summary, q), line: esc(x.meta || ''), chip: UI.chip(x.kind === 'Article' ? 'How-to' : x.kind, TONE[x.kind]) });
      });
    }

    // ---------- the page
    function head() {
      var sel = facetSel(), d = PILLS[type], cur = pill();
      var cat = '<button class="sx-pill sx-cat" type="button" data-cat aria-haspopup="dialog" aria-label="Search for: ' + esc(catLabel(type)) + '. Change category">' +
        esc(catLabel(type)) + icon('angle-small-down') + '</button>';
      var more = '';
      if (needsSup(type)) {
        var nm = supNames();
        cat += '<button class="sx-pill sx-sup' + (nm.length ? '' : ' need') + '" type="button" data-sup-edit aria-haspopup="dialog" aria-label="Suppliers: ' + esc(nm.join(', ') || 'none chosen') + '. Change">' +
          esc(nm.length ? nm.join(', ') : 'Select suppliers') + icon('angle-small-down') + '</button>';
      }
      if (d) more = d.map(function (x) { return '<button class="sx-pill" type="button" aria-pressed="' + (x[0] === cur) + '" data-pf="' + esc(x[0]) + '">' + esc(x[1]) + '</button>'; }).join('');
      if (type === 'parts') more = X.ctxChips().filter(function (c) { return !c.derived; }).map(function (c) {
        return '<button class="sx-pill sx-ctx" type="button" data-ctx-x="' + c.key + '" aria-label="Remove ' + esc(c.label + ' ' + c.value) + '">' + esc(c.label + ' ' + c.value) + SVG('<path d="M7 7l10 10M17 7 7 17"/>') + '</button>';
      }).join('');
      return '<div class="sx-for"><h2 class="sx-label">Search for</h2><div class="sx-pills" role="group" aria-label="Category and filters">' + cat + more + '</div></div>';
    }
    function empty(ic, title, text, extra) {
      return '<div class="sx-empty"><span class="sx-empty-ico">' + icon(ic) + '</span><h3>' + title + '</h3><p>' + text + '</p>' + (extra || '') + '</div>';
    }
    function render() {
      var q = input.value.trim(), ctxAll = type === 'parts' && p.ctx && X.ctxChips().length && !q;
      var out = head();
      if (needsSup(type) && !facetSel().length) out += '<div class="sx-meta"><p class="sx-count">Showing 0 results</p></div>' +
        empty('box', 'Select suppliers', catLabel(type) + ' search looks in the suppliers you choose. Pick up to ' + MAXSUP + '.', '<button class="btn-y sx-need-btn" type="button" data-sup-edit>Select suppliers</button>');
      else if (!q && !ctxAll) out += '<div class="sx-meta"><p class="sx-count">Showing 0 results</p></div>' + empty('search', 'Start your search', 'Enter a term and tap Search on your keyboard.');
      else {
        var all = list(q), shown = showAll ? all : all.slice(0, SHOWN);
        var moreBtn = type === 'parts' ? (all.length > shown.length ? '<button class="sx-more" type="button" data-more>View more in Parts' + icon('angle-small-right') + '</button>' : '')
          : '<button class="sx-more" type="button" data-more>View more in ' + esc(catLabel(type)) + icon('angle-small-right') + '</button>';
        out += '<div class="sx-meta"><p class="sx-count" aria-live="polite">Showing ' + shown.length + (all.length > shown.length ? ' of ' + all.length : '') + ' result' + (shown.length === 1 && all.length === 1 ? '' : 's') + '</p>' + (all.length ? moreBtn : '') + '</div>';
        if (all.length) out += '<div class="sx-list">' + shown.join('') + '</div>';
        else {
          var sug = X.suggest(q, type === 'kb' ? 'kb' : type);
          out += empty('search', 'No results' + (q ? ' for “' + esc(q) + '”' : ''), (facetSel().length || (pill() && pill() !== 'All' && pill() !== 'all') ? 'Try fewer filters, ' : '') + 'check the spelling or try another category.',
            sug.length ? '<div class="sx-dym">' + sug.map(function (s) { return '<button class="sx-pill" type="button" data-try="' + esc(s[1]) + '">' + (s[0] === 'spell' ? 'Did you mean <b>' + esc(s[1]) + '</b>' : esc(s[1])) + '</button>'; }).join('') + '</div>' : '');
        }
      }
      body.innerHTML = out;
      var ph = { orders: 'Search orders…', parts: 'Search parts…', fleet: 'Search fleet…', manuals: 'Search manuals…', kb: 'Search the knowledge base…' }[type];
      input.placeholder = ph;
      el.querySelector('#s-lbl').textContent = 'Search ' + catLabel(type).toLowerCase();
    }
    // the category's own section, with the query and the filter (Parts: every result here)
    function viewMore() {
      var q = input.value.trim(), f = pill();
      if (type === 'parts') { showAll = true; render(); return; }
      IOS.hideKeyboard(true);
      if (q) X.addRecent(type, q);
      if (type === 'orders') X.go('work-orders', Object.assign({ view: 'po', q: q }, f !== 'All' ? { filter: f } : {}));
      else if (type === 'fleet') X.go('fleet', Object.assign({ q: q }, f !== 'All' ? { status: f } : {}));
      else if (type === 'manuals') X.go('manuals', { q: q });
      else X.go('kb', Object.assign({ q: q }, f !== 'all' ? { kind: f } : {}));
    }
    function setType(t) { type = t; S.type = t; showAll = false; X.save(); }
    // Enter or the search key: results live in the URL, the entry is replaced so Back returns to the opener
    function submit(q) {
      clearTimeout(timer);
      q = (q || '').trim();
      if (!q) { input.focus(); return; }
      X.addRecent(type, q);
      X.countAttempt(type);
      X.go('search', { q: q, type: type }, 'replace');
    }
    function onInput() {
      clearTimeout(timer); showAll = false;
      var q = input.value.trim();
      if (q.length < 2) { render(); return; }
      // debounce: the settled query is the attempt; a newer keystroke cancels the pending one
      timer = setTimeout(function () { if (q !== liveQ) { liveQ = q; X.countAttempt(type); } render(); }, X.reducedMotion && !X.flags.capture ? 0 : 250);
    }

    // ---------- category sheet, then Select Suppliers / Select Machines
    function facetOpts() { return D.suppliers.map(function (s) { return [s.id, s.name]; }); }
    // the category sheet; Parts and Manuals go on to Select Suppliers, and only Apply (1 to 3 chosen) switches to them.
    // supOnly: straight to Select Suppliers for the current category (the suppliers pill)
    function openCats(supOnly) {
      IOS.hideKeyboard(true);
      var sh = IOS.sheet(layer, '<div class="sx-sheet-in"></div>', { label: 'sx-sh-t', onClose: function () { if (input.isConnected) render(); } });
      sh.el.classList.add('sx-sheet');
      var box = sh.el.querySelector('.sx-sheet-in'), pick = null, step = 'cats', find = '', pend = null;
      function hd(title, sub, back) {
        return '<div class="sx-sh-hd">' + (back ? '<button class="sx-sh-btn sx-sh-back" type="button" aria-label="Back to categories" data-sh-back>' + BACK_ICON + '</button>' : '') +
          '<div class="sx-sh-t"><h2 id="sx-sh-t">' + title + '</h2><p>' + sub + '</p></div>' +
          '<button class="sx-sh-btn sx-sh-x" type="button" aria-label="Close" data-sh-x>' + X_ICON + '</button></div>';
      }
      function cats() {
        sh.el.classList.remove('tall');
        box.innerHTML = hd('Select category', 'Search by', false) +
          '<div class="sx-rows" role="radiogroup" aria-label="Category">' + CATS.map(function (c) {
            return '<button class="sx-row' + (c[0] === type ? ' on' : '') + '" type="button" role="radio" aria-checked="' + (c[0] === type) + '" data-pick="' + c[0] + '"><span>' + esc(c[1]) + '</span>' +
              (c[2] ? icon('angle-small-right') : c[0] === type ? icon('check') : '') + '</button>';
          }).join('') + '</div>';
      }
      function facet() {
        var t = pend, opts = facetOpts(), noun = 'Suppliers', full = pick.length >= MAXSUP;
        sh.el.classList.add('tall');
        var shown = opts.filter(function (o) { return !find || o[1].toLowerCase().indexOf(find.toLowerCase()) >= 0; });
        box.innerHTML = hd('Select ' + noun, 'Search by ' + catLabel(t), !supOnly) +
          '<div class="sx-sh-body scrollable">' +
            '<label class="sx-find"><span class="sr-only">Search ' + noun.toLowerCase() + '</span><input type="text" data-sh-find placeholder="Search ' + noun.toLowerCase().replace(/s$/, '') + '…" value="' + esc(find) + '" autocomplete="off"><span class="sx-div" aria-hidden="true"></span>' + icon('search') + '</label>' +
            '<p class="sx-sel-n" aria-live="polite">' + pick.length + ' of ' + MAXSUP + ' selected' + (full ? ' · the most you can choose' : '') + '</p>' +
            '<div class="sx-rows multi" role="group" aria-label="' + noun + '">' + shown.map(function (o) {
              var on = pick.indexOf(o[0]) >= 0;
              var off = full && !on;
              return '<button class="sx-row' + (on ? ' on' : '') + (off ? ' dim' : '') + '" type="button" role="checkbox" aria-checked="' + on + '"' + (off ? ' aria-disabled="true"' : '') + ' data-opt="' + esc(o[0]) + '"><span>' + esc(o[1]) + '</span>' + (on ? icon('check') : '') + '</button>';
            }).join('') + (shown.length ? '' : '<p class="sx-none">No ' + noun.toLowerCase() + ' match</p>') + '</div>' +
          '</div>' +
          '<div class="sx-sh-foot"><button class="btn-y sx-apply" type="button" data-sh-apply' + (pick.length ? '' : ' disabled') + '>Apply' + (pick.length ? ' (' + pick.length + ')' : '') + '</button>' +
            '<button class="btn-o sx-clear" type="button" data-sh-clear>Clear filter</button></div>';
      }
      function show() { if (step === 'cats') cats(); else facet(); }
      if (supOnly) { pend = type; pick = facetSel().slice(); step = 'facet'; }
      show();
      box.addEventListener('input', function (e) {
        if (!e.target.matches('[data-sh-find]')) return;
        find = e.target.value; var pos = e.target.selectionStart; facet();
        var f = box.querySelector('[data-sh-find]'); f.focus(); f.setSelectionRange(pos, pos);
      });
      box.addEventListener('click', function (e) {
        var b = e.target.closest('button');
        if (!b) return;
        if (b.hasAttribute('data-sh-x')) { sh.close(); return; }
        if (b.hasAttribute('data-sh-back')) { step = 'cats'; show(); return; }
        if (b.dataset.pick) {
          var c = CATS.find(function (x) { return x[0] === b.dataset.pick; });
          if (c[2]) { pend = c[0]; pick = facetSel(pend).slice(); find = ''; step = 'facet'; show(); return; }
          setType(c[0]); sh.close(); return;
        }
        if (b.dataset.opt) {
          var k = pick.indexOf(b.dataset.opt);
          if (k >= 0) pick.splice(k, 1);
          else if (pick.length >= MAXSUP) { X.toast('Choose up to ' + MAXSUP + ' suppliers', 'info'); return; }
          else pick.push(b.dataset.opt);
          facet(); return;
        }
        if (b.hasAttribute('data-sh-clear')) { pick = []; facet(); return; }
        if (b.hasAttribute('data-sh-apply')) {
          if (!pick.length) return;
          F.sup[pend] = pick.slice(); setType(pend);
          X.save(); sh.close();
        }
      });
    }

    el.querySelector('.s-form').addEventListener('submit', function (e) { e.preventDefault(); IOS.hideKeyboard(true); submit(input.value); });
    input.addEventListener('input', onInput);
    el.addEventListener('click', function (e) {
      var t = e.target.closest('button');
      if (!t || t.closest('[inert]') || layer.contains(t)) return;
      if (t === mic) { dictate(); return; }
      if (t.hasAttribute('data-cat')) { openCats(); return; }
      if (t.hasAttribute('data-sup-edit')) { openCats(true); return; }
      if (t.dataset.pf) { F.pill[type] = t.dataset.pf; X.save(); showAll = false; render(); return; }
      if (t.dataset.ctxX) { X.ctxRemove(t.dataset.ctxX); render(); return; }
      if (t.dataset.addpart) { IOS.hideKeyboard(true); if (input.value.trim()) X.addRecent(type, input.value); X.addSheet(t.dataset.addpart, { noPrice: true }); return; }
      if (t.hasAttribute('data-more')) { viewMore(); return; }
      if (t.dataset.try) { input.value = t.dataset.try; submit(t.dataset.try); return; }
      if (t.dataset.line) { IOS.hideKeyboard(true); X.addRecent(type, input.value); X.go('supplier', { sup: t.dataset.sup, line: t.dataset.line, pn: t.dataset.pn }); return; }
      if (t.dataset.go) { IOS.hideKeyboard(true); if (input.value.trim()) X.addRecent(type, input.value); X.kitClick(e); return; }
      X.kitClick(e);
    });
    // ---------- voice dictation (mobile only): permission once, then a listening sheet
    var SAID = 'seal kit for the lift cylinder on FL-094', vTimer = null, vSheet = null;
    function micAlert(done) {
      var host = document.createElement('div');
      host.innerHTML = '<div class="ios-alert-host"><div class="ios-dim"></div><div class="ios-alert" role="alertdialog" aria-modal="true" aria-labelledby="ma-t" aria-describedby="ma-m">' +
        '<div class="ia-text"><b id="ma-t">“Mid-County” Would Like to Access the Microphone</b><p id="ma-m">Speak a part, a serial or a work order to search for it.</p></div>' +
        '<div class="ia-btns"><button type="button" data-ma="no">Don’t Allow</button><button type="button" class="ia-allow" data-ma="ok">OK</button></div></div></div>';
      layer.appendChild(host);
      var release = IOS.modal(host.querySelector('.ios-alert'), { focus: '[data-ma="ok"]', onEscape: function () { host.querySelector('[data-ma="no"]').click(); } });
      host.addEventListener('click', function (e) {
        var b = e.target.closest('[data-ma]');
        if (!b) return;
        release();
        host.remove();
        X.state.micAsked = true; X.state.micAllowed = b.dataset.ma === 'ok'; X.save();
        if (X.state.micAllowed) done(); else X.toast('Voice search is off', 'microphone');
      });
    }
    // 1016 (review F14): a denial can be undone inside the app, the way iOS offers it: an alert with Settings, which
    // opens this app's own Settings page with its Microphone switch
    function micOff() {
      var host = document.createElement('div');
      host.innerHTML = '<div class="ios-alert-host"><div class="ios-dim"></div><div class="ios-alert" role="alertdialog" aria-modal="true" aria-labelledby="mo-t" aria-describedby="mo-m">' +
        '<div class="ia-text"><b id="mo-t">Microphone Access Is Off</b><p id="mo-m">Turn on Microphone for Mid-County in Settings to search by voice.</p></div>' +
        '<div class="ia-btns"><button type="button" data-mo="no">Not Now</button><button type="button" class="ia-allow" data-mo="settings">Settings</button></div></div></div>';
      layer.appendChild(host);
      var release = IOS.modal(host.querySelector('.ios-alert'), { focus: '[data-mo="settings"]', onEscape: function () { host.querySelector('[data-mo="no"]').click(); } });
      host.addEventListener('click', function (e) {
        var b = e.target.closest('[data-mo]');
        if (!b) return;
        release(); host.remove();
        if (b.dataset.mo === 'settings') appSettings();
      });
    }
    function appSettings() {
      var sh = IOS.sheet(layer, '<div class="sheet-hd"><h2 id="set-t">Mid-County</h2><p>Settings</p><button class="close" type="button" aria-label="Close" data-set-x>' + icon('cross-small') + '</button></div>' +
        '<h3 class="grp-label">Allow Mid-County to access</h3>' +
        '<div class="group"><div class="set-row"><span class="set-ico">' + icon('microphone') + '</span><span class="set-l" id="set-mic">Microphone</span>' +
          '<button class="ios-switch" type="button" role="switch" aria-checked="false" aria-labelledby="set-mic" data-mic-switch><span></span></button></div></div>', { label: 'set-t' });
      sh.el.addEventListener('click', function (e) {
        if (e.target.closest('[data-set-x]')) { sh.close(); return; }
        var sw = e.target.closest('[data-mic-switch]');
        if (!sw || sw.getAttribute('aria-checked') === 'true') return;
        sw.setAttribute('aria-checked', 'true');
        X.state.micAsked = true; X.state.micAllowed = true; X.save();
        setTimeout(function () { sh.close().then(function () { X.toast('Microphone is on', 'microphone'); dictate(); }); }, X.reducedMotion ? 0 : 450);
      });
    }
    function dictate(phase) {
      IOS.hideKeyboard(true);
      if (!X.state.micAsked && phase !== 1 && phase !== 2) { micAlert(function () { dictate(); }); return; }
      if (X.state.micAsked && !X.state.micAllowed) { micOff(); return; }
      var said = phase === 2 ? SAID : '';
      vSheet = IOS.sheet(layer, '<div class="vd"><div class="sheet-hd"><h2 id="vd-t">' + (phase === 2 ? 'Heard' : 'Listening') + '</h2><p>Say a part, a serial or a work order</p>' +
        '<button class="close" type="button" aria-label="Cancel voice search" data-vd-x>' + icon('cross-small') + '</button></div>' +
        '<div class="vd-wave" aria-hidden="true">' + new Array(15).join('<span></span>') + '</div>' +
        '<p class="vd-said' + (said ? '' : ' empty') + '" aria-live="polite">' + (said ? esc(said) : 'Listening…') + '</p>' +
        '<p class="vd-hint">Done searches for what you said</p>' +
        '<div class="vd-foot"><button class="btn secondary" type="button" data-vd-x>Cancel</button><button class="btn primary" type="button" data-vd-go' + (said ? '' : ' disabled') + '>Done</button></div></div>', { label: 'vd-t' });
      var out = vSheet.el.querySelector('.vd-said'), go = vSheet.el.querySelector('[data-vd-go]');
      vSheet.el.addEventListener('click', function (e) {
        if (e.target.closest('[data-vd-x]')) { clearTimeout(vTimer); vSheet.close(); return; }
        if (e.target.closest('[data-vd-go]') && out.dataset.said) { clearTimeout(vTimer); var w = out.dataset.said; vSheet.close(); input.value = w; submit(w); }
      });
      if (said) { out.dataset.said = said; return; }
      if (X.flags.capture) return;
      // the words arrive as they are recognised
      var words = SAID.split(' '), k = 0;
      (function next() {
        vTimer = setTimeout(function () {
          k++;
          var t = words.slice(0, k).join(' ');
          out.textContent = t; out.classList.remove('empty'); out.dataset.said = t;
          if (k < words.length) next(); else { go.disabled = false; vSheet.el.querySelector('#vd-t').textContent = 'Heard'; }
        }, X.reducedMotion ? 30 : (k ? 260 : 900));
      })();
    }
    var detachKb = IOS.attachKeyboard(el);
    render();
    if (p.voice === 'ask' && !X.state.micAsked) micAlert(function () { dictate(); });
    else if (p.voice) { if (X.state.micAsked && !X.state.micAllowed) micOff(); else if (!X.state.micAsked) micAlert(function () { dictate(); }); else dictate(+p.voice); }
    return function () { clearTimeout(timer); clearTimeout(vTimer); detachKb(); };
  };
})();
