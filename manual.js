/* Manual viewer (B7, legacy mobile 52, 58, 59). A PDF viewer built from page images, so it works offline
   and on iPhone (an iframe PDF shows only page 1 there). Black nav with the title, pages stacked with
   shadows, a "Page 4 of 6" pill that follows the scroll; pinch zoom is the OS.
   Toolbar: Pages (thumbnail sheet, tap jumps), Download (the PDF), Share (copies the link).
   Opening with &page=4 scrolls to page 4 and briefly highlights it.
   The sub line names the edition, language and format (Text, Scanned, Mixed).
   State: #/manual?id=jlg-1930es-service&page=4 */
ARA.views.manual = function (el, p) {
  var D = ARA.data, esc = ARA.esc, icon = ARA.icon;
  var doc = D.manuals.find(function (d) { return d.id === p.id; });
  var BASE = 'manuals/';
  var LANG = { en: 'English', es: 'Spanish' }, FORMAT = { text: 'Text', scan: 'Scanned', mixed: 'Mixed' };
  ARA.chrome({ status: 'dark', indicator: 'light' });
  if (!doc) {
    el.innerHTML = '<section class="view screen">' + ARA.ui.nav({ back: 'Manuals', backTo: 'manuals', title: 'Document', right: '' }) +
      '<div class="pane">' + ARA.ui.empty({ icon: 'document', tone: 'neutral', title: 'Document not found', text: 'It may have been replaced by a newer edition.', action: { label: 'All manuals', attrs: ' data-go="manuals"' } }) + '</div></section>';
    ARA.chrome({ status: 'dark', indicator: 'dark' });
    el.addEventListener('click', ARA.kitClick);
    return;
  }
  var N = doc.pages, cur = Math.max(1, Math.min(N, parseInt(p.page, 10) || 1));
  var src = function (n) { return BASE + doc.id + '/p' + n + '.jpg'; };
  var pages = '';
  for (var n = 1; n <= N; n++) {
    pages += '<figure class="mv-page" id="mv-p' + n + '" data-n="' + n + '"><img src="' + src(n) + '" width="1275" height="1650" alt="' + esc(doc.title) + ', page ' + n + ' of ' + N + '" decoding="async"></figure>';
  }
  el.innerHTML = '<section class="view screen mv">' +
    ARA.ui.nav({ back: 'Manuals', backTo: 'manuals', title: doc.title, right: '', below: '<p class="mv-sub">' + esc(doc.type + ' · ' + doc.edition) + ' · <span class="mv-lang">' + esc(LANG[doc.language] || 'English') + '</span> · <span class="mv-fmt">' + esc(FORMAT[doc.format] || 'Text') + '</span></p>' }) +
    // 1016 (review F17): the full document name opens the reading view, so the title bar can ellipsize
    '<div class="mv-wrap"><div class="mv-scroll" id="mv-scroll" tabindex="0" aria-label="Document pages"><h1 class="mv-doc">' + esc(doc.title) + '</h1>' + pages + '</div>' +
      '<span class="mv-pill" id="mv-pill" aria-live="polite">Page ' + cur + ' of ' + N + '</span></div>' +
    '<nav class="mv-bar" aria-label="Document actions">' +
      '<button type="button" class="mv-tool" data-thumbs>' + icon('apps') + '<span>Pages</span></button>' +
      '<a class="mv-tool" href="' + BASE + doc.id + '.pdf" download="' + doc.id + '.pdf">' + icon('download') + '<span>Download</span></a>' +
      '<button type="button" class="mv-tool" data-text>' + icon('document') + '<span>Text</span></button>' +
      '<button type="button" class="mv-tool" data-share>' + icon('share') + '<span>Share</span></button>' +
    '</nav></section><div class="layer" id="layer"></div>';

  // opened by a deep link, Back returns to the library
  var scroll = el.querySelector('#mv-scroll'), pill = el.querySelector('#mv-pill'), layer = el.querySelector('#layer'), sheet = null;
  function pageEl(k) { return el.querySelector('#mv-p' + k); }
  function setPill(k) { if (k === cur && pill.dataset.set) return; cur = k; pill.dataset.set = '1'; pill.textContent = 'Page ' + k + ' of ' + N; }
  function onScroll() {
    var mid = scroll.scrollTop + scroll.clientHeight * 0.4, k = 1;
    for (var i = 1; i <= N; i++) if (pageEl(i).offsetTop <= mid) k = i;
    setPill(k);
  }
  function jump(k, smooth) {
    var t = pageEl(k);
    scroll.scrollTo({ top: t.offsetTop - 12, behavior: smooth && !ARA.reducedMotion ? 'smooth' : 'auto' });
    setPill(k);
    t.classList.remove('hl'); void t.offsetWidth; t.classList.add('hl');
    setTimeout(function () { t.classList.remove('hl'); }, 1800);
  }
  scroll.addEventListener('scroll', function () { requestAnimationFrame(onScroll); }, { passive: true });

  function openThumbs() {
    var h = '';
    for (var k = 1; k <= N; k++) h += '<button type="button" class="mv-thumb" data-jump="' + k + '"' + (k === cur ? ' aria-current="page"' : '') + '><img src="' + src(k) + '" alt="" width="1275" height="1650"><span>Page ' + k + '</span></button>';
    sheet = IOS.sheet(layer, '<div class="sheet-hd"><h2 id="mv-th">Pages</h2><p>' + esc(doc.title) + '</p><button class="close" type="button" aria-label="Close" data-x>' + icon('cross-small') + '</button></div>' +
      '<div class="mv-thumbs scrollable">' + h + '</div>', { label: 'mv-th', onClose: function () { sheet = null; } });
  }
  el.addEventListener('click', function (e) {
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('button');
    if (!t) return;
    if (t.hasAttribute('data-thumbs')) { openThumbs(); return; }
    if (t.hasAttribute('data-text')) {
      sheet = IOS.sheet(layer, '<div class="sheet-hd"><h2 id="mv-text">Readable document text</h2><p>' + esc(doc.title) + '</p><button class="close" data-x aria-label="Close">' + icon('cross-small') + '</button></div><div class="scrollable ar-body" style="padding:20px"><p>Text excerpts. The PDF has the complete edition.</p>' + (doc.sections || []).map(function(s){return '<section><h3>' + esc(s.title) + '</h3><p>Page ' + s.page + '</p><p>' + esc(s.text || 'Text is unavailable for this section.') + '</p></section>';}).join('') + '</div>',{label:'mv-text',onClose:function(){sheet=null;}}); return;
    }
    if (t.hasAttribute('data-share')) { var url=location.href; if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(function(){ARA.toast('Document link copied','check');},function(){ARA.tx.download('document-link.txt',url,'text/plain');}); else ARA.tx.download('document-link.txt',url,'text/plain'); return; }
    if (t.hasAttribute('data-x')) { sheet && sheet.close(); return; }
    if (t.dataset.jump) { var k = +t.dataset.jump; (sheet ? sheet.close() : Promise.resolve()).then(function () { jump(k, true); }); }
  });
  function onKey(e) { if (e.key === 'Escape' && sheet) sheet.close(); }
  document.addEventListener('keydown', onKey);
  // deep link to a page: wait one frame for layout (images carry their size, so offsets are final)
  if (cur > 1) requestAnimationFrame(function () { jump(cur, false); });
  return function () { document.removeEventListener('keydown', onKey); };
};
