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
   Parts: 1 row per part identity with its supplier options nested (T4); serial-priced parts say so until a
   serial is in context; supplier-line hits (no machine) open the supplier's line, not a machine tree.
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
      return X.hitTokens([o.po, o.wo || '', o.supplier, o.status, items].join(' '), tk);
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

  X.views.search = function (el, p) {
    var UI = X.ui;
    var S = X.state.search || (X.state.search = {});
    var type = X.isSearchType(p.type) ? p.type : (p.type === 'machines' ? 'fleet' : 'parts');
    S.type = type; X.save();
    var submitted = p.q != null && p.q.trim() !== '' ? p.q.trim() : (p.ctx ? '' : null);
    var parsedNow = null;
    // a described query arriving by link or by Enter: its words become chips, the rest stays the query
    if (submitted && type === 'parts') {
      var pq = X.parseQuery(submitted);
      if (Object.keys(pq.ents).length) {
        X.applyWords(pq);
        parsedNow = pq;
        submitted = pq.text;
        var np = submitted ? { q: submitted } : { ctx: '1' };
        history.replaceState(null, '', '#/search?' + new URLSearchParams(np).toString());
      }
    }
    if (submitted != null) X.searchMem(type).q = submitted;

    el.innerHTML =
      '<section class="view screen search-view">' +
        '<header class="nav s-nav"><div class="nav-row">' +
          (submitted != null ? (function () { var bt = X.backTarget('Home', 'home'); return '<button class="nav-back s-back" type="button" data-back="' + (bt.route || '') + '" aria-label="Back to ' + esc(bt.label) + '">' + icon('angle-small-left') + '</button>'; })() : '') +
          '<form class="s-form" role="search" autocomplete="off">' +
            '<label class="s-field">' + icon('search') + '<span class="sr-only" id="s-lbl">Search ' + esc(X.searchLabel(type).toLowerCase()) + '</span>' +
              '<input id="s-q" type="text" name="q" enterkeyhint="search" autocapitalize="off" autocorrect="off" spellcheck="false" aria-labelledby="s-lbl" value="' + esc(submitted || '') + '"' + (submitted != null ? '' : ' data-autofocus') + '>' +
              '<button class="s-clear" type="button" aria-label="Clear search"' + (submitted ? '' : ' hidden') + '>' + icon('cross-small') + '</button>' +
              '<button class="s-mic" type="button" aria-label="Voice search"' + (submitted ? ' hidden' : '') + '>' + icon('microphone') + '</button></label>' +
          '</form>' +
          (submitted != null ? '' : '<button class="nav-txt s-cancel" type="button" data-back>Cancel</button>') +
        '</div></header>' +
        '<div class="pane" id="s-body"></div>' +
        '<div class="layer" id="s-layer"></div>' +
      '</section>';
    X.chrome({ status: 'dark', indicator: 'dark' });

    var body = el.querySelector('#s-body'), input = el.querySelector('#s-q'), clear = el.querySelector('.s-clear'), mic = el.querySelector('.s-mic');
    var layer = el.querySelector('#s-layer');
    var mode = submitted != null ? 'results' : 'idle', timer = null, liveQ = '';

    function seg(withCounts) {
      return '<div class="s-seg" id="s-seg">' + UI.pills('Search in', TYPES.map(function (t) {
        var n = withCounts && submitted ? X.find(submitted, t[0]).length : null;
        if (withCounts && t[0] === 'parts' && submitted != null) n = X.searchParts(submitted).groups.length;
        return [t[0], t[1], n];
      }), type) + '</div>';
    }
    function fbar() { return type === 'parts' ? '<div class="s-fbar">' + UI.filterBar() + '</div>' : ''; }
    function browse() {
      var b = { parts: ['suppliers', 'building', 'Browse suppliers', 'JLG and Skyjack catalogs', D.suppliers.length],
        fleet: ['fleet', 'truck-side', 'Open Fleet', 'Every unit, by location and status', X.assetsHere().length],
        manuals: ['manuals', 'book-alt', 'Open the library', 'Manuals and bulletins by machine', D.manuals.length],
        orders: ['orders', 'time-past', 'Open order history', 'Every order, with status filters', X.orders().length],
        news: ['kb', 'megaphone', 'Open the knowledge base', 'Recalls, bulletins and notices', D.news.length],
        kb: ['kb', 'notebook', 'Open the knowledge base', 'How-to articles and bulletins', D.kb.length] }[type];
      return '<div class="list"><button class="row" type="button" data-go="' + b[0] + '"><span class="lead-ico">' + icon(b[1]) + '</span>' +
        '<span class="main"><b>' + b[2] + '</b><small>' + b[3] + '</small></span><span class="end-txt">' + b[4] + '</span>' + icon('angle-small-right', 'chev') + '</button></div>';
    }

    // ---------- rows
    function partCard(g, q, compact) {
      var p = g.lead;
      if (g.parts.length === 1) {
        return '<button class="res-card pc' + (compact ? ' compact' : '') + '" type="button"' + goAttrs(p) + '>' + UI.thumb() +
          '<span class="main"><b>' + X.hl(p.name, q) + '</b><small>' + X.hl(p.pn, q) + ' · ' + esc(X.supplierOf(p.pn).name) + '</small><small>' + esc(fits(p)) + '</small>' +
          '<span class="pc-tags">' + facts(p) + '</span>' +
          '<span class="res-foot"><span class="pc-price">' + priceHtml(p) + '</span>' + UI.chip(p.stock) + '</span></span></button>';
      }
      var low = Math.min.apply(null, g.parts.map(function (x) { return x.price; }));
      return '<div class="res-card pc grp' + (compact ? ' compact' : '') + '"><div class="pc-head">' + UI.thumb() +
          '<span class="main"><b>' + X.hl(p.name, q) + '</b><small>Same part from ' + g.parts.length + ' suppliers</small>' +
          '<span class="pc-tags"><span class="tag sup">' + g.parts.length + ' suppliers</span>' + facts(p) + '</span>' +
          '<span class="res-foot"><span class="pc-price"><span class="from">From</span><b class="pr">' + X.money(low) + '</b><span class="uom">' + per(p) + '</span></span></span></span></div>' +
        '<div class="pc-opts" role="list" aria-label="Supplier options">' + g.parts.map(function (x) {
          return '<button class="pc-opt" type="button" role="listitem"' + goAttrs(x) + '><span class="main"><b>' + esc(X.supplierOf(x.pn).name) + '</b><small>' + X.hl(x.pn, q) + ' · ' + esc(fits(x, true)) + '</small></span>' +
            '<span class="end"><span class="pc-price">' + priceHtml(x) + '</span>' + UI.stock(x) + '</span>' + icon('angle-small-right', 'chev') + '</button>';
        }).join('') + '</div></div>';
    }
    function otherRow(t, x, q) {
      if (t === 'fleet') return '<button class="sug" type="button" data-go="asset" data-id="' + x.equip + '">' + UI.thumb() +
        '<span class="main"><b>' + X.hl(x.equip, q) + ' · ' + X.hl(x.machine, q) + '</b><small>' + X.hl(x.serial, q) + ' · ' + esc(String(x.year)) + ' · ' + X.hl(x.location, q) + '</small></span>' + UI.chip(x.status) + '</button>';
      if (t === 'news' || t === 'kb') return '<button class="sug kbs" type="button" data-go="article" data-id="' + x.id + '">' + UI.thumb(t === 'kb' ? 'notebook' : 'megaphone') +
        '<span class="main"><b>' + X.hl(x.title, q) + '</b><small><span class="tag">' + esc(x.kind) + '</span> ' + X.hl(x.meta, q) + '</small><small class="snip">' + X.hl(x.summary, q) + '</small></span></button>';
      if (t === 'manuals') {
        var m = x.m, fmt = { scan: 'Scanned', mixed: 'Mixed' }[m.format] || 'Text';
        return '<button class="sug man" type="button" data-go="manual" data-id="' + m.id + '" data-page="' + x.page + '">' + UI.thumb('book-alt') +
          '<span class="main"><b>' + X.hl(m.title, q) + '</b><small><span class="tag">' + fmt + '</span><span class="tag">' + esc(m.type) + '</span>' + (m.language === 'es' ? '<span class="tag">Spanish</span>' : '') + (x.sec ? ' ' + X.hl(x.sec.title, q) + ' · page ' + x.page : ' Opens at page 1') + '</small>' +
          (x.sec && m.format === 'text' ? '<small class="snip">' + X.hl(x.sec.text, q) + '</small>' : '') + '</span></button>';
      }
      return '<button class="sug" type="button" data-go="order" data-po="' + x.po + '">' + UI.thumb('receipt') +
        '<span class="main"><b>' + X.hl(x.po, q) + '</b><small>' + X.hl(x.supplier, q) + (x.wo ? ' · WO ' + X.hl(x.wo, q) : '') + ' · ' + esc(x.placed) + '</small></span>' + UI.chip(x.status, x.tone) + '</button>';
    }
    function listFor(q) {
      if (type === 'parts') return X.searchParts(q);
      var r = X.find(q, type); return { list: r };
    }

    // ---------- interpretation line: what was understood
    function interp(q, ents, pending) {
      var chips = X.ctxChips().filter(function (c) { return !c.derived; });
      var parts = [];
      if (q) parts.push('<b>"' + esc(q) + '"</b>');
      if (pending) X.entPhrases(ents).forEach(function (e) { parts.push('<span class="ip-ent">' + esc(e[1]) + '</span>'); });
      else chips.forEach(function (c) {
        var a = c.key === 'equip' ? X.asset(X.ctx().equip) : null;
        parts.push('<span class="ip-ent">' + esc(c.key === 'equip' ? 'on ' + c.value + (a ? ' (' + a.machine + ')' : '') : c.key === 'wo' ? 'for work order ' + c.value : c.key === 'model' ? 'for the ' + c.value : c.label.toLowerCase() + ' ' + c.value) + '</span>');
      });
      if (!parts.length) return '';
      return '<p class="s-interp" aria-live="polite">' + icon(pending ? 'comment' : 'search') + '<span><span class="ip-k">' + (pending ? 'Enter will search for' : 'Searching for') + '</span> ' + parts.join(' <span class="ip-sep">·</span> ') + '</span></p>';
    }
    // ---------- empty state (T5): no match, suggestions, catalog, the filter that hides results
    function noResults(q, r) {
      var lbl = X.searchLabel(type).toLowerCase();
      var notice = '';
      if (type === 'parts' && r.base > 0) {
        var prim = X.ctxPrimary();
        notice = '<div class="s-hide" role="status">' + icon('filter') + '<p><b>' + prim.length + ' filter' + (prim.length === 1 ? ' is' : 's are') + ' hiding results:</b> ' +
          esc(prim.map(function (c) { return c.label + ' ' + c.value; }).join(', ')) + '. ' + nParts(r.base) + ' outside this context.</p>' +
          '<button class="btn-o slim" type="button" data-fb-clear>Remove</button></div>';
      }
      var sug = X.suggest(q, type), tries = X.searchTry(type, q);
      return notice + '<div class="no-res"><span class="nr-ico">' + icon('search') + '</span>' +
        '<h2>No ' + esc(lbl) + ' match' + (q ? ' "' + esc(q) + '"' : ' these filters') + '</h2>' +
        '<p>' + (type === 'parts' ? 'Check the spelling or try a part number. Searched the JLG and Skyjack catalogs.' : 'Check the spelling, or try another type above.') + '</p>' +
        (sug.length ? '<div class="s-dym">' + sug.map(function (s) { return '<button class="try-chip dym" type="button" data-try="' + esc(s[1]) + '">' + (s[0] === 'spell' ? 'Did you mean <b>' + esc(s[1]) + '</b>' : '<b>' + esc(s[1]) + '</b>') + '</button>'; }).join('') + '</div>' : '') +
        (type === 'parts' ? '<button class="btn primary" type="button" data-go="suppliers">' + icon('building') + 'Browse suppliers</button>' : '') + '</div>' +
        (tries.length ? UI.overline('Try instead') + '<div class="try">' + tries.map(function (s) { return '<button class="try-chip" type="button" data-try="' + esc(s) + '">' + esc(s) + '</button>'; }).join('') + '</div>' : '') +
        (type !== 'parts' ? '<div class="s-browse">' + browse() + '</div>' : '');
    }

    // ---------- states
    function idle() {
      var rec = X.recentFor(type);
      return seg(false) + fbar() +
        (rec.length ? UI.overline('Recent ' + X.searchLabel(type).toLowerCase() + ' searches') + '<div class="recent">' + rec.map(function (r) {
          return '<button class="recent-row" type="button" data-recent="' + esc(r) + '">' + icon('time-past') + '<span>' + esc(r) + '</span></button>';
        }).join('') + '</div>' : '') +
        (type === 'parts' ? UI.overline('Describe the part') + '<div class="recent nlq">' + (D.nlqExamples || []).map(function (r) {
          return '<button class="recent-row" type="button" data-recent="' + esc(r) + '">' + icon('comment') + '<span>' + esc(r) + '</span></button>';
        }).join('') + '</div>' +
          (X.ctxChips().length ? '<button class="see-all" type="button" data-ctxall>' + icon('filter') + '<span>See every part in this context</span></button>' : '') : '') +
        UI.overline('Or browse') + browse();
    }
    function live(q) {
      var pq = type === 'parts' ? X.parseQuery(q) : null;
      var pending = pq && Object.keys(pq.ents).length;
      // preview the chips the words will make, without committing them
      var useQ = pending ? pq.text : q, ctxNow = pending ? X.ctxFromEnts(pq.ents) : X.ctx();
      var head = seg(false) + fbar() + (pending ? interp(useQ, pq.ents, true) : '');
      if (type === 'parts') {
        var r = X.searchParts(useQ, ctxNow);
        if (!r.groups.length) return head + noResults(useQ, r);
        return head + '<p class="meta-line res-meta"><b>' + r.groups.length + ' part' + (r.groups.length === 1 ? '' : 's') + '</b><span>' + (r.outside ? r.outside + ' more outside this context' : 'Updates as you type') + '</span></p>' +
          '<div class="res">' + r.groups.slice(0, 5).map(function (g) { return partCard(g, useQ, true); }).join('') + '</div>' +
          '<button class="see-all" type="button" data-submit>' + icon('search') + '<span>' + (r.groups.length === 1 ? 'See the part result' : 'See all ' + r.groups.length + ' part results') + '</span></button>';
      }
      var list = X.find(q, type);
      if (!list.length) return head + noResults(q, { base: 0 });
      return head + '<p class="meta-line res-meta"><b>' + list.length + ' ' + esc(X.searchLabel(type).toLowerCase()) + '</b><span>Updates as you type</span></p>' +
        '<div class="list sug-list">' + list.slice(0, 6).map(function (x) { return otherRow(type, x, q); }).join('') + '</div>' +
        '<button class="see-all" type="button" data-submit>' + icon('search') + '<span>See all ' + list.length + ' ' + esc(X.searchLabel(type).toLowerCase()) + ' results</span></button>';
    }
    function results() {
      var q = submitted, head = seg(true) + fbar();
      if (type === 'parts') {
        var r = X.searchParts(q);
        if (X.ctxChips().length) head += interp(q, {}, false);
        if (!r.groups.length) return head + noResults(q, r);
        return head + '<p class="meta-line res-meta"><b>' + r.groups.length + ' part' + (r.groups.length === 1 ? '' : 's') + '</b><span>' + (r.outside ? r.outside + ' more outside this context' : 'JLG and Skyjack catalogs') + '</span></p>' +
          '<div class="res">' + r.groups.map(function (g) { return partCard(g, q, false); }).join('') + '</div>' +
          '<div class="res-note">' + UI.banner('<b>Results are parts only.</b> Machines, units and work orders narrow them from the filter bar.', 'info') + '</div>' + browse();
      }
      var list = X.find(q, type);
      if (!list.length) return head + noResults(q, { base: 0 });
      var meta = { fleet: 'Your fleet' + (X.state.location === 'all' ? '' : ', ' + X.locationLabel().name), manuals: 'Titles and headings; body text in Text documents', orders: 'Order history: PO, work order, part, supplier', news: 'Recalls, bulletins and notices', kb: 'How-to articles' }[type];
      return head + '<p class="meta-line res-meta"><b>' + list.length + ' ' + esc(X.searchLabel(type).toLowerCase()) + '</b><span>' + esc(meta) + '</span></p>' +
        '<div class="list sug-list">' + list.map(function (x) { return otherRow(type, x, q); }).join('') + '</div>';
    }
    function render() {
      var q = input.value.trim();
      if (mode === 'results') body.innerHTML = results();
      else body.innerHTML = q.length >= 2 ? live(q) : idle();
      clear.hidden = !input.value;
      mic.hidden = !!input.value;
      input.placeholder = 'Search ' + X.searchLabel(type).toLowerCase();
      el.querySelector('#s-lbl').textContent = 'Search ' + X.searchLabel(type).toLowerCase();
    }
    // Enter: submit at once (T3); results live in the URL, the entry is replaced so Back returns to the opener
    function submit(q) {
      clearTimeout(timer);
      q = (q || '').trim();
      if (!q) return;
      X.addRecent(type, q);
      X.countAttempt(type);
      var params = { q: q };
      if (type !== 'parts') params.type = type;
      X.go('search', params, 'replace');
    }
    function goCtxAll() { X.go('search', { type: 'parts', ctx: '1' }, 'replace'); }
    function onInput() {
      if (mode === 'results') mode = 'live';
      clearTimeout(timer);
      var q = input.value.trim();
      clear.hidden = !input.value; mic.hidden = !!input.value;
      if (q.length < 2) { render(); return; }
      // debounce: the settled query is the attempt; a newer keystroke cancels the pending one
      timer = setTimeout(function () { if (q !== liveQ) { liveQ = q; X.countAttempt(type); } render(); }, X.reducedMotion && !X.flags.capture ? 0 : 250);
    }
    var fbCtl = { layer: layer, onChange: function () { render(); } };

    el.querySelector('.s-form').addEventListener('submit', function (e) { e.preventDefault(); IOS.hideKeyboard(true); submit(input.value); });
    input.addEventListener('input', onInput);
    input.addEventListener('focus', function () { if (mode === 'results') { mode = 'live'; render(); } });
    el.addEventListener('click', function (e) {
      if (UI.filterBar.click(e, fbCtl)) return;
      var t = e.target.closest('button');
      if (!t || t.closest('[inert]')) return;
      if (t === clear) { input.value = ''; mode = 'idle'; render(); input.focus(); return; }
      if (t === mic) { dictate(); return; }
      if (t.dataset.pill) {
        type = t.dataset.pill; S.type = type; X.save();
        if (mode === 'results' && submitted) { submit(submitted); return; }
        render(); return;
      }
      if (t.dataset.recent) { input.value = t.dataset.recent; submit(t.dataset.recent); return; }
      if (t.dataset.try) { input.value = t.dataset.try; submit(t.dataset.try); return; }
      if (t.hasAttribute('data-submit')) { IOS.hideKeyboard(true); submit(input.value); return; }
      if (t.hasAttribute('data-ctxall')) { goCtxAll(); return; }
      if (t.dataset.line) { IOS.hideKeyboard(true); X.addRecent(type, input.value); X.go('supplier', { sup: t.dataset.sup, line: t.dataset.line, pn: t.dataset.pn }); return; }
      if (t.dataset.go) { IOS.hideKeyboard(true); if (mode === 'live') X.addRecent(type, input.value); X.kitClick(e); return; }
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
