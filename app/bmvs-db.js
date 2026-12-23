/* BMVS members app – scalable data layer (v2, 16 Dec 2026).
   The app screens were written when every phone loaded every member's full record.
   That cannot work for thousands of members over many years, so this file sits between
   the app and Firestore and stores the same data in a layout that scales:

   - warriors/{uid}            profile only (small)
   - warriors/{uid}/days/{k}   habit days, one document per ~year (366 day numbers)
   - board/{uid}               small public card: name, town, small photo, Warrior ID,
                               last 14 days, stats snapshot, totals (read only with limits)
   - members/{uid}             {acc, wid, joined}: who has access + permanent Warrior ID
   - payok/{uid}               {ids:{paymentTime:true}} payments the Founder verified
   - attendance/{n}            {n, ids} session attendance per day (Founder only)
   - attend/{uid}              {days:{n:true}} each member's own attendance
   - config/attmeta            {held:[n,...]} which sessions were held
   - config/widmeta            {next} next Warrior ID number

   The app keeps calling db.doc('config/access'), db.collection('board') and so on; this
   layer answers those calls from the scalable layout. Totals (how many Warriors, total
   meditation minutes, today's meditators) come from Firestore count/sum queries, which
   cost 1 read per 1,000 members. */
(function () {
  'use strict';
  var CH = 366, KEEP = 14, BOARD_N = 100, OWNER_N = 500;

  function vdoc(id, data) { return { id: id, exists: !!data, metadata: { fromCache: false }, data: function () { return data || undefined; } }; }
  function vquery(map) {
    return { metadata: { fromCache: false }, docs: Object.keys(map).map(function (id) { return { id: id, exists: true, data: function () { return map[id]; } }; }) };
  }
  function clean(o) { return JSON.parse(JSON.stringify(o == null ? {} : o)); }
  function pd(s) { var p = String(s || '2025-10-06').split('-'); return new Date(+p[0], (+p[1] || 1) - 1, +p[2] || 1); }
  function today0() { var t = new Date(); t.setHours(0, 0, 0, 0); return t; }
  function todayKey() { var t = today0(); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); }
  function dayNum(start) { return Math.floor((today0() - pd(start)) / 864e5) + 1; }
  function chunkOf(n) { return String(Math.floor((+n) / CH)); }
  function noop() {}

  /* -------- small photo for the Board (keeps board documents small) -------- */
  var thumbCache = {};
  function thumb(ph) {
    if (!ph || typeof ph !== 'string' || ph.indexOf('data:image') !== 0) return Promise.resolve('');
    if (ph.length < 9000) return Promise.resolve(ph);
    var key = ph.length + ':' + ph.slice(-40);
    if (thumbCache[key]) return Promise.resolve(thumbCache[key]);
    return new Promise(function (ok) {
      try {
        var im = new Image();
        im.onload = function () {
          try {
            var c = document.createElement('canvas'), S = 72; c.width = c.height = S;
            var k = Math.min(im.width, im.height);
            c.getContext('2d').drawImage(im, (im.width - k) / 2, (im.height - k) / 2, k, k, 0, 0, S, S);
            var d = c.toDataURL('image/jpeg', 0.7); thumbCache[key] = d; ok(d);
          } catch (e) { ok(''); }
        };
        im.onerror = function () { ok(''); };
        im.src = ph;
      } catch (e) { ok(''); }
    });
  }

  /* -------- totals with Firestore aggregation (REST, the compat SDK has no count) -------- */
  function aggregate(ctx, where, aggs, col) {
    return ctx.user.getIdToken().then(function (tok) {
      var base = ctx.emu ? 'http://127.0.0.1:8080/v1' : 'https://firestore.googleapis.com/v1';
      var url = base + '/projects/' + ctx.projectId + '/databases/(default)/documents:runAggregationQuery';
      var q = { from: [{ collectionId: col || 'board' }] };
      if (where) q.where = where;
      return fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + tok },
        body: JSON.stringify({ structuredAggregationQuery: { structuredQuery: q, aggregations: aggs } })
      }).then(function (r) { return r.json(); });
    }).then(function (j) {
      var row = (Array.isArray(j) ? j : [j]).filter(function (x) { return x && x.result; })[0];
      var f = (row && row.result && row.result.aggregateFields) || {}, out = {};
      Object.keys(f).forEach(function (k) { var v = f[k]; out[k] = +(v.integerValue != null ? v.integerValue : (v.doubleValue != null ? v.doubleValue : 0)); });
      return out;
    });
  }
  function eq(field, val) { return { fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: { stringValue: val } } }; }
  // ---- Public counts for reports (stats/public): numbers only, written by the Founder's app ----
  // Uses count queries (1 read per 1,000 documents), never reads member documents themselves.
  var statsAt = 0;
  function refreshStats(ctx, force) {
    if (!ctx.owner || (!force && Date.now() - statsAt < 600000)) return Promise.resolve(null);
    statsAt = Date.now();
    var now = new Date(), ist = new Date(now.getTime() + 330 * 60000);
    var day = ist.toISOString().slice(0, 10), start = Date.parse(day + 'T00:00:00+05:30');
    var C = [{ alias: 'n', count: {} }];
    function f(field, op, v) { return { fieldFilter: { field: { fieldPath: field }, op: op, value: v } }; }
    return Promise.all([
      aggregate(ctx, null, C, 'users'),
      aggregate(ctx, f('last', 'GREATER_THAN_OR_EQUAL', { integerValue: String(start) }), C, 'users'),
      aggregate(ctx, f('acc', 'EQUAL', { booleanValue: true }), C, 'members'),
      aggregate(ctx, f('tier', 'EQUAL', { stringValue: 'ori' }), C, 'members'),
      aggregate(ctx, f('tier', 'EQUAL', { stringValue: 'd30' }), C, 'members'),
      aggregate(ctx, f('pend', 'EQUAL', { booleanValue: true }), C, 'vint')
    ]).then(function (r) {
      var n = function (i) { return Math.round(+(r[i] && r[i].n) || 0); };
      var o = { signups: n(0), logins_today: n(1), today: day, paid: n(2), ori: n(3), d30: n(4), life: Math.max(0, n(2) - n(3) - n(4)), free: Math.max(0, n(0) - n(2)), pending_verify: n(5), updated_at: Date.now() };
      return firebase.firestore().doc('stats/public').set(o).then(function () { return o; });
    }).catch(function () { return null; });
  }
  var aggBusy = false, aggAt = 0;
  function refreshAgg(ctx, force) {
    if (ctx.owner) refreshStats(ctx);
    if (!ctx.member && !ctx.owner) return;
    if (aggBusy || (!force && Date.now() - aggAt < 120000)) return;
    aggBusy = true; aggAt = Date.now();
    var tk = todayKey();
    Promise.all([
      aggregate(ctx, null, [{ alias: 'n', count: {} }, { alias: 'min', sum: { field: { fieldPath: 'mt' } } }]),
      aggregate(ctx, eq('md', tk), [{ alias: 'tdP', count: {} }, { alias: 'tdM', sum: { field: { fieldPath: 'mtd' } } }]),
      aggregate(ctx, eq('tk', tk), [{ alias: 'tickN', count: {} }, { alias: 'tickS', sum: { field: { fieldPath: 'ts' } } }]),
      // minutes of old-app members not yet linked (one small doc kept by the Founder's app)
      firebase.firestore().doc('config/legacymed').get().then(function (d) { return d.exists ? (d.data() || {}) : {}; }).catch(function () { return {}; })
    ]).then(function (r) {
      var lm = r[3] || {};
      r[0].min = (+r[0].min || 0) + (+lm.min || 0); r[0].n = (+r[0].n || 0) + (+lm.n || 0);
      window.BMVS_AGG = Object.assign({ at: Date.now(), day: tk }, r[0], r[1], r[2]);
      if (window.bmvsRerender) window.bmvsRerender();
    }).catch(noop).then(function () { aggBusy = false; });
  }
  window.BMVS_AGG = null;

  /* ========== the wrapper ========== */
  window.BMVSDB = {
    wrap: function (db, ctx) {
      var me = ctx.uid;
      var mine = { wid: '', joined: '', acc: false };   // my members doc
      var widPush = [];                                  // listeners of virtual config/wid
      var boardWids = {};                                // Warrior IDs seen on loaded Board cards
      var lastChunk = {};                                // JSON of day chunks I last wrote
      var payPend = {};                                  // my verified payments (for vint.pend)

      function emitWid() {
        widPush.forEach(function (f) { f(); });
      }

      /* ---- warriors/{uid}: profile + day chunks put back together ---- */
      function warriorDoc(uid) {
        var ref = db.doc('warriors/' + uid), daysCol = db.collection('warriors/' + uid + '/days');
        return {
          onSnapshot: function (next, err) {
            var prof, days, gotP = false, gotD = false;
            function emit() {
              if (!gotP || !gotD) return;
              if (!prof && !Object.keys(days).length) { next(vdoc(uid, null)); return; }
              var w = clean(prof || {});
              w.d = Object.assign({}, w.d || {}, days);
              next(vdoc(uid, w));
            }
            var u1 = ref.onSnapshot(function (d) { prof = d.exists ? d.data() : null; gotP = true; emit(); }, err || noop);
            var u2 = daysCol.onSnapshot(function (sn) {
              var o = {};
              sn.docs.forEach(function (x) { var dd = (x.data() || {}).d || {}; lastChunk[uid + '/' + x.id] = JSON.stringify(dd); Object.assign(o, dd); });
              days = o; gotD = true; emit();
            }, err || noop);
            return function () { u1(); u2(); };
          },
          get: function () {
            return Promise.all([ref.get(), daysCol.get()]).then(function (r) {
              if (!r[0].exists && r[1].empty) return vdoc(uid, null);
              var w = clean(r[0].exists ? r[0].data() : {}), o = {};
              r[1].docs.forEach(function (x) { Object.assign(o, (x.data() || {}).d || {}); });
              w.d = Object.assign({}, w.d || {}, o);
              return vdoc(uid, w);
            });
          },
          set: function (w) {
            w = clean(w);
            var d = w.d || {}; delete w.d;
            // Founder export: last 7 days' money actions kept on the private profile (no day-chunk reads needed).
            var cur7 = dayNum(w.start), m7 = {};
            Object.keys(d).forEach(function (n) { var x = d[n] || {}; if (+n > cur7 - 7 && +n <= cur7 && (x.mny || x.mnya)) m7[n] = { mny: String(x.mny || ''), mnya: String(x.mnya || '') }; });
            w.m7 = m7;
            var groups = {};
            Object.keys(d).forEach(function (n) { var k = chunkOf(n); (groups[k] = groups[k] || {})[n] = d[n]; });
            var b = db.batch();
            b.set(ref, w);
            Object.keys(groups).forEach(function (k) {
              var j = JSON.stringify(groups[k]);
              if (lastChunk[uid + '/' + k] === j) return;
              lastChunk[uid + '/' + k] = j;
              b.set(db.doc('warriors/' + uid + '/days/' + k), { d: groups[k] });
            });
            return b.commit();
          }
        };
      }

      /* ---- board/{me}: small card with summary numbers ---- */
      function boardSet(uid, card) {
        card = clean(card);
        var cur = dayNum(card.start), d = card.d || {}, keep = {};
        Object.keys(d).forEach(function (n) { if (+n >= cur - KEEP + 1 && +n <= cur) keep[n] = d[n]; });
        var tk = todayKey(), x = d[cur] || {};
        var ticks = (x.h || []).reduce(function (a, b) { return a + (b ? 1 : 0); }, 0);
        var medToday = +x.med || 0, lastMed = '';
        for (var n = cur; n >= cur - 400 && n >= 1; n--) { if (+((d[n] || {}).med) > 0) { var dt = new Date(pd(card.start)); dt.setDate(dt.getDate() + n - 1); lastMed = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0'); break; } }
        var st = card.st || {};
        card.d = keep; card.dt = 1;
        card.rk = (+st.pct || 0) * 1e6 + (+st.score || 0);
        card.mt = +card.mt || 0;
        card.md = lastMed; card.mtd = lastMed === tk ? medToday : 0;
        card.tk = ticks > 0 ? tk : ''; card.ts = ticks > 0 ? ticks : 0;
        card.ad = tk; card.nl = String(card.name || '').toLowerCase().trim();
        if (uid === me && mine.wid) card.wid = mine.wid;
        return thumb(card.ph).then(function (t) {
          if (t) card.ph = t; else delete card.ph;
          return db.doc('board/' + uid).set(card);
        }).then(function () { refreshAgg(ctx, true); });
      }

      /* ---- virtual config docs ---- */
      function accessDoc() {
        return {
          onSnapshot: function (next, err) {
            if (ctx.owner) {
              return db.collection('members').onSnapshot(function (sn) {
                var ids = {}, w = {}, dt = {}, all = {};
                var tiers = {};
                sn.docs.forEach(function (x) { var v = x.data() || {}; all[x.id] = 1; if (v.acc) ids[x.id] = true; if (v.tier) tiers[x.id] = v.tier; if (v.wid) { w[x.id] = v.wid; dt[x.id] = v.joined || ''; } });
                window.BMVS_TIERS = tiers;   // Founder view: which members are on which tier
                ctx.wid = { ids: w, dates: dt }; ctx.mset = all;
                emitWid(); next(vdoc('access', { ids: ids }));   // Warrior IDs first, so the app never numbers someone twice
              }, err || noop);
            }
            return db.doc('members/' + me).onSnapshot(function (d) {
              var v = d.exists ? d.data() : {};
              mine = { wid: v.wid || '', joined: v.joined || '', acc: !!v.acc, tier: v.tier || '', exp: +v.exp || 0, day: +v.day || 0 };
              window.BMVS_MINE = mine;   // tier + expiry (set only by the Founder; rules enforce it too)
              ctx.member = mine.acc;
              next(vdoc('access', { ids: mine.acc ? (function () { var o = {}; o[me] = true; return o; })() : {} }));
              emitWid(); refreshAgg(ctx);
            }, function () { next(vdoc('access', { ids: {} })); });
          },
          set: function (o) {
            if (!ctx.owner) return Promise.reject({ code: 'permission-denied' });
            var want = (o && o.ids) || {};
            return db.collection('members').get().then(function (sn) {
              var have = {}; sn.docs.forEach(function (x) { have[x.id] = x.data() || {}; });
              var ops = [];
              Object.keys(want).forEach(function (u) { if (want[u] && !(have[u] && have[u].acc)) ops.push([u, { acc: true, at: Date.now() }]); });
              Object.keys(have).forEach(function (u) { if (have[u].acc && !want[u]) ops.push([u, { acc: false, at: Date.now() }]); });
              return commitMany(ops.map(function (p) { return function (b) { b.set(db.doc('members/' + p[0]), p[1], { merge: true }); }; }));
            });
          }
        };
      }
      function payokDoc() {
        return {
          onSnapshot: function (next, err) {
            if (ctx.owner) {
              return db.collection('payok').onSnapshot(function (sn) {
                var ids = {};
                sn.docs.forEach(function (x) { var v = (x.data() || {}).ids || {}; Object.keys(v).forEach(function (at) { if (v[at]) ids[x.id + '_' + at] = true; }); });
                next(vdoc('payok', { ids: ids }));
              }, err || noop);
            }
            return db.doc('payok/' + me).onSnapshot(function (d) {
              var v = (d.exists && d.data().ids) || {}, ids = {};
              payPend = v;
              Object.keys(v).forEach(function (at) { if (v[at]) ids[me + '_' + at] = true; });
              next(vdoc('payok', { ids: ids }));
            }, function () { next(vdoc('payok', { ids: {} })); });
          },
          set: function (o) {
            if (!ctx.owner) return Promise.reject({ code: 'permission-denied' });
            var want = {}, ids = (o && o.ids) || {};
            Object.keys(ids).forEach(function (k) { if (!ids[k]) return; var i = k.lastIndexOf('_'); var u = k.slice(0, i), at = k.slice(i + 1); (want[u] = want[u] || {})[at] = true; });
            return db.collection('payok').get().then(function (sn) {
              var have = {}; sn.docs.forEach(function (x) { have[x.id] = (x.data() || {}).ids || {}; });
              var users = {}; Object.keys(want).concat(Object.keys(have)).forEach(function (u) { users[u] = 1; });
              var ops = [];
              Object.keys(users).forEach(function (u) {
                var a = JSON.stringify(Object.keys(want[u] || {}).sort()), b2 = JSON.stringify(Object.keys(have[u] || {}).sort());
                if (a === b2) return;
                ops.push(function (b) { b.set(db.doc('payok/' + u), { ids: want[u] || {} }); });
                // keep vint.pend right so the Founder's "to verify" list stays short
                ops.push(function (b) { b.set(db.doc('vint/' + u), { pend: false, at: Date.now() }, { merge: true }); });
              });
              return commitMany(ops);
            });
          }
        };
      }
      function widDoc() {
        return {
          onSnapshot: function (next) {
            function emit() {
              if (ctx.owner) { next(vdoc('wid', { ids: (ctx.wid || {}).ids || {}, dates: (ctx.wid || {}).dates || {} })); return; }
              var ids = Object.assign({}, boardWids), dates = {};
              if (mine.wid) { ids[me] = mine.wid; dates[me] = mine.joined; }
              next(vdoc('wid', { ids: ids, dates: dates }));
            }
            widPush.push(emit); emit();
            return function () { widPush = widPush.filter(function (f) { return f !== emit; }); };
          },
          set: function (o) {
            if (!ctx.owner) return Promise.reject({ code: 'permission-denied' });
            var ids = (o && o.ids) || {}, dates = (o && o.dates) || {}, cur = ctx.wid || { ids: {}, dates: {} }, ops = [];
            Object.keys(ids).forEach(function (u) {
              if (cur.ids[u] === ids[u] && (cur.dates[u] || '') === (dates[u] || '')) return;
              if (cur.ids[u] && cur.ids[u] !== ids[u]) return;        // a Warrior ID never changes
              if (ctx.mset && !ctx.mset[u] && !(ctx.acc || {})[u]) return;  // never recreate a removed record
              ops.push(function (b) { b.set(db.doc('members/' + u), { wid: ids[u], joined: dates[u] || '' }, { merge: true }); });
            });
            ops.push(function (b) { b.set(db.doc('config/widmeta'), { next: +o.next || 1 }); });
            return commitMany(ops);
          }
        };
      }
      function attendanceDoc() {
        var SR = window.BMVS_SR || [25, 41];
        return {
          onSnapshot: function (next, err) {
            if (ctx.owner) {
              return db.collection('attendance').where('n', '>=', 1).onSnapshot(function (sn) {
                var days = {}; sn.docs.forEach(function (x) { var v = x.data() || {}; days[v.n || x.id] = v.ids || {}; });
                next(vdoc('attendance', { days: days }));
              }, err || noop);
            }
            var held = [], mineD = {}, g1 = false, g2 = false;
            function emit() {
              if (!g1 || !g2) return;
              var days = {};
              held.forEach(function (n) { days[n] = mineD[n] ? (function () { var o = {}; o[me] = true; return o; })() : { _held: true }; });
              Object.keys(mineD).forEach(function (n) { if (!days[n]) { days[n] = {}; days[n][me] = true; } });
              next(vdoc('attendance', { days: days }));
            }
            var u1 = db.doc('config/attmeta').onSnapshot(function (d) { held = (d.exists && d.data().held) || []; g1 = true; emit(); }, function () { g1 = true; emit(); });
            var u2 = db.doc('attend/' + me).onSnapshot(function (d) { mineD = (d.exists && d.data().days) || {}; g2 = true; emit(); }, function () { g2 = true; emit(); });
            return function () { u1(); u2(); };
          },
          set: function (o) {
            if (!ctx.owner) return Promise.reject({ code: 'permission-denied' });
            var days = (o && o.days) || {};
            return db.collection('attendance').get().then(function (sn) {
              var have = {}; sn.docs.forEach(function (x) { var v = x.data() || {}; have[v.n || x.id] = v.ids || {}; });
              var ops = [], held = [];
              Object.keys(days).forEach(function (n) {
                var w = days[n] || {}, h = have[n] || {};
                if (Object.keys(w).length) held.push(+n);
                if (JSON.stringify(Object.keys(w).sort()) === JSON.stringify(Object.keys(h).sort())) return;
                ops.push(function (b) { b.set(db.doc('attendance/' + n), { n: +n, ids: w }); });
                Object.keys(w).forEach(function (u) { if (!h[u]) ops.push(function (b) { var x = {}; x[n] = true; b.set(db.doc('attend/' + u), { days: x }, { merge: true }); }); });
                Object.keys(h).forEach(function (u) { if (!w[u]) ops.push(function (b) { var x = {}; x[n] = firebase.firestore.FieldValue.delete(); b.set(db.doc('attend/' + u), { days: x }, { merge: true }); }); });
              });
              ops.push(function (b) { b.set(db.doc('config/attmeta'), { held: held.sort(function (a, c) { return a - c; }) }); });
              return commitMany(ops);
            });
          }
        };
      }
      function commitMany(fns) {
        var chain = Promise.resolve();
        for (var i = 0; i < fns.length; i += 400) {
          (function (part) {
            chain = chain.then(function () { var b = db.batch(); part.forEach(function (f) { f(b); }); return b.commit(); });
          })(fns.slice(i, i + 400));
        }
        return chain;
      }

      /* ---- shared lists: fetched once when a screen needs them (not live), refreshed at most every 5 minutes ---- */
      var lazy = [];
      window.bmvsView = function (v) {
        lazy.forEach(function (L) {
          if (L.views.indexOf(v) < 0 && L.views.indexOf('*') < 0) return;
          if (L.busy || (L.at && Date.now() - L.at < L.ttl)) return;
          L.busy = true;
          Promise.all(L.queries.map(function (q) { return q.get().then(function (sn) { var o = {}; (sn.docs || []).forEach(function (x) { o[x.id] = x.data(); }); if (!sn.docs && sn.exists) o[sn.id] = sn.data(); return o; }, function () { return {}; }); }))
            .then(function (parts) { L.at = Date.now(); L.busy = false; L.got(Object.assign.apply(null, [{}].concat(parts))); }, function () { L.busy = false; });
        });
      };
      function lazyList(queries, views, ttl, onData) {
        var L = { queries: queries, views: views, ttl: ttl || 300000, at: 0, busy: false, got: onData };
        lazy.push(L); return L;
      }

      /* ---- collections the app listens to, with limits ---- */
      function mergeListen(queries, next, err, extra) {
        var parts = queries.map(function () { return null; }), un;
        function emit() {
          if (parts.some(function (p) { return p === null; })) return;
          var map = {};
          parts.forEach(function (p) { Object.assign(map, p); });
          if (extra) extra(map);
          next(vquery(map));
        }
        un = queries.map(function (q, i) {
          return q.onSnapshot(function (sn) {
            var o = {};
            if (sn.docs) sn.docs.forEach(function (x) { o[x.id] = x.data(); });
            else if (sn.exists) o[sn.id] = sn.data();
            parts[i] = o; emit();
          }, function (e) { parts[i] = {}; emit(); if (err) err(e); });
        });
        return function () { un.forEach(function (f) { f(); }); };
      }
      function boardCollection() {
        return {
          onSnapshot: function (next, err) {
            var shared = {}, own = null, gotOwn = ctx.owner;
            function emit() {
              if (!gotOwn) return;
              var map = Object.assign({}, shared); if (own) map[me] = own;
              boardWids = {}; Object.keys(map).forEach(function (k) { if (map[k] && map[k].wid) boardWids[k] = map[k].wid; });
              next(vquery(map)); emitWid(); refreshAgg(ctx);
            }
            var u = ctx.owner ? noop : db.doc('board/' + me).onSnapshot(function (d) { own = d.exists ? d.data() : null; gotOwn = true; emit(); }, function () { gotOwn = true; emit(); });
            var qs = ctx.owner ? [db.collection('board').orderBy('at', 'desc').limit(OWNER_N)]
              : [db.collection('board').orderBy('rk', 'desc').limit(BOARD_N), db.collection('board').where('md', '==', todayKey()).limit(60)];
            lazyList(qs, ctx.owner ? ['*'] : ['board', 'med', 'spk', 'poll'], ctx.owner ? 300000 : 600000, function (m) { shared = m; emit(); });
            if (ctx.owner) emit();
            setTimeout(function () { if (window.bmvsView) window.bmvsView(ctx.owner ? 'founder' : '_start'); }, 0);
            return u;
          }
        };
      }
      function ownerWarriors() {
        // Founder: newest 500 Board cards + newest 300 profiles (people waiting for access) + own full record.
        return {
          onSnapshot: function (next, err) {
            var self = warriorDoc(me), selfData = null, gotSelf = false, lists = null;
            function out() {
              if (!gotSelf || !lists) return;
              var map = Object.assign({}, lists);
              if (selfData) map[me] = selfData; else delete map[me];
              next(vquery(map));
            }
            var u0 = self.onSnapshot(function (d) { selfData = d.exists ? d.data() : null; gotSelf = true; out(); }, err);
            lazyList([db.collection('warriors').orderBy('at', 'desc').limit(300), db.collection('board').orderBy('at', 'desc').limit(OWNER_N)], ['*'], 300000,
              function (m) { lists = m; out(); });
            setTimeout(function () { if (window.bmvsView) window.bmvsView('founder'); }, 0);
            return u0;
          }
        };
      }

      /* ---- the db object the app sees ---- */
      var proxy = {
        batch: function () { return db.batch(); },
        doc: function (path) {
          var p = String(path);
          if (p === 'config/access') return accessDoc();
          if (p === 'config/payok') return payokDoc();
          if (p === 'config/wid') return widDoc();
          if (p === 'config/attendance') return attendanceDoc();
          var m = p.match(/^warriors\/([^/]+)$/);
          if (m) return warriorDoc(m[1]);
          m = p.match(/^board\/([^/]+)$/);
          if (m) {
            var r = db.doc(p), uid = m[1];
            return { onSnapshot: r.onSnapshot.bind(r), get: r.get.bind(r), delete: r.delete.bind(r), set: function (v) { return boardSet(uid, v); } };
          }
          m = p.match(/^vint\/([^/]+)$/);
          if (m && m[1] === me) {
            var rv = db.doc(p);
            return {
              onSnapshot: rv.onSnapshot.bind(rv), get: rv.get.bind(rv), delete: rv.delete.bind(rv),
              set: function (v, opt) {
                v = clean(v); v.at = Date.now();
                // A member may raise "pending" but never clear it; only the Founder clears it
                // when verifying (rules v4 enforce this too).
                v.pend = v.pend === true || (v.pay || []).some(function (x) { return !payPend[String(x.at)]; });
                var c = opt && opt.newClaim;
                if (!c) return rv.set(v);
                // Global UTR register: the new claim and utr/{UTR in capital letters} are saved
                // in ONE batch. If any member already registered this UTR, Firestore refuses the
                // whole batch (permission-denied) and nothing is saved.
                var k = String(c.u || '').replace(/\s/g, '').toUpperCase(), b = db.batch();
                b.set(rv, v);
                b.set(db.doc('utr/' + k), { uid: me, at: c.at, p: c.p, a: c.a });
                return b.commit();
              }
            };
          }
          return db.doc(p);
        },
        collection: function (path) {
          var p = String(path);
          if (p === 'board') return boardCollection();
          if (p === 'warriors' && ctx.owner) return ownerWarriors();
          function lz(qs, views, ttl) { return { onSnapshot: function (n) { lazyList(qs, views, ttl, function (m) { n(vquery(m)); }); return noop; } }; }
          if (p === 'vint' && ctx.owner) return lz([db.collection('vint').where('pend', '==', true).limit(300), db.collection('vint').orderBy('at', 'desc').limit(OWNER_N)], ['ven', 'grow', 'pay', 'founder'], 300000);
          if (p === 'vref' && ctx.owner) return lz([db.collection('vref').orderBy('at', 'desc').limit(OWNER_N)], ['ven', 'founder'], 300000);
          if (p === 'speakers') return lz([db.collection('speakers').orderBy('at', 'desc').limit(300)], ['spk'], 300000);
          if (p === 'offlinepoll') return lz([db.collection('offlinepoll').orderBy('at', 'desc').limit(3000)], ['poll'], 300000);
          return db.collection(p);
        },
        // Founder backup / Excel export: read everything, page by page, on request only.
        exportAll: function () {
          if (!ctx.owner) return Promise.reject({ code: 'permission-denied' });
          function pages(col, field) {
            var out = {};
            function step(after) {
              var q = db.collection(col).orderBy(firebase.firestore.FieldPath.documentId()).limit(500);
              if (after) q = q.startAfter(after);
              return q.get().then(function (sn) {
                sn.docs.forEach(function (x) { out[x.id] = x.data(); });
                return sn.size === 500 ? step(sn.docs[sn.size - 1].id) : out;
              });
            }
            return step(null);
          }
          return Promise.all([pages('board'), pages('warriors'), pages('vint'), pages('vref'), pages('members')]).then(function (r) {
            Object.keys(r[1]).forEach(function (k) {
              var m7 = (r[1][k] || {}).m7; if (!m7 || !r[0][k]) return;
              var bd = r[0][k].d = Object.assign({}, r[0][k].d || {});
              Object.keys(m7).forEach(function (n) { bd[n] = Object.assign({}, bd[n] || {}, m7[n]); });
            });
            return { board: r[0], warriors: r[1], vint: r[2], vref: r[3], members: r[4] };
          });
        },
        // 23 Dec: daily profile backup. Founder only. Reads warriors/* top-level docs page by page (day chunks are not read).
        profilesAll: function () {
          if (!ctx.owner) return Promise.reject({ code: 'permission-denied' });
          var out = {};
          function step(after) {
            var q = db.collection('warriors').orderBy(firebase.firestore.FieldPath.documentId()).limit(300);
            if (after) q = q.startAfter(after);
            return q.get().then(function (sn) { sn.docs.forEach(function (x) { out[x.id] = x.data(); }); return sn.size === 300 ? step(sn.docs[sn.size - 1].id) : out; });
          }
          return step(null);
        },
        // Founder-only backup store (recm/* is Founder read/write only in the rules).
        pbakSave: function (day, profiles) {
          if (!ctx.owner) return Promise.reject({ code: 'permission-denied' });
          var ids = Object.keys(profiles), parts = [], N = 30;
          for (var i = 0; i < ids.length; i += N) { var o = {}; ids.slice(i, i + N).forEach(function (k) { o[k] = profiles[k]; }); parts.push(o); }
          var b = db.batch();
          parts.forEach(function (p, j) { b.set(db.doc('recm/pbak-' + day + '-' + String(j).padStart(3, '0')), { day: day, part: j, parts: parts.length, n: ids.length, at: Date.now(), p: p }); });
          return b.commit().then(function () {
            var cut = new Date(Date.parse(day + 'T00:00:00+05:30') - 7 * 864e5).toISOString().slice(0, 10);
            return db.collection('recm').orderBy(firebase.firestore.FieldPath.documentId()).startAt('pbak-').endBefore('pbak-' + cut).limit(200).get().then(function (sn) {
              if (!sn.size) return ids.length; var d = db.batch(); sn.docs.forEach(function (x) { d.delete(x.ref); }); return d.commit().then(function () { return ids.length; });
            });
          });
        },
        pbakLoad: function (day) {
          if (!ctx.owner) return Promise.reject({ code: 'permission-denied' });
          return db.collection('recm').orderBy(firebase.firestore.FieldPath.documentId()).startAt('pbak-' + day + '-').endAt('pbak-' + day + '-\uf8ff').get().then(function (sn) {
            var out = {}; sn.docs.forEach(function (x) { Object.assign(out, (x.data() || {}).p || {}); }); return out;
          });
        },

        searchBoard: function (q) {
          q = String(q || '').toLowerCase().trim(); if (q.length < 2) return Promise.resolve([]);
          return db.collection('board').orderBy('nl').startAt(q).endAt(q + '').limit(10).get().then(function (sn) {
            return sn.docs.map(function (x) { var v = x.data(); return { id: x.id, name: v.name, city: v.city || '', wid: v.wid || '' }; });
          });
        },
        refreshAgg: function () { refreshAgg(ctx, true); },
        refreshStats: function () { return refreshStats(ctx, true); }
      };
      return proxy;
    }
  };
})();
