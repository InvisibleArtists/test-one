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
2. Set up the game (below) and press **Open the doors**.
3. Read out the **players** address and the four-digit PIN on screen.
4. Everyone types the address into their phone's browser, enters the PIN and a
   name, and they are in.

Use `PORT=8080 node server.js` if 3000 is taken.

## The Quizmasster (or Quizmasstress)

One person hosts. Before the doors open, the host screen asks:

- **Who's hosting?** Your name, and whether you are tonight's *Quizmasster* or
  *Quizmasstress*. It goes on the big screen and on every phone.
- **What are we playing?**
  - *The Full Christmas Special*: every round, plus any you have written
  - *Music Night*: lyrics, singers, theme tunes and soundtracks
  - *Film Night*: quotes, casts, theme tunes and soundtracks
  - *Your Own Quiz*: only your own questions
- **Pace:** Relaxed (35 seconds a question), Normal (25) or Quick fire (15).
  The tune round always gets longer to listen.

The host screen remembers these, so next time it is one press of the button.
**Start a new game** in the lobby goes back to these choices.

### Writing your own questions

**Write your own questions** on the setup screen opens an editor. Make as many
rounds as you like, name each one and mark it Music, Film or Mixed (that decides
which kind of game it turns up in). Each question has two to four answers, one
ticked as right, and an optional line shown with the answer. Everything saves as
you go, into `data/my-questions.json`, which is not in git.

The editor only works **on the computer running Quizmass**. Someone opening the
host page on their phone can still host, but cannot read or change your
questions, so nobody can look up the answers before the quiz. To write questions
from another device on purpose, start the server with
`QUIZMASS_EDIT_ANYWHERE=1 node server.js`, and leave it off on the night.

## How a round goes

The host picks a round. Each question appears on the big screen with the four
options; phones show four coloured buttons marked A to D and nothing else.
Players tap one. The clock runs for the time the pace allows (25 seconds at
Normal, longer on the tune round), or until everybody has answered, then the
host reveals.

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

## Changing the built-in questions

The easiest way to add questions is the editor above. The built-in ones live in
[`data/questions.js`](data/questions.js). A question is:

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
data/questions.js      The built-in questions and melodies
data/my-questions.json The host's own questions (made by the editor, not in git)
public/index.html      Join page: PIN and name
public/host.html       Host screen: setup, question editor, lobby, questions,
                       reveal, leaderboard
public/play.html       Phone buzzer
public/tunes.js        Web Audio melody player (host only)
public/bulbs.js        The light-bulb clock (host and phones)
public/app.css         Shared styling
test/game.test.js      End-to-end run over real HTTP
```
