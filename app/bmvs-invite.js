/* WhatsApp enquiry invitation for new BMVS Academy enquiries (29 Dec 2026). Founder only.
   The Zoom link, Meeting ID and passcode are NOT in this file (the repository is public): they come
   from config/zoom, which the app already loads for signed-in members. The editable fields are saved in
   recm/invite (Founder only). */
(function () {
  'use strict';
  var TPL = '🙏 {greeting}! Welcome to BMVS.\n\n' +
    'BMVS (Brahma Muhurtham Vijethala Samooham) is a Telugu community that builds discipline, clarity and focus with daily 4 AM meditation and 8 PM live sessions.\n\n' +
    '{invite}\n\n' +
    '🗓 Date: {date}\n⏰ Time: {time} IST\n🎤 Guest speaker: {speaker}\n📌 Topic: {topic}\n\n' +
    '🔗 Join Zoom: {zoom}\nMeeting ID: {meeting_id}\nPasscode: {passcode}\n\n' +
    'These Zoom details are for you. Please do not post them publicly.\n\n' +
    'Discipline Decides Destiny\nPavan Chary, Founder & Mentor, BMVS';
  var LINE = 'You are invited to join our free 8 PM live session.';
  var D = null;

  var e = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var el = function (id) { return document.getElementById(id); };
  var C = function () { return window.bmvsCtx || {}; };
  var say = function (m) { try { C().toast(m); } catch (_) { alert(m); } };
  var isOwner = function () { try { return !!C().owner; } catch (_) { return false; } };
  var ist = function () { return new Date(Date.now() + 19800000); };
  var today = function () { return ist().toISOString().slice(0, 10); };
  var zoom = function () { try { var z = C().zoom; return { url: z.url || '', mid: z.mid || '', pass: z.pass || '' }; } catch (_) { return { url: '', mid: '', pass: '' }; } };
  var ref = function () { return firebase.firestore().collection('recm').doc('invite'); };

  function dateText(s) { var d = new Date(s + 'T00:00:00Z'); return isNaN(d) ? '' : d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); }
  function timeText(s) { var m = /^(\d\d):(\d\d)$/.exec(s || ''); if (!m) return ''; var h = +m[1]; return (h % 12 || 12) + ':' + m[2] + (h < 12 ? ' AM' : ' PM'); }
  function greeting() { var h = ist().getUTCHours(); return h < 12 ? 'Great Morning' : h < 17 ? 'Great Afternoon' : 'Great Evening'; }
  function message(d) {
    var z = zoom(), v = { greeting: greeting(), invite: d.line.trim(), date: dateText(d.date), time: timeText(d.time), speaker: d.speaker.trim(), topic: d.topic.trim(), zoom: z.url, meeting_id: z.mid, passcode: z.pass };
    return d.tpl.split('\n').filter(function (l) {            // a line whose detail is empty is left out
      var k = l.match(/\{(\w+)\}/g) || [];
      return k.every(function (x) { var n = x.slice(1, -1); return !(n in v) || v[n]; });
    }).join('\n').replace(/\{(\w+)\}/g, function (m, n) { return n in v ? v[n] : m; }).replace(/\n{3,}/g, '\n\n').trim();
  }
  function missing() { var z = zoom(); return [!z.url && 'join link', !z.mid && 'Meeting ID', !z.pass && 'passcode'].filter(Boolean); }

  function read() {
    ['date', 'time', 'speaker', 'topic', 'line', 'tpl'].forEach(function (k) { var x = el('inv_' + k); if (x) D[k] = x.value; });
  }
  function preview() {
    var p = el('invPrev'); if (!p) return;
    var m = missing();
    p.textContent = message(D);
    el('invWarn').textContent = m.length ? 'Zoom ' + m.join(', ') + ' missing. Fill the “Zoom link (members only)” card in the Founder tab and save, then copy.' : '';
    el('invCopy').disabled = !!m.length;
  }
  function field(k, label, type, max) { return '<label class="f">' + label + '<input id="inv_' + k + '" type="' + type + '" value="' + e(D[k]) + '"' + (max ? ' maxlength="' + max + '"' : '') + '></label>'; }
  function paint() {
    var z = el('invov'); if (!z) return;
    z.innerHTML = '<div style="position:sticky;top:0;display:flex;gap:8px;align-items:center;padding:10px 12px;background:var(--card);border-bottom:2px solid var(--bmvs-gold)"><b style="flex:1;font-size:18px">✉️ Enquiry Invite</b><button class="btn g" data-inv="close">✕ Close</button></div>' +
      '<div style="max-width:720px;margin:0 auto;padding:10px 12px 40px"><div class="card">' + field('date', 'Date', 'date') + field('time', 'Session time (IST)', 'time') + field('speaker', 'Guest speaker (leave empty if none)', 'text', 100) + field('topic', 'Topic', 'text', 150) + field('line', 'Invitation line', 'text', 200) +
      '<details><summary class="btn g" style="display:inline-block;cursor:pointer">Edit full template</summary><textarea id="inv_tpl" rows="16" maxlength="3000" style="width:100%;margin-top:6px">' + e(D.tpl) + '</textarea><button class="btn g" data-inv="reset">Reset template</button></details></div>' +
      '<div class="card"><h3 class="m" style="margin-top:0">Message preview</h3><p id="invWarn" style="color:#b00020;margin:4px 0"></p><pre id="invPrev" style="white-space:pre-wrap;word-break:break-word;font:inherit;border:1px solid var(--line);border-radius:10px;padding:10px"></pre>' +
      '<button class="btn" id="invCopy" data-inv="copy" style="width:100%;font-size:17px">📋 Copy message</button><p class="mut" style="font-size:13px">Paste it in the WhatsApp chat of the person who enquired. The passcode is private: do not post it in public.</p></div></div>';
    preview();
  }
  function open() {
    if (!isOwner()) return;
    D = { date: today(), time: '20:00', speaker: '', topic: '', line: LINE, tpl: TPL };
    var z = document.createElement('div'); z.id = 'invov'; z.setAttribute('role', 'dialog'); z.setAttribute('aria-modal', 'true'); z.setAttribute('aria-label', 'Enquiry Invite');
    z.style.cssText = 'position:fixed;inset:0;z-index:80;background:var(--bg);color:var(--ink);overflow-y:auto';
    document.body.appendChild(z); document.body.style.overflow = 'hidden';
    try { history.pushState(history.state, ''); } catch (_) {}
    var cur = D; paint();
    ref().get().then(function (s) {
      if (D !== cur || !s.exists || !el('invov') || cur.touched) return;
      var x = s.data();
      if (x.tpl) D.tpl = x.tpl;
      if (typeof x.line === 'string') D.line = x.line;
      if (x.date >= today()) { D.date = x.date; D.time = x.time || D.time; D.speaker = x.speaker || ''; D.topic = x.topic || ''; }   // an old event's date, speaker and topic are not reused
      paint();
    }).catch(function () {});
  }
  function close() { var z = el('invov'); if (z) z.remove(); document.body.style.overflow = ''; D = null; }
  addEventListener('popstate', function (ev) { if (!el('invov')) return; ev.stopImmediatePropagation(); close(); });
  document.addEventListener('input', function (ev) { if (D && ev.target.id && ev.target.id.indexOf('inv_') === 0) { D.touched = true; read(); preview(); } });
  document.addEventListener('click', function (ev) {
    var t = ev.target && ev.target.closest ? ev.target.closest('[data-inv]') : null; if (!t) return;
    var a = t.dataset.inv;
    if (a === 'open') return open();
    if (!D) return;
    if (a === 'close') return close();
    if (a === 'reset') { read(); D.tpl = TPL; D.line = LINE; D.touched = true; return paint(); }
    if (a === 'copy') {
      read(); if (missing().length) return;
      var text = message(D);
      var fail = function () { try { C().showCopy(text); } catch (_) { window.prompt('Copy this text', text); } };
      try { navigator.clipboard.writeText(text).then(function () { say('Copied ✅ Paste it in WhatsApp'); }, fail); } catch (_) { fail(); }
      ref().set({ date: D.date, time: D.time, speaker: D.speaker, topic: D.topic, line: D.line, tpl: D.tpl, at: Date.now() }).catch(function () {});
    }
  });

  window.bmvsInvite = { founderButton: function () { return isOwner() ? '<button class="btn g" data-inv="open" style="width:100%;margin:0 0 8px;font-size:17px">✉️ Enquiry Invite (WhatsApp)</button>' : ''; }, message: message, template: TPL };
})();
