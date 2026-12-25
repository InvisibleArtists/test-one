/* Cover Desk: office data. All names are invented. Duty codes mirror the real sheets. */
(function (G) {
  "use strict";

  // Monday 6 April 2026, start of the 2026/27 leave year.
  const EPOCH = new Date(2026, 3, 6);
  // Their sheets label the week starting 09/11/2026 as WEEK 33, which is epoch week 31.
  const LABEL_OFFSET = 2;

  const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const DAYS_LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  const GROUPS = [
    { n: 1, duties: ["T1", "T16", "T21/T27", "T26"] },
    { n: 2, duties: ["T23", "T51", "T28", "T73"] },
    { n: 3, duties: ["T15", "T33", "T7/39", "T30"] },
    { n: 4, duties: ["T13", "T6/T25", "T37", "T38"] },
    { n: 5, duties: ["T58", "T36/T42", "T45", "T46/T47"] },
    { n: 6, duties: ["T55", "T57", "T49/50", "Z16"] },
    { n: 7, duties: ["R25", "R17", "R10", "R12"] },
    { n: 8, duties: ["R1", "R2", "R7", "R8"] },
    { n: 9, duties: ["R13", "R20", "R16", "R18"] }
  ];

  const VACANT = "Z16";
  const FIXED_DAY = ["T11", "T60", "PHG 3", "PHG 4"];
  const OWN_DUTY = ["BOOKROOM", "PHG 1", "PHG 2"];
  const SA_DUTIES = ["T8", "PACKETS", "T2", "T5/T53", "T9/17", "T24/52", "T34", "T61",
                     "T14", "T32", "T63", "R3", "R4", "R5", "R11", "R19"];

  const FIRST = ["Aisling","Marcus","Priya","Callum","Hattie","Imran","Sian","Tobias","Renee","Gareth",
    "Leona","Dev","Fergus","Agnieszka","Winston","Joss","Mina","Elliot","Bryony","Kwame",
    "Orla","Rafael","Tamsin","Nadia","Oscar","Bridget","Yusuf","Martha","Declan","Ines",
    "Rory","Celeste","Haroon","Delia","Niamh","Patrick","Zofia","Ade","Lorna","Theo",
    "Mabel","Jonas","Sadia","Curtis","Verity","Omar","Rosalind","Felix","Ayesha","Grant",
    "Petra","Dominic","Keziah","Alfie","Noor","Trevor","Esme","Rashid","Marguerite","Len",
    "Thandie","Bruno","Harriet","Kofi","Juno","Stefan","Maeve","Idris","Clara","Gus",
    "Soraya","Milo","Beatrix","Aziz","Phoebe","Ronan","Ingrid","Samir","Dorothy","Luca",
    "Fay","Hugo","Anneka","Jamal","Rowan","Elspeth","Casimir","Nia"];

  const LAST = ["Whitlow","Oyelaran","Nandakumar","Reeve","Brennan","Qureshi","Maddox","Lindqvist","Okafor","Pym",
    "Castell","Marwaha","Tully","Wrona","Achebe","Hartley","Farouk","Varga","Sato","Addo",
    "Devlin","Brito","Yeo","Halloran","Pemberton","Nkemelu","Danforth","Vasquez","Ironside","Kowalczyk",
    "Blight","Mendoza","Rashford","Oakley","Siverts","Agboola","Thwaite","Dunmore","Petrelli","Garrick",
    "Mbeki","Lassiter","Holroyd","Vance","Cardew","Ferreira","Strand","Opoku","Bellweather","Tandy",
    "Novak","Eastleigh","Rutherford","Chaudhry","Vinter","Molyneux","Appiah","Shackleton","Duarte","Pennick",
    "Larkhall","Osei","Winterbourne","Rajan","Calloway","Brightwell","Nkosi","Tarrant","Esposito","Marchetti",
    "Quigley","Addison","Bergström","Fakhoury","Lymington","Ocansey","Drummond","Haverford","Sinclair","Attwood",
    "Rankin","Delacroix","Mwangi","Prentice","Hollis","Zielinski","Fenwick","Baptiste"];

  let nameIx = 0;
  function nextName() {
    const f = FIRST[nameIx % FIRST.length];
    const l = LAST[(nameIx * 7 + 3) % LAST.length];
    nameIx++;
    return f + " " + l;
  }

  const FULL_WEEK = 37;
  const SHIFT = FULL_WEEK / 5; // 7.4

  // Annual leave entitlement in hours: weeks of leave + bank holidays, pro rata.
  function entitlement(weeklyHours, years) {
    const weeks = years >= 20 ? 6 : years >= 10 ? 5.4 : 5;
    const bankHolidays = 8 * (weeklyHours / 5);
    return Math.round((weeks * weeklyHours + bankHolidays) * 10) / 10;
  }

  const STAFF = [];
  let sid = 0;
  function add(o) {
    const years = (sid * 3) % 27;
    const hours = o.hours == null ? FULL_WEEK : o.hours;
    const s = Object.assign({
      id: "s" + sid,
      name: nextName(),
      hours: hours,
      years: years,
      driver: false,
      knows: [],
      flag: null,
      entitlement: entitlement(hours, years),
      carried: sid % 6 === 0 ? 7.4 : 0
    }, o);
    s.hours = hours;
    STAFF.push(s);
    sid++;
    return s;
  }

  // Nine groups of five: four duty holders plus one named Rest Day Cover.
  GROUPS.forEach(function (g, gi) {
    g.holders = [];
    g.duties.forEach(function (duty, i) {
      if (duty === VACANT) { g.holders.push(null); return; }
      const s = add({
        type: "core", group: gi, slotIx: i, duty: duty,
        driver: duty[0] === "R" || i % 3 === 0,
        knows: [duty, g.duties[(i + 1) % 4]]
      });
      g.holders.push(s.id);
    });
    const rdc = add({
      type: "rdc", group: gi, slotIx: 4, duty: "RDC " + g.n,
      driver: g.duties[0][0] === "R" || gi % 2 === 0,
      knows: g.duties.slice(),
      flag: gi === 3 ? "REHAB" : null
    });
    g.rdc = rdc.id;
  });

  FIXED_DAY.forEach(function (d) {
    add({ type: "fixed", duty: d, knows: [d], driver: d.indexOf("PHG") === 0 });
  });
  OWN_DUTY.forEach(function (d) {
    add({ type: "fixed", duty: d, knows: [d] });
  });

  // The SA block: each already holds a duty and works extra days on top.
  SA_DUTIES.forEach(function (d, i) {
    add({
      type: "sa", duty: d, knows: [d, SA_DUTIES[(i + 5) % SA_DUTIES.length]],
      driver: d[0] === "R" || i % 4 === 0,
      flag: i === 7 ? "CWU" : null
    });
  });

  // Reserves, each on their own pattern.
  const RESERVE_PATTERNS = [
    { pattern: "Full time", hours: 37, days: [0, 1, 2, 3, 4, 5] },
    { pattern: "Full time", hours: 37, days: [0, 1, 2, 3, 4, 5] },
    { pattern: "Full time", hours: 37, days: [0, 1, 2, 3, 4, 5] },
    { pattern: "LTS", hours: 37, days: [], flag: "LTS" },
    { pattern: "30HRS", hours: 30, days: [0, 1, 2, 3, 4] },
    { pattern: "30HRS", hours: 30, days: [0, 1, 2, 3, 5] },
    { pattern: "MON-FRI 25HRS", hours: 25, days: [0, 1, 2, 3, 4] },
    { pattern: "SAT 8HRS", hours: 8, days: [5] },
    { pattern: "8HRS", hours: 8, days: [5] },
    { pattern: "30HRS TUES RD", hours: 30, days: [0, 2, 3, 4, 5] },
    { pattern: "4 DAY WEEK 27.5HRS", hours: 27.5, days: [0, 1, 3, 4] },
    { pattern: "SAT 8HRS", hours: 8, days: [5] },
    { pattern: "WEDS-SAT", hours: 30, days: [2, 3, 4, 5] },
    { pattern: "WEDS-SAT", hours: 30, days: [2, 3, 4, 5] }
  ];
  const ALL_DUTIES = [];
  GROUPS.forEach(function (g) { g.duties.forEach(function (d) { ALL_DUTIES.push(d); }); });

  RESERVE_PATTERNS.forEach(function (p, i) {
    add({
      type: p.hours >= 37 ? "reserve" : "parttime",
      duty: "RES", pattern: p.pattern, hours: p.hours, days: p.days,
      flag: p.flag || null,
      driver: i % 2 === 0,
      knows: [ALL_DUTIES[(i * 5) % ALL_DUTIES.length], ALL_DUTIES[(i * 5 + 11) % ALL_DUTIES.length]]
    });
  });

  // Casual and agency: last in the order, never messaged.
  for (let i = 0; i < 4; i++) {
    add({
      type: i < 2 ? "casual" : "agency", duty: i < 2 ? "CAS" : "AGY",
      hours: 0, days: [0, 1, 2, 3, 4, 5], driver: i % 2 === 0,
      knows: i === 0 ? [ALL_DUTIES[3]] : []
    });
  }

  const BY_ID = {};
  STAFF.forEach(function (s) { BY_ID[s.id] = s; });

  G.DATA = {
    EPOCH: EPOCH, LABEL_OFFSET: LABEL_OFFSET,
    DAYS: DAYS, DAYS_LONG: DAYS_LONG,
    GROUPS: GROUPS, VACANT: VACANT,
    FIXED_DAY: FIXED_DAY, OWN_DUTY: OWN_DUTY, SA_DUTIES: SA_DUTIES,
    STAFF: STAFF, BY_ID: BY_ID,
    FULL_WEEK: FULL_WEEK, SHIFT: SHIFT,
    TYPE_LABEL: {
      core: "Duty holder", rdc: "Rest day cover", fixed: "Fixed duty", sa: "Scheduled attendance",
      reserve: "Reserve", parttime: "Part time", casual: "Casual", agency: "Agency"
    }
  };
})(window);
