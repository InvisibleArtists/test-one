/* Cover Desk: the screen. Spreadsheet first, no decoration that does not carry data. */
(function (G) {
  "use strict";
  const D = G.DATA, M = G.MODEL, S = M.state;
  const el = function (id) { return document.getElementById(id); };
  const esc = function (s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;"); };
  const nameOf = function (id) { return id && D.BY_ID[id] ? D.BY_ID[id].name : "—"; };
  const shortOf = function (id) {
    if (!id || !D.BY_ID[id]) return "—";
    const p = D.BY_ID[id].name.split(" ");
    return p[0] + " " + p[1][0];
  };

  /* ---- top bar ---------------------------------------------------------- */
  function renderBar() {
    const info = M.weekInfo(S.weekIndex);
    const open = M.openSlots(S.weekIndex).length;
    const pend = M.pendingRequests().length;
    el("bar").innerHTML =
      '<div class="brand">Cover Desk</div>' +
      '<nav class="tabs">' +
      ["week", "month", "year", "staff"].map(function (v) {
        return '<button data-view="' + v + '"' + (S.view === v ? ' class="on"' : '') + '>' +
          v[0].toUpperCase() + v.slice(1) + '</button>';
      }).join("") +
      '</nav>' +
      '<div class="barinfo">' +
      (S.view === "week" ? '<span class="chip' + (open ? ' warn' : ' ok') + '">' + open + ' to cover</span>' : '') +
      (S.role === "manager" && pend ? '<span class="chip warn">' + pend + ' leave request' + (pend > 1 ? 's' : '') + '</span>' : '') +
      '</div>' +
      '<div class="role">' +
      '<button data-role="manager"' + (S.role === "manager" ? ' class="on"' : '') + '>Manager</button>' +
      '<button data-role="staff"' + (S.role === "staff" ? ' class="on"' : '') + '>Staff</button>' +
      '</div>';
  }

  /* ---- week view -------------------------------------------------------- */
  function cellHtml(slot) {
    const st = M.slotState(slot);
    const sel = S.selected === slot.key ? " sel" : "";
    let cls = "c " + st.type + sel, body, sub = "";
    if (st.type === "booked") {
      body = shortOf(st.staffId);
      if (st.rdc) sub = "RDC";
    } else if (st.type === "covered") {
      body = shortOf(st.staffId);
      sub = st.reason;
    } else if (st.type === "offered") {
      body = "asked " + shortOf(st.asked);
    } else if (st.type === "open") {
      body = st.reason === "VACANT" ? "VACANT" : st.reason;
      sub = st.off ? shortOf(st.off) + " off" : "";
    } else {
      body = "RD";
    }
    return '<td class="' + cls + '" data-slot="' + slot.key + '">' +
      '<span class="who">' + esc(body) + '</span>' +
      (sub ? '<span class="sub">' + esc(sub) + '</span>' : '') + '</td>';
  }

  function toCover() {
    const open = M.openSlots(S.weekIndex);
    if (!open.length) return '<div class="panel"><h3>To cover</h3><p class="empty">Nothing open this week.</p></div>';
    const rows = open.map(function (s) {
      const st = M.slotState(s);
      const cand = M.rankCandidates(s).list;
      return '<tr data-slot="' + s.key + '"' + (S.selected === s.key ? ' class="sel"' : '') + '>' +
        '<td class="mono">' + esc(s.duty) + '</td>' +
        '<td>' + D.DAYS[s.day] + '</td>' +
        '<td>' + esc(st.reason || (st.type === "offered" ? "offered" : "")) + '</td>' +
        '<td>' + (st.off ? esc(shortOf(st.off)) : "") + '</td>' +
        '<td class="num">' + cand.length + '</td></tr>';
    }).join("");
    return '<div class="panel"><h3>To cover <span class="count">' + open.length + '</span></h3>' +
      '<table class="list"><thead><tr><th>Duty</th><th>Day</th><th>Why</th><th>Off</th><th class="num">Who could</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>';
  }

  function openWhy(slot, st) {
    if (slot.vacant) return 'This duty has no holder, so the slot is open every week.';
    if (!st.off) return 'Nobody is scheduled on this slot.';
    const why = st.reason || M.absence(st.off, slot.weekIndex, slot.day) || 'off';
    return '<b>' + esc(nameOf(st.off)) + '</b> is ' + esc(String(why).toLowerCase()) + '.';
  }

  function offerPanel() {
    if (!S.selected) return '<div class="panel"><h3>Fill a slot</h3><p class="empty">Pick an open cell or a row from the list.</p></div>';
    const slot = M.slotsFor(S.weekIndex).filter(function (s) { return s.key === S.selected; })[0];
    if (!slot) return "";
    const st = M.slotState(slot);
    const date = M.fmt(M.dateOf(slot.weekIndex, slot.day));
    let head = '<h3>' + esc(slot.duty) + ' — ' + D.DAYS_LONG[slot.day] + ' ' + date + '</h3>';

    if (st.type === "covered") {
      return '<div class="panel">' + head +
        '<p class="line"><b>' + esc(nameOf(st.staffId)) + '</b> is booked on this, as ' + esc(st.reason.toLowerCase()) + '.</p>' +
        '<button class="btn" data-act="unbook">Take them off</button></div>';
    }
    if (st.type === "booked") {
      return '<div class="panel">' + head +
        '<p class="line"><b>' + esc(nameOf(st.staffId)) + '</b> is on this duty. Nothing to do.</p>' +
        '<button class="btn" data-act="off-al">Mark annual leave</button> ' +
        '<button class="btn" data-act="off-sick">Mark sick</button></div>';
    }

    const offer = S.offers[slot.key];
    let body = "";
    if (offer) {
      const log = offer.log.map(function (l) {
        return '<li>' + esc(shortOf(l.staffId)) + ' — ' + (l.answer === "yes" ? "yes" : "no") + '</li>';
      }).join("");
      if (offer.status === "waiting") {
        const cur = offer.queue[offer.ix];
        body = '<p class="line">Asked <b>' + esc(nameOf(cur.staffId)) + '</b>, ' +
          esc(cur.reason.toLowerCase()) + '. Waiting on a reply.</p>' +
          '<button class="btn go" data-act="yes">They said yes</button> ' +
          '<button class="btn" data-act="no">They said no</button>' +
          '<p class="muted">' + (offer.queue.length - offer.ix - 1) + ' more in the order after them.</p>';
      } else if (offer.status === "exhausted") {
        body = '<p class="line">Nobody left in the own-staff order. Casual or agency is the next step, and that is now on the record.</p>';
      }
      if (log) body += '<ul class="log">' + log + '</ul>';
    }

    const ranked = M.rankCandidates(slot);
    const rows = ranked.list.map(function (c, i) {
      const s = D.BY_ID[c.staffId];
      return '<tr><td class="num">' + (i + 1) + '</td>' +
        '<td>' + esc(s.name) + (c.knows ? ' <span class="tag">knows it</span>' : '') +
        (s.flag ? ' <span class="tag flag">' + esc(s.flag) + '</span>' : '') + '</td>' +
        '<td>' + esc(D.TYPE_LABEL[s.type]) + '</td>' +
        '<td>' + esc(c.reason) + '</td>' +
        '<td class="num">' + (c.extra ? "+" + M.round(c.extra) + "h" : "—") + '</td>' +
        '<td><button class="mini" data-book="' + c.staffId + '">Book</button></td></tr>';
    }).join("");

    const exc = ranked.excluded.length
      ? '<p class="muted">' + ranked.excluded.length + ' ruled out: ' +
        esc(ranked.excluded.slice(0, 3).map(function (c) { return shortOf(c.staffId) + " (" + c.excluded.toLowerCase() + ")"; }).join(", ")) + '</p>'
      : "";

    return '<div class="panel">' + head +
      '<p class="line">' + openWhy(slot, st) + '</p>' +
      body +
      (offer && offer.status === "waiting" ? '' : '<button class="btn go" data-act="offer">Offer down the order</button>') +
      '<table class="list cand"><thead><tr><th class="num">#</th><th>Who</th><th>Kind</th><th>Basis</th><th class="num">Extra</th><th></th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table>' + exc + '</div>';
  }

  function weekView() {
    const info = M.weekInfo(S.weekIndex);
    const slots = M.slotsFor(S.weekIndex);
    const head = '<tr><th class="dutyh">Duty</th>' +
      D.DAYS.map(function (d, i) {
        return '<th>' + d + '<span class="dt">' + M.fmt(M.dateOf(S.weekIndex, i)) + '</span></th>';
      }).join("") + '</tr>';

    let body = "";
    D.GROUPS.forEach(function (g, gi) {
      body += '<tr class="grouprow"><td colspan="7">Group ' + g.n + ' — RDC ' +
        esc(shortOf(g.rdc)) + '</td></tr>';
      g.duties.forEach(function (duty, i) {
        const row = slots.filter(function (s) {
          return s.group === gi && (s.duty === duty || (s.day === 5 && s.paired && s.duty.indexOf(duty) >= 0));
        });
        body += '<tr><td class="dutyc mono">' + esc(duty) +
          '<span class="holder">' + esc(shortOf(g.holders[i])) + '</span></td>';
        for (let day = 0; day < 6; day++) {
          const cell = row.filter(function (s) { return s.day === day; })[0];
          if (day === 5 && cell && i % 2 === 1) { body += '<td class="c pairspan">↑ paired</td>'; }
          else if (cell) body += cellHtml(cell);
          else body += '<td class="c none"></td>';
        }
        body += '</tr>';
      });
      const d2d = slots.filter(function (s) { return s.group === gi && s.kind === "d2d"; })[0];
      if (d2d) {
        body += '<tr class="d2drow"><td class="dutyc mono">D2D</td>' +
          '<td class="c none" colspan="5"></td>' + cellHtml(d2d) + '</tr>';
      }
    });

    body += '<tr class="grouprow"><td colspan="7">Fixed duties</td></tr>';
    slots.filter(function (s) { return s.kind === "fixed"; }).forEach(function (s) { /* grouped below */ });
    const fixedDuties = [];
    slots.forEach(function (s) { if (s.kind === "fixed" && fixedDuties.indexOf(s.duty) < 0) fixedDuties.push(s.duty); });
    fixedDuties.forEach(function (duty) {
      body += '<tr><td class="dutyc mono">' + esc(duty) + '</td>';
      for (let day = 0; day < 6; day++) {
        const cell = slots.filter(function (s) { return s.kind === "fixed" && s.duty === duty && s.day === day; })[0];
        body += cell ? cellHtml(cell) : '<td class="c none"></td>';
      }
      body += '</tr>';
    });

    return '<div class="weekhead">' +
      '<button class="nav" data-week="-1">‹ Earlier</button>' +
      '<div class="wk"><b>Week ' + info.label + '</b> <span>w/c ' + info.wc + ' · RW ' + info.rw + '</span></div>' +
      '<button class="nav" data-week="1">Later ›</button></div>' +
      '<div class="split">' +
      '<div class="boardwrap"><table class="board"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>' +
      '<aside class="side">' + toCover() + offerPanel() + '</aside>' +
      '</div>';
  }

  /* ---- month view ------------------------------------------------------- */
  function byDay(w) {
    const open = M.openSlots(w);
    return D.DAYS.map(function (d, i) {
      const n = open.filter(function (s) { return s.day === i; }).length;
      return '<td class="num daycol ' + (n ? 'warn' : '') + '">' + (n || '\u00b7') + '</td>';
    }).join("");
  }

  function monthView() {
    const anchor = S.monthAnchor;
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    const label = M.MONTHS[anchor.getMonth()] + " " + anchor.getFullYear();
    const weeks = [];
    for (let w = 0; w < M.LEAVE_YEAR_WEEKS + 4; w++) {
      const mon = M.mondayOf(w);
      if (mon.getFullYear() === anchor.getFullYear() && mon.getMonth() === anchor.getMonth()) weeks.push(w);
      if (mon > new Date(anchor.getFullYear(), anchor.getMonth() + 1, 7)) break;
    }
    const rows = weeks.map(function (w) {
      const info = M.weekInfo(w);
      const open = M.openSlots(w).length;
      const used = M.leaveUsed(w), cap = M.slotsOn(w), pend = M.leavePending(w);
      const names = D.STAFF.filter(function (s) { return M.leaveOf(s.id).weeks[w]; })
        .map(function (s) { return shortOf(s.id) + (M.leaveOf(s.id).weeks[w] === "pending" ? "?" : ""); });
      return '<tr' + (w === S.weekIndex ? ' class="sel"' : '') + '>' +
        '<td><button class="linkbtn" data-goweek="' + w + '">Week ' + info.label + '</button></td>' +
        '<td class="mono">' + info.wc + '</td>' +
        '<td class="num">' + info.rw + '</td>' +
        '<td class="num ' + (used > cap ? 'bad' : used === cap ? 'warn' : '') + '">' + used + ' / ' + cap + '</td>' +
        '<td class="num">' + (pend || "") + '</td>' +
        '<td class="num ' + (open ? 'warn' : 'ok') + '">' + open + '</td>' +
        byDay(w) +
        '<td class="names">' + esc(names.join(", ")) + '</td></tr>';
    }).join("");
    return '<div class="weekhead">' +
      '<button class="nav" data-month="-1">‹ ' + M.MONTHS[(anchor.getMonth() + 11) % 12] + '</button>' +
      '<div class="wk"><b>' + label + '</b></div>' +
      '<button class="nav" data-month="1">' + M.MONTHS[(anchor.getMonth() + 1) % 12] + ' ›</button></div>' +
      '<div class="panel wide"><table class="list"><thead><tr><th>Week</th><th>Starting</th><th class="num">RW</th>' +
      '<th class="num">Leave</th><th class="num">Pending</th><th class="num">To cover</th>' +
      D.DAYS.map(function (d) { return '<th class="num daycol">' + d + '</th>'; }).join("") +
      '<th>On leave</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>';
  }

  /* ---- year view -------------------------------------------------------- */
  function yearCapacity() {
    const rows = [];
    for (let w = 0; w < M.LEAVE_YEAR_WEEKS; w++) {
      const info = M.weekInfo(w);
      const used = M.leaveUsed(w), cap = M.slotsOn(w), pend = M.leavePending(w);
      const bars = Math.round((used / cap) * 20);
      rows.push('<tr' + (w === S.weekIndex ? ' class="sel"' : '') + '>' +
        '<td><button class="linkbtn" data-goweek="' + w + '">' + info.label + '</button></td>' +
        '<td class="mono">' + info.wc + '</td>' +
        '<td class="bar"><span class="fill ' + (used > cap ? 'bad' : used === cap ? 'warn' : 'ok') + '" style="width:' + Math.min(100, (used / cap) * 100) + '%"></span></td>' +
        '<td class="num">' + used + ' / ' + cap + '</td>' +
        '<td class="num">' + (pend || "") + '</td>' +
        '<td class="num">' + (cap - used > 0 ? cap - used : 0) + '</td></tr>');
    }
    return '<div class="panel wide"><table class="list year"><thead><tr><th>Week</th><th>Starting</th><th>Taken</th>' +
      '<th class="num">Slots</th><th class="num">Pending</th><th class="num">Free</th></tr></thead>' +
      '<tbody>' + rows.join("") + '</tbody></table></div>';
  }

  function yearGrid() {
    const people = D.STAFF.filter(function (s) { return s.type !== "casual" && s.type !== "agency"; });
    let head = '<tr><th class="nameh">Who</th><th class="num">Left</th>';
    for (let w = 0; w < M.LEAVE_YEAR_WEEKS; w++) {
      head += '<th class="wkh">' + (w % 4 === 0 ? M.weekInfo(w).label : '') + '</th>';
    }
    head += '</tr>';
    const body = people.map(function (s) {
      let r = '<tr><td class="namec">' + esc(s.name) +
        '<span class="pat">' + esc(s.pattern || D.TYPE_LABEL[s.type]) + '</span></td>' +
        '<td class="num ' + (M.hoursLeft(s.id) < 0 ? 'bad' : '') + '">' + M.hoursLeft(s.id) + 'h</td>';
      for (let w = 0; w < M.LEAVE_YEAR_WEEKS; w++) {
        const v = M.leaveOf(s.id).weeks[w];
        r += '<td class="yc ' + (v || '') + '" data-leave="' + s.id + ':' + w + '" title="Week ' + M.weekInfo(w).label + '"></td>';
      }
      return r + '</tr>';
    }).join("");
    return '<div class="panel wide"><div class="gridwrap"><table class="board yeargrid"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>' +
      '<p class="muted">Click a square to book or cancel a week of leave. Green is booked, amber is waiting on the manager.</p></div>';
  }

  function pendingPanel() {
    const p = M.pendingRequests();
    if (!p.length) return "";
    return '<div class="panel"><h3>Waiting on you <span class="count">' + p.length + '</span></h3>' +
      '<table class="list tight">' + p.map(function (r) {
        const cap = M.slotsOn(r.weekIndex), used = M.leaveUsed(r.weekIndex);
        return '<tr><td>' + esc(nameOf(r.staffId)) + '</td>' +
          '<td>Week ' + M.weekInfo(r.weekIndex).label + '</td>' +
          '<td class="num">' + used + ' / ' + cap + '</td>' +
          '<td><button class="mini go" data-appr="' + r.staffId + ':' + r.weekIndex + ':y">Approve</button> ' +
          '<button class="mini" data-appr="' + r.staffId + ':' + r.weekIndex + ':n">Decline</button></td></tr>';
      }).join("") + '</table></div>';
  }

  function yearView() {
    const rc = M.reserveCheck();
    return '<div class="weekhead">' +
      '<div class="wk"><b>Leave year 2026/27</b> <span>April to March, ' + M.LEAVE_YEAR_WEEKS + ' weeks</span></div>' +
      '<div class="seg">' +
      '<button data-ymode="capacity"' + (S.yearMode === "capacity" ? ' class="on"' : '') + '>Slots per week</button>' +
      '<button data-ymode="grid"' + (S.yearMode === "grid" ? ' class="on"' : '') + '>Everyone</button>' +
      '</div></div>' +
      '<div class="notice' + (rc.ok ? ' ok' : ' bad') + '">Reserve cover: ' + rc.pool + ' in the pool against ' +
      rc.needed + ' needed at one to six. ' + (rc.ok ? 'Within the standard.' : 'Below the standard.') + '</div>' +
      pendingPanel() +
      (S.yearMode === "capacity" ? yearCapacity() : yearGrid());
  }

  /* ---- staff view ------------------------------------------------------- */
  function staffView() {
    const id = S.viewingStaffId || D.STAFF[0].id;
    const s = D.BY_ID[id];
    const slots = M.slotsFor(S.weekIndex);
    const info = M.weekInfo(S.weekIndex);
    const mine = D.DAYS.map(function (d, day) {
      const own = slots.filter(function (sl) {
        return sl.scheduled === id || (S.cover[sl.key] && S.cover[sl.key].staffId === id);
      }).filter(function (sl) { return sl.day === day; })[0];
      const ab = M.absence(id, S.weekIndex, day);
      let what, cls;
      if (ab) { what = ab; cls = "al"; }
      else if (own) {
        const extra = S.cover[own.key] && S.cover[own.key].staffId === id;
        what = own.duty + (extra ? " (" + S.cover[own.key].reason + ")" : "");
        cls = extra ? "covered" : "booked";
      } else { what = "Rest day"; cls = "rest"; }
      return '<tr><td>' + D.DAYS_LONG[day] + '</td><td class="mono">' + M.fmt(M.dateOf(S.weekIndex, day)) + '</td>' +
        '<td class="c ' + cls + '">' + esc(what) + '</td></tr>';
    }).join("");

    const options = D.STAFF.map(function (p) {
      return '<option value="' + p.id + '"' + (p.id === id ? ' selected' : '') + '>' + esc(p.name) + '</option>';
    }).join("");

    const weeksFree = [];
    for (let w = 0; w < M.LEAVE_YEAR_WEEKS; w++) {
      if (!M.leaveOf(id).weeks[w] && !M.weekFull(w)) weeksFree.push(w);
      if (weeksFree.length >= 8) break;
    }

    return '<div class="weekhead"><div class="wk"><b>' + esc(s.name) + '</b> <span>' +
      esc(D.TYPE_LABEL[s.type]) + (s.pattern ? " · " + esc(s.pattern) : "") +
      " · " + s.hours + "h" + (s.driver ? " · driver" : "") + '</span></div>' +
      '<select id="whosel">' + options + '</select></div>' +
      '<div class="split">' +
      '<div class="panel"><h3>Week ' + info.label + '</h3><table class="list"><tbody>' + mine + '</tbody></table></div>' +
      '<aside class="side"><div class="panel"><h3>Annual leave</h3>' +
      '<table class="list"><tbody>' +
      '<tr><td>Entitlement</td><td class="num">' + s.entitlement + 'h</td></tr>' +
      (s.carried ? '<tr><td>Carried over</td><td class="num">' + s.carried + 'h</td></tr>' : '') +
      '<tr><td>Booked</td><td class="num">' + M.hoursUsed(id) + 'h</td></tr>' +
      '<tr><td><b>Left</b></td><td class="num"><b>' + M.hoursLeft(id) + 'h</b></td></tr>' +
      '</tbody></table>' +
      '<h3>Ask for a week</h3><div class="askrow">' +
      weeksFree.map(function (w) {
        return '<button class="mini" data-ask="' + id + ':' + w + '">Wk ' + M.weekInfo(w).label +
          ' <span class="muted">' + (M.slotsOn(w) - M.leaveUsed(w)) + ' free</span></button>';
      }).join("") + '</div>' +
      '<p class="muted">' + (S.role === "manager"
        ? "As manager these go straight on, over the slot count if you say so."
        : "These go to the manager as a request.") + '</p>' +
      '</div></aside></div>';
  }

  /* ---- render ----------------------------------------------------------- */
  function render() {
    renderBar();
    const v = S.view;
    el("main").innerHTML =
      v === "week" ? weekView() :
      v === "month" ? monthView() :
      v === "year" ? yearView() : staffView();
    if (S.toast) {
      const t = document.createElement("div");
      t.className = "toast" + (S.toast.bad ? " bad" : "");
      t.textContent = S.toast.text;
      document.body.appendChild(t);
      setTimeout(function () { t.remove(); }, 2600);
      S.toast = null;
    }
  }

  function toast(text, bad) { S.toast = { text: text, bad: bad }; }

  /* ---- events ----------------------------------------------------------- */
  function selectedSlot() {
    return M.slotsFor(S.weekIndex).filter(function (s) { return s.key === S.selected; })[0];
  }

  document.addEventListener("click", function (e) {
    const t = e.target.closest("button, td[data-slot], tr[data-slot], td[data-leave]");
    if (!t) return;
    const d = t.dataset;

    if (d.view) { S.view = d.view; M.emit(); return; }
    if (d.role) { S.role = d.role; if (d.role === "staff" && !S.viewingStaffId) S.viewingStaffId = D.STAFF[0].id; M.emit(); return; }
    if (d.week) { S.weekIndex = Math.max(0, S.weekIndex + (+d.week)); S.selected = null; M.emit(); return; }
    if (d.month) {
      S.monthAnchor = new Date(S.monthAnchor.getFullYear(), S.monthAnchor.getMonth() + (+d.month), 1);
      M.emit(); return;
    }
    if (d.goweek) { S.weekIndex = +d.goweek; S.view = "week"; S.selected = null; M.emit(); return; }
    if (d.ymode) { S.yearMode = d.ymode; M.emit(); return; }
    if (d.slot) { S.selected = d.slot; M.emit(); return; }

    if (d.book) {
      const slot = selectedSlot();
      const c = M.assess(D.BY_ID[d.book], slot);
      M.book(slot.key, d.book, c ? c.reason : "Cover");
      toast(nameOf(d.book) + " booked on " + slot.duty + ".");
      return;
    }
    if (d.act) {
      const slot = selectedSlot();
      if (d.act === "offer") {
        if (!M.offerDown(slot)) toast("No own staff available for that slot.", true);
        return;
      }
      if (d.act === "yes" || d.act === "no") { M.answerOffer(slot, d.act); return; }
      if (d.act === "unbook") { M.unbook(slot.key); return; }
      if (d.act === "off-al" || d.act === "off-sick") {
        M.markOff(M.slotState(slot).staffId, slot.weekIndex, slot.day, d.act === "off-al" ? "A/L" : "Sick");
        return;
      }
    }
    if (d.ask) {
      const p = d.ask.split(":");
      const r = M.requestLeave(p[0], +p[1], S.role === "manager");
      if (!r.ok) toast(r.why, true);
      else toast(S.role === "manager" ? "Leave booked." : "Request sent to the manager.");
      M.emit();
      return;
    }
    if (d.appr) {
      const p = d.appr.split(":");
      M.approveLeave(p[0], +p[1], p[2] === "y");
      return;
    }
    if (d.leave) {
      const p = d.leave.split(":"), id = p[0], w = +p[1];
      const cur = M.leaveOf(id).weeks[w];
      if (cur) { M.cancelLeave(id, w); return; }
      const r = M.requestLeave(id, w, S.role === "manager");
      if (!r.ok) toast(r.why, true);
      else if (r.warn) toast(r.warn, true);
      M.emit();
    }
  });

  document.addEventListener("change", function (e) {
    if (e.target.id === "whosel") { S.viewingStaffId = e.target.value; M.emit(); }
  });

  document.addEventListener("keydown", function (e) {
    if (S.view !== "week") return;
    if (e.key === "ArrowLeft" && e.altKey) { S.weekIndex = Math.max(0, S.weekIndex - 1); M.emit(); }
    if (e.key === "ArrowRight" && e.altKey) { S.weekIndex++; M.emit(); }
  });

  S.monthAnchor = M.mondayOf(S.weekIndex);
  M.subscribe(render);
  render();
  G.UI = { render: render };
})(window);
