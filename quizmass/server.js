#!/usr/bin/env node
'use strict';

// Quizmass server.
//
// Six people (set in QUIZMASS_PEOPLE) each sign in by scanning their own QR
// code, write their own quiz rounds, host a game on the telly and play on
// their phones. It also runs the family Secret Santa draw, once.
//
// Live game updates go out over Server-Sent Events; clients send actions with
// ordinary POSTs. The server is authoritative about the clock and the
// scoring, so a phone never learns the right answer before the reveal, and
// nobody is ever sent anyone else's questions or Secret Santa match.

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const QRCode = require('qrcode');

const BASE_QUIZ = require('./data/questions.js');
const MORE_QUIZ = require('./data/general.js');
const SUGGESTIONS = require('./data/suggestions.js');
const { makeStore } = require('./store.js');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const SPOTIFY_CLIENT_ID = (process.env.SPOTIFY_CLIENT_ID || '').trim();
const COOKIE = 'qm';
const COOKIE_DAYS = 150;

// The six of you. The first name is the organiser, who can see everyone's
// sign-in QR codes and runs the Secret Santa draw.
const PEOPLE_NAMES = (process.env.QUIZMASS_PEOPLE || 'Dan,Sonia,Autumn,Isla,Rachel,Orlando')
  .split(',').map((s) => s.trim().slice(0, 20)).filter(Boolean).slice(0, 12);

// How long each question stays open. Listening rounds need longer.
const PACES = {
  relaxed: { name: 'Relaxed', question: 35, tune: 50 },
  normal:  { name: 'Normal',  question: 25, tune: 40 },
  quick:   { name: 'Quick fire', question: 15, tune: 30 }
};
const TITLES = ['Quizmasster', 'Quizmasstress'];

// The kinds of game a host can choose. Each one is a filter over the built-in
// rounds and the host's own rounds.
const GAME_TYPES = [
  { id: 'christmas', name: 'The Full Christmas Special', blurb: 'Every round there is, plus your own.' },
  { id: 'music', name: 'Music Night', blurb: 'Song clips, lyrics, singers, theme tunes and soundtracks.' },
  { id: 'film', name: 'Film Night', blurb: 'Quotes, casts, clips, theme tunes and soundtracks.' },
  { id: 'general', name: 'General Knowledge', blurb: 'Food, nature, history and geography.' },
  { id: 'own', name: 'Your Own Quiz', blurb: 'Only the questions you have written.' }
];

// A round has a style (how it plays) and a subject (what it is about).
//   quiz   words on the telly, four answers
//   song   a clip from Spotify
//   video  a clip from YouTube or TikTok
//   lyric  a line of a song: what comes next?
//   photo  a photo: who or what is it?
//   hair   a close-up of a photo, and the first right answer wins
//   tune   the built-in piano round
const STYLES = ['quiz', 'song', 'video', 'lyric', 'photo', 'hair'];
const TOPICS = ['music', 'film', 'food', 'nature', 'history', 'geography', 'mixed'];
const GENERAL_TOPICS = ['food', 'nature', 'history', 'geography', 'mixed'];
const QUOTE_ROUNDS = ['first-lines', 'famous-lines'];
const LISTENING = ['tune', 'song', 'video', 'lyric'];
const FIRST_WINS = ['hair'];

// Rounds written before styles and subjects were separate called a words
// round "music", "film" or "mixed". Read those as what they meant.
function shapeOf(round) {
  let kind = round.kind, topic = round.topic;
  if (TOPICS.includes(kind)) { if (!TOPICS.includes(topic)) topic = kind; kind = 'quiz'; }
  if (kind !== 'tune' && !STYLES.includes(kind)) kind = 'quiz';
  if (!TOPICS.includes(topic)) {
    topic = kind === 'song' || kind === 'lyric' ? 'music' : kind === 'video' || kind === 'tune' ? 'film' : 'mixed';
  }
  return { kind, topic };
}

const QUIZ = {
  tunes: BASE_QUIZ.tunes,
  rounds: BASE_QUIZ.rounds.concat(MORE_QUIZ.rounds).map((r) => {
    const round = Object.assign({}, r, shapeOf(r));
    // The piano tunes and the soundtrack round belong to both nights.
    if (r.kind === 'tune' || r.id === 'music-at-the-movies') round.also = ['music', 'film'];
    return round;
  })
};

function suits(type, round, own) {
  if (type === 'own') return !!own;
  if (type === 'christmas') return true;
  if (round.also && round.also.includes(type)) return true;
  if (type === 'general') return GENERAL_TOPICS.includes(round.topic);
  return round.topic === type;
}
const BASE_POINTS = 500;
const SPEED_POINTS = 500;
const MAX_PLAYERS = 40;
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

const store = makeStore();

/** @type {Map<string, Game>} */
const games = new Map();

function token() { return crypto.randomBytes(18).toString('base64url'); }
function longToken() { return crypto.randomBytes(24).toString('base64url'); }

function newPin() {
  for (let attempt = 0; attempt < 500; attempt++) {
    const pin = String(crypto.randomInt(1000, 10000));
    if (!games.has(pin)) return pin;
  }
  throw new Error('no free PIN');
}

function clean(str, max) {
  return String(str == null ? '' : str)
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, '')
    .trim()
    .slice(0, max);
}

/* ------------------------------------------------------------------ *
 *  The people and signing in
 * ------------------------------------------------------------------ */

function slug(name) {
  return name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'person';
}

function people() { return store.get('people') || []; }
function personById(id) { return people().find((p) => p.id === id) || null; }
function personByToken(value) {
  if (!value) return null;
  return people().find((p) => p.token && safeEqual(p.token, value)) || null;
}
function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// Make sure everyone named in QUIZMASS_PEOPLE has a record and a sign-in link,
// keeping the links of people who already have one.
async function ensurePeople() {
  const before = people();
  const list = PEOPLE_NAMES.map((name, i) => {
    const id = slug(name);
    const had = before.find((p) => p.id === id);
    return {
      id, name,
      token: had ? had.token : longToken(),
      title: had && TITLES.includes(had.title) ? had.title : TITLES[0],
      organiser: i === 0
    };
  });
  if (JSON.stringify(list) !== JSON.stringify(before)) await store.set('people', list);
}

function publicPerson(p) {
  return { id: p.id, name: p.name, title: p.title, organiser: !!p.organiser };
}

function cookieValue(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return '';
}

function whoIs(req) { return personByToken(cookieValue(req, COOKIE)); }

function isHttps(req) {
  return (req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https' || !!(req.socket && req.socket.encrypted);
}
function originOf(req) {
  return (isHttps(req) ? 'https' : 'http') + '://' + (req.headers.host || 'localhost:' + PORT);
}

function signInCookie(req, person) {
  return COOKIE + '=' + encodeURIComponent(person.token) + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' +
    (COOKIE_DAYS * 86400) + (isHttps(req) ? '; Secure' : '');
}
function signOutCookie(req) {
  return COOKIE + '=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' + (isHttps(req) ? '; Secure' : '');
}

// Signing in a second screen (the laptop on the telly): it shows a QR code,
// you scan it with your phone, which is already signed in, and say yes.
const pairings = new Map();   // code -> {created, personId}
const PAIR_MS = 5 * 60 * 1000;
function tidyPairings() {
  const now = Date.now();
  for (const [code, p] of pairings) if (now - p.created > PAIR_MS) pairings.delete(code);
}

function qrSvg(text) {
  return QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#2a1610', light: '#fbe9c8' } });
}

/* ------------------------------------------------------------------ *
 *  Everyone's own questions
 * ------------------------------------------------------------------ */

const BANK_LIMITS = { rounds: 20, questions: 60, q: 240, answer: 90, note: 200, name: 40 };
const SONG_QUESTION = 'What’s that song?';
const VIDEO_QUESTION = 'Which film is this from?';
const PHOTO_QUESTION = 'Who is this?';
const HAIR_QUESTION = 'Whose hair is this?';
const VIDEO_MAX_SECONDS = 300;
const LYRIC_MAX_SECONDS = 60;
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const TIKTOK_ID = /^\d{8,25}$/;
const IMAGE_ID = /^[a-f0-9]{24}$/;
const IMAGE_MAX_BYTES = 700 * 1024;
const IMAGES_EACH = 150;

function bankOf(personId) {
  const bank = store.get('bank:' + personId) || { rounds: [] };
  bank.rounds = bank.rounds.map((r) => Object.assign(r, shapeOf(r)));
  return bank;
}

// Every photo a bank shows.
function imagesIn(bank) {
  const ids = new Set();
  for (const r of bank.rounds) for (const q of r.questions) if (q.image) ids.add(q.image.id);
  return ids;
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
    const shape = shapeOf(raw);
    const kind = shape.kind === 'tune' ? 'quiz' : shape.kind;
    const topic = shape.topic;
    const list = Array.isArray(raw.questions) ? raw.questions : [];
    if (list.length > BANK_LIMITS.questions) return { error: '“' + name + '” has more than ' + BANK_LIMITS.questions + ' questions.' };
    const questions = [];
    for (let i = 0; i < list.length; i++) {
      const item = list[i] || {};
      const where = '“' + name + '” question ' + (i + 1);
      let song = null;
      // A song round must name its song. A lyric round may, to play the
      // lead-in from Spotify, and then says where the lead-in stops.
      if (kind === 'song' || (kind === 'lyric' && item.song && clean(item.song.title, 120))) {
        const s = item.song || {};
        const title = clean(s.title, 120);
        if (!title) return { error: where + ' needs the song’s title, so Spotify can find it.' };
        song = { title, artist: clean(s.artist, 120) };
        const start = Math.round(Number(s.start) || 0);
        if (start > 0) song.start = Math.min(start, 600);
        if (typeof s.uri === 'string' && /^spotify:track:[A-Za-z0-9]{22}$/.test(s.uri)) song.uri = s.uri;
        if (kind === 'lyric') {
          const stop = Math.round(Number(s.stop));
          if (!Number.isFinite(stop) || stop <= (song.start || 0)) return { error: where + ' needs to say where the song stops, after it starts.' };
          if (stop - (song.start || 0) > LYRIC_MAX_SECONDS) return { error: where + ' plays for more than a minute. Start it nearer the line.' };
          song.stop = stop;
        }
      }
      let video = null;
      if (kind === 'video') {
        const v = item.video || {};
        const site = v.site === 'tiktok' ? 'tiktok' : 'youtube';
        if (typeof v.id !== 'string' || !(site === 'tiktok' ? TIKTOK_ID : YOUTUBE_ID).test(v.id)) {
          return { error: where + ' needs a YouTube or TikTok link.' };
        }
        const start = Math.round(Number(v.start) || 0);
        const end = Math.round(Number(v.end));
        if (start < 0 || start > 6 * 3600) return { error: where + ' starts at an odd time.' };
        if (!Number.isFinite(end) || end <= start) return { error: where + ' must stop after it starts.' };
        if (end - start > VIDEO_MAX_SECONDS) return { error: where + ' is longer than five minutes. Keep clips short.' };
        video = { id: v.id, start, end };
        if (site === 'tiktok') video.site = 'tiktok';
      }
      let image = null;
      if (kind === 'photo' || kind === 'hair') {
        const im = item.image || {};
        if (typeof im.id !== 'string' || !IMAGE_ID.test(im.id)) return { error: where + ' needs a photo.' };
        image = { id: im.id };
        if (kind === 'hair') {
          const unit = (n) => Math.round(Math.min(1, Math.max(0, Number(n))) * 1000) / 1000;
          const x = Number(im.x), y = Number(im.y), zoom = Number(im.zoom);
          image.x = Number.isFinite(x) ? unit(x) : 0.5;
          image.y = Number.isFinite(y) ? unit(y) : 0.25;
          image.zoom = Number.isFinite(zoom) ? Math.round(Math.min(8, Math.max(1.5, zoom)) * 10) / 10 : 4;
        }
      }
      const q = clean(item.q, BANK_LIMITS.q) ||
        (kind === 'song' ? SONG_QUESTION : video ? VIDEO_QUESTION : kind === 'hair' ? HAIR_QUESTION : image ? PHOTO_QUESTION : '');
      if (!q) return { error: where + (kind === 'lyric' ? ' has no line.' : ' has no question.') };
      const a = (Array.isArray(item.a) ? item.a : []).map((x) => clean(x, BANK_LIMITS.answer));
      if (a.length < 2 || a.length > 4 || a.some((x) => !x)) return { error: where + ' needs two to four answers, none blank.' };
      const c = Number(item.c);
      if (!Number.isInteger(c) || c < 0 || c >= a.length) return { error: where + ' has no right answer marked.' };
      const note = clean(item.note, BANK_LIMITS.note);
      const question = { q, a, c };
      if (note) question.note = note;
      if (song) question.song = song;
      if (video) question.video = video;
      if (image) question.image = image;
      questions.push(question);
    }
    rounds.push({ id, name, kind, topic, questions });
  }
  return { bank: { rounds } };
}

// The rounds a game of this type plays, copied so that editing a bank
// mid-game cannot pull a question out from under the players.
function roundsFor(type, personId) {
  const own = bankOf(personId).rounds
    .filter((r) => r.questions.length && suits(type, r, true))
    .map((r) => ({ id: r.id, name: r.name, kind: r.kind, topic: r.topic, own: true,
      blurb: r.questions.length === 1 ? 'One question of your own.' : r.questions.length + ' questions of your own.',
      questions: JSON.parse(JSON.stringify(r.questions)) }));
  const builtIn = QUIZ.rounds.filter((r) => suits(type, r, false))
    .map((r) => Object.assign({}, r, { quote: QUOTE_ROUNDS.includes(r.id) }));
  return builtIn.concat(own);
}

function setupInfo(person) {
  const bank = bankOf(person.id);
  return {
    you: publicPerson(person),
    titles: TITLES,
    paces: Object.keys(PACES).map((id) => ({ id, name: PACES[id].name, seconds: PACES[id].question })),
    types: GAME_TYPES.map((t) => {
      const rounds = roundsFor(t.id, person.id);
      return { id: t.id, name: t.name, blurb: t.blurb, rounds: rounds.length,
        questions: rounds.reduce((n, r) => n + r.questions.length, 0) };
    }),
    own: { rounds: bank.rounds.length, questions: bank.rounds.reduce((n, r) => n + r.questions.length, 0) },
    names: people().map((p) => p.name),
    spotify: !!SPOTIFY_CLIENT_ID
  };
}

/* ------------------------------------------------------------------ *
 *  YouTube: is a video there, and does its owner let other sites play it?
 *  YouTube's own oEmbed answers both, with no key needed.
 * ------------------------------------------------------------------ */

const youtubeChecks = new Map();   // id -> {at, result}
async function checkYouTube(id) {
  const cached = youtubeChecks.get(id);
  if (cached && Date.now() - cached.at < 60 * 60 * 1000) return cached.result;
  let result;
  try {
    const r = await fetch('https://www.youtube.com/oembed?format=json&url=' +
      encodeURIComponent('https://www.youtube.com/watch?v=' + id), { signal: AbortSignal.timeout(6000) });
    if (r.ok) {
      const d = await r.json();
      result = { ok: true, title: clean(d.title, 200), channel: clean(d.author_name, 100) };
    } else if (r.status === 401 || r.status === 403) {
      result = { ok: false, error: 'The video’s owner does not let other sites play it. Try another upload of the same clip.' };
    } else {
      result = { ok: false, error: 'YouTube cannot find that video. It may be private or gone.' };
    }
  } catch (e) {
    return { ok: null, error: 'Could not check with YouTube just now. Preview it to be sure.' };
  }
  if (youtubeChecks.size > 500) youtubeChecks.clear();
  youtubeChecks.set(id, { at: Date.now(), result });
  return result;
}

/* ------------------------------------------------------------------ *
 *  Secret Santa: drawn once, among all of you
 * ------------------------------------------------------------------ */

function santa() {
  return store.get('santa') || { budget: '', date: '', note: '', pairs: [], matches: null, opened: {}, drawnAt: null };
}

// A random draw where nobody gets themselves or someone they are kept apart
// from, and, where it can, no two people buy for each other.
function santaDraw(ids, pairs) {
  const banned = (a, b) => a === b || pairs.some((p) => (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a));
  const shuffle = (arr) => {
    for (let i = arr.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    return arr;
  };
  const attempt = (avoidSwaps) => {
    const givers = shuffle(ids.slice());
    const out = {}, taken = new Set();
    const go = (i) => {
      if (i === givers.length) return true;
      const giver = givers[i];
      for (const r of shuffle(ids.slice())) {
        if (taken.has(r) || banned(giver, r)) continue;
        if (avoidSwaps && out[r] === giver) continue;
        out[giver] = r; taken.add(r);
        if (go(i + 1)) return true;
        delete out[giver]; taken.delete(r);
      }
      return false;
    };
    return go(0) ? out : null;
  };
  return (ids.length > 3 && attempt(true)) || attempt(false);
}

// Who the draw has left out: anyone added since the names were drawn, and
// anyone whose match has since been taken off the list. Either way the
// draw needs doing again.
function santaLeftOut(s) {
  if (!s.matches) return [];
  return people().filter((p) => !personById(s.matches[p.id]));
}
function santaStale(s) {
  if (!s.matches) return false;
  return santaLeftOut(s).length > 0 || Object.keys(s.matches).some((id) => !personById(id));
}

function santaView(person) {
  const s = santa();
  const stale = santaStale(s);
  const view = {
    you: publicPerson(person),
    people: people().map((p) => ({ id: p.id, name: p.name })),
    budget: s.budget, date: s.date, note: s.note,
    drawn: !!s.matches,
    // False when the names were drawn before you were added.
    youIn: !s.matches || !!personById(s.matches[person.id]),
    stale,
    youOpened: !!s.opened[person.id]
  };
  if (person.organiser) {
    // The organiser sees who has opened theirs, never who got who.
    view.pairs = s.pairs;
    view.opened = Object.keys(s.opened).filter((id) => s.opened[id]);
    view.leftOut = santaLeftOut(s).map((p) => p.name);
  }
  return view;
}

/* ------------------------------------------------------------------ *
 *  Games
 * ------------------------------------------------------------------ */

// Checks what the host chose on the setup screen. Returns {config} or {error}.
/* ------------------------------------------------------------------ *
 *  TikTok: turn a pasted link into a video id. Share links from the app
 *  are short ones (vm.tiktok.com/...) that only say which video they mean
 *  when followed, so the server follows them, and only ever to TikTok.
 * ------------------------------------------------------------------ */

function tiktokHost(hostname) {
  return hostname === 'tiktok.com' || hostname.endsWith('.tiktok.com');
}
function tiktokIdIn(link) {
  const m = link.pathname.match(/\/(?:video|photo|v|embed(?:\/v\d)?|player\/v1)\/(\d{8,25})(?:[/.]|$)/);
  return m ? m[1] : null;
}
const tiktokChecks = new Map();   // id -> {at, result}
async function checkTikTok(text) {
  const bad = { ok: false, error: 'That does not look like a TikTok link.' };
  text = clean(text, 400);
  if (TIKTOK_ID.test(text)) text = 'https://www.tiktok.com/@_/video/' + text;
  let link;
  try { link = new URL(/^https?:\/\//i.test(text) ? text : 'https://' + text); } catch (e) { return bad; }
  if (link.protocol !== 'https:' || !tiktokHost(link.hostname)) return bad;
  let id = tiktokIdIn(link);
  try {
    for (let hop = 0; !id && hop < 4; hop++) {
      const r = await fetch(link, { redirect: 'manual', signal: AbortSignal.timeout(6000) });
      const next = r.headers.get('location');
      if (r.status < 300 || r.status >= 400 || !next) break;
      link = new URL(next, link);
      if (link.protocol !== 'https:' || !tiktokHost(link.hostname)) return bad;
      id = tiktokIdIn(link);
    }
  } catch (e) {
    return { ok: false, error: 'Could not reach TikTok to look that link up. Try the full link from a browser.' };
  }
  if (!id) return { ok: false, error: 'TikTok did not say which video that is. Try the full link, the one with /video/ in it.' };
  const cached = tiktokChecks.get(id);
  if (cached && Date.now() - cached.at < 60 * 60 * 1000) return cached.result;
  const result = { ok: true, id, title: '', author: '' };
  try {
    const user = (link.pathname.match(/^\/(@[^/]+)\//) || [])[1] || '@_';
    const r = await fetch('https://www.tiktok.com/oembed?url=' +
      encodeURIComponent('https://www.tiktok.com/' + user + '/video/' + id), { signal: AbortSignal.timeout(6000) });
    if (r.ok) {
      const d = await r.json();
      result.title = clean(d.title, 200);
      result.author = clean(d.author_name, 100);
    }
  } catch (e) { /* the id is enough to play it */ }
  tiktokChecks.set(id, { at: Date.now(), result });
  if (tiktokChecks.size > 500) tiktokChecks.delete(tiktokChecks.keys().next().value);
  return result;
}

function hostConfig(person, body) {
  const title = TITLES.includes(body.title) ? body.title : person.title || TITLES[0];
  const type = GAME_TYPES.some((t) => t.id === body.type) ? body.type : 'christmas';
  const pace = PACES[body.pace] ? body.pace : 'normal';
  const rounds = roundsFor(type, person.id);
  if (!rounds.length) {
    return { error: type === 'own' ? 'Write some questions first, then host your own quiz.' : 'That kind of game has no rounds.' };
  }
  return { config: { host: { id: person.id, name: person.name, title }, type, pace, rounds } };
}

function createGame(config, joinHost) {
  const pin = newPin();
  const game = {
    pin,
    hostToken: token(),
    host: config.host,
    type: config.type,
    pace: config.pace,
    rounds: config.rounds,
    joinHost: joinHost || joinAddress(),
    createdAt: Date.now(),
    touchedAt: Date.now(),
    players: new Map(),        // token -> {id, personId, name, score, streak, last}
    clients: new Set(),        // {res, role, token}
    stage: 'lobby',            // lobby | question | reveal | roundend | final
    roundIndex: null,
    questionIndex: 0,
    askedAt: 0,
    limitMs: 0,
    answers: new Map(),        // playerToken -> {choice, at}
    winner: null,              // first-wins rounds: the token that got it
    timer: null,
    playedRounds: []
  };
  games.set(pin, game);
  return game;
}

// What the host screen tells people to type to join.
function joinHostFor(req) {
  const host = (req.headers.host || '').toLowerCase();
  if (!host || /^(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(host)) return joinAddress();
  return host;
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
  return (round && LISTENING.includes(round.kind) ? pace.tune : pace.question) * 1000;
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
    joinHost: game.joinHost,
    stage: game.stage,
    playerCount: game.players.size,
    players: leaderboard(game),
    rounds: game.rounds.map((r, i) => ({
      index: i, id: r.id, name: r.name, kind: r.kind, topic: r.topic, blurb: r.blurb, own: !!r.own,
      questions: r.questions.length, played: game.playedRounds.includes(r.id)
    })),
    answered: game.answers.size
  };
  if (round) {
    view.round = { index: game.roundIndex, name: round.name, kind: round.kind, topic: round.topic, blurb: round.blurb,
      firstWins: FIRST_WINS.includes(round.kind) };
    view.progress = { n: game.questionIndex + 1, total: round.questions.length };
  }
  if (question && (game.stage === 'question' || game.stage === 'reveal')) {
    view.question = {
      text: question.q,
      options: question.a,
      tune: question.tune || null,
      song: question.song || null,
      video: question.video || null,
      image: question.image || null,
      quote: !!round.quote || round.kind === 'lyric'
    };
    view.deadline = game.askedAt + game.limitMs;
    view.limitMs = game.limitMs;
    if (game.stage === 'reveal') {
      view.answer = question.c;
      view.note = question.note || '';
      view.tally = tally(game, question);
      if (FIRST_WINS.includes(round.kind)) {
        const winner = game.winner && game.players.get(game.winner);
        view.winner = winner ? winner.name : null;
      }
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
    view.round = { name: round.name, kind: round.kind, firstWins: FIRST_WINS.includes(round.kind) };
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
      if (round && FIRST_WINS.includes(round.kind)) {
        const winner = game.winner && game.players.get(game.winner);
        view.winner = winner ? winner.name : null;
        view.youWon = game.winner === playerToken;
      }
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
  game.winner = null;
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
  const firstWins = FIRST_WINS.includes((currentRound(game) || {}).kind);

  for (const [playerToken, answer] of game.answers) {
    const player = game.players.get(playerToken);
    if (!player) continue;
    if (firstWins) {
      // One guess each, and only the first right one scores: the lot.
      if (playerToken === game.winner) {
        const points = BASE_POINTS + SPEED_POINTS;
        player.score += points;
        player.streak += 1;
        player.last = { correct: true, points, streak: player.streak, first: true };
      } else {
        player.streak = 0;
        player.last = { correct: false, points: 0, streak: 0 };
      }
    } else if (answer.choice === question.c) {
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

  // First right answer wins: that ends the question on the spot.
  if (FIRST_WINS.includes((currentRound(game) || {}).kind) && choice === question.c) {
    game.winner = playerToken;
    revealAnswer(game);
    return { ok: true, choice };
  }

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

function sendJson(res, status, payload, headers) {
  const text = JSON.stringify(payload);
  res.writeHead(status, Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(text),
    'Cache-Control': 'no-store'
  }, headers || {}));
  res.end(text);
}

function sendSvg(res, svg) {
  res.writeHead(200, {
    'Content-Type': 'image/svg+xml; charset=utf-8',
    'Content-Length': Buffer.byteLength(svg),
    'Cache-Control': 'no-store'
  });
  res.end(svg);
}

function redirect(res, location, headers) {
  res.writeHead(303, Object.assign({ Location: location, 'Cache-Control': 'no-store' }, headers || {}));
  res.end();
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

function readRaw(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0, tooBig = false;
    req.on('data', (chunk) => {
      if (tooBig) return;
      size += chunk.length;
      if (size > limit) { tooBig = true; chunks.length = 0; return; }
      chunks.push(chunk);
    });
    req.on('end', () => tooBig ? reject(new Error('too large')) : resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

// What kind of picture is this, going by its first bytes rather than by
// what the upload claims to be.
function imageType(buf) {
  if (buf.length < 16) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.readUInt32BE(0) === 0x89504e47 && buf.readUInt32BE(4) === 0x0d0a1a0a) return 'image/png';
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

// A POST must come from a Quizmass page, not from some other site that
// happens to be open in the same browser.
function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch (e) { return false; }
}

const PAGES = {
  '/': 'index.html',
  '/host': 'host.html',
  '/play': 'play.html',
  '/santa': 'santa.html',
  '/people': 'people.html',
  '/spotify/callback': 'spotify-callback.html'
};

function serveStatic(req, res, pathname) {
  let rel = PAGES[pathname] || (pathname.startsWith('/pair/') ? 'pair.html' : pathname.slice(1));
  const full = path.join(PUBLIC_DIR, rel);
  if (!full.startsWith(PUBLIC_DIR + path.sep)) {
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
      'Cache-Control': 'no-cache',
      'Referrer-Policy': 'strict-origin-when-cross-origin'
    });
    res.end(data);
  });
}

function liveGames() {
  return [...games.values()]
    .filter((g) => g.stage !== 'final' || Date.now() - g.touchedAt < 30 * 60 * 1000)
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((g) => ({ pin: g.pin, host: g.host, type: typeName(g), players: g.players.size, stage: g.stage }));
}

const server = http.createServer((req, res) => {
  route(req, res).catch((e) => {
    console.error(e);
    if (!res.headersSent) sendJson(res, 500, { error: 'Something went wrong. Try that again.' });
    else try { res.end(); } catch (x) {}
  });
});

async function route(req, res) {
  await ready;
  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  const pathname = url.pathname;
  const method = req.method;

  if (method === 'GET' && pathname === '/healthz') return sendJson(res, 200, { ok: true });

  // Each person's own link: /in/<their token>. Scanning their QR code opens
  // it, which signs that phone in and goes to the home page.
  const signIn = pathname.match(/^\/in\/([A-Za-z0-9_-]{20,64})$/);
  if (method === 'GET' && signIn) {
    const person = personByToken(signIn[1]);
    if (!person) return redirect(res, '/?link=old');
    return redirect(res, '/', { 'Set-Cookie': signInCookie(req, person) });
  }

  if (method === 'GET' && pathname === '/api/events') return handleEvents(req, res, url);

  // The melodies for the tune round. Only the host screen asks for these;
  // they carry no answers, so there is nothing to leak to a phone.
  if (method === 'GET' && pathname === '/api/tunes') return sendJson(res, 200, QUIZ.tunes);

  if (!pathname.startsWith('/api/')) {
    if (method === 'GET' || method === 'HEAD') return serveStatic(req, res, pathname);
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  if (method === 'POST' && !sameOrigin(req)) return sendJson(res, 403, { error: 'That came from somewhere else.' });

  const me = whoIs(req);

  // ---- Signing a second screen in with a QR code ----------------------
  if (method === 'POST' && pathname === '/api/pair') {
    tidyPairings();
    if (pairings.size > 50) return sendJson(res, 429, { error: 'Too many waiting. Try again in a minute.' });
    let code;
    do { code = crypto.randomBytes(9).toString('base64url'); } while (pairings.has(code));
    const secret = token();
    pairings.set(code, { created: Date.now(), secret, personId: null });
    return sendJson(res, 200, { code, secret, url: originOf(req) + '/pair/' + code, expiresIn: PAIR_MS });
  }
  const pairMatch = pathname.match(/^\/api\/pair\/([A-Za-z0-9_-]{8,20})(\/qr|\/approve)?$/);
  if (pairMatch) {
    tidyPairings();
    const pairing = pairings.get(pairMatch[1]);
    const what = pairMatch[2] || '';
    if (method === 'GET' && what === '/qr') {
      if (!pairing) return sendJson(res, 404, { error: 'That code has run out.' });
      return sendSvg(res, await qrSvg(originOf(req) + '/pair/' + pairMatch[1]));
    }
    if (method === 'POST' && what === '/approve') {
      if (!me) return sendJson(res, 401, { error: 'Sign this phone in first, with your own QR code.' });
      if (!pairing) return sendJson(res, 404, { error: 'That code has run out. Ask the screen for a new one.' });
      pairing.personId = me.id;
      return sendJson(res, 200, { ok: true, name: me.name });
    }
    if (method === 'GET' && !what) {
      // The waiting screen asks, with the secret only it was given.
      if (!pairing) return sendJson(res, 200, { status: 'expired' });
      if (!safeEqual(pairing.secret, url.searchParams.get('secret') || '')) return sendJson(res, 403, { error: 'Not yours.' });
      if (!pairing.personId) return sendJson(res, 200, { status: 'waiting' });
      const person = personById(pairing.personId);
      pairings.delete(pairMatch[1]);
      if (!person) return sendJson(res, 200, { status: 'expired' });
      return sendJson(res, 200, { status: 'in', name: person.name }, { 'Set-Cookie': signInCookie(req, person) });
    }
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  if (method === 'GET' && pathname === '/api/config') {
    return sendJson(res, 200, { spotifyClientId: SPOTIFY_CLIENT_ID || null });
  }

  if (method === 'GET' && pathname === '/api/me') {
    if (!me) return sendJson(res, 200, { signedIn: false });
    const s = santa();
    return sendJson(res, 200, {
      signedIn: true,
      you: publicPerson(me),
      games: liveGames(),
      santa: { drawn: !!s.matches, opened: !!s.opened[me.id], youIn: !s.matches || !!personById(s.matches[me.id]), stale: santaStale(s) },
      spotify: !!SPOTIFY_CLIENT_ID
    });
  }

  if (method === 'POST' && pathname === '/api/signout') {
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': signOutCookie(req) });
  }

  // In a game, the game's own token says who you are: the host screen's
  // token drives it, a player's token answers.
  if (method === 'POST' && pathname === '/api/action') {
    let body;
    try { body = await readBody(req); }
    catch (e) { return sendJson(res, 400, { error: 'Could not read that request.' }); }
    const game = games.get(clean(body.pin, 8));
    if (!game) return sendJson(res, 404, { error: 'That game has ended.' });
    if (typeof body.token === 'string' && body.token === game.hostToken) return sendJson(res, 200, hostAction(game, body));
    if (game.players.has(body.token)) {
      const result = playerAnswer(game, body.token, body);
      return sendJson(res, result.error ? 409 : 200, result);
    }
    return sendJson(res, 403, { error: 'Not in this game.' });
  }

  // Everything below is for the people named in QUIZMASS_PEOPLE only.
  if (!me) return sendJson(res, 401, { error: 'Scan your own QR code to sign in first.' });

  if (method === 'POST' && pathname === '/api/me/title') {
    const body = await readBody(req).catch(() => ({}));
    if (!TITLES.includes(body.title)) return sendJson(res, 400, { error: 'Pick Quizmasster or Quizmasstress.' });
    const list = people();
    const mine = list.find((p) => p.id === me.id);
    mine.title = body.title;
    await store.set('people', list);
    return sendJson(res, 200, { you: publicPerson(mine) });
  }

  // ---- Everyone's sign-in links: the organiser hands these out ---------
  if (pathname === '/api/people' || pathname.startsWith('/api/people/')) {
    if (!me.organiser) return sendJson(res, 403, { error: 'Only ' + people()[0].name + ' can see everyone’s sign-in codes.' });
    if (method === 'GET' && pathname === '/api/people') {
      const base = originOf(req);
      return sendJson(res, 200, {
        people: people().map((p) => Object.assign(publicPerson(p), { link: base + '/in/' + p.token }))
      });
    }
    const m = pathname.match(/^\/api\/people\/([a-z0-9-]{1,40})\/(qr|newlink)$/);
    const person = m && personById(m[1]);
    if (!person) return sendJson(res, 404, { error: 'Nobody by that name.' });
    if (method === 'GET' && m[2] === 'qr') return sendSvg(res, await qrSvg(originOf(req) + '/in/' + person.token));
    if (method === 'POST' && m[2] === 'newlink') {
      const list = people();
      const target = list.find((p) => p.id === person.id);
      target.token = longToken();
      await store.set('people', list);
      // A new link signs out every phone using the old one, including your
      // own if it is yours, so put this phone straight back in.
      const headers = target.id === me.id ? { 'Set-Cookie': signInCookie(req, target) } : undefined;
      return sendJson(res, 200, Object.assign(publicPerson(target), { link: originOf(req) + '/in/' + target.token }), headers);
    }
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  // ---- Writing your own quiz -------------------------------------------
  if (method === 'GET' && pathname === '/api/setup') return sendJson(res, 200, setupInfo(me));

  if (pathname === '/api/bank') {
    if (method === 'GET') return sendJson(res, 200, bankOf(me.id));
    if (method === 'POST') {
      let input;
      try { input = await readBody(req, 512 * 1024); }
      catch (e) { return sendJson(res, 400, { error: 'Could not read those questions.' }); }
      const checked = tidyBank(input);
      if (checked.error) return sendJson(res, 400, { error: checked.error });
      // Photos must be your own uploads. Ones no question shows any more
      // are thrown away, once they are old enough not to be mid-upload.
      const used = imagesIn(checked.bank);
      const mine = await store.listBlobs(me.id);
      for (const id of used) {
        if (!mine.some((b) => b.id === id)) return sendJson(res, 400, { error: 'One of those photos has gone. Add it again.' });
      }
      await store.set('bank:' + me.id, checked.bank);
      for (const blob of mine) {
        if (!used.has(blob.id) && Date.now() - blob.created > 60 * 60 * 1000) await store.deleteBlob(blob.id);
      }
      return sendJson(res, 200, checked.bank);
    }
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  // ---- Photos for the photo rounds: yours alone -------------------------
  if (method === 'POST' && pathname === '/api/image') {
    let data;
    try { data = await readRaw(req, IMAGE_MAX_BYTES); }
    catch (e) { return sendJson(res, 413, { error: 'That photo is too big to keep.' }); }
    const type = imageType(data);
    if (!type) return sendJson(res, 400, { error: 'That is not a photo Quizmass can show. Use a JPEG or PNG.' });
    if ((await store.listBlobs(me.id)).length >= IMAGES_EACH) {
      return sendJson(res, 409, { error: 'You have ' + IMAGES_EACH + ' photos saved. Delete some photo questions first.' });
    }
    const id = crypto.randomBytes(12).toString('hex');
    await store.putBlob(id, me.id, type, data);
    return sendJson(res, 200, { id });
  }
  const imageMatch = pathname.match(/^\/api\/image\/([a-f0-9]{24})$/);
  if (method === 'GET' && imageMatch) {
    const blob = await store.getBlob(imageMatch[1]);
    if (!blob || blob.owner !== me.id) return sendJson(res, 404, { error: 'No such photo.' });
    res.writeHead(200, {
      'Content-Type': blob.type,
      'Content-Length': blob.data.length,
      'Cache-Control': 'private, max-age=86400',
      'X-Content-Type-Options': 'nosniff'
    });
    return res.end(blob.data);
  }

  // ---- Ready-made questions to say yes or no to --------------------------
  if (method === 'GET' && pathname === '/api/suggest') return sendJson(res, 200, SUGGESTIONS);

  // ---- A TikTok link: which video is it? ---------------------------------
  if (method === 'GET' && pathname === '/api/tiktok') {
    return sendJson(res, 200, await checkTikTok(url.searchParams.get('url') || ''));
  }

  // ---- Is this YouTube video there, and may it play on other sites? -----
  if (method === 'GET' && pathname === '/api/youtube') {
    const id = url.searchParams.get('id') || '';
    if (!YOUTUBE_ID.test(id)) return sendJson(res, 400, { ok: false, error: 'That does not look like a YouTube link.' });
    return sendJson(res, 200, await checkYouTube(id));
  }

  // ---- Secret Santa ------------------------------------------------------
  if (pathname === '/api/santa' && method === 'GET') return sendJson(res, 200, santaView(me));
  if (pathname.startsWith('/api/santa/') && method === 'POST') {
    const body = await readBody(req).catch(() => ({}));
    const what = pathname.slice('/api/santa/'.length);
    const s = santa();

    if (what === 'open') {
      if (!s.matches) return sendJson(res, 409, { error: 'The names have not been drawn yet.' });
      const receiver = personById(s.matches[me.id]);
      if (!receiver) return sendJson(res, 409, { error: 'The names were drawn without you. Ask ' + people()[0].name + ' to start the draw again.' });
      if (!s.opened[me.id]) { s.opened[me.id] = Date.now(); await store.set('santa', s); }
      return sendJson(res, 200, { name: receiver.name, budget: s.budget, date: s.date, note: s.note });
    }

    if (!me.organiser) return sendJson(res, 403, { error: 'Only ' + people()[0].name + ' runs the draw.' });
    const ids = people().map((p) => p.id);

    if (what === 'settings') {
      if (s.matches) return sendJson(res, 409, { error: 'The names are already drawn. Start again to change these.' });
      s.budget = clean(body.budget, 30);
      s.date = clean(body.date, 40);
      s.note = clean(body.note, 300);
      s.pairs = (Array.isArray(body.pairs) ? body.pairs : [])
        .filter((p) => Array.isArray(p) && p.length === 2 && ids.includes(p[0]) && ids.includes(p[1]) && p[0] !== p[1])
        .slice(0, 10)
        .map((p) => [p[0], p[1]]);
      await store.set('santa', s);
      return sendJson(res, 200, santaView(me));
    }
    if (what === 'draw') {
      if (s.matches) return sendJson(res, 409, { error: 'The names are already drawn.' });
      if (ids.length < 3) return sendJson(res, 409, { error: 'You need at least three people.' });
      const matches = santaDraw(ids, s.pairs);
      if (!matches) return sendJson(res, 409, { error: 'Nobody can be matched with those people kept apart. Remove a pair and try again.' });
      s.matches = matches;
      s.opened = {};
      s.drawnAt = Date.now();
      await store.set('santa', s);
      return sendJson(res, 200, santaView(me));
    }
    if (what === 'reset') {
      if (body.confirm !== 'start again') return sendJson(res, 400, { error: 'Confirm you want to start again.' });
      s.matches = null;
      s.opened = {};
      s.drawnAt = null;
      await store.set('santa', s);
      return sendJson(res, 200, santaView(me));
    }
    return sendJson(res, 404, { error: 'Unknown endpoint.' });
  }

  // ---- Playing -------------------------------------------------------------
  if (method === 'GET' && pathname === '/api/games') return sendJson(res, 200, { games: liveGames() });

  if (method === 'POST') {
    let body;
    try { body = await readBody(req); }
    catch (e) { return sendJson(res, 400, { error: 'Could not read that request.' }); }

    if (pathname === '/api/host') {
      const chosen = hostConfig(me, body);
      if (chosen.error) return sendJson(res, 400, { error: chosen.error });
      if (chosen.config.host.title !== me.title) {
        const list = people();
        list.find((p) => p.id === me.id).title = chosen.config.host.title;
        await store.set('people', list);
      }
      const game = createGame(chosen.config, joinHostFor(req));
      return sendJson(res, 200, { pin: game.pin, token: game.hostToken });
    }

    if (pathname === '/api/join') {
      const pin = clean(body.pin, 8);
      const game = games.get(pin);
      if (!game) return sendJson(res, 404, { error: 'No game with that PIN. Check the big screen.' });
      // Back again (a refreshed page, a second phone): carry on as before.
      for (const [playerToken, player] of game.players) {
        if (player.personId === me.id) {
          return sendJson(res, 200, { token: playerToken, name: player.name, pin: game.pin, host: game.host });
        }
      }
      if (game.players.size >= MAX_PLAYERS) return sendJson(res, 409, { error: 'That game is full.' });
      const playerToken = token();
      game.players.set(playerToken, {
        id: crypto.randomBytes(6).toString('hex'),
        personId: me.id,
        name: me.name, score: 0, streak: 0, last: null
      });
      broadcast(game);
      return sendJson(res, 200, { token: playerToken, name: me.name, pin: game.pin, host: game.host });
    }

  }

  return sendJson(res, 404, { error: 'Unknown endpoint.' });
}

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

  // Render (and most proxies) close a quiet connection, so keep it chatty.
  const keepAlive = setInterval(() => {
    try { res.write(': ping\n\n'); } catch (e) {}
  }, 15000);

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
  tidyPairings();
}, 15 * 60 * 1000).unref();

// What the host screen tells people to type when Quizmass runs on a laptop
// at home. The browser's own origin is no use there: a host opening
// localhost:3000 would read out an address that only works on their machine.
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

const ready = (async () => {
  await store.open();
  await ensurePeople();
})();

if (require.main === module) {
  ready.then(() => {
    server.listen(PORT, () => {
      const base = (process.env.RENDER_EXTERNAL_URL || 'http://localhost:' + PORT).replace(/\/$/, '');
      const organiser = people()[0];
      console.log('');
      console.log('  Quizmass is running (' + (store.kind === 'postgres' ? 'Postgres' : 'saved to a file') + ').');
      console.log('  ' + base);
      console.log('');
      console.log('  ' + organiser.name + ', sign in with:');
      console.log('  ' + base + '/in/' + organiser.token);
      console.log('  then open People to hand everyone else their QR code.');
      console.log('');
    });
  }).catch((e) => {
    console.error('Quizmass could not start: ' + e.message);
    process.exit(1);
  });
}

module.exports = { server, ready, store, games, createGame, hostConfig, QUIZ, SUGGESTIONS, tidyBank, roundsFor, santaDraw, people, ensurePeople, checkTikTok };
