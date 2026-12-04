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

const QUESTION_SECONDS = 25;
const TUNE_SECONDS = 40;          // the tune round needs time to listen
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

function createGame() {
  const pin = newPin();
  const game = {
    pin,
    hostToken: token(),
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
  return game.roundIndex == null ? null : QUIZ.rounds[game.roundIndex] || null;
}
function currentQuestion(game) {
  const round = currentRound(game);
  return round ? round.questions[game.questionIndex] || null : null;
}
function limitFor(round) {
  return (round && round.kind === 'tune' ? TUNE_SECONDS : QUESTION_SECONDS) * 1000;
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
    joinHost: joinAddress(),
    stage: game.stage,
    playerCount: game.players.size,
    players: leaderboard(game),
    rounds: QUIZ.rounds.map((r, i) => ({
      index: i, id: r.id, name: r.name, kind: r.kind, blurb: r.blurb,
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
      lyric: round.id === 'first-lines' || round.id === 'famous-lines'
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
  game.limitMs = limitFor(round);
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
    game.stage = game.playedRounds.length >= QUIZ.rounds.length ? 'final' : 'roundend';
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
      if (!Number.isInteger(index) || index < 0 || index >= QUIZ.rounds.length) {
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
      game.stage = game.playedRounds.length >= QUIZ.rounds.length ? 'final' : 'lobby';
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

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let tooBig = false;
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 8192) { tooBig = true; req.destroy(); }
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

  if (req.method === 'POST' && pathname.startsWith('/api/')) {
    let body;
    try { body = await readBody(req); }
    catch (e) { return sendJson(res, 400, { error: 'Could not read that request.' }); }

    if (pathname === '/api/host') {
      const game = createGame();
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
      return sendJson(res, 200, { token: playerToken, name, pin: game.pin });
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

module.exports = { server, games, createGame, QUIZ };
