# Moving Quizzmass from Render to Base44

The plan for moving Quizzmass onto Base44, where Dan's other apps live.
Written 17 December 2026. Nothing has moved yet.

## The deadline

The free Render database expires around **7 January 2027**, 30 days after it
was made. Whatever happens, by then Quizzmass must either be on Base44 or
have its database somewhere that does not expire.

- **Christmas:** nothing changes. The family plays on Render.
- **27 December to about 4 January:** build and test on Base44.
- **If it is not ready by 4 January:** move the Render database to a free
  Neon database (about 15 minutes), which buys as long as is needed.

## What Base44 needs to have

- **The Builder plan or above.** The live game needs Base44's realtime
  "actors", and the server code needs backend functions. Both need Builder.
- **A new Base44 app** for Quizzmass, using the web (Vite) template.

## How Quizzmass maps onto Base44

| Now (Render) | On Base44 |
|---|---|
| One Node server holding every game in memory, with live connections to each screen | One **actor** per game: a live room on a WebSocket, keyed by the game PIN |
| Each person's quiz, the league, the question log, Secret Santa, the dates | **Entities** (Base44's database), each readable only by whoever should see it |
| Photos and uploaded videos | Base44 **private file storage** |
| The calendar feed, the YouTube and TikTok checks, the Secret Santa draw | **Backend functions** |
| Sign-in by tapping your name, with Dan's PIN | **Decision needed**, see below |
| The pages (telly, phone, remote, editor, tips) | Kept as they are, with their calls to the server swapped for Base44 ones |

## The hard part: timers

Today the server counts down by itself: the three-second count-in, the
question clock, five seconds on the answer, the pretend players. A Base44
actor **goes to sleep after about ten seconds of quiet**, even with screens
connected, and forgets anything it was counting.

So the game moves to deadlines instead of countdowns:

- The room stores the time each thing is due ("the answer goes up at
  18:02:15"), and saves the game whenever the stage changes.
- The telly, which is always open during a game, nudges the room when a
  deadline passes, and the room checks the time itself before acting.
- A scheduled wake backs that up, in case the telly is closed.

This is the biggest change, and the part to test most.

## The steps

1. **Set up:** create the app, check the plan, and add the Spotify redirect
   address for the new site in the Spotify dashboard.
2. **Data:** the entities for people, quizzes, the league, the question log,
   Secret Santa and the dates, each with who may read and change it.
3. **The game room:** move the game engine (most of `server.js`, which is
   plain JavaScript) into an actor, with deadlines in place of timers, and a
   separate view sent to the telly, the remote and each phone, as now.
4. **Backend functions:** the calendar feed, the YouTube and TikTok checks,
   playlist import, uploads, and the Secret Santa draw (run by the server so
   nobody, Dan included, sees the matches).
5. **The pages:** keep today's pages and swap their server calls.
6. **Move the data:** a one-off script copies everyone's quizzes, photos,
   videos, the league, the question log and the Secret Santa draw from the
   Render database into Base44. Run it twice: once to test, once for real.
7. **Test:** the automated checks that still apply, then a full game in the
   preview on a telly, the remote and phones, every kind of round.
8. **Switch over:** point quizzmass.com at Base44, keep Render running for a
   few days as a fallback, then switch it off.

## Decisions for Dan

- **Signing in.** Keep tapping your name and Dan's PIN, rebuilt on Base44; or
  use Base44's own sign-in (email or Google), which suits other groups such as
  the marketeers but means everyone signs in once more.
- **Other groups.** Build it for the family only, or build groups in from the
  start, so the marketeers can have their own space on the same site.
- **The plan.** Confirm the Base44 workspace is on Builder or above.

## Risks

- **Timers** behave differently, as above.
- **Spotify** needs the new site's address added, and connecting the telly
  again.
- **Everyone's links** keep working only if quizzmass.com moves; the old
  onrender.com address stops when Render is switched off.
- **Effort:** several sessions of work. It is a rebuild of the server, not a
  copy.
