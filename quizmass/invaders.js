'use strict';
/* Christmas Invaders: the game itself, with nothing of the quiz in it.
 *
 * The field is 100 wide and 100 tall. Rows of Christmas things come down it;
 * one or two sleighs along the bottom throw snowballs up at them and dodge the
 * coal that falls. Both score for what they hit, and the higher score wins
 * when both are out of lives or the invaders land.
 *
 * step(state, seconds) moves it on, and frame(state) is what a screen needs
 * to draw that moment. Whoever owns the state sets players[n].move (-1, 0, 1)
 * and players[n].fire. */
const ROWS = 4, COLS = 8, DX = 9, DY = 7;
const POINTS = [30, 20, 10, 10];
const PLAYER_Y = 93, LAND_Y = 85;
const LIVES = 3;

function create(seats, random) {
  const state = {
    random: random || Math.random, wave: 0, tick: 0, nextId: 1,
    players: seats.map((bot, i) => ({
      x: seats.length === 1 ? 50 : i ? 68 : 32, lives: LIVES, score: 0, cool: 0, safe: 0, out: false,
      move: 0, fire: false, bot: !!bot, hits: 0
    })),
    shots: [], bombs: [], bonus: null, over: false, landed: false, events: []
  };
  newWave(state);
  return state;
}
function newWave(state) {
  state.wave += 1;
  state.alive = Array(ROWS * COLS).fill(true);
  state.fx = 50 - (COLS - 1) * DX / 2;
  state.fy = 15 + Math.min(4, state.wave - 1) * 3;
  state.dir = 1;
  state.hold = 1.6;                 // a breath before they move
  state.drop = 1.2;
  state.bonusIn = 9 + state.random() * 8;
  state.shots = []; state.bombs = []; state.bonus = null;
}
const left = (state) => state.alive.filter(Boolean).length;
function edges(state) {
  let lo = COLS, hi = -1, low = -1;
  state.alive.forEach((on, i) => {
    if (!on) return;
    const c = i % COLS, r = Math.floor(i / COLS);
    if (c < lo) lo = c;
    if (c > hi) hi = c;
    if (r > low) low = r;
  });
  return { lo, hi, low };
}
function bot(state, me) {
  // Out from under the nearest coal first; otherwise line up with something to hit.
  const near = state.bombs.filter((b) => Math.abs(b.x - me.x) < 6 && b.y > 55 && b.y < PLAYER_Y);
  if (near.length) { me.move = near[0].x >= me.x ? -1 : 1; if (me.x < 8) me.move = 1; if (me.x > 92) me.move = -1; me.fire = true; return; }
  let best = null;
  state.alive.forEach((on, i) => {
    if (!on) return;
    const x = state.fx + (i % COLS) * DX + state.dir * 3;
    const d = Math.abs(x - me.x);
    if (best == null || d < Math.abs(best - me.x)) best = x;
  });
  if (best == null) { me.move = 0; me.fire = false; return; }
  me.move = Math.abs(best - me.x) < 1.5 ? 0 : best > me.x ? 1 : -1;
  me.fire = Math.abs(best - me.x) < 4 && state.random() < 0.5;
}
function step(state, dt) {
  if (state.over) return;
  state.tick += 1;
  state.events = [];
  for (const me of state.players) {
    if (me.out) continue;
    if (me.bot) bot(state, me);
    me.x = Math.max(4, Math.min(96, me.x + me.move * 46 * dt));
    me.cool = Math.max(0, me.cool - dt);
    me.safe = Math.max(0, me.safe - dt);
    const mine = state.shots.filter((s) => s.by === state.players.indexOf(me)).length;
    if (me.fire && me.cool <= 0 && mine < 2 && state.hold <= 0) {
      state.shots.push({ id: state.nextId++, x: me.x, y: PLAYER_Y - 4, by: state.players.indexOf(me) });
      me.cool = 0.42;
      state.events.push('throw');
    }
  }
  if (state.hold > 0) { state.hold -= dt; return; }
  // The invaders: quicker as they thin out, and down a step at each wall.
  const total = ROWS * COLS, e = edges(state);
  const speed = (5.5 + state.wave * 1.5) * (1 + 2.6 * (1 - left(state) / total));
  state.fx += state.dir * speed * dt;
  if ((state.dir > 0 && state.fx + e.hi * DX > 95) || (state.dir < 0 && state.fx + e.lo * DX < 5)) {
    state.dir = -state.dir;
    state.fy += 3;
  }
  // Coal, from the lowest one in a column.
  state.drop -= dt;
  if (state.drop <= 0 && state.bombs.length < 3 + state.wave) {
    state.drop = Math.max(0.45, 1.25 - state.wave * 0.1) * (0.6 + state.random() * 0.8);
    const cols = [];
    for (let c = 0; c < COLS; c++) for (let r = ROWS - 1; r >= 0; r--) if (state.alive[r * COLS + c]) { cols.push([c, r]); break; }
    if (cols.length) {
      const [c, r] = cols[Math.floor(state.random() * cols.length)];
      state.bombs.push({ id: state.nextId++, x: state.fx + c * DX, y: state.fy + r * DY + 3 });
    }
  }
  // Rudolph, across the top now and then.
  if (state.bonus) {
    state.bonus.x += state.bonus.dir * 24 * dt;
    if (state.bonus.x < -6 || state.bonus.x > 106) state.bonus = null;
  } else {
    state.bonusIn -= dt;
    if (state.bonusIn <= 0) {
      const dir = state.random() < 0.5 ? 1 : -1;
      state.bonus = { x: dir > 0 ? -5 : 105, dir };
      state.bonusIn = 14 + state.random() * 10;
    }
  }
  // Snowballs up.
  for (const s of state.shots) s.y -= 88 * dt;
  state.shots = state.shots.filter((s) => {
    if (s.y < 2) return false;
    const who = state.players[s.by];
    if (state.bonus && Math.abs(s.x - state.bonus.x) < 5 && Math.abs(s.y - 8) < 3.5) {
      who.score += 100; who.hits += 1; state.bonus = null; state.events.push('bonus');
      return false;
    }
    const c = Math.round((s.x - state.fx) / DX), r = Math.round((s.y - state.fy) / DY);
    if (c >= 0 && c < COLS && r >= 0 && r < ROWS && state.alive[r * COLS + c] &&
        Math.abs(s.x - (state.fx + c * DX)) < 3.8 && Math.abs(s.y - (state.fy + r * DY)) < 3.2) {
      state.alive[r * COLS + c] = false;
      who.score += POINTS[r]; who.hits += 1;
      state.events.push('pop');
      return false;
    }
    return true;
  });
  // Coal down.
  const fall = 27 + state.wave * 3;
  for (const b of state.bombs) b.y += fall * dt;
  state.bombs = state.bombs.filter((b) => {
    if (b.y > 99) return false;
    for (const me of state.players) {
      if (me.out || me.safe > 0) continue;
      if (Math.abs(b.x - me.x) < 4.2 && Math.abs(b.y - PLAYER_Y) < 3.6) {
        me.lives -= 1;
        me.safe = 2;
        if (me.lives <= 0) { me.out = true; me.move = 0; me.fire = false; }
        state.events.push('ouch');
        return false;
      }
    }
    return true;
  });
  const now = edges(state);
  if (now.low >= 0 && state.fy + now.low * DY >= LAND_Y) { state.over = true; state.landed = true; }
  if (state.players.every((p) => p.out)) state.over = true;
  if (state.over) { state.events.push('over'); return; }
  if (!left(state)) { state.events.push('wave'); newWave(state); }
}
const r1 = (n) => Math.round(n * 10) / 10;
function frame(state) {
  let bits = '';
  for (let i = 0; i < state.alive.length; i += 4) {
    bits += ((state.alive[i] ? 8 : 0) + (state.alive[i + 1] ? 4 : 0) + (state.alive[i + 2] ? 2 : 0) + (state.alive[i + 3] ? 1 : 0)).toString(16);
  }
  return {
    t: state.tick, w: state.wave, f: [r1(state.fx), r1(state.fy)], a: bits, h: state.hold > 0 ? 1 : 0,
    p: state.players.map((p) => [r1(p.x), p.lives, p.score, p.safe > 0 ? 1 : 0, p.out ? 1 : 0]),
    s: state.shots.map((s) => [s.id, r1(s.x), r1(s.y), s.by]),
    b: state.bombs.map((b) => [b.id, r1(b.x), r1(b.y)]),
    u: state.bonus ? r1(state.bonus.x) : null,
    e: state.events, o: state.over ? 1 : 0
  };
}
module.exports = { create, step, frame, ROWS, COLS, DX, DY, POINTS, LIVES, PLAYER_Y };
