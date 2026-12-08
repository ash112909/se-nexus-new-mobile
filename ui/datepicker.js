/* iOS date picker (1017, owner change request): the inline calendar of UIDatePicker, in a sheet, instead of the
   browser's own date popup, which on a computer draws a desktop calendar over the phone.
     ARA.ui.datePicker(host, { value: 'YYYY-MM-DD' | '', min: 'YYYY-MM-DD', title, onPick(iso) })
   Month and year at the top left with the previous/next month chevrons on the right, weekday initials, a 7-column
   day grid; days before `min` are unavailable; today (the scenario clock) is drawn in the tint; the chosen day is a
   filled tint circle. Arrow keys move by day and week, Page Up/Down by month, Enter or Space chooses. Done applies,
   the close button or Escape keeps the previous value. The sheet is an IOS.sheet, so it is modal (focus contained). */
(function () {
  'use strict';
  var UI = ARA.ui, esc = ARA.esc, icon = ARA.icon;
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'], DOW_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function parse(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
  function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function same(a, b) { return !!a && !!b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
  // the label people read: "Thu, Oct 22"
  UI.dateLabel = function (v) { var d = parse(v); return d ? d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : ''; };

  UI.datePicker = function (host, o) {
    var min = parse(o.min), today = ARA.tx && ARA.tx.today ? ARA.tx.today() : new Date();
    var chosen = parse(o.value), focus = chosen || (min && min > today ? min : today);
    var month = new Date(focus.getFullYear(), focus.getMonth(), 1);
    var sheet = IOS.sheet(host,
      '<div class="dp">' +
        '<div class="sheet-hd util"><h2 id="dp-t">' + esc(o.title || 'Needed by') + '</h2><button class="close" type="button" aria-label="Close" data-dp-x>' + icon('cross-small') + '</button></div>' +
        '<div class="dp-head"><b class="dp-month" id="dp-month" aria-live="polite"></b>' +
          '<span class="dp-nav"><button type="button" class="dp-step" data-dp-step="-1" aria-label="Previous month">' + icon('angle-small-left') + '</button>' +
          '<button type="button" class="dp-step" data-dp-step="1" aria-label="Next month">' + icon('angle-small-right') + '</button></span></div>' +
        '<div class="dp-dow" aria-hidden="true">' + DOW.map(function (d) { return '<span>' + d + '</span>'; }).join('') + '</div>' +
        '<div class="dp-grid" role="grid" aria-labelledby="dp-month"></div>' +
        '<div class="dp-foot"><span class="dp-val" id="dp-val"></span><button type="button" class="btn primary slim dp-done" data-dp-done disabled>Done</button></div>' +
      '</div>', { label: 'dp-t' });
    var el = sheet.el, grid = el.querySelector('.dp-grid'), done = el.querySelector('[data-dp-done]');
    function off(d) { return !!min && d < min; }
    function render(keepFocus) {
      el.querySelector('#dp-month').textContent = MONTHS[month.getMonth()] + ' ' + month.getFullYear();
      el.querySelector('[data-dp-step="-1"]').disabled = !!min && new Date(month.getFullYear(), month.getMonth(), 0) < min;
      var first = month.getDay(), days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate(), cells = [];
      for (var i = 0; i < first; i++) cells.push('<span class="dp-pad" role="gridcell"></span>');
      for (var n = 1; n <= days; n++) {
        var d = new Date(month.getFullYear(), month.getMonth(), n), sel = same(d, chosen), t = same(d, today), x = off(d);
        cells.push('<button type="button" role="gridcell" class="dp-day' + (sel ? ' on' : '') + (t ? ' today' : '') + '" data-dp="' + iso(d) + '" tabindex="' + (same(d, focus) ? 0 : -1) + '"' +
          (x ? ' disabled aria-disabled="true"' : '') + ' aria-selected="' + sel + '" aria-label="' + DOW_FULL[d.getDay()] + ', ' + MONTHS[d.getMonth()] + ' ' + n + (t ? ', today' : '') + (x ? ', unavailable' : '') + '">' + n + '</button>');
      }
      var rows = [];
      for (var r = 0; r < cells.length; r += 7) rows.push('<div class="dp-row" role="row">' + cells.slice(r, r + 7).join('') + '</div>');
      grid.innerHTML = rows.join('');
      // 1 reachable day: the focused one, else the first available one this month
      if (!grid.querySelector('.dp-day[tabindex="0"]:not([disabled])')) { grid.querySelectorAll('.dp-day').forEach(function (b) { b.tabIndex = -1; }); var fe = grid.querySelector('.dp-day:not([disabled])'); if (fe) fe.tabIndex = 0; }
      el.querySelector('#dp-val').textContent = chosen ? UI.dateLabel(iso(chosen)) : 'Choose a day';
      done.disabled = !chosen;
      if (keepFocus) { var f = grid.querySelector('[tabindex="0"]'); if (f) f.focus({ preventScroll: true }); }
    }
    function moveTo(d, keepFocus) { focus = d; if (d.getMonth() !== month.getMonth() || d.getFullYear() !== month.getFullYear()) month = new Date(d.getFullYear(), d.getMonth(), 1); render(keepFocus); }
    el.addEventListener('click', function (e) {
      var t = e.target.closest('button');
      if (!t) return;
      if (t.hasAttribute('data-dp-x')) { sheet.close(); return; }
      if (t.dataset.dpStep) { month = new Date(month.getFullYear(), month.getMonth() + +t.dataset.dpStep, 1); focus = new Date(month); render(); return; }
      if (t.dataset.dp && !t.disabled) { chosen = parse(t.dataset.dp); focus = chosen; render(true); return; }
      if (t.hasAttribute('data-dp-done') && chosen) { var v = iso(chosen); sheet.close(); o.onPick && o.onPick(v); }
    });
    grid.addEventListener('keydown', function (e) {
      var step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
      if (step) { e.preventDefault(); moveTo(new Date(focus.getFullYear(), focus.getMonth(), focus.getDate() + step), true); return; }
      if (e.key === 'PageUp' || e.key === 'PageDown') { e.preventDefault(); moveTo(new Date(focus.getFullYear(), focus.getMonth() + (e.key === 'PageUp' ? -1 : 1), Math.min(focus.getDate(), 28)), true); }
    });
    render();
    if (!ARA.flags.capture) { var f = grid.querySelector('[tabindex="0"]:not([disabled])'); if (f) f.focus({ preventScroll: true }); }
    return sheet;
  };

  // 1208 (owner): a date range in the same calendar sheet, for the Orders date filter's Custom range.
  //   ARA.ui.rangePicker(host, { from: 'YYYY-MM-DD' | '', to: 'YYYY-MM-DD' | '', title, onPick(from, to) })
  // The first tap is the start, the next tap on or after it the end (an earlier tap starts again); the days between
  // sit on a tint band. Apply takes 1 day or a range; Clear starts over; the close button keeps the previous range.
  UI.dateRangeLabel = function (a, b) {
    var f = function (v) { var d = parse(v); return d ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''; };
    return a && b && a !== b ? f(a) + ' – ' + f(b) : f(a || b);
  };
  UI.rangePicker = function (host, o) {
    var today = ARA.tx && ARA.tx.today ? ARA.tx.today() : new Date();
    var from = parse(o.from), to = parse(o.to), focus = from || today;
    var month = new Date(focus.getFullYear(), focus.getMonth(), 1);
    var sheet = IOS.sheet(host,
      '<div class="dp dp-range">' +
        '<div class="sheet-hd util"><h2 id="dpr-t">' + esc(o.title || 'Date range') + '</h2><button class="close" type="button" aria-label="Close" data-dp-x>' + icon('cross-small') + '</button></div>' +
        '<div class="dp-pick"><span class="dp-end" data-end="from"><small>From</small><b></b></span><span class="dp-end" data-end="to"><small>To</small><b></b></span></div>' +
        '<div class="dp-head"><b class="dp-month" id="dpr-month" aria-live="polite"></b>' +
          '<span class="dp-nav"><button type="button" class="dp-step" data-dp-step="-1" aria-label="Previous month">' + icon('angle-small-left') + '</button>' +
          '<button type="button" class="dp-step" data-dp-step="1" aria-label="Next month">' + icon('angle-small-right') + '</button></span></div>' +
        '<div class="dp-dow" aria-hidden="true">' + DOW.map(function (d) { return '<span>' + d + '</span>'; }).join('') + '</div>' +
        '<div class="dp-grid" role="grid" aria-labelledby="dpr-month"></div>' +
        '<div class="dp-foot"><button type="button" class="btn-o slim dp-clear" data-dp-clear>Clear</button><button type="button" class="btn-y dp-apply" data-dp-done disabled>Apply</button></div>' +
      '</div>', { label: 'dpr-t' });
    sheet.el.classList.add('dp-sheet');
    var el = sheet.el, grid = el.querySelector('.dp-grid'), done = el.querySelector('[data-dp-done]');
    function render(keepFocus) {
      el.querySelector('#dpr-month').textContent = MONTHS[month.getMonth()] + ' ' + month.getFullYear();
      var first = month.getDay(), days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate(), cells = [];
      for (var i = 0; i < first; i++) cells.push('<span class="dp-pad" role="gridcell"></span>');
      for (var n = 1; n <= days; n++) {
        var d = new Date(month.getFullYear(), month.getMonth(), n), a = same(d, from), b = same(d, to), t = same(d, today);
        var mid = from && to && d > from && d < to, cls = (a ? ' on start' : '') + (b ? ' on end' : '') + (mid ? ' mid' : '') + (from && to && !same(from, to) && (a || b) ? ' band' : '') + (t ? ' today' : '');
        cells.push('<button type="button" role="gridcell" class="dp-day' + cls + '" data-dp="' + iso(d) + '" tabindex="' + (same(d, focus) ? 0 : -1) + '" aria-selected="' + (a || b || !!mid) + '" aria-label="' + DOW_FULL[d.getDay()] + ', ' + MONTHS[d.getMonth()] + ' ' + n + (a ? ', start' : '') + (b ? ', end' : '') + (t ? ', today' : '') + '">' + n + '</button>');
      }
      var rows = [];
      for (var r = 0; r < cells.length; r += 7) rows.push('<div class="dp-row" role="row">' + cells.slice(r, r + 7).join('') + '</div>');
      grid.innerHTML = rows.join('');
      if (!grid.querySelector('.dp-day[tabindex="0"]')) { var fe = grid.querySelector('.dp-day'); if (fe) fe.tabIndex = 0; }
      var lab = function (d) { return d ? d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : 'Choose a day'; };
      el.querySelector('[data-end="from"] b').textContent = lab(from);
      el.querySelector('[data-end="to"] b').textContent = to ? lab(to) : from ? 'Choose an end day' : '—';
      el.querySelector('[data-end="from"]').classList.toggle('next', !from || !!to);
      el.querySelector('[data-end="to"]').classList.toggle('next', !!from && !to);
      done.disabled = !from;
      if (keepFocus) { var f = grid.querySelector('[tabindex="0"]'); if (f) f.focus({ preventScroll: true }); }
    }
    function choose(d) {
      if (!from || to || d < from) { from = d; to = null; } else to = d;
      focus = d; render(true);
    }
    function moveTo(d, keepFocus) { focus = d; if (d.getMonth() !== month.getMonth() || d.getFullYear() !== month.getFullYear()) month = new Date(d.getFullYear(), d.getMonth(), 1); render(keepFocus); }
    el.addEventListener('click', function (e) {
      var t = e.target.closest('button');
      if (!t) return;
      if (t.hasAttribute('data-dp-x')) { sheet.close(); return; }
      if (t.dataset.dpStep) { month = new Date(month.getFullYear(), month.getMonth() + +t.dataset.dpStep, 1); focus = new Date(month); render(); return; }
      if (t.dataset.dp) { choose(parse(t.dataset.dp)); return; }
      if (t.hasAttribute('data-dp-clear')) { from = to = null; render(); return; }
      if (t.hasAttribute('data-dp-done') && from) { var a = iso(from), b = iso(to || from); sheet.close(); o.onPick && o.onPick(a, b); }
    });
    grid.addEventListener('keydown', function (e) {
      var step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
      if (step) { e.preventDefault(); moveTo(new Date(focus.getFullYear(), focus.getMonth(), focus.getDate() + step), true); return; }
      if (e.key === 'PageUp' || e.key === 'PageDown') { e.preventDefault(); moveTo(new Date(focus.getFullYear(), focus.getMonth() + (e.key === 'PageUp' ? -1 : 1), Math.min(focus.getDate(), 28)), true); }
    });
    render();
    return sheet;
  };
})();
