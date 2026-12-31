/* 31 Dec 2026: Pavan "app lo update ayipovali, adhe permanent structure" - the permanent BMVS curriculum.
   All topics and dates live in data/curriculum.json. For a new monthly batch add one entry to "batches"
   (newest last, start = Day 1 in IST); the day topics stay the same. Chapter numbers in "c" point to the 41 chapters.
   Reads the app through the ctx object given by index.html; draws nothing on its own. */
(function () {
  'use strict';
  var D = null, st = '', sel = '', open = {};
  var e = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var DAY = 864e5, IST = 198e5;
  var dn = function (ms) { return Math.floor((ms + IST) / DAY); };
  var start = function (b) { return dn(Date.parse(b.start + 'T00:00:00+05:30')); };
  var dt = function (n) { return new Date(n * DAY).toLocaleDateString('en-IN', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }); };

  function load(done) {
    if (D || st === 'wait') return;
    st = 'wait';
    fetch('data/curriculum.json', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (j) { if (!j || !Array.isArray(j.programs)) throw 0; D = j; st = ''; done(); })
      .catch(function () { st = 'err'; done(); });
  }
  /* the batch to show: the one running today, else the next one, else the last one */
  function batch(p) {
    var t = dn(Date.now()), L = p.batches, i, run = null, next = null;
    for (i = 0; i < L.length; i++) { var s = start(L[i]); if (t >= s && t < s + p.days.length) run = L[i]; else if (t < s && (!next || s < start(next))) next = L[i]; }
    return run || next || L[L.length - 1];
  }
  function info(p) { var b = batch(p), s = start(b), n = dn(Date.now()) - s + 1; return { b: b, s: s, n: n, live: n >= 1 && n <= p.days.length }; }
  function phase(p, n) { for (var i = 0; i < p.phases.length; i++) if (n >= p.phases[i][0] && n <= p.phases[i][1]) return p.phases[i]; return p.phases[0]; }
  var line = function (l, v) { return v ? '<p style="margin:6px 0 0"><b>' + l + ':</b> ' + e(v) + '</p>' : ''; };

  function chapters(d, x) {
    var L = (d.c || []).map(function (n) { return x.chapters.filter(function (c) { return c[0] === n; })[0]; }).filter(Boolean);
    if (!L.length) return '';
    if (!x.canRead) return '<p class="mut" style="margin:6px 0 0;font-size:13px">📚 Chapter: ' + L.map(function (c) { return e(c[1]); }).join(' · ') + ' (Learn → Chapters, Lifetime members)</p>';
    return '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">' + L.map(function (c) { return '<button class="btn g" data-rd="' + e(c[2]) + '" data-tt="' + e(c[1]) + '">📚 ' + e(c[1]) + '</button>'; }).join('') + '</div>';
  }
  function body(p, n, f, x) {
    var d = p.days[n - 1], plus = (f.b.plus || {})[n], off = (f.b.offline || {})[n];
    return (off ? '<p style="margin:6px 0 0;font-weight:700">📍 ' + e(off) + '</p>' : '') + (plus ? '<p style="margin:6px 0 0">🎉 Orientation part tonight: <b>' + e(plus) + '</b></p>' : '') +
      line('Goal', d.g) + line('Task', d.k) + line('Proof', d.p) + line('Ask yourself', d.q) + chapters(d, x);
  }
  function today(p, f, x) {
    var N = p.days.length, n = f.live ? f.n : (f.n < 1 ? 1 : 0);
    if (!n) return '';
    return '<div class="card" style="border:3px solid var(--bmvs-gold)"><span class="lv">' + (f.live ? 'TODAY' : 'STARTS ' + e(dt(f.s)).toUpperCase()) + ' · DAY ' + n + '/' + N + '</span><h2 class="m" style="margin:8px 0 0;font-size:20px">' + e(p.days[n - 1].t) + '</h2><p class="mut" style="margin:2px 0 0;font-size:13px">' + e(phase(p, n)[2]) + ' · ' + e(p.time) + '</p>' + body(p, n, f, x) + '</div>';
  }

  function view(x) {
    if (!D) {
      if (st === 'err') return '<div class="card"><p style="margin:0 0 8px">The curriculum did not load. Check your internet and try again.</p><button class="btn" data-cur="retry">Try again</button></div>';
      load(x.render); return '<div class="card mut">Loading curriculum…</div>';
    }
    var p = D.programs.filter(function (q) { return q.id === sel; })[0] || D.programs[x.core ? 1 : 0], f = info(p);
    var h = '<div class="card" style="border-top:4px solid var(--bmvs-gold)"><span class="lv">BMVS CURRICULUM</span><h2 class="m" style="margin:8px 0 4px;font-size:20px">Educate · Evaluate · Elevate</h2>' +
      '<p class="mut" style="margin:0 0 10px;font-size:13px">41 Days Foundation → 90 Days Stability → 270 Days Growth → 1000 Days Leadership</p><div style="display:flex;gap:8px;flex-wrap:wrap">' +
      D.programs.map(function (q) { return '<button class="btn' + (q === p ? '' : ' g') + '" data-cur="p:' + e(q.id) + '" aria-pressed="' + (q === p) + '" style="flex:1 1 150px">' + e(q.name) + '<br><span style="font-size:12px;font-weight:600">' + e(q.sub) + '</span></button>'; }).join('') + '</div></div>';
    h += today(p, f, x);
    h += '<div class="card"><h3 class="m" style="margin:0 0 4px">' + e(p.name) + ' · ' + e(f.b.name) + '</h3><p class="mut" style="margin:0">' + e(dt(f.s)) + ' to ' + e(dt(f.s + p.days.length - 1)) + ' · ' + e(p.time) + '</p><ul style="margin:8px 0 0;padding-left:20px">' + p.how.map(function (t) { return '<li style="margin:4px 0">' + e(t) + '</li>'; }).join('') + '</ul></div>';
    var cur = f.live ? phase(p, f.n) : p.phases[0];
    h += p.phases.map(function (g) {
      var k = p.id + g[0], on = open[k] == null ? g === cur : open[k], r = '';
      for (var n = g[0]; n <= g[1]; n++) {
        var d = p.days[n - 1], now = f.live && n === f.n, dk = p.id + 'd' + n, inner = d.k ? body(p, n, f, x) : '';
        var top = '<span class="lv"' + (now ? '' : ' style="background:var(--line);color:var(--mut)"') + '>DAY ' + n + '</span> <span class="mut" style="font-size:13px">' + e(dt(f.s + n - 1)) + (now ? ' · Today' : '') + '</span><div style="font-weight:700;margin-top:2px">' + e(d.t) + '</div>';
        r += inner ? '<details data-curk="' + dk + '"' + (open[dk] ? ' open' : '') + ' style="padding:10px 0;border-bottom:1px solid var(--line)"><summary style="cursor:pointer;min-height:44px">' + top + '</summary>' + inner + '</details>'
          : '<div style="padding:10px 0;border-bottom:1px solid var(--line)">' + top + ((f.b.offline || {})[n] ? '<div>📍 ' + e(f.b.offline[n]) + '</div>' : '') + '<div><b>Proof:</b> ' + e(d.p) + '</div></div>';
      }
      return '<details class="card" data-curk="' + k + '"' + (on ? ' open' : '') + '><summary class="m" style="cursor:pointer;font-weight:800;color:var(--blue2);min-height:44px">' + e(g[2]) + ' <span class="mut" style="font-size:13px;font-weight:600">· Days ' + g[0] + '–' + g[1] + '</span></summary>' + r + '</details>';
    }).join('');
    return h;
  }
  /* today's Core Committee day, shown on Community -> Core Committee */
  function coreCard(x) {
    if (!D) { load(x.render); return ''; }
    var p = D.programs.filter(function (q) { return q.id === 'c90'; })[0]; if (!p) return '';
    return today(p, info(p), x) + '<button class="btn" data-cur="p:c90" data-go="cur" style="width:100%;margin:0 0 12px">📖 See all 90 days</button>';
  }

  document.addEventListener('toggle', function (ev) { var t = ev.target; if (t && t.dataset && t.dataset.curk) open[t.dataset.curk] = t.open; }, true);
  document.addEventListener('click', function (ev) {
    var t = ev.target && ev.target.closest ? ev.target.closest('[data-cur]') : null; if (!t) return;
    var a = t.dataset.cur;
    if (a === 'retry') st = ''; else if (a.slice(0, 2) === 'p:') sel = a.slice(2);
    if (!t.dataset.go && window.bmvsCtx) bmvsCtx.render();
  }, true);
  window.bmvsCurriculum = { view: view, coreCard: coreCard };
})();
