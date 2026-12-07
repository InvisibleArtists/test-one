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
const { server, ready, santaDraw } = app;
const QUIZ = require('../data/questions.js');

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
const post = (p, body, who) => request('POST', p, body || {}, who);

function cookieFrom(res) {
  const set = [].concat(res.headers['set-cookie'] || [])[0] || '';
  return set.split(';')[0];
}

// Collect SSE state frames for one client.
function stream(pin, token) {
  const frames = [];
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
      }
    });
  });
  return { frames, close: () => req.destroy(), latest: () => frames[frames.length - 1] };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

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

  const cookies = {};
  for (const p of everyone) {
    const res = await get('/in/' + p.token);
    cookies[p.id] = cookieFrom(res);
  }
  check('scanning your own code signs you in', () => {
    assert.ok(cookies.dan.startsWith('qm='));
    assert.ok(Object.values(cookies).every(Boolean));
  });
  const dan = cookies.dan, sonia = cookies.sonia, autumn = cookies.autumn, isla = cookies.isla, rachel = cookies.rachel;
  const meDan = await get('/api/me', dan), meSonia = await get('/api/me', sonia);
  check('the server knows who you are', () => {
    assert.strictEqual(meDan.body.you.name, 'Dan');
    assert.strictEqual(meSonia.body.you.name, 'Sonia');
    assert.strictEqual(meSonia.body.you.organiser, false);
  });
  check('your own record never carries your token', () => assert.ok(!JSON.stringify(meDan.body).includes(everyone[0].token)));

  const crossSite = await request('POST', '/api/me/title', { title: 'Quizmasstress' }, sonia, { Origin: 'https://evil.example' });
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
  const hosted = await post('/api/host', { title: 'Quizmasster', type: 'christmas', pace: 'normal' }, dan);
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
    assert.deepStrictEqual(aliceStream.latest().host, { id: 'dan', name: 'Dan', title: 'Quizmasster' }));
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
  check('phone gets no question text and no options', () => {
    assert.strictEqual(av.question, undefined);
    assert.strictEqual(av.answer, undefined);
    assert.strictEqual(av.optionCount, 4);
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
  check('the phone is not told the song', () => {
    assert.ok(!JSON.stringify(sp).includes('Billie'));
    assert.strictEqual(sp.optionCount, 4);
  });
  hostStream.close(); aliceStream.close(); bobStream.close();

  // --- game types and pace --------------------------------------------------
  const setup = (await get('/api/setup', dan)).body;
  const typeRounds = (id) => setup.types.find((t) => t.id === id).rounds;
  check('music night has the music rounds and the song clips', () => assert.strictEqual(typeRounds('music'), 5));
  check('film night leaves out the music-only rounds', () => assert.strictEqual(typeRounds('film'), 4));
  const ownEmpty = await post('/api/host', { type: 'own' }, dan);
  check('your own quiz needs questions first', () => assert.strictEqual(ownEmpty.status, 400));

  const quick = await post('/api/host', { title: 'Quizmasstress', type: 'music', pace: 'quick' }, sonia);
  const quickStream = stream(quick.body.pin, quick.body.token);
  await wait(120);
  await post('/api/action', { pin: quick.body.pin, token: quick.body.token, action: 'startRound', round: 0 });
  await wait(120);
  check('quick fire shortens the clock', () => assert.strictEqual(quickStream.latest().limitMs, 15000));
  check('the host is named from who is signed in', () => {
    assert.strictEqual(quickStream.latest().host.name, 'Sonia');
    assert.strictEqual(quickStream.latest().host.title, 'Quizmasstress');
  });
  quickStream.close();
  const soniaNow = await get('/api/me', sonia);
  check('your title is remembered for next time', () => assert.strictEqual(soniaNow.body.you.title, 'Quizmasstress'));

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
    assert.strictEqual(setup2.types.find((t) => t.id === 'film').rounds, 5);
    assert.strictEqual(setup2.types.find((t) => t.id === 'music').rounds, 6);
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
  check('the phone still gets no question and no answer', () => {
    const v = ownPhone.latest();
    assert.strictEqual(v.question, undefined);
    assert.ok(!JSON.stringify(v).includes('Die Hard'));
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
    assert.strictEqual(autumnSetup.types.find((t) => t.id === 'film').rounds, 5);
    assert.strictEqual(autumnSetup.types.find((t) => t.id === 'music').rounds, 5);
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
    assert.ok(!text.includes('dQw4w9WgXcQ') && !text.includes('Home Alone'));
  });
  clipHost.close(); clipPhone.close();
  const badCheck = await get('/api/youtube?id=bad', autumn);
  check('the YouTube check refuses a bad id', () => assert.strictEqual(badCheck.status, 400));
  const strangerCheck = await get('/api/youtube?id=dQw4w9WgXcQ');
  check('only signed-in people can use the YouTube check', () => assert.strictEqual(strangerCheck.status, 401));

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

  const noConfirm = await post('/api/santa/reset', {}, dan);
  check('starting again needs confirming', () => assert.strictEqual(noConfirm.status, 400));
  const reset = await post('/api/santa/reset', { confirm: 'start again' }, dan);
  check('Dan can start the draw again', () => assert.strictEqual(reset.body.drawn, false));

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
