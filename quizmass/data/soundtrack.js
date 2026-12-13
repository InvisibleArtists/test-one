// The real recordings behind rounds that used to be silent or piano-only.
// The telly plays these through Spotify when it is connected; without it,
// Name That Tune falls back to its piano and the film round to plain questions.
//
// A song with no uri is found by its title and artist when it is first played.
const track = (title, artist, id, start) => {
  const song = { title, artist };
  if (id) song.uri = 'spotify:track:' + id;
  if (start) song.start = start;
  return song;
};

module.exports = {
  // Name That Tune, by the key of its piano tune.
  tunes: {
    starwars: track('Star Wars: Main Title', 'Philharmonic Rock Orchestra', '3j9jPjl8yR7cmSFlP2GGtz'),
    potter: track('Hedwig’s Theme', 'John Williams', '1n8NKQRg8LVHy7oUhUgbFF'),
    indiana: track('Raiders March', 'John Williams', '6QmMCtfu6uHG1TbWHe0H7G'),
    jaws: track('Jaws: Main Title', 'Orchestre Filmharmonique', '54xG29rO2ZcUv1WLhqVudK'),
    mission: track('Mission: Impossible', 'Lalo Schifrin', '5FFTk5Q0aFP85KC2yJpFs0'),
    // The first quarter of a minute is one long low note. Start at the trumpets.
    zarathustra: track('Also sprach Zarathustra: Sunrise', 'Vienna Philharmonic', '5ZdxNpXkctcmHCade9Bkpd', 14),
    bond: track('James Bond Theme', 'John Barry Orchestra', '08UDTYKiVY0Y9zZNnPJzPq')
    // Close Encounters stays on the piano: its five notes are buried deep in the recordings.
  },
  // Ordinary question rounds that play a song while the question is up,
  // by round and then by the right answer.
  rounds: {
    'music-at-the-movies': {
      'Titanic': track('My Heart Will Go On', 'Céline Dion', '33LC84JgLvK2KuW43MfaNq'),
      'Rocky III': track('Eye of the Tiger', 'Survivor', '2KH16WveTQWT6KOG9Rg6e2'),
      'Frozen': track('Let It Go', 'Idina Menzel'),
      'The Bee Gees': track('Stayin’ Alive', 'Bee Gees'),
      'The Breakfast Club': track('Don’t You (Forget About Me)', 'Simple Minds'),
      'The Bodyguard': track('I Will Always Love You', 'Whitney Houston', '4eHbdreAnSOrDDsFfc4Fpm'),
      'Wayne’s World': track('Bohemian Rhapsody', 'Queen', '2JiDi0qAXsPwhPqA2qaKGt'),
      'A Star Is Born': track('Shallow', 'Lady Gaga')
    }
  }
};
