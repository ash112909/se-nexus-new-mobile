/* Knowledge Base item (B7; legacy mobile 58, DES-26): a recall, a service bulletin, a supplier notice or a
   how-to article. Kind and machine on top, title, summary, then:
     recall      the affected units of your fleet (each opens the asset) and the part to replace
     bulletin    the units to inspect, the part, and the bulletin PDF (manual viewer)
     notice      text only
     article     numbered steps, the parts it uses (each opens the part card), the manual page
   1017 value walkthroughs:
     V1  opened for a work order (&wo=), a "For work order" strip, and each step that uses a part deep-links to the
         catalog search filtered to that unit (ARA.ops.findFor): nothing is copied or typed
     V3  a recall shows what the fleet query found and opens the impact screen (#/recall), or what was done
   State: #/article?id=kb-cylinder-drift   #/article?id=nb-recall-103322   #/article?id=kb-fault-42&wo=100118 */
ARA.views.article = function (el, p) {
  var D = ARA.data, UI = ARA.ui, esc = ARA.esc, icon = ARA.icon;
  var news = D.news.find(function (n) { return n.id === p.id; });
  var art = D.kb.find(function (a) { return a.id === p.id; });
  var x = news || art;
  if (!x) {
    el.innerHTML = '<section class="view screen">' + UI.nav({ back: 'Knowledge Base', title: 'Article' }) + '<div class="pane">' +
      UI.empty({ icon: 'document', tone: 'neutral', title: 'Item not found', text: 'It may have been withdrawn, or the link is out of date.', action: { label: 'Knowledge Base', attrs: ' data-go="kb"' } }) + '</div></section>';
    ARA.chrome({ status: 'dark', indicator: 'dark' });
    el.addEventListener('click', ARA.kitClick);
    return;
  }
  var kind = news ? news.kind : 'Article';
  var TONE = { Recall: 'danger', Bulletin: 'warning', Notice: 'neutral', Article: 'info' };
  var m = x.machine ? ARA.machine(x.machine) : null;
  var units = (x.units || []).map(ARA.asset).filter(Boolean);
  var parts = (x.parts || []).map(ARA.part).filter(Boolean);
  var O = ARA.ops, wo = p.wo ? ARA.wo(p.wo) : null, im = kind === 'Recall' ? O.impact(x.id) : null, done = im && O.done(x.id);

  var top = '<div class="ar-top">' + UI.chip(kind, TONE[kind]) + '<span>' + esc([m ? m.name : '', news ? news.date : art.topic + ' · ' + art.minutes + ' min read'].filter(Boolean).join(' · ')) + '</span></div>' +
    '<h2 class="h-title ar-title">' + esc(x.title) + '</h2><p class="ar-lede">' + esc(x.summary) + '</p>';
  var body = '';
  if (wo) top += '<p class="ar-for">' + icon('marker') + '<span>For work order <b>#' + esc(wo.id) + '</b> · ' + esc(wo.equip) + ' · ' + esc(wo.issue) + '</span></p>';
  if (news) body += (kind === 'Recall' ? recallBox() : '') +
    '<div class="ar-body">' + news.body.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</div>';
  if (art) body += UI.overline('Steps') + '<ol class="ar-steps">' + art.steps.map(function (s, i) {
    var sp = O.stepPart(art, i);
    return '<li><span class="ar-n">' + (i + 1) + '</span><div class="ar-st"><p>' + esc(s) + '</p>' + (sp ? '<div class="ar-uses"><small>Uses ' + esc(sp.name) + ' · <span class="nw">' + esc(sp.pn) + '</span></small>' +
      '<button class="btn-o slim ar-find" type="button" data-find="' + esc(sp.pn) + '">' + icon('search') + (wo ? 'Find for ' + esc(wo.equip) : 'Find this part') + '</button></div>' : '') + '</div></li>';
  }).join('') + '</ol>';
  if (units.length) body += UI.overline(kind === 'Recall' ? 'Units to act on' : 'Units to inspect') + '<div class="list">' + units.map(function (a) {
    return '<button class="row" type="button" data-go="asset" data-id="' + a.equip + '">' + UI.thumb() + '<span class="main"><b>' + esc(a.equip) + ' · ' + esc(a.machine) + '</b><small>' + esc(a.serial) + ' · ' + esc(a.location) + '</small></span>' + UI.chip(a.status) + icon('angle-small-right', 'chev') + '</button>';
  }).join('') + '</div>';
  if (parts.length) body += UI.overline(art ? 'Parts this uses' : 'Part') + '<div class="list">' + parts.map(function (pt) { return UI.partRow(pt); }).join('') + '</div>';
  var man = news && news.manual ? [news.manual, 1] : art && art.manual;
  if (man) {
    var doc = D.manuals.find(function (d) { return d.id === man[0]; });
    body += UI.overline(news ? 'Bulletin' : 'Manual') + '<div class="list">' + UI.row({ title: doc.title, sub: 'Opens at page ' + man[1], lead: '<span class="lead-ico">' + icon('book-alt') + '</span>', data: { go: 'manual', id: doc.id, page: man[1] } }) + '</div>';
  }
  function recallBox() {
    if (done) return UI.banner('<b>' + done.wos.length + ' work order' + (done.wos.length === 1 ? '' : 's') + ' created ' + (done.on === ARA.tx.iso(ARA.tx.today()) ? 'today' : ARA.tx.short(done.on)) + '.</b> Every unit with lot ' + esc(x.lot) + ' or an unrecorded lot is scheduled.', 'success', 'check') +
      '<div class="list ar-impact">' + UI.row({ title: 'View the remediation', sub: done.wos.map(function (id) { return '#' + id; }).join(', '), data: { go: 'recall', id: x.id } }) + '</div>';
    return UI.banner('<b>' + im.affected + ' of your units ' + (im.affected === 1 ? 'has' : 'have') + ' lot ' + esc(x.lot) + ' fitted' + (im.unknown ? '; ' + im.unknown + ' ' + (im.unknown === 1 ? 'has' : 'have') + ' no lot recorded' : '') + '.</b> Replace lot ' + esc(x.lot) + ' valves at no charge.', 'danger', 'exclamation') +
      '<button class="btn primary ar-check" type="button" data-go="recall" data-id="' + esc(x.id) + '">' + icon('search') + 'Check the fleet for lot ' + esc(x.lot) + '</button>';
  }
  el.innerHTML = '<section class="view screen ar">' + UI.nav({ back: 'Knowledge Base', title: '' }) +
    '<div class="pane">' + top + body + '</div></section>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });
  el.addEventListener('click', function (e) {
    var f = e.target.closest('[data-find]');
    if (f && !f.closest('[inert]')) { O.findFor(wo && wo.id); ARA.go('search', { q: f.dataset.find }); return; }
    ARA.kitClick(e);
  });
};
