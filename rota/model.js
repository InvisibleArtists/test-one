/* Cover Desk: the model. Slots, bookings, leave, and the cover order. */
(function (G) {
  "use strict";
  const D = G.DATA;

  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const DEFAULT_LEAVE_SLOTS = 13;
  const SUMMER_LEAVE_SLOTS = 18;
  const LEAVE_YEAR_WEEKS = 52;

  function addDays(d, n) { const x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  function mondayOf(weekIndex) { return addDays(D.EPOCH, weekIndex * 7); }
  function dateOf(weekIndex, day) { return addDays(D.EPOCH, weekIndex * 7 + day); }
  function fmt(d) { return d.getDate() + " " + MONTHS[d.getMonth()]; }
  function fmtFull(d) {
    return String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear();
  }
  function dateKey(d) { return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }

  // Their WEEK 33 (w/c 09/11/2026) is RW 2. Everything else follows from that.
  function weekInfo(weekIndex) {
    const label = weekIndex + D.LABEL_OFFSET;
    const rwIx = (((label - 33) % 5) + 5) % 5;
    return {
      index: weekIndex,
      label: label,
      rw: ((rwIx + 1) % 5) + 1,
      cycle: rwIx,
      monday: mondayOf(weekIndex),
      wc: fmtFull(mondayOf(weekIndex))
    };
  }

  // Summer weeks get extra leave slots, as the planning guide describes.
  function leaveSlotsFor(weekIndex) {
    const m = mondayOf(weekIndex).getMonth();
    return (m === 6 || m === 7) ? SUMMER_LEAVE_SLOTS : DEFAULT_LEAVE_SLOTS;
  }

  /* --- the rota pattern ---------------------------------------------------
     Within a group of five, each person takes one weekday rest day, one each
     across Mon to Fri, rotating on the five week cycle. On Saturday the four
     duties pair into two slots plus a D2D, so three of the five work and two
     are off. ---------------------------------------------------------------- */
  function restDay(slotIx, cycle) { return (slotIx + cycle) % 5; }
  function worksSaturday(slotIx, cycle) { return ((slotIx + 2 * cycle) % 5) < 3; }
  function saturdayPairs(duties) {
    return [duties[0] + " + " + duties[1], duties[2] + " + " + duties[3]];
  }

  function slotKey(duty, weekIndex, day) { return duty + "|" + weekIndex + "|" + day; }

  /* --- state -------------------------------------------------------------- */
  const state = {
    view: "week",
    role: "manager",
    weekIndex: 31,            // their WEEK 33
    monthAnchor: null,        // set at init
    yearMode: "capacity",
    viewingStaffId: null,
    selected: null,           // slotKey
    cover: {},                // slotKey -> { staffId, reason }
    offers: {},               // slotKey -> { queue, ix, status, log }
    leave: {},                // staffId -> { weeks: {weekIndex: 'booked'|'pending'}, days: {dateKey: true} }
    sick: {},                 // staffId -> { dateKey: true }
    slotsOverride: {},        // weekIndex -> leave slot count
    interest: {},             // slotKey -> [staffId]  (names down, manager still confirms)
    avail: {},                // staffId -> { weekIndex: [days up for extra] }
    prefs: {},                // staffId -> { channel: 'whatsapp' | 'sms' | 'portal' }
    inbox: {},                // staffId -> [{ at, dir, channel, text, slotKey, actions }]
    clock: 9 * 60 + 30,       // simulated time of day, shared by offers and messages
    toast: null
  };

  const listeners = new Set();
  function emit() { listeners.forEach(function (f) { f(); }); }
  function subscribe(f) { listeners.add(f); return function () { listeners.delete(f); }; }

  function leaveOf(id) {
    if (!state.leave[id]) state.leave[id] = { weeks: {}, days: {} };
    return state.leave[id];
  }

  function onLeave(id, weekIndex, day) {
    const l = leaveOf(id);
    if (l.weeks[weekIndex] === "booked") return "A/L";
    if (day != null && l.days[dateKey(dateOf(weekIndex, day))]) return "A/L";
    return null;
  }
  function isSick(id, weekIndex, day) {
    const s = state.sick[id];
    return !!(s && s[dateKey(dateOf(weekIndex, day))]);
  }
  function absence(id, weekIndex, day) {
    const st = D.BY_ID[id];
    if (st && st.flag === "LTS") return "LTS";
    if (isSick(id, weekIndex, day)) return "Sick";
    return onLeave(id, weekIndex, day);
  }

  /* --- building a week ---------------------------------------------------- */
  function buildWeek(weekIndex) {
    const info = weekInfo(weekIndex);
    const slots = [];

    D.GROUPS.forEach(function (g, gi) {
      const pairs = saturdayPairs(g.duties);
      for (let day = 0; day < 6; day++) {
        if (day < 5) {
          g.duties.forEach(function (duty, i) {
            const holder = g.holders[i];
            const vacant = duty === D.VACANT;
            let scheduled = null;
            if (!vacant && restDay(i, info.cycle) !== day) scheduled = holder;
            else if (!vacant) scheduled = null; // holder on rest day
            // the group's RDC steps in when a holder is on their rest day
            let rdcCovers = false;
            if (!vacant && restDay(i, info.cycle) === day && restDay(4, info.cycle) !== day) {
              scheduled = g.rdc; rdcCovers = true;
            }
            slots.push({
              key: slotKey(duty, weekIndex, day), duty: duty, group: gi, day: day,
              weekIndex: weekIndex, vacant: vacant, scheduled: scheduled, rdcCovers: rdcCovers,
              driver: duty[0] === "R", hours: D.SHIFT, kind: "duty"
            });
          });
        } else {
          // Saturday: paired duties plus a D2D, worked by three of the five.
          const satWorkers = [0, 1, 2, 3, 4].filter(function (i) { return worksSaturday(i, info.cycle); });
          pairs.forEach(function (pair, pi) {
            const who = satWorkers[pi] == null ? null : (satWorkers[pi] === 4 ? g.rdc : g.holders[satWorkers[pi]]);
            slots.push({
              key: slotKey(pair, weekIndex, 5), duty: pair, group: gi, day: 5,
              weekIndex: weekIndex, vacant: pair.indexOf(D.VACANT) >= 0, scheduled: who,
              driver: pair[0] === "R", hours: D.SHIFT, kind: "duty", paired: true
            });
          });
          const third = satWorkers[2];
          const d2dWho = third == null ? null : (third === 4 ? g.rdc : g.holders[third]);
          slots.push({
            key: slotKey("D2D-" + g.n, weekIndex, 5), duty: "D2D", group: gi, day: 5,
            weekIndex: weekIndex, vacant: false, scheduled: d2dWho,
            driver: false, hours: D.SHIFT, kind: "d2d"
          });
        }
      }
    });

    // Fixed day duties, own duties and the SA block.
    D.STAFF.filter(function (s) { return s.type === "fixed"; }).forEach(function (s) {
      for (let day = 0; day < 6; day++) {
        if (day === 5 && s.duty.indexOf("PHG") !== 0) continue;
        slots.push({
          key: slotKey(s.duty, weekIndex, day), duty: s.duty, group: null, day: day,
          weekIndex: weekIndex, vacant: false, scheduled: s.id, driver: false,
          hours: D.SHIFT, kind: "fixed"
        });
      }
    });

    return slots;
  }

  const weekCache = {};
  function slotsFor(weekIndex) {
    if (!weekCache[weekIndex]) weekCache[weekIndex] = buildWeek(weekIndex);
    return weekCache[weekIndex];
  }

  /* --- slot state --------------------------------------------------------- */
  function slotState(slot) {
    const booked = state.cover[slot.key];
    if (booked) return { type: "covered", staffId: booked.staffId, reason: booked.reason, off: slot.scheduled };
    const offer = state.offers[slot.key];
    if (offer && offer.status === "waiting") {
      return { type: "offered", asked: offer.queue[offer.ix].staffId, off: slot.scheduled };
    }
    if (slot.vacant) return { type: "open", reason: "VACANT" };
    if (!slot.scheduled) return { type: "rest" };
    const a = absence(slot.scheduled, slot.weekIndex, slot.day);
    if (a) return { type: "open", off: slot.scheduled, reason: a };
    return { type: "booked", staffId: slot.scheduled, rdc: slot.rdcCovers };
  }

  function openSlots(weekIndex) {
    return slotsFor(weekIndex).filter(function (s) {
      const st = slotState(s);
      return st.type === "open" || st.type === "offered";
    });
  }

  /* --- availability and the cover order ------------------------------------
     Overtime and scheduled attendance come before casual and agency, which is
     the order agreed nationally rather than a preference of ours. ----------- */
  function worksDay(s, day) {
    if (s.days) return s.days.indexOf(day) >= 0;
    return true;
  }

  function hoursBooked(id, weekIndex) {
    let n = 0;
    Object.keys(state.cover).forEach(function (k) {
      if (state.cover[k].staffId !== id) return;
      if (k.split("|")[1] !== String(weekIndex)) return;
      n += D.SHIFT;
    });
    return n;
  }

  function committedHours(s, weekIndex) {
    if (s.type === "core" || s.type === "rdc" || s.type === "fixed" || s.type === "sa") {
      return D.FULL_WEEK + hoursBooked(s.id, weekIndex);
    }
    return hoursBooked(s.id, weekIndex);
  }

  function busyOn(id, weekIndex, day) {
    // already covering something that day
    const hit = Object.keys(state.cover).some(function (k) {
      const p = k.split("|");
      return state.cover[k].staffId === id && p[1] === String(weekIndex) && p[2] === String(day);
    });
    if (hit) return true;
    // or waiting on an offer that day
    return Object.keys(state.offers).some(function (k) {
      const o = state.offers[k], p = k.split("|");
      return o.status === "waiting" && o.queue[o.ix].staffId === id &&
             p[1] === String(weekIndex) && p[2] === String(day);
    });
  }

  function ownDutyThatDay(s, weekIndex, day) {
    if (s.type !== "core" && s.type !== "rdc") return false;
    const g = D.GROUPS[s.group];
    if (!g) return false;
    const info = weekInfo(weekIndex);
    if (day === 5) return worksSaturday(s.slotIx, info.cycle);
    return restDay(s.slotIx, info.cycle) !== day;
  }

  const TIERS = {
    1: "Already in and paid",
    2: "Part overtime",
    3: "Overtime",
    4: "Casual and agency"
  };

  function assess(s, slot) {
    const wi = slot.weekIndex, day = slot.day;
    if (s.flag === "LTS") return null;
    if (absence(s.id, wi, day)) return null;
    if (busyOn(s.id, wi, day)) return null;
    if (slot.scheduled === s.id) return null;

    let tier, extra = 0, reason, note;

    if (s.type === "core" || s.type === "rdc" || s.type === "fixed") {
      if (ownDutyThatDay(s, wi, day)) return null;        // already on their own duty
      tier = 3; extra = D.SHIFT; reason = "Overtime";
      note = "On a rest day, so this would be overtime.";
      if (s.type === "rdc") { tier = 1; extra = 0; reason = "RDC cover";
        note = "Rest day cover for group " + D.GROUPS[s.group].n + ", in and paid already."; }
    } else if (s.type === "sa") {
      tier = 1; extra = 0; reason = "Scheduled attendance";
      note = "Scheduled attendance, agreed in advance.";
    } else if (s.type === "casual" || s.type === "agency") {
      if (!worksDay(s, day)) return null;
      tier = 4; reason = s.type === "agency" ? "Agency" : "Casual";
      note = s.type === "agency" ? "Agency booking." : "Casual worker.";
    } else {
      if (!worksDay(s, day)) return null;
      const used = committedHours(s, wi);
      extra = Math.max(0, used + D.SHIFT - s.hours) - Math.max(0, used - s.hours);
      tier = extra < 0.05 ? 1 : extra < D.SHIFT - 0.05 ? 2 : 3;
      reason = extra < 0.05 ? "Reserve" : "Overtime";
      note = round(used) + " of " + s.hours + " contracted hours used this week.";
    }

    if (slot.driver && !s.driver) return { staffId: s.id, excluded: "Not a driver" };

    const knows = s.knows.indexOf(slot.duty) >= 0 ||
                  slot.duty.split(/[\/+ ]+/).some(function (d) { return d && s.knows.indexOf(d) >= 0; });
    const keen = namesDown(slot.key).indexOf(s.id) >= 0;
    const up = upForExtra(s.id, wi, day);      // true, false, or null when they have not said
    let score = (knows ? 120 : 0) - extra * 4 - overtimeThisWeek(s, wi) * 2;
    if (keen) score += 150;
    if (extra > 0.05 && up === true) score += 40;
    if (extra > 0.05 && up === false) { score -= 300; note += " Said they are not up for extra that day."; }
    return { staffId: s.id, tier: tier, extra: extra, knows: knows, reason: reason, note: note, score: score, keen: keen, up: up };
  }

  function overtimeThisWeek(s, weekIndex) {
    if (s.type === "casual" || s.type === "agency") return 0;
    return Math.max(0, committedHours(s, weekIndex) - (s.hours || D.FULL_WEEK));
  }

  function rankCandidates(slot) {
    const all = D.STAFF.map(function (s) { return assess(s, slot); }).filter(Boolean);
    return {
      list: all.filter(function (c) { return !c.excluded; })
               // The agreed order is strict: a tier is never jumped. Inside a tier,
               // names down, knowing the duty and least overtime decide.
               .sort(function (a, b) { return a.tier - b.tier || b.score - a.score; }),
      excluded: all.filter(function (c) { return c.excluded; })
    };
  }

  /* --- actions ------------------------------------------------------------ */
  function round(n) { return Math.round(n * 10) / 10; }

  function book(key, staffId, reason, extra) {
    state.cover[key] = { staffId: staffId, reason: reason || "Cover", extra: extra || 0 };
    const slot = slotByKey(key);
    if (slot) afterBooking(slot, staffId);
    delete state.offers[key];
    emit();
  }
  function unbook(key) { delete state.cover[key]; delete state.offers[key]; emit(); }

  function offerDown(slot) {
    const ranked = rankCandidates(slot).list
      .filter(function (c) { return c.tier < 4; })
      .map(function (c) { return { staffId: c.staffId, extra: c.extra, reason: c.reason }; });
    if (!ranked.length) return false;
    state.offers[slot.key] = { queue: ranked, ix: 0, status: "waiting", log: [] };
    state.offers[slot.key].askedAt = tick();
    sendOffer(slot);
    emit();
    return true;
  }

  // Simulated clock for the offer trail: first ask at 09:30, fifteen minutes a reply.
  function clockText(mins) {
    return String(Math.floor(mins / 60)).padStart(2, "0") + ":" + String(mins % 60).padStart(2, "0");
  }

  function cancelOffer(slot) { delete state.offers[slot.key]; emit(); }

  function answerOffer(slot, answer) {
    const o = state.offers[slot.key];
    if (!o || o.status !== "waiting") return;
    const cur = o.queue[o.ix];
    o.log.push({ staffId: cur.staffId, answer: answer, at: o.askedAt });
    if (answer === "noreply") state.clock = Math.max(state.clock, o.askedAt + 15);
    if (answer === "yes") {
      o.status = "accepted";
      state.cover[slot.key] = { staffId: cur.staffId, reason: cur.reason, extra: cur.extra || 0 };
      afterBooking(slot, cur.staffId);
      emit();
      return;
    }
    o.askedAt = state.clock + 3;
    o.status = "advancing";   // so this slot's own offer does not count the next person as busy
    do { o.ix++; } while (o.ix < o.queue.length && !assess(D.BY_ID[o.queue[o.ix].staffId], slot));
    o.status = o.ix < o.queue.length ? "waiting" : "exhausted";
    if (o.status === "waiting") sendOffer(slot);
    emit();
  }

  function markOff(staffId, weekIndex, day, kind) {
    if (kind === "Sick") {
      if (!state.sick[staffId]) state.sick[staffId] = {};
      state.sick[staffId][dateKey(dateOf(weekIndex, day))] = true;
    } else {
      leaveOf(staffId).days[dateKey(dateOf(weekIndex, day))] = true;
    }
    releaseBookings(staffId, weekIndex, day);
    emit();
  }

  function markBackWeek(staffId, weekIndex) {
    for (let d = 0; d < 6; d++) {
      const dk = dateKey(dateOf(weekIndex, d));
      if (state.sick[staffId]) delete state.sick[staffId][dk];
      delete leaveOf(staffId).days[dk];
    }
    if (leaveOf(staffId).weeks[weekIndex] === "booked") delete leaveOf(staffId).weeks[weekIndex];
    emit();
  }

  function markBack(staffId, weekIndex, day) {
    const dk = dateKey(dateOf(weekIndex, day));
    if (state.sick[staffId]) delete state.sick[staffId][dk];
    delete leaveOf(staffId).days[dk];
    emit();
  }

  function releaseBookings(staffId, weekIndex, day) {
    Object.keys(state.cover).forEach(function (k) {
      const p = k.split("|");
      if (state.cover[k].staffId !== staffId) return;
      if (p[1] !== String(weekIndex)) return;
      if (day != null && p[2] !== String(day)) return;
      delete state.cover[k];
    });
  }

  /* --- annual leave ------------------------------------------------------- */
  function slotsOn(weekIndex) {
    return state.slotsOverride[weekIndex] != null ? state.slotsOverride[weekIndex] : leaveSlotsFor(weekIndex);
  }
  function leaveUsed(weekIndex) {
    let n = 0;
    Object.keys(state.leave).forEach(function (id) {
      if (state.leave[id].weeks[weekIndex] === "booked") n++;
    });
    return n;
  }
  function leavePending(weekIndex) {
    let n = 0;
    Object.keys(state.leave).forEach(function (id) {
      if (state.leave[id].weeks[weekIndex] === "pending") n++;
    });
    return n;
  }
  function weekFull(weekIndex) { return leaveUsed(weekIndex) >= slotsOn(weekIndex); }

  function hoursUsed(staffId) {
    const s = D.BY_ID[staffId], l = leaveOf(staffId);
    const weekly = s.hours || D.FULL_WEEK;
    const daily = weekly / (s.days ? s.days.length : 5);
    let n = Object.keys(l.weeks).filter(function (w) { return l.weeks[w] === "booked"; }).length * weekly;
    n += Object.keys(l.days).length * daily;
    return round(n);
  }
  function hoursLeft(staffId) {
    const s = D.BY_ID[staffId];
    return round(s.entitlement + (s.carried || 0) - hoursUsed(staffId));
  }

  function requestLeave(staffId, weekIndex, auto) {
    const s = D.BY_ID[staffId];
    const weekly = s.hours || D.FULL_WEEK;
    if (hoursLeft(staffId) < weekly) return { ok: false, why: "Not enough leave left: " + hoursLeft(staffId) + " hours remaining." };
    if (leaveOf(staffId).weeks[weekIndex]) return { ok: false, why: "Already booked or requested for that week." };
    if (weekFull(weekIndex) && auto) return { ok: false, why: "That week is full: " + leaveUsed(weekIndex) + " of " + slotsOn(weekIndex) + " slots taken." };
    leaveOf(staffId).weeks[weekIndex] = auto ? "booked" : "pending";
    if (auto) releaseBookings(staffId, weekIndex, null);
    emit();
    return { ok: true, warn: weekFull(weekIndex) ? "That week is now over its slot count." : null };
  }

  function approveLeave(staffId, weekIndex, yes) {
    const wk = weekInfo(weekIndex);
    send(staffId, yes
      ? "Your annual leave for week " + wk.label + " (w/c " + fmt(wk.monday) + ") is approved."
      : "Sorry, your leave request for week " + wk.label + " (w/c " + fmt(wk.monday) + ") was declined. Have a word with your manager.");
    if (yes) {
      leaveOf(staffId).weeks[weekIndex] = "booked";
      releaseBookings(staffId, weekIndex, null);
    } else {
      delete leaveOf(staffId).weeks[weekIndex];
    }
    emit();
  }

  function cancelLeave(staffId, weekIndex) { delete leaveOf(staffId).weeks[weekIndex]; emit(); }

  function pendingRequests() {
    const out = [];
    Object.keys(state.leave).forEach(function (id) {
      Object.keys(state.leave[id].weeks).forEach(function (w) {
        if (state.leave[id].weeks[w] === "pending") out.push({ staffId: id, weekIndex: +w });
      });
    });
    return out.sort(function (a, b) { return a.weekIndex - b.weekIndex; });
  }

  function reserveCheck() {
    const pool = D.STAFF.filter(function (s) {
      return (s.type === "reserve" || s.type === "parttime") && s.flag !== "LTS";
    }).length;
    const covered = D.STAFF.filter(function (s) {
      return s.type === "core" || s.type === "rdc" || s.type === "sa" || s.type === "fixed";
    }).length;
    const needed = Math.ceil(covered / 6);
    return { pool: pool, needed: needed, ok: pool >= needed };
  }

  /* --- staff side: names down, availability, channels, messages ----------- */
  function slotByKey(key) {
    const wi = +key.split("|")[1];
    return slotsFor(wi).filter(function (s) { return s.key === key; })[0];
  }
  function namesDown(key) { return state.interest[key] || []; }
  function putNameDown(staffId, key) {
    const list = state.interest[key] || (state.interest[key] = []);
    if (list.indexOf(staffId) < 0) list.push(staffId);
    emit();
  }
  function takeNameOff(staffId, key) {
    state.interest[key] = namesDown(key).filter(function (id) { return id !== staffId; });
    emit();
  }

  function upForExtra(staffId, weekIndex, day) {
    const a = state.avail[staffId];
    if (!a || !a[weekIndex]) return null;
    return a[weekIndex].indexOf(day) >= 0;
  }
  function setAvail(staffId, weekIndex, days) {
    if (!state.avail[staffId]) state.avail[staffId] = {};
    state.avail[staffId][weekIndex] = days.slice().sort();
    emit();
  }
  function availDays(staffId, weekIndex) {
    const a = state.avail[staffId];
    return a && a[weekIndex] ? a[weekIndex] : null;
  }

  const CHANNEL = { whatsapp: "WhatsApp", sms: "SMS", portal: "Portal only" };
  function channelOf(staffId) {
    const p = state.prefs[staffId];
    if (p && p.channel) return p.channel;
    const n = +staffId.slice(1);
    return n % 5 === 0 ? "sms" : n % 7 === 0 ? "portal" : "whatsapp";
  }
  function setChannel(staffId, channel) {
    state.prefs[staffId] = { channel: channel };
    emit();
  }

  function tick() { state.clock += 3; return state.clock; }
  function send(staffId, text, extra) {
    if (!state.inbox[staffId]) state.inbox[staffId] = [];
    const at = extra && extra.at != null ? extra.at : tick();
    state.inbox[staffId].push(Object.assign({ dir: "out", channel: channelOf(staffId), text: text }, extra || {}, { at: at }));
  }
  function inboxOf(staffId) { return state.inbox[staffId] || []; }

  function slotWords(slot) {
    return slot.duty + " on " + DAYS_SHORT[slot.day] + " " + fmt(dateOf(slot.weekIndex, slot.day));
  }
  const DAYS_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  function sendOffer(slot) {
    const o = state.offers[slot.key];
    const cur = o.queue[o.ix];
    const first = D.BY_ID[cur.staffId].name.split(" ")[0];
    const basis = cur.extra > 0.05 ? "It would be overtime, " + round(cur.extra) + " hours." : "It is within your contracted hours.";
    send(cur.staffId, "Hi " + first + ", can you cover duty " + slotWords(slot) + "? " + basis +
      " Reply YES or NO by " + clockText(o.askedAt + 15) + ".", { slotKey: slot.key, actions: ["YES", "NO"], at: o.askedAt });
  }

  function afterBooking(slot, staffId) {
    send(staffId, "You're booked on " + slotWords(slot) + ". Thanks.", { slotKey: slot.key });
    namesDown(slot.key).forEach(function (id) {
      if (id !== staffId) send(id, slotWords(slot) + " has gone to someone else this time. Thanks for putting your name down.", { slotKey: slot.key });
    });
    delete state.interest[slot.key];
  }

  // A reply typed into WhatsApp or SMS. YES and NO answer an offer waiting on them.
  function staffReply(staffId, text) {
    const word = String(text).trim().toUpperCase();
    if (!state.inbox[staffId]) state.inbox[staffId] = [];
    state.inbox[staffId].push({ at: tick(), dir: "in", channel: channelOf(staffId), text: text });
    const waiting = Object.keys(state.offers).filter(function (k) {
      const o = state.offers[k];
      return o.status === "waiting" && o.queue[o.ix].staffId === staffId;
    })[0];
    if (!waiting) { send(staffId, "Thanks. There's nothing waiting on a reply from you just now."); emit(); return null; }
    const slot = slotByKey(waiting);
    if (word === "YES" || word === "Y") { answerOffer(slot, "yes"); return "yes"; }
    if (word === "NO" || word === "N") { send(staffId, "No problem, thanks for letting us know."); answerOffer(slot, "no"); return "no"; }
    send(staffId, "Sorry, reply YES or NO.");
    emit();
    return null;
  }

  // Open slots this person could take, this week and the next few.
  function openFor(staffId, fromWeek, weeks) {
    const s = D.BY_ID[staffId], out = [];
    for (let w = fromWeek; w < Math.min(LEAVE_YEAR_WEEKS, fromWeek + weeks); w++) {
      slotsFor(w).forEach(function (slot) {
        const st = slotState(slot);
        const askedMe = st.type === "offered" && st.asked === staffId;
        if (st.type !== "open" && st.type !== "offered") return;
        const a = assess(s, slot);
        if (!a && !askedMe) return;
        if (a && a.excluded) return;
        out.push({ slot: slot, fit: a, askedMe: askedMe, down: namesDown(slot.key).indexOf(staffId) >= 0 });
      });
    }
    return out;
  }

  function weekStats(weekIndex) {
    const st = { open: 0, offered: 0, covered: 0, overtime: 0, agency: 0, gaps: [] };
    slotsFor(weekIndex).forEach(function (s) {
      const x = slotState(s);
      if (x.type === "open") { st.open++; st.gaps.push({ slot: s, offered: false }); }
      if (x.type === "offered") { st.offered++; st.gaps.push({ slot: s, offered: true }); }
      if (x.type === "covered") {
        st.covered++;
        const who = D.BY_ID[x.staffId];
        if (who.type === "agency" || who.type === "casual") st.agency++;
        st.overtime += state.cover[s.key].extra || 0;
      }
    });
    st.overtime = round(st.overtime);
    return st;
  }

  /* --- demo state ----------------------------------------------------------
     A believable week to open on, and a year of leave already in the book.
     Deterministic, so the reset button always lands in the same place. ----- */
  function rng(seed) { let x = seed; return function () { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; }; }

  function seed() {
    state.cover = {}; state.offers = {}; state.leave = {}; state.sick = {}; state.slotsOverride = {};
    state.selected = null; state.weekIndex = 31; state.view = "week";
    state.monthAnchor = mondayOf(31);
    const r = rng(7);
    const byName = function (first) { return D.STAFF.filter(function (s) { return s.name.indexOf(first + " ") === 0; })[0].id; };
    const quiet = D.STAFF.filter(function (s) { return s.type === "sa" || s.type === "reserve" || s.type === "parttime"; });
    const all = D.STAFF.filter(function (s) { return s.type !== "casual" && s.type !== "agency" && s.flag !== "LTS"; });

    // Leave already booked across the year, kept off the demo weeks' duty holders.
    for (let w = 0; w < LEAVE_YEAR_WEEKS; w++) {
      const pool = (w >= 31 && w <= 34) ? quiet : all;
      const want = Math.min(slotsOn(w), 6 + Math.floor(r() * (slotsOn(w) - 3)));
      let tries = 0;
      while (leaveUsed(w) < want && tries++ < 200) {
        const s = pool[Math.floor(r() * pool.length)];
        if (leaveOf(s.id).weeks[w]) continue;
        if (hoursLeft(s.id) < s.hours * 2) continue;
        leaveOf(s.id).weeks[w] = "booked";
      }
    }

    // The demo week: one holder on leave all week, one off sick two days.
    const marcus = byName("Marcus"), fergus = byName("Fergus");
    leaveOf(marcus).weeks[31] = "booked";
    if (!state.sick[fergus]) state.sick[fergus] = {};
    state.sick[fergus][dateKey(dateOf(31, 1))] = true;
    state.sick[fergus][dateKey(dateOf(31, 2))] = true;

    // Two of Marcus's days already sorted, one by agency, one by a reserve.
    const duty = D.BY_ID[marcus].duty;
    const hisDays = slotsFor(31).filter(function (sl) { return sl.duty === duty && sl.scheduled === marcus; })
      .map(function (sl) { return sl.day; });
    state.cover[slotKey(duty, 31, hisDays[0])] = { staffId: byName("Jamal"), reason: "Agency", extra: 0 };
    state.cover[slotKey(duty, 31, hisDays[1])] = { staffId: byName("Clara"), reason: "Reserve", extra: 0 };

    // Names already down for some of the gaps, and some availability given.
    state.interest = {}; state.avail = {}; state.prefs = {}; state.inbox = {}; state.clock = 9 * 60 + 30;
    const thu = slotsFor(31).filter(function (sl) { return sl.duty === duty && sl.day === hisDays[2]; })[0];
    if (thu) { state.interest[thu.key] = [byName("Gus"), byName("Milo")]; }
    [["Gus", [2, 3, 4]], ["Milo", [3, 4, 5]], ["Soraya", [0, 1]], ["Beatrix", []]].forEach(function (p) {
      const id = byName(p[0]);
      delete leaveOf(id).weeks[31]; delete leaveOf(id).weeks[32];   // in work for the demo weeks
      if (!state.avail[id]) state.avail[id] = {};
      state.avail[id][31] = p[1]; state.avail[id][32] = p[1];
    });

    // A couple of requests waiting on the manager.
    leaveOf(byName("Niamh")).weeks[38] = "pending";
    leaveOf(byName("Kofi")).weeks[44] = "pending";
    leaveOf(byName("Ingrid")).weeks[36] = "pending";
  }

  function reset() { seed(); emit(); }

  G.MODEL = {
    MONTHS: MONTHS, TIERS: TIERS, LEAVE_YEAR_WEEKS: LEAVE_YEAR_WEEKS,
    state: state, subscribe: subscribe, emit: emit,
    addDays: addDays, mondayOf: mondayOf, dateOf: dateOf, fmt: fmt, fmtFull: fmtFull,
    dateKey: dateKey, weekInfo: weekInfo, round: round,
    restDay: restDay, worksSaturday: worksSaturday,
    slotsFor: slotsFor, slotState: slotState, openSlots: openSlots, slotKey: slotKey,
    rankCandidates: rankCandidates, assess: assess,
    book: book, unbook: unbook, offerDown: offerDown, answerOffer: answerOffer,
    markOff: markOff, markBack: markBack, absence: absence, onLeave: onLeave,
    slotsOn: slotsOn, leaveUsed: leaveUsed, leavePending: leavePending, weekFull: weekFull,
    hoursUsed: hoursUsed, hoursLeft: hoursLeft, leaveOf: leaveOf,
    requestLeave: requestLeave, approveLeave: approveLeave, cancelLeave: cancelLeave,
    pendingRequests: pendingRequests, reserveCheck: reserveCheck,
    weekStats: weekStats, seed: seed, reset: reset, clockText: clockText,
    cancelOffer: cancelOffer, markBackWeek: markBackWeek,
    namesDown: namesDown, putNameDown: putNameDown, takeNameOff: takeNameOff,
    upForExtra: upForExtra, setAvail: setAvail, availDays: availDays,
    CHANNEL: CHANNEL, channelOf: channelOf, setChannel: setChannel,
    inboxOf: inboxOf, staffReply: staffReply, openFor: openFor, slotByKey: slotByKey,
    committedHours: committedHours, overtimeThisWeek: overtimeThisWeek
  };
})(window);
