/* BMVS Agent (30 Dec 2026): answers members' questions inside the app.
   Free: no paid API and no database reads or writes. Answers live in data/agent.json.
   AI answers (Gemini free tier) go through our Google Apps Script, whose /exec address is "ai.url" in
   data/agent.json. The API key stays in that script and never in this file (the repository is public).
   AI is used only for a typed question, after the member says they are 18+ and turns it on. It is never
   used in the Play Store app or in Europe/UK/Switzerland, and personal or payment details are not sent.
   Whenever AI is off or fails, the list answers are shown.
   The agent never shows the Zoom link or a paid WhatsApp group link. */
(function () {
  'use strict';

  /* ---------- matching (also used by the tests in Node) ---------- */
  var TE = /[\u0C00-\u0C7F]/;
  function norm(s) {
    return String(s || '').toLowerCase().replace(/[\u200B-\u200D]/g, '')
      .replace(/[^a-z0-9\u0C00-\u0C7F]+/g, ' ').trim();
  }
  /* one letter wrong, missing or extra */
  function near(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    var i = 0, j = 0, miss = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++miss > 1) return false;
      if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
    }
    return miss + (a.length - i) + (b.length - j) <= 1;
  }
  function has(text, tokens, key) {
    var k = norm(key);
    if (!k) return 0;
    var words = k.split(' ').length;
    if (TE.test(k)) return text.replace(/ /g, '').indexOf(k.replace(/ /g, '')) >= 0 ? (words > 1 ? 2 + words : 3) : 0;
    if (words > 1) return (' ' + text + ' ').indexOf(' ' + k + ' ') >= 0 ? 2 + words : 0;
    for (var i = 0; i < tokens.length; i++) {
      var t = tokens[i];
      if (t === k || (k.length >= 5 && t.indexOf(k) === 0)) return 3;
    }
    for (var j = 0; j < tokens.length; j++) if (k.length >= 6 && tokens[j].length >= 5 && near(tokens[j], k)) return 2;
    return 0;
  }
  /* returns {id, also} where id is an item id, 'care', 'hello', 'thanks' or 'unknown' */
  function pick(data, q) {
    var text = norm(q), tokens = text ? text.split(' ') : [];
    var care = data.care.k.some(function (k) {
      var n = norm(k);
      return TE.test(n) ? text.indexOf(n) >= 0 : (' ' + text + ' ').indexOf(' ' + n + ' ') >= 0;
    });
    if (care) return { id: 'care', also: [] };
    if (tokens.length && tokens.every(function (t) { return /^(hi|hii|hello|hey|namaste|great|good|morning|afternoon|evening|sir|garu|నమస్తే|నమస్కారం|హాయ్)$/.test(t); })) return { id: 'hello', also: [] };
    var scored = data.items.map(function (it, n) {
      var s = 0;
      it.k.forEach(function (k) { s += has(text, tokens, k); });
      (it.w || []).forEach(function (k) { if (has(text, tokens, k)) s += 1; });
      return { id: it.id, s: s, n: n };
    }).filter(function (x) { return x.s >= 2; }).sort(function (a, b) { return b.s - a.s || a.n - b.n; });
    if (!scored.length) {
      if (/(^| )(thanks|thank you|thankyou|tq|ధన్యవాదాలు|థాంక్స్)( |$)/.test(text)) return { id: 'thanks', also: [] };
      return { id: 'unknown', also: [] };
    }
    return { id: scored[0].id, also: scored.slice(1, 3).filter(function (x) { return x.s >= 3; }).map(function (x) { return x.id; }) };
  }
  /* the answer that applies today (offers and dates change) */
  function variant(item, now, offerOpen) {
    for (var i = 0; i < item.a.length; i++) {
      var v = item.a[i];
      if (v.until && now > Date.parse(v.until + '+05:30')) continue;
      if (v.offer !== undefined && v.offer !== offerOpen) continue;
      return v;
    }
    return item.a[item.a.length - 1];
  }

  /* phone numbers, UTR and account numbers, emails and UPI ids never go to the AI */
  function isPrivate(q) { return /\d(?:[\s-]?\d){7,}/.test(q) || /@/.test(q); }
  /* Google's free tier may not be offered to users in Europe, the UK or Switzerland */
  function regionOk(tz) { return !!tz && !/^(Europe\/|Arctic\/|Atlantic\/(Reykjavik|Canary|Azores|Madeira|Faroe)|Asia\/(Nicosia|Famagusta))/.test(tz); }
  var AI_URL = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;

  if (typeof module !== 'undefined' && module.exports) { module.exports = { norm: norm, pick: pick, variant: variant, isPrivate: isPrivate, regionOk: regionOk }; return; }

  /* ---------- screen ---------- */
  var D = null, MSG = [{ id: 'hello', q: '', also: [] }], OPEN = false, PUSHED = false, GO = '', OFFERED = false;
  var LANG = 'te';
  try { if (localStorage.getItem('bmvs_ag_lang') === 'en') LANG = 'en'; } catch (_) {}

  var C = function () { return window.bmvsCtx || {}; };
  var el = function (id) { return document.getElementById(id); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var isPlay = function () { try { return !!(window.isPlay && window.isPlay()); } catch (_) { return false; } };
  var offerOpen = function () { try { var o = C().offerOpen; if (o !== undefined) return !!o; } catch (_) {} return Date.now() <= Date.parse('2027-01-08T23:59:59+05:30'); };
  var item = function (id) { return D.items.filter(function (x) { return x.id === id; })[0]; };
  /* signed in but not a member yet: no member-only directions, show how to join */
  var isGuest = function () { try { return C().member === false; } catch (_) { return false; } };
  var GUEST_GO = ['mem', 'pay', 'about', 'consult', 'svc'];
  function forGuest(list) {
    if (!isGuest()) return list;
    var out = list.filter(function (b) { return b.wa || GUEST_GO.indexOf(b.go) >= 0; });
    if (out.length < list.length && !out.some(function (b) { return b.go === 'mem' || b.go === 'pay'; })) out.unshift({ go: 'mem', label: 'Open Membership' });
    return out;
  }

  /* ---------- AI answers ---------- */
  var user = function () { try { return firebase.auth().currentUser; } catch (_) { return null; } };
  var consent = function () { try { return localStorage.getItem('bmvs_ag_ai') || ''; } catch (_) { return ''; } };
  var setConsent = function (v) { try { localStorage.setItem('bmvs_ag_ai', v); } catch (_) {} };
  function aiCan() {
    var tz = '', age = 0;
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (_) {}
    try { age = +C().age || 0; } catch (_) {}
    return !!(D && D.ai && AI_URL.test(D.ai.url || '') && regionOk(tz) && !isPlay() && !(age && age < 18) && user());
  }
  /* sends only the question, the language and the sign-in token (used to limit misuse, not sent to Google) */
  function askAI(m) {
    var ctl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 30000);
    user().getIdToken().then(function (t) {
      return fetch(D.ai.url, { method: 'post', body: JSON.stringify({ idToken: t, q: (isGuest() ? '(Not a BMVS member yet) ' : '') + m.q, lang: TE.test(m.q) ? 'te' : LANG, offer: offerOpen() }), signal: ctl ? ctl.signal : undefined });
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.ok && j.a) m.ai = String(j.a);
      else if (j && (j.why === 'limit' || j.why === 'quota')) m.note = 'AI limit reached for now. This is the list answer.';
      else m.note = 'AI did not answer. This is the list answer.';
    }).catch(function () { m.note = 'AI did not answer. This is the list answer.'; })
      .then(function () { clearTimeout(timer); m.wait = false; draw(true); });
  }
  function offerCard() {
    return '<div class="agm"><b>AI answers</b>\nIf you turn this on, the question you type goes to Google Gemini (free service). Google may read and use it. Do not type names, phone numbers, health or payment details. AI answers can be wrong.' +
      '<div class="agbs"><button type="button" class="agb" data-agai="yes">I am 18+ · Use AI</button><button type="button" class="agb alt" data-agai="no">No, keep list answers</button></div></div>';
  }
  function footer() {
    var n = el('agN');
    if (!aiCan() || !consent()) { n.hidden = true; return; }
    var on = consent() === 'yes';
    n.hidden = false;
    n.innerHTML = '<span>' + (on ? 'AI by Google Gemini. No personal or payment details.' : 'AI answers are off.') + '</span>' +
      '<button type="button" data-agai="' + (on ? 'no' : 'yes') + '">' + (on ? 'Turn off' : 'I am 18+ · Turn on') + '</button>';
  }

  function greeting() {
    var h = new Date(Date.now() + 19800000).getUTCHours(), name = '';
    try { name = String(C().name || '').trim().split(' ')[0]; } catch (_) {}
    return (h < 12 ? 'Great Morning' : h < 17 ? 'Great Afternoon' : 'Great Evening') + (name ? ', ' + name : '') + '! 🙏';
  }
  function button(b, q) {
    if (b.wa) {
      var t = 'Namaste, BMVS app question: ' + (q || '');
      return '<a class="agb wa" href="https://wa.me/' + esc(D.wa) + '?text=' + encodeURIComponent(t) + '" target="_blank" rel="noopener">💬 ' + esc(b.label) + '</a>';
    }
    if (isPlay() && (b.go === 'mem' || b.go === 'pay' || b.go === 'consult')) return '';
    return '<button type="button" class="agb" data-aggo="' + esc(b.go) + '">' + esc(b.label) + '</button>';
  }
  /* a question typed in Telugu gets a Telugu answer; otherwise the chosen language */
  function answer(m) {
    var lang = TE.test(m.q) ? 'te' : LANG, text = '', btn = '';
    if (m.offer) return consent() ? '' : offerCard();
    if (m.wait) return '<div class="agm">Thinking…</div>';
    if (m.ai) {
      var at = m.id !== 'unknown' && item(m.id);
      btn = at ? forGuest(at.b).map(function (b) { return button(b, m.q); }).join('') : button({ wa: true, label: 'Ask on WhatsApp' }, m.q);
      return '<div class="agm">' + esc(m.ai) + '<span class="agt">AI answer · can be wrong</span><div class="agbs">' + btn + '</div></div>';
    }
    if (m.id === 'care') text = D.care[lang];
    else if (m.id === 'hello') text = greeting() + '\n' + ((isGuest() && D.helloNew) || D.hello)[lang];
    else if (m.id === 'thanks') text = '🙏';
    else if (m.id === 'unknown') { text = D.unknown[lang]; btn = button({ wa: true, label: 'Ask on WhatsApp' }, m.q); }
    else {
      var it = item(m.id);
      text = variant(it, Date.now(), offerOpen())[lang];
      var list = forGuest(it.b);
      if (isGuest() && it.guest && !isPlay()) { text = it.guest[lang]; list = [{ go: 'mem', label: 'Open Membership' }]; }
      /* the Play Store app shows no prices and no payment links */
      if (isPlay() && it.play) { text = it.play[lang]; list = list.filter(function (b) { return b.go !== 'consult' && !b.wa; }); }
      else if (isPlay()) {
        text = it.pay ? '' : window.playStrip(text);
        if (!text) { text = D.playPay[lang]; list = [{ go: 'me', label: 'Open Warrior ID' }]; }
      }
      btn = list.map(function (b) { return button(b, m.q); }).join('');
      btn += (m.also || []).map(function (id) {
        var o = item(id);
        return isPlay() && o.pay ? '' : '<button type="button" class="agb alt" data-agq="' + esc(id) + '">' + esc(o.q) + ' ?</button>';
      }).join('');
    }
    return '<div class="agm">' + esc(text) + (m.note ? '<span class="agt">' + esc(m.note) + '</span>' : '') + (btn ? '<div class="agbs">' + btn + '</div>' : '') + '</div>';
  }
  function draw(toEnd) {
    var box = el('agLog');
    if (!box || !D) return;
    box.innerHTML = MSG.map(function (m) { return (m.me ? '<div class="agu">' + esc(m.me) + '</div>' : answer(m)); }).join('');
    el('agQ').innerHTML = ((isGuest() && D.quickNew) || D.quick).filter(function (id) { return !(isPlay() && item(id).pay); })
      .map(function (id) { return '<button type="button" class="agc" data-agq="' + esc(id) + '">' + esc(item(id).q) + '</button>'; }).join('');
    ['te', 'en'].forEach(function (l) { el('ag_' + l).setAttribute('aria-pressed', String(LANG === l)); });
    footer();
    if (toEnd) {
      var mine = box.querySelectorAll('.agu');
      box.scrollTop = mine.length ? Math.max(0, mine[mine.length - 1].offsetTop - box.offsetTop - 8) : 0;
    }
  }
  /* one place for every question; quick chips always give the list answer */
  function respond(q, id) {
    var r = id ? { id: id, also: [] } : pick(D, q);
    var m = { id: r.id, q: q, also: r.also };
    var forAI = !id && aiCan() && ['care', 'hello', 'thanks', 'who'].indexOf(r.id) < 0;
    MSG.push({ me: q }, m);
    if (forAI && isPrivate(q)) m.note = 'Not sent to AI: it looks like it has personal or payment details.';
    else if (forAI && consent() === 'yes') { m.wait = true; askAI(m); }
    else if (forAI && !consent() && !OFFERED) { OFFERED = true; MSG.push({ offer: true, q: q, of: m }); }
    if (MSG.length > 61) MSG.splice(1, MSG.length - 61);
    draw(true);
  }
  function chooseAI(v) {
    setConsent(v);
    var card = MSG.filter(function (x) { return x.offer; })[0];
    MSG = MSG.filter(function (x) { return !x.offer; });
    /* the question that brought up the offer is answered again by the AI */
    if (v === 'yes' && card && aiCan()) { card.of.wait = true; askAI(card.of); }
    draw(false);
  }

  function load() {
    if (D) { draw(true); return; }
    el('agLog').innerHTML = '<div class="agm">Loading…</div>';
    fetch('data/agent.json?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (j) { D = j; draw(true); })
      .catch(function () { el('agLog').innerHTML = '<div class="agm">Could not load. Close and open again.</div>'; });
  }
  function show() {
    if (OPEN) return;
    OPEN = true;
    el('agP').hidden = false;
    el('agFab').hidden = true;
    try { history.pushState(history.state, ''); PUSHED = true; } catch (_) { PUSHED = false; }
    load();
  }
  function hide() {
    OPEN = false;
    el('agP').hidden = true;
    el('agFab').hidden = false;
    PUSHED = false;
  }
  /* the app's own click handler moves to the screen named in data-go */
  function navigate(v) {
    var b = document.createElement('button');
    b.setAttribute('data-go', v);
    b.style.display = 'none';
    document.body.appendChild(b);
    b.click();
    setTimeout(function () { b.remove(); }, 1000);
  }
  function close(then) {
    GO = then || '';
    if (PUSHED) { history.back(); return; }
    hide();
    if (GO) navigate(GO);
    GO = '';
  }
  /* registered before the app's own back handler, so Back only closes the agent */
  addEventListener('popstate', function (ev) {
    if (!OPEN) return;
    ev.stopImmediatePropagation();
    var v = GO;
    GO = '';
    hide();
    if (v) navigate(v);
  });

  function start() {
    var s = document.createElement('style');
    s.textContent =
      '#agFab{position:fixed;right:12px;bottom:calc(72px + env(safe-area-inset-bottom));z-index:35;min-height:48px;padding:0 16px;border-radius:999px;background:#0F3D91;color:#fff;border:2px solid #D4AF37;font:700 14px Montserrat,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.3);cursor:pointer}' +
      '@media(min-width:900px){#agFab{bottom:20px;right:20px}}' +
      '#agFab[hidden],#agP[hidden]{display:none!important}' +
      '#agP{position:fixed;inset:0;z-index:65;display:flex;flex-direction:column;background:var(--bg,#f6f7fb);color:var(--ink,#121a2b)}' +
      '@media(min-width:700px){#agP{inset:auto 20px 20px auto;width:400px;height:min(620px,calc(100vh - 40px));border:2px solid #D4AF37;border-radius:16px;overflow:hidden;box-shadow:0 10px 30px rgba(0,0,0,.35)}}' +
      '.agh{display:flex;align-items:center;gap:8px;padding:10px 12px;background:#0F3D91;color:#fff;border-bottom:3px solid #D4AF37}' +
      '.agh b{flex:1;font:800 17px Montserrat,sans-serif}' +
      '.agh button{min-height:36px;min-width:36px;padding:0 10px;border-radius:8px;border:1px solid rgba(255,255,255,.5);background:none;color:#fff;font:700 12px Montserrat,sans-serif;cursor:pointer}' +
      '.agh button[aria-pressed=true]{background:#D4AF37;border-color:#D4AF37;color:#1a1400}' +
      '#agLog{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px}' +
      '.agm,.agu{max-width:88%;padding:10px 12px;border-radius:14px;white-space:pre-line;font-size:15px;line-height:1.55;overflow-wrap:anywhere}' +
      '.agm{align-self:flex-start;background:var(--card,#fff);border:1px solid var(--line,#dfe3ee)}' +
      '.agu{align-self:flex-end;background:#0F3D91;color:#fff}' +
      '.agbs{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;white-space:normal}' +
      '.agb{display:inline-flex;align-items:center;min-height:40px;padding:0 12px;border-radius:10px;border:1px solid #D4AF37;background:#0F3D91;color:#fff;font:700 13px Montserrat,sans-serif;text-decoration:none;cursor:pointer}' +
      '.agb.wa{background:#1d7a46}' +
      '.agb.alt,.agc{background:var(--card,#fff);color:var(--ink,#121a2b)}' +
      '#agQ{display:flex;gap:6px;overflow-x:auto;padding:6px 12px;flex:none}' +
      '.agc{flex:none;min-height:38px;padding:0 12px;border-radius:999px;border:1px solid #D4AF37;font:600 13px Inter,sans-serif;cursor:pointer}' +
      '.agt{display:block;margin-top:6px;font-size:12px;opacity:.7}' +
      '#agN{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:4px 12px;font-size:12px;border-top:1px solid var(--line,#dfe3ee)}' +
      '#agN[hidden]{display:none}' +
      '#agN button{flex:none;min-height:32px;padding:0 10px;border-radius:8px;border:1px solid #D4AF37;background:var(--card,#fff);color:inherit;font:700 12px Montserrat,sans-serif;cursor:pointer}' +
      '#agF{display:flex;gap:8px;padding:8px 12px calc(10px + env(safe-area-inset-bottom));border-top:1px solid var(--line,#dfe3ee)}' +
      '#agI{flex:1;min-width:0;min-height:44px;padding:0 12px;border-radius:10px;border:1px solid var(--line,#dfe3ee);background:var(--card,#fff);color:inherit;font:16px Inter,"Noto Sans Telugu",sans-serif}' +
      '#agF button{min-height:44px;padding:0 16px;border-radius:10px;border:2px solid #D4AF37;background:#0F3D91;color:#fff;font:700 14px Montserrat,sans-serif;cursor:pointer}';
    document.head.appendChild(s);

    var fab = document.createElement('button');
    fab.id = 'agFab';
    fab.type = 'button';
    fab.textContent = '💬 BMVS AI Agent';
    var p = document.createElement('div');
    p.id = 'agP';
    p.hidden = true;
    p.setAttribute('role', 'dialog');
    p.setAttribute('aria-label', 'BMVS AI Agent');
    p.innerHTML = '<div class="agh"><b>BMVS AI Agent</b>' +
      '<button type="button" id="ag_te" data-aglang="te">Telugu</button>' +
      '<button type="button" id="ag_en" data-aglang="en">English</button>' +
      '<button type="button" id="agX" aria-label="Close">✕</button></div>' +
      '<div id="agLog" aria-live="polite"></div><div id="agQ"></div><div id="agN" hidden></div>' +
      '<form id="agF" autocomplete="off"><input id="agI" maxlength="200" placeholder="Type your question" aria-label="Type your question" enterkeyhint="send"><button type="submit">Send</button></form>';
    document.body.appendChild(fab);
    document.body.appendChild(p);

    fab.addEventListener('click', show);
    el('agF').addEventListener('submit', function (e) {
      e.preventDefault();
      var q = el('agI').value.trim();
      if (!q || !D) return;
      el('agI').value = '';
      respond(q);
    });
    p.addEventListener('click', function (e) {
      var t = e.target.closest('button');
      if (!t) return;
      if (t.id === 'agX') return close();
      if (t.dataset.agai) return chooseAI(t.dataset.agai);
      if (t.dataset.aggo) return close(t.dataset.aggo);
      if (t.dataset.aglang) {
        LANG = t.dataset.aglang;
        try { localStorage.setItem('bmvs_ag_lang', LANG); } catch (_) {}
        return draw(false);
      }
      if (t.dataset.agq && D) respond(item(t.dataset.agq).q, t.dataset.agq);
    });
    addEventListener('keydown', function (e) { if (e.key === 'Escape' && OPEN) close(); });
    /* “Ask BMVS AI Agent” buttons on the app's own screens */
    document.addEventListener('click', function (e) { if (e.target && e.target.closest && e.target.closest('[data-agopen]')) show(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
