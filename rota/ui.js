/* Cover Desk: the screen. The original Cover Desk look (faces, yellow group bands,
   the offer phone) laid over the slot-and-booking structure. */
(function (G) {
  "use strict";
  const D = G.DATA, M = G.MODEL, S = M.state;
  const $ = function (id) { return document.getElementById(id); };
  const esc = function (s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"); };

  /* ---- people ----------------------------------------------------------- */
  const P = function (id) { return D.BY_ID[id]; };
  const nameOf = function (id) { return id && P(id) ? P(id).name : ""; };
  const firstOf = function (id) { return nameOf(id).split(" ")[0]; };
  const shortOf = function (id) {
    if (!id || !P(id)) return "";
    const p = P(id).name.split(" ");
    return p[0] + " " + p[1][0] + ".";
  };
  // faces.jpg is a 10-wide sprite; a person's face sits at their staff number.
  function av(id, size, cls) {
    if (!id || !P(id)) return '<span class="av blank" style="--s:' + size + 'px"></span>';
    const n = +id.slice(1);
    return '<span class="av' + (cls ? " " + cls : "") + '" role="img" aria-label="' + esc(nameOf(id)) +
      '" style="--s:' + size + 'px;--c:' + (n % 10) + ';--r:' + Math.floor(n / 10) + '"></span>';
  }
  const REASON = { "A/L": "on annual leave", "Sick": "off sick", "LTS": "on long-term sick", "VACANT": "vacant" };
  const reasonText = function (r) { return REASON[r] || String(r || "off").toLowerCase(); };

  function slotByKey(key) {
    return M.slotsFor(S.weekIndex).filter(function (s) { return s.key === key; })[0];
  }
  function dayDate(day) { const d = M.dateOf(S.weekIndex, day); return D.DAYS[day] + " " + M.fmt(d); }

  /* ---- header ----------------------------------------------------------- */
  function renderTop() {
    const pend = M.pendingRequests().length;
    $("top").innerHTML =
      '<div><h1>Cover Desk</h1>' +
      '<p class="sub">Every slot is booked or open. Mark someone off and see who can cover it, ranked in the agreed order. ' +
      'Demo data: every name and face here is made up.</p></div>' +
      '<div class="topright">' +
      '<nav class="seg" aria-label="View">' +
      [["week", "Week"], ["month", "Month"], ["year", "Year"], ["staff", "Me"]].map(function (v) {
        const badge = v[0] === "year" && S.role === "manager" && pend ? ' <span class="badge">' + pend + '</span>' : '';
        return '<button data-view="' + v[0] + '"' + (S.view === v[0] ? ' class="on" aria-current="page"' : '') + '>' + v[1] + badge + '</button>';
      }).join("") + '</nav>' +
      '<div class="seg role" aria-label="Who is using it">' +
      '<button data-role="manager"' + (S.role === "manager" ? ' class="on"' : '') + '>Manager</button>' +
      '<button data-role="staff"' + (S.role === "staff" ? ' class="on"' : '') + '>Staff</button>' +
      '</div></div>';
  }

  function weekNav(extra) {
    const info = M.weekInfo(S.weekIndex);
    return '<div class="weeknav">' +
      '<button class="btn" data-week="-1" aria-label="Previous week">&larr;</button>' +
      '<span class="label">Week ' + info.label + ' &middot; w/c ' + M.fmt(info.monday) + '</span>' +
      '<button class="btn" data-week="1" aria-label="Next week">&rarr;</button>' +
      '<span class="tag plain">RW ' + info.rw + '</span>' +
      (extra || '') +
      '<button class="btn" data-act="reset">Reset demo</button></div>';
  }

  /* ---- week: stats ------------------------------------------------------ */
  function statsRow() {
    const st = M.weekStats(S.weekIndex);
    const chips = st.gaps.slice(0, 7).map(function (g) {
      return '<button class="chip' + (g.offered ? ' offer' : '') + '" data-slot="' + g.slot.key + '">' +
        esc(g.slot.duty) + ' ' + D.DAYS[g.slot.day] + '</button>';
    }).join("") + (st.gaps.length > 7 ? '<span class="muted">+' + (st.gaps.length - 7) + ' more</span>' : '');
    const stat = function (n, label, alert) {
      return '<div class="stat' + (alert && n ? ' alert' : '') + '"><b>' + n + '</b><span>' + label + '</span></div>';
    };
    return '<section class="stats" aria-live="polite">' +
      stat(st.open, "need cover", true) + stat(st.covered, "covered") + stat(st.offered, "offers out") +
      stat(st.overtime, "overtime hours") + stat(st.agency, "agency shifts") +
      '<div class="gaplist">' + chips + '</div></section>';
  }

  /* ---- week: board ------------------------------------------------------ */
  function cellHtml(slot) {
    const st = M.slotState(slot);
    const sel = S.selected === slot.key ? " sel" : "";
    let cls, body;
    if (st.type === "booked") {
      cls = st.rdc ? "rd" : "normal";
      body = '<span class="nm">' + av(st.staffId, 22) + esc(shortOf(st.staffId)) + '</span>' +
        (st.rdc ? '<span class="tag rd">Rest day cover</span>' : '');
    } else if (st.type === "covered") {
      cls = "covered";
      body = '<span class="nm">' + av(st.staffId, 22) + esc(shortOf(st.staffId)) + '</span>' +
        '<small>' + (st.off ? 'for ' + esc(shortOf(st.off)) + ' &middot; ' + esc(M.absence(st.off, slot.weekIndex, slot.day) || "off") : 'vacant duty') + '</small>';
    } else if (st.type === "offered") {
      cls = "gap offer";
      body = '<span>Offer out</span><small class="withav">' + av(st.asked, 16) + 'Asked ' + esc(shortOf(st.asked)) + '</small>';
    } else if (st.type === "open") {
      cls = "gap";
      body = '<span>Needs cover</span>' + (st.off
        ? '<small class="withav">' + av(st.off, 16, "off") + esc(shortOf(st.off)) + ' &middot; ' + esc(st.reason) + '</small>'
        : '<small>Vacant duty</small>');
    } else {
      cls = "rest";
      body = '<small>Rest day</small>';
    }
    return '<td><button class="cell ' + cls + sel + '" data-slot="' + slot.key + '">' + body + '</button></td>';
  }

  function board() {
    const slots = M.slotsFor(S.weekIndex);
    let h = '<thead><tr><th scope="col">Duty</th>' + D.DAYS.map(function (d, i) {
      return '<th scope="col">' + d + ' <span class="dt">' + M.fmt(M.dateOf(S.weekIndex, i)) + '</span></th>';
    }).join("") + '</tr></thead><tbody>';

    D.GROUPS.forEach(function (g, gi) {
      const driving = g.duties[0][0] === "R";
      h += '<tr class="grp"><th colspan="7">Group ' + g.n + ' <span>&middot; rest day cover: ' + esc(nameOf(g.rdc)) +
        (driving ? ' &middot; driving duties' : '') + '</span></th></tr>';
      g.duties.forEach(function (duty, i) {
        const holder = g.holders[i];
        h += '<tr><th scope="row" class="duty"><span class="withav">' +
          (holder ? av(holder, 34) : '<span class="av blank" style="--s:34px"></span>') +
          '<span><span class="code">' + esc(duty) + '</span><small>' + (holder ? esc(nameOf(holder)) : 'Vacant') + '</small></span></span></th>';
        for (let day = 0; day < 6; day++) {
          if (day === 5) {
            if (i % 2 === 1) { h += '<td><div class="cell paired"><small>Paired with ' + esc(g.duties[i - 1]) + '</small></div></td>'; continue; }
            const pair = slots.filter(function (s) { return s.group === gi && s.day === 5 && s.paired && s.duty.indexOf(duty) === 0; })[0];
            h += pair ? cellHtml(pair) : '<td></td>';
            continue;
          }
          const cell = slots.filter(function (s) { return s.group === gi && s.day === day && s.duty === duty; })[0];
          h += cell ? cellHtml(cell) : '<td></td>';
        }
        h += '</tr>';
      });
      const d2d = slots.filter(function (s) { return s.group === gi && s.kind === "d2d"; })[0];
      if (d2d) {
        h += '<tr class="d2d"><th scope="row" class="duty"><span class="code">D2D</span><small>Saturday door to door</small></th>' +
          '<td colspan="5" class="none"></td>' + cellHtml(d2d) + '</tr>';
      }
    });

    const fixed = [];
    slots.forEach(function (s) { if (s.kind === "fixed" && fixed.indexOf(s.duty) < 0) fixed.push(s.duty); });
    h += '<tr class="grp plain"><th colspan="7">Fixed duties <span>&middot; same person every day</span></th></tr>';
    fixed.forEach(function (duty) {
      const owner = D.STAFF.filter(function (s) { return s.type === "fixed" && s.duty === duty; })[0];
      h += '<tr><th scope="row" class="duty"><span class="withav">' + av(owner && owner.id, 34) +
        '<span><span class="code">' + esc(duty) + '</span><small>' + esc(owner ? owner.name : "") + '</small></span></span></th>';
      for (let day = 0; day < 6; day++) {
        const cell = slots.filter(function (s) { return s.kind === "fixed" && s.duty === duty && s.day === day; })[0];
        h += cell ? cellHtml(cell) : '<td class="none"></td>';
      }
      h += '</tr>';
    });
    return '<div class="scroll"><table class="board">' + h + '</tbody></table></div>' +
      '<div class="legend">' +
      '<span><i style="background:var(--gap-bg);border-color:var(--gap)"></i>Needs cover</span>' +
      '<span><i style="background:var(--ok-bg)"></i>Covered</span>' +
      '<span><i style="background:var(--hi)"></i>Rest day cover (built into the rota)</span>' +
      '<span><i style="background:var(--warn-bg);border-color:var(--warn)"></i>Offer out, awaiting reply</span>' +
      '<span>Click any cell to mark someone off or arrange cover.</span></div>';
  }

  /* ---- week: the working panel ----------------------------------------- */
  function tierTag(c) {
    if (c.tier === 1) return '<span class="tag ok">' + esc(c.reason) + '</span>';
    if (c.tier === 2) return '<span class="tag warn">Part overtime +' + M.round(c.extra) + 'h</span>';
    if (c.tier === 3) return '<span class="tag warn">Overtime +' + M.round(c.extra) + 'h</span>';
    return '<span class="tag bad">' + esc(c.reason) + '</span>';
  }

  function candList(slot, ranked) {
    if (!ranked.list.length) return '<p class="muted">Nobody available. Every name on the books has been checked.</p>';
    const items = ranked.list.slice(0, 8).map(function (c, i) {
      const s = P(c.staffId);
      return '<li' + (i === 0 ? ' class="best"' : '') + '>' +
        '<div class="who">' + av(c.staffId, 28) + '<span>' + esc(s.name) + ' <small>' + esc(D.TYPE_LABEL[s.type]) + '</small></span></div>' +
        '<button class="btn small" data-book="' + c.staffId + '">Book</button>' +
        '<div class="why">' + tierTag(c) +
        (c.knows ? '<span class="tag plain">Knows ' + esc(slot.duty.split("/")[0]) + '</span>' : '') +
        (s.driver ? '<span class="tag plain">Driver</span>' : '') +
        (s.flag ? '<span class="tag warn">' + esc(s.flag) + '</span>' : '') + '</div>' +
        '<div class="note">' + esc(c.note) + '</div></li>';
    }).join("");
    const more = ranked.list.length > 8 ? '<p class="muted">' + (ranked.list.length - 8) + ' more further down the order.</p>' : '';
    const exc = ranked.excluded.length
      ? '<details><summary>' + ranked.excluded.length + ' ruled out</summary><ol>' +
        ranked.excluded.slice(0, 12).map(function (c) { return '<li>' + esc(nameOf(c.staffId)) + ': ' + esc(c.excluded.toLowerCase()) + '</li>'; }).join("") +
        '</ol></details>' : '';
    return '<ul class="cands">' + items + '</ul>' + more + exc;
  }

  function phone(slot, offer) {
    const cur = offer.queue[offer.ix];
    const date = D.DAYS[slot.day] + " " + M.fmt(M.dateOf(slot.weekIndex, slot.day));
    const basis = cur.extra > 0.05
      ? 'It would be overtime, ' + M.round(cur.extra) + ' hours.'
      : 'It is within your contracted hours.';
    return '<div class="phone"><header>' + av(cur.staffId, 32) +
      '<div>' + esc(nameOf(cur.staffId)) + '&rsquo;s phone<small>Simulated message. Nothing is sent.</small></div></header>' +
      '<div class="thread"><div class="bub">Hi ' + esc(firstOf(cur.staffId)) + ', can you cover duty <b>' + esc(slot.duty) +
      '</b> on <b>' + esc(date) + '</b>? ' + basis + ' Reply YES or NO by ' + M.clockText(offer.askedAt + 15) + '.' +
      '<time>' + M.clockText(offer.askedAt) + '</time></div></div></div>';
  }

  function trail(offer) {
    if (!offer.log.length && offer.status !== "waiting") return "";
    const rows = offer.log.map(function (l) {
      const t = l.answer === "yes" ? '<span class="tag ok">Said yes</span>' : l.answer === "no" ? '<span class="tag bad">Said no</span>' : '<span class="tag plain">No reply</span>';
      return '<li>' + av(l.staffId, 22) + esc(nameOf(l.staffId)) + ' ' + t + ' <span class="muted">asked ' + M.clockText(l.at) + '</span></li>';
    }).join("");
    return '<h3>Offer out</h3><ul class="trail">' + rows + '</ul>';
  }

  function panelHtml() {
    if (!S.selected) return toCoverPanel();
    const slot = slotByKey(S.selected);
    if (!slot) { S.selected = null; return toCoverPanel(); }
    const st = M.slotState(slot);
    const head = '<div class="where"><span class="code">' + esc(slot.duty) + '</span><h2>' + D.DAYS_LONG[slot.day] + '</h2>' +
      '<span class="muted">' + M.fmt(M.dateOf(slot.weekIndex, slot.day)) + '</span>' +
      '<button class="btn link close" data-act="deselect" aria-label="Back to the list">Close</button></div>';

    if (st.type === "rest") return head + '<p class="muted">Nobody is rostered on this slot today.</p>';

    if (st.type === "booked") {
      return head + '<p class="lead">' + av(st.staffId, 40) + '<span><b>' + esc(nameOf(st.staffId)) + '</b> is on this duty' +
        (st.rdc ? ', as rest day cover.' : '.') + '</span></p>' +
        '<p class="muted">Mark them off and the slot drops onto the cover list.</p>' +
        '<div class="actions"><button class="btn" data-act="off-al">Annual leave</button>' +
        '<button class="btn" data-act="off-sick">Sick</button></div>';
    }

    if (st.type === "covered") {
      return head + '<p class="lead">' + av(st.staffId, 40) + '<span><b>' + esc(nameOf(st.staffId)) + '</b> is covering, booked as ' +
        esc(String(st.reason).toLowerCase()) + '.</span></p>' +
        (st.off ? '<p class="muted withav">' + av(st.off, 20, "off") + esc(nameOf(st.off)) + ' is ' + esc(reasonText(M.absence(st.off, slot.weekIndex, slot.day))) + '.</p>' : '') +
        '<div class="actions"><button class="btn" data-act="unbook">Take them off</button></div>';
    }

    // open or offered
    const offer = S.offers[slot.key];
    let h = head;
    if (slot.vacant) {
      h += '<p class="lead"><span class="av blank" style="--s:40px"></span><span>This duty has <b>no holder</b>, so the slot is open every week until it is filled.</span></p>';
    } else if (st.off) {
      const why = M.absence(st.off, slot.weekIndex, slot.day);
      h += '<p class="lead">' + av(st.off, 40, "off") + '<span><b>' + esc(nameOf(st.off)) + '</b> is ' + esc(reasonText(why)) + '.</span></p>' +
        (why === "LTS" ? '' : '<p><button class="btn link" data-act="back-day">Back at work this day</button> &middot; ' +
        '<button class="btn link" data-act="back-week">back all week</button></p>');
    }

    if (offer && offer.status === "waiting") {
      const cur = offer.queue[offer.ix];
      h += trail(offer) + phone(slot, offer) +
        '<p class="muted">Waiting for ' + esc(firstOf(cur.staffId)) + '. Play their part:</p>' +
        '<div class="actions"><button class="btn primary" data-act="yes">Replies YES</button>' +
        '<button class="btn" data-act="no">Replies NO</button>' +
        '<button class="btn" data-act="noreply">No reply in 15 min</button></div>' +
        '<p><button class="btn link" data-act="cancel-offer">Cancel offers and choose myself</button></p>';
      return h;
    }
    if (offer && offer.status === "exhausted") {
      h += trail(offer) + '<p class="notice warn">Everyone on our own books has been asked. Casual or agency is next, and the record shows the order was followed.</p>';
    }
    const ranked = M.rankCandidates(slot);
    h += '<div class="actions"><button class="btn primary" data-act="offer">Offer down the order</button></div>' +
      '<details class="how"><summary>How the order works</summary><ol>' +
      '<li>Already in and paid: rest day cover, scheduled attendance, a reserve inside their hours.</li>' +
      '<li>Part overtime, then full overtime for our own staff.</li>' +
      '<li>Casual and agency last, as agreed.</li>' +
      '<li>Inside each step, whoever knows the duty, then whoever has had least overtime.</li></ol></details>' +
      candList(slot, ranked);
    return h;
  }

  function toCoverPanel() {
    const st = M.weekStats(S.weekIndex);
    if (!st.gaps.length) return '<h2>To cover</h2><p class="muted">Nothing open this week. Every slot is booked.</p>';
    const rows = st.gaps.map(function (g) {
      const s = g.slot, x = M.slotState(s);
      const who = x.type === "offered" ? x.off : x.off;
      return '<li><button class="gaprow" data-slot="' + s.key + '">' +
        (who ? av(who, 26, "off") : '<span class="av blank" style="--s:26px"></span>') +
        '<span class="code">' + esc(s.duty) + '</span>' +
        '<span>' + dayDate(s.day) + '</span>' +
        (g.offered ? '<span class="tag warn">Offer out</span>' : '<span class="tag bad">' + esc(x.reason === "VACANT" ? "Vacant" : x.reason) + '</span>') +
        '</button></li>';
    }).join("");
    return '<h2>To cover <span class="count">' + st.gaps.length + '</span></h2>' +
      '<p class="muted">The office&rsquo;s hand-written list, kept for you. Pick one to fill it.</p>' +
      '<ul class="gaps">' + rows + '</ul>';
  }

  /* ---- week: cover pool ------------------------------------------------- */
  function poolTable() {
    const info = M.weekInfo(S.weekIndex);
    const people = D.STAFF.filter(function (s) {
      return s.type === "rdc" || s.type === "reserve" || s.type === "parttime" || s.type === "casual" || s.type === "agency";
    });
    const slots = M.slotsFor(S.weekIndex);
    const rows = people.map(function (s) {
      const days = D.DAYS.map(function (d, day) {
        const ab = M.absence(s.id, S.weekIndex, day);
        if (ab) return '<td class="d off">' + esc(ab) + '</td>';
        const cov = slots.filter(function (sl) { return S.cover[sl.key] && S.cover[sl.key].staffId === s.id && sl.day === day; })[0];
        if (cov) return '<td class="d cov">' + esc(cov.duty) + '</td>';
        if (s.type === "rdc") {
          const on = slots.filter(function (sl) { return sl.scheduled === s.id && sl.day === day; })[0];
          if (on) return '<td class="d">' + esc(on.duty) + '</td>';
          if (day < 5 ? M.restDay(4, info.cycle) === day : !M.worksSaturday(4, info.cycle)) return '<td class="d">Rest day</td>';
          return '<td class="d free">Spare</td>';
        }
        if (s.days && s.days.indexOf(day) < 0) return '<td class="d">&ndash;</td>';
        return '<td class="d free">Free</td>';
      }).join("");
      let hours;
      if (s.type === "casual" || s.type === "agency") {
        const n = Object.keys(S.cover).filter(function (k) { return S.cover[k].staffId === s.id && k.split("|")[1] === String(S.weekIndex); }).length;
        hours = n + ' shift' + (n === 1 ? '' : 's');
      } else {
        const used = M.committedHours(s, S.weekIndex);
        const pct = Math.min(100, (used / s.hours) * 100);
        hours = '<span class="meter' + (used > s.hours ? ' over' : '') + '"><i style="width:' + pct + '%"></i></span>' + M.round(used) + ' / ' + s.hours + 'h';
      }
      return '<tr><td><span class="withav">' + av(s.id, 28) + '<b>' + esc(s.name) + '</b></span></td>' +
        '<td class="muted">' + esc(D.TYPE_LABEL[s.type]) + (s.pattern && s.type !== "reserve" ? ' &middot; ' + esc(s.pattern) : '') +
        (s.driver ? ' &middot; driver' : '') + (s.flag ? ' <span class="tag warn">' + esc(s.flag) + '</span>' : '') + '</td>' +
        days + '<td>' + hours + '</td></tr>';
    }).join("");
    return '<section><h2 class="sh">Cover pool this week</h2><div class="scroll"><table class="pool"><thead><tr>' +
      '<th>Name</th><th>Type</th>' + D.DAYS.map(function (d) { return '<th>' + d + '</th>'; }).join("") + '<th>Hours</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div></section>';
  }

  function weekView() {
    return weekNav() + statsRow() +
      '<div class="main"><div>' + board() + '</div><aside class="panel" aria-live="polite">' + panelHtml() + '</aside></div>' +
      poolTable() +
      '<p class="foot">Assumptions to check with the manager: a duty counts as 7.4 hours; each group of four duties has one rest day cover person; ' +
      'rest days rotate on the five-week cycle; R duties need a driver. Offer messages are simulated here and nothing is sent to anyone.</p>';
  }

  /* ---- month ------------------------------------------------------------ */
  function monthView() {
    const a = S.monthAnchor;
    const weeks = [];
    for (let w = 0; w < M.LEAVE_YEAR_WEEKS; w++) {
      const mon = M.mondayOf(w);
      if (mon.getFullYear() === a.getFullYear() && mon.getMonth() === a.getMonth()) weeks.push(w);
    }
    const rows = weeks.map(function (w) {
      const info = M.weekInfo(w);
      const open = M.openSlots(w);
      const used = M.leaveUsed(w), cap = M.slotsOn(w), pend = M.leavePending(w);
      const away = D.STAFF.filter(function (s) { return M.leaveOf(s.id).weeks[w]; });
      return '<tr' + (w === S.weekIndex ? ' class="here"' : '') + '>' +
        '<th scope="row"><button class="btn link" data-goweek="' + w + '">Week ' + info.label + '</button><small>w/c ' + M.fmt(info.monday) + ' &middot; RW ' + info.rw + '</small></th>' +
        '<td><span class="meter' + (used > cap ? ' over' : '') + '"><i style="width:' + Math.min(100, used / cap * 100) + '%"></i></span>' + used + ' / ' + cap +
        (pend ? ' <span class="tag warn">' + pend + ' pending</span>' : '') + '</td>' +
        D.DAYS.map(function (d, i) {
          const n = open.filter(function (s) { return s.day === i; }).length;
          return '<td class="num' + (n ? ' bad' : ' okc') + '">' + (n || '&middot;') + '</td>';
        }).join("") +
        '<td><span class="faces">' + away.slice(0, 12).map(function (s) {
          return av(s.id, 24, M.leaveOf(s.id).weeks[w] === "pending" ? "pend" : "");
        }).join("") + (away.length > 12 ? '<span class="muted">+' + (away.length - 12) + '</span>' : '') + '</span></td></tr>';
    }).join("");
    const prev = M.MONTHS[(a.getMonth() + 11) % 12], next = M.MONTHS[(a.getMonth() + 1) % 12];
    return '<div class="weeknav"><button class="btn" data-month="-1">&larr; ' + prev + '</button>' +
      '<span class="label">' + M.MONTHS[a.getMonth()] + ' ' + a.getFullYear() + '</span>' +
      '<button class="btn" data-month="1">' + next + ' &rarr;</button></div>' +
      '<p class="muted">Each week of the month: how full the leave book is, and how many slots are still open each day.</p>' +
      '<div class="scroll"><table class="month"><thead><tr><th>Week</th><th>Leave slots</th>' +
      D.DAYS.map(function (d) { return '<th class="num">' + d + '</th>'; }).join("") + '<th>Away</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>';
  }

  /* ---- year ------------------------------------------------------------- */
  function pendingPanel() {
    const p = M.pendingRequests();
    if (!p.length || S.role !== "manager") return "";
    return '<section class="card"><h2>Waiting on you <span class="count">' + p.length + '</span></h2><ul class="reqs">' +
      p.map(function (r) {
        const cap = M.slotsOn(r.weekIndex), used = M.leaveUsed(r.weekIndex), info = M.weekInfo(r.weekIndex);
        return '<li>' + av(r.staffId, 32) + '<span><b>' + esc(nameOf(r.staffId)) + '</b><small>Week ' + info.label + ', w/c ' + M.fmt(info.monday) +
          ' &middot; ' + used + ' of ' + cap + ' slots taken &middot; ' + M.hoursLeft(r.staffId) + 'h left</small></span>' +
          '<span class="actions"><button class="btn small primary" data-appr="' + r.staffId + ':' + r.weekIndex + ':y">Approve</button>' +
          '<button class="btn small" data-appr="' + r.staffId + ':' + r.weekIndex + ':n">Decline</button></span></li>';
      }).join("") + '</ul></section>';
  }

  function yearCapacity() {
    let h = '';
    for (let w = 0; w < M.LEAVE_YEAR_WEEKS; w++) {
      const info = M.weekInfo(w), used = M.leaveUsed(w), cap = M.slotsOn(w), pend = M.leavePending(w);
      const mon = info.monday;
      const newMonth = w === 0 || M.mondayOf(w - 1).getMonth() !== mon.getMonth();
      if (newMonth) h += '<tr class="grp"><th colspan="4">' + M.MONTHS[mon.getMonth()] + ' ' + mon.getFullYear() + '</th></tr>';
      h += '<tr' + (w === S.weekIndex ? ' class="here"' : '') + '><th scope="row"><button class="btn link" data-goweek="' + w + '">Week ' + info.label + '</button>' +
        '<small>w/c ' + M.fmt(mon) + '</small></th>' +
        '<td class="barcell"><span class="bar"><i class="' + (used > cap ? 'over' : used === cap ? 'full' : '') + '" style="width:' + Math.min(100, used / cap * 100) + '%"></i>' +
        (pend ? '<i class="pend" style="width:' + Math.min(100 - Math.min(100, used / cap * 100), pend / cap * 100) + '%"></i>' : '') + '</span></td>' +
        '<td class="num">' + used + ' / ' + cap + '</td>' +
        '<td>' + (used >= cap ? '<span class="tag bad">Full</span>' : '<span class="tag ok">' + (cap - used) + ' free</span>') +
        (pend ? ' <span class="tag warn">' + pend + ' pending</span>' : '') + '</td></tr>';
    }
    return '<div class="scroll"><table class="year"><thead><tr><th>Week</th><th>Leave taken</th><th class="num">Slots</th><th></th></tr></thead><tbody>' + h + '</tbody></table></div>';
  }

  function yearGrid() {
    const people = D.STAFF.filter(function (s) { return s.type !== "casual" && s.type !== "agency"; });
    let head = '<tr><th class="who">Who</th><th class="num">Left</th>';
    for (let w = 0; w < M.LEAVE_YEAR_WEEKS; w++) {
      const mon = M.mondayOf(w);
      const first = w === 0 || M.mondayOf(w - 1).getMonth() !== mon.getMonth();
      head += '<th class="wk' + (first ? ' m' : '') + '">' + (first ? M.MONTHS[mon.getMonth()] : '') + '</th>';
    }
    head += '</tr>';
    const body = people.map(function (s) {
      const left = M.hoursLeft(s.id);
      let r = '<tr><th scope="row" class="who"><span class="withav">' + av(s.id, 26) + '<span>' + esc(s.name) +
        '<small>' + esc(s.pattern || D.TYPE_LABEL[s.type]) + '</small></span></span></th>' +
        '<td class="num' + (left < 0 ? ' bad' : '') + '">' + left + 'h</td>';
      for (let w = 0; w < M.LEAVE_YEAR_WEEKS; w++) {
        const v = M.leaveOf(s.id).weeks[w];
        const first = w === 0 || M.mondayOf(w - 1).getMonth() !== M.mondayOf(w).getMonth();
        r += '<td class="yc' + (v ? ' ' + v : '') + (first ? ' m' : '') + (w === S.weekIndex ? ' now' : '') + '"><button data-leave="' + s.id + ':' + w +
          '" aria-label="' + esc(s.name) + ', week ' + M.weekInfo(w).label + (v ? ', ' + v : '') + '"></button></td>';
      }
      return r + '</tr>';
    }).join("");
    return '<div class="scroll tall"><table class="yeargrid"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>' +
      '<div class="legend"><span><i style="background:var(--ok)"></i>Booked</span><span><i style="background:var(--warn)"></i>Waiting on the manager</span>' +
      '<span>Click a square to book or cancel a week.</span></div>';
  }

  function yearView() {
    const rc = M.reserveCheck();
    return '<div class="weeknav"><span class="label">Leave year 2026/27</span><span class="muted">April to March &middot; ' + M.LEAVE_YEAR_WEEKS + ' weeks</span>' +
      '<div class="seg right"><button data-ymode="capacity"' + (S.yearMode === "capacity" ? ' class="on"' : '') + '>Slots per week</button>' +
      '<button data-ymode="grid"' + (S.yearMode === "grid" ? ' class="on"' : '') + '>Everyone</button></div></div>' +
      '<p class="notice ' + (rc.ok ? 'ok' : 'bad') + '">Reserve cover: ' + rc.pool + ' in the pool against ' + rc.needed +
      ' needed at one to six. ' + (rc.ok ? 'Within the standard.' : 'Below the standard.') + '</p>' +
      pendingPanel() + (S.yearMode === "capacity" ? yearCapacity() : yearGrid());
  }

  /* ---- me (staff) ------------------------------------------------------- */
  function staffView() {
    const id = S.viewingStaffId || D.STAFF[0].id;
    const s = P(id);
    const slots = M.slotsFor(S.weekIndex);
    const days = D.DAYS.map(function (d, day) {
      const ab = M.absence(id, S.weekIndex, day);
      const covering = slots.filter(function (sl) { return S.cover[sl.key] && S.cover[sl.key].staffId === id && sl.day === day; })[0];
      const own = slots.filter(function (sl) { return sl.scheduled === id && sl.day === day; })[0];
      let what, tag = "";
      if (ab) { what = reasonText(ab); tag = '<span class="tag plain">' + esc(ab) + '</span>'; }
      else if (covering) { what = 'Covering ' + covering.duty; tag = '<span class="tag ok">' + esc(S.cover[covering.key].reason) + '</span>'; }
      else if (own) { what = own.duty; tag = own.rdcCovers ? '<span class="tag rd">Rest day cover</span>' : ''; }
      else what = 'Rest day';
      return '<li><span class="day">' + D.DAYS_LONG[day] + '<small>' + M.fmt(M.dateOf(S.weekIndex, day)) + '</small></span>' +
        '<span class="code">' + esc(what) + '</span>' + tag + '</li>';
    }).join("");

    const options = D.STAFF.map(function (p) {
      return '<option value="' + p.id + '"' + (p.id === id ? ' selected' : '') + '>' + esc(p.name) + '</option>';
    }).join("");

    const mine = [], free = [];
    for (let w = 0; w < M.LEAVE_YEAR_WEEKS; w++) {
      const v = M.leaveOf(id).weeks[w];
      if (v) mine.push({ w: w, v: v });
      else if (w >= S.weekIndex && !M.weekFull(w) && free.length < 10) free.push(w);
    }
    const info = M.weekInfo(S.weekIndex);
    return '<div class="weeknav"><label class="muted" for="whosel">Viewing as</label><select id="whosel">' + options + '</select></div>' +
      '<div class="me"><section class="card profile">' + av(id, 72) +
      '<div><h2>' + esc(s.name) + '</h2><p class="muted">' + esc(D.TYPE_LABEL[s.type]) + (s.duty && s.duty !== "RES" ? ' &middot; ' + esc(s.duty) : '') +
      (s.pattern ? ' &middot; ' + esc(s.pattern) : '') + ' &middot; ' + s.hours + 'h' + (s.driver ? ' &middot; driver' : '') + '</p></div></section>' +
      '<section class="card"><div class="cardhead"><h2>Week ' + info.label + '</h2>' +
      '<span class="actions"><button class="btn small" data-week="-1" aria-label="Previous week">&larr;</button><button class="btn small" data-week="1" aria-label="Next week">&rarr;</button></span></div>' +
      '<ul class="myweek">' + days + '</ul></section>' +
      '<section class="card"><h2>Annual leave</h2>' +
      '<div class="leavebox"><div><b>' + M.hoursLeft(id) + 'h</b><span>left</span></div><div><b>' + M.hoursUsed(id) + 'h</b><span>booked</span></div>' +
      '<div><b>' + M.round(s.entitlement + (s.carried || 0)) + 'h</b><span>this year' + (s.carried ? ', incl. ' + s.carried + 'h carried' : '') + '</span></div></div>' +
      (mine.length ? '<h3>Booked and asked</h3><ul class="chips">' + mine.map(function (m) {
        return '<li class="tag ' + (m.v === "booked" ? 'ok' : 'warn') + '">Wk ' + M.weekInfo(m.w).label + ' &middot; ' + M.fmt(M.mondayOf(m.w)) + (m.v === "pending" ? ' &middot; waiting' : '') + '</li>';
      }).join("") + '</ul>' : '') +
      '<h3>Ask for a week</h3><div class="askrow">' + free.map(function (w) {
        return '<button class="btn small" data-ask="' + id + ':' + w + '">Wk ' + M.weekInfo(w).label + ' <span class="muted">' + M.fmt(M.mondayOf(w)) + ' &middot; ' +
          (M.slotsOn(w) - M.leaveUsed(w)) + ' free</span></button>';
      }).join("") + '</div>' +
      '<p class="muted">' + (S.role === "manager" ? 'As manager, these go straight in the book.' : 'These go to the manager to approve.') + '</p>' +
      '</section></div>';
  }

  /* ---- render ----------------------------------------------------------- */
  function render() {
    renderTop();
    const v = S.view;
    $("view").innerHTML = v === "week" ? weekView() : v === "month" ? monthView() : v === "year" ? yearView() : staffView();
    if (S.toast) {
      document.querySelectorAll(".toast").forEach(function (x) { x.remove(); });
      const t = document.createElement("div");
      t.className = "toast" + (S.toast.bad ? " bad" : "");
      t.setAttribute("role", "status");
      t.textContent = S.toast.text;
      document.body.appendChild(t);
      setTimeout(function () { t.remove(); }, 2800);
      S.toast = null;
    }
  }
  function toast(text, bad) { S.toast = { text: text, bad: bad }; }

  /* ---- events ----------------------------------------------------------- */
  document.addEventListener("click", function (e) {
    const t = e.target.closest("button");
    if (!t) return;
    const d = t.dataset;

    if (d.view) { S.view = d.view; if (d.view === "staff" && !S.viewingStaffId) S.viewingStaffId = D.STAFF[0].id; M.emit(); return; }
    if (d.role) { S.role = d.role; M.emit(); return; }
    if (d.week) { S.weekIndex = Math.min(M.LEAVE_YEAR_WEEKS - 1, Math.max(0, S.weekIndex + (+d.week))); S.selected = null; M.emit(); return; }
    if (d.month) { S.monthAnchor = new Date(S.monthAnchor.getFullYear(), S.monthAnchor.getMonth() + (+d.month), 1); M.emit(); return; }
    if (d.goweek) { S.weekIndex = +d.goweek; S.view = "week"; S.selected = null; M.emit(); return; }
    if (d.ymode) { S.yearMode = d.ymode; M.emit(); return; }
    if (d.slot) { S.selected = S.selected === d.slot ? null : d.slot; M.emit(); return; }

    if (d.book) {
      const slot = slotByKey(S.selected);
      const c = M.assess(P(d.book), slot);
      M.book(slot.key, d.book, c ? c.reason : "Cover", c ? c.extra : 0);
      toast(nameOf(d.book) + " booked on " + slot.duty + ", " + D.DAYS_LONG[slot.day] + ".");
      return;
    }
    if (d.act) {
      if (d.act === "reset") { M.reset(); toast("Back to the start of the demo."); M.emit(); return; }
      if (d.act === "deselect") { S.selected = null; M.emit(); return; }
      const slot = slotByKey(S.selected);
      if (!slot) return;
      const st = M.slotState(slot);
      if (d.act === "offer") { if (!M.offerDown(slot)) { toast("Nobody on our own books can take it.", true); M.emit(); } return; }
      if (d.act === "yes") {
        const who = S.offers[slot.key].queue[S.offers[slot.key].ix].staffId;
        M.answerOffer(slot, "yes"); toast(nameOf(who) + " said yes. Booked."); M.emit(); return;
      }
      if (d.act === "no" || d.act === "noreply") { M.answerOffer(slot, d.act); return; }
      if (d.act === "cancel-offer") { M.cancelOffer(slot); return; }
      if (d.act === "unbook") { M.unbook(slot.key); return; }
      if (d.act === "off-al" || d.act === "off-sick") { M.markOff(st.staffId, slot.weekIndex, slot.day, d.act === "off-al" ? "A/L" : "Sick"); return; }
      if (d.act === "back-day" && st.off) { M.markBack(st.off, slot.weekIndex, slot.day); return; }
      if (d.act === "back-week" && st.off) { M.markBackWeek(st.off, slot.weekIndex); return; }
    }
    if (d.ask) {
      const p = d.ask.split(":");
      const r = M.requestLeave(p[0], +p[1], S.role === "manager");
      toast(!r.ok ? r.why : S.role === "manager" ? "Booked." : "Sent to the manager.", !r.ok);
      M.emit(); return;
    }
    if (d.appr) {
      const p = d.appr.split(":");
      M.approveLeave(p[0], +p[1], p[2] === "y");
      toast(p[2] === "y" ? "Approved. " + firstOf(p[0]) + " is told." : "Declined.");
      M.emit(); return;
    }
    if (d.leave) {
      const p = d.leave.split(":"), id = p[0], w = +p[1];
      if (M.leaveOf(id).weeks[w]) { M.cancelLeave(id, w); return; }
      const r = M.requestLeave(id, w, S.role === "manager");
      if (!r.ok) toast(r.why, true); else if (r.warn) toast(r.warn, true);
      M.emit();
    }
  });

  document.addEventListener("change", function (e) {
    if (e.target.id === "whosel") { S.viewingStaffId = e.target.value; M.emit(); }
  });

  M.seed();
  M.subscribe(render);
  render();
  G.UI = { render: render };
})(window);
