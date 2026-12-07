'use strict';
// End-to-end run against a real server: host a game, join two players,
// answer, and check the scoring, the ordering and what each role is told.
const assert = require('assert');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
// Keep the host's real questions out of it: use a throwaway bank file.
const BANK = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'quizmass-')), 'bank.json');
process.env.QUIZMASS_BANK = BANK;
const { server } = require('../server.js');
const QUIZ = require('../data/questions.js');

let base = '';
const results = [];
function check(name, fn) {
  try { fn(); results.push(['PASS', name]); }
  catch (e) { results.push(['FAIL', name + ' -> ' + e.message]); }
}

function post(path, body, method) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body || {});
    const req = http.request(base + path, {
      method: method || 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }
    }, (res) => {
      let raw = '';
      res.on('data', (c) => raw += c);
      res.on('end', () => resolve({ status: res.statusCode, body: raw ? JSON.parse(raw) : {} }));
    });
    req.on('error', reject);
    req.end(data);
  });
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

function get(path) {
  return new Promise((resolve, reject) => {
    http.get(base + path, (res) => {
      let raw = '';
      res.on('data', (c) => raw += c);
      res.on('end', () => resolve({ status: res.statusCode, body: raw ? JSON.parse(raw) : {} }));
    }).on('error', reject);
  });
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  await new Promise((r) => server.listen(0, r));
  base = 'http://127.0.0.1:' + server.address().port;

  // --- host a game ---
  const nameless = await post('/api/host', { name: '  ' });
  check('hosting needs a name', () => assert.strictEqual(nameless.status, 400));
  const hosted = await post('/api/host', { name: 'Dan', title: 'Quizmasster', type: 'christmas', pace: 'normal' });
  const pin = hosted.body.pin, hostToken = hosted.body.token;
  check('host gets a four-digit PIN', () => assert.match(pin, /^\d{4}$/));

  // --- join two players ---
  const alice = await post('/api/join', { pin, name: 'Alice' });
  const bob = await post('/api/join', { pin, name: 'Bob' });
  check('both players join', () => {
    assert.strictEqual(alice.status, 200);
    assert.strictEqual(bob.status, 200);
    assert.ok(alice.body.token && bob.body.token);
  });

  const dupe = await post('/api/join', { pin, name: 'alice' });
  check('duplicate name refused', () => assert.strictEqual(dupe.status, 409));
  const nogame = await post('/api/join', { pin: '0000', name: 'Nobody' });
  check('bad PIN refused', () => assert.strictEqual(nogame.status, 404));
  const noname = await post('/api/join', { pin, name: '   ' });
  check('blank name refused', () => assert.strictEqual(noname.status, 400));

  // --- streams ---
  const hostStream = stream(pin, hostToken);
  const aliceStream = stream(pin, alice.body.token);
  const bobStream = stream(pin, bob.body.token);
  await wait(150);
  check('everyone gets an opening frame', () => {
    assert.ok(hostStream.latest(), 'host');
    assert.ok(aliceStream.latest(), 'alice');
    assert.ok(bobStream.latest(), 'bob');
    assert.strictEqual(hostStream.latest().playerCount, 2);
  });
  check('phones are told who is hosting', () =>
    assert.deepStrictEqual(aliceStream.latest().host, { name: 'Dan', title: 'Quizmasster' }));
  check('the full special plays every built-in round', () =>
    assert.strictEqual(hostStream.latest().rounds.length, QUIZ.rounds.length));

  // --- start round 0 ---
  await post('/api/action', { pin, token: hostToken, action: 'startRound', round: 0 });
  await wait(120);
  const hv = hostStream.latest(), av = aliceStream.latest();
  const q0 = QUIZ.rounds[0].questions[0];
  check('host sees the question and options', () => {
    assert.strictEqual(hv.stage, 'question');
    assert.strictEqual(hv.question.text, q0.q);
    assert.deepStrictEqual(hv.question.options, q0.a);
  });
  check('host is not told the answer before the reveal', () =>
    assert.strictEqual(hv.answer, undefined));
  check('phone gets no question text and no options', () => {
    assert.strictEqual(av.stage, 'question');
    assert.strictEqual(av.question, undefined);
    assert.strictEqual(av.answer, undefined);
    assert.strictEqual(av.optionCount, 4);
  });

  // --- answer: Alice right and fast, Bob right and slow ---
  const fast = await post('/api/action', { pin, token: alice.body.token, action: 'answer', choice: q0.c });
  check('correct answer accepted', () => assert.strictEqual(fast.status, 200));
  const twice = await post('/api/action', { pin, token: alice.body.token, action: 'answer', choice: 0 });
  check('second answer refused', () => assert.strictEqual(twice.status, 409));
  const junk = await post('/api/action', { pin, token: bob.body.token, action: 'answer', choice: 99 });
  check('out-of-range choice refused', () => assert.strictEqual(junk.status, 409));

  await wait(1400);
  await post('/api/action', { pin, token: bob.body.token, action: 'answer', choice: q0.c });
  await wait(600);   // both in, so the server reveals by itself

  const hr = hostStream.latest(), ar = aliceStream.latest(), br = bobStream.latest();
  check('all answered ends the question early', () => assert.strictEqual(hr.stage, 'reveal'));
  check('reveal gives the host the answer and the tally', () => {
    assert.strictEqual(hr.answer, q0.c);
    assert.strictEqual(hr.tally[q0.c], 2);
  });
  check('both players marked correct', () => {
    assert.strictEqual(ar.correct, true);
    assert.strictEqual(br.correct, true);
  });
  check('faster answer scores more', () => {
    assert.ok(ar.you.score > br.you.score,
      'alice ' + ar.you.score + ' should beat bob ' + br.you.score);
  });
  check('scores sit in the documented range', () => {
    assert.ok(ar.you.score > 500 && ar.you.score <= 1000, 'got ' + ar.you.score);
  });
  check('leader is ranked first', () => assert.strictEqual(ar.you.rank, 1));

  // --- a wrong answer scores nothing and breaks the streak ---
  await post('/api/action', { pin, token: hostToken, action: 'next' });
  await wait(120);
  const q1 = QUIZ.rounds[0].questions[1];
  const wrong = (q1.c + 1) % 4;
  const bobBefore = bobStream.latest().you.score;
  await post('/api/action', { pin, token: alice.body.token, action: 'answer', choice: q1.c });
  await post('/api/action', { pin, token: bob.body.token, action: 'answer', choice: wrong });
  await wait(600);
  check('wrong answer scores nothing', () =>
    assert.strictEqual(bobStream.latest().you.score, bobBefore));
  check('streak counted for a run of correct answers', () =>
    assert.strictEqual(aliceStream.latest().you.last.streak, 2));

  // --- someone who never answers is marked missed ---
  await post('/api/action', { pin, token: hostToken, action: 'next' });
  await wait(120);
  await post('/api/action', { pin, token: alice.body.token, action: 'answer', choice: QUIZ.rounds[0].questions[2].c });
  await post('/api/action', { pin, token: hostToken, action: 'reveal' });
  await wait(200);
  check('no answer is recorded as missed', () =>
    assert.strictEqual(bobStream.latest().you.last.missed, true));

  // --- an outsider cannot act or listen ---
  const outsider = await post('/api/action', { pin, token: 'not-a-real-token', action: 'next' });
  check('unknown token refused', () => assert.strictEqual(outsider.status, 403));

  // --- finishing the round ---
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

  // --- kicking ---
  const bobId = hostStream.latest().players.find((p) => p.name === 'Bob').id;
  await post('/api/action', { pin, token: hostToken, action: 'kick', id: bobId });
  await wait(150);
  check('kicked player leaves the game', () =>
    assert.strictEqual(hostStream.latest().playerCount, 1));

  // --- tune round uses the longer clock ---
  const tuneIndex = QUIZ.rounds.findIndex((r) => r.kind === 'tune');
  await post('/api/action', { pin, token: hostToken, action: 'startRound', round: tuneIndex });
  await wait(150);
  check('tune round gets the longer clock', () =>
    assert.strictEqual(hostStream.latest().limitMs, 40000));
  check('tune round names its melody for the host', () =>
    assert.ok(QUIZ.tunes[hostStream.latest().question.tune]));

  hostStream.close(); aliceStream.close(); bobStream.close();

  // --- game types and pace ---
  const setup = (await get('/api/setup')).body;
  const typeRounds = (id) => setup.types.find((t) => t.id === id).rounds;
  check('music night leaves out the film-only rounds', () => assert.strictEqual(typeRounds('music'), 4));
  check('film night leaves out the music-only rounds', () => assert.strictEqual(typeRounds('film'), 4));
  const ownEmpty = await post('/api/host', { name: 'Dan', type: 'own' });
  check('your own quiz needs questions first', () => assert.strictEqual(ownEmpty.status, 400));

  const quick = await post('/api/host', { name: 'Nan', title: 'Quizmasstress', type: 'music', pace: 'quick' });
  const quickStream = stream(quick.body.pin, quick.body.token);
  await wait(120);
  await post('/api/action', { pin: quick.body.pin, token: quick.body.token, action: 'startRound', round: 0 });
  await wait(120);
  check('quick fire shortens the clock', () => assert.strictEqual(quickStream.latest().limitMs, 15000));
  check('the host’s title is kept', () => assert.strictEqual(quickStream.latest().host.title, 'Quizmasstress'));
  quickStream.close();

  // --- the host's own questions ---
  check('the editor is open on the host machine', () => assert.strictEqual(setup.canEdit, true));
  const badBank = await post('/api/bank', { rounds: [{ name: 'Oops', kind: 'film', questions: [{ q: 'No answers?', a: ['Only one'], c: 0 }] }] });
  check('a question with one answer is refused', () => assert.strictEqual(badBank.status, 400));
  const noRight = await post('/api/bank', { rounds: [{ name: 'Oops', questions: [{ q: 'Which?', a: ['A', 'B'], c: 5 }] }] });
  check('a question with no right answer is refused', () => assert.strictEqual(noRight.status, 400));
  const saved = await post('/api/bank', { rounds: [{
    name: 'Family Favourites', kind: 'film',
    questions: [
      { q: 'Which film do we watch every Christmas Eve?', a: ['Elf', 'Home Alone', 'The Holiday', 'Die Hard'], c: 3, note: 'Yes, it is a Christmas film.' },
      { q: 'True or false: Grandad cried at Up.', a: ['True', 'False'], c: 0 }
    ]
  }] });
  check('a good round saves', () => {
    assert.strictEqual(saved.status, 200);
    assert.match(saved.body.rounds[0].id, /^my-/);
  });
  check('it is saved to disk', () =>
    assert.strictEqual(JSON.parse(fs.readFileSync(BANK, 'utf8')).rounds[0].questions.length, 2));
  const reread = await get('/api/bank');
  check('the editor reads it back', () => assert.strictEqual(reread.body.rounds[0].name, 'Family Favourites'));
  const setup2 = (await get('/api/setup')).body;
  check('a film round joins film night but not music night', () => {
    assert.strictEqual(setup2.types.find((t) => t.id === 'film').rounds, 5);
    assert.strictEqual(setup2.types.find((t) => t.id === 'music').rounds, 4);
  });
  check('setup info carries no answers', () => assert.ok(!JSON.stringify(setup2).includes('Die Hard')));

  const own = await post('/api/host', { name: 'Dan', type: 'own' });
  check('your own quiz can now be hosted', () => assert.strictEqual(own.status, 200));
  const ownPlayer = await post('/api/join', { pin: own.body.pin, name: 'Ellie' });
  const ownHost = stream(own.body.pin, own.body.token);
  const ownPhone = stream(own.body.pin, ownPlayer.body.token);
  await wait(120);
  check('your own quiz plays only your rounds', () => {
    const v = ownHost.latest();
    assert.strictEqual(v.rounds.length, 1);
    assert.strictEqual(v.rounds[0].name, 'Family Favourites');
    assert.strictEqual(v.rounds[0].own, true);
  });
  await post('/api/action', { pin: own.body.pin, token: own.body.token, action: 'startRound', round: 0 });
  await wait(120);
  check('your question goes on the big screen', () =>
    assert.strictEqual(ownHost.latest().question.text, 'Which film do we watch every Christmas Eve?'));
  check('the phone still gets no question and no answer', () => {
    const v = ownPhone.latest();
    assert.strictEqual(v.question, undefined);
    assert.strictEqual(v.answer, undefined);
    assert.ok(!JSON.stringify(v).includes('Die Hard'));
  });
  await post('/api/action', { pin: own.body.pin, token: ownPlayer.body.token, action: 'answer', choice: 3 });
  await wait(600);
  check('your question is scored', () => assert.strictEqual(ownPhone.latest().correct, true));
  await post('/api/action', { pin: own.body.pin, token: own.body.token, action: 'next' });
  await wait(120);
  check('a two-answer question gives the phone two buttons', () =>
    assert.strictEqual(ownPhone.latest().optionCount, 2));
  ownHost.close(); ownPhone.close();

  await wait(100);
  server.close();

  const failed = results.filter((r) => r[0] === 'FAIL');
  results.forEach((r) => console.log(r[0] + '  ' + r[1]));
  console.log('\n' + (results.length - failed.length) + '/' + results.length + ' passed');
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
