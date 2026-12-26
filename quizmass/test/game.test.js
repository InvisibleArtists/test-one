'use strict';
// End-to-end run against a real server: sign the five of you in, host a
// game, join, answer, and check the scoring, what each person is told, that
// nobody can see anyone else's quiz, and that the Secret Santa draw is fair
// and private.
const assert = require('assert');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
// A throwaway data file, so the tests never touch anyone's real quizzes.
const DATA = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'quizmass-')), 'data.json');
process.env.QUIZMASS_DATA = DATA;
delete process.env.DATABASE_URL;
process.env.QUIZMASS_PEOPLE = 'Dan,Sonia,Autumn,Isla,Rachel';
const app = require('../server.js');
// The count before each question is three seconds. Everything below was
// written to go straight to the question, so it is off except where it is
// the thing being checked.
const READY_MS = app.READY.ms;
app.READY.ms = 0;
const RULES_MS = app.READY.rulesMs;
app.READY.rulesMs = 0;
app.DEAL.on = false;     // rounds are played as written here; the deal has its own tests
const { server, ready, santaDraw } = app;
const QUIZ = app.QUIZ;

let base = '';
const results = [];
function check(name, fn) {
  try { fn(); results.push(['PASS', name]); }
  catch (e) { results.push(['FAIL', name + ' -> ' + e.message]); }
}

// who: a signed-in person's cookie, or null for a stranger.
function request(method, urlPath, body, who, extraHeaders) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? '' : JSON.stringify(body);
    const headers = Object.assign({}, extraHeaders || {});
    if (data) { headers['Content-Type'] = 'application/json'; headers['Content-Length'] = Buffer.byteLength(data); }
    if (who) headers.Cookie = who;
    const req = http.request(base + urlPath, { method, headers }, (res) => {
      let raw = '';
      res.on('data', (c) => raw += c);
      res.on('end', () => {
        let parsed = {};
        if (raw && (res.headers['content-type'] || '').includes('json')) parsed = JSON.parse(raw);
        resolve({ status: res.statusCode, body: parsed, raw, headers: res.headers });
      });
    });
    req.on('error', reject);
    req.end(data);
  });
}
const get = (p, who) => request('GET', p, undefined, who);
// Most tests open many games as the same person. The rule has a test of its own.
app.HOSTING.onePer = false;
const post = (p, body, who) => request('POST', p, body || {}, who);

function cookieFrom(res) {
  const set = [].concat(res.headers['set-cookie'] || [])[0] || '';
  return set.split(';')[0];
}

// Collect SSE state frames for one client.
function stream(pin, token) {
  const frames = [], others = [];
  const url = new URL(base + '/api/events?pin=' + pin + '&token=' + encodeURIComponent(token));
  const req = http.get(url, (res) => {
    let buf = '';
    res.on('data', (chunk) => {
      buf += chunk;
      let i;
      while ((i = buf.indexOf('\n\n')) !== -1) {
        const block = buf.slice(0, i);
        buf = buf.slice(i + 2);
        const m = /^event: (\w+)\ndata: (.*)$/s.exec(block.trim());
        if (m && m[1] === 'state') frames.push(JSON.parse(m[2]));
        else if (m) others.push({ event: m[1], data: JSON.parse(m[2]) });
      }
    });
  });
  return { frames, others, close: () => req.destroy(), latest: () => frames[frames.length - 1] };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const BREAK_STAGES = ['lobby', 'roundend', 'final'];

// Send a photo, the way the editor does: the bytes themselves, not JSON.
function upload(buffer, who) {
  return new Promise((resolve, reject) => {
    const headers = { 'Content-Type': 'image/jpeg', 'Content-Length': buffer.length };
    if (who) headers.Cookie = who;
    const req = http.request(base + '/api/image', { method: 'POST', headers }, (res) => {
      let raw = '';
      res.on('data', (c) => raw += c);
      res.on('end', () => resolve({ status: res.statusCode, body: raw ? JSON.parse(raw) : {} }));
    });
    req.on('error', reject);
    req.end(buffer);
  });
}
function uploadVideo(buffer, who, type) {
  return new Promise((resolve, reject) => {
    const headers = { 'Content-Type': type || 'video/mp4', 'Content-Length': buffer.length };
    if (who) headers.Cookie = who;
    const req = http.request(base + '/api/video', { method: 'POST', headers }, (res) => {
      let raw = '';
      res.on('data', (c) => raw += c);
      res.on('end', () => resolve({ status: res.statusCode, body: raw ? JSON.parse(raw) : {} }));
    });
    req.on('error', reject);
    req.end(buffer);
  });
}
function fetchRange(urlPath, who, range, method) {
  return new Promise((resolve, reject) => {
    const headers = who ? { Cookie: who } : {};
    if (range) headers.Range = range;
    const req = http.request(base + urlPath, { method: method || 'GET', headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, data: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    req.end();
  });
}
function fetchBytes(urlPath, who) {
  return new Promise((resolve, reject) => {
    const req = http.request(base + urlPath, { method: 'GET', headers: who ? { Cookie: who } : {} }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, data: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    req.end();
  });
}

(async () => {
  await ready;
  await new Promise((r) => server.listen(0, r));
  base = 'http://127.0.0.1:' + server.address().port;

  // --- the five of you, and signing in ---------------------------------
  const everyone = app.people();
  check('five people, Dan first and the organiser', () => {
    assert.deepStrictEqual(everyone.map((p) => p.name), ['Dan', 'Sonia', 'Autumn', 'Isla', 'Rachel']);
    assert.strictEqual(everyone[0].organiser, true);
    assert.ok(everyone.slice(1).every((p) => !p.organiser));
  });
  check('everyone gets their own long sign-in token', () => {
    assert.strictEqual(new Set(everyone.map((p) => p.token)).size, 5);
    assert.ok(everyone.every((p) => p.token.length >= 30));
  });

  const stranger = await get('/api/me');
  check('a stranger is not signed in', () => assert.strictEqual(stranger.body.signedIn, false));
  const blocked = await get('/api/setup');
  check('a stranger cannot reach the quiz tools', () => assert.strictEqual(blocked.status, 401));
  const blockedHost = await post('/api/host', { type: 'christmas' });
  check('a stranger cannot host', () => assert.strictEqual(blockedHost.status, 401));

  const badLink = await get('/in/' + 'x'.repeat(32));
  check('a made-up link signs nobody in', () => {
    assert.strictEqual(badLink.status, 303);
    assert.strictEqual(badLink.headers['set-cookie'], undefined);
  });

  // --- the very first sign-in: no code to scan yet, so the site lets the
  // organiser in itself, once.
  check('a fresh Quizzmass says it is waiting to be set up, and by whom', () => {
    assert.strictEqual(stranger.body.firstRun, true);
    assert.strictEqual(stranger.body.organiser, 'Dan');
    assert.ok(!JSON.stringify(stranger.body).includes(everyone[0].token));
    assert.deepStrictEqual(stranger.body.names, []);
  });
  const joinEarly = await post('/api/iam', { id: 'isla', pin: '2222' });
  check('nobody can tap a name before the organiser has set it up', () => {
    assert.strictEqual(joinEarly.status, 409);
    assert.strictEqual(joinEarly.headers['set-cookie'], undefined);
  });
  const claimElsewhere = await request('POST', '/api/claim', {}, null, { Origin: 'https://example.com' });
  check('another site cannot do the setting up', () => assert.strictEqual(claimElsewhere.status, 403));
  const soniaEarly = await get('/in/' + everyone[1].token);
  const stillOpen = await get('/api/me');
  check('someone else signing in first does not close the setup', () => {
    assert.ok(cookieFrom(soniaEarly).startsWith('qm='));
    assert.strictEqual(stillOpen.body.firstRun, true);
  });
  const noPin = await post('/api/claim', {});
  const shortPin = await post('/api/claim', { pin: '12' });
  const earlyPin = await post('/api/organiser/signin', { pin: '2468' });
  check('setting up means choosing a PIN of four to eight digits', () => {
    assert.strictEqual(noPin.status, 400);
    assert.strictEqual(shortPin.status, 400);
    assert.strictEqual(noPin.headers['set-cookie'], undefined);
    assert.strictEqual(earlyPin.status, 409);
  });
  const claim = await post('/api/claim', { pin: '2468' });
  const claimed = await get('/api/me', cookieFrom(claim));
  check('the first to set it up is signed in as the organiser', () => {
    assert.strictEqual(claim.status, 200);
    assert.strictEqual(claim.body.you.name, 'Dan');
    assert.strictEqual(claimed.body.signedIn, true);
    assert.strictEqual(claimed.body.you.organiser, true);
    assert.ok(!JSON.stringify(claim.body).includes(everyone[0].token));
  });
  const claimAgain = await post('/api/claim', { pin: '1111' });
  const afterClaim = await get('/api/me');
  check('setting up works once only', () => {
    assert.strictEqual(claimAgain.status, 403);
    assert.strictEqual(claimAgain.headers['set-cookie'], undefined);
    assert.ok(/sign in with your PIN/.test(claimAgain.body.error));
    assert.strictEqual(afterClaim.body.firstRun, false);
  });
  // The organiser's PIN is their way back in, on any phone or laptop.
  const wrongPin = await post('/api/organiser/signin', { pin: '1111' });
  const rightPin = await post('/api/organiser/signin', { pin: '2468' });
  const byPin = await get('/api/me', cookieFrom(rightPin));
  check('the PIN signs the organiser in anywhere, and a wrong one does not', () => {
    assert.strictEqual(wrongPin.status, 401);
    assert.strictEqual(wrongPin.headers['set-cookie'], undefined);
    assert.strictEqual(rightPin.status, 200);
    assert.strictEqual(byPin.body.you.name, 'Dan');
    assert.strictEqual(byPin.body.needsPin, false);
    assert.ok(!JSON.stringify(rightPin.body).includes(everyone[0].token));
  });
  const pinElsewhere = await request('POST', '/api/organiser/signin', { pin: '2468' }, null, { Origin: 'https://example.com' });
  check('another site cannot try the PIN', () => assert.strictEqual(pinElsewhere.status, 403));
  for (let i = 0; i < 5; i++) await post('/api/organiser/signin', { pin: '0000' });
  const locked = await post('/api/organiser/signin', { pin: '2468' });
  check('five wrong PINs lock it for ten minutes, even for the right one', () => {
    assert.strictEqual(locked.status, 429);
    assert.ok(/10 minutes/.test(locked.body.error), locked.body.error);
    assert.strictEqual(locked.headers['set-cookie'], undefined);
  });
  app.pinTries.until = 0; app.pinTries.locks = 0;
  const soniaPin = await post('/api/me/pin', { pin: '9999' }, cookieFrom(soniaEarly));
  const newPin = await post('/api/me/pin', { pin: '13579' }, cookieFrom(claim));
  const oldPin = await post('/api/organiser/signin', { pin: '2468' });
  const changedPin = await post('/api/organiser/signin', { pin: '13579' });
  check('only the organiser can change the PIN, and the old one stops working', () => {
    assert.strictEqual(soniaPin.status, 403);
    assert.strictEqual(newPin.status, 200);
    assert.strictEqual(oldPin.status, 401);
    assert.strictEqual(changedPin.status, 200);
  });

  // --- signing in: tap your own name, then your own PIN ------------------
  const door = await get('/api/me');
  check('a stranger is offered every name, and told who has a PIN already', () => {
    assert.deepStrictEqual(door.body.names, [
      { id: 'dan', name: 'Dan', organiser: true, hasPin: true },
      { id: 'sonia', name: 'Sonia', organiser: false, hasPin: false },
      { id: 'autumn', name: 'Autumn', organiser: false, hasPin: false },
      { id: 'isla', name: 'Isla', organiser: false, hasPin: false },
      { id: 'rachel', name: 'Rachel', organiser: false, hasPin: false }
    ]);
    assert.ok(everyone.every((p) => !JSON.stringify(door.body).includes(p.token)));
    assert.ok(!/salt|hash/.test(JSON.stringify(door.body)));
  });
  const joinNoPin = await post('/api/iam', { id: 'autumn' });
  const joinShortPin = await post('/api/iam', { id: 'autumn', pin: '12' });
  const joinNobody = await post('/api/iam', { id: 'santa', pin: '4321' });
  const joinElsewhere = await request('POST', '/api/iam', { id: 'autumn', pin: '4321' }, null, { Origin: 'https://example.com' });
  check('a name alone is not enough, and a made-up name or another site gets nowhere', () => {
    assert.strictEqual(joinNoPin.status, 400);
    assert.strictEqual(joinNoPin.body.hasPin, false);
    assert.strictEqual(joinShortPin.status, 400);
    assert.strictEqual(joinNobody.status, 404);
    assert.strictEqual(joinElsewhere.status, 403);
    assert.ok([joinNoPin, joinShortPin, joinNobody, joinElsewhere].every((r) => r.headers['set-cookie'] === undefined));
  });
  const joinAutumn = await post('/api/iam', { id: 'autumn', pin: '4321' });
  const autumnByName = cookieFrom(joinAutumn);
  const meAutumnByName = await get('/api/me', autumnByName);
  check('the first time you tap your name, the PIN you choose signs you in', () => {
    assert.strictEqual(joinAutumn.status, 200);
    assert.strictEqual(joinAutumn.body.you.name, 'Autumn');
    assert.strictEqual(joinAutumn.body.chose, true);
    assert.strictEqual(meAutumnByName.body.signedIn, true);
    assert.strictEqual(meAutumnByName.body.you.name, 'Autumn');
    assert.ok(!JSON.stringify(joinAutumn.body).includes(everyone[2].token));
    assert.ok(!JSON.stringify(app.store.get('pins')).includes('4321'));
  });
  const joinAutumnWrong = await post('/api/iam', { id: 'autumn', pin: '1111' });
  const joinAutumnAgain = await post('/api/iam', { id: 'autumn', pin: '4321' });
  const doorAfter = await get('/api/me');
  check('after that the same PIN works on any phone, and no other does', () => {
    assert.strictEqual(joinAutumnWrong.status, 401);
    assert.ok(/ask Dan/i.test(joinAutumnWrong.body.error), joinAutumnWrong.body.error);
    assert.strictEqual(joinAutumnWrong.headers['set-cookie'], undefined);
    assert.strictEqual(joinAutumnAgain.status, 200);
    assert.strictEqual(joinAutumnAgain.body.chose, false);
    assert.ok(cookieFrom(joinAutumnAgain));
    assert.strictEqual(doorAfter.body.names.find((n) => n.id === 'autumn').hasPin, true);
    assert.strictEqual(doorAfter.body.names.find((n) => n.id === 'isla').hasPin, false);
  });
  const joinDanWrong = await post('/api/iam', { id: 'dan', pin: '4321' });
  const joinDan = await post('/api/iam', { id: 'dan', pin: '13579' });
  check('the organiser taps his name too, with the PIN the site was set up with', () => {
    assert.strictEqual(joinDanWrong.status, 401);
    assert.strictEqual(joinDan.status, 200);
    assert.strictEqual(joinDan.body.you.organiser, true);
  });
  app.pinTries.wrong = 0;
  for (let i = 0; i < 5; i++) await post('/api/iam', { id: 'rachel', pin: '9999' });   // the first of these chooses it
  for (let i = 0; i < 5; i++) await post('/api/iam', { id: 'rachel', pin: '0000' });
  const rachelLocked = await post('/api/iam', { id: 'rachel', pin: '9999' });
  const islaStillFine = await post('/api/iam', { id: 'isla', pin: '2222' });
  check('five wrong PINs lock that one name for a while, and nobody else', () => {
    assert.strictEqual(rachelLocked.status, 429);
    assert.ok(/Rachel/.test(rachelLocked.body.error), rachelLocked.body.error);
    assert.strictEqual(islaStillFine.status, 200);
  });
  const danByPin = cookieFrom(changedPin);
  const peopleNow = await get('/api/people', danByPin);
  check('the organiser sees who has signed in and who has a PIN', () => {
    const state = {}, pins = {};
    for (const p of peopleNow.body.people) { state[p.id] = p.joined; pins[p.id] = p.hasPin; }
    assert.deepStrictEqual(state, { dan: true, sonia: true, autumn: true, isla: true, rachel: true });
    assert.deepStrictEqual(pins, { dan: true, sonia: false, autumn: true, isla: true, rachel: true });
  });
  // Rachel has forgotten hers: Dan resets it and she chooses a new one.
  const resetByIsla = await post('/api/people/rachel/resetpin', {}, cookieFrom(islaStillFine));
  const resetRachel = await post('/api/people/rachel/resetpin', {}, danByPin);
  const rachelNewPin = await post('/api/iam', { id: 'rachel', pin: '5555' });
  const rachelOldPin = await post('/api/iam', { id: 'rachel', pin: '9999' });
  check('only the organiser can reset a PIN, and it lifts the lock', () => {
    assert.strictEqual(resetByIsla.status, 403);
    assert.strictEqual(resetRachel.status, 200);
    assert.strictEqual(rachelNewPin.status, 200);
    assert.strictEqual(rachelNewPin.body.chose, true);
    assert.strictEqual(rachelOldPin.status, 401);
  });
  // The wrong person tapped Autumn: Dan makes her a new code.
  const freeAutumn = await post('/api/people/autumn/newlink', {}, danByPin);
  const wrongPhone = await get('/api/me', autumnByName);
  const doorFreed = await get('/api/me');
  const autumnAfresh = await post('/api/iam', { id: 'autumn', pin: '7777' });
  check('a new code signs the wrong phone out and forgets the PIN it chose', () => {
    assert.strictEqual(freeAutumn.status, 200);
    assert.strictEqual(freeAutumn.body.joined, false);
    assert.strictEqual(wrongPhone.body.signedIn, false);
    assert.strictEqual(doorFreed.body.names.find((n) => n.id === 'autumn').hasPin, false);
    assert.strictEqual(autumnAfresh.status, 200);
    assert.strictEqual(autumnAfresh.body.chose, true);
  });
  everyone[2].token = app.people()[2].token;

  const cookies = {};
  for (const p of everyone) {
    const res = await get('/in/' + p.token);
    cookies[p.id] = cookieFrom(res);
  }
  check('scanning your own code signs you in', () => {
    assert.ok(cookies.dan.startsWith('qm='));
    assert.ok(Object.values(cookies).every(Boolean));
  });
  const doorShut = await get('/api/me');
  check('the names stay on the sign-in page however many have signed in', () => {
    assert.strictEqual(doorShut.body.names.length, 5);
  });
  const dan = cookies.dan, sonia = cookies.sonia, autumn = cookies.autumn, isla = cookies.isla, rachel = cookies.rachel;
  const meDan = await get('/api/me', dan), meSonia = await get('/api/me', sonia);
  check('the server knows who you are', () => {
    assert.strictEqual(meDan.body.you.name, 'Dan');
    assert.strictEqual(meSonia.body.you.name, 'Sonia');
    assert.strictEqual(meSonia.body.you.organiser, false);
  });
  check('your own record never carries your token', () => assert.ok(!JSON.stringify(meDan.body).includes(everyone[0].token)));

  const crossSite = await request('POST', '/api/me/title', { title: 'Quizzmasstress' }, sonia, { Origin: 'https://evil.example' });
  check('a post from another website is refused', () => assert.strictEqual(crossSite.status, 403));

  // --- the organiser hands out codes ------------------------------------
  const list = await get('/api/people', dan);
  check('Dan sees everyone’s sign-in link', () => {
    assert.strictEqual(list.status, 200);
    assert.strictEqual(list.body.people.length, 5);
    assert.ok(list.body.people[1].link.endsWith('/in/' + everyone[1].token));
  });
  const soniaPeeks = await get('/api/people', sonia);
  check('nobody else sees the sign-in links', () => assert.strictEqual(soniaPeeks.status, 403));
  const qr = await get('/api/people/sonia/qr', dan);
  check('each link comes as a QR code', () => {
    assert.strictEqual(qr.status, 200);
    assert.match(qr.raw, /^<svg/);
  });

  // A lost phone: Dan makes Rachel a new link, and the old one stops working.
  const fresh = await post('/api/people/rachel/newlink', {}, dan);
  const oldRachel = await get('/api/me', rachel);
  check('a new link signs the old one out', () => {
    assert.strictEqual(fresh.status, 200);
    assert.strictEqual(oldRachel.body.signedIn, false);
  });
  const rachelAgain = cookieFrom(await get(fresh.body.link.replace(/^https?:\/\/[^/]+/, '')));
  check('and the new link works', () => assert.ok(rachelAgain));
  const meRachel = await get('/api/me', rachelAgain);
  check('Rachel is back in', () => assert.strictEqual(meRachel.body.you.name, 'Rachel'));

  // --- signing in the telly with a QR code -----------------------------
  const pair = await post('/api/pair', {});
  check('the telly asks for a pairing code', () => {
    assert.strictEqual(pair.status, 200);
    assert.ok(pair.body.code && pair.body.secret);
  });
  const pairQr = await get('/api/pair/' + pair.body.code + '/qr');
  check('the pairing code comes as a QR code', () => assert.match(pairQr.raw, /^<svg/));
  const notYet = await get('/api/pair/' + pair.body.code + '?secret=' + pair.body.secret);
  check('the telly waits until a phone says yes', () => assert.strictEqual(notYet.body.status, 'waiting'));
  const nosy = await get('/api/pair/' + pair.body.code + '?secret=wrong');
  check('only the screen that asked can collect it', () => assert.strictEqual(nosy.status, 403));
  const strangerApproves = await post('/api/pair/' + pair.body.code + '/approve', {});
  check('a phone that is not signed in cannot approve', () => assert.strictEqual(strangerApproves.status, 401));
  await post('/api/pair/' + pair.body.code + '/approve', {}, isla);
  const done = await get('/api/pair/' + pair.body.code + '?secret=' + pair.body.secret);
  const telly = cookieFrom(done);
  check('the telly is signed in as the person who scanned', () => {
    assert.strictEqual(done.body.status, 'in');
    assert.strictEqual(done.body.name, 'Isla');
  });
  const meTelly = await get('/api/me', telly);
  check('the telly’s cookie is Isla’s', () => assert.strictEqual(meTelly.body.you.name, 'Isla'));
  const reuse = await get('/api/pair/' + pair.body.code + '?secret=' + pair.body.secret);
  check('a pairing code works once', () => assert.strictEqual(reuse.body.status, 'expired'));

  // --- host a game --------------------------------------------------------
  const hosted = await post('/api/host', { title: 'Quizzmasster', type: 'christmas', pace: 'normal' }, dan);
  const pin = hosted.body.pin, hostToken = hosted.body.token;
  check('host gets a four-digit PIN', () => assert.match(pin, /^\d{4}$/));
  const games = await get('/api/games', sonia);
  check('signed-in phones can see the game to join', () =>
    assert.ok(games.body.games.some((g) => g.pin === pin && g.host.name === 'Dan')));

  const nogame = await post('/api/join', { pin: '0000' }, sonia);
  check('bad PIN refused', () => assert.strictEqual(nogame.status, 404));
  const strangerJoins = await post('/api/join', { pin }, null);
  check('a stranger cannot join', () => assert.strictEqual(strangerJoins.status, 401));

  const alice = await post('/api/join', { pin }, sonia);
  const bob = await post('/api/join', { pin }, autumn);
  check('both players join under their own names', () => {
    assert.strictEqual(alice.status, 200);
    assert.strictEqual(bob.status, 200);
    assert.strictEqual(alice.body.name, 'Sonia');
    assert.strictEqual(bob.body.name, 'Autumn');
  });
  const again = await post('/api/join', { pin }, sonia);
  check('joining twice carries on as the same player', () => assert.strictEqual(again.body.token, alice.body.token));

  const hostStream = stream(pin, hostToken);
  const aliceStream = stream(pin, alice.body.token);
  const bobStream = stream(pin, bob.body.token);
  await wait(150);
  check('everyone gets an opening frame', () => {
    assert.ok(hostStream.latest() && aliceStream.latest() && bobStream.latest());
    assert.strictEqual(hostStream.latest().playerCount, 2);
  });
  check('phones are told who is hosting', () =>
    assert.deepStrictEqual(aliceStream.latest().host, { id: 'dan', name: 'Dan', title: 'Quizzmasster' }));
  check('the full special plays every built-in round', () =>
    assert.strictEqual(hostStream.latest().rounds.length, QUIZ.rounds.length));

  await post('/api/action', { pin, token: hostToken, action: 'startRound', round: 0 });
  await wait(120);
  const hv = hostStream.latest(), av = aliceStream.latest();
  const q0 = QUIZ.rounds[0].questions[0];
  check('host sees the question and options', () => {
    assert.strictEqual(hv.stage, 'question');
    assert.strictEqual(hv.question.text, q0.q);
    assert.deepStrictEqual(hv.question.options, q0.a);
  });
  check('host is not told the answer before the reveal', () => assert.strictEqual(hv.answer, undefined));
  check('phone gets the answers to tap, but not the question or which answer is right', () => {
    assert.strictEqual(av.question, undefined);
    assert.strictEqual(av.answer, undefined);
    assert.strictEqual(av.optionCount, 4);
    assert.deepStrictEqual(av.choices, q0.a);
    assert.ok(!JSON.stringify(av).includes(q0.q));
  });

  const fast = await post('/api/action', { pin, token: alice.body.token, action: 'answer', choice: q0.c });
  check('correct answer accepted', () => assert.strictEqual(fast.status, 200));
  const twice = await post('/api/action', { pin, token: alice.body.token, action: 'answer', choice: 0 });
  check('second answer refused', () => assert.strictEqual(twice.status, 409));
  const junk = await post('/api/action', { pin, token: bob.body.token, action: 'answer', choice: 99 });
  check('out-of-range choice refused', () => assert.strictEqual(junk.status, 409));

  await wait(1400);
  await post('/api/action', { pin, token: bob.body.token, action: 'answer', choice: q0.c });
  await wait(600);
  const hr = hostStream.latest(), ar = aliceStream.latest(), br = bobStream.latest();
  check('all answered ends the question early', () => assert.strictEqual(hr.stage, 'reveal'));
  check('reveal gives the host the answer and the tally', () => {
    assert.strictEqual(hr.answer, q0.c);
    assert.strictEqual(hr.tally[q0.c], 2);
  });
  check('faster answer scores more', () => assert.ok(ar.you.score > br.you.score));
  check('scores sit in the documented range', () => assert.ok(ar.you.score > 500 && ar.you.score <= 1000));
  check('leader is ranked first', () => assert.strictEqual(ar.you.rank, 1));

  await post('/api/action', { pin, token: hostToken, action: 'next' });
  await wait(120);
  const q1 = QUIZ.rounds[0].questions[1];
  const bobBefore = bobStream.latest().you.score;
  await post('/api/action', { pin, token: alice.body.token, action: 'answer', choice: q1.c });
  await post('/api/action', { pin, token: bob.body.token, action: 'answer', choice: (q1.c + 1) % 4 });
  await wait(600);
  check('wrong answer scores nothing', () => assert.strictEqual(bobStream.latest().you.score, bobBefore));
  check('streak counted for a run of correct answers', () => assert.strictEqual(aliceStream.latest().you.last.streak, 2));

  await post('/api/action', { pin, token: hostToken, action: 'next' });
  await wait(120);
  await post('/api/action', { pin, token: alice.body.token, action: 'answer', choice: QUIZ.rounds[0].questions[2].c });
  await post('/api/action', { pin, token: hostToken, action: 'reveal' });
  await wait(200);
  check('no answer is recorded as missed', () => assert.strictEqual(bobStream.latest().you.last.missed, true));

  const outsider = await post('/api/action', { pin, token: 'not-a-real-token', action: 'next' });
  check('unknown token refused', () => assert.strictEqual(outsider.status, 403));
  const playerNexts = await post('/api/action', { pin, token: alice.body.token, action: 'next' });
  check('a player cannot drive the game', () => assert.strictEqual(playerNexts.body.ok, undefined));

  const round = QUIZ.rounds[0];
  for (let i = 2; i < round.questions.length; i++) {
    await post('/api/action', { pin, token: hostToken, action: 'next' });
    await post('/api/action', { pin, token: hostToken, action: 'next' });
  }
  await wait(250);
  check('round ends and is marked played', () => {
    const v = hostStream.latest();
    assert.strictEqual(v.stage, 'roundend');
    assert.strictEqual(v.rounds[0].played, true);
    assert.strictEqual(v.rounds[0].mark, 'played');
    assert.strictEqual(v.rounds[3].mark, 'todo');
  });

  const bobId = hostStream.latest().players.find((p) => p.name === 'Autumn').id;
  await post('/api/action', { pin, token: hostToken, action: 'kick', id: bobId });
  await wait(150);
  check('kicked player leaves the game', () => assert.strictEqual(hostStream.latest().playerCount, 1));

  const tuneIndex = QUIZ.rounds.findIndex((r) => r.kind === 'tune');
  await post('/api/action', { pin, token: hostToken, action: 'startRound', round: tuneIndex });
  await wait(150);
  check('tune round gets the longer clock', () => assert.strictEqual(hostStream.latest().limitMs, 40000));
  check('tune round names its melody for the host', () => assert.ok(QUIZ.tunes[hostStream.latest().question.tune]));

  // --- What's that song? ---------------------------------------------------
  const songIndex = QUIZ.rounds.findIndex((r) => r.kind === 'song');
  await post('/api/action', { pin, token: hostToken, action: 'startRound', round: songIndex });
  await wait(150);
  const sv = hostStream.latest(), sp = aliceStream.latest();
  check('the song round tells the host screen which track to play', () => {
    assert.strictEqual(sv.question.song.title, 'Billie Jean');
    assert.match(sv.question.song.uri, /^spotify:track:/);
  });
  check('the song round gets the longer clock', () => assert.strictEqual(sv.limitMs, 40000));
  check('the phone is not told the song, only the four answers to tap', () => {
    assert.ok(!JSON.stringify(sp).includes(sv.question.song.uri));
    assert.strictEqual(sp.question, undefined);
    assert.strictEqual(sp.optionCount, 4);
    assert.deepStrictEqual(sp.choices, sv.question.options);
  });
  hostStream.close(); aliceStream.close(); bobStream.close();

  // --- game types and pace --------------------------------------------------
  const setup = (await get('/api/setup', dan)).body;
  const typeRounds = (id) => setup.types.find((t) => t.id === id).rounds;
  check('music night has the music rounds, the song clips and the lyrics', () => assert.strictEqual(typeRounds('music'), 11));
  check('film night leaves out the music-only rounds', () => assert.strictEqual(typeRounds('film'), 8));
  check('general knowledge has food, nature, history, geography, the buzzers and the board', () => assert.strictEqual(typeRounds('general'), 13));
  check('the full special has the lot', () => assert.strictEqual(typeRounds('christmas'), 34));
  // Whose hair is it anyway? A built-in round, on the Christmas night only.
  const hairRound = QUIZ.rounds.find((r) => r.id === 'whose-hair-christmas');
  check('the Christmas hair round is in the full special and on no other night', () => {
    assert.strictEqual(hairRound.kind, 'hair');
    assert.strictEqual(hairRound.name, 'Whose Hair Is It Anyway?');
    for (const t of ['music', 'film', 'general']) assert.ok(!app.roundsFor(t, 'dan').some((r) => r.id === hairRound.id), t);
    assert.ok(app.roundsFor('christmas', 'dan').some((r) => r.id === hairRound.id));
  });
  check('each hair question has its photo on the site, a close-up spot, the right name among four, and a credit', () => {
    const fs = require('fs'), path = require('path');
    assert.ok(hairRound.questions.length >= 10);
    const names = new Set();
    for (const q of hairRound.questions) {
      assert.strictEqual(q.q, 'Whose hair is it anyway?');
      assert.strictEqual(q.a.length, 4);
      assert.strictEqual(new Set(q.a).size, 4, q.a.join());
      names.add(q.a[q.c]);
      assert.match(q.image.src, /^\/hair\/[a-z0-9-]+\.jpg$/);
      assert.ok(fs.statSync(path.join(__dirname, '..', 'public', q.image.src)).size > 10000, q.image.src);
      for (const v of [q.image.x, q.image.y]) assert.ok(v > 0 && v < 1);
      assert.ok(q.image.zoom >= 3 && q.image.zoom <= 8);
      assert.match(q.note, /Photo: .+, (CC BY|Public domain).*via Wikimedia Commons$/);
    }
    assert.strictEqual(names.size, hairRound.questions.length);
  });
  const ownEmpty = await post('/api/host', { type: 'own' }, dan);
  check('your own quiz needs questions first', () => assert.strictEqual(ownEmpty.status, 400));

  const quick = await post('/api/host', { title: 'Quizzmasstress', type: 'music', pace: 'quick' }, sonia);
  const quickStream = stream(quick.body.pin, quick.body.token);
  await wait(120);
  await post('/api/action', { pin: quick.body.pin, token: quick.body.token, action: 'startRound', round: 0 });
  await wait(120);
  check('quick fire shortens the clock', () => assert.strictEqual(quickStream.latest().limitMs, 15000));
  check('the host is named from who is signed in', () => {
    assert.strictEqual(quickStream.latest().host.name, 'Sonia');
    assert.strictEqual(quickStream.latest().host.title, 'Quizzmasstress');
  });
  quickStream.close();
  const soniaNow = await get('/api/me', sonia);
  check('your title is remembered for next time', () => assert.strictEqual(soniaNow.body.you.title, 'Quizzmasstress'));

  // Titles from before the name gained its second z.
  const oldTitle = await post('/api/me/title', { title: 'Quizmasstress' }, sonia);
  const oldHost = app.hostConfig({ id: 'sonia', name: 'Sonia', title: 'Quizzmasster' }, { title: 'Quizmasstress' });
  const peopleWere = app.store.get('people');
  await app.store.set('people', peopleWere.map((p) => (p.id === 'sonia' ? Object.assign({}, p, { title: 'Quizmasstress' }) : p)));
  await app.ensurePeople();
  const soniaMoved = app.people().find((p) => p.id === 'sonia');
  check('a title saved under the old spelling is carried over, not reset', () => {
    assert.strictEqual(oldTitle.status, 200);
    assert.strictEqual(oldTitle.body.you.title, 'Quizzmasstress');
    assert.strictEqual(oldHost.config.host.title, 'Quizzmasstress');
    assert.strictEqual(soniaMoved.title, 'Quizzmasstress');
    assert.strictEqual(soniaMoved.token, peopleWere.find((p) => p.id === 'sonia').token);
  });

  // --- everyone writes their own quiz ----------------------------------------
  const badBank = await post('/api/bank', { rounds: [{ name: 'Oops', kind: 'film', questions: [{ q: 'No answers?', a: ['Only one'], c: 0 }] }] }, dan);
  check('a question with one answer is refused', () => assert.strictEqual(badBank.status, 400));
  const noRight = await post('/api/bank', { rounds: [{ name: 'Oops', questions: [{ q: 'Which?', a: ['A', 'B'], c: 5 }] }] }, dan);
  check('a question with no right answer is refused', () => assert.strictEqual(noRight.status, 400));
  const songless = await post('/api/bank', { rounds: [{ name: 'Clips', kind: 'song', questions: [{ a: ['A', 'B'], c: 0, song: {} }] }] }, dan);
  check('a song question needs a title to find', () => assert.strictEqual(songless.status, 400));

  const saved = await post('/api/bank', { rounds: [
    { name: 'Family Favourites', kind: 'film', questions: [
      { q: 'Which film do we watch every Christmas Eve?', a: ['Elf', 'Home Alone', 'The Holiday', 'Die Hard'], c: 3, note: 'Yes, it is a Christmas film.' },
      { q: 'True or false: Grandad cried at Up.', a: ['True', 'False'], c: 0 }
    ] },
    { name: 'Dan’s Clips', kind: 'song', questions: [
      { a: ['Mr. Brightside (The Killers)', 'Somebody Told Me (The Killers)'], c: 0, song: { title: 'Mr. Brightside', artist: 'The Killers', start: 12, uri: 'not a uri' } }
    ] }
  ] }, dan);
  check('good rounds save', () => {
    assert.strictEqual(saved.status, 200);
    assert.match(saved.body.rounds[0].id, /^my-/);
  });
  check('a song question gets the usual wording and keeps its start', () => {
    const q = saved.body.rounds[1].questions[0];
    assert.strictEqual(q.q, 'What’s that song?');
    assert.strictEqual(q.song.start, 12);
    assert.strictEqual(q.song.uri, undefined);
  });
  check('it is saved under Dan’s name', () => {
    const data = JSON.parse(fs.readFileSync(DATA, 'utf8'));
    assert.strictEqual(data['bank:dan'].rounds[0].questions.length, 2);
  });
  const danBank = await get('/api/bank', dan);
  check('Dan’s editor reads it back', () => assert.strictEqual(danBank.body.rounds[0].name, 'Family Favourites'));
  const islaBank = await get('/api/bank', isla);
  check('nobody else can see Dan’s questions', () => {
    assert.deepStrictEqual(islaBank.body, { rounds: [] });
    assert.ok(!islaBank.raw.includes('Die Hard'));
  });
  const islaSaves = await post('/api/bank', { rounds: [{ name: 'Isla’s Round', kind: 'music', questions: [{ q: 'Best Christmas song?', a: ['Fairytale of New York', 'Last Christmas'], c: 0 }] }] }, isla);
  const danStill = await get('/api/bank', dan);
  check('Isla saving her quiz leaves Dan’s alone', () => {
    assert.strictEqual(islaSaves.status, 200);
    assert.strictEqual(danStill.body.rounds.length, 2);
  });

  const setup2 = (await get('/api/setup', dan)).body;
  check('a film round joins film night and the song clip joins music night', () => {
    assert.strictEqual(setup2.types.find((t) => t.id === 'film').rounds, 9);
    assert.strictEqual(setup2.types.find((t) => t.id === 'music').rounds, 12);
    assert.strictEqual(setup2.types.find((t) => t.id === 'general').rounds, 13);
  });
  check('setup info carries no answers', () => assert.ok(!JSON.stringify(setup2).includes('Die Hard')));

  const own = await post('/api/host', { type: 'own' }, dan);
  check('your own quiz can now be hosted', () => assert.strictEqual(own.status, 200));
  const ownPlayer = await post('/api/join', { pin: own.body.pin }, rachelAgain);
  const ownHost = stream(own.body.pin, own.body.token);
  const ownPhone = stream(own.body.pin, ownPlayer.body.token);
  await wait(120);
  check('your own quiz plays only your rounds', () => {
    const v = ownHost.latest();
    assert.deepStrictEqual(v.rounds.map((r) => r.name), ['Family Favourites', 'Dan’s Clips']);
    assert.ok(v.rounds.every((r) => r.own));
  });
  await post('/api/action', { pin: own.body.pin, token: own.body.token, action: 'startRound', round: 0 });
  await wait(120);
  check('your question goes on the big screen', () =>
    assert.strictEqual(ownHost.latest().question.text, 'Which film do we watch every Christmas Eve?'));
  check('the phone still gets no question and is not told which answer is right', () => {
    const v = ownPhone.latest();
    assert.strictEqual(v.question, undefined);
    assert.strictEqual(v.answer, undefined);
    assert.deepStrictEqual(v.choices, ownHost.latest().question.options);
  });
  await post('/api/action', { pin: own.body.pin, token: ownPlayer.body.token, action: 'answer', choice: 3 });
  await wait(600);
  check('your question is scored', () => assert.strictEqual(ownPhone.latest().correct, true));
  await post('/api/action', { pin: own.body.pin, token: own.body.token, action: 'next' });
  await wait(120);
  check('a two-answer question gives the phone two buttons', () => assert.strictEqual(ownPhone.latest().optionCount, 2));
  ownHost.close(); ownPhone.close();

  // --- YouTube clips (Autumn's quiz) ------------------------------------------
  const clipRound = (questions) => ({ rounds: [{ name: 'Film Clips', kind: 'video', questions }] });
  const answers = { a: ['Home Alone', 'Elf', 'Love Actually', 'The Holiday'], c: 0 };
  const noLink = await post('/api/bank', clipRound([Object.assign({ video: { id: 'nope', start: 0, end: 5 } }, answers)]), autumn);
  check('a video clip needs a YouTube link', () => assert.strictEqual(noLink.status, 400));
  const backwards = await post('/api/bank', clipRound([Object.assign({ video: { id: 'dQw4w9WgXcQ', start: 30, end: 20 } }, answers)]), autumn);
  check('a clip must stop after it starts', () => assert.strictEqual(backwards.status, 400));
  const tooLong = await post('/api/bank', clipRound([Object.assign({ video: { id: 'dQw4w9WgXcQ', start: 0, end: 400 } }, answers)]), autumn);
  check('a clip over five minutes is refused', () => assert.strictEqual(tooLong.status, 400));
  const clipSaved = await post('/api/bank', clipRound([Object.assign({ video: { id: 'dQw4w9WgXcQ', start: 65.4, end: 72, extra: 'x' } }, answers)]), autumn);
  check('a good clip saves, with the usual question', () => {
    assert.strictEqual(clipSaved.status, 200);
    const q = clipSaved.body.rounds[0].questions[0];
    assert.strictEqual(q.q, 'Which film is this from?');
    assert.deepStrictEqual(q.video, { id: 'dQw4w9WgXcQ', start: 65, end: 72 });
  });
  const autumnSetup = (await get('/api/setup', autumn)).body;
  check('a clip round joins film night, not music night', () => {
    assert.strictEqual(autumnSetup.types.find((t) => t.id === 'film').rounds, 9);
    assert.strictEqual(autumnSetup.types.find((t) => t.id === 'music').rounds, 11);
  });
  const clipGame = await post('/api/host', { type: 'own' }, autumn);
  const clipPlayer = await post('/api/join', { pin: clipGame.body.pin }, rachelAgain);
  const clipHost = stream(clipGame.body.pin, clipGame.body.token);
  const clipPhone = stream(clipGame.body.pin, clipPlayer.body.token);
  await wait(120);
  await post('/api/action', { pin: clipGame.body.pin, token: clipGame.body.token, action: 'startRound', round: 0 });
  await wait(150);
  check('the host screen is told which clip to play', () =>
    assert.deepStrictEqual(clipHost.latest().question.video, { id: 'dQw4w9WgXcQ', start: 65, end: 72 }));
  check('a clip question gets the longer clock', () => assert.strictEqual(clipHost.latest().limitMs, 40000));
  check('the phone is not told the clip', () => {
    const text = JSON.stringify(clipPhone.latest());
    assert.ok(!text.includes('dQw4w9WgXcQ'));
    assert.strictEqual(clipPhone.latest().answer, undefined);
  });
  clipHost.close(); clipPhone.close();
  const badCheck = await get('/api/youtube?id=bad', autumn);
  check('the YouTube check refuses a bad id', () => assert.strictEqual(badCheck.status, 400));
  const strangerCheck = await get('/api/youtube?id=dQw4w9WgXcQ');
  check('only signed-in people can use the YouTube check', () => assert.strictEqual(strangerCheck.status, 401));

  // --- styles and subjects ------------------------------------------------------
  check('a round written the old way is read as questions on its subject', () => {
    assert.strictEqual(saved.body.rounds[0].kind, 'quiz');
    assert.strictEqual(saved.body.rounds[0].topic, 'film');
    assert.strictEqual(saved.body.rounds[1].kind, 'song');
    assert.strictEqual(saved.body.rounds[1].topic, 'music');
    assert.strictEqual(clipSaved.body.rounds[0].topic, 'film');
  });
  const subject = await post('/api/bank', { rounds: [{ name: 'Puddings', kind: 'quiz', topic: 'food', questions: [{ q: 'Custard or cream?', a: ['Custard', 'Cream'], c: 0 }] }] }, rachelAgain);
  const rachelSetup = (await get('/api/setup', rachelAgain)).body;
  check('a food round joins general knowledge and nothing else', () => {
    assert.strictEqual(subject.body.rounds[0].topic, 'food');
    assert.strictEqual(rachelSetup.types.find((t) => t.id === 'general').rounds, 14);
    assert.strictEqual(rachelSetup.types.find((t) => t.id === 'music').rounds, 11);
    assert.strictEqual(rachelSetup.types.find((t) => t.id === 'film').rounds, 8);
  });
  check('setup lists the five names for the answer chips', () =>
    assert.deepStrictEqual(rachelSetup.names, ['Dan', 'Sonia', 'Autumn', 'Isla', 'Rachel']));

  // --- TikTok clips -----------------------------------------------------------
  const tiktokRound = (video) => ({ rounds: [{ name: 'TikToks', kind: 'video', topic: 'music', questions: [{ video, a: ['A dance', 'A recipe'], c: 0 }] }] });
  const badTikTok = await post('/api/bank', tiktokRound({ site: 'tiktok', id: 'dQw4w9WgXcQ', start: 0, end: 10 }), rachelAgain);
  check('a TikTok clip needs a TikTok video number', () => assert.strictEqual(badTikTok.status, 400));
  const goodTikTok = await post('/api/bank', tiktokRound({ site: 'tiktok', id: '7234567890123456789', start: 2, end: 14 }), rachelAgain);
  check('a TikTok clip saves, marked as TikTok', () => {
    assert.strictEqual(goodTikTok.status, 200);
    assert.deepStrictEqual(goodTikTok.body.rounds[0].questions[0].video, { id: '7234567890123456789', start: 2, end: 14, site: 'tiktok' });
    assert.strictEqual(goodTikTok.body.rounds[0].topic, 'music');
  });
  const notTikTok = await get('/api/tiktok?url=' + encodeURIComponent('https://example.com/@x/video/7234567890123456789'), rachelAgain);
  const lookalike = await app.checkTikTok('https://tiktok.com.example.org/@x/video/7234567890123456789');
  check('the TikTok lookup only ever talks to TikTok', () => {
    assert.strictEqual(notTikTok.body.ok, false);
    assert.strictEqual(lookalike.ok, false);
  });
  const strangerTikTok = await get('/api/tiktok?url=x');
  check('only signed-in people can use the TikTok lookup', () => assert.strictEqual(strangerTikTok.status, 401));

  // --- suggested questions ------------------------------------------------------
  const suggest = await get('/api/suggest', sonia);
  check('suggestions come by subject and genre, each with a right answer', () => {
    assert.strictEqual(suggest.status, 200);
    assert.deepStrictEqual(suggest.body.topics.map((t) => t.id), ['music', 'film', 'food', 'nature', 'history', 'geography']);
    for (const t of suggest.body.topics) for (const g of t.genres) for (const q of g.questions) {
      assert.ok(q.q && q.a.length === 4 && q.c >= 0 && q.c < 4, g.id);
    }
  });
  check('every suggestion is one the editor would accept', () => {
    const all = [].concat(...suggest.body.topics.map((t) => [].concat(...t.genres.map((g) => g.questions))));
    for (let i = 0; i < all.length; i += 60) {
      const tidy = app.tidyBank({ rounds: [{ name: 'Check', kind: 'quiz', questions: all.slice(i, i + 60) }] });
      assert.ok(tidy.bank, tidy.error);
      assert.deepStrictEqual(tidy.bank.rounds[0].questions, all.slice(i, i + 60));
    }
  });
  const strangerSuggest = await get('/api/suggest');
  check('only signed-in people get suggestions', () => assert.strictEqual(strangerSuggest.status, 401));

  // --- next lyric, photos and whose hair (Sonia's quiz) -------------------------
  const lyricRound = (questions) => ({ rounds: [{ name: 'Sing It', kind: 'lyric', questions }] });
  const nextLines = { a: ['I’m half crazy, all for the love of you', 'It won’t be a stylish marriage'], c: 0 };
  const noLine = await post('/api/bank', lyricRound([Object.assign({}, nextLines)]), sonia);
  check('a lyric question needs its line', () => assert.strictEqual(noLine.status, 400));
  const noStop = await post('/api/bank', lyricRound([Object.assign({ q: 'Daisy, Daisy…', song: { title: 'Daisy Bell', start: 10 } }, nextLines)]), sonia);
  check('a lyric with a song must say where the song stops', () => assert.strictEqual(noStop.status, 400));

  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const notPhoto = await upload(Buffer.from('this is not a photo at all, honestly'), sonia);
  check('something that is not a picture is refused', () => assert.strictEqual(notPhoto.status, 400));
  const hugePhoto = await upload(Buffer.concat([png, Buffer.alloc(800 * 1024)]), sonia);
  check('a photo that is too big is refused', () => assert.strictEqual(hugePhoto.status, 413));
  const strangerPhoto = await upload(png);
  check('a stranger cannot add photos', () => assert.strictEqual(strangerPhoto.status, 401));
  const up = await upload(png, sonia);
  check('a photo is kept and given an id', () => {
    assert.strictEqual(up.status, 200);
    assert.match(up.body.id, /^[a-f0-9]{24}$/);
  });
  const photoId = up.body.id;
  const ownPhoto = await fetchBytes('/api/image/' + photoId, sonia);
  check('you can see your own photo', () => {
    assert.strictEqual(ownPhoto.status, 200);
    assert.strictEqual(ownPhoto.headers['content-type'], 'image/png');
    assert.ok(ownPhoto.data.equals(png));
  });
  const islaPeeks = await fetchBytes('/api/image/' + photoId, isla);
  const strangerPeeks = await fetchBytes('/api/image/' + photoId);
  check('nobody else can open your photo', () => {
    assert.strictEqual(islaPeeks.status, 404);
    assert.strictEqual(strangerPeeks.status, 401);
  });
  const names = { a: ['Dan', 'Sonia', 'Autumn', 'Rachel'] };
  const borrowed = await post('/api/bank', { rounds: [{ name: 'Not Mine', kind: 'photo', questions: [Object.assign({ image: { id: photoId }, c: 1 }, names)] }] }, isla);
  const islaAfter = await get('/api/bank', isla);
  check('you cannot put someone else’s photo in your quiz', () => {
    assert.strictEqual(borrowed.status, 400);
    assert.strictEqual(islaAfter.body.rounds[0].name, 'Isla’s Round');
  });
  const photoless = await post('/api/bank', { rounds: [{ name: 'Baby Photos', kind: 'photo', questions: [Object.assign({ c: 1 }, names)] }] }, sonia);
  check('a photo question needs a photo', () => assert.strictEqual(photoless.status, 400));

  const soniaBank = await post('/api/bank', { rounds: [
    lyricRound([Object.assign({ q: '“Daisy, Daisy, give me your answer, do…”', song: { title: 'Daisy Bell', start: 12, stop: 21 } }, nextLines)]).rounds[0],
    { name: 'Baby Photos', kind: 'photo', questions: [Object.assign({ image: { id: photoId, x: 0.9, zoom: 6 }, c: 1 }, names)] },
    { name: 'Whose Hair?', kind: 'hair', questions: [
      Object.assign({ image: { id: photoId, x: 0.4, y: 0.12, zoom: 20 }, c: 2 }, names),
      Object.assign({ q: 'And whose fringe is this?', image: { id: photoId }, c: 0 }, names)
    ] }
  ] }, sonia);
  check('lyric, photo and hair rounds save with their own details', () => {
    assert.strictEqual(soniaBank.status, 200);
    const [lyric, photo, hair] = soniaBank.body.rounds;
    assert.deepStrictEqual([lyric.kind, lyric.topic], ['lyric', 'music']);
    assert.deepStrictEqual(lyric.questions[0].song, { title: 'Daisy Bell', artist: '', start: 12, stop: 21 });
    assert.strictEqual(photo.questions[0].q, 'Who is this?');
    assert.deepStrictEqual(photo.questions[0].image, { id: photoId });
    assert.strictEqual(hair.questions[0].q, 'Whose hair is it anyway?');
    assert.deepStrictEqual(hair.questions[0].image, { id: photoId, x: 0.4, y: 0.12, zoom: 8 });
    assert.deepStrictEqual(hair.questions[1].image, { id: photoId, x: 0.5, y: 0.25, zoom: 4 });
  });

  const hairGame = await post('/api/host', { type: 'own', pace: 'normal' }, sonia);
  const hairPin = hairGame.body.pin;
  const pIsla = await post('/api/join', { pin: hairPin }, isla);
  const pRachel = await post('/api/join', { pin: hairPin }, rachelAgain);
  const pDan = await post('/api/join', { pin: hairPin }, dan);
  const hairHost = stream(hairPin, hairGame.body.token);
  const islaPhone = stream(hairPin, pIsla.body.token);
  const rachelPhone = stream(hairPin, pRachel.body.token);
  const danPhone = stream(hairPin, pDan.body.token);
  await wait(120);
  await post('/api/action', { pin: hairPin, token: hairGame.body.token, action: 'startRound', round: 0 });
  await wait(150);
  check('a lyric question shows the line and tells the telly what to play', () => {
    const v = hairHost.latest();
    assert.strictEqual(v.question.quote, true);
    assert.strictEqual(v.question.song.stop, 21);
    assert.strictEqual(v.limitMs, 40000);
    assert.ok(!JSON.stringify(islaPhone.latest()).includes('Daisy'));
  });
  await post('/api/action', { pin: hairPin, token: hairGame.body.token, action: 'menu' });
  await post('/api/action', { pin: hairPin, token: hairGame.body.token, action: 'startRound', round: 2 });
  await wait(150);
  check('the telly gets the photo and where to zoom; the phones get neither', () => {
    const v = hairHost.latest();
    assert.strictEqual(v.round.firstWins, true);
    assert.deepStrictEqual(v.question.image, { id: photoId, x: 0.4, y: 0.12, zoom: 8 });
    const phone = islaPhone.latest();
    assert.strictEqual(phone.round.firstWins, true);
    assert.ok(!JSON.stringify(phone).includes(photoId));
    assert.strictEqual(phone.answer, undefined);
  });
  await post('/api/action', { pin: hairPin, token: pIsla.body.token, action: 'answer', choice: 0 });
  await wait(150);
  check('a wrong guess leaves the question open', () => assert.strictEqual(hairHost.latest().stage, 'question'));
  const secondGo = await post('/api/action', { pin: hairPin, token: pIsla.body.token, action: 'answer', choice: 2 });
  check('one guess each', () => assert.strictEqual(secondGo.status, 409));
  await post('/api/action', { pin: hairPin, token: pRachel.body.token, action: 'answer', choice: 2 });
  await wait(150);
  check('the first right answer ends the question and takes the points', () => {
    const v = hairHost.latest();
    assert.strictEqual(v.stage, 'reveal');
    assert.strictEqual(v.winner, 'Rachel');
    const r = rachelPhone.latest();
    assert.strictEqual(r.youWon, true);
    assert.strictEqual(r.you.last.points, 1000);
    assert.strictEqual(r.you.score, 1000);
  });
  check('everyone else is told who beat them', () => {
    assert.strictEqual(islaPhone.latest().winner, 'Rachel');
    assert.strictEqual(islaPhone.latest().correct, false);
    assert.strictEqual(danPhone.latest().winner, 'Rachel');
    assert.strictEqual(danPhone.latest().youWon, false);
    assert.strictEqual(danPhone.latest().you.score, 0);
  });
  const tooLate = await post('/api/action', { pin: hairPin, token: pDan.body.token, action: 'answer', choice: 2 });
  check('a late answer does not count', () => assert.strictEqual(tooLate.status, 409));
  await post('/api/action', { pin: hairPin, token: hairGame.body.token, action: 'next' });
  await wait(150);
  for (const p of [pIsla, pRachel, pDan]) await post('/api/action', { pin: hairPin, token: p.body.token, action: 'answer', choice: 3 });
  await wait(600);
  check('if nobody gets it, nobody wins', () => {
    const v = hairHost.latest();
    assert.strictEqual(v.stage, 'reveal');
    assert.strictEqual(v.winner, null);
    assert.strictEqual(rachelPhone.latest().you.score, 1000);
    assert.strictEqual(danPhone.latest().you.score, 0);
  });
  hairHost.close(); islaPhone.close(); rachelPhone.close(); danPhone.close();

  // --- buzzer rounds, the top-answers board, the remote, noughts and crosses --
  await (async () => {
  const hostedBank = { rounds: [
    { name: 'Shout It Out', kind: 'buzz', topic: 'mixed', questions: [
      { q: 'What is the capital of France?', a: ['Paris'], note: 'Not Lyon.' },
      { q: 'How many days in a week?', a: ['Seven'] }] },
    { name: 'Family Board', kind: 'survey', topic: 'mixed', questions: [
      { q: 'Name a pet', board: [{ t: 'Cat', p: 30 }, { t: 'Dog', p: 50 }, { t: 'Goldfish', p: 10 }] },
      { q: 'Name a fruit', board: [{ t: 'Apple', p: 40 }, { t: 'Banana', p: 35 }, { t: 'Pear', p: 15 }] },
      { q: 'Name a colour', board: [{ t: 'Red', p: 40 }, { t: 'Blue', p: 35 }, { t: 'Green', p: 15 }] }] }
  ] };
  const savedHosted = await post('/api/bank', hostedBank, isla);
  const islaHosted = (await get('/api/bank', isla)).body;
  check('a buzzer round keeps one answer a question, and a board is sorted by points', () => {
    assert.strictEqual(savedHosted.status, 200);
    assert.deepStrictEqual(islaHosted.rounds[0].questions[0], { q: 'What is the capital of France?', a: ['Paris'], c: 0, note: 'Not Lyon.' });
    assert.deepStrictEqual(islaHosted.rounds[1].questions[0].board.map((r) => r.t), ['Dog', 'Cat', 'Goldfish']);
    assert.strictEqual(islaHosted.rounds[1].questions[0].a, undefined);
  });
  const badBuzz = await post('/api/bank', { rounds: [{ name: 'x', kind: 'buzz', questions: [{ q: 'Q?', a: ['One', 'Two'], c: 0 }] }] }, isla);
  const badBoard = await post('/api/bank', { rounds: [{ name: 'x', kind: 'survey', questions: [{ q: 'Q?', board: [{ t: 'A', p: 5 }, { t: 'B', p: 4 }] }] }] }, isla);
  const badPoints = await post('/api/bank', { rounds: [{ name: 'x', kind: 'survey', questions: [{ q: 'Q?', board: [{ t: 'A', p: 5 }, { t: 'B', p: 0 }, { t: 'C' }] }] }] }, isla);
  check('a buzzer question with two answers, a short board and a board with no points are refused', () => {
    assert.strictEqual(badBuzz.status, 400);
    assert.strictEqual(badBoard.status, 400);
    assert.strictEqual(badPoints.status, 400);
  });

  const hGame = await post('/api/host', { type: 'own', buzzers: 'phone' }, isla);
  const hPin = hGame.body.pin, hTok = hGame.body.token;
  const seats = {};
  for (const [id, cookie] of [['dan', dan], ['sonia', sonia], ['autumn', autumn], ['rachel', rachelAgain]]) {
    seats[id] = (await post('/api/join', { pin: hPin }, cookie)).body.token;
  }
  const telly = stream(hPin, hTok);
  const phones = {};
  for (const id of Object.keys(seats)) phones[id] = stream(hPin, seats[id]);
  const notHost = await post('/api/remote', { pin: hPin }, sonia);
  check('only the host gets the remote', () => assert.strictEqual(notHost.status, 403));
  const remoteGrant = await post('/api/remote', { pin: hPin }, isla);
  const rTok = remoteGrant.body.token;
  check('the host’s phone gets a remote of its own', () => {
    assert.strictEqual(remoteGrant.status, 200);
    assert.ok(rTok && rTok !== hTok);
  });
  const remote = stream(hPin, rTok);
  await wait(150);
  const act = (token, body) => post('/api/action', Object.assign({ pin: hPin, token }, body));
  const idOf = (name) => telly.latest().players.find((p) => p.name === name).id;
  check('four players fall into two teams of two', () => {
    const teams = telly.latest().teams;
    assert.deepStrictEqual([teams.a.name, teams.b.name], ['Holly', 'Ivy']);
    assert.strictEqual(teams.a.players.length, 2);
    assert.strictEqual(teams.b.players.length, 2);
    assert.strictEqual(phones.dan.latest().you.teamName, 'Holly');
  });

  // Noughts and crosses in the lobby.
  check('in the lobby a phone is offered a game', () => assert.strictEqual(phones.dan.latest().ttt.state, 'idle'));
  await act(seats.dan, { action: 'ttt', do: 'join' });
  await wait(80);
  check('the first to ask waits, and the others can see who is waiting', () => {
    assert.strictEqual(phones.dan.latest().ttt.state, 'waiting');
    assert.strictEqual(phones.sonia.latest().ttt.waiter, 'Dan');
  });
  await act(seats.sonia, { action: 'ttt', do: 'join' });
  await wait(80);
  const dv = phones.dan.latest().ttt;
  const xSeat = dv.you === 'x' ? 'dan' : 'sonia', oSeat = xSeat === 'dan' ? 'sonia' : 'dan';
  check('the second makes a pair, and the telly shows the board', () => {
    assert.strictEqual(dv.state, 'playing');
    assert.strictEqual(dv.opponent, 'Sonia');
    assert.strictEqual(telly.latest().ttt.boards.length, 1);
    assert.strictEqual(phones.autumn.latest().ttt.state, 'idle');
  });
  const outOfTurn = await act(seats[oSeat], { action: 'ttt', do: 'move', cell: 4 });
  check('you cannot play out of turn', () => assert.strictEqual(outOfTurn.status, 409));
  const play = async (seat, cell) => { const r = await act(seats[seat], { action: 'ttt', do: 'move', cell }); await wait(30); return r; };
  await play(xSeat, 0); await play(oSeat, 3); await play(xSeat, 1); await play(oSeat, 4); await play(xSeat, 8);
  const taken = await play(oSeat, 8);
  check('you cannot take a taken square', () => assert.strictEqual(taken.status, 409));
  await play(oSeat, 6);
  check('with three marks down, each side is shown which one goes next', () =>
    assert.deepStrictEqual(phones.dan.latest().ttt.fading, { x: 0, o: 3 }));
  await play(xSeat, 7);
  check('a fourth mark takes away your oldest', () => {
    const cells = phones.dan.latest().ttt.cells;
    assert.strictEqual(cells[0], null);
    assert.deepStrictEqual([cells[1], cells[7], cells[8]], ['x', 'x', 'x']);
  });
  await play(oSeat, 5);
  check('a line through a mark that has just gone is not a win', () => {
    const v = phones.dan.latest().ttt;
    assert.strictEqual(v.winner, null);
    assert.strictEqual(v.cells[3], null);
  });
  await play(oSeat === 'dan' ? 'sonia' : 'dan', 0);   // x
  await play(oSeat, 3);
  await play(xSeat, 2);
  await play(oSeat, 4);
  check('three in a row wins, and the telly keeps the tally', () => {
    const v = phones[oSeat].latest().ttt;
    assert.strictEqual(v.state, 'over');
    assert.strictEqual(v.winner, 'o');
    assert.deepStrictEqual(v.line, [3, 4, 5]);
    assert.strictEqual(v.wins, 1);
    assert.deepStrictEqual(telly.latest().ttt.wins, [{ name: oSeat === 'dan' ? 'Dan' : 'Sonia', wins: 1 }]);
  });
  await act(seats[xSeat], { action: 'ttt', do: 'join' });
  await wait(60);
  check('the loser can go again and waits for someone new', () => {
    assert.strictEqual(phones[xSeat].latest().ttt.state, 'waiting');
    assert.strictEqual(phones[oSeat].latest().ttt.state, 'over');
  });

  // On the buzzers.
  await act(hTok, { action: 'startRound', round: 0 });
  await wait(120);
  const duringRound = await act(seats.autumn, { action: 'ttt', do: 'join' });
  check('noughts and crosses stops when a round starts', () => {
    assert.strictEqual(duringRound.status, 409);
    assert.strictEqual(phones.autumn.latest().ttt, undefined);
  });
  check('a buzzer question goes up with no options, no clock and no answer', () => {
    const v = telly.latest();
    assert.strictEqual(v.round.hosted, true);
    assert.strictEqual(v.question.text, 'What is the capital of France?');
    assert.deepStrictEqual(v.question.options, []);
    assert.strictEqual(v.deadline, null);
    assert.ok(!JSON.stringify(v).includes('Paris'));
    assert.ok(!JSON.stringify(phones.dan.latest()).includes('Paris'));
  });
  check('only the host’s own phone is told the answer', () => {
    assert.strictEqual(remote.latest().role, 'remote');
    assert.strictEqual(remote.latest().secret.answerText, 'Paris');
    assert.strictEqual(remote.latest().secret.note, 'Not Lyon.');
  });
  const tapped = await act(seats.dan, { action: 'answer', choice: 0 });
  check('there are no letters to tap in a buzzer round', () => assert.strictEqual(tapped.status, 409));
  const danBuzz = await act(seats.dan, { action: 'buzz' });
  const soniaBuzz = await act(seats.sonia, { action: 'buzz' });
  await wait(80);
  check('the first phone to buzz has the floor', () => {
    assert.strictEqual(danBuzz.status, 200);
    assert.strictEqual(soniaBuzz.status, 409);
    assert.strictEqual(telly.latest().buzz.buzzed.name, 'Dan');
    assert.strictEqual(phones.dan.latest().buzz.youBuzzed, true);
    assert.strictEqual(phones.sonia.latest().buzz.buzzed, 'Dan');
  });
  await act(rTok, { action: 'judge', right: false });
  await wait(80);
  const danAgain = await act(seats.dan, { action: 'buzz' });
  check('a wrong answer locks you out of that question', () => {
    assert.strictEqual(telly.latest().stage, 'question');
    assert.strictEqual(telly.latest().buzz.buzzed, null);
    assert.deepStrictEqual(telly.latest().buzz.out, [idOf('Dan')]);
    assert.strictEqual(phones.dan.latest().buzz.youOut, true);
    assert.strictEqual(danAgain.status, 409);
  });
  const lockedTap = await act(rTok, { action: 'buzz', id: idOf('Dan') });
  check('the host cannot give the floor to someone who is out', () => assert.strictEqual(lockedTap.status, 409));
  // With real buzzers the host says who was first.
  await act(rTok, { action: 'buzz', id: idOf('Sonia') });
  await act(rTok, { action: 'judge', right: true });
  await wait(100);
  check('a right answer takes 1,000 points and puts the answer up', () => {
    const v = telly.latest();
    assert.strictEqual(v.stage, 'reveal');
    assert.strictEqual(v.winner, 'Sonia');
    assert.strictEqual(v.answerText, 'Paris');
    assert.strictEqual(phones.sonia.latest().youWon, true);
    assert.strictEqual(phones.sonia.latest().you.score, 1000);
    assert.strictEqual(phones.dan.latest().you.score, 0);
    assert.strictEqual(phones.dan.latest().you.last.out, true);
  });
  await act(rTok, { action: 'next' });
  await wait(80);
  check('everyone is back in for the next question', () => {
    assert.deepStrictEqual(telly.latest().buzz.out, []);
    assert.strictEqual(remote.latest().secret.answerText, 'Seven');
  });
  await act(rTok, { action: 'next' });
  await wait(80);
  check('the host can show the answer when nobody gets it', () => {
    assert.strictEqual(telly.latest().stage, 'reveal');
    assert.strictEqual(telly.latest().winner, null);
    assert.strictEqual(telly.latest().answerText, 'Seven');
  });
  await act(rTok, { action: 'next' });
  await wait(80);
  check('noughts and crosses comes back between rounds', () => {
    assert.strictEqual(telly.latest().stage, 'roundend');
    assert.strictEqual(phones[xSeat].latest().ttt.state, 'waiting');
  });

  // The remote can ask the telly to play a clip.
  await act(rTok, { action: 'cue', cue: 'song:2000' });
  const badCue = await act(rTok, { action: 'cue', cue: '<script>' });
  const playerCue = await act(seats.dan, { action: 'cue', cue: 'song:2000' });
  await wait(80);
  check('a cue from the remote reaches the telly, and only from the remote', () => {
    assert.deepStrictEqual(telly.others.filter((e) => e.event === 'cue').map((e) => e.data.cue), ['song:2000']);
    assert.strictEqual(badCue.status, 400);
    assert.strictEqual(phones.dan.others.length, 0);
    assert.notStrictEqual(playerCue.status, 200);
  });

  // The top-answers board.
  const scoresBefore = {};
  for (const id of Object.keys(seats)) scoresBefore[id] = phones[id].latest().you.score;
  await act(rTok, { action: 'startRound', round: 1 });
  await wait(100);
  check('a board round starts by showing the teams', () => {
    assert.strictEqual(telly.latest().survey.phase, 'teams');
    assert.strictEqual(telly.latest().survey.board.length, 3);
  });
  check('the telly and the phones are sent a blank board; the remote sees it all', () => {
    assert.ok(!JSON.stringify(telly.latest()).includes('Goldfish'));
    assert.ok(!JSON.stringify(phones.dan.latest()).includes('Goldfish'));
    assert.deepStrictEqual(remote.latest().secret.board.map((r) => r.t + ' ' + r.p), ['Dog 50', 'Cat 30', 'Goldfish 10']);
  });
  const early = await act(rTok, { action: 'survey', do: 'reveal', i: 0 });
  check('nothing turns over before the question is up', () => assert.strictEqual(early.status, 409));
  const autumnTeam = phones.autumn.latest().you.team;
  await act(rTok, { action: 'team', id: idOf('Autumn') });
  await wait(60);
  check('the host can move someone to the other team', () => assert.notStrictEqual(phones.autumn.latest().you.team, autumnTeam));
  await act(rTok, { action: 'team', id: idOf('Autumn') });
  await act(rTok, { action: 'survey', do: 'start' });
  await wait(60);
  const faceBuzz = await act(seats.rachel, { action: 'buzz' });
  await wait(60);
  check('the face-off is on the buzzers', () => {
    assert.strictEqual(telly.latest().survey.phase, 'faceoff');
    assert.strictEqual(faceBuzz.status, 200);
    assert.strictEqual(telly.latest().buzz.buzzed.name, 'Rachel');
  });
  await act(rTok, { action: 'survey', do: 'reveal', i: 1 });
  await wait(60);
  check('a right answer turns over and goes in the bank', () => {
    const sv = telly.latest().survey;
    assert.deepStrictEqual(sv.board[1], { shown: true, t: 'Cat', p: 30 });
    assert.deepStrictEqual(sv.board[0], { shown: false });
    assert.strictEqual(sv.bank, 30);
    assert.strictEqual(telly.latest().buzz.buzzed, null);
  });
  await act(rTok, { action: 'survey', do: 'control', team: 'a' });
  const lateBuzz = await act(seats.dan, { action: 'buzz' });
  check('once a team is playing, the buzzers are off', () => assert.strictEqual(lateBuzz.status, 409));
  await act(rTok, { action: 'survey', do: 'strike' });
  await act(rTok, { action: 'survey', do: 'strike' });
  await wait(60);
  check('strikes count against the team playing', () => {
    const sv = telly.latest().survey;
    assert.strictEqual(sv.phase, 'play');
    assert.strictEqual(sv.team, 'a');
    assert.strictEqual(sv.strikes, 2);
    assert.strictEqual(phones.dan.latest().survey.strikes, 2);
  });
  await act(rTok, { action: 'survey', do: 'strike' });
  await wait(60);
  check('three strikes and the other team can steal', () => {
    assert.strictEqual(telly.latest().survey.phase, 'steal');
    assert.strictEqual(telly.latest().survey.team, 'b');
  });
  await act(rTok, { action: 'survey', do: 'reveal', i: 0 });
  await wait(100);
  const teamOf = (id) => phones[id].latest().you.team;
  check('a steal that lands takes the whole bank, for everyone on that team', () => {
    const v = telly.latest();
    assert.strictEqual(v.stage, 'reveal');
    assert.deepStrictEqual(v.survey.awarded, { team: 'b', bank: 80, points: 800 });
    assert.strictEqual(v.teams.b.total, 80);
    for (const id of Object.keys(seats)) {
      assert.strictEqual(phones[id].latest().you.score - scoresBefore[id], teamOf(id) === 'b' ? 800 : 0);
    }
  });
  check('what is left stays face down until the host turns it over', () => {
    assert.deepStrictEqual(telly.latest().survey.board[2], { shown: false });
  });
  await act(rTok, { action: 'survey', do: 'rest' });
  await wait(60);
  check('turning over the rest adds nothing to anyone', () => {
    assert.strictEqual(telly.latest().survey.board[2].t, 'Goldfish');
    assert.strictEqual(telly.latest().teams.b.total, 80);
  });
  await act(rTok, { action: 'next' });
  await wait(80);
  check('the next board goes straight to the face-off', () => {
    assert.strictEqual(telly.latest().survey.phase, 'faceoff');
    assert.strictEqual(telly.latest().question.text, 'Name a fruit');
  });
  await act(rTok, { action: 'survey', do: 'reveal', i: 0 });
  await act(rTok, { action: 'survey', do: 'control', team: 'b' });
  for (let i = 0; i < 3; i++) await act(rTok, { action: 'survey', do: 'strike' });
  await act(rTok, { action: 'survey', do: 'strike' });
  await wait(100);
  check('a steal that misses leaves the bank with the team that earned it', () => {
    assert.deepStrictEqual(telly.latest().survey.awarded, { team: 'b', bank: 40, points: 400 });
    assert.strictEqual(telly.latest().teams.b.total, 120);
  });
  await act(rTok, { action: 'next' });
  await act(rTok, { action: 'survey', do: 'control', team: 'a' });
  for (const i of [2, 0, 1]) await act(rTok, { action: 'survey', do: 'reveal', i });
  await wait(100);
  check('clearing the board wins it', () => {
    assert.deepStrictEqual(telly.latest().survey.awarded, { team: 'a', bank: 90, points: 900 });
    assert.strictEqual(telly.latest().teams.a.total, 90);
  });
  await act(rTok, { action: 'next' });
  await wait(80);
  check('and that is the game', () => assert.strictEqual(telly.latest().stage, 'final'));

  const realGame = await post('/api/host', { type: 'own' }, isla);
  const realSeat = (await post('/api/join', { pin: realGame.body.pin }, dan)).body.token;
  await post('/api/action', { pin: realGame.body.pin, token: realGame.body.token, action: 'startRound', round: 0 });
  const realBuzz = await post('/api/action', { pin: realGame.body.pin, token: realSeat, action: 'buzz' });
  check('on a real-buzzers night the phones do not buzz', () => assert.strictEqual(realBuzz.status, 409));

  telly.close(); remote.close();
  for (const id of Object.keys(phones)) phones[id].close();
  })();

  // --- beat the intro and the slow reveal ----------------------------------
  await (async () => {
  const photoId = (await upload(png, isla)).body.id;
  const bank = { rounds: [
    { name: 'Name That Tune', kind: 'intro', questions: [
      { song: { title: 'Last Christmas', artist: 'Wham!' } },
      { song: { title: 'Stay Another Day', artist: 'East 17' }, a: ['Stay Another Day'], note: 'Christmas number one in 1994.' }] },
    { name: 'Who Is It?', kind: 'reveal', questions: [
      { q: 'Who is this?', a: ['Grandad'], image: { id: photoId } },
      { q: 'Where is this?', a: ['Cornwall'], image: { id: photoId, fx: 'zoom', x: 0.3, y: 0.4, zoom: 5 } }] }
  ] };
  const saved = await post('/api/bank', bank, isla);
  const kept = (await get('/api/bank', isla)).body;
  check('an intro is answered by its song, and a slow reveal keeps how it starts', () => {
    assert.strictEqual(saved.status, 200);
    assert.strictEqual(kept.rounds[0].topic, 'music');
    assert.strictEqual(kept.rounds[0].questions[0].q, 'Beat the intro');
    assert.deepStrictEqual(kept.rounds[0].questions[0].a, ['Last Christmas by Wham!']);
    assert.deepStrictEqual(kept.rounds[0].questions[1].a, ['Stay Another Day']);
    assert.deepStrictEqual(kept.rounds[1].questions[0].image, { id: photoId });
    assert.deepStrictEqual(kept.rounds[1].questions[1].image, { id: photoId, fx: 'zoom', x: 0.3, y: 0.4, zoom: 5 });
  });
  const noSong = await post('/api/bank', { rounds: [{ name: 'x', kind: 'intro', questions: [{ q: 'What is it?', a: ['A song'] }] }] }, isla);
  const noPhoto = await post('/api/bank', { rounds: [{ name: 'x', kind: 'reveal', questions: [{ q: 'Who?', a: ['Me'] }] }] }, isla);
  const noAnswer = await post('/api/bank', { rounds: [{ name: 'x', kind: 'reveal', questions: [{ q: 'Who?', image: { id: photoId } }] }] }, isla);
  check('an intro with no song, and a slow reveal with no photo or no answer, are refused', () => {
    assert.strictEqual(noSong.status, 400);
    assert.strictEqual(noPhoto.status, 400);
    assert.strictEqual(noAnswer.status, 400);
  });
  check('the piano carols round has gone, and the Christmas hits are still there', () => {
    assert.ok(!QUIZ.rounds.some((r) => r.id === 'beat-the-intro-carols'));
    assert.ok(!Object.keys(QUIZ.tunes).some((k) => k.startsWith('carol-')));
    const hits = QUIZ.rounds.find((r) => r.id === 'beat-the-intro-hits');
    assert.strictEqual(hits.kind, 'intro');
    for (const q of hits.questions) assert.ok(q.song && q.song.title, q.a[0]);
  });
  check('Name That Tune and Music at the Movies come with real recordings', () => {
    const tune = QUIZ.rounds.find((r) => r.id === 'name-that-tune');
    const withSong = tune.questions.filter((q) => q.song);
    assert.strictEqual(withSong.length, 7);
    for (const q of withSong) assert.ok(/^spotify:track:[A-Za-z0-9]{22}$/.test(q.song.uri), q.tune);
    // Every tune still has its piano to fall back on.
    for (const q of tune.questions) assert.ok(QUIZ.tunes[q.tune].notes.length >= 5, q.tune);
    const films = QUIZ.rounds.find((r) => r.id === 'music-at-the-movies');
    assert.strictEqual(films.topic, 'film');
    for (const q of films.questions) {
      assert.ok(q.song && q.song.title && q.song.artist, q.q);
      if (q.song.uri) assert.ok(/^spotify:track:[A-Za-z0-9]{22}$/.test(q.song.uri), q.q);
    }
  });

  const g = await post('/api/host', { type: 'own', buzzers: 'phone' }, isla);
  const pin = g.body.pin, hTok = g.body.token;
  const seats = {};
  for (const [id, cookie] of [['dan', dan], ['sonia', sonia], ['autumn', autumn]]) seats[id] = (await post('/api/join', { pin }, cookie)).body.token;
  const rTok = (await post('/api/remote', { pin }, isla)).body.token;
  const telly = stream(pin, hTok), remote = stream(pin, rTok);
  const phones = {};
  for (const id of Object.keys(seats)) phones[id] = stream(pin, seats[id]);
  const act = (token, body) => post('/api/action', Object.assign({ pin, token }, body));
  const cues = () => telly.others.filter((e) => e.event === 'cue').map((e) => e.data.cue);
  await wait(120);

  await act(rTok, { action: 'startRound', round: 0 });
  await wait(100);
  check('an intro goes up with its first second played, worth a thousand, and the phones are told nothing', () => {
    const v = telly.latest();
    assert.strictEqual(v.round.kind, 'intro');
    assert.strictEqual(v.round.hosted, true);
    assert.strictEqual(v.deadline, null);
    assert.strictEqual(v.intro.step, 0);
    assert.strictEqual(v.intro.worth, 1000);
    assert.deepStrictEqual(cues(), []);
    assert.deepStrictEqual(v.intro.steps.map((x) => x.points), [1000, 800, 600, 400, 200]);
    assert.ok(!JSON.stringify(phones.dan.latest()).includes('Christmas'));
    assert.strictEqual(remote.latest().secret.answerText, 'Last Christmas by Wham!');
  });
  const notReveal = await act(rTok, { action: 'hold', on: true });
  check('there is no picture to hold in an intro', () => {
    assert.strictEqual(notReveal.status, 409);
  });
  await act(rTok, { action: 'clip' });
  await act(rTok, { action: 'clip' });
  await wait(80);
  check('playing the first second again costs nothing', () => {
    assert.deepStrictEqual(cues(), ['intro:0', 'intro:0']);
    assert.strictEqual(telly.latest().intro.step, 0);
    assert.strictEqual(phones.dan.latest().intro.worth, 1000);
    assert.strictEqual(remote.others.length, 0);
  });
  await act(rTok, { action: 'clip', more: true });
  await act(seats.dan, { action: 'buzz' });
  const whileBuzzed = await act(rTok, { action: 'clip', more: true });
  await act(rTok, { action: 'judge', right: false });
  await act(rTok, { action: 'clip', more: true });
  await wait(80);
  check('more of the song is worth less, and it waits while someone is answering', () => {
    assert.strictEqual(whileBuzzed.status, 409);
    assert.deepStrictEqual(cues().slice(2), ['intro:1', 'intro:2']);
    assert.strictEqual(telly.latest().intro.worth, 600);
    assert.strictEqual(phones.dan.latest().buzz.youOut, true);
  });
  await act(seats.sonia, { action: 'buzz' });
  await act(rTok, { action: 'judge', right: true });
  await wait(80);
  check('getting it from four seconds scores six hundred', () => {
    assert.strictEqual(telly.latest().stage, 'reveal');
    assert.strictEqual(telly.latest().winner, 'Sonia');
    assert.strictEqual(telly.latest().answerText, 'Last Christmas by Wham!');
    assert.strictEqual(phones.sonia.latest().you.score, 600);
    assert.strictEqual(phones.sonia.latest().youWon, true);
    assert.strictEqual(phones.dan.latest().answerText, 'Last Christmas by Wham!');
    assert.strictEqual(phones.dan.latest().you.score, 0);
  });
  await act(rTok, { action: 'next' });
  await wait(60);
  const straightAway = await act(seats.autumn, { action: 'buzz' });
  await act(rTok, { action: 'judge', right: false });
  check('the next song has played its first second too, so a phone can buzz at once', () => {
    assert.strictEqual(telly.latest().intro.step, 0);
    assert.strictEqual(straightAway.status, 200);
  });
  for (let i = 0; i < 5; i++) await act(rTok, { action: 'clip', more: i > 0 });
  const tooFar = await act(rTok, { action: 'clip', more: true });
  await wait(80);
  check('the song stops growing at fifteen seconds', () => {
    assert.strictEqual(telly.latest().intro.step, 4);
    assert.strictEqual(telly.latest().intro.worth, 200);
    assert.strictEqual(tooFar.status, 409);
  });
  await act(rTok, { action: 'next' });
  await wait(80);
  check('nobody getting it scores nothing', () => {
    assert.strictEqual(telly.latest().winner, null);
    assert.strictEqual(phones.sonia.latest().you.score, 600);
  });
  await act(rTok, { action: 'next' });

  // The slow reveal. The test winds the clock on instead of waiting.
  await act(rTok, { action: 'startRound', round: 1 });
  await wait(100);
  const game = app.games.get(pin);
  check('a slow reveal starts hidden and worth a thousand', () => {
    const v = telly.latest();
    assert.strictEqual(v.round.kind, 'reveal');
    assert.deepStrictEqual(v.question.image, { id: photoId });
    assert.strictEqual(v.reveal.ms, 35000);
    assert.strictEqual(v.reveal.running, true);
    assert.strictEqual(v.reveal.worth, 1000);
    assert.ok(!JSON.stringify(v).includes('Grandad'));
    assert.strictEqual(remote.latest().secret.answerText, 'Grandad');
  });
  game.rv.since = Date.now() - 17500;
  await act(seats.dan, { action: 'buzz' });
  await wait(80);
  const half = telly.latest().reveal;
  check('a buzz stops the picture where it is, half way and worth 650', () => {
    assert.strictEqual(half.running, false);
    assert.ok(half.done >= 17500 && half.done < 18500, String(half.done));
    assert.strictEqual(half.worth, 650);
  });
  const heldWhileBuzzed = await act(rTok, { action: 'hold', on: false });
  await act(rTok, { action: 'judge', right: false });
  await wait(80);
  check('a wrong answer sets it clearing again', () => {
    assert.strictEqual(heldWhileBuzzed.status, 409);
    assert.strictEqual(telly.latest().reveal.running, true);
    assert.deepStrictEqual(telly.latest().buzz.out.length, 1);
  });
  await act(rTok, { action: 'hold', on: true });
  await wait(80);
  const held = telly.latest().reveal;
  await act(rTok, { action: 'hold', on: false });
  await wait(80);
  check('the host can hold the picture and let it carry on', () => {
    assert.strictEqual(held.running, false);
    assert.strictEqual(telly.latest().reveal.running, true);
  });
  game.rv.done = 30000; game.rv.since = Date.now();
  await act(seats.autumn, { action: 'buzz' });
  await act(rTok, { action: 'judge', right: true });
  await wait(80);
  check('a late right answer scores what the picture was worth by then', () => {
    assert.strictEqual(telly.latest().stage, 'reveal');
    assert.strictEqual(telly.latest().winner, 'Autumn');
    assert.strictEqual(phones.autumn.latest().you.score, 400);
    assert.strictEqual(phones.autumn.latest().answerText, 'Grandad');
  });
  await act(rTok, { action: 'next' });
  await wait(80);
  game.rv.since = Date.now() - 60000;
  await act(seats.dan, { action: 'buzz' });
  await act(rTok, { action: 'judge', right: true });
  await wait(80);
  check('a close-up reveal sends where to start, and a clear picture is still worth 300', () => {
    assert.deepStrictEqual(telly.latest().question.image, { id: photoId, fx: 'zoom', x: 0.3, y: 0.4, zoom: 5 });
    assert.strictEqual(telly.latest().reveal.done, 35000);
    assert.strictEqual(phones.dan.latest().you.score, 300);
  });
  telly.close(); remote.close();
  for (const id of Object.keys(phones)) phones[id].close();
  })();

  // --- timeline rounds: a card with a year, slotted into your own line -------
  await (async () => {
  const lineRounds = QUIZ.rounds.filter((r) => r.kind === 'timeline' && !r.cards);
  const films = lineRounds.find((r) => r.id === 'timeline-christmas-films');
  check('the built-in timeline rounds are whole, and not in date order', () => {
    assert.strictEqual(lineRounds.length, 3);
    for (const r of lineRounds) {
      assert.strictEqual(r.questions.length, 12);
      const years = r.questions.map((q) => q.year);
      for (const q of r.questions) {
        assert.ok(Number.isInteger(q.year) && q.year > 1900 && q.year < 2030, q.q);
        assert.deepStrictEqual(q.a, [String(q.year)]);
        assert.strictEqual(!!q.song, r.topic === 'music', q.q);
      }
      assert.notDeepStrictEqual(years, years.slice().sort((x, y) => x - y));
    }
  });
  check('everyone starts on the middle year of the round, tidied to a five', () => {
    assert.strictEqual(app.anchorFor(films), 1990);
    assert.strictEqual(app.anchorFor({ questions: [] }), 2000);
  });
  check('a card fits between its neighbours, and a tie goes either way', () => {
    const line = [1970, 1990, 1990, 2005];
    assert.strictEqual(app.fitsLine(line, 0, 1960), true);
    assert.strictEqual(app.fitsLine(line, 0, 1971), false);
    assert.strictEqual(app.fitsLine(line, 1, 1980), true);
    assert.strictEqual(app.fitsLine(line, 1, 1990), true);
    assert.strictEqual(app.fitsLine(line, 2, 1990), true);
    assert.strictEqual(app.fitsLine(line, 3, 1990), true);
    assert.strictEqual(app.fitsLine(line, 3, 1989), false);
    assert.strictEqual(app.fitsLine(line, 4, 2005), true);
    assert.strictEqual(app.fitsLine(line, 4, 2004), false);
  });
  check('your own timeline cards need a year and a name, and a song names itself', () => {
    const tidyBank = app.tidyBank;
    const ok = tidyBank({ rounds: [{ name: 'Us', kind: 'timeline', questions: [
      { q: 'We moved house', year: '2011', note: 'In the snow.' },
      { year: 1984, song: { title: 'Last Christmas', artist: 'Wham!', start: 20 } }
    ] }] });
    assert.strictEqual(ok.error, undefined);
    assert.deepStrictEqual(ok.bank.rounds[0].questions[0], { q: 'We moved house', year: 2011, a: ['2011'], c: 0, note: 'In the snow.' });
    assert.deepStrictEqual(ok.bank.rounds[0].questions[1], { q: 'Last Christmas, Wham!', year: 1984, a: ['1984'], c: 0, song: { title: 'Last Christmas', artist: 'Wham!', start: 20 } });
    assert.match(tidyBank({ rounds: [{ kind: 'timeline', questions: [{ q: 'When?' }] }] }).error, /needs its year/);
    assert.match(tidyBank({ rounds: [{ kind: 'timeline', questions: [{ q: 'When?', year: 12 }] }] }).error, /needs its year/);
    assert.match(tidyBank({ rounds: [{ kind: 'timeline', questions: [{ year: 1999 }] }] }).error, /say what it is/);
  });

  const g = await post('/api/host', { type: 'film', pace: 'normal' }, rachelAgain);
  const pin = g.body.pin, hTok = g.body.token;
  const seats = { dan: (await post('/api/join', { pin }, dan)).body.token, sonia: (await post('/api/join', { pin }, sonia)).body.token };
  const rTok = (await post('/api/remote', { pin }, rachelAgain)).body.token;
  const telly = stream(pin, hTok), remote = stream(pin, rTok);
  const phones = { dan: stream(pin, seats.dan), sonia: stream(pin, seats.sonia) };
  const act = (token, body) => post('/api/action', Object.assign({ pin, token }, body));
  const lineFor = (name) => telly.latest().line.players.find((p) => p.name === name);
  await wait(120);
  const index = telly.latest().rounds.find((r) => r.id === 'timeline-christmas-films').index;
  await act(hTok, { action: 'startRound', round: index });
  await wait(100);
  check('a card goes up with no year, and everyone on the same starting year', () => {
    const v = telly.latest();
    assert.strictEqual(v.round.kind, 'timeline');
    assert.strictEqual(v.round.hosted, false);
    assert.strictEqual(v.question.text, 'Home Alone');
    assert.deepStrictEqual(v.question.options, []);
    assert.ok(v.deadline);
    assert.strictEqual(v.line.anchor, 1990);
    assert.strictEqual(v.line.year, undefined);
    assert.strictEqual(v.answerText, undefined);
    assert.deepStrictEqual(v.line.players.map((p) => p.years), [[1990], [1990]]);
    assert.strictEqual(v.line.players[0].ok, undefined);
  });
  check('a phone gets its own line and its gaps, and no word of the card', () => {
    const v = phones.dan.latest();
    assert.strictEqual(v.optionCount, 2);
    assert.deepStrictEqual(v.line, { anchor: 1990, years: [1990] });
    assert.ok(!JSON.stringify(v).includes('Home Alone'));
  });
  check('the host remote is shown the year', () => assert.strictEqual(remote.latest().secret.answerText, '1990'));
  const offLine = await act(seats.dan, { action: 'answer', choice: 2 });
  check('a gap that is not on your line is refused', () => {
    assert.strictEqual(offLine.status, 409);
    assert.match(offLine.body.error, /not a gap on your line/);
  });
  // Home Alone is 1990 and so is the starting year: either side is right.
  await act(seats.dan, { action: 'answer', choice: 0 });
  await act(seats.sonia, { action: 'answer', choice: 1 });
  await wait(500);
  check('the same year as a card on your line fits either side of it', () => {
    const v = telly.latest();
    assert.strictEqual(v.stage, 'reveal');
    assert.strictEqual(v.line.year, 1990);
    assert.strictEqual(v.answerText, '1990');
    assert.deepStrictEqual(lineFor('Dan'), { id: lineFor('Dan').id, name: 'Dan', years: [1990, 1990], at: 0, ok: true });
    assert.deepStrictEqual(lineFor('Sonia').years, [1990, 1990]);
    assert.strictEqual(lineFor('Sonia').at, 1);
  });
  check('the phone is told how it went, and what the card was', () => {
    const v = phones.dan.latest();
    assert.strictEqual(v.correct, true);
    assert.deepStrictEqual(v.line, { anchor: 1990, years: [1990, 1990], year: 1990, text: 'Home Alone', at: 0 });
    assert.ok(v.you.last.points >= 500 && v.you.last.points <= 1000);
    assert.strictEqual(v.you.last.cards, 2);
  });
  const danAfterOne = phones.dan.latest().you.score;

  // It's a Wonderful Life, 1946: Dan puts it first, Sonia puts it last.
  await act(hTok, { action: 'next' });
  await wait(100);
  check('a longer line has more gaps', () => assert.strictEqual(phones.dan.latest().optionCount, 3));
  await act(seats.dan, { action: 'answer', choice: 0 });
  await act(seats.sonia, { action: 'answer', choice: 2 });
  await wait(500);
  check('a card in the right gap joins the line and is worth more on a longer line', () => {
    assert.deepStrictEqual(lineFor('Dan').years, [1946, 1990, 1990]);
    assert.strictEqual(lineFor('Dan').at, 0);
    const got = phones.dan.latest().you.score - danAfterOne;
    assert.ok(got >= 600 && got <= 1100, String(got));
  });
  check('a card in the wrong gap is lost, and so is the streak', () => {
    assert.deepStrictEqual(lineFor('Sonia').years, [1990, 1990]);
    assert.strictEqual(lineFor('Sonia').ok, false);
    assert.strictEqual(lineFor('Sonia').at, null);
    const v = phones.sonia.latest();
    assert.strictEqual(v.correct, false);
    assert.strictEqual(v.line.year, 1946);
    assert.strictEqual(v.you.last.points, 0);
    assert.strictEqual(v.you.last.streak, 0);
  });

  // Elf, 2003: Dan puts it last. Sonia does not answer, and the host moves on.
  await act(hTok, { action: 'next' });
  await wait(100);
  await act(seats.dan, { action: 'answer', choice: 3 });
  await wait(60);
  await act(rTok, { action: 'next' });
  await wait(100);
  check('nobody is made to place a card', () => {
    assert.strictEqual(telly.latest().stage, 'reveal');
    assert.deepStrictEqual(lineFor('Dan').years, [1946, 1990, 1990, 2003]);
    assert.strictEqual(lineFor('Sonia').ok, null);
    assert.strictEqual(phones.sonia.latest().you.last.missed, true);
    assert.strictEqual(phones.dan.latest().you.last.cards, 4);
  });
  await act(hTok, { action: 'menu' });
  await act(hTok, { action: 'startRound', round: index });
  await wait(100);
  check('playing the round again starts everyone’s line afresh', () =>
    assert.deepStrictEqual(telly.latest().line.players.map((p) => p.years), [[1990], [1990]]));
  telly.close(); remote.close(); phones.dan.close(); phones.sonia.close();
  })();

  // --- the card game: a timeline round in turns, with cards to win ----------
  await (async () => {
  const deck = QUIZ.rounds.find((r) => r.id === 'cards-films');
  check('the card games are big decks, flagged as card games, with years on every card', () => {
    const games = QUIZ.rounds.filter((r) => r.cards);
    assert.deepStrictEqual(games.map((r) => r.id), ['cards-songs', 'cards-films']);
    for (const r of games) {
      assert.strictEqual(r.kind, 'timeline');
      assert.strictEqual(r.target, 5);
      assert.strictEqual(r.questions.length, 40);
      assert.strictEqual(new Set(r.questions.map((q) => q.q)).size, 40);
      for (const q of r.questions) {
        assert.ok(Number.isInteger(q.year) && q.year > 1900 && q.year < 2030, q.q);
        assert.strictEqual(!!q.song, r.topic === 'music', q.q);
      }
    }
  });
  check('your own timeline round can be a card game, and only a timeline round', () => {
    const cards = [{ q: 'We moved house', year: 2011 }, { q: 'The wedding', year: 2003 }];
    const made = app.tidyBank({ rounds: [
      { name: 'Us', kind: 'timeline', cards: true, target: 3, questions: cards },
      { name: 'Us again', kind: 'timeline', cards: true, target: 4, questions: cards },
      { name: 'Plain', kind: 'timeline', questions: cards },
      { name: 'Quiz', kind: 'quiz', cards: true, questions: [{ q: 'Which?', a: ['A', 'B'], c: 0 }] }
    ] }).bank.rounds;
    assert.strictEqual(made[0].cards, true);
    assert.strictEqual(made[0].target, 3);
    assert.strictEqual(made[1].target, app.CARDS.target, 'an odd target falls back to five');
    assert.strictEqual(made[2].cards, undefined);
    assert.strictEqual(made[3].cards, undefined);
  });
  check('the target shrinks when the deck is too small for everyone to reach it', () => {
    const players = (n) => ({ players: { size: n } });
    assert.strictEqual(app.cardsTarget(players(2), deck), 5);
    assert.strictEqual(app.cardsTarget(players(6), deck), 5);
    assert.strictEqual(app.cardsTarget(players(4), { target: 7, questions: Array(20) }), 4);
    assert.strictEqual(app.cardsTarget(players(6), { target: 5, questions: Array(12) }), 2);
    assert.strictEqual(app.cardsTarget(players(3), { target: 3, questions: Array(30) }), 3);
  });
  check('QuizzBot-Tom leaves the card games to a host', () => {
    const made = app.tomConfig({ id: 'dan' }, { type: 'film' });
    assert.ok(made.config.rounds.length > 0);
    assert.ok(made.config.rounds.every((r) => !r.cards));
  });

  const g = await post('/api/host', { type: 'film', pace: 'normal' }, rachelAgain);
  const pin = g.body.pin, hTok = g.body.token;
  const seats = { dan: (await post('/api/join', { pin }, dan)).body.token, sonia: (await post('/api/join', { pin }, sonia)).body.token };
  const rTok = (await post('/api/remote', { pin }, rachelAgain)).body.token;
  const telly = stream(pin, hTok), remote = stream(pin, rTok);
  const phones = { dan: stream(pin, seats.dan), sonia: stream(pin, seats.sonia) };
  const act = (token, body) => post('/api/action', Object.assign({ pin, token }, body));
  const lineFor = (name) => telly.latest().line.players.find((p) => p.name === name);
  await wait(120);
  const listed = telly.latest().rounds.find((r) => r.id === 'cards-films');
  check('the lobby lists it as a card game with its whole deck', () => {
    assert.strictEqual(listed.cards, true);
    assert.strictEqual(listed.questions, 40);
    assert.strictEqual(telly.latest().rounds.find((r) => r.id === 'timeline-christmas-films').cards, false);
  });
  await act(hTok, { action: 'startRound', round: listed.index });
  await wait(100);
  // The deck runs in date order here: Snow White, 1937, is the first card.
  check('the first card is one player’s turn, and everyone starts on the same year', () => {
    const v = telly.latest();
    assert.strictEqual(v.round.cards, true);
    assert.strictEqual(v.question.text, 'Snow White and the Seven Dwarfs');
    assert.strictEqual(v.line.anchor, 1985);
    assert.deepStrictEqual(v.cards.turn.name, 'Dan');
    assert.strictEqual(v.cards.phase, 'place');
    assert.strictEqual(v.cards.target, 5);
    assert.strictEqual(v.cards.winners, null);
    assert.strictEqual(lineFor('Dan').turn, true);
    assert.strictEqual(lineFor('Sonia').turn, false);
    assert.strictEqual(lineFor('Dan').cards, 0);
  });
  check('only the player whose turn it is has gaps to tap, and nobody’s phone names the card', () => {
    const mine = phones.dan.latest(), theirs = phones.sonia.latest();
    assert.strictEqual(mine.cards.yourTurn, true);
    assert.strictEqual(mine.optionCount, 2);
    assert.strictEqual(theirs.cards.yourTurn, false);
    assert.strictEqual(theirs.optionCount, 0);
    assert.deepStrictEqual(theirs.cards.hand, []);
    assert.ok(!JSON.stringify(mine).includes('Snow White') && !JSON.stringify(theirs).includes('Snow White'));
  });
  const outOfTurn = await act(seats.sonia, { action: 'answer', choice: 0 });
  const earlyCall = await act(seats.sonia, { action: 'call', right: true });
  check('placing out of turn, and calling before the card is down, are refused', () => {
    assert.strictEqual(outOfTurn.status, 409);
    assert.match(outOfTurn.body.error, /Dan’s turn/);
    assert.strictEqual(earlyCall.status, 409);
    assert.match(earlyCall.body.error, /nothing to call/);
  });
  const offLine = await act(seats.dan, { action: 'answer', choice: 2 });
  check('a gap that is not on the line is still refused', () => assert.strictEqual(offLine.status, 409));
  await act(seats.dan, { action: 'answer', choice: 0 });
  await wait(100);
  check('once the card is down, everyone sees where it went and the others are asked to call it', () => {
    const v = telly.latest(), theirs = phones.sonia.latest();
    assert.strictEqual(v.stage, 'question');
    assert.strictEqual(v.cards.phase, 'call');
    assert.deepStrictEqual(v.cards.their, { years: [1985], slot: 0 });
    assert.strictEqual(v.cards.callers, 1);
    assert.strictEqual(v.cards.called, 0);
    assert.strictEqual(lineFor('Dan').pending, 0);
    assert.strictEqual(v.limitMs, app.CARDS.callMs);
    assert.strictEqual(v.line.year, undefined);
    assert.deepStrictEqual(theirs.cards.their, { years: [1985], slot: 0 });
    assert.strictEqual(theirs.cards.youCalled, null);
    assert.strictEqual(theirs.limitMs, app.CARDS.callMs);
  });
  const again = await act(seats.dan, { action: 'answer', choice: 1 });
  const ownCard = await act(seats.dan, { action: 'call', right: true });
  const vague = await act(seats.sonia, { action: 'call' });
  const called = await act(seats.sonia, { action: 'call', right: true });
  const twice = await act(seats.sonia, { action: 'call', right: false });
  check('one placing, one call each, and not on your own card', () => {
    assert.strictEqual(again.status, 409);
    assert.match(ownCard.body.error, /your own card/);
    assert.match(vague.body.error, /Right or wrong/);
    assert.strictEqual(called.status, 200);
    assert.match(twice.body.error, /already called/);
  });
  await wait(500);
  check('in the right gap the card is won, and a good call earns a little', () => {
    const v = telly.latest(), mine = phones.dan.latest(), theirs = phones.sonia.latest();
    assert.strictEqual(v.stage, 'reveal');
    assert.strictEqual(v.line.year, 1937);
    assert.strictEqual(v.cards.ok, true);
    assert.strictEqual(v.cards.placed, true);
    assert.deepStrictEqual(v.cards.said, { right: 1, wrong: 0 });
    assert.deepStrictEqual(lineFor('Dan').years, [1937, 1985]);
    assert.strictEqual(lineFor('Dan').ok, true);
    assert.strictEqual(lineFor('Dan').cards, 1);
    assert.strictEqual(lineFor('Sonia').ok, null);
    assert.strictEqual(mine.correct, true);
    assert.strictEqual(mine.you.last.cards, 1);
    assert.ok(mine.you.last.points >= 500 && mine.you.last.points <= 1000);
    assert.deepStrictEqual(mine.cards.hand, [{ year: 1937, text: 'Snow White and the Seven Dwarfs' }]);
    assert.strictEqual(theirs.correct, true);
    assert.strictEqual(theirs.you.last.points, app.CARDS.call);
    assert.strictEqual(theirs.you.last.called, true);
    assert.strictEqual(theirs.you.score, app.CARDS.call);
    assert.deepStrictEqual(theirs.cards.hand, []);
    assert.strictEqual(theirs.line.text, 'Snow White and the Seven Dwarfs');
  });

  // The Wizard of Oz, 1939: Sonia's turn. She puts it after 1985, and Dan says so.
  await act(hTok, { action: 'next' });
  await wait(100);
  check('the turn passes to the next player', () => {
    assert.strictEqual(telly.latest().cards.turn.name, 'Sonia');
    assert.strictEqual(phones.sonia.latest().cards.yourTurn, true);
    assert.strictEqual(phones.dan.latest().optionCount, 0);
  });
  await act(seats.sonia, { action: 'answer', choice: 1 });
  await act(seats.dan, { action: 'call', right: false });
  await wait(500);
  check('in the wrong gap the card is lost, and calling it wrong was the good call', () => {
    const v = telly.latest(), theirs = phones.sonia.latest(), mine = phones.dan.latest();
    assert.strictEqual(v.cards.ok, false);
    assert.deepStrictEqual(lineFor('Sonia').years, [1985]);
    assert.strictEqual(lineFor('Sonia').ok, false);
    assert.strictEqual(theirs.correct, false);
    assert.strictEqual(theirs.you.last.points, 0);
    assert.deepStrictEqual(theirs.cards.hand, []);
    assert.strictEqual(mine.correct, true);
    assert.strictEqual(mine.you.last.points, app.CARDS.call);
  });

  // Casablanca, 1942: Dan's again. Nobody calls it, and the wait runs out.
  const usual = app.CARDS.callMs;
  app.CARDS.callMs = 250;
  await act(hTok, { action: 'next' });
  await wait(100);
  await act(seats.dan, { action: 'answer', choice: 1 });
  await wait(900);
  app.CARDS.callMs = usual;
  check('the year is shown when the time to call runs out, and not calling costs nothing', () => {
    const v = telly.latest(), theirs = phones.sonia.latest();
    assert.strictEqual(v.stage, 'reveal');
    assert.deepStrictEqual(lineFor('Dan').years, [1937, 1942, 1985]);
    assert.deepStrictEqual(v.cards.said, { right: 0, wrong: 0 });
    assert.strictEqual(theirs.you.last.missed, true);
    assert.strictEqual(theirs.you.last.points, 0);
    assert.strictEqual(theirs.you.score, app.CARDS.call);
  });

  // It's a Wonderful Life, 1946: Sonia never places it, and the host shows the year.
  await act(hTok, { action: 'next' });
  await wait(100);
  await act(hTok, { action: 'next' });
  await wait(100);
  check('a card nobody put down is lost', () => {
    const v = telly.latest();
    assert.strictEqual(v.stage, 'reveal');
    assert.strictEqual(v.cards.placed, false);
    assert.strictEqual(v.cards.ok, false);
    assert.deepStrictEqual(lineFor('Sonia').years, [1985]);
    assert.strictEqual(phones.sonia.latest().you.last.missed, true);
    assert.strictEqual(phones.dan.latest().you.last.points, 0);
  });

  // Dan lands the next three of his, Sonia two of hers.
  const turn = async (who, other, slot) => {
    await act(hTok, { action: 'next' });
    await wait(80);
    await act(seats[who], { action: 'answer', choice: slot });
    await act(seats[other], { action: 'call', right: true });
    await wait(450);
  };
  await turn('dan', 'sonia', 2);      // 1952
  await turn('sonia', 'dan', 0);      // 1960
  await turn('dan', 'sonia', 3);      // 1962
  check('no winner yet with four cards, and the remote says the next card', () => {
    assert.strictEqual(telly.latest().cards.winners, null);
    assert.strictEqual(lineFor('Dan').cards, 4);
    assert.strictEqual(lineFor('Sonia').cards, 1);
    assert.deepStrictEqual(phones.sonia.latest().cards.hand, [{ year: 1960, text: 'Psycho' }]);
  });
  await turn('sonia', 'dan', 1);      // 1964
  const before = phones.dan.latest().you.score;
  await turn('dan', 'sonia', 4);      // 1965
  check('the fifth card wins the round, with a prize', () => {
    const v = telly.latest(), mine = phones.dan.latest();
    assert.deepStrictEqual(v.cards.winners, ['Dan']);
    assert.strictEqual(v.cards.ranOut, false);
    assert.strictEqual(lineFor('Dan').won, true);
    assert.strictEqual(lineFor('Dan').cards, 5);
    assert.strictEqual(mine.cards.youWon, true);
    assert.strictEqual(mine.you.last.won, true);
    assert.ok(mine.you.score - before >= app.CARDS.win + 500);
    assert.strictEqual(mine.cards.hand.length, 5);
    assert.deepStrictEqual(mine.cards.hand.map((c) => c.year), [1937, 1942, 1952, 1962, 1965]);
    assert.strictEqual(phones.sonia.latest().cards.youWon, false);
    assert.deepStrictEqual(phones.sonia.latest().cards.winners, ['Dan']);
  });
  await act(hTok, { action: 'next' });
  await wait(100);
  check('the round ends there, with most of the deck unplayed', () => {
    const v = telly.latest();
    assert.ok(v.stage === 'roundend' || v.stage === 'final', v.stage);
    assert.strictEqual(v.rounds.find((r) => r.id === 'cards-films').played, true);
  });
  telly.close(); remote.close(); phones.dan.close(); phones.sonia.close();

  // A deck of three, 1937, 1939 and 1942, so everyone starts on 1940. It runs
  // out before anyone has enough.
  const g2 = await post('/api/host', { type: 'film', pace: 'normal' }, rachelAgain);
  const pin2 = g2.body.pin, hTok2 = g2.body.token;
  const seats2 = { dan: (await post('/api/join', { pin: pin2 }, dan)).body.token, sonia: (await post('/api/join', { pin: pin2 }, sonia)).body.token };
  const telly2 = stream(pin2, hTok2);
  const act2 = (token, body) => post('/api/action', Object.assign({ pin: pin2, token }, body));
  await wait(120);
  const short = app.games.get(pin2);
  const at = short.rounds.findIndex((r) => r.id === 'cards-films');
  short.rounds[at] = Object.assign({}, short.rounds[at], { questions: short.rounds[at].questions.slice(0, 3) });
  await act2(hTok2, { action: 'startRound', round: at });
  await wait(100);
  check('a short deck asks for fewer cards', () => assert.strictEqual(telly2.latest().cards.target, 2));
  const go = async (who, other, slot) => {
    await act2(seats2[who], { action: 'answer', choice: slot });
    await act2(seats2[other], { action: 'call', right: true });
    await wait(450);
  };
  await go('dan', 'sonia', 0);
  await act2(hTok2, { action: 'next' }); await wait(80);
  await go('sonia', 'dan', 0);
  await act2(hTok2, { action: 'next' }); await wait(80);
  await go('dan', 'sonia', 0);          // 1942 before 1937: wrong
  check('out of cards, whoever has most wins, and a tie is shared', () => {
    const v = telly2.latest();
    assert.strictEqual(v.stage, 'reveal');
    assert.strictEqual(v.cards.ranOut, true);
    assert.deepStrictEqual(v.cards.winners.slice().sort(), ['Dan', 'Sonia']);
    assert.ok(v.line.players.every((p) => p.won && p.cards === 1));
  });
  await act2(hTok2, { action: 'next' });
  await wait(100);
  check('and the round is over', () => assert.ok(['roundend', 'final'].includes(telly2.latest().stage)));
  telly2.close();
  })();

  // --- tips and tricks: one list, for a page, the telly and the phones ------
  await (async () => {
  const tips = require('../public/tips.js');
  const tipsPage = await get('/tips');
  check('anyone can open the tips page', () => {
    assert.strictEqual(tipsPage.status, 200);
    assert.ok(/How to play/.test(tipsPage.raw));
    assert.ok(/src="\/tips\.js"/.test(tipsPage.raw));
  });
  const tipsHome = await get('/');
  check('the home page links to the tips', () => assert.ok(/href="\/tips"/.test(tipsHome.raw)));
  check('every subject has a name, a lead and at least three tips', () => {
    assert.ok(tips.sections.length >= 8);
    const ids = new Set();
    for (const s of tips.sections) {
      assert.ok(/^[a-z]+$/.test(s.id) && !ids.has(s.id), s.id);
      ids.add(s.id);
      assert.ok(s.title && s.lead && s.tips.length >= 3, s.id);
      for (const tip of s.tips) assert.strictEqual(tip.length, 2);
    }
  });
  check('tips are short, and spell the name the new way', () => {
    const all = [];
    for (const s of tips.sections) { all.push(s.title, s.lead); for (const tip of s.tips) all.push(tip[0], tip[1]); }
    for (const text of all) {
      assert.ok(typeof text === 'string' && text.length >= 3 && text.length < 220, text);
      assert.ok(!/[—–]|Quizmass\b/.test(text), text);
    }
    for (const list of [tips.telly, tips.phone]) {
      assert.ok(list.length >= 5);
      for (const text of list) assert.ok(text.length < 110 && !/[—–]/.test(text), text);
    }
  });
  const tipsHost = await get('/host'), tipsPlay = await get('/play');
  check('the telly lobby and the phones take turns through the short tips', () => {
    assert.ok(/data-tips="telly"/.test(tipsHost.raw) && /src="\/tips\.js"/.test(tipsHost.raw));
    assert.ok(/data-tips/.test(tipsPlay.raw) && /src="\/tips\.js"/.test(tipsPlay.raw));
  });
  check('the tips agree with the scoring', () => {
    assert.strictEqual(app.BASE_POINTS, 500);
    assert.strictEqual(app.SPEED_POINTS, 500);
    assert.strictEqual(app.PACES.relaxed.question, 35);
    assert.strictEqual(app.PACES.normal.question, 25);
    assert.strictEqual(app.PACES.quick.question, 15);
    assert.deepStrictEqual(app.INTRO_STEPS.map((s) => s.points), [1000, 800, 600, 400, 200]);
    assert.deepStrictEqual([app.REVEAL_TOP, app.REVEAL_FLOOR, app.LINE_BONUS], [1000, 300, 100]);
    assert.deepStrictEqual([app.CLOSEST_POINTS, app.CLOSEST_EXACT], [[1000, 600, 300], 250]);
    assert.deepStrictEqual([app.LIKELY_POINTS, app.BLUFF_TRUTH, app.BLUFF_FOOL, app.SANTA_POINTS, app.WAGER_FLOOR], [500, 1000, 500, 1000, 500]);
    assert.deepStrictEqual([app.CARDS.target, app.CARDS.call, app.CARDS.win, app.CARDS.callMs], [5, 150, 1000, 10000]);
  });
  })();

  // --- icons: a picture for every kind of round, subject and game ----------
  await (async () => {
  const icons = require('../public/icons.js');
  const tips = require('../public/tips.js');
  check('every kind of round, subject and game has its own drawing', () => {
    const kinds = new Set(app.QUIZ.rounds.map((r) => r.kind).concat(['quiz', 'song', 'lyric', 'video', 'photo', 'hair', 'buzz', 'survey', 'intro', 'reveal', 'timeline', 'tune']));
    for (const kind of kinds) assert.ok(icons.ICONS[icons.KIND[kind]], kind);
    for (const topic of ['music', 'film', 'food', 'nature', 'history', 'geography', 'mixed']) assert.ok(icons.ICONS[icons.TOPIC[topic]], topic);
    for (const t of app.GAME_TYPES) assert.ok(icons.ICONS[icons.GAME[t.id]], t.id);
    for (const s of tips.sections) assert.ok(icons.ICONS[s.icon], s.id);
    // No two kinds of round share a picture.
    const used = Object.keys(icons.KIND).map((k) => icons.KIND[k]);
    assert.strictEqual(new Set(used).size, used.length);
  });
  check('an ordinary round shows its subject, any other its style', () => {
    assert.strictEqual(icons.forRound('quiz', 'film'), 'clapper');
    assert.strictEqual(icons.forRound('buzz', 'film'), 'buzzer');
    assert.strictEqual(icons.forRound('timeline', 'music'), 'timeline');
    assert.strictEqual(icons.forRound(undefined, undefined), 'quiz');
  });
  check('the drawings are plain shapes, hidden from screen readers', () => {
    for (const name of Object.keys(icons.ICONS)) {
      const svg = icons.markup(name);
      assert.ok(/^<svg class="ico" viewBox="0 0 24 24"[^>]*aria-hidden="true"/.test(svg), name);
      assert.ok(!/<script|href|on[a-z]+=|<text/i.test(svg), name);
    }
  });
  const pages = await Promise.all(['/', '/host', '/play', '/remote', '/tips'].map((p) => get(p)));
  check('every game page loads the icons', () => {
    for (const page of pages) assert.ok(/src="\/icons\.js"/.test(page.raw));
    assert.ok((pages[0].raw.match(/data-icon="/g) || []).length >= 5);
  });
  const iconFile = await get('/icons.js');
  check('the icon file is served', () => assert.strictEqual(iconFile.status, 200));
  })();

  // --- famous faces: people to suggest, and a free photo from Wikipedia -----
  await (async () => {
  const famous = require('../public/famous.js');
  check('the suggested people are sorted into kinds, with nobody twice', () => {
    const seen = new Set();
    assert.ok(famous.GROUPS.length >= 3);
    for (const g of famous.GROUPS) {
      assert.ok(g.id && g.name && g.people.length >= 10, g.id);
      for (const [name, sex] of g.people) {
        assert.ok(name.length > 2 && name.length < 40 && !seen.has(name), name);
        assert.ok(sex === 'm' || sex === 'f', name);
        seen.add(name);
      }
    }
  });
  check('everyone suggested has three believable wrong answers', () => {
    for (const g of famous.GROUPS) for (const [name, sex] of g.people) {
      const others = famous.decoys(name);
      assert.strictEqual(others.length, 3, name);
      assert.strictEqual(new Set(others.concat(name)).size, 4, name);
      for (const other of others) {
        const e = famous.entry(other);
        assert.strictEqual(e.group.id, g.id);
        assert.strictEqual(e.person[1], sex);
      }
    }
    assert.deepStrictEqual(famous.decoys('Somebody Unknown'), []);
  });
  check('lookups ask Wikipedia only for photos that are free to reuse', () => {
    const exact = new URL(famous.lookupUrl('Kylie Minogue', true));
    assert.strictEqual(exact.origin + exact.pathname, 'https://en.wikipedia.org/w/api.php');
    assert.strictEqual(exact.searchParams.get('pilicense'), 'free');
    assert.strictEqual(exact.searchParams.get('titles'), 'Kylie Minogue');
    assert.strictEqual(exact.searchParams.get('origin'), '*');
    const search = new URL(famous.lookupUrl('kylie', false));
    assert.strictEqual(search.searchParams.get('gsrsearch'), 'kylie');
    assert.strictEqual(search.searchParams.get('pilicense'), 'free');
    assert.strictEqual(new URL(famous.creditUrl('A b.jpg')).searchParams.get('titles'), 'File:A b.jpg');
  });
  check('a lookup with no free photo, or one from somewhere else, is turned down', () => {
    const page = { title: 'Kylie Minogue', description: 'Australian singer', pageimage: 'K.jpg',
      thumbnail: { source: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/K.jpg/960px-K.jpg' } };
    assert.deepStrictEqual(famous.readLookup({ query: { pages: [page] } }),
      { name: 'Kylie Minogue', about: 'Australian singer', thumb: page.thumbnail.source, file: 'K.jpg' });
    assert.strictEqual(famous.readLookup({ query: { pages: [{ title: 'X', missing: true }] } }), null);
    assert.strictEqual(famous.readLookup({ query: { pages: [{ title: 'X' }] } }), null);
    assert.strictEqual(famous.readLookup({}), null);
    assert.strictEqual(famous.readLookup({ query: { pages: [Object.assign({}, page, { thumbnail: { source: 'https://evil.example/K.jpg' } })] } }), null);
    // Wikimedia's newer address for the same pictures, and look-alikes of it.
    const moved = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/K.jpg/960px-K.jpg?utm_source=en.wikipedia.org';
    assert.strictEqual(famous.readLookup({ query: { pages: [Object.assign({}, page, { thumbnail: { source: moved } })] } }).thumb, moved);
    for (const bad of ['https://wikimedia.org.evil.example/K.jpg', 'https://evilwikimedia.org/K.jpg', 'http://upload.wikimedia.org/K.jpg', 'https://evil.example/?https://upload.wikimedia.org/K.jpg']) {
      assert.strictEqual(famous.readLookup({ query: { pages: [Object.assign({}, page, { thumbnail: { source: bad } })] } }), null, bad);
    }
  });
  check('the credit names the photographer and the licence, as plain words', () => {
    const meta = (artist, licence) => ({ query: { pages: [{ imageinfo: [{ extmetadata: { Artist: { value: artist }, LicenseShortName: { value: licence } } }] }] } });
    assert.strictEqual(famous.readCredit(meta('<a href="//commons.wikimedia.org/wiki/User:Raph_PH">Raph_PH</a>', 'CC BY 2.0')),
      'Photo: Raph_PH, CC BY 2.0, via Wikimedia Commons');
    assert.strictEqual(famous.readCredit(meta('<img src=x onerror=alert(1)>Sam &amp; Jo', 'CC BY-SA 4.0')), 'Photo: Sam & Jo, CC BY-SA 4.0, via Wikimedia Commons');
    assert.strictEqual(famous.readCredit({}), 'Photo: via Wikimedia Commons');
    assert.ok(famous.readCredit(meta('x'.repeat(500), 'y'.repeat(500))).length <= 130);
  });
  const famousHost = await get('/host');
  check('the editor loads the famous faces', () => assert.ok(/src="\/famous\.js"/.test(famousHost.raw) && /id="btn-f-find"/.test(famousHost.raw)));
  })();

  // --- open on my phone: a short-lived code from a signed-in screen ----------
  await (async () => {
  const nobody = await post('/api/handoff', { to: '/santa' });
  check('a stranger cannot make a code', () => assert.strictEqual(nobody.status, 401));
  const made = await post('/api/handoff', { to: '/santa' }, sonia);
  check('a signed-in screen gets a code that lasts a few minutes', () => {
    assert.strictEqual(made.status, 200);
    assert.match(made.body.code, /^[A-Za-z0-9_-]{8,20}$/);
    assert.strictEqual(made.body.expiresIn, 180000);
  });
  const qr = await get('/api/handoff/' + made.body.code + '/qr', sonia);
  const notMine = await get('/api/handoff/' + made.body.code + '/qr', autumn);
  check('only that person is shown its QR code', () => {
    assert.strictEqual(qr.status, 200);
    assert.ok(qr.raw.includes('<svg'));
    assert.strictEqual(notMine.status, 404);
  });
  const scanned = await get('/go/' + made.body.code);
  const phone = cookieFrom(scanned);
  const phoneMe = await get('/api/me', phone);
  check('the phone that scans it is signed in as them, on the same page', () => {
    assert.strictEqual(scanned.status, 303);
    assert.strictEqual(scanned.headers.location, '/santa');
    assert.strictEqual(phoneMe.body.you.name, 'Sonia');
  });
  const elsewhere = await post('/api/handoff', { to: 'https://example.com/' }, sonia);
  const game = await post('/api/handoff', { to: '/play?pin=1234' }, sonia);
  check('a code only ever leads to one of Quizzmass’s own pages', () => {
    assert.strictEqual((app.handoffs.get(elsewhere.body.code) || {}).to, '/');
    assert.strictEqual((app.handoffs.get(game.body.code) || {}).to, '/play?pin=1234');
  });
  // The telly's lobby has a code to scan, straight into the game.
  const lobby = await post('/api/host', { type: 'christmas' }, isla);
  const lobbyQr = await get('/api/game/' + lobby.body.pin + '/qr');
  const noGameQr = await get('/api/game/0000/qr');
  const playerScan = await get('/join/' + lobby.body.pin, sonia);
  const hostScan = await get('/join/' + lobby.body.pin, isla);
  const strangerScan = await get('/join/' + lobby.body.pin);
  const goneScan = await get('/join/0000', sonia);
  check('scanning the lobby takes a player to the game and the host to the remote', () => {
    assert.strictEqual(lobbyQr.status, 200);
    assert.ok(lobbyQr.raw.includes('<svg'));
    assert.strictEqual(noGameQr.status, 404);
    assert.strictEqual(playerScan.headers.location, '/play?pin=' + lobby.body.pin);
    assert.strictEqual(hostScan.headers.location, '/remote?pin=' + lobby.body.pin);
  });
  check('a phone that is not signed in, or a game that has gone, is told so', () => {
    assert.ok(decodeURIComponent(strangerScan.headers.location).includes('Tap your name below'));
    assert.ok(strangerScan.headers.location.endsWith('&next=' + encodeURIComponent('/join/' + lobby.body.pin)));
    assert.strictEqual(strangerScan.headers['set-cookie'], undefined);
    assert.ok(decodeURIComponent(goneScan.headers.location).includes('That game has ended.'));
  });

  app.handoffs.get(made.body.code).created -= 181000;
  const late = await get('/go/' + made.body.code);
  const madeUp = await get('/go/abcdefgh1234');
  check('an old or made-up code signs nobody in', () => {
    assert.strictEqual(late.headers.location, '/?link=expired');
    assert.strictEqual(late.headers['set-cookie'], undefined);
    assert.strictEqual(madeUp.headers.location, '/?link=expired');
  });
  })();

  // --- Secret Santa ---------------------------------------------------------
  const before = await post('/api/santa/open', {}, sonia);
  check('nothing to open before the draw', () => assert.strictEqual(before.status, 409));
  const soniaDraws = await post('/api/santa/draw', {}, sonia);
  check('only Dan can run the draw', () => assert.strictEqual(soniaDraws.status, 403));
  const settings = await post('/api/santa/settings', { budget: '£20', date: 'Christmas Day', note: 'Something homemade gets bonus points.', pairs: [['isla', 'rachel'], ['dan', 'nobody']] }, dan);
  check('the budget and the pairs kept apart are saved', () => {
    assert.strictEqual(settings.body.budget, '£20');
    assert.deepStrictEqual(settings.body.pairs, [['isla', 'rachel']]);
  });
  const drawn = await post('/api/santa/draw', {}, dan);
  check('Dan draws the names', () => {
    assert.strictEqual(drawn.status, 200);
    assert.strictEqual(drawn.body.drawn, true);
  });
  check('Dan is never shown who got who', () => {
    assert.strictEqual(drawn.body.matches, undefined);
    assert.ok(!JSON.stringify(drawn.body).includes('matches'));
    assert.deepStrictEqual(Object.keys(drawn.body.people[0]), ['id', 'name']);
  });
  const twiceDrawn = await post('/api/santa/draw', {}, dan);
  check('the names are drawn once', () => assert.strictEqual(twiceDrawn.status, 409));

  const got = {};
  for (const [id, cookie] of [['dan', dan], ['sonia', sonia], ['autumn', autumn], ['isla', isla], ['rachel', rachelAgain]]) {
    const res = await post('/api/santa/open', {}, cookie);
    got[id] = res.body.name;
  }
  check('everyone gets someone, and nobody gets themselves', () => {
    const names = { dan: 'Dan', sonia: 'Sonia', autumn: 'Autumn', isla: 'Isla', rachel: 'Rachel' };
    assert.strictEqual(new Set(Object.values(got)).size, 5);
    for (const id of Object.keys(got)) assert.notStrictEqual(got[id], names[id]);
  });
  check('Isla and Rachel are kept apart', () => {
    assert.notStrictEqual(got.isla, 'Rachel');
    assert.notStrictEqual(got.rachel, 'Isla');
  });
  const view = await get('/api/santa', dan);
  check('Dan can see who has opened theirs', () => assert.strictEqual(view.body.opened.length, 5));
  const soniaView = await get('/api/santa', sonia);
  check('the others cannot', () => assert.strictEqual(soniaView.body.opened, undefined));
  const strangerSanta = await get('/api/santa');
  check('a stranger sees no Secret Santa at all', () => assert.strictEqual(strangerSanta.status, 401));

  // Someone joins after the names are drawn (Rachel's boyfriend, say).
  check('a complete draw is not flagged', () => {
    assert.strictEqual(view.body.stale, false);
    assert.deepStrictEqual(view.body.leftOut, []);
    assert.strictEqual(soniaView.body.youIn, true);
  });
  const six = app.people().concat([{ id: 'orlando', name: 'Orlando', token: 'o'.repeat(32), title: 'Quizzmasster', organiser: false }]);
  await app.store.set('people', six);
  const orlando = cookieFrom(await get('/in/' + 'o'.repeat(32)));
  const orlandoView = await get('/api/santa', orlando);
  check('a latecomer is told the draw was made without them', () => {
    assert.strictEqual(orlandoView.body.drawn, true);
    assert.strictEqual(orlandoView.body.youIn, false);
    assert.strictEqual(orlandoView.body.leftOut, undefined);
  });
  const orlandoOpens = await post('/api/santa/open', {}, orlando);
  check('and has nothing to open', () => assert.strictEqual(orlandoOpens.status, 409));
  const danSees = await get('/api/santa', dan);
  check('Dan is told who the draw left out', () => {
    assert.strictEqual(danSees.body.stale, true);
    assert.deepStrictEqual(danSees.body.leftOut, ['Orlando']);
  });
  const homeFlag = await get('/api/me', orlando);
  check('the home page knows too', () => assert.strictEqual(homeFlag.body.santa.youIn, false));

  const noConfirm = await post('/api/santa/reset', {}, dan);
  check('starting again needs confirming', () => assert.strictEqual(noConfirm.status, 400));
  const reset = await post('/api/santa/reset', { confirm: 'start again' }, dan);
  check('Dan can start the draw again', () => assert.strictEqual(reset.body.drawn, false));
  await post('/api/santa/settings', { budget: '£20', pairs: [['rachel', 'orlando']] }, dan);
  const redrawn = await post('/api/santa/draw', {}, dan);
  const gotSix = {};
  for (const [id, cookie] of [['dan', dan], ['sonia', sonia], ['autumn', autumn], ['isla', isla], ['rachel', rachelAgain], ['orlando', orlando]]) {
    gotSix[id] = (await post('/api/santa/open', {}, cookie)).body.name;
  }
  check('the new draw has all six, each buying for someone else', () => {
    assert.strictEqual(redrawn.body.stale, false);
    assert.strictEqual(new Set(Object.values(gotSix)).size, 6);
    assert.ok(Object.keys(gotSix).every((id) => gotSix[id] && gotSix[id].toLowerCase() !== id));
  });
  check('Rachel and Orlando are kept apart', () => {
    assert.notStrictEqual(gotSix.rachel, 'Orlando');
    assert.notStrictEqual(gotSix.orlando, 'Rachel');
  });

  // The draw itself, many times over.
  const ids = ['dan', 'sonia', 'autumn', 'isla', 'rachel'];
  let ok = true, swaps = 0;
  for (let i = 0; i < 500; i++) {
    const m = santaDraw(ids, [['isla', 'rachel']]);
    if (!m || ids.some((id) => m[id] === id || !ids.includes(m[id]))) ok = false;
    if (new Set(Object.values(m)).size !== 5) ok = false;
    if (m.isla === 'rachel' || m.rachel === 'isla') ok = false;
    if (ids.some((id) => m[m[id]] === id)) swaps++;
  }
  check('500 draws: always fair, always keeps the pair apart', () => assert.ok(ok));
  check('nobody ever simply swaps presents', () => assert.strictEqual(swaps, 0));
  check('an impossible draw says so', () => assert.strictEqual(santaDraw(['a', 'b', 'c'], [['a', 'b'], ['b', 'c'], ['a', 'c']]), null));

  // --- the dates: who is together when, and what is left to do --------------
  app.clock.today = '2026-12-09';
  const strangerPlans = await get('/api/plans');
  const strangerIcs = await get('/api/reminders.ics');
  check('a stranger sees no dates and gets no calendar', () => {
    assert.strictEqual(strangerPlans.status, 401);
    assert.strictEqual(strangerIcs.status, 401);
  });
  const soniaPlans = await get('/api/plans', sonia);
  check('everyone is together from the last arrival, and the countdown runs to it', () => {
    assert.strictEqual(soniaPlans.status, 200);
    assert.strictEqual(soniaPlans.body.together, '2026-12-24');
    assert.strictEqual(soniaPlans.body.quizNight, '');
    assert.strictEqual(soniaPlans.body.target, '2026-12-24');
    assert.strictEqual(soniaPlans.body.daysToGo, 15);
    assert.strictEqual(soniaPlans.body.swap, '2026-12-25');
    assert.deepStrictEqual(soniaPlans.body.arrivals, [
      { id: 'autumn', name: 'Autumn', date: '2026-12-20' },
      { id: 'isla', name: 'Isla', date: '2026-12-20' },
      { id: 'rachel', name: 'Rachel', date: '2026-12-24' }
    ]);
  });
  check('you see your own to-do list, and nobody else’s', () => {
    assert.strictEqual(soniaPlans.body.everyone, undefined);
    assert.strictEqual(soniaPlans.body.you.inDraw, true);
    assert.strictEqual(soniaPlans.body.you.unwrapped, true);
    assert.strictEqual(soniaPlans.body.you.bought, false);
    assert.strictEqual(soniaPlans.body.you.arrive, '');
  });
  const danPlans = await get('/api/plans', dan);
  check('the organiser sees how far along everyone is, in counts only', () => {
    assert.deepStrictEqual(danPlans.body.everyone.map((g) => g.id), ['dan', 'sonia', 'autumn', 'isla', 'rachel', 'orlando']);
    assert.deepStrictEqual(Object.keys(danPlans.body.everyone[0]).sort(),
      ['arrive', 'bought', 'id', 'inDraw', 'name', 'questions', 'quizReady', 'rounds', 'signedIn', 'unwrapped']);
    assert.ok(danPlans.body.everyone.every((g) => g.signedIn && g.inDraw && g.unwrapped));
    const raw = JSON.stringify(danPlans.body);
    assert.ok(app.people().every((p) => !raw.includes(p.token)));
    assert.ok(!raw.includes('matches'));
  });
  const soniaSets = await post('/api/plans', { quizNight: '2026-12-24' }, sonia);
  const badDate = await post('/api/plans', { quizNight: '2026-02-30' }, dan);
  const badPerson = await post('/api/plans', { arrive: { santa: '2026-12-24' } }, dan);
  check('only the organiser sets the dates, and only real ones', () => {
    assert.strictEqual(soniaSets.status, 403);
    assert.strictEqual(badDate.status, 400);
    assert.strictEqual(badPerson.status, 404);
  });
  const early = await post('/api/plans', { quizNight: '2026-12-21' }, dan);
  const setPlans = await post('/api/plans', { quizNight: '2026-12-26', arrive: { orlando: '2026-12-24', autumn: '' } }, dan);
  check('the organiser picks quiz night and says who arrives when', () => {
    assert.strictEqual(early.body.target, '2026-12-21');
    assert.strictEqual(early.body.together, '2026-12-24');
    assert.strictEqual(setPlans.body.quizNight, '2026-12-26');
    assert.strictEqual(setPlans.body.daysToGo, 17);
    assert.deepStrictEqual(setPlans.body.arrivals.map((a) => a.id), ['isla', 'rachel', 'orlando']);
  });
  await post('/api/plans', { quizNight: '2026-12-24', arrive: { autumn: '2026-12-20' } }, dan);

  // Your own two ticks.
  const noQuizYet = await post('/api/plans/tick', { what: 'quiz', done: true }, orlando);
  const tickWhat = await post('/api/plans/tick', { what: 'everything', done: true }, orlando);
  const gotIt = await post('/api/plans/tick', { what: 'present', done: true }, orlando);
  await post('/api/bank', { rounds: [{ name: 'Mine', questions: [{ q: 'Which?', a: ['A', 'B'], c: 0 }] }] }, orlando);
  const quizDone = await post('/api/plans/tick', { what: 'quiz', done: true }, orlando);
  check('you tick off your own quiz and present, once there is something to tick', () => {
    assert.strictEqual(noQuizYet.status, 409);
    assert.strictEqual(tickWhat.status, 400);
    assert.strictEqual(gotIt.body.you.bought, true);
    assert.strictEqual(quizDone.body.you.quizReady, true);
    assert.strictEqual(quizDone.body.you.questions, 1);
  });
  const danAfterTicks = await get('/api/plans', dan);
  check('and the organiser sees the ticks', () => {
    const o = danAfterTicks.body.everyone.find((g) => g.id === 'orlando');
    assert.strictEqual(o.bought, true);
    assert.strictEqual(o.quizReady, true);
    assert.strictEqual(danAfterTicks.body.everyone.find((g) => g.id === 'isla').bought, false);
  });

  // The calendar file.
  await post('/api/bank', { rounds: [] }, isla);
  const islaIcs = await get('/api/reminders.ics', isla);
  const orlandoIcs = await get('/api/reminders.ics', orlando);
  const datesIn = (raw) => (raw.match(/DTSTART;VALUE=DATE:\d{8}/g) || []).map((d) => d.slice(-8));
  check('your calendar has reminders before quiz night and before the presents are swapped', () => {
    assert.match(islaIcs.headers['content-type'], /^text\/calendar/);
    assert.ok(islaIcs.raw.startsWith('BEGIN:VCALENDAR\r\n') && islaIcs.raw.endsWith('END:VCALENDAR\r\n'));
    assert.deepStrictEqual(datesIn(islaIcs.raw).sort(), ['20261217', '20261218', '20261222', '20261223', '20261224']);
    assert.strictEqual((islaIcs.raw.match(/BEGIN:VALARM/g) || []).length, 5);
    assert.ok(islaIcs.raw.includes('SUMMARY:Write your Quizzmass quiz'));
    assert.ok(islaIcs.raw.includes('Quiz night is Thursday 24 December'));
  });
  check('it never says who you are buying for', () => assert.ok(!islaIcs.raw.includes(gotSix.isla)));
  check('what you have ticked off is left out of your calendar', () => {
    assert.deepStrictEqual(datesIn(orlandoIcs.raw), ['20261224']);
  });
  // The same reminders, for the calendar each person uses.
  const strangerCal = await get('/api/reminders');
  const islaCal = await get('/api/reminders', isla);
  const islaCalAgain = await get('/api/reminders', isla);
  const orlandoCal = await get('/api/reminders', orlando);
  const feedPath = new URL(islaCal.body.feed).pathname;
  const feed = await get(feedPath);
  const noFeed = await get('/cal/' + 'x'.repeat(32) + '.ics');
  check('a stranger is given no calendar links', () => assert.strictEqual(strangerCal.status, 401));
  check('Google and Outlook get a link for each reminder, filled in for nine that morning', () => {
    const list = islaCal.body.reminders;
    assert.deepStrictEqual(list.map((r) => r.date).sort(), ['2026-12-17', '2026-12-18', '2026-12-22', '2026-12-23', '2026-12-24']);
    const first = list.find((r) => r.key === 'quiz-7');
    const g = new URL(first.google);
    assert.strictEqual(g.origin + g.pathname, 'https://calendar.google.com/calendar/render');
    assert.strictEqual(g.searchParams.get('action'), 'TEMPLATE');
    assert.strictEqual(g.searchParams.get('text'), 'Write your Quizzmass quiz');
    assert.strictEqual(g.searchParams.get('dates'), '20261217T090000/20261217T091500');
    assert.strictEqual(g.searchParams.get('ctz'), 'Europe/London');
    assert.ok(g.searchParams.get('details').includes('Quiz night is Thursday 24 December'));
    const o = new URL(first.outlook), w = new URL(first.office);
    assert.strictEqual(o.origin + o.pathname, 'https://outlook.live.com/calendar/0/deeplink/compose');
    assert.strictEqual(w.hostname, 'outlook.office.com');
    assert.strictEqual(o.searchParams.get('rru'), 'addevent');
    assert.strictEqual(o.searchParams.get('subject'), 'Write your Quizzmass quiz');
    assert.strictEqual(o.searchParams.get('startdt'), '2026-12-17T09:00:00Z');
    assert.strictEqual(o.searchParams.get('enddt'), '2026-12-17T09:15:00Z');
  });
  check('nine in the morning follows the clocks in summer', () => {
    assert.strictEqual(app.nineThatDay('2026-07-01').toISOString(), '2026-07-01T08:00:00.000Z');
    assert.strictEqual(app.nineThatDay('2026-12-17').toISOString(), '2026-12-17T09:00:00.000Z');
  });
  check('Apple gets an address of your own to subscribe to, the same every time and nobody else’s', () => {
    assert.match(feedPath, /^\/cal\/[A-Za-z0-9_-]{20,64}\.ics$/);
    assert.strictEqual(islaCal.body.webcal, 'webcal://' + new URL(islaCal.body.feed).host + feedPath);
    assert.strictEqual(islaCalAgain.body.feed, islaCal.body.feed);
    assert.notStrictEqual(orlandoCal.body.feed, islaCal.body.feed);
    assert.strictEqual(orlandoCal.body.reminders.length, 1);
  });
  check('a calendar app reads that address with no sign-in, and a made-up address gets nothing', () => {
    assert.strictEqual(feed.status, 200);
    assert.match(feed.headers['content-type'], /^text\/calendar/);
    assert.deepStrictEqual(datesIn(feed.raw).sort(), datesIn(islaIcs.raw).sort());
    assert.ok(feed.raw.includes('X-WR-CALNAME:Quizzmass'));
    assert.strictEqual((feed.raw.match(/BEGIN:VALARM/g) || []).length, 5);
    assert.strictEqual(noFeed.status, 404);
  });
  check('none of it says who you are buying for', () => {
    assert.ok(!feed.raw.includes(gotSix.isla));
    assert.ok(!JSON.stringify(islaCal.body).includes(gotSix.isla));
  });
  app.clock.today = '2026-12-23';
  const lateIcs = await get('/api/reminders.ics', isla);
  const latePlans = await get('/api/plans', isla);
  check('reminders already past are dropped, and the countdown keeps up', () => {
    assert.deepStrictEqual(datesIn(lateIcs.raw).sort(), ['20261223', '20261224']);
    assert.strictEqual(latePlans.body.daysToGo, 1);
  });
  app.clock.today = '2026-12-09';
  await post('/api/santa/reset', { confirm: 'start again' }, dan);
  const afterRedraw = await get('/api/plans', orlando);
  check('a new draw means nobody has bought their present yet', () => {
    assert.strictEqual(afterRedraw.body.you.bought, false);
    assert.strictEqual(afterRedraw.body.you.inDraw, false);
    assert.strictEqual(afterRedraw.body.you.quizReady, true);
  });
  app.clock.today = null;

  // --- the party rounds -----------------------------------------------------
  await (async () => {
  const { tidyBank, roundsFor, QUIZ } = app;
  const built = (id) => QUIZ.rounds.find((r) => r.id === id);
  check('the built-in party rounds are whole', () => {
    for (const id of ['emoji-films', 'emoji-songs']) {
      const r = built(id);
      assert.strictEqual(r.kind, 'emoji');
      assert.ok(r.questions.length >= 10);
      for (const q of r.questions) {
        assert.strictEqual(q.a.length, 4, q.q);
        assert.ok(q.c >= 0 && q.c < 4 && new Set(q.a).size === 4, q.q);
        // Plain emojis only: no flags and no joined-up figures, which some screens cannot draw.
        assert.ok(!/[‍\u{1F1E6}-\u{1F1FF}]/u.test(q.q) && !/[A-Za-z0-9]/.test(q.q), q.q);
      }
    }
    for (const q of built('closest-wins').questions) assert.ok(Number.isInteger(q.n) && q.a[0] === String(q.n), q.q);
    for (const q of built('most-likely').questions) assert.match(q.q, /^Who is most likely to .+\?$/);
    for (const q of built('bluff-words').questions) {
      assert.strictEqual(q.a.length, 1);
      assert.strictEqual(q.d.length, 2);
      assert.ok(!q.d.includes(q.a[0]) && q.d.concat(q.a).every((x) => x.length <= 60), q.q);
    }
    for (const q of built('christmas-charades').questions) assert.ok(q.hint && q.a[0] === q.q, q.q);
    for (const q of built('double-or-nothing').questions) assert.ok(q.hint && q.a.length === 4 && q.c >= 0 && q.c < 4, q.q);
  });
  check('the Christmas-only party rounds stay out of the other nights', () => {
    const ids = (type) => roundsFor(type, 'dan').map((r) => r.id);
    for (const id of ['most-likely', 'christmas-charades', 'double-or-nothing']) {
      assert.ok(ids('christmas').includes(id), id);
      assert.ok(!ids('general').includes(id) && !ids('film').includes(id) && !ids('music').includes(id), id);
    }
    assert.ok(ids('general').includes('closest-wins') && ids('general').includes('bluff-words'));
    assert.ok(ids('film').includes('emoji-films') && !ids('film').includes('emoji-songs'));
    assert.ok(ids('music').includes('emoji-songs'));
  });
  check('your own party rounds are checked, and kept in the shape they play in', () => {
    const one = (kind, q) => tidyBank({ rounds: [{ name: 'Mine', kind, questions: [q] }] });
    const kept = (kind, q) => { const r = one(kind, q); assert.ok(r.bank, kind + ': ' + r.error); assert.strictEqual(r.bank.rounds[0].kind, kind); return r.bank.rounds[0].questions[0]; };
    assert.deepStrictEqual(kept('emoji', { q: '🎄🏠', a: ['Home Alone', 'Elf'], c: 0 }), { q: '🎄🏠', a: ['Home Alone', 'Elf'], c: 0 });
    assert.match(one('emoji', { q: '🎄🏠', a: ['Home Alone'], c: 0 }).error, /two to four answers/);
    assert.deepStrictEqual(kept('closest', { q: 'How far to Gran’s?', n: '212', unit: 'miles' }), { q: 'How far to Gran’s?', n: 212, a: ['212'], c: 0, unit: 'miles' });
    assert.match(one('closest', { q: 'How far?' }).error, /as a number/);
    assert.match(one('closest', { q: 'How far?', n: 'lots' }).error, /as a number/);
    assert.deepStrictEqual(kept('likely', { q: 'Who is most likely to nod off?', a: ['ignored'], c: 3 }), { q: 'Who is most likely to nod off?', a: [], c: 0 });
    assert.deepStrictEqual(kept('bluff', { q: 'What is a tittle?', a: ['A dot'], d: ['A biscuit', '', 'A knot'] }), { q: 'What is a tittle?', a: ['A dot'], c: 0, d: ['A biscuit', 'A knot'] });
    assert.match(one('bluff', { q: 'What is a tittle?', a: [] }).error, /real answer/);
    assert.deepStrictEqual(kept('charades', { q: 'Dad carving', hint: 'A sight' }), { q: 'Dad carving', a: ['Dad carving'], c: 0, hint: 'A sight' });
    assert.match(one('charades', { hint: 'A film' }).error, /nothing to act out/);
    assert.deepStrictEqual(kept('wager', { q: 'Capital of France?', a: ['Paris', 'Rome'], c: 0, hint: 'Capitals' }), { q: 'Capital of France?', a: ['Paris', 'Rome'], c: 0, hint: 'Capitals' });
    assert.match(one('wager', { q: 'Capital of France?', a: ['Paris', 'Rome'] }).error, /no right answer/);
    // Guess your Secret Santa is dealt in by the game, never written.
    assert.strictEqual(tidyBank({ rounds: [{ name: 'Sneaky', kind: 'santa', questions: [{ q: 'Who?', a: ['A', 'B'], c: 0 }] }] }).bank.rounds[0].kind, 'quiz');
  });

  const santaBefore = app.store.get('santa');
  check('guess your Secret Santa waits for the draw', () => {
    assert.ok(!roundsFor('christmas', 'dan').some((r) => r.kind === 'santa'));
  });
  // Dan bought for Sonia, Sonia for Isla, Isla for Dan. Orlando is not in it.
  await app.store.set('santa', Object.assign({}, santaBefore || { budget: '', date: '', note: '', pairs: [], opened: {} },
    { matches: { dan: 'sonia', sonia: 'isla', isla: 'dan' }, drawnAt: Date.now() }));
  check('once the names are drawn it joins the Christmas game, and only that', () => {
    assert.strictEqual(roundsFor('christmas', 'dan').filter((r) => r.kind === 'santa').length, 1);
    assert.ok(!roundsFor('general', 'dan').some((r) => r.kind === 'santa'));
  });

  const g = await post('/api/host', { type: 'christmas', pace: 'normal' }, dan);
  const pin = g.body.pin, hTok = g.body.token;
  const joined = { sonia: await post('/api/join', { pin }, sonia), isla: await post('/api/join', { pin }, isla), orlando: await post('/api/join', { pin }, orlando) };
  const seats = { sonia: joined.sonia.body.token, isla: joined.isla.body.token, orlando: joined.orlando.body.token };
  const rTok = (await post('/api/remote', { pin }, dan)).body.token;
  const telly = stream(pin, hTok), remote = stream(pin, rTok);
  const phones = { sonia: stream(pin, seats.sonia), isla: stream(pin, seats.isla), orlando: stream(pin, seats.orlando) };
  const act = (token, body) => post('/api/action', Object.assign({ pin, token }, body));
  const you = (name) => phones[name].latest().you;
  const start = async (id) => {
    await act(hTok, { action: 'menu' });
    await wait(60);
    const round = telly.latest().rounds.find((r) => r.id === id);
    await act(hTok, { action: 'startRound', round: round.index });
    await wait(100);
  };
  await wait(120);
  check('everyone is in for the party rounds', () => {
    assert.ok(seats.sonia && seats.isla && seats.orlando);
    assert.strictEqual(telly.latest().playerCount, 3);
  });

  // ---- closest wins
  await start('closest-wins');
  check('closest wins: the telly asks, the phones get a box to type in, the remote gets the answer', () => {
    const v = telly.latest();
    assert.strictEqual(v.round.kind, 'closest');
    assert.match(v.question.text, /Twelve Days of Christmas/);
    assert.deepStrictEqual(v.question.options, []);
    assert.deepStrictEqual(v.party, { kind: 'closest', unit: 'gifts' });
    assert.strictEqual(v.answerText, undefined);
    assert.ok(v.deadline);
    const p = phones.sonia.latest();
    assert.strictEqual(p.optionCount, 0);
    assert.deepStrictEqual(p.party, { kind: 'closest', unit: 'gifts', guess: null });
    assert.ok(!JSON.stringify(p).includes('364'));
    assert.strictEqual(remote.latest().secret.answerText, '364 gifts');
  });
  const notNumber = await act(seats.sonia, { action: 'answer', guess: 'loads' });
  check('a guess has to be a number', () => { assert.strictEqual(notNumber.status, 409); assert.match(notNumber.body.error, /Type a number/); });
  await act(seats.sonia, { action: 'answer', guess: '364' });
  await act(seats.isla, { action: 'answer', guess: 300 });
  const twice = await act(seats.isla, { action: 'answer', guess: 364 });
  await act(seats.orlando, { action: 'answer', guess: 400 });
  await wait(500);
  check('the nearest three score 1000, 600 and 300, and spot on adds 250', () => {
    assert.strictEqual(twice.status, 409);
    const v = telly.latest();
    assert.strictEqual(v.stage, 'reveal');
    assert.strictEqual(v.answerText, '364 gifts');
    assert.deepStrictEqual(v.party.guesses, [
      { name: 'Sonia', guess: 364, off: 0, points: app.CLOSEST_POINTS[0] + app.CLOSEST_EXACT },
      { name: 'Orlando', guess: 400, off: 36, points: app.CLOSEST_POINTS[1] },
      { name: 'Isla', guess: 300, off: 64, points: app.CLOSEST_POINTS[2] }]);
    assert.strictEqual(you('sonia').score, 1250);
    assert.strictEqual(you('orlando').score, 600);
    assert.strictEqual(you('isla').score, 300);
    assert.strictEqual(phones.sonia.latest().correct, true);
    assert.strictEqual(phones.isla.latest().correct, false);
    assert.strictEqual(you('isla').last.place, 3);
    assert.strictEqual(phones.isla.latest().answerText, '364 gifts');
  });
  await act(hTok, { action: 'next' });
  await wait(100);
  await act(seats.sonia, { action: 'answer', guess: 1840 });
  await act(seats.isla, { action: 'answer', guess: 1846 });
  await act(hTok, { action: 'next' });
  await wait(100);
  check('level guesses share a place, and no guess scores nothing', () => {
    assert.strictEqual(telly.latest().stage, 'reveal');
    assert.strictEqual(you('sonia').score, 2250);
    assert.strictEqual(you('isla').score, 1300);
    assert.strictEqual(you('orlando').score, 600);
    assert.strictEqual(you('orlando').last.missed, true);
    assert.strictEqual(telly.latest().party.guesses.length, 2);
  });

  // ---- most likely to
  await start('most-likely');
  check('most likely to: the host is fair game, and nothing is right or wrong', () => {
    const v = telly.latest();
    assert.deepStrictEqual(v.party, { kind: 'likely', names: ['Dan', 'Isla', 'Orlando', 'Sonia'] });
    assert.strictEqual(phones.isla.latest().optionCount, 4);
    assert.deepStrictEqual(phones.isla.latest().party.names, ['Dan', 'Isla', 'Orlando', 'Sonia']);
    assert.strictEqual(remote.latest().secret.answerText, undefined);
    assert.strictEqual(remote.latest().secret.answer, undefined);
  });
  await act(seats.sonia, { action: 'answer', choice: 0 });
  await act(seats.isla, { action: 'answer', choice: 0 });
  await act(seats.orlando, { action: 'answer', choice: 3 });
  await wait(500);
  check('voting with the room scores, and voting alone does not', () => {
    const v = telly.latest();
    assert.strictEqual(v.stage, 'reveal');
    assert.deepStrictEqual(v.party.rows[0], { name: 'Dan', votes: 2, top: true, voters: ['Sonia', 'Isla'] });
    assert.deepStrictEqual(v.party.rows[1], { name: 'Sonia', votes: 1, top: false, voters: ['Orlando'] });
    assert.strictEqual(you('sonia').score, 2250 + app.LIKELY_POINTS);
    assert.strictEqual(you('isla').score, 1300 + app.LIKELY_POINTS);
    assert.strictEqual(you('orlando').score, 600);
    assert.deepStrictEqual(phones.orlando.latest().party.top, ['Dan']);
    assert.strictEqual(phones.orlando.latest().correct, false);
  });
  await act(hTok, { action: 'next' });
  await wait(100);
  await act(seats.sonia, { action: 'answer', choice: 1 });
  await act(seats.isla, { action: 'answer', choice: 2 });
  await act(seats.orlando, { action: 'answer', choice: 3 });
  await wait(500);
  check('a room that cannot agree scores nobody', () => {
    assert.deepStrictEqual(phones.sonia.latest().party.top, []);
    assert.strictEqual(you('sonia').score, 2750);
    assert.strictEqual(you('sonia').last.points, 0);
  });

  // ---- bluff
  await start('bluff-words');
  check('bluff: fakes are written first, and nothing gives the answer away', () => {
    const v = telly.latest();
    assert.strictEqual(v.question.text, 'What is a tittle?');
    assert.deepStrictEqual(v.party, { kind: 'bluff', phase: 'write' });
    assert.ok(!JSON.stringify(v).includes('dot over'));
    assert.deepStrictEqual(phones.sonia.latest().party, { kind: 'bluff', phase: 'write', lie: null });
    assert.strictEqual(remote.latest().secret.answerText, 'The dot over an i or a j');
  });
  const truthAsLie = await act(seats.sonia, { action: 'lie', text: 'the dot over an I, or a J!' });
  const early = await act(seats.sonia, { action: 'answer', choice: 0 });
  await act(seats.sonia, { action: 'lie', text: 'A baby robin' });
  const copied = await act(seats.isla, { action: 'lie', text: 'a baby robin.' });
  await act(seats.isla, { action: 'lie', text: 'A tiny teaspoon' });
  await wait(60);
  check('the real answer and a copy of someone else’s fake are both turned away', () => {
    assert.match(truthAsLie.body.error, /real answer/);
    assert.match(early.body.error, /fake first/);
    assert.match(copied.body.error, /already written that/);
    assert.strictEqual(telly.latest().answered, 2);
    assert.strictEqual(phones.sonia.latest().party.lie, 'A baby robin');
  });
  await act(seats.orlando, { action: 'lie', text: 'A Welsh hill' });
  await wait(500);
  const options = () => phones.sonia.latest().party.options;
  check('then the fakes go up among the real answer, unmarked', () => {
    const v = telly.latest();
    assert.strictEqual(v.party.phase, 'vote');
    assert.strictEqual(v.answered, 0);
    assert.deepStrictEqual(v.party.options.map((o) => o.text).sort(), ['A Welsh hill', 'A baby robin', 'A tiny teaspoon', 'The dot over an i or a j']);
    assert.ok(v.party.options.every((o) => Object.keys(o).join() === 'text'));
    assert.strictEqual(phones.sonia.latest().optionCount, 4);
    assert.strictEqual(options()[phones.sonia.latest().party.yours], 'A baby robin');
    assert.strictEqual(phones.sonia.latest().party.truth, undefined);
  });
  const own = await act(seats.sonia, { action: 'answer', choice: phones.sonia.latest().party.yours });
  await act(seats.sonia, { action: 'answer', choice: options().indexOf('The dot over an i or a j') });
  await act(seats.isla, { action: 'answer', choice: options().indexOf('A baby robin') });
  await act(seats.orlando, { action: 'answer', choice: options().indexOf('A baby robin') });
  await wait(500);
  check('spotting the real one scores, and so does every person your fake takes in', () => {
    assert.match(own.body.error, /your own fake/);
    const v = telly.latest();
    assert.strictEqual(v.stage, 'reveal');
    assert.strictEqual(v.answerText, 'The dot over an i or a j');
    const robin = v.party.options.find((o) => o.text === 'A baby robin');
    assert.deepStrictEqual(robin, { text: 'A baby robin', truth: false, house: false, by: ['Sonia'], picked: ['Isla', 'Orlando'] });
    assert.deepStrictEqual(v.party.options.find((o) => o.truth).picked, ['Sonia']);
    assert.strictEqual(you('sonia').score, 2750 + app.BLUFF_TRUTH + 2 * app.BLUFF_FOOL);
    assert.strictEqual(you('sonia').last.fooled, 2);
    assert.strictEqual(you('isla').last.points, 0);
    assert.strictEqual(phones.isla.latest().party.truth, options().indexOf('The dot over an i or a j'));
  });
  await act(hTok, { action: 'next' });
  await wait(100);
  await act(seats.isla, { action: 'lie', text: 'A baby eagle' });
  await act(hTok, { action: 'next' });
  await wait(100);
  check('with few fakes in, the house adds its own to make four', () => {
    const v = telly.latest();
    assert.strictEqual(v.stage, 'question');
    assert.strictEqual(v.party.phase, 'vote');
    assert.strictEqual(v.party.options.length, 4);
  });
  await act(seats.sonia, { action: 'answer', choice: options().indexOf('A baby eagle') });
  await act(hTok, { action: 'next' });
  await wait(100);
  check('a fake still scores when its writer does not vote', () => {
    const v = telly.latest();
    assert.strictEqual(v.stage, 'reveal');
    assert.strictEqual(v.party.options.filter((o) => o.house).length, 2);
    assert.strictEqual(you('isla').last.points, app.BLUFF_FOOL);
    assert.strictEqual(you('orlando').last.missed, true);
  });

  // ---- charades
  await start('christmas-charades');
  check('charades: only the actor and the host know what it is', () => {
    const v = telly.latest();
    assert.strictEqual(v.question.text, '');
    assert.deepStrictEqual(v.party, { kind: 'charades', actor: { id: v.party.actor.id, name: 'Sonia' }, hint: 'A film' });
    assert.ok(!JSON.stringify(v).includes('Home Alone'));
    assert.strictEqual(v.expected, 0);
    const actor = phones.sonia.latest(), watcher = phones.isla.latest();
    assert.strictEqual(actor.party.acting, true);
    assert.strictEqual(actor.party.prompt, 'Home Alone');
    assert.strictEqual(watcher.party.acting, false);
    assert.strictEqual(watcher.party.actor, 'Sonia');
    assert.ok(!JSON.stringify(watcher).includes('Home Alone'));
    assert.strictEqual(remote.latest().secret.answerText, 'Home Alone');
  });
  const idOf = (name) => telly.latest().players.find((p) => p.name === name).id;
  const tapped = await act(seats.isla, { action: 'answer', choice: 0 });
  const actorGotIt = await act(hTok, { action: 'gotit', id: idOf('Sonia') });
  const scoresBefore = { sonia: you('sonia').score, isla: you('isla').score, orlando: you('orlando').score };
  await act(hTok, { action: 'gotit', id: idOf('Isla') });
  await wait(100);
  check('whoever shouts it and whoever acted it score the same', () => {
    assert.match(tapped.body.error, /shouted out/);
    assert.match(actorGotIt.body.error, /the one acting/);
    const v = telly.latest();
    assert.strictEqual(v.stage, 'reveal');
    assert.strictEqual(v.answerText, 'Home Alone');
    assert.strictEqual(v.winner, 'Isla');
    const got = you('isla').score - scoresBefore.isla;
    assert.ok(got >= 500 && got <= 1000, String(got));
    assert.strictEqual(you('sonia').score - scoresBefore.sonia, got);
    assert.strictEqual(you('orlando').score, scoresBefore.orlando);
    assert.strictEqual(you('sonia').last.acted, true);
    assert.strictEqual(phones.orlando.latest().party.prompt, 'Home Alone');
  });
  await act(hTok, { action: 'next' });
  await wait(100);
  check('the next turn goes to the next person', () => {
    assert.strictEqual(telly.latest().party.actor.name, 'Isla');
    assert.strictEqual(phones.isla.latest().party.prompt, 'Wrapping a present');
    assert.strictEqual(phones.sonia.latest().party.prompt, undefined);
  });
  await act(hTok, { action: 'next' });
  await wait(100);
  check('time up, or nobody getting it, scores nobody', () => {
    assert.strictEqual(telly.latest().stage, 'reveal');
    assert.strictEqual(telly.latest().winner, null);
    assert.strictEqual(you('isla').last.points, 0);
  });

  // ---- double or nothing
  await start('double-or-nothing');
  const bank = { sonia: you('sonia').score, isla: you('isla').score, orlando: you('orlando').score };
  check('double or nothing: only the subject is up while the stakes go in', () => {
    const v = telly.latest();
    assert.strictEqual(v.question.text, '');
    assert.deepStrictEqual(v.question.options, []);
    assert.deepStrictEqual(v.party, { kind: 'wager', phase: 'stake', hint: 'Christmas films' });
    assert.ok(!JSON.stringify(v).includes('Paris'));
    const p = phones.isla.latest();
    assert.strictEqual(p.optionCount, 0);
    assert.deepStrictEqual(p.party, { kind: 'wager', phase: 'stake', hint: 'Christmas films', max: bank.isla, stake: null });
  });
  const tooMuch = await act(seats.isla, { action: 'stake', amount: bank.isla + 1 });
  const tooSoon = await act(seats.isla, { action: 'answer', choice: 1 });
  await act(seats.sonia, { action: 'stake', amount: 1000 });
  await act(seats.isla, { action: 'stake', amount: bank.isla });
  await wait(60);
  check('a stake is anything up to what you have, and comes before the question', () => {
    assert.match(tooMuch.body.error, /from 0 to/);
    assert.match(tooSoon.body.error, /Stakes first/);
    assert.strictEqual(telly.latest().answered, 2);
    assert.strictEqual(phones.isla.latest().party.stake, bank.isla);
  });
  await act(seats.orlando, { action: 'stake', amount: 0 });
  await wait(500);
  check('then the question goes up as usual', () => {
    const v = telly.latest();
    assert.strictEqual(v.party.phase, 'ask');
    assert.match(v.question.text, /Home Alone/);
    assert.strictEqual(v.question.options.length, 4);
    assert.strictEqual(v.answered, 0);
    assert.strictEqual(phones.isla.latest().optionCount, 4);
    assert.strictEqual(remote.latest().secret.answer, 1);
  });
  const lateStake = await act(seats.orlando, { action: 'stake', amount: 100 });
  await act(seats.sonia, { action: 'answer', choice: 1 });
  await act(seats.isla, { action: 'answer', choice: 0 });
  await act(seats.orlando, { action: 'answer', choice: 1 });
  await wait(500);
  check('right wins the stake, wrong loses it, and nothing staked is nothing risked', () => {
    assert.match(lateStake.body.error, /Not taking stakes/);
    const v = telly.latest();
    assert.strictEqual(v.stage, 'reveal');
    assert.strictEqual(v.answer, 1);
    assert.strictEqual(you('sonia').score, bank.sonia + 1000);
    assert.strictEqual(you('isla').score, 0);
    assert.strictEqual(you('isla').last.points, -bank.isla);
    assert.strictEqual(you('orlando').score, bank.orlando);
    assert.deepStrictEqual(v.party.rows[0], { name: 'Sonia', staked: 1000, points: 1000 });
    assert.strictEqual(phones.isla.latest().answer, 1);
  });
  await act(hTok, { action: 'next' });
  await wait(100);
  check('someone with nothing may still stake a little', () => assert.strictEqual(phones.isla.latest().party.max, app.WAGER_FLOOR));
  await act(seats.isla, { action: 'stake', amount: app.WAGER_FLOOR });
  await act(hTok, { action: 'next' });
  await wait(100);
  await act(seats.isla, { action: 'answer', choice: 0 });
  await act(hTok, { action: 'next' });
  await wait(100);
  check('and nobody goes below nothing', () => {
    assert.strictEqual(telly.latest().stage, 'reveal');
    assert.strictEqual(you('isla').score, 0);
    assert.strictEqual(you('isla').last.staked, app.WAGER_FLOOR);
    assert.strictEqual(you('isla').last.points, 0);
  });

  // ---- guess your Secret Santa
  await start('guess-your-santa');
  check('guess your Secret Santa: each phone lists everyone else in the draw', () => {
    const v = telly.latest();
    assert.strictEqual(v.round.kind, 'santa');
    assert.strictEqual(v.expected, 2);
    assert.deepStrictEqual(v.party, { kind: 'santa', unmasked: false });
    assert.deepStrictEqual(phones.sonia.latest().party, { kind: 'santa', playing: true, names: ['Dan', 'Isla'] });
    assert.deepStrictEqual(phones.isla.latest().party.names, ['Dan', 'Sonia']);
    assert.deepStrictEqual(phones.orlando.latest().party, { kind: 'santa', playing: false, names: [] });
    assert.strictEqual(phones.orlando.latest().optionCount, 0);
  });
  check('nobody is told the draw, not even the host’s own phone', () => {
    assert.deepStrictEqual(remote.latest().secret, { note: '' });
    for (const view of [telly.latest(), remote.latest(), phones.sonia.latest(), phones.isla.latest()]) {
      assert.ok(!/matches|giver/.test(JSON.stringify(view)));
    }
  });
  const outsider = await act(seats.orlando, { action: 'answer', choice: 0 });
  const scoreBefore = { sonia: you('sonia').score, isla: you('isla').score };
  await act(seats.sonia, { action: 'answer', choice: 0 });
  await act(seats.isla, { action: 'answer', choice: 0 });
  await wait(500);
  check('a right guess scores and names them; a wrong one learns nothing', () => {
    assert.match(outsider.body.error, /sitting this one out/);
    const v = telly.latest();
    assert.strictEqual(v.stage, 'reveal');
    assert.deepStrictEqual(v.party.rows, [{ name: 'Isla', right: false, guessed: true }, { name: 'Sonia', right: true, guessed: true }]);
    assert.strictEqual(v.party.pairs, undefined);
    assert.strictEqual(v.answerText, undefined);
    assert.strictEqual(you('sonia').score, scoreBefore.sonia + app.SANTA_POINTS);
    assert.strictEqual(phones.sonia.latest().party.giver, 'Dan');
    assert.strictEqual(you('isla').score, scoreBefore.isla);
    assert.strictEqual(phones.isla.latest().party.giver, undefined);
    assert.strictEqual(you('orlando').last.sitOut, true);
  });
  await act(hTok, { action: 'unmask' });
  await wait(100);
  check('the whole draw only goes up when the host says so', () => {
    const v = telly.latest();
    assert.strictEqual(v.party.unmasked, true);
    assert.deepStrictEqual(v.party.pairs, [{ giver: 'Isla', receiver: 'Dan' }, { giver: 'Sonia', receiver: 'Isla' }, { giver: 'Dan', receiver: 'Sonia' }]);
    assert.strictEqual(phones.isla.latest().party.giver, 'Sonia');
  });
  await act(hTok, { action: 'menu' });
  await wait(60);
  const unmaskLate = await act(hTok, { action: 'unmask' });
  check('and not at any other time', () => assert.strictEqual(unmaskLate.status, 409));

  for (const s of [telly, remote, phones.sonia, phones.isla, phones.orlando]) s.close();
  await app.store.set('santa', santaBefore);
  })();

  // --- background music ------------------------------------------------------
  await (async () => {
  const music = require('../tools/make-music.js');
  const dir = path.join(__dirname, '..', 'public', 'music');
  const made = music.all();
  check('the music on disk is exactly what the tune writer makes', () => {
    const onDisk = fs.readdirSync(dir).sort();
    assert.deepStrictEqual(onDisk, Object.keys(made).sort());
    for (const name of onDisk) assert.ok(fs.readFileSync(path.join(dir, name)).equals(made[name]), name);
  });
  const listed = JSON.parse(made['tracks.json'].toString());
  check('there is a list of tunes, each with a name and a file, and a note that they are free to use', () => {
    assert.ok(listed.tracks.length >= 8);
    assert.match(listed.licence, /No rights reserved \(CC0/);
    assert.strictEqual(new Set(listed.tracks.map((t) => t.title)).size, listed.tracks.length);
    for (const t of listed.tracks) {
      assert.match(t.file, /^[a-z-]+\.mid$/);
      assert.ok(t.seconds >= 90 && t.seconds <= 180, t.title + ' runs ' + t.seconds + 's');
    }
    assert.ok(listed.tracks.some((t) => t.festive) && listed.tracks.some((t) => !t.festive));
  });
  // Read a MIDI file the long way, without the player's own reader.
  const readMidi = (d) => {
    assert.strictEqual(d.toString('ascii', 0, 4), 'MThd');
    const count = d.readUInt16BE(10);
    let pos = 14, on = 0, off = 0, text = '';
    const channels = new Set(), drums = new Set(), pitched = [];
    for (let n = 0; n < count; n++) {
      assert.strictEqual(d.toString('ascii', pos, pos + 4), 'MTrk');
      const end = pos + 8 + d.readUInt32BE(pos + 4);
      let q = pos + 8, status = 0;
      const vl = () => { let v = 0, b; do { b = d[q++]; v = (v << 7) | (b & 127); } while (b & 128); return v; };
      while (q < end) {
        vl();
        if (d[q] === 0xff) {
          const type = d[q + 1]; q += 2;
          const len = vl();
          if (type === 2 || type === 3) text += d.toString('utf8', q, q + len) + '\n';
          q += len;
        } else {
          if (d[q] & 0x80) status = d[q++];
          const kind = status & 0xf0, ch = status & 15;
          if (kind === 0xc0) { q += 1; continue; }
          if (kind === 0x90 && d[q + 1] > 0) { on++; channels.add(ch); if (ch === 9) drums.add(d[q]); else pitched.push(d[q]); }
          else if (kind === 0x80 || kind === 0x90) off++;
          q += 2;
        }
      }
      assert.strictEqual(q, end, 'a track ends where it says it does');
      pos = end;
    }
    assert.strictEqual(pos, d.length, 'nothing after the last track');
    return { format: d.readUInt16BE(8), tracks: count, on, off, text, channels, drums, pitched };
  };
  const PLAYED_DRUMS = [36, 37, 38, 42, 44, 51, 56, 63, 64, 70, 81, 83];
  check('every tune is a whole MIDI file: a band, every note let go, and nothing the telly cannot play', () => {
    for (const t of listed.tracks) {
      const m = readMidi(made[t.file]);
      assert.strictEqual(m.format, 1, t.title);
      assert.ok(m.on > 800 && m.on === m.off, t.title + ': ' + m.on + ' on, ' + m.off + ' off');
      assert.ok(m.channels.has(0) && m.channels.has(1) && m.channels.has(9) && m.channels.has(3), t.title);
      for (const dnote of m.drums) assert.ok(PLAYED_DRUMS.includes(dnote), t.title + ' drum ' + dnote);
      assert.ok(Math.min(...m.pitched) >= 34 && Math.max(...m.pitched) <= 96, t.title);
      assert.ok(m.text.includes(t.title) && /No rights reserved/.test(m.text), t.title);
      assert.strictEqual(m.drums.has(83), t.festive, t.title + ' sleigh bells');
    }
  });
  check('the tune only sings notes that sit well on the chord under them, and stays in reach', () => {
    for (const t of music.TUNES) {
      const built = music.build(t);
      const scale = music.scaleOf(t.key);
      const lead = built.events.filter((e) => e.part === 'lead');
      assert.ok(lead.length > 60, t.title + ' has ' + lead.length + ' notes of tune');
      for (const n of lead) {
        const bar = Math.floor(n.at / t.beats + 1e-6);
        const beat = Math.floor((n.at - bar * t.beats) * 2 + 1e-6) / 2;   // swung notes belong to the half beat before
        const chord = music.chordAt(built.chords[bar], beat);
        assert.ok(music.singable(chord, scale).has(n.note % 12), t.title + ': bar ' + (bar + 1) + ' beat ' + beat + ' over ' + chord.symbol);
        assert.ok(n.note >= 60 && n.note <= 95, t.title + ' reaches ' + n.note);
        assert.ok(n.len > 0.1, t.title);
      }
    }
  });
  const file = await fetchBytes('/music/' + listed.tracks[0].file);
  const index = await get('/music/tracks.json');
  const outside = await fetchBytes('/music/..%2f..%2fserver.js');
  check('the site serves them as MIDI, to anyone, and nothing from outside the folder', () => {
    assert.strictEqual(file.status, 200);
    assert.strictEqual(file.headers['content-type'], 'audio/midi');
    assert.ok(file.data.equals(made[listed.tracks[0].file]));
    assert.strictEqual(index.status, 200);
    assert.strictEqual(index.body.tracks.length, listed.tracks.length);
    assert.notStrictEqual(outside.status, 200);
  });
  const player = fs.readFileSync(path.join(__dirname, '..', 'public', 'muzak.js'), 'utf8');
  check('the player reads the files back note for note', () => {
    const win = { addEventListener() {} };
    new Function('window', 'TextDecoder', player)(win, require('util').TextDecoder);
    for (const t of music.TUNES) {
      const d = made[t.id + '.mid'];
      const song = win.QMMuzak.parse(d.buffer.slice(d.byteOffset, d.byteOffset + d.length));
      assert.strictEqual(song.notes.length, music.build(t).events.length, t.title);
      assert.strictEqual(song.title, t.title);
      assert.ok(Math.abs(song.seconds - listed.tracks.find((x) => x.id === t.id).seconds) < 3, t.title);
      for (let i = 1; i < song.notes.length; i++) assert.ok(song.notes[i].t >= song.notes[i - 1].t);
    }
  });
  check('only the telly loads the player: phones stay silent', () => {
    const page = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', name), 'utf8');
    assert.ok(page('host.html').includes('/muzak.js'));
    for (const name of ['play.html', 'remote.html', 'index.html', 'santa.html']) assert.ok(!page(name).includes('/muzak.js'), name);
  });

  const g = await post('/api/host', { type: 'general', pace: 'normal' }, dan);
  const pin = g.body.pin, hTok = g.body.token;
  const seat = (await post('/api/join', { pin }, sonia)).body.token;
  const rTok = (await post('/api/remote', { pin }, dan)).body.token;
  const telly = stream(pin, hTok), remote = stream(pin, rTok), phone = stream(pin, seat);
  const act = (token, body) => post('/api/action', Object.assign({ pin, token }, body));
  await wait(120);
  check('a new game starts with the music on, and the telly and the remote are both told', () => {
    assert.deepStrictEqual(telly.latest().music, { on: true, skip: 0 });
    assert.deepStrictEqual(remote.latest().music, { on: true, skip: 0 });
    assert.strictEqual(phone.latest().music, undefined);
  });
  await act(rTok, { action: 'music', skip: true });
  await wait(60);
  check('the remote can ask for a different tune', () => assert.deepStrictEqual(telly.latest().music, { on: true, skip: 1 }));
  await act(rTok, { action: 'music', on: false });
  await wait(60);
  check('and turn the music off', () => assert.deepStrictEqual(telly.latest().music, { on: false, skip: 1 }));
  await act(hTok, { action: 'music' });
  await wait(60);
  check('the telly can turn it back on', () => assert.deepStrictEqual(remote.latest().music, { on: true, skip: 1 }));
  const cheeky = await act(seat, { action: 'music', on: false });
  await wait(60);
  check('a player cannot touch the music', () => {
    assert.notStrictEqual(cheeky.status, 200);
    assert.strictEqual(telly.latest().music.on, true);
  });
  for (const s of [telly, remote, phone]) s.close();
  const quiet = await post('/api/host', { type: 'general', pace: 'normal', music: false }, dan);
  const quietTelly = stream(quiet.body.pin, quiet.body.token);
  await wait(120);
  check('a host who turned it off last time starts the next game without it', () => assert.strictEqual(quietTelly.latest().music.on, false));
  quietTelly.close();
  })();

  // --- one open game for each host -----------------------------------------
  await (async () => {
    app.HOSTING.onePer = true;
    for (const [pin, g] of app.games) if (g.host.name === 'Isla') app.games.delete(pin);
    const first = await post('/api/host', { type: 'christmas' }, isla);
    const second = await post('/api/host', { type: 'film' }, isla);
    const wrong = await post('/api/host', { type: 'film', replace: '0000' }, isla);
    const screen = await post('/api/screen', { pin: first.body.pin }, isla);
    const nosy = await post('/api/screen', { pin: first.body.pin }, sonia);
    const stillThere = app.games.has(first.body.pin);
    const swapped = await post('/api/host', { type: 'film', replace: first.body.pin }, isla);
    check('a host has one open game, and must end it to open another', () => {
      assert.strictEqual(first.status, 200);
      assert.strictEqual(second.status, 409);
      assert.strictEqual(second.body.open.pin, first.body.pin);
      assert.strictEqual(wrong.status, 409, 'a stale PIN ends nothing');
      assert.ok(stillThere);
      assert.strictEqual(swapped.status, 200);
      assert.ok(!app.games.has(first.body.pin) && app.games.has(swapped.body.pin));
    });
    check('only the host can bring up the telly screen of their game', () => {
      assert.strictEqual(screen.body.token, first.body.token);
      assert.strictEqual(nosy.status, 403);
      assert.ok(!nosy.body.token);
    });
    app.games.get(swapped.body.pin).stage = 'final';
    const after = await post('/api/host', { type: 'film' }, isla);
    const again = await post('/api/action', { pin: swapped.body.pin, token: swapped.body.token, action: 'resetScores' });
    check('a finished game does not count, but cannot restart beside a new one', () => {
      assert.strictEqual(after.status, 200);
      assert.strictEqual(again.status, 409);
    });
    app.games.delete(swapped.body.pin); app.games.delete(after.body.pin);
    app.HOSTING.onePer = false;
  })();

  await (async () => {
    // Ended with nothing scored, a game just goes. With points, it goes to the final scores.
    const empty = (await post('/api/host', { type: 'film' }, dan)).body;
    const nosy = await post('/api/end', { pin: empty.pin }, sonia);
    const gone = await post('/api/end', { pin: empty.pin }, dan);
    const h = (await post('/api/host', { type: 'christmas' }, dan)).body;
    const seat = (await post('/api/join', { pin: h.pin }, sonia)).body.token;
    const byPlayer = await post('/api/action', { pin: h.pin, token: seat, action: 'endGame' });
    const g = app.games.get(h.pin), telly = stream(h.pin, h.token);
    const begin = (id) => post('/api/action', { pin: h.pin, token: h.token, action: 'startRound', round: g.rounds.findIndex((r) => r.id === id) });
    await begin('first-lines');
    for (let i = 0; i < 80 && g.stage !== 'question'; i++) await wait(25);
    await wait(60);
    const quiet = telly.latest().round.sound;
    [...g.players.values()][0].score = 700;
    const ended = await post('/api/action', { pin: h.pin, token: h.token, action: 'endGame' });
    await wait(60);
    check('the host can end a game from anywhere, and only the host', () => {
      assert.strictEqual(nosy.status, 403);
      assert.strictEqual(gone.status, 200);
      assert.ok(!app.games.has(empty.pin));
      assert.notStrictEqual(byPlayer.status, 200);
      assert.strictEqual(ended.status, 200);
      assert.strictEqual(g.stage, 'final');
      assert.strictEqual(telly.latest().players[0].score, 700);
    });
    await post('/api/action', { pin: h.pin, token: h.token, action: 'resetScores' });
    const sounds = {};
    for (const id of ['christmas-film-clips', 'beat-the-intro-hits', 'music-at-the-movies']) {
      await begin(id);
      await wait(60);
      sounds[id] = telly.latest().round.sound;
      await post('/api/action', { pin: h.pin, token: h.token, action: 'menu' });
    }
    check('the telly knows which rounds the jukebox may play through', () => {
      assert.strictEqual(quiet, '');
      assert.deepStrictEqual(sounds, { 'christmas-film-clips': 'always', 'beat-the-intro-hits': 'always', 'music-at-the-movies': 'spotify' });
    });
    telly.close();
    app.games.delete(h.pin);
  })();

  check('the YouTube film round is whole', () => {
    const clips = app.QUIZ.rounds.find((r) => r.id === 'christmas-film-clips');
    assert.strictEqual(clips.kind, 'video');
    assert.strictEqual(new Set(clips.questions.map((q) => q.video.id)).size, clips.questions.length);
    for (const q of clips.questions) {
      assert.ok(/^[\w-]{11}$/.test(q.video.id) && q.video.end > q.video.start && q.video.end - q.video.start <= 20);
      assert.strictEqual(new Set(q.a).size, 4);
      assert.ok(q.a[q.c] && q.note);
    }
    for (const type of ['christmas', 'film']) assert.ok(app.roundsFor(type, 'nobody').some((r) => r.id === clips.id), type);
    assert.ok(!app.roundsFor('music', 'nobody').some((r) => r.id === clips.id));
  });

  await (async () => {
    const usual = Object.assign({}, app.PRETEND_PACE);
    app.PRETEND_PACE.soonest = 60000; app.PRETEND_PACE.spread = 0;
    const h = await post('/api/host', { type: 'film' }, dan), pin = h.body.pin, tok = h.body.token;
    const seat = (await post('/api/join', { pin }, sonia)).body.token;
    const act = (token, body) => post('/api/action', Object.assign({ pin, token }, body));
    await act(tok, { action: 'pretend' });
    const g = app.games.get(pin);
    await act(tok, { action: 'startRound', round: g.rounds.findIndex((r) => r.id === 'christmas-film-clips') });
    for (let i = 0; i < 80 && g.stage !== 'question'; i++) await wait(25);
    await wait(100);
    const before = g.answers.size, t0 = Date.now();
    await act(seat, { action: 'answer', choice: 0 });
    for (let i = 0; i < 80 && g.stage === 'question'; i++) await wait(25);
    check('pretend players answer straight after the first real answer', () => {
      assert.strictEqual(before, 0);
      assert.strictEqual(g.stage, 'reveal');
      assert.ok(Date.now() - t0 < 1500);
    });
    app.games.delete(pin);
    Object.assign(app.PRETEND_PACE, usual);
  })();

  // --- pretend players, for trying a game out alone -------------------------
  await (async () => {
  const realRandom = Math.random;
  const pace = Object.assign({}, app.PRETEND_PACE);
  app.PRETEND_PACE.soonest = 40; app.PRETEND_PACE.spread = 40;
  const g = await post('/api/host', { type: 'christmas', pace: 'normal', buzzers: 'phone' }, dan);
  const pin = g.body.pin, hTok = g.body.token;
  const rTok = (await post('/api/remote', { pin }, dan)).body.token;
  const telly = stream(pin, hTok), remote = stream(pin, rTok);
  const act = (token, body) => post('/api/action', Object.assign({ pin, token }, body));
  const start = async (pick) => {
    await act(hTok, { action: 'menu' });
    await wait(60);
    const round = telly.latest().rounds.find(pick);
    await act(hTok, { action: 'startRound', round: round.index });
    await wait(60);
    return round;
  };
  const until = async (test, ms) => { for (let i = 0; i < (ms || 3000) / 25 && !test(); i++) await wait(25); return test(); };
  await wait(100);
  check('a game starts with no pretend players', () => {
    assert.strictEqual(telly.latest().pretend, 0);
    assert.strictEqual(telly.latest().playerCount, 0);
  });
  await act(rTok, { action: 'pretend', on: true });
  await act(hTok, { action: 'pretend', on: true });
  await wait(60);
  check('the host can add three, once, and they are marked as pretend', () => {
    const v = telly.latest();
    assert.strictEqual(v.pretend, 3);
    assert.strictEqual(v.playerCount, 3);
    assert.deepStrictEqual(v.players.map((p) => p.name).sort(), app.PRETEND_NAMES.slice().sort());
    assert.ok(v.players.every((p) => p.pretend === true));
    assert.strictEqual(remote.latest().pretend, 3);
    assert.deepStrictEqual(v.teams.a.players.length + v.teams.b.players.length, 3);
  });

  // Always right, always keen: takes the luck out of what follows.
  Math.random = () => 0.1;
  const quiz = await start((r) => r.kind === 'quiz');
  const quizDone = await until(() => telly.latest().stage === 'reveal');
  check('they answer an ordinary question by themselves, and it goes to the answer', () => {
    assert.ok(quizDone, 'still waiting in ' + quiz.name);
    const v = telly.latest();
    assert.strictEqual(v.tally.reduce((a, b) => a + b, 0), 3);
    assert.ok(v.players.every((p) => p.last && p.last.correct && p.score > 0));
  });
  Math.random = realRandom;
  await act(hTok, { action: 'next' });
  const mixed = await until(() => telly.latest().stage === 'reveal');
  check('left to chance they still all answer, with something on the list', () => {
    assert.ok(mixed);
    assert.strictEqual(telly.latest().tally.reduce((a, b) => a + b, 0), 3);
  });

  await start((r) => r.kind === 'closest');
  const closestDone = await until(() => telly.latest().stage === 'reveal');
  check('closest wins: each types a number', () => {
    assert.ok(closestDone);
    const rows = telly.latest().party.guesses;
    assert.strictEqual(rows.length, 3);
    assert.ok(rows.every((r) => Number.isInteger(r.guess)));
  });

  await start((r) => r.kind === 'bluff');
  const voting = await until(() => telly.latest().party && telly.latest().party.phase === 'vote');
  const fakes = voting ? telly.latest().party.options.map((o) => o.text) : [];
  const bluffDone = await until(() => telly.latest().stage === 'reveal');
  check('bluff: each writes a different fake, then each votes for something that is not their own', () => {
    assert.ok(voting && bluffDone);
    assert.strictEqual(fakes.length, 4);
    assert.strictEqual(new Set(fakes).size, 4);
    assert.strictEqual(telly.latest().party.options.reduce((n, o) => n + o.picked.length, 0), 3);
    assert.ok(telly.latest().party.options.every((o) => !o.by.some((name) => o.picked.includes(name))));
  });

  await start((r) => r.kind === 'wager');
  const asked = await until(() => telly.latest().party && telly.latest().party.phase === 'ask');
  const wagerDone = await until(() => telly.latest().stage === 'reveal');
  check('double or nothing: each stakes, then each answers', () => { assert.ok(asked, 'stakes'); assert.ok(wagerDone, 'answers'); });

  await start((r) => r.kind === 'timeline');
  const placed = await until(() => telly.latest().stage === 'reveal');
  check('timeline: each puts the card somewhere on their line', () => {
    assert.ok(placed);
    assert.ok(telly.latest().line.players.every((p) => p.ok === true || p.ok === false));
  });

  Math.random = () => 0.1;
  await start((r) => r.kind === 'buzz');
  const buzzed = await until(() => !!(telly.latest().buzz && telly.latest().buzz.buzzed));
  check('on the phone buzzers one of them buzzes in, and the host still says right or wrong', () => {
    assert.ok(buzzed);
    assert.ok(app.PRETEND_NAMES.includes(telly.latest().buzz.buzzed.name));
    assert.strictEqual(telly.latest().stage, 'question');
  });
  await act(hTok, { action: 'judge', right: false });
  const again = await until(() => { const b = telly.latest().buzz; return !!(b && b.buzzed && b.out.length === 1 && !b.out.includes(b.buzzed.id)); });
  check('a wrong answer locks that one out and another has a go', () => assert.ok(again));
  Math.random = realRandom;

  // Every coin toss says "don't buzz": one of them is still keen, so the question never stalls.
  Math.random = () => 0.9;
  await start((r) => r.kind === 'buzz');
  const keen = await until(() => !!(telly.latest().buzz && telly.latest().buzz.buzzed));
  check('even when chance says no, one pretend player always buzzes', () => assert.ok(keen));
  Math.random = realRandom;

  await start((r) => r.kind === 'charades');
  await wait(300);
  check('charades with nobody real in: a pretend player is named, and nobody shouts', () => {
    const v = telly.latest();
    assert.ok(app.PRETEND_NAMES.includes(v.party.actor.name));
    assert.strictEqual(v.stage, 'question');
  });
  const seat = (await post('/api/join', { pin }, sonia)).body.token;
  const phone = stream(pin, seat);
  await act(hTok, { action: 'next' });
  await wait(80);
  await act(hTok, { action: 'next' });
  await wait(150);
  check('once someone real joins, they are the one who acts', () => {
    assert.strictEqual(telly.latest().stage, 'question');
    assert.strictEqual(telly.latest().party.actor.name, 'Sonia');
  });
  const cheeky = await act(seat, { action: 'pretend', on: false });
  check('a player cannot add or remove them', () => { assert.notStrictEqual(cheeky.status, 200); });
  await act(hTok, { action: 'pretend', on: false });
  await wait(80);
  check('the host removes them all at once, and real players stay', () => {
    const v = telly.latest();
    assert.strictEqual(v.pretend, 0);
    assert.deepStrictEqual(v.players.map((p) => p.name), ['Sonia']);
    assert.strictEqual(phone.latest().you.name, 'Sonia');
  });
  for (const s of [telly, remote, phone]) s.close();
  Object.assign(app.PRETEND_PACE, pace);
  })();

  // --- the answer stays up for a few seconds, then the game moves on -------
  await (async () => {
  const usual = app.AUTO_NEXT.ms;
  check('an answer stays up for five seconds unless told otherwise', () => assert.strictEqual(usual, 5000));
  app.AUTO_NEXT.ms = 250;
  const g = await post('/api/host', { type: 'christmas', pace: 'normal' }, dan);
  const pin = g.body.pin, hTok = g.body.token;
  const rTok = (await post('/api/remote', { pin }, dan)).body.token;
  const seat = (await post('/api/join', { pin }, sonia)).body.token;
  const telly = stream(pin, hTok), remote = stream(pin, rTok), phone = stream(pin, seat);
  const act = (token, body) => post('/api/action', Object.assign({ pin, token }, body));
  const until = async (test, ms) => { for (let i = 0; i < (ms || 3000) / 20 && !test(); i++) await wait(20); return test(); };
  await wait(80);
  const quiz = telly.latest().rounds.find((r) => r.kind === 'quiz');
  await act(hTok, { action: 'startRound', round: quiz.index });
  await wait(60);
  check('nothing counts down while the question is being answered', () => {
    assert.strictEqual(telly.latest().stage, 'question');
    assert.strictEqual(telly.latest().next, undefined);
  });
  await act(seat, { action: 'answer', choice: 0 });
  await until(() => telly.latest().stage === 'reveal');
  check('with the answer up, every screen is told how long is left', () => {
    for (const v of [telly.latest(), remote.latest(), phone.latest()]) {
      assert.strictEqual(v.stage, 'reveal');
      assert.strictEqual(v.next.ms, 250);
      assert.ok(v.next.in > 0 && v.next.in <= 250, String(v.next.in));
      assert.strictEqual(v.waiting, false);
    }
  });
  const moved = await until(() => telly.latest().stage === 'question' && telly.latest().progress.n === 2, 1500);
  check('then the next question comes up by itself', () => assert.ok(moved));

  // A tap meant for a screen that has already moved on does nothing.
  const onQ = telly.latest().qi;
  check('the remote is told which question is up', () => assert.strictEqual(typeof onQ, 'number'));
  const late = await act(rTok, { action: 'next', from: 'reveal', qi: onQ - 1 });
  await wait(60);
  check('a late Next from the last answer screen does not skip this question', () => {
    assert.strictEqual(late.body.stale, true);
    assert.strictEqual(telly.latest().stage, 'question');
    assert.strictEqual(telly.latest().qi, onQ);
  });
  const stillUp = await act(rTok, { action: 'next', from: 'ready', qi: onQ });
  await wait(60);
  check('a Next pressed on the count-in, landing once the question is up, does not show the answer', () => {
    assert.strictEqual(stillUp.body.stale, true);
    assert.strictEqual(telly.latest().stage, 'question');
  });

  await act(hTok, { action: 'next' });
  await until(() => telly.latest().stage === 'reveal');
  await act(rTok, { action: 'wait', on: true });
  await wait(450);
  check('Wait keeps the answer up for as long as the host likes', () => {
    const v = telly.latest();
    assert.strictEqual(v.stage, 'reveal');
    assert.strictEqual(v.progress.n, 2);
    assert.strictEqual(v.next, null);
    assert.strictEqual(v.waiting, true);
    assert.strictEqual(phone.latest().next, null);
  });
  await act(seat, { action: 'wait', on: false });
  await wait(60);
  check('a player cannot hurry it along', () => { assert.notStrictEqual(telly.latest().progress.n, 3); assert.strictEqual(telly.latest().stage, 'reveal'); });
  await act(hTok, { action: 'wait', on: false });
  await wait(40);
  check('Carry on starts the count again from the top', () => {
    const v = telly.latest();
    assert.strictEqual(v.waiting, false);
    assert.ok(v.next && v.next.in > 150, JSON.stringify(v.next));
  });
  const again = await until(() => telly.latest().stage === 'question' && telly.latest().progress.n === 3, 1500);
  check('the game moves on after Carry on', () => assert.ok(again));

  await act(hTok, { action: 'next' });
  await until(() => telly.latest().stage === 'reveal');
  await post('/api/action', { pin, token: rTok, action: 'cue', cue: 'tune' });
  await wait(400);
  check('playing something from the remote once the answer is up makes the game wait', () => {
    assert.strictEqual(telly.latest().stage, 'reveal');
    assert.strictEqual(telly.latest().waiting, true);
  });
  await act(hTok, { action: 'next' });
  await wait(60);
  check('Next still moves on at once, and the wait does not carry over', () => {
    assert.strictEqual(telly.latest().stage, 'question');
    assert.strictEqual(telly.latest().progress.n, 4);
  });
  // Run out the rest of the round without touching anything but the first reveal of each.
  for (let n = 4; n <= quiz.questions; n++) {
    await until(() => telly.latest().stage === 'question' && telly.latest().progress.n === n, 1500);
    await act(hTok, { action: 'next' });
  }
  const ended = await until(() => telly.latest().stage === 'roundend', 1500);
  check('after the last answer it goes to the scores by itself', () => assert.ok(ended, telly.latest().stage));
  await wait(400);
  check('and stops there', () => assert.strictEqual(telly.latest().stage, 'roundend'));

  const boards = telly.latest().rounds.find((r) => r.kind === 'survey');
  await act(hTok, { action: 'startRound', round: boards.index });
  await wait(60);
  await act(hTok, { action: 'reveal' });
  await wait(450);
  check('a top-answers board is left for the host to finish by hand', () => {
    const v = telly.latest();
    assert.strictEqual(v.stage, 'reveal');
    assert.strictEqual(v.next, null);
  });
  for (const s of [telly, remote, phone]) s.close();
  app.AUTO_NEXT.ms = usual;
  })();

  // --- three, two, one before each question --------------------------------
  await (async () => {
  check('the count before a question is three seconds', () => assert.strictEqual(READY_MS, 3000));
  app.READY.ms = 300;
  const usual = app.AUTO_NEXT.ms;
  app.AUTO_NEXT.ms = 200;
  const g = await post('/api/host', { type: 'christmas', pace: 'normal' }, dan);
  const pin = g.body.pin, hTok = g.body.token;
  const rTok = (await post('/api/remote', { pin }, dan)).body.token;
  const seat = (await post('/api/join', { pin }, sonia)).body.token;
  const telly = stream(pin, hTok), remote = stream(pin, rTok), phone = stream(pin, seat);
  const act = (token, body) => post('/api/action', Object.assign({ pin, token }, body));
  const until = async (test, ms) => { for (let i = 0; i < (ms || 3000) / 20 && !test(); i++) await wait(20); return test(); };
  await wait(80);
  const quiz = telly.latest().rounds.find((r) => r.kind === 'quiz');
  await act(hTok, { action: 'startRound', round: quiz.index });
  await wait(60);
  check('starting a round begins the count, and gives nothing of the question away', () => {
    for (const v of [telly.latest(), remote.latest(), phone.latest()]) {
      assert.strictEqual(v.stage, 'ready');
      assert.strictEqual(v.ready.ms, 300);
      assert.ok(v.ready.in > 0 && v.ready.in <= 300);
      assert.strictEqual(v.round.name, quiz.name);
      assert.strictEqual(v.progress.n, 1);
      assert.strictEqual(v.question, undefined);
      assert.strictEqual(v.secret, undefined);
      assert.strictEqual(v.optionCount, undefined);
    }
  });
  const early = await act(seat, { action: 'answer', choice: 0 });
  check('nobody can answer before it starts', () => assert.notStrictEqual(early.status, 200));
  const started = await until(() => telly.latest().stage === 'question', 1500);
  check('then the question comes up, with its whole clock', () => {
    assert.ok(started);
    const v = telly.latest();
    assert.ok(v.deadline - Date.now() > v.limitMs - 500);
    assert.strictEqual(v.ready, undefined);
    assert.strictEqual(phone.latest().optionCount, 4);
  });
  await act(seat, { action: 'answer', choice: 0 });
  await until(() => telly.latest().stage === 'reveal');
  const counted = await until(() => telly.latest().stage === 'ready' && telly.latest().progress.n === 2, 1500);
  check('after the answer the game counts in the next question by itself', () => assert.ok(counted));
  await act(rTok, { action: 'next' });
  await wait(50);
  check('Next during the count starts the question there and then', () => {
    assert.strictEqual(telly.latest().stage, 'question');
    assert.strictEqual(telly.latest().progress.n, 2);
  });
  await act(hTok, { action: 'next' });
  await until(() => telly.latest().stage === 'ready' && telly.latest().progress.n === 3, 1500);
  await act(hTok, { action: 'menu' });
  await wait(450);
  check('ending the round during the count stops it', () => assert.strictEqual(telly.latest().stage, 'lobby'));
  const boards = telly.latest().rounds.find((r) => r.kind === 'survey');
  await act(hTok, { action: 'startRound', round: boards.index });
  await wait(60);
  check('a top-answers board opens on its teams, with no count', () => assert.strictEqual(telly.latest().stage, 'question'));
  for (const s of [telly, remote, phone]) s.close();
  app.READY.ms = 0;
  app.AUTO_NEXT.ms = usual;
  })();

  // --- Christmas Invaders, and scores carried over a restart -----------------
  await (async () => {
  const I = require('../invaders.js');
  const sim = I.create([true, true]);
  let secs = 0;
  while (!sim.over && secs < 900) { I.step(sim, 0.066); secs += 0.066; }
  check('two sleighs left to themselves play a whole game of invaders', () => {
    assert.ok(sim.over); assert.ok(sim.players.some((p) => p.score > 0));
    assert.strictEqual(I.frame(sim).a.length, 8);
  });
  const lone = I.create([false]);
  lone.players[0].fire = true;
  for (let i = 0; i < 60; i++) I.step(lone, 0.066);
  check('holding throw sends snowballs up, and one in the column scores', () => assert.ok(lone.players[0].score > 0 || lone.shots.length > 0));

  const people = app.store.get('people'), id = (n) => people.find((x) => x.name === n).id;
  const keepLeague = app.store.get('league'), keepPending = app.store.get('leaguePending');
  await app.store.set('league', { season: 1, startedAt: Date.now(), people: {}, games: [] });
  const record = (rid, hostId, at) => ({ id: rid, at, type: 'x', host: { id: hostId, name: 'x', title: '' }, rounds: 2,
    players: [{ id: id('Dan'), name: 'Dan', score: 700 }, { id: id('Sonia'), name: 'Sonia', score: 1200 }],
    roundLog: [{ played: [id('Dan'), id('Sonia')], winners: [id('Sonia')] }, { played: [id('Dan'), id('Sonia')], winners: [id('Dan')] }] });
  await app.store.set('leaguePending', { fresh: record('fresh', id('Dan'), Date.now() - 60000), old: record('old', id('Dan'), Date.now() - app.CARRY.ms - 1000) });
  app.settlePending(true);
  await wait(30);
  check('after a restart a recent unfinished game waits for its host, and an old one goes on the table', () => {
    assert.deepStrictEqual(Object.keys(app.store.get('leaguePending')), ['fresh']);
    assert.strictEqual(app.store.get('league').games.length, 1);
    assert.strictEqual(app.carryFor(id('Dan')).id, 'fresh');
    assert.strictEqual(app.carryFor(id('Sonia')), null);
  });
  const g = await post('/api/host', { type: 'christmas', pace: 'normal' }, dan);
  const pin = g.body.pin, hTok = g.body.token;
  const seat = (await post('/api/join', { pin }, sonia)).body.token;
  const seat2 = (await post('/api/join', { pin }, isla)).body.token;
  const telly = stream(pin, hTok), phone = stream(pin, seat), watcher = stream(pin, seat2);
  const act = (token, body) => post('/api/action', Object.assign({ pin, token }, body));
  const until = async (test, ms) => { for (let i = 0; i < (ms || 3000) / 20 && !test(); i++) await wait(20); return test(); };
  await wait(80);
  check('the host’s next game starts everyone on the points they had', () => {
    assert.strictEqual(phone.latest().you.score, 1200);
    assert.strictEqual(watcher.latest().you.score, 0);
    assert.strictEqual(telly.latest().carried, true);
  });

  const early = await act(seat, { action: 'invSit' });
  check('there are no invaders until the host starts them', () => assert.notStrictEqual(early.status, 200));
  await act(hTok, { action: 'invaders' });
  await wait(50);
  check('the telly asks for two players', () => { assert.strictEqual(telly.latest().stage, 'inv'); assert.strictEqual(telly.latest().inv.needs, 2); assert.strictEqual(phone.latest().inv.maySit, true); });
  await act(seat, { action: 'invSit' });
  await wait(50);
  check('one in, one to come', () => { assert.strictEqual(telly.latest().inv.needs, 1); assert.strictEqual(phone.latest().inv.mine, 0); assert.strictEqual(watcher.latest().inv.maySit, true); });
  await act(hTok, { action: 'invGo' });
  const going = await until(() => telly.others.some((o) => o.event === 'inv') && watcher.others.some((o) => o.event === 'inv'));
  check('the host can start it with one, and every screen gets the game', () => { assert.ok(going); assert.strictEqual(telly.latest().inv.phase, 'play'); assert.deepStrictEqual(telly.latest().inv.names, ['Sonia']); });
  const steer = await act(seat, { action: 'inv', move: 1, fire: true });
  const cheek = await act(seat2, { action: 'inv', move: 1, fire: true });
  check('only whoever is playing can steer', () => { assert.strictEqual(steer.status, 200); assert.notStrictEqual(cheek.status, 200); });
  const x0 = telly.others.filter((o) => o.event === 'inv').pop().data.p[0][0];
  await wait(2100);
  const later = telly.others.filter((o) => o.event === 'inv').pop().data;
  check('the sleigh goes where it is steered, and throws', () => { assert.ok(later.p[0][0] > x0 + 5, x0 + ' ' + later.p[0][0]); assert.ok(later.s.length > 0 || later.p[0][2] > 0); });
  await act(hTok, { action: 'invaders' });
  await act(seat, { action: 'invSit' }); await act(seat2, { action: 'invSit' });
  await wait(60);
  check('two tapping Play start it themselves', () => { assert.strictEqual(telly.latest().inv.phase, 'play'); assert.deepStrictEqual(telly.latest().inv.names, ['Sonia', 'Isla']); assert.strictEqual(watcher.latest().inv.mine, 1); });
  await act(hTok, { action: 'menu' });
  await wait(60);
  const count = telly.others.length;
  await wait(250);
  check('back to the rounds stops it, with nobody’s quiz points touched', () => {
    assert.strictEqual(telly.latest().stage, 'lobby'); assert.strictEqual(telly.others.length, count);
    assert.strictEqual(phone.latest().you.score, 1200);
  });
  await act(hTok, { action: 'endGame' });
  await wait(60);
  const lg = app.store.get('league');
  check('ending the carried game puts it on the table once, with its rounds', () => {
    assert.strictEqual(lg.games.length, 2);
    assert.strictEqual(lg.people[id('Sonia')].games, 2); assert.strictEqual(lg.people[id('Sonia')].roundWins, 2);
    assert.deepStrictEqual(app.store.get('leaguePending'), {});
  });
  for (const s of [telly, phone, watcher]) s.close();
  await app.store.set('league', keepLeague); await app.store.set('leaguePending', keepPending || {});
  })();

  // --- last place picks the next round --------------------------------------
  await (async () => {
  const g = await post('/api/host', { type: 'christmas', pace: 'normal' }, dan);
  const pin = g.body.pin, hTok = g.body.token;
  const a1 = (await post('/api/join', { pin }, sonia)).body.token, a2 = (await post('/api/join', { pin }, isla)).body.token;
  const telly = stream(pin, hTok), top = stream(pin, a1), bottom = stream(pin, a2);
  const act = (token, body) => post('/api/action', Object.assign({ pin, token }, body));
  const until = async (test, ms) => { for (let i = 0; i < (ms || 3000) / 20 && !test(); i++) await wait(20); return test(); };
  await wait(80);
  check('nobody chooses before a round has been played', () => assert.strictEqual(bottom.latest().chooser, undefined));
  const quiz = telly.latest().rounds.find((r) => r.kind === 'quiz');
  await act(hTok, { action: 'startRound', round: quiz.index });
  await until(() => telly.latest().stage === 'question');
  await act(a1, { action: 'answer', choice: telly.latest().answerIndex === undefined ? 0 : telly.latest().answerIndex });
  for (let i = 0; i < 80 && telly.latest().stage !== 'roundend'; i++) { await act(hTok, { action: 'next' }); await wait(15); }
  // Whoever has fewer points is last; with a tie, the later name.
  const last = telly.latest().players.slice().sort((x, y) => y.score - x.score || x.name.localeCompare(y.name)).filter((p) => !p.pretend).pop().name;
  const lastStream = last === 'Isla' ? bottom : top, otherStream = last === 'Isla' ? top : bottom, lastTok = last === 'Isla' ? a2 : a1, otherTok = last === 'Isla' ? a1 : a2;
  check('when the round ends, whoever is last is shown the rounds still to play', () => {
    assert.strictEqual(telly.latest().stage, 'roundend');
    assert.strictEqual(telly.latest().chooser.name, last);
    assert.strictEqual(telly.latest().chooser.rounds, undefined);
    assert.strictEqual(lastStream.latest().chooser.you, true);
    assert.ok(lastStream.latest().chooser.rounds.length === telly.latest().rounds.length - 1);
    assert.ok(!lastStream.latest().chooser.rounds.some((r) => r.index === quiz.index));
    assert.strictEqual(otherStream.latest().chooser.rounds, undefined);
  });
  const want = lastStream.latest().chooser.rounds.find((r) => r.kind === 'quiz') || lastStream.latest().chooser.rounds[0];
  const cheek = await act(otherTok, { action: 'pickRound', round: want.index });
  const again = await act(lastTok, { action: 'pickRound', round: quiz.index });
  check('only they can choose, and only a round not yet played', () => { assert.notStrictEqual(cheek.status, 200); assert.notStrictEqual(again.status, 200); });
  const picked = await act(lastTok, { action: 'pickRound', round: want.index });
  await wait(60);
  check('their pick starts that round', () => { assert.strictEqual(picked.status, 200); assert.strictEqual(telly.latest().round.name, want.name); assert.strictEqual(telly.latest().chooser, undefined); });
  await act(hTok, { action: 'endGame' });
  for (const s of [telly, top, bottom]) s.close();
  })();

  // --- hand over host ---------------------------------------------------------
  await (async () => {
  const g = await post('/api/host', { type: 'christmas', pace: 'normal' }, dan);
  const pin = g.body.pin, hTok = g.body.token;
  const rTok = (await post('/api/remote', { pin }, dan)).body.token;
  const a1 = (await post('/api/join', { pin }, sonia)).body.token, a2 = (await post('/api/join', { pin }, isla)).body.token;
  const telly = stream(pin, hTok), s1 = stream(pin, a1), s2 = stream(pin, a2);
  const act = (token, body) => post('/api/action', Object.assign({ pin, token }, body));
  await wait(80);
  // Give them something to keep.
  app.gameOf(pin).players.get(a1).score = 900; app.gameOf(pin).players.get(a2).score = 400;
  check('between rounds the host is offered the players to hand over to', () => assert.deepStrictEqual(telly.latest().handTo.map((p) => p.name).sort(), ['Isla', 'Sonia']));
  const oldRemoteStream = stream(pin, rTok);
  await wait(40);
  const cheek = await act(a1, { action: 'handOver', to: 'sonia' });
  const nobody = await act(rTok, { action: 'handOver', to: 'rachel' });
  check('only the host hands over, and only to someone in the game', () => { assert.notStrictEqual(cheek.status, 200); assert.notStrictEqual(nobody.status, 200); });
  const done = await act(rTok, { action: 'handOver', to: 'sonia' });
  await wait(80);
  check('the new host is the host, and is told so on their phone', () => {
    assert.strictEqual(done.status, 200);
    assert.strictEqual(telly.latest().host.name, 'Sonia');
    assert.ok(s1.others.some((o) => o.event === 'hosting'));
    assert.strictEqual(telly.latest().playerCount, 1);
  });
  const oldRemote = await act(rTok, { action: 'menu' });
  const newR = await post('/api/remote', { pin }, sonia), danR = await post('/api/remote', { pin }, dan);
  check('the old remote stops, and the new host gets theirs', () => {
    assert.notStrictEqual(oldRemote.status, 200); assert.strictEqual(newR.status, 200); assert.notStrictEqual(danR.status, 200);
  });
  const stillTelly = await post('/api/screen', { pin }, dan);
  check('the telly carries on, even on the old host’s laptop', () => { assert.strictEqual(stillTelly.status, 200); assert.strictEqual(stillTelly.body.token, hTok); });
  const danSeat = (await post('/api/join', { pin }, dan)).body.token;
  const s3 = stream(pin, danSeat);
  await wait(80);
  check('the old host joins as a player, and everyone else keeps their points', () => {
    assert.strictEqual(s3.latest().hostHere, false); assert.strictEqual(s2.latest().hostHere, false);
    assert.strictEqual(s3.latest().you.score, 0);
    assert.strictEqual(s2.latest().you.score, 400);
  });
  await act(newR.body.token, { action: 'handOver', to: 'dan' });
  const back = (await post('/api/join', { pin }, sonia)).body.token;
  const s4 = stream(pin, back);
  await wait(80);
  const hp = stream(pin, (await post('/api/join', { pin }, dan)).body.token);
  await wait(80);
  check('a host playing on their own phone is pointed at the remote', () => { assert.strictEqual(hp.latest().hostHere, true); hp.close(); });
  check('handing back, the one who hosted gets their points back when they rejoin', () => {
    assert.strictEqual(telly.latest().host.name, 'Dan'); assert.strictEqual(s4.latest().you.score, 900);
  });
  await act((await post('/api/remote', { pin }, dan)).body.token, { action: 'endGame' });
  for (const s of [telly, s1, s2, s3, s4, oldRemoteStream]) s.close();
  })();

  // --- a round somebody wrote rests for 24 hours too ---------------------------
  await (async () => {
  const mk = (n) => ({ q: 'Own geography question number ' + n + '?', a: ['Alpha ' + n, 'Beta', 'Gamma', 'Delta'], c: 0 });
  const round = { id: 'own-geo', name: 'My Geography', kind: 'quiz', topic: 'geography', own: true, questions: [mk(1), mk(2), mk(3)] };
  const game = app.createGame({ host: { id: 'dan', name: 'Dan', title: '' }, type: 'general', pace: 'normal', rounds: [round], buzzers: 'phone', music: false });
  const log = app.askedLog(), before = log.length;
  const dealt = app.DEAL.on; app.DEAL.on = true;
  for (const n of [1, 2]) { const k = app.aboutQuestion(round, mk(n)); log.push({ at: Date.now(), key: k.key, subjects: [], text: '', quotes: [], q: '', answer: '', round: 'My Geography', kind: 'quiz', host: 'Dan' }); }
  const act = (body) => post('/api/action', Object.assign({ pin: game.pin, token: game.hostToken }, body));
  await act({ action: 'startRound', round: 0 });
  check('a round you wrote leaves out what was asked in the last 24 hours', () => assert.deepStrictEqual(game.rounds[0].questions.map((q) => q.q), [mk(3).q]));
  await act({ action: 'endRound' });
  const refused = await act({ action: 'startRound', round: 0 });
  check('once all of it has been asked it will not start by accident', () => assert.notStrictEqual(refused.status, 200));
  const onPurpose = await act({ action: 'startRound', round: 0, again: true });
  check('its host can repeat it on purpose, in full and in order', () => { assert.strictEqual(onPurpose.status, 200); assert.deepStrictEqual(game.rounds[0].questions.map((q) => q.q), [mk(1).q, mk(2).q, mk(3).q]); });
  await act({ action: 'endGame' });
  log.splice(before); app.DEAL.on = dealt;
  })();

  // --- most niche wins ---------------------------------------------------------
  await (async () => {
  check('most niche wins gives 45 seconds to type', () => assert.strictEqual(app.NICHE.seconds, 45));
  const g = await post('/api/host', { type: 'christmas', pace: 'normal' }, dan);
  const pin = g.body.pin, hTok = g.body.token;
  const rTok = (await post('/api/remote', { pin }, dan)).body.token;
  const a1 = (await post('/api/join', { pin }, sonia)).body.token, a2 = (await post('/api/join', { pin }, isla)).body.token;
  const telly = stream(pin, hTok), remote = stream(pin, rTok), p1 = stream(pin, a1), p2 = stream(pin, a2);
  const act = (token, body) => post('/api/action', Object.assign({ pin, token }, body));
  const until = async (test, ms) => { for (let i = 0; i < (ms || 3000) / 20 && !test(); i++) await wait(20); return test(); };
  await wait(80);
  const round = telly.latest().rounds.find((r) => r.kind === 'niche');
  const cheeky = await act(a1, { action: 'markRound', round: round.index, mark: 'played' });
  await act(rTok, { action: 'markRound', round: round.index, mark: 'played' });
  await wait(60);
  const markedPlayed = telly.latest().rounds[round.index].mark;
  await act(hTok, { action: 'markRound', round: round.index, mark: 'todo' });
  await wait(60);
  check('the host, and only the host, marks a round played or to do by hand', () => {
    assert.notStrictEqual(cheeky.status, 200); assert.strictEqual(markedPlayed, 'played'); assert.strictEqual(telly.latest().rounds[round.index].mark, 'todo');
  });
  check('there is a ready-made Most Niche Wins round', () => assert.strictEqual(round.name, 'Most Niche Wins'));
  await act(hTok, { action: 'startRound', round: round.index });
  await until(() => telly.latest().stage === 'question');
  check('the clock is 45 seconds and the remote is shown no answer', () => {
    assert.strictEqual(telly.latest().party.phase, 'write'); assert.strictEqual(telly.latest().limitMs, 45000);
    assert.ok(!remote.latest().secret.answerText);
  });
  const early = await act(rTok, { action: 'nichePick', index: 0 });
  const blank = await act(a1, { action: 'niche', text: '   ' });
  await act(a1, { action: 'niche', text: 'Stinking Bishop' });
  const twice = await act(a1, { action: 'niche', text: 'Cheddar' });
  await until(() => telly.latest().answered === 1);
  check('one answer each, and no picking before they are in', () => { for (const r of [early, blank, twice]) assert.notStrictEqual(r.status, 200); assert.strictEqual(p1.latest().party.entry, 'Stinking Bishop'); });
  await act(a2, { action: 'niche', text: 'Cheddar' });
  await until(() => telly.latest().party.phase === 'judge');
  check('when everyone is in, the answers go up without names and the clock stops', () => {
    const v = telly.latest();
    assert.deepStrictEqual(v.party.entries.map((e) => e.text).sort(), ['Cheddar', 'Stinking Bishop']);
    assert.ok(v.party.entries.every((e) => e.name === undefined)); assert.strictEqual(v.limitMs, 0); assert.strictEqual(v.stage, 'question');
  });
  const notHost = await act(a2, { action: 'nichePick', index: 0 });
  const index = remote.latest().party.entries.findIndex((e) => e.text === 'Stinking Bishop');
  await act(rTok, { action: 'nichePick', index });
  await until(() => telly.latest().stage === 'reveal');
  check('the host picks the winner, who alone scores', () => {
    assert.notStrictEqual(notHost.status, 200);
    assert.strictEqual(telly.latest().winner, 'Sonia');
    assert.ok(telly.latest().party.entries.find((e) => e.won).name === 'Sonia');
    assert.strictEqual(p1.latest().you.score, app.NICHE.points); assert.strictEqual(p2.latest().you.score, 0);
    assert.strictEqual(p1.latest().correct, true); assert.strictEqual(p2.latest().party.winning, 'Stinking Bishop');
  });
  await act(hTok, { action: 'next' });
  await until(() => telly.latest().stage === 'question' && telly.latest().party.phase === 'write');
  await act(a1, { action: 'niche', text: 'Last Christmas' });
  await act(hTok, { action: 'next' });
  await until(() => telly.latest().party.phase === 'judge');
  await act(hTok, { action: 'next' });
  await until(() => telly.latest().stage === 'reveal');
  check('the host can stop the typing early, and can say nobody wins', () => { assert.strictEqual(telly.latest().winner, ''); assert.strictEqual(p1.latest().you.score, app.NICHE.points); });
  await act(hTok, { action: 'endGame' });
  for (const s of [telly, remote, p1, p2]) s.close();
  })();

  // --- the rules of a special round are spelt out first --------------------------
  await (async () => {
  check('a wrong answer costs 500, and the rules get nine seconds', () => { assert.strictEqual(app.PENALTY.points, 500); assert.strictEqual(RULES_MS, 9000); });
  app.READY.ms = 200; app.READY.rulesMs = 600;
  const g = await post('/api/host', { type: 'christmas', pace: 'normal' }, dan);
  const pin = g.body.pin, hTok = g.body.token;
  const seat = (await post('/api/join', { pin }, sonia)).body.token;
  const telly = stream(pin, hTok), phone = stream(pin, seat);
  const act = (token, body) => post('/api/action', Object.assign({ pin, token }, body));
  const until = async (test, ms) => { for (let i = 0; i < (ms || 3000) / 20 && !test(); i++) await wait(20); return test(); };
  await wait(80);
  check('every phone is shown the rounds between rounds, and the telly keeps its own list for the host', () => {
    assert.strictEqual(phone.latest().roundList.length, telly.latest().rounds.length);
    assert.ok(phone.latest().roundList.every((r) => r.name && r.mark === 'todo' || r.mark));
  });
  const quiz = telly.latest().rounds.find((r) => r.kind === 'quiz');
  await act(hTok, { action: 'penalty', on: true });
  await act(hTok, { action: 'startRound', round: quiz.index });
  await until(() => phone.latest().stage === 'ready');
  check('the first count of a round with wrong answers counting is the long one, with the rules', () => {
    assert.strictEqual(phone.latest().ready.rules, true); assert.strictEqual(phone.latest().ready.ms, 600); assert.strictEqual(phone.latest().round.penalty, 500);
    assert.strictEqual(phone.latest().roundList, undefined);
  });
  await until(() => telly.latest().stage === 'question');
  await act(hTok, { action: 'next' });
  await until(() => telly.latest().stage === 'reveal');
  await act(hTok, { action: 'next' });
  await until(() => telly.latest().stage === 'ready');
  check('after that the count is the usual one', () => { assert.strictEqual(telly.latest().ready.rules, false); assert.strictEqual(telly.latest().ready.ms, 200); });
  await act(hTok, { action: 'endGame' });
  for (const s of [telly, phone]) s.close();
  app.READY.ms = 0; app.READY.rulesMs = 0;
  })();

  check('What Do You Meme? is a what-happens-next round of YouTube clips with four answers each', () => {
    const r = app.QUIZ.rounds.find((x) => x.id === 'what-do-you-meme');
    assert.strictEqual(r.name, 'What Do You Meme?'); assert.strictEqual(r.kind, 'whatnext'); assert.ok(r.questions.length >= 10);
    for (const q of r.questions) { assert.ok(/^[A-Za-z0-9_-]{11}$/.test(q.video.id)); assert.ok(q.video.end > q.video.start && q.video.end <= 10); assert.strictEqual(q.a.length, 4); assert.ok(q.c >= 0 && q.c < 4); }
    assert.strictEqual(new Set(r.questions.map((q) => q.video.id)).size, r.questions.length);
  });

  // --- would you rather --------------------------------------------------------
  await (async () => {
  const g = await post('/api/host', { type: 'christmas', pace: 'normal' }, dan);
  const pin = g.body.pin, hTok = g.body.token;
  const seats = []; for (const who of [sonia, isla, autumn]) seats.push((await post('/api/join', { pin }, who)).body.token);
  const telly = stream(pin, hTok), phones = seats.map((t) => stream(pin, t));
  const act = (token, body) => post('/api/action', Object.assign({ pin, token }, body));
  const until = async (test, ms) => { for (let i = 0; i < (ms || 3000) / 20 && !test(); i++) await wait(20); return test(); };
  await wait(80);
  const round = telly.latest().rounds.find((r) => r.kind === 'rather');
  check('there is a ready-made Would You Rather round of forty', () => { assert.strictEqual(round.name, 'Would You Rather'); assert.strictEqual(round.questions, 40); });
  await act(hTok, { action: 'startRound', round: round.index });
  await until(() => phones[0].latest().stage === 'question');
  check('every phone gets the same two choices', () => { assert.strictEqual(phones[0].latest().party.names.length, 2); assert.deepStrictEqual(phones[1].latest().party.names, telly.latest().party.names); });
  await act(seats[0], { action: 'answer', choice: 0 }); await act(seats[1], { action: 'answer', choice: 0 }); await act(seats[2], { action: 'answer', choice: 1 });
  await until(() => telly.latest().stage === 'reveal');
  check('the bigger side scores, and the telly shows who chose what', () => {
    assert.strictEqual(phones[0].latest().you.score, app.LIKELY_POINTS); assert.strictEqual(phones[1].latest().you.score, app.LIKELY_POINTS); assert.strictEqual(phones[2].latest().you.score, 0);
    const top = telly.latest().party.rows.find((r) => r.top); assert.strictEqual(top.votes, 2); assert.deepStrictEqual(top.voters.slice().sort(), ['Isla', 'Sonia']);
  });
  const mine = app.tidyBank({ rounds: [{ name: 'Ours', kind: 'rather', topic: 'mixed', questions: [{ q: 'Would you rather…', a: ['be a cat', 'be a dog'] }, { q: 'Would you rather…', a: ['only one'] }] }] });
  check('your own needs both choices', () => assert.ok(mine.error && /two choices/.test(mine.error)));
  await act(hTok, { action: 'endGame' });
  for (const s of [telly].concat(phones)) s.close();
  })();

  // --- who am I? ---------------------------------------------------------------
  await (async () => {
  check('who am I: eight names a turn, 30 seconds a name, and the name dims after 20', () => { assert.strictEqual(app.HEADSUP.names, 8); assert.strictEqual(app.HEADSUP.seconds, 30); assert.strictEqual(app.HEADSUP.showMs, 20000); });
  const whoRound = app.QUIZ.rounds.find((r) => r.id === 'heads-up');
  const all = [whoRound.questions.map((q) => q.q)];
  check('it is called Who Am I?', () => assert.strictEqual(whoRound.name, 'Who Am I?'));
  check('no name is in it twice', () => { assert.strictEqual(new Set(all[0]).size, all[0].length); assert.ok(all[0].length >= 100); });
  const usual = app.HEADSUP.showMs; app.HEADSUP.showMs = 150;
  const g = await post('/api/host', { type: 'christmas', pace: 'normal' }, dan);
  const pin = g.body.pin, hTok = g.body.token;
  const rTok = (await post('/api/remote', { pin }, dan)).body.token;
  const a1 = (await post('/api/join', { pin }, sonia)).body.token, a2 = (await post('/api/join', { pin }, isla)).body.token;
  const telly = stream(pin, hTok), remote = stream(pin, rTok), p1 = stream(pin, a1), p2 = stream(pin, a2);
  const act = (token, body) => post('/api/action', Object.assign({ pin, token }, body));
  const until = async (test, ms) => { for (let i = 0; i < (ms || 3000) / 20 && !test(); i++) await wait(20); return test(); };
  await wait(80);
  await act(hTok, { action: 'startRound', round: telly.latest().rounds.find((r) => r.kind === 'headsup').index });
  await until(() => telly.latest().stage === 'question');
  const first = telly.latest().party.name;
  const guesser = [p1, p2].find((p) => p.latest().party.acting), watcher = [p1, p2].find((p) => !p.latest().party.acting);
  check('the telly and the remote have the name, and no phone does', () => {
    assert.ok(first && all.some((p) => p.includes(first))); assert.strictEqual(remote.latest().secret.answerText, first);
    assert.ok(guesser && watcher); assert.strictEqual(telly.latest().limitMs, 30000); assert.strictEqual(telly.latest().party.of, 8); assert.strictEqual(telly.latest().rounds.find((r) => r.kind === 'headsup').questions, 2);
    for (const p of [p1, p2]) assert.ok(!JSON.stringify(p.latest()).includes(first));
  });
  await wait(220);
  const peek = stream(pin, hTok);
  await wait(80);
  const dimmed = peek.latest().party.dimIn; peek.close();
  await act(rTok, { action: 'heads', what: 'show' });
  await wait(60);
  check('the name dims, and the host can light it up again', () => { assert.strictEqual(dimmed, 0); assert.ok(telly.latest().party.dimIn > 0); });
  const cheeky = await act(a1, { action: 'heads', what: 'got' });
  await act(rTok, { action: 'heads', what: 'got' });
  await wait(60);
  const second = telly.latest().party.name;
  await act(rTok, { action: 'heads', what: 'pass' });
  await act(rTok, { action: 'heads', what: 'got' });
  await wait(60);
  check('got it and pass both bring up the next name, and only the host says which', () => {
    assert.notStrictEqual(cheeky.status, 200); assert.notStrictEqual(second, first);
    assert.strictEqual(telly.latest().party.got, 2); assert.strictEqual(telly.latest().party.passed, 1); assert.strictEqual(watcher.latest().party.got, 2);
  });
  await act(rTok, { action: 'next' });
  await until(() => telly.latest().stage === 'reveal');
  check('the one guessing scores for each name got', () => {
    assert.strictEqual(guesser.latest().you.score, 2 * app.HEADSUP.points); assert.strictEqual(watcher.latest().you.score, 0);
    assert.deepStrictEqual(telly.latest().party.gotNames[0], first); assert.deepStrictEqual(telly.latest().party.passedNames, [second]);
  });
  await act(rTok, { action: 'next' });
  await until(() => telly.latest().stage === 'question');
  check('the next turn is the other player’s, with a new pile', () => {
    assert.strictEqual(watcher.latest().party.acting, true); assert.strictEqual(telly.latest().party.got, 0);
    assert.ok(![first, second].includes(telly.latest().party.name));
  });
  // Eight names and the turn is over; a name left on its clock counts as a pass.
  for (let i = 0; i < 6; i++) await act(rTok, { action: 'heads', what: 'got' });
  app.gameOf(pin).limitMs = 100;
  await act(rTok, { action: 'heads', what: 'got' });
  await wait(60);
  const lastUp = { stage: telly.latest().stage, at: telly.latest().party.at, got: telly.latest().party.got };
  await until(() => telly.latest().stage === 'reveal', 4000);
  check('the turn ends after its eighth name, and a name left on its clock counts as a pass', () => {
    assert.deepStrictEqual(lastUp, { stage: 'question', at: 8, got: 7 });
    assert.strictEqual(telly.latest().stage, 'reveal'); assert.strictEqual(telly.latest().party.got, 7); assert.strictEqual(telly.latest().party.passed, 1);
  });
  const own = app.tidyBank({ rounds: [{ name: 'Us', kind: 'headsup', topic: 'mixed', questions: [{ q: 'Granny Pat' }, { q: 'Uncle Bob' }] }] });
  check('you can write your own, one name a question', () => { assert.ok(!own.error, own.error); assert.deepStrictEqual(own.bank.rounds[0].questions[1], { q: 'Uncle Bob', a: ['Uncle Bob'], c: 0 }); });
  await act(hTok, { action: 'endGame' });
  for (const s of [telly, remote, p1, p2]) s.close();
  app.HEADSUP.showMs = usual;
  })();

  // --- create it for me, in the style picked -----------------------------------
  for (const kind of app.STYLES.filter((k) => !['quiz', 'buzz', 'photo', 'hair', 'reveal'].includes(k))) {
    const made = (await get('/api/make?kind=' + kind, dan)).body.questions;
    const kept = app.tidyBank({ rounds: [{ name: 'Made', kind, topic: 'mixed', questions: made.slice(0, 8) }] });
    check('a made “' + kind + '” round is one the editor can save', () => { assert.ok(made.length >= 5); assert.ok(!kept.error, kept.error); assert.strictEqual(kept.bank.rounds[0].kind, kind); });
  }
  const noPhotos = (await get('/api/make?kind=hair', dan)).body.questions;
  check('photo styles are not made for you', () => assert.strictEqual(noPhotos.length, 0));

  // --- each player's game, answer by answer ------------------------------------
  await (async () => {
  const g = await post('/api/host', { type: 'christmas', pace: 'normal' }, dan);
  const pin = g.body.pin, hTok = g.body.token;
  const a1 = (await post('/api/join', { pin }, sonia)).body.token, a2 = (await post('/api/join', { pin }, isla)).body.token;
  const telly = stream(pin, hTok), p1 = stream(pin, a1), p2 = stream(pin, a2);
  const act = (token, body) => post('/api/action', Object.assign({ pin, token }, body));
  const until = async (test, ms) => { for (let i = 0; i < (ms || 3000) / 20 && !test(); i++) await wait(20); return test(); };
  await wait(80);
  // A round QuizzBot-Tom never takes, so his tests further down find theirs untouched.
  const round = telly.latest().rounds.find((r) => r.kind === 'video');
  await act(hTok, { action: 'startRound', round: round.index });
  await until(() => p1.latest().stage === 'question');
  const asked = app.gameOf(pin).rounds[round.index].questions[0];
  await act(a1, { action: 'answer', choice: asked.c });
  await act(hTok, { action: 'next' });
  await until(() => telly.latest().stage === 'reveal');
  const midway = { report: p1.latest().report, reports: telly.latest().reports };
  const m1 = await act(hTok, { action: 'menu' });
  await until(() => ['lobby', 'roundend'].includes(telly.latest().stage));
  const m2 = await act(hTok, { action: 'finish' });
  await until(() => p1.latest().stage === 'final' && p2.latest().stage === 'final' && telly.latest().stage === 'final');
  const mine = p1.latest().report, theirs = p2.latest().report, all = telly.latest().reports;
  check('nobody gets a breakdown until the game is finished', () => { assert.strictEqual(midway.report, null); assert.strictEqual(midway.reports, null); });
  check('your game: what you were asked, what you said, how long it took', () => {
    assert.strictEqual(mine.asked, 1); assert.strictEqual(mine.right, 1); assert.ok(mine.avgMs >= 0 && mine.avgMs < 3000); assert.strictEqual(mine.fastestMs, mine.avgMs);
    assert.strictEqual(mine.rounds.length, 1); assert.strictEqual(mine.rounds[0].name, round.name); assert.strictEqual(mine.best, round.name);
    const a = mine.rounds[0].answers[0];
    assert.strictEqual(a.q, asked.q); assert.strictEqual(a.said, asked.a[asked.c]); assert.strictEqual(a.right, true); assert.ok(a.points >= 500); assert.strictEqual(mine.rounds[0].points, a.points);
  });
  check('one you never answered is in there too, as missed', () => {
    assert.strictEqual(theirs.asked, 1); assert.strictEqual(theirs.answered, 0); assert.strictEqual(theirs.right, 0); assert.strictEqual(theirs.avgMs, null);
    assert.strictEqual(theirs.rounds[0].answers[0].missed, true); assert.strictEqual(theirs.rounds[0].answers[0].answer, asked.a[asked.c]);
  });
  check('the host has everybody’s', () => { assert.strictEqual(Object.keys(all).length, 2); assert.ok(Object.values(all).some((r) => r.right === 1)); });
  for (const s of [telly, p1, p2]) s.close();
  })();

  // --- streaks ----------------------------------------------------------------
  await (async () => {
  check('a streak is twelve, celebrated three seconds in, for five', () => assert.deepStrictEqual(app.STREAK, { at: 12, delayMs: 3000, ms: 5000 }));
  const usual = Object.assign({}, app.STREAK), usualNext = app.AUTO_NEXT.ms;
  Object.assign(app.STREAK, { at: 2, delayMs: 200, ms: 300 }); app.AUTO_NEXT.ms = 100;
  const g = await post('/api/host', { type: 'christmas', pace: 'normal' }, dan);
  const pin = g.body.pin, hTok = g.body.token;
  const rTok = (await post('/api/remote', { pin }, dan)).body.token;
  const seat = (await post('/api/join', { pin }, sonia)).body.token;
  const telly = stream(pin, hTok), remote = stream(pin, rTok), phone = stream(pin, seat);
  const act = (token, body) => post('/api/action', Object.assign({ pin, token }, body));
  const until = async (test, ms) => { for (let i = 0; i < (ms || 3000) / 20 && !test(); i++) await wait(20); return test(); };
  await wait(80);
  await act(hTok, { action: 'startRound', round: telly.latest().rounds.find((r) => r.kind === 'quiz').index });
  await until(() => remote.latest().stage === 'question');
  await act(seat, { action: 'answer', choice: remote.latest().secret.answer });
  await until(() => telly.latest().stage === 'reveal');
  check('one right answer is not a streak', () => assert.strictEqual(telly.latest().streak, undefined));
  await until(() => remote.latest().stage === 'question' && remote.latest().progress.n === 2);
  await act(seat, { action: 'answer', choice: remote.latest().secret.answer });
  await until(() => telly.latest().stage === 'reveal');
  const at = Date.now();
  check('reaching the number tells every screen who, how many and when', () => {
    for (const v of [telly.latest(), phone.latest()]) {
      assert.deepStrictEqual(v.streak.names, ['Sonia']); assert.strictEqual(v.streak.n, 2);
      assert.ok(v.streak.in > 0 && v.streak.in <= 200); assert.strictEqual(v.streak.ms, 300);
    }
  });
  await until(() => telly.latest().stage !== 'reveal', 2000);
  check('the next question waits for the celebration to finish', () => assert.ok(Date.now() - at >= 480, String(Date.now() - at)));
  await until(() => remote.latest().stage === 'question' && remote.latest().progress.n === 3);
  await act(seat, { action: 'answer', choice: remote.latest().secret.answer });
  await until(() => telly.latest().stage === 'reveal');
  check('one more is not another streak', () => assert.strictEqual(telly.latest().streak, undefined));
  await act(hTok, { action: 'endGame' });
  for (const s of [telly, remote, phone]) s.close();
  Object.assign(app.STREAK, usual); app.AUTO_NEXT.ms = usualNext;
  })();

  // --- pause -----------------------------------------------------------------
  await (async () => {
  const usual = app.AUTO_NEXT.ms;
  app.READY.ms = 400; app.AUTO_NEXT.ms = 400;
  const g = await post('/api/host', { type: 'christmas', pace: 'normal' }, dan);
  const pin = g.body.pin, hTok = g.body.token;
  const rTok = (await post('/api/remote', { pin }, dan)).body.token;
  const seat = (await post('/api/join', { pin }, sonia)).body.token;
  const telly = stream(pin, hTok), phone = stream(pin, seat);
  const act = (token, body) => post('/api/action', Object.assign({ pin, token }, body));
  const until = async (test, ms) => { for (let i = 0; i < (ms || 3000) / 20 && !test(); i++) await wait(20); return test(); };
  await wait(80);
  const none = await act(hTok, { action: 'pause' });
  check('there is nothing to pause in the lobby', () => { assert.strictEqual(none.status, 409); assert.strictEqual(telly.latest().canPause, false); });
  const quiz = telly.latest().rounds.find((r) => r.kind === 'quiz');
  await act(hTok, { action: 'startRound', round: quiz.index });
  await act(rTok, { action: 'pause' });
  await wait(700);
  check('the remote pauses the count-in, and it stays put', () => {
    assert.strictEqual(telly.latest().stage, 'ready');
    assert.strictEqual(telly.latest().paused, true);
    assert.strictEqual(phone.latest().paused, true);
  });
  const next = await act(hTok, { action: 'next' });
  check('nothing moves on while it is paused', () => assert.strictEqual(next.status, 409));
  await act(hTok, { action: 'pause', on: false });
  const up = await until(() => telly.latest().stage === 'question', 1500);
  check('carrying on finishes the count', () => assert.ok(up && !telly.latest().paused));
  const before = telly.latest().deadline;
  await act(hTok, { action: 'pause', on: true });
  const cheeky = await act(seat, { action: 'answer', choice: 0 });
  const notYou = await act(seat, { action: 'pause', on: false });
  await wait(500);
  await act(hTok, { action: 'pause', on: false });
  await wait(40);
  check('nobody can answer while it is paused, and a player cannot unpause it', () => {
    assert.notStrictEqual(cheeky.status, 200); assert.notStrictEqual(notYou.status, 200);
  });
  check('the clock moves on by as long as the pause was', () => {
    const by = telly.latest().deadline - before;
    assert.ok(by >= 490 && by < 900, String(by));
  });
  // Answered, then paused before the answer goes up: it waits.
  const right = telly.latest();
  await act(seat, { action: 'answer', choice: 0 });
  await act(hTok, { action: 'pause' });
  await wait(600);
  check('a pause just after the last answer holds the reveal', () => assert.strictEqual(telly.latest().stage, 'question'));
  await act(hTok, { action: 'pause', on: false });
  const shown = await until(() => telly.latest().stage === 'reveal', 1500);
  check('and it goes up after', () => assert.ok(shown));
  await act(hTok, { action: 'pause' });
  await wait(700);
  check('the count to the next question can be paused too', () => assert.strictEqual(telly.latest().stage, 'reveal'));
  await act(hTok, { action: 'pause', on: false });
  const moved = await until(() => telly.latest().stage === 'ready' && telly.latest().progress.n === 2, 1500);
  check('then the next question follows', () => assert.ok(moved));
  await act(hTok, { action: 'pause' });
  await act(hTok, { action: 'menu' });
  await wait(500);
  check('ending the round ends the pause', () => { assert.strictEqual(telly.latest().paused, false); assert.notStrictEqual(telly.latest().stage, 'ready'); });
  // Slow reveal: the picture, and what it is worth, wait as well.
  const slow = telly.latest().rounds.find((r) => r.kind === 'reveal');
  if (slow) {
    await act(hTok, { action: 'startRound', round: slow.index });
    await until(() => telly.latest().stage === 'question');
    await act(hTok, { action: 'pause' });
    await wait(60);
    check('a clearing picture stops', () => assert.strictEqual(telly.latest().reveal.running, false));
    await act(hTok, { action: 'pause', on: false });
    await wait(60);
    check('and carries on clearing', () => assert.strictEqual(telly.latest().reveal.running, true));
    await act(hTok, { action: 'menu' });
  }
  // Pretend players hold off too, and answer once it carries on.
  await act(hTok, { action: 'pretend', on: true });
  await act(hTok, { action: 'startRound', round: quiz.index });
  await until(() => telly.latest().stage === 'question');
  await act(hTok, { action: 'pause' });
  const had = telly.latest().answered;
  await wait(900);
  check('pretend players wait as well', () => { assert.strictEqual(telly.latest().stage, 'question'); assert.strictEqual(telly.latest().answered, had); });
  await act(hTok, { action: 'pause', on: false });
  await act(seat, { action: 'answer', choice: 0 });
  const joined = await until(() => telly.latest().stage !== 'question', 9000);
  check('and answer once it carries on', () => assert.ok(joined));
  for (const s of [telly, phone]) s.close();
  app.READY.ms = 0; app.AUTO_NEXT.ms = usual;
  })();

  // --- one more pretend player at a time ------------------------------------
  {
    const g = await post('/api/host', { type: 'general' }, dan);
    const host = stream(g.body.pin, g.body.token);
    await wait(60);
    await post('/api/action', { pin: g.body.pin, token: g.body.token, action: 'pretend', on: true });
    await post('/api/action', { pin: g.body.pin, token: g.body.token, action: 'pretend', on: true });
    await wait(60);
    const three = host.latest().players.map((p) => p.name);
    await post('/api/action', { pin: g.body.pin, token: g.body.token, action: 'pretend', one: true });
    await post('/api/action', { pin: g.body.pin, token: g.body.token, action: 'pretend', one: true });
    await wait(60);
    const five = host.latest().players.map((p) => p.name);
    check('the plus adds one more pretend player each time, each with a new name', () => {
      assert.strictEqual(three.length, 3);
      assert.strictEqual(five.length, 5);
      assert.strictEqual(new Set(five).size, 5);
      assert.ok(host.latest().players.every((p) => p.pretend));
    });
    host.close();
  }

  // --- noughts and crosses on the telly, for while everyone waits ----------
  await (async () => {
    const usualPick = app.GRID.pickMs, usualAfter = app.GRID.afterMs;
    app.GRID.afterMs = 40;
    const g = await post('/api/host', { type: 'general' }, dan);
    const pin = g.body.pin, hTok = g.body.token;
    const rTok = (await post('/api/remote', { pin }, dan)).body.token;
    const sSeat = (await post('/api/join', { pin }, sonia)).body.token;
    const iSeat = (await post('/api/join', { pin }, isla)).body.token;
    const telly = stream(pin, hTok), remote = stream(pin, rTok), sPhone = stream(pin, sSeat), iPhone = stream(pin, iSeat);
    const act = (token, body) => post('/api/action', Object.assign({ pin, token }, body));
    const until = async (test, ms) => { for (let i = 0; i < (ms || 3000) / 20 && !test(); i++) await wait(20); return test(); };
    await wait(80);
    const zSeat = (await post('/api/join', { pin }, dan)).body.token, zPhone = stream(pin, zSeat);
    const started = await act(hTok, { action: 'warmup' });
    await wait(60);
    const open = telly.latest().grid, invited = zPhone.latest().grid;
    const early = await act(sSeat, { action: 'grid', cell: 0 });
    await act(sSeat, { action: 'gridSit' });
    await act(sSeat, { action: 'gridSit' });
    await wait(40);
    const half = telly.latest().grid;
    await act(iSeat, { action: 'gridSit' });
    const tooLate = await act(zSeat, { action: 'gridSit' });
    await wait(40);
    check('the first two to tap Play are the players, and nobody else', () => {
      assert.deepStrictEqual([open.needs, open.pick, invited.maySit], [2, null, true]);
      assert.strictEqual(early.status, 409);
      assert.deepStrictEqual([half.needs, half.o.name, half.x, half.pick], [1, 'Sonia', null, null]);
      assert.strictEqual(tooLate.status, 409);
      const g3 = zPhone.latest().grid;
      assert.deepStrictEqual([g3.mine, g3.maySit, g3.needs], [null, false, 0]);
    });
    await until(() => telly.latest().stage === 'grid' && telly.latest().grid.pick);
    const first = telly.latest();
    const sSide = sPhone.latest().grid.mine, iSide = iPhone.latest().grid.mine;
    const seatOf = (side) => (side === sSide ? sSeat : iSeat);
    const phoneOf = (side) => (side === sSide ? sPhone : iPhone);
    check('noughts and crosses starts from the lobby: an empty board, no questions, one player to go', () => {
      assert.strictEqual(started.status, 200);
      assert.strictEqual(first.stage, 'grid');
      assert.strictEqual(first.round.kind, 'grid');
      assert.strictEqual(first.question, undefined, 'no question at all');
      assert.deepStrictEqual(first.grid.cells, Array(9).fill(null));
      assert.strictEqual(first.grid.o.name, 'Sonia');
      assert.strictEqual(first.grid.x.name, 'Isla');
      assert.notStrictEqual(sSide, iSide);
      assert.ok(first.grid.pick.side === 'o' || first.grid.pick.side === 'x');
      assert.strictEqual(phoneOf(first.grid.pick.side).latest().grid.pick.you, true);
      assert.strictEqual(phoneOf(first.grid.pick.side === 'o' ? 'x' : 'o').latest().grid.pick.you, false);
    });
    // Whoever's turn it is takes a square; the other team may not.
    const turnSide = () => telly.latest().grid.pick && telly.latest().grid.pick.side;
    const play = async (cell) => {
      await until(() => telly.latest().stage === 'grid' && telly.latest().grid.pick);
      const side = turnSide(), before = telly.latest().grid.cells.filter(Boolean).length;
      const r = await act(seatOf(side), { action: 'grid', cell });
      await until(() => telly.latest().stage !== 'grid' || (turnSide() && turnSide() !== side) || telly.latest().grid.winner);
      return { side, r, before };
    };
    const goer = turnSide(), other = goer === 'o' ? 'x' : 'o';
    const wrongTeam = await act(seatOf(other), { action: 'grid', cell: 4 });
    const m1 = await play(0);
    const again = await act(seatOf(goer), { action: 'grid', cell: 1 });
    check('the teams take turns, and only the team whose turn it is may take a square', () => {
      assert.strictEqual(wrongTeam.status, 409);
      assert.strictEqual(m1.r.status, 200);
      assert.strictEqual(telly.latest().grid.cells[0], goer);
      assert.strictEqual(turnSide(), other, 'then it is the other team');
      assert.strictEqual(again.status, 409, 'one square a turn');
      assert.ok(telly.latest().players.every((p) => p.score === 0), 'no quiz points');
    });
    // goer: 0. Fill: other 4, goer 1, other 3, goer 8 (goer has 0,1,8), other 6, goer 7 -> goer's 0 goes.
    await play(4); await play(1); await play(3); await play(8);
    const three = telly.latest().grid;
    await play(6);
    await play(7);
    const four = telly.latest().grid;
    check('a team only ever has three marks: a fourth takes the oldest away', () => {
      assert.strictEqual(three.cells.filter((c) => c === goer).length, 3);
      assert.strictEqual(three.fading[goer], 0, 'the one that goes next is shown fading');
      assert.strictEqual(four.cells[0], null);
      assert.deepStrictEqual([1, 8, 7].map((c) => four.cells[c]), [goer, goer, goer]);
      assert.strictEqual(four.winner, null, 'so the board never fills');
    });
    // other has 4, 3, 6 and it is their turn: 5 would win (3,4,5). Too slow: it is placed for them.
    app.GRID.pickMs = 120;
    await until(() => turnSide() === other);
    await act(hTok, { action: 'next' });   // the host places it at once, as if time ran out
    await until(() => telly.latest().grid.winner);
    const won = telly.latest();
    check('a square nobody takes in time is placed for them, winning if it can; three in a row wins', () => {
      assert.strictEqual(won.stage, 'roundend');
      assert.strictEqual(won.grid.winner, other);
      assert.strictEqual(won.grid.winnerName, other === 'o' ? 'Sonia' : 'Isla');
      assert.strictEqual(won.grid.line.length, 3);
      assert.ok(won.grid.line.every((c) => won.grid.cells[c] === other));
      assert.strictEqual(won.grid[other].wins, 1);
      assert.strictEqual(won.grid[goer].wins, 0);
      assert.ok(won.rounds.every((r) => !r.played), 'it is not one of the game’s rounds');
      assert.ok(won.players.every((p) => p.score === 0), 'no quiz points');
    });
    // Somebody leaves: their seat is open again. Alone with pretend players, one sits down.
    app.GRID.pickMs = usualPick;
    const usualPartner = app.GRID.partnerMs;
    app.GRID.partnerMs = 40;
    await act(hTok, { action: 'warmup' });
    await act(sSeat, { action: 'gridSit' });
    await act(iSeat, { action: 'gridSit' });
    await act(hTok, { action: 'kick', id: telly.latest().players.find((p) => p.name === 'Sonia').id });
    await wait(40);
    const left = telly.latest().grid;
    await act(zSeat, { action: 'gridSit' });
    await wait(40);
    const refilled = telly.latest().grid;
    await act(hTok, { action: 'menu' });
    await act(hTok, { action: 'kick', id: telly.latest().players.find((p) => p.name === 'Dan').id });
    await act(hTok, { action: 'pretend' });
    await act(hTok, { action: 'warmup' });
    await act(iSeat, { action: 'gridSit' });
    await until(() => telly.latest().grid.needs === 0);
    const alone = telly.latest();
    check('a seat left empty is open again, and a pretend player makes up the pair', () => {
      assert.deepStrictEqual([left.needs, left.o, left.pick], [1, null, null]);
      assert.deepStrictEqual([refilled.o.name, refilled.needs], ['Dan', 0]);
      assert.ok(refilled.pick);
      assert.strictEqual(alone.grid.o.name, 'Isla');
      assert.ok(alone.players.find((p) => p.name === alone.grid.x.name).pretend);
    });
    app.GRID.partnerMs = usualPartner;
    await act(hTok, { action: 'menu' });
    const zSeat2 = (await post('/api/join', { pin }, dan)).body.token;
    app.GRID.pickMs = 120;
    // Nobody does anything: the timer plays for them.
    await act(hTok, { action: 'warmup' });
    await act(iSeat, { action: 'gridSit' });
    await act(zSeat2, { action: 'gridSit' });
    await until(() => telly.latest().stage === 'grid' && telly.latest().grid.pick);
    const rematch = telly.latest();
    await until(() => telly.latest().grid.cells.filter(Boolean).length >= 2, 2000);
    const played = telly.latest().grid.cells.filter(Boolean).length;
    app.GRID.pickMs = usualPick;
    const midGame = await act(hTok, { action: 'warmup' });
    await act(hTok, { action: 'menu' });
    await wait(40);
    check('play again opens the seats to anyone, the timer keeps it moving, and back to the rounds puts it away', () => {
      assert.deepStrictEqual(rematch.grid.cells, Array(9).fill(null));
      assert.deepStrictEqual([rematch.grid.o.name, rematch.grid.x.name], ['Isla', 'Dan']);
      assert.ok(played >= 2);
      assert.strictEqual(midGame.status, 409);
      assert.strictEqual(telly.latest().stage, 'lobby');
      assert.strictEqual(telly.latest().grid, undefined);
      assert.strictEqual(telly.latest().round, undefined);
    });
    app.GRID.afterMs = usualAfter;
    [telly, remote, sPhone, iPhone, zPhone].forEach((x) => x.close());
  })();

  // --- the question log, and nothing repeated within the hour ---------------
  {
    const round = (id) => QUIZ.rounds.find((r) => r.id === id);
    const about = (id, test) => { const r = round(id); return app.aboutQuestion(r, r.questions.find(test)); };
    const billie = about('whats-that-song', (q) => q.song.title === 'Billie Jean');
    const whoSang = about('who-sang-it', (q) => /Billie Jean/.test(q.q));
    const queen = about('whats-that-song', (q) => q.song.artist === 'Queen');
    const dancing = about('who-sang-it', (q) => /Dancing Queen/.test(q.q));
    const emojiAlone = about('emoji-films', (q) => q.a[q.c] === 'Home Alone');
    const wagerAlone = about('double-or-nothing', (q) => /Home Alone/.test(q.q));
    const starWars = about('name-that-tune', (q) => q.tune === 'starwars');
    const potter = about('name-that-tune', (q) => q.tune === 'potter');
    check('a question names its song, its band and its film', () => {
      assert.deepStrictEqual(billie.subjects, ['billie jean', 'michael jackson']);
      assert.deepStrictEqual(emojiAlone.subjects, ['home alone']);
      assert.deepStrictEqual(starWars.subjects, ['star wars main title', 'star wars']);
    });
    check('the same band, the same song and the same film count as repeats', () => {
      assert.ok(app.clashes(billie, whoSang), 'the singer of the song just played');
      assert.ok(app.clashes(emojiAlone, wagerAlone), 'a film named inside another question');
      assert.ok(app.clashes(wagerAlone, emojiAlone));
      assert.ok(app.clashes(billie, billie));
    });
    check('a title that only contains a band’s name is not that band', () => {
      assert.strictEqual(app.clashes(queen, dancing), false);
      assert.strictEqual(app.clashes(starWars, potter), false, 'two themes by one composer are two films');
    });

    const log = app.askedLog();
    const now = Date.now();
    const entry = (r, q, at) => Object.assign({ at, q: q.q, answer: '', round: r.name, kind: r.kind, host: 'Dan' }, app.aboutQuestion(r, q));
    check('with nothing asked lately a round is dealt whole, in a new order, with no band twice', () => {
      log.length = 0;
      const orders = new Set();
      for (const r of QUIZ.rounds) {
        const dealt = app.dealQuestions(r, now);
        assert.strictEqual(dealt.length, r.questions.length, r.id);
        assert.strictEqual(new Set(dealt.map((q) => q.q + '|' + JSON.stringify(q.board || q.song || (q.a || []).slice().sort()))).size, dealt.length, r.id);
        const abouts = dealt.map((q) => app.aboutQuestion(r, q));
        abouts.forEach((a, i) => abouts.slice(i + 1).forEach((b) => assert.strictEqual(app.clashes(a, b), false, r.id + ': ' + a.key + ' / ' + b.key)));
      }
      const songs = round('whats-that-song');
      for (let i = 0; i < 12; i++) orders.add(app.dealQuestions(songs, now).map((q) => q.song.title).join('|'));
      assert.ok(orders.size > 3, 'the order changes from one play to the next');
    });
    check('a question asked in the last hour is left out, and so is anything on the same band or film', () => {
      log.length = 0;
      const songs = round('whats-that-song'), sang = round('who-sang-it'), films = round('emoji-films');
      log.push(entry(songs, songs.questions.find((q) => q.song.title === 'Billie Jean'), now - 10 * 60000));
      log.push(entry(round('double-or-nothing'), round('double-or-nothing').questions.find((q) => /Home Alone/.test(q.q)), now - 59 * 60000));
      for (let i = 0; i < 20; i++) {
        assert.ok(!app.dealQuestions(songs, now).some((q) => q.song.title === 'Billie Jean'));
        assert.ok(!app.dealQuestions(sang, now).some((q) => /Billie Jean/.test(q.q)));
        assert.ok(!app.dealQuestions(films, now).some((q) => q.a[q.c] === 'Home Alone'));
      }
      assert.strictEqual(app.dealQuestions(songs, now).length, songs.questions.length - 1);
    });
    check('the answers come up in a new order, with the right one still right', () => {
      log.length = 0;
      const songs = round('whats-that-song'), buzz = round('fingers-on-buzzers'), years = round('timeline-christmas-hits');
      const places = new Set();
      for (let i = 0; i < 30; i++) {
        for (const q of app.dealQuestions(songs, now)) {
          const source = songs.questions.find((s) => s.song.title === q.song.title);
          assert.strictEqual(q.a[q.c], source.a[source.c]);
          assert.deepStrictEqual(q.a.slice().sort(), source.a.slice().sort());
          if (q.song.title === 'Billie Jean') places.add(q.c);
        }
      }
      assert.ok(places.size >= 3, 'the right answer moves about');
      assert.ok(app.dealQuestions(buzz, now).every((q) => buzz.questions.includes(q)), 'a one-answer question is left alone');
      assert.ok(app.dealQuestions(years, now).every((q) => years.questions.includes(q)));
    });
    check('a question not asked for longest comes first', () => {
      log.length = 0;
      const songs = round('whats-that-song');
      // All asked days ago, bar one that has never been asked.
      songs.questions.slice(1).forEach((q, i) => log.push(entry(songs, q, now - (3 + i) * 86400000)));
      for (let i = 0; i < 10; i++) {
        const dealt = app.dealQuestions(songs, now);
        assert.strictEqual(dealt[0].song.title, songs.questions[0].song.title);
        assert.strictEqual(dealt[1].song.title, songs.questions[songs.questions.length - 1].song.title, 'then the one asked longest ago');
      }
    });
    check('after an hour it may come back', () => {
      log.length = 0;
      const songs = round('whats-that-song');
      log.push(entry(songs, songs.questions.find((q) => q.song.title === 'Billie Jean'), now - app.REPEAT.ms - 1000));
      assert.strictEqual(app.dealQuestions(songs, now).length, songs.questions.length);
    });
    check('a round asked in full today has nothing left to deal', () => {
      log.length = 0;
      const songs = round('whats-that-song');
      songs.questions.forEach((q, i) => log.push(entry(songs, q, now - (50 - i) * 60000)));
      assert.strictEqual(app.dealQuestions(songs, now).length, 0, 'never the same question inside the day');
      // Only the same band, not the same question: those make a short round up.
      log.length = 0;
      const sang = round('who-sang-it');
      sang.questions.forEach((q, i) => log.push(Object.assign(entry(sang, q, now - (50 - i) * 60000), { key: 'another question ' + i })));
      assert.strictEqual(app.dealQuestions(sang, now).length, Math.min(app.ROUND_MIN, sang.questions.length));
    });

    // In a real game.
    log.length = 0;
    app.DEAL.on = true;
    const g = await post('/api/host', { type: 'music' }, dan);
    const pin = g.body.pin, hTok = g.body.token;
    const telly = stream(pin, hTok);
    await wait(60);
    const act = (body) => post('/api/action', Object.assign({ pin, token: hTok }, body));
    const index = telly.latest().rounds.find((r) => r.id === 'whats-that-song').index;
    const firsts = [];
    for (let i = 0; i < 3; i++) {
      await act({ action: 'startRound', round: index });
      await wait(80);
      firsts.push({ total: telly.latest().progress.total, logged: log[log.length - 1] });
      await act({ action: 'menu' });
      await wait(40);
    }
    app.DEAL.on = false;
    check('every question that goes up is logged, with the round and the host', () => {
      assert.strictEqual(log.length, 3);
      assert.strictEqual(firsts[0].logged.round, 'What’s That Song?');
      assert.strictEqual(firsts[0].logged.host, 'Dan');
      assert.strictEqual(firsts[0].logged.q, 'What’s that song?');
      assert.ok(firsts[0].logged.answer.length > 3);
    });
    check('starting the round again never opens with a song from the last hour', () => {
      assert.strictEqual(new Set(firsts.map((f) => f.logged.key)).size, 3);
      assert.deepStrictEqual(firsts.map((f) => f.total), [8, 7, 6]);
      assert.strictEqual(telly.latest().rounds[index].questions, 8, 'the lobby still shows the round’s full size');
    });
    const mine = await get('/api/asked', dan);
    const theirs = await get('/api/asked', sonia);
    check('the organiser can read the log, newest first, and nobody else can', () => {
      assert.strictEqual(mine.status, 200);
      assert.strictEqual(mine.body.restMinutes, 1440);
      assert.strictEqual(mine.body.asked.length, 3);
      assert.strictEqual(mine.body.asked[0].answer, firsts[2].logged.answer);
      assert.strictEqual(mine.body.asked[0].resting, true);
      assert.strictEqual(mine.body.asked[0].subjects, undefined);
      assert.strictEqual(theirs.status, 403);
    });
    // A round with nothing new left cannot be started, and says so.
    app.DEAL.on = true;
    const g2 = await post('/api/host', { type: 'music' }, dan);
    const telly2 = stream(g2.body.pin, g2.body.token);
    await wait(60);
    const songs2 = QUIZ.rounds.find((r) => r.id === 'whats-that-song');
    songs2.questions.forEach((q) => log.push(entry(songs2, q, now - 23 * 3600000)));
    await post('/api/action', { pin: g2.body.pin, token: g2.body.token, action: 'pretend', on: true });
    await wait(60);
    const spent = await post('/api/action', { pin: g2.body.pin, token: g2.body.token, action: 'startRound', round: telly2.latest().rounds.find((r) => r.id === 'whats-that-song').index });
    check('a round whose every question was asked in the last 24 hours is marked, and will not start', () => {
      assert.strictEqual(spent.status, 409);
      assert.match(spent.body.error, /24 hours/);
      assert.strictEqual(telly2.latest().rounds.find((r) => r.id === 'whats-that-song').mark, 'spent');
      assert.strictEqual(telly2.latest().stage, 'lobby');
    });
    log.length = 0;
    songs2.questions.forEach((q) => log.push(entry(songs2, q, now - 25 * 3600000)));
    await post('/api/action', { pin: g2.body.pin, token: g2.body.token, action: 'pretend', on: false });
    await wait(60);
    check('a day later it is back', () => assert.notStrictEqual(telly2.latest().rounds.find((r) => r.id === 'whats-that-song').mark, 'spent'));
    app.DEAL.on = false;
    await post('/api/action', { pin: g2.body.pin, token: g2.body.token, action: 'endGame' });
    telly2.close();
    telly.close();
    log.length = 0;
  }

  // --- a backup of your own quiz ------------------------------------------
  const backupStranger = await get('/api/backup');
  check('a stranger gets no backup', () => assert.strictEqual(backupStranger.status, 401));
  const backupPhoto = (await upload(png, orlando)).body.id;
  await post('/api/bank', { rounds: [
    { name: 'Mine', questions: [{ q: 'Which?', a: ['A', 'B'], c: 0 }] },
    { name: 'Faces', kind: 'photo', questions: [Object.assign({ image: { id: backupPhoto }, c: 1 }, names)] }
  ] }, orlando);
  const backup = await fetchBytes('/api/backup', orlando);
  const backupFile = JSON.parse(backup.data.toString());
  check('your backup is one file to download, named for you and the day', () => {
    assert.strictEqual(backup.status, 200);
    assert.match(backup.headers['content-disposition'], /^attachment; filename="quizzmass-orlando-\d{4}-\d{2}-\d{2}\.json"$/);
    assert.strictEqual(backupFile.quizmass, 'backup');
    assert.strictEqual(backupFile.name, 'Orlando');
    assert.ok(!isNaN(Date.parse(backupFile.saved)));
  });
  check('it holds your rounds, answers and photos', () => {
    assert.deepStrictEqual(backupFile.rounds.map((r) => r.name), ['Mine', 'Faces']);
    assert.strictEqual(backupFile.rounds[0].questions[0].q, 'Which?');
    assert.strictEqual(backupFile.rounds[1].questions[0].image.id, backupPhoto);
    assert.deepStrictEqual(Object.keys(backupFile.photos), [backupPhoto]);
    assert.strictEqual(backupFile.photos[backupPhoto].type, 'image/png');
    assert.ok(Buffer.from(backupFile.photos[backupPhoto].data, 'base64').equals(png));
  });
  check('and nothing that signs anyone in', () => {
    assert.ok(app.people().every((p) => !backup.data.toString().includes(p.token)));
  });
  const islaBackup = JSON.parse((await fetchBytes('/api/backup', isla)).data.toString());
  check('someone else’s backup has none of it', () => {
    assert.deepStrictEqual(islaBackup.rounds, []);
    assert.deepStrictEqual(islaBackup.photos, {});
  });
  // Restoring, as the editor does it: the photos go back, then the rounds.
  const photoBack = await upload(Buffer.from(backupFile.photos[backupPhoto].data, 'base64'), isla);
  const restored = await post('/api/bank', { rounds: backupFile.rounds.map((r) => Object.assign({}, r, {
    questions: r.questions.map((q) => (q.image ? Object.assign({}, q, { image: Object.assign({}, q.image, { id: photoBack.body.id }) }) : q))
  })) }, isla);
  const restoredPhoto = await fetchBytes('/api/image/' + photoBack.body.id, isla);
  check('a backup restores into an empty quiz, photos and all', () => {
    assert.strictEqual(photoBack.status, 200);
    assert.strictEqual(restored.status, 200);
    assert.deepStrictEqual(restored.body.rounds.map((r) => r.name), ['Mine', 'Faces']);
    assert.deepStrictEqual(restored.body.rounds[1].questions[0].a, backupFile.rounds[1].questions[0].a);
    assert.strictEqual(restored.body.rounds[1].questions[0].image.id, photoBack.body.id);
    assert.ok(restoredPhoto.data.equals(png));
  });

  // --- the site's own address -----------------------------------------------
  const { home, handoffs: waiting } = require('../server.js');
  const health = await get('/healthz');
  check('the health check carries the site mark', () => {
    assert.strictEqual(health.body.ok, true);
    assert.match(health.body.site, /^[A-Za-z0-9_-]{16}$/);
    assert.strictEqual(health.body.home, undefined);
  });
  const noHome = await get('/santa', isla);
  check('with no address of its own, pages are served where they are', () => assert.strictEqual(noHome.status, 200));

  home.manual = true;
  home.host = 'quizzmass.test';
  home.live = false;
  const homeNotYet = await get('/santa', isla);
  check('until the new address works, the old one carries on', () => assert.strictEqual(homeNotYet.status, 200));

  home.live = true;
  const atHome = { Host: 'quizzmass.test' };
  const strangerMoved = await get('/');
  const linkMoved = await get('/in/' + 'x'.repeat(24));
  const apiStays = await get('/api/me', isla);
  const cssStays = await get('/app.css');
  const healthStays = await get('/healthz');
  const postStays = await post('/api/plans/tick', { what: 'quiz', done: true }, isla);
  const oddPath = await get('/\\evil', isla);
  check('once it works, a stranger is sent to the new address', () => {
    assert.strictEqual(strangerMoved.status, 303);
    assert.strictEqual(strangerMoved.headers.location, 'https://quizzmass.test/');
  });
  check('a sign-in link goes across as it is', () => assert.strictEqual(linkMoved.headers.location, 'https://quizzmass.test/in/' + 'x'.repeat(24)));
  check('the pages already open keep working: data, styles and saves stay put', () => {
    assert.strictEqual(apiStays.status, 200);
    assert.strictEqual(cssStays.status, 200);
    assert.strictEqual(healthStays.status, 200);
    assert.strictEqual(healthStays.body.homeLive, true);
    assert.strictEqual(postStays.status, 200);
  });
  check('an odd path cannot send anyone to another site', () => {
    assert.strictEqual(oddPath.status, 303);
    assert.match(oddPath.headers.location, /^https:\/\/quizzmass\.test\/go\/[A-Za-z0-9_-]+$/);
    assert.strictEqual(waiting.get(oddPath.headers.location.split('/go/')[1]).to, '/');
  });
  const carried = await get('/santa?from=old', isla);
  const carryCode = (String(carried.headers.location).match(/^https:\/\/quizzmass\.test\/go\/([A-Za-z0-9_-]{8,20})$/) || [])[1];
  check('someone signed in is carried across with a code', () => {
    assert.strictEqual(carried.status, 303);
    assert.ok(carryCode);
    assert.strictEqual(carried.headers['set-cookie'], undefined);
  });
  const landed = await request('GET', '/go/' + carryCode, undefined, null, atHome);
  const islaAtHome = cookieFrom(landed);
  const meAtHome = await request('GET', '/api/me', undefined, islaAtHome, atHome);
  const pageAtHome = await request('GET', '/santa', undefined, islaAtHome, atHome);
  const carryAgain = await request('GET', '/go/' + carryCode, undefined, null, atHome);
  check('the code signs them in at the new address, on the page they asked for', () => {
    assert.strictEqual(landed.status, 303);
    assert.strictEqual(landed.headers.location, '/santa?from=old');
    assert.strictEqual(meAtHome.body.you.name, 'Isla');
    assert.strictEqual(pageAtHome.status, 200);
  });
  check('a carry code works once', () => {
    assert.strictEqual(carryAgain.headers.location, '/?link=expired');
    assert.strictEqual(carryAgain.headers['set-cookie'], undefined);
    assert.strictEqual(waiting.has(carryCode), false);
  });
  home.live = false;
  const fellBack = await get('/santa', isla);
  check('if the new address stops working, the old one serves pages again', () => assert.strictEqual(fellBack.status, 200));
  home.host = '';

  // --- doubles, "wrong answers count", and the league ------------------------
  {
    const strangerLeague = await get('/api/league', null);
    check('a stranger cannot read the league table', () => assert.strictEqual(strangerLeague.status, 401));
    const notDan = await post('/api/league/reset', {}, sonia);
    check('only the organiser starts a new season', () => assert.strictEqual(notDan.status, 403));
    const beforeReset = (await get('/api/league', dan)).body;
    const fresh = await post('/api/league/reset', {}, dan);
    const keptReset = (await get('/api/league', dan)).body;
    check('the season that ended is kept as history: its table and its games', () => {
      const kept = keptReset.past[0];
      assert.strictEqual(kept.season, beforeReset.season);
      assert.deepStrictEqual(kept.table.map((r) => [r.name, r.points]), beforeReset.table.filter((r) => r.games > 0).map((r) => [r.name, r.points]));
      assert.strictEqual(kept.games.length, beforeReset.games.length); assert.ok(kept.games.length > 0);
      assert.strictEqual(keptReset.games.length, 0);
    });
    const empty = await get('/api/league', sonia);
    check('a new season starts everyone on nothing', () => {
      assert.strictEqual(fresh.status, 200);
      assert.strictEqual(empty.body.season, fresh.body.season);
      assert.strictEqual(empty.body.table.length, 6);
      assert.ok(empty.body.table.every((row) => row.points === 0 && row.games === 0));
      assert.deepStrictEqual(empty.body.scoring.places, [5, 3, 2]);
    });

    check('level scores share a place, and the next place is skipped', () => {
      const places = app.leaguePlaces([{ id: 'a', name: 'A', score: 900 }, { id: 'b', name: 'B', score: 900 },
        { id: 'c', name: 'C', score: 400 }, { id: 'd', name: 'D', score: 100 }]);
      assert.deepStrictEqual(places.map((pl) => pl.pts), [5, 5, 2, 1]);
      assert.deepStrictEqual(places.map((pl) => pl.place), [1, 1, 3, 4]);
    });
    check('with nobody on the board, nobody is placed', () => {
      const places = app.leaguePlaces([{ id: 'a', name: 'A', score: 0 }, { id: 'b', name: 'B', score: 0 }]);
      assert.deepStrictEqual(places.map((pl) => pl.pts), [1, 1]);
      assert.deepStrictEqual(places.map((pl) => pl.place), [0, 0]);
    });

    const g = await post('/api/host', { type: 'christmas', pace: 'normal' }, dan);
    const pin = g.body.pin, host = g.body.token;
    const s1 = (await post('/api/join', { pin }, sonia)).body.token;
    const a1 = (await post('/api/join', { pin }, autumn)).body.token;
    const i1 = (await post('/api/join', { pin }, isla)).body.token;
    const act = (token, body) => post('/api/action', Object.assign({ pin, token }, body));
    const hs = stream(pin, host), ss = stream(pin, s1), as = stream(pin, a1), is = stream(pin, i1);
    await wait(150);
    const quizRounds = hs.latest().rounds.filter((r) => r.kind === 'quiz' && r.canPenalty);
    check('ordinary rounds can have wrong answers count, team rounds cannot', () => {
      assert.ok(quizRounds.length >= 2);
      assert.ok(hs.latest().rounds.filter((r) => r.kind === 'survey').every((r) => !r.canPenalty));
    });
    const r1 = quizRounds[0], r2 = quizRounds[1];
    const qs1 = QUIZ.rounds.find((r) => r.id === r1.id).questions;
    const wrongOf = (q) => (q.c + 1) % q.a.length;

    await act(host, { action: 'penalty', on: true });
    await wait(80);
    check('the host can switch wrong answers count on for the next round', () => assert.strictEqual(hs.latest().penaltyNext, true));
    // The marks on the rounds: ended early, and played in a game before this one.
    await act(host, { action: 'startRound', round: r2.index });
    await wait(60);
    await act(host, { action: 'menu' });
    await wait(60);
    check('a round ended early is marked part played', () => assert.strictEqual(hs.latest().rounds[r2.index].mark, 'part'));
    const cheek = await act(s1, { action: 'double', on: true });
    await wait(60);
    check('a player cannot set the double points switch', () => {
      assert.notStrictEqual(cheek.status, 200);
      assert.strictEqual(hs.latest().doubleNext, false);
    });
    // A team board never doubles, and leaves the switch on for the round after.
    const team = hs.latest().rounds.find((r) => r.kind === 'survey');
    await act(host, { action: 'double', on: true });
    await act(host, { action: 'startRound', round: team.index });
    await wait(80);
    check('a team board does not use up the double', () => {
      assert.strictEqual(team.canDouble, false);
      assert.strictEqual(hs.latest().round.double, false);
      assert.strictEqual(hs.latest().doubleNext, true);
    });
    await act(host, { action: 'menu' });
    // Used on a round that is then ended early, it comes back.
    await act(host, { action: 'startRound', round: r2.index });
    await wait(60);
    const using = [hs.latest().round.double, hs.latest().doubleNext];
    await act(host, { action: 'menu' });
    await wait(60);
    check('a double points round ended early hands the double back', () => {
      assert.deepStrictEqual(using, [true, false]);
      assert.strictEqual(hs.latest().doubleNext, true);
    });
    await act(host, { action: 'penalty', on: true });
    await act(host, { action: 'startRound', round: r1.index });
    await wait(100);
    check('the round the host picked is worth double for everyone, and nobody is asked', () => {
      assert.strictEqual(hs.latest().stage, 'question');
      assert.strictEqual(hs.latest().round.double, true);
      assert.strictEqual(hs.latest().round.penalty, 500);
      assert.strictEqual(hs.latest().penaltyNext, false);
      assert.strictEqual(hs.latest().doubleNext, false);
      for (const p of [ss, as, is]) assert.strictEqual(p.latest().you.doubled, true);
      assert.strictEqual(as.latest().round.penalty, 500);
    });
    const late = await act(host, { action: 'double', on: true });
    check('the switch cannot be flipped in the middle of a round', () => assert.strictEqual(late.status, 409));

    // Q1: Sonia right, Autumn wrong with nothing to lose, Isla silent.
    await act(s1, { action: 'answer', choice: qs1[0].c });
    await act(a1, { action: 'answer', choice: wrongOf(qs1[0]) });
    await act(host, { action: 'next' });
    await wait(100);
    const sonia1 = ss.latest().you.score;
    check('a doubled round doubles what you win', () => {
      assert.ok(sonia1 > 1000 && sonia1 <= 2000);
      assert.strictEqual(sonia1 % 2, 0);
      assert.strictEqual(ss.latest().you.last.doubled, true);
      assert.strictEqual(ss.latest().you.last.points, sonia1);
    });
    check('nobody goes below nothing', () => {
      assert.strictEqual(as.latest().you.score, 0);
      assert.strictEqual(as.latest().you.last.lost, 0);
    });
    check('not answering costs nothing', () => {
      assert.strictEqual(is.latest().you.score, 0);
      assert.strictEqual(is.latest().you.last.lost, undefined);
    });
    // Q2: Autumn right, Sonia wrong. Losses double as well.
    await act(host, { action: 'next' });
    await wait(80);
    await act(a1, { action: 'answer', choice: qs1[1].c });
    await act(s1, { action: 'answer', choice: wrongOf(qs1[1]) });
    await act(host, { action: 'next' });
    await wait(100);
    const autumn2 = as.latest().you.score;
    check('in a double points round a wrong answer costs a thousand', () => {
      assert.strictEqual(ss.latest().you.score, sonia1 - 1000);
      assert.strictEqual(ss.latest().you.last.lost, 1000);
      assert.strictEqual(ss.latest().you.last.points, -1000);
      assert.ok(autumn2 > 1000 && autumn2 <= 2000);
    });
    // Q3: Autumn wrong, Sonia right.
    await act(host, { action: 'next' });
    await wait(80);
    await act(s1, { action: 'answer', choice: qs1[2].c });
    await act(a1, { action: 'answer', choice: wrongOf(qs1[2]) });
    await act(host, { action: 'next' });
    await wait(100);
    check('...for everyone', () => {
      assert.strictEqual(as.latest().you.score, autumn2 - 1000);
      assert.strictEqual(as.latest().you.last.lost, 1000);
      assert.ok(ss.latest().you.score > sonia1);
    });
    for (let n = 0; n < 40 && hs.latest().stage !== 'roundend'; n++) { await act(host, { action: 'next' }); await wait(40); }
    check('the round end names who won the round', () => {
      assert.strictEqual(hs.latest().stage, 'roundend');
      assert.deepStrictEqual(hs.latest().roundWon.names, ['Sonia']);
      assert.strictEqual(hs.latest().roundWon.gain, ss.latest().you.score);
      const got = (name) => hs.latest().players.find((pl) => pl.name === name).gained;
      assert.strictEqual(got('Sonia'), ss.latest().you.score);
      assert.strictEqual(got('Isla'), 0);
      assert.strictEqual(ss.latest().top[0].gained, got('Sonia'));
      assert.deepStrictEqual(ss.latest().roundWon.names, ['Sonia']);
    });

    // The next round: both switches are off again.
    await act(host, { action: 'menu' });
    await wait(40);
    check('a double points round played to the end does not hand it back', () => assert.strictEqual(hs.latest().doubleNext, false));
    await act(host, { action: 'startRound', round: r2.index });
    await wait(100);
    check('the round after is an ordinary one, and starts straight away', () => {
      assert.strictEqual(hs.latest().stage, 'question');
      assert.strictEqual(hs.latest().round.double, false);
      assert.strictEqual(ss.latest().you.doubled, false);
      assert.strictEqual(hs.latest().round.penalty, 0);
    });
    const qs2 = QUIZ.rounds.find((r) => r.id === r2.id).questions;
    const before = { a: as.latest().you.score, i: is.latest().you.score };
    await act(a1, { action: 'answer', choice: wrongOf(qs2[0]) });
    await act(i1, { action: 'answer', choice: qs2[0].c });
    await act(host, { action: 'next' });
    await wait(100);
    check('with the switch off a wrong answer costs nothing', () => {
      assert.strictEqual(as.latest().you.score, before.a);
      assert.strictEqual(as.latest().you.last.lost, undefined);
      assert.ok(is.latest().you.score > before.i);
    });
    const midway = await act(host, { action: 'finish' });
    check('a game cannot be finished in the middle of a round', () => assert.strictEqual(midway.status, 409));
    for (let n = 0; n < 40 && hs.latest().stage !== 'roundend'; n++) { await act(host, { action: 'next' }); await wait(40); }

    check('the results show what each made in that round alone', () => {
      for (const [name, was] of [['Autumn', before.a], ['Isla', before.i]]) {
        const pl = hs.latest().players.find((x) => x.name === name);
        assert.strictEqual(pl.gained, pl.score - was);
        assert.ok(pl.gained !== pl.score || was === 0);
      }
    });
    const unfinished = await get('/api/league', isla);
    check('nothing goes on the table until the game is finished', () => assert.ok(unfinished.body.table.every((row) => row.games === 0)));
    await act(host, { action: 'finish' });
    await wait(100);
    const finalView = hs.latest();
    const order = finalView.players.map((pl) => pl.name);
    check('finishing the game gives out the league points', () => {
      assert.strictEqual(finalView.stage, 'final');
      assert.deepStrictEqual(finalView.awards.map((aw) => aw.name), order);
      assert.deepStrictEqual(finalView.awards.map((aw) => aw.pts), [5, 3, 2]);
      assert.deepStrictEqual(ss.latest().awards.map((aw) => aw.pts), [5, 3, 2]);
    });
    const table = (await get('/api/league', isla)).body;
    check('the table keeps games played, wins and rounds won', () => {
      const top = table.table[0];
      assert.strictEqual(top.name, order[0]);
      assert.strictEqual(top.points, 5);
      assert.strictEqual(top.wins, 1);
      assert.strictEqual(top.rank, 1);
      const played = table.table.filter((row) => row.games === 1);
      assert.strictEqual(played.length, 3);
      assert.ok(played.every((row) => row.rounds === 2));
      assert.strictEqual(played.reduce((n, row) => n + row.roundWins, 0), 2);
      assert.strictEqual(table.table.find((row) => row.name === 'Sonia').roundWins, 1);
      assert.strictEqual(table.table.find((row) => row.name === 'Dan').games, 0);
      assert.strictEqual(table.games.length, 1);
      assert.strictEqual(table.games[0].places.length, 3);
      assert.strictEqual(table.me, 'isla');
    });
    const more = await act(host, { action: 'startRound', round: r1.index });
    check('a finished game is over', () => assert.strictEqual(more.status, 409));
    await act(host, { action: 'resetScores' });
    await wait(100);
    const afterReset = (await get('/api/league', isla)).body;
    check('a new game starts with the switches off, and counts once', () => {
      assert.strictEqual(hs.latest().stage, 'lobby');
      assert.strictEqual(hs.latest().doubleNext, false);
      assert.strictEqual(ss.latest().you.score, 0);
      assert.strictEqual(hs.latest().rounds[r1.index].played, false);
      assert.strictEqual(hs.latest().rounds[r1.index].mark, 'earlier', 'played in the game before');
      assert.strictEqual(hs.latest().awards, null);
      assert.strictEqual(afterReset.table.reduce((n, row) => n + row.games, 0), 3);
    });

    // A game left unfinished is settled from where its last round ended.
    await act(host, { action: 'startRound', round: r1.index });
    await wait(60);
    await act(i1, { action: 'answer', choice: qs1[0].c });
    for (let n = 0; n < 40 && hs.latest().stage !== 'roundend'; n++) { await act(host, { action: 'next' }); await wait(40); }
    app.settlePending();
    const settled = (await get('/api/league', isla)).body;
    check('a game that was never finished is settled from its last round', () => {
      assert.strictEqual(settled.table.reduce((n, row) => n + row.games, 0), 6);
      assert.strictEqual(settled.table.find((row) => row.name === 'Isla').wins >= 1, true);
      assert.strictEqual(settled.games.length, 2);
    });
    app.settlePending();
    const settledOnce = (await get('/api/league', isla)).body;
    check('...and only once', () => assert.strictEqual(settledOnce.games.length, 2));

    // Pretend players are never on the table.
    const pg = await post('/api/host', { type: 'christmas' }, dan);
    const pt = (await post('/api/join', { pin: pg.body.pin }, sonia)).body.token;
    const pact = (token, body) => post('/api/action', Object.assign({ pin: pg.body.pin, token }, body));
    const ph = stream(pg.body.pin, pg.body.token);
    await pact(pg.body.token, { action: 'pretend' });
    await pact(pg.body.token, { action: 'startRound', round: r1.index });
    await wait(60);
    await pact(pt, { action: 'answer', choice: qs1[0].c });
    for (let n = 0; n < 40 && ph.latest().stage !== 'roundend'; n++) { await pact(pg.body.token, { action: 'next' }); await wait(40); }
    await pact(pg.body.token, { action: 'finish' });
    await wait(80);
    const practice = (await get('/api/league', isla)).body;
    check('a practice game with one real player does not count', () => {
      assert.strictEqual(ph.latest().stage, 'final');
      assert.strictEqual(ph.latest().awards, null);
      assert.strictEqual(practice.games.length, 2);
    });
    const leaguePage = await get('/league', isla);
    check('the league has its own page', () => assert.ok(leaguePage.status === 200 && /League/.test(leaguePage.raw)));
  }

  // --- QuizzBot-Tom: the quizmaster for when nobody is hosting ---------------
  {
    const usualBreak = app.TOM.breakMs, usualNext = app.AUTO_NEXT.ms;
    app.TOM.breakMs = 150;
    app.AUTO_NEXT.ms = 80;
    const before = (await get('/api/league', isla)).body.games.length;
    const tg = await post('/api/host', { tom: true, phones: true, rounds: 2 }, sonia);
    const pin = tg.body.pin;
    check('anyone signed in can ask QuizzBot-Tom for a game', () => assert.strictEqual(tg.status, 200));
    const listed = (await get('/api/games', autumn)).body.games.find((g) => g.pin === pin);
    check('his game is listed under his name', () => {
      assert.strictEqual(listed.host.name, 'QuizzBot-Tom');
      assert.strictEqual(listed.tom, true);
      assert.strictEqual(listed.phones, true);
    });
    const noRemote = await post('/api/remote', { pin }, sonia);
    check('nobody has a host remote in his games', () => assert.strictEqual(noRemote.status, 403));
    const st = (await post('/api/join', { pin }, sonia)).body.token;
    const at = (await post('/api/join', { pin }, autumn)).body.token;
    const act = (token, body) => post('/api/action', Object.assign({ pin, token }, body));
    const ss = stream(pin, st), as = stream(pin, at);
    await wait(150);
    check('he waits in the lobby for someone to tap start', () => {
      assert.strictEqual(ss.latest().stage, 'lobby');
      assert.strictEqual(ss.latest().tom.state, 'waiting');
      assert.strictEqual(ss.latest().tom.phones, true);
      assert.strictEqual(ss.latest().tom.rounds, 2);
    });
    await act(at, { action: 'tomBots' });
    await wait(80);
    check('anyone can add computer players to play against', () => {
      assert.strictEqual(ss.latest().playerCount, 5);
      assert.strictEqual(ss.latest().tom.bots, 3);
    });
    await act(st, { action: 'tomBots', on: false });
    await wait(80);
    check('...and take them out again', () => assert.strictEqual(ss.latest().playerCount, 2));
    const outsider = await act('not-a-token', { action: 'tomStart' });
    check('someone who is not in the game cannot start it', () => assert.notStrictEqual(outsider.status, 200));
    await act(at, { action: 'tomStart' });
    await wait(120);
    const first = ss.latest();
    check('any player starts the game, and Tom picks a round', () => {
      assert.strictEqual(first.stage, 'question');
      assert.strictEqual(first.tom.state, 'running');
      assert.ok(app.TOM.phones.includes(first.round.kind));
    });
    check('with no telly, the phone shows the question and the answers in words', () => {
      const round = QUIZ.rounds.find((r) => r.name === first.round.name);
      assert.strictEqual(first.ask.text, round.questions[0].q);
      assert.deepStrictEqual(first.ask.options, round.questions[0].a);
      assert.strictEqual(first.answer, undefined);
    });
    const again = await act(st, { action: 'tomAgain' });
    check('the game cannot be restarted while it is going', () => assert.strictEqual(again.status, 409));
    const bots = await act(st, { action: 'tomBots' });
    check('computer players cannot be added mid-game', () => assert.strictEqual(bots.status, 409));

    // Both answer every question; Tom does the rest by himself.
    const seen = new Set();
    const worth = new Map();
    let breaks = 0;
    for (let n = 0; n < 400 && ss.latest().stage !== 'final'; n++) {
      const v = ss.latest();
      if (v.stage === 'roundend' && v.tom.next) breaks++;
      if (v.stage === 'question' && v.yourChoice === null) {
        const round = QUIZ.rounds.find((r) => r.name === v.round.name);
        const q = round.questions[v.progress.n - 1];
        seen.add(round.id);
        worth.set(round.id, v.round.double);
        await act(st, { action: 'answer', choice: q.c });
        await act(at, { action: 'answer', choice: (q.c + 1) % q.a.length });
      }
      await wait(40);
    }
    const end = ss.latest();
    check('Tom runs his rounds, then finishes the game by himself', () => {
      assert.strictEqual(end.stage, 'final');
      assert.strictEqual(end.tom.state, 'done');
      assert.strictEqual(end.tom.played, 2);
      assert.strictEqual(seen.size, 2);
      assert.ok(breaks > 0);
    });
    check('...and only the last of them is worth double', () => assert.deepStrictEqual([...worth.values()], [false, true]));
    check('his games count for the league', () => {
      assert.deepStrictEqual(end.awards.map((aw) => aw.name), ['Sonia', 'Autumn']);
      assert.deepStrictEqual(end.awards.map((aw) => aw.pts), [5, 3]);
    });
    const after = (await get('/api/league', isla)).body.games;
    check('...once', () => {
      assert.strictEqual(after.length, before + 1);
      assert.strictEqual(after[0].host.name, 'QuizzBot-Tom');
    });
    await act(at, { action: 'tomAgain' });
    await wait(100);
    check('anyone can ask for another game', () => {
      assert.strictEqual(as.latest().stage, 'lobby');
      assert.strictEqual(as.latest().tom.state, 'waiting');
      assert.strictEqual(as.latest().you.score, 0);
    });

    // Whoever started his game can choose, skip and end.
    check('only whoever started his game steers it', () => {
      assert.ok(ss.latest().tom.boss.length > 3);
      assert.strictEqual(as.latest().tom.boss, null);
    });
    const meddle = await act(at, { action: 'tomPick', round: ss.latest().tom.boss[0].id });
    check('...nobody else', () => assert.strictEqual(meddle.status, 409));
    const [one, two] = ss.latest().tom.boss;
    await act(st, { action: 'tomPick', round: one.id });
    await wait(80);
    check('choosing a round in the lobby starts it', () => assert.strictEqual(ss.latest().round.name, one.name));
    await act(st, { action: 'tomPick', round: two.id });
    await wait(60);
    check('one chosen mid-round waits its turn', () => {
      assert.strictEqual(ss.latest().round.name, one.name);
      assert.strictEqual(ss.latest().tom.pick, two.name);
    });
    await act(st, { action: 'tomSkip' });
    await wait(80);
    check('skipping goes straight to it, and does not use up one of his rounds', () => {
      assert.strictEqual(ss.latest().round.name, two.name);
      assert.strictEqual(ss.latest().tom.played, 0);
      assert.strictEqual(ss.latest().tom.pick, '');
    });
    for (let n = 0; n < 40 && ss.latest().stage !== 'question'; n++) await wait(40);
    const rask = ss.latest().ask;
    const rq = QUIZ.rounds.find((r) => r.name === two.name).questions.find((q) => q.q === rask.text);
    const rc = rask.options.indexOf(rq.a[rq.c]);
    await act(st, { action: 'answer', choice: rc });
    await act(at, { action: 'answer', choice: rc });
    for (let n = 0; n < 60 && !ss.latest().you.score; n++) await wait(40);
    await act(st, { action: 'tomEnd' });
    await wait(80);
    check('ending it early still gives out the points', () => {
      assert.strictEqual(ss.latest().stage, 'final');
      assert.ok(ss.latest().awards.length === 2);
    });

    // On a telly: the usual picture, and only rounds that need nobody to run them.
    const telly = await post('/api/host', { tom: true, type: 'christmas' }, dan);
    const th = stream(telly.body.pin, telly.body.token);
    await wait(100);
    check('on a telly he only takes rounds that run themselves', () => {
      const kinds = th.latest().rounds.map((r) => r.kind);
      assert.ok(kinds.length > 3);
      assert.ok(kinds.every((k) => app.TOM.telly.includes(k)));
      assert.ok(!kinds.includes('song') && !kinds.includes('buzz') && !kinds.includes('survey') && !kinds.includes('santa'));
      assert.strictEqual(th.latest().tom.phones, false);
      assert.strictEqual(th.latest().host.name, 'QuizzBot-Tom');
    });
    const empty = await post('/api/action', { pin: telly.body.pin, token: telly.body.token, action: 'tomStart' });
    check('he will not start with nobody in', () => assert.strictEqual(empty.status, 409));
    const withSpotify = await post('/api/host', { tom: true, type: 'music', spotify: true }, dan);
    const sh = stream(withSpotify.body.pin, withSpotify.body.token);
    await wait(100);
    check('song rounds are his only where the telly has Spotify', () => assert.ok(sh.latest().rounds.some((r) => r.kind === 'song')));
    const tellyPlayer = (await post('/api/join', { pin: telly.body.pin }, isla)).body.token;
    const ts = stream(telly.body.pin, tellyPlayer);
    await post('/api/action', { pin: telly.body.pin, token: tellyPlayer, action: 'tomStart' });
    await wait(120);
    check('with a telly, the phones stay as answer buttons', () => {
      assert.strictEqual(th.latest().tom.state, 'running');
      assert.notStrictEqual(th.latest().stage, 'lobby');
      assert.strictEqual(ts.latest().ask, undefined);
    });
    await post('/api/action', { pin: telly.body.pin, token: telly.body.token, action: 'menu' });
    await wait(80);
    check('going back to the rounds stops him until someone starts again', () => {
      assert.strictEqual(th.latest().stage, 'lobby');
      assert.strictEqual(th.latest().tom.state, 'waiting');
    });

    const ordinary = await post('/api/host', { type: 'general' }, dan);
    const op = (await post('/api/join', { pin: ordinary.body.pin }, isla)).body.token;
    const cheeky = await post('/api/action', { pin: ordinary.body.pin, token: op, action: 'tomStart' });
    check('a player cannot start somebody else’s hosted game', () => assert.strictEqual(cheeky.status, 409));
    app.TOM.breakMs = usualBreak;
    app.AUTO_NEXT.ms = usualNext;
  }

  // --- Create it for me, and rounds from a playlist ---------------------------
  {
    const pool = (await get('/api/suggest', dan)).body;
    const every = [];
    pool.topics.forEach((t) => t.genres.forEach((g) => g.questions.forEach((q) => every.push(q))));
    check('there are well over two hundred suggested questions', () => assert.ok(every.length >= 230, String(every.length)));
    check('every ready-made picture is there, credited, and posters wait for the answer', () => {
      const pics = require('../data/pics.js').by, posters = require('../data/posters.js');
      const shown = Object.values(pics).flatMap((p) => [p.answer, p.ask]).filter(Boolean);
      assert.ok(shown.length > 700, String(shown.length));
      for (const p of shown) {
        assert.ok(p.credit, p.src);
        if (p.src.startsWith('/')) assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', p.src)), p.src);
        else assert.match(p.src, /^https:\/\/(upload|thumb)\.wikimedia\.org\//);
      }
      for (const [key, src] of Object.entries(posters)) assert.ok(!(pics[key].ask && pics[key].ask.src === src), key);
    });
    check('every subject has at least five genres to draw on', () => assert.ok(pool.topics.every((t) => t.genres.length >= 5)));
    check('no suggested question is there twice', () => assert.strictEqual(new Set(every.map((q) => q.q)).size, every.length));
    check('every suggestion has four different answers and one right one', () =>
      assert.ok(every.every((q) => q.a.length === 4 && new Set(q.a).size === 4 && q.c >= 0 && q.c < 4)));

    // A made round is an ordinary round: the editor's rules accept it whole.
    const before = (await get('/api/bank', dan)).body;
    const made = { id: 'my-aaaabbbb', name: 'Dan’s Music Round', kind: 'quiz', topic: 'music', questions: pool.topics[0].genres[5].questions.slice(0, 8) };
    const clips = { id: 'my-ccccdddd', name: 'Dan’s YouTube Songs', kind: 'video', topic: 'music', questions: [
      { q: 'What song is this?', a: ['Wham! - Last Christmas', 'Slade - Merry Xmas Everybody', 'Wizzard', 'Mud'], c: 0, video: { id: 'E8gmARGvPlI', start: 30, end: 50, hide: true } },
      { q: 'What song is this?', a: ['Wham! - Last Christmas', 'Slade - Merry Xmas Everybody', 'Wizzard', 'Mud'], c: 1, video: { id: 'dQw4w9WgXcQ', start: 30, end: 50, hide: 'yes' } }
    ] };
    const songs = { id: 'my-eeeeffff', name: 'Dan’s Spotify Songs', kind: 'song', topic: 'music', questions: [
      { q: 'What’s that song?', a: ['Last Christmas', 'Angels', 'Africa', 'Imagine'], c: 0, song: { title: 'Last Christmas', artist: 'Wham!', uri: 'spotify:track:2FRnf9qhLbvw8fu4IBXx78' } }
    ] };
    const kept = await post('/api/bank', { rounds: before.rounds.concat([made, clips, songs]) }, dan);
    check('a made round, a clip round and a song round all save', () => assert.strictEqual(kept.status, 200, JSON.stringify(kept.body)));
    const after = (await get('/api/bank', dan)).body.rounds;
    const savedClips = after.find((r) => r.id === 'my-ccccdddd');
    check('a clip can be kept sound only', () => assert.strictEqual(savedClips.questions[0].video.hide, true));
    check('sound only is on only when it is really ticked', () => assert.strictEqual(savedClips.questions[1].video.hide, undefined));
    check('a song from a playlist keeps its Spotify link', () =>
      assert.strictEqual(after.find((r) => r.id === 'my-eeeeffff').questions[0].song.uri, 'spotify:track:2FRnf9qhLbvw8fu4IBXx78'));
    await post('/api/bank', { rounds: before.rounds }, dan);

    const stranger = await get('/api/youtube/list?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf');
    check('a stranger cannot look playlists up', () => assert.strictEqual(stranger.status, 401));
    const nothing = await get('/api/youtube/list', dan);
    check('looking up nothing is refused', () => assert.strictEqual(nothing.status, 400));
    const oddList = await get('/api/youtube/list?list=' + encodeURIComponent('../../etc'), dan);
    check('a playlist id that is not one is refused', () => assert.strictEqual(oddList.status, 400));

    // Spotify song links, with Spotify stood in for.
    {
      const real = global.fetch, seen = [];
      const A = 'A'.repeat(22), B = 'B'.repeat(22), C = 'C'.repeat(22);
      global.fetch = async (url) => {
        seen.push(String(url));
        if (String(url).includes(B)) return { ok: false, status: 404, json: async () => ({}) };
        if (String(url).includes(C)) return { ok: false, status: 429, json: async () => ({}) };
        return { ok: true, status: 200, json: async () => ({ title: 'Last Christmas' }) };
      };
      const found = await get('/api/spotify/songs?ids=' + [A, A, B, C, '../x'].join(','), sonia);
      const count = seen.length;
      await get('/api/spotify/songs?ids=' + A, isla);
      const none = await get('/api/spotify/songs?ids=nope', sonia);
      const nobody = await get('/api/spotify/songs?ids=' + A);
      global.fetch = real;
      check('anyone signed in can look up song links, with no Spotify connected', () => {
        assert.deepStrictEqual(found.body.items, [{ uri: 'spotify:track:' + A, title: 'Last Christmas', artist: '' }]);
        assert.strictEqual(found.body.problems.length, 2);
        assert.strictEqual(count, 3);
        assert.strictEqual(seen.length, 3, 'a title is only asked for once');
        assert.ok(seen.every((u) => u.startsWith('https://open.spotify.com/oembed?url=')));
        assert.deepStrictEqual([none.status, nobody.status], [400, 401]);
      });
      global.fetch = async (url) => (String(url).includes('gone') || String(url).includes(B) ? { ok: false, status: 404 }
        : { ok: true, status: 200, json: async () => ({ title: 'Christmas Dinner', thumbnail_url: 'https://image-cdn-fa.spotifycdn.com/image/abc' }) });
      const about = await get('/api/spotify/about?link=' + encodeURIComponent('https://open.spotify.com/playlist/' + A + '?si=1'), dan);
      const lost = await get('/api/spotify/about?link=spotify:playlist:' + B, dan);
      const odd = await get('/api/spotify/about?link=https://example.com', dan);
      global.fetch = real;
      check('a playlist for the background music is found by its link', () => {
        assert.deepStrictEqual(about.body, { uri: 'spotify:playlist:' + A, title: 'Christmas Dinner', kind: 'playlist' });
        assert.deepStrictEqual([lost.status, odd.status], [404, 400]);
      });
      const board = (await get('/api/plans', sonia)).body;
      check('everyone sees how far the others have got, but no questions and nothing about presents', () => {
        assert.strictEqual(board.everyone, undefined);
        assert.ok(board.board.length > 3);
        for (const p of board.board) assert.deepStrictEqual(Object.keys(p).sort(), ['id', 'name', 'questions', 'quizReady', 'rounds', 'signedIn']);
      });
    }

    // YouTube itself is stood in for here.
    const realFetch = global.fetch;
    const asked = [];
    global.fetch = async (url) => {
      asked.push(String(url));
      if (String(url).includes('feeds/videos.xml')) {
        return { ok: true, status: 200, text: async () => '<feed><title>List</title>' +
          '<entry><yt:videoId>AAAAAAAAAA1</yt:videoId><title>Wham! - Last Christmas (Official Video)</title><author><name>WhamVEVO</name></author></entry>' +
          '<entry><yt:videoId>AAAAAAAAAA2</yt:videoId><title>Tom &amp; Jerry &lt;3</title><author><name>Cartoons</name></author></entry>' +
          '<entry><yt:videoId>AAAAAAAAAA1</yt:videoId><title>Again</title><author><name>WhamVEVO</name></author></entry>' +
          '<entry><yt:videoId>not an id</yt:videoId><title>Broken</title></entry></feed>' };
      }
      if (String(url).includes('oembed')) {
        if (String(url).includes('BBBBBBBBBB2')) return { ok: false, status: 404, json: async () => ({}) };
        return { ok: true, status: 200, json: async () => ({ title: 'Slade - Merry Xmas Everybody', author_name: 'Slade' }) };
      }
      throw new Error('unexpected fetch ' + url);
    };
    const list = await app.youtubeImport('PLstandinstandin01', ['BBBBBBBBBB1', 'BBBBBBBBBB2', 'nope', 'BBBBBBBBBB1']);
    global.fetch = realFetch;
    check('a playlist gives its clips, each once', () => assert.deepStrictEqual(list.items.map((i) => i.id), ['AAAAAAAAAA1', 'AAAAAAAAAA2', 'BBBBBBBBBB1']));
    check('titles come out as plain text', () => assert.strictEqual(list.items[1].title, 'Tom & Jerry <3'));
    check('each clip says whose channel it is on', () => assert.strictEqual(list.items[0].channel, 'WhamVEVO'));
    check('a clip YouTube cannot find is left out, and said so', () => assert.ok(list.problems.length === 1 && /left out/.test(list.problems[0])));
    check('only YouTube is ever asked', () => assert.ok(asked.length && asked.every((u) => u.startsWith('https://www.youtube.com/'))));
    const notOne = await app.youtubePlaylist('x');
    check('a bad playlist id is never sent to YouTube', () => assert.strictEqual(notOne.ok, false));
  }

  // --- the jukebox: one queue for the room, played on the telly ---------------
  {
    const g = await post('/api/host', { type: 'general' }, dan);
    const pin = g.body.pin, hTok = g.body.token;
    const act = (token, body) => post('/api/action', Object.assign({ pin, token, action: 'juke' }, body));
    const sTok = (await post('/api/join', { pin }, sonia)).body.token;
    const iTok = (await post('/api/join', { pin }, isla)).body.token;
    const telly = stream(pin, hTok), sp = stream(pin, sTok), ip = stream(pin, iTok);
    await wait(80);
    check('a game on a telly has an empty jukebox', () => {
      const j = telly.latest().juke;
      assert.ok(j && j.now === null && j.queue.length === 0 && j.spotify === false);
      assert.ok(sp.latest().juke && !('asks' in sp.latest().juke));
    });
    const tooSoon = await act(sTok, { op: 'search', text: 'wham' });
    check('searching waits for a telly that is connected to Spotify', () => { assert.strictEqual(tooSoon.status, 409); assert.match(tooSoon.body.error, /YouTube link/); });
    const cheek = await act(sTok, { op: 'hello', spotify: true });
    check('a player cannot speak for the telly', () => assert.strictEqual(cheek.status, 409));
    await act(hTok, { op: 'hello', spotify: true });
    await act(sTok, { op: 'search', text: '  last   christmas ' });
    await wait(60);
    const ask = telly.latest().juke.asks[0];
    check('a phone’s search is handed to the telly', () => { assert.strictEqual(ask.text, 'last christmas'); assert.strictEqual(sp.latest().juke.found.items, null); });
    await act(hTok, { op: 'found', ask: ask.id, items: [
      { uri: 'spotify:track:2FRnf9qhLbvw8fu4IBXx78', title: 'Last Christmas', by: 'Wham!' },
      { uri: 'https://evil.example/x', title: 'Not a song', by: 'x' },
      { uri: 'spotify:playlist:37i9dQZF1DX0Yxoavh5qJV', title: 'Christmas Hits', by: 'Playlist by Spotify' },
      { uri: 'spotify:track:0bYg9bo50gSsH3LtXe2SQn', title: '', by: 'no title' }] });
    await wait(60);
    check('what the telly found goes back to that phone alone, tidied', () => {
      const f = sp.latest().juke.found;
      assert.deepStrictEqual(f.items.map((i) => i.title), ['Last Christmas', 'Christmas Hits']);
      assert.strictEqual(f.items[1].list, true);
      assert.strictEqual(ip.latest().juke.found, null);
      assert.strictEqual(telly.latest().juke.asks.length, 0);
    });
    const bad = await act(sTok, { op: 'add', item: { uri: 'spotify:user:someone', title: 'Nope' } });
    check('only songs, albums and playlists can be queued', () => assert.strictEqual(bad.status, 409));
    await act(sTok, { op: 'add', item: { uri: 'spotify:track:2FRnf9qhLbvw8fu4IBXx78', title: 'Last Christmas', by: 'Wham!' } });
    await act(iTok, { op: 'add', item: { uri: 'spotify:playlist:37i9dQZF1DX0Yxoavh5qJV', title: 'Christmas Hits', by: 'Playlist' } });
    await act(iTok, { op: 'add', item: { uri: 'spotify:track:0bYg9bo50gSsH3LtXe2SQn', title: 'All I Want for Christmas Is You', by: 'Mariah Carey' } });
    await wait(60);
    check('the first song added plays, and the rest wait their turn', () => {
      const j = telly.latest().juke;
      assert.strictEqual(j.now.title, 'Last Christmas');
      assert.strictEqual(j.now.from, 'Sonia');
      assert.strictEqual(j.now.ref, 'spotify:track:2FRnf9qhLbvw8fu4IBXx78');
      assert.deepStrictEqual(j.queue.map((q) => q.title), ['Christmas Hits', 'All I Want for Christmas Is You']);
      assert.deepStrictEqual(ip.latest().juke.queue.map((q) => q.mine), [true, true]);
      assert.deepStrictEqual(sp.latest().juke.queue.map((q) => q.mine), [false, false]);
    });
    const notHers = await act(sTok, { op: 'remove', id: telly.latest().juke.queue[1].id });
    check('you can only take off what you added', () => assert.strictEqual(notHers.status, 409));
    await act(sTok, { op: 'pause' });
    await wait(40);
    check('anyone can pause it', () => assert.strictEqual(telly.latest().juke.paused, true));
    await act(hTok, { op: 'ended', id: 'j999' });
    await wait(40);
    check('a song that already went cannot end twice', () => assert.strictEqual(telly.latest().juke.now.title, 'Last Christmas'));
    await act(hTok, { op: 'ended', id: telly.latest().juke.now.id });
    await wait(40);
    check('when a song ends the next one starts, unpaused', () => {
      assert.strictEqual(telly.latest().juke.now.title, 'Christmas Hits');
      assert.strictEqual(telly.latest().juke.paused, false);
    });
    await act(hTok, { op: 'track', id: telly.latest().juke.now.id, title: 'Fairytale of New York', by: 'The Pogues' });
    await wait(40);
    await act(hTok, { op: 'track', id: telly.latest().juke.now.id, title: 'Fairytale of New York ', by: 'The Pogues', art: 'https://evil.example/x.png' });
    check('a playlist says which song it has reached', () => assert.deepStrictEqual(sp.latest().juke.now.track, { title: 'Fairytale of New York', by: 'The Pogues', art: '' }));
    await act(hTok, { op: 'failed', id: telly.latest().juke.now.id, message: 'Spotify refused.' });
    await wait(40);
    check('one that will not play is skipped, and everyone is told why', () => {
      assert.strictEqual(telly.latest().juke.now.title, 'All I Want for Christmas Is You');
      assert.strictEqual(ip.latest().juke.note, 'Spotify refused.');
    });
    await act(iTok, { op: 'skip' });
    await wait(40);
    check('skipping the last song leaves nothing playing', () => assert.strictEqual(telly.latest().juke.now, null));
    const skips = telly.latest().music.skip;
    await act(iTok, { op: 'skip' });
    await wait(40);
    check('with nothing queued, skip moves the background music on', () => assert.strictEqual(telly.latest().music.skip, skips + 1));
    await act(iTok, { op: 'pause', on: true });
    await wait(40);
    check('and pause stops it', () => { assert.strictEqual(telly.latest().music.on, false); assert.strictEqual(sp.latest().juke.paused, true); });
    await act(iTok, { op: 'pause', on: false });
    const cheeky = await act(iTok, { op: 'bg', title: 'Mine' });
    await act(hTok, { op: 'bg', title: 'Family Christmas', art: 'https://evil.example/x.png' });
    await wait(40);
    check('only the telly says what its playlist is, and phones see it', () => {
      assert.strictEqual(cheeky.status, 409);
      const j = sp.latest().juke;
      assert.deepStrictEqual([j.back.title, j.back.art, j.list, j.paused], ['Family Christmas', '', true, false]);
    });
    await act(iTok, { op: 'musac', on: true });
    await wait(40);
    check('the jukebox switches to Musac', () => assert.ok(sp.latest().juke.musac && sp.latest().juke.back.title === 'Musac'));
    await act(iTok, { op: 'musac', on: false });
    await act(iTok, { op: 'volume', v: 130 });
    const daft = await act(iTok, { op: 'volume', v: 'loud' });
    await act(hTok, { op: 'bg', title: 'Family Christmas', next: { title: 'Driving Home for Christmas', by: 'Chris Rea' } });
    await wait(40);
    check('one volume for everyone, and the next song is shown', () => {
      assert.strictEqual(daft.status, 409);
      const j = sp.latest().juke;
      assert.strictEqual(j.volume, 100);
      assert.deepStrictEqual(j.next, { title: 'Driving Home for Christmas', by: 'Chris Rea', art: '' });
    });

    // YouTube links are looked up first. YouTube is stood in for here.
    const notALink = await act(sTok, { op: 'link', text: 'https://example.com/watch?v=dQw4w9WgXcQ' });
    check('only YouTube links are looked up', () => { assert.strictEqual(notALink.status, 409); assert.match(notALink.body.error, /YouTube link/); });
    const outsider = await post('/api/action', { pin, token: 'not-a-token', action: 'juke', op: 'link', text: 'https://youtu.be/dQw4w9WgXcQ' });
    check('someone not in the game cannot add to it', () => assert.strictEqual(outsider.status, 403));
    const realFetch = global.fetch;
    global.fetch = async (url) => {
      if (String(url).includes('feeds/videos.xml')) {
        return { ok: true, status: 200, text: async () => '<feed>' +
          '<entry><yt:videoId>CCCCCCCCCC1</yt:videoId><title>Carol one</title><author><name>Choir</name></author></entry>' +
          '<entry><yt:videoId>CCCCCCCCCC2</yt:videoId><title>Carol two</title><author><name>Choir</name></author></entry></feed>' };
      }
      return { ok: true, status: 200, json: async () => ({ title: 'Slade - Merry Xmas Everybody', author_name: 'Slade' }) };
    };
    const one = await act(sTok, { op: 'link', text: 'https://youtu.be/DDDDDDDDDD1?si=abc' });
    const many = await act(hTok, { op: 'link', text: 'https://www.youtube.com/playlist?list=PLjukeboxstandin1' });
    global.fetch = realFetch;
    await wait(60);
    check('a YouTube link is queued under the video’s real title', () => {
      assert.strictEqual(one.body.added, 1);
      const now = telly.latest().juke.now;
      assert.deepStrictEqual([now.kind, now.ref, now.title, now.by, now.from], ['youtube', 'DDDDDDDDDD1', 'Slade - Merry Xmas Everybody', 'Slade', 'Sonia']);
    });
    check('a YouTube playlist queues every clip in it', () => {
      assert.strictEqual(many.body.added, 2);
      assert.deepStrictEqual(telly.latest().juke.queue.map((q) => q.ref).sort(), ['CCCCCCCCCC1', 'CCCCCCCCCC2']);
    });
    await act(hTok, { op: 'remove', id: telly.latest().juke.queue[0].id });
    await wait(40);
    check('the host can take anything off', () => assert.strictEqual(telly.latest().juke.queue.length, 1));

    // In a round the phones have other things to do; the queue is kept.
    await post('/api/action', { pin, token: hTok, action: 'startRound', round: 0 });
    await wait(120);
    check('the jukebox leaves the phones while a round is on, and keeps its place', () => {
      assert.ok(!BREAK_STAGES.includes(sp.latest().stage));
      assert.strictEqual(sp.latest().juke, undefined);
      assert.strictEqual(telly.latest().juke.now.ref, 'DDDDDDDDDD1');
    });
    const cleared = await act(sTok, { op: 'clear' });
    check('only the host can clear it', () => assert.strictEqual(cleared.status, 409));
    await act(hTok, { op: 'clear' });
    await wait(40);
    check('clearing empties it', () => { const j = telly.latest().juke; assert.ok(j.now === null && j.queue.length === 0); });
    telly.close(); sp.close(); ip.close();

    const phonesOnly = await post('/api/host', { tom: true, phones: true, rounds: 2 }, sonia);
    const pTok = (await post('/api/join', { pin: phonesOnly.body.pin }, sonia)).body.token;
    const none = await post('/api/action', { pin: phonesOnly.body.pin, token: pTok, action: 'juke', op: 'skip' });
    check('a game with no telly has no jukebox', () => { assert.strictEqual(none.status, 409); assert.match(none.body.error, /telly/); });
  }

  // --- What happens next? ---------------------------------------------------
  {
    // An MP4 starts with a box called ftyp: enough for Quizzmass to know it.
    const fakeMp4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(2000, 7)]);
    const fakeMov = Buffer.concat([Buffer.from([0, 0, 0, 0x14]), Buffer.from('ftypqt  '), Buffer.alloc(500, 3)]);
    const up = await uploadVideo(fakeMp4, orlando);
    const mov = await uploadVideo(fakeMov, orlando, 'video/quicktime');
    const notVideo = await uploadVideo(Buffer.alloc(400, 1), orlando);
    const stranger = await uploadVideo(fakeMp4);
    check('a video uploads, an MP4 or a MOV, and anything else is turned away', () => {
      assert.strictEqual(up.status, 200);
      assert.match(up.body.id, /^[a-f0-9]{24}$/);
      assert.strictEqual(up.body.bytes, fakeMp4.length);
      assert.strictEqual(mov.status, 200);
      assert.strictEqual(notVideo.status, 400);
      assert.strictEqual(stranger.status, 401);
    });
    const vid = up.body.id, path = '/api/video/' + vid;
    const whole = await fetchRange(path, orlando);
    const piece = await fetchRange(path, orlando, 'bytes=0-99');
    const tail = await fetchRange(path, orlando, 'bytes=-10');
    const past = await fetchRange(path, orlando, 'bytes=999999-');
    const head = await fetchRange(path, orlando, null, 'HEAD');
    const movBack = await fetchRange('/api/video/' + mov.body.id, orlando, 'bytes=0-15');
    check('the telly can fetch it whole or in pieces, as a video player asks', () => {
      assert.strictEqual(whole.status, 200);
      assert.strictEqual(whole.headers['content-type'], 'video/mp4');
      assert.strictEqual(whole.headers['accept-ranges'], 'bytes');
      assert.ok(whole.data.equals(fakeMp4));
      assert.strictEqual(piece.status, 206);
      assert.strictEqual(piece.headers['content-range'], 'bytes 0-99/' + fakeMp4.length);
      assert.ok(piece.data.equals(fakeMp4.subarray(0, 100)));
      assert.strictEqual(tail.status, 206);
      assert.ok(tail.data.equals(fakeMp4.subarray(fakeMp4.length - 10)));
      assert.strictEqual(past.status, 416);
      assert.strictEqual(head.status, 200);
      assert.strictEqual(head.data.length, 0);
      assert.strictEqual(movBack.headers['content-type'], 'video/quicktime');
    });
    const notYours = await fetchRange(path, sonia);
    const nobody = await fetchRange(path);
    const asPhoto = await fetchBytes('/api/image/' + vid, orlando);
    check('only its owner can play it, and it is not served as a photo', () => {
      assert.strictEqual(notYours.status, 404);
      assert.strictEqual(nobody.status, 401);
      assert.notStrictEqual(asPhoto.headers['content-type'], 'video/mp4');
    });

    const answers = { a: ['He falls in the pond', 'He catches it', 'The dog gets it', 'It hits the window'], c: 2 };
    const nextRound = (questions) => ({ rounds: [{ name: 'What Happens Next', kind: 'whatnext', topic: 'mixed', questions }] });
    const saved = await post('/api/bank', nextRound([
      Object.assign({ video: { site: 'file', id: vid, start: 0, end: 2 } }, answers),
      Object.assign({ video: { id: 'dQw4w9WgXcQ', start: 30, end: 31.5, upto: 45 } }, answers),
      Object.assign({ video: { site: 'tiktok', id: '7106594312292453675', start: 0, end: 2.5 } }, answers)
    ]), orlando);
    check('a What happens next? round saves, from a file of your own, YouTube or TikTok', () => {
      assert.strictEqual(saved.status, 200);
      const qs = saved.body.rounds[0].questions;
      assert.strictEqual(saved.body.rounds[0].kind, 'whatnext');
      assert.ok(qs.every((q) => q.q === 'What happens next?'));
      assert.deepStrictEqual(qs[0].video, { id: vid, start: 0, end: 2, site: 'file' });
      assert.deepStrictEqual(qs[1].video, { id: 'dQw4w9WgXcQ', start: 30, end: 31.5, upto: 45 });
      assert.deepStrictEqual(qs[2].video, { id: '7106594312292453675', start: 0, end: 2.5, site: 'tiktok' });
    });
    const tooLong = await post('/api/bank', nextRound([Object.assign({ video: { site: 'file', id: vid, start: 0, end: 40 } }, answers)]), orlando);
    const backwards = await post('/api/bank', nextRound([Object.assign({ video: { site: 'file', id: vid, start: 0, end: 2, upto: 1 } }, answers)]), orlando);
    const notMine = await post('/api/bank', nextRound([Object.assign({ video: { site: 'file', id: 'a'.repeat(24), start: 0, end: 2 } }, answers)]), orlando);
    const fileClip = await post('/api/bank', { rounds: [{ name: 'Clips', kind: 'video', topic: 'film', questions: [Object.assign({ video: { site: 'file', id: vid, start: 0, end: 5 } }, answers)] }] }, orlando);
    check('the start must be short, the answer must play on past it, and the video must be yours', () => {
      assert.strictEqual(tooLong.status, 400);
      assert.strictEqual(backwards.status, 400);
      assert.strictEqual(notMine.status, 400);
      assert.match(notMine.body.error, /video/);
      assert.strictEqual(fileClip.status, 400);
    });
    // Keep just the file one, and play it.
    await post('/api/bank', nextRound([Object.assign({ video: { site: 'file', id: vid, start: 0, end: 2 } }, answers)]), orlando);
    const g = await post('/api/host', { type: 'own' }, orlando);
    const seat = (await post('/api/join', { pin: g.body.pin }, sonia)).body.token;
    const telly = stream(g.body.pin, g.body.token), phone = stream(g.body.pin, seat);
    const act = (token, body) => post('/api/action', Object.assign({ pin: g.body.pin, token }, body));
    await wait(120);
    const payoffMs = app.AUTO_NEXT.payoffMs;
    app.AUTO_NEXT.payoffMs = 60000;
    await act(g.body.token, { action: 'startRound', round: 0 });
    await wait(150);
    check('the telly is told the video and where to freeze; the phone gets the answers and not the video', () => {
      const v = telly.latest();
      assert.strictEqual(v.round.kind, 'whatnext');
      assert.deepStrictEqual(v.question.video, { id: vid, start: 0, end: 2, site: 'file' });
      assert.strictEqual(v.limitMs, 40000);
      const p = phone.latest();
      assert.deepStrictEqual(p.choices, answers.a);
      assert.ok(!JSON.stringify(p).includes(vid));
    });
    await act(seat, { action: 'answer', choice: 2 });
    await wait(600);
    check('at the answer it waits for the video to play on, rather than moving on in five seconds', () => {
      const v = telly.latest();
      assert.strictEqual(v.stage, 'reveal');
      assert.strictEqual(v.payoff, true);
      assert.strictEqual(v.next.ms, 60000);
      assert.strictEqual(phone.latest().correct, true);
      assert.strictEqual(phone.latest().payoff, true);
    });
    const fromPhone = await act(seat, { action: 'payoffDone' });
    await act(g.body.token, { action: 'payoffDone' });
    await wait(80);
    check('once the telly says it has finished, the usual count to the next question starts', () => {
      assert.notStrictEqual(fromPhone.status, 200);
      const v = telly.latest();
      assert.strictEqual(v.payoff, false);
      assert.strictEqual(v.next.ms, app.AUTO_NEXT.ms);
    });
    app.AUTO_NEXT.payoffMs = payoffMs;
    telly.close(); phone.close();
    const stillThere = await fetchRange(path, orlando, 'bytes=0-0');
    check('saving the quiz keeps the videos it uses', () => assert.strictEqual(stillThere.status, 206));
  }

  // --- the league after a restart: every unfinished game is kept ----------------
  {
    const keepLeague = app.store.get('league'), keepPending = app.store.get('leaguePending');
    await app.store.set('league', { season: 1, startedAt: Date.now(), people: {}, games: [] });
    const rec = (id, a, b) => ({ id, at: Date.now(), type: 'x', host: {}, rounds: 1,
      players: [{ id: 'sonia', name: 'Sonia', score: a }, { id: 'isla', name: 'Isla', score: b }],
      roundLog: [{ played: ['sonia', 'isla'], winners: [a > b ? 'sonia' : 'isla'] }] });
    await app.store.set('leaguePending', { g1: rec('g1', 1000, 0), g2: rec('g2', 0, 1000) });
    app.settlePending();
    await wait(30);
    const lg = app.store.get('league');
    check('two games unfinished at a restart are both counted, once each', () => {
      assert.strictEqual(lg.games.length, 2);
      assert.strictEqual(lg.people.sonia.games, 2); assert.strictEqual(lg.people.sonia.wins, 1);
      assert.strictEqual(lg.people.isla.games, 2); assert.strictEqual(lg.people.isla.wins, 1);
      assert.deepStrictEqual(app.store.get('leaguePending'), {});
    });
    await app.store.set('league', keepLeague); await app.store.set('leaguePending', keepPending || {});
  }

  // --- sign out -------------------------------------------------------------
  const out = await post('/api/signout', {}, autumn);
  check('signing out clears the cookie', () => assert.match(String(out.headers['set-cookie']), /Max-Age=0/));

  await wait(100);
  server.close();

  const failed = results.filter((r) => r[0] === 'FAIL');
  results.forEach((r) => console.log(r[0] + '  ' + r[1]));
  console.log('\n' + (results.length - failed.length) + '/' + results.length + ' passed');
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
