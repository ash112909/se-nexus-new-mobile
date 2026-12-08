/* Cart (retired, owner 1208). There is no global cart: each work order has its own Active cart, ordered through
   Place order (#/wo-order), as web. #/cart?wo=100094 opens that work order; without one it opens the current work
   order, or Orders to choose one. */
ARA.views.cart = function (el, p) {
  var id = p && p.wo && ARA.wo(p.wo) ? p.wo : (ARA.currentWO() || {}).id;
  setTimeout(function () {
    if (id) ARA.replace('work-order', 'fade', { id: id });
    else { ARA.replace('work-orders', 'fade', { view: 'wo' }); ARA.toast('Choose a work order to order parts for', 'clipboard-list'); }
  }, 0);
};
