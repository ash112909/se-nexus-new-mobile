/* Scan an asset tag (B9; legacy mobile 76 QR / serial scanner; DES-28 serial lookup). A camera view with a
   viewfinder: "Point your camera at the asset tag's QR code or barcode". The camera is simulated: after a
   moment the tag of FL-094 is read, the frame turns green and a card names the unit, with Open asset.
   "Type the serial instead" opens Fleet search. No camera image is invented: the view is a dark field.
   State: #/scan (aiming; reads the tag after 1.8 s)   #/scan?state=found (tag read)   #/scan?state=unknown (tag not in your fleet) */
ARA.views.scan = function (el, p) {
  var UI = ARA.ui, esc = ARA.esc, icon = ARA.icon;
  var state = p.state === 'found' || p.state === 'unknown' ? p.state : 'aim';
  var a = ARA.asset('FL-094'), timer = null;
  function card() {
    if (state === 'found') return '<div class="sc-card" role="status">' + UI.thumb() + '<span class="main"><b>' + esc(a.equip) + ' · ' + esc(a.machine) + '</b><small>' + esc(a.serial) + ' · ' + esc(a.location) + '</small></span>' + UI.chip(a.status) +
      '<button class="btn primary sc-open" type="button" data-go="asset" data-id="' + a.equip + '">Open asset</button></div>';
    if (state === 'unknown') return '<div class="sc-card" role="status"><span class="main"><b>This tag is not in your fleet</b><small>Tag JL1930-09981 · not registered to Mid-County Rental</small></span>' +
      '<button class="btn-o slim sc-open" type="button" data-rescan>Scan again</button></div>';
    return '';
  }
  function render() {
    el.innerHTML = '<section class="view sc sc-' + state + '">' +
      '<header class="sc-top"><button class="sc-x" type="button" data-back aria-label="Close scanner">' + icon('cross-small') + '</button><h1 class="sc-title" tabindex="-1" data-autofocus>Scan asset tag</h1><span class="sc-sp"></span></header>' +
      '<div class="sc-field" aria-hidden="true"><div class="sc-frame"><i></i><i></i><i></i><i></i>' + (state === 'aim' ? '<span class="sc-line"></span>' : '') + '</div></div>' +
      '<p class="sc-hint">' + (state === 'aim' ? 'Point your camera at the asset tag’s QR code or barcode' : state === 'found' ? 'Tag read' : 'Tag read, no match') + '</p>' +
      card() +
      '<button class="sc-type" type="button" data-go="search" data-type="fleet">' + icon('search') + 'Type the serial instead</button>' +
    '</section>';
    ARA.chrome({ status: 'light', indicator: 'light' });
  }
  function aim() {
    state = 'aim'; render();
    clearTimeout(timer);
    if (!ARA.flags.capture) timer = setTimeout(function () { state = 'found'; render(); history.replaceState(null, '', '#/scan?state=found'); if (navigator.vibrate) navigator.vibrate(30); }, ARA.reducedMotion ? 300 : 1800);
  }
  if (state === 'aim') aim(); else render();
  el.addEventListener('click', function (e) {
    var t = e.target.closest('button');
    if (!t || t.closest('[inert]')) return;
    if (t.hasAttribute('data-rescan')) { history.replaceState(null, '', '#/scan'); aim(); return; }
    ARA.kitClick(e);
  });
  return function () { clearTimeout(timer); };
};
