'use strict';
/* Writes the background music: original easy-listening tunes, as standard
   MIDI files in public/music/, with tracks.json listing them.

   Every tune is made here from a chord chart and a seed, so there is nothing
   to license and the files can be rebuilt byte for byte:

     node tools/make-music.js            write the files
     node tools/make-music.js --check    fail if the files on disk differ

   The telly plays them with public/muzak.js. */
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', 'public', 'music');
const PPQ = 480;
const NOTICE = 'Written for Quizzmass. No rights reserved (CC0 1.0): copy, play and change it freely.';

// General MIDI programmes and drums used here.
const EPIANO = 4, CELESTA = 8, VIBES = 11, MARIMBA = 12, NYLON = 24, BASS = 32, STRINGS = 48, FLUTE = 73;
const KICK = 36, RIM = 37, BRUSH = 38, HAT = 42, PEDAL = 44, RIDE = 51, COWBELL = 56, CONGA_HI = 63, CONGA_LO = 64,
  SHAKER = 70, TRIANGLE = 81, SLEIGH = 83;

const PC = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
const QUALITY = {
  '': [0, 4, 7], m: [0, 3, 7], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10], m7b5: [0, 3, 6, 10], dim7: [0, 3, 6, 9]
};
const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10];

/* ---------- the tunes ---------- */
// Each section is eight bars; "Dm7 G7" in one bar means half a bar each.
const TUNES = [
  { id: 'lift-to-the-third-floor', title: 'Lift to the Third Floor', style: 'bossa', key: 'C', tempo: 134, seed: 11,
    A: 'Cmaj7 | Cmaj7 | Dm7 | G7 | Em7 | A7 | Dm7 | G7',
    B: 'Fmaj7 | Fmaj7 | Em7 | A7 | Dm7 | Dm7 | D7 | G7',
    choruses: [{ lead: VIBES, bridge: FLUTE }, { lead: FLUTE, bridge: VIBES }] },
  { id: 'please-hold', title: 'Please Hold', style: 'ballad', key: 'F', tempo: 88, seed: 23,
    A: 'Fmaj7 | Dm7 | Gm7 | C7 | Fmaj7 | Dm7 | Gm7 C7 | F6',
    B: 'Bbmaj7 | Bbm6 | Am7 | D7 | Gm7 | G7 | Gm7 | C7',
    choruses: [{ lead: FLUTE, bridge: NYLON }] },
  { id: 'lobby-waltz', title: 'Lobby Waltz', style: 'waltz', key: 'G', tempo: 146, beats: 3, seed: 37,
    A: 'Gmaj7 | Em7 | Am7 | D7 | Bm7 | Em7 | Am7 | D7',
    B: 'Cmaj7 | Cm6 | Bm7 | E7 | Am7 | A7 | Am7 | D7',
    choruses: [{ lead: VIBES }, { lead: NYLON, bridge: FLUTE }, { lead: VIBES }] },
  { id: 'sherry-at-six', title: 'Sherry at Six', style: 'chacha', key: 'D', tempo: 118, seed: 41,
    A: 'D6 | Bm7 | Em7 | A7 | D6 | Bm7 | Em7 A7 | D6',
    B: 'Gmaj7 | Gmaj7 | F#m7 | Bm7 | Em7 | Em7 | E7 | A7',
    choruses: [{ lead: MARIMBA, bridge: FLUTE }, { lead: NYLON, bridge: MARIMBA }] },
  { id: 'department-store', title: 'Department Store', style: 'swing', key: 'Bb', tempo: 126, seed: 53,
    A: 'Bb6 | Gm7 | Cm7 | F7 | Dm7 | G7 | Cm7 | F7',
    B: 'D7 | D7 | G7 | G7 | C7 | C7 | F7 | F7',
    choruses: [{ lead: VIBES }, { lead: NYLON, bridge: VIBES }] },
  { id: 'poolside-brochure', title: 'Poolside Brochure', style: 'samba', key: 'Eb', tempo: 152, seed: 67,
    A: 'Ebmaj7 | Cm7 | Abmaj7 | Bb7 | Ebmaj7 | Cm7 | Fm7 Bb7 | Eb6',
    B: 'Abmaj7 | Abmaj7 | Gm7 | Cm7 | Fm7 | Fm7 | Bb7 | Bb7',
    choruses: [{ lead: FLUTE, bridge: MARIMBA }, { lead: VIBES, bridge: FLUTE }] },
  { id: 'quarter-past-eight', title: 'Quarter Past Eight', style: 'bossa', key: 'Am', tempo: 116, seed: 71,
    A: 'Am7 | Am7 | Dm7 | E7 | Am7 | Fmaj7 | Bm7b5 E7 | Am7',
    B: 'Dm7 | G7 | Cmaj7 | Fmaj7 | Bm7b5 | E7 | Am7 | E7',
    choruses: [{ lead: NYLON, bridge: FLUTE }, { lead: VIBES, bridge: NYLON }] },
  { id: 'mince-pies-on-the-mezzanine', title: 'Mince Pies on the Mezzanine', style: 'bossa', key: 'A', tempo: 128, seed: 83,
    festive: true,
    A: 'Amaj7 | F#m7 | Bm7 | E7 | C#m7 | F#7 | Bm7 E7 | A6',
    B: 'Dmaj7 | Dm6 | C#m7 | F#m7 | Bm7 | B7 | Bm7 | E7',
    choruses: [{ lead: CELESTA, bridge: FLUTE }, { lead: VIBES, bridge: CELESTA }] },
  { id: 'snow-on-the-car-park', title: 'Snow on the Car Park', style: 'waltz', key: 'C', tempo: 126, beats: 3, seed: 97,
    festive: true,
    A: 'Cmaj7 | Am7 | Fmaj7 | G7 | Em7 | Am7 | Dm7 | G7',
    B: 'Fmaj7 | Fm6 | Em7 | A7 | Dm7 | D7 | Dm7 | G7',
    choruses: [{ lead: CELESTA }, { lead: FLUTE, bridge: CELESTA }] },
  { id: 'tinsel-trolley', title: 'Tinsel Trolley', style: 'swing', key: 'F', tempo: 138, seed: 109,
    festive: true,
    A: 'F6 | Dm7 | Gm7 | C7 | F6 | Dm7 | Gm7 C7 | F6',
    B: 'Bbmaj7 | Bbmaj7 | Am7 | D7 | Gm7 | Gm7 | G7 | C7',
    choruses: [{ lead: VIBES, bridge: CELESTA }, { lead: CELESTA, bridge: VIBES }] }
];

/* ---------- small helpers ---------- */
function rng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function chord(symbol) {
  const m = /^([A-G][b#]?)(.*)$/.exec(symbol);
  if (!m || !(m[2] in QUALITY)) throw new Error('Unknown chord: ' + symbol);
  const root = PC[m[1]];
  return { symbol, root, pcs: QUALITY[m[2]].map((i) => (root + i) % 12) };
}
// A section's bars: each a list of chords, with the beat each starts on.
function bars(text, beats) {
  return text.split('|').map((bar) => {
    const names = bar.trim().split(/\s+/);
    return names.map((n, i) => Object.assign(chord(n), { from: i * beats / names.length }));
  });
}
function chordAt(bar, beat) {
  let c = bar[0];
  bar.forEach((x) => { if (beat >= x.from - 1e-6) c = x; });
  return c;
}
function scaleOf(key) {
  const minor = /m$/.test(key);
  const root = PC[minor ? key.slice(0, -1) : key];
  return { root, minor, pcs: (minor ? MINOR : MAJOR).map((i) => (root + i) % 12) };
}
// What the tune may sing over a chord: its own notes, and the notes of the
// key that do not rub against them.
function singable(c, scale) {
  const ok = new Set(c.pcs);
  scale.pcs.forEach((pc) => {
    const rubs = c.pcs.some((t) => { const d = (pc - t + 12) % 12; return d === 1 || d === 11; });
    if (!rubs) ok.add(pc);
  });
  return ok;
}
function pitches(set, lo, hi) {
  const out = [];
  for (let p = lo; p <= hi; p++) if (set.has(p % 12)) out.push(p);
  return out;
}
function nearest(list, p) {
  let best = 0;
  list.forEach((x, i) => { if (Math.abs(x - p) < Math.abs(list[best] - p)) best = i; });
  return best;
}
function inWindow(pc, lo) { return lo + ((pc - lo) % 12 + 12) % 12; }

/* ---------- the tune itself ---------- */
// Rhythms for one bar of melody, as [start, length] in beats.
const CELLS = {
  latin: [
    [[0, 1.5], [1.5, 1], [2.5, 1.5]],
    [[0.5, 1], [1.5, 0.5], [2, 1], [3, 1]],
    [[0, 1], [1, 0.5], [1.5, 1.5], [3, 1]],
    [[0, 0.5], [0.5, 1], [1.5, 0.5], [2, 2]],
    [[0, 2], [2.5, 0.5], [3, 1]],
    [[0, 1], [1.5, 0.5], [2, 1], [3.5, 0.5]]
  ],
  swing: [
    [[0, 1], [1, 0.5], [1.5, 1.5], [3, 1]],
    [[0, 0.5], [0.5, 0.5], [1, 1], [2, 2]],
    [[0, 1.5], [1.5, 0.5], [2, 1], [3, 1]],
    [[0.5, 0.5], [1, 1], [2, 0.5], [2.5, 1.5]],
    [[0, 2], [2, 1], [3, 0.5], [3.5, 0.5]]
  ],
  ballad: [
    [[0, 2], [2, 1], [3, 1]],
    [[0, 1.5], [1.5, 0.5], [2, 2]],
    [[0, 1], [1, 1], [2, 2]],
    [[0, 1], [1, 0.5], [1.5, 0.5], [2, 1], [3, 1]],
    [[0, 3], [3, 1]]
  ],
  waltz: [
    [[0, 2], [2, 1]],
    [[0, 1], [1, 1], [2, 1]],
    [[0, 1.5], [1.5, 0.5], [2, 1]],
    [[0, 1], [1, 2]],
    [[0, 1], [1, 0.5], [1.5, 0.5], [2, 1]]
  ]
};
const FEEL = { bossa: 'latin', samba: 'latin', chacha: 'latin', swing: 'swing', ballad: 'ballad', waltz: 'waltz' };

// A two-bar idea: its rhythm, and which way each note moves from the last.
function idea(rand, cells) {
  const out = [];
  for (let b = 0; b < 2; b++) {
    const cell = cells[Math.floor(rand() * cells.length)];
    cell.forEach((n) => {
      const r = rand();
      const step = r < 0.12 ? 0 : r < 0.42 ? 1 : r < 0.72 ? -1 : r < 0.84 ? 2 : r < 0.95 ? -2 : 3;
      out.push({ bar: b, at: n[0], len: n[1], step });
    });
  }
  return out;
}

// The melody for one eight-bar section: idea, answer, idea again, and a
// long note to land on.
function melodyFor(section, t) {
  const rand = rng(t.seed * 1000 + (section.name === 'A' ? 1 : 2));
  const cells = CELLS[FEEL[t.style]];
  const first = idea(rand, cells), answer = idea(rand, cells);
  const beats = t.beats;
  const plan = [];
  [first, answer, first].forEach((part, i) => part.forEach((n) => plan.push(Object.assign({}, n, { bar: n.bar + i * 2 }))));
  const notes = [];
  let p = section.name === 'A' ? 69 : 74;
  plan.forEach((n) => {
    const c = chordAt(section.bars[n.bar], n.at);
    const strong = n.len >= 1.5 || n.at === 0 || (beats === 4 && n.at === 2);
    const pool = pitches(strong ? new Set(c.pcs) : singable(c, t.scale), 60, 83);
    // On the beat the tune moves through the chord, so a step there is already a third or more.
    let step = strong ? Math.sign(n.step) * (Math.abs(n.step) > 2 ? 2 : Math.min(1, Math.abs(n.step))) : n.step;
    // Pulled back towards the middle, so the tune does not climb out of reach.
    if ((p > 77 && step > 0) || (p < 65 && step < 0)) step = -step;
    let i = nearest(pool, p) + step;
    if (i < 0) i = Math.min(pool.length - 1, -i);
    if (i >= pool.length) i = Math.max(0, 2 * (pool.length - 1) - i);
    p = pool[i];
    notes.push({ at: n.bar * beats + n.at, len: n.len, note: p });
  });
  // Bar seven: one long note from the chord, nearest to where the tune was.
  const last = section.bars[6][0];
  const landing = pitches(new Set(last.pcs.slice(0, 3)), 62, 81);
  notes.push({ at: 6 * beats, len: beats === 3 ? 4.5 : 5, note: landing[nearest(landing, p)] });
  return notes;
}

/* ---------- the band ---------- */
function band(t, bar, index, add) {
  const beats = t.beats, at = index * beats, style = t.style;
  const even = index % 2 === 0;
  const swing = (x) => (style === 'swing' && Math.abs(x % 1 - 0.5) < 1e-6 ? x + 0.17 : x);

  // Electric piano: the chord without its root, kept inside one octave so
  // each change moves as little as it can.
  function voicing(c) {
    const pcs = c.pcs.length > 3 ? c.pcs.slice(1) : c.pcs.slice();
    const ninth = (c.root + 2) % 12;
    if (c.pcs.length > 3 && t.scale.pcs.includes(ninth) && !pcs.includes(ninth) &&
        !c.pcs.some((x) => (ninth - x + 12) % 12 === 1 || (ninth - x + 12) % 12 === 11)) pcs.push(ninth);
    return pcs.map((pc) => inWindow(pc, 54)).sort((a, b) => a - b);
  }
  const COMP = {
    bossa: even ? [[0, 1.3], [1.5, 0.9], [3, 0.8]] : [[0.5, 0.9], [2, 1.3], [3.5, 0.5]],
    samba: even ? [[0, 0.8], [1.5, 0.9], [3, 0.8]] : [[0.5, 0.9], [2, 0.8], [3.5, 0.5]],
    chacha: [[0, 0.5], [1, 0.5], [2, 0.5], [3, 0.4], [3.5, 0.4]],
    swing: even ? [[0, 1], [1.5, 0.5]] : [[1, 0.5], [2.5, 0.6]],
    waltz: [[1, 0.7], [2, 0.7]],
    ballad: []
  }[style];
  COMP.forEach((e) => voicing(chordAt(bar, e[0])).forEach((n) => add('comp', at + swing(e[0]), e[1], n, 54)));
  if (style === 'ballad') {
    // Broken chords, a half bar at a time, over held strings.
    [0, 2].forEach((half) => {
      const v = voicing(chordAt(bar, half));
      [v[0], v[1], v[2], v[v.length - 1]].forEach((n, i) => add('comp', at + half + i * 0.5, 2 - i * 0.5, n + (i === 3 ? 12 : 0), 50 - i * 2));
      const c = chordAt(bar, half);
      add('pad', at + half, 2, inWindow(c.root, 48), 40);
      add('pad', at + half, 2, inWindow(c.pcs[1], 55), 36);
    });
  }
  if (t.festive && even) {
    const c = bar[0];
    add('pad', at, beats, inWindow(c.pcs[2], 60), 30);
  }

  // Bass.
  const lowRoot = (c) => inWindow(c.root, 36);
  const fifth = (c) => { const r = lowRoot(c); const f = r + ((c.pcs[2] - c.root + 12) % 12); return f > 50 ? f - 12 : f; };
  const c1 = bar[0], c2 = bar[bar.length - 1];
  if (style === 'bossa' || style === 'samba') {
    add('bass', at, 1.4, lowRoot(c1), 82); add('bass', at + 1.5, 0.5, lowRoot(c1), 66);
    add('bass', at + 2, 1.4, bar.length > 1 ? lowRoot(c2) : fifth(c1), 78);
    add('bass', at + 3.5, 0.5, bar.length > 1 ? lowRoot(c2) : fifth(c1), 64);
  } else if (style === 'chacha') {
    add('bass', at, 0.9, lowRoot(c1), 84); add('bass', at + 1.5, 0.9, fifth(c1), 70);
    add('bass', at + 3, 0.9, bar.length > 1 ? lowRoot(c2) : (lowRoot(c1) + 12 > 50 ? lowRoot(c1) : lowRoot(c1) + 12), 76);
  } else if (style === 'ballad') {
    add('bass', at, 1.9, lowRoot(c1), 80);
    add('bass', at + 2, bar.length > 1 ? 1.9 : 0.9, bar.length > 1 ? lowRoot(c2) : fifth(c1), 70);
    if (bar.length === 1) add('bass', at + 3, 0.9, lowRoot(c1), 64);
  } else if (style === 'waltz') {
    add('bass', at, 2.7, even ? lowRoot(c1) : (bar.same ? fifth(c1) : lowRoot(c1)), 82);
  } else if (style === 'swing') {
    // Walking: root, up through the chord, then a step into the next bar.
    const r = lowRoot(c1), third = r + ((c1.pcs[1] - c1.root + 12) % 12);
    const into = bar.next == null ? r : bar.next;
    const lead = into + (into > r ? -1 : 1);
    const line = bar.length > 1 ? [r, third, lowRoot(c2), lead] : [r, third, fifth(c1) < r ? fifth(c1) + 12 : fifth(c1), lead];
    line.forEach((n, i) => add('bass', at + i, 0.92, n > 52 ? n - 12 : n, i === 0 ? 84 : 74));
  }

  // Drums.
  const hit = (when, note, vel) => add('drums', at + swing(when), 0.1, note, vel);
  if (style === 'bossa' || style === 'samba') {
    for (let i = 0; i < 8; i++) hit(i / 2, style === 'samba' ? SHAKER : HAT, i % 2 ? 34 : 46);
    (even ? [0, 1.5, 3] : [1, 2.5]).forEach((w) => hit(w, RIM, 56));
    [0, 1.5, 2, 3.5].forEach((w, i) => hit(w, KICK, i % 2 ? 46 : 62));
    if (style === 'samba') [1, 3].forEach((w) => hit(w, HAT, 40));
  } else if (style === 'chacha') {
    for (let i = 0; i < 4; i++) hit(i, COWBELL, i === 0 ? 50 : 40);
    for (let i = 0; i < 8; i++) hit(i / 2, HAT, i % 2 ? 30 : 40);
    hit(0, KICK, 62); hit(2.5, KICK, 50);
    hit(3, CONGA_HI, 58); hit(3.5, CONGA_LO, 54);
  } else if (style === 'ballad') {
    for (let i = 0; i < 8; i++) hit(i / 2, HAT, i % 2 ? 26 : 36);
    hit(0, KICK, 56); hit(2, KICK, 46); hit(1, RIM, 44); hit(3, RIM, 48);
  } else if (style === 'waltz') {
    hit(0, KICK, 58); hit(1, BRUSH, 40); hit(2, BRUSH, 44);
    for (let i = 0; i < 3; i++) hit(i, HAT, 34);
  } else if (style === 'swing') {
    [0, 1, 1.5, 2, 3, 3.5].forEach((w) => hit(w, RIDE, w % 1 ? 36 : 50));
    hit(1, PEDAL, 48); hit(3, PEDAL, 48); hit(0, KICK, 44);
  }
  if (t.festive) {
    for (let i = 0; i < beats; i++) hit(i, SLEIGH, i === 0 ? 46 : 36);
    if (index % 4 === 3) hit(beats - 1, TRIANGLE, 44);
  }
}

/* ---------- putting a tune together ---------- */
function build(t) {
  t.beats = t.beats || 4;
  t.scale = scaleOf(t.key);
  const sections = {
    A: { name: 'A', bars: bars(t.A, t.beats) },
    B: { name: 'B', bars: bars(t.B, t.beats) }
  };
  const tunes = { A: melodyFor(sections.A, t), B: melodyFor(sections.B, t) };
  const events = [];   // { part, at, len, note, vel, program }
  const add = (part, at, len, note, vel, program) => events.push({ part, at, len, note, vel, program });

  // The running order: four bars of the band alone, then each chorus AABA.
  const order = [];
  sections.A.bars.slice(4).forEach((bar) => order.push({ bar }));
  t.choruses.forEach((chorus) => {
    'AABA'.split('').forEach((name) => {
      const lead = name === 'B' && chorus.bridge != null ? chorus.bridge : chorus.lead;
      sections[name].bars.forEach((bar, i) => order.push({ bar, start: i === 0 ? { name, lead } : null }));
    });
  });
  // One last bar on the home chord.
  const home = chord(t.scale.minor ? t.key.slice(0, -1) + 'm7' : t.key + '6');
  const finalBar = [Object.assign(home, { from: 0 })];
  order.push({ bar: finalBar, last: true });

  const leads = [];
  order.forEach((slot, index) => {
    const bar = slot.bar.slice();
    const next = order[index + 1];
    bar.next = next ? inWindow(next.bar[0].root, 36) : null;
    bar.same = index > 0 && order[index - 1].bar[0].symbol === bar[0].symbol && bar.length === 1;
    if (slot.last) {
      const at = index * t.beats, len = t.beats * 2;
      [home.pcs[1], home.pcs[2], home.pcs[3]].forEach((pc) => add('comp', at, len, inWindow(pc, 54), 54));
      add('bass', at, len, inWindow(home.root, 36), 82);
      add('lead', at, len, inWindow(home.root, 67), 84, leads[leads.length - 1]);
      add('drums', at, 0.1, KICK, 56);
      add('drums', at, 0.1, t.festive ? TRIANGLE : RIDE, 50);
      return;
    }
    band(t, bar, index, add);
    if (slot.start) {
      const rand = rng(t.seed * 77 + index);
      if (!leads.includes(slot.start.lead)) leads.push(slot.start.lead);
      const swingy = t.style === 'swing';
      // The celesta sits an octave above the others.
      const lift = slot.start.lead === CELESTA ? 12 : 0;
      const line = tunes[slot.start.name];
      const starts = line.map((n) => (swingy && Math.abs(n.at % 1 - 0.5) < 1e-6 ? n.at + 0.17 : n.at));
      line.forEach((n, i) => {
        // Each note lets go before the next begins.
        const room = i + 1 < line.length ? starts[i + 1] - starts[i] - 0.03 : n.len;
        add('lead', index * t.beats + starts[i], Math.min(n.len * 0.94, room), n.note + lift, 82 + Math.floor(rand() * 12), slot.start.lead);
      });
    }
  });
  return { events, bars: order.length, leads, chords: order.map((slot) => slot.bar) };
}

/* ---------- writing the MIDI file ---------- */
function varlen(n) {
  const out = [n & 0x7f];
  while ((n >>= 7) > 0) out.unshift((n & 0x7f) | 0x80);
  return out;
}
function text(type, s) {
  const b = Array.from(Buffer.from(s, 'utf8'));
  return [0xff, type].concat(varlen(b.length), b);
}
function chunk(id, bytes) {
  const head = Buffer.alloc(8);
  head.write(id, 0, 'ascii');
  head.writeUInt32BE(bytes.length, 4);
  return Buffer.concat([head, Buffer.from(bytes)]);
}
// One track from timed messages: [tick, order, bytes].
function trackFrom(messages) {
  messages.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const bytes = [];
  let now = 0;
  messages.forEach((m) => { bytes.push(...varlen(m[0] - now), ...m[2]); now = m[0]; });
  bytes.push(0, 0xff, 0x2f, 0);
  return chunk('MTrk', bytes);
}
function midi(t, built) {
  const tick = (beat) => Math.round(beat * PPQ);
  const us = Math.round(60000000 / t.tempo);
  const conductor = trackFrom([
    [0, 0, text(0x03, t.title)],
    [0, 1, text(0x02, NOTICE)],
    [0, 2, [0xff, 0x51, 3, (us >> 16) & 0xff, (us >> 8) & 0xff, us & 0xff]],
    [0, 3, [0xff, 0x58, 4, t.beats, 2, 24, 8]],
    [tick(built.bars * t.beats + t.beats), 4, text(0x06, 'end')]
  ]);
  // Channels: the leads from 3 up, piano 0, bass 1, strings 2, drums 9.
  const parts = [
    { name: 'Electric piano', part: 'comp', channel: 0, program: EPIANO },
    { name: 'Bass', part: 'bass', channel: 1, program: BASS },
    { name: 'Strings', part: 'pad', channel: 2, program: STRINGS },
    { name: 'Drums', part: 'drums', channel: 9 }
  ];
  const NAMES = {}; NAMES[VIBES] = 'Vibraphone'; NAMES[FLUTE] = 'Flute'; NAMES[NYLON] = 'Guitar';
  NAMES[CELESTA] = 'Celesta'; NAMES[MARIMBA] = 'Marimba';
  built.leads.forEach((program, i) => parts.push({ name: NAMES[program], part: 'lead', channel: 3 + i, program }));
  const tracks = [conductor];
  parts.forEach((p) => {
    const mine = built.events.filter((e) => e.part === p.part && (p.part !== 'lead' || e.program === p.program));
    if (!mine.length) return;
    const messages = [[0, 0, text(0x03, p.name)]];
    if (p.program != null) messages.push([0, 1, [0xc0 | p.channel, p.program]]);
    mine.forEach((e) => {
      const on = tick(e.at), off = Math.max(on + 1, tick(e.at + e.len));
      messages.push([on, 3, [0x90 | p.channel, e.note, Math.max(1, Math.min(127, e.vel))]]);
      messages.push([off, 2, [0x80 | p.channel, e.note, 0]]);
    });
    tracks.push(trackFrom(messages));
  });
  const head = Buffer.alloc(6);
  head.writeUInt16BE(1, 0); head.writeUInt16BE(tracks.length, 2); head.writeUInt16BE(PPQ, 4);
  return Buffer.concat([chunk('MThd', Array.from(head))].concat(tracks));
}

function all() {
  const files = {};
  const list = TUNES.map((t) => {
    const built = build(t);
    files[t.id + '.mid'] = midi(t, built);
    return {
      id: t.id, title: t.title, file: t.id + '.mid', festive: !!t.festive,
      seconds: Math.round((built.bars + 1) * t.beats * 60 / t.tempo)
    };
  });
  files['tracks.json'] = Buffer.from(JSON.stringify({ licence: NOTICE, tracks: list }, null, 2) + '\n');
  return files;
}

if (require.main === module) {
  const files = all();
  const check = process.argv.includes('--check');
  let wrong = 0;
  Object.keys(files).forEach((name) => {
    const full = path.join(OUT, name);
    if (check) {
      if (!fs.existsSync(full) || !fs.readFileSync(full).equals(files[name])) { console.error('Out of date: ' + name); wrong++; }
    } else {
      fs.mkdirSync(OUT, { recursive: true });
      fs.writeFileSync(full, files[name]);
      console.log(name + '  ' + files[name].length + ' bytes');
    }
  });
  if (wrong) process.exit(1);
}
module.exports = { all, build, TUNES, scaleOf, singable, chordAt };
