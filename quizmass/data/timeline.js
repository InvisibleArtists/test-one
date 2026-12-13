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
    },
    // The card games. One player's turn at a time, the rest call it right or
    // wrong, and the first to five cards wins. Big decks, so six can play.
    {
      id: 'cards-songs',
      name: 'The Card Game: Songs',
      kind: 'timeline',
      topic: 'music',
      cards: true,
      target: 5,
      blurb: 'Take turns. Put the record in the right place on your line of years and you keep the card. First to five cards wins.',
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
        record('...Baby One More Time', 'Britney Spears', 1998),
        record('Jailhouse Rock', 'Elvis Presley', 1957),
        record('(I Can’t Get No) Satisfaction', 'The Rolling Stones', 1965),
        record('Good Vibrations', 'The Beach Boys', 1966),
        record('Respect', 'Aretha Franklin', 1967),
        record('(Sittin’ On) The Dock of the Bay', 'Otis Redding', 1968),
        record('Space Oddity', 'David Bowie', 1969),
        record('Bridge Over Troubled Water', 'Simon and Garfunkel', 1970),
        record('Imagine', 'John Lennon', 1971),
        record('Superstition', 'Stevie Wonder', 1972),
        record('Don’t Go Breaking My Heart', 'Elton John and Kiki Dee', 1976),
        record('I Will Survive', 'Gloria Gaynor', 1978),
        record('Don’t You Want Me', 'The Human League', 1981),
        record('Eye of the Tiger', 'Survivor', 1982),
        record('Livin’ on a Prayer', 'Bon Jovi', 1986),
        record('Never Gonna Give You Up', 'Rick Astley', 1987),
        record('Nothing Compares 2 U', 'Sinéad O’Connor', 1990),
        record('Smells Like Teen Spirit', 'Nirvana', 1991),
        record('I Will Always Love You', 'Whitney Houston', 1992),
        record('Wonderwall', 'Oasis', 1995),
        record('Angels', 'Robbie Williams', 1997),
        record('Hips Don’t Lie', 'Shakira', 2006),
        record('Viva la Vida', 'Coldplay', 2008),
        record('I Gotta Feeling', 'The Black Eyed Peas', 2009),
        record('Someone Like You', 'Adele', 2011),
        record('Happy', 'Pharrell Williams', 2013),
        record('Shape of You', 'Ed Sheeran', 2017),
        record('Blinding Lights', 'The Weeknd', 2019),
        record('Flowers', 'Miley Cyrus', 2023)
      ]
    },
    {
      id: 'cards-films',
      name: 'The Card Game: Films',
      kind: 'timeline',
      topic: 'film',
      cards: true,
      target: 5,
      blurb: 'Take turns. Put the film in the right place on your line of years and you keep the card. First to five cards wins. No Spotify needed.',
      questions: [
        card('Snow White and the Seven Dwarfs', 1937),
        card('The Wizard of Oz', 1939),
        card('Casablanca', 1942),
        card('It’s a Wonderful Life', 1946),
        card('Singin’ in the Rain', 1952),
        card('Psycho', 1960),
        card('Dr. No', 1962, 'The first James Bond film.'),
        card('Mary Poppins', 1964),
        card('The Sound of Music', 1965),
        card('The Jungle Book', 1967),
        card('Chitty Chitty Bang Bang', 1968),
        card('The Godfather', 1972),
        card('Jaws', 1975),
        card('Rocky', 1976),
        card('Star Wars', 1977),
        card('Grease', 1978),
        card('Alien', 1979),
        card('E.T. the Extra-Terrestrial', 1982),
        card('Ghostbusters', 1984),
        card('Back to the Future', 1985),
        card('Top Gun', 1986),
        card('Dirty Dancing', 1987),
        card('Die Hard', 1988),
        card('Home Alone', 1990),
        card('Jurassic Park', 1993),
        card('The Lion King', 1994),
        card('Toy Story', 1995),
        card('Titanic', 1997),
        card('The Matrix', 1999),
        card('Gladiator', 2000),
        card('Shrek', 2001),
        card('Elf', 2003),
        card('Mamma Mia!', 2008),
        card('Avatar', 2009),
        card('Inception', 2010),
        card('Skyfall', 2012),
        card('Frozen', 2013),
        card('Paddington', 2014),
        card('The Greatest Showman', 2017),
        card('Barbie', 2023)
      ]
    }
  ]
};
