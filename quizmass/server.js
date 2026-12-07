#!/usr/bin/env node
'use strict';

// Quizmass server.
//
// A host opens /host on a laptop or TV, everyone else opens the address it
// prints and types the PIN. One small Node process, no dependencies, no
// internet: it is meant to run on the host's own machine on the house wifi.
//
// Live updates go out over Server-Sent Events; clients send actions with
// ordinary POSTs. The server is authoritative about the clock and the
// scoring, so a phone never learns the right answer before the reveal.

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const QUIZ = require('./data/questions.js');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
// The host's own questions live in a file next to the built-in ones, so they
// survive a restart. Not in git: they are the host's secret.
const BANK_FILE = process.env.QUIZMASS_BANK || path.join(__dirname, 'data', 'my-questions.json');
// Only the machine running Quizmass may read or change the host's questions,
// so a guest cannot open the editor on their phone and read the answers.
const EDIT_ANYWHERE = process.env.QUIZMASS_EDIT_ANYWHERE === '1';

// How long each question stays open. The tune round needs time to listen.
const PACES = {
  relaxed: { name: 'Relaxed', question: 35, tune: 50 },
  normal:  { name: 'Normal',  question: 25, tune: 40 },
  quick:   { name: 'Quick fire', question: 15, tune: 30 }
};
const TITLES = ['Quizmasster', 'Quizmasstress'];
const MAX_HOST_NAME = 20;

// The kinds of game a host can choose. Each one is a filter over the built-in
// rounds and the host's own rounds.
const GAME_TYPES = [
  { id: 'christmas', name: 'The Full Christmas Special', blurb: 'Every round: music, film, the tunes, plus your own.' },
  { id: 'music', name: 'Music Night', blurb: 'Lyrics, singers, theme tunes and soundtracks.' },
  { id: 'film', name: 'Film Night', blurb: 'Quotes, casts, theme tunes and soundtracks.' },
  { id: 'own', name: 'Your Own Quiz', blurb: 'Only the questions you have written.' }
];
const LYRIC_ROUNDS = ['first-lines', 'famous-lines'];

function builtInSuits(type, round) {
  if (type === 'christmas') return true;
  if (type === 'own') return false;
  if (round.kind === 'tune' || round.id === 'music-at-the-movies') return true;
  return round.kind === type;
}
function ownSuits(type, round) {
  if (type === 'christmas' || type === 'own') return true;
  return round.kind === type;
}
const BASE_POINTS = 500;
const SPEED_POINTS = 500;
const MAX_PLAYERS = 40;
const MAX_NAME = 16;
const GAME_IDLE_MS = 6 * 60 * 60 * 1000;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8'
};

/* ------------------------------------------------------------------ *
 *  Game state
 * ------------------------------------------------------------------ */

/** @type {Map<string, Game>} */
const games = new Map();

function token() { return crypto.randomBytes(18).toString('base64url'); }

function newPin() {
  for (let attempt = 0; attempt < 500; attempt++) {
    const pin = String(crypto.randomInt(1000, 10000));
    if (!games.has(pin)) return pin;
  }
  throw new Error('no free PIN');
}

/* ------------------------------------------------------------------ *
 *  The host's own questions
 * ------------------------------------------------------------------ */

const BANK_LIMITS = { rounds: 20, questions: 60, q: 240, answer: 90, note: 200, name: 40 };
const OWN_KINDS = ['music', 'film', 'mixed'];

let bankCache = null;
function loadBank() {
  if (bankCache) return bankCache;
  try {
    bankCache = tidyBank(JSON.parse(fs.readFileSync(BANK_FILE, 'utf8'))).bank;
  } catch (e) {
    bankCache = { rounds: [] };
  }
  return bankCache;
}

function saveBank(bank) {
  const text = JSON.stringify(bank, null, 2) + '\n';
  const temp = BANK_FILE + '.tmp';
  fs.mkdirSync(path.dirname(BANK_FILE), { recursive: true });
  fs.writeFileSync(temp, text);
  fs.renameSync(temp, BANK_FILE);
  bankCache = bank;
}

// Checks and trims a bank sent by the editor. Returns {bank} or {error}.
function tidyBank(input) {
  if (!input || !Array.isArray(input.rounds)) return { error: 'Expected a list of rounds.' };
  if (input.rounds.length > BANK_LIMITS.rounds) return { error: 'That is more than ' + BANK_LIMITS.rounds + ' rounds.' };
  const seen = new Set();
  const rounds = [];
  for (const raw of input.rounds) {
    if (!raw || typeof raw !== 'object') return { error: 'A round is not readable.' };
    let id = typeof raw.id === 'string' && /^my-[a-z0-9]{1,16}$/.test(raw.id) ? raw.id : '';
    if (!id || seen.has(id)) id = 'my-' + crypto.randomBytes(4).toString('hex');
    seen.add(id);
    const name = clean(raw.name, BANK_LIMITS.name) || 'My round';
    const kind = OWN_KINDS.includes(raw.kind) ? raw.kind : 'mixed';
    const list = Array.isArray(raw.questions) ? raw.questions : [];
    if (list.length > BANK_LIMITS.questions) return { error: '“' + name + '” has more than ' + BANK_LIMITS.questions + ' questions.' };
    const questions = [];
    for (let i = 0; i < list.length; i++) {
      const item = list[i] || {};
      const where = '“' + name + '” question ' + (i + 1);
      const q = clean(item.q, BANK_LIMITS.q);
      if (!q) return { error: where + ' has no question.' };
      const a = (Array.isArray(item.a) ? item.a : []).map((x) => clean(x, BANK_LIMITS.answer));
      if (a.length < 2 || a.length > 4 || a.some((x) => !x)) return { error: where + ' needs two to four answers, none blank.' };
      const c = Number(item.c);
      if (!Number.isInteger(c) || c < 0 || c >= a.length) return { error: where + ' has no right answer marked.' };
      const note = clean(item.note, BANK_LIMITS.note);
      questions.push(note ? { q, a, c, note } : { q, a, c });
    }
    rounds.push({ id, name, kind, questions });
  }
  return { bank: { rounds } };
}

function isLocal(req) {
  if (EDIT_ANYWHERE) return true;
  const address = (req.socket && req.socket.remoteAddress) || '';
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}

// The rounds a game of this type plays, copied so that editing the bank
// mid-game cannot pull a question out from under the players.
function roundsFor(type) {
  const own = loadBank().rounds
    .filter((r) => r.questions.length && ownSuits(type, r))
    .map((r) => ({ id: r.id, name: r.name, kind: r.kind, own: true,
      blurb: r.questions.length === 1 ? 'One question of your own.' : r.questions.length + ' questions of your own.',
      questions: r.questions.map((q) => Object.assign({}, q, { a: q.a.slice() })) }));
  const builtIn = QUIZ.rounds.filter((r) => builtInSuits(type, r))
    .map((r) => Object.assign({}, r, { lyric: LYRIC_ROUNDS.includes(r.id) }));
  return builtIn.concat(own);
}

function setupInfo(req) {
  const bank = loadBank();
  return {
    titles: TITLES,
    paces: Object.keys(PACES).map((id) => ({ id, name: PACES[id].name, seconds: PACES[id].question })),
    types: GAME_TYPES.map((t) => {
      const rounds = roundsFor(t.id);
      return { id: t.id, name: t.name, blurb: t.blurb, rounds: rounds.length,
        questions: rounds.reduce((n, r) => n + r.questions.length, 0) };
    }),
    own: { rounds: bank.rounds.length, questions: bank.rounds.reduce((n, r) => n + r.questions.length, 0) },
    canEdit: isLocal(req)
  };
}

/* ------------------------------------------------------------------ *
 *  Games
 * ------------------------------------------------------------------ */

// Checks what the host chose on the setup screen. Returns {config} or {error}.
function hostConfig(body) {
  const name = clean(body.name, MAX_HOST_NAME);
  if (!name) return { error: 'Tell everyone who is hosting: put your name in.' };
  const title = TITLES.includes(body.title) ? body.title : TITLES[0];
  const type = GAME_TYPES.some((t) => t.id === body.type) ? body.type : 'christmas';
  const pace = PACES[body.pace] ? body.pace : 'normal';
  const rounds = roundsFor(type);
  if (!rounds.length) {
    return { error: type === 'own' ? 'Write some questions first, then host your own quiz.' : 'That kind of game has no rounds.' };
  }
  return { config: { host: { name, title }, type, pace, rounds } };
}

function createGame(config) {
  if (!config) config = hostConfig({ name: 'Quizmass' }).config;
  const pin = newPin();
  const game = {
    pin,
    hostToken: token(),
    host: config.host,
    type: config.type,
    pace: config.pace,
    rounds: config.rounds,
    createdAt: Date.now(),
    touchedAt: Date.now(),
    players: new Map(),        // token -> {id, name, score, streak, last}
    clients: new Set(),        // {res, role, token}
    stage: 'lobby',            // lobby | question | reveal | roundend | final
    roundIndex: null,
    questionIndex: 0,
    askedAt: 0,
    limitMs: 0,
    answers: new Map(),        // playerToken -> {choice, at}
    timer: null,
    playedRounds: []
  };
  games.set(pin, game);
  return game;
}

function clean(str, max) {
  return String(str == null ? '' : str)
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, '')
    .trim()
    .slice(0, max);
}

function currentRound(game) {
  return game.roundIndex == null ? null : game.rounds[game.roundIndex] || null;
}
function currentQuestion(game) {
  const round = currentRound(game);
  return round ? round.questions[game.questionIndex] || null : null;
}
function limitFor(game, round) {
  const pace = PACES[game.pace] || PACES.normal;
  return (round && round.kind === 'tune' ? pace.tune : pace.question) * 1000;
}
function typeName(game) {
  const type = GAME_TYPES.find((t) => t.id === game.type);
  return type ? type.name : '';
}

function leaderboard(game) {
  return [...game.players.values()]
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .map((p, i) => ({ id: p.id, name: p.name, score: p.score, rank: i + 1, last: p.last }));
}

/* ------------------------------------------------------------------ *
 *  Views: what each role is allowed to see
 * ------------------------------------------------------------------ */

function hostView(game) {
  const round = currentRound(game);
  const question = currentQuestion(game);
  const view = {
    role: 'host',
    pin: game.pin,
    host: game.host,
    gameType: typeName(game),
    pace: (PACES[game.pace] || PACES.normal).name,
    joinHost: joinAddress(),
    stage: game.stage,
    playerCount: game.players.size,
    players: leaderboard(game),
    rounds: game.rounds.map((r, i) => ({
      index: i, id: r.id, name: r.name, kind: r.kind, blurb: r.blurb, own: !!r.own,
      questions: r.questions.length, played: game.playedRounds.includes(r.id)
    })),
    answered: game.answers.size
  };
  if (round) {
    view.round = { index: game.roundIndex, name: round.name, kind: round.kind, blurb: round.blurb };
    view.progress = { n: game.questionIndex + 1, total: round.questions.length };
  }
  if (question && (game.stage === 'question' || game.stage === 'reveal')) {
    view.question = {
      text: question.q,
      options: question.a,
      tune: question.tune || null,
      lyric: !!round.lyric
    };
    view.deadline = game.askedAt + game.limitMs;
    view.limitMs = game.limitMs;
    if (game.stage === 'reveal') {
      view.answer = question.c;
      view.note = question.note || '';
      view.tally = tally(game, question);
    }
  }
  return view;
}

function tally(game, question) {
  const counts = question.a.map(() => 0);
  for (const a of game.answers.values()) {
    if (a.choice >= 0 && a.choice < counts.length) counts[a.choice]++;
  }
  return counts;
}

function playerView(game, playerToken) {
  const me = game.players.get(playerToken);
  const round = currentRound(game);
  const question = currentQuestion(game);
  const board = leaderboard(game);
  const mine = board.find((p) => me && p.id === me.id) || null;
  const view = {
    role: 'player',
    pin: game.pin,
    host: game.host,
    stage: game.stage,
    playerCount: game.players.size,
    you: me ? { name: me.name, score: me.score, rank: mine ? mine.rank : null, last: me.last } : null,
    top: board.slice(0, 5).map((p) => ({ name: p.name, score: p.score, rank: p.rank }))
  };
  if (round) {
    view.round = { name: round.name, kind: round.kind };
    view.progress = { n: game.questionIndex + 1, total: round.questions.length };
  }
  if (question && (game.stage === 'question' || game.stage === 'reveal')) {
    // Deliberately no question text and no options: the phone is a buzzer.
    view.optionCount = question.a.length;
    view.deadline = game.askedAt + game.limitMs;
    view.limitMs = game.limitMs;
    const mineAnswer = game.answers.get(playerToken);
    view.yourChoice = mineAnswer ? mineAnswer.choice : null;
    if (game.stage === 'reveal') {
      view.answer = question.c;
      view.correct = !!mineAnswer && mineAnswer.choice === question.c;
    }
  }
  return view;
}

/* ------------------------------------------------------------------ *
 *  Broadcasting
 * ------------------------------------------------------------------ */

function sseSend(res, event, data) {
  try {
    res.write('event: ' + event + '\n');
    res.write('data: ' + JSON.stringify(data) + '\n\n');
  } catch (e) { /* the socket went away; the close handler tidies up */ }
}

function broadcast(game) {
  game.touchedAt = Date.now();
  for (const client of game.clients) {
    const view = client.role === 'host' ? hostView(game) : playerView(game, client.token);
    sseSend(client.res, 'state', view);
  }
}

/* ------------------------------------------------------------------ *
 *  Game flow
 * ------------------------------------------------------------------ */

function clearTimer(game) {
  if (game.timer) { clearTimeout(game.timer); game.timer = null; }
}

function askQuestion(game) {
  clearTimer(game);
  const round = currentRound(game);
  if (!round) return;
  game.stage = 'question';
  game.answers = new Map();
  game.limitMs = limitFor(game, round);
  game.askedAt = Date.now();
  for (const p of game.players.values()) p.last = null;
  game.timer = setTimeout(() => revealAnswer(game), game.limitMs + 400);
  broadcast(game);
}

function revealAnswer(game) {
  clearTimer(game);
  const question = currentQuestion(game);
  if (!question || game.stage !== 'question') return;

  for (const [playerToken, answer] of game.answers) {
    const player = game.players.get(playerToken);
    if (!player) continue;
    if (answer.choice === question.c) {
      const elapsed = Math.max(0, answer.at - game.askedAt);
      const remaining = Math.max(0, 1 - elapsed / game.limitMs);
      const points = BASE_POINTS + Math.round(SPEED_POINTS * remaining);
      player.score += points;
      player.streak += 1;
      player.last = { correct: true, points: points, streak: player.streak };
    } else {
      player.streak = 0;
      player.last = { correct: false, points: 0, streak: 0 };
    }
  }
  for (const player of game.players.values()) {
    if (player.last === null) {
      player.streak = 0;
      player.last = { correct: false, points: 0, streak: 0, missed: true };
    }
  }
  game.stage = 'reveal';
  broadcast(game);
}

function nextQuestion(game) {
  const round = currentRound(game);
  if (!round) return;
  if (game.questionIndex + 1 >= round.questions.length) {
    clearTimer(game);
    if (!game.playedRounds.includes(round.id)) game.playedRounds.push(round.id);
    game.stage = game.playedRounds.length >= game.rounds.length ? 'final' : 'roundend';
    broadcast(game);
    return;
  }
  game.questionIndex += 1;
  askQuestion(game);
}

/* ------------------------------------------------------------------ *
 *  Actions
 * ------------------------------------------------------------------ */

function hostAction(game, body) {
  switch (body.action) {
    case 'startRound': {
      const index = Number(body.round);
      if (!Number.isInteger(index) || index < 0 || index >= game.rounds.length) {
        return { error: 'No such round.' };
      }
      game.roundIndex = index;
      game.questionIndex = 0;
      askQuestion(game);
      return { ok: true };
    }
    case 'reveal':
      revealAnswer(game);
      return { ok: true };
    case 'next':
      if (game.stage === 'question') revealAnswer(game);
      else if (game.stage === 'reveal') nextQuestion(game);
      return { ok: true };
    case 'menu':
      clearTimer(game);
      game.stage = game.playedRounds.length >= game.rounds.length ? 'final' : 'lobby';
      game.roundIndex = null;
      broadcast(game);
      return { ok: true };
    case 'kick': {
      for (const [playerToken, player] of game.players) {
        if (player.id === body.id) {
          game.players.delete(playerToken);
          game.answers.delete(playerToken);
          for (const client of game.clients) {
            if (client.token === playerToken) {
              sseSend(client.res, 'kicked', {});
              try { client.res.end(); } catch (e) {}
              game.clients.delete(client);
            }
          }
          break;
        }
      }
      broadcast(game);
      return { ok: true };
    }
    case 'resetScores':
      for (const player of game.players.values()) { player.score = 0; player.streak = 0; player.last = null; }
      game.playedRounds = [];
      clearTimer(game);
      game.stage = 'lobby';
      game.roundIndex = null;
      broadcast(game);
      return { ok: true };
    default:
      return { error: 'Unknown action.' };
  }
}

function playerAnswer(game, playerToken, body) {
  if (game.stage !== 'question') return { error: 'Not taking answers right now.' };
  if (game.answers.has(playerToken)) return { error: 'You have already answered.' };
  const question = currentQuestion(game);
  const choice = Number(body.choice);
  if (!question || !Number.isInteger(choice) || choice < 0 || choice >= question.a.length) {
    return { error: 'That is not one of the options.' };
  }
  const at = Date.now();
  if (at > game.askedAt + game.limitMs + 1500) return { error: 'Time is up.' };
  game.answers.set(playerToken, { choice, at });

  // Everyone in: go straight to the reveal rather than waiting out the clock.
  if (game.answers.size >= game.players.size && game.players.size > 0) {
    setTimeout(() => revealAnswer(game), 350);
  }
  broadcast(game);
  return { ok: true, choice };
}

/* ------------------------------------------------------------------ *
 *  HTTP plumbing
 * ------------------------------------------------------------------ */

function sendJson(res, status, payload) {
  const text = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(text),
    'Cache-Control': 'no-store'
  });
  res.end(text);
}

function readBody(req, limit) {
  const max = limit || 8192;
  return new Promise((resolve, reject) => {
    let raw = '';
    let tooBig = false;
    req.on('data', (chunk) => {
      if (tooBig) return;
      raw += chunk;
      if (raw.length > max) { tooBig = true; }
    });
    req.on('end', () => {
      if (tooBig) return reject(new Error('body too large'));
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch (e) { reject(new Error('bad JSON')); }
    });
    req.on('error', reject);
  });
}

function serveStatic(req, res, pathname) {
  let rel = pathname === '/' ? 'index.html'
    : pathname === '/host' ? 'host.html'
    : pathname === '/play' ? 'play.html'
    : pathname.slice(1);
  const full = path.join(PUBLIC_DIR, rel);
  if (!full.startsWith(PUBLIC_DIR + path.sep) && full !== path.join(PUBLIC_DIR, 'index.html')) {
    return sendJson(res, 403, { error: 'Forbidden' });
  }
  fs.readFile(full, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not found');
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(full)] || 'application/octet-stream',
      'Content-Length': data.length,
      'Cache-Control': 'no-cache'
    });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  const pathname = url.pathname;

  if (req.method === 'GET' && pathname === '/api/events') {
    return handleEvents(req, res, url);
  }

  // The melodies for the tune round. Only the host screen asks for these;
  // they carry no answers, so there is nothing to leak to a phone.
  if (req.method === 'GET' && pathname === '/api/tunes') {
    return sendJson(res, 200, QUIZ.tunes);
  }

  // What the setup screen offers. Counts only: no questions, no answers.
  if (req.method === 'GET' && pathname === '/api/setup') {
    return sendJson(res, 200, setupInfo(req));
  }

  // The host's own questions, answers and all: the host's machine only.
  if (pathname === '/api/bank') {
    if (!isLocal(req)) {
      return sendJson(res, 403, { error: 'Write questions on the computer running Quizmass, so nobody can peek at the answers.' });
    }
    if (req.method === 'GET') return sendJson(res, 200, loadBank());
    if (req.method === 'POST') {
      let input;
      try { input = await readBody(req, 512 * 1024); }
      catch (e) { return sendJson(res, 400, { error: 'Could not read those questions.' }); }
      const checked = tidyBank(input);
      if (checked.error) return sendJson(res, 400, { error: checked.error });
      try { saveBank(checked.bank); }
      catch (e) { return sendJson(res, 500, { error: 'Could not save the questions to disk.' }); }
      return sendJson(res, 200, checked.bank);
    }
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  if (req.method === 'POST' && pathname.startsWith('/api/')) {
    let body;
    try { body = await readBody(req); }
    catch (e) { return sendJson(res, 400, { error: 'Could not read that request.' }); }

    if (pathname === '/api/host') {
      const chosen = hostConfig(body);
      if (chosen.error) return sendJson(res, 400, { error: chosen.error });
      const game = createGame(chosen.config);
      return sendJson(res, 200, { pin: game.pin, token: game.hostToken });
    }

    if (pathname === '/api/join') {
      const pin = clean(body.pin, 8);
      const game = games.get(pin);
      if (!game) return sendJson(res, 404, { error: 'No game with that PIN. Check the big screen.' });
      if (game.players.size >= MAX_PLAYERS) return sendJson(res, 409, { error: 'That game is full.' });
      const name = clean(body.name, MAX_NAME);
      if (!name) return sendJson(res, 400, { error: 'Pick a name first.' });
      for (const player of game.players.values()) {
        if (player.name.toLowerCase() === name.toLowerCase()) {
          return sendJson(res, 409, { error: 'Somebody already has that name. Try another.' });
        }
      }
      const playerToken = token();
      game.players.set(playerToken, {
        id: crypto.randomBytes(6).toString('hex'),
        name, score: 0, streak: 0, last: null
      });
      broadcast(game);
      return sendJson(res, 200, { token: playerToken, name, pin: game.pin, host: game.host });
    }

    if (pathname === '/api/action') {
      const game = games.get(clean(body.pin, 8));
      if (!game) return sendJson(res, 404, { error: 'That game has ended.' });
      if (body.token === game.hostToken) return sendJson(res, 200, hostAction(game, body));
      if (game.players.has(body.token)) {
        const result = playerAnswer(game, body.token, body);
        return sendJson(res, result.error ? 409 : 200, result);
      }
      return sendJson(res, 403, { error: 'Not in this game.' });
    }

    return sendJson(res, 404, { error: 'Unknown endpoint.' });
  }

  if (req.method === 'GET') return serveStatic(req, res, pathname);
  sendJson(res, 405, { error: 'Method not allowed.' });
});

function handleEvents(req, res, url) {
  const pin = clean(url.searchParams.get('pin'), 8);
  const clientToken = url.searchParams.get('token') || '';
  const game = games.get(pin);
  if (!game) return sendJson(res, 404, { error: 'That game has ended.' });

  const isHost = clientToken === game.hostToken;
  const isPlayer = game.players.has(clientToken);
  if (!isHost && !isPlayer) return sendJson(res, 403, { error: 'Not in this game.' });

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  res.write('retry: 2000\n\n');

  const client = { res, role: isHost ? 'host' : 'player', token: clientToken };
  game.clients.add(client);
  sseSend(res, 'state', isHost ? hostView(game) : playerView(game, clientToken));

  const keepAlive = setInterval(() => {
    try { res.write(': ping\n\n'); } catch (e) {}
  }, 20000);

  req.on('close', () => {
    clearInterval(keepAlive);
    game.clients.delete(client);
  });
}

/* ------------------------------------------------------------------ *
 *  Housekeeping and start-up
 * ------------------------------------------------------------------ */

setInterval(() => {
  const now = Date.now();
  for (const [pin, game] of games) {
    if (now - game.touchedAt > GAME_IDLE_MS && game.clients.size === 0) {
      clearTimer(game);
      games.delete(pin);
    }
  }
}, 15 * 60 * 1000).unref();

// What the host screen tells people to type. The browser's own origin is no
// use here: a host opening localhost:3000 would read out an address that only
// works on their own machine.
let cachedJoin = null;
function joinAddress() {
  if (cachedJoin) return cachedJoin;
  const addresses = localAddresses();
  cachedJoin = (addresses[0] || 'localhost') + (PORT === 80 ? '' : ':' + PORT);
  return cachedJoin;
}

function localAddresses() {
  const found = [];
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const net of interfaces[name] || []) {
      if (net.family === 'IPv4' && !net.internal) found.push(net.address);
    }
  }
  return found;
}

if (require.main === module) {
  server.listen(PORT, () => {
    const addresses = localAddresses();
    const total = QUIZ.rounds.reduce((n, r) => n + r.questions.length, 0);
    console.log('');
    console.log('  Quizmass is running: ' + QUIZ.rounds.length + ' rounds, ' + total + ' questions.');
    console.log('');
    console.log('  Host screen   http://localhost:' + PORT + '/host');
    if (addresses.length) {
      console.log('  Players       http://' + addresses[0] + ':' + PORT);
      if (addresses.length > 1) {
        for (const address of addresses.slice(1)) {
          console.log('                http://' + address + ':' + PORT);
        }
      }
      console.log('');
      console.log('  Everyone needs to be on the same wifi. Read that second');
      console.log('  address out, or the host screen will show it for you.');
    } else {
      console.log('  Players       http://localhost:' + PORT + '  (no network address found)');
    }
    console.log('');
    console.log('  Ctrl-C to stop.');
    console.log('');
  });
}

module.exports = { server, games, createGame, QUIZ, tidyBank, roundsFor };
