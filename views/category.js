/* Category (B2, DES-44 assembly group, DES-46 diagram views). The parts of 1 assembly group grouped by
   sub-assembly (price and stock show on the part card only). List is the default view for every model.
   - Models with schematic data (1930ES): "List | Diagram". The diagram is a generic schematic (labelled
     boxes, no photos) whose numbered areas show that sub-assembly's parts, each with a quick add.
   - Models without (SJIII 3219): no Diagram option at all; "List | Image" shows the supplier's static image
     (hatched slot) and the numbered callout list (number, part, add).
   #/category?m=1930ES&cat=hyd   &view=diagram|image   &sub=Lift%20cylinder   (+ &wo=) */
ARA.views.category = function (el, p) {
  var D = ARA.data, esc = ARA.esc, icon = ARA.icon, UI = ARA.ui, C = ARA.catalog;
  var key = p.m, m = ARA.machine(key);
  var cat = m && m.categories.find(function (c) { return c.id === p.cat && c.live; });
  if (!cat) { el.innerHTML = '<section class="view screen">' + UI.nav({back:'Catalog',title:'Assembly group'}) + '<div class="pane">' + UI.empty({icon:'exclamation',title:'Assembly group not found',text:'Choose an available assembly group from the catalog.',action:{label:'Browse catalog',attrs:' data-go="suppliers"'}}) + '</div></section>'; el.addEventListener('click',ARA.kitClick); return; }
  var s = ARA.supplier(m.supplier);
  var parts = D.parts.filter(function (x) { return x.machine === key && x.cat === cat.id; });
  var subs = [];
  parts.forEach(function (x) { if (subs.indexOf(x.sub) < 0) subs.push(x.sub); });
  var alt = m.schematic ? 'diagram' : 'image';
  var view = p.view === alt ? alt : 'list', sub = subs.indexOf(p.sub) >= 0 ? p.sub : null;
  var unit = C.unit(p.wo);

  function rows(list, add) {
    return '<div class="list">' + list.map(function (x) { return C.partRow(x, { wo: p.wo, from: cat.name, add: add, unit: unit }); }).join('') + '</div>';
  }
  function grouped(only, add) {
    return subs.filter(function (s) { return !only || s === only; }).map(function (s) {
      return UI.overline(s) + rows(parts.filter(function (x) { return x.sub === s; }), add);
    }).join('');
  }
  // ---------- generic schematic: the cylinder on the right, the other sub-assemblies in a 2 x 2 grid in flow
  // order (tank, pump, valves, hoses); solid lines carry oil along the flow, hoses join with dashed lines
  var FLOW = ['tank', 'pump', 'valve', 'hose'];
  var CELLS = [{ x: 10, y: 12 }, { x: 124, y: 12 }, { x: 10, y: 124 }, { x: 124, y: 124 }];
  function slotOf(name) {
    var n = name.toLowerCase();
    return /cylinder/.test(n) ? 'cyl' : /pump|motor/.test(n) ? 'pump' : /valve|pressure|control|manifold/.test(n) ? 'valve' : /tank|filt/.test(n) ? 'tank' : 'hose';
  }
  function wrap(label, max) {
    var out = [''];
    label.split(' ').forEach(function (w) { var l = out[out.length - 1]; if (l && (l + ' ' + w).length > max) out.push(w); else out[out.length - 1] = l ? l + ' ' + w : w; });
    return out;
  }
  function diagram() {
    var at = {}, rects = {};
    subs.forEach(function (s, i) { at[slotOf(s)] = { sub: s, n: i + 1 }; });
    var cell = 0;
    FLOW.forEach(function (k) { if (at[k]) { var c = CELLS[cell++]; rects[k] = { x: c.x, y: c.y, w: 100, h: 100 }; } });
    if (at.cyl) rects.cyl = { x: 238, y: 12, w: 92, h: 212 };
    function mid(k) { var r = rects[k]; return [r.x + r.w / 2, r.y + r.h / 2]; }
    var lines = '';
    function link(a, b, dashed) {
      var A = mid(a), B = mid(b);
      lines += '<path d="M' + A[0] + ' ' + A[1] + ' L' + B[0] + ' ' + A[1] + ' L' + B[0] + ' ' + B[1] + '" class="dg-line' + (dashed ? ' dashed' : '') + '"/>';
    }
    var chain = ['tank', 'pump', 'valve'].filter(function (k) { return at[k]; });
    for (var i = 1; i < chain.length; i++) link(chain[i - 1], chain[i]);
    if (at.cyl && chain.length) link(chain[chain.length - 1], 'cyl');
    if (at.hose && at.cyl) link('hose', 'cyl', true);
    var boxes = Object.keys(rects).map(function (k) {
      var r = rects[k], a = at[k], on = sub === a.sub, n = parts.filter(function (x) { return x.sub === a.sub; }).length;
      var lab = wrap(a.sub, k === 'cyl' ? 9 : 12), ty = r.y + r.h / 2 - (lab.length - 1) * 8 + 4;
      return '<g class="dg-box' + (on ? ' on' : '') + (sub && !on ? ' dim' : '') + '" role="button" tabindex="0" aria-pressed="' + on + '" aria-label="' + a.n + ', ' + esc(a.sub) + ', ' + n + ' parts" data-sub="' + esc(a.sub) + '">' +
        '<rect x="' + r.x + '" y="' + r.y + '" width="' + r.w + '" height="' + r.h + '" rx="10"/>' +
        '<circle cx="' + (r.x + 17) + '" cy="' + (r.y + 17) + '" r="12" class="dg-num"/><text x="' + (r.x + 17) + '" y="' + (r.y + 21.5) + '" class="dg-num-t">' + a.n + '</text>' +
        lab.map(function (l, i) { return '<text x="' + (r.x + r.w / 2) + '" y="' + (ty + i * 16) + '" class="dg-lab">' + esc(l) + '</text>'; }).join('') +
        '<text x="' + (r.x + r.w / 2) + '" y="' + (r.y + r.h - 12) + '" class="dg-sub">' + n + ' part' + (n === 1 ? '' : 's') + '</text></g>';
    }).join('');
    return '<figure class="diagram"><svg viewBox="0 0 340 236" role="group" aria-label="' + esc(cat.name) + ' schematic, generic">' + lines + boxes + '</svg>' +
      '<figcaption>Generic schematic, not to scale. Tap a numbered area to see its parts.</figcaption></figure>' +
      (sub ? '<div class="dg-filter"><span>Showing <b>' + esc(sub) + '</b></span><button type="button" class="link-btn" data-all>Show all</button></div>' + grouped(sub, true)
        : '<p class="dg-hint">' + icon('info') + '<span>Pick an area: its parts open here, ready to add to the work order.</span></p>');
  }
  // ---------- static fallback: supplier image (hatched slot, no icon) and the numbered callout list
  function image() {
    var calls = (m.callouts || []).map(function (c) { return { n: c[0], part: ARA.part(c[1]) }; }).filter(function (c) { return c.part; });
    return '<figure class="co-figure">' + UI.imgSlot(m.name + ' ' + cat.name.toLowerCase() + ' exploded view (from ' + s.name + ')', true) +
      '<figcaption>' + esc(s.name) + ' exploded view. The numbers on the image match the list.</figcaption></figure>' +
      UI.overline('Callouts · ' + calls.length) +
      '<div class="list co-list">' + calls.map(function (c) { return C.partRow(c.part, { n: c.n, wo: p.wo, from: cat.name, add: true, unit: unit }); }).join('') + '</div>';
  }
  function seg() {
    return '<div class="seg2" role="tablist" aria-label="View">' +
      '<button type="button" role="tab" aria-selected="' + (view === 'list') + '" data-cview="list">' + icon('list') + 'List</button>' +
      (m.schematic ? '<button type="button" role="tab" aria-selected="' + (view === 'diagram') + '" data-cview="diagram">' + icon('layers') + 'Diagram</button>'
        : '<button type="button" role="tab" aria-selected="' + (view === 'image') + '" data-cview="image">' + icon('picture') + 'Image</button>') + '</div>';
  }
  function render() {
    var body = el.querySelector('#c-body');
    body.innerHTML = C.path([s.name, m.model, cat.name]) + C.woBanner(p.wo) + seg() +
      '<p class="meta-line cat-meta"><span>' + esc(m.name) + ' · ' + subs.length + ' sub-assemblies · ' + parts.length + ' parts</span></p>' +
      (view === 'diagram' ? diagram() : view === 'image' ? image() : grouped());
  }

  el.innerHTML =
    '<section class="view screen">' + UI.nav({ back: m.name, backTo: 'machine?m=' + key, title: cat.name }) +
      '<div class="pane" id="c-body"' + (p.wo ? ' data-wo-ctx="' + esc(p.wo) + '"' : '') + '></div>' +
    '</section>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });
  render();

  function pick(s) { sub = sub === s ? null : s; render(); }
  el.addEventListener('click', function (e) {
    var t = e.target.closest('[data-cview],[data-sub],[data-all]');
    if (t && !t.closest('[inert]')) {
      if (t.dataset.cview) { view = t.dataset.cview; sub = null; render(); return; }
      if (t.dataset.sub) { pick(t.dataset.sub); return; }
      if (t.hasAttribute('data-all')) { sub = null; render(); return; }
    }
    C.click(e);
  });
  el.addEventListener('keydown', function (e) {
    var t = e.target.closest && e.target.closest('[data-sub]');
    if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(t.dataset.sub); }
  });
};
