/* BMVS Member Directory: bio data and private photo gallery (29 Dec 2026).
   Firestore layout (security is in firestore.rules, not here):
     directory/{id}                profile (id = member uid when linked to an app login)
     directory/{id}/photos/{pid}   one compressed photo per document (no paid file storage needed)
     directory/{id}/private/contact  phone / email, Founder only, saved only with consent
     hosts/{uid}                   hosts the Founder allows to read consented bios and approved photos
     dirreq/{uid}                  a member's correction / removal request
     dirlog/{id}                   activity log: who changed what, when (cannot be edited or removed)
   Reads the app through window.bmvsCtx (set in index.html). */
(function () {
  'use strict';
  var PAGE = 30, MAX_PHOTO = 400000, MAX_THUMB = 9000;
  var ST = { active: 'Active participant', core: 'Core Committee (Permanent Member)', inactive: 'Inactive' };
  var METHODS = ['In person', 'Phone call', 'WhatsApp message', 'Written form'];
  var S = null;                 // open overlay state
  var ME = { uid: '', done: false, host: false, own: false };

  var F = function () { return firebase.firestore(); };
  var col = function () { return F().collection('directory'); };
  var e = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var C = function () { return window.bmvsCtx || {}; };
  var say = function (m) { try { C().toast(m); } catch (_) { alert(m); } };
  var yes = function (m) { try { return C().ask(m); } catch (_) { return Promise.resolve(window.confirm(m)); } };
  var el = function (id) { return document.getElementById(id); };
  var val = function (id) { var x = el(id); return x ? String(x.value || '').trim() : ''; };
  var chk = function (id) { var x = el(id); return !!(x && x.checked); };
  var day = function (t) { return t ? new Date(+t).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' }) : ''; };
  var today = function () { return new Date(Date.now() + 19800000).toISOString().slice(0, 10); };
  var errText = function (x) { return x && x.code === 'permission-denied' ? 'Not allowed yet. The new security rules must be published in Firebase first.' : String((x && x.message) || x).slice(0, 160); };
  var isOwner = function () { try { return !!C().owner; } catch (_) { return false; } };

  /* word prefixes, so a search finds first name, surname or any word */
  function keys(name) {
    var out = {};
    String(name || '').toLowerCase().split(/[\s.,_()-]+/).filter(Boolean).concat([String(name || '').toLowerCase().trim()]).forEach(function (w) {
      for (var i = 1; i <= Math.min(w.length, 20); i++) out[w.slice(0, i)] = 1;
    });
    return Object.keys(out).slice(0, 200);
  }
  function qKey(q) { return String(q || '').toLowerCase().trim().replace(/\s+/g, ' ').slice(0, 20).trim(); }

  /* Activity log. A failed log line never blocks the action itself. */
  function logAct(act, pid, name) {
    try { F().collection('dirlog').add({ at: Date.now(), by: firebase.auth().currentUser.uid, act: String(act).slice(0, 60), pid: String(pid || '').slice(0, 128), name: String(name || '').slice(0, 80) }).catch(function () {}); } catch (_) {}
  }

  /* ---------- copy-ready text ---------- */
  function where(p) { return p.city ? ' from ' + p.city : ''; }
  function sentence(s) { s = String(s || '').trim(); return !s ? '' : /[.!?]$/.test(s) ? s : s + '.'; }
  function intro(p, kind) {
    var name = p.name, role = p.role || (p.status === 'core' ? 'Core Committee Member' : 'member');
    if (kind === 'av') return [name, p.work, p.city, role + ', BMVS'].filter(Boolean).join(' · ');
    if (kind === 'invite') return 'Dear ' + name + ' garu, BMVS would be honoured to have you as a guest speaker in one of our 8 PM sessions' + (p.work ? ', to share your experience as ' + p.work : '') + '. Please tell us a date and topic that suit you.';
    if (p.intro) return p.intro;
    return ['Please welcome ' + name + where(p) + ', ' + role + ' at BMVS.', p.work ? sentence('Profession / business: ' + p.work) : '', p.skills ? sentence('Skills: ' + p.skills) : '', p.exp ? sentence('Experience: ' + p.exp) : '', sentence(p.bio)].filter(Boolean).join(' ');
  }
  function copy(t) {
    var fail = function () { try { C().showCopy(t); } catch (_) { window.prompt('Copy this text', t); } };
    try { navigator.clipboard.writeText(t).then(function () { say('Copied ✅'); }, fail); } catch (_) { fail(); }
  }

  /* ---------- images ---------- */
  function load(src) { return new Promise(function (ok, no) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = no; im.src = src; }); }
  function shrink(im, side, square, max) {
    var w = im.width, h = im.height, sx = 0, sy = 0, sw = w, sh = h;
    if (square) { var k = Math.min(w, h); sx = (w - k) / 2; sy = (h - k) / 2; sw = sh = k; }
    var q = 0.88, out = '';
    for (var n = 0; n < 12; n++) {
      var r = Math.min(1, side / Math.max(sw, sh));
      var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(sw * r)); c.height = Math.max(1, Math.round(sh * r));
      var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, sx, sy, sw, sh, 0, 0, c.width, c.height);
      out = c.toDataURL('image/jpeg', q);
      if (out.length <= max) return out;
      if (q > 0.55) q -= 0.1; else side = Math.round(side * 0.8);
    }
    return out.length <= max ? out : '';
  }
  function fileData(f) {
    return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = no; r.readAsDataURL(f); }).then(load);
  }
  function blobOf(dataUrl) {
    var p = dataUrl.split(','), b = atob(p[1]), a = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
    return new Blob([a], { type: 'image/jpeg' });
  }

  /* ---------- overlay ---------- */
  function shell() {
    var z = el('dirov');
    if (!z) {
      z = document.createElement('div'); z.id = 'dirov'; z.setAttribute('role', 'dialog'); z.setAttribute('aria-modal', 'true'); z.setAttribute('aria-label', 'Member Directory');
      z.style.cssText = 'position:fixed;inset:0;z-index:80;background:var(--bg);color:var(--ink);overflow-y:auto;-webkit-overflow-scrolling:touch';
      document.body.appendChild(z); document.body.style.overflow = 'hidden';
      try { history.pushState(history.state, ''); } catch (_) {}
    }
    return z;
  }
  function close() { var z = el('dirov'); if (z) z.remove(); document.body.style.overflow = ''; S = null; }
  addEventListener('popstate', function (ev) {
    if (!el('dirov')) return;
    ev.stopImmediatePropagation();
    if (S && S.mode !== 'list' && S.mode !== 'mine') { try { history.pushState(ev.state, ''); } catch (_) {} toList(); } else close();
  });

  function head(title, back) {
    return '<div style="position:sticky;top:0;z-index:2;display:flex;gap:8px;align-items:center;padding:10px 12px;background:var(--card);border-bottom:2px solid var(--bmvs-gold)">' +
      (back ? '<button class="btn g" data-dir="back">← Back</button>' : '') + '<b style="flex:1;font-size:18px">' + e(title) + '</b><button class="btn g" data-dir="close">✕ Close</button></div>';
  }
  function body(html) { return '<div style="max-width:720px;margin:0 auto;padding:10px 12px 40px">' + html + '</div>'; }
  var note = function (t) { return '<p class="mut" style="font-size:13px;margin:4px 0">' + t + '</p>'; };

  /* ---------- list ---------- */
  function avatar(p, size) {
    return p.thumb ? '<img alt="" src="' + e(p.thumb) + '" style="width:' + size + 'px;height:' + size + 'px;border-radius:50%;object-fit:cover;border:2px solid var(--bmvs-gold)">'
      : '<span style="width:' + size + 'px;height:' + size + 'px;border-radius:50%;display:inline-grid;place-items:center;background:var(--bmvs-royal-blue);color:#fff;font-weight:800">' + e((p.name || '?').charAt(0).toUpperCase()) + '</span>';
  }
  function row(p) {
    return '<button data-dir="open" data-id="' + e(p.id) + '" class="card" style="display:flex;gap:10px;align-items:center;width:100%;text-align:left;cursor:pointer;color:inherit;font:inherit">' + avatar(p, 48) +
      '<span style="flex:1;min-width:0"><b>' + e(p.name) + '</b><br><span class="mut" style="font-size:13px">' + e([p.status === 'core' ? '⭐ Core Committee' : ST[p.status] || '', p.work, p.city].filter(Boolean).join(' · ')) + (isOwner() ? ' · ' + (p.approved ? 'Approved' : 'Draft') : '') + '</span></span></button>';
  }
  function listHtml() {
    var rows = S.rows;
    if (!isOwner() && S.q) { var q = qKey(S.q); rows = rows.filter(function (p) { return (p.kw || []).indexOf(q) >= 0; }); }
    return (rows.length ? rows.map(row).join('') : '<div class="card mut">' + (S.busy ? 'Loading…' : S.err ? e(S.err) : S.q ? 'No profile matches this name.' : 'No profiles yet.') + '</div>') +
      (!S.done && !S.busy && rows.length ? '<div style="text-align:center"><button class="btn g" data-dir="more">Load more</button></div>' : '');
  }
  function paintList() { var x = el('dirList'); if (x && S && S.mode === 'list') x.innerHTML = listHtml(); }
  function toList() {
    S = { mode: 'list', q: (S && S.q) || '', rows: [], last: null, done: false, busy: false, err: '', seq: 0 };
    var own = isOwner();
    shell().innerHTML = head(own ? '📇 Member Directory' : '🎤 Speaker Directory', false) + body(
      '<input id="dirQ" placeholder="Search by name" value="' + e(S.q) + '" style="width:100%;font-size:17px;padding:10px;margin-bottom:8px">' +
      (own ? '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px"><button class="btn" data-dir="new">➕ Add member</button><button class="btn g" data-dir="pick">Add from app members</button><button class="btn g" data-dir="reqs">Requests</button><button class="btn g" data-dir="backup">⬇ Backup</button><label class="btn g" style="cursor:pointer">⬆ Restore<input type="file" accept=".json,application/json" id="dirRestore" hidden></label><button class="btn g" data-dir="log">Activity</button></div>' +
        note('Private: only you see this directory. Hosts you allow see only consented bios and approved photos, never phone numbers.') : note('Only profiles whose owner agreed to share their bio are listed.')) +
      '<div id="dirList"></div>');
    fetchList(true);
  }
  function fetchList(reset) {
    if (!S || S.mode !== 'list') return;
    var cur = S, seq = ++cur.seq;
    if (reset) { cur.rows = []; cur.last = null; cur.done = false; }
    cur.busy = true; cur.err = ''; paintList();
    var q, own = isOwner(), k = qKey(cur.q);
    if (!own && k && !cur.plain) q = col().where('consentBio', '==', true).where('kw', 'array-contains', k).limit(PAGE);
    else if (!own) q = col().where('consentBio', '==', true).limit(PAGE);
    else if (k) q = col().where('kw', 'array-contains', k).limit(PAGE);
    else q = col().orderBy('nameL').limit(PAGE);
    if (cur.last) q = q.startAfter(cur.last);
    q.get().then(function (s) {
      if (S !== cur || seq !== cur.seq) return;
      s.docs.forEach(function (d) { var p = d.data(); p.id = d.id; cur.rows.push(p); });
      cur.last = s.docs[s.docs.length - 1] || cur.last; cur.done = s.docs.length < PAGE; cur.busy = false; paintList();
    }).catch(function (x) {
      if (S !== cur || seq !== cur.seq) return;
      if (!own && k && !cur.plain && x && x.code === 'failed-precondition') { cur.plain = true; return fetchList(true); }   // no index: search the loaded names
      cur.busy = false; cur.done = true; cur.err = errText(x); paintList();
    });
  }

  /* ---------- pick from app members (reuses the data the app already has) ---------- */
  function pick() {
    S = { mode: 'pick', q: S.q };
    shell().innerHTML = head('Add from app members', true) + body('<input id="dirPQ" placeholder="Type a member name" style="width:100%;font-size:17px;padding:10px;margin-bottom:8px"><div id="dirPL"></div>' + note('Name, town and profession are copied from the app. Photos are not copied: add them after consent.'));
    paintPick();
  }
  /* The app keeps only the newest members in memory, so a typed name is also looked up in the database. */
  var FOUND = {}, pt = null;
  function lookupMember(q) {
    clearTimeout(pt);
    if (q.length < 3) return;
    pt = setTimeout(function () {
      var cap = q.toLowerCase().replace(/(^|\s)\S/g, function (c) { return c.toUpperCase(); });
      [cap, q].filter(function (v, i, a) { return a.indexOf(v) === i; }).forEach(function (v) {
        F().collection('warriors').orderBy('name').startAt(v).endAt(v + '\uf8ff').limit(20).get().then(function (s) {
          var n = 0; s.forEach(function (d) { if (!FOUND[d.id]) { FOUND[d.id] = d.data(); n++; } });
          if (n && S && S.mode === 'pick') paintPick();
        }, function () {});
      });
    }, 350);
  }
  function paintPick() {
    var q = val('dirPQ').toLowerCase(), all = {};
    try { Object.keys(FOUND).forEach(function (k) { all[k] = FOUND[k]; }); var cur = C().all || {}; Object.keys(cur).forEach(function (k) { all[k] = cur[k]; }); } catch (_) {}
    var L = Object.keys(all).map(function (id) { return { id: id, w: all[id] }; }).filter(function (x) { return x.w && x.w.name && (!q || x.w.name.toLowerCase().indexOf(q) >= 0); })
      .sort(function (a, b) { return a.w.name.localeCompare(b.w.name); }).slice(0, 40);
    var x = el('dirPL'); if (!x) return;
    x.innerHTML = L.length ? L.map(function (m) { return '<button class="btn g" data-dir="from" data-id="' + e(m.id) + '" style="width:100%;margin:3px 0;text-align:left">' + e(m.w.name) + (m.w.city ? ' · ' + e(m.w.city) : '') + '</button>'; }).join('') : '<div class="card mut">No app member matches.</div>';
  }
  function fromMember(uid) {
    col().doc(uid).get().then(function (d) {
      if (d.exists) return openProfile(uid);
      var w = {}; try { w = C().all[uid] || FOUND[uid] || {}; } catch (_) {}
      var wid = ''; try { wid = C().wid[uid] || ''; } catch (_) {}
      var cur = { id: uid, uid: uid, name: w.name || '', city: w.city || '', work: w.work || '', wid: wid, status: 'active' };
      return F().collection('warriors').doc(uid).get().then(function (s) { var p = (s.exists && s.data()) || {}; cur.name = p.name || cur.name; cur.city = p.city || cur.city; cur.work = p.work || cur.work; }, function () {}).then(function () { edit(cur, {}, true); });
    }).catch(function (x) { say(errText(x)); });
  }

  /* ---------- profile ---------- */
  function openProfile(id) {
    S = { mode: 'loading', q: (S && S.q) || '' };
    shell().innerHTML = head('Profile', true) + body('<div class="card mut">Loading…</div>');
    var cur = S;
    col().doc(id).get().then(function (d) {
      if (S !== cur) return;
      if (!d.exists) return toList();
      var p = d.data(); p.id = d.id;
      var contact = isOwner() ? col().doc(id).collection('private').doc('contact').get().then(function (c) { return c.exists ? c.data() : {}; }) : Promise.resolve({});
      return contact.then(function (c) { if (S === cur) (isOwner() ? edit(p, c, false) : show(p)); });
    }).catch(function (x) { say(errText(x)); if (S === cur) toList(); });
  }
  function introCard(p) {
    var box = function (kind, label) { return '<div style="margin:8px 0"><b>' + label + '</b><div style="white-space:pre-wrap;border:1px solid var(--line);border-radius:10px;padding:8px;margin:4px 0">' + e(intro(p, kind)) + '</div><button class="btn g" data-dir="copy" data-kind="' + kind + '">📋 Copy</button></div>'; };
    return '<div class="card"><h3 class="m" style="margin-top:0">🎤 Copy-ready introduction</h3>' + box('speaker', 'Speaker / event host intro') + box('av', 'AV / video caption') + box('invite', 'Guest speaker invitation') + '</div>';
  }
  function photosCard() { return '<div class="card"><h3 class="m" style="margin-top:0">📷 Photos</h3><div id="dirPh" class="mut">Loading photos…</div></div>'; }
  function show(p) {                          // read-only view for hosts
    S = { mode: 'show', q: (S && S.q) || '', p: p, photos: [] };
    var f = function (l, v) { return v ? '<p style="margin:4px 0"><b>' + l + ':</b> ' + e(v) + '</p>' : ''; };
    shell().innerHTML = head(p.name, true) + body('<div class="card" style="text-align:center">' + avatar(p, 80) + '<h2 class="m" style="margin:6px 0 2px">' + e(p.display || p.name) + '</h2>' + note(e([p.role, ST[p.status]].filter(Boolean).join(' · '))) + '</div><div class="card">' + f('Profession / Business', p.work) + f('Town / District', p.city) + f('Skills', p.skills) + f('Experience', p.exp) + f('Bio', p.bio) + note('Last updated ' + day(p.updatedAt)) + '</div>' + introCard(p) + photosCard());
    loadPhotos();
  }

  function input(id, label, v, max, extra) { return '<label class="f">' + label + '<input id="' + id + '" value="' + e(v || '') + '" maxlength="' + max + '" ' + (extra || '') + '></label>'; }
  function area(id, label, v, max) { return '<label class="f">' + label + '<textarea id="' + id + '" maxlength="' + max + '" rows="3" style="width:100%">' + e(v || '') + '</textarea></label>'; }
  function box(id, label, on) { return '<label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><input type="checkbox" id="' + id + '"' + (on ? ' checked' : '') + ' style="width:22px;height:22px;flex:none"><span>' + label + '</span></label>'; }
  function edit(p, c, isNew) {
    S = { mode: 'edit', q: (S && S.q) || '', p: p, contact: c || {}, isNew: isNew, photos: [] };
    var cons = p.consent || {};
    shell().innerHTML = head(isNew ? 'New profile' : p.name, true) + body(
      '<div class="card">' + input('dName', 'Full name *', p.name, 80) + input('dDisp', 'Preferred display name', p.display, 80) + input('dCity', 'City / District', p.city, 60) + input('dWork', 'Profession / Business', p.work, 120) +
      input('dRole', 'BMVS role / designation', p.role, 80) + area('dSkills', 'Skills', p.skills, 400) + area('dExp', 'Experience', p.exp, 600) + area('dBio', 'Bio data / personal introduction', p.bio, 2000) + area('dIntro', 'Own introduction text (optional, replaces the automatic speaker intro)', p.intro, 2000) +
      '<label class="f">Member status<select id="dStatus">' + Object.keys(ST).map(function (k) { return '<option value="' + k + '"' + ((p.status || 'active') === k ? ' selected' : '') + '>' + ST[k] + '</option>'; }).join('') + '</select></label>' +
      note('Choose Core Committee only for names you have confirmed yourself.') + box('dAppr', 'Profile checked and approved', p.approved) + '</div>' +
      '<div class="card"><h3 class="m" style="margin-top:0">✅ Consent from this member</h3>' + note('Tick only what the member has really agreed to.') +
      box('dcBio', 'Store and use the bio for introductions and invitations', p.consentBio) + box('dcPhoto', 'Store and use photos', p.consentPhoto) + box('dcContact', 'Keep phone / email (only you can see it)', cons.contact) +
      '<label class="f">How they agreed<select id="dHow">' + METHODS.map(function (m) { return '<option' + (cons.how === m ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select></label>' +
      '<label class="f">Date of consent<input id="dWhen" type="date" value="' + e(cons.on || today()) + '"></label>' +
      input('dPhone', 'Phone (saved only with consent)', c.phone, 16, 'inputmode="tel"') + input('dEmail', 'Email (saved only with consent)', c.email, 120, 'inputmode="email"') + '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0"><button class="btn" data-dir="save" style="flex:1">💾 Save profile</button>' + (isNew ? '' : '<button class="btn g" data-dir="del">🗑 Delete profile</button>') + '</div>' +
      (isNew ? note('Save the profile first, then add photos.') : photosCard() + introCard(p) +
        note('Last updated ' + day(p.updatedAt) + (p.wid ? ' · Warrior ID ' + e(p.wid) : '')) +
        (p.uid ? '<div class="card"><b>Host access</b>' + note('A host can read consented bios and approved photos in the Speaker Directory.') + '<div id="dirHost" class="mut">Checking…</div></div>' : '')));
    if (!isNew) { loadPhotos(); if (p.uid) paintHost(); }
  }
  function save() {
    var name = val('dName'); if (!name) { say('Enter the full name'); el('dName').focus(); return; }
    var p = S.p || {}, isNew = S.isNew, ref = p.id ? col().doc(p.id) : col().doc();
    var cPhoto = chk('dcPhoto'), cBio = chk('dcBio'), cContact = chk('dcContact'), status = val('dStatus') || 'active';
    var doc = {
      name: name, nameL: name.toLowerCase(), display: val('dDisp'), city: val('dCity'), work: val('dWork'), role: val('dRole'), skills: val('dSkills'), exp: val('dExp'), bio: val('dBio'), intro: val('dIntro'),
      status: status, permanent: status === 'core', approved: chk('dAppr'), consentBio: cBio, consentPhoto: cPhoto, consent: { contact: cContact, how: val('dHow'), on: val('dWhen') || today() },
      uid: p.uid || '', wid: p.wid || '', kw: keys(name + ' ' + val('dDisp')), thumb: cPhoto ? (p.thumb || '') : '', updatedAt: Date.now()
    };
    var cur = S;
    var dup = isNew ? col().where('nameL', '==', doc.nameL).limit(1).get().then(function (s) { return s.empty ? true : yes('A profile named "' + name + '" already exists. Create another one?'); }) : Promise.resolve(true);
    dup.then(function (go) {
      if (!go) return;
      var contactRef = ref.collection('private').doc('contact'), ph = val('dPhone'), em = val('dEmail');
      return ref.set(doc).then(function () { return cContact && (ph || em) ? contactRef.set({ phone: ph, email: em, at: Date.now() }) : contactRef.delete(); })
        .then(function () {
          var changed = isNew ? '' : [!!p.consentBio !== cBio ? 'bio consent ' + (cBio ? 'on' : 'off') : '', !!p.consentPhoto !== cPhoto ? 'photo consent ' + (cPhoto ? 'on' : 'off') : ''].filter(Boolean).join(', ');
          logAct((isNew ? 'Created profile' : 'Updated profile') + (changed ? ' · ' + changed : ''), ref.id, name);
        })
        .then(function () {
          if (!cPhoto && !isNew) return ref.collection('photos').limit(20).get().then(function (s) {
            if (s.empty) return;
            return yes('Photo consent is off. Delete the ' + s.size + ' stored photo(s) now?').then(function (ok) { if (ok) return Promise.all(s.docs.map(function (d) { return d.ref.delete(); })).then(function () { logAct('Deleted ' + s.size + ' photo(s), consent off', ref.id, name); }); });
          });
        }).then(function () { say('Saved ✅'); if (S === cur) openProfile(ref.id); });
    }).catch(function (x) { say(errText(x)); });
  }
  function del() {
    var id = S.p.id, nm = S.p.name;
    yes('Delete this profile, its photos and contact details? This cannot be undone.').then(function (ok) {
      if (!ok) return;
      var ref = col().doc(id);
      return ref.collection('photos').limit(20).get().then(function (s) { return Promise.all(s.docs.map(function (d) { return d.ref.delete(); })); })
        .then(function () { return ref.collection('private').doc('contact').delete(); }).then(function () { return ref.delete(); }).then(function () { logAct('Deleted profile', id, nm); say('Profile deleted'); toList(); });
    }).catch(function (x) { say(errText(x)); });
  }

  /* ---------- photos ---------- */
  function loadPhotos() {
    var cur = S, p = cur.p, q = col().doc(p.id).collection('photos');
    if (!isOwner()) { if (!p.consentPhoto) { el('dirPh').textContent = 'No photos shared.'; return; } q = q.where('approved', '==', true); }
    q.limit(20).get().then(function (s) {
      if (S !== cur) return;
      cur.photos = s.docs.map(function (d) { var x = d.data(); x.id = d.id; return x; }).sort(function (a, b) { return a.at - b.at; });
      paintPhotos();
    }).catch(function (x) { if (S === cur && el('dirPh')) el('dirPh').textContent = errText(x); });
  }
  function paintPhotos() {
    var x = el('dirPh'); if (!x) return;
    var own = isOwner(), p = S.p;
    x.className = '';
    x.innerHTML = (S.photos.length ? '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px">' + S.photos.map(function (f, i) {
      return '<div style="border:1px solid var(--line);border-radius:10px;padding:6px;text-align:center"><img data-dir="view" data-i="' + i + '" alt="Photo ' + (i + 1) + ' of ' + e(p.name) + '" src="' + e(f.data) + '" style="width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px;cursor:pointer">' +
        '<div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:center;margin-top:4px"><button class="btn g" data-dir="dl" data-i="' + i + '" title="Download">⬇</button>' +
        (own ? '<label class="btn g" title="Replace" style="cursor:pointer">🔁<input type="file" accept="image/*" data-rep="' + i + '" hidden></label><button class="btn g" data-dir="pdel" data-i="' + i + '" title="Delete">🗑</button><button class="btn g" data-dir="appr" data-i="' + i + '">' + (f.approved ? '✅ Approved' : 'Approve') + '</button>' : '') + '</div></div>';
    }).join('') + '</div>' : '<p class="mut">No photos yet.</p>') +
      (own ? (p.consentPhoto ? '<label class="btn" style="display:inline-block;margin-top:8px;cursor:pointer">➕ Add photo<input type="file" accept="image/*" id="dirAdd" hidden></label>' : note('To add photos, tick “Store and use photos” above and save.')) : '');
  }
  function setThumb() {                       // list picture = first approved photo, only with photo consent
    var cur = S, p = cur.p, first = cur.photos.filter(function (f) { return f.approved; })[0];
    return (first ? load(first.data).then(function (im) { return shrink(im, 96, true, MAX_THUMB); }) : Promise.resolve('')).then(function (t) {
      t = p.consentPhoto ? t : ''; if (t === (p.thumb || '')) return;
      p.thumb = t; return col().doc(p.id).update({ thumb: t, updatedAt: Date.now() });
    });
  }
  function upload(file, at) {
    var cur = S, p = cur.p;
    if (!file || !/^image\//.test(file.type)) { say('Choose an image file'); return; }
    if (at == null && cur.photos.length >= 20) { say('20 photos is the limit for one profile'); return; }
    say('Saving photo…');
    fileData(file).then(function (im) {
      var data = shrink(im, 1200, false, MAX_PHOTO); if (!data) throw new Error('Photo too large');
      var photos = col().doc(p.id).collection('photos');
      var doc = { data: data, at: Date.now(), approved: at == null ? false : !!cur.photos[at].approved };
      var ref = at == null ? photos.doc() : photos.doc(cur.photos[at].id);
      return ref.set(doc).then(function () { logAct(at == null ? 'Added photo' : 'Replaced photo', p.id, p.name); doc.id = ref.id; if (at == null) cur.photos.push(doc); else cur.photos[at] = doc; return setThumb(); });
    }).then(function () { if (S === cur) { paintPhotos(); say(at == null ? 'Photo added. Tap Approve to allow its use.' : 'Photo replaced ✅'); } }).catch(function (x) { say(errText(x)); });
  }
  function photoAct(a, i) {
    var cur = S, f = cur.photos[i]; if (!f) return;
    var ref = col().doc(cur.p.id).collection('photos').doc(f.id);
    if (a === 'dl') { C().saveBlob(blobOf(f.data), 'BMVS-' + cur.p.name.replace(/[^\p{L}\p{N}]+/gu, '-') + '-' + (i + 1) + '.jpg'); return; }
    if (a === 'view') {
      var v = document.createElement('div'); v.style.cssText = 'position:fixed;inset:0;z-index:92;background:rgba(0,0,0,.92);display:grid;place-items:center;padding:12px;cursor:pointer';
      v.innerHTML = '<img alt="" src="' + e(f.data) + '" style="max-width:100%;max-height:92vh;border-radius:8px">'; v.addEventListener('click', function () { v.remove(); }); el('dirov').appendChild(v); return;
    }
    if (a === 'appr') return ref.update({ approved: !f.approved }).then(function () { f.approved = !f.approved; logAct(f.approved ? 'Approved photo' : 'Removed photo approval', cur.p.id, cur.p.name); return setThumb(); }).then(function () { if (S === cur) paintPhotos(); }).catch(function (x) { say(errText(x)); });
    if (a === 'pdel') return yes('Delete this photo? This cannot be undone.').then(function (ok) {
      if (!ok) return;
      return ref.delete().then(function () { logAct('Deleted photo', cur.p.id, cur.p.name); cur.photos.splice(i, 1); return setThumb(); }).then(function () { if (S === cur) paintPhotos(); });
    }).catch(function (x) { say(errText(x)); });
  }

  /* ---------- hosts, requests, backup ---------- */
  function paintHost() {
    var cur = S, uid = cur.p.uid;
    F().collection('hosts').doc(uid).get().then(function (d) {
      if (S !== cur || !el('dirHost')) return;
      cur.isHost = d.exists; el('dirHost').className = '';
      el('dirHost').innerHTML = '<button class="btn g" data-dir="host">' + (d.exists ? 'Remove host access' : 'Allow as host') + '</button>';
    }).catch(function (x) { if (el('dirHost')) el('dirHost').textContent = errText(x); });
  }
  function toggleHost() {
    var ref = F().collection('hosts').doc(S.p.uid), on = S.isHost, pid = S.p.id, nm = S.p.name;
    (on ? ref.delete() : ref.set({ name: S.p.name, at: Date.now() })).then(function () { logAct(on ? 'Host access removed' : 'Host access given', pid, nm); say(on ? 'Host access removed' : 'Host access given ✅'); paintHost(); }).catch(function (x) { say(errText(x)); });
  }
  function requests() {
    S = { mode: 'reqs', q: S.q }; var cur = S;
    shell().innerHTML = head('Correction / removal requests', true) + body('<div id="dirRq" class="card mut">Loading…</div>');
    F().collection('dirreq').orderBy('at', 'desc').limit(50).get().then(function (s) {
      if (S !== cur) return;
      var x = el('dirRq'); x.className = '';
      x.innerHTML = s.empty ? '<div class="card mut">No requests.</div>' : s.docs.map(function (d) { var r = d.data(); return '<div class="card"><b>' + e(r.name) + '</b> <span class="mut">' + day(r.at) + '</span><p style="white-space:pre-wrap">' + e(r.text) + '</p><button class="btn" data-dir="open" data-id="' + e(d.id) + '">Open profile</button> <button class="btn g" data-dir="rqdone" data-id="' + e(d.id) + '">Done, remove request</button></div>'; }).join('');
    }).catch(function (x) { if (el('dirRq')) el('dirRq').textContent = errText(x); });
  }
  function backup() {
    say('Preparing backup…');
    var out = [], last = null;
    function page() {
      var q = col().orderBy('nameL').limit(100); if (last) q = q.startAfter(last);
      return q.get().then(function (s) {
        return s.docs.reduce(function (chain, d) {
          return chain.then(function () {
            var p = d.data(); p.id = d.id; delete p.kw;
            return Promise.all([d.ref.collection('private').doc('contact').get(), d.ref.collection('photos').limit(20).get()]).then(function (r) {
              p.contact = r[0].exists ? r[0].data() : null; p.photos = r[1].docs.map(function (x) { return x.data(); }); out.push(p);
            });
          });
        }, Promise.resolve()).then(function () { last = s.docs[s.docs.length - 1]; if (s.docs.length === 100) return page(); });
      });
    }
    page().then(function () { logAct('Downloaded backup (' + out.length + ' profiles)', '', ''); C().saveBlob(new Blob([JSON.stringify({ day: today(), profiles: out })], { type: 'application/json' }), 'BMVS-directory-backup-' + today() + '.json'); }).catch(function (x) { say(errText(x)); });
  }

  /* ---------- restore and activity ---------- */
  /* Restore adds only the profiles that are missing now. It never changes or removes an existing one. */
  var TEXT = { name: 80, display: 80, city: 60, work: 120, role: 80, skills: 400, exp: 600, bio: 2000, intro: 2000, uid: 128, wid: 40 };
  function cleanProfile(b) {
    var d = {};
    Object.keys(TEXT).forEach(function (k) { d[k] = String(b[k] == null ? '' : b[k]).slice(0, TEXT[k]); });
    var cons = b.consent || {};
    d.nameL = d.name.toLowerCase(); d.status = ST[b.status] ? b.status : 'active'; d.permanent = d.status === 'core';
    d.approved = b.approved === true; d.consentBio = b.consentBio === true; d.consentPhoto = b.consentPhoto === true;
    d.consent = { contact: cons.contact === true, how: String(cons.how || '').slice(0, 40), on: String(cons.on || '').slice(0, 10) };
    d.thumb = d.consentPhoto && /^data:image\/jpeg;base64,/.test(b.thumb || '') && b.thumb.length <= MAX_THUMB ? b.thumb : '';
    d.kw = keys(d.name + ' ' + d.display); d.updatedAt = +b.updatedAt || Date.now();
    return d;
  }
  function restore(file) {
    if (!file) return;
    if (file.size > 80 * 1024 * 1024) { say('This file is too large to be a directory backup'); return; }
    say('Reading backup…');
    file.text().then(function (t) {
      var j; try { j = JSON.parse(t); } catch (_) { j = null; }
      if (!j || !Array.isArray(j.profiles)) { say('This is not a directory backup file'); return; }
      var list = j.profiles.filter(function (b) { return b && typeof b.name === 'string' && b.name.trim() && /^[A-Za-z0-9_-]{1,128}$/.test(b.id || ''); });
      var missing = [];
      return list.reduce(function (chain, b) {
        return chain.then(function () { return col().doc(b.id).get().then(function (d) { if (!d.exists) missing.push(b); }); });
      }, Promise.resolve()).then(function () {
        if (!missing.length) { say('Nothing to restore. All ' + list.length + ' profiles are already here.'); return; }
        var names = missing.slice(0, 15).map(function (b) { return b.name; }).join(', ') + (missing.length > 15 ? ' and ' + (missing.length - 15) + ' more' : '');
        return yes('Restore ' + missing.length + ' missing profile(s) from the backup of ' + String(j.day || 'unknown date').slice(0, 10) + '? ' + names + '. Do not restore anyone who asked to be removed. Existing profiles stay as they are.').then(function (ok) {
          if (!ok) return;
          var done = 0;
          return missing.reduce(function (chain, b) {
            return chain.then(function () {
              var ref = col().doc(b.id), d = cleanProfile(b), c = b.contact || null;
              return ref.set(d).then(function () {
                if (c && d.consent.contact) return ref.collection('private').doc('contact').set({ phone: String(c.phone || '').slice(0, 16), email: String(c.email || '').slice(0, 120), at: +c.at || Date.now() });
              }).then(function () {
                if (!d.consentPhoto) return;
                var ph = (Array.isArray(b.photos) ? b.photos : []).filter(function (x) { return x && /^data:image\/jpeg;base64,/.test(x.data || '') && x.data.length <= MAX_PHOTO + 20000; }).slice(0, 20);
                return Promise.all(ph.map(function (x) { return ref.collection('photos').add({ data: x.data, at: +x.at || Date.now(), approved: x.approved === true }); }));
              }).then(function () { done++; logAct('Restored profile', b.id, d.name); });
            });
          }, Promise.resolve()).then(function () { say('Restored ' + done + ' profile(s) ✅'); toList(); });
        });
      });
    }).catch(function (x) { say(errText(x)); });
  }
  function activity() {
    S = { mode: 'log', q: S.q }; var cur = S;
    shell().innerHTML = head('Activity', true) + body('<div id="dirLg" class="card mut">Loading…</div>');
    F().collection('dirlog').orderBy('at', 'desc').limit(100).get().then(function (s) {
      if (S !== cur) return;
      var x = el('dirLg'); x.className = '';
      x.innerHTML = s.empty ? '<div class="card mut">No activity yet.</div>' : s.docs.map(function (d) {
        var r = d.data();
        return '<div class="card" style="padding:8px 12px"><b>' + e(r.act) + '</b>' + (r.name ? ' · ' + e(r.name) : '') + '<br><span class="mut" style="font-size:13px">' + e(new Date(+r.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })) + '</span></div>';
      }).join('') + note('Latest 100 entries.');
    }).catch(function (x) { if (el('dirLg')) el('dirLg').textContent = errText(x); });
  }

  /* ---------- the member's own profile ---------- */
  function mine() {
    S = { mode: 'mine' }; var cur = S;
    shell().innerHTML = head('My directory profile', false) + body('<div class="card mut">Loading…</div>');
    col().where('uid', '==', ME.uid).limit(1).get().then(function (s) {
      if (S !== cur || s.empty) return;
      var p = s.docs[0].data(); p.id = s.docs[0].id; cur.p = p;
      var f = function (l, v) { return '<p style="margin:4px 0"><b>' + l + ':</b> ' + e(v || '—') + '</p>'; };
      shell().innerHTML = head('My directory profile', false) + body('<div class="card">' + f('Name', p.name) + f('Town / District', p.city) + f('Profession / Business', p.work) + f('BMVS role', p.role) + f('Skills', p.skills) + f('Experience', p.exp) + f('Bio', p.bio) + f('You agreed to bio use', p.consentBio ? 'Yes' : 'No') + f('You agreed to photo use', p.consentPhoto ? 'Yes' : 'No') + '</div>' + photosCard() +
        '<div class="card"><h3 class="m" style="margin-top:0">Correction or removal</h3><textarea id="dirReqT" rows="3" maxlength="500" style="width:100%" placeholder="What should we change or remove?"></textarea><button class="btn" data-dir="send">Send to Founder</button></div>');
      cur.photos = [];
      col().doc(p.id).collection('photos').limit(20).get().then(function (r) {
        if (S !== cur || !el('dirPh')) return;
        cur.photos = r.docs.map(function (d) { var x = d.data(); x.id = d.id; return x; });
        el('dirPh').className = '';
        el('dirPh').innerHTML = cur.photos.length ? cur.photos.map(function (x, i) { return '<img data-dir="view" data-i="' + i + '" alt="My photo" src="' + e(x.data) + '" style="width:110px;height:110px;object-fit:cover;border-radius:8px;margin:3px;cursor:pointer">'; }).join('') : '<p class="mut">No photos.</p>';
      }).catch(function () {});
    }).catch(function (x) { say(errText(x)); });
  }
  function send() {
    var t = val('dirReqT'); if (!t) { say('Write what should change'); return; }
    F().collection('dirreq').doc(ME.uid).set({ name: String(S.p.name).slice(0, 80), text: t.slice(0, 500), at: Date.now() }).then(function () { say('Sent to the Founder ✅'); el('dirReqT').value = ''; }).catch(function (x) { say(errText(x)); });
  }

  /* ---------- events ---------- */
  var qt;
  document.addEventListener('input', function (ev) {
    if (!S) return;
    if (ev.target.id === 'dirQ') { S.q = ev.target.value; clearTimeout(qt); qt = setTimeout(function () { if (!S || S.mode !== 'list') return; fetchList(true); }, 350); }
    if (ev.target.id === 'dirPQ') { paintPick(); lookupMember(val('dirPQ')); }
  });
  document.addEventListener('change', function (ev) {
    var t = ev.target; if (!S || !t || t.type !== 'file') return;
    if (t.id === 'dirAdd') upload(t.files[0], null);
    else if (t.id === 'dirRestore') { restore(t.files[0]); t.value = ''; }
    else if (t.dataset && t.dataset.rep != null) upload(t.files[0], +t.dataset.rep);
  });
  document.addEventListener('click', function (ev) {
    var t = ev.target && ev.target.closest ? ev.target.closest('[data-dir]') : null; if (!t) return;
    var a = t.dataset.dir;
    if (a === 'launch') { if (isOwner() || ME.host) { S = null; toList(); } return; }
    if (a === 'mine') { mine(); return; }
    if (!S) return;
    if (a === 'close') close();
    else if (a === 'back') toList();
    else if (a === 'open') openProfile(t.dataset.id);
    else if (a === 'more') fetchList(false);
    else if (a === 'new') edit({ status: 'active' }, {}, true);
    else if (a === 'pick') pick();
    else if (a === 'from') fromMember(t.dataset.id);
    else if (a === 'save') save();
    else if (a === 'del') del();
    else if (a === 'copy') copy(intro(S.p, t.dataset.kind));
    else if (a === 'host') toggleHost();
    else if (a === 'reqs') requests();
    else if (a === 'rqdone') F().collection('dirreq').doc(t.dataset.id).delete().then(function () { logAct('Closed request', t.dataset.id, ''); requests(); }).catch(function (x) { say(errText(x)); });
    else if (a === 'backup') backup();
    else if (a === 'log') activity();
    else if (a === 'send') send();
    else if (a === 'view' || a === 'dl' || a === 'appr' || a === 'pdel') photoAct(a, +t.dataset.i);
  });

  /* Card for the profile screen: shown only to a host or to a member who has a directory profile. */
  function meCard() {
    var uid = ''; try { uid = C().me || ''; } catch (_) {}
    if (!uid || isOwner() || !window.firebase) return '';
    if (ME.uid !== uid) { ME = { uid: uid, done: false, host: false, own: false }; }
    if (!ME.done) {
      ME.done = true; var m = ME;
      var none = function () { return null; };
      Promise.all([F().collection('hosts').doc(uid).get().catch(none), col().where('uid', '==', uid).limit(1).get().catch(none)]).then(function (r) {
        m.host = !!(r[0] && r[0].exists); m.own = !!(r[1] && !r[1].empty);
        if (m.host || m.own) try { C().render(); } catch (_) {}
      });
    }
    if (!ME.host && !ME.own) return '';
    return '<div class="card" style="border:2px solid var(--bmvs-gold)">' + (ME.own ? '<button class="btn g" data-dir="mine" style="width:100%;margin:4px 0">📇 My directory profile</button>' : '') + (ME.host ? '<button class="btn" data-dir="launch" style="width:100%;margin:4px 0">🎤 Speaker Directory</button>' : '') + '</div>';
  }
  function founderButton() { return isOwner() ? '<button class="btn" data-dir="launch" style="width:100%;margin:0 0 8px;font-size:17px">📇 Member Directory</button>' : ''; }

  window.bmvsDir = { meCard: meCard, founderButton: founderButton };
})();
