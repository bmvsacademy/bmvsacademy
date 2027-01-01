/* 30 Dec 2026: Pavan - My Vision Board · My 8 Gratitudes · Daily Mirror Exercise. A member picks a photo, writes
   up to 8 gratitudes (picture and date optional) and saves or shares a 1080 x 1920 board (WhatsApp Status size,
   also fine for a colour print). Each gratitude can have its own photo, shown beside it. Everything is drawn on the phone with canvas: no upload,
   no server, no database reads or writes. The typed text, choices and small copies of the gratitude photos are kept
   on this phone only (localStorage).
   Pavan's own board is shown as the Example, and the Mirror Exercise poster (same for everyone) is a download. */
(function () {
  'use strict';
  var W = 1080, H = 1920, MAX = 8, GOAL_LEN = 200, /* 1 Jan 2027: was 90, long Telugu gratitudes were cut mid-word */ NAME_LEN = 40;
  var FONT = 'Montserrat, "Noto Sans Telugu", sans-serif';
  var EXAMPLE = 'assets/vision-example-private.jpg'; /* 1 Jan 2027: Pavan "okari vision board okari kanpinchakudadhu masked undali" - the 8 gratitudes are masked */
  var MIRROR_PDF = 'assets/bmvs-mirror-exercise-30-days.pdf';
  var MIRROR_JPG = 'assets/bmvs-mirror-exercise-30-days.jpg'; /* 31 Dec 2026: Pavan's corrected 30 Days poster (English + Telugu) */
  var HINTS = ['e.g. My own house', 'e.g. My business income doubled', 'e.g. A healthy body', 'e.g. My first book', '', '', '', ''];
  var PICS = [['star', '⭐ Goal'], ['home', '🏠 Home'], ['car', '🚗 Car'], ['bike', '🏍 Bike'], ['business', '🏢 Business'], ['money', '💰 Money'],
    ['free', '🔓 Debt-free'], ['family', '❤️ Family'], ['health', '💪 Health'], ['study', '🎓 Study'], ['book', '📘 Book'], ['travel', '✈️ Travel'],
    ['studio', '🎙 Studio'], ['work', '🛠 Work site']];
  var S = null, box = null, logo = null, timer = 0;

  var col = function (n, d) { var v = getComputedStyle(document.documentElement).getPropertyValue('--bmvs-' + n).trim(); return v || d; };
  var GOLD, BLUE, DEEP, SAFFRON;
  function colours() { GOLD = col('gold', '#D4AF37'); BLUE = col('royal-blue', '#0F3D91'); DEEP = col('blue-deep', '#0B1F45'); SAFFRON = col('saffron', '#FF9933'); }

  function ctxName() { try { return (window.bmvsCtx && window.bmvsCtx.name) || ''; } catch (_) { return ''; } }
  function ctxKey() { try { return 'bmvsVision:' + ((window.bmvsCtx && window.bmvsCtx.me) || 'me'); } catch (_) { return 'bmvsVision:me'; } }
  function isPlay() { return !!(window.isPlay && window.isPlay()); }

  function eight(a, len) {
    var out = Array.isArray(a) ? a.slice(0, MAX) : [];
    while (out.length < MAX) out.push('');
    return out.map(function (v) { return String(v || '').slice(0, len); });
  }
  function load() {
    var o = {};
    try { o = JSON.parse(localStorage.getItem(ctxKey()) || '{}') || {}; } catch (_) { }
    return { name: String(o.name || ctxName()).slice(0, NAME_LEN), goals: eight(o.goals, GOAL_LEN), pics: eight(o.pics, 12), dates: eight(o.dates, 10), photo: null, imgs: [null, null, null, null, null, null, null, null], zoom: +o.zoom || 1, shift: (o.shift === 0 || +o.shift) ? +o.shift : 0.2 };
  }
  /* small square copies of the gratitude photos, kept on this phone only */
  function picsKey() { return ctxKey().replace('bmvsVision:', 'bmvsVisionPics:'); }
  function keepImgs() {
    try {
      if (!S.imgs.some(Boolean)) localStorage.removeItem(picsKey());
      else localStorage.setItem(picsKey(), JSON.stringify(S.imgs.map(function (c) { return c ? c.toDataURL('image/jpeg', 0.82) : ''; })));
    } catch (_) { say('The photos are on your board now, but this phone is too full to remember them.'); }
  }
  function loadImgs() {
    var state = S, a = [];
    try { a = JSON.parse(localStorage.getItem(picsKey()) || '[]') || []; } catch (_) { }
    a.slice(0, MAX).forEach(function (src, i) {
      if (!src) return;
      img(src).then(function (p) { if (!p || S !== state || !box || S.imgs[i]) return; S.imgs[i] = square(p); el('bvsR' + i).hidden = false; refresh(); });
    });
  }
  /* centre square of a picture, 480 x 480 */
  function square(bm) {
    var c = document.createElement('canvas'), m = Math.min(bm.width, bm.height);
    c.width = c.height = 480;
    c.getContext('2d').drawImage(bm, (bm.width - m) / 2, (bm.height - m) * (bm.height > bm.width ? 0.25 : 0.5), m, m, 0, 0, 480, 480);
    return c;
  }
  function keep() { try { localStorage.setItem(ctxKey(), JSON.stringify({ name: S.name, goals: S.goals, pics: S.pics, dates: S.dates, zoom: S.zoom, shift: S.shift })); } catch (_) { } }
  /* 1 Jan 2027: Pavan "edit vision board button pettu" - the main photo is kept too (this phone only), so a saved board reopens whole for editing */
  function photoKey() { return ctxKey().replace('bmvsVision:', 'bmvsVisionPhoto:'); }
  function keepPhoto(c) {
    try { var k = Math.min(1, 900 / Math.max(c.width, c.height)), d = document.createElement('canvas'); d.width = Math.round(c.width * k); d.height = Math.round(c.height * k); d.getContext('2d').drawImage(c, 0, 0, d.width, d.height); localStorage.setItem(photoKey(), d.toDataURL('image/jpeg', 0.85)); } catch (_) { }
  }
  function loadPhoto() {
    var state = S, src = ''; try { src = localStorage.getItem(photoKey()) || ''; } catch (_) { }
    if (src) img(src).then(function (p) { if (!p || S !== state || !box || S.photo) return; setPhoto(p, true); });
  }
  function hasBoard() {
    try { var o = JSON.parse(localStorage.getItem(ctxKey()) || '{}') || {}; return (o.goals || []).some(function (g) { return String(g || '').trim(); }) || !!localStorage.getItem(photoKey()); } catch (_) { return false; }
  }

  /* ---------- drawing ---------- */
  function img(src) { return new Promise(function (ok) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { ok(null); }; i.src = src; }); }
  function fonts() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    var t = 'అఆక BMVS 2027';
    return Promise.all(['600 40px Montserrat', '700 40px Montserrat', '800 40px Montserrat', '600 40px "Noto Sans Telugu"'].map(function (f) {
      return document.fonts.load(f, t).catch(function () { });
    }));
  }
  function rr(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function graphemes(s) {
    if (window.Intl && Intl.Segmenter) return Array.from(new Intl.Segmenter('te').segment(s), function (p) { return p.segment; });
    return Array.from(s);
  }
  function wrap(g, text, max) {
    var lines = [], line = '';
    text.split(/\s+/).filter(Boolean).forEach(function (word) {
      var next = line ? line + ' ' + word : word;
      if (g.measureText(next).width <= max) { line = next; return; }
      if (line) { lines.push(line); line = ''; }
      if (g.measureText(word).width <= max) { line = word; return; }
      graphemes(word).forEach(function (ch) { if (line && g.measureText(line + ch).width > max) { lines.push(line); line = ch; } else line += ch; });
    });
    if (line) lines.push(line);
    return lines;
  }
  /* largest text size at which the gratitude fits inside its tile */
  function fit(g, text, maxW, maxH, from, low) {
    var size = from, lines; low = low || 22;
    for (; size >= low; size -= 1) {
      g.font = '600 ' + size + 'px ' + FONT;
      lines = wrap(g, text, maxW);
      if (lines.length * size * 1.22 <= maxH) return { size: size, lines: lines };
    }
    /* never drop words: keep shrinking the text until the whole gratitude fits */
    for (size = low - 1; size >= 12; size -= 1) { g.font = '600 ' + size + 'px ' + FONT; lines = wrap(g, text, maxW); if (lines.length * size * 1.22 <= maxH) return { size: size, lines: lines }; }
    g.font = '600 12px ' + FONT; return { size: 12, lines: wrap(g, text, maxW) };
  }
  function txt(g, t, x, y, size, weight, colour, max) {
    g.fillStyle = colour;
    do { g.font = weight + ' ' + size + 'px ' + FONT; size -= 1; } while (max && g.measureText(t).width > max && size > 16);
    g.fillText(t, x, y);
  }
  function nice(d) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return '';
    return new Date(d + 'T12:00:00+05:30').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).replace('Sept', 'Sep');
  }

  /* small flat pictures, each drawn in a 100 x 100 box */
  function icon(g, k, x, y, s) {
    g.save(); g.translate(x, y); g.scale(s / 100, s / 100); g.lineCap = 'round'; g.lineJoin = 'round';
    g.fillStyle = '#EEF3FF'; rr(g, 0, 0, 100, 100, 20); g.fill();
    var rect = function (x, y, w, h, c, r) { g.fillStyle = c; rr(g, x, y, w, h, r || 0); g.fill(); };
    var path = function (p) { g.beginPath(); g.moveTo(p[0][0], p[0][1]); p.slice(1).forEach(function (q) { g.lineTo(q[0], q[1]); }); };
    var poly = function (p, c) { g.fillStyle = c; path(p); g.closePath(); g.fill(); };
    var line = function (p, c, w) { g.strokeStyle = c; g.lineWidth = w; path(p); g.stroke(); };
    var circ = function (x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    var drop = function (x, y, r) { g.fillStyle = '#1E88E5'; g.beginPath(); g.moveTo(x, y - r * 2); g.quadraticCurveTo(x + r * 1.3, y, x, y + r * 0.7); g.quadraticCurveTo(x - r * 1.3, y, x, y - r * 2); g.fill(); };
    var heart = function (c) { g.fillStyle = c; g.beginPath(); g.moveTo(50, 82); g.bezierCurveTo(8, 54, 10, 20, 32, 20); g.bezierCurveTo(42, 20, 48, 27, 50, 33); g.bezierCurveTo(52, 27, 58, 20, 68, 20); g.bezierCurveTo(90, 20, 92, 54, 50, 82); g.fill(); };
    var RED = '#C62828', GREEN = '#2E7D32', i;
    if (k === 'work') { rect(16, 58, 68, 32, BLUE); rect(26, 66, 13, 13, '#fff', 2); rect(61, 66, 13, 13, '#fff', 2); rect(44, 68, 12, 22, GOLD, 2); rect(12, 48, 76, 11, DEEP, 3); rect(12, 44, 76, 5, SAFFRON, 2); drop(28, 28, 8); drop(52, 22, 9); drop(75, 30, 7); }
    else if (k === 'studio') { rect(36, 12, 28, 48, DEEP, 14); for (i = 0; i < 3; i++) line([[42, 26 + i * 10], [58, 26 + i * 10]], GOLD, 4); g.strokeStyle = BLUE; g.lineWidth = 7; g.beginPath(); g.arc(50, 46, 24, 0, Math.PI); g.stroke(); line([[50, 70], [50, 86]], BLUE, 7); line([[32, 87], [68, 87]], BLUE, 7); circ(82, 20, 9, RED); }
    else if (k === 'bike') { circ(20, 70, 17, DEEP); circ(20, 70, 7, '#EEF3FF'); circ(80, 70, 17, DEEP); circ(80, 70, 7, '#EEF3FF'); line([[80, 70], [64, 36]], '#555', 6); line([[64, 36], [55, 30]], DEEP, 5); line([[20, 70], [40, 64], [66, 64], [80, 70]], '#555', 5); rect(38, 56, 26, 16, '#777', 5); poly([[40, 42], [60, 37], [68, 47], [60, 55], [42, 54]], RED); line([[45, 47], [61, 45]], '#fff', 5); rect(18, 48, 26, 9, DEEP, 4); g.strokeStyle = RED; g.lineWidth = 7; g.beginPath(); g.arc(20, 70, 23, Math.PI * 1.08, Math.PI * 1.68); g.stroke(); }
    else if (k === 'book') { poly([[10, 48], [48, 58], [48, 90], [10, 78]], BLUE); poly([[90, 48], [52, 58], [52, 90], [90, 78]], BLUE); poly([[15, 45], [48, 55], [48, 82], [15, 72]], '#fff'); poly([[85, 45], [52, 55], [52, 82], [85, 72]], '#fff'); line([[22, 56], [40, 61]], GOLD, 4); line([[22, 65], [40, 70]], GOLD, 4); line([[60, 61], [78, 56]], GOLD, 4); line([[60, 70], [78, 65]], GOLD, 4); g.fillStyle = SAFFRON; g.beginPath(); g.moveTo(50, 6); g.bezierCurveTo(70, 24, 66, 44, 50, 46); g.bezierCurveTo(32, 44, 33, 28, 42, 20); g.bezierCurveTo(43, 28, 47, 28, 48, 27); g.bezierCurveTo(46, 20, 47, 13, 50, 6); g.fill(); circ(50, 37, 6, '#FFD54F'); }
    else if (k === 'free') { g.lineWidth = 10; g.strokeStyle = BLUE; g.save(); g.translate(29, 64); g.rotate(-0.75); rr(g, -22, -13, 40, 26, 13); g.stroke(); g.restore(); g.save(); g.translate(71, 36); g.rotate(-0.75); rr(g, -18, -13, 40, 26, 13); g.stroke(); g.restore(); line([[34, 30], [27, 20]], SAFFRON, 7); line([[48, 28], [48, 15]], SAFFRON, 7); line([[66, 70], [74, 80]], SAFFRON, 7); line([[52, 72], [52, 86]], SAFFRON, 7); }
    else if (k === 'car') { g.fillStyle = '#fff'; g.strokeStyle = DEEP; g.lineWidth = 4; path([[8, 70], [8, 52], [18, 48], [30, 30], [76, 30], [84, 49], [93, 54], [93, 70]]); g.closePath(); g.fill(); g.stroke(); poly([[33, 35], [50, 35], [50, 48], [24, 48]], '#64B5F6'); poly([[55, 35], [73, 35], [79, 48], [55, 48]], '#64B5F6'); circ(27, 70, 12, DEEP); circ(27, 70, 5, '#ccc'); circ(75, 70, 12, DEEP); circ(75, 70, 5, '#ccc'); rect(86, 57, 7, 6, GOLD, 2); }
    else if (k === 'home') { rect(22, 46, 56, 42, BLUE, 3); poly([[10, 50], [50, 13], [90, 50]], SAFFRON); line([[10, 50], [50, 13], [90, 50]], GOLD, 5); rect(43, 62, 15, 26, GOLD, 2); rect(28, 56, 11, 11, '#fff', 2); rect(62, 56, 11, 11, '#fff', 2); line([[10, 89], [90, 89]], GREEN, 5); }
    else if (k === 'business') { rect(10, 52, 22, 38, BLUE, 2); rect(38, 32, 26, 58, DEEP, 2); rect(70, 46, 20, 44, BLUE, 2); for (i = 0; i < 4; i++) { rect(43, 39 + i * 12, 6, 6, GOLD); rect(54, 39 + i * 12, 6, 6, GOLD); } for (i = 0; i < 3; i++) { rect(15, 59 + i * 10, 12, 4, '#fff'); rect(75, 53 + i * 11, 10, 4, '#fff'); } line([[10, 36], [30, 22], [42, 24], [76, 9]], SAFFRON, 5); poly([[84, 5], [68, 6], [76, 19]], SAFFRON); }
    else if (k === 'money') { circ(50, 50, 36, GOLD); g.strokeStyle = DEEP; g.lineWidth = 3; g.beginPath(); g.arc(50, 50, 29, 0, 7); g.stroke(); g.fillStyle = DEEP; g.font = '800 42px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('₹', 50, 53); }
    else if (k === 'family') { heart(RED); circ(38, 42, 7, '#fff'); circ(62, 42, 7, '#fff'); circ(50, 56, 5, '#fff'); }
    else if (k === 'health') { heart(RED); line([[14, 52], [36, 52], [43, 36], [55, 66], [62, 52], [86, 52]], '#fff', 6); }
    else if (k === 'study') { poly([[50, 22], [92, 40], [50, 58], [8, 40]], DEEP); poly([[28, 52], [50, 62], [72, 52], [72, 72], [50, 82], [28, 72]], BLUE); line([[86, 43], [86, 68]], GOLD, 5); circ(86, 72, 6, GOLD); }
    else if (k === 'travel') { poly([[88, 14], [78, 12], [58, 32], [20, 22], [12, 30], [44, 46], [28, 64], [16, 62], [10, 68], [27, 74], [33, 90], [39, 84], [37, 72], [55, 56], [71, 88], [79, 80], [69, 42], [89, 22]], BLUE); }
    else { var p = []; for (i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 17 : 38; p.push([50 + r * Math.cos(a), 52 + r * Math.sin(a)]); } poly(p, GOLD); }
    g.restore();
  }

  function draw(c) {
    var g = c.getContext('2d');
    colours();
    c.width = W; c.height = H;
    var bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, DEEP); bg.addColorStop(0.5, BLUE); bg.addColorStop(1, DEEP);
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = GOLD; g.lineWidth = 6; rr(g, 22, 22, W - 44, H - 44, 34); g.stroke();
    g.lineWidth = 2; rr(g, 36, 36, W - 72, H - 72, 24); g.stroke();

    /* title left, official logo top right */
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    txt(g, 'MY VISION', 68, 140, 86, '800', '#FFFFFF', 660);
    txt(g, 'BOARD', 68, 232, 86, '800', GOLD, 660);
    g.fillStyle = SAFFRON; g.fillRect(72, 256, 200, 8);
    txt(g, 'My 8 Gratitudes', 68, 318, 46, '700', '#FFFFFF', 660);
    txt(g, 'Daily Mirror Exercise', 68, 372, 40, '700', SAFFRON, 660);
    if (logo) { var lw = 262, lh = lw * logo.height / logo.width; g.drawImage(logo, W - 62 - lw, 66, lw, lh); }

    /* photo (smaller when the gratitudes have their own photos) */
    var list = [];
    S.goals.forEach(function (v, i) { if (v.trim() || S.imgs[i]) list.push({ t: v.trim(), p: S.pics[i] || 'star', d: nice(S.dates[i]), m: S.imgs[i] }); });
    var big = list.some(function (it) { return it.m; });
    if (!list.length) list.push({ t: 'Your gratitude', p: 'star', d: '' });
    var px = big ? 290 : 250, py = big ? 396 : 402, pw = big ? 500 : 580, ph = big ? 340 : 456;
    g.save(); rr(g, px, py, pw, ph, 36); g.clip();
    g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(px, py, pw, ph);
    if (S.photo) {
      var k = Math.max(pw / S.photo.width, ph / S.photo.height) * S.zoom, dw = S.photo.width * k, dh = S.photo.height * k;
      g.drawImage(S.photo, px - (dw - pw) / 2, py - (dh - ph) * S.shift, dw, dh);
    } else {
      g.fillStyle = '#FFFFFF'; g.textAlign = 'center'; g.font = '700 46px ' + FONT; g.fillText('Your photo', W / 2, py + ph / 2);
    }
    g.restore();
    g.strokeStyle = GOLD; g.lineWidth = 8; rr(g, px, py, pw, ph, 36); g.stroke();
    var name = S.name.trim();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (name) {
      var ns = 34; do { g.font = '800 ' + ns + 'px ' + FONT; ns -= 1; } while (g.measureText(name).width > 760 && ns > 22);
      var nw = Math.min(840, g.measureText(name).width + 70);
      g.fillStyle = GOLD; rr(g, (W - nw) / 2, py + ph - 18, nw, 58, 29); g.fill();
      g.fillStyle = DEEP; g.fillText(name, W / 2, py + ph + 13);
    }
    g.textBaseline = 'alphabetic';
    txt(g, 'Thank you Universe for blessing me with', W / 2, big ? 824 : 944, 40, '800', GOLD, 960);

    /* gratitudes */
    if (big) tiles(g, list); else rows(g, list);
    footer(g);
  }

  /* with photos: two columns, each gratitude beside its photo */
  function tiles(g, list) {
    var top = 846, area = 790, gap = 10, n = list.length, lines = Math.ceil(n / 2);
    var th = Math.min(204, (area - gap * (lines - 1)) / lines);
    var y0 = top + (area - (th * lines + gap * (lines - 1))) / 2;
    list.forEach(function (it, i) {
      var wide = n % 2 === 1 && i === n - 1, tw0 = wide ? W - 112 : (W - 112 - gap) / 2;
      var x = 56 + (wide ? 0 : (i % 2) * (tw0 + gap)), y = y0 + Math.floor(i / 2) * (th + gap);
      g.fillStyle = 'rgba(255,255,255,.11)'; rr(g, x, y, tw0, th, 18); g.fill();
      var is = th - 14, ix = x + 7, iy = y + 7;
      if (it.m) {
        g.save(); rr(g, ix, iy, is, is, 14); g.clip(); g.drawImage(it.m, ix, iy, is, is); g.restore();
        g.strokeStyle = GOLD; g.lineWidth = 3; rr(g, ix, iy, is, is, 14); g.stroke();
      } else icon(g, it.p, ix, iy, is);
      g.fillStyle = SAFFRON; g.beginPath(); g.arc(ix + 17, iy + 17, 17, 0, Math.PI * 2); g.fill();
      g.textAlign = 'center'; g.textBaseline = 'middle'; txt(g, String(i + 1), ix + 17, iy + 18, 21, '800', DEEP);
      var tx = ix + is + 13, tw = x + tw0 - tx - 8, dh = it.d ? 28 : 0;
      var f = fit(g, it.t, tw, th - 16 - dh, wide ? 36 : 30, 18), lh = f.size * 1.22;
      var mid = y + (th - dh) / 2;
      g.fillStyle = '#FFFFFF'; g.textAlign = 'left'; g.font = '600 ' + f.size + 'px ' + FONT;
      f.lines.forEach(function (l, j) { g.fillText(l, tx, mid + (j - (f.lines.length - 1) / 2) * lh + 1); });
      if (it.d) { g.textAlign = 'left'; txt(g, it.d, tx, y + th - 20, 21, '700', GOLD, tw); }
      g.textBaseline = 'alphabetic';
    });
  }

  /* without photos: one line per gratitude with a small drawn picture */
  function rows(g, list) {
    var top = 966, area = 666, gap = 6, n = list.length;
    var th = Math.min(124, (area - gap * (n - 1)) / n);
    var y = top + (area - (th * n + gap * (n - 1))) / 2;
    list.forEach(function (it, i) {
      g.fillStyle = 'rgba(255,255,255,.11)'; rr(g, 56, y, W - 112, th, 18); g.fill();
      var is = Math.min(th - 8, 96);
      icon(g, it.p, 66, y + (th - is) / 2, is);
      g.fillStyle = SAFFRON; g.beginPath(); g.arc(70, y + (th - is) / 2 + 8, 17, 0, Math.PI * 2); g.fill();
      g.textAlign = 'center'; g.textBaseline = 'middle'; txt(g, String(i + 1), 70, y + (th - is) / 2 + 9, 21, '800', DEEP);
      var tx = 66 + is + 18, tw = (it.d ? 842 : 1000) - tx;
      var f = fit(g, it.t, tw, th - 8, th > 100 ? 40 : 33), lh = f.size * 1.22;
      g.fillStyle = '#FFFFFF'; g.textAlign = 'left'; g.font = '600 ' + f.size + 'px ' + FONT;
      f.lines.forEach(function (l, j) { g.fillText(l, tx, y + th / 2 + (j - (f.lines.length - 1) / 2) * lh + 1); });
      if (it.d) { g.textAlign = 'right'; txt(g, it.d, W - 72, y + th / 2 + 1, 23, '700', GOLD, 150); }
      g.textBaseline = 'alphabetic';
      y += th + gap;
    });
  }

  /* footer: motto and mirror instructions */
  function footer(g) {
    g.textAlign = 'center';
    g.fillStyle = GOLD; g.fillRect(W / 2 - 160, 1649, 320, 3);
    txt(g, '“I believe, I practise, I live it, I become victorious”', W / 2, 1692, 34, '800', GOLD, 960);
    g.fillStyle = 'rgba(255,255,255,.10)'; rr(g, 56, 1710, W - 112, 108, 18); g.fill();
    g.strokeStyle = SAFFRON; g.lineWidth = 3; rr(g, 56, 1710, W - 112, 108, 18); g.stroke();
    txt(g, 'Take a colour print · Laminate it · Stick it on your mirror', W / 2, 1753, 30, '700', '#FFFFFF', 930);
    txt(g, 'Practise 2 times a day: just after waking up and just before bed', W / 2, 1797, 30, '700', GOLD, 930);
    txt(g, 'Discipline Decides Destiny', W / 2, 1849, 28, '800', SAFFRON, 940);
    txt(g, 'Daily 4:00 AM Meditation · 8:00 PM Live Session', W / 2, 1875, 20, '600', '#FFFFFF', 940);
  }

  /* ---------- screen ---------- */
  var CSS = '#bvs{position:fixed;inset:0;z-index:70;background:#0B1F45;color:#fff;overflow-y:auto;overscroll-behavior:contain;font:15px Inter,system-ui,sans-serif}' +
    '#bvs .in{max-width:520px;margin:0 auto;padding:calc(env(safe-area-inset-top,0px) + 12px) 16px calc(env(safe-area-inset-bottom,0px) + 32px)}' +
    '#bvs .hd{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}#bvs h2{font:800 20px/1.3 Montserrat,sans-serif;margin:0;color:var(--bmvs-gold,#D4AF37)}' +
    '#bvs label{display:block;margin-top:12px;font-weight:600}' +
    '#bvs input[type=text],#bvs input[type=file],#bvs input[type=date],#bvs select{box-sizing:border-box;width:100%;margin-top:4px;padding:10px;min-height:44px;border-radius:10px;border:1px solid #6E83B5;background:#fff;color:#0B1F45;font:16px Inter,system-ui,sans-serif}' +
    '#bvs input[type=range]{width:100%;min-height:36px;accent-color:#D4AF37}' +
    '#bvs button,#bvs a.btnx{display:inline-block;box-sizing:border-box;text-align:center;text-decoration:none;min-height:46px;border-radius:12px;border:2px solid var(--bmvs-gold,#D4AF37);background:transparent;color:#fff;font:700 15px Montserrat,sans-serif;padding:10px 16px;cursor:pointer}' +
    '#bvs button.pri{background:var(--bmvs-gold,#D4AF37);color:#1a1400}#bvs .row{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}#bvs .row button{flex:1 1 170px}' +
    '#bvs .tabs{display:flex;gap:8px;margin-top:12px}#bvs .tabs button{flex:1 1 0;padding:8px}#bvs .tabs button[aria-selected=true]{background:var(--bmvs-gold,#D4AF37);color:#1a1400}' +
    '#bvs .tip ol{margin:6px 0 0;padding-left:1.3em}#bvs .tip li{margin-top:4px}#bvs textarea{box-sizing:border-box;width:100%;margin-top:6px;padding:8px;border-radius:10px;border:1px solid #6E83B5;background:#fff;color:#0B1F45;font:14px Inter,system-ui,sans-serif}#bvs textarea[hidden]{display:none}' +
    '#bvs .g label.sm{margin-top:8px;font-size:13px;font-weight:500}#bvs button.rm{margin-top:8px;min-height:40px;padding:6px 12px;font-size:13px}#bvs button[hidden]{display:none}' +
    '#bvs .g{margin-top:12px;padding:10px;border:1px solid #2E4A86;border-radius:12px}#bvs .g label{margin-top:0}#bvs .two{display:flex;gap:8px;margin-top:4px}#bvs .two>*{flex:1 1 0;min-width:0}' +
    '#bvs .tip{margin-top:12px;padding:10px 12px;border:2px solid var(--bmvs-saffron,#FF9933);border-radius:12px;line-height:1.5}' +
    '#bvs .ex{margin-top:12px;padding:12px;border:1px solid var(--bmvs-gold,#D4AF37);border-radius:12px}#bvs .ex img{display:block;width:60%;margin:8px auto 0;border-radius:10px;cursor:zoom-in}#bvs .ex img.big{width:100%;cursor:zoom-out}' +
    '#bvs .tag{display:inline-block;padding:2px 10px;border-radius:99px;background:var(--bmvs-saffron,#FF9933);color:#1a1400;font:800 12px Montserrat,sans-serif}' +
    '#bvs canvas,#bvs img.out{display:block;width:100%;height:auto;border-radius:14px;margin-top:16px}#bvs .msg{margin-top:10px;font-weight:600;color:var(--bmvs-gold,#D4AF37);min-height:1.2em}' +
    '#bvs .note{font-size:13px;opacity:.85;margin:6px 0 0}';

  function el(id) { return box.querySelector('#' + id); }
  function say(t) { var m = box && el('bvsMsg'); if (m) m.textContent = t; }
  function refresh() {
    clearTimeout(timer);
    timer = setTimeout(function () { if (box) { draw(el('bvsC')); el('bvsOut').hidden = true; } }, 120);
  }
  function setPhoto(bm, restore) {
    var k = Math.min(1, 1600 / Math.max(bm.width, bm.height)), c = document.createElement('canvas');
    c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
    c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
    S.photo = c; if (!restore) { S.zoom = 1; S.shift = 0.2; keepPhoto(c); keep(); }
    el('bvsZ').value = Math.round(S.zoom * 100); el('bvsY').value = Math.round(S.shift * 100); el('bvsAdj').hidden = false;
    say(''); refresh();
  }
  function pick(file) {
    if (!file) return;
    say('Opening your photo…');
    open2(file, function (bm) { if (box) setPhoto(bm); });
  }
  function open2(file, done) {
    var viaImg = function () {
      var u = URL.createObjectURL(file);
      img(u).then(function (i) { URL.revokeObjectURL(u); if (i) done(i); else say('This photo did not open. Try another one.'); });
    };
    if (window.createImageBitmap) createImageBitmap(file, { imageOrientation: 'from-image' }).then(function (b) { done(b); if (b.close) b.close(); }, viaImg);
    else viaImg();
  }
  function pickTile(i, file) {
    if (!file) return;
    var state = S;
    say('Opening your photo…');
    open2(file, function (bm) {
      if (S !== state || !box) return;
      S.imgs[i] = square(bm); el('bvsR' + i).hidden = false; say(''); keepImgs(); refresh();
    });
  }
  function dropTile(i) { S.imgs[i] = null; el('bvsF' + i).value = ''; el('bvsR' + i).hidden = true; say(''); keepImgs(); refresh(); }
  function ready() {
    if (!S.photo) { say('First choose your photo.'); el('bvsFile').scrollIntoView({ block: 'center' }); return false; }
    if (!S.goals.some(function (x) { return x.trim(); })) { say('Write at least one gratitude.'); el('bvsG0').focus(); return false; }
    return true;
  }
  function make() {
    var c = el('bvsC'); clearTimeout(timer); draw(c);
    return new Promise(function (ok, no) { c.toBlob(function (b) { if (b) ok(b); else no(new Error('blob')); }, 'image/jpeg', 0.92); });
  }
  var FILE = 'BMVS-My-Vision-Board.jpg';
  /* keeps a long-press copy on screen for phones that block downloads */
  function show(blob) {
    var i = el('bvsOut');
    if (i.src) URL.revokeObjectURL(i.src);
    i.src = URL.createObjectURL(blob); i.hidden = false;
  }
  function save(blob) {
    var cap = window.claude && window.claude.use ? window.claude.use('downloads') : Promise.resolve(null);
    return cap.then(function (dl) {
      if (dl) return dl.save({ filename: FILE, data: blob });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = FILE;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
    });
  }
  function doSave() {
    if (!ready()) return;
    make().then(function (b) {
      show(b);
      return save(b).then(function () { say('Saved. If you do not see it, press and hold the picture below and save it.'); });
    }).catch(function () { say('Press and hold the picture below to save it.'); });
  }
  function doShare() {
    if (!ready()) return;
    make().then(function (b) {
      var file = new File([b], FILE, { type: 'image/jpeg' });
      var link = isPlay() ? 'https://www.bmvsacademy.com' : 'https://www.bmvsacademy.com/join/';
      return navigator.share({ files: [file], text: 'My Vision Board · My 8 Gratitudes 🎯 Discipline Decides Destiny.\n' + link });
    }).catch(function (e) {
      if (e && e.name === 'AbortError') return;
      say('Sharing did not work here. Press Save image and add it to your WhatsApp Status.');
    });
  }
  function canShare() {
    try { return !!(navigator.canShare && navigator.canShare({ files: [new File([new Blob(['x'])], FILE, { type: 'image/jpeg' })] })); } catch (_) { return false; }
  }

  /* A picture for a gratitude is made by the member in ChatGPT or Gemini: we only give them the words to paste. */
  function promptFor(goal) {
    return 'Make a square 3D animated illustration (not a real photo) of me, using the face in the photo I attached. ' +
      'Show that I have already achieved this: "' + goal + '". Happy, bright, golden morning light. No text, numbers or logos in the picture.';
  }
  function copyText(text, box2) {
    var byHand = function () { box2.focus(); box2.select(); try { return document.execCommand('copy'); } catch (_) { return false; } };
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(function () { return true; }, byHand);
    return Promise.resolve(byHand());
  }
  function copyPrompt(i) {
    var goal = S.goals[i].trim(), out = el('bvsQ' + i), note = el('bvsM' + i);
    if (!goal) { note.textContent = 'Write this gratitude first.'; el('bvsG' + i).focus(); return; }
    out.value = promptFor(goal); out.hidden = false;
    copyText(out.value, out).then(function (ok) {
      note.textContent = ok ? 'Copied. Open ChatGPT or Gemini, attach your photo, paste and send.' : 'Press and hold the text above to copy it.';
    });
  }
  function tab(name) {
    ['gen', 'ex', 'mir'].forEach(function (t) {
      el('bvsT_' + t).setAttribute('aria-selected', t === name ? 'true' : 'false');
      el('bvsPane_' + t).hidden = t !== name;
    });
    box.scrollTop = 0;
  }

  function row(i) {
    var opts = PICS.map(function (p) { return '<option value="' + p[0] + '">' + p[1] + '</option>'; }).join('');
    return '<div class="g"><label for="bvsG' + i + '">Gratitude ' + (i + 1) + '</label><input id="bvsG' + i + '" type="text" maxlength="' + GOAL_LEN + '" autocomplete="off" placeholder="' + HINTS[i] + '">' +
      '<div class="two"><select id="bvsP' + i + '" aria-label="Picture for gratitude ' + (i + 1) + '">' + opts + '</select>' +
      '<input id="bvsD' + i + '" type="date" aria-label="Date for gratitude ' + (i + 1) + '"></div>' +
      '<button type="button" class="rm" id="bvsK' + i + '">📋 Copy prompt for ChatGPT / Gemini</button>' +
      '<textarea id="bvsQ' + i + '" rows="4" readonly hidden aria-label="Prompt for gratitude ' + (i + 1) + '"></textarea><div class="note" id="bvsM' + i + '" role="status"></div>' +
      '<label class="sm" for="bvsF' + i + '">📷 Your photo for gratitude ' + (i + 1) + ' (optional)</label><input id="bvsF' + i + '" type="file" accept="image/*">' +
      '<button type="button" class="rm" id="bvsR' + i + '" hidden>Remove photo</button></div>';
  }
  function close() { if (box) { box.remove(); box = null; document.body.style.overflow = ''; } if (hasBoard()) document.querySelectorAll('#visionCard [data-vision="1"]').forEach(function (b) { b.textContent = '✏️ Edit Vision Board'; }); }
  function open(first) {
    if (box) { if (first === 'mir') tab('mir'); return; }
    S = load();
    if (!document.getElementById('bvsCss')) { var st = document.createElement('style'); st.id = 'bvsCss'; st.textContent = CSS; document.head.appendChild(st); }
    box = document.createElement('div'); box.id = 'bvs'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'My Vision Board');
    var rows = ''; for (var i = 0; i < MAX; i++) rows += row(i);
    box.innerHTML = '<div class="in"><div class="hd"><h2>🎯 My Vision Board · My 8 Gratitudes · Daily Mirror Exercise</h2><button type="button" id="bvsX">Close</button></div>' +
      '<div class="tabs" role="tablist"><button type="button" role="tab" id="bvsT_gen">✨ Generate</button><button type="button" role="tab" id="bvsT_ex">🖼 Example &amp; Mirror poster</button><button type="button" role="tab" id="bvsT_mir">🪞 Mirror Exercise</button></div>' +
      '<div id="bvsPane_gen" role="tabpanel">' + (hasBoard() ? '<div class="tip"><b>✏️ Editing your saved board.</b> Your photo, name, gratitudes, dates and pictures are filled in. Change anything, then tap <b>Save image</b> again.</div>' : '') +
      '<div class="tip"><b>How to make your board</b><ol>' +
      '<li>Add your photo and name.</li>' +
      '<li>Write up to 8 gratitudes with dates, as if you already have them.</li>' +
      '<li>For a picture: tap <b>Copy prompt</b>, open ChatGPT or Gemini, attach your photo, paste, send and download the picture.</li>' +
      '<li>Add that picture under the same gratitude.</li>' +
      '<li>Tap <b>Save image</b>. Take a colour print, laminate it, stick it on your mirror. Practise 2 times a day: just after waking up and just before bed.</li>' +
      '</ol><p class="note">BMVS never uploads your photos. A photo you attach in ChatGPT or Gemini goes to that app. Free plans may limit how many pictures you can make in a day.</p></div>' +
      '<label for="bvsFile">1. Choose your photo</label><input id="bvsFile" type="file" accept="image/*">' +
      '<div id="bvsAdj" hidden><label for="bvsZ">Zoom photo</label><input id="bvsZ" type="range" min="100" max="220" value="100">' +
      '<label for="bvsY">Move photo up or down</label><input id="bvsY" type="range" min="0" max="100" value="20"></div>' +
      '<label for="bvsName">2. Your name</label><input id="bvsName" type="text" maxlength="' + NAME_LEN + '" autocomplete="off">' +
      '<label>3. Your gratitudes (up to ' + MAX + ')</label><p class="note">Thank you Universe for blessing me with… Photo, picture and date are optional. Your own photo replaces the small picture.</p>' + rows +
      '<div class="msg" id="bvsMsg" role="status"></div>' +
      '<div class="row">' + (canShare() ? '<button type="button" class="pri" id="bvsShare">📤 Share to WhatsApp Status</button>' : '') +
      '<button type="button" id="bvsSave"' + (canShare() ? '' : ' class="pri"') + '>⬇ Save image</button></div>' +
      '<canvas id="bvsC" aria-label="Preview of your vision board"></canvas><img class="out" id="bvsOut" alt="Your Vision Board" hidden></div>' +
      '<div id="bvsPane_ex" role="tabpanel" hidden>' +
      '<div class="tip">🖨 Take a colour print · Laminate it · Stick it on your mirror<br>🪞 Practise 2 times a day: just after waking up and just before bed</div>' +
      '<div class="ex"><span class="tag">EXAMPLE</span> How a finished board looks. The gratitudes are hidden: every member’s board is private and stays only on their own phone. Tap the picture to enlarge.<img id="bvsEx" src="' + EXAMPLE + '" alt="Example Vision Board layout with the gratitudes hidden" loading="lazy"></div>' +
      '<div class="ex"><b>🪞 Daily Mirror Exercise · 10 affirmations</b><p class="note">The same for everyone. 30 Days Challenge.</p>' +
      '<div class="row"><a class="btnx" href="' + MIRROR_PDF + '" download="BMVS-Mirror-Exercise-30-Days.pdf" target="_blank" rel="noopener">⬇ Download poster (PDF, A4)</a></div></div></div>' +
      '<div id="bvsPane_mir" role="tabpanel" hidden>' +
      '<div class="tip"><b>📝 Note:</b> Every day, practise your <b>My 8 Gratitudes</b> and your <b>Vision Board</b> in front of the mirror: just after waking up and just before bed. Look into your own eyes and read each line aloud.</div>' +
      '<div class="ex"><b>🪞 Mirror Exercise · 30 Days Challenge · 10 affirmations</b><p class="note">Tap the picture to enlarge.</p><img id="bvsMir" src="' + MIRROR_JPG + '" alt="BMVS Mirror Exercise poster, 30 Days Challenge, 10 affirmations" loading="lazy">' +
      '<div class="row"><a class="btnx" href="' + MIRROR_JPG + '" download="BMVS-Mirror-Exercise-30-Days.jpg" target="_blank" rel="noopener">⬇ Download poster (image)</a></div></div></div></div>';
    document.body.appendChild(box); document.body.style.overflow = 'hidden';
    el('bvsName').value = S.name;
    for (var j = 0; j < MAX; j++) { el('bvsG' + j).value = S.goals[j]; el('bvsP' + j).value = S.pics[j] || 'star'; if (!el('bvsP' + j).value) el('bvsP' + j).value = 'star'; el('bvsD' + j).value = S.dates[j]; }
    var onInput = function (e) {
      var t = e.target, m = /^bvs([GPD])(\d)$/.exec(t.id);
      if (t.id === 'bvsName') { S.name = t.value; keep(); }
      else if (m) { S[m[1] === 'G' ? 'goals' : m[1] === 'P' ? 'pics' : 'dates'][+m[2]] = t.value; keep(); }
      else if (t.id === 'bvsZ') { S.zoom = t.value / 100; keep(); }
      else if (t.id === 'bvsY') { S.shift = t.value / 100; keep(); }
      else return;
      say(''); refresh();
    };
    box.addEventListener('input', onInput);
    box.addEventListener('change', function (e) {
      var f = /^bvsF(\d)$/.exec(e.target.id), file = e.target.files && e.target.files[0];
      if (e.target.id === 'bvsFile') pick(file); else if (f) pickTile(+f[1], file); else onInput(e);
    });
    box.addEventListener('click', function (e) {
      var hit = e.target.closest ? e.target.closest('button,img') : e.target, id = hit ? hit.id : '';
      var r = /^bvsR(\d)$/.exec(id), k = /^bvsK(\d)$/.exec(id), t = /^bvsT_(gen|ex|mir)$/.exec(id);
      if (r) dropTile(+r[1]);
      else if (k) copyPrompt(+k[1]);
      else if (t) tab(t[1]);
      else if (id === 'bvsX') close(); else if (id === 'bvsSave') doSave(); else if (id === 'bvsShare') doShare(); else if (id === 'bvsEx' || id === 'bvsMir') hit.classList.toggle('big');
    });
    tab(first === 'mir' ? 'mir' : 'gen');
    draw(el('bvsC'));
    loadImgs();
    loadPhoto();
    Promise.all([fonts(), logo ? logo : img('assets/bmvs-logo.png')]).then(function (r) { logo = r[1]; if (box) draw(el('bvsC')); });
  }

  /* card shown on Home and on Warrior ID */
  function card() {
    return '<div class="card" id="visionCard" style="border:2px solid var(--bmvs-gold)"><b class="m" style="font-size:17px">🎯 My Vision Board · My 8 Gratitudes</b>' +
      '<div class="mut" style="font-size:13px;margin:4px 0 8px">Daily Mirror Exercise: practise just after waking up and just before bed. Add your photo and 8 gratitudes with a photo for each, print it and stick it on your mirror.</div>' +
      (hasBoard() ? '<button type="button" class="btn" data-vision="1">✏️ Edit Vision Board</button>' : '<button type="button" class="btn" data-vision="1">Make my board</button>') + ' <button type="button" class="btn" data-vision="mir">🪞 Mirror Exercise</button></div>';
  }
  document.addEventListener('click', function (e) { var v = e.target.closest && e.target.closest('[data-vision]'); if (v) open(v.getAttribute('data-vision')); });

  window.bmvsVision = { open: open, close: close, card: card };
})();
