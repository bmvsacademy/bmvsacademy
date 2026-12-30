/* 30 Dec 2026: Pavan "BMVS Meta Ads - complete performance report". Founder-only Ads Performance screen.
   Campaign figures are typed or imported by the Founder and kept in recm/ads (Founder-only by the existing rules);
   no campaign figure is stored in this public file. Leads, sign-ups and payments come from data the app already has. */
(function () {
  'use strict';
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var has = function (v) { return v !== null && v !== undefined && v !== '' && !isNaN(+v); };
  var num = function (v) { return has(v) ? +v : null; };
  var div = function (a, b) { return has(a) && has(b) && +b > 0 ? +a / +b : null; };
  var fmt = function (v, d) { return has(v) ? (+v).toLocaleString('en-IN', { maximumFractionDigits: d || 0, minimumFractionDigits: d || 0 }) : 'Data Pending'; };
  var rs = function (v, d) { return has(v) ? '₹' + fmt(v, d) : 'Data Pending'; };
  var pct = function (v, d) { return has(v) ? fmt(v, d === undefined ? 1 : d) + '%' : 'Data Pending'; };
  var sumMap = function (m) { return Object.keys(m || {}).reduce(function (a, k) { return a + (+m[k] || 0); }, 0); };
  var day = function (s) { var p = String(s || '').split('-'); var M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; return p.length === 3 ? (+p[2]) + ' ' + M[+p[1] - 1] + ' ' + p[0] : esc(s || ''); };

  /* ---------- calculations (pure; also used by tests) ---------- */
  function calc(c) {
    var k = {};
    k.remaining = has(c.budget) && has(c.spent) ? c.budget - c.spent : null;
    k.used = div(c.spent, c.budget); if (k.used !== null) k.used *= 100;
    k.perDay = div(c.spent, c.days);
    k.cpm = div(c.spent, c.views); if (k.cpm !== null) k.cpm *= 1000;
    k.cpmUnique = div(c.spent, c.viewers); if (k.cpmUnique !== null) k.cpmUnique *= 1000;
    k.ctr = div(c.clicks, c.views); if (k.ctr !== null) k.ctr *= 100;
    k.cpc = div(c.spent, c.clicks);
    k.freq = div(c.views, c.viewers);
    k.hook = div(c.p3, c.plays); if (k.hook !== null) k.hook *= 100;
    k.hold = div(c.thru, c.p3); if (k.hold !== null) k.hold *= 100;
    k.thruRate = div(c.thru, c.plays); if (k.thruRate !== null) k.thruRate *= 100;
    k.watched = div(c.avgw, c.vdur); if (k.watched !== null) k.watched *= 100;
    k.cpThru = div(c.spent, c.thru);
    k.cp3 = div(c.spent, c.p3);
    var parts = [c.reacts, c.comments, c.shares, c.saves, c.clicks];
    k.actions = parts.every(has) ? parts.reduce(function (a, b) { return a + +b; }, 0) : null;
    k.social = [c.reacts, c.comments, c.shares, c.saves].every(has) ? +c.reacts + +c.comments + +c.shares + +c.saves : null;
    k.actionRate = div(k.actions, c.viewers); if (k.actionRate !== null) k.actionRate *= 100;
    var a = c.age || {}, at = sumMap(a);
    k.age2544 = at && has(a['25-34']) && has(a['35-44']) ? (+a['25-34'] + +a['35-44']) / at * 100 : null;
    k.age2554 = k.age2544 !== null && has(a['45-54']) ? k.age2544 + +a['45-54'] / at * 100 : null;
    var pl = c.places || {}, pt = sumMap(pl);
    k.reels = pt ? Object.keys(pl).filter(function (n) { return /reel/i.test(n); }).reduce(function (s, n) { return s + +pl[n]; }, 0) / pt * 100 : null;
    return k;
  }

  /* Figures that do not agree with each other. Shown as they were reported; nothing is changed. */
  function checks(c) {
    var k = calc(c), out = [];
    var off = function (a, b, tol) { return has(a) && has(b) && Math.abs(a - b) > tol; };
    if (off(c.ctr, k.ctr, 0.05)) out.push('CTR: reported ' + pct(c.ctr) + ', but ' + fmt(c.clicks) + ' clicks ÷ ' + fmt(c.views) + ' views = ' + pct(k.ctr, 2) + '.');
    if (off(c.cplc, k.cpc, 0.01)) out.push('Cost per link click: reported ' + rs(c.cplc, 2) + ', calculated ' + rs(k.cpc, 2) + '.');
    if (off(c.hook, k.hook, 0.06)) out.push('Hook rate: reported ' + pct(c.hook) + ', calculated ' + pct(k.hook, 2) + '.');
    if (off(c.hold, k.hold, 0.06)) out.push('Hold rate: reported ' + pct(c.hold) + ', but ThruPlays ÷ 3-second plays = ' + pct(k.hold, 2) + '.');
    if (off(c.remaining, k.remaining, 0.05)) out.push('Remaining budget: reported ' + rs(c.remaining, 2) + ', budget minus spent = ' + rs(k.remaining, 2) + '.');
    var st = sumMap(c.states); if (st && has(c.viewers) && st > +c.viewers) out.push('State figures add to ' + fmt(st) + ', more than the ' + fmt(c.viewers) + ' unique viewers. They are not a count of separate people.');
    var pl = sumMap(c.places); if (pl && has(c.views) && Math.abs(pl - c.views) > c.views * 0.01) out.push('Placement figures add to ' + fmt(pl) + ', while total views are ' + fmt(c.views) + '. Meta may be counting something else here, so placements are compared with each other only.');
    var ag = sumMap(c.age); if (ag && Math.abs(ag - 100) > 0.5) out.push('Age shares add to ' + pct(ag) + ', not 100%.');
    var gd = [c.men, c.women, c.nb].filter(has).reduce(function (a, b) { return a + +b; }, 0); if (gd && Math.abs(gd - 100) > 0.5) out.push('Gender shares add to ' + pct(gd) + ', not 100%.');
    return out;
  }

  function recommend(c, v) {
    var k = calc(c), r = [];
    if (!c.tag) r.push(['Tag the ad link', 'The ad link has no tag, so no lead or sign-up can be traced to this ad. Use bmvsacademy.com/join?ref=' + 'your-campaign-name on the next one and save the same tag here.']);
    if (!has(c.visitors)) r.push(['Count website visitors', 'Link clicks are not visitors. Until the Join page records visits (Meta Pixel), how many of the ' + fmt(c.clicks) + ' clicks actually opened the page stays unknown.']);
    var leads = v && has(v.leadsTagged) && c.tag ? v.leadsTagged : v ? v.leads : null;
    if (has(c.clicks) && c.clicks > 200 && has(leads) && leads / c.clicks < 0.01) r.push(['Fix the step after the click', fmt(c.clicks) + ' clicks against ' + fmt(leads) + ' recorded lead' + (leads === 1 ? '' : 's') + (v.partial ? ' found so far' : '') + '. Open the Join page on a phone from the ad, keep one clear button, and compare visits with form submits.']);
    if (k.hold !== null && k.hold < 20) r.push(['Say the main thing earlier', 'Only ' + pct(k.hold) + ' of 3-second viewers reach a ThruPlay' + (has(c.avgw) && has(c.vdur) ? ', and the average watch is ' + fmt(c.avgw) + ' of ' + fmt(c.vdur) + ' seconds' : '') + '. Put the offer and what to tap inside the first 5 seconds, and try a 10–12 second cut.']);
    if (k.hook !== null && k.hook >= 40) r.push(['Keep this opening', pct(k.hook) + ' of plays last 3 seconds or more, so the first shot is working. Change the middle, not the start.']);
    if (has(c.women) && c.women < 30) r.push(['Test a version for women', 'Women are ' + pct(c.women) + ' of the audience. Run a second video with women members speaking, and compare leads, not views.']);
    if (k.reels !== null && k.reels >= 60) r.push(['Make Reels first', 'Reels are ' + pct(k.reels) + ' of placement numbers. Shoot 9:16 for Reels; Stories add very little.']);
    if (has(c.comments) && has(c.viewers) && c.comments / c.viewers < 0.0005) r.push(['Ask for a reply', fmt(c.comments) + ' comment' + (+c.comments === 1 ? '' : 's') + ' from ' + fmt(c.viewers) + ' viewers. End the video with one question people can answer in a word.']);
    return r;
  }

  function plan(c) {
    var k = calc(c);
    return [
      ['Before launch', 'Add the Meta Pixel to the Join page and count the form submit as a Lead.', 'Visits and leads show in Meta and here'],
      ['Before launch', 'Ad link: bmvsacademy.com/join?ref=a-short-campaign-name.', 'Every join-form lead carries the tag'],
      ['Creative', 'Two videos of you speaking: this opening, and a 10–12 second cut.', 'Hook 50%+, hold 20%+'],
      ['Audience', 'Telangana and Andhra Pradesh, ages 25–54 as the main set' + (k.age2554 !== null ? ' (' + pct(k.age2554) + ' of this campaign)' : '') + '; one separate test aimed at women.', 'Women share above 30%'],
      ['Budget', 'Start from the same daily spend' + (k.perDay !== null ? ' (about ' + rs(k.perDay) + ')' : '') + '. The amount is your decision.', 'Compare cost per lead, not per click'],
      ['After 3 days', 'Keep the version with the lower cost per lead; stop the other.', 'Visitors 70%+ of clicks, leads 5%+ of visitors'],
      ['After the campaign', 'Call or message the leads and record the result in Join Leads and the CRM.', 'Every lead has a follow-up']
    ];
  }

  function conversion(c, v) {
    v = v || {};
    var tagged = c.tag && has(v.leadsTagged);
    var leads = tagged ? v.leadsTagged : v.leads;
    var scope = tagged ? 'this ad’s tag' : v.partial ? 'found so far, not a full count' : 'all sources in these dates, not only this ad';
    var per = function (n) { return !v.partial && has(n) && +n > 0 ? div(c.spent, n) : null; }; /* no cost figures from a partial count */
    var roas = v.partial ? null : div(v.revenue, c.spent);
    return [
      ['Website Visitors', has(c.visitors) ? fmt(c.visitors) : null, 'Typed in by you'],
      ['BMVS Registration Leads', has(leads) ? fmt(leads) : null, 'Join form, ' + scope],
      ['WhatsApp Enquiries', has(c.wa) ? fmt(c.wa) : null, 'Typed in by you'],
      ['App Registrations', has(v.regs) ? fmt(v.regs) : null, 'New Warrior profiles in these dates'],
      ['Free Members', has(v.free) ? fmt(v.free) : null, 'New profiles with no verified payment'],
      ['Paid Members', has(v.paid) ? fmt(v.paid) : null, 'People with a verified payment in these dates'],
      ['Subscription Revenue', has(v.revenue) ? rs(v.revenue) : null, 'Verified payments in these dates'],
      ['Cost Per Lead', per(leads) !== null ? rs(per(leads), 2) : null, 'Spend ÷ leads (' + scope + ')'],
      ['Cost Per Registration', per(v.regs) !== null ? rs(per(v.regs), 2) : null, 'Spend ÷ new profiles (all sources)'],
      ['Customer Acquisition Cost', per(v.paid) !== null ? rs(per(v.paid), 2) : null, 'Spend ÷ paying people (all sources)'],
      ['Return on Ad Spend', roas !== null ? fmt(roas, 2) + '×' : null, 'Revenue ÷ spend (all sources, not proof the ad earned it)']
    ];
  }

  /* ---------- drawing ---------- */
  var CSS = '<style>' +
    '.ads{--a1:light-dark(#0F3D91,#5585d9);--a2:light-dark(#D4AF37,#b8942a);--atr:light-dark(#e8ecf6,#22304f);overflow-wrap:anywhere}' +
    '.ads h3{margin:0 0 8px;font:800 16px Montserrat,system-ui,sans-serif;color:var(--blue2,#0F3D91)}' +
    '.ads .card{border-top:3px solid #D4AF37}' +
    '.ads .hd{background:#0F3D91;color:#fff;border:2px solid #D4AF37;border-radius:14px;padding:16px;margin-bottom:12px}' +
    '.ads .hd b{color:#D4AF37}.ads .hd h2{margin:2px 0 4px;font:800 21px Montserrat,system-ui,sans-serif}' +
    '.ads .kp{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:8px 0}' +
    '.ads .k{border:1px solid var(--line,#dde);border-radius:10px;padding:10px}.ads .k span{display:block;font-size:12px;color:var(--mut,#566079)}.ads .k strong{display:block;font-size:22px;line-height:1.3}' +
    '.ads .tag{display:inline-block;font:700 10px Montserrat,system-ui,sans-serif;border:1px solid var(--line,#ccd);border-radius:99px;padding:0 6px;color:var(--mut,#566079);vertical-align:middle}' +
    '.ads .tag.c{border-color:#D4AF37}' +
    '.ads .br{margin:7px 0}.ads .br div{display:flex;justify-content:space-between;gap:8px;font-size:14px}.ads .tr{height:10px;background:var(--atr);border-radius:4px;overflow:hidden}.ads .tr i{display:block;height:100%;background:var(--a1);border-radius:0 4px 4px 0}' +
    '.ads .sp{display:flex;gap:2px;height:16px;border-radius:4px;overflow:hidden}.ads .sp i{display:block;height:100%}' +
    '.ads table{width:100%;border-collapse:collapse;font-size:13.5px}.ads th,.ads td{text-align:left;padding:7px 4px;border-bottom:1px solid var(--line,#dde);vertical-align:top}.ads td.n{text-align:right;font-weight:700;white-space:nowrap}' +
    '.ads .pend{color:var(--mut,#566079);font-weight:600;font-style:italic}' +
    '.ads .flt{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px}.ads .flt label{font-size:12px;color:var(--mut,#566079)}.ads .flt select,.ads .flt input{width:100%;min-height:40px;border-radius:8px;border:1px solid var(--line,#ccd);background:var(--card,#fff);color:var(--ink,#121a2b);padding:4px 8px;font:inherit}' +
    '.ads .mut{font-size:12.5px}.ads ol,.ads ul{margin:0;padding-left:20px}.ads li{margin:6px 0}' +
    '</style>';

  var chip = function (t) { return '<span class="tag' + (t === 'Calculated' ? ' c' : '') + '">' + t + '</span>'; };
  var tile = function (label, value, src) { return '<div class="k"><span>' + esc(label) + '</span><strong' + (value === 'Data Pending' ? ' class="pend" style="font-size:15px"' : '') + '>' + value + '</strong>' + (src ? chip(src) : '') + '</div>'; };
  var card = function (title, body) { return '<div class="card"><h3>' + title + '</h3>' + body + '</div>'; };
  function bars(rows, total, unit) {
    var max = Math.max.apply(null, rows.map(function (r) { return +r[1] || 0; }).concat([0]));
    return rows.map(function (r) {
      var share = total ? +r[1] / total * 100 : null;
      var val = unit === '%' ? pct(r[1]) : fmt(r[1]) + (share !== null ? ' · ' + (share > 0 && share < 0.1 ? '<0.1%' : pct(share)) : '');
      return '<div class="br" title="' + esc(r[0]) + ': ' + esc(unit === '%' ? pct(r[1]) : fmt(r[1])) + '"><div><span>' + esc(r[0]) + '</span><b>' + val + '</b></div><div class="tr"><i style="width:' + (max ? Math.max(+r[1] ? 1 : 0, +r[1] / max * 100) : 0) + '%"></i></div></div>';
    }).join('') || '<p class="mut">Data Pending</p>';
  }
  var table = function (head, rows) { return '<table><tr>' + head.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr>' + rows.join('') + '</table>'; };

  function report(list, f, convFor, extra) {
    extra = extra || {};
    var shown = list.filter(function (c) { return (!f.from || String(c.end || c.start) >= f.from) && (!f.to || String(c.start) <= f.to); })
      .sort(function (a, b) { return String(b.start).localeCompare(String(a.start)); });
    var c = shown.filter(function (x) { return x.id === f.id; })[0] || shown[0];
    var sel = function (id, label, opts, val) { return '<label>' + label + '<select data-adsf="' + id + '">' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === val ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label>'; };
    var places = c && c.places || {}, states = c && c.states || {};
    var filters = '<div class="card"><div class="flt">' +
      sel('id', 'Campaign', shown.map(function (x) { return [x.id, x.name]; }), c && c.id) +
      '<label>From date<input type="date" data-adsf="from" value="' + esc(f.from || '') + '"></label><label>To date<input type="date" data-adsf="to" value="' + esc(f.to || '') + '"></label>' +
      sel('platform', 'Platform', [['', 'All platforms'], ['Instagram', 'Instagram'], ['Facebook', 'Facebook']], f.platform || '') +
      sel('loc', 'Location', [['', 'All locations']].concat(Object.keys(states).map(function (s) { return [s, s]; })), f.loc || '') +
      '</div></div>';
    if (!c) return '<div class="ads">' + CSS + filters + '<div class="card">No campaign in these dates.' + (extra.actions || '') + '</div></div>';
    var k = calc(c), v = convFor(c) || {}, conv = conversion(c, v), ch = checks(c);

    var h = '<div class="ads">' + CSS;
    h += '<div class="hd"><b>BMVS · Meta Ads Performance</b><h2>' + esc(c.name) + '</h2><div>' + day(c.start) + ' – ' + day(c.end) + ' · ' + esc(c.platform || '') + '</div><div>Objective: ' + esc(c.objective || '–') + ' · Status: ' + esc(c.status || '–') + (c.asOf ? ' · figures as of ' + day(c.asOf) : '') + '</div></div>';
    h += (extra.actions || '') + filters;

    /* 1 */
    var lv = c.tag && has(v.leadsTagged) ? v.leadsTagged : v.leads;
    var sum = [];
    if (has(c.spent)) sum.push(rs(c.spent, 2) + ' spent' + (k.used !== null ? ' (' + pct(k.used) + ' of the budget)' : '') + ' brought ' + fmt(c.clicks) + ' link clicks at ' + rs(k.cpc, 2) + ' each.');
    if (has(c.viewers)) sum.push(fmt(c.viewers) + ' unique viewers saw it ' + fmt(k.freq, 2) + ' times on average.');
    if (k.hook !== null) sum.push('The opening holds people (' + pct(k.hook) + ' hook), but ' + pct(k.hold) + ' of them stay to a ThruPlay.');
    sum.push(has(lv) ? 'Recorded leads in these dates' + (v.partial ? ' found so far' : '') + ': ' + fmt(lv) + '. Whether the ad is bringing members cannot be shown yet.' : 'Leads, sign-ups and revenue from this ad are not measured yet.');
    h += card('1. Executive Summary', '<ul>' + sum.map(function (s) { return '<li>' + s + '</li>'; }).join('') + '</ul><div class="kp">' +
      tile('Amount spent', rs(c.spent, 2), 'Meta') + tile('Unique viewers', fmt(c.viewers), 'Meta') + tile('Link clicks', fmt(c.clicks), 'Meta') + tile('Cost per link click', rs(k.cpc, 2), 'Calculated') + tile('Recorded leads', fmt(lv), 'BMVS') + tile('Revenue in these dates', rs(v.revenue), 'BMVS') + '</div>');

    /* 2 */
    h += card('2. Campaign Spending', '<div class="br"><div><span>Budget used</span><b>' + pct(k.used) + '</b></div><div class="tr"><i style="width:' + Math.min(100, k.used || 0) + '%"></i></div></div><div class="kp">' +
      tile('Total budget', rs(c.budget, 2), 'Meta') + tile('Spent', rs(c.spent, 2), 'Meta') + tile('Remaining', rs(has(c.remaining) ? c.remaining : k.remaining, 2), has(c.remaining) ? 'Meta' : 'Calculated') + tile('Spend per day (' + fmt(c.days) + ' days)', rs(k.perDay), 'Calculated') + tile('Days left at this rate', fmt(div(k.remaining, k.perDay), 1), 'Calculated') + '</div>');

    /* 3 */
    h += card('3. Reach and Traffic', '<div class="kp">' + tile('Total views', fmt(c.views), 'Meta') + tile('Unique viewers', fmt(c.viewers), 'Meta') + tile('Link clicks', fmt(c.clicks), 'Meta') + tile('CTR (reported)', pct(c.ctr), 'Meta') + tile('CTR (clicks ÷ views)', pct(k.ctr, 2), 'Calculated') + tile('Cost per 1,000 views', rs(k.cpm, 2), 'Calculated') + tile('Frequency (views ÷ viewers, proxy)', fmt(k.freq, 2), 'Calculated') + tile('Follows or likes', fmt(c.follows), 'Meta') + '</div>');

    /* 4 */
    var g = [['Men', c.men, 'var(--a1)'], ['Women', c.women, 'var(--a2)'], ['Non-binary', c.nb, 'var(--mut,#777)']].filter(function (x) { return has(x[1]); });
    h += card('4. Age and Gender ' + chip('Meta'), (g.length ? '<div class="sp">' + g.filter(function (x) { return +x[1] > 0; }).map(function (x) { return '<i style="width:' + +x[1] + '%;background:' + x[2] + '"></i>'; }).join('') + '</div><p style="margin:6px 0 10px">' + g.map(function (x) { return '<span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:' + x[2] + '"></span> ' + x[0] + ' <b>' + pct(x[1]) + '</b>'; }).join(' &nbsp; ') + '</p>' : '<p class="mut">Gender: Data Pending</p>') +
      bars(Object.keys(c.age || {}).map(function (a) { return [a, c.age[a]]; }), 0, '%') +
      (k.age2544 !== null ? '<p>Ages 25–44: <b>' + pct(k.age2544) + '</b> · Ages 25–54: <b>' + pct(k.age2554) + '</b> ' + chip('Calculated') + '</p>' : ''));

    /* 5 */
    var st = Object.keys(states).map(function (s) { return [s, states[s]]; }).sort(function (a, b) { return b[1] - a[1]; });
    var stt = sumMap(states);
    h += card('5. State-wise Audience ' + chip('Meta'), bars(f.loc ? st.filter(function (r) { return r[0] === f.loc; }) : st, stt) + '<p class="mut">Reported location figures; not a count of separate people. Percentages are of the listed states (' + fmt(stt) + ').</p>');

    /* 6 */
    var pl = Object.keys(places).map(function (p) { return [p, places[p]]; }).sort(function (a, b) { return b[1] - a[1]; });
    var plt = sumMap(places);
    var plat = ['Instagram', 'Facebook'].map(function (p) { return [p, pl.filter(function (r) { return r[0].indexOf(p) === 0; }).reduce(function (s, r) { return s + +r[1]; }, 0)]; });
    h += card('6. Platform and Placement ' + chip('Meta'), (f.platform ? '' : '<b>By platform</b>' + bars(plt ? plat : [], plt) + '<b>By placement</b>') + bars(f.platform ? pl.filter(function (r) { return r[0].indexOf(f.platform) === 0; }) : pl, plt) + (k.reels !== null ? '<p>Reels together: <b>' + pct(k.reels) + '</b> ' + chip('Calculated') + '</p>' : ''));
    if (f.platform || f.loc) h += '<p class="mut">Platform and location filters narrow sections 5 and 6 only. Meta’s totals are not split that way in the figures saved.</p>';

    /* 7 */
    h += card('7. Video Retention' + (has(c.vdur) ? ' (' + fmt(c.vdur) + '-second video)' : ''), bars([['Reel plays', c.plays], ['Watched 3 seconds', c.p3], ['ThruPlays', c.thru]].filter(function (r) { return has(r[1]); }), has(c.plays) ? +c.plays : 0) + '<div class="kp">' +
      tile('Hook rate (3s ÷ plays)', pct(k.hook), 'Calculated') + tile('Hold rate (ThruPlay ÷ 3s)', pct(k.hold), 'Calculated') + tile('ThruPlay ÷ all plays', pct(k.thruRate), 'Calculated') + tile('Average watch', has(c.avgw) ? fmt(c.avgw) + ' s' : 'Data Pending', 'Meta') + tile('Average share of video watched', pct(k.watched), 'Calculated') + tile('Cost per ThruPlay', rs(k.cpThru, 2), 'Calculated') + '</div><p class="mut">A full completion rate needs “100% video plays” from Meta, which is not in these figures.</p>');

    /* 8 */
    var parts = [['Video views (3s), inferred', has(c.eng) && k.actions !== null ? c.eng - k.actions : null], ['Link clicks', c.clicks], ['Reactions', c.reacts], ['Shares', c.shares], ['Saves', c.saves], ['Comments', c.comments]].filter(function (r) { return has(r[1]) && r[1] >= 0; });
    var inferred = has(c.eng) && k.actions !== null && has(c.p3) && +c.eng - k.actions === +c.p3;
    h += card('8. Engagement' + (has(c.eng) ? ' (' + fmt(c.eng) + ' post engagements)' : ''), bars(parts, has(c.eng) ? +c.eng : 0) + '<div class="kp">' + tile('Actions (clicks, reactions, comments, shares, saves)', fmt(k.actions), 'Calculated') + tile('Actions per 100 viewers', fmt(k.actionRate, 2), 'Calculated') + tile('Reactions, comments, shares, saves', fmt(k.social), 'Calculated') + '</div>' + (inferred ? '<p class="mut">The engagement total minus your listed actions equals the 3-second plays exactly, so most “engagements” are short video views.</p>' : ''));

    /* 9 */
    var eff = [['Cost per 1,000 views', rs(k.cpm, 2), 'Calculated'], ['Cost per 1,000 unique viewers', rs(k.cpmUnique, 2), 'Calculated'], ['Click-through rate', pct(k.ctr, 2), 'Calculated'], ['Cost per link click', rs(c.cplc, 2), 'Meta'], ['Average cost per result (result = link click)', rs(k.cpc, 2), 'Calculated'], ['Frequency (views ÷ viewers, proxy)', fmt(k.freq, 2), 'Calculated'], ['Cost per 3-second play', rs(k.cp3, 3), 'Calculated'], ['Cost per ThruPlay', rs(k.cpThru, 2), 'Calculated'], ['Budget utilization', pct(k.used), 'Calculated']];
    h += card('9. Campaign Efficiency', table(['Metric', 'Value', 'Source'], eff.map(function (r) { return '<tr><td>' + r[0] + '</td><td class="n">' + r[1] + '</td><td>' + chip(r[2]) + '</td></tr>'; })));

    /* 10 */
    var flow = [['Ad reach (unique viewers)', has(c.viewers) ? fmt(c.viewers) : null], ['Link clicks', has(c.clicks) ? fmt(c.clicks) : null], ['Website visitors', has(c.visitors) ? fmt(c.visitors) : null], ['Leads', has(lv) ? fmt(lv) : null], ['Registrations', has(v.regs) ? fmt(v.regs) : null], ['Paying members', has(v.paid) ? fmt(v.paid) : null], ['Revenue', has(v.revenue) ? rs(v.revenue) : null]];
    var cell = function (x) { return x === null ? '<span class="pend">Data Pending</span>' : x; };
    h += card('10. Business Conversion Tracking', '<p class="mut">Ad reach → website → leads → registrations → members → revenue</p>' + table(['Step', 'Now'], flow.map(function (r, i) { return '<tr><td>' + (i ? '↓ ' : '') + r[0] + '</td><td class="n">' + cell(r[1]) + '</td></tr>'; })) + '<div style="height:10px"></div>' + table(['Measure', 'Value'], conv.map(function (r) { return '<tr><td>' + r[0] + '<div class="mut">' + esc(r[2]) + '</div></td><td class="n">' + cell(r[1]) + '</td></tr>'; })) + (v.note ? '<p class="mut">' + esc(v.note) + '</p>' : ''));

    /* 11, 12 */
    var rec = recommend(c, v).concat((c.notes || []).map(function (n) { return ['Note', n]; }));
    h += card('11. Strategic Recommendations', '<ol>' + rec.map(function (r) { return '<li><b>' + esc(r[0]) + ':</b> ' + esc(r[1]) + '</li>'; }).join('') + '</ol>');
    h += card('12. Next Campaign Improvement Plan', table(['When', 'Do', 'Proposed target'], plan(c).map(function (r) { return '<tr><td><b>' + r[0] + '</b></td><td>' + esc(r[1]) + '</td><td>' + esc(r[2]) + '</td></tr>'; })) + '<p class="mut">Targets are proposals to test, not Meta benchmarks.</p>');

    if (ch.length) h += card('Figures that do not match', '<ul>' + ch.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul><p class="mut">All figures are shown as reported. Please confirm them in Ads Manager.</p>');
    var miss = [['Website visitors', 'Meta Pixel on the Join page, or type “Landing page views” from Ads Manager'], ['Which leads came from the ad', 'A ?ref= tag on the ad link'], ['WhatsApp enquiries', 'Type the count in; personal WhatsApp cannot be read'], ['Meta figures filled automatically', 'A Meta Ads connection; until then, import or type them'], ['Payments made outside the app', 'Verified in the app’s Payments tab, or a Razorpay link to the app']];
    h += card('Missing data and next integration steps', table(['Missing', 'How to get it'], miss.map(function (r) { return '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>'; })));
    h += card('Campaign history', table(['Campaign', 'Spent', 'Clicks', 'Per click'], shown.map(function (x) { var y = calc(x); return '<tr><td>' + esc(x.name) + '<div class="mut">' + day(x.start) + ' – ' + day(x.end) + '</div></td><td class="n">' + rs(x.spent) + '</td><td class="n">' + fmt(x.clicks) + '</td><td class="n">' + rs(y.cpc, 2) + '</td></tr>'; })));
    h += '<p class="mut" style="text-align:center">EDUCATE. EVALUATE. ELEVATE. · BMVS Vision 2050 · Founder &amp; Mentor: Pavan Chary</p></div>';
    return h;
  }

  /* ---------- import ---------- */
  var NUMS = ['budget', 'spent', 'remaining', 'days', 'cplc', 'views', 'viewers', 'clicks', 'ctr', 'follows', 'men', 'women', 'nb', 'vdur', 'plays', 'p3', 'thru', 'avgw', 'hook', 'hold', 'eng', 'reacts', 'comments', 'shares', 'saves', 'visitors', 'wa'];
  var TEXTS = ['id', 'name', 'start', 'end', 'platform', 'objective', 'status', 'tag', 'asOf'];
  var MAPS = ['age', 'states', 'places'];
  var cleanNum = function (v) { if (v === null || v === undefined) return null; var s = String(v).replace(/[₹,%\s]/g, ''); return s === '' || isNaN(+s) ? null : +s; };
  var slug = function (s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60); };
  function clean(o) {
    var c = {};
    TEXTS.forEach(function (k) { if (o[k] !== undefined && o[k] !== '') c[k] = String(o[k]).slice(0, 120); });
    NUMS.forEach(function (k) { var n = cleanNum(o[k]); if (n !== null) c[k] = n; });
    MAPS.forEach(function (k) { if (o[k] && typeof o[k] === 'object') { var m = {}; Object.keys(o[k]).slice(0, 40).forEach(function (x) { var n = cleanNum(o[k][x]); if (n !== null) m[String(x).slice(0, 40)] = n; }); if (Object.keys(m).length) c[k] = m; } });
    if (Array.isArray(o.notes)) c.notes = o.notes.slice(0, 12).map(function (n) { return String(n).slice(0, 400); });
    if (!c.id && c.name) c.id = slug(c.name + '-' + (c.start || ''));
    return c;
  }
  function merge(list, incoming) {
    var out = list.slice();
    incoming.forEach(function (n) {
      var i = -1;
      out.forEach(function (x, j) { if (x.id === n.id || (x.name === n.name && (!n.start || x.start === n.start))) i = j; });
      if (i < 0) out.push(n); else { var m = Object.assign({}, out[i], n); m.id = out[i].id; MAPS.forEach(function (k) { if (out[i][k] && n[k]) m[k] = Object.assign({}, out[i][k], n[k]); }); out[i] = m; }
    });
    return out;
  }
  function csvRows(text) {
    var rows = [], row = [], cur = '', q = false;
    text = String(text).replace(/^\ufeff/, '');
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) { if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === ',') { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some(function (x) { return x !== ''; })) rows.push(row); row = []; }
      else cur += ch;
    }
    row.push(cur); if (row.some(function (x) { return x !== ''; })) rows.push(row);
    return rows;
  }
  /* Meta Ads Manager export headers */
  var CSVMAP = { 'campaign name': 'name', 'reporting starts': 'start', 'reporting ends': 'end', 'amount spent (inr)': 'spent', 'impressions': 'views', 'views': 'views', 'reach': 'viewers', 'link clicks': 'clicks', 'ctr (link click-through rate)': 'ctr', 'cpc (cost per link click) (inr)': 'cplc', 'follows or likes': 'follows', 'video plays': 'plays', '3-second video plays': 'p3', 'thruplays': 'thru', 'video average play time': 'avgw', 'post engagements': 'eng', 'post reactions': 'reacts', 'post comments': 'comments', 'post shares': 'shares', 'post saves': 'saves', 'landing page views': 'visitors' };
  function parseImport(text) {
    text = String(text || '').trim();
    if (!text) return [];
    if (text[0] === '{' || text[0] === '[') { var j = JSON.parse(text); return (Array.isArray(j) ? j : j.items || [j]).map(clean).filter(function (c) { return c.name; }); }
    var rows = csvRows(text), head = (rows.shift() || []).map(function (h) { return h.trim().toLowerCase(); });
    var at = function (r, h) { var i = head.indexOf(h); return i < 0 ? '' : r[i]; };
    var cut = head.indexOf('region') >= 0 ? ['region', 'states'] : head.indexOf('age') >= 0 ? ['age', 'age'] : head.indexOf('placement') >= 0 ? ['placement', 'places'] : null;
    var by = {};
    rows.forEach(function (r) {
      var name = at(r, 'campaign name'); if (!name) return;
      var o = by[name] || (by[name] = { name: name });
      head.forEach(function (h, i) { var key = CSVMAP[h]; if (!key) return; if (key === 'name' || key === 'start' || key === 'end') o[key] = r[i]; else if (!cut) o[key] = r[i]; });
      if (cut) {
        var label = cut[0] === 'placement' && at(r, 'platform') ? at(r, 'platform').replace(/^./, function (x) { return x.toUpperCase(); }) + ' ' + at(r, 'placement') : at(r, cut[0]);
        var val = cleanNum(at(r, 'impressions') || at(r, 'views') || at(r, 'reach')); if (!label || val === null) return;
        o[cut[1]] = o[cut[1]] || {}; o[cut[1]][label] = (o[cut[1]][label] || 0) + val;
      }
    });
    return Object.keys(by).map(function (n) {
      var o = by[n];
      if (o.age) { var t = sumMap(o.age); if (t) Object.keys(o.age).forEach(function (a) { o.age[a] = Math.round(o.age[a] / t * 1000) / 10; }); }
      return clean(o);
    });
  }

  /* ---------- app screen (Founder only) ---------- */
  var S = { items: null, err: '', f: { id: '', from: '', to: '', platform: '', loc: '' }, leads: {}, ctx: null };
  var draw = function () { if (S.ctx) S.ctx.render(); };
  var span = function (c) { return [Date.parse(c.start + 'T00:00:00+05:30'), Date.parse((c.end || c.start) + 'T23:59:59+05:30')]; };
  function load() {
    if (S.items !== null || !S.ctx || !S.ctx.db || !S.ctx.owner) return;
    S.items = 'loading';
    S.ctx.db.doc('recm/ads').get().then(function (s) { S.items = s.exists && Array.isArray(s.data().items) ? s.data().items : []; draw(); }).catch(function () { S.items = null; S.err = 'Could not load the saved campaigns. Check the internet and reopen this screen.'; });
  }
  function save(items) {
    return S.ctx.db.doc('recm/ads').set({ items: items, at: Date.now() }).then(function () { S.items = items; draw(); return true; }).catch(function () { window.alert('Not saved. Check the internet and try again.'); return false; });
  }
  function leadsFor(c) {
    var key = c.id + '|' + c.start + '|' + c.end + '|' + (c.tag || ''), L = S.leads[key];
    if (L) return L;
    L = S.leads[key] = { leads: null, leadsTagged: null };
    var r = span(c);
    if (isNaN(r[0]) || !window.firebase) return L;
    window.firebase.firestore().collection('leads').where('at', '>=', r[0]).where('at', '<=', r[1]).orderBy('at').limit(2000).get().then(function (sn) {
      var all = sn.docs.map(function (d) { return d.data() || {}; }).filter(function (x) { return !/^test\b/i.test(x.name || ''); });
      var people = function (a) { var s = {}; a.forEach(function (x) { s[String(x.phone || '').replace(/\D/g, '').slice(-10)] = 1; }); return Object.keys(s).length; };
      L.leads = people(all);
      L.leadsTagged = c.tag ? people(all.filter(function (x) { return x.ref === c.tag; })) : null;
      L.note = sn.docs.length >= 2000 ? 'Only the first 2,000 leads in these dates are counted.' : '';
      draw();
    }).catch(function () { L.note = 'Join leads did not load.'; draw(); });
    return L;
  }
  function convApp(c) {
    var x = S.ctx, L = leadsFor(c), r = span(c), v = { leads: L.leads, leadsTagged: L.leadsTagged, note: L.note || '' };
    var pays = x.payments ? x.payments().filter(function (p) { return +p.at >= r[0] && +p.at <= r[1]; }) : null;
    var paid = {};
    if (pays) { pays.forEach(function (p) { paid[p.uid] = 1; }); v.paid = Object.keys(paid).length; v.revenue = pays.reduce(function (a, p) { return a + (+p.a || 0); }, 0); }
    var joined = x.joined ? x.joined() : null;
    if (joined && Object.keys(joined).length) {
      var fresh = Object.keys(joined).filter(function (u) { return joined[u] >= c.start && joined[u] <= (c.end || c.start); });
      v.regs = fresh.length;
      if (pays) v.free = fresh.filter(function (u) { return !paid[u]; }).length;
    }
    return v;
  }
  function view(ctx) {
    S.ctx = ctx;
    if (!ctx.owner) return '<div class="card mut">Founder only.</div>';
    load();
    if (S.err) { var e = S.err; S.err = ''; return '<div class="card mut">' + esc(e) + '</div>'; }
    if (S.items === null || S.items === 'loading') return '<div class="card mut">Loading campaigns…</div>';
    var btns = '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px"><button class="btn" data-ads="imp">⬆ Import figures</button><button class="btn g" data-ads="new">＋ Type a campaign</button>' + (S.items.length ? '<button class="btn g" data-ads="edit">✎ Edit this one</button><button class="btn g" data-ads="del">Remove this one</button><button class="btn g" data-ads="exp">⬇ Backup</button>' : '') + '</div>';
    if (!S.items.length) return '<div class="card"><h2 class="m" style="margin:0 0 6px;font-size:20px">📣 Ads Performance</h2><p class="mut">No campaign saved yet. Import a file from Meta Ads Manager (CSV), or type the figures in.</p>' + btns + '</div>';
    return report(S.items, S.f, convApp, { actions: btns });
  }
  function current() {
    var shown = (S.items || []).slice().sort(function (a, b) { return String(b.start).localeCompare(String(a.start)); }).filter(function (c) { return (!S.f.from || String(c.end || c.start) >= S.f.from) && (!S.f.to || String(c.start) <= S.f.to); });
    return shown.filter(function (x) { return x.id === S.f.id; })[0] || shown[0];
  }

  var LABEL = { name: 'Campaign name', start: 'Start date', end: 'End date', platform: 'Platform', objective: 'Objective', status: 'Status', tag: 'Ad link tag (?ref=)', asOf: 'Figures as of', budget: 'Total budget ₹', spent: 'Amount spent ₹', remaining: 'Remaining ₹', days: 'Days of spending', cplc: 'Cost per link click ₹', views: 'Total views', viewers: 'Unique viewers', clicks: 'Link clicks', ctr: 'CTR %', follows: 'Follows or likes', men: 'Men %', women: 'Women %', nb: 'Non-binary %', vdur: 'Video length (seconds)', plays: 'Reel plays', p3: '3-second plays', thru: 'ThruPlays', avgw: 'Average watch (seconds)', hook: 'Hook rate %', hold: 'Hold rate %', eng: 'Post engagements', reacts: 'Reactions', comments: 'Comments', shares: 'Shares', saves: 'Saves', visitors: 'Website visitors', wa: 'WhatsApp enquiries', age: 'Age shares (one per line, like 25-34: 28.6)', states: 'States (one per line, like Telangana: 19800)', places: 'Placements (one per line, like Instagram Reels: 18800)' };
  function sheet(html) {
    var z = document.createElement('div');
    z.setAttribute('role', 'dialog'); z.setAttribute('aria-modal', 'true');
    z.style.cssText = 'position:fixed;inset:0;z-index:80;background:rgba(0,0,0,.55);overflow:auto;padding:12px';
    z.innerHTML = '<div style="background:var(--card,#fff);color:var(--ink,#121a2b);border:2px solid #D4AF37;border-radius:14px;padding:14px;max-width:560px;margin:auto">' + html + '</div>';
    document.body.appendChild(z);
    z.addEventListener('click', function (e) { if (e.target.dataset.adsx !== undefined) z.remove(); });
    return z;
  }
  var INP = 'style="width:100%;min-height:40px;border-radius:8px;border:1px solid var(--line,#ccd);background:var(--card,#fff);color:var(--ink,#121a2b);padding:6px 8px;font:inherit;margin-bottom:8px"';
  function form(c) {
    c = c || {};
    var h = '<h3 class="m" style="margin:0 0 8px">' + (c.id ? 'Edit campaign' : 'New campaign') + '</h3><p class="mut" style="font-size:12.5px">Leave a box empty if you do not have the figure.</p>';
    TEXTS.concat(NUMS).forEach(function (k) { if (k === 'id') return; var date = k === 'start' || k === 'end' || k === 'asOf'; h += '<label style="font-size:13px">' + LABEL[k] + '<input data-k="' + k + '" ' + INP + (date ? ' type="date"' : NUMS.indexOf(k) >= 0 ? ' inputmode="decimal"' : '') + ' value="' + esc(c[k] === undefined ? '' : c[k]) + '"></label>'; });
    MAPS.forEach(function (k) { h += '<label style="font-size:13px">' + LABEL[k] + '<textarea data-k="' + k + '" rows="4" ' + INP + '>' + esc(Object.keys(c[k] || {}).map(function (x) { return x + ': ' + c[k][x]; }).join('\n')) + '</textarea></label>'; });
    var z = sheet(h + '<div style="display:flex;gap:8px"><button class="btn" data-ads="ok">Save</button><button class="btn g" data-adsx>Cancel</button></div>');
    z.querySelector('[data-ads="ok"]').addEventListener('click', function () {
      var o = { id: c.id, notes: c.notes };
      z.querySelectorAll('[data-k]').forEach(function (el) {
        var k = el.dataset.k, v = el.value.trim();
        if (MAPS.indexOf(k) >= 0) { var m = {}; v.split('\n').forEach(function (line) { var i = line.lastIndexOf(':'); if (i > 0) m[line.slice(0, i).trim()] = line.slice(i + 1); }); o[k] = m; }
        else o[k] = v;
      });
      var n = clean(o);
      if (!n.name || !n.start) { window.alert('Enter the campaign name and start date.'); return; }
      var list = S.items.filter(function (x) { return x.id !== c.id; }).concat([n]);
      S.f.id = n.id; S.leads = {};
      save(list).then(function (ok) { if (ok) z.remove(); });
    });
  }
  function importSheet() {
    var z = sheet('<h3 class="m" style="margin:0 0 8px">Import figures</h3><p class="mut" style="font-size:13px">Pick a CSV exported from Meta Ads Manager, or the campaign file you were given. A CSV broken down by Age, Region or Placement fills that section. The same campaign name is updated, older campaigns stay.</p><input type="file" accept=".csv,.json,text/csv,application/json" ' + INP + '><textarea rows="5" placeholder="…or paste here" ' + INP + '></textarea><div style="display:flex;gap:8px"><button class="btn" data-ads="ok">Import</button><button class="btn g" data-adsx>Cancel</button></div>');
    var file = z.querySelector('input'), box = z.querySelector('textarea');
    file.addEventListener('change', function () { var f = file.files && file.files[0]; if (!f || f.size > 1000000) return; f.text().then(function (t) { box.value = t; }); });
    z.querySelector('[data-ads="ok"]').addEventListener('click', function () {
      var n; try { n = parseImport(box.value); } catch (_) { n = []; }
      if (!n.length) { window.alert('No campaign found in this file. It needs a campaign name.'); return; }
      var list = merge(S.items, n);
      var last = n[n.length - 1];
      S.f.id = (list.filter(function (x) { return x.name === last.name; })[0] || last).id; S.leads = {};
      save(list).then(function (ok) { if (ok) z.remove(); });
    });
  }
  function onFilter(el) { S.f[el.dataset.adsf] = el.value; }
  if (typeof document !== 'undefined') {
    document.addEventListener('change', function (e) { var el = e.target; if (!el || !el.dataset || !el.dataset.adsf) return; onFilter(el); if (el.blur) el.blur(); if (S.ctx) draw(); else if (window.bmvsAds.redraw) window.bmvsAds.redraw(); });
    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest && e.target.closest('[data-ads]'); if (!b || !S.ctx || !S.ctx.owner || !Array.isArray(S.items)) return;
      var a = b.dataset.ads, c = current();
      if (a === 'imp') importSheet();
      else if (a === 'new') form(null);
      else if (a === 'edit' && c) form(c);
      else if (a === 'del' && c) { if (window.confirm('Remove "' + c.name + '" from the saved campaigns?')) save(S.items.filter(function (x) { return x.id !== c.id; })); }
      else if (a === 'exp') { var url = URL.createObjectURL(new Blob([JSON.stringify(S.items, null, 1)], { type: 'application/json' })); var l = document.createElement('a'); l.href = url; l.download = 'bmvs-ad-campaigns.json'; l.click(); setTimeout(function () { URL.revokeObjectURL(url); }, 5000); }
    });
  }

  var api = { view: view, report: report, filters: S.f, calc: calc, checks: checks, conversion: conversion, recommend: recommend, parseImport: parseImport, merge: merge };
  if (typeof window !== 'undefined') window.bmvsAds = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
