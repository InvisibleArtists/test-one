/* Tips and tricks: one list, used by the How to play page, the telly's
   lobby and the phones' waiting screen. Plain text only. */
(function () {
  "use strict";

  var sections = [
    { id: "start", icon: "qr", title: "Getting in", lead: "You only sign in once on each phone.", tips: [
      ["First time", "Open quizzmass.com, tap your name and choose a PIN. That phone stays signed in."],
      ["Any other phone", "Tap your name and type the same PIN."],
      ["Another phone or a laptop", "On a device that is already signed in, tap Open on my phone and scan the code it shows. The code lasts three minutes."],
      ["Signing the telly in", "Open quizzmass.com on the laptop plugged into the telly, scan the code on its home page with your signed-in phone, and say yes."],
      ["Forgotten your PIN?", "Tell the organiser. They tap Reset PIN beside your name on Everyone’s codes, and you choose a new one."],
      ["Signed out by mistake?", "Tap your name and type your PIN again."]
    ] },
    { id: "write", icon: "pencil", title: "Writing your quiz", lead: "Everyone writes their own rounds. Nobody else can see them.", tips: [
      ["Where", "On the home page, tap Write your quiz. Make a round, pick how it plays, then add questions."],
      ["Create it for me", "Short of time? Tap Create it for me, pick a subject, and Quizzmass writes a round or a whole quiz. Change anything afterwards."],
      ["From a playlist", "In Create it for me, paste a YouTube playlist, or songs copied from Spotify, to make a What song is this? round. In the Spotify app on a computer, select the songs, copy, and paste. Anyone can do it."],
      ["It saves by itself", "Wait for Saved to show before you close the page."],
      ["How much to write", "Eight to ten questions make a good round. Two or three rounds is plenty for one host."],
      ["Mix the styles", "Follow a multiple choice round with buzzers or a timeline, so the evening changes pace."],
      ["Photos", "Add them from your phone’s camera roll. Slow reveal is made for family photos: tap the spot it starts zoomed in on."],
      ["What happens next?", "Upload a short video, or paste a YouTube or TikTok link. Two seconds play, it freezes, everyone picks, then it plays on. For Instagram or LinkedIn, save the video and upload it."],
      ["Famous faces", "In a photo round, Find a photo suggests famous people and fetches a free picture from Wikipedia, with its credit."],
      ["Keep a copy", "Under your list of rounds, Download a backup saves everything in one file. Restore from a backup puts it back."],
      ["Try it first", "Host a game on your own and tap Add pretend players in the lobby. They answer by themselves, so you can play your round right through before the family is in the room."]
    ] },
    { id: "host", icon: "tv", title: "Hosting on the telly", lead: "The telly shows the game. Your phone runs it.", tips: [
      ["Wake it up", "Open quizzmass.com a minute before you start. The site goes to sleep when nobody is using it."],
      ["Set up", "On the laptop plugged into the telly, tap Host a quiz, pick what to play and tap Open the doors. Then start a round from the lobby."],
      ["While you wait", "Start noughts and crosses from the lobby. The telly shows a QR code, and the first two people to tap Play take each other on. You keep only three marks each, and three in a row wins. It scores no points."],
      ["Nothing twice in a day", "No question is asked twice in 24 hours, in any round, yours included. A round with nothing new left says All asked today. Only a round you wrote can be repeated, on purpose."],
      ["What have we played?", "Each round has a badge. A green tick is played, yellow is ended early, a clock is played in an earlier game today, and an empty ring is still to do."],
      ["Double points", "You choose which round is worth double. Tick the switch above the rounds on your remote, then start it. It counts for everyone and switches itself off afterwards. End the round early and you get it back."],
      ["Wrong answers count", "Tick the switch on your remote and each wrong answer in the next round costs 500 points. It is the only time anyone loses points, and it switches itself off afterwards."],
      ["Last place picks", "When a round ends, whoever is last sees the rounds still to play on their phone and taps the next one. You can still start one yourself."],
      ["Christmas Invaders", "Start it from the lobby or between rounds. The first two to tap Play each steer a sleigh from their phone and throw snowballs. Everyone can watch on the telly or their own phone. It scores no quiz points."],
      ["Hand over host", "Between rounds, open Hand over host on your remote and pick a player. They get the remote, you join as a player, and everyone keeps their points."],
      ["Most Niche Wins", "Everyone has 45 seconds to type the most obscure answer they can. The answers go up without names, and the host picks the winner."],
      ["Mark a round yourself", "Press and hold a round, on the telly or your remote, to mark it played or to do."],
      ["What Do You Meme?", "Famous short clips from YouTube. Each freezes after a second or two: pick what happens next, or what they say next, then watch it play on."],
      ["Would You Rather", "Two daft choices and no right answer. Pick one on your phone: you score 500 if you side with most of the room."],
      ["Who Am I?", "One player stands with their back to the telly and asks yes or no questions to work out who they are. Eight names a turn, 30 seconds each. The host taps Got it or Pass."],
      ["Streaks", "Get 12 right in a row and everyone sees a celebration: it starts 3 seconds after the answer and lasts 5. A wrong answer, or none, sets you back to zero."],
      ["Pause", "Tap Pause at the top of the telly, or Pause the game on your remote. The clock and the music stop, the question is covered and nobody can answer. Carry on picks up where you left off."],
      ["Finish the game", "Tap Finish the game when you have played enough. That gives out the league points: 5 for first, 3 for second, 2 for third and 1 for taking part."],
      ["Nobody wants to host?", "Tap Let QuizzBot-Tom host. He picks three rounds, doubles the points in the last one, shows the answers and gives out the league points, and everyone plays."],
      ["Your phone is the remote", "Scan the code in the lobby with your own phone. It shows you the answers and has the buttons, so you can host from the sofa."],
      ["Fill the telly", "Tap Full screen at the top of the host page, or press F11. Esc brings the browser back."],
      ["No sound?", "Click once anywhere on the telly’s page. Browsers keep quiet until somebody has clicked."],
      ["Pick the pace", "Relaxed gives 35 seconds a question, Normal 25 and Quick fire 15."],
      ["If the site restarts mid-game", "The game is lost but nothing else is. Open the doors again and everyone rejoins."]
    ] },
    { id: "play", icon: "phone", title: "Playing along", lead: "Your phone is your answer pad. Keep your eyes on the telly.", tips: [
      ["No host, no telly", "Tap Play QuizzBot-Tom on the home page. The questions come up on your phone, friends join with the PIN, and you can add computer players to beat."],
      ["The league", "Every finished game gives 5 points for first, 3 for second, 2 for third and 1 for taking part. The table is on the home page."],
      ["Joining", "Scan the code on the telly, or tap the game on your home page."],
      ["Speed counts", "A right answer scores 500, plus up to 500 more the faster you were."],
      ["One go", "Your first tap is your answer, so read all four before you press."],
      ["Dropped out?", "Open quizzmass.com again and tap the game. You are put back in with your score."],
      ["Keep the page open", "If your phone locks, unlock it and the game catches up by itself."]
    ] },
    { id: "buzz", icon: "buzzer", title: "Buzzers", lead: "First to buzz says the answer out loud.", tips: [
      ["Real buzzers", "Quizzmass cannot hear them, so the host taps who buzzed first on the remote."],
      ["Phones", "Choose Phones when you open the doors and everyone gets a big BUZZ button."],
      ["Wrong answers", "A wrong answer locks you out of that question. Everyone else can still buzz."],
      ["Beat the intro", "The first second plays by itself after the count-in. Every time the host plays more, it is worth less: 1000, 800, 600, 400, then 200."],
      ["Slow reveal", "The photo clears over about half a minute and the points fall from 1000 to 300. Buzz when you are sure, not before."]
    ] },
    { id: "timeline", icon: "timeline", title: "Timeline", lead: "When did it come out? Build your own line of years.", tips: [
      ["How it plays", "Everyone starts with one year. Each card is a song or a film, and you tap the gap on your line where it belongs."],
      ["Right gap", "The card joins your line. Wrong gap and it is gone."],
      ["Longer lines score more", "A right card scores 500, plus speed, plus 100 for every card already on your line."],
      ["Same year?", "A card from the same year as one on your line fits on either side of it."],
      ["With Spotify", "Songs play without their name, so you have to place them by ear. Without Spotify, the name is shown on the telly."],
      ["Write your own", "Choose Timeline in the editor and give each card its year. Family events work well: holidays, house moves, first cars."]
    ] },
    { id: "cards", icon: "timeline", title: "The card game", lead: "Timeline in turns. Win cards, and the first to five takes the round.", tips: [
      ["Taking turns", "Each card is one player’s to place. The telly says whose turn it is, and only their phone has the gaps to tap."],
      ["Win the card", "Put it in the right place on your line and the card is yours. It shows on your phone under Your cards."],
      ["Call it", "Once a card is down, everyone else taps Right or Wrong before the year is shown. A good call scores 150. A bad one costs nothing."],
      ["First to five", "The first player with five cards wins the round and 1000 points. If the deck runs out, whoever has most cards wins."],
      ["Two decks", "The Card Game: Films needs no Spotify. The Card Game: Songs plays each record unnamed when the telly has Spotify."],
      ["Your own deck", "In the editor, choose Timeline and tick Play as a card game. Twenty cards or more makes a good game."]
    ] },
    { id: "party", icon: "dice", title: "Party games", lead: "Less quiz, more game. Most need no writing at all.", tips: [
      ["Emojis", "A film or a song told in little pictures on the telly. Four answers, tap the right one."],
      ["Closest wins", "Nobody knows the number, so type your best guess. The nearest scores 1000, the next 600, the next 300, and spot on adds 250."],
      ["Most likely to", "No right answer. Vote for someone in the room, the host included, and score 500 if the room agrees with you."],
      ["Bluff", "Write a fake answer, then pick the real one out of everyone’s fakes. 1000 for spotting it, and 500 for each person your fake takes in."],
      ["Charades", "One phone shows what to act. No talking! The host taps who shouts it first, and they and the actor score the same."],
      ["Double or nothing", "You see the subject and stake your points before the question. Right wins your stake, wrong loses it. You cannot go below nothing."],
      ["Guess your Secret Santa", "It joins the Christmas game once the names are drawn. 1000 if you are right. The whole draw only goes on the telly if the host chooses to show it."],
      ["Write your own", "Each of these, bar the Secret Santa one, is a style in the editor. Family in-jokes make the best bluffs and charades."]
    ] },
    { id: "teams", icon: "people", title: "Top answers", lead: "Two teams, one board, three strikes.", tips: [
      ["Teams", "Everyone is put into Team Holly or Team Ivy. The host can move people or shuffle before the first board."],
      ["Stealing", "Three strikes and the other team gets one guess to steal the bank."],
      ["Write your own", "Type three to eight answers and tap Fill in the points for me."]
    ] },
    { id: "music", icon: "note", title: "Music", lead: "Song clips play from one Spotify Premium account, on the telly’s laptop.", tips: [
      ["Your own background music", "On the telly, open Settings and paste a Spotify playlist under Background music. It plays between songs and behind the quiet rounds."],
      ["The jukebox", "In the lobby and between rounds, tap Jukebox on your phone to queue songs for the telly. Everyone shares one queue."],
      ["Adding a song", "Search Spotify if the telly is connected to it, or paste a YouTube link or playlist. YouTube clips show their video on the telly."],
      ["Pause and skip", "Anyone can pause or skip from their phone. You can remove your own songs; the host can remove any."],
      ["Connect once", "On the telly’s laptop, tap Settings on the home page or the host screen, then Connect Spotify. It stays connected in that browser."],
      ["It starts by itself", "Song clips, Name That Tune and the film songs play as soon as the question comes up. The buttons are for hearing them again."],
      ["No Spotify?", "Name That Tune falls back to the telly’s own piano. The other music rounds need Spotify."],
      ["Test the sound", "In Settings, Test the sound plays a few seconds from Spotify or YouTube, so you know both work."],
      ["Test one clip", "Play a single song before the family sits down."],
      ["Background music", "The telly plays its own easy-listening tunes in the lobby and all through the rounds, turned down for questions and silent when there is a song or video to hear."],
      ["It knows when to stop", "It goes quiet by itself for song clips, tunes, lyrics and videos."],
      ["Turn it off or skip", "Use Music, Next tune and the volume slider at the top of the telly, or the music buttons on the host remote."],
      ["Free to play", "The tunes were written for Quizzmass and belong to nobody, so there is nothing to pay or sign up for."]
    ] },
    { id: "wait", icon: "grid", title: "While you wait", lead: "Noughts and crosses, phone against phone.", tips: [
      ["How", "In the lobby and between rounds, tap Play on your phone. Two people pair off and the telly shows the game."],
      ["Three marks only", "Placing a fourth removes your oldest, which is shown faded first. Nobody can draw."],
      ["Just for fun", "Wins are counted for the evening, but they do not change quiz scores."]
    ] },
    { id: "santa", icon: "gift", title: "Secret Santa and reminders", lead: "The draw is private. Even the organiser cannot see who has whom.", tips: [
      ["Unwrap yours", "Tap Secret Santa on the home page, then Unwrap it. Only you are shown your match."],
      ["Countdown", "Your home page lists what you still have to do. Tick things off as you go."],
      ["Calendar alerts", "Tap Add reminders to my calendar and pick Google, Apple or Outlook. Your phone then nudges you before quiz night and before presents."]
    ] },
    { id: "help", icon: "lifebuoy", title: "If something goes wrong", lead: "Most things are fixed by opening the page again.", tips: [
      ["The site takes ages to open", "It was asleep. Give it a minute and it wakes up."],
      ["My phone is stuck", "Close the page and open quizzmass.com again. You keep your place and your score."],
      ["The telly is silent", "Click once on the telly’s page, then play the clip again. If it is still quiet, open Settings and test Spotify and YouTube."],
      ["The game has vanished", "The site restarted. The host opens the doors again and everyone rejoins. Quizzes and the Secret Santa draw are safe."],
      ["The wrong person is signed in", "At the bottom of the home page, tap Sign out of this device, then sign in as yourself."]
    ] }
  ];

  // One-liners that take turns on the telly's lobby.
  var telly = [
    "Bluff: your fake scores 500 for every person it takes in.",
    "Closest wins: nobody knows the answer, so any guess beats no guess.",
    "Host: scan the code with your own phone and it becomes the remote, with the answers on it.",
    "A right answer scores 500, plus up to 500 more for speed.",
    "No sound? Click once anywhere on this page.",
    "Had enough of this tune? Host: tap Next tune on your phone.",
    "While you wait, tap Play on your phone for noughts and crosses.",
    "In a timeline round, the longer your line, the more each card is worth.",
    "Buzzer rounds: a wrong answer locks you out of that question.",
    "Dropped out? Open quizzmass.com again and tap the game. Your score is kept.",
    "Beat the intro: the less of the song you need, the more you score.",
    "Read all four answers first. Your first tap is the one that counts."
  ];

  // And on the phones while they wait for a round.
  var phone = [
    "Charades: if it is your turn, only your phone shows what to act.",
    "Double or nothing: you never go below nothing, so the last place can afford to be brave.",
    "Speed counts: a right answer scores 500, plus up to 500 more the faster you are.",
    "Your first tap is your answer, so read all four before you press.",
    "If your phone locks, just unlock it. The game catches up by itself.",
    "Buzzer rounds: a wrong answer locks you out of that question.",
    "Timeline rounds: a card from the same year as one on your line fits on either side.",
    "Lost the page? Open quizzmass.com and tap the game. Your score is kept.",
    "In noughts and crosses you only have three marks. Your oldest goes when you place a fourth."
  ];

  var EVERY = 9000;
  function now(list) { return list[Math.floor(Date.now() / EVERY) % list.length]; }

  // Any element marked data-tips="telly" or data-tips="phone" shows the tip
  // whose turn it is. Pages redraw often, so this goes by the clock.
  function paint() {
    var marked = document.querySelectorAll("[data-tips]");
    for (var i = 0; i < marked.length; i++) {
      var list = marked[i].getAttribute("data-tips") === "telly" ? telly : phone;
      var text = now(list);
      if (marked[i].textContent !== text) marked[i].textContent = text;
    }
  }
  if (typeof document !== "undefined") setInterval(paint, 1000);

  var api = { sections: sections, telly: telly, phone: phone, paint: paint, EVERY: EVERY };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else window.QMTips = api;
}());
