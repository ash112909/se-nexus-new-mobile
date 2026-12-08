/* Diagnostic Assistant, mobile. 1208 (owner): the same logic as web's #/diagnostics (views/diagnostics.js and
   js/diag-engine.js, copied unchanged to shared/diag-engine.js):
     chats        New chat; previous chats (title = first question, 40 chars; time ago; delete); kept while the app runs
     context      General, a Parts search (a query), or an open work order (not Done, Cancelled or Delivered);
                  switching or clearing it posts a system line; each question carries its context pill
     answers      diagGenerateResponse: a fault code (HYD/ELC/DRV-nn), else a symptom, else a manual section, else an
                  SKJ part number, else the general answer. Card: SmartEquip AI · machine, severity, title, fault code
                  chips (tap fills "Fault code X"), body, step-by-step procedure, manual references (open the SJIII
                  3219 service manual at that page), recommended parts (Add to cart / In cart)
     cart         parts with quantity and remove; Save to list (a list or a new list); Add to work order (an open
                  work order, or Create new work order)
     hints        5 starter prompts that fill the input; Clear chat asks first
   Adapted for the phone: web's sessions and cart side panels and its dialogs are sheets; a recommended part that is
   in the catalog opens its part card. Prices as on web (owner, 1208: this view only).
   State: #/diagnostics */
(function () {
  // module state, kept across navigation as on web
  var S = ARA.diag = ARA.diag || { sessions: [], active: null, cart: [], ctx: { type: 'none' } };
  function ensure() { if (!S.sessions.length) { var s = { id: 'ds-' + Date.now(), title: 'New chat', messages: [], createdAt: Date.now() }; S.sessions.push(s); S.active = s.id; } }
  ensure();
  var DS = ARA.diagSessions = {
    active: function () { return S.sessions.filter(function (s) { return s.id === S.active; })[0] || S.sessions[0] || null; },
    create: function (t) { var s = { id: 'ds-' + Date.now(), title: t || 'New chat', messages: [], createdAt: Date.now() }; S.sessions.unshift(s); S.active = s.id; return s; },
    remove: function (id) { S.sessions = S.sessions.filter(function (s) { return s.id !== id; }); if (S.active === id) S.active = S.sessions.length ? S.sessions[0].id : null; ensure(); },
    messages: function () { var a = DS.active(); return a ? a.messages : []; },
    add: function (msg) {
      var a = DS.active(); if (!a) { DS.create('New chat'); a = DS.active(); }
      a.messages.push(msg);
      if (msg.role === 'user' && a.messages.filter(function (m) { return m.role === 'user'; }).length === 1) a.title = (msg.text || '').slice(0, 40) || 'New chat';
    },
    clear: function () { var a = DS.active(); if (a) a.messages = []; }
  };
})();

ARA.views.diagnostics = function (el, p) {
  var D = ARA.data, UI = ARA.ui, esc = ARA.esc, icon = ARA.icon, S = ARA.diag, DS = ARA.diagSessions;
  // web's PART_INFO
  var PART_INFO = {
    'SKJ-103100': { desc: 'Lift Cylinder Seal Kit (full)', price: 148.00 }, 'SKJ-103278': { desc: 'Pressure Relief Valve Assembly', price: 212.50 },
    'SKJ-103445': { desc: 'Cylinder Rod Wiper Seal', price: 42.00 }, 'SKJ-103512': { desc: 'Cylinder Piston Seal', price: 58.00 },
    'SKJ-103601': { desc: 'Hydraulic Pump O-ring Set', price: 24.00 }, 'SKJ-CHK-302': { desc: 'Check Valve — Lift Circuit', price: 94.00 },
    'SKJ-HYD-200': { desc: 'Gear Pump — Complete', price: 485.00 }, 'SKJ-HYD-201': { desc: 'Gear Pump Seal Kit', price: 67.50 },
    'SKJ-HF046-1G': { desc: 'Hydraulic Fluid ISO 46 AW (1 gal)', price: 18.00 }, 'SKJ-104880': { desc: 'Hydraulic Filter Element 10-micron', price: 32.00 },
    'SKJ-SOL-301': { desc: 'Lift Solenoid Valve Coil', price: 88.00 }, 'SKJ-BAT-500': { desc: '6V 220Ah Battery (each)', price: 310.00 },
    'SKJ-CHR-501': { desc: 'Battery Charger — 24V', price: 560.00 }, 'SKJ-CTL-502': { desc: 'Base Controller Board', price: 1420.00 },
    'SKJ-JOY-503': { desc: 'Platform Joystick Module', price: 640.00 }, 'SKJ-LIM-504': { desc: 'Descent Safety Bar Limit Switch', price: 44.00 },
    'SKJ-MTR-400': { desc: 'Drive Motor — Brushless 24V', price: 890.00 }, 'SKJ-HUB-401': { desc: 'Drive Hub Assembly', price: 245.00 },
    'SKJ-PAD-601': { desc: 'Scissor Arm Wear Pad Set (8pc)', price: 76.00 }, 'SKJ-PIN-600': { desc: 'Scissor Arm Pin 25mm', price: 38.00 }
  };
  var HINTS = [['HYD-04 — won\'t elevate', 'Fault code HYD-04 — platform won\'t elevate'], ['Platform drift', 'Platform is drifting down slowly on its own'],
    ['Hydraulic leak', 'There is a hydraulic fluid leak near the cylinder'], ['Won\'t drive', 'Machine won\'t drive, wheels not turning'], ['Maintenance intervals', 'What is the maintenance schedule?']];
  var DONE = { Done: 1, Cancelled: 1, Delivered: 1 };
  function partInfo(pn) { return PART_INFO[pn] || { desc: pn, price: null }; }
  function money(n) { return '$' + n.toFixed(2); }
  function cartTotal() { return S.cart.reduce(function (s, i) { return s + (i.price || 0) * i.qty; }, 0); }
  function inCart(pn) { return S.cart.some(function (i) { return i.partNo === pn; }); }
  function openWOs() { return ARA.allWorkOrders().filter(function (w) { return !DONE[w.status] && !(ARA.state.cancelled || {})[w.id]; }); }
  function relTime(ts) {
    var diff = Date.now() - ts;
    if (diff < 60000) return 'just now';
    if (diff < 3600000) return Math.floor(diff / 60000) + 'm ago';
    if (diff < 86400000) return Math.floor(diff / 3600000) + 'h ago';
    return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  function renderMd(text) {
    return esc(text || '').replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/\*(.*?)\*/g, '<em>$1</em>')
      .replace(/\n\n/g, '</p><p class="rp">').replace(/\n/g, '<br>');
  }
  var SEV = { critical: ['Critical', 'danger'], high: ['High', 'warning'], medium: ['Medium', 'warning'], low: ['Low', 'neutral'] };
  function sevChip(s) { var m = SEV[s] || SEV.low; return UI.chip(m[0], m[1]); }

  // context, as web
  function ctxLabel(c) {
    if (!c || c.type === 'none') return 'General';
    if (c.type === 'wo') { var w = ARA.wo(c.woId); return w ? 'WO #' + w.id + ' — ' + w.machine : 'WO #' + c.woId; }
    if (c.type === 'parts') return c.query ? 'Parts: "' + c.query + '"' : 'Parts search';
    return 'General';
  }
  function ctxIcon(c) { return !c || c.type === 'none' ? 'comment' : c.type === 'wo' ? 'clipboard-list' : c.type === 'parts' ? 'search' : 'comment'; }
  function ctxBar() {
    var c = S.ctx, w = c.type === 'wo' ? ARA.wo(c.woId) : null;
    return '<div class="dg-ctx dg-ctx-' + c.type + '">' + icon(ctxIcon(c)) + '<span class="dg-ctx-l"><b>' + esc(ctxLabel(c)) + '</b>' + (w ? '<small>' + esc((w.equip || '') + ' · ' + w.status) + '</small>' : '') + '</span>' +
      '<button type="button" class="dg-ctx-sw" data-ctx-switch>Switch context' + icon('swap') + '</button>' +
      (c.type !== 'none' ? '<button type="button" class="dg-ctx-x" data-ctx-clear aria-label="Remove context">' + icon('cross-small') + '</button>' : '') + '</div>';
  }
  function toolbar() {
    return '<button type="button" class="dg-tool" data-clear-chat>' + icon('trash') + 'Clear chat</button>' +
      (S.cart.length ? '<button type="button" class="dg-tool dg-cart" data-cart>' + icon('shopping-cart') + 'Cart <span class="dg-badge">' + S.cart.length + '</span></button>' : '');
  }

  // answer card, as web
  function card(r) {
    var fc = r.faultCodes && r.faultCodes.length ? '<div class="rc-chips">' + r.faultCodes.map(function (f) { return '<button type="button" class="rc-chip rc-fc" data-fc="' + esc(f) + '">' + esc(f) + '</button>'; }).join('') + '</div>' : '';
    var steps = r.steps && r.steps.length ? '<div class="rc-sec"><div class="rc-lbl">Step-by-step procedure</div><ol class="rc-steps">' + r.steps.map(function (s) { return '<li>' + renderMd(s) + '</li>'; }).join('') + '</ol></div>' : '';
    var man = r.manualRefs && r.manualRefs.length ? '<div class="rc-sec"><div class="rc-lbl">Manual references</div><div class="rc-chips">' + r.manualRefs.map(function (m) {
      return '<button type="button" class="rc-chip rc-man" data-man="' + esc(m.id) + '">' + icon('book-alt') + '<span>Ch.' + esc(m.chapter) + ' — ' + esc(m.title) + ' <small>p.' + m.page + '</small></span></button>';
    }).join('') + '</div></div>' : '';
    var parts = r.parts && r.parts.length ? '<div class="rc-sec"><div class="rc-lbl">Recommended parts</div><div class="rc-parts">' + r.parts.map(function (pn) {
      var pi = partInfo(pn), cat = ARA.part(pn);
      return '<div class="rc-part"><' + (cat ? 'button type="button" data-go="part" data-pn="' + esc(pn) + '"' : 'span') + ' class="rc-pinfo"><b class="rc-pn">' + esc(pn) + '</b><span>' + esc(pi.desc) + '</span>' + (pi.price ? '<b class="rc-price">' + money(pi.price) + '</b>' : '') + '</' + (cat ? 'button' : 'span') + '>' +
        (inCart(pn) ? '<button type="button" class="rc-add added" disabled>' + icon('check') + 'In cart</button>' : '<button type="button" class="rc-add" data-add-cart="' + esc(pn) + '">' + icon('shopping-cart') + 'Add to cart</button>') + '</div>';
    }).join('') + '</div></div>' : '';
    return '<div class="rc"><div class="rc-hd"><div class="rc-meta"><span class="rc-tag">SmartEquip AI · ' + esc(r.machine || 'SJIII 3219') + '</span>' + sevChip(r.severity) + '</div><div class="rc-title">' + esc(r.title) + '</div></div>' +
      '<div class="rc-body">' + fc + '<p class="rp">' + renderMd(r.body) + '</p>' + steps + man + parts + '</div></div>';
  }
  function messages() {
    var h = DS.messages();
    if (!h.length) return '<div class="dg-empty"><span class="dg-av lg">' + icon('star') + '</span><b>Diagnostic Assistant — Skyjack SJIII 3219</b>' +
      '<p>Describe a fault code, symptom, or ask about a service interval. Parts can be added to a cart and converted to a work order.</p></div>';
    return h.map(function (m) {
      if (m.role === 'system') return '<div class="dg-sys">' + icon('arrow-small-right') + esc(m.text) + '</div>';
      if (m.role === 'user') return '<div class="dg-user">' + (m.ctx && m.ctx.type !== 'none' ? '<span class="dg-pill dg-ctx-' + m.ctx.type + '">' + icon(ctxIcon(m.ctx)) + esc(ctxLabel(m.ctx)) + '</span>' : '') + '<div class="dg-bubble">' + esc(m.text) + '</div></div>';
      return '<div class="dg-ai"><span class="dg-av">' + icon('star') + '</span><div class="dg-ai-b">' + (m.resp ? card(m.resp) : '<div class="rc"><div class="rc-hd"><div class="rc-title">SmartEquip AI</div></div><div class="rc-body"><p class="rp">' + esc(m.text) + '</p></div></div>') + '</div></div>';
    }).join('') + (typing ? '<div class="dg-ai"><span class="dg-av">' + icon('star') + '</span><div class="dg-typing" aria-label="SmartEquip AI is answering"><i></i><i></i><i></i></div></div>' : '');
  }

  var typing = false;
  el.innerHTML = '<section class="view screen dg">' +
    UI.nav({ back: 'Home', title: 'Diagnostic Assistant', right: '<button class="plate" type="button" data-chats aria-label="Chats">' + icon('time-past') + '</button>' +
      '<button class="plate" type="button" data-new-chat aria-label="New chat">' + icon('plus-small') + '</button>',
      below: '<div id="dg-ctx"></div><div class="dg-toolbar" id="dg-tools"></div>' }) +
    '<div class="pane dg-chat" id="dg-chat" aria-live="polite"></div>' +
    '<div class="bottom-bar dg-composer"><div class="dg-hints">' + HINTS.map(function (h, i) { return '<button type="button" class="dg-hint" data-hint="' + i + '">' + esc(h[0]) + '</button>'; }).join('') + '</div>' +
      '<div class="dg-in"><label class="sr-only" for="dg-q">Message</label><textarea id="dg-q" rows="1" placeholder="Describe a fault, enter a code (e.g. HYD-04), or ask about service intervals…" enterkeyhint="send"></textarea>' +
      '<button type="button" class="dg-send" data-send aria-label="Send">' + icon('arrow-small-right') + '</button></div></div>' +
    '</section><div class="layer" id="dg-layer"></div>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });
  var chat = el.querySelector('#dg-chat'), input = el.querySelector('#dg-q'), layer = el.querySelector('#dg-layer');

  function render() {
    el.querySelector('#dg-ctx').innerHTML = ctxBar();
    el.querySelector('#dg-tools').innerHTML = toolbar();
    chat.innerHTML = messages();
    chat.scrollTop = chat.scrollHeight;
  }
  render();

  function send() {
    var text = input.value.trim();
    if (!text || typing) return;
    DS.add({ role: 'user', text: text, ctx: { type: S.ctx.type, woId: S.ctx.woId, query: S.ctx.query } });
    input.value = ''; fit(); typing = true; render();
    setTimeout(function () {
      typing = false;
      DS.add({ role: 'ai', resp: window.diagGenerateResponse(text, S.ctx) });
      if (el.isConnected) render();
    }, 500);
  }
  function fit() { input.style.height = ''; if (input.value) input.style.height = Math.min(120, input.scrollHeight) + 'px'; }
  function setCtx(c, note) {
    var prev = ctxLabel(S.ctx); S.ctx = c;
    if (note) DS.add({ role: 'system', text: note });
    else if (prev !== ctxLabel(c)) DS.add({ role: 'system', text: 'Context switched to: ' + ctxLabel(c) });
    render();
  }
  function stop(sh) { sh.el.querySelectorAll('.dg-sh-scroll').forEach(function (n) { n.addEventListener('pointerdown', function (e) { e.stopPropagation(); }); }); }
  function hd(title, sub) { return '<div class="sheet-hd util wo-sh-hd"><div><h2 id="dg-sh-t">' + esc(title) + '</h2>' + (sub ? '<p class="wo-sh-sub">' + sub + '</p>' : '') + '</div><button class="close" type="button" aria-label="Close" data-sh-x>' + icon('cross-small') + '</button></div>'; }

  // chats
  function chatsSheet() {
    var sh = IOS.sheet(layer, '<div class="dg-sh" id="dg-sh"></div>', { label: 'dg-sh-t' });
    sh.el.classList.add('wo-sheet', 'tall');
    function draw() {
      sh.el.querySelector('#dg-sh').innerHTML = hd('Chats') + '<button type="button" class="btn-o dg-sh-new" data-sh-new>' + icon('plus-small') + 'New chat</button>' +
        '<ul class="dg-sh-scroll dg-sess">' + S.sessions.map(function (s) {
          return '<li class="' + (s.id === S.active ? 'on' : '') + '"><button type="button" class="dg-sess-open" data-sess="' + s.id + '"' + (s.id === S.active ? ' aria-current="true"' : '') + '><b>' + esc(s.title) + '</b><small>' + relTime(s.createdAt) + '</small></button>' +
            '<button type="button" class="dg-sess-del" data-sess-del="' + s.id + '" aria-label="Delete ' + esc(s.title) + '">' + icon('trash') + '</button></li>';
        }).join('') + '</ul>';
      stop(sh);
    }
    draw();
    sh.el.addEventListener('click', function (e) {
      var t = e.target.closest('button'); if (!t) return;
      if (t.hasAttribute('data-sh-x')) { sh.close(); return; }
      if (t.hasAttribute('data-sh-new')) { DS.create('New chat'); render(); sh.close().then(function () { input.focus(); }); return; }
      if (t.dataset.sessDel) { DS.remove(t.dataset.sessDel); render(); draw(); return; }
      if (t.dataset.sess) { S.active = t.dataset.sess; render(); sh.close(); }
    });
  }
  // context switcher
  function ctxSheet() {
    var wos = openWOs(), c = S.ctx;
    var sh = IOS.sheet(layer, '<div class="dg-sh">' + hd('Switch context') + '<div class="dg-sh-scroll dg-ctx-opts">' +
      '<button type="button" class="dg-opt' + (c.type === 'none' ? ' on' : '') + '" data-set="none">' + icon('comment') + '<span><b>General question</b><small>No machine or WO attached</small></span></button>' +
      '<div class="overline"><h2>Parts lookup</h2></div>' +
      '<div class="dg-opt dg-opt-parts' + (c.type === 'parts' ? ' on' : '') + '">' + icon('search') + '<span><b>Parts search context</b>' +
        '<span class="dg-pq"><input type="text" id="dg-pq" class="dg-pq-in" placeholder="Part number or description…" value="' + esc(c.type === 'parts' ? c.query || '' : '') + '" enterkeyhint="done" aria-label="Part number or description">' +
        '<button type="button" class="btn-o slim" data-set="parts">Set</button></span><small>AI will focus answers on this part or category</small></span></div>' +
      '<div class="overline"><h2>Work orders</h2></div>' +
      (wos.length ? wos.map(function (w) {
        var on = c.type === 'wo' && String(c.woId) === String(w.id);
        return '<button type="button" class="dg-opt' + (on ? ' on' : '') + '" data-set="wo" data-wo="' + esc(w.id) + '">' + icon('clipboard-list') + '<span><b>Order #' + esc(w.id) + ' — ' + esc(w.machine || '') + '</b><small>' + esc((w.equip || '') + ' · ' + (w.status || '')) + '</small></span></button>';
      }).join('') : '<p class="dg-none">No active work orders</p>') + '</div></div>', { label: 'dg-sh-t' });
    sh.el.classList.add('wo-sheet', 'tall'); stop(sh);
    sh.el.addEventListener('click', function (e) {
      var t = e.target.closest('button'); if (!t) return;
      if (t.hasAttribute('data-sh-x')) { sh.close(); return; }
      var k = t.dataset.set; if (!k) return;
      if (k === 'parts') { var q = sh.el.querySelector('#dg-pq').value.trim(); if (!q) return; sh.close(); setCtx({ type: 'parts', query: q }); return; }
      sh.close(); setCtx(k === 'wo' ? { type: 'wo', woId: t.dataset.wo } : { type: 'none' });
    });
  }
  // cart
  function cartSheet() {
    var sh = IOS.sheet(layer, '<div class="dg-sh" id="dg-cs"></div>', { label: 'dg-sh-t' });
    sh.el.classList.add('wo-sheet');
    function draw() {
      if (!S.cart.length) { sh.close(); return; }
      sh.el.querySelector('#dg-cs').innerHTML = hd('Parts Cart (' + S.cart.length + ')') + '<ul class="dg-sh-scroll dg-cart-rows">' + S.cart.map(function (it, i) {
        return '<li><span class="main"><b class="rc-pn">' + esc(it.partNo) + '</b><small>' + esc(it.desc) + '</small></span>' +
          '<div class="stepper sm"><button type="button" data-q="' + i + '" data-d="-1" aria-label="Decrease"' + (it.qty <= 1 ? ' disabled' : '') + '>' + icon('minus-small') + '</button><output>' + it.qty + '</output><button type="button" data-q="' + i + '" data-d="1" aria-label="Increase">' + icon('plus-small') + '</button></div>' +
          (it.price ? '<b class="dg-cprice">' + money(it.price * it.qty) + '</b>' : '') + '<button type="button" class="ci-rm" data-rm="' + i + '" aria-label="Remove ' + esc(it.partNo) + '">' + icon('cross-small') + '</button></li>';
      }).join('') + '</ul><div class="wo-sh-btns"><button type="button" class="btn-o" data-save-list>' + icon('star') + 'Save to list</button><button type="button" class="btn primary" data-add-wo>' + icon('clipboard-list') + 'Add to work order · ' + money(cartTotal()) + '</button></div>';
      stop(sh);
    }
    draw();
    sh.el.addEventListener('click', function (e) {
      var t = e.target.closest('button'); if (!t) return;
      if (t.hasAttribute('data-sh-x')) { sh.close(); return; }
      if (t.dataset.q != null) { var it = S.cart[+t.dataset.q]; it.qty = Math.max(1, it.qty + (+t.dataset.d)); draw(); return; }
      if (t.dataset.rm != null) { S.cart.splice(+t.dataset.rm, 1); render(); draw(); return; }
      if (t.hasAttribute('data-save-list')) { sh.close().then(listSheet); return; }
      if (t.hasAttribute('data-add-wo')) { sh.close().then(woSheet); }
    });
  }
  function clearCart() { S.cart = []; render(); }
  // the cart's parts go on the work order's cart (parts outside the catalog keep web's description and price)
  function putOn(id) {
    S.cart.forEach(function (it) {
      var line = ARA.addToCart(it.partNo, it.qty, id, {});
      if (line && !ARA.part(it.partNo)) { line.description = it.desc; line.vendor = 'Skyjack'; line.price = it.price || 0; }
    });
    ARA.save();
  }
  function woSheet() {
    var wos = ARA.allWorkOrders().filter(function (w) { return w.status !== 'Done' && !(ARA.state.cancelled || {})[w.id]; }), pick = null;
    var sh = IOS.sheet(layer, '<div class="dg-sh">' + hd('Add to work order', S.cart.length + ' part' + (S.cart.length === 1 ? '' : 's') + ' from the cart') +
      '<div class="dg-sh-scroll dg-ctx-opts">' + wos.map(function (w) {
        return '<button type="button" class="dg-opt" data-pick="' + esc(w.id) + '" aria-pressed="false">' + icon('clipboard-list') + '<span><b>#' + esc(w.id) + '</b><small>' + esc((w.issue || w.equip) + ' · ' + w.equip) + '</small></span><span class="dg-radio" aria-hidden="true"></span></button>';
      }).join('') + '<button type="button" class="btn-o dg-sh-new" data-pick-new>' + icon('plus-small') + 'Create new work order</button></div>' +
      '<div class="wo-sh-btns"><button type="button" class="btn-o" data-sh-x>Cancel</button>' + (wos.length ? '<button type="button" class="btn primary" data-pick-ok>Add to order</button>' : '') + '</div></div>', { label: 'dg-sh-t' });
    sh.el.classList.add('wo-sheet', 'tall'); stop(sh);
    sh.el.addEventListener('click', function (e) {
      var t = e.target.closest('button'); if (!t) return;
      if (t.hasAttribute('data-sh-x')) { sh.close(); return; }
      if (t.dataset.pick) { pick = t.dataset.pick; sh.el.querySelectorAll('[data-pick]').forEach(function (b) { var on = b.dataset.pick === pick; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); return; }
      if (t.hasAttribute('data-pick-new')) { ARA.diagPending = S.cart.map(function (i) { return Object.assign({}, i); }); ARA.diagPendingFrom = 'Diagnostics'; sh.close().then(function () { clearCart(); ARA.go('wo-new', { diag: '1' }, 'modal'); }); return; }
      if (t.hasAttribute('data-pick-ok')) {
        if (!pick) { ARA.toast('Select a work order first', 'exclamation'); return; }
        var id = pick; putOn(id); sh.close().then(function () { clearCart(); ARA.toast('Parts added to work order #' + id, 'check'); });
      }
    });
  }
  function listSheet() {
    if (!S.cart.length) return;
    var mine = function () { return ARA.lists().filter(function (l) { return !l.ownerId || l.ownerId === D.user.username; }); };
    var sh = IOS.sheet(layer, '<div class="dg-sh" id="dg-ls"></div>', { label: 'dg-sh-t' });
    sh.el.classList.add('wo-sheet', 'tall');
    var creating = false;
    function draw() {
      var ls = mine();
      sh.el.querySelector('#dg-ls').innerHTML = hd('Save to list', 'Saving ' + S.cart.length + ' part' + (S.cart.length !== 1 ? 's' : '') + ' from cart') +
        '<ul class="dg-sh-scroll dg-lists">' + (ls.length ? ls.map(function (l) {
          return '<li><span class="main"><b>' + esc(l.name) + '</b><small>' + l.items.length + ' part' + (l.items.length !== 1 ? 's' : '') + '</small></span><button type="button" class="btn-o slim" data-list="' + esc(l.id) + '">Add</button></li>';
        }).join('') : '<p class="dg-none">No lists yet.</p>') + '</ul>' +
        (creating ? '<div class="dg-newlist"><div class="field"><input type="text" id="dg-ln" placeholder="New list name…" aria-label="New list name" enterkeyhint="done"></div>' +
          '<div class="wo-sh-btns"><button type="button" class="btn-o" data-new-cancel>Cancel</button><button type="button" class="btn primary" data-new-save>Create &amp; add</button></div></div>'
          : '<button type="button" class="btn-o dg-sh-new" data-new-list>' + icon('plus-small') + 'Create new list</button>');
      stop(sh);
      if (creating) setTimeout(function () { var i = sh.el.querySelector('#dg-ln'); if (i) i.focus(); }, 60);
    }
    function addAll(id) {
      var l = ARA.list(id); if (!l) return;
      var added = 0;
      S.cart.forEach(function (it) { if (!l.items.some(function (i) { return i.pn === it.partNo; })) { l.items.push({ pn: it.partNo, qty: it.qty }); added++; } });
      ARA.saveLists();
      ARA.toast(added + ' part' + (added !== 1 ? 's' : '') + ' saved to "' + l.name + '"', 'star');
    }
    draw();
    sh.el.addEventListener('click', function (e) {
      var t = e.target.closest('button'); if (!t) return;
      if (t.hasAttribute('data-sh-x')) { sh.close(); return; }
      if (t.dataset.list) { var id = t.dataset.list; sh.close().then(function () { addAll(id); }); return; }
      if (t.hasAttribute('data-new-list')) { creating = true; draw(); return; }
      if (t.hasAttribute('data-new-cancel')) { creating = false; draw(); return; }
      if (t.hasAttribute('data-new-save')) {
        var name = (sh.el.querySelector('#dg-ln').value || '').trim(); if (!name) return;
        var nl = { id: 'sl-' + Date.now().toString(36), name: name, description: '', tag: (D.listTags || ['Repair'])[0], machine: null, items: [], ownerId: D.user.username, pinned: false, public: false, updatedBy: D.user.name, updatedAt: 'Today' };
        ARA.lists().unshift(nl); ARA.saveLists();
        sh.close().then(function () { addAll(nl.id); });
      }
    });
  }

  input.addEventListener('input', fit);
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
  el.addEventListener('click', function (e) {
    if (layer.contains(e.target)) return;
    var t = e.target.closest('button');
    if (!t || t.closest('[inert]')) return;
    if (t.hasAttribute('data-send')) { send(); return; }
    if (t.dataset.hint) { input.value = HINTS[+t.dataset.hint][1]; fit(); input.focus(); return; }
    if (t.hasAttribute('data-chats')) { chatsSheet(); return; }
    if (t.hasAttribute('data-new-chat')) { DS.create('New chat'); render(); input.focus(); return; }
    if (t.hasAttribute('data-ctx-switch')) { ctxSheet(); return; }
    if (t.hasAttribute('data-ctx-clear')) { setCtx({ type: 'none' }, 'Context cleared.'); return; }
    if (t.hasAttribute('data-cart')) { cartSheet(); return; }
    if (t.hasAttribute('data-clear-chat')) {
      IOS.actionSheet({ title: 'Clear chat?', message: 'Clear all messages in this conversation?', actions: [{ label: 'Clear', style: 'destructive', handler: function () { DS.clear(); render(); } }, { label: 'Cancel', style: 'cancel' }] });
      return;
    }
    if (t.dataset.fc) { input.value = 'Fault code ' + t.dataset.fc; fit(); input.focus(); return; }
    if (t.dataset.man) {
      var sec = (window.SJ3219_SECTIONS || []).filter(function (s) { return s.id === t.dataset.man; })[0];
      ARA.go('manual', { id: 'skj-3219-service', page: String(sec ? sec.pdfPage : 1) });
      return;
    }
    if (t.dataset.addCart) {
      var pn = t.dataset.addCart; if (inCart(pn)) return;
      var pi = partInfo(pn);
      S.cart.push({ partNo: pn, qty: 1, desc: pi.desc, price: pi.price });
      render();
      return;
    }
    ARA.kitClick(e);
  });
};
