/* Contextual filter bar (DES-52, use case 3), mobile.
   The search context lives in ARA.state.ctx (ARA.ctx / setContext / clearContext in core.js) and persists
   for the session, across screens. This file adds:
     ARA.matchPartType(part, type)   type chip match: the part's type, or its name for the descriptive types
     ARA.partHay(part)               the text a part is matched on (name, numbers, cross-references, machine, line)
     ARA.qTokens(q) / ARA.hitTokens  query words without connector words; a token hits with or without hyphens
     ARA.ctxModel(ctx)               the model a context scopes to (model, or the unit of the equipment or serial)
     ARA.partInContext(part, ctx)    the context rule: model (supplier lines count for their supplier's models),
                                     part type, keyword
     ARA.ctxChips(ctx)               chips to draw: { key, label, value, derived, from }
     ARA.ctxRemove(key)              drop 1 chip; a work order or equipment takes the values it filled with it
     ARA.ui.filterBar(o)             the chip row (html). o.note: false hides the "filled from" caption
     ARA.ui.filterBar.click(e, o)    handles the row's buttons; o.layer = a .layer element for the sheet,
                                     o.onChange() = re-run results. Returns true when it handled the click.
   Any screen can embed the bar: render ARA.ui.filterBar() and call ARA.ui.filterBar.click first in its click handler. */
(function () {
  'use strict';
  var X = window.ARA, D = X.data;

  // ---------------------------------------------------------------- context rules (same code on web)
  var TYPE_RX = { Seal: /seal|o-ring/i, Filter: /filter/i, Fluid: /\boil\b|fluid/i, Valve: /valve/i, Hose: /hose/i, Cylinder: /cylinder/i };
  X.PART_TYPES = ['Seal', 'Filter', 'Fluid', 'Valve', 'Hose', 'Cylinder', 'Assembly', 'Component', 'Consumable', 'Accessory'];
  X.SEARCH_STOP = { for: 1, the: 1, on: 1, a: 1, an: 1, of: 1, to: 1, with: 1, in: 1, my: 1, from: 1, and: 1, at: 1, fits: 1, fit: 1, that: 1, i: 1, need: 1, find: 1, me: 1, show: 1, unit: 1 };
  X.matchPartType = function (p, t) { return p.type === t || !!(TYPE_RX[t] && TYPE_RX[t].test(p.name)); };
  X.lineName = function (p) {
    if (!p.enhanced) return '';
    var l = (D.enhancedCategories[p.supplier] || []).find(function (x) { return x[0] === p.enhanced; });
    return l ? l[1] : p.enhanced;
  };
  X.partHay = function (p) {
    var m = p.machine && X.machine(p.machine), s = X.supplierOf(p.pn);
    return [p.name, p.pn, p.pn.replace(/-/g, ''), (p.xrefs || []).join(' '), m ? m.name + ' ' + m.model + ' ' + m.make : '', p.sub || '', p.type || '', s ? s.name : '', X.lineName(p), p.identity || ''].join(' ').toLowerCase();
  };
  X.qTokens = function (q) {
    return String(q || '').toLowerCase().replace(/[“”"?!,;:]/g, ' ').split(/\s+/).filter(function (t) { return t && !X.SEARCH_STOP[t]; });
  };
  function tokHit(hay, t) {
    if (hay.indexOf(t) >= 0) return true;
    var bare = t.replace(/[-\s]/g, '');
    if (bare !== t && bare.length > 2 && hay.indexOf(bare) >= 0) return true;
    return t.length > 3 && /s$/.test(t) && hay.indexOf(t.slice(0, -1)) >= 0; // plurals: seals, hoses
  }
  X.hitTokens = function (hay, tk) { hay = hay.toLowerCase(); return tk.every(function (t) { return tokHit(hay, t); }); };

  function woAsset(c) { var w = c.wo && X.wo(c.wo); return w ? X.asset(w.equip) : null; }
  function unitAsset(c) { return (c.equip && X.asset(c.equip)) || (c.serial && X.asset(c.serial)) || null; }
  X.ctxModel = function (c) {
    c = c || X.ctx();
    if (c.model) return c.model;
    var a = unitAsset(c);
    return a ? a.model : null;
  };
  X.partInContext = function (p, c) {
    c = c || X.ctx();
    var m = X.ctxModel(c);
    if (m) {
      if (p.machine && p.machine !== m) return false;
      if (!p.machine && p.supplier !== X.machine(m).supplier) return false; // a supplier line fits that supplier's machines
    }
    if (c.type && !X.matchPartType(p, c.type)) return false;
    if (c.keyword && !X.hitTokens(X.partHay(p), X.qTokens(c.keyword))) return false;
    return true;
  };
  var LABEL = { wo: 'Work order', equip: 'Equipment', serial: 'Serial', model: 'Model', type: 'Part type', keyword: 'Keyword' };
  X.ctxLabel = function (k) { return LABEL[k]; };
  X.ctxValue = function (k, v) {
    if (k === 'wo') return '#' + v;
    if (k === 'model') { var m = X.machine(v); return m ? m.name : v; }
    if (k === 'keyword') return '"' + v + '"';
    return v;
  };
  X.ctxChips = function (c) {
    c = c || X.ctx();
    var wa = woAsset(c), ua = unitAsset(c), out = [];
    ['wo', 'equip', 'serial', 'model', 'type', 'keyword'].forEach(function (k) {
      if (!c[k]) return;
      var from = null;
      if (k === 'equip' && wa && wa.equip === c.equip) from = 'Work order #' + c.wo;
      if (k === 'serial' && wa && wa.serial === c.serial) from = 'Work order #' + c.wo;
      else if (k === 'serial' && !wa && c.equip && ua && ua.serial === c.serial) from = 'Equipment ' + c.equip;
      if (k === 'model' && wa && wa.model === c.model) from = 'Work order #' + c.wo;
      else if (k === 'model' && !from && ua && ua.model === c.model) from = c.equip ? 'Equipment ' + c.equip : 'Serial ' + c.serial;
      out.push({ key: k, label: LABEL[k], value: X.ctxValue(k, c[k]), derived: !!from, from: from });
    });
    return out;
  };
  // the chips that are not filled from another: what a person chose
  X.ctxPrimary = function (c) { return X.ctxChips(c).filter(function (x) { return !x.derived; }); };
  X.ctxRemove = function (key) {
    var c = Object.assign({}, X.ctx()), wa = woAsset(c), ua = unitAsset(c);
    if (key === 'wo') {
      if (wa) { if (c.equip === wa.equip) delete c.equip; if (c.serial === wa.serial) delete c.serial; if (c.model === wa.model) delete c.model; }
      delete c.wo;
    } else if (key === 'equip') {
      if (ua) { if (c.serial === ua.serial) delete c.serial; if (c.model === ua.model) delete c.model; }
      delete c.equip; delete c.wo;
    } else if (key === 'model') {
      delete c.model; delete c.equip; delete c.serial; delete c.wo;
    } else delete c[key];
    X.state.ctx = c;
    var mem = X.state.search && X.state.search.parts;
    if (mem && mem.fromWords) mem.fromWords = mem.fromWords.filter(function (k) { return c[k]; });
    X.save();
  };

  // ---------------------------------------------------------------- the bar (mobile)
  var esc = X.esc, icon = X.icon;
  function chip(c) {
    return '<span class="fb-chip' + (c.derived ? ' derived' : '') + '"><span class="k">' + esc(c.label) + '</span><b>' + esc(c.value) + '</b>' +
      '<button class="fb-x" type="button" data-fb-remove="' + c.key + '" aria-label="Remove ' + esc(c.label + ' ' + c.value) + (c.from ? ', filled from ' + esc(c.from) : '') + '">' + icon('cross-small') + '</button></span>';
  }
  X.ui.filterBar = function (o) {
    o = o || {};
    var chips = X.ctxChips(), prim = chips.filter(function (c) { return !c.derived; }).length;
    var wo = X.ctx().wo, filled = chips.filter(function (c) { return c.derived; });
    return '<div class="fbar-wrap"><div class="fbar" role="group" aria-label="Search context">' +
      '<button class="fb-add' + (chips.length ? ' on' : '') + '" type="button" data-fb-open aria-haspopup="dialog">' + icon('settings-sliders') +
        '<span>' + (chips.length ? 'Filters' : 'Add filters') + '</span>' + (prim ? '<span class="n">' + prim + '</span>' : '') + '</button>' +
      chips.map(chip).join('') +
      (prim > 1 ? '<button class="fb-clear" type="button" data-fb-clear>Clear all</button>' : '') +
      '</div>' +
      (o.note !== false && filled.length ? '<p class="fb-note">' + esc((wo ? 'Work order #' + wo : filled[0].from) + ' filled ' + filled.map(function (c) { return c.label.toLowerCase(); }).join(', ').replace(/, ([^,]*)$/, ' and $1')) + '</p>' : '') +
      '</div>';
  };

  // ---------------------------------------------------------------- the sheet: 6 facets, then a picker per facet
  function options(k) {
    if (k === 'wo') return X.allWorkOrders().filter(function (w) { return w.status !== 'Done' && !(X.state.cancelled || {})[w.id]; }).map(function (w) {
      return [w.id, '#' + w.id + ' · ' + w.equip, w.machine + ' · ' + (w.issue || w.status)];
    });
    if (k === 'equip') return X.assetsHere().map(function (a) { return [a.equip, a.equip + ' · ' + a.machine, a.serial + ' · ' + a.location + ' · ' + a.status]; });
    if (k === 'serial') return X.assetsHere().map(function (a) { return [a.serial, a.serial, a.equip + ' · ' + a.machine]; });
    if (k === 'model') return Object.keys(D.machines).map(function (m) { var M = D.machines[m]; return [m, M.name, M.type + ' · ' + M.units.length + ' in your fleet']; });
    if (k === 'type') return X.PART_TYPES.map(function (t) { var n = D.parts.filter(function (p) { return X.matchPartType(p, t); }).length; return [t, t, n + ' part' + (n === 1 ? '' : 's')]; }).filter(function (r) { return !/^0 /.test(r[2]); });
    var words = ['lift cylinder', 'seal kit', 'hydraulic', 'pump', 'solenoid', 'battery', 'tire', 'AW32'];
    return words.map(function (w) { var n = D.parts.filter(function (p) { return X.hitTokens(X.partHay(p), X.qTokens(w)); }).length; return [w, w, n + ' part' + (n === 1 ? '' : 's')]; });
  }
  function choose(k, v) {
    if (k === 'wo') X.setContext({ wo: v });
    else if (k === 'equip') X.setContext({ equip: v, wo: null });
    else if (k === 'serial') { var a = X.asset(v); X.setContext({ serial: v, model: a ? a.model : null, equip: null, wo: null }); }
    else if (k === 'model') X.setContext({ model: v, equip: null, serial: null, wo: null });
    else { var o = {}; o[k] = v; X.setContext(o); }
  }
  function mainHtml() {
    var c = X.ctx(), chips = X.ctxChips();
    var byKey = {}; chips.forEach(function (x) { byKey[x.key] = x; });
    return '<div class="sheet-hd"><h2 id="fs-t">Filters</h2><p>Scope parts search to the work you are doing</p><button class="close" type="button" aria-label="Close" data-fs-done>' + icon('cross-small') + '</button></div>' +
      '<div class="group fs-group">' + ['wo', 'equip', 'serial', 'model', 'type', 'keyword'].map(function (k) {
        var x = byKey[k];
        return '<button class="fs-row" type="button" data-fs-pick="' + k + '"><span class="main"><b>' + esc(LABEL[k]) + '</b>' + (x && x.from ? '<small>Filled from ' + esc(x.from) + '</small>' : '') + '</span>' +
          '<span class="fs-val' + (x ? ' on' : '') + '">' + esc(x ? x.value : 'Any') + '</span>' + icon('angle-small-right', 'chev') + '</button>';
      }).join('') + '</div>' +
      (c.serial ? '' : '<p class="fs-hint">' + icon('info') + '<span>Some parts are priced per serial. Choose a work order, equipment or serial to see their price.</span></p>') +
      '<div class="fs-foot">' + (chips.length ? '<button class="btn secondary" type="button" data-fs-clear>Clear all</button>' : '') + '<button class="btn primary" type="button" data-fs-done>Done</button></div>';
  }
  function pickHtml(k) {
    var cur = X.ctx()[k];
    return '<div class="sheet-hd fs-hd"><button class="fs-back" type="button" data-fs-main>' + icon('angle-small-left') + '<span>Filters</span></button><h2 id="fs-t">' + esc(LABEL[k]) + '</h2></div>' +
      (k === 'wo' ? '<p class="fs-sub">A work order fills in its equipment, serial and model.</p>' : '') +
      '<div class="group fs-list scrollable" role="radiogroup" aria-label="' + esc(LABEL[k]) + '">' +
        '<button class="fs-opt" type="button" role="radio" aria-checked="' + !cur + '" data-fs-val=""><span class="main"><b>Any</b></span>' + icon('check', 'tick') + '</button>' +
        options(k).map(function (r) {
          return '<button class="fs-opt" type="button" role="radio" aria-checked="' + (cur === r[0]) + '" data-fs-val="' + esc(r[0]) + '"><span class="main"><b>' + esc(r[1]) + '</b><small>' + esc(r[2]) + '</small></span>' + icon('check', 'tick') + '</button>';
        }).join('') + '</div>';
  }
  X.ui.filterBar.open = function (o, focusKey) {
    var lastFocus = document.activeElement, sheet;
    if (window.IOS) IOS.hideKeyboard(true);
    sheet = IOS.sheet(o.layer, '<div class="fs-body scrollable"></div>', { label: 'fs-t', onClose: function () { if (lastFocus && document.contains(lastFocus) && !X.flags.capture) lastFocus.focus({ preventScroll: true }); } });
    sheet.el.classList.add('fs-sheet');
    var body = sheet.el.querySelector('.fs-body'), pick = focusKey || null;
    function draw() { body.innerHTML = pick ? pickHtml(pick) : mainHtml(); body.scrollTop = 0; var f = body.querySelector('[aria-checked="true"], .fs-back, .close'); if (f && !X.flags.capture) f.focus({ preventScroll: true }); }
    sheet.el.addEventListener('click', function (e) {
      var t = e.target.closest('button');
      if (!t) return;
      if (t.hasAttribute('data-fs-done')) { sheet.close(); return; }
      if (t.hasAttribute('data-fs-clear')) { X.clearContext(); var m = X.state.search && X.state.search.parts; if (m) m.fromWords = []; X.save(); draw(); o.onChange && o.onChange(); return; }
      if (t.hasAttribute('data-fs-main')) { pick = null; draw(); return; }
      if (t.dataset.fsPick) { pick = t.dataset.fsPick; draw(); return; }
      if (t.hasAttribute('data-fs-val')) {
        if (t.dataset.fsVal) choose(pick, t.dataset.fsVal); else X.ctxRemove(pick);
        o.onChange && o.onChange();
        pick = null; draw();
      }
    });
    draw();
    return sheet;
  };
  X.ui.filterBar.click = function (e, o) {
    var t = e.target.closest('[data-fb-open],[data-fb-remove],[data-fb-clear]');
    if (!t || t.closest('[inert]')) return false;
    if (t.hasAttribute('data-fb-open')) { X.ui.filterBar.open(o); return true; }
    if (t.hasAttribute('data-fb-clear')) { X.clearContext(); var m = X.state.search && X.state.search.parts; if (m) m.fromWords = []; X.save(); }
    else X.ctxRemove(t.dataset.fbRemove);
    o.onChange && o.onChange();
    return true;
  };
})();
