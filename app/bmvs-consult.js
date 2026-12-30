/* 30 Dec 2026: Pavan - paid 1:1 video consultation booking (30 minutes, WhatsApp video call only).
   The Founder adds his free times; members pick one and pay. Bookings are created and confirmed only by the
   BMVS Consult server script, which checks every payment with Razorpay. This file cannot confirm a booking.
   Data: config/consult (settings), config/consultLaunch {sold}, consultSlots/{yyyy-mm-dd_HHMM}, consults/{id}. */
(function () {
  'use strict';
  var DEF = { price: 499, launchPrice: 199, launchLimit: 20, launchOn: true, cap: 0, paused: false, openAt: Date.parse('2027-01-01T00:00:00+05:30'), wa: '7794824135', api: '' };
  var PLAN_AMOUNTS = [9, 90, 99, 900, 999, 5555];          // the payment auto-verify treats these as membership
  var API_RE = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;
  var LEAD_MS = 60 * 60000;
  var S = { ctx: null, cfg: null, cfgAt: 0, cfgBusy: false, denied: false, sold: 0, srv: null, srvUrl: '', slots: null, slotsAt: 0, slotsBusy: false,
    mine: null, mineAt: 0, mineBusy: false, mineUid: '', date: '', slot: '', f: {}, busy: '', msg: '', done: '', pend: '', fee: 0, move: '', moveSlot: '' };
  var A = { rows: null, last: null, more: false, busy: false, up: null, stats: null, statsAt: 0, fd: '', fp: '', fs: '', add: {}, msg: '', set: null, setMsg: '', move: '', cancel: '' };

  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var fs = function () { return firebase.firestore(); };
  var now = function () { return Date.now(); };
  var ist = function (ms) { return new Date(ms + 19800000).toISOString(); };
  var today = function () { return ist(now()).slice(0, 10); };
  var startMs = function (d, t) { return Date.parse(d + 'T' + t + ':00+05:30'); };
  var rs = function (n) { return '₹' + (+n || 0).toLocaleString('en-IN'); };
  var dayName = function (d) { return new Date(d + 'T12:00:00+05:30').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }); };
  var t12 = function (t) { var p = String(t || '').split(':'), h = +p[0]; return ((h % 12) || 12) + ':' + (p[1] || '00') + (h < 12 ? ' AM' : ' PM'); };
  var end30 = function (d, t) { return ist(startMs(d, t) + 30 * 60000).slice(11, 16); };
  var waNum = function () { var w = String((S.cfg || DEF).wa || DEF.wa).replace(/\D/g, ''); return w.length === 10 ? '91' + w : w; };
  var waShow = function () { var w = waNum().slice(-10); return w.slice(0, 5) + ' ' + w.slice(5); };
  var apiOk = function (u) { return API_RE.test(u || '') || (window.BMVS_USE_EMULATOR && /^http:\/\/(127\.0\.0\.1|localhost)/.test(u || '')); };
  function redraw() { if (S.ctx && S.ctx.render) S.ctx.render(); }
  function isPlay() { return !!(window.isPlay && window.isPlay()); }

  /* ---------- loading ---------- */
  function loadCfg(force) {
    if (S.cfgBusy || (!force && now() - S.cfgAt < 60000)) return;
    S.cfgBusy = true;
    fs().doc('config/consult').get().then(function (d) {
      S.denied = false; S.cfg = Object.assign({}, DEF, d.exists ? d.data() : {});
      return fs().doc('config/consultLaunch').get().then(function (l) { S.sold = l.exists ? +l.data().sold || 0 : 0; });
    }).catch(function (e) {
      S.cfg = S.cfg || Object.assign({}, DEF); S.denied = !!(e && e.code === 'permission-denied');
    }).then(function () { S.cfgBusy = false; S.cfgAt = now(); ping(); redraw(); });
  }
  function ping(force) {
    var u = S.cfg && S.cfg.api;
    if (!apiOk(u)) { S.srv = false; S.srvUrl = ''; return; }
    if (!force && S.srvUrl === u && S.srv !== null) return;
    S.srvUrl = u; S.srv = null;
    fetch(u).then(function (r) { return r.json(); }).then(function (j) { S.srv = !!(j && j.app === 'bmvs-consult' && j.ready); })
      .catch(function () { S.srv = false; }).then(function () { redraw(); });
  }
  function loadSlots(force) {
    if (S.slotsBusy || (!force && now() - S.slotsAt < 30000)) return;
    S.slotsBusy = true;
    fs().collection('consultSlots').where('d', '>=', today()).orderBy('d').limit(300).get().then(function (q) {
      S.slots = q.docs.map(function (x) { return Object.assign({ id: x.id }, x.data()); })
        .sort(function (a, b) { return (a.d + a.t).localeCompare(b.d + b.t); });
    }).catch(function (e) { S.slots = []; if (e && e.code === 'permission-denied') S.denied = true; })
      .then(function () { S.slotsBusy = false; S.slotsAt = now(); redraw(); });
  }
  function loadMine(force) {
    var uid = S.ctx && S.ctx.uid;
    if (!uid || S.mineBusy || (!force && S.mineUid === uid && now() - S.mineAt < 30000)) return;
    S.mineBusy = true; S.mineUid = uid;
    fs().collection('consults').where('uid', '==', uid).limit(50).get().then(function (q) {
      S.mine = q.docs.map(function (x) { return x.data(); }).sort(function (a, b) { return b.createdAt - a.createdAt; });
    }).catch(function () { S.mine = []; }).then(function () { S.mineBusy = false; S.mineAt = now(); redraw(); });
  }

  /* ---------- what is true right now ---------- */
  function offerOn() { var c = S.cfg || DEF; return !!c.launchOn && S.sold < c.launchLimit; }
  function feeNow() { var c = S.cfg || DEF; return offerOn() ? +c.launchPrice : +c.price; }
  function openState() {
    var c = S.cfg || DEF;
    if (c.paused) return 'paused';
    if (now() < c.openAt) return 'soon';
    if (!apiOk(c.api) || S.srv === false) return 'setup';
    return S.srv === null ? 'checking' : 'open';
  }
  function openLabel() {
    var c = S.cfg || DEF;
    return 'Launching ' + new Date(c.openAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
  }
  function freeSlots() {
    var c = S.cfg || DEF, L = S.slots || [], used = {};
    var active = function (s) { return s.st === 'booked' || (s.st === 'held' && s.until > now() && s.bid !== S.pend); };
    L.forEach(function (s) { if (active(s)) used[s.d] = (used[s.d] || 0) + 1; });
    return L.filter(function (s) {
      return !active(s) && (s.st === 'open' || s.st === 'held') && startMs(s.d, s.t) - now() >= LEAD_MS && !(+c.cap > 0 && (used[s.d] || 0) >= +c.cap);
    });
  }

  /* ---------- member screens ---------- */
  function priceHtml(big) {
    var c = S.cfg || DEF, sz = big ? 34 : 22;
    if (!offerOn()) return '<span style="font:800 ' + sz + 'px Montserrat,sans-serif">' + rs(c.price) + '</span>';
    return '<s style="opacity:.65;font-size:' + Math.round(sz * .6) + 'px">' + rs(c.price) + '</s> <span style="font:800 ' + sz + 'px Montserrat,sans-serif;color:#D4AF37">' + rs(c.launchPrice) + '</span>';
  }
  function offerLine() {
    var c = S.cfg || DEF;
    return offerOn() ? '<div style="display:inline-block;margin:0 0 6px;padding:4px 12px;border-radius:20px;background:#FF9933;color:#fff;font:800 12px Montserrat,sans-serif">🎉 NEW YEAR LAUNCH OFFER · FIRST ' + (+c.launchLimit) + ' BOOKINGS</div>' : '';
  }
  var BLUE = 'background:linear-gradient(160deg,#0B1F45,#0F3D91);color:#fff;border:2px solid #D4AF37;text-align:center';
  function hero() {
    return '<div class="card" style="' + BLUE + '">' + offerLine() +
      '<h2 class="m" style="color:#fff;margin:4px 0">BOOK YOUR PERSONAL CONSULTATION</h2>' +
      '<div style="margin:6px 0">30 MINUTES · ' + priceHtml(true) + '</div>' +
      '<div style="font:800 13px Montserrat,sans-serif;letter-spacing:.08em;color:#D4AF37">WHATSAPP VIDEO CALL ONLY</div>' +
      '<p style="margin:10px 0 0;color:#dfe6f5">Get the right information, guidance and clarity through a personal 30-minute video consultation.</p>' +
      '<div style="margin-top:10px;font-size:13px;color:#dfe6f5">Duration 30 minutes · Purpose: Personal Guidance &amp; Information · Audio calls are not accepted.</div></div>';
  }
  function joinSteps() {
    return '<div style="margin-top:10px"><b>Consultation Mode: WhatsApp Video Call ONLY.</b> Audio calls are not accepted.' +
      '<ol style="margin:8px 0;padding-left:20px"><li>Save BMVS WhatsApp <b>' + waShow() + '</b>.</li><li>Send your Booking ID on WhatsApp now.</li><li>At your time, make a <b>WhatsApp video call</b> to this number.</li></ol></div>';
  }
  function waBtn(b) {
    var text = 'BMVS consultation booking\nBooking ID: ' + b.bid + '\nName: ' + b.name + '\nDate: ' + dayName(b.date) + ', ' + t12(b.start) + ' IST';
    return '<a class="btn" style="background:#1f9d55;width:100%;text-align:center" target="_blank" rel="noopener" href="https://wa.me/' + waNum() + '?text=' + encodeURIComponent(text) + '">WhatsApp: send Booking ID</a>';
  }
  var RULES_TEXT = 'You can change the time once, up to the previous day. If you miss the call there is no refund. If BMVS cancels, you get a new time or a refund.';
  function when(b) { return '<b>' + esc(dayName(b.date)) + ' · ' + t12(b.start) + ' – ' + t12(b.end) + '</b> IST'; }
  function slotPicker(sel, attr) {
    var F = freeSlots(), dates = [];
    F.forEach(function (s) { if (dates.indexOf(s.d) < 0) dates.push(s.d); });
    if (S.slots === null) return '<p class="mut">Loading times…</p>';
    if (!F.length) return '<p style="margin:8px 0"><b>No slots available right now.</b><br><span class="mut">Please check again soon.</span></p>';
    var d = dates.indexOf(S.date) >= 0 ? S.date : dates[0];
    var chip = function (a, v, on, label) { return '<button type="button" class="btn' + (on ? '' : ' g') + '" data-cns="' + a + '" data-v="' + esc(v) + '" style="min-height:44px;padding:8px 14px">' + esc(label) + '</button>'; };
    return '<div class="mut" style="margin:6px 0 4px">Choose a date</div><div style="display:flex;gap:6px;flex-wrap:wrap">' + dates.map(function (x) { return chip('date', x, x === d, dayName(x)); }).join('') + '</div>' +
      '<div class="mut" style="margin:10px 0 4px">Choose a time (IST)</div><div style="display:flex;gap:6px;flex-wrap:wrap">' + F.filter(function (s) { return s.d === d; }).map(function (s) { return chip(attr, s.id, s.id === sel, t12(s.t)); }).join('') + '</div>';
  }
  function field(id, key, label, value, extra) {
    var v = S.f[key] !== undefined ? S.f[key] : value;
    return '<label class="f">' + label + '<input id="' + id + '" data-cnsf="' + key + '" value="' + esc(v) + '" ' + (extra || '') + '></label>';
  }
  function formHtml() {
    var c = S.ctx, fee = S.fee || feeNow(), can = !!S.slot && freeSlots().some(function (s) { return s.id === S.slot; });
    return '<div class="card"><h3 class="m" style="margin-top:0">1. Pick your time</h3>' + slotPicker(S.slot, 'slot') + '</div>' +
      (!(S.slots && freeSlots().length) ? '' : '<div class="card"><h3 class="m" style="margin-top:0">2. Your details</h3>' +
        field('cnsName', 'name', 'Full Name', c.name || '', 'maxlength="80" autocomplete="name"') +
        field('cnsPhone', 'phone', 'WhatsApp Mobile Number', c.phone || '', 'inputmode="tel" maxlength="15" autocomplete="tel"') +
        field('cnsEmail', 'email', 'Email Address (optional)', c.email || '', 'type="email" maxlength="120" autocomplete="email"') +
        field('cnsPurpose', 'purpose', 'Purpose of Consultation', '', 'maxlength="120" placeholder="Example: business growth, career, BMVS program"') +
        '<label class="f">Questions or Information Required<textarea id="cnsQ" data-cnsf="questions" rows="4" maxlength="1000" placeholder="What do you want to ask?">' + esc(S.f.questions || '') + '</textarea></label>' +
        '<p class="mut" style="margin:6px 0">' + RULES_TEXT + '</p>' +
        (S.msg ? '<p style="color:#b42318;font-weight:700">' + esc(S.msg) + '</p>' : '') +
        '<button type="button" class="btn" data-cns="book" ' + (S.busy || !can ? 'disabled' : '') + ' style="width:100%;font-size:18px;background:#D4AF37;color:#1a1400">' + (S.busy ? esc(S.busy) : can ? 'BOOK NOW – ' + rs(fee) : 'Choose a time first') + '</button>' +
        '<p class="mut" style="margin:6px 0 0;font-size:12px">Secure payment by Razorpay. Your time is confirmed only after the payment is verified.</p></div>');
  }
  function moveHtml(b) {
    return '<div style="margin-top:10px;border-top:1px solid var(--line);padding-top:8px"><b>Choose your new time</b>' + slotPicker(S.moveSlot, 'mslot') +
      '<div style="display:flex;gap:6px;margin-top:10px"><button class="btn" type="button" data-cns="movego" data-v="' + b.bid + '"' + (S.moveSlot && !S.busy ? '' : ' disabled') + '>' + (S.busy ? esc(S.busy) : 'Confirm new time') + '</button><button class="btn g" type="button" data-cns="moveoff">Close</button></div></div>';
  }
  function mineHtml() {
    if (!S.mine) return '';
    var L = S.mine.filter(function (b) { return b.payStatus !== 'created' || (b.status === 'pending' && now() - b.createdAt < 864e5); }).slice(0, 10);
    if (!L.length) return '';
    var NAMES = { confirmed: 'Confirmed', pending: 'Payment not completed', 'needs-slot': 'Choose a new time', completed: 'Completed', cancelled: 'Cancelled', 'no-show': 'Missed', expired: 'Expired' };
    return '<div class="card"><h3 class="m" style="margin-top:0">My consultations</h3>' + L.map(function (b) {
      var live = b.status === 'confirmed' && now() < startMs(b.date, b.end);
      var canMove = b.payStatus === 'paid' && (b.status === 'needs-slot' || (live && !(+b.moves >= 1) && today() < b.date));
      return '<div style="padding:10px 0;border-bottom:1px solid var(--line)"><span class="lv">' + esc(NAMES[b.status] || b.status) + '</span><div style="margin:6px 0">' + when(b) + '</div><div class="mut" style="font-size:13px">Booking ID ' + esc(b.bid) + ' · ' + rs(b.fee) +
        (b.payStatus === 'refund-due' ? ' · Refund is being processed' : b.payStatus === 'refunded' ? ' · Refunded' : '') + '</div>' +
        (live ? joinSteps() + waBtn(b) : '') +
        (b.status === 'needs-slot' ? '<p style="margin:6px 0">Your payment is safe. This time is not available, so please choose a new one.</p>' : '') +
        (b.status === 'pending' ? '<div style="margin-top:8px"><button class="btn g" type="button" data-cns="check" data-v="' + b.bid + '">' + (S.busy ? esc(S.busy) : 'I have paid: check my payment') + '</button></div>' : '') +
        (S.move === b.bid ? moveHtml(b) : canMove ? '<div style="margin-top:8px"><button class="btn g" type="button" data-cns="move" data-v="' + b.bid + '">' + (b.status === 'needs-slot' ? 'Choose a new time' : 'Change time') + '</button></div>' : '') + '</div>';
    }).join('') + '</div>';
  }
  function doneHtml(b) {
    return '<div class="card" style="border:3px solid #1a7f37;text-align:center"><div style="font-size:40px">✅</div><h2 class="m" style="margin:4px 0">Your 30-minute consultation has been successfully booked!</h2>' +
      '<p style="margin:4px 0" lang="te">మీ 30 నిమిషాల వ్యక్తిగత కన్సల్టేషన్ బుకింగ్ విజయవంతంగా పూర్తయింది!</p>' +
      '<p style="margin:8px 0">' + when(b) + '<br>Booking ID <b>' + esc(b.bid) + '</b> · Paid ' + rs(b.fee) + '</p><div style="text-align:left">' + joinSteps() + '</div>' + waBtn(b) +
      '<p class="mut" style="margin:8px 0">' + RULES_TEXT + '</p><button class="btn g" type="button" data-cns="doneoff">Done</button></div>';
  }
  function view(ctx) {
    S.ctx = ctx;
    if (isPlay()) return '<div class="card mut">Consultation booking is not available in this version of the app.</div>';
    loadCfg(); if (!S.cfg) return '<div class="card mut">Loading…</div>';
    var st = openState(), owner = !!ctx.owner;
    loadMine();
    if (S.done) { var b = (S.mine || []).filter(function (x) { return x.bid === S.done; })[0]; if (b) return doneHtml(b) ; }
    var h = hero();
    if (owner) h += '<button class="btn" type="button" data-go="consadm" style="width:100%;margin:0 0 8px">⚙ Add my free times and manage bookings</button>';
    var canBook = st === 'open' || (owner && S.srv === true && (st === 'soon' || st === 'paused'));
    if (canBook || (S.mine || []).length) loadSlots();
    if (st === 'soon') h += '<div class="card" style="text-align:center;border:2px solid #D4AF37"><h3 class="m" style="margin:0">🗓 ' + openLabel() + '</h3><p class="mut" style="margin:6px 0 0">Booking opens at 12:00 AM. ' + (offerOn() ? 'The first ' + (+S.cfg.launchLimit) + ' bookings get ' + rs(S.cfg.launchPrice) + '.' : '') + '</p></div>';
    else if (st === 'paused') h += '<div class="card mut">Bookings are paused. Please check again soon.</div>';
    else if (st === 'setup') h += '<div class="card mut">Bookings are opening soon. Please check again.</div>';
    else if (st === 'checking') h += '<div class="card mut">Loading…</div>';
    if (owner && (st === 'soon' || st === 'paused') && canBook) h += '<div class="card mut">Founder test: members cannot book yet, you can.</div>';
    return h + mineHtml() + (canBook ? formHtml() : '');
  }
  function homeCard(ctx) {
    S.ctx = ctx;
    if (isPlay()) return '';
    loadCfg(); if (!S.cfg || (S.cfg.paused && !ctx.owner)) return '';
    var st = openState();
    return '<div class="hdc" style="border:2px solid #D4AF37"><div style="font:800 11px Montserrat,sans-serif;letter-spacing:.08em;color:#c05f00">' + (offerOn() ? '🎉 NEW YEAR LAUNCH OFFER · FIRST ' + (+S.cfg.launchLimit) : 'PERSONAL GUIDANCE') + '</div>' +
      '<div class="m" style="font-weight:800;font-size:17px;margin:4px 0">📞 1:1 Video Consultation with Pavan Chary</div>' +
      '<div class="mut" style="font-size:13px">30 minutes · WhatsApp video call · ' + (offerOn() ? '<s>' + rs(S.cfg.price) + '</s> <b>' + rs(S.cfg.launchPrice) + '</b>' : '<b>' + rs(S.cfg.price) + '</b>') + (st === 'soon' ? ' · ' + openLabel() : '') + '</div>' +
      '<button class="hdb" data-go="consult">' + (st === 'open' ? 'Book a Consultation' : 'View') + '</button></div>';
  }

  /* ---------- member actions ---------- */
  var WHY = { login: 'Please log out and log in again.', 'not-open': 'Booking is not open yet.', paused: 'Bookings are paused.', 'too-many': 'Too many tries. Please wait an hour.', fields: 'Please fill your name, WhatsApp number, purpose and questions.',
    email: 'That email address is not correct.', gone: 'That time is no longer available. Please choose another.', taken: 'Someone just took that time. Please choose another.', 'day-full': 'That day is full. Please choose another day.',
    busy: 'The server is busy. Please try again.', 'no-payment': 'No payment found for this booking yet. If money left your account, check again after 5 minutes.', 'not-allowed': 'The time can be changed once, up to the previous day.' };
  var why = function (r) { return WHY[r && r.why] || 'Something went wrong. Please try again.'; };
  function api(o) {
    return firebase.auth().currentUser.getIdToken().then(function (t) {
      o.idToken = t;
      return fetch(S.cfg.api, { method: 'POST', body: JSON.stringify(o) }).then(function (r) { return r.json(); });
    });
  }
  function loadRzp() {
    if (window.Razorpay) return Promise.resolve();
    return new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js'; s.onload = ok; s.onerror = function () { s.remove(); no(new Error('checkout')); };
      document.head.appendChild(s);
    });
  }
  function refresh() { S.slotsAt = 0; S.mineAt = 0; S.cfgAt = 0; loadCfg(); loadSlots(true); loadMine(true); }
  function finished(bid, status) {
    S.busy = ''; S.msg = ''; S.pend = ''; S.fee = 0; S.slot = ''; S.f = {}; S.done = status === 'confirmed' ? bid : '';
    refresh(); redraw(); try { window.scrollTo(0, 0); } catch (e) {}
  }
  function note(msg) { S.busy = ''; S.msg = msg; refresh(); redraw(); }
  function waitFor(bid, left) {
    api({ a: 'check', bid: bid }).then(function (r) {
      if (r.ok) return finished(bid, r.status);
      if (left > 0) return void setTimeout(function () { waitFor(bid, left - 1); }, 5000);
      note('Payment received. We are still checking it. Your booking will show here within 5 minutes.');
    }).catch(function () { note('Payment made. Your booking will show here within 5 minutes.'); });
  }
  function book() {
    var c = S.ctx, v = function (k, d) { return String(S.f[k] !== undefined ? S.f[k] : d || '').trim(); };
    var q = { a: 'book', slot: S.slot, name: v('name', c.name), phone: v('phone', c.phone), email: v('email', c.email), purpose: v('purpose'), questions: v('questions') };
    var digits = q.phone.replace(/\D/g, '');
    if (q.name.length < 2 || digits.length < 10 || !q.purpose || !q.questions) return note(WHY.fields);
    var shown = S.fee || feeNow();
    S.busy = 'Holding your time…'; S.msg = ''; redraw();
    api(q).then(function (r) {
      if (!r.ok) { if (r.why === 'taken' || r.why === 'gone') S.slot = ''; return note(why(r)); }
      if (r.already) return finished(r.bid, r.status);
      S.pend = r.bid;
      if (r.fee !== shown) { S.fee = r.fee; return note('The fee for this booking is ' + rs(r.fee) + '. Tap BOOK NOW again to pay.'); }
      return loadRzp().then(function () {
        var paid = false;
        var pay = new window.Razorpay({
          key: r.keyId, order_id: r.orderId, amount: r.amount, currency: 'INR', name: 'BMVS Academy', description: '30-minute video consultation',
          prefill: { name: q.name, email: q.email, contact: digits.length === 10 ? '+91' + digits : '+' + digits }, notes: { consult: r.bid },
          theme: { color: '#0F3D91' }, timeout: 600, retry: { enabled: true },
          handler: function (res) {
            paid = true; S.busy = 'Checking your payment…'; redraw();
            api({ a: 'confirm', bid: r.bid, orderId: res.razorpay_order_id, paymentId: res.razorpay_payment_id, signature: res.razorpay_signature })
              .then(function (x) { if (x.ok) finished(r.bid, x.status); else waitFor(r.bid, 3); }).catch(function () { waitFor(r.bid, 3); });
          },
          modal: { ondismiss: function () { if (!paid) note('Payment was not completed. Your time is held for 15 minutes. Tap BOOK NOW to try again.'); } }
        });
        pay.on('payment.failed', function () { S.msg = 'Payment failed. Please try again or use another method.'; });
        S.busy = 'Opening payment…'; redraw(); pay.open();
      });
    }).catch(function () { note('Could not reach the booking server. Check your internet and try again.'); });
  }

  /* ---------- Founder screen ---------- */
  function loadRows(reset) {
    if (A.busy) return;
    A.busy = true;
    if (reset) { A.rows = null; A.last = null; }
    var col = fs().collection('consults'), q;
    if (A.fd) q = col.where('date', '==', A.fd).limit(100);
    else { q = col.orderBy('createdAt', 'desc').limit(50); if (A.last) q = q.startAfter(A.last); }
    q.get().then(function (s) {
      var list = s.docs.map(function (x) { return x.data(); });
      A.rows = (A.rows || []).concat(list); A.last = s.docs[s.docs.length - 1] || A.last; A.more = !A.fd && s.docs.length === 50;
    }).catch(function (e) { A.rows = A.rows || []; if (e && e.code === 'permission-denied') S.denied = true; })
      .then(function () { A.busy = false; redraw(); });
  }
  function agg(where, aggregations) {
    var p = window.BMVS_FIREBASE_CONFIG.projectId, base = window.BMVS_USE_EMULATOR ? 'http://127.0.0.1:8080/v1' : 'https://firestore.googleapis.com/v1';
    var q = { from: [{ collectionId: 'consults' }] }; if (where) q.where = where;
    return firebase.auth().currentUser.getIdToken().then(function (t) {
      return fetch(base + '/projects/' + p + '/databases/(default)/documents:runAggregationQuery', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: JSON.stringify({ structuredAggregationQuery: { structuredQuery: q, aggregations: aggregations } }) });
    }).then(function (r) { return r.json(); }).then(function (j) {
      var row = [].concat(j).filter(function (x) { return x && x.result; })[0]; if (!row) throw new Error('agg');
      var f = row.result.aggregateFields || {}, o = {}; Object.keys(f).forEach(function (k) { o[k] = +(f[k].integerValue != null ? f[k].integerValue : f[k].doubleValue) || 0; }); return o;
    });
  }
  function loadStats(force) {
    if (!force && now() - A.statsAt < 120000) return;
    A.statsAt = now();
    var C = [{ alias: 'n', count: {} }], f = function (field, op, value) { return { fieldFilter: { field: { fieldPath: field }, op: op, value: value } }; }, str = function (s) { return { stringValue: s }; };
    Promise.all([
      agg(f('payStatus', 'IN', { arrayValue: { values: [str('paid'), str('refund-due'), str('refunded')] } }), C),
      agg(f('status', 'EQUAL', str('completed')), C), agg(f('status', 'EQUAL', str('cancelled')), C),
      agg(null, [{ alias: 'sum', sum: { field: { fieldPath: 'revenue' } } }])
    ]).then(function (r) { A.stats = { total: r[0].n, done: r[1].n, cancelled: r[2].n, revenue: r[3].sum }; }).catch(function () { A.stats = null; });
    fs().collection('consults').where('date', '>=', today()).orderBy('date').limit(300).get().then(function (s) {
      A.up = s.docs.map(function (x) { return x.data(); }).filter(function (b) { return b.status === 'confirmed'; });
    }).catch(function () { A.up = []; }).then(function () { redraw(); });
  }
  function settingsNow() {
    if (!A.set) {
      var c = S.cfg || DEF;
      A.set = { price: c.price, launchPrice: c.launchPrice, launchLimit: c.launchLimit, launchOn: !!c.launchOn, cap: c.cap, paused: !!c.paused, openAt: ist(c.openAt).slice(0, 16), wa: c.wa, api: c.api };
    }
    return A.set;
  }
  function inp(key, label, type, val, extra) { return '<label class="f">' + label + '<input type="' + type + '" data-cnsa="' + key + '" value="' + esc(val) + '" ' + (extra || '') + '></label>'; }
  function chk(key, label, on) { return '<label style="display:flex;gap:8px;align-items:center;margin:8px 0"><input type="checkbox" data-cnsa="' + key + '"' + (on ? ' checked' : '') + ' style="width:20px;height:20px"> ' + label + '</label>'; }
  function addCard() {
    var d = A.add.date || ist(now() + 864e5).slice(0, 10);
    return '<div class="card" style="border:2px solid #D4AF37"><h3 class="m" style="margin-top:0">➕ Add my free times</h3><p class="mut" style="margin:0 0 6px">Members see only the times you add. Each booking is 30 minutes.</p>' +
      inp('add.date', 'Date', 'date', d, 'min="' + today() + '"') + '<div style="display:flex;gap:8px"><div style="flex:1">' + inp('add.from', 'From', 'time', A.add.from || '', 'step="300"') + '</div><div style="flex:1">' + inp('add.to', 'To (optional)', 'time', A.add.to || '', 'step="300"') + '</div></div>' +
      '<p class="mut" style="margin:4px 0;font-size:12px">From 5:00 PM To 7:00 PM adds 4 times. Leave To empty to add one.</p>' +
      '<button class="btn" type="button" data-cns="add" style="width:100%">Add times</button>' + (A.msg ? '<p style="margin:8px 0 0;font-weight:700">' + esc(A.msg) + '</p>' : '') + '</div>';
  }
  function timesCard() {
    var L = (S.slots || []).filter(function (s) { return startMs(s.d, s.t) > now() - 30 * 60000; }), dates = [];
    L.forEach(function (s) { if (dates.indexOf(s.d) < 0) dates.push(s.d); });
    return '<div class="card"><h3 class="m" style="margin-top:0">My times</h3>' + (S.slots === null ? '<p class="mut">Loading…</p>' : !L.length ? '<p class="mut">No times added yet. Members see "No slots available".</p>' : dates.map(function (d) {
      return '<div style="padding:8px 0;border-bottom:1px solid var(--line)"><b>' + esc(dayName(d)) + '</b> <button class="btn g" type="button" data-cns="clearday" data-v="' + d + '" style="padding:4px 10px;min-height:32px;font-size:12px">Remove open times</button><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">' +
        L.filter(function (s) { return s.d === d; }).map(function (s) {
          var busy = s.st === 'booked' || (s.st === 'held' && s.until > now());
          return busy ? '<span style="padding:8px 12px;border-radius:10px;background:' + (s.st === 'booked' ? '#1a7f37' : '#b26a00') + ';color:#fff">' + t12(s.t) + (s.st === 'booked' ? ' · Booked' : ' · Paying') + '</span>'
            : '<button class="btn g" type="button" data-cns="del" data-v="' + s.id + '" style="min-height:40px;padding:6px 12px">' + t12(s.t) + ' ✕</button>';
        }).join('') + '</div></div>';
    }).join('')) + '</div>';
  }
  function rowHtml(b) {
    var paid = b.payStatus === 'paid', col = { confirmed: '#1a7f37', completed: '#0F3D91', 'needs-slot': '#b26a00', cancelled: '#b42318', 'no-show': '#b42318' }[b.status] || '#667';
    var btn = function (a, label, v) { return '<button class="btn g" type="button" data-cns="' + a + '" data-v="' + b.bid + '"' + (v ? ' data-x="' + v + '"' : '') + ' style="min-height:38px;padding:6px 12px">' + label + '</button>'; };
    var h = '<div style="padding:12px 0;border-bottom:1px solid var(--line)"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>' + esc(b.name) + (b.test ? ' (your test)' : '') + '</b><span><span style="background:' + col + ';color:#fff;border-radius:8px;padding:2px 8px;font-size:12px">' + esc(b.status) + '</span> <span class="lv">' + esc(b.payStatus === 'created' ? 'not paid' : b.payStatus) + '</span></span></div>' +
      '<div style="margin:4px 0">' + when(b) + ' · ' + rs(b.fee) + '</div><div style="font-size:14px">📱 <a target="_blank" rel="noopener" href="https://wa.me/' + esc(String(b.phone).replace(/\D/g, '')) + '">+' + esc(b.phone) + '</a>' + (b.email ? ' · ' + esc(b.email) : '') +
      '<br><b>Purpose:</b> ' + esc(b.purpose) + '<br><b>Questions:</b> ' + esc(b.questions) + '</div><div class="mut" style="font-size:12px;margin-top:4px">' + esc(b.bid) + (b.payId ? ' · Transaction ' + esc(b.payId) : '') + ' · booked ' + new Date(b.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) + '</div>';
    if (b.payStatus === 'refund-due') h += '<p style="margin:6px 0;color:#b42318"><b>Refund ' + rs(b.fee) + ' in Razorpay</b> (Payments → ' + esc(b.payId) + ' → Refund). This changes to "refunded" by itself.</p>';
    if (A.move === b.bid) {
      var open = (S.slots || []).filter(function (s) { return (s.st === 'open' || (s.st === 'held' && s.until <= now())) && startMs(s.d, s.t) > now(); });
      h += '<div style="margin-top:8px"><b>Move to</b><div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0">' + (open.length ? open.map(function (s) { return btn('moveto', esc(dayName(s.d)) + ' ' + t12(s.t), s.id); }).join('') : '<span class="mut">No open times. Add one above first.</span>') + '</div>' + btn('admoff', 'Close') + '</div>';
    } else if (A.cancel === b.bid) {
      h += '<div style="margin-top:8px"><b>Cancel this booking:</b><div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0">' + btn('cancelnew', 'They choose a new time') + btn('cancelref', 'Refund ' + rs(b.fee)) + btn('admoff', 'Keep booking') + '</div></div>';
    } else if (paid && (b.status === 'confirmed' || b.status === 'needs-slot')) {
      h += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">' + (b.status === 'confirmed' ? btn('completed', 'Completed') + btn('noshow', 'Missed call') : '') + btn('amove', 'Move') + btn('acancel', 'Cancel') + '</div>';
    }
    return h + '</div>';
  }
  function admin(ctx) {
    S.ctx = ctx;
    if (!ctx.owner) return '<div class="card mut">Founder only.</div>';
    loadCfg(); if (!S.cfg) return '<div class="card mut">Loading…</div>';
    loadSlots();
    if (S.denied) return '<div class="card" style="border:2px solid #b42318"><h3 class="m" style="margin-top:0">One step is left</h3><p>Publish the new database rules in Firebase, then tap below.</p><button class="btn" type="button" data-cns="reload">Try again</button></div>';
    loadStats(); if (A.rows === null) loadRows();
    var st = openState(), t = today(), s = A.stats || {}, set = settingsNow();
    var tile = function (label, v) { return '<div style="flex:1;min-width:98px;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px"><div class="mut" style="font-size:12px">' + label + '</div><div style="font:800 22px Montserrat,sans-serif">' + (v === undefined || v === null ? '–' : esc(v)) + '</div></div>'; };
    var h = '<div class="card" style="' + BLUE + '"><h2 class="m" style="color:#fff;margin:0">📞 Consultations</h2><div style="margin-top:6px;font-size:14px">Server: ' + (S.srv === true ? '✅ Connected' : S.srv === null && apiOk(S.cfg.api) ? 'Checking…' : '❌ Not connected (paste the link in Settings below)') +
      '<br>Members: ' + (st === 'soon' ? '🗓 ' + openLabel() + ', 12:00 AM' : st === 'open' ? '✅ Booking is open' : st === 'paused' ? '⏸ Paused' : st === 'setup' ? 'Cannot book until the server is connected' : 'Checking…') +
      '<br>Launch offer used: ' + S.sold + ' of ' + (+S.cfg.launchLimit) + '</div></div>';
    h += '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0">' + tile('Total bookings', s.total) + tile('Today', A.up ? A.up.filter(function (b) { return b.date === t; }).length : null) + tile('Upcoming', A.up ? A.up.length : null) + tile('Completed', s.done) + tile('Cancelled', s.cancelled) + tile('Revenue', s.revenue === undefined ? null : rs(s.revenue)) + '</div>';
    h += addCard() + timesCard();
    var opt = function (v, cur, label) { return '<option value="' + v + '"' + (v === cur ? ' selected' : '') + '>' + label + '</option>'; };
    var list = (A.rows || []).filter(function (b) { return (!A.fp || b.payStatus === A.fp) && (A.fs === 'all' || (A.fs ? b.status === A.fs : b.status !== 'expired')); });
    if (A.fd) list.sort(function (a, b) { return String(a.start).localeCompare(b.start); });
    h += '<div class="card"><h3 class="m" style="margin-top:0">Bookings</h3>' + inp('fd', 'Date', 'date', A.fd) +
      '<label class="f">Payment<select data-cnsa="fp">' + opt('', A.fp, 'All') + opt('paid', A.fp, 'Paid') + opt('created', A.fp, 'Not paid') + opt('refund-due', A.fp, 'Refund due') + opt('refunded', A.fp, 'Refunded') + '</select></label>' +
      '<label class="f">Booking<select data-cnsa="fs">' + opt('', A.fs, 'All (without expired)') + ['confirmed', 'pending', 'needs-slot', 'completed', 'no-show', 'cancelled', 'expired'].map(function (x) { return opt(x, A.fs, x); }).join('') + opt('all', A.fs, 'Everything') + '</select></label>' +
      '<button class="btn g" type="button" data-cns="reload">↻ Refresh</button>' +
      (A.rows === null ? '<p class="mut">Loading…</p>' : list.length ? list.map(rowHtml).join('') : '<p class="mut">No bookings here yet.</p>') +
      (A.more ? '<button class="btn g" type="button" data-cns="more" style="width:100%;margin-top:8px">Load more</button>' : '') + '</div>';
    h += '<details class="card"' + (S.srv === true ? '' : ' open') + '><summary class="m" style="cursor:pointer;font-weight:800">⚙ Settings</summary>' +
      inp('set.api', 'Server link (ends with /exec)', 'url', set.api, 'placeholder="https://script.google.com/macros/s/…/exec"') +
      inp('set.price', 'Normal fee ₹', 'number', set.price) + inp('set.launchPrice', 'Launch offer fee ₹', 'number', set.launchPrice) + inp('set.launchLimit', 'Offer for first how many bookings', 'number', set.launchLimit) + chk('set.launchOn', 'New Year launch offer is on', set.launchOn) +
      inp('set.openAt', 'Booking opens (India time)', 'datetime-local', set.openAt) + inp('set.cap', 'Most bookings in one day (0 = no limit)', 'number', set.cap) + inp('set.wa', 'WhatsApp video number', 'tel', set.wa) + chk('set.paused', 'Pause new bookings', set.paused) +
      '<button class="btn" type="button" data-cns="save" style="width:100%">Save settings</button>' + (A.setMsg ? '<p style="font-weight:700">' + esc(A.setMsg) + '</p>' : '') + '</details>';
    return h;
  }
  function reloadAdmin() { A.statsAt = 0; S.slotsAt = 0; S.cfgAt = 0; loadCfg(); loadSlots(true); loadStats(); loadRows(true); }

  function addTimes() {
    var date = A.add.date || ist(now() + 864e5).slice(0, 10), from = A.add.from, to = A.add.to;
    var min = function (t) { var p = t.split(':'); return +p[0] * 60 + +p[1]; }, hm = function (m) { return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2); };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}/.test(from || '')) { A.msg = 'Choose the date and the From time.'; return redraw(); }
    var a = min(from), z = to ? min(to) : a + 30, want = [];
    if (z - a < 30) { A.msg = 'To must be at least 30 minutes after From.'; return redraw(); }
    for (var m = a; m + 30 <= z && want.length < 24; m += 30) want.push(m);
    fs().collection('consultSlots').where('d', '==', date).get().then(function (q) {
      var have = q.docs.map(function (x) { return min(x.data().t); }), b = fs().batch(), n = 0;
      want.forEach(function (m) {
        if (startMs(date, hm(m)) <= now() || have.some(function (h) { return Math.abs(h - m) < 30; })) return;
        b.set(fs().doc('consultSlots/' + date + '_' + hm(m).replace(':', '')), { d: date, t: hm(m), st: 'open', bid: '', until: 0, launch: false }); n++;
      });
      return b.commit().then(function () { A.msg = n ? n + (n === 1 ? ' time' : ' times') + ' added for ' + dayName(date) + '.' : 'Nothing added: those times are past or already there.'; A.add.from = ''; A.add.to = ''; });
    }).catch(function (e) { A.msg = e && e.code === 'permission-denied' ? 'Publish the new database rules first.' : 'Not saved. Check your internet.'; })
      .then(function () { S.slotsAt = 0; loadSlots(true); redraw(); });
  }
  function removeTimes(ids) {
    Promise.all(ids.map(function (id) {
      var ref = fs().doc('consultSlots/' + id);
      return fs().runTransaction(function (tx) {
        return tx.get(ref).then(function (d) { var s = d.data(); if (s && s.st !== 'booked' && !(s.st === 'held' && s.until > now())) tx.delete(ref); });
      });
    })).catch(function () { A.msg = 'Not removed. Check your internet.'; }).then(function () { S.slotsAt = 0; loadSlots(true); });
  }
  /* Founder changes to one booking: read and write together, so a member paying at the same moment cannot collide. */
  function change(bid, make) {
    var ref = fs().doc('consults/' + bid);
    return fs().runTransaction(function (tx) {
      return tx.get(ref).then(function (d) { if (!d.exists) throw new Error('gone'); return make(tx, ref, d.data()); });
    }).then(function () { A.move = ''; A.cancel = ''; reloadAdmin(); }).catch(function () { alert('Not saved. Refresh and try again.'); });
  }
  function cancel(bid, refund) {
    return change(bid, function (tx, ref, b) {
      var sref = fs().doc('consultSlots/' + b.slotId), lref = fs().doc('config/consultLaunch');
      return tx.get(sref).then(function (sd) {
        return tx.get(lref).then(function (ld) {
          if (b.payStatus !== 'paid') throw new Error('not-paid');
          if (sd.exists && sd.data().bid === bid) tx.delete(sref);
          var up = { status: refund ? 'cancelled' : 'needs-slot', updatedAt: now() };
          if (refund) { up.payStatus = 'refund-due'; up.revenue = 0; if (b.launch && !b.test && ld.exists && ld.data().sold > 0) tx.update(lref, { sold: ld.data().sold - 1 }); }
          tx.update(ref, up);
        });
      });
    });
  }
  function moveTo(bid, slotId) {
    return change(bid, function (tx, ref, b) {
      var nref = fs().doc('consultSlots/' + slotId), oref = fs().doc('consultSlots/' + b.slotId);
      return tx.get(nref).then(function (nd) {
        return tx.get(oref).then(function (od) {
          var n = nd.data();
          if (!n || !(n.st === 'open' || (n.st === 'held' && n.until <= now())) || b.payStatus !== 'paid') throw new Error('taken');
          tx.update(nref, { st: 'booked', bid: bid, until: 0, launch: false });
          if (od.exists && od.data().bid === bid) tx.delete(oref);
          tx.update(ref, { date: n.d, start: n.t, end: end30(n.d, n.t), slotId: slotId, status: 'confirmed', updatedAt: now() });
        });
      });
    });
  }
  function saveSettings() {
    var x = A.set, price = Math.round(+x.price), lp = Math.round(+x.launchPrice), openAt = Date.parse(x.openAt + ':00+05:30'), api = String(x.api || '').trim();
    var bad = !(price >= 1 && price <= 50000 && lp >= 1 && lp <= 50000) ? 'Fees must be between ₹1 and ₹50,000.'
      : PLAN_AMOUNTS.indexOf(price) >= 0 || PLAN_AMOUNTS.indexOf(lp) >= 0 ? 'Do not use ₹9, ₹99, ₹999 or ₹5,555: those amounts give app membership.'
      : !openAt ? 'Choose the date and time booking opens.' : api && !apiOk(api) ? 'The server link must start with https://script.google.com and end with /exec.' : '';
    if (bad) { A.setMsg = bad; return redraw(); }
    var doc = { price: price, launchPrice: lp, launchLimit: Math.max(0, Math.round(+x.launchLimit) || 0), launchOn: !!x.launchOn, cap: Math.max(0, Math.round(+x.cap) || 0), paused: !!x.paused, openAt: openAt, wa: String(x.wa || DEF.wa).replace(/[^\d+]/g, '').slice(0, 15), api: api };
    fs().doc('config/consult').set(doc).then(function () { A.setMsg = 'Saved ✅'; S.cfg = Object.assign({}, DEF, doc); A.set = null; S.cfgAt = 0; S.srv = null; S.srvUrl = ''; ping(true); redraw(); })
      .catch(function () { A.setMsg = 'Not saved. Publish the new database rules first.'; redraw(); });
  }

  /* ---------- events ---------- */
  document.addEventListener('click', function (ev) {
    var t = ev.target && ev.target.closest ? ev.target.closest('[data-cns]') : null; if (!t || !S.ctx) return;
    var a = t.getAttribute('data-cns'), v = t.getAttribute('data-v'), x = t.getAttribute('data-x');
    var ask = S.ctx.ask || function (m) { return Promise.resolve(window.confirm(m)); };
    if (a === 'date') { S.date = v; S.slot = ''; S.moveSlot = ''; }
    else if (a === 'slot') { S.slot = v; S.msg = ''; S.fee = 0; }
    else if (a === 'mslot') S.moveSlot = v;
    else if (a === 'book') { if (!S.busy) book(); return; }
    else if (a === 'doneoff') S.done = '';
    else if (a === 'move') { S.move = v; S.moveSlot = ''; S.date = ''; loadSlots(true); }
    else if (a === 'moveoff') S.move = '';
    else if (a === 'movego') {
      if (S.busy) return; S.busy = 'Saving…';
      api({ a: 'reschedule', bid: v, slot: S.moveSlot }).then(function (r) { S.busy = ''; if (r.ok) { S.move = ''; S.moveSlot = ''; } else alert(why(r)); refresh(); redraw(); })
        .catch(function () { S.busy = ''; alert('Could not reach the server.'); redraw(); });
    } else if (a === 'check') {
      if (S.busy) return; S.busy = 'Checking…';
      api({ a: 'check', bid: v }).then(function (r) { if (r.ok) finished(v, r.status); else { S.busy = ''; alert(why(r)); redraw(); } })
        .catch(function () { S.busy = ''; alert('Could not reach the server.'); redraw(); });
    } else if (a === 'add') { addTimes(); return; }
    else if (a === 'del') { ask('Remove this time?').then(function (y) { if (y) removeTimes([v]); }); return; }
    else if (a === 'clearday') { ask('Remove all open times on ' + dayName(v) + '? Booked times stay.').then(function (y) { if (y) removeTimes((S.slots || []).filter(function (s) { return s.d === v; }).map(function (s) { return s.id; })); }); return; }
    else if (a === 'reload') { S.denied = false; reloadAdmin(); }
    else if (a === 'more') loadRows();
    else if (a === 'completed' || a === 'noshow') { ask(a === 'completed' ? 'Mark this consultation completed?' : 'Mark as missed call? There is no refund.').then(function (y) { if (y) change(v, function (tx, ref) { tx.update(ref, { status: a === 'completed' ? 'completed' : 'no-show', updatedAt: now() }); }); }); return; }
    else if (a === 'amove') { A.move = v; A.cancel = ''; loadSlots(true); }
    else if (a === 'acancel') { A.cancel = v; A.move = ''; }
    else if (a === 'admoff') { A.move = ''; A.cancel = ''; }
    else if (a === 'moveto') { ask('Move this booking to the new time?').then(function (y) { if (y) moveTo(v, x); }); return; }
    else if (a === 'cancelnew') { cancel(v, false); return; }
    else if (a === 'cancelref') { ask('Cancel and refund? You then make the refund in Razorpay.').then(function (y) { if (y) cancel(v, true); }); return; }
    else if (a === 'save') { saveSettings(); return; }
    redraw();
  });
  function field_(ev) {
    var el = ev.target; if (!el || !el.getAttribute) return;
    var f = el.getAttribute('data-cnsf'); if (f) { S.f[f] = el.value; return; }
    var k = el.getAttribute('data-cnsa'); if (!k) return;
    var val = el.type === 'checkbox' ? el.checked : el.value, p = k.split('.');
    if (p[0] === 'add') A.add[p[1]] = val;
    else if (p[0] === 'set') settingsNow()[p[1]] = val;
    else if (ev.type === 'change' && A[k] !== val) { A[k] = val; if (k === 'fd') loadRows(true); redraw(); }
  }
  document.addEventListener('input', field_);
  document.addEventListener('change', field_);

  window.bmvsConsult = { view: view, admin: admin, homeCard: homeCard };
})();
