/* iOS interaction kit for the mobile build.
   - keyboard: a working iOS keyboard drawn on a computer or booth screen (a real phone shows its own).
     Keys type into the focused field. QuickType bar: the saved username on the username field,
     word predictions on other fields, Passwords on the password field.
   - sheet: bottom sheet with grabber, drag to dismiss (distance or flick), rubber band upward.
   - actionSheet: UIAlertController-style confirmation with a destructive action and Cancel.
   - pullToRefresh: drag down at the top of a scroll view, the activity indicator reveals spoke by spoke.
   All motion uses ARA.EASE (UIKit sheet curve) and ARA.SPRING; nothing animates under capture or reduced motion. */
(function () {
  'use strict';
  var IOS = window.IOS = {};
  var dev = function () { return document.getElementById('device'); };
  var drawn = function () { return !ARA.isDevice && !ARA.flags.capture; };
  var px = function (n) { return Math.round(n * 100) / 100 + 'px'; };

  // move an element to a transform with WAAPI, then keep the end state inline
  function to(el, transform, o) {
    o = o || {};
    var from = el.style.transform || getComputedStyle(el).transform;
    if (from === 'none') from = 'translate(0px, 0px)';
    el.getAnimations().forEach(function (a) { a.cancel(); });
    el.style.transform = transform;
    if (ARA.reducedMotion) return Promise.resolve();
    return el.animate([{ transform: from }, { transform: transform }], { duration: o.d || 420, easing: o.e || ARA.EASE }).finished.catch(function () {});
  }
  function fade(el, a, b, d) {
    el.style.opacity = b;
    if (ARA.reducedMotion) return Promise.resolve();
    return el.animate([{ opacity: a }, { opacity: b }], { duration: d || 300, easing: 'ease-out' }).finished.catch(function () {});
  }
  // a drag that turns into a tap if it moves less than 6px
  function draggable(el, axis, h) {
    var s = null, swallow = false;
    el.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      var sc = e.target.closest('.scrollable');
      if (axis === 'y' && sc && sc.scrollTop > 0) return;
      s = { x: e.clientX, y: e.clientY, t: e.timeStamp, last: 0, lt: e.timeStamp, drag: false, id: e.pointerId };
    });
    el.addEventListener('pointermove', function (e) {
      if (!s || e.pointerId !== s.id) return;
      var k = el.getBoundingClientRect().width / el.offsetWidth || 1; // stage scale
      var d = ((axis === 'y' ? e.clientY - s.y : e.clientX - s.x)) / k;
      if (!s.drag && Math.abs(d) > 6) { s.drag = true; el.setPointerCapture(e.pointerId); h.start && h.start(); }
      if (!s.drag) return;
      s.v = (d - s.last) / Math.max(1, e.timeStamp - s.lt);
      s.last = d; s.lt = e.timeStamp;
      h.move(d);
    });
    function end() {
      if (s && s.drag) { swallow = true; h.end(s.last, s.v || 0); setTimeout(function () { swallow = false; }, 0); }
      s = null;
    }
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('click', function (e) { if (swallow) { e.stopPropagation(); e.preventDefault(); } }, true);
  }

  // ---------------------------------------------------------------- keyboard
  var LAYERS = {
    abc: ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'],
    num: ['1234567890', '-/:;()$&@"', '.,?!\''],
  };
  var kb = null, target = null, layer = 'abc', shift = false, hideTimer, repeat;
  function keyHtml(k, label, cls) {
    return '<div class="key ' + (cls || '') + '" data-k="' + ARA.esc(k) + '">' + (label != null ? label : ARA.esc(k)) + '</div>';
  }
  // QuickType bar. The username field offers the saved username; any other field predicts the word
  // being typed from the fleet's vocabulary (parts, machines, faults), like iOS word predictions.
  var WORDS = ['seal', 'seals', 'kit', 'cylinder', 'lift', 'lowering', 'valve', 'hydraulic', 'pump', 'motor', 'filter', 'hose', 'relief',
    'solenoid', 'assembly', 'battery', 'charger', 'platform', 'drifts', 'down', 'under', 'load', 'leak', 'leaking', 'alarm', 'fault',
    'brush', 'oil', 'ring', 'JLG', 'Skyjack', '1930ES', 'SJIII', 'scissor', 'inspection', 'replace', 'will', 'not', 'elevate'];
  var START = ['seal kit', 'JLG', 'Skyjack'];
  function lastWord() { var v = target ? target.value : ''; var m = v.match(/(\S*)$/); return m ? m[1] : ''; }
  function predictions() {
    if (target && target.autocomplete === 'username') return ['"' + ARA.data.user.username + '"', 'sarah', 'Sarah'].map(function (w, i) { return { label: w, value: i ? w : ARA.data.user.username, whole: true }; });
    var w = lastWord(), lw = w.toLowerCase();
    if (!w) return START.map(function (x) { return { label: x, value: x }; });
    var hits = WORDS.filter(function (x) { return x.toLowerCase().indexOf(lw) === 0 && x.toLowerCase() !== lw; }).slice(0, 2);
    return [{ label: '"' + w + '"', value: w }].concat(hits.map(function (x) { return { label: x, value: x }; }));
  }
  function barHtml() {
    return '<div class="kb-bar">' + predictions().map(function (p) {
      return '<div class="sugg" data-k="#s' + (p.whole ? '=' : ':') + ARA.esc(p.value) + '">' + ARA.esc(p.label) + '</div>';
    }).join('<i></i>') + '</div>';
  }
  function refreshBar() {
    if (!kb || !target || target.type === 'password') return;
    var b = kb.querySelector('.kb-bar'); if (b) b.outerHTML = barHtml();
  }
  // return key follows the field's enterkeyhint, as iOS does: go, search, done and send are blue, next and return grey
  function returnKey() {
    var h = (target && target.enterKeyHint) || 'return';
    return keyHtml('#go', h, (/^(go|search|done|send)$/.test(h) ? 'go' : 'fn wide') + ' small');
  }
  function renderKb() {
    var rows = LAYERS[layer], pw = target && target.type === 'password' || (target && target.dataset.secure);
    var bar = pw
      ? '<div class="kb-bar"><div class="sugg wide" data-k="#fill">' + ARA.icon('lock') + 'Passwords</div></div>'
      : barHtml();
    var up = function (c) { return shift && layer === 'abc' ? c.toUpperCase() : c; };
    var r1 = rows[0].split('').map(function (c) { return keyHtml(up(c), null, 'ch'); }).join('');
    var r2 = rows[1].split('').map(function (c) { return keyHtml(up(c), null, 'ch'); }).join('');
    var r3 = rows[2].split('').map(function (c) { return keyHtml(up(c), null, 'ch' + (layer === 'num' ? ' wide5' : '')); }).join('');
    var shiftKey = layer === 'abc'
      ? keyHtml('#shift', '<svg viewBox="0 0 24 24" class="glyph"><path d="M12 4 3.5 13H8v7h8v-7h4.5z" fill="' + (shift ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>', 'fn mod' + (shift ? ' on' : ''))
      : keyHtml('#sym', '#+=', 'fn mod small');
    var del = keyHtml('#del', '<svg viewBox="0 0 24 24" class="glyph"><path d="M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="m11.5 9.5 5 5m0-5-5 5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>', 'fn mod');
    kb.innerHTML = bar +
      '<div class="kb-rows"><div class="kr">' + r1 + '</div><div class="kr r2">' + r2 + '</div>' +
      '<div class="kr r3">' + shiftKey + '<div class="mid">' + r3 + '</div>' + del + '</div>' +
      '<div class="kr r4">' + keyHtml('#layer', layer === 'abc' ? '123' : 'ABC', 'fn wide small') + keyHtml(' ', 'space', 'space small') + returnKey() + '</div></div>' +
      '<div class="kb-foot"><svg viewBox="0 0 24 24" class="glyph"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>' + ARA.icon('microphone') + '</div>' +
      '<div class="key-pop" hidden></div>';
  }
  function input(text) {
    if (!target) return;
    var a = target.selectionStart, b = target.selectionEnd;
    if (a == null) { target.value += text; } else target.setRangeText(text, a, b, 'end');
    target.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function backspace() {
    if (!target) return;
    var a = target.selectionStart, b = target.selectionEnd;
    if (a == null) { target.value = target.value.slice(0, -1); }
    else if (a !== b) target.setRangeText('', a, b, 'end');
    else if (a > 0) target.setRangeText('', a - 1, a, 'end');
    target.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function press(k) {
    if (k === '#shift') { shift = !shift; renderKb(); return; }
    if (k === '#layer') { layer = layer === 'abc' ? 'num' : 'abc'; shift = false; renderKb(); return; }
    if (k === '#sym') return;
    if (k === '#del') { backspace(); return; }
    if (k === '#go') {
      var f = target && target.form;
      if (target && target.enterKeyHint === 'next' && f) {
        var fields = [].slice.call(f.querySelectorAll('input:not([type=hidden]):not([type=checkbox]), textarea')), nx = fields[fields.indexOf(target) + 1];
        if (nx) { nx.focus({ preventScroll: true }); return; }
      }
      IOS.hideKeyboard(true); if (f) f.requestSubmit(); return;
    }
    if (k === '#fill') { target.value = ARA.data.password; target.dispatchEvent(new Event('input', { bubbles: true })); ARA.toast('Password filled from Passwords', 'lock'); return; }
    if (k.indexOf('#s=') === 0) { target.value = k.slice(3); target.dispatchEvent(new Event('input', { bubbles: true })); refreshBar(); return; }
    // a prediction replaces the word being typed and adds a space, as QuickType does
    if (k.indexOf('#s:') === 0) { target.value = target.value.replace(/\S*$/, '') + k.slice(3) + ' '; target.dispatchEvent(new Event('input', { bubbles: true })); refreshBar(); return; }
    input(k);
    if (shift) { shift = false; renderKb(); }
  }
  function onKeyDown(e) {
    var key = e.target.closest('[data-k]');
    e.preventDefault(); // keep focus in the field
    if (!key) return;
    var k = key.dataset.k;
    key.classList.add('down');
    var pop = kb.querySelector('.key-pop');
    if (key.classList.contains('ch')) {
      var r = key.getBoundingClientRect(), base = kb.getBoundingClientRect(), s = base.width / kb.offsetWidth;
      pop.textContent = k;
      pop.style.left = px((r.left - base.left) / s + r.width / s / 2);
      pop.style.top = px((r.top - base.top) / s);
      pop.hidden = false;
    }
    if (k === '#del') { backspace(); repeat = setTimeout(function rep() { backspace(); repeat = setTimeout(rep, 70); }, 420); }
    function up() {
      document.removeEventListener('pointerup', up);
      clearTimeout(repeat);
      key.classList.remove('down');
      pop.hidden = true;
      if (k !== '#del') press(k);
    }
    document.addEventListener('pointerup', up);
  }
  IOS.showKeyboard = function (el) {
    if (!drawn()) return;
    clearTimeout(hideTimer);
    var changed = target !== el;
    target = el;
    if (!kb) {
      kb = document.createElement('div');
      kb.className = 'kb';
      kb.setAttribute('aria-hidden', 'true');
      kb.addEventListener('pointerdown', onKeyDown);
      dev().appendChild(kb);
    }
    if (changed) { layer = 'abc'; shift = false; renderKb(); }
    if (!kb.classList.contains('show')) {
      kb.classList.add('show');
      dev().classList.add('kb-open');
    }
    // keep the field and the button above the keyboard, like UIKit's keyboard avoidance
    // lift the form until its submit button clears the keyboard, but never past the focused field
    var view = el.closest('.view'), field = el.closest('.field') || el;
    var submit = view && view.querySelector('[type=submit]');
    if (view) setTimeout(function () {
      var kbH = kb.offsetHeight, want = field.offsetTop - 120;
      if (submit) want = Math.min(field.offsetTop - 24, Math.max(want, submit.offsetTop + submit.offsetHeight + 16 - (view.clientHeight - kbH)));
      view.scrollTo({ top: Math.max(0, want), behavior: ARA.reducedMotion ? 'auto' : 'smooth' });
    }, 60);
  };
  IOS.hideKeyboard = function (blur) {
    if (blur && document.activeElement && document.activeElement.blur) document.activeElement.blur();
    if (!kb) return;
    kb.classList.remove('show');
    dev().classList.remove('kb-open');
    target = null;
  };
  // wire every text field inside root; returns a detach function for the view's cleanup
  IOS.attachKeyboard = function (root) {
    function on(e) { if (e.target.matches('input[type=text], input[type=password], input:not([type])')) IOS.showKeyboard(e.target); }
    function off() { hideTimer = setTimeout(function () { if (!root.contains(document.activeElement) || !document.activeElement.matches('input')) IOS.hideKeyboard(); }, 80); }
    root.addEventListener('focusin', on);
    root.addEventListener('input', function (e) { if (e.target === target) refreshBar(); });
    root.addEventListener('focusout', off);
    return function () { clearTimeout(hideTimer); IOS.hideKeyboard(); };
  };

  // ---------------------------------------------------------------- modal (1016, review F02)
  // Every sheet, action sheet and alert: the rest of the screen goes inert, Tab and Shift+Tab stay inside, Escape
  // does what the modal's cancel does, and focus goes back to the control that opened it. Modals stack (an action
  // sheet over a sheet): only the top one handles keys, and each one restores only what it made inert.
  var FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  var SCRIMS = '.scrim, .ios-dim, .cp-dim, #toast, .statusbar, .home-indicator, script, style';
  var stack = [];
  IOS.modal = function (box, o) {
    o = o || {};
    var invoker = document.activeElement, root = document.getElementById('device') || document.body, inerted = [];
    for (var n = box; n && n !== root && n.parentElement; n = n.parentElement) {
      [].forEach.call(n.parentElement.children, function (sib) {
        if (sib === n || sib.inert || sib.matches(SCRIMS)) return;
        sib.inert = true; inerted.push(sib);
      });
    }
    if (!box.hasAttribute('tabindex')) box.setAttribute('tabindex', '-1');
    var me = { box: box };
    stack.push(me);
    function items() { return [].slice.call(box.querySelectorAll(FOCUSABLE)).filter(function (x) { return x.getClientRects().length && !x.closest('[inert], [hidden]'); }); }
    function key(e) {
      if (stack[stack.length - 1] !== me) return;
      if (e.key === 'Escape' && o.onEscape) { e.preventDefault(); e.stopPropagation(); o.onEscape(); return; }
      if (e.key !== 'Tab') return;
      var list = items(), a = document.activeElement, i = list.indexOf(a);
      if (!list.length) { e.preventDefault(); box.focus({ preventScroll: true }); return; }
      if (e.shiftKey && i <= 0) { e.preventDefault(); list[list.length - 1].focus({ preventScroll: true }); }
      else if (!e.shiftKey && (i === -1 || i === list.length - 1)) { e.preventDefault(); list[0].focus({ preventScroll: true }); }
    }
    document.addEventListener('keydown', key, true);
    var first = o.focus && box.querySelector(o.focus);
    if (!box.contains(document.activeElement)) (first && !ARA.flags.capture ? first : box).focus({ preventScroll: true });
    var released = false;
    return function release() {
      if (released) return;
      released = true;
      document.removeEventListener('keydown', key, true);
      stack.splice(stack.indexOf(me), 1);
      inerted.forEach(function (x) { x.inert = false; });
      var a = document.activeElement;
      if ((!a || a === document.body || box.contains(a) || !a.isConnected) && invoker && invoker.isConnected && !invoker.closest('[inert]')) invoker.focus({ preventScroll: true });
    };
  };

  // ---------------------------------------------------------------- sheet
  IOS.sheet = function (host, html, o) {
    o = o || {};
    host.innerHTML = '<div class="scrim"></div><div class="sheet" role="dialog" aria-modal="true"' + (o.label ? ' aria-labelledby="' + o.label + '"' : '') + '><div class="grab" aria-hidden="true"></div>' + html + '</div>';
    var scrim = host.querySelector('.scrim'), sheet = host.querySelector('.sheet'), closing = false;
    sheet.style.transform = 'translateY(100%)';
    fade(scrim, 0, 1, 320);
    to(sheet, 'translateY(0px)', { d: 520 });
    var release = IOS.modal(sheet, { onEscape: function () { close(); } });
    function close() {
      if (closing) return Promise.resolve();
      closing = true;
      release();
      fade(scrim, getComputedStyle(scrim).opacity, 0, 280);
      return to(sheet, 'translateY(100%)', { d: 360 }).then(function () { host.innerHTML = ''; o.onClose && o.onClose(); });
    }
    scrim.addEventListener('click', close);
    draggable(sheet, 'y', {
      move: function (d) {
        var y = d > 0 ? d : -Math.sqrt(-d) * 3; // rubber band upward
        sheet.getAnimations().forEach(function (a) { a.cancel(); });
        sheet.style.transform = 'translateY(' + px(y) + ')';
        scrim.style.opacity = Math.max(0, 1 - Math.max(0, y) / sheet.offsetHeight);
      },
      end: function (d, v) {
        if (d > sheet.offsetHeight * 0.3 || v > 0.55) close();
        else { fade(scrim, scrim.style.opacity, 1, 250); to(sheet, 'translateY(0px)', { d: 560, e: ARA.SPRING }); }
      },
    });
    return { el: sheet, close: close };
  };

  // ---------------------------------------------------------------- action sheet
  IOS.actionSheet = function (o) {
    var host = document.createElement('div');
    host.className = 'as-host';
    var main = o.actions.filter(function (a) { return a.style !== 'cancel'; });
    var cancel = o.actions.find(function (a) { return a.style === 'cancel'; });
    host.innerHTML = '<div class="scrim"></div><div class="as" role="alertdialog" aria-modal="true" aria-labelledby="as-t" aria-describedby="as-m">' +
      '<div class="as-group"><div class="as-head"><b id="as-t">' + ARA.esc(o.title) + '</b>' + (o.message ? '<p id="as-m">' + ARA.esc(o.message) + '</p>' : '') + '</div>' +
      main.map(function (a, i) { return '<button type="button" class="as-btn ' + (a.style || '') + '" data-i="' + i + '">' + ARA.esc(a.label) + '</button>'; }).join('') + '</div>' +
      (cancel ? '<div class="as-group"><button type="button" class="as-btn cancel" data-cancel>' + ARA.esc(cancel.label) + '</button></div>' : '') + '</div>';
    dev().appendChild(host);
    var scrim = host.querySelector('.scrim'), as = host.querySelector('.as');
    as.style.transform = 'translateY(110%)';
    fade(scrim, 0, 1, 260);
    to(as, 'translateY(0px)', { d: 480 });
    var release = IOS.modal(as, { focus: '[data-cancel]', onEscape: function () { close(cancel && cancel.handler); } });
    var closing = false;
    function close(then) {
      if (closing) return;
      closing = true;
      release();
      fade(scrim, 1, 0, 240);
      to(as, 'translateY(110%)', { d: 320 }).then(function () { host.remove(); then && then(); });
    }
    host.addEventListener('click', function (e) {
      var b = e.target.closest('.as-btn');
      if (e.target === scrim) return close(cancel && cancel.handler);
      if (!b) return;
      if (b.hasAttribute('data-cancel')) return close(cancel.handler);
      close(main[+b.dataset.i].handler);
    });
  };

  // ---------------------------------------------------------------- pull to refresh
  IOS.pullToRefresh = function (scroll, indicator, onRefresh) {
    var T = 64, start = null, startX = 0, pull = 0, busy = false;
    var spokes = function () { return indicator.querySelectorAll('rect'); };
    function show(p) {
      indicator.style.opacity = p > 8 ? 1 : 0;
      indicator.style.transform = 'translateY(' + px(Math.min(p, T) / 2 - 18) + ')';
      var n = Math.min(8, Math.floor(p / T * 8));
      spokes().forEach(function (r, i) { r.style.opacity = i < n ? '' : 0; });
    }
    function setPull(p) { pull = p; scroll.style.transform = p ? 'translateY(' + px(p) + ')' : ''; show(p); }
    function release() {
      if (start == null) return;
      start = null;
      if (pull >= T && !busy) {
        busy = true;
        indicator.classList.add('spin');
        to(scroll, 'translateY(56px)', { d: 260 });
        Promise.resolve(onRefresh()).then(function () {
          indicator.classList.remove('spin');
          indicator.style.opacity = 0;
          to(scroll, 'translateY(0px)', { d: 420 }).then(function () { scroll.style.transform = ''; busy = false; pull = 0; });
        });
      } else {
        to(scroll, 'translateY(0px)', { d: 420 }).then(function () { scroll.style.transform = ''; });
        pull = 0; show(0);
      }
    }
    // a swipe that starts on a sideways chip row (filters) scrolls the row, never pulls the page
    function begin(y, x, t) { if (!busy && scroll.scrollTop <= 0 && !(t && t.closest && t.closest('.pills, .fbar'))) { start = y; startX = x; } }
    function move(y, e, x) {
      if (start == null) return;
      var d = y - start;
      if (x != null && pull === 0 && Math.abs(x - startX) > Math.abs(d)) { start = null; return; } // sideways: not a pull
      if (d <= 0) { setPull(0); return; }
      if (e && e.cancelable) e.preventDefault();
      scroll.getAnimations().forEach(function (a) { a.cancel(); });
      setPull(Math.pow(d, 0.82)); // resistance
    }
    var k = function () { return scroll.getBoundingClientRect().height / scroll.offsetHeight || 1; };
    scroll.addEventListener('touchstart', function (e) { begin(e.touches[0].clientY / k(), e.touches[0].clientX / k(), e.target); }, { passive: true });
    scroll.addEventListener('touchmove', function (e) { move(e.touches[0].clientY / k(), e, e.touches[0].clientX / k()); }, { passive: false });
    scroll.addEventListener('touchend', release);
    var swallow = false;
    var pm = function (e) { if (e.pointerType === 'mouse') move(e.clientY / k(), null, e.clientX / k()); };
    var pu = function (e) { if (e.pointerType === 'mouse') { swallow = pull > 6; release(); } };
    scroll.addEventListener('pointerdown', function (e) { if (e.pointerType === 'mouse' && !e.button) begin(e.clientY / k(), e.clientX / k(), e.target); });
    scroll.addEventListener('click', function (e) { if (swallow) { swallow = false; e.stopPropagation(); e.preventDefault(); } }, true);
    window.addEventListener('pointermove', pm);
    window.addEventListener('pointerup', pu);
    return function () { window.removeEventListener('pointermove', pm); window.removeEventListener('pointerup', pu); };
  };
})();
