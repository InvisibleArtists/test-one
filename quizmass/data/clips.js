// Christmas Film Clips: a few seconds of each film, played from the official
// upload on YouTube, in YouTube's own player. `start` and `end` are seconds,
// chosen to miss title cards and the adverts some clips finish on.

const Q = 'Which Christmas film is this?';
const clip = (id, start, end, a, c, note) => ({ q: Q, video: { id, start, end }, a, c, note });

module.exports = {
  rounds: [{
    id: 'christmas-film-clips',
    name: 'Christmas Film Clips',
    kind: 'video',
    topic: 'film',
    blurb: 'A scene from YouTube. Name the film. No account needed.',
    questions: [
      clip('S7OWoc-j8qQ', 30, 48, ['Jingle All the Way', 'Home Alone', 'The Santa Clause', 'Deck the Halls'], 1, 'Harry and Marv against Kevin, 1990.'),
      clip('0mGmEE20CR0', 92, 110, ['The Grinch', 'Elf', 'Krampus', 'Fred Claus'], 0, 'Jim Carrey in How the Grinch Stole Christmas, 2000.'),
      clip('ib3Hn188Jwc', 32, 52, ['Arthur Christmas', 'Klaus', 'The Polar Express', 'A Christmas Carol'], 2, 'Tom Hanks plays the conductor, and several others, 2004.'),
      clip('bcmz8T454cQ', 40, 58, ['Fred Claus', 'The Santa Clause', 'Four Christmases', 'Elf'], 3, 'Will Ferrell as Buddy, 2003.'),
      clip('YudlSSKzb4M', 55, 73, ['Christmas with the Kranks', 'National Lampoon’s Christmas Vacation', 'Deck the Halls', 'Jingle All the Way'], 1, 'Chevy Chase as Clark Griswold, 1989.'),
      clip('uDQVRxRlGdQ', 120, 140, ['It’s a Wonderful Life', 'Miracle on 34th Street', 'White Christmas', 'Scrooge'], 0, 'James Stewart as George Bailey, 1946.'),
      clip('oLUmNV0tmMo', 48, 66, ['The Polar Express', 'The Grinch', 'Arthur Christmas', 'Rise of the Guardians'], 2, 'Made by Aardman with Sony, 2011.'),
      clip('taE3PwurhYM', 36, 52, ['Klaus', 'The Snowman', 'Arthur Christmas', 'The Nightmare Before Christmas'], 0, 'The first original animated film from Netflix, 2019.'),
      clip('6DaaTsSQktk', 32, 48, ['Love Actually', 'The Holiday', 'Last Christmas', 'Nativity!'], 3, 'Martin Freeman as Mr Maddens, 2009.'),
      clip('pNo-Q0IDJi0', 26, 42, ['Scrooged', 'The Muppet Christmas Carol', 'A Christmas Story', 'Oliver!'], 1, 'Michael Caine as Scrooge, 1992.'),
      clip('BmT9Ar41Kn4', 66, 84, ['The Holiday', 'Bridget Jones’s Diary', 'Love Actually', 'Last Christmas'], 2, 'Keira Knightley and Andrew Lincoln, 2003.'),
      clip('jagJeaLXRRQ', 36, 54, ['Holiday Inn', 'It’s a Wonderful Life', 'The Bishop’s Wife', 'Miracle on 34th Street'], 3, 'Santa goes to court, 1947.')
    ]
  }]
};
