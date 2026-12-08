/* Checkout (retired, owner 1208): a work order's parts are ordered through Place order (#/wo-order?id=), as web. */
ARA.views.checkout = function (el, p) {
  var id = p && p.wo && ARA.wo(p.wo) ? p.wo : (ARA.currentWO() || {}).id;
  setTimeout(function () { if (id) ARA.replace('wo-order', 'fade', { id: id }); else ARA.replace('work-orders', 'fade', { view: 'wo' }); }, 0);
};
