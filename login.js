/* Sign in (M03 idle, M04 signing in, M05 error). Pre-filled as Sarah, the only ARA persona.
   Tapping a field raises the iOS keyboard (drawn on a computer, the phone's own on a phone).
   The right password signs in; anything else shakes the field and shows the error.
   After the first sign in (state.pushAsked false) the push permission screen comes before Home.
   State: #/login?state=idle|busy|error */
ARA.views.login = function (el, p) {
  var D = ARA.data, state = p.state || 'idle', timer;

  el.innerHTML =
    '<section class="view login' + (state === 'busy' ? ' busy' : '') + '">' +
      '<div class="lockup">' + ARA.mcLogo('var(--mc-ink)', '#F4A800') + '</div>' +
      '<h1>Sign in</h1>' +
      '<p class="lede">Fleet portal for ' + ARA.esc(D.fleet.name) + '</p>' +
      '<div class="alert" role="alert" aria-hidden="' + (state !== 'error') + '">' + ARA.icon('exclamation') + '<span>Incorrect username or password.</span></div>' +
      '<form novalidate>' +
        '<label class="lbl" for="u">Username</label>' +
        '<div class="field">' + ARA.icon('user') + '<input id="u" name="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="next" value="' + ARA.esc(D.user.username) + '"></div>' +
        '<label class="lbl pw" for="pw">Password</label>' +
        '<div class="field' + (state === 'error' ? ' invalid' : '') + '">' + ARA.icon('lock') +
          '<input id="pw" name="password" type="password" autocomplete="current-password" enterkeyhint="go" value="' + ARA.esc(D.password) + '"' + (state === 'error' ? ' aria-invalid="true"' : '') + '>' +
          '<button class="reveal" type="button" aria-label="Show password" aria-pressed="false">' + ARA.icon('eye') + '</button></div>' +
        '<div class="row">' +
          '<label class="check"><input type="checkbox" checked><span class="box">' + ARA.icon('check') + '</span>Remember me</label>' +
          '<button class="link" type="button" data-forgot>Forgot password?</button>' +
        '</div>' +
        '<button class="btn primary" type="submit" data-autofocus' + (state === 'busy' ? ' aria-busy="true"' : '') + '>' + label(state === 'busy') + '</button>' +
      '</form>' +
      '<div class="powered"><span>Powered by</span>' + ARA.seLogo('auto') + '</div>' +
    '</section>' +
    '<div class="top-blur" aria-hidden="true"></div>';
  ARA.chrome({ status: 'dark', indicator: 'dark' });

  function label(busy) { return busy ? ARA.activity() + '<span>Signing in</span>' : '<span>Sign in</span>'; }

  var view = el.firstElementChild, form = el.querySelector('form'), btn = form.querySelector('.btn');
  var u = el.querySelector('#u'), pw = el.querySelector('#pw'), alertBox = el.querySelector('.alert'), pwField = pw.parentNode;
  var detachKb = IOS.attachKeyboard(view);
  // frosted status bar once content scrolls under it
  var topBlur = el.querySelector('.top-blur');
  view.addEventListener('scroll', function () { topBlur.classList.toggle('on', view.scrollTop > 4); }, { passive: true });

  function setError(on) {
    alertBox.setAttribute('aria-hidden', String(!on));
    pwField.classList.toggle('invalid', on);
    if (on) {
      pw.setAttribute('aria-invalid', 'true');
      // the iOS passcode shake, and the message drops in
      ARA.animate(pwField, [0, -12, 11, -9, 7, -4, 2, 0].map(function (x) { return { transform: 'translateX(' + x + 'px)' }; }), { duration: 480, easing: 'ease-out', fill: 'none' });
      ARA.animate(alertBox, [{ opacity: 0, transform: 'translateY(-6px) scale(.98)' }, { opacity: 1, transform: 'none' }], { duration: 360, easing: ARA.SPRING, fill: 'none' });
    } else pw.removeAttribute('aria-invalid');
  }
  function busy(on) {
    view.classList.toggle('busy', on);
    btn.setAttribute('aria-busy', String(on));
    btn.innerHTML = label(on);
    u.readOnly = pw.readOnly = on;
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    IOS.hideKeyboard(true);
    setError(false);
    busy(true);
    var ok = u.value.trim().toLowerCase() === D.user.username && pw.value === D.password;
    timer = setTimeout(function () {
      if (ok) {
        ARA.state.signedIn = true; ARA.save();
        // DES-42: the first sign in on this iPhone asks about notifications once (state.pushAsked);
        // review links and the presenter's root count as already asked, the B0 walkthrough asks again
        ARA.replace(!ARA.state.pushAsked ? 'push' : 'home', 'signin');
        return;
      }
      busy(false);
      setError(true);
    }, ok ? 1100 : 800);
  });
  u.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); pw.focus(); } });
  pw.addEventListener('input', function () { if (pwField.classList.contains('invalid')) setError(false); });
  el.querySelector('.reveal').addEventListener('click', function () {
    var show = pw.type === 'password';
    pw.type = show ? 'text' : 'password';
    pw.dataset.secure = '1';
    this.setAttribute('aria-pressed', String(show));
    this.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    this.innerHTML = ARA.icon(show ? 'eye-crossed' : 'eye');
  });
  el.querySelector('[data-forgot]').addEventListener('click', function () { ARA.notBuilt('Password reset'); });
  // tapping empty space puts the keyboard away
  view.addEventListener('pointerdown', function (e) { if (!e.target.closest('input, button, label')) IOS.hideKeyboard(true); });

  return function () { clearTimeout(timer); detachKb(); };
};
