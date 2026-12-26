#!/usr/bin/env node
'use strict';

// Quizzmass server.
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
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const ChristmasQR = require('./christmasqr');
const invaders = require('./invaders');

const BASE_QUIZ = require('./data/questions.js');
const MORE_QUIZ = require('./data/general.js');
const HOSTED_QUIZ = require('./data/hosted.js');
const TIMELINE_QUIZ = require('./data/timeline.js');
const SOUNDTRACK = require('./data/soundtrack.js');
const PARTY_QUIZ = require('./data/party.js');
const HAIR_QUIZ = require('./data/hair.js');
const CLIP_QUIZ = require('./data/clips.js');
const MEME_QUIZ = require('./data/memes.js');
const HEADS_QUIZ = require('./data/headsup.js');
const SUGGESTIONS = require('./data/suggestions.js');
// A second helping, added to each subject as genres of its own.
const MORE_SUGGESTIONS = require('./data/suggestions-more.js');
for (const topic of SUGGESTIONS.topics) topic.genres = topic.genres.concat(MORE_SUGGESTIONS[topic.id] || []);
for (const extra of require('./data/suggestions-extra.js')) {
  const genre = SUGGESTIONS.topics.find((t) => t.id === extra.topic).genres.find((g) => g.id === extra.genre);
  if (!genre.questions.includes(extra.questions[0])) genre.questions = genre.questions.concat(extra.questions);
}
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

// When people arrive, as Name:YYYY-MM-DD. Anyone not listed is already here.
// This only fills in the dates the first time; the organiser changes them on
// the Everyone page after that.
const ARRIVALS = process.env.QUIZMASS_ARRIVALS === undefined
  ? 'Isla:2026-12-20,Autumn:2026-12-20,Rachel:2026-12-24,Orlando:2026-12-24'
  : process.env.QUIZMASS_ARRIVALS;
const TIMEZONE = process.env.QUIZMASS_TIMEZONE || 'Europe/London';

// How long each question stays open. Listening rounds need longer.
const PACES = {
  relaxed: { name: 'Relaxed', question: 35, tune: 50 },
  normal:  { name: 'Normal',  question: 25, tune: 40 },
  quick:   { name: 'Quick fire', question: 15, tune: 30 }
};
const TITLES = ['Quizzmasster', 'Quizzmasstress'];
// Titles saved before the name gained its second z keep working.
function titleOf(value) { return String(value || '').replace(/^Quizmass/, 'Quizzmass'); }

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
//   buzz   on the buzzers: shout the answer, and the host says who was first
//   survey a board of top answers, played in two teams
//   intro  beat the intro: a song a little at a time, worth less the more you hear
//   reveal a photo that starts out blurred or close up and slowly clears
//   timeline  a card with a year, slotted into your own line of years
//   emoji     a film or a song written in emojis, four answers
//   closest   a number question: everyone types a guess, and the nearest win
//   likely    who is most likely to: vote for someone in the room
//   bluff     everyone writes a fake answer, then all try to pick the real one
//   charades  one phone gets the prompt, and its owner acts it out
//   wager     double or nothing: stake your points, then answer
//   rather    would you rather: two choices, and you score for siding with the room
//   niche     most niche wins: everyone types an answer, and the host picks the most obscure
//   headsup   who am I?: one name a question, dealt into turns of eight; one player guesses who they are from yes-or-no questions; the name is on the telly behind them
// One more is never written, only dealt in by the game itself:
//   santa     guess who your Secret Santa was
const STYLES = ['quiz', 'song', 'video', 'whatnext', 'lyric', 'photo', 'hair', 'buzz', 'survey', 'intro', 'reveal', 'timeline',
  'emoji', 'closest', 'likely', 'bluff', 'charades', 'wager', 'niche', 'rather', 'headsup'];
// The party rounds: each has its own way of answering and of scoring.
const PARTY = ['closest', 'likely', 'bluff', 'charades', 'wager', 'niche', 'rather', 'headsup', 'santa'];
// Who Am I?: names in a turn, seconds for each name (it then counts as a pass), how long a name
// stays bright on the telly, and what each one guessed is worth.
const HEADSUP = { names: 8, seconds: 30, showMs: 20000, points: 300, title: 'Who Am I?' };
// Most niche wins: how long to type, what the winner gets, and how long an answer may be.
const NICHE = { seconds: 45, points: 1000, text: 60 };
const PARTY_STYLES = PARTY.filter((k) => k !== 'santa');
const CLOSEST_POINTS = [1000, 600, 300];   // nearest, second nearest, third
const CLOSEST_EXACT = 250;                 // on top, for a guess that is spot on
const CLOSEST_MAX = 1e9;
const LIKELY_POINTS = 500;                 // for voting with the room
const BLUFF_TRUTH = 1000;                  // for picking the real answer
const BLUFF_FOOL = 500;                    // for each person your fake takes in
const SANTA_POINTS = 1000;
const WAGER_FLOOR = 500;                   // what someone with nothing may still stake
const STAKE_SECONDS = 25;
const CHARADES_EXTRA = 20;                 // seconds on top of the longer clock
const TOPICS = ['music', 'film', 'food', 'nature', 'history', 'geography', 'mixed'];
const GENERAL_TOPICS = ['food', 'nature', 'history', 'geography', 'mixed'];
const QUOTE_ROUNDS = ['first-lines', 'famous-lines'];
const LISTENING = ['tune', 'song', 'video', 'whatnext', 'lyric', 'timeline'];   // rounds that get the longer clock
const FIRST_WINS = ['hair', 'grid'];
// Rounds the host runs by hand, from the remote on their phone: no clock,
// no letters to tap, and the answers are said out loud.
const HOSTED = ['buzz', 'survey', 'intro', 'reveal'];
// Of those, the ones with a single answer that is buzzed for and said out
// loud, and the host says right or wrong.
const BUZZED = ['buzz', 'intro', 'reveal'];
// Beat the intro: how much of the song each go plays, and what it is worth.
const INTRO_STEPS = [
  { ms: 1000, points: 1000 }, { ms: 2000, points: 800 }, { ms: 4000, points: 600 },
  { ms: 8000, points: 400 }, { ms: 15000, points: 200 }
];
// Slow reveal: worth this while it is a blur, falling to this once it is clear.
const REVEAL_TOP = 1000, REVEAL_FLOOR = 300;
// Timeline: a card that lands is worth this much more for every card already
// on your line, because the gaps it has to fit keep getting smaller.
const LINE_BONUS = 100, LINE_BONUS_MAX = 500;
// A timeline round played as a card game: one player's turn at a time, the
// rest call it right or wrong, and the first to this many cards wins.
const CARDS = { target: 5, targets: [3, 5, 7], callMs: 10000, call: 150, win: 1000 };
const TEAM_NAMES = { a: 'Holly', b: 'Ivy' };
const SURVEY_SCALE = 10;        // a board's points, times this, for each of the winning team
const BREAKS = ['lobby', 'roundend', 'final'];   // when phones play noughts and crosses
// Once an answer is up, the game moves on by itself after this long, so the
// host does not have to press Next every time. The host can make it wait.
// It leaves alone the rounds where the host still has things to turn over.
// What happens next? waits for its video to finish, or this long at most.
// A celebration for a long run of right answers: a moment after the answer goes up, for a few seconds.
const STREAK = { at: 12, delayMs: 3000, ms: 5000 };
const AUTO_NEXT = { ms: 5000, not: ['survey', 'santa'], payoffMs: 90000 };
// Before each question there is a short count, so everyone is looking at
// the right screen when it starts. A top-answers board opens on its teams
// instead, so it has none.
// rulesMs: the count before the first question of a round with double points or wrong answers counting, long enough to read why.
const READY = { ms: 3000, rulesMs: 9000, not: ['survey'] };
// Two switches the host sets for a round: "double points", for everyone, and
// "wrong answers count", the only time points are lost.
const DOUBLE = { not: ['survey', 'santa'] };
const PENALTY = { points: 500, kinds: ['quiz', 'song', 'tune', 'lyric', 'video', 'whatnext', 'photo', 'hair', 'emoji', 'timeline', 'buzz', 'intro', 'reveal'] };
// The league: a game's quiz points only decide that game. What goes on the
// table is where you came.
// keep: games listed for a season; seasons: past seasons kept as history.
const LEAGUE = { places: [5, 3, 2], part: 1, minPlayers: 2, keep: 400, seasons: 60 };
// QuizzBot-Tom: the quizmaster for when nobody is hosting. He only runs
// rounds that need no host, and on phones alone only ones that need no telly.
const TOM = {
  id: 'tom', name: 'QuizzBot-Tom', rounds: 3, roundChoices: [2, 3, 5], breakMs: 9000,
  telly: ['quiz', 'lyric', 'emoji', 'tune', 'timeline', 'closest', 'likely'], spotify: ['song'], phones: ['quiz', 'lyric', 'emoji']
};

// Rounds written before styles and subjects were separate called a words
// round "music", "film" or "mixed". Read those as what they meant.
function shapeOf(round) {
  let kind = round.kind, topic = round.topic;
  if (TOPICS.includes(kind)) { if (!TOPICS.includes(topic)) topic = kind; kind = 'quiz'; }
  if (kind !== 'tune' && !STYLES.includes(kind)) kind = 'quiz';
  if (!TOPICS.includes(topic)) {
    topic = kind === 'song' || kind === 'lyric' || kind === 'intro' ? 'music' : kind === 'video' || kind === 'tune' ? 'film' : 'mixed';
  }
  return { kind, topic };
}

const QUIZ = {
  tunes: Object.assign({}, BASE_QUIZ.tunes, HOSTED_QUIZ.tunes),
  rounds: BASE_QUIZ.rounds.concat(MORE_QUIZ.rounds, HOSTED_QUIZ.rounds, TIMELINE_QUIZ.rounds, PARTY_QUIZ.rounds, HAIR_QUIZ.rounds, CLIP_QUIZ.rounds, MEME_QUIZ.rounds, HEADS_QUIZ.rounds).map((r) => {
    const round = Object.assign({}, r, shapeOf(r));
    // The piano tunes and the soundtrack round belong to both nights.
    if (r.kind === 'tune' || r.id === 'music-at-the-movies') round.also = ['music', 'film'];
    // The real recordings, for a telly with Spotify.
    const songs = SOUNDTRACK.rounds[r.id];
    if (r.kind === 'tune' || songs) {
      round.questions = r.questions.map((q) => {
        const song = r.kind === 'tune' ? SOUNDTRACK.tunes[q.tune] : songs[q.a[q.c]];
        return song && !q.song ? Object.assign({}, q, { song }) : q;
      });
    }
    if (r.kind === 'tune') round.blurb = 'It plays by itself. Name the film. The real recording with Spotify, the telly’s own piano without.';
    return round;
  })
};

function suits(type, round, own) {
  if (type === 'own') return !!own;
  if (type === 'christmas') return true;
  // Some rounds only make sense on the night itself.
  if (round.only) return round.only.includes(type);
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
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.mid': 'audio/midi'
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
      title: had && TITLES.includes(titleOf(had.title)) ? titleOf(had.title) : TITLES[0],
      organiser: i === 0
    };
  });
  if (JSON.stringify(list) !== JSON.stringify(before)) await store.set('people', list);
}

// Until the organiser has a PIN, there is nobody to hand out the codes. So
// the first visitor may set the site up as the organiser, on the page itself,
// by choosing that PIN. From then on the PIN is the organiser's own way in on
// any phone or laptop: no code to find, and no dead end if the setting up was
// done in the wrong browser.
function organiserPin() { const p = store.get('pin'); return p && p.salt && p.hash ? p : null; }
function firstRun() { return !organiserPin(); }
function validPin(pin) { return typeof pin === 'string' && /^\d{4,8}$/.test(pin); }
function pinHash(pin, salt) { return crypto.scryptSync(pin, salt, 32).toString('hex'); }
async function setPin(pin) {
  const salt = crypto.randomBytes(16).toString('hex');
  await store.set('pin', { salt, hash: pinHash(pin, salt) });
}
function pinMatches(pin) {
  const p = organiserPin();
  return !!p && validPin(pin) && safeEqual(pinHash(pin, p.salt), p.hash);
}
// A PIN is short, so wrong guesses are counted: five and it locks for ten
// minutes, then twice as long each time it happens again, up to four hours.
const pinTries = { wrong: 0, locks: 0, until: 0 };
// Null if the PIN is the organiser's, or why not.
function organiserPinRefused(pin) {
  const wait = pinTries.until - Date.now();
  if (wait > 0) return { status: 429, error: 'Too many wrong PINs. Try again in ' + Math.ceil(wait / 60000) + (wait <= 60000 ? ' minute.' : ' minutes.') };
  if (!pinMatches(pin)) {
    pinTries.wrong += 1;
    if (pinTries.wrong >= 5) {
      pinTries.wrong = 0;
      pinTries.until = Date.now() + Math.min(4 * 60, 10 * Math.pow(2, pinTries.locks)) * 60000;
      pinTries.locks += 1;
    }
    return { status: 401, error: 'That is not the PIN.' };
  }
  pinTries.wrong = 0; pinTries.locks = 0; pinTries.until = 0;
  return null;
}

// The address on its own is enough to get in, the first time: a visitor who
// is not signed in taps their own name. Each name works once, and the
// organiser's is never on the list (they have a PIN). After that the name is
// taken, until the organiser makes that person a new code.
function joined() { return store.get('joined') || {}; }
async function markJoined(person) {
  const map = joined();
  if (map[person.id]) return;
  map[person.id] = Date.now();
  await store.set('joined', map);
}
// Anyone who has unwrapped their Secret Santa has plainly been here too.
// (Unless the organiser has since freed the name with a new code: false.)
function hasJoined(person) {
  const at = joined()[person.id];
  return at === false ? false : !!at || !!(santa().opened || {})[person.id];
}
// Signing in is: tap your own name, then your own PIN. The first time you
// tap your name you choose the PIN; after that it lets you in on any phone
// or laptop. The organiser's PIN is the one the site was set up with.
function personPins() { return store.get('pins') || {}; }
function personPin(person) { const p = personPins()[person.id]; return p && p.salt && p.hash ? p : null; }
async function setPersonPin(person, pin) {
  const map = personPins();
  const salt = crypto.randomBytes(16).toString('hex');
  map[person.id] = { salt, hash: pinHash(pin, salt) };
  await store.set('pins', map);
}
async function clearPersonPin(person) {
  const map = personPins();
  if (!map[person.id]) return;
  delete map[person.id];
  await store.set('pins', map);
}
// Wrong guesses at one person's PIN: five and that name locks for ten minutes.
const personTries = new Map();
function possessive(name) { return name + (/s$/i.test(name) ? '’' : '’s'); }
const PERSON_LOCK_MS = 10 * 60 * 1000;
// The names on the sign-in page, and whether each has a PIN yet.
function whoList() {
  if (firstRun()) return [];
  return people().map((p) => ({ id: p.id, name: p.name, organiser: !!p.organiser, hasPin: p.organiser ? true : !!personPin(p) }));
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

// "Open on my phone": a screen that is signed in shows a QR code, and the
// phone that scans it is signed in as the same person, on the same page.
// The code only lasts a few minutes, so a photo of the screen is no use later.
const handoffs = new Map();   // code -> {created, personId, to}
const HANDOFF_MS = 3 * 60 * 1000;
function tidyHandoffs() {
  const now = Date.now();
  for (const [code, h] of handoffs) if (now - h.created > HANDOFF_MS) handoffs.delete(code);
}
// Only ever send a phone to one of Quizzmass's own pages.
function handoffTarget(to) {
  if (['/santa', '/people', '/host?write'].includes(to)) return to;
  return typeof to === 'string' && /^\/play\?pin=\d{4}$/.test(to) ? to : '/';
}

/* ------------------------------------------------------------------ *
 * The site's own address
 *
 * Quizzmass can be given its own address (QUIZMASS_HOME, say quizzmass.com)
 * on top of the one the host hands out. Once that address really does serve
 * this site, page visits to any other address are sent on to it, and anyone
 * already signed in is carried across, so the links people already have keep
 * working and nobody has to sign in again.
 * ------------------------------------------------------------------ */
function cleanHost(value) {
  const host = String(value || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[\/?#].*$/, '');
  return /^[a-z0-9.-]+(:\d+)?$/.test(host) ? host : '';
}
const home = {
  host: cleanHost(process.env.QUIZMASS_HOME !== undefined ? process.env.QUIZMASS_HOME : (process.env.RENDER ? 'quizzmass.com' : '')),
  live: false,      // true once the address has been seen serving this site
  checked: 0,
  checking: false,
  manual: false     // tests set live by hand
};
const HOME_RETRY_MS = 60 * 1000;         // while waiting for the address to start working
const HOME_RECHECK_MS = 10 * 60 * 1000;  // once it does

// Every copy of the site that shares this database has the same mark, so
// the address can be told apart from anything else that answers on it.
function siteMark() { return (store.get('site') || {}).mark || ''; }
async function ensureSite() {
  if (!siteMark()) await store.set('site', { mark: crypto.randomBytes(12).toString('base64url') });
}

// Ask the address for its mark. Only ever run when somebody visits, never
// on a timer, so it does not keep a sleeping site awake.
function checkHome() {
  if (!home.host || home.manual || home.checking) return;
  home.checking = true;
  home.checked = Date.now();
  let settled = false;
  const done = (ok) => {
    if (settled) return;
    settled = true;
    home.checking = false;
    if (ok !== home.live) console.log('  ' + home.host + (ok ? ' is serving this site: sending everyone there.' : ' is not serving this site (yet).'));
    home.live = ok;
  };
  try {
    const req = https.get({ host: home.host, path: '/healthz', timeout: 8000, headers: { 'User-Agent': 'quizmass' } }, (res) => {
      let raw = '';
      res.on('data', (c) => { raw += c; if (raw.length > 2000) req.destroy(); });
      res.on('end', () => {
        let ok = false;
        try { ok = res.statusCode === 200 && !!siteMark() && JSON.parse(raw).site === siteMark(); } catch (e) {}
        done(ok);
      });
      res.on('error', () => done(false));
    });
    req.on('timeout', () => req.destroy());
    req.on('error', () => done(false));
    req.on('close', () => done(false));
  } catch (e) { done(false); }
}

// Where a page visit should go instead, or '' to answer it here.
function movedTo(req, url) {
  if (!home.host || req.method !== 'GET') return '';
  const host = (req.headers.host || '').toLowerCase();
  if (!host || host === home.host) return '';
  const p = url.pathname;
  if (p.startsWith('/api/') || p.startsWith('/spotify/') || /\.[a-z0-9]+$/i.test(p)) return '';
  if (Date.now() - home.checked > (home.live ? HOME_RECHECK_MS : HOME_RETRY_MS)) checkHome();
  if (!home.live) return '';
  const base = 'https://' + home.host;
  const target = /^\/(?!\/)/.test(p) ? p + url.search : '/';
  const who = whoIs(req);
  // Sign-in links carry their own sign-in; everyone else signed in gets a
  // code that signs them in at the new address, good once and briefly.
  if (!who || /^\/(in|go)\//.test(p)) return base + target;
  tidyHandoffs();
  if (handoffs.size > 500) return base + target;
  let code;
  do { code = crypto.randomBytes(9).toString('base64url'); } while (handoffs.has(code));
  handoffs.set(code, { created: Date.now(), personId: who.id, to: target, once: true });
  return base + '/go/' + code;
}

// Christmas QR codes (christmasqr.js): a gift tag for joining a game, a
// festive square for every other code. Both are plain QR codes underneath.
function qrSvg(text, kind) {
  return Promise.resolve(kind === 'tag' ? ChristmasQR.giftTag(text) : ChristmasQR.square(text));
}

/* ------------------------------------------------------------------ *
 *  Everyone's own questions
 * ------------------------------------------------------------------ */

const BANK_LIMITS = { rounds: 20, questions: 60, q: 240, answer: 90, note: 200, name: 40 };
const SONG_QUESTION = 'What’s that song?';
const VIDEO_QUESTION = 'Which film is this from?';
const NEXT_QUESTION = 'What happens next?';
// What happens next?: the start shown before the question, and how much
// more it plays at the answer.
const NEXT_TEASE_MAX = 30;
const NEXT_REVEAL_MAX = 180;
// Video files you upload for it: short clips, and not too many of them.
const VIDEO_MAX_BYTES = 40 * 1024 * 1024;
const VIDEOS_EACH = 15;
const PHOTO_QUESTION = 'Who is this?';
const HAIR_QUESTION = 'Whose hair is it anyway?';
// What a hair question said before the round was named.
const OLD_HAIR_QUESTION = 'Whose hair is this?';
const INTRO_QUESTION = 'Beat the intro';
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
// Every video file of your own that a bank plays.
function videosIn(bank) {
  const ids = new Set();
  for (const r of bank.rounds) for (const q of r.questions) if (q.video && q.video.site === 'file') ids.add(q.video.id);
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
      if (PARTY_STYLES.includes(kind)) {
        const made = partyQuestion(kind, item, where);
        if (made.error) return made;
        questions.push(made.question);
        continue;
      }
      let song = null;
      // A song round must name its song. A lyric round may, to play the
      // lead-in from Spotify, and then says where the lead-in stops.
      if (kind === 'song' || kind === 'intro' || ((kind === 'lyric' || kind === 'timeline') && item.song && clean(item.song.title, 120))) {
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
      if (kind === 'video' || kind === 'whatnext') {
        const v = item.video || {};
        const next = kind === 'whatnext';
        // What happens next? can also play a video file of your own.
        const site = v.site === 'tiktok' ? 'tiktok' : next && v.site === 'file' ? 'file' : 'youtube';
        const idOk = { tiktok: TIKTOK_ID, youtube: YOUTUBE_ID, file: IMAGE_ID }[site];
        if (typeof v.id !== 'string' || !idOk.test(v.id)) {
          return { error: where + (next ? ' needs a video: a YouTube or TikTok link, or a video you upload.' : ' needs a YouTube or TikTok link.') };
        }
        // Whole seconds for a clip; to a tenth for What happens next?, whose start is often 1.5 or 2.5.
        const secs = next ? (n) => Math.round(Number(n) * 10) / 10 : (n) => Math.round(Number(n));
        const start = secs(Number(v.start) || 0);
        const end = secs(v.end);
        if (start < 0 || start > 6 * 3600) return { error: where + ' starts at an odd time.' };
        if (!Number.isFinite(end) || end <= start) return { error: where + ' must stop after it starts.' };
        if (next) {
          if (end - start > NEXT_TEASE_MAX) return { error: where + ' shows more than ' + NEXT_TEASE_MAX + ' seconds before the question. Keep the start short.' };
        } else if (end - start > VIDEO_MAX_SECONDS) return { error: where + ' is longer than five minutes. Keep clips short.' };
        video = { id: v.id, start, end };
        if (site !== 'youtube') video.site = site;
        if (next) {
          // Where the answer stops playing. Left out, it plays to the end of the video.
          if (v.upto !== undefined && v.upto !== null && v.upto !== '') {
            const upto = secs(v.upto);
            if (!Number.isFinite(upto) || upto <= end) return { error: where + ' must play on past where the start stops.' };
            if (upto - end > NEXT_REVEAL_MAX) return { error: where + ' plays on for more than three minutes. Stop it sooner.' };
            video.upto = upto;
          }
        } else if (v.hide === true) {
          // Sound only: the picture stays covered until the answer is shown.
          video.hide = true;
        }
      }
      let image = null;
      if (kind === 'photo' || kind === 'hair' || kind === 'reveal') {
        const im = item.image || {};
        if (typeof im.id !== 'string' || !IMAGE_ID.test(im.id)) return { error: where + ' needs a photo.' };
        image = { id: im.id };
        // A slow reveal starts as a blur unless it is told to start close up.
        if (kind === 'reveal' && im.fx === 'zoom') image.fx = 'zoom';
        if (kind === 'hair' || image.fx === 'zoom') {
          const unit = (n) => Math.round(Math.min(1, Math.max(0, Number(n))) * 1000) / 1000;
          const x = Number(im.x), y = Number(im.y), zoom = Number(im.zoom);
          image.x = Number.isFinite(x) ? unit(x) : 0.5;
          image.y = Number.isFinite(y) ? unit(y) : 0.25;
          image.zoom = Number.isFinite(zoom) ? Math.round(Math.min(8, Math.max(1.5, zoom)) * 10) / 10 : 4;
        }
      }
      if (kind === 'timeline') {
        // A card: what it is, and its year. The year is the answer.
        const year = Math.round(Number(item.year));
        if (!Number.isInteger(year) || year < 1000 || year > 2100) return { error: where + ' needs its year, like 1984.' };
        const what = clean(item.q, BANK_LIMITS.q) || (song ? clean(song.title + (song.artist ? ', ' + song.artist : ''), BANK_LIMITS.q) : '');
        if (!what) return { error: where + ' needs to say what it is.' };
        const card = { q: what, year, a: [String(year)], c: 0 };
        const cardNote = clean(item.note, BANK_LIMITS.note);
        if (cardNote) card.note = cardNote;
        if (song) card.song = song;
        questions.push(card);
        continue;
      }
      if (kind === 'survey') {
        // A board: a question and three to eight answers with points.
        const asked = clean(item.q, BANK_LIMITS.q);
        if (!asked) return { error: where + ' has no question.' };
        const rows = (Array.isArray(item.board) ? item.board : [])
          .map((r) => ({ t: clean(r && r.t, 60), p: Math.round(Number(r && r.p)) }));
        if (rows.length < 3 || rows.length > 8 || rows.some((r) => !r.t)) {
          return { error: where + ' needs three to eight answers on its board, none blank.' };
        }
        if (rows.some((r) => !Number.isInteger(r.p) || r.p < 1 || r.p > 99)) {
          return { error: where + ' needs points from 1 to 99 beside every answer.' };
        }
        rows.sort((x, y) => y.p - x.p);
        const board = { q: asked, board: rows };
        const boardNote = clean(item.note, BANK_LIMITS.note);
        if (boardNote) board.note = boardNote;
        questions.push(board);
        continue;
      }
      const q = clean(item.q, BANK_LIMITS.q) ||
        (kind === 'song' ? SONG_QUESTION : kind === 'intro' ? INTRO_QUESTION : kind === 'whatnext' ? NEXT_QUESTION : video ? VIDEO_QUESTION : kind === 'hair' ? HAIR_QUESTION : image ? PHOTO_QUESTION : '');
      if (!q) return { error: where + (kind === 'lyric' ? ' has no line.' : ' has no question.') };
      let a = (Array.isArray(item.a) ? item.a : []).map((x) => clean(x, BANK_LIMITS.answer));
      let c = Number(item.c);
      // The answer to an intro is its song, unless the host wrote another.
      if (kind === 'intro' && !(a.length === 1 && a[0])) {
        a = [clean(song.title + (song.artist ? ' by ' + song.artist : ''), BANK_LIMITS.answer)];
      }
      if (BUZZED.includes(kind)) {
        // Shouted out, so there is just the one answer: the right one.
        if (a.length !== 1 || !a[0]) return { error: where + ' needs its answer.' };
        c = 0;
      } else {
        if (a.length < 2 || a.length > 4 || a.some((x) => !x)) return { error: where + ' needs two to four answers, none blank.' };
        if (!Number.isInteger(c) || c < 0 || c >= a.length) return { error: where + ' has no right answer marked.' };
      }
      const note = clean(item.note, BANK_LIMITS.note);
      const question = { q, a, c };
      if (note) question.note = note;
      if (song) question.song = song;
      if (video) question.video = video;
      if (image) question.image = image;
      questions.push(question);
    }
    const made = { id, name, kind, topic, questions };
    if (kind === 'timeline' && raw.cards === true) {
      made.cards = true;
      made.target = CARDS.targets.includes(Number(raw.target)) ? Number(raw.target) : CARDS.target;
    }
    rounds.push(made);
  }
  return { bank: { rounds } };
}

// A question for one of the party rounds, as the editor sends it.
function partyQuestion(kind, item, where) {
  const q = clean(item.q, BANK_LIMITS.q);
  if (!q) return { error: where + (kind === 'charades' ? ' has nothing to act out.' : ' has no question.') };
  const answers = (Array.isArray(item.a) ? item.a : []).map((x) => clean(x, BANK_LIMITS.answer));
  let out;
  if (kind === 'closest') {
    const n = Number(item.n);
    if (item.n === '' || item.n == null || !Number.isFinite(n) || Math.abs(n) > CLOSEST_MAX) {
      return { error: where + ' needs its answer as a number.' };
    }
    out = { q, n: Math.round(n), a: [String(Math.round(n))], c: 0 };
    const unit = clean(item.unit, 20);
    if (unit) out.unit = unit;
  } else if (kind === 'rather') {
    if (!answers[0] || !answers[1]) return { error: where + ' needs its two choices.' };
    out = { q: q || 'Would you rather…', a: [answers[0], answers[1]], c: 0 };
  } else if (kind === 'likely' || kind === 'niche') {
    out = { q, a: [], c: 0 };
  } else if (kind === 'bluff') {
    if (!answers[0]) return { error: where + ' needs its real answer.' };
    out = { q, a: [answers[0]], c: 0 };
    // Fakes of the host's own, to pad the list out when few are playing.
    const lies = (Array.isArray(item.d) ? item.d : []).map((x) => clean(x, BANK_LIMITS.answer)).filter(Boolean).slice(0, 3);
    if (lies.length) out.d = lies;
  } else if (kind === 'charades' || kind === 'headsup') {
    out = { q, a: [q], c: 0 };
  } else {
    const c = Number(item.c);
    if (answers.length < 2 || answers.length > 4 || answers.some((x) => !x)) return { error: where + ' needs two to four answers, none blank.' };
    if (!Number.isInteger(c) || c < 0 || c >= answers.length) return { error: where + ' has no right answer marked.' };
    out = { q, a: answers, c };
  }
  if (kind === 'charades' || kind === 'wager') {
    const hint = clean(item.hint, 40);
    if (hint) out.hint = hint;
  }
  const note = clean(item.note, BANK_LIMITS.note);
  if (note) out.note = note;
  return { question: out };
}

// Guess your Secret Santa is dealt into the Christmas game once the names
// are drawn. With fewer than three in the draw there is nothing to guess.
function santaRound() {
  const s = santa();
  if (!s.matches || Object.keys(s.matches).length < 3) return null;
  return { id: 'guess-your-santa', name: 'Guess Your Secret Santa', kind: 'santa', topic: 'mixed',
    blurb: 'For after the presents are open. Everyone guesses who bought theirs.',
    questions: [{ q: 'Who was your Secret Santa?', a: [], c: 0 }] };
}

// The rounds a game of this type plays, copied so that editing a bank
// mid-game cannot pull a question out from under the players.
function roundsFor(type, personId) {
  const own = bankOf(personId).rounds
    .filter((r) => r.questions.length && suits(type, r, true))
    .map((r) => Object.assign({ id: r.id, name: r.name, kind: r.kind, topic: r.topic, own: true,
      blurb: r.cards ? r.questions.length + ' cards of your own, played as a card game.'
        : r.questions.length === 1 ? 'One question of your own.' : r.questions.length + ' questions of your own.',
      questions: JSON.parse(JSON.stringify(r.questions)).map((q) => (r.kind === 'hair' && q.q === OLD_HAIR_QUESTION ? Object.assign(q, { q: HAIR_QUESTION }) : q)) },
      r.cards ? { cards: true, target: r.target || CARDS.target } : {}));
  const builtIn = QUIZ.rounds.filter((r) => suits(type, r, false))
    .map((r) => Object.assign({}, r, { quote: QUOTE_ROUNDS.includes(r.id) }));
  const guess = type === 'christmas' ? santaRound() : null;
  return builtIn.concat(guess ? [guess] : [], own);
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

// A YouTube playlist's clips, read from YouTube's own public feed of it. The
// feed only ever lists a playlist's first fifteen videos.
const YOUTUBE_LIST = /^[A-Za-z0-9_-]{12,64}$/;
const YOUTUBE_IMPORT = { clips: 20 };
const youtubeLists = new Map();
function xmlText(text) {
  return String(text || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, '’').replace(/&amp;/g, '&');
}
async function youtubePlaylist(id) {
  if (!YOUTUBE_LIST.test(id)) return { ok: false, error: 'That does not look like a YouTube playlist link.' };
  const cached = youtubeLists.get(id);
  if (cached && Date.now() - cached.at < 10 * 60 * 1000) return cached.result;
  let result;
  try {
    const r = await fetch('https://www.youtube.com/feeds/videos.xml?playlist_id=' + id, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) {
      result = { ok: false, error: 'YouTube cannot find that playlist. It has to be public or unlisted.' };
    } else {
      const xml = (await r.text()).slice(0, 600000);
      const items = [];
      for (const entry of xml.split('<entry>').slice(1)) {
        const vid = (entry.match(/<yt:videoId>([A-Za-z0-9_-]{11})<\/yt:videoId>/) || [])[1];
        const title = clean(xmlText((entry.match(/<title>([^<]*)<\/title>/) || [])[1]), 200);
        const channel = clean(xmlText((entry.match(/<name>([^<]*)<\/name>/) || [])[1]), 100);
        if (vid && title && !items.some((it) => it.id === vid)) items.push({ id: vid, title, channel });
      }
      result = items.length ? { ok: true, items }
        : { ok: false, error: 'YouTube shows no videos in that playlist. It has to be public or unlisted.' };
    }
  } catch (e) {
    return { ok: false, error: 'Could not reach YouTube just now. Try again in a moment.' };
  }
  if (youtubeLists.size > 200) youtubeLists.clear();
  youtubeLists.set(id, { at: Date.now(), result });
  return result;
}

// Which video or playlist a pasted YouTube link points at. The answer is only
// ever an id: nothing is fetched from an address somebody typed.
function youtubeLinkIn(text) {
  text = clean(text, 400);
  if (YOUTUBE_ID.test(text)) return { id: text };
  let link;
  try { link = new URL(/^https?:\/\//i.test(text) ? text : 'https://' + text); } catch (e) { return null; }
  const host = link.hostname.replace(/^www\.|^m\.|^music\./, '');
  if (host !== 'youtu.be' && host !== 'youtube.com' && host !== 'youtube-nocookie.com') return null;
  let id = host === 'youtu.be' ? link.pathname.slice(1).split('/')[0] : link.searchParams.get('v');
  const m = link.pathname.match(/^\/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{11})/);
  if (!id && m) id = m[1];
  if (id && YOUTUBE_ID.test(id)) return { id };
  const list = link.searchParams.get('list') || '';
  return YOUTUBE_LIST.test(list) ? { list } : null;
}

/* ------------------------------------------------------------------ *
 *  The jukebox: one queue for the room, played on the telly
 *
 *  Anyone in the game adds to it from their phone. The telly does the
 *  playing, and, because it is the one connected to Spotify, the
 *  searching too: a phone's search is handed to the telly, and what it
 *  finds is handed back to that phone alone.
 * ------------------------------------------------------------------ */

const JUKE = { queue: 40, shown: 8, asks: 6, found: 9, text: 80 };
const SPOTIFY_PLAYABLE = /^spotify:(track|playlist|album):[A-Za-z0-9]{22}$/;

const SOUND_ROUNDS = { song: 1, tune: 1, video: 1, whatnext: 1, intro: 1 };
function newJuke() {
  return { now: null, queue: [], paused: false, n: 0, asks: [], spotify: false, found: new Map(), note: '', bg: null, musac: false, tune: '', next: null, volume: null };
}
function jukeNext(game) {
  const juke = game.juke;
  juke.now = juke.queue.shift() || null;
  juke.next = null;
  juke.paused = false;
}
// The cover of a song, album or playlist in the jukebox, or a clip's still.
const ART_URL = /^https:\/\/(?:[a-z0-9.-]+\.)?(?:spotifycdn\.com|scdn\.co)\/[A-Za-z0-9/_-]+$/;
function artOf(it) {
  if (it.kind === 'youtube') return 'https://i.ytimg.com/vi/' + String(it.ref).slice(0, 11) + '/mqdefault.jpg';
  return (it.track && it.track.art) || it.art || '';
}
function jukeArt(game, it) {
  if (it.kind !== 'spotify' || it.art) return;
  const ref = it.ref.split(':');
  spotifyAbout(ref[1], ref[2]).then((got) => { if (got.cover) { it.art = got.cover; if (games.get(game.pin) === game) broadcast(game); } }).catch(() => {});
}
function jukeAdd(game, who, items) {
  const juke = game.juke;
  let added = 0;
  for (const it of items) {
    if (juke.queue.length >= JUKE.queue) break;
    juke.n += 1;
    const item = { id: 'j' + juke.n, kind: it.kind, ref: it.ref, title: it.title, by: it.by || '', art: it.art || '', from: who.name, key: who.key };
    juke.queue.push(item);
    jukeArt(game, item);
    added += 1;
  }
  if (!added) return { error: 'The jukebox is full. Skip a few first.' };
  juke.note = '';
  if (!juke.now) jukeNext(game);
  broadcast(game);
  return { ok: true, added };
}
// What a search on the telly found, tidied before it goes to a phone.
function jukeFound(items) {
  const out = [];
  for (const it of Array.isArray(items) ? items : []) {
    if (!it || typeof it.uri !== 'string' || !SPOTIFY_PLAYABLE.test(it.uri)) continue;
    const title = clean(it.title, 120);
    if (!title) continue;
    out.push({ uri: it.uri, title, by: clean(it.by, 120), list: !it.uri.startsWith('spotify:track:'), art: ART_URL.test(it.art) ? it.art : '' });
    if (out.length >= JUKE.found) break;
  }
  return out;
}
function jukeAction(game, who, body) {
  const juke = game.juke;
  if (!juke) return { error: 'There is no jukebox in this game: it plays on a telly.' };
  const op = clean(body.op, 12);
  game.touchedAt = Date.now();
  switch (op) {
    case 'add': {
      const found = jukeFound([body.item])[0];
      if (!found) return { error: 'That cannot be played.' };
      return jukeAdd(game, who, [{ kind: 'spotify', ref: found.uri, title: found.title, by: found.by, art: found.art }]);
    }
    case 'search': {
      const text = clean(body.text, JUKE.text).replace(/\s+/g, ' ');
      if (text.length < 2) return { error: 'Type a song, a singer or a playlist.' };
      if (!juke.spotify) return { error: 'The telly is not connected to Spotify. Paste a YouTube link here.' };
      juke.asks = juke.asks.filter((a) => a.key !== who.key).slice(-(JUKE.asks - 1));
      juke.n += 1;
      juke.asks.push({ id: 'a' + juke.n, key: who.key, text });
      juke.found.set(who.key, { text, items: null, error: '' });
      broadcast(game);
      return { ok: true };
    }
    // With no song queued, pause and skip work the background music instead.
    case 'skip':
      if (!juke.now) { game.music.skip += 1; game.music.on = true; break; }
      jukeNext(game);
      break;
    case 'pause':
      if (!juke.now) { game.music.on = body.on === undefined ? !game.music.on : !body.on; break; }
      juke.paused = body.on === undefined ? !juke.paused : !!body.on;
      break;
    case 'remove': {
      const i = juke.queue.findIndex((it) => it.id === body.id);
      if (i < 0) return { error: 'That one has gone already.' };
      if (!who.host && juke.queue[i].key !== who.key) return { error: 'Only the host, or whoever added it, can take it off.' };
      juke.queue.splice(i, 1);
      break;
    }
    case 'clear':
      if (!who.host) return { error: 'Only the host can clear the jukebox.' };
      juke.queue = [];
      juke.now = null;
      juke.paused = false;
      break;
    case 'volume': {
      const v = Number(body.v);
      if (!Number.isFinite(v)) return { error: 'That is not a volume.' };
      juke.volume = Math.max(0, Math.min(100, Math.round(v)));
      break;
    }
    case 'musac':
      juke.musac = body.on === undefined ? !juke.musac : !!body.on;
      break;
    // ---- from the telly itself ------------------------------------------
    // The host's own playlist, and the song it has reached; nothing if there is none.
    case 'bg': {
      if (!who.host) return { error: 'Only the telly says that.' };
      const title = clean(body.title, 120);
      juke.bg = title ? { title, by: clean(body.by, 120), art: ART_URL.test(body.art) ? body.art : '' } : null;
      juke.tune = clean(body.tune, 80);
      const up = body.next || {};
      const upTitle = clean(up.title, 120);
      juke.next = upTitle && (juke.now ? juke.now.id : '') === clean(body.now, 12) ? { title: upTitle, by: clean(up.by, 120), art: ART_URL.test(up.art) ? up.art : '' } : null;
      break;
    }
    case 'hello':
      if (!who.host) return { error: 'Only the telly says that.' };
      juke.spotify = body.spotify === true;
      break;
    case 'found': {
      if (!who.host) return { error: 'Only the telly says that.' };
      const ask = juke.asks.find((a) => a.id === body.ask);
      if (!ask) return { ok: true };
      juke.asks = juke.asks.filter((a) => a !== ask);
      const items = jukeFound(body.items);
      juke.found.set(ask.key, { text: ask.text, items, error: items.length ? '' : clean(body.error, 160) || 'Spotify found nothing for that.' });
      break;
    }
    case 'ended':
    case 'failed':
      if (!who.host) return { error: 'Only the telly says that.' };
      if (!juke.now || juke.now.id !== body.id) return { ok: true };
      juke.note = op === 'failed' ? (clean(body.message, 160) || 'That one would not play.') : '';
      jukeNext(game);
      break;
    case 'track': {
      if (!who.host) return { error: 'Only the telly says that.' };
      if (!juke.now || juke.now.id !== body.id) return { ok: true };
      const title = clean(body.title, 120);
      if (!title || (juke.now.track && juke.now.track.title === title)) return { ok: true };
      juke.now.track = { title, by: clean(body.by, 120), art: ART_URL.test(body.art) ? body.art : '' };
      break;
    }
    default:
      return { error: 'The jukebox does not know that one.' };
  }
  broadcast(game);
  return { ok: true };
}
// A YouTube link, looked up with YouTube, then queued.
async function jukeLink(game, who, text) {
  if (!game.juke) return { error: 'There is no jukebox in this game: it plays on a telly.' };
  const link = youtubeLinkIn(text);
  if (!link) return { error: 'That does not look like a YouTube link. Copy it from YouTube’s Share button.' };
  const found = await youtubeImport(link.list || '', link.id ? [link.id] : []);
  if (!found.ok) return { error: (found.problems[0] || 'YouTube could not find that.').replace(/^One video was left out: /, '') };
  return jukeAdd(game, who, (link.list && !link.id ? shuffled(found.items) : found.items).map((it) => ({ kind: 'youtube', ref: it.id, title: it.title, by: it.channel })));
}
// What plays after this: the next song of a playlist, the next in the queue, or
// back to whatever plays in the background.
function jukeUpNext(juke) {
  const list = juke.now && !/^spotify:track:/.test(juke.now.ref) && juke.now.kind === 'spotify';
  if ((list || !juke.now) && juke.next) return juke.next;
  const q = juke.queue[0];
  if (q) return { title: q.title, by: q.by, art: artOf(q) };
  return juke.now ? { title: juke.bg && !juke.musac ? 'Back to the playlist' : 'Back to Musac', by: '', art: '' } : null;
}
function jukeView(game, key) {
  const juke = game.juke;
  if (!juke) return null;
  const show = (it) => ({ id: it.id, kind: it.kind, ref: it.ref, title: it.title, by: it.by, art: artOf(it), from: it.from, mine: it.key === key });
  const view = {
    now: juke.now ? Object.assign(show(juke.now), { track: juke.now.track || null }) : null,
    paused: juke.now ? juke.paused : !game.music.on,
    // What is on when nobody has queued anything: the host's playlist, or Musac.
    back: juke.bg && !juke.musac ? juke.bg : { title: juke.tune || 'Musac', by: juke.tune ? 'Musac' : 'Quizzmass’s own tunes', art: '' },
    next: jukeUpNext(juke),
    volume: juke.volume,
    list: !!juke.bg,
    musac: juke.musac,
    queue: juke.queue.slice(0, JUKE.shown).map(show),
    more: Math.max(0, juke.queue.length - JUKE.shown),
    spotify: juke.spotify,
    note: juke.note,
    found: juke.found.get(key) || null
  };
  if (key === 'host') view.asks = juke.asks.map((a) => ({ id: a.id, text: a.text }));
  return view;
}

// The clips for a "What song is this?" round: a playlist, single videos, or both.
async function youtubeImport(list, ids) {
  const items = [];
  const problems = [];
  const add = (it) => { if (items.length < YOUTUBE_IMPORT.clips && !items.some((x) => x.id === it.id)) items.push(it); };
  if (list) {
    const found = await youtubePlaylist(list);
    if (found.ok) found.items.forEach(add); else problems.push(found.error);
  }
  const wanted = [...new Set(ids.filter((id) => YOUTUBE_ID.test(id)))].slice(0, YOUTUBE_IMPORT.clips);
  const checks = await Promise.all(wanted.map((id) => checkYouTube(id)));
  wanted.forEach((id, i) => {
    const c = checks[i];
    if (c.ok) add({ id, title: c.title, channel: c.channel });
    else if (c.ok === false) problems.push('One video was left out: ' + c.error);
    else problems.push(c.error);
  });
  return { ok: items.length > 0, items, problems: [...new Set(problems)].slice(0, 4) };
}

// What a Spotify link is, for somebody with no Spotify connected. Spotify's
// own oEmbed gives its title and cover to anyone, with no key, but not who
// sings it.
const SPOTIFY_TRACK = /^[A-Za-z0-9]{22}$/;
const spotifySeen = new Map();   // 'track/id' -> {title, cover}
async function spotifyAbout(kind, id) {
  const key = kind + '/' + id;
  if (spotifySeen.has(key)) return spotifySeen.get(key);
  try {
    const r = await fetch('https://open.spotify.com/oembed?url=' + encodeURIComponent('https://open.spotify.com/' + key),
      { signal: AbortSignal.timeout(8000) });
    if (r.status === 400 || r.status === 404) return { gone: true };
    const d = r.ok ? await r.json() : {};
    const title = clean(d.title, 120);
    if (!title) return { busy: true };
    const cover = /^https:\/\/[a-z0-9.-]+\.(?:spotifycdn\.com|scdn\.co)\/[A-Za-z0-9/_-]+$/.test(d.thumbnail_url) ? d.thumbnail_url : '';
    if (spotifySeen.size > 2000) spotifySeen.clear();
    spotifySeen.set(key, { title, cover });
    return { title, cover };
  } catch (e) {
    return { busy: true };
  }
}
const spotifyTitle = (id) => spotifyAbout('track', id);

/* ------------------------------------------------------------------ *
 *  A picture for the question: data/pics.js holds the ready-made ones,
 *  and a song shows its cover, from Spotify. Most only go up with the
 *  answer, and are not sent before it: a picture can give it away.
 * ------------------------------------------------------------------ */
const PICS = require('./data/pics.js');
// The rest: more free photos, then film posters loaded from Wikipedia.
for (const [key, more] of Object.entries(require('./data/pics-more.js').by)) PICS.by[key] = Object.assign({}, more, PICS.by[key]);
for (const [key, src] of Object.entries(require('./data/posters.js'))) PICS.by[key] = Object.assign({ answer: { src, credit: 'Poster or cover from Wikipedia' } }, PICS.by[key]);
const NO_PICS = ['headsup', 'rather', 'niche', 'survey', 'likely', 'charades', 'hair', 'photo', 'reveal', 'video', 'whatnext', 'santa', 'grid'];
const songKey = (song) => song.title + '|' + (song.artist || '');
const plainAnswer = (text) => String(text).toLowerCase().replace(/[“”]/g, '').replace(/'/g, '’').replace(/^(the|a|an) /, '').trim();
function coverOf(song) {
  if (!song) return '';
  const id = (/^spotify:track:([A-Za-z0-9]{22})$/.exec(song.uri || '') || [])[1];
  const seen = id && spotifySeen.get('track/' + id);
  return PICS.covers[songKey(song)] || (seen && seen.cover) || '';
}
function pictureFor(round, question, revealed) {
  if (NO_PICS.includes(round.kind) || question.image || question.video) return null;
  const right = (question.a || [])[question.c] || '';
  const pics = PICS.by[question.q + '|' + right] || PICS.by[question.q] || { answer: PICS.answers[plainAnswer(right)] };
  if (!revealed) return pics.ask || null;
  const cover = pics.cover || coverOf(question.song);
  return cover ? { src: cover, credit: 'Cover from Spotify' } : pics.answer || pics.ask || null;
}
// The covers of a round's songs, fetched as it starts so they are ready.
async function fetchCovers(round) {
  if (NO_PICS.includes(round.kind)) return;
  const ids = round.questions.filter((q) => q.song && q.song.uri && !coverOf(q.song)).map((q) => q.song.uri.split(':')[2]).filter((id) => SPOTIFY_TRACK.test(id));
  for (let i = 0; i < ids.length; i += 4) await Promise.all(ids.slice(i, i + 4).map(spotifyTitle));
}

async function spotifySongs(ids) {
  const items = [], problems = [];
  let gone = 0, busy = 0;
  // A few at a time, so as not to pester Spotify.
  for (let i = 0; i < ids.length; i += 5) {
    const some = ids.slice(i, i + 5);
    (await Promise.all(some.map(spotifyTitle))).forEach((got, n) => {
      if (got.title) items.push({ uri: 'spotify:track:' + some[n], title: got.title, artist: '' });
      else if (got.gone) gone++;
      else busy++;
    });
  }
  const many = (n) => n + (n === 1 ? ' song' : ' songs');
  if (gone) problems.push('Spotify does not know ' + many(gone) + ' in that list.');
  if (busy) problems.push('Spotify did not answer for ' + many(busy) + '. Try again in a moment.');
  return { ok: items.length > 0, items, problems };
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
 *  The dates: when everyone is together, and what each person has left
 *  to do before then. Quizzmass cannot send anyone a message, so the
 *  reminders are a countdown on the home page, a calendar file with
 *  alerts, and a nudge the organiser sends on WhatsApp with one tap.
 * ------------------------------------------------------------------ */

const clock = { today: null };   // tests set the date
function today() {
  return clock.today || new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
function validDate(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = Date.parse(v + 'T00:00:00Z');
  return !isNaN(t) && new Date(t).toISOString().slice(0, 10) === v;
}
function addDays(iso, n) { return new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); }
function daysUntil(iso) { return Math.round((Date.parse(iso + 'T00:00:00Z') - Date.parse(today() + 'T00:00:00Z')) / 86400000); }
function niceDate(iso) {
  return new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(iso + 'T12:00:00Z'));
}

function plans() {
  const p = store.get('plans') || {};
  return { quizNight: p.quizNight || '', swap: p.swap || '', arrive: p.arrive || {}, ready: p.ready || {}, bought: p.bought || {} };
}
async function ensurePlans() {
  if (store.get('plans')) return;
  const arrive = {};
  for (const part of ARRIVALS.split(',')) {
    const bits = part.split(':').map((s) => s.trim());
    const person = personById(slug(bits[0] || ''));
    if (person && validDate(bits[1])) arrive[person.id] = bits[1];
  }
  // Presents are swapped on Christmas Day, unless the organiser says otherwise.
  const now = today();
  const swap = (now <= now.slice(0, 4) + '-12-25' ? now.slice(0, 4) : String(Number(now.slice(0, 4)) + 1)) + '-12-25';
  await store.set('plans', { quizNight: '', swap, arrive, ready: {}, bought: {} });
}
// The first day all of you are in one place: the last arrival.
function togetherFrom(pl) {
  const dates = people().map((p) => pl.arrive[p.id]).filter(Boolean).sort();
  return dates.length ? dates[dates.length - 1] : '';
}
// How far along someone is. Counts only: never what their questions say,
// and never who they are buying for.
function progressOf(person) {
  const s = santa(), pl = plans();
  const bank = store.get('bank:' + person.id) || { rounds: [] };
  const questions = bank.rounds.reduce((n, r) => n + (r.questions || []).length, 0);
  return {
    signedIn: person.organiser ? !firstRun() : hasJoined(person),
    rounds: bank.rounds.length,
    questions,
    quizReady: questions > 0 && !!pl.ready[person.id],
    inDraw: !!s.matches && !!personById(s.matches[person.id]),
    unwrapped: !!s.opened[person.id],
    bought: !!pl.bought[person.id]
  };
}
// A new draw means new people to buy for, so nobody has "got it" yet.
async function forgetBought() {
  const pl = plans();
  if (!Object.keys(pl.bought).length) return;
  pl.bought = {};
  await store.set('plans', pl);
}
function plansView(person) {
  const pl = plans();
  const together = togetherFrom(pl);
  const target = pl.quizNight || together;
  const view = {
    today: today(),
    quizNight: pl.quizNight,
    together,
    swap: pl.swap,
    target,
    daysToGo: target ? daysUntil(target) : null,
    arrivals: people().filter((p) => pl.arrive[p.id]).map((p) => ({ id: p.id, name: p.name, date: pl.arrive[p.id] })),
    organiser: people()[0].name,
    you: Object.assign({ arrive: pl.arrive[person.id] || '' }, progressOf(person))
  };
  // Where everyone is with their quiz. Counts only, and nothing about presents.
  view.board = people().map((p) => {
    const g = progressOf(p);
    return { id: p.id, name: p.name, signedIn: g.signedIn, rounds: g.rounds, questions: g.questions, quizReady: g.quizReady };
  });
  if (person.organiser) {
    view.everyone = people().map((p) => Object.assign({ id: p.id, name: p.name, arrive: pl.arrive[p.id] || '' }, progressOf(p)));
  }
  return view;
}

// A calendar file of your own reminders, with an alert at nine each morning.
// Nothing in it says who you are buying for.
function icsEscape(text) { return String(text).replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n'); }
function remindersFor(person) {
  const pl = plans(), g = progressOf(person), now = today();
  const target = pl.quizNight || togetherFrom(pl);
  const what = pl.quizNight ? 'Quiz night is ' : 'Everyone is together from ';
  const list = [];
  const add = (key, date, title, note) => { if (date >= now) list.push({ key, date, title, note }); };
  if (target && !g.quizReady) {
    add('quiz-7', addDays(target, -7), 'Write your Quizzmass quiz', what + niceDate(target) + '. A week to go.');
    add('quiz-2', addDays(target, -2), 'Finish your Quizzmass quiz', what + niceDate(target) + '. Two days to go.');
  }
  if (pl.quizNight) add('night', pl.quizNight, 'Quizzmass quiz night', 'Bring your phone, charged.');
  if (pl.swap && g.inDraw && !g.bought) {
    add('gift-7', addDays(pl.swap, -7), 'Buy your Secret Santa present', 'Presents are swapped on ' + niceDate(pl.swap) + '.');
    add('gift-2', addDays(pl.swap, -2), 'Wrap your Secret Santa present', 'Presents are swapped on ' + niceDate(pl.swap) + '.');
  }
  return list;
}
function icsFor(person, origin) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const host = origin.replace(/^https?:\/\//, '').replace(/[^a-zA-Z0-9.-]/g, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Quizzmass//Reminders//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:Quizzmass', 'X-WR-TIMEZONE:' + TIMEZONE, 'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H'];
  for (const r of remindersFor(person)) {
    lines.push('BEGIN:VEVENT',
      'UID:quizmass-' + r.key + '-' + person.id + '@' + host,
      'DTSTAMP:' + stamp,
      'DTSTART;VALUE=DATE:' + r.date.replace(/-/g, ''),
      'DTEND;VALUE=DATE:' + addDays(r.date, 1).replace(/-/g, ''),
      'SUMMARY:' + icsEscape(r.title),
      'DESCRIPTION:' + icsEscape(r.note + '\n' + origin),
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEscape(r.title), 'TRIGGER:PT9H', 'END:VALARM',
      'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

// Each person's calendar has an address of its own, so a calendar app can
// read it without being signed in. The key opens that calendar and nothing
// else. Kept apart from the people list, which is rebuilt at every start.
function calKeys() { return store.get('calkeys') || {}; }
async function calKeyFor(person) {
  const keys = calKeys();
  if (keys[person.id]) return keys[person.id];
  const next = Object.assign({}, keys, { [person.id]: longToken() });
  await store.set('calkeys', next);
  return next[person.id];
}
function personByCalKey(key) {
  const keys = calKeys();
  const id = Object.keys(keys).find((k) => safeEqual(keys[k], key));
  return id ? personById(id) : null;
}
// Nine in the morning on that day, in the family's time zone, as UTC.
const REMIND_HOUR = 9, REMIND_MINUTES = 15;
function nineThatDay(iso) {
  const guess = Date.parse(iso + 'T' + String(REMIND_HOUR).padStart(2, '0') + ':00:00Z');
  const shown = new Intl.DateTimeFormat('en-GB', { timeZone: TIMEZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .formatToParts(new Date(guess)).reduce((o, p) => Object.assign(o, { [p.type]: p.value }), {});
  const asIf = Date.UTC(Number(shown.year), Number(shown.month) - 1, Number(shown.day), Number(shown.hour), Number(shown.minute));
  return new Date(guess - (asIf - guess));
}
// A link that opens Google Calendar, or Outlook, with one reminder filled
// in and waiting to be saved. Neither takes a whole list in one go.
function googleLink(r, origin) {
  const day = r.date.replace(/-/g, ''), pad = (n) => String(n).padStart(2, '0');
  const q = new URLSearchParams({
    action: 'TEMPLATE', text: r.title,
    dates: day + 'T' + pad(REMIND_HOUR) + '0000/' + day + 'T' + pad(REMIND_HOUR) + pad(REMIND_MINUTES) + '00',
    ctz: TIMEZONE, details: r.note + '\n' + origin
  });
  return 'https://calendar.google.com/calendar/render?' + q;
}
function outlookLink(r, origin, work) {
  const start = nineThatDay(r.date), end = new Date(start.getTime() + REMIND_MINUTES * 60000);
  const z = (d) => d.toISOString().replace(/\.\d+Z$/, 'Z');
  const q = new URLSearchParams({
    path: '/calendar/action/compose', rru: 'addevent', subject: r.title,
    startdt: z(start), enddt: z(end), body: r.note + ' ' + origin
  });
  return 'https://' + (work ? 'outlook.office.com' : 'outlook.live.com') + '/calendar/0/deeplink/compose?' + q;
}
async function remindersView(person, origin) {
  const key = await calKeyFor(person);
  const host = origin.replace(/^https?:\/\//, '');
  return {
    reminders: remindersFor(person).map((r) => ({
      key: r.key, date: r.date, title: r.title, note: r.note,
      google: googleLink(r, origin), outlook: outlookLink(r, origin, false), office: outlookLink(r, origin, true)
    })),
    feed: origin + '/cal/' + key + '.ics',
    webcal: 'webcal://' + host + '/cal/' + key + '.ics',
    file: '/api/reminders.ics'
  };
}
function sendIcs(res, ics, cache) {
  res.writeHead(200, {
    'Content-Type': 'text/calendar; charset=utf-8',
    'Content-Disposition': 'inline; filename="quizzmass-reminders.ics"',
    'Content-Length': Buffer.byteLength(ics),
    'Cache-Control': cache
  });
  return res.end(ics);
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
  const title = TITLES.includes(titleOf(body.title)) ? titleOf(body.title) : person.title || TITLES[0];
  const type = GAME_TYPES.some((t) => t.id === body.type) ? body.type : 'christmas';
  const pace = PACES[body.pace] ? body.pace : 'normal';
  const rounds = roundsFor(type, person.id);
  if (!rounds.length) {
    return { error: type === 'own' ? 'Write some questions first, then host your own quiz.' : 'That kind of game has no rounds.' };
  }
  const buzzers = body.buzzers === 'phone' ? 'phone' : 'real';
  return { config: { host: { id: person.id, name: person.name, title }, type, pace, rounds, buzzers, music: body.music !== false } };
}

// A game QuizzBot-Tom runs. On a telly it is the usual picture with nobody
// pressing the buttons; with phones: true there is no telly at all, and
// each phone shows the question and the answers in words.
function tomConfig(person, body) {
  const phones = body.phones === true;
  const type = GAME_TYPES.some((t) => t.id === body.type && t.id !== 'own') ? body.type : 'christmas';
  const pace = PACES[body.pace] ? body.pace : 'normal';
  const kinds = phones ? TOM.phones : TOM.telly.concat(body.spotify === true ? TOM.spotify : []);
  const rounds = roundsFor(type, TOM.id).filter((r) => kinds.includes(r.kind) && !r.own && !r.cards);
  if (!rounds.length) return { error: 'QuizzBot-Tom has no rounds of that kind to run.' };
  const count = TOM.roundChoices.includes(Number(body.rounds)) ? Number(body.rounds) : TOM.rounds;
  return { config: {
    host: { id: TOM.id, name: TOM.name, title: '' }, type, pace, rounds, buzzers: 'phone', music: body.music !== false && !phones,
    tom: { phones, rounds: Math.min(count, rounds.length), starter: person.id }
  } };
}

/* ------------------------------------------------------------------ *
 *  The question log, and dealing a round
 *
 *  Every question that goes up on a telly is logged, and the log is kept
 *  across restarts. When a built-in round starts, its questions are
 *  shuffled and anything from the last hour is left out: the same
 *  question, and anything about a band, song or film that has come up.
 *  A round people wrote themselves is played as written.
 * ------------------------------------------------------------------ */

const DEAL = { on: true };                   // the tests turn it off to play rounds as written
const REPEAT = { ms: 24 * 60 * 60 * 1000 };       // how long before a question, band, song or film may come back
const ASKED_KEEP = 3000;                      // log entries kept
const ASKED_DAYS = 14;
const ROUND_MIN = 5;                         // a round never shrinks below this while it has questions to spare
const NOT_DEALT = ['santa', 'headsup'];
// Where the right answer names a song, a singer or a film.
const NAMING_KINDS = ['song', 'tune', 'intro', 'emoji', 'charades'];
const NAMING_TOPICS = ['film', 'music'];
// Too ordinary to count as a subject.
const NOT_SUBJECTS = new Set(['christmas', 'merry christmas', 'santa', 'santa claus', 'father christmas', 'true', 'false', 'yes',
  'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'first', 'second', 'third', 'none', 'all of them', 'both']);
const PHRASE_MIN = 5;                        // subjects this long are also looked for inside other questions

let askedCache = null;
let askedTimer = null;
function askedLog() {
  if (!askedCache) {
    const saved = store.get('asked');
    askedCache = (Array.isArray(saved) ? saved : []).filter((e) => e && typeof e.at === 'number' && typeof e.key === 'string');
  }
  return askedCache;
}
function saveAsked() {
  if (askedTimer) return;
  askedTimer = setTimeout(() => {
    askedTimer = null;
    Promise.resolve(store.set('asked', askedLog())).catch(() => {});
  }, 1500);
  if (askedTimer.unref) askedTimer.unref();
}

// "Billie Jean (Michael Jackson)" and "Last Christmas by Wham!" each name two things.
function nameParts(text) {
  const whole = String(text == null ? '' : text);
  const bracket = /^(.*?)\s*\((.*?)\)\s*$/.exec(whole);
  if (bracket) return [bracket[1], bracket[2]];
  const by = whole.split(/\s+by\s+/i);
  return by.length === 2 ? by : [whole];
}
function rightAnswer(question) {
  if (Array.isArray(question.board) && question.board[0]) return String(question.board[0].t || '');
  if (Number.isFinite(question.n)) return closestText(question);
  return Array.isArray(question.a) && question.a[question.c] != null ? String(question.a[question.c]) : '';
}
// What a question is about, for telling repeats: its own key, the bands,
// songs and films it names, and its words.
function aboutQuestion(round, question) {
  const subjects = new Set();
  const add = (text) => {
    const p = plain(text);
    if (p.length >= 3 && !/^[\d ]+$/.test(p) && !NOT_SUBJECTS.has(p)) subjects.add(p);
  };
  if (question.song) {
    add(question.song.title);
    // A film theme is known by its film, not by the orchestra playing it.
    // "Ed Sheeran and Elton John" is two singers as well as one act.
    if (round.kind !== 'tune') {
      add(question.song.artist);
      String(question.song.artist || '').split(/\s*(?:,|&|\band\b|\bft\.?|\bfeat\.?|\bfeaturing\b|\bwith\b)\s*/i).forEach(add);
    }
  }
  if (round.kind === 'timeline') {
    if (!question.song) add(question.q);
  } else if (NAMING_KINDS.includes(round.kind) || NAMING_TOPICS.includes(round.topic)) {
    nameParts(rightAnswer(question)).forEach(add);
  }
  const answer = rightAnswer(question);
  // The question's own words, so that "In Home Alone, where…" counts as Home
  // Alone. Titles in quotation marks are kept whole: "Dancing Queen" is not Queen.
  const words = String(question.q || '');
  const quotes = [];
  const loose = words.replace(/[“"]([^”"]{2,80})[”"]/g, (all, inner) => { quotes.push(plain(inner)); return ' '; });
  return {
    key: plain(words + ' ' + answer) || 'q',
    subjects: [...subjects],
    text: plain(loose),
    quotes: quotes.filter(Boolean)
  };
}
function mentions(about, subject) {
  if ((about.quotes || []).includes(subject)) return true;
  return subject.length >= PHRASE_MIN && (' ' + (about.text || '') + ' ').includes(' ' + subject + ' ');
}
function clashes(a, b) {
  if (a.key === b.key) return true;
  for (const s of a.subjects) {
    if (b.subjects.includes(s) || mentions(b, s)) return true;
  }
  for (const s of b.subjects) {
    if (mentions(a, s)) return true;
  }
  return false;
}
function recentlyAsked(now) {
  return askedLog().filter((e) => now - e.at < REPEAT.ms);
}

// How far this game has got with a round, for the mark on it: played, part
// played (ended early), played in an earlier game today, or still to do.
const EARLIER_MS = 18 * 3600000;
function roundMarks(game) {
  const since = Math.max(0, Date.now() - EARLIER_MS);
  const before = new Set(askedLog().filter((e) => e.at >= since && e.at < game.createdAt).map((e) => e.kind + '|' + e.round));
  const keys = new Set(recentlyAsked(Date.now()).map((e) => e.key));
  const byHand = game.handMarks || new Map();
  return (r) => game.playedRounds.includes(r.id) ? 'played' : spentRound(game, r, keys) ? 'spent' : byHand.get(r.id) === 'todo' ? 'todo' : game.partRounds.has(r.id) ? 'part'
    : before.has(r.kind + '|' + String(r.name || '').slice(0, 60)) ? 'earlier' : 'todo';
}

function logQuestion(game, round, question) {
  const about = aboutQuestion(round, question);
  const log = askedLog();
  const now = Date.now();
  const text = String(question.q || '');
  log.push({
    at: now, key: about.key, subjects: about.subjects, text: about.text, quotes: about.quotes,
    q: text.slice(0, 200), answer: rightAnswer(question).slice(0, 120),
    round: String(round.name || '').slice(0, 60), kind: round.kind, host: game.host ? game.host.name : ''
  });
  const oldest = now - ASKED_DAYS * 86400000;
  while (log.length > ASKED_KEEP || (log.length && log[0].at < oldest)) log.shift();
  saveAsked();
}

// The answers in a new order too, where they are a plain choice of several.
const MIXED_KINDS = ['quiz', 'song', 'tune', 'lyric', 'video', 'whatnext', 'photo', 'hair', 'emoji', 'wager'];
function mixOptions(round, question) {
  if (!MIXED_KINDS.includes(round.kind) || !Array.isArray(question.a) || question.a.length < 3) return question;
  const order = shuffled(question.a.map((text, i) => i));
  return Object.assign({}, question, { a: order.map((i) => question.a[i]), c: order.indexOf(question.c) });
}
// The questions for one play of a round: shuffled, the ones not asked for
// longest first. A question asked in the last 24 hours is never dealt again.
// One that only shares a band, song or film with something asked is kept
// back too, unless the round would be too short without it.
// A round with nothing left to ask cannot be started until some of it is a day old.
function dealQuestions(round, now) {
  const recent = recentlyAsked(now);
  const picked = [];
  const taken = [];
  const held = [];
  const lastAsked = new Map();
  for (const e of askedLog()) lastAsked.set(e.key, e.at);
  const order = shuffled(round.questions).map((question) => ({ question, at: lastAsked.get(aboutQuestion(round, question).key) || 0 }))
    .sort((a, b) => a.at - b.at).map((x) => x.question);
  for (const question of order) {
    const about = aboutQuestion(round, question);
    let last = 0;
    for (const e of recent) if (clashes(about, e)) last = Math.max(last, e.at);
    // Two of the same band in one round is a repeat too, and the last resort.
    if (!last && taken.some((t) => clashes(about, t))) last = Infinity;
    // The very same question never comes back inside the day, whatever else runs short.
    if (recent.some((e) => e.key === about.key)) continue;
    if (last) held.push({ question, last });
    else { picked.push(question); taken.push(about); }
  }
  const least = Math.min(ROUND_MIN, round.questions.length);
  held.sort((a, b) => a.last - b.last);
  while (picked.length < least && held.length) picked.push(held.shift().question);
  return picked.map((question) => mixOptions(round, question));
}
const aboutKeys = new WeakMap();
function keyOf(round, question) {
  if (!aboutKeys.has(question)) aboutKeys.set(question, aboutQuestion(round, question).key);
  return aboutKeys.get(question);
}
// Has every question in this round been asked in the last day?
function spentRound(game, round, keys) {
  if (!DEAL.on || !round || round.cards || NOT_DEALT.includes(round.kind)) return false;
  const full = (game.fullRounds && game.fullRounds.get(round.id)) || round.questions;
  if (!full.length) return false;
  const recent = keys || new Set(recentlyAsked(Date.now()).map((e) => e.key));
  return full.every((q) => recent.has(keyOf(round, q)));
}
// Who Am I?: every name in the round, mixed up and dealt into one turn for
// each player, eight names a turn where there are enough to go round.
function dealHeads(game, index) {
  const round = game.rounds[index];
  if (!round || round.kind !== 'headsup') return;
  if (!game.headsAll) game.headsAll = new Map();
  if (!game.headsAll.has(round.id)) game.headsAll.set(round.id, round.questions.map((q) => q.q));
  const names = shuffled(game.headsAll.get(round.id));
  const real = [...game.players.values()].filter((p) => !p.pretend).length;
  const want = Math.max(1, real || game.players.size);
  const per = Math.min(HEADSUP.names, Math.floor(names.length / want)) || 1;
  const turns = Math.max(1, Math.min(want, Math.floor(names.length / per)));
  const questions = Array.from({ length: turns }, (_, i) => ({ q: HEADSUP.title, a: [], c: 0, names: names.slice(i * per, (i + 1) * per) }));
  game.rounds[index] = Object.assign({}, round, { questions });
}
// The name in front of the room is done with: got, or passed (by the host, or by its clock).
function headsStep(game, what) {
  const round = currentRound(game), party = game.party;
  if (game.stage !== 'question' || !round || round.kind !== 'headsup' || !party) return;
  const name = party.pile[party.at];
  if (name) (what === 'got' ? party.got : party.passed).push(name);
  party.at += 1;
  clearTimer(game);
  // The last name of the turn: on to the scores.
  if (party.at >= party.pile.length) return revealAnswer(game);
  party.shownAt = Date.now();
  game.askedAt = Date.now();
  startTimer(game, () => headsStep(game, 'pass'), game.limitMs + 400);
  broadcast(game);
}
function dealRound(game, index, again) {
  const round = game.rounds[index];
  if (!DEAL.on || !round) return;
  // A card game plays its whole deck, in a new order every time.
  if (round.cards) { game.rounds[index] = Object.assign({}, round, { questions: shuffled(round.questions) }); return; }
  if (NOT_DEALT.includes(round.kind)) return;
  if (!game.fullRounds) game.fullRounds = new Map();
  if (!game.fullRounds.has(round.id)) game.fullRounds.set(round.id, round.questions);
  // A round somebody wrote keeps its order and its answers where they were put, but
  // the 24 hours hold for it too. Its writer may play it again in full, on purpose.
  if (round.own) {
    const whole = game.fullRounds.get(round.id);
    const recent = new Set(recentlyAsked(Date.now()).map((e) => e.key));
    const fresh = whole.filter((q) => !recent.has(keyOf(round, q)));
    game.rounds[index] = Object.assign({}, round, { questions: again || !fresh.length ? whole : fresh });
    return;
  }
  const full = Object.assign({}, round, { questions: game.fullRounds.get(round.id) });
  game.rounds[index] = Object.assign({}, round, { questions: dealQuestions(full, Date.now()) });
}

function createGame(config, joinHost) {
  const pin = newPin();
  const game = {
    pin,
    hostToken: token(),
    remoteToken: token(),      // the host's own phone: the answers and the buttons
    host: config.host,
    buzzers: config.buzzers === 'phone' ? 'phone' : 'real',
    // Background music on the telly: on or off, and a count that goes up when
    // the host asks for a different tune.
    music: { on: config.music !== false, skip: 0 },
    // The jukebox plays on a telly, so a game on phones alone has none.
    juke: config.tom && config.tom.phones ? null : newJuke(),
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
    buzzed: null,              // buzzer rounds: the token that has the floor
    lockedOut: new Set(),      // buzzer rounds: tokens that got this one wrong
    sv: null,                  // top-answers board in play, see newSurvey
    intro: null,               // beat the intro: {step}, how much has been played
    rv: null,                  // slow reveal: {ms, done, since}, how clear the picture is
    svTotals: { a: 0, b: 0 },  // what each team has banked this round
    ttt: { boards: [], waiting: null, wins: new Map() },   // noughts and crosses
    doubleNext: false,         // the host's switch: the next round is worth double
    roundDouble: false,        // ...and whether the round in play is
    penaltyNext: false,        // the host's switch: wrong answers cost points in the next round
    roundPenalty: false,       // ...and whether they do in the round in play
    roundStart: new Map(),     // what everyone had as the round began
    roundLog: [],              // who won each round, for the league
    leagueId: crypto.randomBytes(6).toString('hex'),
    settled: false,            // whether this game is on the league table yet
    awards: null,              // the league points it gave, once it is
    // QuizzBot-Tom's own state, when nobody is hosting: waiting for someone to
    // tap start, running the rounds, or done.
    tom: config.tom ? Object.assign({ state: 'waiting', nextAt: 0 }, config.tom) : null,
    warm: null,                // the noughts and crosses quiz in play, see startGrid
    party: null,               // a party round's own state, see partyStart
    actTurn: 0,                // charades: whose go it is to act
    timer: null,
    playedRounds: [],
    partRounds: new Set()      // rounds that have shown a question, finished or not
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
  // The noughts and crosses quiz is not one of the game's rounds: it is played beside them.
  if (game.warm) return game.warm.round;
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
  return [...game.players]
    .sort((a, b) => b[1].score - a[1].score || a[1].name.localeCompare(b[1].name))
    .map(([t, p], i) => Object.assign({ id: p.id, name: p.name, score: p.score, rank: i + 1, last: p.last, gained: p.gained === undefined ? null : p.gained },
      p.pretend ? { pretend: true } : {}));
}

/* ------------------------------------------------------------------ *
 *  Views: what each role is allowed to see
 * ------------------------------------------------------------------ */

function nameOf(game, playerToken) {
  const player = playerToken && game.players.get(playerToken);
  return player ? player.name : null;
}

// Two teams, for the top-answers boards. Whoever joins goes to the smaller.
function teamsView(game) {
  const out = {};
  for (const id of Object.keys(TEAM_NAMES)) out[id] = { name: TEAM_NAMES[id], total: game.svTotals[id], players: [] };
  for (const p of game.players.values()) out[p.team === 'b' ? 'b' : 'a'].players.push({ id: p.id, name: p.name });
  return out;
}
function smallerTeam(game) {
  let a = 0, b = 0;
  for (const p of game.players.values()) { if (p.team === 'b') b++; else a++; }
  return b < a ? 'b' : 'a';
}

// A board as the telly shows it (only what has been turned over) or, with
// everything, as the host's own phone shows it.
function surveyView(game, question, everything) {
  const sv = game.sv;
  return {
    phase: sv.phase, team: sv.team, strikes: sv.strikes, x: sv.x, bank: sv.bank, awarded: sv.awarded,
    board: question.board.map((row, i) => (everything || sv.shown[i])
      ? Object.assign({ shown: sv.shown[i], t: row.t, p: row.p }, sv.late.includes(i) ? { late: true } : {})
      : { shown: false })
  };
}

function hostView(game) {
  const round = currentRound(game);
  const question = currentQuestion(game);
  const markOf = roundMarks(game);
  const view = {
    role: 'host',
    pin: game.pin,
    host: game.host,
    gameType: typeName(game),
    pace: (PACES[game.pace] || PACES.normal).name,
    buzzers: game.buzzers,
    music: { on: game.music.on, skip: game.music.skip },
    juke: jukeView(game, 'host'),
    pretend: pretendOf(game).length,
    joinHost: game.joinHost,
    stage: game.stage,
    qi: game.questionIndex,
    playerCount: game.players.size,
    players: leaderboard(game),
    teams: teamsView(game),
    ttt: tttHostView(game),
    rounds: game.rounds.map((r, i) => ({
      index: i, id: r.id, name: r.name, kind: r.kind, topic: r.topic, blurb: r.blurb, own: !!r.own,
      questions: (game.fullRounds && game.fullRounds.get(r.id) || r.questions).length, played: game.playedRounds.includes(r.id), mark: markOf(r),
      canPenalty: PENALTY.kinds.includes(r.kind), canDouble: !DOUBLE.not.includes(r.kind), cards: !!r.cards
    })),
    penaltyNext: !!game.penaltyNext,
    doubleNext: !!game.doubleNext,
    penaltyPoints: PENALTY.points,
    canFinish: (game.playedRounds.length > 0 || !!(game.partRounds && game.partRounds.size)) && !game.finished,
    tom: tomView(game),
    finished: !!game.finished,
    roundWon: game.roundWon || null,
    awards: game.awards || null,
    reports: game.stage === 'final' ? reportsOf(game) : null,
    answered: game.answers.size,
    carried: !!game.carriedOver && game.playedRounds.length === 0
  };
  if (!game.tom && !game.finished && BREAKS.includes(game.stage)) view.handTo = realPlayers(game).map(([, p]) => ({ id: p.personId, name: p.name }));
  if (game.warm) view.grid = gridView(game, null);
  if (game.inv) view.inv = invView(game, null);
  if (round) {
    view.round = { index: game.roundIndex, name: round.name, kind: round.kind, topic: round.topic, blurb: round.blurb,
      firstWins: FIRST_WINS.includes(round.kind), hosted: HOSTED.includes(round.kind), cards: !!round.cards };
    if (!game.warm) {
      view.round.penalty = game.roundPenalty ? PENALTY.points : 0;
      // Does this round make a sound of its own? If not, the jukebox may play.
      view.round.sound = SOUND_ROUNDS[round.kind] || round.questions.some((q) => q.tune || q.video) ? 'always'
        : round.questions.some((q) => q.song) ? 'spotify' : '';
      view.round.double = !!game.roundDouble;
    }
    // The noughts and crosses quiz has no last question: it runs until someone wins.
    view.progress = game.warm ? { n: game.warm.count + (game.stage === 'ready' ? 1 : 0), total: 0 }
      : { n: game.questionIndex + 1, total: round.questions.length };
    Object.assign(view, readyView(game));
  }
  if (question && (game.stage === 'question' || game.stage === 'reveal')) {
    const hosted = HOSTED.includes(round.kind);
    view.question = {
      text: question.q,
      // A buzzer question's one "option" is its answer, so it is not sent.
      options: hosted || round.kind === 'timeline' || PARTY.includes(round.kind) ? [] : question.a,
      tune: question.tune || null,
      song: question.song || null,
      video: question.video || null,
      image: question.image || null,
      quote: !!round.quote || round.kind === 'lyric',
      pic: pictureFor(round, question, game.stage === 'reveal')
    };
    view.deadline = game.limitMs ? game.askedAt + game.limitMs : null;
    view.limitMs = game.limitMs;
    if (hosted) {
      const buzzed = game.buzzed && game.players.get(game.buzzed);
      view.buzz = {
        buzzed: buzzed ? { id: buzzed.id, name: buzzed.name, team: buzzed.team } : null,
        out: [...game.lockedOut].map((t) => game.players.get(t)).filter(Boolean).map((p) => p.id)
      };
    }
    if (round.kind === 'survey') view.survey = surveyView(game, question, false);
    if (round.kind === 'intro') view.intro = introView(game);
    if (round.kind === 'reveal') view.reveal = revealView(game);
    if (round.kind === 'timeline') {
      view.line = { anchor: game.anchor, players: linesView(game, game.stage === 'reveal') };
      if (game.stage === 'reveal') { view.line.year = question.year; view.answerText = String(question.year); }
      if (round.cards && game.cg) {
        view.cards = cardsView(game, null);
        if (game.stage === 'question' && game.cg.phase === 'call') { view.deadline = game.cg.callAt + CARDS.callMs; view.limitMs = CARDS.callMs; }
      }
    }
    if (game.stage === 'reveal') {
      view.note = question.note || '';
      if (round.kind === 'timeline') {
        // The year is the answer, and it is up with the lines already.
      } else if (BUZZED.includes(round.kind)) {
        view.answerText = question.a[0];
        view.winner = nameOf(game, game.winner);
      } else if (round.kind !== 'survey' && !PARTY.includes(round.kind)) {
        view.answer = question.c;
        view.tally = tally(game, question);
        if (FIRST_WINS.includes(round.kind)) view.winner = nameOf(game, game.winner);
      }
    }
    if (PARTY.includes(round.kind)) partyHost(game, round, question, view);
    Object.assign(view, nextView(game));
  }
  return view;
}

// The host's own phone sees what the telly sees, plus the answers, so the
// host can judge what is shouted out and run the game from the sofa.
function remoteView(game) {
  const view = hostView(game);
  view.role = 'remote';
  const round = currentRound(game);
  const question = currentQuestion(game);
  if (round && question && (game.stage === 'question' || game.stage === 'reveal')) {
    view.secret = { note: question.note || '' };
    if (round.kind === 'survey') view.secret.board = surveyView(game, question, true).board;
    else if (round.kind === 'likely' || round.kind === 'santa' || round.kind === 'niche' || round.kind === 'rather') {
      // No right answer to give away, or one that is nobody's business.
    } else if (round.kind === 'headsup') {
      if (game.stage === 'question' && game.party) view.secret.answerText = game.party.pile[game.party.at] || '';
    } else if (PARTY.includes(round.kind) && round.kind !== 'wager') {
      view.secret.answerText = round.kind === 'closest' ? closestText(question) : question.a[0];
    } else {
      view.secret.answer = question.c;
      view.secret.answerText = question.a[question.c];
    }
  }
  return view;
}

/* Timeline rounds. Everyone has a line of years, starting with the same
 * one. A card fits a gap if its year is no earlier than the year before the
 * gap and no later than the year after it, so two cards from the same year
 * may go either way round. */
function anchorFor(round) {
  const years = round.questions.map((q) => q.year).filter(Number.isInteger).sort((a, b) => a - b);
  if (!years.length) return 2000;
  // The middle year of the round, tidied to a five, so the first card is a fair toss-up.
  return Math.round(years[Math.floor(years.length / 2)] / 5) * 5;
}
function lineOf(game, playerToken) {
  if (!game.lines) game.lines = new Map();
  if (!game.lines.has(playerToken)) game.lines.set(playerToken, [game.anchor]);
  return game.lines.get(playerToken);
}
function fitsLine(line, slot, year) {
  const before = slot > 0 ? line[slot - 1] : -Infinity;
  const after = slot < line.length ? line[slot] : Infinity;
  return before <= year && year <= after;
}
// Everyone's lines, for the telly: they are no secret.
function linesView(game, revealed) {
  return leaderboard(game).map((p) => {
    const playerToken = [...game.players.keys()].find((t) => game.players.get(t).id === p.id);
    const placed = revealed && game.placed ? game.placed.get(playerToken) : null;
    const row = { id: p.id, name: p.name, years: lineOf(game, playerToken).slice(), at: placed && placed.ok ? placed.slot : null,
      ok: revealed ? (placed ? placed.ok : null) : undefined };
    const cg = (currentRound(game) || {}).cards ? game.cg : null;
    if (cg) {
      row.turn = playerToken === cg.holder;
      row.cards = row.years.length - 1;
      // Put down but not yet turned over: everyone can see where it went.
      if (row.turn && !revealed && cg.phase === 'call') row.pending = cg.slot;
      if (cg.winners && cg.winners.includes(playerToken)) row.won = true;
    }
    return row;
  });
}

/* The card game. A timeline round with cards: true is played in turns. The
 * card on the telly is one player's to place on their own line. Once it is
 * down, everyone else calls it right or wrong before the year is shown. A
 * card in the right gap is won and kept; the first player to the target
 * number of cards wins the round, or whoever has most when the deck is out. */
function cardsTarget(game, round) {
  const wanted = CARDS.targets.includes(round.target) ? round.target : CARDS.target;
  const each = Math.floor(round.questions.length / Math.max(1, game.players.size));
  return Math.max(2, Math.min(wanted, each - 1));
}
function cardsHand(game, playerToken) {
  const cg = game.cg;
  if (!cg.hands.has(playerToken)) cg.hands.set(playerToken, []);
  return cg.hands.get(playerToken);
}
function cardsTurn(game, round) {
  if (game.questionIndex === 0 || !game.cg) {
    game.cg = { order: DEAL.on ? shuffled([...game.players.keys()]) : [...game.players.keys()], holder: null,
      target: cardsTarget(game, round), hands: new Map(), winners: null, ranOut: false };
  }
  const cg = game.cg;
  const was = cg.order;
  const at = was.indexOf(cg.holder);
  cg.order = was.filter((t) => game.players.has(t));
  for (const t of game.players.keys()) if (!cg.order.includes(t)) cg.order.push(t);
  let next = cg.order.length ? cg.order[0] : null;
  if (cg.holder !== null && at >= 0) {
    // Whoever comes after the last player and is still here.
    for (let k = 1; k <= was.length; k++) {
      const t = was[(at + k) % was.length];
      if (cg.order.includes(t)) { next = t; break; }
    }
  }
  cg.holder = next;
  cg.phase = 'place';
  cg.calls = new Map();
  cg.callAt = 0;
  cg.slot = null;
  cg.ok = null;
}
function cardsAnswer(game, playerToken, body) {
  const cg = game.cg, question = currentQuestion(game);
  if (!cg || !question) return { error: 'Not taking answers right now.' };
  if (playerToken !== cg.holder) return { error: 'It is ' + possessive(nameOf(game, cg.holder) || 'someone else') + ' turn.' };
  if (cg.phase !== 'place' || game.answers.has(playerToken)) return { error: 'You have already put it down.' };
  const choice = Number(body.choice);
  if (!Number.isInteger(choice) || choice < 0 || choice > lineOf(game, playerToken).length) return { error: 'That is not a gap on your line.' };
  const at = Date.now();
  if (at > game.askedAt + game.limitMs + 1500) return { error: 'Time is up.' };
  game.answers.set(playerToken, { choice, at });
  clearTimer(game);
  cg.slot = choice;
  if (game.players.size < 2) {
    startTimer(game, () => revealAnswer(game), 350);
  } else {
    cg.phase = 'call';
    cg.callAt = at;
    startTimer(game, () => revealAnswer(game), CARDS.callMs + 400);
  }
  broadcast(game);
  return { ok: true, choice };
}
function cardsCall(game, playerToken, body) {
  const cg = game.cg, round = currentRound(game);
  if (game.stage !== 'question' || !round || !round.cards || !cg || cg.phase !== 'call') return { error: 'There is nothing to call just now.' };
  if (!game.players.has(playerToken)) return { error: 'Not in this game.' };
  if (playerToken === cg.holder) return { error: 'It is your own card.' };
  if (cg.calls.has(playerToken)) return { error: 'You have already called it.' };
  if (typeof body.right !== 'boolean') return { error: 'Right or wrong?' };
  cg.calls.set(playerToken, body.right);
  if (cg.calls.size >= game.players.size - 1) {
    clearTimer(game);
    startTimer(game, () => revealAnswer(game), 350);
  }
  broadcast(game);
  return { ok: true };
}
function cardsReveal(game, question) {
  const cg = game.cg, round = currentRound(game);
  const holder = game.players.get(cg.holder);
  const answer = game.answers.get(cg.holder);
  let ok = false;
  if (holder && answer) {
    const line = lineOf(game, cg.holder);
    ok = fitsLine(line, answer.choice, question.year);
    game.placed.set(cg.holder, { slot: answer.choice, ok });
    if (ok) {
      const elapsed = Math.max(0, answer.at - game.askedAt);
      const remaining = Math.max(0, 1 - elapsed / game.limitMs);
      const bonus = Math.min(LINE_BONUS_MAX, LINE_BONUS * (line.length - 1));
      const points = BASE_POINTS + Math.round(SPEED_POINTS * remaining) + bonus;
      line.splice(answer.choice, 0, question.year);
      const hand = cardsHand(game, cg.holder);
      hand.push({ year: question.year, text: question.q });
      hand.sort((a, b) => a.year - b.year);
      holder.score += points;
      holder.streak += 1;
      holder.last = { correct: true, points, streak: holder.streak, cards: line.length - 1, turn: true };
    } else {
      holder.streak = 0;
      holder.last = { correct: false, points: 0, streak: 0, turn: true };
    }
  } else if (holder) {
    holder.streak = 0;
    holder.last = { correct: false, points: 0, streak: 0, missed: true, turn: true };
  }
  cg.ok = ok;
  // Everyone else: a small prize for calling it, and no harm in being wrong.
  for (const [playerToken, player] of game.players) {
    if (playerToken === cg.holder) continue;
    const called = cg.calls.has(playerToken) ? cg.calls.get(playerToken) : null;
    const right = !!answer && called !== null && called === ok;
    if (right) player.score += CARDS.call;
    player.last = { correct: right, points: right ? CARDS.call : 0, streak: player.streak, called, missed: called === null };
  }
  const count = (t) => lineOf(game, t).length - 1;
  if (holder && ok && count(cg.holder) >= cg.target) {
    cg.winners = [cg.holder];
  } else if (game.questionIndex + 1 >= round.questions.length) {
    // Out of cards: whoever has most, and a tie is shared.
    const most = Math.max(0, ...[...game.players.keys()].map(count));
    cg.winners = most > 0 ? [...game.players.keys()].filter((t) => count(t) === most) : [];
    cg.ranOut = true;
  }
  for (const t of cg.winners || []) {
    const player = game.players.get(t);
    if (!player) continue;
    player.score += CARDS.win;
    player.last.points += CARDS.win;
    player.last.won = true;
  }
  cg.phase = 'done';
  settle(game);
  game.stage = 'reveal';
  noteStreaks(game);
  autoNext(game);
  broadcast(game);
}
function cardsView(game, playerToken) {
  const cg = game.cg;
  const holder = game.players.get(cg.holder);
  const revealed = game.stage === 'reveal';
  const view = {
    target: cg.target, phase: revealed ? 'done' : cg.phase,
    turn: holder ? { id: holder.id, name: holder.name } : null,
    called: cg.calls.size, callers: Math.max(0, game.players.size - (holder ? 1 : 0)),
    winners: revealed && cg.winners ? cg.winners.map((t) => nameOf(game, t)).filter(Boolean) : null,
    ranOut: revealed && !!cg.ranOut
  };
  if (cg.phase === 'call' && !revealed && holder) {
    // Where it went on their line, for everyone calling it.
    view.their = { years: lineOf(game, cg.holder).slice(), slot: cg.slot };
  }
  if (revealed) {
    view.ok = !!cg.ok;
    view.placed = game.answers.has(cg.holder);
    view.said = { right: [...cg.calls.values()].filter((v) => v === true).length, wrong: [...cg.calls.values()].filter((v) => v === false).length };
  }
  if (playerToken) {
    view.yourTurn = playerToken === cg.holder;
    view.youCalled = cg.calls.has(playerToken) ? cg.calls.get(playerToken) : null;
    view.hand = cardsHand(game, playerToken).slice();
    view.youWon = !!(revealed && cg.winners && cg.winners.includes(playerToken));
  }
  return view;
}

/* ------------------------------------------------------------------ *
 *  Party rounds. Each keeps what it needs in game.party:
 *    closest   {results}                 after the reveal: token -> {guess, off, points}
 *    likely    {names, counts, top}      who can be voted for, and how it went
 *    bluff     {phase, lies, options}    write a fake, then vote
 *    charades  {actor, gotAt}            whose phone has the prompt
 *    wager     {phase, stakes}           stake first, then the question
 *    santa     {matches, ids, guesses, unmasked}
 * ------------------------------------------------------------------ */

function plain(text) {
  return String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}
// Photo styles are left out: those need the host's own pictures.
const MAKE_OWN_PHOTOS = ['photo', 'hair', 'reveal'];
function madeFor(kind) {
  if (!STYLES.includes(kind) || MAKE_OWN_PHOTOS.includes(kind)) return [];
  const all = [].concat(...QUIZ.rounds.filter((r) => r.kind === kind && !r.cards).map((r) => r.questions));
  return shuffled(JSON.parse(JSON.stringify(all))).map((q) => { delete q.pic; return q; });
}

function shuffled(list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
function closestText(question) {
  return String(question.n) + (question.unit ? ' ' + question.unit : '');
}
function stakeMax(player) {
  return Math.max(player.score, WAGER_FLOOR);
}
// Who a player may guess as their Secret Santa, and who it really was.
// Null for anyone who is not in the draw: they sit the round out.
function santaChoices(game, playerToken) {
  const me = game.players.get(playerToken);
  const party = game.party;
  if (!me || !me.personId || !party || !party.ids || !party.ids.includes(me.personId)) return null;
  const giver = party.ids.find((id) => party.matches[id] === me.personId);
  if (!giver) return null;
  const list = party.ids.filter((id) => id !== me.personId)
    .map((id) => ({ id, name: personById(id).name }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { giver, list };
}
// How many answers make "everyone".
function expected(game) {
  const round = currentRound(game);
  if (round && round.kind === 'santa') return [...game.players.keys()].filter((t) => santaChoices(game, t)).length;
  if (round && (round.kind === 'charades' || round.kind === 'headsup')) return 0;
  return game.players.size;
}

function partyStart(game, round) {
  const pace = PACES[game.pace] || PACES.normal;
  const kind = round.kind;
  let then = () => revealAnswer(game);
  game.limitMs = pace.question * 1000;
  if (kind === 'closest') {
    game.party = {};
    game.limitMs = pace.tune * 1000;
  } else if (kind === 'likely') {
    const names = [...game.players.values()].map((p) => ({ id: p.id, name: p.name }));
    // The host is in the room too, and fair game.
    const hostPlays = [...game.players.values()].some((p) => p.personId && game.host && p.personId === game.host.id);
    if (game.host && game.host.name && !hostPlays) names.push({ id: 'host', name: game.host.name });
    names.sort((a, b) => a.name.localeCompare(b.name));
    game.party = { names, counts: null, top: [] };
  } else if (kind === 'rather') {
    // The two choices stand where the names do in Most Likely To: the room votes, and the bigger side scores.
    const question = currentQuestion(game);
    game.party = { names: question.a.slice(0, 2).map((text, i) => ({ id: 'choice' + i, name: text })), counts: null, top: [] };
  } else if (kind === 'bluff') {
    game.party = { phase: 'write', lies: new Map(), options: null };
    game.limitMs = pace.tune * 1000;
    then = () => bluffVote(game);
  } else if (kind === 'niche') {
    game.party = { phase: 'write', entries: new Map(), order: [], winner: null };
    game.limitMs = NICHE.seconds * 1000;
    then = () => nicheJudge(game);
  } else if (kind === 'charades') {
    // Somebody has to stand up and do it, so a pretend player only acts when nobody real is playing.
    const everyone = [...game.players.keys()];
    const real = everyone.filter((t) => !game.players.get(t).pretend);
    const tokens = real.length ? real : everyone;
    const actor = tokens.length ? tokens[game.actTurn % tokens.length] : null;
    game.actTurn += 1;
    game.party = { actor, gotAt: 0 };
    game.limitMs = (pace.tune + CHARADES_EXTRA) * 1000;
  } else if (kind === 'headsup') {
    // Turns go round the real players, as in charades.
    const everyone = [...game.players.keys()];
    const real = everyone.filter((t) => !game.players.get(t).pretend);
    const tokens = real.length ? real : everyone;
    const actor = tokens.length ? tokens[game.actTurn % tokens.length] : null;
    game.actTurn += 1;
    const question = currentQuestion(game);
    game.party = { actor, pile: (question.names || [question.q]).slice(), at: 0, got: [], passed: [], shownAt: Date.now() };
    game.limitMs = HEADSUP.seconds * 1000;
    then = () => headsStep(game, 'pass');
  } else if (kind === 'wager') {
    game.party = { phase: 'stake', stakes: new Map() };
    game.limitMs = STAKE_SECONDS * 1000;
    then = () => wagerAsk(game);
  } else if (kind === 'santa') {
    const matches = Object.assign({}, santa().matches || {});
    const ids = Object.keys(matches).filter((id) => personById(id) && personById(matches[id]));
    game.party = { matches, ids, guesses: new Map(), unmasked: false };
    game.limitMs = pace.tune * 1000;
  }
  startTimer(game, then, game.limitMs + 400);
}

// Most niche wins, second half: every answer goes up on the telly, without
// names, and the clock stops while the host chooses.
function nicheJudge(game) {
  const round = currentRound(game), party = game.party;
  if (game.stage !== 'question' || !round || round.kind !== 'niche' || !party || party.phase !== 'write') return;
  clearTimer(game);
  party.order = shuffled([...party.entries.keys()].filter((t) => game.players.has(t)));
  if (!party.order.length) { party.phase = 'judge'; return revealAnswer(game); }
  party.phase = 'judge';
  game.limitMs = 0;
  broadcast(game);
}
function playerNiche(game, playerToken, body) {
  const round = currentRound(game), party = game.party;
  if (game.stage !== 'question' || !round || round.kind !== 'niche' || !party || party.phase !== 'write') return { error: 'Not taking answers right now.' };
  if (party.entries.has(playerToken)) return { error: 'Your answer is already in.' };
  const text = clean(body.text, NICHE.text);
  if (!plain(text)) return { error: 'Type an answer first.' };
  party.entries.set(playerToken, text);
  if (party.entries.size >= game.players.size) soon(game, nicheJudge);
  broadcast(game);
  return { ok: true };
}
// The host's choice: one of the answers on the telly, or nobody.
function nichePick(game, body) {
  const round = currentRound(game), party = game.party;
  if (game.stage !== 'question' || !round || round.kind !== 'niche' || !party || party.phase !== 'judge') return { error: 'Nothing to choose from yet.' };
  const index = Number(body.index);
  if (!Number.isInteger(index) || index < 0 || index >= party.order.length) return { error: 'Pick one of the answers.' };
  party.winner = party.order[index];
  revealAnswer(game);
  return { ok: true };
}

// Bluff, second half: the fakes go up among the real answer.
function bluffVote(game) {
  const round = currentRound(game), question = currentQuestion(game), party = game.party;
  if (game.stage !== 'question' || !round || round.kind !== 'bluff' || !party || party.phase !== 'write') return;
  clearTimer(game);
  const options = [{ text: question.a[0], truth: true, by: [] }];
  for (const [playerToken, text] of party.lies) {
    if (game.players.has(playerToken)) options.push({ text, by: [playerToken] });
  }
  // The house's own fakes fill the list out to four.
  for (const text of question.d || []) {
    if (options.length >= 4) break;
    if (!options.some((o) => plain(o.text) === plain(text))) options.push({ text, house: true, by: [] });
  }
  party.options = shuffled(options);
  party.phase = 'vote';
  game.answers = new Map();
  game.askedAt = Date.now();
  game.limitMs = (PACES[game.pace] || PACES.normal).tune * 1000;
  startTimer(game, () => revealAnswer(game), game.limitMs + 400);
  broadcast(game);
}

// Double or nothing, second half: the stakes are in, so here is the question.
function wagerAsk(game) {
  const round = currentRound(game), party = game.party;
  if (game.stage !== 'question' || !round || round.kind !== 'wager' || !party || party.phase !== 'stake') return;
  clearTimer(game);
  party.phase = 'ask';
  game.answers = new Map();
  game.askedAt = Date.now();
  game.limitMs = limitFor(game, round);
  startTimer(game, () => revealAnswer(game), game.limitMs + 400);
  broadcast(game);
}

function playerLie(game, playerToken, body) {
  const round = currentRound(game), question = currentQuestion(game), party = game.party;
  if (game.stage !== 'question' || !round || round.kind !== 'bluff' || !party || party.phase !== 'write') {
    return { error: 'Not taking fakes right now.' };
  }
  if (party.lies.has(playerToken)) return { error: 'Your fake is already in.' };
  const text = clean(body.text, 60);
  if (!plain(text)) return { error: 'Write a fake answer first.' };
  if (plain(text) === plain(question.a[0])) return { error: 'That is the real answer! Keep it to yourself and write a fake.' };
  for (const other of party.lies.values()) {
    if (plain(other) === plain(text)) return { error: 'Somebody has already written that. Try another.' };
  }
  party.lies.set(playerToken, text);
  if (party.lies.size >= game.players.size) soon(game, bluffVote);
  broadcast(game);
  return { ok: true };
}

function playerStake(game, playerToken, body) {
  const round = currentRound(game), party = game.party, me = game.players.get(playerToken);
  if (game.stage !== 'question' || !round || round.kind !== 'wager' || !party || party.phase !== 'stake') {
    return { error: 'Not taking stakes right now.' };
  }
  if (party.stakes.has(playerToken)) return { error: 'Your stake is already in.' };
  const amount = Math.round(Number(body.amount));
  const most = stakeMax(me);
  if (body.amount === '' || body.amount == null || !Number.isFinite(amount) || amount < 0 || amount > most) {
    return { error: 'You can stake anything from 0 to ' + most + '.' };
  }
  party.stakes.set(playerToken, amount);
  if (party.stakes.size >= game.players.size) soon(game, wagerAsk);
  broadcast(game);
  return { ok: true, amount };
}

// How many things a phone can pick from in a party round. None means
// there is nothing to tap: the answer is typed, shouted or not theirs to give.
function partyCount(game, playerToken, kind, question) {
  const party = game.party || {};
  if (kind === 'likely' || kind === 'rather') return party.names ? party.names.length : 0;
  if (kind === 'bluff') return party.options ? party.options.length : 0;
  if (kind === 'wager') return party.phase === 'ask' ? question.a.length : 0;
  if (kind === 'santa') { const c = santaChoices(game, playerToken); return c ? c.list.length : 0; }
  return 0;
}

function partyAnswer(game, playerToken, body, kind) {
  const question = currentQuestion(game), party = game.party;
  if (!question || !party) return { error: 'Not taking answers right now.' };
  if (kind === 'charades' || kind === 'headsup') return { error: 'This one is shouted out.' };
  if (kind === 'niche') return { error: 'Type your answer.' };
  if (kind === 'bluff' && party.phase !== 'vote') return { error: 'Write your fake first.' };
  if (kind === 'wager' && party.phase !== 'ask') return { error: 'Stakes first.' };
  if (game.answers.has(playerToken)) return { error: 'You have already answered.' };
  const at = Date.now();
  if (at > game.askedAt + game.limitMs + 1500) return { error: 'Time is up.' };
  let entry;
  if (kind === 'closest') {
    const guess = Number(body.guess);
    if (body.guess === '' || body.guess == null || !Number.isFinite(guess) || Math.abs(guess) > CLOSEST_MAX) return { error: 'Type a number.' };
    entry = { choice: -1, guess: Math.round(guess), at };
  } else {
    const count = partyCount(game, playerToken, kind, question);
    const choice = Number(body.choice);
    if (!count) return { error: 'You are sitting this one out.' };
    if (!Number.isInteger(choice) || choice < 0 || choice >= count) return { error: 'That is not one of the options.' };
    if (kind === 'bluff' && party.options[choice].by.includes(playerToken)) return { error: 'That one is your own fake.' };
    entry = { choice, at };
  }
  game.answers.set(playerToken, entry);
  if (game.answers.size >= expected(game)) soon(game, revealAnswer);
  broadcast(game);
  return { ok: true, choice: entry.choice };
}

function partyReveal(game, kind, question) {
  const party = game.party || {};
  // "Show the answer" pressed early only moves a two-part round on.
  if (kind === 'bluff' && party.phase === 'write') return bluffVote(game);
  if (kind === 'niche' && party.phase === 'write') return nicheJudge(game);
  if (kind === 'wager' && party.phase === 'stake') return wagerAsk(game);
  const speed = (at) => Math.max(0, 1 - Math.max(0, at - game.askedAt) / (game.limitMs || 1));

  if (kind === 'closest') {
    // Ranked by how far out each guess was. Level guesses share a place.
    const offs = [...new Set([...game.answers.values()].map((a) => Math.abs(a.guess - question.n)))].sort((a, b) => a - b);
    party.results = new Map();
    for (const [playerToken, player] of game.players) {
      const answer = game.answers.get(playerToken);
      if (!answer) { player.streak = 0; player.last = { correct: false, points: 0, streak: 0, missed: true }; continue; }
      const off = Math.abs(answer.guess - question.n);
      const place = offs.indexOf(off);
      const points = (CLOSEST_POINTS[place] || 0) + (off === 0 ? CLOSEST_EXACT : 0);
      player.score += points;
      player.streak = place === 0 ? player.streak + 1 : 0;
      player.last = { correct: place === 0, points, streak: player.streak, place: place + 1, off };
      party.results.set(playerToken, { guess: answer.guess, off, points });
    }
  } else if (kind === 'likely' || kind === 'rather') {
    // No right answer: you score for voting with the room. With three or
    // more voting, it takes two votes to count as the room's choice.
    const counts = party.names.map(() => 0);
    for (const a of game.answers.values()) counts[a.choice]++;
    const most = Math.max(0, ...counts);
    const need = game.answers.size >= 3 ? 2 : 1;
    party.counts = counts;
    party.top = most >= need ? counts.map((n, i) => (n === most ? i : -1)).filter((i) => i >= 0) : [];
    for (const [playerToken, player] of game.players) {
      const answer = game.answers.get(playerToken);
      if (!answer) { player.last = { correct: false, points: 0, streak: player.streak, missed: true }; continue; }
      const agreed = party.top.includes(answer.choice);
      const points = agreed ? LIKELY_POINTS : 0;
      player.score += points;
      player.last = { correct: agreed, points, streak: player.streak, vote: true };
    }
  } else if (kind === 'headsup') {
    // Only the one guessing scores, for each name they got. Nobody's run is touched.
    const points = party.got.length * HEADSUP.points;
    for (const [playerToken, player] of game.players) {
      const mine = playerToken === party.actor;
      if (mine) player.score += points;
      player.last = { correct: mine && points > 0, points: mine ? points : 0, streak: player.streak, acted: mine, watched: !mine, heads: mine ? party.got.length : 0 };
    }
  } else if (kind === 'niche') {
    // Only the host's pick scores. Nobody's run of right answers is broken by taste.
    for (const [playerToken, player] of game.players) {
      const won = playerToken === party.winner;
      if (won) { player.score += NICHE.points; player.streak += 1; }
      player.last = { correct: won, points: won ? NICHE.points : 0, streak: player.streak, missed: !party.entries.has(playerToken) };
    }
  } else if (kind === 'bluff') {
    const options = party.options || [];
    for (const [playerToken, player] of game.players) {
      const answer = game.answers.get(playerToken);
      const right = !!answer && !!options[answer.choice] && !!options[answer.choice].truth;
      // Everyone else who fell for your fake.
      let fooled = 0;
      for (const [otherToken, other] of game.answers) {
        if (otherToken !== playerToken && options[other.choice] && options[other.choice].by.includes(playerToken)) fooled++;
      }
      const points = (right ? BLUFF_TRUTH : 0) + fooled * BLUFF_FOOL;
      player.score += points;
      player.streak = right ? player.streak + 1 : 0;
      player.last = { correct: right, points, streak: player.streak, fooled, missed: !answer && !fooled };
    }
  } else if (kind === 'charades') {
    // Got in time: the one who shouted it and the one who acted it share
    // the glory, and score the same.
    const won = game.winner && game.players.has(game.winner);
    const points = won ? BASE_POINTS + Math.round(SPEED_POINTS * speed(party.gotAt || Date.now())) : 0;
    for (const [playerToken, player] of game.players) {
      const acted = playerToken === party.actor;
      if (won && (acted || playerToken === game.winner)) {
        player.score += points;
        player.streak += 1;
        player.last = { correct: true, points, streak: player.streak, acted, first: !acted };
      } else {
        player.last = { correct: false, points: 0, streak: player.streak, acted, watched: !acted };
      }
    }
  } else if (kind === 'wager') {
    for (const [playerToken, player] of game.players) {
      const staked = party.stakes.get(playerToken) || 0;
      const answer = game.answers.get(playerToken);
      const right = !!answer && answer.choice === question.c;
      // Nobody goes below nothing.
      const points = right ? staked : -Math.min(staked, player.score);
      player.score += points;
      player.streak = right ? player.streak + 1 : 0;
      player.last = { correct: right, points, streak: player.streak, staked, missed: !answer };
    }
  } else if (kind === 'santa') {
    for (const [playerToken, player] of game.players) {
      const mine = santaChoices(game, playerToken);
      if (!mine) { player.last = { correct: false, points: 0, streak: player.streak, sitOut: true }; continue; }
      const answer = game.answers.get(playerToken);
      const guessed = answer ? mine.list[answer.choice] : null;
      const right = !!guessed && guessed.id === mine.giver;
      const points = right ? SANTA_POINTS : 0;
      player.score += points;
      player.streak = right ? player.streak + 1 : 0;
      player.last = { correct: right, points, streak: player.streak, missed: !answer };
      party.guesses.set(playerToken, { id: guessed ? guessed.id : null, right });
    }
  }
  settle(game);
  game.stage = 'reveal';
  noteStreaks(game);
  autoNext(game);
  broadcast(game);
}

// What the telly shows of a party round, on top of the usual.
function partyHost(game, round, question, view) {
  const kind = round.kind, party = game.party || {}, revealed = game.stage === 'reveal';
  const names = (tokens) => tokens.map((t) => nameOf(game, t)).filter(Boolean);
  const pickers = (i) => names([...game.answers].filter((pair) => pair[1].choice === i).map((pair) => pair[0]));
  const out = { kind };
  view.expected = expected(game);
  if (kind === 'closest') {
    out.unit = question.unit || '';
    if (revealed) {
      view.answerText = closestText(question);
      out.guesses = [...game.players].map((pair) => {
        const r = party.results && party.results.get(pair[0]);
        return r ? { name: pair[1].name, guess: r.guess, off: r.off, points: r.points } : null;
      }).filter(Boolean).sort((a, b) => a.off - b.off || a.name.localeCompare(b.name));
    }
  } else if (kind === 'likely' || kind === 'rather') {
    out.names = (party.names || []).map((n) => n.name);
    if (revealed) {
      out.rows = (party.names || []).map((n, i) => ({ name: n.name, votes: party.counts ? party.counts[i] : 0,
        top: party.top.includes(i), voters: pickers(i) }))
        .sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name));
    }
  } else if (kind === 'headsup') {
    const actor = party.actor && game.players.get(party.actor);
    out.actor = actor ? { id: actor.id, name: actor.name } : null;
    out.got = party.got.length; out.passed = party.passed.length; out.each = HEADSUP.points;
    out.of = party.pile.length; out.at = Math.min(party.at + 1, party.pile.length);
    view.question.text = '';
    if (revealed) { out.gotNames = party.got.slice(); out.passedNames = party.passed.slice(); }
    else {
      // The name is up for the room, behind the one guessing, and dims after a while.
      out.name = party.pile[party.at] || '';
      out.dimIn = Math.max(0, party.shownAt + HEADSUP.showMs - Date.now());
    }
  } else if (kind === 'niche') {
    out.phase = party.phase;
    out.seconds = NICHE.seconds;
    view.answered = party.entries.size;
    if (party.phase !== 'write') {
      // Names stay off until the host has chosen, so the answer wins and not the person.
      out.entries = party.order.map((t) => Object.assign({ text: party.entries.get(t) },
        revealed ? { name: nameOf(game, t) || '', won: t === party.winner } : {}));
      if (revealed) view.winner = party.winner ? nameOf(game, party.winner) : '';
    }
  } else if (kind === 'bluff') {
    out.phase = party.phase;
    if (party.phase === 'write') view.answered = party.lies.size;
    else if (!revealed) out.options = party.options.map((o) => ({ text: o.text }));
    else {
      view.answerText = question.a[0];
      out.options = party.options.map((o, i) => ({ text: o.text, truth: !!o.truth, house: !!o.house, by: names(o.by), picked: pickers(i) }));
    }
  } else if (kind === 'charades') {
    const actor = party.actor && game.players.get(party.actor);
    out.actor = actor ? { id: actor.id, name: actor.name } : null;
    out.hint = question.hint || '';
    // What is being acted stays off the telly until it is over.
    view.question.text = '';
    if (revealed) { view.answerText = question.a[0]; view.winner = nameOf(game, game.winner); }
  } else if (kind === 'wager') {
    out.phase = party.phase;
    out.hint = question.hint || '';
    if (party.phase === 'stake') {
      // Only the subject is up while the stakes go in.
      view.question.text = '';
      view.answered = party.stakes.size;
    } else {
      view.question.options = question.a;
      if (revealed) {
        view.answer = question.c;
        view.tally = tally(game, question);
        out.rows = [...game.players.values()].filter((p) => p.last && p.last.staked !== undefined)
          .map((p) => ({ name: p.name, staked: p.last.staked, points: p.last.points }))
          .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
      }
    }
  } else if (kind === 'santa') {
    out.unmasked = !!party.unmasked;
    if (revealed) {
      // Who was right is fair to show. Who had whom waits for the host.
      out.rows = [...game.players].map((pair) => {
        const g = party.guesses && party.guesses.get(pair[0]);
        return g ? { name: pair[1].name, right: g.right, guessed: g.id !== null } : null;
      }).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
      if (party.unmasked) {
        out.pairs = party.ids.map((id) => ({ giver: personById(id).name, receiver: personById(party.matches[id]).name }))
          .sort((a, b) => a.receiver.localeCompare(b.receiver));
      }
    }
  }
  view.party = out;
}

// What one phone shows of a party round.
function partyPlayer(game, playerToken, round, question, view) {
  const kind = round.kind, party = game.party || {}, revealed = game.stage === 'reveal';
  const me = game.players.get(playerToken);
  const mine = game.answers.get(playerToken);
  const out = { kind };
  if (revealed) view.correct = !!(me && me.last && me.last.correct);
  if (kind === 'closest') {
    out.unit = question.unit || '';
    out.guess = mine ? mine.guess : null;
    if (revealed) { out.answer = question.n; view.answerText = closestText(question); }
  } else if (kind === 'likely' || kind === 'rather') {
    out.names = (party.names || []).map((n) => n.name);
    if (revealed) out.top = party.top.map((i) => party.names[i].name);
  } else if (kind === 'headsup') {
    // No phone is ever shown the name: the one guessing could see it.
    out.actor = nameOf(game, party.actor);
    out.acting = !!party.actor && party.actor === playerToken;
    out.got = party.got.length; out.passed = party.passed.length;
    if (revealed) out.gotNames = party.got.slice();
  } else if (kind === 'niche') {
    out.phase = party.phase;
    out.entry = party.entries.get(playerToken) || null;
    if (revealed) {
      out.winner = party.winner ? nameOf(game, party.winner) || '' : '';
      out.winning = party.winner ? party.entries.get(party.winner) || '' : '';
    }
  } else if (kind === 'bluff') {
    out.phase = party.phase;
    if (party.phase === 'write') out.lie = party.lies.get(playerToken) || null;
    else {
      out.options = party.options.map((o) => o.text);
      out.yours = party.options.findIndex((o) => o.by.includes(playerToken));
      if (revealed) { out.truth = party.options.findIndex((o) => o.truth); view.answerText = question.a[0]; }
    }
  } else if (kind === 'charades') {
    out.actor = nameOf(game, party.actor);
    out.acting = !!party.actor && party.actor === playerToken;
    out.hint = question.hint || '';
    // Only the one acting is told what it is, until it is over.
    if (out.acting || revealed) out.prompt = question.a[0];
    if (revealed) { view.winner = nameOf(game, game.winner); view.youWon = game.winner === playerToken; }
  } else if (kind === 'wager') {
    out.phase = party.phase;
    out.hint = question.hint || '';
    out.max = me ? stakeMax(me) : 0;
    out.stake = party.stakes.has(playerToken) ? party.stakes.get(playerToken) : null;
    if (revealed) view.answer = question.c;
  } else if (kind === 'santa') {
    const choices = santaChoices(game, playerToken);
    out.playing = !!choices;
    out.names = choices ? choices.list.map((x) => x.name) : [];
    // You learn who yours was by guessing it, or when the host shows all.
    if (revealed && choices && (view.correct || party.unmasked)) out.giver = personById(choices.giver).name;
  }
  view.party = out;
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
  // The host playing along on their own phone: the answers are on their remote, a tap away.
  const hostHere = !!(me && me.personId && game.host && me.personId === game.host.id && !(game.tom && game.tom.phones));
  const view = {
    hostHere,
    role: 'player',
    pin: game.pin,
    host: game.host,
    stage: game.stage,
    qi: game.questionIndex,
    buzzers: game.buzzers,
    playerCount: game.players.size,
    you: me ? { name: me.name, score: me.score, rank: mine ? mine.rank : null, last: me.last, team: me.team, teamName: TEAM_NAMES[me.team],
      doubled: !!game.roundDouble && !game.warm } : null,
    tom: tomView(game, me),
    roundWon: game.roundWon || null,
    awards: game.awards || null,
    report: me && game.stage === 'final' ? reportFor(game, me) : null,
    top: board.slice(0, 5).map((p) => ({ name: p.name, score: p.score, rank: p.rank, gained: p.gained }))
  };
  if (BREAKS.includes(game.stage) && me) view.juke = jukeView(game, me.id);
  if (BREAKS.includes(game.stage)) view.ttt = tttPlayerView(game, playerToken);
  if (game.warm) view.grid = gridView(game, playerToken);
  if (game.inv) view.inv = invView(game, playerToken);
  if (round) {
    view.round = { name: round.name, kind: round.kind, topic: round.topic, firstWins: FIRST_WINS.includes(round.kind), hosted: HOSTED.includes(round.kind),
      cards: !!round.cards };
    if (!game.warm) { view.round.penalty = game.roundPenalty ? PENALTY.points : 0; view.round.double = !!game.roundDouble; }
    // The noughts and crosses quiz has no last question: it runs until someone wins.
    view.progress = game.warm ? { n: game.warm.count + (game.stage === 'ready' ? 1 : 0), total: 0 }
      : { n: game.questionIndex + 1, total: round.questions.length };
    Object.assign(view, readyView(game));
  }
  if (question && (game.stage === 'question' || game.stage === 'reveal')) {
    const hosted = HOSTED.includes(round.kind);
    // Deliberately no question text and no options: the phone is a buzzer.
    const timeline = round.kind === 'timeline';
    view.optionCount = hosted ? 0 : timeline ? lineOf(game, playerToken).length + 1
      : PARTY.includes(round.kind) ? partyCount(game, playerToken, round.kind, question) : question.a.length;
    // Your own line of years. Still no word of what the card is.
    if (timeline) view.line = { anchor: game.anchor, years: lineOf(game, playerToken).slice() };
    view.deadline = game.limitMs ? game.askedAt + game.limitMs : null;
    view.limitMs = game.limitMs;
    const cards = timeline && round.cards && game.cg ? cardsView(game, playerToken) : null;
    if (cards) {
      view.cards = cards;
      // Only the player whose turn it is has gaps to tap.
      if (!cards.yourTurn) view.optionCount = 0;
      if (game.stage === 'question' && game.cg.phase === 'call') { view.deadline = game.cg.callAt + CARDS.callMs; view.limitMs = CARDS.callMs; }
    }
    // The answers themselves go beside their letters, so nobody has to read
    // them off the telly and match them up. Not the answer that is right.
    const worded = !hosted && !timeline && (!PARTY.includes(round.kind) || (round.kind === 'wager' && game.party && game.party.phase === 'ask'));
    if (worded && Array.isArray(question.a) && view.optionCount) view.choices = question.a.slice(0, view.optionCount).map((t) => String(t));
    const mineAnswer = game.answers.get(playerToken);
    view.yourChoice = mineAnswer ? mineAnswer.choice : null;
    // With no telly, the phone is where the question is read.
    if (game.tom && game.tom.phones && TOM.phones.includes(round.kind)) {
      view.ask = { text: question.q, options: question.a, quote: !!round.quote || round.kind === 'lyric' };
      if (game.stage === 'reveal') view.ask.note = question.note || '';
    }
    if (hosted) {
      view.buzz = { buzzed: nameOf(game, game.buzzed), youBuzzed: game.buzzed === playerToken, youOut: game.lockedOut.has(playerToken) };
    }
    if (round.kind === 'survey') {
      const sv = game.sv;
      view.survey = {
        phase: sv.phase, team: sv.team, strikes: sv.strikes, bank: sv.bank, awarded: sv.awarded,
        left: sv.shown.filter((x) => !x).length,
        teams: { a: { name: TEAM_NAMES.a, total: game.svTotals.a }, b: { name: TEAM_NAMES.b, total: game.svTotals.b } }
      };
    }
    if (round.kind === 'intro') view.intro = { step: game.intro.step, worth: introView(game).worth };
    if (game.stage === 'reveal' && timeline) {
      // Up on the telly by now, so the phone may know what it was.
      const placed = game.placed ? game.placed.get(playerToken) : null;
      view.line.year = question.year;
      view.line.text = question.q;
      view.line.at = placed && placed.ok ? placed.slot : null;
      view.correct = cards && !cards.yourTurn ? !!(me && me.last && me.last.correct) : !!(placed && placed.ok);
    } else if (game.stage === 'reveal') {
      if (BUZZED.includes(round.kind)) {
        // Said out loud and up on the telly by now, so the phone may know.
        view.answerText = question.a[0];
        view.winner = nameOf(game, game.winner);
        view.youWon = game.winner === playerToken;
      } else if (round.kind !== 'survey' && !PARTY.includes(round.kind)) {
        view.answer = question.c;
        view.correct = !!mineAnswer && mineAnswer.choice === question.c;
        if (FIRST_WINS.includes(round.kind)) {
          view.winner = nameOf(game, game.winner);
          view.youWon = game.winner === playerToken;
        }
      }
    }
    if (PARTY.includes(round.kind)) partyPlayer(game, playerToken, round, question, view);
    Object.assign(view, nextView(game));
  }
  return view;
}

/* ------------------------------------------------------------------ *
 *  Noughts and crosses, for the phones while everyone waits.
 *  Each side only ever has three marks: play a fourth and your oldest
 *  one goes, so no game ends in a draw.
 * ------------------------------------------------------------------ */

const TTT_LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

function tttBoardOf(game, playerToken) {
  return game.ttt.boards.find((b) => (b.x === playerToken || b.o === playerToken) && !b.gone.has(playerToken)) || null;
}
function tttCells(board) {
  const cells = Array(9).fill(null);
  for (const side of ['x', 'o']) for (const cell of board.marks[side]) cells[cell] = side;
  return cells;
}
// The mark each side loses when it next plays.
function tttFading(board) {
  if (board.winner) return { x: null, o: null };
  return { x: board.marks.x.length === 3 ? board.marks.x[0] : null, o: board.marks.o.length === 3 ? board.marks.o[0] : null };
}
function tttDrop(game, playerToken) {
  const t = game.ttt;
  if (t.waiting === playerToken) t.waiting = null;
  t.boards = t.boards.filter((b) => b.x !== playerToken && b.o !== playerToken);
  t.wins.delete(playerToken);
}

function tttAction(game, playerToken, body) {
  if (!BREAKS.includes(game.stage)) return { error: 'The round has started. Back to the quiz.' };
  const t = game.ttt;
  const mine = tttBoardOf(game, playerToken);
  const done = (board) => {
    board.gone.add(playerToken);
    if (board.gone.has(board.x) && board.gone.has(board.o)) t.boards.splice(t.boards.indexOf(board), 1);
  };
  switch (body.do) {
    case 'join': {
      if (mine && !mine.winner) return { error: 'You are already in a game.' };
      if (mine) done(mine);
      if (t.waiting === playerToken) break;
      if (t.waiting && game.players.has(t.waiting)) {
        const pair = crypto.randomInt(2) ? [t.waiting, playerToken] : [playerToken, t.waiting];
        t.boards.push({ x: pair[0], o: pair[1], marks: { x: [], o: [] }, turn: 'x', winner: null, line: null, gone: new Set() });
        t.waiting = null;
      } else {
        t.waiting = playerToken;
      }
      break;
    }
    case 'leave':
      if (t.waiting === playerToken) t.waiting = null;
      if (mine && mine.winner) done(mine);
      else if (mine) t.boards.splice(t.boards.indexOf(mine), 1);
      break;
    case 'move': {
      if (!mine || mine.winner) return { error: 'There is no game on.' };
      const side = mine.x === playerToken ? 'x' : 'o';
      if (mine.turn !== side) return { error: 'Not your go.' };
      const cell = Number(body.cell);
      if (!Number.isInteger(cell) || cell < 0 || cell > 8) return { error: 'That is not a square.' };
      if (tttCells(mine)[cell]) return { error: 'That square is taken.' };
      const marks = mine.marks[side];
      marks.push(cell);
      if (marks.length > 3) marks.shift();
      const line = TTT_LINES.find((l) => l.every((c) => marks.includes(c)));
      if (line) {
        mine.winner = side;
        mine.line = line;
        t.wins.set(playerToken, (t.wins.get(playerToken) || 0) + 1);
      } else {
        mine.turn = side === 'x' ? 'o' : 'x';
      }
      break;
    }
    default:
      return { error: 'Unknown action.' };
  }
  broadcast(game);
  return { ok: true };
}

function tttPlayerView(game, playerToken) {
  const t = game.ttt;
  const wins = t.wins.get(playerToken) || 0;
  const board = tttBoardOf(game, playerToken);
  if (!board) {
    const waiter = t.waiting && t.waiting !== playerToken ? nameOf(game, t.waiting) : null;
    return { state: t.waiting === playerToken ? 'waiting' : 'idle', wins, waiter };
  }
  const side = board.x === playerToken ? 'x' : 'o';
  return {
    state: board.winner ? 'over' : 'playing', wins, you: side,
    opponent: nameOf(game, side === 'x' ? board.o : board.x) || 'Someone',
    cells: tttCells(board), fading: tttFading(board), turn: board.turn,
    winner: board.winner, line: board.line
  };
}

function tttHostView(game) {
  const t = game.ttt;
  return {
    boards: t.boards.map((b) => ({
      x: nameOf(game, b.x) || 'Someone', o: nameOf(game, b.o) || 'Someone',
      cells: tttCells(b), fading: tttFading(b), turn: b.turn, winner: b.winner, line: b.line
    })),
    waiting: nameOf(game, t.waiting),
    wins: [...t.wins].map(([playerToken, wins]) => ({ name: nameOf(game, playerToken), wins }))
      .filter((w) => w.name && w.wins).sort((x, y) => y.wins - x.wins || x.name.localeCompare(y.name))
  };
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

// Whoever is last when a round ends chooses the next one, from their phone.
// The host can still start one themselves.
function chooser(game) {
  if (game.stage !== 'roundend' || game.warm || game.tom || game.finished) return null;
  const real = realPlayers(game);
  if (real.length < 2) return null;
  const left = game.rounds.map((r, index) => ({ index, name: r.name, kind: r.kind, topic: r.topic })).filter((r) => !game.playedRounds.includes(game.rounds[r.index].id) && !spentRound(game, game.rounds[r.index]));
  if (!left.length) return null;
  const ids = new Set(real.map(([, p]) => p.id));
  const last = leaderboard(game).filter((p) => ids.has(p.id)).pop();
  const token = real.find(([, p]) => p.id === last.id)[0];
  return { token, name: last.name, rounds: left };
}
function viewFor(game, client) {
  const view = client.role === 'host' ? hostView(game) : client.role === 'remote' ? remoteView(game) : playerView(game, client.token);
  view.paused = !!game.paused;
  if (game.streakers && game.stage === 'reveal' && !game.paused) view.streak = { names: game.streakers.names, n: game.streakers.n, in: game.streakers.at - Date.now(), ms: STREAK.ms };
  // Between rounds every phone shows what there is to play, and what has been played.
  if (client.role === 'player' && !game.tom && !game.finished && (game.stage === 'lobby' || game.stage === 'roundend')) {
    const markOf = roundMarks(game);
    view.roundList = game.rounds.map((r) => ({ name: r.name, kind: r.kind, topic: r.topic, mark: markOf(r) }));
  }
  const pick = chooser(game);
  if (pick) view.chooser = client.role === 'player' && client.token === pick.token ? { name: pick.name, you: true, rounds: pick.rounds } : { name: pick.name };
  view.canPause = PAUSABLE.includes(game.stage) && !game.warm;
  return view;
}

function broadcast(game) {
  game.touchedAt = Date.now();
  for (const client of game.clients) {
    sseSend(client.res, 'state', viewFor(game, client));
  }
  pretendThink(game);
}

/* ------------------------------------------------------------------ *
 *  Pretend players, for trying a game out with nobody else in the room.
 *  The host adds them from the lobby. They are ordinary players as far as
 *  the game goes, and they answer through the same door as a phone does,
 *  a few seconds after each question. They are right a bit more than
 *  half the time.
 * ------------------------------------------------------------------ */
const PRETEND_NAMES = ['Pretend Pat', 'Pretend Sam', 'Pretend Jo'];
const PRETEND_FAKES = ['A kind of hat', 'A small boat', 'A dance step', 'A garden tool', 'A sort of cheese', 'A card game',
  'A sea bird', 'A village in Kent'];
const PRETEND_RIGHT = 0.6;
const PRETEND_PACE = { soonest: 2500, spread: 5000 };   // how long they take to answer, in milliseconds
// On their own they are brisk. With real people playing they take a little
// longer, and once somebody real has answered the rest follow straight away,
// so nobody is ever left waiting for a pretend player.
const PRETEND_ALONE = { soonest: 1000, spread: 1500 };
const PRETEND_HURRY = { soonest: 250, spread: 600 };
const pretendOf = (game) => [...game.players].filter((pair) => pair[1].pretend);

const PRETEND_MORE = ['Pretend Alex', 'Pretend Max', 'Pretend Kit', 'Pretend Robin', 'Pretend Charlie', 'Pretend Billie',
  'Pretend Frankie', 'Pretend Ash', 'Pretend Drew', 'Pretend Jess', 'Pretend Lou', 'Pretend Nic'];
// The first three arrive together. After that, one more at a time.
function addPretend(game, howMany) {
  let left = howMany || PRETEND_NAMES.length;
  // Asking for the usual three twice still leaves three.
  for (const name of howMany ? PRETEND_NAMES.concat(PRETEND_MORE) : PRETEND_NAMES) {
    if (!left || game.players.size >= MAX_PLAYERS) break;
    if ([...game.players.values()].some((p) => p.pretend && p.name === name)) continue;
    left -= 1;
    game.players.set(token(), {
      id: crypto.randomBytes(6).toString('hex'), personId: null, name, score: 0, streak: 0, last: null,
      team: smallerTeam(game), pretend: true, moment: '', thinking: null
    });
  }
}
function dropPlayer(game, playerToken) {
  const player = game.players.get(playerToken);
  if (player && player.thinking) clearTimeout(player.thinking);
  game.players.delete(playerToken);
  game.answers.delete(playerToken);
  game.lockedOut.delete(playerToken);
  if (game.party && game.party.lies) game.party.lies.delete(playerToken);
  if (game.party && game.party.stakes) game.party.stakes.delete(playerToken);
  if (game.buzzed === playerToken) game.buzzed = null;
  tttDrop(game, playerToken);
  // Their sleigh stops where it is; a seat not yet played from is free again.
  if (game.inv && game.inv.seats && game.inv.seats.includes(playerToken)) {
    const seat = game.inv.seats.indexOf(playerToken);
    if (game.inv.phase === 'wait') { game.inv.seats[seat] = null; invReady(game); }
    else if (game.inv.phase === 'play') { const p = game.inv.state.players[seat]; p.out = true; p.move = 0; p.fire = false; }
  }
  // Their seat at noughts and crosses is anybody's, marks and all.
  if (game.stage === 'grid' && game.warm && gridSeatOf(game.warm, playerToken)) {
    game.warm.seats[gridSeatOf(game.warm, playerToken)] = null;
    gridReady(game);
  }
}
// Where the game has got to. A pretend player thinks once about each.
function momentOf(game) {
  return [game.roundIndex, game.warm ? 'w' + game.warm.count : '', game.questionIndex, game.stage, game.party ? game.party.phase || '' : '',
    game.buzzed ? 'buzzed' : '', game.lockedOut.size, game.intro ? game.intro.step : '', game.sv ? game.sv.phase : '', game.cg ? game.cg.phase || '' : ''].join(':');
}
// What one pretend player does about the question in front of it, if anything.
function pretendMove(game, playerToken, index, keen) {
  const round = currentRound(game), question = currentQuestion(game);
  if (game.stage !== 'question' || !round || !question) return null;
  const kind = round.kind, party = game.party || {};
  const pick = (n) => Math.floor(Math.random() * n);
  const rightOr = (right, n) => (Math.random() < PRETEND_RIGHT || n < 2 ? right : (right + 1 + pick(n - 1)) % n);
  if (HOSTED.includes(kind)) {
    // Said out loud: all a pretend player can do is buzz, and only when the phones are the buzzers.
    if (game.buzzers !== 'phone' || game.buzzed || game.lockedOut.has(playerToken)) return null;
    if (kind === 'survey' && (!game.sv || game.sv.phase !== 'faceoff')) return null;
    if (kind === 'intro' && (!game.intro || game.intro.step < 0)) return null;
    // One of them is always keen, so a buzzer question never waits for nobody.
    return keen || Math.random() < 0.5 ? { action: 'buzz' } : null;
  }
  if (game.answers.has(playerToken)) return null;
  if (kind === 'timeline' && round.cards) {
    const cg = game.cg;
    if (!cg) return null;
    if (cg.phase === 'call') {
      if (playerToken === cg.holder || cg.calls.has(playerToken)) return null;
      const ok = fitsLine(lineOf(game, cg.holder), cg.slot, question.year);
      return { action: 'call', right: Math.random() < PRETEND_RIGHT ? ok : !ok };
    }
    if (cg.phase !== 'place' || playerToken !== cg.holder) return null;
  }
  if (kind === 'timeline') {
    const line = lineOf(game, playerToken);
    const fits = line.map((y, i) => i).concat(line.length).filter((slot) => fitsLine(line, slot, question.year));
    return { action: 'answer', choice: Math.random() < PRETEND_RIGHT && fits.length ? fits[0] : pick(line.length + 1) };
  }
  if (kind === 'closest') {
    const off = question.n === 0 ? pick(5) : Math.round(question.n * (Math.random() * 0.8 - 0.4));
    return { action: 'answer', guess: question.n + off };
  }
  if (kind === 'likely' || kind === 'rather') return party.names && party.names.length ? { action: 'answer', choice: pick(party.names.length) } : null;
  if (kind === 'bluff') {
    if (party.phase === 'write') {
      if (party.lies.has(playerToken)) return null;
      return { action: 'lie', text: PRETEND_FAKES[(game.questionIndex * PRETEND_NAMES.length + index) % PRETEND_FAKES.length] };
    }
    const mine = (o) => o.by.includes(playerToken);
    const truth = party.options.findIndex((o) => o.truth);
    const others = party.options.map((o, i) => i).filter((i) => i !== truth && !mine(party.options[i]));
    return { action: 'answer', choice: Math.random() < 0.4 || !others.length ? truth : others[pick(others.length)] };
  }
  if (kind === 'niche') {
    if (party.phase !== 'write' || party.entries.has(playerToken)) return null;
    return { action: 'niche', text: PRETEND_FAKES[(game.questionIndex * PRETEND_NAMES.length + index) % PRETEND_FAKES.length] };
  }
  if (kind === 'charades' || kind === 'headsup') return null;
  if (kind === 'wager') {
    if (party.phase === 'stake') {
      if (party.stakes.has(playerToken)) return null;
      return { action: 'stake', amount: Math.round(stakeMax(game.players.get(playerToken)) * [0, 0.25, 0.5, 1][pick(4)]) };
    }
    return { action: 'answer', choice: rightOr(question.c, question.a.length) };
  }
  if (kind === 'santa') return null;   // not in the draw, so they sit it out
  return { action: 'answer', choice: rightOr(question.c, question.a.length) };
}
function pretendThink(game) {
  if (game.paused) return;
  const moment = momentOf(game);
  const free = pretendOf(game).filter(([t]) => !game.lockedOut.has(t)).map(([t]) => t);
  const keen = free.length ? free[Math.floor(Math.random() * free.length)] : null;
  pretendOf(game).forEach(([playerToken, player], index) => {
    if (player.moment === moment) return;
    player.moment = moment;
    if (player.thinking) clearTimeout(player.thinking);
    player.thinking = null;
    if (game.stage !== 'question') return;
    const pace = game.players.size > pretendOf(game).length || PRETEND_PACE.soonest < PRETEND_ALONE.soonest ? PRETEND_PACE : PRETEND_ALONE;
    const wait = pace.soonest + Math.random() * pace.spread + index * pace.soonest / 6;
    player.move = () => {
      player.thinking = null;
      if (games.get(game.pin) !== game || !game.players.has(playerToken) || momentOf(game) !== moment) return;
      const move = pretendMove(game, playerToken, index, playerToken === keen);
      if (move) playerAction(game, playerToken, move);
    };
    player.thinking = setTimeout(player.move, wait);
    if (player.thinking.unref) player.thinking.unref();
  });
}
// Somebody real has answered: any pretend player still thinking gets on with it.
function pretendHurry(game) {
  if (game.paused || game.stage !== 'question') return;
  for (const [, player] of pretendOf(game)) {
    if (!player.thinking || !player.move) continue;
    clearTimeout(player.thinking);
    player.thinking = setTimeout(player.move, Math.min(PRETEND_HURRY.soonest + Math.random() * PRETEND_HURRY.spread, PRETEND_PACE.soonest + PRETEND_PACE.spread));
    if (player.thinking.unref) player.thinking.unref();
  }
}

/* ------------------------------------------------------------------ *
 *  Noughts and crosses on the telly, for while everyone waits.
 *
 *  Two people, no teams and no questions. The telly shows the QR code; the
 *  first to tap Play is noughts, the second is crosses, and it begins. They
 *  take turns on their phones. Each only ever has three marks: a fourth
 *  removes their oldest, so the board never fills and the game runs until
 *  someone has three in a row. It scores no quiz points and is not one of
 *  the game's rounds.
 * ------------------------------------------------------------------ */

const GRID = { pickMs: 15000, pretendMs: 1500, afterMs: 900, partnerMs: 5000 };
const GRID_SIDE = { a: 'o', b: 'x' };

function startGrid(game) {
  clearTimer(game);
  game.roundIndex = null;
  game.warm = {
    round: {
      id: 'noughts-and-crosses', name: 'Noughts and Crosses', kind: 'grid', topic: 'mixed',
      blurb: 'The first two to tap Play. Three in a row wins.', questions: []
    },
    seats: { a: null, b: null },
    marks: { a: [], b: [] }, winner: null, line: null, pick: null, last: null, count: 0,
    turn: crypto.randomInt(2) ? 'a' : 'b'
  };
  game.questionIndex = 0;
  game.waiting = false;
  game.ttt.boards = game.ttt.boards.filter((b) => !b.winner);
  game.stage = 'grid';
  broadcast(game);
}
function gridSeatOf(warm, token) {
  return token && warm.seats.a === token ? 'a' : token && warm.seats.b === token ? 'b' : null;
}
// Somebody taps Play. The second one starts the game.
function gridSit(game, token) {
  const warm = game.warm;
  if (!warm || game.stage !== 'grid') return { error: 'There is no game to join just now.' };
  if (gridSeatOf(warm, token)) return { ok: true };
  const free = !warm.seats.a ? 'a' : !warm.seats.b ? 'b' : null;
  if (!free) return { error: 'Two people are playing already. Watch the telly, and be quick next time.' };
  warm.seats[free] = token;
  gridReady(game);
  broadcast(game);
  return { ok: true };
}
// Both seats taken: on with it. One, with nobody real left to take the other:
// a pretend player does, so it can be tried out alone.
function gridReady(game) {
  clearTimer(game);
  const warm = game.warm;
  warm.pick = null;
  if (warm.seats.a && warm.seats.b) return gridTurn(game);
  const free = [...game.players].filter(([t]) => !gridSeatOf(warm, t));
  const pretend = free.find(([, p]) => p.pretend);
  if (!(warm.seats.a || warm.seats.b) || !pretend || free.some(([, p]) => !p.pretend)) return;
  startTimer(game, () => { game.timer = null; if (game.players.has(pretend[0])) gridSit(game, pretend[0]); }, GRID.partnerMs);
  if (game.timer.unref) game.timer.unref();
}
// A few seconds to choose a square.
function gridTurn(game) {
  clearTimer(game);
  const warm = game.warm;
  if (!warm || warm.winner || game.stage !== 'grid') return;
  const team = warm.turn, token = warm.seats[team], player = game.players.get(token);
  if (!player) return;
  const ms = player.pretend ? GRID.pretendMs : GRID.pickMs;
  warm.pick = { token, team, until: Date.now() + ms, ms };
  startTimer(game, () => { game.timer = null; gridPlace(game, null); }, ms);
  if (game.timer.unref) game.timer.unref();
}
function gridCells(warm) {
  const cells = Array(9).fill(null);
  for (const team of ['a', 'b']) for (const cell of warm.marks[team]) cells[cell] = GRID_SIDE[team];
  return cells;
}
// For someone who does not choose in time: win if you can, block if you must.
function gridBest(warm, team) {
  const cells = gridCells(warm);
  const free = cells.map((c, i) => (c ? null : i)).filter((i) => i != null);
  const after = (t, cell) => { const m = warm.marks[t].concat(cell); return m.length > 3 ? m.slice(1) : m; };
  const winning = (t) => free.find((cell) => { const m = after(t, cell); return TTT_LINES.some((l) => l.every((c) => m.includes(c))); });
  const win = winning(team);
  if (win != null) return win;
  const block = winning(team === 'a' ? 'b' : 'a');
  if (block != null) return block;
  return free[crypto.randomInt(free.length)];
}
function gridPlace(game, cell) {
  const warm = game.warm;
  if (!warm || !warm.pick || game.stage !== 'grid') return { error: 'There is no square to take.' };
  const team = warm.pick.team;
  if (cell == null) cell = gridBest(warm, team);
  if (!Number.isInteger(cell) || cell < 0 || cell > 8) return { error: 'That is not a square.' };
  if (gridCells(warm)[cell]) return { error: 'That square is taken.' };
  clearTimer(game);
  const marks = warm.marks[team];
  marks.push(cell);
  if (marks.length > 3) marks.shift();
  warm.pick = null;
  warm.last = cell;
  const line = TTT_LINES.find((l) => l.every((c) => marks.includes(c)));
  warm.count += 1;
  if (line) {
    warm.winner = team;
    warm.line = line;
    const champ = game.players.get(warm.seats[team]);
    if (champ) champ.gridWins = (champ.gridWins || 0) + 1;
    game.stage = 'roundend';
  } else {
    // A breath to see the mark land, then the other one's turn.
    warm.turn = team === 'a' ? 'b' : 'a';
    startTimer(game, () => { game.timer = null; gridTurn(game); broadcast(game); }, GRID.afterMs);
    if (game.timer.unref) game.timer.unref();
  }
  broadcast(game);
  return { ok: true };
}
function gridView(game, playerToken) {
  const warm = game.warm;
  if (!warm) return null;
  const side = (team) => {
    const p = game.players.get(warm.seats[team]);
    return p ? { name: p.name, wins: p.gridWins || 0 } : null;
  };
  const fade = (team) => (!warm.winner && warm.marks[team].length === 3 ? warm.marks[team][0] : null);
  const name = (team) => nameOf(game, warm.seats[team]) || (team === 'a' ? 'Noughts' : 'Crosses');
  const mine = gridSeatOf(warm, playerToken);
  const view = {
    cells: gridCells(warm), fading: { o: fade('a'), x: fade('b') }, line: warm.line, last: warm.last,
    winner: warm.winner ? GRID_SIDE[warm.winner] : null, winnerName: warm.winner ? name(warm.winner) : null,
    o: side('a'), x: side('b'), pick: null, mine: mine ? GRID_SIDE[mine] : null
  };
  // How many people it still wants, and whether this phone may be one.
  view.needs = game.stage === 'grid' ? (warm.seats.a ? 0 : 1) + (warm.seats.b ? 0 : 1) : 0;
  view.maySit = !!playerToken && !mine && view.needs > 0;
  if (warm.pick && game.stage === 'grid') {
    view.pick = {
      name: name(warm.pick.team), side: GRID_SIDE[warm.pick.team], you: !!playerToken && warm.pick.token === playerToken,
      in: Math.max(0, warm.pick.until - Date.now()), ms: warm.pick.ms
    };
  }
  return view;
}

/* ------------------------------------------------------------------ *
 *  Christmas Invaders, for while everyone waits.
 *
 *  Like noughts and crosses: the telly shows the QR code and the first two
 *  to tap Play are in. Each has a sleigh, steered from their phone, and the
 *  game is drawn on the telly and on every phone. It runs here, so that all
 *  the screens show the same thing, and is sent out as small 'inv' frames
 *  between the ordinary states. It scores no quiz points.
 * ------------------------------------------------------------------ */
const INV = { tickMs: 66, partnerMs: 5000 };
function startInv(game) {
  clearTimer(game);
  stopInv(game);
  game.warm = null;
  game.roundIndex = null;
  game.inv = { seats: [null, null], phase: 'wait', state: null, loop: null, result: null, best: game.inv ? game.inv.best : null };
  game.stage = 'inv';
  broadcast(game);
}
function stopInv(game) {
  if (game.inv && game.inv.loop) { clearInterval(game.inv.loop); game.inv.loop = null; }
}
function invSit(game, token) {
  const inv = game.inv;
  if (!inv || game.stage !== 'inv' || inv.phase !== 'wait') return { error: 'There is no game to join just now.' };
  if (!game.players.has(token)) return { error: 'Not in this game.' };
  if (inv.seats.includes(token)) return { ok: true };
  const free = inv.seats.indexOf(null);
  if (free < 0) return { error: 'Two people are playing already.' };
  inv.seats[free] = token;
  invReady(game);
  broadcast(game);
  return { ok: true };
}
// Two in: off it goes. One in, and only pretend players left: one joins.
function invReady(game) {
  clearTimer(game);
  const inv = game.inv;
  if (inv.seats[0] && inv.seats[1]) return invBegin(game);
  const free = [...game.players].filter(([t]) => !inv.seats.includes(t));
  const pretend = free.find(([, p]) => p.pretend);
  if (!inv.seats.some(Boolean) || !pretend || free.some(([, p]) => !p.pretend)) return;
  startTimer(game, () => { game.timer = null; if (game.players.has(pretend[0])) invSit(game, pretend[0]); }, INV.partnerMs);
  if (game.timer.unref) game.timer.unref();
}
function invBegin(game) {
  clearTimer(game);
  const inv = game.inv;
  inv.seats = inv.seats.filter(Boolean);
  if (!inv.seats.length) return { error: 'Somebody has to tap Play first.' };
  inv.state = invaders.create(inv.seats.map((t) => !!(game.players.get(t) || {}).pretend));
  inv.phase = 'play';
  let last = Date.now();
  inv.loop = setInterval(() => {
    if (games.get(game.pin) !== game || game.inv !== inv || inv.phase !== 'play') return clearInterval(inv.loop);
    const now = Date.now();
    invaders.step(inv.state, Math.min(0.15, (now - last) / 1000));
    last = now;
    game.touchedAt = now;
    const frame = invaders.frame(inv.state);
    for (const client of game.clients) sseSend(client.res, 'inv', frame);
    if (inv.state.over) invOver(game);
  }, INV.tickMs);
  if (inv.loop.unref) inv.loop.unref();
  return { ok: true };
}
function invOver(game) {
  const inv = game.inv;
  stopInv(game);
  inv.phase = 'over';
  const rows = inv.state.players.map((p, i) => ({ name: nameOf(game, inv.seats[i]) || 'Somebody', score: p.score, wave: inv.state.wave }));
  const top = Math.max(...rows.map((r) => r.score));
  const winners = rows.filter((r) => r.score === top);
  inv.result = { rows, landed: inv.state.landed, wave: inv.state.wave, winner: rows.length > 1 && winners.length === 1 ? winners[0].name : null };
  for (const r of rows) if (!inv.best || r.score > inv.best.score) inv.best = { name: r.name, score: r.score };
  broadcast(game);
}
function invInput(game, token, body) {
  const inv = game.inv;
  const seat = inv && inv.phase === 'play' ? inv.seats.indexOf(token) : -1;
  if (seat < 0) return { error: 'You are not playing this one.' };
  const me = inv.state.players[seat];
  if (me.out) return { ok: true };
  me.move = body.move === -1 || body.move === 1 ? body.move : 0;
  me.fire = body.fire === true;
  return { ok: true };
}
function invView(game, playerToken) {
  const inv = game.inv;
  if (!inv || game.stage !== 'inv') return null;
  const mine = playerToken ? inv.seats.indexOf(playerToken) : -1;
  const needs = inv.phase === 'wait' ? inv.seats.filter((s) => !s).length : 0;
  return {
    phase: inv.phase, names: inv.seats.map((t) => (t ? nameOf(game, t) : null)), needs,
    mine: mine >= 0 ? mine : null, maySit: !!playerToken && mine < 0 && needs > 0,
    result: inv.result, best: inv.best,
    frame: inv.state ? invaders.frame(inv.state) : null
  };
}

/* ------------------------------------------------------------------ *
 *  Game flow
 * ------------------------------------------------------------------ */

// Slow reveal: how long the picture takes to clear, how far it has got, and
// what it is worth right now. The clock stops while someone is answering.
function revealMs(game) {
  return ((PACES[game.pace] || PACES.normal).tune - 5) * 1000;
}
function revealDone(game) {
  const rv = game.rv;
  if (!rv) return 0;
  return Math.min(rv.ms, rv.done + (rv.since ? Math.max(0, Date.now() - rv.since) : 0));
}
function revealWorth(game) {
  const rv = game.rv;
  if (!rv) return REVEAL_TOP;
  const left = 1 - revealDone(game) / rv.ms;
  return Math.round((REVEAL_FLOOR + (REVEAL_TOP - REVEAL_FLOOR) * left) / 50) * 50;
}
function revealPause(game) {
  if (!game.rv) return;
  game.rv.done = revealDone(game);
  game.rv.since = null;
}
function revealResume(game) {
  if (game.rv && !game.rv.since && game.rv.done < game.rv.ms) game.rv.since = Date.now();
}
function revealView(game) {
  const rv = game.rv;
  const done = revealDone(game);
  return { ms: rv.ms, done, running: !!rv.since && done < rv.ms, worth: revealWorth(game), top: REVEAL_TOP, floor: REVEAL_FLOOR };
}
function introView(game) {
  const step = game.intro ? game.intro.step : -1;
  return { step, steps: INTRO_STEPS, worth: INTRO_STEPS[Math.max(0, step)].points };
}
// What a right answer is worth on the buzzers, this second.
function buzzWorth(game, kind) {
  if (kind === 'intro') return INTRO_STEPS[Math.max(0, game.intro ? game.intro.step : 0)].points;
  if (kind === 'reveal') return revealWorth(game);
  return BASE_POINTS + SPEED_POINTS;
}

// Every clock in a game goes through here, so that a pause can stop it.
function startTimer(game, fn, ms) {
  game.timerFn = fn;
  game.timerDue = Date.now() + ms;
  game.timer = setTimeout(() => { game.timerFn = null; fn(); }, ms);
}
// A beat after the last answer comes in. If a pause gets there first, it waits.
function soon(game, fn) {
  setTimeout(() => { if (game.paused) game.paused.later = fn; else fn(game); }, 350);
}
/* ------------------------------------------------------------------ *
 *  Pause. Everything on a clock stops where it is, and carries on from
 *  there: the count-in, the time to answer, the next question. Points for
 *  speed do not notice, because every start time moves on by as long as
 *  the pause was. Moving to anything else (ending the round) also ends it.
 * ------------------------------------------------------------------ */
const PAUSABLE = ['ready', 'question', 'reveal'];
const WHILE_PAUSED = ['pause', 'menu', 'endGame', 'kick', 'juke', 'music', 'tomSkip', 'tomPick'];
function setPause(game, on) {
  if (!on) return resumeGame(game);
  if (game.paused) return { ok: true };
  if (!PAUSABLE.includes(game.stage) || game.warm) return { error: 'There is nothing to pause between rounds.' };
  game.paused = { at: Date.now(), fn: game.timer ? game.timerFn : null, left: Math.max(0, game.timerDue - Date.now()), later: null,
    clearing: !!(game.rv && game.rv.since) };
  revealPause(game);
  if (game.timer) { clearTimeout(game.timer); game.timer = null; }
  for (const [, player] of pretendOf(game)) if (player.thinking) { clearTimeout(player.thinking); player.thinking = null; }
  broadcast(game);
  return { ok: true };
}
function resumeGame(game) {
  const was = game.paused;
  if (!was) return { ok: true };
  game.paused = null;
  const by = Date.now() - was.at;
  for (const key of ['askedAt', 'readyAt', 'nextAt']) if (game[key]) game[key] += by;
  for (const answer of game.answers.values()) if (answer && answer.at) answer.at += by;
  if (game.cg && game.cg.callAt) game.cg.callAt += by;
  if (game.streakers) game.streakers.at += by;
  if (game.party && game.party.shownAt) game.party.shownAt += by;
  if (was.clearing) revealResume(game);
  // The end of a "what happens next?" plays again from its start.
  if (game.nextAt && game.nextMs === AUTO_NEXT.payoffMs && !game.payoffDone) { was.left = AUTO_NEXT.payoffMs; game.nextAt = Date.now() + was.left; }
  if (was.fn) startTimer(game, was.fn, was.left);
  // Pretend players think again about whatever is on.
  for (const [, player] of pretendOf(game)) player.moment = null;
  if (was.later) soon(game, was.later);
  broadcast(game);
  return { ok: true };
}
function clearTimer(game) {
  game.paused = null;
  if (game.timer) { clearTimeout(game.timer); game.timer = null; }
  game.nextAt = null;
}
// Twelve in a row (and twenty-four, and so on), reached with this answer.
function noteStreaks(game) {
  const hot = game.warm ? [] : [...game.players.values()].filter((p) => p.last && p.last.correct && p.streak > 0 && p.streak % STREAK.at === 0);
  game.streakers = hot.length ? { names: hot.map((p) => p.name), n: Math.max(...hot.map((p) => p.streak)), at: Date.now() + STREAK.delayMs } : null;
}
// Start the count to the next question, as an answer goes up.
function autoNext(game, sooner) {
  clearTimer(game);
  const round = currentRound(game);
  if (!AUTO_NEXT.ms || game.stage !== 'reveal' || !round || AUTO_NEXT.not.includes(round.kind)) return;
  // What happens next? plays on to its end first. The telly says when it has.
  const payoff = round.kind === 'whatnext' && !game.payoffDone && !sooner;
  let ms = payoff ? AUTO_NEXT.payoffMs : sooner ? Math.min(sooner, AUTO_NEXT.ms) : AUTO_NEXT.ms;
  // Never on to the next question in the middle of a celebration.
  if (game.streakers) ms = Math.max(ms, game.streakers.at + STREAK.ms + 400 - Date.now());
  game.nextAt = Date.now() + ms;
  game.nextMs = ms;
  startTimer(game, () => { game.timer = null; game.nextAt = null; nextQuestion(game); }, ms);
}
// What the screens need to draw the bar: how long is left, out of how long.
function nextView(game) {
  if (game.stage !== 'reveal') return {};
  const round = currentRound(game);
  const payoff = !!(round && round.kind === 'whatnext' && !game.payoffDone);
  return { next: game.nextAt ? { in: Math.max(0, game.nextAt - Date.now()), ms: game.nextMs || AUTO_NEXT.ms } : null, waiting: !!game.waiting, payoff };
}

// The count before a question. It is a stage of its own, 'ready', in which
// nothing about the question has been sent anywhere yet.
/* ------------------------------------------------------------------ *
 *  "Double points", and "wrong answers count".
 *
 *  The host picks which round is worth double, with a switch between
 *  rounds. It doubles what everyone wins, and what they lose, in it.
 *  Tom has no host, so he doubles the last of his rounds.
 *
 *  Points are only ever lost when the host has switched "wrong answers
 *  count" on for the round: fifty a wrong answer, never below nothing.
 *  (Double or nothing takes your stake as it always did.)
 * ------------------------------------------------------------------ */
function beginRound(game) {
  const round = currentRound(game);
  if (!round) return;
  game.roundPenalty = !!game.penaltyNext && PENALTY.kinds.includes(round.kind);
  game.penaltyNext = false;
  // Left on for the next round that can use it: a team board never doubles.
  const can = !DOUBLE.not.includes(round.kind);
  const tomsLast = !!game.tom && game.playedRounds.length === game.tom.rounds - 1;
  game.roundDouble = can && (!!game.doubleNext || tomsLast);
  if (can) game.doubleNext = false;
  game.roundStart = new Map([...game.players].map(([t, pl]) => [t, pl.score]));
  getReady(game);
}
// A double points round ended early hands the double back for the next one.
function handBackDouble(game) {
  if (game.roundDouble && !game.warm && ['ready', 'question', 'reveal'].includes(game.stage)) game.doubleNext = true;
}
function answeredWrong(game, round, question, playerToken, last) {
  if (!last || last.correct || last.missed) return false;
  if (BUZZED.includes(round.kind)) return game.lockedOut.has(playerToken);
  const answer = game.answers.get(playerToken);
  if (!answer) return false;
  return round.kind === 'timeline' ? true : answer.choice !== question.c;
}
// Called once as each answer is shown, after the round's own scoring.
function settle(game) {
  const round = currentRound(game);
  const question = currentQuestion(game);
  if (!round || !question || game.warm) return;
  for (const [playerToken, player] of game.players) {
    const last = player.last;
    if (!last) continue;
    const before = game.before && game.before.has(playerToken) ? game.before.get(playerToken) : player.score - (last.points || 0);
    let change = player.score - before;
    const wrong = game.roundPenalty && answeredWrong(game, round, question, playerToken, last);
    if (wrong) change -= PENALTY.points;
    if (game.roundDouble) { change *= 2; last.doubled = true; }
    const score = Math.max(0, before + change);
    last.points = score - before;
    if (wrong) last.lost = before - score;
    player.score = score;
  }
  noteAnswers(game, round, question);
}

/* ---- each player's game, answer by answer, for the breakdown at the end ---- */
// What somebody answered, in words, where the round has words for it.
function saidText(game, round, question, playerToken, answer) {
  const kind = round.kind, party = game.party;
  if (kind === 'santa') return '';
  if (kind === 'headsup') return party && party.actor === playerToken ? 'Got ' + party.got.length + ' of ' + party.pile.length : '';
  if (kind === 'charades' || BUZZED.includes(kind)) return playerToken === game.winner ? 'Got it first' : '';
  if (kind === 'niche') return party && party.entries && party.entries.get(playerToken) ? String(party.entries.get(playerToken).text || party.entries.get(playerToken)) : '';
  if (!answer) return '';
  if (typeof answer.text === 'string') return answer.text;
  if (answer.value != null) return String(answer.value);
  if (answer.guess != null) return String(answer.guess);
  if (!Number.isInteger(answer.choice)) return '';
  if ((kind === 'likely' || kind === 'rather') && party && party.names && party.names[answer.choice]) return party.names[answer.choice].name;
  if (kind === 'bluff' && party && party.options && party.options[answer.choice]) return String(party.options[answer.choice].text || '');
  if (kind === 'timeline') return '';
  return Array.isArray(question.a) && question.a[answer.choice] != null ? String(question.a[answer.choice]) : '';
}
function noteAnswers(game, round, question) {
  if (!game.log) game.log = new Map();
  const noRight = ['santa', 'likely', 'rather', 'niche', 'headsup'];
  for (const [playerToken, player] of game.players) {
    const last = player.last;
    if (!last) continue;
    const list = game.log.get(player.id) || [];
    const prev = list[list.length - 1];
    if (prev && prev.ri === game.roundIndex && prev.qi === game.questionIndex && prev.n === game.playedRounds.length) continue;
    const answer = game.answers.get(playerToken);
    const said = saidText(game, round, question, playerToken, answer).slice(0, 120);
    list.push({
      ri: game.roundIndex, qi: game.questionIndex, n: game.playedRounds.length, round: String(round.name || '').slice(0, 60), kind: round.kind,
      q: String(question.q || '').slice(0, 200), said, answer: noRight.includes(round.kind) ? '' : rightAnswer(question).slice(0, 120),
      right: !!last.correct, points: last.points || 0, missed: !!last.missed && !said,
      ms: answer && answer.at ? Math.max(0, answer.at - game.askedAt) : null
    });
    game.log.set(player.id, list);
  }
}
// One player's game: the totals, then round by round with every answer.
function reportFor(game, player) {
  const list = (game.log && game.log.get(player.id)) || [];
  const avg = (items) => { const t = items.filter((e) => e.ms != null); return t.length ? Math.round(t.reduce((n, e) => n + e.ms, 0) / t.length) : null; };
  const rounds = [];
  for (const e of list) {
    let r = rounds[rounds.length - 1];
    if (!r || r.key !== e.n + ':' + e.ri) { r = { key: e.n + ':' + e.ri, name: e.round, kind: e.kind, points: 0, right: 0, of: 0, answers: [] }; rounds.push(r); }
    r.points += e.points; r.of += 1; if (e.right) r.right += 1;
    r.answers.push({ q: e.q, said: e.said, answer: e.answer, right: e.right, points: e.points, ms: e.ms, missed: e.missed });
  }
  for (const r of rounds) { r.avgMs = avg(r.answers); delete r.key; }
  const fast = list.filter((e) => e.right && e.ms != null).map((e) => e.ms);
  const best = rounds.slice().sort((a, b) => b.points - a.points)[0];
  return {
    asked: list.length, answered: list.filter((e) => !e.missed).length, right: list.filter((e) => e.right).length,
    avgMs: avg(list), fastestMs: fast.length ? Math.min(...fast) : null, best: best && best.points > 0 ? best.name : '', rounds
  };
}
function reportsOf(game) {
  const out = {};
  for (const player of game.players.values()) out[player.id] = reportFor(game, player);
  return out;
}

/* ------------------------------------------------------------------ *
 *  The league.
 *
 *  Quiz points decide a game, and only that game. What is kept is where
 *  each person came: five for first, three for second, two for third and
 *  one for taking part, with each person's games, wins and rounds won.
 *  Only signed-in people count, and a game needs two of them and a round
 *  played. A game that is never finished is settled from where its last
 *  round ended.
 * ------------------------------------------------------------------ */
const LEAGUE_ROW = { points: 0, games: 0, wins: 0, rounds: 0, roundWins: 0, quizPoints: 0, best: 0 };
function leagueData() {
  const data = store.get('league');
  return data && data.people ? data : { season: 1, startedAt: Date.now(), people: {}, games: [] };
}
function realPlayers(game) {
  return [...game.players].filter(([, pl]) => pl.personId && !pl.pretend);
}
// What each player made in the round just played, for the results.
function noteGains(game) {
  const gain = (t, pl) => pl.score - (game.roundStart && game.roundStart.has(t) ? game.roundStart.get(t) : 0);
  for (const [t, pl] of game.players) pl.gained = gain(t, pl);
  return gain;
}
function closeRound(game, round) {
  if (round.kind === 'grid') return;
  const gain = noteGains(game);
  // On the screen, whoever did best, pretend players and all.
  const all = [...game.players].map(([t, pl]) => ({ name: pl.name, gain: gain(t, pl) }));
  const most = Math.max(0, ...all.map((g) => g.gain));
  game.roundWon = { round: round.name, gain: most, names: most > 0 ? all.filter((g) => g.gain === most).map((g) => g.name) : [] };
  // On the table, only real people.
  const real = realPlayers(game).map(([t, pl]) => ({ id: pl.personId, gain: gain(t, pl) }));
  const best = Math.max(0, ...real.map((g) => g.gain));
  game.roundLog.push({ id: round.id, played: real.map((g) => g.id), winners: best > 0 ? real.filter((g) => g.gain === best).map((g) => g.id) : [] });
  pendGame(game);
}
function gameRecord(game) {
  return {
    id: game.leagueId, at: Date.now(), type: typeName(game), host: game.host, rounds: game.roundLog.length,
    players: realPlayers(game).map(([, pl]) => ({ id: pl.personId, name: pl.name, score: pl.score })),
    roundLog: game.roundLog.map((r) => ({ played: r.played, winners: r.winners }))
  };
}
// A save nobody waits for. A failed one is logged, never left to stop the site.
// The value is in memory at once, so the next read sees it; only the write to disk waits.
function saveLater(key, value) {
  const fail = (e) => console.error('Could not save ' + key + ':', e && e.message);
  try { Promise.resolve(store.set(key, value)).catch(fail); } catch (e) { fail(e); }
}
const leagueCounts = (record) => record.players.length >= LEAGUE.minPlayers && record.rounds > 0;
// Kept as each round ends, so a restart cannot lose a game that was under way.
function pendGame(game) {
  if (game.settled) return;
  const record = gameRecord(game);
  if (!leagueCounts(record)) return;
  const pending = Object.assign({}, store.get('leaguePending') || {});
  pending[record.id] = record;
  saveLater('leaguePending', pending);
}
function leaguePlaces(players) {
  const sorted = players.slice().sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  const top = sorted.length ? sorted[0].score : 0;
  // Level scores share a place. With nobody on the board, nobody is placed.
  return sorted.map((pl) => {
    const place = 1 + sorted.filter((o) => o.score > pl.score).length;
    const placed = top > 0 && place <= LEAGUE.places.length;
    return { id: pl.id, name: pl.name, score: pl.score, place: top > 0 ? place : 0, pts: placed ? LEAGUE.places[place - 1] : LEAGUE.part };
  });
}
function settleRecord(record) {
  const league = leagueData();
  const places = leaguePlaces(record.players);
  const people = Object.assign({}, league.people);
  for (const pl of places) {
    const row = Object.assign({}, LEAGUE_ROW, people[pl.id]);
    row.points += pl.pts;
    row.games += 1;
    if (pl.place === 1) row.wins += 1;
    row.quizPoints += pl.score;
    row.best = Math.max(row.best, pl.score);
    for (const r of record.roundLog || []) {
      if (r.played.includes(pl.id)) row.rounds += 1;
      if (r.winners.includes(pl.id)) row.roundWins += 1;
    }
    people[pl.id] = row;
  }
  const games = (league.games || []).concat([{ at: record.at, type: record.type, host: record.host, rounds: record.rounds, places }]).slice(-LEAGUE.keep);
  saveLater('league', { season: league.season, startedAt: league.startedAt, people, games });
  const pending = Object.assign({}, store.get('leaguePending') || {});
  if (pending[record.id]) { delete pending[record.id]; saveLater('leaguePending', pending); }
  return places;
}
function finishGame(game) {
  if (game.settled) return;
  const record = gameRecord(game);
  if (!leagueCounts(record)) return;
  game.settled = true;
  game.awards = settleRecord(record).map((pl) => ({ name: pl.name, place: pl.place, pts: pl.pts, score: pl.score }));
}
// Games that were under way when the site last stopped.
// A recent one waits a while for its host instead (keepRecent): if they open a
// new game, it carries on from those scores, and goes on the table once, when
// that game ends. One nobody comes back to goes on the table as it stood.
const CARRY = { ms: 6 * 60 * 60 * 1000 };
function settlePending(keepRecent) {
  const pending = store.get('leaguePending') || {};
  const live = new Set([...games.values()].map((g) => g.leagueId));
  const kept = {};
  for (const id of Object.keys(pending)) {
    const record = pending[id];
    if (!record) continue;
    if (keepRecent && (live.has(id) || (record.host && Date.now() - record.at < CARRY.ms))) { kept[id] = record; continue; }
    if (leagueCounts(record)) settleRecord(record);
  }
  if (JSON.stringify(kept) !== JSON.stringify(store.get('leaguePending') || {})) saveLater('leaguePending', kept);
}
// The game this host was in the middle of when the site last stopped, if any.
function carryFor(hostId) {
  const pending = store.get('leaguePending') || {};
  const live = new Set([...games.values()].map((g) => g.leagueId));
  return Object.values(pending).filter((r) => r && r.host && r.host.id === hostId && !live.has(r.id) && Date.now() - r.at < CARRY.ms)
    .sort((a, b) => b.at - a.at)[0] || null;
}
function carryOn(game) {
  const record = game.tom ? null : carryFor(game.host.id);
  if (!record) return;
  game.leagueId = record.id;
  game.roundLog = (record.roundLog || []).map((r) => ({ played: r.played || [], winners: r.winners || [] }));
  game.carry = {};
  game.carriedOver = true;
  for (const p of record.players) game.carry[p.id] = p.score;
  for (const player of game.players.values()) if (game.carry[player.personId]) player.score = game.carry[player.personId];
}
function leagueTable() {
  const league = leagueData();
  const rows = people().map((p) => Object.assign({ id: p.id, name: p.name }, LEAGUE_ROW, league.people[p.id]));
  const order = (a, b) => b.points - a.points || b.wins - a.wins || b.roundWins - a.roundWins || b.quizPoints - a.quizPoints;
  rows.sort((a, b) => order(a, b) || a.name.localeCompare(b.name));
  rows.forEach((row, i) => { row.rank = i > 0 && order(rows[i - 1], row) === 0 ? rows[i - 1].rank : i + 1; });
  return rows;
}

/* ------------------------------------------------------------------ *
 *  QuizzBot-Tom, the quizmaster for when nobody is hosting.
 *
 *  Anyone in the game taps Start. Tom picks a round at random,
 *  counts each question in, shows the answer when everyone has
 *  answered or the clock runs out, shows the scores, and goes again. After
 *  his rounds he finishes the game, which gives out the league points.
 * ------------------------------------------------------------------ */
function tomView(game, player) {
  const tom = game.tom;
  if (!tom) return null;
  const waiting = game.stage === 'roundend' && tom.state === 'running' && tom.nextAt;
  return {
    phones: !!tom.phones, state: tom.state, rounds: tom.rounds, played: game.playedRounds.length,
    bots: pretendOf(game).length,
    pick: tom.pick ? (game.rounds.find((r) => r.id === tom.pick) || {}).name || '' : '',
    // Whoever asked Tom for the game steers it from their own phone.
    boss: tomBoss(game, player) && game.stage !== 'final' ? tomChoices(game) : null,
    next: waiting ? { in: Math.max(0, tom.nextAt - Date.now()), ms: TOM.breakMs } : null
  };
}
function tomBoss(game, player) { return !!(game.tom && player && player.personId && player.personId === game.tom.starter); }
function tomChoices(game) {
  const now = currentRound(game);
  return game.rounds.filter((r) => !game.playedRounds.includes(r.id) && r !== now).map((r) => ({ id: r.id, name: r.name, kind: r.kind, topic: r.topic }));
}
// Choose a round by name: at once if none is on, or for after this one.
function tomPick(game, id) {
  if (game.stage === 'final') return { error: 'That game is finished.' };
  if (!id) { game.tom.pick = null; broadcast(game); return { ok: true }; }
  if (!tomChoices(game).some((r) => r.id === id)) return { error: 'That round has been played.' };
  if (game.stage === 'lobby' && !game.players.size) return { error: 'Somebody has to join first.' };
  game.tom.pick = id;
  if (game.stage !== 'lobby' && game.stage !== 'roundend') { broadcast(game); return { ok: true }; }
  game.tom.state = 'running';
  tomNext(game);
  return { ok: true };
}
// Drop the round that is on. It does not count as one of his rounds.
function tomSkip(game) {
  const round = currentRound(game);
  if (!round || !['ready', 'question', 'reveal'].includes(game.stage)) return { error: 'There is no round to skip.' };
  handBackDouble(game);
  game.tom.skipped = (game.tom.skipped || []).concat(round.id);
  game.tom.state = 'running';
  tomNext(game);
  return { ok: true };
}
function tomStart(game) {
  if (!game.tom) return { error: 'Nobody asked QuizzBot-Tom.' };
  if (game.stage !== 'lobby') return { error: 'It has already started.' };
  if (!game.players.size) return { error: 'Somebody has to join first.' };
  game.tom.state = 'running';
  tomNext(game);
  return { ok: true };
}
function tomNext(game) {
  clearTimer(game);
  if (!game.tom || games.get(game.pin) !== game) return;
  const left = game.rounds.map((r, i) => i).filter((i) => !game.playedRounds.includes(game.rounds[i].id) && !spentRound(game, game.rounds[i]));
  const skipped = game.tom.skipped || [];
  const pick = left.find((i) => game.rounds[i].id === game.tom.pick);
  const fresh = left.filter((i) => !skipped.includes(game.rounds[i].id));
  game.tom.pick = null;
  if (pick !== undefined) return startRoundAt(game, pick);
  if (game.playedRounds.length >= game.tom.rounds || !fresh.length) return tomDone(game);
  startRoundAt(game, fresh[Math.floor(Math.random() * fresh.length)]);
}
function tomDone(game) {
  clearTimer(game);
  game.tom.state = 'done';
  game.tom.nextAt = 0;
  game.warm = null;
  game.finished = true;
  game.roundIndex = null;
  game.stage = 'final';
  finishGame(game);
  broadcast(game);
}
// As a round ends: on to the next after a look at the scores, or the finish.
function tomAfterRound(game) {
  if (!game.tom || game.tom.state !== 'running') return false;
  if (game.stage === 'final' || (game.playedRounds.length >= game.tom.rounds && !game.tom.pick)) { tomDone(game); return true; }
  game.tom.nextAt = Date.now() + TOM.breakMs;
  startTimer(game, () => { game.timer = null; tomNext(game); }, TOM.breakMs);
  return false;
}
function startRoundAt(game, index, again) {
  // A fresh shuffle each time, with nothing from the last 24 hours.
  dealRound(game, index, again);
  dealHeads(game, index);
  fetchCovers(game.rounds[index]).catch(() => {});
  game.warm = null;
  game.roundIndex = index;
  game.questionIndex = 0;
  game.svTotals = { a: 0, b: 0 };
  // Finished games of noughts and crosses are cleared away; ones still
  // going wait for the next break.
  game.ttt.boards = game.ttt.boards.filter((b) => !b.winner);
  beginRound(game);
}
// A new game for the same people: the one just played goes on the league table first.
function resetGame(game) {
  game.log = new Map();
  finishGame(game);
  for (const player of game.players.values()) { player.score = 0; player.streak = 0; player.last = null; delete player.gained; }
  game.leagueId = crypto.randomBytes(6).toString('hex');
  game.finished = false;
  game.roundWon = null;
  game.settled = false;
  game.awards = null;
  game.roundLog = [];
  game.carry = null;
  game.roundDouble = false;
  game.doubleNext = false;
  game.penaltyNext = false;
  game.playedRounds = [];
  game.partRounds = new Set();
  game.createdAt = Date.now();   // what came before is an earlier game now
  clearTimer(game);
  game.warm = null;
  game.stage = 'lobby';
  game.roundIndex = null;
  if (game.tom) { game.tom.state = 'waiting'; game.tom.nextAt = 0; game.tom.skipped = []; game.tom.pick = null; }
}

function getReady(game) {
  clearTimer(game);
  const round = currentRound(game);
  if (!round) return;
  if (!READY.ms || READY.not.includes(round.kind)) return askQuestion(game);
  game.stage = 'ready';
  game.readyRules = !!READY.rulesMs && game.questionIndex === 0 && !!(game.roundDouble || game.roundPenalty);
  game.readyMs = game.readyRules ? READY.rulesMs : READY.ms;
  game.readyAt = Date.now() + game.readyMs;
  game.answers = new Map();
  game.buzzed = null;
  game.winner = null;
  game.waiting = false;
  startTimer(game, () => { game.timer = null; askQuestion(game); }, game.readyMs);
  broadcast(game);
}
function readyView(game) {
  return game.stage === 'ready' ? { ready: { in: Math.max(0, game.readyAt - Date.now()), ms: game.readyMs || READY.ms, rules: !!game.readyRules } } : {};
}

function askQuestion(game) {
  clearTimer(game);
  const round = currentRound(game);
  if (!round) return;
  game.stage = 'question';
  game.answers = new Map();
  game.winner = null;
  game.buzzed = null;
  game.lockedOut = new Set();
  game.sv = null;
  game.intro = null;
  game.rv = null;
  game.payoffDone = false;
  game.placed = new Map();
  game.party = null;
  game.waiting = false;
  // A timeline round starts everyone off with the same single year.
  if (round.kind === 'timeline' && (game.questionIndex === 0 || !game.lines)) {
    game.lines = new Map();
    game.anchor = anchorFor(round);
  }
  if (round.kind === 'timeline' && round.cards) cardsTurn(game, round);
  else game.cg = null;
  game.askedAt = Date.now();
  game.before = new Map([...game.players].map(([t, pl]) => [t, pl.score]));
  if (game.warm) game.warm.count += 1;
  else if (currentQuestion(game)) { if (game.handMarks) game.handMarks.delete(round.id); game.partRounds.add(round.id); logQuestion(game, round, currentQuestion(game)); }
  for (const p of game.players.values()) p.last = null;
  if (HOSTED.includes(round.kind)) {
    // The host runs these: there is no clock to run out.
    game.limitMs = 0;
    if (round.kind === 'survey') game.sv = newSurvey(game, currentQuestion(game));
    // Nothing has been played yet; the first go is the shortest.
    // The first second plays by itself, as the count-in ends: the telly
    // starts it when the question arrives. The host plays more from there.
    if (round.kind === 'intro') game.intro = { step: 0 };
    // The picture starts clearing a moment after it goes up.
    if (round.kind === 'reveal') game.rv = { ms: revealMs(game), done: 0, since: Date.now() + 1500 };
  } else if (PARTY.includes(round.kind)) {
    partyStart(game, round);
  } else {
    game.limitMs = limitFor(game, round);
    startTimer(game, () => revealAnswer(game), game.limitMs + 400);
  }
  broadcast(game);
}

// A top-answers board. It starts with the two teams on show (first board of
// the round only), then a face-off on the buzzers, then one team plays until
// three strikes, when the other team gets one guess to steal the lot.
function newSurvey(game, question) {
  return {
    phase: game.questionIndex === 0 ? 'teams' : 'faceoff',
    team: null,           // the team playing, or trying to steal
    strikes: 0,
    x: 0,                 // every wrong answer so far, so the telly can flash each one
    bank: 0,
    shown: question.board.map(() => false),
    late: [],             // answers turned over after the points were settled
    awarded: null         // {team, bank, points} once it is settled
  };
}

// Settle a board: the winning team's players each get the bank, scaled up
// to sit alongside the other rounds. With no team, nobody scores.
function surveyDone(game, team) {
  const sv = game.sv;
  if (!sv || sv.phase === 'done') return;
  sv.phase = 'done';
  const points = team ? sv.bank * SURVEY_SCALE : 0;
  sv.awarded = { team: team || null, bank: team ? sv.bank : 0, points };
  if (team) game.svTotals[team] += sv.bank;
  for (const player of game.players.values()) {
    if (points > 0 && player.team === team) {
      player.score += points;
      player.streak += 1;
      player.last = { correct: true, points, streak: player.streak };
    } else {
      player.last = { correct: false, points: 0, streak: player.streak };
    }
  }
  game.buzzed = null;
  game.stage = 'reveal';
  broadcast(game);
}

function surveyAction(game, body) {
  const sv = game.sv;
  const question = currentQuestion(game);
  if (!sv || !question || !question.board) return { error: 'There is no board up.' };
  const other = (team) => (team === 'a' ? 'b' : 'a');
  switch (body.do) {
    case 'start':
      if (sv.phase === 'teams') sv.phase = 'faceoff';
      break;
    case 'control':
      if (!TEAM_NAMES[body.team]) return { error: 'Which team?' };
      if (sv.phase !== 'faceoff' && sv.phase !== 'play') return { error: 'It is too late to change who is playing.' };
      sv.team = body.team;
      sv.phase = 'play';
      sv.strikes = 0;
      game.buzzed = null;
      if (sv.shown.every(Boolean)) { surveyDone(game, sv.team); return { ok: true }; }
      break;
    case 'reveal': {
      const i = Number(body.i);
      if (!Number.isInteger(i) || i < 0 || i >= question.board.length) return { error: 'No such answer.' };
      if (sv.phase === 'teams') return { error: 'Show the question first.' };
      if (sv.shown[i]) return { ok: true };
      sv.shown[i] = true;
      game.buzzed = null;
      if (sv.phase !== 'done') sv.bank += question.board[i].p;
      else sv.late.push(i);
      // A steal that lands takes everything; a board cleared goes to the team that cleared it.
      if (sv.phase === 'steal' || (sv.phase === 'play' && sv.shown.every(Boolean))) {
        surveyDone(game, sv.team);
        return { ok: true };
      }
      break;
    }
    case 'strike':
      if (sv.phase === 'teams' || sv.phase === 'done') return { error: 'There is nothing to strike.' };
      sv.x += 1;
      game.buzzed = null;
      if (sv.phase === 'steal') { surveyDone(game, other(sv.team)); return { ok: true }; }
      if (sv.phase === 'play') {
        sv.strikes += 1;
        if (sv.strikes >= 3) { sv.phase = 'steal'; sv.team = other(sv.team); }
      }
      break;
    case 'rest':
      if (sv.phase !== 'done') return { error: 'Settle the points first.' };
      sv.shown.forEach((shown, i) => { if (!shown) sv.late.push(i); });
      sv.shown = sv.shown.map(() => true);
      break;
    default:
      return { error: 'Unknown action.' };
  }
  broadcast(game);
  return { ok: true };
}

function revealAnswer(game) {
  clearTimer(game);
  const question = currentQuestion(game);
  if (!question || game.stage !== 'question') return;
  const kind = (currentRound(game) || {}).kind;
  // A board put away early: nobody takes the points.
  if (kind === 'survey') return surveyDone(game, null);
  if (PARTY.includes(kind)) return partyReveal(game, kind, question);
  if (kind === 'timeline' && currentRound(game).cards && game.cg) return cardsReveal(game, question);
  if (BUZZED.includes(kind)) {
    // Whoever the host said was right takes the lot. A wrong answer only
    // costs you your streak and the rest of that question.
    revealPause(game);
    const worth = buzzWorth(game, kind);
    for (const [playerToken, player] of game.players) {
      if (playerToken === game.winner) {
        const points = worth;
        player.score += points;
        player.streak += 1;
        player.last = { correct: true, points, streak: player.streak, first: true };
      } else {
        const out = game.lockedOut.has(playerToken);
        if (out) player.streak = 0;
        player.last = { correct: false, points: 0, streak: player.streak, out };
      }
    }
    settle(game);
    game.buzzed = null;
    game.stage = 'reveal';
    autoNext(game);
    broadcast(game);
    return;
  }
  const firstWins = FIRST_WINS.includes(kind);

  for (const [playerToken, answer] of game.answers) {
    const player = game.players.get(playerToken);
    if (!player) continue;
    if (firstWins) {
      // One guess each, and only the first right one scores: the lot.
      if (kind === 'grid') {
        // A square, not points: the warm-up never touches the scores or the streaks.
        player.last = { correct: playerToken === game.winner, points: 0, streak: player.streak, first: playerToken === game.winner };
      } else if (playerToken === game.winner) {
        const points = BASE_POINTS + SPEED_POINTS;
        player.score += points;
        player.streak += 1;
        player.last = { correct: true, points, streak: player.streak, first: true };
      } else {
        player.streak = 0;
        player.last = { correct: false, points: 0, streak: 0 };
      }
    } else if (kind === 'timeline') {
      // In the right gap, the card joins your line, and it is worth more
      // the longer your line already was.
      const line = lineOf(game, playerToken);
      const ok = fitsLine(line, answer.choice, question.year);
      game.placed.set(playerToken, { slot: answer.choice, ok });
      if (ok) {
        const elapsed = Math.max(0, answer.at - game.askedAt);
        const remaining = Math.max(0, 1 - elapsed / game.limitMs);
        const bonus = Math.min(LINE_BONUS_MAX, LINE_BONUS * (line.length - 1));
        const points = BASE_POINTS + Math.round(SPEED_POINTS * remaining) + bonus;
        line.splice(answer.choice, 0, question.year);
        player.score += points;
        player.streak += 1;
        player.last = { correct: true, points, streak: player.streak, cards: line.length };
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
      if (kind !== 'grid') player.streak = 0;
      player.last = { correct: false, points: 0, streak: player.streak, missed: true };
    }
  }
  settle(game);
  game.stage = 'reveal';
  noteStreaks(game);
  autoNext(game);
  broadcast(game);
}

function nextQuestion(game) {
  const round = currentRound(game);
  if (!round) return;
  if (round.kind === 'grid') return;   // noughts and crosses has no questions
  // A card game is over as soon as somebody has enough cards.
  const won = !!(round.cards && game.cg && game.cg.winners);
  if (won || game.questionIndex + 1 >= round.questions.length) {
    clearTimer(game);
    if (!game.playedRounds.includes(round.id)) game.playedRounds.push(round.id);
    closeRound(game, round);
    game.stage = game.playedRounds.length >= game.rounds.length ? 'final' : 'roundend';
    if (tomAfterRound(game)) return;
    // Every round played: the game is over, just as if the host had pressed Finish,
    // so nothing can be played on that the league would never count.
    if (game.stage === 'final') { game.finished = true; game.roundIndex = null; finishGame(game); }
    broadcast(game);
    return;
  }
  game.questionIndex += 1;
  getReady(game);
}

/* ------------------------------------------------------------------ *
 *  Actions
 * ------------------------------------------------------------------ */

function hostAction(game, body) {
  if (game.paused && !WHILE_PAUSED.includes(body.action)) return { error: 'The game is paused. Carry on first.' };
  switch (body.action) {
    case 'pause': return setPause(game, body.on !== false);
    case 'penalty':
      if (!BREAKS.includes(game.stage)) return { error: 'Set that between rounds.' };
      game.penaltyNext = body.on === true;
      broadcast(game);
      return { ok: true };
    case 'double':
      if (!BREAKS.includes(game.stage)) return { error: 'Set that between rounds.' };
      game.doubleNext = body.on === true;
      broadcast(game);
      return { ok: true };
    // End the whole game, from anywhere in it. Points already scored count.
    case 'endGame': {
      if (game.stage === 'final') return { ok: true };
      const round = currentRound(game);
      if (round && !game.warm && !game.playedRounds.includes(round.id) && [...game.players.values()].some((p) => p.score > 0)) {
        // Cut short, so nobody won the round, but the game was played.
        noteGains(game);
        game.playedRounds.push(round.id);
        game.roundLog.push({ played: realPlayers(game).map(([, pl]) => pl.personId), winners: [] });
      }
      if (!game.playedRounds.length) { closeGame(game, true); return { ok: true, closed: true }; }
      hostAction(game, { action: 'menu' });
      if (game.stage !== 'final') return hostAction(game, { action: 'finish' });
      game.finished = true;
      finishGame(game);
      broadcast(game);
      return { ok: true };
    }
    case 'finish':
      if (!BREAKS.includes(game.stage)) return { error: 'Finish the round first.' };
      if (!game.playedRounds.length && !(game.partRounds && game.partRounds.size)) return { error: 'Play a round first.' };
      clearTimer(game);
      game.warm = null;
      game.finished = true;
      game.roundIndex = null;
      game.stage = 'final';
      finishGame(game);
      broadcast(game);
      return { ok: true };
    case 'startRound': {
      const index = Number(body.round);
      if (!Number.isInteger(index) || index < 0 || index >= game.rounds.length) {
        return { error: 'No such round.' };
      }
      if (game.finished) return { error: 'That game is finished. Start a new one to play on.' };
      const againOwn = body.again === true && !!game.rounds[index].own;
      if (spentRound(game, game.rounds[index]) && !againOwn) return { error: 'Every question in that round has been asked in the last 24 hours. Pick another round.' };
      if (body.penalty === true || body.penalty === false) game.penaltyNext = body.penalty;
      // Started by hand in one of Tom's games: he carries on from there.
      if (game.tom) game.tom.state = 'running';
      startRoundAt(game, index, againOwn);
      return { ok: true };
    }
    // ---- on the buzzers: the host says who was first, and if they were right
    case 'buzz': {
      const round = currentRound(game);
      if (game.stage !== 'question' || !round || !HOSTED.includes(round.kind)) return { error: 'Nobody can buzz right now.' };
      const entry = [...game.players].find((pair) => pair[1].id === body.id);
      if (!entry) return { error: 'No such player.' };
      if (game.lockedOut.has(entry[0])) return { error: entry[1].name + ' is out of this one.' };
      game.buzzed = entry[0];
      revealPause(game);
      broadcast(game);
      return { ok: true };
    }
    case 'clearBuzz':
      game.buzzed = null;
      revealResume(game);
      broadcast(game);
      return { ok: true };
    // ---- beat the intro: play this much, or a little more
    case 'clip': {
      const round = currentRound(game);
      if (game.stage !== 'question' || !round || round.kind !== 'intro') return { error: 'There is no intro to play.' };
      if (game.buzzed) return { error: 'Say right or wrong first.' };
      const last = INTRO_STEPS.length - 1;
      if (game.intro.step < 0) game.intro.step = 0;
      else if (body.more === true) {
        if (game.intro.step >= last) return { error: 'That is as much as it plays.' };
        game.intro.step += 1;
      }
      for (const client of game.clients) if (client.role === 'host') sseSend(client.res, 'cue', { cue: 'intro:' + game.intro.step });
      broadcast(game);
      return { ok: true, step: game.intro.step };
    }
    // ---- slow reveal: hold the picture where it is, or let it carry on
    case 'hold': {
      const round = currentRound(game);
      if (game.stage !== 'question' || !round || round.kind !== 'reveal') return { error: 'There is no picture to hold.' };
      if (body.on === true) revealPause(game);
      else if (!game.buzzed) revealResume(game);
      else return { error: 'Say right or wrong first.' };
      broadcast(game);
      return { ok: true };
    }
    case 'judge': {
      const round = currentRound(game);
      if (game.stage !== 'question' || !round || !BUZZED.includes(round.kind)) return { error: 'There is nothing to judge.' };
      if (!game.buzzed || !game.players.has(game.buzzed)) return { error: 'Say who buzzed first.' };
      if (body.right === true) {
        game.winner = game.buzzed;
        revealAnswer(game);
      } else {
        game.lockedOut.add(game.buzzed);
        game.buzzed = null;
        revealResume(game);
        broadcast(game);
      }
      return { ok: true };
    }
    // ---- the two teams
    case 'team': {
      const player = [...game.players.values()].find((p) => p.id === body.id);
      if (!player) return { error: 'No such player.' };
      player.team = player.team === 'a' ? 'b' : 'a';
      broadcast(game);
      return { ok: true };
    }
    case 'shuffleTeams': {
      const list = [...game.players.values()];
      for (let i = list.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [list[i], list[j]] = [list[j], list[i]]; }
      const first = crypto.randomInt(2);
      list.forEach((p, i) => { p.team = (i + first) % 2 ? 'b' : 'a'; });
      broadcast(game);
      return { ok: true };
    }
    case 'survey':
      return surveyAction(game, body);
    // ---- charades: the host says who shouted it first
    case 'gotit': {
      const round = currentRound(game);
      if (game.stage !== 'question' || !round || round.kind !== 'charades') return { error: 'Nobody is acting right now.' };
      const entry = [...game.players].find((pair) => pair[1].id === body.id);
      if (!entry) return { error: 'No such player.' };
      if (entry[0] === game.party.actor) return { error: entry[1].name + ' is the one acting.' };
      game.winner = entry[0];
      game.party.gotAt = Date.now();
      revealAnswer(game);
      return { ok: true };
    }
    // ---- guess your Secret Santa: show the whole draw, once everyone agrees
    case 'unmask': {
      const round = currentRound(game);
      if (game.stage !== 'reveal' || !round || round.kind !== 'santa') return { error: 'Nothing to show right now.' };
      game.party.unmasked = true;
      broadcast(game);
      return { ok: true };
    }
    case 'reveal':
      revealAnswer(game);
      return { ok: true };
    case 'next':
      // A tap meant for a screen that has already moved on (the clock ran out, or
      // auto-next fired) does nothing, rather than skipping the step after it.
      if (typeof body.from === 'string' && (body.from !== game.stage || (body.qi !== undefined && body.qi !== game.questionIndex))) return { ok: true, stale: true };
      if (body.place && !(game.warm && game.warm.pick)) return { ok: true, stale: true };
      // During the count, Next starts the question there and then.
      if (game.stage === 'ready') askQuestion(game);
      else if (game.stage === 'question') revealAnswer(game);
      else if (game.stage === 'grid') { if (game.warm && game.warm.pick) return gridPlace(game, null); }
      else if (game.stage === 'reveal') {
        // A square nobody has taken yet is placed for them.
        if (game.warm && game.warm.pick) return gridPlace(game, null);
        nextQuestion(game);
      }
      return { ok: true };
    // ---- What happens next?: the video has played to its end
    case 'payoffDone': {
      const round = currentRound(game);
      if (game.stage !== 'reveal' || !round || round.kind !== 'whatnext') return { error: 'There is no video playing on.' };
      if (game.payoffDone) return { ok: true };
      game.payoffDone = true;
      if (!game.waiting) autoNext(game);
      broadcast(game);
      return { ok: true };
    }
    // ---- hold the answer on screen, or let the game carry on by itself
    case 'wait': {
      if (game.stage !== 'reveal') return { error: 'There is nothing to wait on.' };
      if (game.warm && game.warm.pick) return { error: 'Waiting for a square to be taken.' };
      if (body.on === false) { game.waiting = false; autoNext(game); }
      else { clearTimer(game); game.waiting = true; }
      broadcast(game);
      return { ok: true };
    }
    // ---- the noughts and crosses quiz, for while everyone waits
    case 'warmup':
      if (!BREAKS.includes(game.stage)) return { error: 'Finish the round first.' };
      startGrid(game);
      return { ok: true };
    // ---- somebody else hosts from here: same game, same players, same points
    case 'nichePick': return nichePick(game, body);
    // ---- who am I?: the host marks each name got or passed, and can light the name up again
    case 'heads': {
      const round = currentRound(game), party = game.party;
      if (game.stage !== 'question' || !round || round.kind !== 'headsup' || !party) return { error: 'Nobody is guessing right now.' };
      if (body.what === 'show') { party.shownAt = Date.now(); broadcast(game); return { ok: true }; }
      if (body.what !== 'got' && body.what !== 'pass') return { error: 'Got it, or pass?' };
      if (!party.pile[party.at]) return { error: 'That turn is finished.' };
      headsStep(game, body.what);
      return { ok: true };
    }
    // The host's own say on a round: played, or still to do.
    case 'markRound': {
      const round = game.rounds[Number(body.round)];
      if (!round) return { error: 'No such round.' };
      if (body.mark !== 'played' && body.mark !== 'todo') return { error: 'Played or to do?' };
      if (!BREAKS.includes(game.stage) || game.finished) return { error: 'Mark rounds between rounds.' };
      if (!game.handMarks) game.handMarks = new Map();
      game.handMarks.set(round.id, body.mark);
      game.playedRounds = game.playedRounds.filter((id) => id !== round.id);
      game.partRounds.delete(round.id);
      if (body.mark === 'played') game.playedRounds.push(round.id);
      broadcast(game);
      return { ok: true };
    }
    case 'handOver': {
      if (game.tom) return { error: 'QuizzBot-Tom is hosting this one.' };
      if (!BREAKS.includes(game.stage) || game.finished) return { error: 'Hand over between rounds.' };
      const found = [...game.players].find(([, p]) => p.personId && p.personId === body.to);
      const person = found && personById(found[1].personId);
      if (!person) return { error: 'Pick somebody who is in the game.' };
      if (openGameOf(person.id, game)) return { error: person.name + ' has another game open. They need to end it first.' };
      // Their points wait for them, should they play again later.
      game.carry = Object.assign({}, game.carry, { [person.id]: found[1].score });
      game.screens = (game.screens || []).concat(game.host.id);
      for (const client of game.clients) if (client.token === found[0]) sseSend(client.res, 'hosting', {});
      dropPlayer(game, found[0]);
      game.host = { id: person.id, name: person.name, title: person.title || game.host.title };
      // The telly carries on as it is. The old remote stops; the new host opens theirs.
      game.remoteToken = token();
      for (const client of [...game.clients]) {
        if (client.role !== 'remote' && client.token !== found[0]) continue;
        game.clients.delete(client);
        try { client.res.end(); } catch (e) {}
      }
      broadcast(game);
      return { ok: true };
    }
    case 'invaders':
      if (!BREAKS.includes(game.stage) && game.stage !== 'inv') return { error: 'Finish the round first.' };
      startInv(game);
      return { ok: true };
    case 'invGo': {
      if (!game.inv || game.stage !== 'inv' || game.inv.phase !== 'wait') return { error: 'There is no game waiting to start.' };
      const went = invBegin(game);
      broadcast(game);
      return went;
    }
    case 'menu':
      clearTimer(game);
      handBackDouble(game);
      game.warm = null;
      stopInv(game);
      game.inv = game.inv ? { best: game.inv.best } : null;
      game.stage = game.finished || game.playedRounds.length >= game.rounds.length ? 'final' : 'lobby';
      game.roundIndex = null;
      if (game.tom && game.tom.state === 'running') { game.tom.state = 'waiting'; game.tom.nextAt = 0; }
      broadcast(game);
      return { ok: true };
    // ---- pretend players, for trying it out alone
    case 'pretend':
      if (body.on === false) for (const pair of pretendOf(game)) dropPlayer(game, pair[0]);
      else addPretend(game, body.one ? 1 : 0);
      broadcast(game);
      return { ok: true };
    // ---- background music on the telly, from the telly or the host's phone
    case 'juke':
      return jukeAction(game, { key: 'host', name: game.host.name, host: true }, body);
    case 'music':
      if (body.skip) game.music.skip += 1;
      else game.music.on = body.on === undefined ? !game.music.on : !!body.on;
      broadcast(game);
      return { ok: true };
    case 'kick': {
      for (const [playerToken, player] of game.players) {
        if (player.id === body.id) {
          dropPlayer(game, playerToken);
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
    case 'tomAgain':
      if (game.stage === 'final' && openGameOf(game.host.id, game)) return { error: alreadyOpen(openGameOf(game.host.id, game)).error };
      resetGame(game);
      broadcast(game);
      return { ok: true };
    case 'tomStart':
      return tomStart(game);
    case 'tomSkip':
      return game.tom ? tomSkip(game) : { error: 'QuizzBot-Tom is not running this one.' };
    default:
      return { error: 'Unknown action.' };
  }
}

function playerAction(game, playerToken, body) {
  if (body.action === 'ttt') return tttAction(game, playerToken, body);
  if (body.action === 'grid') {
    const warm = game.warm;
    const me = game.players.get(playerToken);
    if (!warm || !warm.pick || !me || warm.pick.token !== playerToken) return { error: 'It is not your turn.' };
    return gridPlace(game, Number(body.cell));
  }
  if (body.action === 'gridSit') return gridSit(game, playerToken);
  if (body.action === 'invSit') return invSit(game, playerToken);
  if (body.action === 'inv') return invInput(game, playerToken, body);
  if (body.action === 'juke') {
    const player = game.players.get(playerToken);
    if (!player || player.pretend) return { error: 'Not in this game.' };
    return jukeAction(game, { key: player.id, name: player.name, host: false }, body);
  }
  // Whoever started Tom's game can pause it.
  if (body.action === 'pause') {
    return tomBoss(game, game.players.get(playerToken)) ? setPause(game, body.on !== false) : { error: 'Only the host can pause the game.' };
  }
  if (game.paused && !['tomSkip', 'tomPick', 'tomEnd', 'ttt'].includes(body.action)) return { error: 'The game is paused.' };
  // With nobody hosting, anyone in the game may press Tom's buttons.
  if (body.action === 'tomStart' || body.action === 'tomAgain' || body.action === 'tomBots') {
    if (!game.tom || !game.players.has(playerToken)) return { error: 'Only in one of QuizzBot-Tom’s games.' };
    if (body.action === 'tomStart') return tomStart(game);
    if (body.action === 'tomAgain') {
      if (game.stage !== 'final') return { error: 'The game is still going.' };
      if (openGameOf(game.host.id, game)) return { error: game.host.name + ' has another game open. Join that one, or end it first.' };
      resetGame(game);
    } else {
      if (game.stage !== 'lobby') return { error: 'Add them before the game starts.' };
      if (body.on === false) for (const pair of pretendOf(game)) dropPlayer(game, pair[0]);
      else addPretend(game, 0);
    }
    broadcast(game);
    return { ok: true };
  }
  if (body.action === 'tomSkip' || body.action === 'tomPick' || body.action === 'tomEnd') {
    if (!tomBoss(game, game.players.get(playerToken))) return { error: 'Only whoever started QuizzBot-Tom’s game can do that.' };
    if (body.action === 'tomSkip') return tomSkip(game);
    if (body.action === 'tomPick') return tomPick(game, typeof body.round === 'string' ? body.round : '');
    return hostAction(game, { action: 'endGame' });
  }
  if (body.action === 'pickRound') {
    const pick = chooser(game);
    if (!pick || pick.token !== playerToken) return { error: 'It is not your pick.' };
    if (!pick.rounds.some((r) => r.index === Number(body.round))) return { error: 'That round has been played.' };
    return hostAction(game, { action: 'startRound', round: Number(body.round) });
  }
  if (body.action === 'buzz') return playerBuzz(game, playerToken);
  if (body.action === 'call') return cardsCall(game, playerToken, body);
  if (body.action === 'lie') return playerLie(game, playerToken, body);
  if (body.action === 'niche') return playerNiche(game, playerToken, body);
  if (body.action === 'stake') return playerStake(game, playerToken, body);
  return playerAnswer(game, playerToken, body);
}

// A phone as the buzzer, on nights without the real ones.
function playerBuzz(game, playerToken) {
  const round = currentRound(game);
  if (game.stage !== 'question' || !round || !HOSTED.includes(round.kind)) return { error: 'Nothing to buzz for right now.' };
  if (game.buzzers !== 'phone') return { error: 'Tonight is on the real buzzers.' };
  if (round.kind === 'survey' && game.sv.phase !== 'faceoff') return { error: 'Only the face-off is on the buzzers.' };
  if (game.lockedOut.has(playerToken)) return { error: 'You are out of this one.' };
  if (game.buzzed) return { error: 'Beaten to it.' };
  if (round.kind === 'intro' && game.intro.step < 0) return { error: 'It has not played yet.' };
  game.buzzed = playerToken;
  revealPause(game);
  broadcast(game);
  return { ok: true };
}

function playerAnswer(game, playerToken, body) {
  if (game.stage !== 'question') return { error: 'Not taking answers right now.' };
  if (HOSTED.includes((currentRound(game) || {}).kind)) return { error: 'This one is said out loud.' };
  const partyKind = (currentRound(game) || {}).kind;
  if (PARTY.includes(partyKind)) return partyAnswer(game, playerToken, body, partyKind);
  if (partyKind === 'timeline' && currentRound(game).cards) return cardsAnswer(game, playerToken, body);
  if (game.answers.has(playerToken)) return { error: 'You have already answered.' };
  const question = currentQuestion(game);
  const choice = Number(body.choice);
  const timeline = (currentRound(game) || {}).kind === 'timeline';
  const options = !question ? 0 : timeline ? lineOf(game, playerToken).length + 1 : question.a.length;
  if (!question || !Number.isInteger(choice) || choice < 0 || choice >= options) {
    return { error: timeline ? 'That is not a gap on your line.' : 'That is not one of the options.' };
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
    soon(game, revealAnswer);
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
      let body;
      try { body = JSON.parse(raw); } catch (e) { return reject(new Error('bad JSON')); }
      // Only an object is a request; null, a list or a bare value is turned away.
      if (!body || typeof body !== 'object' || Array.isArray(body)) return reject(new Error('bad JSON'));
      resolve(body);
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

// What kind of video is this, by its first bytes: MP4 and MOV start with a
// box called ftyp, WebM with its own mark.
function videoType(buf) {
  if (buf.length < 16) return null;
  if (buf.toString('latin1', 4, 8) === 'ftyp') return buf.toString('latin1', 8, 12) === 'qt  ' ? 'video/quicktime' : 'video/mp4';
  if (buf.readUInt32BE(0) === 0x1a45dfa3) return 'video/webm';
  return null;
}
// A video is fetched in pieces as it plays, so the last few are kept to hand
// rather than read from the database for every piece.
const videoCache = new Map();
async function videoBlob(id) {
  if (videoCache.has(id)) {
    const hit = videoCache.get(id);
    videoCache.delete(id); videoCache.set(id, hit);
    return hit;
  }
  const blob = await store.getBlob(id);
  if (!blob) return null;
  videoCache.set(id, blob);
  while (videoCache.size > 3) videoCache.delete(videoCache.keys().next().value);
  return blob;
}
// Send all of it, or the piece asked for: browsers ask for pieces of a video
// so that they can start it, and jump about in it.
function sendRange(req, res, blob) {
  const size = blob.data.length;
  const head = { 'Content-Type': blob.type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' };
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || '').trim());
  if (!m || (!m[1] && !m[2])) {
    res.writeHead(200, Object.assign({ 'Content-Length': size }, head));
    return res.end(req.method === 'HEAD' ? undefined : blob.data);
  }
  let start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  let end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start >= size || start > end) {
    res.writeHead(416, Object.assign({ 'Content-Range': 'bytes */' + size }, head));
    return res.end();
  }
  res.writeHead(206, Object.assign({ 'Content-Range': 'bytes ' + start + '-' + end + '/' + size, 'Content-Length': end - start + 1 }, head));
  return res.end(req.method === 'HEAD' ? undefined : blob.data.subarray(start, end + 1));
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

// A POST must come from a Quizzmass page, not from some other site that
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
  '/remote': 'remote.html',
  '/santa': 'santa.html',
  '/people': 'people.html',
  '/log': 'log.html',
  '/league': 'league.html',
  '/tips': 'tips.html',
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

// One game at a time for each host. A finished one does not count.
const HOSTING = { onePer: true };
function openGameOf(personId, except) {
  if (!HOSTING.onePer) return null;
  return [...games.values()].find((g) => g.host.id === personId && g.stage !== 'final' && g !== except) || null;
}
function openGameView(g) {
  return { pin: g.pin, players: g.players.size, type: typeName(g), phones: !!(g.tom && g.tom.phones) };
}
function alreadyOpen(g) {
  return { error: 'You already have a game open, PIN ' + g.pin + '. Go back to it, or end it first.', open: openGameView(g) };
}
// The host has ended a game to open another. What was played still counts.
// `gone`: ended for good, so the telly goes back to setting up a game.
function closeGame(game, gone) {
  clearTimer(game);
  stopInv(game);
  for (const player of game.players.values()) if (player.thinking) clearTimeout(player.thinking);
  finishGame(game);
  games.delete(game.pin);
  for (const client of game.clients) {
    if (gone) sseSend(client.res, 'closed', {});
    try { client.res.end(); } catch (e) {}
  }
}
function liveGames() {
  return [...games.values()]
    .filter((g) => g.stage !== 'final' || Date.now() - g.touchedAt < 30 * 60 * 1000)
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((g) => Object.assign({ pin: g.pin, host: g.host, type: typeName(g), players: g.players.size, stage: g.stage },
      g.tom ? { tom: true, phones: !!g.tom.phones } : {}));
}

// Anything that fails outside a request is logged, so one slip cannot stop every game.
process.on('unhandledRejection', (e) => console.error('Unhandled:', e && e.stack || e));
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

  if (method === 'GET' && pathname === '/healthz') {
    return sendJson(res, 200, { ok: true, site: siteMark(), home: home.host || undefined, homeLive: home.host ? home.live : undefined });
  }

  const moved = movedTo(req, url);
  if (moved) return redirect(res, moved);

  // A person's own calendar, read by their calendar app with no sign-in.
  const calMatch = pathname.match(/^\/cal\/([A-Za-z0-9_-]{20,64})\.ics$/);
  if (calMatch && (method === 'GET' || method === 'HEAD')) {
    const whose = personByCalKey(calMatch[1]);
    if (!whose) return sendJson(res, 404, { error: 'There is no calendar here.' });
    return sendIcs(res, icsFor(whose, originOf(req)), 'private, max-age=900');
  }

  // Each person's own link: /in/<their token>. Scanning their QR code opens
  // it, which signs that phone in and goes to the home page.
  const signIn = pathname.match(/^\/in\/([A-Za-z0-9_-]{20,64})$/);
  if (method === 'GET' && signIn) {
    const person = personByToken(signIn[1]);
    if (!person) return redirect(res, '/?link=old');
    await markJoined(person);
    return redirect(res, '/', { 'Set-Cookie': signInCookie(req, person) });
  }

  // Scanned from a screen that is already signed in: this phone joins it.
  const go = pathname.match(/^\/go\/([A-Za-z0-9_-]{8,20})$/);
  if (method === 'GET' && go) {
    tidyHandoffs();
    const handoff = handoffs.get(go[1]);
    const person = handoff && personById(handoff.personId);
    if (!person) return redirect(res, '/?link=expired');
    if (handoff.once) handoffs.delete(go[1]);
    return redirect(res, handoff.to, { 'Set-Cookie': signInCookie(req, person) });
  }

  // Scanned from the telly's lobby: straight into that game. The host's own
  // phone becomes the remote, and a phone nobody has signed in is told how.
  const joinGame = pathname.match(/^\/join\/(\d{4})$/);
  if (method === 'GET' && joinGame) {
    const game = games.get(joinGame[1]);
    const who = whoIs(req);
    if (!game) return redirect(res, '/?gone=' + encodeURIComponent('That game has ended.'));
    if (!who) {
      // Signing in on the home page carries on into the game.
      const organiser = (people()[0] || {}).name || 'the organiser';
      const how = whoList().length
        ? 'Tap your name below and you are in the game.'
        : 'Quizzmass has not been set up yet. ' + organiser + ' needs to open it first.';
      return redirect(res, '/?gone=' + encodeURIComponent(how) + '&next=' + encodeURIComponent('/join/' + game.pin));
    }
    return redirect(res, (game.host.id === who.id ? '/remote?pin=' : '/play?pin=') + game.pin);
  }
  const joinQr = pathname.match(/^\/api\/game\/(\d{4})\/qr$/);
  if (method === 'GET' && joinQr) {
    if (!games.has(joinQr[1])) return sendJson(res, 404, { error: 'That game has ended.' });
    return sendSvg(res, await qrSvg(originOf(req) + '/join/' + joinQr[1], 'tag'));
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
    if (!me) {
      return sendJson(res, 200, { signedIn: false, firstRun: firstRun(), organiser: (people()[0] || {}).name || '', names: whoList() });
    }
    // Anyone already signed in has used their name, however they got in.
    await markJoined(me);
    const s = santa();
    return sendJson(res, 200, {
      signedIn: true,
      you: publicPerson(me),
      games: liveGames(),
      santa: { drawn: !!s.matches, opened: !!s.opened[me.id], youIn: !s.matches || !!personById(s.matches[me.id]), stale: santaStale(s) },
      spotify: !!SPOTIFY_CLIENT_ID,
      needsPin: !!me.organiser && firstRun()
    });
  }

  // Tapping your own name, then your own PIN. The first time, the PIN you
  // type becomes yours; after that it has to match.
  if (method === 'POST' && pathname === '/api/iam') {
    const organiser = (people()[0] || {}).name || 'the organiser';
    const body = await readBody(req).catch(() => ({}));
    const person = typeof body.id === 'string' ? personById(body.id) : null;
    if (firstRun()) return sendJson(res, 409, { error: 'Quizzmass has not been set up yet.' });
    if (!person) return sendJson(res, 404, { error: 'Nobody by that name.' });
    if (person.organiser) {
      const refused = organiserPinRefused(body.pin);
      if (refused) return sendJson(res, refused.status, { error: refused.error });
      return sendJson(res, 200, { ok: true, you: publicPerson(person) }, { 'Set-Cookie': signInCookie(req, person) });
    }
    const tries = personTries.get(person.id) || { wrong: 0, until: 0 };
    const wait = tries.until - Date.now();
    if (wait > 0) return sendJson(res, 429, { error: 'Too many wrong PINs for ' + person.name + '. Try again in ' + Math.ceil(wait / 60000) + (wait <= 60000 ? ' minute.' : ' minutes.') });
    const has = personPin(person);
    if (!validPin(body.pin)) return sendJson(res, 400, { error: has ? 'Type your PIN: 4 to 8 digits.' : 'Choose a PIN of 4 to 8 digits.', hasPin: !!has });
    if (has) {
      if (!safeEqual(pinHash(body.pin, has.salt), has.hash)) {
        tries.wrong += 1;
        if (tries.wrong >= 5) { tries.wrong = 0; tries.until = Date.now() + PERSON_LOCK_MS; }
        personTries.set(person.id, tries);
        return sendJson(res, 401, { error: 'That is not ' + possessive(person.name) + ' PIN. Forgotten it? Ask ' + organiser + ' to reset it.', hasPin: true });
      }
    } else {
      await setPersonPin(person, body.pin);
    }
    personTries.delete(person.id);
    await markJoined(person);
    return sendJson(res, 200, { ok: true, you: publicPerson(person), chose: !has }, { 'Set-Cookie': signInCookie(req, person) });
  }

  // The very first sign-in: until the organiser has a PIN, whoever opens
  // Quizzmass may set it up as the organiser by choosing one.
  if (method === 'POST' && pathname === '/api/claim') {
    const organiser = people()[0];
    const body = await readBody(req).catch(() => ({}));
    if (!firstRun() || !organiser) {
      return sendJson(res, 403, { error: 'Quizzmass is already set up. If you are ' + (organiser ? organiser.name : 'the organiser') + ', sign in with your PIN.' });
    }
    if (!validPin(body.pin)) return sendJson(res, 400, { error: 'Choose a PIN of 4 to 8 digits.' });
    await setPin(body.pin);
    return sendJson(res, 200, { ok: true, you: publicPerson(organiser) }, { 'Set-Cookie': signInCookie(req, organiser) });
  }
  // The organiser's way back in, on any phone or laptop.
  if (method === 'POST' && pathname === '/api/organiser/signin') {
    const organiser = people()[0];
    const body = await readBody(req).catch(() => ({}));
    if (firstRun() || !organiser) return sendJson(res, 409, { error: 'Quizzmass has not been set up yet.' });
    const refused = organiserPinRefused(body.pin);
    if (refused) return sendJson(res, refused.status, { error: refused.error });
    return sendJson(res, 200, { ok: true, you: publicPerson(organiser) }, { 'Set-Cookie': signInCookie(req, organiser) });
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
    // A YouTube link for the jukebox is looked up with YouTube first.
    if (body.action === 'juke' && body.op === 'link') {
      const hosting = typeof body.token === 'string' && (body.token === game.hostToken || body.token === game.remoteToken);
      const player = hosting ? null : game.players.get(body.token);
      if (!hosting && (!player || player.pretend)) return sendJson(res, 403, { error: 'Not in this game.' });
      const who = hosting ? { key: 'host', name: game.host.name, host: true } : { key: player.id, name: player.name, host: false };
      const result = await jukeLink(game, who, body.text);
      return sendJson(res, result.error ? 409 : 200, result);
    }
    if (typeof body.token === 'string' && (body.token === game.hostToken || body.token === game.remoteToken)) {
      // The remote can ask the telly to press one of its own buttons
      // (play the clip, play the tune), since the sound comes from there.
      if (body.action === 'cue') {
        const cue = clean(body.cue, 24);
        if (game.paused) return sendJson(res, 409, { error: 'The game is paused. Carry on first.' });
        if (!/^[a-z]{2,12}(:\d{1,6})?$/.test(cue)) return sendJson(res, 400, { error: 'Unknown cue.' });
        for (const client of game.clients) if (client.role === 'host') sseSend(client.res, 'cue', { cue });
        // Playing something once the answer is up: the game waits for the host.
        if (game.stage === 'reveal' && game.nextAt) hostAction(game, { action: 'wait', on: true });
        return sendJson(res, 200, { ok: true });
      }
      const result = hostAction(game, body);
      return sendJson(res, result.error ? 409 : 200, result);
    }
    if (game.players.has(body.token)) {
      const result = playerAction(game, body.token, body);
      if (!result.error && ['answer', 'lie', 'niche', 'stake', 'call'].includes(body.action)) pretendHurry(game);
      return sendJson(res, result.error ? 409 : 200, result);
    }
    return sendJson(res, 403, { error: 'Not in this game.' });
  }

  // Everything below is for the people named in QUIZMASS_PEOPLE only.
  if (!me) return sendJson(res, 401, { error: 'Scan your own QR code to sign in first.' });

  // ---- Open on my phone: a short-lived code for this person ------------
  if (method === 'POST' && pathname === '/api/handoff') {
    const body = await readBody(req).catch(() => ({}));
    tidyHandoffs();
    if (handoffs.size > 200) return sendJson(res, 429, { error: 'Too many codes waiting. Try again in a minute.' });
    let code;
    do { code = crypto.randomBytes(9).toString('base64url'); } while (handoffs.has(code));
    handoffs.set(code, { created: Date.now(), personId: me.id, to: handoffTarget(body.to) });
    return sendJson(res, 200, { code, expiresIn: HANDOFF_MS });
  }
  const handoffQr = pathname.match(/^\/api\/handoff\/([A-Za-z0-9_-]{8,20})\/qr$/);
  if (method === 'GET' && handoffQr) {
    tidyHandoffs();
    const handoff = handoffs.get(handoffQr[1]);
    if (!handoff || handoff.personId !== me.id) return sendJson(res, 404, { error: 'That code has run out.' });
    return sendSvg(res, await qrSvg(originOf(req) + '/go/' + handoffQr[1]));
  }

  // The organiser choosing, or changing, their own PIN.
  if (method === 'POST' && pathname === '/api/me/pin') {
    if (!me.organiser) return sendJson(res, 403, { error: 'Only ' + people()[0].name + ' has a PIN.' });
    const body = await readBody(req).catch(() => ({}));
    if (!validPin(body.pin)) return sendJson(res, 400, { error: 'Choose a PIN of 4 to 8 digits.' });
    await setPin(body.pin);
    pinTries.wrong = 0; pinTries.locks = 0; pinTries.until = 0;
    return sendJson(res, 200, { ok: true });
  }

  if (method === 'POST' && pathname === '/api/me/title') {
    const body = await readBody(req).catch(() => ({}));
    const title = titleOf(body.title);
    if (!TITLES.includes(title)) return sendJson(res, 400, { error: 'Pick Quizzmasster or Quizzmasstress.' });
    const list = people();
    const mine = list.find((p) => p.id === me.id);
    mine.title = title;
    await store.set('people', list);
    return sendJson(res, 200, { you: publicPerson(mine) });
  }

  // ---- Everyone's sign-in links: the organiser hands these out ---------
  // The league table: everyone signed in may read it.
  if (pathname === '/api/league' && method === 'GET') {
    const league = leagueData();
    return sendJson(res, 200, {
      season: league.season, startedAt: league.startedAt, me: me.id, organiser: !!me.organiser,
      scoring: { places: LEAGUE.places, part: LEAGUE.part, minPlayers: LEAGUE.minPlayers },
      table: leagueTable(),
      games: (league.games || []).slice().reverse(),
      // Every season before this one, newest first: its final table and its games.
      past: (store.get('leagueArchive') || []).slice().reverse()
    });
  }
  if (pathname === '/api/league/reset' && method === 'POST') {
    if (!me.organiser) return sendJson(res, 403, { error: 'Only ' + people()[0].name + ' can start a new season.' });
    const league = leagueData();
    // The season that is ending is kept for good: its table as it stood, and every game in it.
    const table = leagueTable().filter((row) => row.games > 0);
    if (table.length || (league.games || []).length) {
      const archive = (store.get('leagueArchive') || []).concat([{ season: league.season, startedAt: league.startedAt, endedAt: Date.now(), table, games: (league.games || []).slice().reverse() }]);
      await store.set('leagueArchive', archive.slice(-LEAGUE.seasons));
    }
    await store.set('league', { season: league.season + 1, startedAt: Date.now(), people: {}, games: [] });
    await store.set('leaguePending', {});
    return sendJson(res, 200, { ok: true, season: league.season + 1 });
  }
  // What has been asked, newest first. The organiser's to read.
  if (pathname === '/api/asked' && method === 'GET') {
    if (!me.organiser) return sendJson(res, 403, { error: 'Only ' + people()[0].name + ' can read the question log.' });
    const now = Date.now();
    return sendJson(res, 200, {
      restMinutes: Math.round(REPEAT.ms / 60000),
      asked: askedLog().slice(-300).reverse().map((e) => ({
        at: e.at, q: e.q, answer: e.answer, round: e.round, kind: e.kind, host: e.host, resting: now - e.at < REPEAT.ms
      }))
    });
  }
  if (pathname === '/api/people' || pathname.startsWith('/api/people/')) {
    if (!me.organiser) return sendJson(res, 403, { error: 'Only ' + people()[0].name + ' can see everyone’s sign-in codes.' });
    if (method === 'GET' && pathname === '/api/people') {
      const base = originOf(req);
      return sendJson(res, 200, {
        people: people().map((p) => Object.assign(publicPerson(p), { link: base + '/in/' + p.token, joined: hasJoined(p), hasPin: p.organiser ? true : !!personPin(p) }))
      });
    }
    const m = pathname.match(/^\/api\/people\/([a-z0-9-]{1,40})\/(qr|newlink|resetpin)$/);
    const person = m && personById(m[1]);
    if (!person) return sendJson(res, 404, { error: 'Nobody by that name.' });
    if (method === 'GET' && m[2] === 'qr') return sendSvg(res, await qrSvg(originOf(req) + '/in/' + person.token));
    // Forgotten PIN: clear it, and the next time they tap their name they choose a new one.
    if (method === 'POST' && m[2] === 'resetpin') {
      if (person.organiser) return sendJson(res, 400, { error: 'Change your own PIN at the bottom of this page.' });
      await clearPersonPin(person);
      personTries.delete(person.id);
      return sendJson(res, 200, { ok: true, hasPin: false });
    }
    if (method === 'POST' && m[2] === 'newlink') {
      const list = people();
      const target = list.find((p) => p.id === person.id);
      target.token = longToken();
      await store.set('people', list);
      // Their old phones are signed out and their PIN is forgotten, so the
      // next person to tap the name starts afresh.
      if (!target.organiser) { await clearPersonPin(target); personTries.delete(target.id); }
      const map = joined();
      map[target.id] = false;
      await store.set('joined', map);
      // A new link signs out every phone using the old one, including your
      // own if it is yours, so put this phone straight back in.
      const headers = target.id === me.id ? { 'Set-Cookie': signInCookie(req, target) } : undefined;
      return sendJson(res, 200, Object.assign(publicPerson(target), { link: originOf(req) + '/in/' + target.token, joined: false, hasPin: !!target.organiser }), headers);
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
      for (const id of videosIn(checked.bank)) {
        if (!mine.some((b) => b.id === id)) return sendJson(res, 400, { error: 'One of those videos has gone. Upload it again.' });
        used.add(id);
      }
      await store.set('bank:' + me.id, checked.bank);
      for (const blob of mine) {
        if (!used.has(blob.id) && Date.now() - blob.created > 60 * 60 * 1000) await store.deleteBlob(blob.id);
      }
      return sendJson(res, 200, checked.bank);
    }
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  // ---- A backup of your own quiz: the rounds and their photos, as one
  // file to keep. Restoring is done by the editor, which sends the photos
  // and the rounds back through the same doors as writing them by hand.
  if (method === 'GET' && pathname === '/api/backup') {
    const bank = bankOf(me.id);
    const photos = {};
    for (const id of imagesIn(bank)) {
      const blob = await store.getBlob(id);
      if (blob && blob.owner === me.id) photos[id] = { type: blob.type, data: blob.data.toString('base64') };
    }
    const file = JSON.stringify({ quizmass: 'backup', version: 1, name: me.name, saved: new Date().toISOString(), rounds: bank.rounds, photos });
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': 'attachment; filename="quizzmass-' + me.id + '-' + today() + '.json"',
      'Content-Length': Buffer.byteLength(file),
      'Cache-Control': 'no-store'
    });
    return res.end(file);
  }

  // ---- Photos for the photo rounds: yours alone -------------------------
  if (method === 'POST' && pathname === '/api/image') {
    let data;
    try { data = await readRaw(req, IMAGE_MAX_BYTES); }
    catch (e) { return sendJson(res, 413, { error: 'That photo is too big to keep.' }); }
    const type = imageType(data);
    if (!type) return sendJson(res, 400, { error: 'That is not a photo Quizzmass can show. Use a JPEG or PNG.' });
    if ((await store.listBlobs(me.id)).length >= IMAGES_EACH) {
      return sendJson(res, 409, { error: 'You have ' + IMAGES_EACH + ' photos saved. Delete some photo questions first.' });
    }
    const id = crypto.randomBytes(12).toString('hex');
    await store.putBlob(id, me.id, type, data);
    return sendJson(res, 200, { id });
  }
  // ---- Videos for What happens next?: yours alone -----------------------
  if (method === 'POST' && pathname === '/api/video') {
    let data;
    try { data = await readRaw(req, VIDEO_MAX_BYTES); }
    catch (e) { return sendJson(res, 413, { error: 'That video is too big. Keep it under ' + Math.round(VIDEO_MAX_BYTES / 1048576) + ' MB: trim it to the bit you need.' }); }
    const type = videoType(data);
    if (!type) return sendJson(res, 400, { error: 'That is not a video Quizzmass can play. Use an MP4, a MOV or a WebM.' });
    const mine = await store.listBlobs(me.id);
    if (mine.filter((b) => /^video\//.test(b.type || '')).length >= VIDEOS_EACH) {
      return sendJson(res, 409, { error: 'You have ' + VIDEOS_EACH + ' videos saved. Delete some video questions first.' });
    }
    if (mine.length >= IMAGES_EACH) return sendJson(res, 409, { error: 'You have too many photos and videos saved. Delete some first.' });
    const id = crypto.randomBytes(12).toString('hex');
    await store.putBlob(id, me.id, type, data);
    videoCache.delete(id);
    return sendJson(res, 200, { id, bytes: data.length });
  }
  const videoMatch = pathname.match(/^\/api\/video\/([a-f0-9]{24})$/);
  if ((method === 'GET' || method === 'HEAD') && videoMatch) {
    const blob = await videoBlob(videoMatch[1]);
    if (!blob || blob.owner !== me.id || !/^video\//.test(blob.type)) return sendJson(res, 404, { error: 'No such video.' });
    return sendRange(req, res, blob);
  }
  const imageMatch = pathname.match(/^\/api\/image\/([a-f0-9]{24})$/);
  if (method === 'GET' && imageMatch) {
    const blob = await store.getBlob(imageMatch[1]);
    if (!blob || blob.owner !== me.id || !/^image\//.test(blob.type)) return sendJson(res, 404, { error: 'No such photo.' });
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

  // ---- "Create it for me", in a style other than plain questions: the
  // ready-made material of that style, mixed up, for the editor to copy from.
  if (method === 'GET' && pathname === '/api/make') {
    return sendJson(res, 200, { questions: madeFor(url.searchParams.get('kind')) });
  }

  // ---- A TikTok link: which video is it? ---------------------------------
  if (method === 'GET' && pathname === '/api/tiktok') {
    return sendJson(res, 200, await checkTikTok(url.searchParams.get('url') || ''));
  }

  // ---- The clips in a YouTube playlist, or behind a handful of links ----
  if (method === 'GET' && pathname === '/api/youtube/list') {
    const list = url.searchParams.get('list') || '';
    const ids = (url.searchParams.get('ids') || '').split(',').filter(Boolean).slice(0, 40);
    if (!list && !ids.length) return sendJson(res, 400, { ok: false, error: 'Paste a YouTube link first.' });
    if (list && !YOUTUBE_LIST.test(list)) return sendJson(res, 400, { ok: false, error: 'That does not look like a YouTube playlist link.' });
    return sendJson(res, 200, await youtubeImport(list, ids));
  }

  // ---- What one Spotify link is: for the background music setting --------
  if (method === 'GET' && pathname === '/api/spotify/about') {
    const link = /(?:open\.spotify\.com\/(?:intl-[a-z-]+\/)?|spotify:)(playlist|track|album)[\/:]([A-Za-z0-9]{22})/.exec(url.searchParams.get('link') || '');
    if (!link) return sendJson(res, 400, { error: 'That does not look like a Spotify link. In Spotify, tap Share, then Copy link.' });
    const got = await spotifyAbout(link[1], link[2]);
    if (!got.title) return sendJson(res, got.gone ? 404 : 502, { error: got.gone ? 'Spotify cannot find that. A private playlist has to be made public first.' : 'Spotify did not answer. Try again in a moment.' });
    return sendJson(res, 200, { uri: 'spotify:' + link[1] + ':' + link[2], title: got.title, kind: link[1] });
  }

  // ---- The titles behind Spotify song links ------------------------------
  if (method === 'GET' && pathname === '/api/spotify/songs') {
    const ids = [...new Set((url.searchParams.get('ids') || '').split(',').filter((id) => SPOTIFY_TRACK.test(id)))].slice(0, 25);
    if (!ids.length) return sendJson(res, 400, { ok: false, error: 'Paste some Spotify song links first.' });
    return sendJson(res, 200, await spotifySongs(ids));
  }

  // ---- Is this YouTube video there, and may it play on other sites? -----
  if (method === 'GET' && pathname === '/api/youtube') {
    const id = url.searchParams.get('id') || '';
    if (!YOUTUBE_ID.test(id)) return sendJson(res, 400, { ok: false, error: 'That does not look like a YouTube link.' });
    return sendJson(res, 200, await checkYouTube(id));
  }

  // ---- Secret Santa ------------------------------------------------------
  // ---- The dates, and what is left to do --------------------------------
  if (pathname === '/api/plans' && method === 'GET') return sendJson(res, 200, plansView(me));
  if (pathname === '/api/reminders.ics' && method === 'GET') return sendIcs(res, icsFor(me, originOf(req)), 'no-store');
  if (pathname === '/api/reminders' && method === 'GET') return sendJson(res, 200, await remindersView(me, originOf(req)));
  if (pathname === '/api/plans/tick' && method === 'POST') {
    // Your own two ticks: my quiz is finished, and I have got the present.
    const body = await readBody(req).catch(() => ({}));
    const pl = plans(), g = progressOf(me);
    if (body.what === 'quiz') {
      if (body.done && !g.questions) return sendJson(res, 409, { error: 'Write at least one question first.' });
      if (body.done) pl.ready[me.id] = Date.now(); else delete pl.ready[me.id];
    } else if (body.what === 'present') {
      if (body.done && !g.inDraw) return sendJson(res, 409, { error: 'The names have not been drawn yet.' });
      if (body.done) pl.bought[me.id] = Date.now(); else delete pl.bought[me.id];
    } else return sendJson(res, 400, { error: 'Tick what?' });
    await store.set('plans', pl);
    return sendJson(res, 200, plansView(me));
  }
  if (pathname === '/api/plans' && method === 'POST') {
    if (!me.organiser) return sendJson(res, 403, { error: 'Only ' + people()[0].name + ' sets the dates.' });
    const body = await readBody(req).catch(() => ({}));
    const pl = plans();
    const dateOr = (v) => (v === '' || validDate(v) ? v : null);
    for (const key of ['quizNight', 'swap']) {
      if (body[key] === undefined) continue;
      if (dateOr(body[key]) === null) return sendJson(res, 400, { error: 'That is not a date.' });
      pl[key] = body[key];
    }
    if (body.arrive && typeof body.arrive === 'object') {
      for (const id of Object.keys(body.arrive)) {
        if (!personById(id)) return sendJson(res, 404, { error: 'Nobody by that name.' });
        if (dateOr(body.arrive[id]) === null) return sendJson(res, 400, { error: 'That is not a date.' });
        if (body.arrive[id]) pl.arrive[id] = body.arrive[id]; else delete pl.arrive[id];
      }
    }
    await store.set('plans', pl);
    return sendJson(res, 200, plansView(me));
  }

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
      await forgetBought();
      return sendJson(res, 200, santaView(me));
    }
    if (what === 'reset') {
      if (body.confirm !== 'start again') return sendJson(res, 400, { error: 'Confirm you want to start again.' });
      s.matches = null;
      s.opened = {};
      s.drawnAt = null;
      await store.set('santa', s);
      await forgetBought();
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
      const chosen = body.tom === true ? tomConfig(me, body) : hostConfig(me, body);
      if (chosen.error) return sendJson(res, 400, { error: chosen.error });
      // `replace` names the game to end, so a stale screen cannot end a newer one.
      const open = openGameOf(me.id);
      if (open && open.pin !== clean(body.replace, 8)) return sendJson(res, 409, alreadyOpen(open));
      if (open) closeGame(open);
      if (!chosen.config.tom && chosen.config.host.title !== me.title) {
        const list = people();
        list.find((p) => p.id === me.id).title = chosen.config.host.title;
        await store.set('people', list);
      }
      const game = createGame(chosen.config, joinHostFor(req));
      carryOn(game);
      return sendJson(res, 200, { pin: game.pin, token: game.hostToken });
    }

    // The host's own phone asks for the remote: the answers and the buttons.
    if (pathname === '/api/remote') {
      const game = games.get(clean(body.pin, 8));
      if (!game) return sendJson(res, 404, { error: 'That game has ended.' });
      if (game.host.id !== me.id) return sendJson(res, 403, { error: 'Only ' + game.host.name + ' has the remote for this game.' });
      return sendJson(res, 200, { pin: game.pin, token: game.remoteToken });
    }

    // The host's own computer asks for the telly screen of a game already open.
    if (pathname === '/api/screen') {
      const game = games.get(clean(body.pin, 8));
      if (!game) return sendJson(res, 404, { error: 'That game has ended.' });
      if (game.host.id !== me.id && !(game.screens || []).includes(me.id)) return sendJson(res, 403, { error: 'Only ' + game.host.name + ' can open the telly screen for this game.' });
      return sendJson(res, 200, { pin: game.pin, token: game.hostToken });
    }

    // Held down on the home page: the host ends their game.
    if (pathname === '/api/end') {
      const game = games.get(clean(body.pin, 8));
      if (!game) return sendJson(res, 404, { error: 'That game has ended.' });
      if (game.host.id !== me.id) return sendJson(res, 403, { error: 'Only ' + game.host.name + ' can end this game.' });
      const result = hostAction(game, { action: 'endGame' });
      return sendJson(res, result.error ? 409 : 200, result);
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
        name: me.name, score: (game.carry && game.carry[me.id]) || 0, streak: 0, last: null,
        team: smallerTeam(game)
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
  const isRemote = clientToken === game.remoteToken;
  const isPlayer = game.players.has(clientToken);
  if (!isHost && !isRemote && !isPlayer) return sendJson(res, 403, { error: 'Not in this game.' });

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  res.write('retry: 2000\n\n');

  const client = { res, role: isHost ? 'host' : isRemote ? 'remote' : 'player', token: clientToken };
  game.clients.add(client);
  sseSend(res, 'state', viewFor(game, client));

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
      finishGame(game);
      games.delete(pin);
    }
  }
  tidyPairings();
}, 15 * 60 * 1000).unref();

// What the host screen tells people to type when Quizzmass runs on a laptop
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
  await ensurePlans();
  await ensureSite();
  settlePending(true);
  const tidy = setInterval(() => settlePending(true), 30 * 60 * 1000);
  if (tidy.unref) tidy.unref();
})();

if (require.main === module) {
  ready.then(() => {
    server.listen(PORT, () => {
      const base = (process.env.RENDER_EXTERNAL_URL || 'http://localhost:' + PORT).replace(/\/$/, '');
      const organiser = people()[0];
      console.log('');
      console.log('  Quizzmass is running (' + (store.kind === 'postgres' ? 'Postgres' : 'saved to a file') + ').');
      console.log('  ' + base);
      console.log('');
      console.log('  ' + organiser.name + ', sign in with:');
      console.log('  ' + base + '/in/' + organiser.token);
      console.log('  then open People to hand everyone else their QR code.');
      console.log('');
      if (home.host) setTimeout(checkHome, 3000);
    });
  }).catch((e) => {
    console.error('Quizzmass could not start: ' + e.message);
    process.exit(1);
  });
}

module.exports = { reportFor, madeFor, STYLES, HEADSUP, NICHE, STREAK, gameOf: (pin) => games.get(pin), spentRound, carryFor, CARRY, INV, nineThatDay, remindersView, CARDS, cardsTarget, tomConfig, JUKE, youtubeLinkIn, youtubePlaylist, youtubeImport, YOUTUBE_IMPORT, AUTO_NEXT, READY, DEAL, TOM, DOUBLE, PENALTY, LEAGUE, leagueTable, leaguePlaces, settlePending, mixOptions, GRID, REPEAT, ROUND_MIN, askedLog, aboutQuestion, clashes, dealQuestions, PRETEND_NAMES, PRETEND_PACE, PRETEND_HURRY, HOSTING, PARTY, CLOSEST_POINTS, CLOSEST_EXACT, LIKELY_POINTS, BLUFF_TRUTH, BLUFF_FOOL, SANTA_POINTS, WAGER_FLOOR, GAME_TYPES, BASE_POINTS, SPEED_POINTS, PACES, INTRO_STEPS, REVEAL_TOP, REVEAL_FLOOR, LINE_BONUS, server, ready, store, games, clock, home, anchorFor, fitsLine, plans, remindersFor, handoffs, pinTries, personTries, createGame, hostConfig, QUIZ, SUGGESTIONS, tidyBank, roundsFor, santaDraw, people, ensurePeople, checkTikTok };
