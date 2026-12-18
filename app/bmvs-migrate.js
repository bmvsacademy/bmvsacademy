/* BMVS members app: move members from the old Claude app (Founder only).
   Step 1: Founder downloads "Backup" JSON from the old app's Founder tab and uploads it here.
           Each old member is saved as legacy/{oldId} (Founder-only area).
   Step 2: When a member signs in to the new app with Google, the Founder links
           their old record to the new login with one tap. Their habits, payments,
           referrals, access, attendance and speaker/poll entries move to the new id. */
(function () {
  'use strict';
  var db = null;
  function fs() { return db || (db = firebase.firestore()); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function idsOf(v) { if (!v || typeof v !== 'object') return {}; return (v.ids && typeof v.ids === 'object') ? v.ids : v; }
  function clean(o) { return JSON.parse(JSON.stringify(o == null ? null : o)); }
  function normName(s) { return String(s || '').toLowerCase().replace(/[^a-zఀ-౿]/g, ''); }
  function digits(s) { return String(s || '').replace(/\D/g, '').slice(-10); }

  window.bmvsMigrateCard = function () {
    if (!document.body.classList.contains('bmvs-owner')) return '';
    return '<div class="card" style="border:2px solid var(--blue2)"><h3 class="m" style="margin-top:0">పాత app నుండి members ని కలపడం</h3>' +
      '<p class="mut" style="line-height:1.6">పాత Claude app లో Founder tab లో <b>⬇ Full member backup (JSON)</b> నొక్కి file save చేయండి. ఇక్కడ ఆ file upload చేయండి. ' +
      'తర్వాత ప్రతి member Google తో login అయ్యాక, వారి పాత record ని ఒక్క tap తో కలపండి.</p>' +
      '<button class="btn" type="button" onclick="bmvsMigrateOpen()">తెరవండి</button></div>';
  };

  var ov = null;
  function ensureOv() {
    if (ov) return ov;
    var st = document.createElement('style');
    st.textContent = '#bmvsMig{position:fixed;inset:0;z-index:9990;background:#f4f6fc;overflow:auto;font:14px Inter,"Noto Sans Telugu",sans-serif;color:#13204a}' +
      '#bmvsMig .w{max-width:640px;margin:0 auto;padding:16px 14px 80px}#bmvsMig h2{font:800 18px Montserrat,Inter,sans-serif;color:#0b1f5c;margin:6px 0 12px}' +
      '#bmvsMig .c{background:#fff;border-radius:14px;padding:14px;margin:12px 0;box-shadow:0 1px 4px rgba(0,0,0,.08)}' +
      '#bmvsMig .row{border-top:1px solid #e5e8f2;padding:10px 0}#bmvsMig .row:first-child{border-top:0}' +
      '#bmvsMig select,#bmvsMig input[type=file]{width:100%;padding:9px;border-radius:9px;border:1px solid #b9c2dd;margin:6px 0;font:14px Inter,sans-serif;box-sizing:border-box}' +
      '#bmvsMig button{background:#0b1f5c;color:#fff;border:0;border-radius:9px;padding:9px 14px;font:600 14px Inter,"Noto Sans Telugu",sans-serif;cursor:pointer}' +
      '#bmvsMig button.g{background:#d4af37;color:#0b1f5c}#bmvsMig button.x{background:#e5e8f2;color:#13204a}' +
      '#bmvsMig .mut{color:#5b6378;font-size:13px;line-height:1.5}#bmvsMig .ok{color:#1b7a3a;font-weight:600}#bmvsMig .er{color:#a12020}';
    document.head.appendChild(st);
    ov = document.createElement('div'); ov.id = 'bmvsMig'; ov.style.display = 'none';
    document.body.appendChild(ov);
    return ov;
  }
  window.bmvsMigrateOpen = function () { ensureOv().style.display = 'block'; draw(); };
  window.bmvsMigrateClose = function () { if (ov) ov.style.display = 'none'; };

  var parsed = null, msg = '';
  function draw() {
    ov.innerHTML = '<div class="w"><button class="x" onclick="bmvsMigrateClose()">← వెనక్కి</button>' +
      '<h2>పాత app members ని కలపడం</h2>' +
      '<div class="c"><b>① పాత app backup file upload</b><p class="mut">పాత app → Founder → ⬇ Full member backup (JSON) నొక్కి వచ్చిన .json file ఎంచుకోండి. ఈ file ఎవరికీ పంపకండి.</p>' +
      '<input type="file" id="bmvsMigFile" accept=".json,application/json"><div id="bmvsMigParse" class="mut">' + (msg || '') + '</div></div>' +
      '<div class="c"><b>② కలపాల్సిన members</b><div id="bmvsMigList" class="mut">Loading…</div></div>' +
      '<div class="c"><b>③ పాత UTRs ని UTR register లో పెట్టడం</b><p class="mut">కొత్త app లో ఒక UTR ఒక్కసారే నమోదు అవుతుంది. పాత చెల్లింపుల UTRs ని register లో పెడితే, ఎవరూ వాటిని మళ్ళీ వాడలేరు. ' +
      'ముందు <b>Check</b> నొక్కండి (ఏమీ save కాదు). Duplicate UTRs list చూసి, తర్వాత <b>Register లో పెట్టు</b> నొక్కండి. ఏ member చెల్లింపు నమోదూ మారదు, తొలగించబడదు.</p>' +
      '<button type="button" onclick="bmvsUtrBackfill(false)">Check</button> <button type="button" class="g" onclick="bmvsUtrBackfill(true)">Register లో పెట్టు</button>' +
      '<div id="bmvsUtrOut" class="mut" style="margin-top:8px"></div></div></div>';
    document.getElementById('bmvsMigFile').onchange = onFile;
    loadList();
  }

  function onFile(e) {
    var f = e.target.files && e.target.files[0]; if (!f) return;
    var out = document.getElementById('bmvsMigParse');
    var r = new FileReader();
    r.onload = function () {
      try {
        var B = JSON.parse(r.result);
        var W = B.warriors || {};
        if (!W || typeof W !== 'object' || !Object.keys(W).length) throw new Error('no members');
        parsed = B;
        var n = Object.keys(W).filter(function (k) { return W[k] && W[k].name; }).length;
        out.innerHTML = '<span class="ok">' + n + ' members దొరికారు.</span> ' + (B.taken ? 'Backup: ' + esc(String(B.taken).slice(0, 10)) : '') +
          '<br><button class="g" style="margin-top:8px" onclick="bmvsMigrateImport()">కొత్త app లో save చేయండి</button>';
      } catch (x) { parsed = null; out.innerHTML = '<span class="er">ఈ file పాత app backup లా లేదు. మళ్ళీ ఎంచుకోండి.</span>'; }
    };
    r.readAsText(f);
  }

  window.bmvsMigrateImport = function () {
    if (!parsed) return;
    var B = parsed, W = B.warriors || {}, V = B.vint || {}, R = B.vref || {}, S = B.speakers || {}, P = B.offlinepoll || {}, C = B.config || {};
    // Members with a profile name, plus anyone who recorded a payment claim without a name
    // (their payments and UTRs must not be lost; the name comes from the payment claim).
    var ids = Object.keys(W).filter(function (k) { return W[k] && typeof W[k] === 'object'; });   // every old record, even without a name
    Object.keys(V).forEach(function (k) { if (ids.indexOf(k) < 0 && V[k] && Array.isArray(V[k].pay) && V[k].pay.length) ids.push(k); });
    function payName(k) { var p = (V[k] && V[k].pay) || []; for (var i = p.length - 1; i >= 0; i--) if (p[i] && p[i].nm) return String(p[i].nm); return ''; }
    var out = document.getElementById('bmvsMigParse'); out.textContent = 'Save అవుతోంది…';
    fs().doc('config/idmap').get().then(function (ms) { var MAP = (ms.exists && ms.data().map) || {}; importWith(MAP); }).catch(function () { importWith({}); });
    function importWith(MAP) {
    var batch = fs().batch(), ops = 0, batches = [batch];
    function put(ref, data, opt) { if (ops >= 450) { batch = fs().batch(); batches.push(batch); ops = 0; } batch.set(ref, clean(data), opt || {}); ops++; }
    ids.forEach(function (id) {
      put(fs().doc('legacy/' + id), {
        name: String((W[id] || {}).name || payName(id) || ''), city: String((W[id] || {}).city || ''), mob: digits((V[id] || {}).mob),
        w: W[id] || { name: payName(id) }, vint: V[id] || null, vref: R[id] || null, sp: S[id] || null, op: P[id] || null,
        at: Date.now(), linked: MAP[id] || ''
      }, { merge: true });
    });
    put(fs().doc('config/legacymeta'), {
      access: idsOf(C.access), payok: idsOf(C.payok), attendance: (C.attendance && C.attendance.days) || C.attendance || {},
      speakerok: idsOf(C.speakerok), wid: C.wid || null, importedAt: Date.now(), count: ids.length
    });
    // Settings with no member ids can be copied as they are, only if the new app has none yet.
    var copies = [['offer', C.offer], ['founder', C.founder], ['offlinepoll', C.offlinepoll]];
    Promise.all(copies.map(function (p) { return fs().doc('config/' + p[0]).get(); }).concat([fs().doc('config/widmeta').get()])).then(function (snaps) {
      var ws = snaps.pop();
      snaps.forEach(function (s, i) { var v = copies[i][1]; if (!s.exists && v && typeof v === 'object' && Object.keys(v).length) put(fs().doc('config/' + copies[i][0]), v); });
      // Warrior IDs: keep every old number (keyed by the old id until the member is linked),
      // so the new app never gives the same BMVS-W number to anyone else.
      if (C.wid && C.wid.ids) {
        Object.keys(C.wid.ids).forEach(function (oid) {
          if (MAP[oid]) return;   // already linked: its Warrior ID lives on the new login
          put(fs().doc('members/' + oid), { acc: false, legacy: true, wid: C.wid.ids[oid], joined: (C.wid.dates || {})[oid] || '' }, { merge: true });
        });
        put(fs().doc('config/widmeta'), { next: Math.max(+C.wid.next || 0, +((ws.exists && ws.data().next) || 0)) });
      }
      return Promise.all(batches.map(function (b) { return b.commit(); }));
    }).then(function () {
      msg = '<span class="ok">✓ ' + ids.length + ' పాత members save అయ్యారు. ఇప్పుడు క్రింద కలపండి.</span>' +
        (C.wid && C.wid.ids ? ' <span class="ok">Warrior IDs ' + Object.keys(C.wid.ids).length + ' కూడా వచ్చాయి.</span>' : ' <span class="er">ఈ backup లో Warrior IDs లేవు. కొత్త backup తీసి మళ్ళీ upload చేయండి.</span>');
      parsed = null; draw();
    }).catch(function (x) { out.innerHTML = '<span class="er">Save కాలేదు: ' + esc(x && x.code || x) + '</span>'; });
    }
  };

  var CACHE = null;
  function loadList() {
    var box = document.getElementById('bmvsMigList');
    Promise.all([fs().collection('legacy').get(), fs().collection('users').get(), fs().doc('config/idmap').get()]).then(function (r) {
      var L = r[0].docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
      var U = r[1].docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
      var map = (r[2].exists && r[2].data().map) || {};
      var used = {}; Object.keys(map).forEach(function (o) { used[map[o]] = o; });
      CACHE = { L: L, U: U, map: map };
      // Collective meditation total: keep the minutes of old members who are not linked yet in one small doc
      var lmin = 0, ln = 0;
      L.forEach(function (l) { if (map[l.id]) return; var d = (l.w && l.w.d) || {}; Object.keys(d).forEach(function (k) { lmin += +((d[k] || {}).med) || 0; }); if (l.w && l.w.name) ln++; });
      fs().doc('config/legacymed').set({ min: 0, n: 0, at: Date.now() }).catch(function () {});   // old minutes now sit on their board cards
      legacyBoards(L, map).catch(function () {});
      // Close-the-old-app check: totals of everything saved from the old app backup
      var T = { rec: L.length, days: 0, min: 0, ticks: 0, mit: 0, pay: 0, ph: 0 };
      L.forEach(function (l) { var d = (l.w && l.w.d) || {}; if (l.w && l.w.ph) T.ph++; T.pay += ((l.vint && l.vint.pay) || []).length;
        Object.keys(d).forEach(function (k) { var x = d[k] || {}; T.days++; T.min += +x.med || 0; T.ticks += (x.h || []).filter(Boolean).length; T.mit += (x.mit || []).length; }); });
      var chk = '<div class="c" style="border:2px solid #0F3D91;margin:0 0 10px"><b>పాత app data check (కొత్త app లో save అయినవి)</b>' +
        '<div class="row">Members records: <b>' + T.rec + '</b> · అందరి tick రోజులు (మొత్తం): <b>' + T.days + '</b> · ధ్యాన నిమిషాలు: <b>' + Math.round(T.min) + '</b></div>' +
        '<div class="row">Habit ticks: <b>' + T.ticks + '</b> · MIT: <b>' + T.mit + '</b> · Payments: <b>' + T.pay + '</b> · Photos: <b>' + T.ph + '</b></div>' +
        '<div class="row">కలిశారు: <b>' + L.filter(function (l) { return map[l.id]; }).length + '</b> · ఇంకా కలపాలి: <b>' + L.filter(function (l) { return !map[l.id]; }).length + '</b></div></div>';
      if (!L.length) { box.innerHTML = 'ఇంకా పాత members లేరు. ముందు ① లో backup upload చేయండి.'; return; }
      var free = U.filter(function (u) { return !used[u.id]; });
      var todo = L.filter(function (l) { return !map[l.id]; }), done = L.filter(function (l) { return map[l.id]; });
      var h = '<p>' + todo.length + ' మంది కలపాలి · ' + done.length + ' మంది కలిశారు · కొత్త logins ' + U.length + '</p>';
      todo.sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); }).forEach(function (l) {
        var best = '';
        free.forEach(function (u) {
          if (best) return;
          if ((l.mob && digits(u.phone) === l.mob) || (normName(u.name) && normName(u.name) === normName(l.name))) best = u.id;
        });
        var days = Object.keys((l.w && l.w.d) || {}).length;
        var me = (firebase.auth().currentUser || {}).uid, hint = best && free.filter(function (u) { return u.id === best; })[0];
        // Nothing is pre-selected: the Founder always picks the login by hand (a wrong merge is hard to undo).
        h += '<div class="row"><b>' + esc(l.name) + '</b> <span class="mut">' + esc(l.city) + (l.mob ? ' · ' + esc(l.mob.slice(0, 2)) + '******' + esc(l.mob.slice(-2)) : '') + ' · ' + days + ' రోజుల record</span>' +
          '<select id="sel_' + esc(l.id) + '"><option value="">— కొత్త login ఎంచుకోండి —</option>' +
          free.map(function (u) { return '<option value="' + esc(u.id) + '">' + (u.id === me ? '⚠ మీ Founder login · ' : '') + esc((u.name || 'పేరు లేదు') + ' · ' + (u.email || u.phone || u.id.slice(0, 6))) + '</option>'; }).join('') +
          '</select>' + (hint ? '<div class="mut">సూచన (పేరు/phone match): ' + esc((hint.name || '') + ' · ' + (hint.email || '')) + '</div>' : '') + '<button onclick="bmvsMigrateLink(\'' + esc(l.id) + '\')">కలపండి</button> <span id="st_' + esc(l.id) + '" class="mut"></span></div>';
      });
      if (done.length) h += '<p style="margin-top:14px"><b>కలిసినవారు</b></p>' + done.map(function (l) {
        var u = U.filter(function (x) { return x.id === map[l.id]; })[0] || {};
        return '<div class="row ok">✓ ' + esc(l.name) + ' → ' + esc(u.email || u.name || map[l.id].slice(0, 6)) + '</div>';
      }).join('');
      if (!free.length && todo.length) h += '<p class="mut">ఇంకా ఎవరూ కొత్త app లో login అవ్వలేదు. Members Google తో login అయ్యాక ఇక్కడ కనిపిస్తారు.</p>';
      if (done.length) h = '<p><button class="g" onclick="bmvsResyncLinked()">ఇప్పటికే కలిపిన ' + done.length + ' మందికి పాత app తాజా data కలపండి</button> <button class="g" onclick="bmvsFixOldMinutes()">పాత minutes చూపించు</button> <span id="bmvsFixMin" class="mut"></span></p>' + h;
      box.innerHTML = chk + '<div id="bmvsPairs" class="mut"></div>' + h;
      PAIRS = [];
      findPairs(todo, free).then(function (ps) {
        PAIRS = ps; var pb = document.getElementById('bmvsPairs'); if (!pb) return;
        pb.innerHTML = ps.length ? '<div class="c" style="border:2px solid #d4af37;margin:0 0 10px"><b>Phone + పేరు match: ' + ps.length + ' మంది</b>' +
          ps.map(function (p) { return '<div class="row">' + esc(p.l.name) + ' → ' + esc((p.wn || p.u.name || '') + ' · ' + (p.u.email || '')) + '</div>'; }).join('') +
          '<button class="g" onclick="bmvsMigrateLinkAll()">అందరినీ కలపండి</button></div>' : '';
      }).catch(function () {});
    }).catch(function (x) { box.innerHTML = '<span class="er">Load కాలేదు: ' + esc(x && x.code || x) + '</span>'; });
  }

  function mergeWarrior(oldW, newW) {
    var o = clean(oldW) || {}, n = clean(newW) || {};
    var out = Object.assign({}, o);
    Object.keys(n).forEach(function (k) { if (k !== 'd' && n[k] !== '' && n[k] != null) out[k] = n[k]; });
    out.d = Object.assign({}, o.d || {}, n.d || {});
    out.rv = Object.assign({}, o.rv || {}, n.rv || {});
    out.at = Date.now();
    return out;
  }

  // Board card (Founder view, totals, leaderboard) is rebuilt from the member's full record,
  // so old meditation minutes and days show at once, not only after the member opens the app.
  // Board card built from a full record (profile + all days): totals, minutes and stats like the old app.
  function makeCard(w, d, old) {
    var dd = {}, mt = 0;
    Object.keys(d || {}).forEach(function (n) {
      var x = d[n]; if (!x || typeof x !== 'object') return;
      dd[n] = { h: Array.isArray(x.h) ? x.h : [], na: !!x.na, med: x.med || '',
        mit: (Array.isArray(x.mit) ? x.mit : []).filter(function (t) { return t && t.t; }).map(function (t) { return { t: '\u2022', d: !!t.d }; }) };
      mt += +x.med || 0;
    });
    var c = { name: String(w.name), city: String(w.city || ''), ref: String(w.ref || ''), start: w.start || '2025-10-06', d: dd,
      at: Math.max(0, (+w.at || Date.now()) - 1), mt: mt };   // 1 ms older, so the member's own app refreshes its stats on next open
    ['bv', 'j', 's41'].forEach(function (k) { if (w[k]) c[k] = w[k]; });
    if (typeof w.ph === 'string' && w.ph) c.ph = w.ph;
    var st = null;
    try { if (window.bmvsStats) st = window.bmvsStats(Object.assign({}, w, { d: clean(d || {}), dt: 0, st: null })); } catch (e) { st = null; }
    if (st) c.st = clean(st); else if (old && old.st) c.st = old.st;
    if (old && old.sk) c.sk = old.sk;
    return c;
  }
  function rebuildBoard(nu) {
    return window.claude.use('db').then(function (pdb) {
      return Promise.all([fs().doc('warriors/' + nu).get(), fs().collection('warriors/' + nu + '/days').get(), fs().doc('board/' + nu).get()]).then(function (r) {
        if (!r[0].exists) return false;
        var w = r[0].data() || {}, d = {}, old = r[2].exists ? (r[2].data() || {}) : {};
        if (!w.name) return false;
        r[1].docs.forEach(function (x) { Object.assign(d, (x.data() || {}).d || {}); });
        return pdb.doc('board/' + nu).set(makeCard(w, d, old)).then(function () { return true; });
      });
    });
  }
  // Old members who have not logged in to the new app yet still show on the Warriors board,
  // with their old days and minutes, under their old id until they are linked.
  function legacyBoards(L, map) {
    return window.claude.use('db').then(function (pdb) {
      var todo = L.filter(function (l) { return !map[l.id] && l.w && l.w.name && (!l.bd || l.bd < (l.at || 0)); });
      return Promise.all(todo.map(function (l) {
        return pdb.doc('board/' + l.id).set(makeCard(l.w, l.w.d || {}, {})).then(function () {
          return fs().doc('legacy/' + l.id).set({ bd: Date.now() }, { merge: true });
        }, function () {});
      }));
    });
  }
  // Re-sync: after a fresh old-app backup is uploaded in step 1, copy anything new from the old app
  // (new days, payments, attendance) into members who are already linked. A day already in the
  // new app is kept as it is (the member's newer entry wins); only missing days are added.
  function resyncOne(oldId, nu) {
    return Promise.all([fs().doc('legacy/' + oldId).get(), fs().collection('warriors/' + nu + '/days').get(), fs().doc('vint/' + nu).get(),
      fs().doc('config/legacymeta').get(), fs().doc('attend/' + nu).get(), fs().doc('config/attmeta').get()]).then(function (r) {
      if (!r[0].exists) return 0;
      var L = r[0].data() || {}, od = ((L.w || {}).d) || {}, cur = {}, chunks = {}, add = 0, b = fs().batch(), ops = 0;
      r[1].docs.forEach(function (x) { chunks[x.id] = Object.assign({}, (x.data() || {}).d || {}); Object.assign(cur, (x.data() || {}).d || {}); });
      Object.keys(od).forEach(function (n) { if (cur[n] == null && od[n] && typeof od[n] === 'object') { var k = String(Math.floor((+n) / 366)); (chunks[k] = chunks[k] || {})[n] = clean(od[n]); add++; } });
      if (add) Object.keys(chunks).forEach(function (k) { b.set(fs().doc('warriors/' + nu + '/days/' + k), { d: chunks[k] }); ops++; });
      if (add) { b.set(fs().doc('warriors/' + nu), { at: Date.now() }, { merge: true }); ops++; }
      if (L.vint && Array.isArray(L.vint.pay)) {
        var nv = r[2].exists ? (r[2].data() || {}) : {}, have = {}, pay = (nv.pay || []).slice();
        pay.forEach(function (p) { have[JSON.stringify([p && p.at, p && p.a, p && p.u])] = 1; });
        var more = L.vint.pay.filter(function (p) { return !have[JSON.stringify([p && p.at, p && p.a, p && p.u])]; });
        if (more.length) { b.set(fs().doc('vint/' + nu), { pay: pay.concat(clean(more)), at: Date.now() }, { merge: true }); ops++; add += more.length; }
      }
      var att = ((r[3].exists && r[3].data().attendance) || {}), my = Object.assign({}, (r[4].exists && r[4].data().days) || {}), held = ((r[5].exists && r[5].data().held) || []).slice(), na = 0;
      Object.keys(att).forEach(function (day) { var ids = att[day] || {}; if (Object.keys(ids).length && held.indexOf(+day) < 0) held.push(+day);
        if (ids[oldId] && !my[day]) { my[day] = true; na++; var up = {}; up[nu] = true; b.set(fs().doc('attendance/' + day), { n: +day, ids: up }, { merge: true }); ops++; } });
      if (na) { b.set(fs().doc('attend/' + nu), { days: my }); b.set(fs().doc('config/attmeta'), { held: held.sort(function (x, y) { return x - y; }) }); ops += 2; add += na; }
      if (!ops) return 0;
      return b.commit().then(function () { return rebuildBoard(nu).catch(function () {}); }).then(function () { return add; });
    });
  }
  window.bmvsResyncLinked = function () {
    var st = document.getElementById('bmvsFixMin'); if (st) st.textContent = 'పాత app తాజా data కలుపుతోంది…';
    var map = (CACHE && CACHE.map) || {}, ids = Object.keys(map), i = 0, tot = 0, ppl = 0;
    function next() {
      if (i >= ids.length) { if (st) st.innerHTML = '<span class="ok">\u2713 ' + ppl + ' మందికి ' + tot + ' కొత్త entries కలిశాయి.</span>'; return Promise.resolve(tot); }
      var o = ids[i++]; return resyncOne(o, map[o]).then(function (n) { if (n) { tot += n; ppl++; } }, function () {}).then(next);
    }
    return next();
  };
  window.bmvsFixOldMinutes = function () {
    var st = document.getElementById('bmvsFixMin'); if (st) st.textContent = 'సరిచేస్తోంది…';
    var ids = []; Object.keys((CACHE && CACHE.map) || {}).forEach(function (o) { var nu = CACHE.map[o]; if (nu && ids.indexOf(nu) < 0) ids.push(nu); });
    var ok = 0, i = 0;
    function next() {
      if (i >= ids.length) { if (st) st.innerHTML = '<span class="ok">\u2713 ' + ok + ' మంది పాత minutes/రోజులు board లో వచ్చాయి.</span>'; return Promise.resolve(ok); }
      var nu = ids[i++]; return rebuildBoard(nu).then(function (x) { if (x) ok++; }, function () {}).then(next);
    }
    return next();
  };

  window.bmvsMigrateLink = function (oldId, nuArg, quiet, allowSelf) {
    var sel = document.getElementById('sel_' + oldId), st = document.getElementById('st_' + oldId) || { set textContent(v) {}, set innerHTML(v) {} };
    var nu = nuArg || (sel && sel.value); if (!nu) { st.textContent = 'ముందు కొత్త login ఎంచుకోండి.'; return Promise.resolve(false); }
    var L = CACHE.L.filter(function (x) { return x.id === oldId; })[0]; if (!L || CACHE.map[oldId]) return Promise.resolve(false);
    var U = CACHE.U.filter(function (x) { return x.id === nu; })[0] || {};
    if (!quiet && !window.confirm(L.name + ' పాత record ని ' + (U.name || '') + ' (' + (U.email || 'ఈ login') + ') కి కలపాలా? ఇది తిరిగి మార్చడం కష్టం.')) return;
    if (!quiet) {} else if (nu === (firebase.auth().currentUser || {}).uid && !allowSelf) return Promise.resolve(false);
    if (!quiet && nu === (firebase.auth().currentUser || {}).uid && !window.confirm('⚠ ఇది మీ స్వంత Founder login. "' + L.name + '" మీ స్వంత పాత record అయితేనే OK నొక్కండి. వేరే member అయితే Cancel నొక్కండి.')) return;
    st.textContent = 'కలుపుతోంది…';
    var refs = ['warriors/' + nu, 'vint/' + nu, 'vref/' + nu, 'speakers/' + nu, 'offlinepoll/' + nu,
      'members/' + nu, 'payok/' + nu, 'attend/' + nu, 'config/speakerok', 'config/idmap', 'config/legacymeta', 'members/' + oldId, 'config/attmeta'];
    return Promise.all(refs.map(function (p) { return fs().doc(p).get(); }).concat([fs().collection('warriors/' + nu + '/days').get()])).then(function (s) {
      var g = function (i) { return s[i].exists ? s[i].data() : null; };
      var meta = g(10) || {}, daysSnap = s[13];
      var b = fs().batch();
      // profile + habit days (days go in yearly chunks)
      var cur = g(0) || {}, curDays = {};
      daysSnap.docs.forEach(function (x) { Object.assign(curDays, (x.data() || {}).d || {}); });
      var mw = mergeWarrior(L.w, Object.assign({}, cur, { d: Object.assign({}, cur.d || {}, curDays) }));
      var dd = mw.d || {}; delete mw.d;
      b.set(fs().doc('warriors/' + nu), mw);
      var groups = {};
      Object.keys(dd).forEach(function (n) { var k = String(Math.floor((+n) / 366)); (groups[k] = groups[k] || {})[n] = dd[n]; });
      Object.keys(groups).forEach(function (k) { b.set(fs().doc('warriors/' + nu + '/days/' + k), { d: groups[k] }); });
      if (L.vint) {
        var nv = g(1) || {}, ov2 = clean(L.vint), mv = Object.assign({}, ov2, nv);
        mv.pay = [].concat(ov2.pay || [], nv.pay || []);
        if (!mv.pay.length) delete mv.pay;
        mv.at = Date.now();
        b.set(fs().doc('vint/' + nu), mv);
      }
      if (L.vref) { var nr = g(2) || {}; b.set(fs().doc('vref/' + nu), { list: [].concat((L.vref.list || []), (nr.list || [])).slice(-50), at: Date.now() }); }
      if (L.sp && !g(3)) b.set(fs().doc('speakers/' + nu), clean(L.sp));
      if (L.op && !g(4)) b.set(fs().doc('offlinepoll/' + nu), Object.assign({ at: Date.now() }, clean(L.op)));
      // verified payments: keys were oldId_time
      var oldPay = meta.payok || {}, pk = Object.assign({}, (g(6) || {}).ids || {}), paid = false;
      Object.keys(oldPay).forEach(function (k) { if (k.indexOf(oldId + '_') === 0 && oldPay[k]) { pk[k.slice(oldId.length + 1)] = true; paid = true; } });
      if (paid) b.set(fs().doc('payok/' + nu), { ids: pk });
      // access + permanent Warrior ID (same number, same joining date)
      var om = g(11) || {}, nm = g(5) || {}, mem = { at: Date.now() };
      if ((meta.access || {})[oldId] || paid || nm.acc) mem.acc = true;
      var oldNo = om.wid || ((meta.wid || {}).ids || {})[oldId];
      if (oldNo) { mem.wid = oldNo; mem.joined = om.joined || ((meta.wid || {}).dates || {})[oldId] || nm.joined || ''; }
      b.set(fs().doc('members/' + nu), mem, { merge: true });
      if (s[11].exists) b.delete(fs().doc('members/' + oldId));
      // attendance: per-member copy + per-day lists
      var oldAtt = meta.attendance || {}, myDays = Object.assign({}, (g(7) || {}).days || {}), held = ((g(12) || {}).held || []).slice();
      Object.keys(oldAtt).forEach(function (day) {
        var ids = oldAtt[day] || {};
        if (Object.keys(ids).length && held.indexOf(+day) < 0) held.push(+day);
        if (ids[oldId]) { myDays[day] = true; var up = {}; up[nu] = true; b.set(fs().doc('attendance/' + day), { n: +day, ids: up }, { merge: true }); }
      });
      if (Object.keys(myDays).length) b.set(fs().doc('attend/' + nu), { days: myDays });
      b.set(fs().doc('config/attmeta'), { held: held.sort(function (x, y) { return x - y; }) });
      var sok = idsOf(g(8)); if ((meta.speakerok || {})[oldId] || sok[oldId]) { sok[nu] = true; delete sok[oldId]; b.set(fs().doc('config/speakerok'), { ids: sok }); }
      var map = (g(9) && g(9).map) || {}; map[oldId] = nu; b.set(fs().doc('config/idmap'), { map: map });
      b.set(fs().doc('legacy/' + oldId), { linked: nu, linkedAt: Date.now() }, { merge: true });
      b.delete(fs().doc('board/' + oldId));   // the old-id board card gives way to the member's own
      return b.commit().then(function () { return fixRefs(oldId, nu); }).then(function () { return fixUtrOwner(oldId, nu); })
        .then(function () { return rebuildBoard(nu).catch(function () {}); });
    }).then(function () { CACHE.map[oldId] = nu; st.innerHTML = '<span class="ok">✓ కలిశారు</span>'; if (!quiet) setTimeout(loadList, 600); return true; })
      .catch(function (x) { st.innerHTML = '<span class="er">కాలేదు: ' + esc(x && x.code || x) + '</span>'; return false; });
  };

  // ---------- One-tap linking: phone AND name both match (Pavan, 17 Dec) ----------
  // A pair is offered only when: the new login's phone (vint.mob or login phone) equals exactly one
  // unlinked old record's phone, that phone belongs to exactly one new login, and the names share a word.
  // The Founder sees the list and links them all with one tap; everything else stays for manual linking.
  // His own login is never in this list (he links his own old record by hand).
  function words(s) { return String(s || '').toLowerCase().split(/[^a-z\u0c00-\u0c7f]+/).filter(function (w) { return w.length >= 3; }); }
  function findPairs(todo, free) {
    var meU = (firebase.auth().currentUser || {}).uid;
    var lmob = {}; todo.forEach(function (l) { if (l.mob && l.mob.length === 10) (lmob[l.mob] = lmob[l.mob] || []).push(l); });
    var mobs = Object.keys(lmob); if (!mobs.length) return Promise.resolve([]);
    var chunks = []; for (var i = 0; i < mobs.length; i += 30) chunks.push(mobs.slice(i, i + 30));
    var freeIds = {}; free.forEach(function (u) { if (u.id !== meU) freeIds[u.id] = u; });
    return Promise.all(chunks.map(function (c) { return fs().collection('vint').where('mob', 'in', c).get(); })).then(function (rs) {
      var byMob = {};
      function add(m, uid) { m = digits(m); if (m.length !== 10 || !lmob[m] || !freeIds[uid]) return; (byMob[m] = byMob[m] || {})[uid] = 1; }
      rs.forEach(function (r) { r.docs.forEach(function (d) { add((d.data() || {}).mob, d.id); }); });
      free.forEach(function (u) { if (u.phone) add(u.phone, u.id); });
      var cands = [];
      Object.keys(byMob).forEach(function (m) { var us = Object.keys(byMob[m]); if (us.length === 1 && lmob[m].length === 1) cands.push({ l: lmob[m][0], u: freeIds[us[0]] }); });
      return Promise.all(cands.map(function (p) { return fs().doc('warriors/' + p.u.id).get().then(function (w) { p.wn = (w.exists && w.data().name) || ''; return p; }); }));
    }).then(function (cands) {
      return cands.filter(function (p) { var a = words(p.l.name), b = words(p.u.name + ' ' + p.wn); return a.some(function (w) { return b.indexOf(w) >= 0; }); });
    });
  }
  var PAIRS = [];
  window.bmvsMigrateLinkAll = function () {
    var box = document.getElementById('bmvsPairs'); if (!PAIRS.length || !box) return;
    if (!window.confirm(PAIRS.length + ' మందిని (phone + పేరు match) వాళ్ల కొత్త login కి కలపాలా? ఇది తిరిగి మార్చడం కష్టం.')) return;
    var list = PAIRS.slice(), ok = 0, i = 0;
    box.innerHTML = 'కలుపుతోంది… 0 / ' + list.length;
    (function next() {
      if (i >= list.length) { box.innerHTML = '<span class="ok">✓ ' + ok + ' / ' + list.length + ' మంది కలిశారు.</span>'; setTimeout(loadList, 800); return; }
      var p = list[i++];
      window.bmvsMigrateLink(p.l.id, p.u.id, true).then(function (r) { if (r) ok++; box.innerHTML = 'కలుపుతోంది… ' + i + ' / ' + list.length; next(); });
    })();
  };

  // ---------- Automatic linking (runs quietly in the Founder's app) ----------
  // When old members log in to the new app, their old record is linked automatically if it is safe:
  // the phone number matches exactly one old record and one new login, and the names share a word.
  // The Founder's own old record (his number, his name) goes to his own login. Unclear ones stay
  // in the Founder tab list for him. Reads only logins since the last run, so it stays cheap.
  var FOUNDER_MOB = '7794824135';
  function autoLink() {
    if (!window.claude || !window.firebase) return;
    window.claude.use('user').then(function (u) { return u.isOwner(); }).then(function (own) {
      if (!own) return;
      var k = 'bmvsAutoLinkAt', last = 0;
      try { last = +localStorage.getItem(k) || 0; } catch (e) {}
      if (Date.now() - last < 10 * 60000) return;
      var since = last ? last - 86400000 : 0, me = (firebase.auth().currentUser || {}).uid;
      return Promise.all([fs().collection('legacy').get(), since ? fs().collection('users').where('last', '>=', since).get() : fs().collection('users').get(), fs().doc('config/idmap').get()]).then(function (r) {
        var L = r[0].docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
        var U = r[1].docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
        var map = (r[2].exists && r[2].data().map) || {}, used = {};
        Object.keys(map).forEach(function (o) { used[map[o]] = o; });
        var todo = L.filter(function (l) { return !map[l.id]; });
        if (!todo.length) return;
        if (!U.some(function (u) { return u.id === me; })) U.push({ id: me });
        CACHE = { L: L, U: U, map: map };
        var jobs = [];
        if (!used[me]) {
          var mine = todo.filter(function (l) { return l.mob === FOUNDER_MOB && /pavan/i.test(String(l.name || '')); });
          if (mine.length === 1) jobs.push({ o: mine[0].id, n: me, self: true });
        }
        var free = U.filter(function (u) { return !used[u.id] && u.id !== me; });
        return findPairs(todo, free).then(function (ps) {
          ps.forEach(function (p) { if (!jobs.some(function (j) { return j.o === p.l.id || j.n === p.u.id; })) jobs.push({ o: p.l.id, n: p.u.id }); });
          var i = 0;
          function next() { if (i >= jobs.length) return Promise.resolve(); var j = jobs[i++]; return window.bmvsMigrateLink(j.o, j.n, true, !!j.self).catch(function () {}).then(next); }
          return next();
        });
      }).then(function () { try { localStorage.setItem(k, String(Date.now())); } catch (e) {}
      });
    }).catch(function (e) { window.BMVS_AUTOLINK_ERR = String(e && (e.code || e.message) || e); });
  }
  if (window.BMVS_AUTH && window.BMVS_AUTH.then) window.BMVS_AUTH.then(function () { setTimeout(autoLink, 6000); });
  window.bmvsAutoLink = function () { try { localStorage.removeItem('bmvsAutoLinkAt'); } catch (e) {} autoLink(); };

  // ---------- Global UTR register: historical UTRs (Founder only) ----------
  // Reads every old-app member (legacy/*), every vint/* and the current register, page by page,
  // builds the plan with bmvsUtrPlan.plan() and, only when write is true, creates the missing
  // utr/{UTR} documents. Existing register documents are never overwritten; claims never change.
  function pagesOf(col) {
    var out = [], P = 300;
    function next(last) {
      var q = fs().collection(col).orderBy(firebase.firestore.FieldPath.documentId()).limit(P);
      if (last) q = q.startAfter(last);
      return q.get().then(function (s) { s.docs.forEach(function (d) { out.push(d); }); return s.size === P ? next(s.docs[s.size - 1]) : out; });
    }
    return next(null);
  }
  var UTRRES = null;
  window.bmvsUtrBackfill = function (write) {
    var box = document.getElementById('bmvsUtrOut'); if (!box || !window.bmvsUtrPlan) return;
    if (write && !UTRRES) { box.innerHTML = '<span class="er">ముందు Check నొక్కండి.</span>'; return; }
    if (write && !window.confirm(UTRRES.toWrite.length + ' UTRs ని register లో పెట్టాలా?')) return;
    box.textContent = write ? 'Register లో పెడుతోంది…' : 'Check చేస్తోంది…';
    Promise.all([pagesOf('legacy'), pagesOf('vint'), pagesOf('utr')]).then(function (r) {
      var src = [], ex = {};
      r[0].forEach(function (d) { var x = d.data() || {}; if (x.vint && x.vint.pay) src.push({ owner: x.linked || ('legacy:' + d.id), label: x.name || d.id, src: 'legacy', pay: x.vint.pay }); });
      r[1].forEach(function (d) { var x = d.data() || {}; if (x.pay) src.push({ owner: d.id, label: d.id, src: 'vint', pay: x.pay }); });
      r[2].forEach(function (d) { ex[d.id] = d.data() || {}; });
      var res = window.bmvsUtrPlan.plan(src, ex);
      if (!write) { UTRRES = res; return res; }
      var w = res.toWrite.slice(), n = 0;
      function step() {
        if (!w.length) return res;
        var b = fs().batch();
        w.splice(0, 400).forEach(function (x) { b.set(fs().doc('utr/' + x.k), Object.assign({ src: 'backfill', bt: Date.now() }, x.doc)); n++; });
        return b.commit().then(step);
      }
      return step().then(function () { res.written = n; UTRRES = null; return res; });
    }).then(function (res) {
      var dupCount = res.dups.reduce(function (a, d) { return a + d.extra.length; }, 0);
      var h = '<div>Claims with UTR: <b>' + res.claims + '</b> · వేర్వేరు UTRs: <b>' + res.utrs + '</b> · UTR లేని పాత claims: ' + res.noUtr + '</div>' +
        '<div>Register లో కొత్తగా పెట్టాల్సినవి: <b>' + res.toWrite.length + '</b> · ఇప్పటికే ఉన్నవి: ' + res.already.length + '</div>' +
        '<div>Duplicate claims: <b>' + dupCount + '</b> (' + res.dups.length + ' UTRs) · వేరే member పేరుతో register లో ఉన్నవి: <b>' + res.conflicts.length + '</b> · సరిగా లేని UTRs: ' + res.invalid.length + '</div>';
      if (res.written != null) h += '<div class="ok">✓ ' + res.written + ' UTRs register లో పెట్టాం.</div>';
      if (res.dups.length || res.conflicts.length || res.invalid.length) {
        h += res.dups.slice(0, 50).map(function (d) {
          return '<div class="row"><b>' + esc(d.k) + '</b>: ' + esc(d.keep.label) + ' (మొదటిది, ₹' + esc(d.keep.a) + ')' + d.extra.map(function (x) { return ' · ' + esc(x.label) + ' ₹' + esc(x.a); }).join('') + (d.sameMember ? ' <span class="mut">(అదే member మళ్ళీ)</span>' : ' <span class="er">(వేర్వేరు members)</span>') + '</div>';
        }).join('');
        var url = 'data:text/csv;charset=utf-8,' + encodeURIComponent(window.bmvsUtrPlan.csv(res));
        h += '<a href="' + url + '" download="BMVS-UTR-duplicates.csv">⬇ Duplicate report (CSV)</a>';
      }
      box.innerHTML = h;
    }).catch(function (x) { box.innerHTML = '<span class="er">కాలేదు: ' + esc(x && x.code || x) + '</span>'; });
  };
  // After linking an old member, their register entries move from legacy:<oldId> to the new uid.
  function fixUtrOwner(oldId, nu) {
    return fs().collection('utr').where('uid', '==', 'legacy:' + oldId).get().then(function (s) {
      if (!s.size) return null;
      var b = fs().batch(); s.docs.forEach(function (d) { b.update(d.ref, { uid: nu }); }); return b.commit();
    }).catch(function () { return null; });
  }

  // Members who were referred by this person point to the old id: point them to the new one.
  function fixRefs(oldId, nu) {
    return Promise.all([fs().collection('warriors').where('ref', '==', oldId).get(), fs().collection('legacy').get()]).then(function (r) {
      var b = fs().batch(), n = 0;
      r[0].docs.forEach(function (d) { b.update(d.ref, { ref: nu }); n++; });
      r[1].docs.forEach(function (d) { var w = d.data().w; if (w && w.ref === oldId) { b.update(d.ref, { 'w.ref': nu }); n++; } });
      return n ? b.commit() : null;
    });
  }

  // Save each new login's name, email and phone so the Founder can match people.
  window.bmvsSaveProfile = function (u) {
    if (!u) return Promise.resolve();
    return fs().doc('users/' + u.uid).set({ name: u.displayName || '', email: (u.email || '').toLowerCase(), phone: u.phoneNumber || '', last: Date.now() }, { merge: true }).catch(function () {});
  };
})();
