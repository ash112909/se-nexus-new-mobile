/* Push notification permission (DES-42), iPhone only. Shown once, after the first sign in on the phone
   (state.pushAsked false; login.js routes here). An iOS pre-permission screen explains what Sarah gets,
   then Turn On Notifications raises the iOS system alert (drawn in the iOS style). Any choice, Allow,
   Don't Allow or Not Now, sets pushAsked, so later sign ins go straight to Home.
   State: #/push  #/push?alert=1 (the system alert open) */
ARA.views.push = function (el, p) {
  var esc = ARA.esc, icon = ARA.icon;
  var REASONS = [
    ['shopping-cart-check', 'Approvals waiting', 'A technician sends an order for your sign off.'],
    ['truck-side', 'Deliveries', 'JLG or Skyjack ships, or a part is delayed.'],
    ['megaphone', 'Service bulletins', 'A new bulletin for a machine in your fleet.'],
  ];
  el.innerHTML =
    '<section class="view push">' +
      '<div class="push-body">' +
        '<div class="push-art" aria-hidden="true"><span class="push-app">' + ARA.mark() + '</span><span class="push-bell">' + icon('bell') + '</span></div>' +
        '<h1 class="push-title" tabindex="-1" data-autofocus>Turn on notifications</h1>' +
        '<p class="push-lede">Know when something needs you, without opening the app.</p>' +
        '<ul class="push-list">' + REASONS.map(function (r) {
          return '<li><span class="push-ico">' + icon(r[0]) + '</span><span><b>' + esc(r[1]) + '</b><small>' + esc(r[2]) + '</small></span></li>';
        }).join('') + '</ul>' +
      '</div>' +
      '<div class="push-foot">' +
        '<button class="btn primary push-on" type="button" data-push-on>Turn On Notifications</button>' +
        '<button class="push-later" type="button" data-push-later>Not Now</button>' +
        '<p class="push-note">You can change this anytime in iPhone Settings.</p>' +
      '</div>' +
    '</section>' +
    '<div class="layer" id="layer"></div>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });
  var layer = el.querySelector('#layer'), done = false;

  function finish(choice) {
    if (done) return;
    done = true;
    releaseAlert();
    ARA.state.pushAsked = true;
    ARA.state.pushAllowed = choice === 'allow';
    ARA.save();
    if (choice === 'allow') ARA.toast('Notifications are on', 'bell');
    ARA.replace('home', 'signin');
  }
  // the iOS system alert: blurred plate, title, message, 2 side-by-side buttons
  function alertOpen() {
    layer.innerHTML = '<div class="ios-alert-host"><div class="ios-dim"></div>' +
      '<div class="ios-alert" role="alertdialog" aria-modal="true" aria-labelledby="ia-t" aria-describedby="ia-m">' +
        '<div class="ia-text"><b id="ia-t">“Mid-County” Would Like to Send You Notifications</b>' +
        '<p id="ia-m">Notifications may include alerts, sounds, and icon badges. These can be configured in Settings.</p></div>' +
        '<div class="ia-btns"><button type="button" data-deny>Don’t Allow</button><button type="button" class="ia-allow" data-allow>Allow</button></div>' +
      '</div></div>';
    var a = layer.querySelector('.ios-alert');
    ARA.animate(layer.querySelector('.ios-dim'), [{ opacity: 0 }, { opacity: 1 }], { duration: 220, fill: 'none' });
    ARA.animate(a, [{ opacity: 0, transform: 'scale(1.15)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 300, easing: ARA.EASE, fill: 'none' });
    releaseAlert = IOS.modal(a, { focus: '[data-allow]', onEscape: function () { finish('deny'); } });
  }
  var releaseAlert = function () {};

  el.addEventListener('click', function (e) {
    if (ARA.kitClick(e)) return;
    var t = e.target.closest('button');
    if (!t) return;
    if (t.hasAttribute('data-push-on')) { alertOpen(); return; }
    if (t.hasAttribute('data-push-later')) { finish('later'); return; }
    if (t.hasAttribute('data-allow')) { finish('allow'); return; }
    if (t.hasAttribute('data-deny')) finish('deny');
  });
  if (p.alert) alertOpen();
};
