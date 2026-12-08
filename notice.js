/* Notice (B6; legacy mobile 65 milestone and 66 visit). A notification that is about no record of its own
   opens this detail page: kicker, image slot (hatched placeholder, no invented photo), title, lede, body
   and a few facts. A visit adds "Add to Calendar", which confirms with a toast and turns into "Added".
   Notifications about a record (order, approval, bulletin) keep opening that record.
   State: #/notice?id=n7 (milestone)   #/notice?id=n8 (visit) */
ARA.views.notice = function (el, p) {
  var D = ARA.data, UI = ARA.ui, esc = ARA.esc, icon = ARA.icon;
  var n = D.notifications.find(function (x) { return x.id === p.id && x.detail; });
  if (!n) {
    el.innerHTML = '<section class="view screen">' + UI.nav({ back: 'Notifications', title: '' }) + '<div class="pane">' +
      UI.empty({ icon: 'bell', tone: 'neutral', title: 'Notice not found', text: 'It may have expired.', action: { label: 'Notifications', attrs: ' data-go="notifications"' } }) + '</div></section>';
    ARA.chrome({ status: 'dark', indicator: 'dark' });
    el.addEventListener('click', ARA.kitClick);
    return;
  }
  var d = n.detail, added = !!(ARA.state.calendar || {})[n.id];
  ARA.state.read[n.id] = true; ARA.save();
  function bar() {
    if (!d.calendar) return '';
    return UI.bottomBar('<button class="btn ' + (added ? 'secondary' : 'primary') + '" type="button" data-cal' + '' + '>' + icon(added ? 'check' : 'calendar') + (added ? 'Download calendar file again' : 'Download calendar file') + '</button>');
  }
  function render() {
    el.innerHTML = '<section class="view screen nc">' + UI.nav({ back: 'Notifications', title: '' }) +
      '<div class="pane' + (d.calendar ? ' with-bar' : '') + '">' +
        '<p class="nc-kicker"><span class="nt-ico ' + n.tone + '">' + icon(n.icon) + '</span>' + esc(d.kicker) + '</p>' +
        '<h2 class="h-title nc-title">' + esc(d.title) + '</h2><p class="ar-lede">' + esc(d.lede) + '</p>' +
        '<div class="ar-body">' + d.body.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</div>' +
        UI.kv(d.facts.map(function (f) { return [f[0], esc(f[1])]; })) +
      '</div>' + bar() + '</section>';
    ARA.chrome({ status: 'dark', indicator: 'dark' });
  }
  render();
  el.addEventListener('click', function (e) {
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('[data-cal]');
    if (!t || t.disabled) return;
    try { ARA.tx.calendar(n); } catch (err) { ARA.toast(err.message, 'exclamation'); return; }
    (ARA.state.calendar || (ARA.state.calendar = {}))[n.id] = true; ARA.save();
    added = true; render();
    ARA.toast('Calendar file downloaded. Open it to add this event.', 'calendar');
  });
};
