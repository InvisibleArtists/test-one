# Quizmass

A Kahoot-style music and film quiz. The host screen goes on the telly, everyone
else plays on their phone.

No accounts, no sign-ups, no cloud service and **no dependencies**. It is one
Node process serving a handful of files on your own machine, so it works on
Christmas Day whether or not the broadband does. Everyone just needs to be on
the same wifi.

## Running it

```bash
node server.js
```

That is the whole setup. It prints two addresses:

```
  Host screen   http://localhost:3000/host
  Players       http://192.168.1.42:3000
```

1. Open the **host screen** on the laptop and put it on the TV.
2. Read out the **players** address and the four-digit PIN on screen.
3. Everyone types the address into their phone's browser, enters the PIN and a
   name, and they are in.

Use `PORT=8080 node server.js` if 3000 is taken.

## How a round goes

The host picks a round. Each question appears on the big screen with the four
options; phones show four coloured buttons marked A to D and nothing else.
Players tap one. The clock runs for 25 seconds (40 on the tune round), or until
everybody has answered, then the host reveals.

**Scoring** is 500 points for a correct answer plus up to 500 more for speed, so
answering in the first second is worth roughly twice a last-gasp guess. The
phone shows what you scored and whether you are on a streak; the big screen
shows how many picked each option, then the leaderboard at the end of the round.

Space bar on the host machine advances, so a presentation clicker runs the whole
quiz from the sofa.

## The rounds

| Round | What it is |
|---|---|
| First Lines | Name the song from its opening lyric |
| Famous Lines | Name the film from the quote |
| Who Sang It | One song, four suspects |
| Who's In It | Actor to role |
| Name That Tune | Eight film themes, played live by the host screen |
| Music at the Movies | Where the two halves meet |

48 questions in all. Rounds can be played in any order and skipped.

The **tune round** synthesises its melodies with the Web Audio API rather than
playing recordings, so there is nothing to download and nothing to licence. It
sounds like a posh music box, which is half the fun. Only the host screen makes
any noise; phones stay silent.

## Changing the questions

Everything lives in [`data/questions.js`](data/questions.js). A question is:

```js
{
  q: "Who sang “Rolling in the Deep”?",
  a: ["Duffy", "Adele", "Amy Winehouse", "Florence + the Machine"],
  c: 1,                       // index of the right answer
  note: "From 21, 2010."      // shown on the reveal, optional
}
```

Melodies are `[note, beats]` pairs, where a note is scientific pitch (`"F#4"`)
and `"r"` is a rest. Restart the server to pick up changes.

Players are never sent the `c` field. The server scores every answer, so no
amount of poking at a phone's developer tools reveals the answer early.

## A note on where this runs

This is built for a living room: it trusts anyone who can reach it on the
network. Do not expose it to the open internet as it stands. If you ever want it
hosted publicly, with real accounts and games that survive a restart, that is
the version to build on Base44 (which has a purpose-built realtime system for
it) rather than opening this port.

## Layout

```
server.js              Game state, scoring, SSE broadcasting, static files
data/questions.js      Every question and melody
public/index.html      Join page: PIN and name
public/host.html       Host screen: lobby, questions, reveal, leaderboard
public/play.html       Phone buzzer
public/tunes.js        Web Audio melody player (host only)
public/app.css         Shared styling
test/game.test.js      End-to-end run over real HTTP
```
