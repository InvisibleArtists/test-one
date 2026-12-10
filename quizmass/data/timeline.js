// Built-in timeline rounds. Everyone has their own line of years, and each
// card has to be slotted into the right place on it: before, after or in
// between the years already there.
//
// The cards are in a jumbled order on purpose. A record's year is the year
// it first came out, and a film's is the year it was first shown.

const card = (q, year, note) => {
  const c = { q, year, a: [String(year)], c: 0 };
  if (note) c.note = note;
  return c;
};
// A record plays from Spotify when the telly is connected, starting a
// little way in. Without Spotify the telly shows its name instead.
const record = (title, artist, year, note) => Object.assign(card(title + ', ' + artist, year, note), {
  song: { title, artist, start: 30 }
});

module.exports = {
  rounds: [
    {
      id: 'timeline-christmas-hits',
      name: 'Christmas Hits: When Was That?',
      kind: 'timeline',
      topic: 'music',
      blurb: 'Hear a Christmas record and slot it into your own line of years. Every card you land makes the next one harder.',
      questions: [
        record('Last Christmas', 'Wham!', 1984),
        record('White Christmas', 'Bing Crosby', 1942, 'The best-selling single of all time.'),
        record('All I Want for Christmas Is You', 'Mariah Carey', 1994),
        record('Merry Xmas Everybody', 'Slade', 1973),
        record('Santa Tell Me', 'Ariana Grande', 2014),
        record('Rockin’ Around the Christmas Tree', 'Brenda Lee', 1958, 'She was 13 when she recorded it.'),
        record('Fairytale of New York', 'The Pogues and Kirsty MacColl', 1987),
        record('Feliz Navidad', 'José Feliciano', 1970),
        record('Merry Christmas', 'Ed Sheeran and Elton John', 2021),
        record('It’s the Most Wonderful Time of the Year', 'Andy Williams', 1963),
        record('Wonderful Christmastime', 'Paul McCartney', 1979),
        record('Jingle Bell Rock', 'Bobby Helms', 1957)
      ]
    },
    {
      id: 'timeline-pop',
      name: 'Pop Through the Years',
      kind: 'timeline',
      topic: 'music',
      blurb: 'Sixty years of hits, in no order at all. Slot each one into your own line of years.',
      questions: [
        record('Wannabe', 'Spice Girls', 1996),
        record('Bohemian Rhapsody', 'Queen', 1975),
        record('Uptown Funk', 'Mark Ronson and Bruno Mars', 2014),
        record('I Want to Hold Your Hand', 'The Beatles', 1963),
        record('Like a Prayer', 'Madonna', 1989),
        record('Crazy in Love', 'Beyoncé', 2003),
        record('Stayin’ Alive', 'Bee Gees', 1977),
        record('As It Was', 'Harry Styles', 2022),
        record('Girls Just Want to Have Fun', 'Cyndi Lauper', 1983),
        record('Umbrella', 'Rihanna', 2007),
        record('Waterloo', 'ABBA', 1974, 'It won Eurovision that year.'),
        record('...Baby One More Time', 'Britney Spears', 1998)
      ]
    },
    {
      id: 'timeline-christmas-films',
      name: 'Christmas Films: When Was That?',
      kind: 'timeline',
      topic: 'film',
      blurb: 'When did it first come out? Slot each film into your own line of years. No Spotify needed.',
      questions: [
        card('Home Alone', 1990),
        card('It’s a Wonderful Life', 1946),
        card('Elf', 2003),
        card('The Snowman', 1982, 'It first went out on Channel 4 on Boxing Day.'),
        card('Frozen', 2013),
        card('Die Hard', 1988, 'Yes, it is a Christmas film.'),
        card('Miracle on 34th Street, the original', 1947),
        card('The Muppet Christmas Carol', 1992),
        card('Love Actually', 2003),
        card('Gremlins', 1984),
        card('The Polar Express', 2004),
        card('The Nightmare Before Christmas', 1993)
      ]
    }
  ]
};
