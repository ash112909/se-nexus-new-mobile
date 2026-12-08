/* Recall impact (1017, V3 emergency recall response): from 1 asset to the fleet segment.
   The recall's lot is queried across every unit of the recalled model (ARA.ops.impact): lot fitted (replace),
   no lot recorded (check the valve), another lot (clear). A unit whose open work order already carries the part
   is covered. The remediation list selects every unit that needs action; Create work orders makes 1 per unit
   in 1 action (ARA.ops.remediate): replacements due in 2 business days, lot checks in 5, assigned per branch.
   Afterwards the screen lists what was scheduled; the article shows it too.
   State: #/recall?id=nb-recall-103322   #/recall?id=nb-recall-103322&done=1 (remediation already created) */
ARA.views.recall = function (el, p) {
  var UI = ARA.ui, esc = ARA.esc, icon = ARA.icon, O = ARA.ops;
  if (p.done && !O.done(p.id)) O.remediate(p.id);
  var im = O.impact(p.id);
  if (!im) {
    el.innerHTML = '<section class="view screen">' + UI.nav({ back: 'Knowledge Base', title: 'Recall' }) + '<div class="pane">' +
      UI.empty({ icon: 'document', tone: 'neutral', title: 'Recall not found', text: 'It may have been withdrawn, or the link is out of date.', action: { label: 'Knowledge Base', attrs: ' data-go="kb"' } }) + '</div></section>';
    ARA.chrome({ status: 'dark', indicator: 'dark' });
    el.addEventListener('click', ARA.kitClick);
    return;
  }
  var n = im.item, m = ARA.machine(n.machine), sel = {}, busy = false;
  im.todo.forEach(function (r) { sel[r.equip] = true; });

  function what(r) {
    return r.status === 'affected' ? 'Lot ' + r.lot + ' fitted · replace the valve' : r.status === 'unknown' ? 'No lot recorded · check the valve' : 'Lot ' + r.lot + ' fitted · not affected';
  }
  function unitRow(r) {
    var a = r.asset, on = !!sel[r.equip];
    var lead = r.todo ? '<button class="lr-check" type="button" role="checkbox" aria-checked="' + on + '" data-pick="' + esc(r.equip) + '" aria-label="Include ' + esc(r.equip) + '"><span class="ck">' + icon('check') + '</span></button>'
      : '<span class="ri-lead" aria-hidden="true">' + icon(r.wo ? 'check' : 'shield-check') + '</span>';
    var end = r.wo ? '<button class="btn-o slim ri-wo" type="button" data-go="work-order" data-id="' + esc(r.wo.id) + '">#' + esc(r.wo.id) + '</button>' : UI.chip(r.status === 'affected' ? 'Lot ' + r.lot : r.status === 'unknown' ? 'Not recorded' : 'Clear', r.status === 'affected' ? 'danger' : r.status === 'unknown' ? 'warning' : 'neutral');
    return '<div class="ri-row' + (r.todo && !on ? ' off' : '') + '">' + lead + '<span class="main"><b>' + esc(a.equip) + ' · ' + esc(a.location.replace(' Branch', '')) + '</b><small>' + esc(what(r)) + (r.wo ? ' · covered by #' + esc(r.wo.id) : '') + '</small></span>' + end + '</div>';
  }
  function stats() {
    return '<div class="ri-query">' + icon('search') + '<p>Searched <b>' + im.rows.length + ' ' + esc(m.name) + '</b> units for the lot of the fitted ' + esc(im.part.name.toLowerCase()) + ' <span class="nw">' + esc(im.part.pn) + '</span>.</p></div>' +
      '<div class="ri-stats" role="list">' +
        '<div class="ri-stat danger" role="listitem"><b>' + im.affected + '</b><small>Lot ' + esc(n.lot) + '</small></div>' +
        '<div class="ri-stat warning" role="listitem"><b>' + im.unknown + '</b><small>Not recorded</small></div>' +
        '<div class="ri-stat neutral" role="listitem"><b>' + im.clear + '</b><small>Other lots</small></div></div>';
  }
  function body() {
    var done = O.done(n.id), act = im.rows.filter(function (r) { return r.status !== 'clear'; }), clear = im.rows.filter(function (r) { return r.status === 'clear'; });
    var h = '<div class="ri-head"><div class="ar-top">' + UI.chip('Recall', 'danger') + '<span>' + esc(m.name + ' · notice ' + n.date.replace(/, \d{4}$/, '')) + '</span></div>' +
      '<h2 class="h-title">' + esc(im.part.name) + ', lot ' + esc(n.lot) + '</h2></div>' + stats();
    if (done) {
      var made = done.wos.map(ARA.wo).filter(Boolean), rep = made.filter(function (w) { return w.parts && w.parts.length; });
      h += UI.banner('<b>' + made.length + ' work order' + (made.length === 1 ? '' : 's') + ' scheduled ' + (done.on === ARA.tx.iso(ARA.tx.today()) ? 'today' : ARA.tx.short(done.on)) + ', ' + O.lagText(n.id) + '.</b> ' +
        (rep.length ? rep.length + ' replacement' + (rep.length === 1 ? '' : 's') + ' due ' + esc(rep[0].due) : '') + (made.length > rep.length ? (rep.length ? ', ' : '') + (made.length - rep.length) + ' lot check' + (made.length - rep.length === 1 ? '' : 's') + ' due ' + esc(made.filter(function (w) { return !(w.parts && w.parts.length); })[0].due) : '') + '.', 'success', 'check') +
        UI.overline('Scheduled') + '<div class="list">' + made.map(function (w) {
          return UI.row({ title: '#' + w.id + ' · ' + w.equip, sub: w.issue.replace(/^Recall: /, '') + ' · ' + w.assignee + ' · due ' + w.due, data: { go: 'work-order', id: w.id } });
        }).join('') + '</div>';
      var cov = act.filter(function (r) { return r.wo && r.wo.recall !== n.id; });
      if (cov.length) h += UI.overline('Already covered') + '<div class="list ri-list">' + cov.map(unitRow).join('') + '</div>';
    } else {
      var k = Object.keys(sel).filter(function (e) { return sel[e]; }).length;
      h += UI.overline('Remediation list', '<span class="lr-count">' + k + ' of ' + im.todo.length + ' selected</span>') +
        '<div class="list ri-list">' + act.map(unitRow).join('') + '</div>' +
        '<p class="lr-note">Each unit gets its own work order at its branch: a replacement where lot ' + esc(n.lot) + ' is fitted, a lot check where none is recorded. A unit with an open work order for this part is left as it is.</p>';
    }
    h += UI.overline('Not affected') + '<div class="list ri-list">' + clear.map(unitRow).join('') + '</div>';
    return h;
  }
  function bar() {
    if (O.done(n.id)) return '<button class="btn primary" type="button" data-go="work-orders">View Work Orders</button>';
    var pick = im.todo.filter(function (r) { return sel[r.equip]; }), rep = pick.filter(function (r) { return r.status === 'affected'; }).length;
    return '<div class="or-bar-sum"><small>Replace ' + rep + ' · Check ' + (pick.length - rep) + '</small><b>' + pick.length + ' unit' + (pick.length === 1 ? '' : 's') + '</b></div>' +
      '<button class="btn primary" type="button" data-remediate' + (pick.length ? '' : ' disabled') + '>Create ' + pick.length + ' work order' + (pick.length === 1 ? '' : 's') + '</button>';
  }
  el.innerHTML = '<section class="view screen ri">' + UI.nav({ back: 'Knowledge Base', title: 'Recall' }) +
    '<div class="pane with-bar" id="ri-pane"></div>' + UI.bottomBar('<span id="ri-bar" class="lr-bar"></span>') + '</section>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });
  var pane = el.querySelector('#ri-pane'), barEl = el.querySelector('#ri-bar');
  function render() { var top = pane.scrollTop; im = O.impact(n.id); pane.innerHTML = body(); barEl.innerHTML = bar(); pane.scrollTop = top; }
  el.addEventListener('click', function (e) {
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('button');
    if (!t || t.disabled || t.closest('[inert]')) return;
    if (t.dataset.pick) { sel[t.dataset.pick] = !sel[t.dataset.pick]; render(); return; }
    if (t.hasAttribute('data-remediate') && !busy) {
      busy = true;
      var made = O.remediate(n.id, Object.keys(sel).filter(function (k) { return sel[k]; }));
      ARA.toast(made.length + ' work order' + (made.length === 1 ? '' : 's') + ' created', 'check');
      pane.scrollTop = 0; render(); busy = false;
    }
  });
  render();
};
