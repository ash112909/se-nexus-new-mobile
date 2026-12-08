/* Splash (M01 launch, M02 boot). The fleet's identity: the Mid-County Rental wordmark (light version) on black.
   Launch shows the static brand plate, as the iOS launch screen does.
   Boot: a turning spinner beside "Checking version"; near the end the spinner folds away and the
   line settles on "Ready", then the plate zooms through to sign in. Tap anywhere to skip.
   State: #/splash?phase=launch|boot|ready&hold=1 (hold stops the timers, for review and capture) */
ARA.views.splash = function (el, p) {
  var B = ARA.data.bootStates;
  var phase = p.phase || 'launch', hold = p.hold === '1';
  var timers = [];

  el.innerHTML =
    '<section class="view splash" aria-label="Mid-County Rental is starting">' +
      '<div class="splash-logo">' + ARA.mcLogo('#D9D9D9', '#F4A800') + '</div>' +
      '<div class="boot" role="status" aria-live="polite"' + (phase === 'launch' ? ' hidden' : '') + '>' +
        '<div class="boot-row' + (phase === 'ready' ? ' ready' : '') + '">' + ARA.spinner() +
          '<div class="boot-msg"><span class="sizer" aria-hidden="true">' + ARA.esc(B.checking) + '</span>' +
            '<p>' + ARA.esc(phase === 'ready' ? B.ready : B.checking) + '</p></div></div>' +
      '</div>' +
      '<button class="skip" type="button" aria-label="Skip to sign in"></button>' +
    '</section>';
  ARA.chrome({ status: 'light', indicator: 'light' });

  var boot = el.querySelector('.boot'), row = el.querySelector('.boot-row'), box = el.querySelector('.boot-msg');
  function ready() {
    row.classList.add('ready');
    var old = box.querySelector('p'), nu = document.createElement('p');
    nu.textContent = B.ready;
    box.appendChild(nu);
    ARA.animate(old, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-9px)' }], { duration: 260 }).then(function () { old.remove(); });
    ARA.animate(nu, [{ opacity: 0, transform: 'translateY(9px)' }, { opacity: 1, transform: 'none' }], { duration: 340, delay: 80, fill: 'backwards' });
  }
  var left = false;
  function done() { if (left) return; left = true; ARA.replace('login', 'launch'); }
  el.querySelector('.skip').addEventListener('click', done);

  if (!hold) {
    var start = phase === 'launch' ? 650 : 0;
    timers.push(setTimeout(function () {
      boot.hidden = false;
      // opacity and position on the wrapper only: a transform on the spinner would stop its rotation
      ARA.animate(boot, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 360, fill: 'none' });
    }, start));
    timers.push(setTimeout(ready, start + 2300));
    timers.push(setTimeout(done, start + 3100));
  }
  return function () { timers.forEach(clearTimeout); };
};
