/* BMVS global UTR register: plan for registering EXISTING (historical) UTRs.
   Pure function, no Firestore calls. Used by the Founder's migration screen (bmvs-migrate.js)
   and by tools/utr-backfill-report.js (offline report on an exported backup file).
   Input: a list of claim sources, each { owner, label, src, pay:[claims] }
     owner = new-app uid, or 'legacy:<oldId>' for an old member not linked yet
     src   = 'vint' (already in the new app) or 'legacy' (old app backup)
   Existing register entries: { UTR: {uid, at, ...} } (may be empty).
   Rules: UTR = claim.u without spaces, in capital letters. The earliest claim (smallest at)
   owns the UTR. Every other claim with the same UTR is reported as a duplicate; nothing is
   deleted or changed in any member's claims. The same claim seen in both the old backup
   and the new app (same owner, same time, same UTR) counts once. */
(function (root) {
  'use strict';
  var RE = /^[A-Z0-9]{8,22}$/;
  function plan(sources, existing) {
    existing = existing || {};
    var seen = {}, claims = [], invalid = [], noUtr = 0;
    (sources || []).forEach(function (s) {
      (Array.isArray(s.pay) ? s.pay : []).forEach(function (c, i) {
        if (!c || typeof c !== 'object') return;
        if (c.u == null || c.u === '') { noUtr++; return; }
        var k = String(c.u).replace(/\s/g, '').toUpperCase();
        var row = { k: k, owner: s.owner, label: s.label || s.owner, src: s.src, at: +c.at || 0, p: c.p || '', a: c.a, nm: c.nm || '', i: i };
        if (!RE.test(k)) { invalid.push(row); return; }
        var id = s.owner + '|' + row.at + '|' + k;
        if (seen[id]) return; seen[id] = 1;
        claims.push(row);
      });
    });
    claims.sort(function (x, y) { return x.at - y.at || (x.owner < y.owner ? -1 : 1); });
    var byK = {};
    claims.forEach(function (r) { (byK[r.k] = byK[r.k] || []).push(r); });
    var toWrite = [], already = [], conflicts = [], dups = [];
    Object.keys(byK).sort().forEach(function (k) {
      var list = byK[k], keep = list[0], ex = existing[k];
      if (ex) {
        if (ex.uid === keep.owner) already.push(keep);
        else conflicts.push({ k: k, registeredTo: ex.uid, claim: keep });
      } else {
        toWrite.push({ k: k, doc: { uid: keep.owner, at: keep.at, p: keep.p, a: keep.a } , from: keep });
      }
      if (list.length > 1) dups.push({ k: k, keep: keep, extra: list.slice(1), sameMember: list.every(function (r) { return r.owner === keep.owner; }) });
    });
    return { claims: claims.length, utrs: Object.keys(byK).length, noUtr: noUtr, invalid: invalid, toWrite: toWrite, already: already, conflicts: conflicts, dups: dups };
  }
  function csv(res) {
    var q = function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var out = [['type', 'UTR', 'member', 'source', 'plan', 'amount', 'time', 'payer name', 'note'].join(',')];
    var line = function (t, r, note) { out.push([t, r.k, r.label, r.src, r.p, r.a, r.at ? new Date(r.at).toISOString() : '', r.nm, note || ''].map(q).join(',')); };
    res.dups.forEach(function (d) { line('KEPT (first)', d.keep, d.sameMember ? 'same member repeated' : 'used by more than one member'); d.extra.forEach(function (r) { line('DUPLICATE', r, 'same UTR as ' + d.keep.label); }); });
    res.conflicts.forEach(function (c) { line('CONFLICT', c.claim, 'register already has this UTR for ' + c.registeredTo); });
    res.invalid.forEach(function (r) { line('INVALID UTR', r, 'not 8-22 letters/digits'); });
    return out.join('\n');
  }
  var api = { plan: plan, csv: csv };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.bmvsUtrPlan = api;
})(this);
