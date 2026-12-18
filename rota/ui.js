/* Cover Desk: the screen. The original Cover Desk look (faces, yellow group bands,
   the offer phone) laid over the slot-and-booking structure. */
(function (G) {
  "use strict";
  const D = G.DATA, M = G.MODEL, S = M.state;
  const $ = function (id) { return document.getElementById(id); };
  const esc = function (s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  };
  /* values read back from the page are swapped for our own copies, never used as they are */
  const pick = function (v, list) { const i = list.indexOf(v); return i >= 0 ? list[i] : null; };

  /* ---- people ----------------------------------------------------------- */
  // A reserve who has put their name down: the most telling person to open the portal as.
  const DEFAULT_STAFF = (D.STAFF.filter(function (s) { return s.name.indexOf("Gus ") === 0; })[0] || D.STAFF[0]).id;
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
      [["week", "Week"], ["month", "Month"], ["year", "Year"], ["staff", "Staff portal"]].map(function (v) {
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
        (c.keen ? '<span class="tag hand">&#9995; Name down</span>' : '') +
        (c.extra > 0.05 && c.up === true ? '<span class="tag ok">Up for extra</span>' : '') +
        (c.extra > 0.05 && c.up === false ? '<span class="tag bad">Not up for extra</span>' : '') +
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
      '<div>' + esc(nameOf(cur.staffId)) + ' &middot; ' + esc(M.CHANNEL[M.channelOf(cur.staffId)]) + '<small>Simulated message. Nothing is sent.</small></div></header>' +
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
    const down = M.namesDown(slot.key);
    if (down.length) h += '<p class="notice hand withav">' + down.map(function (id) { return av(id, 22); }).join("") +
      '<span>' + down.map(firstOf).join(" and ") + (down.length > 1 ? ' have' : ' has') + ' put their name down. They&rsquo;re asked first within their step of the order.</span></p>';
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
        '<span class="tags">' + (M.namesDown(s.key).length ? '<span class="tag hand">&#9995; ' + M.namesDown(s.key).length + '</span>' : '') +
        (g.offered ? '<span class="tag warn">Offer out</span>' : '<span class="tag bad">' + esc(x.reason === "VACANT" ? "Vacant" : x.reason) + '</span>') + '</span>' +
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

  /* ---- staff portal ----------------------------------------------------- */
  function basisTag(fit) {
    if (!fit) return '<span class="tag warn">Asked you</span>';
    if (fit.tier === 1) return '<span class="tag ok">Within your hours</span>';
    if (fit.tier === 2) return '<span class="tag warn">Part overtime +' + M.round(fit.extra) + 'h</span>';
    if (fit.tier === 3) return '<span class="tag warn">Overtime +' + M.round(fit.extra) + 'h</span>';
    return '<span class="tag plain">' + esc(fit.reason) + '</span>';
  }

  function portalShifts(id) {
    const open = M.openFor(id, S.weekIndex, 3);
    const asked = open.filter(function (o) { return o.askedMe; });
    const rest = open.filter(function (o) { return !o.askedMe; });
    const mine = Object.keys(S.cover).filter(function (k) {
      return S.cover[k].staffId === id && +k.split("|")[1] >= S.weekIndex;
    }).map(M.slotByKey).filter(Boolean);

    let h = '';
    if (asked.length) {
      h += '<h3>Asked you</h3><ul class="shifts">' + asked.map(function (o) {
        return '<li class="ask">' + slotLine(o.slot) +
          '<span class="actions"><button class="btn small primary" data-reply="YES">Yes, I&rsquo;ll do it</button>' +
          '<button class="btn small" data-reply="NO">No</button></span></li>';
      }).join("") + '</ul>';
    }
    if (mine.length) {
      h += '<h3>You&rsquo;re booked on</h3><ul class="shifts">' + mine.map(function (sl) {
        return '<li>' + slotLine(sl) + '<span class="tag ok">Booked</span></li>';
      }).join("") + '</ul>';
    }
    h += '<h3>Open shifts you could do</h3>';
    if (!rest.length) h += '<p class="muted">Nothing open that fits you in the next three weeks.</p>';
    else {
      let lastWeek = -1;
      h += '<ul class="shifts">' + rest.map(function (o) {
        let head = '';
        if (o.slot.weekIndex !== lastWeek) {
          lastWeek = o.slot.weekIndex;
          head = '<li class="wkhead">Week ' + M.weekInfo(lastWeek).label + ' &middot; w/c ' + M.fmt(M.mondayOf(lastWeek)) + '</li>';
        }
        const others = M.namesDown(o.slot.key).filter(function (x) { return x !== id; }).length;
        return head + '<li>' + slotLine(o.slot) +
          '<span class="tags">' + basisTag(o.fit) + (o.fit && o.fit.knows ? '<span class="tag plain">You know it</span>' : '') +
          (others ? '<span class="tag plain">' + others + ' other' + (others > 1 ? 's' : '') + ' down</span>' : '') + '</span>' +
          (o.down
            ? '<button class="btn small down" data-undown="' + o.slot.key + '" aria-pressed="true">&#10003; Name down</button>'
            : '<button class="btn small" data-down="' + o.slot.key + '" aria-pressed="false">Put my name down</button>') +
          '</li>';
      }).join("") + '</ul>';
    }
    h += '<p class="muted small">Putting your name down tells the manager you want it. Shifts still go in the agreed order: rest day cover and contracted hours first, then overtime, then agency.</p>';
    return h;
  }

  function slotLine(sl) {
    return '<span class="sl"><span class="code">' + esc(sl.duty) + '</span><span>' + D.DAYS_LONG[sl.day] + ' ' +
      M.fmt(M.dateOf(sl.weekIndex, sl.day)) + '</span></span>';
  }

  function portalAvail(id) {
    const s = P(id);
    let h = '<p class="muted">Tick the days you&rsquo;d do extra. On days you haven&rsquo;t ticked you&rsquo;ll be asked last.</p><table class="avail"><thead><tr><th>Week</th>' +
      D.DAYS.map(function (d) { return '<th>' + d + '</th>'; }).join("") + '<th></th></tr></thead><tbody>';
    for (let w = S.weekIndex; w < Math.min(M.LEAVE_YEAR_WEEKS, S.weekIndex + 6); w++) {
      const days = M.availDays(id, w);
      h += '<tr><th scope="row">Wk ' + M.weekInfo(w).label + '<small>' + M.fmt(M.mondayOf(w)) + '</small></th>';
      for (let d = 0; d < 6; d++) {
        const on = days && days.indexOf(d) >= 0;
        const own = M.absence(id, w, d) ? 'away' : '';
        h += '<td><button class="day' + (on ? ' on' : '') + (own ? ' away' : '') + '" data-av="' + w + ':' + d + '" aria-pressed="' + on +
          '" aria-label="' + D.DAYS_LONG[d] + ' week ' + M.weekInfo(w).label + '"' + (own ? ' disabled' : '') + '>' + (own ? 'off' : on ? '&#10003;' : '') + '</button></td>';
      }
      h += '<td class="rowbtns"><button class="btn link" data-avall="' + w + '">All</button> <button class="btn link" data-avnone="' + w + '">None</button>' +
        (days ? '' : ' <span class="muted small">not said</span>') + '</td></tr>';
    }
    return h + '</tbody></table>' + (s.days ? '<p class="muted small">Your pattern: ' + esc(s.pattern || '') + '.</p>' : '');
  }

  function portalLeave(id) {
    const s = P(id), mine = [], free = [];
    for (let w = 0; w < M.LEAVE_YEAR_WEEKS; w++) {
      const v = M.leaveOf(id).weeks[w];
      if (v) mine.push({ w: w, v: v });
      else if (w >= S.weekIndex && !M.weekFull(w) && free.length < 10) free.push(w);
    }
    return '<div class="leavebox"><div><b>' + M.hoursLeft(id) + 'h</b><span>left</span></div><div><b>' + M.hoursUsed(id) + 'h</b><span>booked</span></div>' +
      '<div><b>' + M.round(s.entitlement + (s.carried || 0)) + 'h</b><span>this year' + (s.carried ? ', incl. ' + s.carried + 'h carried' : '') + '</span></div></div>' +
      (mine.length ? '<h3>Booked and asked</h3><ul class="chips">' + mine.map(function (m) {
        return '<li class="tag ' + (m.v === "booked" ? 'ok' : 'warn') + '">Wk ' + M.weekInfo(m.w).label + ' &middot; ' + M.fmt(M.mondayOf(m.w)) + (m.v === "pending" ? ' &middot; waiting' : '') + '</li>';
      }).join("") + '</ul>' : '') +
      '<h3>Ask for a week</h3><div class="askrow">' + free.map(function (w) {
        return '<button class="btn small" data-ask="' + id + ':' + w + '">Wk ' + M.weekInfo(w).label + ' <span class="muted">' + M.fmt(M.mondayOf(w)) + ' &middot; ' +
          (M.slotsOn(w) - M.leaveUsed(w)) + ' free</span></button>';
      }).join("") + '</div>' +
      '<p class="muted small">' + (S.role === "manager" ? 'As manager, these go straight in the book.' : 'These go to the manager to approve. You&rsquo;ll get a message either way.') + '</p>';
  }

  function portalWeek(id) {
    const slots = M.slotsFor(S.weekIndex);
    return '<div class="cardhead"><h3>Week ' + M.weekInfo(S.weekIndex).label + '</h3>' +
      '<span class="actions"><button class="btn small" data-week="-1" aria-label="Previous week">&larr;</button><button class="btn small" data-week="1" aria-label="Next week">&rarr;</button></span></div>' +
      '<ul class="myweek">' + D.DAYS.map(function (d, day) {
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
      }).join("") + '</ul>';
  }

  /* The person's phone: their WhatsApp or SMS thread, or portal notifications. */
  function chatPhone(id) {
    const ch = M.channelOf(id), msgs = M.inboxOf(id);
    const last = msgs.filter(function (m) { return m.dir === "out"; }).slice(-1)[0];
    const waiting = Object.keys(S.offers).some(function (k) {
      const o = S.offers[k]; return o.status === "waiting" && o.queue[o.ix].staffId === id;
    });
    const label = ch === "whatsapp" ? "WhatsApp" : ch === "sms" ? "Messages" : "Cover Desk";
    const thread = msgs.length ? msgs.map(function (m) {
      return '<div class="bub ' + m.dir + '">' + esc(m.text) +
        (m.dir === "out" && m.actions && waiting && m === last && ch === "whatsapp"
          ? '<span class="qr">' + m.actions.map(function (a) { return '<button data-reply="' + a + '">' + a + '</button>'; }).join("") + '</span>' : '') +
        '<time>' + M.clockText(m.at) + (m.dir === "in" ? ' &#10003;&#10003;' : '') + '</time></div>';
    }).join("") : '<p class="muted empty">No messages yet. Offers, bookings and leave decisions land here.</p>';
    const compose = ch === "portal"
      ? '<p class="muted small pad">Portal only: answer from the Shifts tab.</p>'
      : '<form class="compose" data-compose="' + esc(id) + '"><input name="t" autocomplete="off" placeholder="' + (ch === "sms" ? "Text message" : "Message") +
        '" aria-label="Reply"><button class="btn small primary">Send</button></form>';
    return '<div class="phone big ch-' + ch + '"><header>' + av(id, 32) +
      '<div>' + esc(label) + '<small>' + esc(nameOf(id)) + '&rsquo;s phone &middot; simulated, nothing is sent</small></div></header>' +
      '<div class="thread">' + thread + '</div>' + compose + '</div>';
  }

  function staffView() {
    const id = S.viewingStaffId || DEFAULT_STAFF;
    const s = P(id), ch = M.channelOf(id);
    const options = D.STAFF.map(function (p) {
      return '<option value="' + p.id + '"' + (p.id === id ? ' selected' : '') + '>' + esc(p.name) + '</option>';
    }).join("");
    const tabs = [["shifts", "Extra shifts"], ["avail", "My availability"], ["leave", "Leave"], ["week", "My week"]];
    const tab = S.portalTab || "shifts";
    const asked = M.openFor(id, S.weekIndex, 3).filter(function (o) { return o.askedMe; }).length;
    const body = tab === "shifts" ? portalShifts(id) : tab === "avail" ? portalAvail(id) : tab === "leave" ? portalLeave(id) : portalWeek(id);
    return '<div class="weeknav"><label class="muted" for="whosel">Viewing as</label><select id="whosel">' + options + '</select>' +
      '<span class="muted small">Pick anyone to see their side.</span></div>' +
      '<div class="portalwrap"><section class="card portal">' +
      '<div class="profile">' + av(id, 56) + '<div><h2>' + esc(s.name) + '</h2><p class="muted">' + esc(D.TYPE_LABEL[s.type]) +
      (s.duty && s.duty !== "RES" ? ' &middot; ' + esc(s.duty) : '') + (s.pattern ? ' &middot; ' + esc(s.pattern) : '') + ' &middot; ' + s.hours + 'h</p></div></div>' +
      '<div class="chanrow"><span class="muted small">Send my messages by</span><div class="seg small">' +
      ["whatsapp", "sms", "portal"].map(function (c) {
        return '<button data-chan="' + c + '"' + (ch === c ? ' class="on"' : '') + '>' + M.CHANNEL[c] + '</button>';
      }).join("") + '</div></div>' +
      '<nav class="ptabs" role="tablist">' + tabs.map(function (t) {
        return '<button role="tab" data-ptab="' + t[0] + '" aria-selected="' + (tab === t[0]) + '"' + (tab === t[0] ? ' class="on"' : '') + '>' + t[1] +
          (t[0] === "shifts" && asked ? ' <span class="badge">' + asked + '</span>' : '') + '</button>';
      }).join("") + '</nav><div class="pbody">' + body + '</div></section>' +
      '<aside class="phonecol">' + chatPhone(id) + '</aside></div>';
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

    const vw = pick(d.view, ["week", "month", "year", "staff"]);
    if (vw) { S.view = vw; if (vw === "staff" && !S.viewingStaffId) S.viewingStaffId = DEFAULT_STAFF; M.emit(); return; }
    const rl = pick(d.role, ["manager", "staff"]);
    if (rl) { S.role = rl; if (rl === "staff") { S.view = "staff"; if (!S.viewingStaffId) S.viewingStaffId = DEFAULT_STAFF; } M.emit(); return; }
    const pt = pick(d.ptab, ["shifts", "avail", "leave", "week"]);
    if (pt) { S.portalTab = pt; M.emit(); return; }
    if (d.chan) { M.setChannel(S.viewingStaffId, d.chan); toast("Messages will come by " + M.CHANNEL[d.chan] + "."); M.emit(); return; }
    if (d.down) { M.putNameDown(S.viewingStaffId, d.down); toast("Name down. The manager can see you want it."); M.emit(); return; }
    if (d.undown) { M.takeNameOff(S.viewingStaffId, d.undown); return; }
    if (d.reply) {
      const r = M.staffReply(S.viewingStaffId, d.reply);
      if (r === "yes") toast("Booked. Thanks.");
      return;
    }
    if (d.av) {
      const p = d.av.split(":"), w = +p[0], day = +p[1];
      const cur = (M.availDays(S.viewingStaffId, w) || []).slice();
      const i = cur.indexOf(day);
      if (i >= 0) cur.splice(i, 1); else cur.push(day);
      M.setAvail(S.viewingStaffId, w, cur); return;
    }
    if (d.avall) { M.setAvail(S.viewingStaffId, +d.avall, [0, 1, 2, 3, 4, 5]); return; }
    if (d.avnone) { M.setAvail(S.viewingStaffId, +d.avnone, []); return; }
    if (d.week) { S.weekIndex = Math.min(M.LEAVE_YEAR_WEEKS - 1, Math.max(0, S.weekIndex + (+d.week))); S.selected = null; M.emit(); return; }
    if (d.month) { S.monthAnchor = new Date(S.monthAnchor.getFullYear(), S.monthAnchor.getMonth() + (+d.month), 1); M.emit(); return; }
    if (d.goweek) { S.weekIndex = +d.goweek; S.view = "week"; S.selected = null; M.emit(); return; }
    const ym = pick(d.ymode, ["capacity", "grid"]);
    if (ym) { S.yearMode = ym; M.emit(); return; }
    const sl = d.slot ? M.slotByKey(d.slot) : null;
    if (sl) { S.selected = S.selected === sl.key ? null : sl.key; M.emit(); return; }

    if (d.book) {
      const slot = slotByKey(S.selected);
      const c = M.assess(P(d.book), slot);
      M.book(slot.key, d.book, c ? c.reason : "Cover", c ? c.extra : 0);
      toast(nameOf(d.book) + " booked on " + slot.duty + ", " + D.DAYS_LONG[slot.day] + ". Told by " + M.CHANNEL[M.channelOf(d.book)] + ".");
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

  document.addEventListener("submit", function (e) {
    const f = e.target.closest("form[data-compose]");
    if (!f) return;
    e.preventDefault();
    const text = f.elements.t.value.trim();
    if (!text) return;
    const who = D.BY_ID[f.dataset.compose];
    if (!who) return;
    const r = M.staffReply(who.id, text);
    if (r === "yes") toast("Booked. Thanks.");
    setTimeout(function () { const i = document.querySelector("form[data-compose] input"); if (i) i.focus(); }, 0);
  });

  document.addEventListener("change", function (e) {
    const who = e.target.id === "whosel" ? D.BY_ID[e.target.value] : null;
    if (who) { S.viewingStaffId = who.id; M.emit(); }
  });

  M.seed();
  M.subscribe(render);
  render();
  G.UI = { render: render };
})(window);
