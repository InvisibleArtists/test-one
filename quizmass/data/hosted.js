// Built-in rounds the host runs by hand: buzzer rounds, where the answer is
// shouted out, and top-answers boards, played in two teams. Only the host's
// phone (the host remote) is ever sent these answers before they are out.
//
// The points on the boards are Quizzmass's own guesses at how popular each
// answer is. Nobody was surveyed.

const buzz = (q, answer, note) => ({ q, a: [answer], c: 0, note });
// Beat the intro, on the piano: the tune is played a few notes at a time.
const carol = (tune, answer, note) => ({ q: 'Beat the intro', a: [answer], c: 0, note, tune });
// Beat the intro, from Spotify: the record itself, a second at a time.
const intro = (title, artist, uri, note) => {
  const song = { title, artist, start: 0 };
  if (uri) song.uri = 'spotify:track:' + uri;
  return { q: 'Beat the intro', a: [title + ' by ' + artist], c: 0, note, song };
};
// A melody as "note beats" pairs, e.g. "G4 1 A4 .5".
const melody = (tempo, text) => {
  const parts = text.trim().split(/\s+/), notes = [];
  for (let i = 0; i < parts.length; i += 2) notes.push([parts[i], Number(parts[i + 1])]);
  return { tempo, notes };
};
const board = (q, rows) => ({ q, board: rows.map((r) => ({ t: r[0], p: r[1] })) });

module.exports = {
  // Carols, for beat the intro. All old enough to be anybody's to play.
  tunes: {
    'carol-jingle': melody(190, 'D4 1 B4 1 A4 1 G4 1 D4 3 D4 .5 D4 .5 D4 1 B4 1 A4 1 G4 1 E4 4 E4 1 C5 1 B4 1 A4 1 F#4 4 D5 1 D5 1 C5 1 A4 1 B4 4'),
    'carol-silent': melody(96, 'G4 1.5 A4 .5 G4 1 E4 3 G4 1.5 A4 .5 G4 1 E4 3 D5 2 D5 1 B4 3 C5 2 C5 1 G4 3'),
    'carol-deck': melody(150, 'C5 1.5 A#4 .5 A4 1 G4 1 F4 1 G4 1 A4 1 F4 1 G4 .5 A4 .5 A#4 .5 G4 .5 A4 1.5 G4 .5 F4 1 E4 1 F4 2'),
    'carol-wish': melody(150, 'D4 1 G4 1 G4 .5 A4 .5 G4 .5 F#4 .5 E4 1 E4 1 E4 1 A4 1 A4 .5 B4 .5 A4 .5 G4 .5 F#4 1 D4 1 D4 1 B4 1 B4 .5 C5 .5 B4 .5 A4 .5 G4 1 E4 1 D4 .5 D4 .5 E4 1 A4 1 F#4 1 G4 2'),
    'carol-joy': melody(104, 'D5 1 C#5 .75 B4 .25 A4 1.5 G4 .5 F#4 1 E4 1 D4 1.5 A4 .5 B4 1.5 B4 .5 C#5 1.5 C#5 .5 D5 2'),
    'carol-wenceslas': melody(132, 'G4 1 G4 1 G4 1 A4 1 G4 1 G4 1 D4 2 E4 1 D4 1 E4 1 F#4 1 G4 2 G4 2'),
    'carol-hark': melody(126, 'D4 1 G4 1 G4 1.5 F#4 .5 G4 1 B4 1 B4 1 A4 1 D5 1 D5 1 D5 1.5 C5 .5 B4 1 A4 1 B4 2'),
    'carol-godrest': melody(138, 'E4 1 E4 1 B4 1 B4 1 A4 1 G4 1 F#4 1 E4 1 D4 1 E4 1 F#4 1 G4 1 A4 1 B4 3'),
    'carol-noel': melody(112, 'F#4 .5 E4 .5 D4 1.5 E4 .5 F#4 .5 G4 .5 A4 2 B4 .5 C#5 .5 D5 1 C#5 1 B4 1 A4 2 B4 .5 C#5 .5 D5 1 C#5 1 B4 1 A4 1 B4 1 C#5 1 D5 1 A4 1 G4 1 F#4 2'),
    'carol-faithful': melody(116, 'G4 1 G4 2 D4 1 G4 1 A4 2 D4 2 B4 1 A4 1 B4 1 C5 1 B4 2 A4 1 G4 1 G4 2 F#4 1 E4 1 F#4 1 G4 1 A4 1 B4 1 F#4 2 E4 1.5 D4 .5 D4 3')
  },
  rounds: [
    {
      id: 'beat-the-intro-carols',
      name: 'Beat the Intro: Carols',
      kind: 'intro',
      topic: 'music',
      blurb: 'A carol on the piano, a few notes at a time. The fewer you need, the more it is worth. No Spotify needed.',
      questions: [
        carol('carol-hark', 'Hark! The Herald Angels Sing'),
        carol('carol-wenceslas', 'Good King Wenceslas'),
        carol('carol-jingle', 'Jingle Bells', 'The verse, not the chorus: “Dashing through the snow”.'),
        carol('carol-godrest', 'God Rest Ye Merry, Gentlemen'),
        carol('carol-deck', 'Deck the Halls'),
        carol('carol-noel', 'The First Noel'),
        carol('carol-joy', 'Joy to the World', 'It starts by walking straight down a scale.'),
        carol('carol-faithful', 'O Come, All Ye Faithful'),
        carol('carol-wish', 'We Wish You a Merry Christmas'),
        carol('carol-silent', 'Silent Night')
      ]
    },
    {
      id: 'beat-the-intro-hits',
      name: 'Beat the Intro: Christmas Hits',
      kind: 'intro',
      topic: 'music',
      blurb: 'The records themselves, from Spotify. One second, then two, then four. Buzz early for more points.',
      questions: [
        intro('Last Christmas', 'Wham!', '2FRnf9qhLbvw8fu4IBXx78', '1984. Kept off number one by Band Aid, and finally got there in 2021.'),
        intro('Merry Xmas Everybody', 'Slade', '0UZeOAlO2Wm6LIq8uhf05l', 'Christmas number one in 1973.'),
        intro('All I Want for Christmas Is You', 'Mariah Carey', '0bYg9bo50gSsH3LtXe2SQn', '1994.'),
        intro('Driving Home for Christmas', 'Chris Rea', '3Z3QhZAZpqwZa1phsbQ3JZ'),
        intro('Fairytale of New York', 'The Pogues', '3VTNVsTTu05dmTsVFrmGpK', 'With Kirsty MacColl, 1987.'),
        intro('I Wish It Could Be Christmas Everyday', 'Wizzard', '1mH6tZC6iXIHPI6EixCwxw', '1973, the same Christmas as Slade.'),
        intro('Rockin’ Around the Christmas Tree', 'Brenda Lee', '7cDBOt1wvj8kT6QnPcTg3L', 'She was 13 when she recorded it.'),
        intro('Merry Christmas Everyone', 'Shakin’ Stevens', '2TE4xW3ImvpltVU0cPcKUn', 'Christmas number one in 1985.'),
        intro('Stay Another Day', 'East 17', '4wYCe9tSmUolNU4WmJKbZy', 'Christmas number one in 1994.'),
        intro('Wonderful Christmastime', 'Paul McCartney', '', '1979.')
      ]
    },
    {
      id: 'fingers-on-buzzers',
      name: 'Fingers on Buzzers',
      kind: 'buzz',
      topic: 'mixed',
      blurb: 'Christmas questions. Buzz in and shout the answer. Get it wrong and you are out of that one.',
      questions: [
        buzz('In “The Twelve Days of Christmas”, what does my true love send on the fifth day?', 'Five gold rings', 'Golden rings is fine too.'),
        buzz('Which reindeer is named first in “’Twas the Night Before Christmas”?', 'Dasher', '“Now, Dasher! now, Dancer! now, Prancer and Vixen!”'),
        buzz('What is the name of the Grinch’s dog?', 'Max'),
        buzz('What colour are the berries on mistletoe?', 'White'),
        buzz('Which city has sent London the Trafalgar Square Christmas tree every year since 1947?', 'Oslo', 'A thank-you from Norway for Britain’s help in the Second World War.'),
        buzz('In “Home Alone”, what is the first name of the boy left behind?', 'Kevin', 'Kevin McCallister.'),
        buzz('Which Charles Dickens story has Ebenezer Scrooge in it?', 'A Christmas Carol'),
        buzz('Counting Jacob Marley, how many ghosts visit Scrooge?', 'Four', 'Marley, then Christmas Past, Present and Yet to Come.'),
        buzz('Which country started the tradition of the decorated Christmas tree?', 'Germany'),
        buzz('What is traditionally hidden inside a Christmas pudding?', 'A coin', 'A silver sixpence, once upon a time.')
      ]
    },
    {
      id: 'quick-on-the-buzzer',
      name: 'Quick on the Buzzer',
      kind: 'buzz',
      topic: 'mixed',
      blurb: 'General knowledge, on the buzzers. First to shout the right answer takes the points.',
      questions: [
        buzz('What is the capital of Australia?', 'Canberra', 'Not Sydney.'),
        buzz('How many strings does a violin have?', 'Four'),
        buzz('Which planet is known as the Red Planet?', 'Mars'),
        buzz('What is the chemical symbol for gold?', 'Au', 'From the Latin, aurum.'),
        buzz('Who painted the Mona Lisa?', 'Leonardo da Vinci'),
        buzz('Which is the largest ocean on Earth?', 'The Pacific'),
        buzz('Which is the longest river in the United Kingdom?', 'The Severn', 'About 220 miles, just ahead of the Thames.'),
        buzz('In which year did the Titanic sink?', '1912'),
        buzz('What is the hardest natural substance?', 'Diamond'),
        buzz('How many players does a football team have on the pitch?', 'Eleven')
      ]
    },
    {
      id: 'top-answers',
      name: 'Name Something Christmassy',
      kind: 'survey',
      topic: 'mixed',
      blurb: 'Two teams and a board of top answers. Three strikes and the other team can steal. The points are Quizzmass’s own guesses, not a real survey.',
      questions: [
        board('Name something you find in a Christmas cracker', [
          ['A paper hat', 38], ['A joke', 29], ['A small toy', 16], ['The snap', 9], ['Nail clippers', 5], ['A riddle or a fact', 3]]),
        board('Name something people leave out for Father Christmas', [
          ['A mince pie', 34], ['A carrot for the reindeer', 24], ['A glass of milk', 16], ['Sherry or whisky', 14], ['Biscuits', 8], ['A letter', 4]]),
        board('Name something on the Christmas dinner plate', [
          ['Turkey', 30], ['Roast potatoes', 22], ['Sprouts', 16], ['Pigs in blankets', 14], ['Stuffing', 8], ['Gravy', 5], ['Parsnips', 3], ['Cranberry sauce', 2]]),
        board('Name a film that is on the telly every Christmas', [
          ['Home Alone', 24], ['Elf', 20], ['Love Actually', 14], ['The Snowman', 12], ['It’s a Wonderful Life', 10], ['Die Hard', 8], ['The Muppet Christmas Carol', 7], ['The Grinch', 5]]),
        board('Name a reason someone falls asleep on Christmas afternoon', [
          ['Ate too much', 38], ['A drink or two', 24], ['Up early with the children', 16], ['The King’s speech', 10], ['The heating is on full', 7], ['A boring film', 5]]),
        board('Name something families argue about at Christmas', [
          ['Board games', 28], ['What to watch', 22], ['The washing up', 16], ['Politics', 12], ['Whose turn it is to host', 9], ['The cooking', 8], ['The thermostat', 5]])
      ]
    }
  ]
};
