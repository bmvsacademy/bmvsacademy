/* 30 Dec 2026: Pavan - My 2027 Vision Board. A member picks a photo, writes up to 4 goals and saves or shares
   a 1080 x 1920 board (WhatsApp Status size). Everything is drawn on the phone with canvas: no upload, no server,
   no database reads or writes. Only the typed text is kept, on this phone (localStorage). */
(function () {
  'use strict';
  var W = 1080, H = 1920, MAX = 4, GOAL_LEN = 70, NAME_LEN = 40;
  var FONT = 'Montserrat, "Noto Sans Telugu", sans-serif';
  var HINTS = ['e.g. Wake up at 4 AM every day', 'e.g. Double my business income', 'e.g. Walk 10,000 steps daily', 'e.g. Read 24 books'];
  var S = null, box = null, logo = null, timer = 0;

  var col = function (n, d) { var v = getComputedStyle(document.documentElement).getPropertyValue('--bmvs-' + n).trim(); return v || d; };
  var GOLD, BLUE, DEEP, SAFFRON;
  function colours() { GOLD = col('gold', '#D4AF37'); BLUE = col('royal-blue', '#0F3D91'); DEEP = col('blue-deep', '#0B1F45'); SAFFRON = col('saffron', '#FF9933'); }

  function ctxName() { try { return (window.bmvsCtx && window.bmvsCtx.name) || ''; } catch (_) { return ''; } }
  function ctxKey() { try { return 'bmvsVision:' + ((window.bmvsCtx && window.bmvsCtx.me) || 'me'); } catch (_) { return 'bmvsVision:me'; } }
  function isPlay() { return !!(window.isPlay && window.isPlay()); }

  function load() {
    var o = {};
    try { o = JSON.parse(localStorage.getItem(ctxKey()) || '{}') || {}; } catch (_) { }
    var goals = Array.isArray(o.goals) ? o.goals.slice(0, MAX) : [];
    while (goals.length < MAX) goals.push('');
    return { name: String(o.name || ctxName()).slice(0, NAME_LEN), goals: goals.map(function (g) { return String(g || '').slice(0, GOAL_LEN); }), photo: null, zoom: 1, shift: 0.3 };
  }
  function keep() { try { localStorage.setItem(ctxKey(), JSON.stringify({ name: S.name, goals: S.goals })); } catch (_) { } }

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
  /* largest text size at which the goal fits inside its tile */
  function fit(g, text, maxW, maxH, from) {
    var size = from, lines;
    for (; size >= 24; size -= 2) {
      g.font = '600 ' + size + 'px ' + FONT;
      lines = wrap(g, text, maxW);
      if (lines.length * size * 1.3 <= maxH) return { size: size, lines: lines };
    }
    return { size: 24, lines: lines.slice(0, Math.max(1, Math.floor(maxH / 31))) };
  }
  function oneLine(g, text, y, size, weight, colour, max) {
    g.fillStyle = colour;
    do { g.font = weight + ' ' + size + 'px ' + FONT; size -= 2; } while (g.measureText(text).width > max && size > 18);
    g.fillText(text, W / 2, y);
  }

  function draw(c) {
    var g = c.getContext('2d');
    colours();
    c.width = W; c.height = H;
    var bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, DEEP); bg.addColorStop(0.55, BLUE); bg.addColorStop(1, DEEP);
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = GOLD; g.lineWidth = 6; rr(g, 26, 26, W - 52, H - 52, 34); g.stroke();
    g.lineWidth = 2; rr(g, 40, 40, W - 80, H - 80, 24); g.stroke();

    /* title left, official logo top right */
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.fillStyle = '#FFFFFF'; g.font = '800 58px ' + FONT; g.fillText('MY', 80, 130);
    g.fillStyle = GOLD; g.font = '800 130px ' + FONT; g.fillText('2027', 74, 245);
    g.fillStyle = '#FFFFFF'; g.font = '800 58px ' + FONT; g.fillText('VISION BOARD', 80, 318);
    g.fillStyle = SAFFRON; g.fillRect(82, 340, 300, 8);
    if (logo) { var lw = 290, lh = lw * logo.height / logo.width; g.drawImage(logo, W - 72 - lw, 70, lw, lh); }

    /* photo */
    var px = 80, py = 385, pw = 920, ph = 740;
    g.save(); rr(g, px, py, pw, ph, 40); g.clip();
    g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(px, py, pw, ph);
    if (S.photo) {
      var k = Math.max(pw / S.photo.width, ph / S.photo.height) * S.zoom, dw = S.photo.width * k, dh = S.photo.height * k;
      g.drawImage(S.photo, px - (dw - pw) / 2, py - (dh - ph) * S.shift, dw, dh);
    } else {
      g.fillStyle = '#FFFFFF'; g.textAlign = 'center'; g.font = '700 46px ' + FONT; g.fillText('Your photo', W / 2, py + ph / 2);
    }
    g.restore();
    g.strokeStyle = GOLD; g.lineWidth = 8; rr(g, px, py, pw, ph, 40); g.stroke();

    /* name */
    var name = S.name.trim();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (name) {
      var ns = 50; do { g.font = '800 ' + ns + 'px ' + FONT; ns -= 2; } while (g.measureText(name).width > 760 && ns > 24);
      var nw = Math.min(840, g.measureText(name).width + 90);
      g.fillStyle = GOLD; rr(g, (W - nw) / 2, py + ph - 46, nw, 92, 46); g.fill();
      g.fillStyle = DEEP; g.fillText(name, W / 2, py + ph + 2);
    }

    /* goals */
    var goals = S.goals.map(function (x) { return x.trim(); }).filter(Boolean);
    var shown = goals.length ? goals : ['Your 2027 goal'];
    var top = 1200, area = 500, gap = 18, n = shown.length;
    var th = Math.min(n === 1 ? 280 : 180, (area - gap * (n - 1)) / n);
    var y = top + (area - (th * n + gap * (n - 1))) / 2;
    shown.forEach(function (text, i) {
      g.fillStyle = 'rgba(255,255,255,.11)'; rr(g, 70, y, W - 140, th, 26); g.fill();
      g.fillStyle = SAFFRON; g.beginPath(); g.arc(136, y + th / 2, 34, 0, Math.PI * 2); g.fill();
      g.fillStyle = DEEP; g.textAlign = 'center'; g.font = '800 36px ' + FONT; g.fillText(String(i + 1), 136, y + th / 2 + 2);
      var f = fit(g, text, 760, th - 22, n === 1 ? 62 : 46), lh = f.size * 1.3;
      g.fillStyle = '#FFFFFF'; g.textAlign = 'left'; g.font = '600 ' + f.size + 'px ' + FONT;
      f.lines.forEach(function (l, j) { g.fillText(l, 196, y + th / 2 + (j - (f.lines.length - 1) / 2) * lh + 2); });
      y += th + gap;
    });

    /* footer */
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillStyle = GOLD; g.fillRect(W / 2 - 160, 1724, 320, 3);
    oneLine(g, 'Discipline Decides Destiny', 1784, 56, '800', GOLD, 940);
    oneLine(g, 'Daily 4:00 AM Meditation · 8:00 PM Live Session', 1832, 30, '600', '#FFFFFF', 940);
    oneLine(g, 'www.bmvsacademy.com', 1868, 28, '700', '#FFFFFF', 900);
  }

  /* ---------- screen ---------- */
  var CSS = '#bvs{position:fixed;inset:0;z-index:70;background:#0B1F45;color:#fff;overflow-y:auto;overscroll-behavior:contain;font:15px Inter,system-ui,sans-serif}' +
    '#bvs .in{max-width:520px;margin:0 auto;padding:calc(env(safe-area-inset-top,0px) + 12px) 16px calc(env(safe-area-inset-bottom,0px) + 32px)}' +
    '#bvs .hd{display:flex;justify-content:space-between;align-items:center;gap:10px}#bvs h2{font:800 20px Montserrat,sans-serif;margin:0;color:var(--bmvs-gold,#D4AF37)}' +
    '#bvs label{display:block;margin-top:12px;font-weight:600}' +
    '#bvs input[type=text],#bvs input[type=file]{box-sizing:border-box;width:100%;margin-top:4px;padding:10px;min-height:44px;border-radius:10px;border:1px solid #6E83B5;background:#fff;color:#0B1F45;font:16px Inter,system-ui,sans-serif}' +
    '#bvs input[type=range]{width:100%;min-height:36px;accent-color:#D4AF37}' +
    '#bvs button{min-height:46px;border-radius:12px;border:2px solid var(--bmvs-gold,#D4AF37);background:transparent;color:#fff;font:700 15px Montserrat,sans-serif;padding:8px 16px;cursor:pointer}' +
    '#bvs button.pri{background:var(--bmvs-gold,#D4AF37);color:#1a1400}#bvs .row{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}#bvs .row button{flex:1 1 170px}' +
    '#bvs canvas,#bvs img.out{display:block;width:100%;height:auto;border-radius:14px;margin-top:16px}#bvs .msg{margin-top:10px;font-weight:600;color:var(--bmvs-gold,#D4AF37);min-height:1.2em}' +
    '#bvs .note{font-size:13px;opacity:.85;margin:6px 0 0}';

  function el(id) { return box.querySelector('#' + id); }
  function say(t) { var m = box && el('bvsMsg'); if (m) m.textContent = t; }
  function refresh() {
    clearTimeout(timer);
    timer = setTimeout(function () { if (box) { draw(el('bvsC')); el('bvsOut').hidden = true; } }, 60);
  }
  function setPhoto(bm) {
    var k = Math.min(1, 1600 / Math.max(bm.width, bm.height)), c = document.createElement('canvas');
    c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
    c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
    S.photo = c; S.zoom = 1; S.shift = 0.3;
    el('bvsZ').value = 100; el('bvsY').value = 30; el('bvsAdj').hidden = false;
    say(''); refresh();
  }
  function pick(file) {
    if (!file) return;
    say('Opening your photo…');
    var viaImg = function () {
      var u = URL.createObjectURL(file);
      img(u).then(function (i) { URL.revokeObjectURL(u); if (i) setPhoto(i); else say('This photo did not open. Try another one.'); });
    };
    if (window.createImageBitmap) createImageBitmap(file, { imageOrientation: 'from-image' }).then(function (b) { setPhoto(b); if (b.close) b.close(); }, viaImg);
    else viaImg();
  }
  function ready() {
    if (!S.photo) { say('First choose your photo.'); el('bvsFile').scrollIntoView({ block: 'center' }); return false; }
    if (!S.goals.some(function (x) { return x.trim(); })) { say('Write at least one goal.'); el('bvsG0').focus(); return false; }
    return true;
  }
  function make() {
    var c = el('bvsC'); clearTimeout(timer); draw(c);
    return new Promise(function (ok, no) { c.toBlob(function (b) { if (b) ok(b); else no(new Error('blob')); }, 'image/jpeg', 0.92); });
  }
  var FILE = 'BMVS-My-2027-Vision.jpg';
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
      return navigator.share({ files: [file], text: 'My 2027 Vision 🎯 Discipline Decides Destiny.\n' + link });
    }).catch(function (e) {
      if (e && e.name === 'AbortError') return;
      say('Sharing did not work here. Press Save image and add it to your WhatsApp Status.');
    });
  }
  function canShare() {
    try { return !!(navigator.canShare && navigator.canShare({ files: [new File([new Blob(['x'])], FILE, { type: 'image/jpeg' })] })); } catch (_) { return false; }
  }

  function close() { if (box) { box.remove(); box = null; document.body.style.overflow = ''; } }
  function open(opts) {
    opts = opts || {};
    if (box) return;
    S = load();
    if (!document.getElementById('bvsCss')) { var st = document.createElement('style'); st.id = 'bvsCss'; st.textContent = CSS; document.head.appendChild(st); }
    box = document.createElement('div'); box.id = 'bvs'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'My 2027 Vision Board');
    box.innerHTML = '<div class="in"><div class="hd"><h2>🎯 My 2027 Vision Board</h2>' + (opts.preview ? '' : '<button type="button" id="bvsX">Close</button>') + '</div>' +
      '<p class="note">Your photo stays on your phone. Nothing is uploaded.</p>' +
      '<label for="bvsFile">1. Choose your photo</label><input id="bvsFile" type="file" accept="image/*">' +
      '<div id="bvsAdj" hidden><label for="bvsZ">Zoom photo</label><input id="bvsZ" type="range" min="100" max="220" value="100">' +
      '<label for="bvsY">Move photo up or down</label><input id="bvsY" type="range" min="0" max="100" value="30"></div>' +
      '<label for="bvsName">2. Your name</label><input id="bvsName" type="text" maxlength="' + NAME_LEN + '" autocomplete="off">' +
      '<label for="bvsG0">3. Your 2027 goals (1 to ' + MAX + ')</label>' +
      HINTS.map(function (h, i) { return '<input id="bvsG' + i + '" type="text" maxlength="' + GOAL_LEN + '" autocomplete="off" placeholder="' + h + '" aria-label="Goal ' + (i + 1) + '">'; }).join('') +
      '<div class="msg" id="bvsMsg" role="status"></div>' +
      '<div class="row">' + (!opts.preview && canShare() ? '<button type="button" class="pri" id="bvsShare">📤 Share to WhatsApp Status</button>' : '') +
      '<button type="button" id="bvsSave"' + (opts.preview || !canShare() ? ' class="pri"' : '') + '>⬇ Save image</button></div>' +
      '<canvas id="bvsC" aria-label="Preview of your vision board"></canvas><img class="out" id="bvsOut" alt="Your 2027 Vision Board" hidden></div>';
    document.body.appendChild(box); document.body.style.overflow = 'hidden';
    el('bvsName').value = S.name;
    S.goals.forEach(function (v, i) { el('bvsG' + i).value = v; });
    box.addEventListener('input', function (e) {
      var t = e.target;
      if (t.id === 'bvsName') { S.name = t.value; keep(); }
      else if (/^bvsG\d$/.test(t.id)) { S.goals[+t.id.slice(4)] = t.value; keep(); }
      else if (t.id === 'bvsZ') S.zoom = t.value / 100;
      else if (t.id === 'bvsY') S.shift = t.value / 100;
      else return;
      say(''); refresh();
    });
    el('bvsFile').addEventListener('change', function (e) { pick(e.target.files && e.target.files[0]); });
    box.addEventListener('click', function (e) {
      var id = e.target.id;
      if (id === 'bvsX') close(); else if (id === 'bvsSave') doSave(); else if (id === 'bvsShare') doShare();
    });
    draw(el('bvsC'));
    Promise.all([fonts(), logo ? logo : img(opts.logo || 'assets/bmvs-logo.png')]).then(function (r) { logo = r[1]; if (box) draw(el('bvsC')); });
  }

  /* card shown on Home and on Warrior ID */
  function card() {
    return '<div class="card" id="visionCard" style="border:2px solid var(--bmvs-gold)"><b class="m" style="font-size:17px">🎯 My 2027 Vision Board</b>' +
      '<div class="mut" style="font-size:13px;margin:4px 0 8px">Add your photo and your goals. Save it or put it on your WhatsApp Status.</div>' +
      '<button type="button" class="btn" data-vision="1">Make my board</button></div>';
  }
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-vision]')) open(); });

  window.bmvsVision = { open: open, close: close, card: card };
})();
