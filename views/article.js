/* Knowledge Base item (B7; DES-26), mobile. 1208 (owner): the same as web's #/article (views/article.js there): a
   recall, a service bulletin, a supplier notice or a how-to article. Kind chip with the machine and the date (or the
   topic and reading time), title, summary, a "For work order" strip when opened for one (&wo=, opens the work
   order), then the body (news) or the numbered steps (article). Viewing only.
   State: #/article?id=kb-cylinder-drift   #/article?id=nb-recall-103322   #/article?id=kb-fault-42&wo=100118 */
ARA.views.article = function (el, p) {
  var D = ARA.data, UI = ARA.ui, esc = ARA.esc, icon = ARA.icon;
  var news = D.news.find(function (n) { return n.id === p.id; });
  var art = D.kb.find(function (a) { return a.id === p.id; });
  var x = news || art;
  if (!x) {
    el.innerHTML = '<section class="view screen">' + UI.nav({ back: 'Knowledge Base', title: 'Item not found' }) + '<div class="pane">' +
      UI.empty({ icon: 'document', tone: 'neutral', title: 'Item not found', text: 'It may have been withdrawn, or the link is out of date.', action: { label: 'Knowledge Base', attrs: ' data-go="kb"' } }) + '</div></section>';
    ARA.chrome({ status: 'dark', indicator: 'dark' });
    el.addEventListener('click', ARA.kitClick);
    return;
  }
  var kind = news ? news.kind : 'Article';
  var TONE = { Recall: 'danger', Bulletin: 'warning', Notice: 'neutral', Article: 'info' };
  var m = x.machine ? ARA.machine(x.machine) : null;
  var wo = p.wo ? ARA.wo(p.wo) : null;

  var main = '<div class="ar-top">' + UI.chip(kind, TONE[kind]) + '<span>' + esc([m ? m.name : '', news ? news.date : art.topic + ' · ' + art.minutes + ' min read'].filter(Boolean).join(' · ')) + '</span></div>' +
    '<h2 class="h-title ar-title">' + esc(x.title) + '</h2><p class="ar-lede">' + esc(x.summary) + '</p>' +
    (wo ? '<p class="ar-for">' + icon('marker') + '<span>For work order <button type="button" class="ar-wo" data-go="work-order" data-id="' + esc(wo.id) + '"><b>#' + esc(wo.id) + '</b></button> · ' + esc(wo.equip) + ' · ' + esc(wo.issue) + '</span></p>' : '') +
    (news ? '<div class="ar-body">' + news.body.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</div>' : '') +
    (art ? UI.overline('Steps') + '<ol class="ar-steps">' + art.steps.map(function (st, i) {
      return '<li><span class="ar-n">' + (i + 1) + '</span><div class="ar-st"><p>' + esc(st) + '</p></div></li>';
    }).join('') + '</ol>' : '');

  el.innerHTML = '<section class="view screen ar">' + UI.nav({ back: 'Knowledge Base', title: '' }) + '<div class="pane">' + main + '</div></section>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });
  el.addEventListener('click', ARA.kitClick);
};
