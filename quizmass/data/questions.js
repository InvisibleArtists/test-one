// Quizzmass question bank.
// Shared by the server (scoring) and the host screen (display).
// Players never receive the `c` field: the server scores every answer.

module.exports = {
  "rounds": [
    {
      "id": "first-lines",
      "name": "First Lines",
      "kind": "music",
      "blurb": "Name the song from the line it opens with.",
      "questions": [
        {
          "q": "“Is this the real life? Is this just fantasy?”",
          "a": [
            "Bohemian Rhapsody",
            "Life on Mars?",
            "Space Oddity",
            "Dream On"
          ],
          "c": 0,
          "note": "Queen, 1975."
        },
        {
          "q": "“We’re no strangers to love, you know the rules and so do I”",
          "a": [
            "Take On Me",
            "Never Gonna Give You Up",
            "Together Forever",
            "Tainted Love"
          ],
          "c": 1,
          "note": "Rick Astley, 1987. You have been rickrolled in quiz form."
        },
        {
          "q": "“Just a small town girl, livin’ in a lonely world”",
          "a": [
            "Livin’ on a Prayer",
            "Africa",
            "Don’t Stop Believin’",
            "More Than a Feeling"
          ],
          "c": 2,
          "note": "Journey, 1981."
        },
        {
          "q": "“Young man, there’s no need to feel down”",
          "a": [
            "In the Navy",
            "Macho Man",
            "Y.M.C.A.",
            "Go West"
          ],
          "c": 2,
          "note": "Village People, 1978."
        },
        {
          "q": "“Load up on guns, bring your friends”",
          "a": [
            "Smells Like Teen Spirit",
            "Come As You Are",
            "Basket Case",
            "Song 2"
          ],
          "c": 0,
          "note": "Nirvana, 1991."
        },
        {
          "q": "“I was working as a waitress in a cocktail bar”",
          "a": [
            "Girls Just Want to Have Fun",
            "Don’t You Want Me",
            "Tainted Love",
            "Karma Chameleon"
          ],
          "c": 1,
          "note": "The Human League, 1981. Their only UK Christmas number one."
        },
        {
          "q": "“Oh, life is bigger, it’s bigger than you”",
          "a": [
            "Losing My Religion",
            "Everybody Hurts",
            "Creep",
            "Mr. Jones"
          ],
          "c": 0,
          "note": "R.E.M., 1991."
        },
        {
          "q": "“I’ve got a feeling in my bones, and it’s telling me that we should go”",
          "a": [
            "Shotgun",
            "Budapest",
            "Hold Back the River",
            "Sit Next to Me"
          ],
          "c": 0,
          "note": "George Ezra, 2018."
        }
      ]
    },
    {
      "id": "famous-lines",
      "name": "Famous Lines",
      "kind": "film",
      "blurb": "Name the film the line comes from.",
      "questions": [
        {
          "q": "“Here’s looking at you, kid.”",
          "a": [
            "Gone with the Wind",
            "Casablanca",
            "The Maltese Falcon",
            "Citizen Kane"
          ],
          "c": 1,
          "note": "Bogart to Bergman, 1942."
        },
        {
          "q": "“You’re gonna need a bigger boat.”",
          "a": [
            "The Perfect Storm",
            "Titanic",
            "Jaws",
            "Moby Dick"
          ],
          "c": 2,
          "note": "Roy Scheider, 1975. Largely improvised on set."
        },
        {
          "q": "“I’ll have what she’s having.”",
          "a": [
            "When Harry Met Sally…",
            "Sleepless in Seattle",
            "Notting Hill",
            "Four Weddings and a Funeral"
          ],
          "c": 0,
          "note": "1989. The line is delivered by the director’s mother, Estelle Reiner."
        },
        {
          "q": "“They may take our lives, but they’ll never take our freedom!”",
          "a": [
            "Gladiator",
            "Braveheart",
            "Rob Roy",
            "Spartacus"
          ],
          "c": 1,
          "note": "Mel Gibson, 1995."
        },
        {
          "q": "“Nobody puts Baby in a corner.”",
          "a": [
            "Grease",
            "Footloose",
            "Flashdance",
            "Dirty Dancing"
          ],
          "c": 3,
          "note": "Patrick Swayze, 1987."
        },
        {
          "q": "“To infinity and beyond!”",
          "a": [
            "Wall·E",
            "Toy Story",
            "Monsters, Inc.",
            "Up"
          ],
          "c": 1,
          "note": "Buzz Lightyear, 1995."
        },
        {
          "q": "“I’m going to make him an offer he can’t refuse.”",
          "a": [
            "Goodfellas",
            "Scarface",
            "The Godfather",
            "Casino"
          ],
          "c": 2,
          "note": "Marlon Brando, 1972."
        },
        {
          "q": "“There’s no place like home.”",
          "a": [
            "It’s a Wonderful Life",
            "The Wizard of Oz",
            "Mary Poppins",
            "The Sound of Music"
          ],
          "c": 1,
          "note": "Judy Garland, 1939."
        }
      ]
    },
    {
      "id": "who-sang-it",
      "name": "Who Sang It",
      "kind": "music",
      "blurb": "One song, four suspects.",
      "questions": [
        {
          "q": "Who sang “Rolling in the Deep”?",
          "a": [
            "Duffy",
            "Adele",
            "Amy Winehouse",
            "Florence + the Machine"
          ],
          "c": 1,
          "note": "From 21, 2010."
        },
        {
          "q": "Who sang “Billie Jean”?",
          "a": [
            "Prince",
            "Lionel Richie",
            "Michael Jackson",
            "Stevie Wonder"
          ],
          "c": 2,
          "note": "From Thriller, 1982."
        },
        {
          "q": "Who sang “Mr. Brightside”?",
          "a": [
            "Kings of Leon",
            "Arctic Monkeys",
            "The Strokes",
            "The Killers"
          ],
          "c": 3,
          "note": "2003, and somehow never off a dancefloor since."
        },
        {
          "q": "Who sang “Dancing Queen”?",
          "a": [
            "ABBA",
            "Blondie",
            "The Bee Gees",
            "Boney M."
          ],
          "c": 0,
          "note": "1976."
        },
        {
          "q": "Who sang “Rehab”?",
          "a": [
            "Adele",
            "Lily Allen",
            "Amy Winehouse",
            "Joss Stone"
          ],
          "c": 2,
          "note": "From Back to Black, 2006."
        },
        {
          "q": "Who sang “Purple Rain”?",
          "a": [
            "Prince",
            "Jimi Hendrix",
            "Lenny Kravitz",
            "Marvin Gaye"
          ],
          "c": 0,
          "note": "1984."
        },
        {
          "q": "Who sang “Wonderwall”?",
          "a": [
            "Blur",
            "Pulp",
            "Oasis",
            "The Verve"
          ],
          "c": 2,
          "note": "From (What’s the Story) Morning Glory?, 1995."
        },
        {
          "q": "Who sang “Shape of You”?",
          "a": [
            "Sam Smith",
            "Ed Sheeran",
            "Lewis Capaldi",
            "James Arthur"
          ],
          "c": 1,
          "note": "2017."
        }
      ]
    },
    {
      "id": "whos-in-it",
      "name": "Who’s In It",
      "kind": "film",
      "blurb": "Put the actor to the part.",
      "questions": [
        {
          "q": "Who played Forrest Gump?",
          "a": [
            "Kevin Costner",
            "Tom Hanks",
            "Bill Murray",
            "Robin Williams"
          ],
          "c": 1,
          "note": "1994. It won him his second Best Actor Oscar in a row."
        },
        {
          "q": "Who played the Joker in The Dark Knight?",
          "a": [
            "Jared Leto",
            "Joaquin Phoenix",
            "Heath Ledger",
            "Jack Nicholson"
          ],
          "c": 2,
          "note": "2008, and a posthumous Oscar."
        },
        {
          "q": "Who played Neo in The Matrix?",
          "a": [
            "Keanu Reeves",
            "Brandon Lee",
            "Christian Bale",
            "Ethan Hawke"
          ],
          "c": 0,
          "note": "1999."
        },
        {
          "q": "Who played Hermione Granger?",
          "a": [
            "Keira Knightley",
            "Emma Watson",
            "Carey Mulligan",
            "Emma Stone"
          ],
          "c": 1,
          "note": "Eight films, 2001 to 2011."
        },
        {
          "q": "Who played Miranda Priestly in The Devil Wears Prada?",
          "a": [
            "Glenn Close",
            "Judi Dench",
            "Meryl Streep",
            "Helen Mirren"
          ],
          "c": 2,
          "note": "2006. That’s all."
        },
        {
          "q": "Who voiced Donkey in Shrek?",
          "a": [
            "Chris Rock",
            "Eddie Murphy",
            "Martin Lawrence",
            "Jamie Foxx"
          ],
          "c": 1,
          "note": "2001."
        },
        {
          "q": "Who played James Bond in Casino Royale (2006)?",
          "a": [
            "Pierce Brosnan",
            "Timothy Dalton",
            "Daniel Craig",
            "Idris Elba"
          ],
          "c": 2,
          "note": "His first of five."
        },
        {
          "q": "Who played Captain Jack Sparrow?",
          "a": [
            "Orlando Bloom",
            "Jude Law",
            "Johnny Depp",
            "Russell Brand"
          ],
          "c": 2,
          "note": "From 2003."
        }
      ]
    },
    {
      "id": "name-that-tune",
      "name": "Name That Tune",
      "kind": "tune",
      "blurb": "Press play. Name the film. The piano is doing its best.",
      "questions": [
        {
          "q": "Tune 1",
          "a": [
            "Star Trek",
            "Star Wars",
            "Flash Gordon",
            "Battlestar Galactica"
          ],
          "c": 1,
          "note": "John Williams, 1977.",
          "tune": "starwars"
        },
        {
          "q": "Tune 2",
          "a": [
            "The Chronicles of Narnia",
            "Harry Potter",
            "His Dark Materials",
            "Lord of the Rings"
          ],
          "c": 1,
          "note": "Hedwig’s Theme, John Williams, 2001.",
          "tune": "potter"
        },
        {
          "q": "Tune 3",
          "a": [
            "The Mummy",
            "National Treasure",
            "Indiana Jones",
            "Romancing the Stone"
          ],
          "c": 2,
          "note": "The Raiders March, John Williams, 1981.",
          "tune": "indiana"
        },
        {
          "q": "Tune 4",
          "a": [
            "Jaws",
            "The Abyss",
            "Deep Blue Sea",
            "Piranha"
          ],
          "c": 0,
          "note": "Two notes. John Williams, 1975.",
          "tune": "jaws"
        },
        {
          "q": "Tune 5",
          "a": [
            "E.T.",
            "Close Encounters of the Third Kind",
            "Contact",
            "Arrival"
          ],
          "c": 1,
          "note": "The five-note greeting, 1977.",
          "tune": "closeencounters"
        },
        {
          "q": "Tune 6",
          "a": [
            "The Bourne Identity",
            "Mission: Impossible",
            "James Bond",
            "The Italian Job"
          ],
          "c": 1,
          "note": "Lalo Schifrin, written in 5/4.",
          "tune": "mission"
        },
        {
          "q": "Tune 7",
          "a": [
            "Apocalypse Now",
            "Interstellar",
            "2001: A Space Odyssey",
            "Gravity"
          ],
          "c": 2,
          "note": "Also sprach Zarathustra, Richard Strauss, 1896.",
          "tune": "zarathustra"
        },
        {
          "q": "Tune 8",
          "a": [
            "Mission: Impossible",
            "The Pink Panther",
            "James Bond",
            "Ocean’s Eleven"
          ],
          "c": 2,
          "note": "Monty Norman’s theme, first heard in Dr. No, 1962.",
          "tune": "bond"
        }
      ]
    },
    {
      "id": "whats-that-song",
      "name": "What’s That Song?",
      "kind": "song",
      "blurb": "A second or two from Spotify. Name it before the clock runs out.",
      "questions": [
        {
          "q": "What’s that song?",
          "a": [
            "Beat It (Michael Jackson)",
            "Billie Jean (Michael Jackson)",
            "Superstition (Stevie Wonder)",
            "Le Freak (Chic)"
          ],
          "c": 1,
          "note": "1982, from Thriller.",
          "song": {
            "title": "Billie Jean",
            "artist": "Michael Jackson",
            "uri": "spotify:track:7J1uxwnxfQLu4APicE5Rnj",
            "start": 0
          }
        },
        {
          "q": "What’s that song?",
          "a": [
            "Song 2 (Blur)",
            "Fell in Love with a Girl (The White Stripes)",
            "Back in Black (AC/DC)",
            "Seven Nation Army (The White Stripes)"
          ],
          "c": 3,
          "note": "2003. That riff is a guitar through an octave pedal, not a bass.",
          "song": {
            "title": "Seven Nation Army",
            "artist": "The White Stripes",
            "uri": "spotify:track:3dPQuX8Gs42Y7b454ybpMR",
            "start": 0
          }
        },
        {
          "q": "What’s that song?",
          "a": [
            "Eye of the Tiger (Survivor)",
            "The Final Countdown (Europe)",
            "Don’t Stop Believin’ (Journey)",
            "Livin’ on a Prayer (Bon Jovi)"
          ],
          "c": 0,
          "note": "Written for Rocky III, 1982.",
          "song": {
            "title": "Eye of the Tiger",
            "artist": "Survivor",
            "uri": "spotify:track:2KH16WveTQWT6KOG9Rg6e2",
            "start": 0
          }
        },
        {
          "q": "What’s that song?",
          "a": [
            "Don’t Look Back in Anger (Oasis)",
            "Bitter Sweet Symphony (The Verve)",
            "Wonderwall (Oasis)",
            "Common People (Pulp)"
          ],
          "c": 2,
          "note": "1995, from (What’s the Story) Morning Glory?",
          "song": {
            "title": "Wonderwall",
            "artist": "Oasis",
            "uri": "spotify:track:1qPbGZqppFwLwcBC1JQ6Vr",
            "start": 0
          }
        },
        {
          "q": "What’s that song?",
          "a": [
            "Everybody Wants to Rule the World (Tears for Fears)",
            "Africa (TOTO)",
            "Sweet Dreams (Eurythmics)",
            "Hold the Line (Toto)"
          ],
          "c": 1,
          "note": "1982. Yes, Hold the Line is Toto too.",
          "song": {
            "title": "Africa",
            "artist": "TOTO",
            "uri": "spotify:track:2374M0fQpWi3dLnB54qaLX",
            "start": 0
          }
        },
        {
          "q": "What’s that song?",
          "a": [
            "Don’t You Want Me (The Human League)",
            "Tainted Love (Soft Cell)",
            "Girls Just Want to Have Fun (Cyndi Lauper)",
            "Take on Me (a-ha)"
          ],
          "c": 3,
          "note": "1985, the third time they released it.",
          "song": {
            "title": "Take on Me",
            "artist": "a-ha",
            "uri": "spotify:track:2WfaOiMkCvy7F5fcp2zZ8L",
            "start": 0
          }
        },
        {
          "q": "What’s that song?",
          "a": [
            "Another One Bites the Dust (Queen)",
            "Under Pressure (Queen & David Bowie)",
            "Ice Ice Baby (Vanilla Ice)",
            "Super Freak (Rick James)"
          ],
          "c": 0,
          "note": "1980. John Deacon wrote that bass line.",
          "song": {
            "title": "Another One Bites the Dust",
            "artist": "Queen",
            "uri": "spotify:track:1KPuohcXPmJYQfdyg9zKmR",
            "start": 0
          }
        },
        {
          "q": "What’s that song?",
          "a": [
            "Happy (Pharrell Williams)",
            "Get Lucky (Daft Punk)",
            "Uptown Funk (Mark Ronson ft. Bruno Mars)",
            "Can’t Stop the Feeling! (Justin Timberlake)"
          ],
          "c": 2,
          "note": "2014. Fourteen weeks at number one in the US.",
          "song": {
            "title": "Uptown Funk",
            "artist": "Mark Ronson ft. Bruno Mars",
            "uri": "spotify:track:32OlwWuMpZ6b0aN2RZOeMS",
            "start": 0
          }
        }
      ]
    },
    {
      "id": "music-at-the-movies",
      "name": "Music at the Movies",
      "kind": "film",
      "blurb": "Where the two halves of this quiz meet.",
      "questions": [
        {
          "q": "“My Heart Will Go On” is the theme to which film?",
          "a": [
            "The Notebook",
            "Titanic",
            "Pearl Harbor",
            "The English Patient"
          ],
          "c": 1,
          "note": "Céline Dion, 1997."
        },
        {
          "q": "“Eye of the Tiger” was written for which film?",
          "a": [
            "Rocky III",
            "Top Gun",
            "Bloodsport",
            "The Karate Kid"
          ],
          "c": 0,
          "note": "Survivor, 1982."
        },
        {
          "q": "“Let It Go” comes from which film?",
          "a": [
            "Moana",
            "Tangled",
            "Frozen",
            "Encanto"
          ],
          "c": 2,
          "note": "2013. Sorry to everyone who now has it stuck."
        },
        {
          "q": "Which group recorded most of the Saturday Night Fever soundtrack?",
          "a": [
            "The Jacksons",
            "Earth, Wind & Fire",
            "The Bee Gees",
            "Chic"
          ],
          "c": 2,
          "note": "1977, and one of the best-selling soundtracks ever made."
        },
        {
          "q": "“Don’t You (Forget About Me)” is forever tied to which film?",
          "a": [
            "Ferris Bueller’s Day Off",
            "The Breakfast Club",
            "Pretty in Pink",
            "St. Elmo’s Fire"
          ],
          "c": 1,
          "note": "Simple Minds, 1985."
        },
        {
          "q": "Whitney Houston’s “I Will Always Love You” featured in which film?",
          "a": [
            "Waiting to Exhale",
            "The Preacher’s Wife",
            "The Bodyguard",
            "Ghost"
          ],
          "c": 2,
          "note": "1992. Written and first recorded by Dolly Parton in 1973."
        },
        {
          "q": "Which film has the famous car singalong to “Bohemian Rhapsody”?",
          "a": [
            "Wayne’s World",
            "Dazed and Confused",
            "Bill & Ted’s Excellent Adventure",
            "Clueless"
          ],
          "c": 0,
          "note": "1992, and it put the song back in the charts."
        },
        {
          "q": "“Shallow” won the Best Original Song Oscar for which film?",
          "a": [
            "La La Land",
            "A Star Is Born",
            "Bohemian Rhapsody",
            "The Greatest Showman"
          ],
          "c": 1,
          "note": "Lady Gaga and Bradley Cooper, 2018."
        }
      ]
    }
  ],
  "tunes": {
    "starwars": {
      "tempo": 108,
      "notes": [
        [
          "G4",
          0.33
        ],
        [
          "G4",
          0.33
        ],
        [
          "G4",
          0.33
        ],
        [
          "C5",
          1.5
        ],
        [
          "G5",
          1.5
        ],
        [
          "F5",
          0.33
        ],
        [
          "E5",
          0.33
        ],
        [
          "D5",
          0.33
        ],
        [
          "C6",
          1.5
        ],
        [
          "G5",
          0.75
        ],
        [
          "F5",
          0.33
        ],
        [
          "E5",
          0.33
        ],
        [
          "D5",
          0.33
        ],
        [
          "C6",
          1.5
        ],
        [
          "G5",
          0.75
        ],
        [
          "F5",
          0.33
        ],
        [
          "E5",
          0.33
        ],
        [
          "F5",
          0.33
        ],
        [
          "D5",
          1.5
        ]
      ]
    },
    "potter": {
      "tempo": 96,
      "notes": [
        [
          "B4",
          0.5
        ],
        [
          "E5",
          0.75
        ],
        [
          "G5",
          0.25
        ],
        [
          "F#5",
          0.5
        ],
        [
          "E5",
          1
        ],
        [
          "B5",
          0.5
        ],
        [
          "A5",
          1.5
        ],
        [
          "F#5",
          1.5
        ],
        [
          "E5",
          0.75
        ],
        [
          "G5",
          0.25
        ],
        [
          "F#5",
          0.5
        ],
        [
          "D#5",
          1
        ],
        [
          "F5",
          0.5
        ],
        [
          "B4",
          2
        ]
      ]
    },
    "indiana": {
      "tempo": 112,
      "notes": [
        [
          "E4",
          0.33
        ],
        [
          "F4",
          0.17
        ],
        [
          "G4",
          0.5
        ],
        [
          "C5",
          1.25
        ],
        [
          "D4",
          0.33
        ],
        [
          "E4",
          0.17
        ],
        [
          "F4",
          1.5
        ],
        [
          "G4",
          0.33
        ],
        [
          "A4",
          0.17
        ],
        [
          "B4",
          0.5
        ],
        [
          "F5",
          1.25
        ],
        [
          "A4",
          0.33
        ],
        [
          "B4",
          0.17
        ],
        [
          "C5",
          0.5
        ],
        [
          "D5",
          0.5
        ],
        [
          "E5",
          1.25
        ]
      ]
    },
    "jaws": {
      "tempo": 150,
      "notes": [
        [
          "E2",
          0.5
        ],
        [
          "F2",
          0.5
        ],
        [
          "E2",
          0.5
        ],
        [
          "F2",
          0.5
        ],
        [
          "E2",
          0.35
        ],
        [
          "F2",
          0.35
        ],
        [
          "E2",
          0.35
        ],
        [
          "F2",
          0.35
        ],
        [
          "E2",
          0.25
        ],
        [
          "F2",
          0.25
        ],
        [
          "E2",
          0.25
        ],
        [
          "F2",
          0.25
        ],
        [
          "E2",
          0.25
        ],
        [
          "F2",
          0.25
        ],
        [
          "E2",
          1
        ]
      ]
    },
    "closeencounters": {
      "tempo": 80,
      "notes": [
        [
          "D5",
          0.6
        ],
        [
          "E5",
          0.6
        ],
        [
          "C5",
          0.6
        ],
        [
          "C4",
          0.6
        ],
        [
          "G4",
          1.8
        ]
      ]
    },
    "mission": {
      "tempo": 150,
      "notes": [
        [
          "G3",
          0.5
        ],
        [
          "G3",
          0.5
        ],
        [
          "A#3",
          0.5
        ],
        [
          "C4",
          0.5
        ],
        [
          "G3",
          0.5
        ],
        [
          "G3",
          0.5
        ],
        [
          "F3",
          0.5
        ],
        [
          "F#3",
          0.5
        ],
        [
          "G3",
          0.5
        ],
        [
          "G3",
          0.5
        ],
        [
          "A#3",
          0.5
        ],
        [
          "C4",
          0.5
        ],
        [
          "G3",
          0.5
        ],
        [
          "G3",
          0.5
        ],
        [
          "F3",
          0.5
        ],
        [
          "F#3",
          0.5
        ],
        [
          "A#3",
          1
        ],
        [
          "C4",
          1
        ],
        [
          "G3",
          1
        ],
        [
          "D4",
          1
        ],
        [
          "A#3",
          1
        ],
        [
          "C4",
          1
        ]
      ]
    },
    "zarathustra": {
      "tempo": 60,
      "notes": [
        [
          "C3",
          1.5
        ],
        [
          "G3",
          1.5
        ],
        [
          "C4",
          1.5
        ],
        [
          "E4",
          2
        ],
        [
          "D#4",
          3
        ]
      ]
    },
    "bond": {
      "tempo": 128,
      "notes": [
        [
          "E3",
          0.5
        ],
        [
          "F#3",
          0.5
        ],
        [
          "G3",
          0.5
        ],
        [
          "F#3",
          0.5
        ],
        [
          "E3",
          0.5
        ],
        [
          "F#3",
          0.5
        ],
        [
          "G3",
          0.5
        ],
        [
          "F#3",
          0.5
        ],
        [
          "E3",
          0.5
        ],
        [
          "F#3",
          0.5
        ],
        [
          "G3",
          0.5
        ],
        [
          "F#3",
          0.5
        ],
        [
          "B3",
          0.75
        ],
        [
          "D4",
          0.25
        ],
        [
          "B3",
          0.5
        ],
        [
          "A3",
          0.5
        ],
        [
          "G3",
          0.5
        ],
        [
          "E3",
          1.5
        ]
      ]
    }
  }
};
