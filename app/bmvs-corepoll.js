/* 30 Dec 2026: Pavan - poll under the Core Committee announcement for anyone who has not voted in the
   WhatsApp group poll. Final selection 30 Dec, 8:00 PM IST. The answer is kept on the member's own record
   (warriors/{uid}.corePoll), readable only by that member and the Founder, so no new database rules are needed.
   Reads the app through window.bmvsCtx (set in index.html). */
(function () {
  'use strict';
  var END = Date.parse('2026-12-30T20:00:00+05:30');
  var C = function () { return window.bmvsCtx || {}; };
  var e = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var tm = function (t) { return t ? new Date(+t).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''; };
  var say = function (m) { try { C().toast(m); } catch (_) { alert(m); } };
  var busy = false, F = { rows: null, loading: false, err: '' };   // Founder's answer list

  function load() {
    if (F.loading) return;
    F.loading = true; F.err = '';
    firebase.firestore().collection('warriors').where('corePoll.at', '>', 0).orderBy('corePoll.at').limit(500).get().then(function (s) {
      F.rows = s.docs.map(function (d) { var x = d.data() || {}; return { id: d.id, name: String(x.name || 'Member'), at: (x.corePoll || {}).at, yes: !!(x.corePoll || {}).yes }; }).filter(function (r) { return r.yes; });
      F.loading = false; C().render();
    }).catch(function () { F.loading = false; F.rows = []; F.err = 'The list did not load. Tap Refresh.'; C().render(); });
  }

  function founderPart() {
    if (F.rows === null && !F.loading) setTimeout(load, 0);
    var wid = C().wid || {};
    var list = (F.rows || []).map(function (r, i) {
      return '<div style="display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid var(--line)"><span>' + (i + 1) + '. ' + e(r.name) + (wid[r.id] ? ' <span class="mut" style="font-size:11px">' + e(wid[r.id]) + '</span>' : '') + '</span><span class="mut" style="flex:none;font-size:13px">' + e(tm(r.at)) + (r.at > END ? ' · late' : '') + '</span></div>';
    }).join('');
    return '<div style="margin-top:12px;border-top:2px solid var(--bmvs-gold);padding-top:8px"><b>👑 Founder · answers in the app: ' + (F.rows ? F.rows.length : '…') + '</b>' +
      (F.err ? '<p class="mut" style="margin:6px 0">' + e(F.err) + '</p>' : '') + list +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><button class="btn g" data-cp="reload">↻ Refresh</button><button class="btn g" data-cp="copy">📋 Copy names</button></div></div>';
  }

  function card() {
    var me = C().me || '';
    if (!me || !window.firebase) return '';
    var mine = C().corePoll, yes = !!(mine && mine.yes), open = Date.now() <= END, own = !!C().owner, body = '';
    if (!own) {
      if (yes) body = '<p style="margin:8px 0;font-weight:800">✅ Recorded: you want to be in the Core Committee.</p>' + (open ? '<button class="btn g" data-cp="no" style="width:100%">Withdraw my answer</button>' : '');
      else if (open) body = '<button class="btn" data-cp="yes" style="width:100%;font-size:17px;margin-top:8px">✋ I want to be in the Core Committee</button>';
      else body = '<p class="mut" style="margin:8px 0">This poll closed at 8:00 PM IST on 30 Dec.</p>';
    }
    return '<div class="card" id="corePoll" style="border:3px solid var(--bmvs-gold)"><span class="lv">🗳 POLL</span><h3 class="m" style="margin:6px 0 4px">Core Committee · final selection</h3>' +
      '<p style="margin:0">Not voted in the WhatsApp group poll yet? Tell us here. Final selection today, 30 Dec, by 8:00 PM IST.</p>' + body + (own ? founderPart() : '') + '</div>';
  }

  function vote(on) {
    if (busy) return;
    var me = C().me || ''; if (!me) return;
    if (Date.now() > END) { say('This poll is closed'); C().render(); return; }
    var v = { yes: on, at: Date.now() }, old = C().corePoll || null;
    busy = true; C().setCorePoll(v); say('Saving…');
    firebase.firestore().doc('warriors/' + me).set({ corePoll: v }, { merge: true }).then(function () {
      busy = false; say(on ? 'Recorded ✅' : 'Answer withdrawn'); C().render();
    }).catch(function () { busy = false; C().setCorePoll(old); say('Not saved. Check your internet and try again.'); C().render(); });
  }

  document.addEventListener('click', function (ev) {
    var t = ev.target && ev.target.closest ? ev.target.closest('[data-cp]') : null; if (!t) return;
    var a = t.dataset.cp;
    if (a === 'yes') vote(true);
    else if (a === 'no') vote(false);
    else if (a === 'reload') { F.rows = null; C().render(); }
    else if (a === 'copy') { var txt = (F.rows || []).map(function (r, i) { return (i + 1) + '. ' + r.name; }).join('\n') || 'No answers yet.'; try { navigator.clipboard.writeText(txt).then(function () { say('Copied ✅'); }, function () { C().showCopy(txt); }); } catch (_) { C().showCopy(txt); } }
  });

  window.bmvsCorePoll = { card: card };
})();
