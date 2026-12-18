/* BMVS members app: Firebase login + database bridge.
   The app code was written for Claude's artifact runtime (claude.use('user'|'db'|'downloads')).
   This file gives it the same three things, backed by Firebase Auth (Google login)
   and Cloud Firestore, so the app works for any number of members. */
(function () {
  'use strict';
  var C = window.BMVS_FIREBASE_CONFIG || {};
  var configured = !!(C.apiKey && !/^PASTE/.test(C.apiKey) && C.projectId && !/^PASTE/.test(C.projectId));
  var readyResolve;
  window.BMVS_AUTH = new Promise(function (r) { readyResolve = r; });
  var auth = null, db = null, user = null, ownerP = null, ownerVal = false, wrapped = null;

  /* ---------- login screen ---------- */
  var css = '' +
    '#bmvsLogin{position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;' +
    'background:radial-gradient(circle at 50% 20%,#1d3f9a 0%,#0b1f5c 60%,#07143d 100%);color:#fff;' +
    'font-family:"Noto Sans Telugu","Inter",-apple-system,sans-serif;padding:24px;box-sizing:border-box;overflow:auto}' +
    '#bmvsLogin .bx{width:100%;max-width:380px;text-align:center}' +
    '#bmvsLogin img.em{width:132px;height:132px;border-radius:50%;box-shadow:0 0 0 3px #d4af37,0 10px 30px rgba(0,0,0,.45)}' +
    '#bmvsLogin h1{font:800 24px Montserrat,Inter,sans-serif;letter-spacing:.5px;margin:18px 0 4px;color:#f3d36b}' +
    '#bmvsLogin .sub{font-size:13px;letter-spacing:2px;color:#c9d4f5;margin-bottom:18px}' +
    '#bmvsLogin .tag{font-size:17px;line-height:1.6;margin:0 0 22px;color:#fff}' +
    '#bmvsLogin button{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;border:0;border-radius:12px;' +
    'padding:14px 16px;font:600 16px Inter,"Noto Sans Telugu",sans-serif;cursor:pointer;margin:10px 0}' +
    '#bmvsLogin .g{background:#fff;color:#1f1f1f}' +
    '#bmvsLogin .p{background:#d4af37;color:#0b1f5c}' +
    '#bmvsLogin input{width:100%;box-sizing:border-box;border-radius:10px;border:1px solid #5b6fae;background:#0e2669;color:#fff;' +
    'padding:12px;font:16px Inter,sans-serif;margin:6px 0}' +
    '#bmvsLogin .note{font-size:13px;color:#c9d4f5;line-height:1.6;margin-top:14px}' +
    '#bmvsLogin .err{background:#7a1c1c;color:#fff;border-radius:10px;padding:10px;font-size:14px;margin-top:12px;display:none;line-height:1.5}' +
    '#bmvsLogin .warn{background:#fff3cd;color:#5c4400;border-radius:10px;padding:12px;font-size:14px;margin:0 0 14px;line-height:1.6}' +
    '#bmvsLogout{display:block;margin:28px auto 90px;background:none;border:1px solid #c7cbe0;color:#5b6378;border-radius:20px;' +
    'padding:8px 18px;font:13px Inter,"Noto Sans Telugu",sans-serif;cursor:pointer}' +
    'body:not(.bmvs-owner) [data-v="founder"]{display:none!important}';

  var G_SVG = '<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';

  function inAppBrowser() {
    var ua = navigator.userAgent || '';
    return /FBAN|FBAV|FB_IAB|Instagram|Line\/|; wv\)/i.test(ua);
  }

  var box = null;
  function el(id) { return document.getElementById(id); }
  function showErr(t) { var e = el('bmvsErr'); if (e) { e.textContent = t; e.style.display = t ? 'block' : 'none'; } }

  function showLogin(mode) {
    if (!document.getElementById('bmvsLoginCss')) {
      var st = document.createElement('style'); st.id = 'bmvsLoginCss'; st.textContent = css; document.head.appendChild(st);
    }
    if (!box) { box = document.createElement('div'); box.id = 'bmvsLogin'; document.body.appendChild(box); }
    var html = '<div class="bx"><img class="em" src="kit/assets/emblem_round.png" alt="BMVS">' +
      '<h1>BMVS Warriors</h1><div class="sub">EDUCATE · EVALUATE · ELEVATE</div>';
    if (mode === 'setup') {
      html += '<p class="tag" style="line-height:1.6"><b>Discipline Decides Destiny</b><br>Win the Morning<br>Win the Life</p></div>';
      box.innerHTML = html; box.style.display = 'flex'; return;
    }
    html += '<p class="tag">ఇక చాలు... ఈ రోజు సాధనే మీ Evidence</p>';
    if (inAppBrowser()) {
      html += '<div class="warn">ఈ link Instagram / Facebook లోపల తెరుచుకుంది. ఇక్కడ Google login పని చేయదు.<br>' +
        'పైన ⋮ నొక్కి <b>"Open in Chrome"</b> / <b>"Open in browser"</b> ఎంచుకోండి.</div>' +
        '<button class="p" id="bmvsCopy">Link copy చేయండి</button>';
    }
    html += '<button class="g" id="bmvsGoogle">' + G_SVG + '<span>Google తో Login అవ్వండి</span></button>';
    html += '<a href="https://www.bmvsacademy.com/" target="_blank" rel="noopener" style="display:block;margin-top:12px;color:#D4AF37;font-weight:700;font-size:14px">🌐 BMVS Website: bmvsacademy.com →</a>';
    if (window.BMVS_EMAIL_LOGIN) {
      html += '<div style="margin-top:8px;font-size:13px;color:#c9d4f5">లేదా email, password తో</div>' +
        '<input id="bmvsNm" placeholder="మీ పేరు (కొత్త account కి)" style="display:none">' +
        '<input id="bmvsEm" type="email" autocomplete="email" placeholder="Email">' +
        '<div style="position:relative"><input id="bmvsPw" type="password" autocomplete="current-password" placeholder="Password (కనీసం 6 అక్షరాలు)" style="padding-right:48px">' +
        '<button type="button" id="bmvsPwEye" aria-label="Password చూపించు" style="position:absolute;right:6px;top:50%;transform:translateY(-50%);background:none;border:0;font-size:20px;width:40px;height:40px;cursor:pointer;padding:0;margin:0;box-shadow:none">👁</button></div>' +
        '<button class="p" id="bmvsEmIn">Login</button>' +
        '<div style="display:flex;gap:8px"><button class="p" id="bmvsEmNew" style="background:#e9edf9;font-size:14px">కొత్త account</button>' +
        '<button class="p" id="bmvsEmReset" style="background:#e9edf9;font-size:14px">Password మర్చిపోయారా?</button></div>';
    }
    if (window.BMVS_PHONE_LOGIN) {
      html += '<div style="margin-top:8px;font-size:13px;color:#c9d4f5">లేదా phone number తో</div>' +
        '<input id="bmvsPh" inputmode="numeric" maxlength="10" placeholder="10 అంకెల mobile number">' +
        '<div id="bmvsCap"></div><button class="p" id="bmvsSend">OTP పంపండి</button>' +
        '<input id="bmvsOtp" inputmode="numeric" maxlength="6" placeholder="6 అంకెల OTP" style="display:none">' +
        '<button class="p" id="bmvsVerify" style="display:none">Login</button>';
    }
    html += '<div class="err" id="bmvsErr"></div>' +
      '<div class="note">మీ daily habits, మీ వివరాలు మీ account లో మాత్రమే భద్రంగా save అవుతాయి. ' +
      'మీ record మీకు, Founder కి మాత్రమే కనిపిస్తుంది.</div></div>';
    box.innerHTML = html; box.style.display = 'flex';
    el('bmvsGoogle').onclick = googleLogin;
    if (el('bmvsCopy')) el('bmvsCopy').onclick = function () {
      var u = location.href;
      (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () {
        showErr(''); el('bmvsCopy').textContent = 'Copy అయింది ✓ Chrome లో paste చేయండి';
      }, function () { window.prompt('ఈ link copy చేసి Chrome లో తెరవండి', u); });
    };
    if (window.BMVS_PHONE_LOGIN) wirePhone();
    if (window.BMVS_EMAIL_LOGIN) wireEmail();
  }
  function hideLogin() { if (box) box.style.display = 'none'; }

  function friendly(e) {
    var c = (e && e.code) || '';
    if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') return '';
    if (c === 'auth/network-request-failed') return 'Internet connection లేదు. Net on చేసి మళ్ళీ ప్రయత్నించండి.';
    if (c === 'auth/unauthorized-domain') return 'ఈ website ఇంకా Firebase లో add కాలేదు. Founder కి తెలియజేయండి.';
    if (c === 'auth/invalid-email') return 'Email సరిగా లేదు.';
    if (c === 'auth/email-already-in-use') return 'ఈ email తో ఇప్పటికే account ఉంది. Login నొక్కండి.';
    if (c === 'auth/weak-password') return 'Password కనీసం 6 అక్షరాలు ఉండాలి.';
    if (c === 'auth/invalid-credential' || c === 'auth/wrong-password' || c === 'auth/user-not-found' || c === 'auth/invalid-login-credentials') return 'Email లేదా password తప్పు. మళ్ళీ చూడండి, లేదా "Password మర్చిపోయారా?" నొక్కండి.';
    if (c === 'auth/operation-not-allowed') return 'ఈ login పద్ధతి ఇంకా on కాలేదు. Founder కి తెలియజేయండి.';
    if (c === 'auth/invalid-phone-number') return 'Phone number సరిగా లేదు. 10 అంకెలు పెట్టండి.';
    if (c === 'auth/invalid-verification-code') return 'OTP తప్పు. మళ్ళీ చూసి పెట్టండి.';
    if (c === 'auth/too-many-requests') return 'చాలా సార్లు ప్రయత్నించారు. కొద్దిసేపు ఆగి మళ్ళీ ప్రయత్నించండి.';
    return 'Login కాలేదు. మళ్ళీ ప్రయత్నించండి. (' + (c || 'error') + ')';
  }

  function googleLogin() {
    showErr('');
    var p = new firebase.auth.GoogleAuthProvider();
    p.setCustomParameters({ prompt: 'select_account' });
    auth.signInWithPopup(p).catch(function (e) {
      var c = e && e.code;
      if (c === 'auth/popup-blocked' || c === 'auth/operation-not-supported-in-this-environment' || c === 'auth/web-storage-unsupported') {
        return auth.signInWithRedirect(p).catch(function (e2) { showErr(friendly(e2)); });
      }
      showErr(friendly(e));
    });
  }

  function wireEmail() {
    var newMode = false;
    function vals() { return { e: (el('bmvsEm').value || '').trim(), p: el('bmvsPw').value || '' }; }
    el('bmvsPwEye').onclick = function () {
      var i = el('bmvsPw'), show = i.type === 'password';
      i.type = show ? 'text' : 'password'; this.textContent = show ? '🙈' : '👁';
      this.setAttribute('aria-label', show ? 'Password దాచు' : 'Password చూపించు');
    };
    el('bmvsEmIn').onclick = function () {
      showErr(''); var v = vals();
      if (!v.e || v.p.length < 6) { showErr('Email, 6 అక్షరాల password పెట్టండి.'); return; }
      if (newMode) {
        var nm = (el('bmvsNm').value || '').trim();
        if (!nm) { showErr('మీ పేరు పెట్టండి.'); return; }
        auth.createUserWithEmailAndPassword(v.e, v.p).then(function (r) {
          return r.user.updateProfile({ displayName: nm }).then(function () { if (window.bmvsSaveProfile) window.bmvsSaveProfile(r.user); });
        }).catch(function (e) { showErr(friendly(e)); });
      } else {
        auth.signInWithEmailAndPassword(v.e, v.p).catch(function (e) { showErr(friendly(e)); });
      }
    };
    el('bmvsEmNew').onclick = function () {
      newMode = !newMode; showErr('');
      el('bmvsNm').style.display = newMode ? 'block' : 'none';
      el('bmvsEmIn').textContent = newMode ? 'Account చేసి Login' : 'Login';
      el('bmvsEmNew').textContent = newMode ? 'నాకు account ఉంది' : 'కొత్త account';
      el('bmvsPw').setAttribute('autocomplete', newMode ? 'new-password' : 'current-password');
    };
    el('bmvsEmReset').onclick = function () {
      showErr(''); var e = vals().e;
      if (!e) { showErr('ముందు మీ email పెట్టండి.'); return; }
      auth.sendPasswordResetEmail(e).then(function () { showErr('Password మార్చే link మీ email కి పంపాం. Inbox / Spam చూడండి.'); })
        .catch(function (x) { showErr(friendly(x)); });
    };
  }

  var confirmRes = null, verifier = null;
  function wirePhone() {
    el('bmvsSend').onclick = function () {
      showErr('');
      var n = (el('bmvsPh').value || '').replace(/\D/g, '');
      if (n.length !== 10) { showErr('10 అంకెల mobile number పెట్టండి.'); return; }
      if (!verifier) verifier = new firebase.auth.RecaptchaVerifier('bmvsCap', { size: 'invisible' });
      auth.signInWithPhoneNumber('+91' + n, verifier).then(function (r) {
        confirmRes = r; el('bmvsOtp').style.display = 'block'; el('bmvsVerify').style.display = 'flex';
        el('bmvsSend').textContent = 'OTP మళ్ళీ పంపండి';
      }).catch(function (e) { showErr(friendly(e)); });
    };
    el('bmvsVerify').onclick = function () {
      showErr('');
      if (!confirmRes) return;
      confirmRes.confirm((el('bmvsOtp').value || '').trim()).catch(function (e) { showErr(friendly(e)); });
    };
  }

  /* ---------- Founder (admin) check ---------- */
  function sha256(t) {
    if (!(window.crypto && crypto.subtle)) return Promise.resolve('');
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)).then(function (b) {
      return Array.from(new Uint8Array(b)).map(function (x) { return x.toString(16).padStart(2, '0'); }).join('');
    });
  }
  function checkOwner() {
    var ref = db.doc('admins/' + user.uid);
    return ref.get().then(function (d) {
      if (d.exists) return true;
      var em = (user.email || '').toLowerCase();
      if (!em || !user.emailVerified) return false;
      return sha256(em).then(function (h) {
        if (!h || h !== window.BMVS_OWNER_EMAIL_SHA256) return false;
        // The database rules allow this only for the Founder's own Google account.
        return ref.set({ email: em, at: Date.now() }).then(function () { return true; }, function () { return false; });
      });
    }).catch(function () { return false; });
  }

  /* ---------- the bridge the app code calls ---------- */
  function saveFile(o) {
    var data = o && o.data;
    if (!data) return Promise.reject({ code: 'nodata' });
    var blob = (data instanceof Blob) ? data : new Blob([data]);
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = (o.filename || 'BMVS-file');
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    return Promise.resolve(true);
  }
  window.claude = {
    use: function (k) {
      return window.BMVS_AUTH.then(function () {
        if (k === 'user') return {
          id: function () { return Promise.resolve(user.uid); },
          can: function () { return Promise.resolve(true); },
          isOwner: function () { return ownerP || (ownerP = checkOwner()); },
          email: function () { return Promise.resolve(user.email || ''); },
          phone: function () { return Promise.resolve(user.phoneNumber || ''); },
          name: function () { return Promise.resolve(user.displayName || ''); }
        };
        if (k === 'db') {
          if (!wrapped) {
            wrapped = window.BMVSDB ? window.BMVSDB.wrap(db, { uid: user.uid, user: user, owner: !!ownerVal, member: false, emu: !!window.BMVS_USE_EMULATOR, projectId: C.projectId }) : db;
          }
          return wrapped;
        }
        if (k === 'downloads') return { save: saveFile };
        return null;
      });
    }
  };
  window.bmvsSignOut = function () {
    if (!auth) return;
    if (!window.confirm('Logout అవ్వాలా?')) return;
    auth.signOut().then(function () { location.reload(); });
  };

  function addLogout() {
    if (document.getElementById('bmvsLogout')) return;
    var b = document.createElement('button');
    b.id = 'bmvsLogout';
    b.textContent = 'Logout' + (user && user.email ? ' · ' + user.email : '');
    b.onclick = window.bmvsSignOut;
    document.body.appendChild(b);
  }

  /* ---------- start ---------- */
  function start() {
    if (!document.getElementById('bmvsLoginCss')) { var st = document.createElement('style'); st.id = 'bmvsLoginCss'; st.textContent = css; document.head.appendChild(st); }
    if (!configured || !window.firebase) { showLogin('setup'); if (configured && (start.tries = (start.tries || 0) + 1) < 8) setTimeout(start, 1500); return; }
    firebase.initializeApp(C);
    auth = firebase.auth();
    db = firebase.firestore();
    if (window.BMVS_USE_EMULATOR) {
      auth.useEmulator('http://127.0.0.1:9099', { disableWarnings: true });
      db.settings({ experimentalForceLongPolling: true });
      db.useEmulator('127.0.0.1', 8080);
    }
    auth.useDeviceLanguage();
    auth.getRedirectResult().catch(function (e) { showLogin(); showErr(friendly(e)); });
    var started = false;
    auth.onAuthStateChanged(function (u) {
      if (u) {
        user = u; hideLogin();
        if (window.bmvsSaveProfile) window.bmvsSaveProfile(u);
        if (!started) {
          started = true;
          ownerP = checkOwner();
          ownerP.then(function (o) { ownerVal = !!o; if (o) document.body.classList.add('bmvs-owner'); addLogout(); readyResolve(true); });
        }
      } else {
        if (started) { location.reload(); return; }
        showLogin();
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
})();
