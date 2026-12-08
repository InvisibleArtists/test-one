// Ready-made questions for the editor's "Suggest questions" picker.
// The host picks a subject and a genre, then says yes or no to each one.
// A yes copies the question into their own round, where they can edit it.

const q = (q, a, c, note) => (note ? { q, a, c, note } : { q, a, c });

module.exports = {
  topics: [
    {
      id: 'music', name: 'Music',
      genres: [
        { id: 'sixties-seventies', name: 'Sixties and Seventies', questions: [
          q('Which band released “Sgt. Pepper’s Lonely Hearts Club Band” in 1967?', ['The Rolling Stones', 'The Beatles', 'The Who', 'The Kinks'], 1),
          q('Who sang “Dancing Queen”?', ['ABBA', 'Bee Gees', 'Boney M.', 'Blondie'], 0, '1976, and their only number one in America.'),
          q('Which band made the album “The Dark Side of the Moon”?', ['Led Zeppelin', 'Genesis', 'Pink Floyd', 'Yes'], 2, '1973.'),
          q('Who was known as “the King of Rock and Roll”?', ['Chuck Berry', 'Little Richard', 'Buddy Holly', 'Elvis Presley'], 3),
          q('Which Fleetwood Mac album of 1977 has “Dreams” and “Go Your Own Way” on it?', ['Rumours', 'Tusk', 'Mirage', 'Tango in the Night'], 0),
          q('Which David Bowie character had a band called the Spiders from Mars?', ['Aladdin Sane', 'Ziggy Stardust', 'Major Tom', 'The Thin White Duke'], 1)
        ] },
        { id: 'eighties', name: 'The Eighties', questions: [
          q('Which Michael Jackson album is the best-selling album of all time?', ['Bad', 'Off the Wall', 'Thriller', 'Dangerous'], 2, '1982.'),
          q('Which band sang “Take On Me”?', ['Duran Duran', 'a-ha', 'Spandau Ballet', 'Tears for Fears'], 1, 'From Norway. The pencil-sketch video did the rest.'),
          q('Who sang “Like a Virgin”?', ['Madonna', 'Cyndi Lauper', 'Whitney Houston', 'Kylie Minogue'], 0, '1984.'),
          q('Which concert of July 1985 was held at Wembley and in Philadelphia on the same day?', ['Band Aid', 'Farm Aid', 'Comic Relief', 'Live Aid'], 3, 'Band Aid was the record. Live Aid was the concert.'),
          q('Which duo had hits with “West End Girls” and “It’s a Sin”?', ['Erasure', 'Soft Cell', 'Pet Shop Boys', 'Eurythmics'], 2),
          q('Whose “Purple Rain” was both an album and a film?', ['Prince', 'Lionel Richie', 'Rick James', 'George Michael'], 0, '1984.')
        ] },
        { id: 'nineties', name: 'The Nineties', questions: [
          q('Which group’s first single was “Wannabe”?', ['All Saints', 'Eternal', 'B*Witched', 'Spice Girls'], 3, '1996.'),
          q('Which band did Oasis race to number one in the “Battle of Britpop” of 1995?', ['Pulp', 'Blur', 'Suede', 'Supergrass'], 1, '“Country House” beat “Roll with It”.'),
          q('Which Nirvana album has a swimming baby on the cover?', ['Nevermind', 'In Utero', 'Bleach', 'Incesticide'], 0, '1991.'),
          q('Who sang “…Baby One More Time”?', ['Christina Aguilera', 'Jessica Simpson', 'Britney Spears', 'Mandy Moore'], 2, '1998.'),
          q('Which Whitney Houston hit from “The Bodyguard” was written by Dolly Parton?', ['I Have Nothing', 'I Will Always Love You', 'Run to You', 'Greatest Love of All'], 1),
          q('Which boy band did Robbie Williams leave in 1995?', ['Boyzone', 'East 17', 'Westlife', 'Take That'], 3)
        ] },
        { id: 'two-thousands', name: '2000 to Now', questions: [
          q('Which Adele album has “Someone Like You” on it?', ['19', '21', '25', '30'], 1),
          q('Who sang “Shake It Off”?', ['Katy Perry', 'Ariana Grande', 'Taylor Swift', 'Meghan Trainor'], 2, '2014.'),
          q('Which band’s first album was “Whatever People Say I Am, That’s What I’m Not”?', ['Arctic Monkeys', 'The Libertines', 'Kaiser Chiefs', 'Franz Ferdinand'], 0, '2006.'),
          q('Which Ed Sheeran album has “Shape of You” on it?', ['+ (Plus)', '× (Multiply)', '= (Equals)', '÷ (Divide)'], 3, '2017.'),
          q('Who sang “Uptown Funk” with Mark Ronson?', ['Pharrell Williams', 'Bruno Mars', 'Justin Timberlake', 'The Weeknd'], 1),
          q('Whose albums include “Lemonade” and “Renaissance”?', ['Rihanna', 'Alicia Keys', 'Beyoncé', 'Lizzo'], 2)
        ] },
        { id: 'musicals', name: 'Musicals', questions: [
          q('Which musical has the songs “Memory” and “Mr. Mistoffelees”?', ['Evita', 'Starlight Express', 'Cats', 'The Phantom of the Opera'], 2),
          q('In which musical do the Jets face the Sharks?', ['West Side Story', 'Grease', 'Guys and Dolls', 'Hairspray'], 0),
          q('Which musical is built from the songs of ABBA?', ['We Will Rock You', 'Jersey Boys', 'Rock of Ages', 'Mamma Mia!'], 3),
          q('Which musical tells the story of the witches of Oz before Dorothy dropped in?', ['Into the Woods', 'Wicked', 'Hadestown', 'Matilda'], 1),
          q('Who wrote the musical “Hamilton”?', ['Stephen Sondheim', 'Andrew Lloyd Webber', 'Lin-Manuel Miranda', 'Tim Minchin'], 2),
          q('“Do You Hear the People Sing?” comes from which musical?', ['Les Misérables', 'Miss Saigon', 'Oliver!', 'Evita'], 0)
        ] }
      ]
    },
    {
      id: 'film', name: 'Film',
      genres: [
        { id: 'classics', name: 'The Classics', questions: [
          q('Who directed “Psycho” and “Vertigo”?', ['Orson Welles', 'Alfred Hitchcock', 'Billy Wilder', 'Stanley Kubrick'], 1),
          q('In the film “The Wizard of Oz”, what colour are Dorothy’s slippers?', ['Silver', 'Emerald', 'Ruby', 'Gold'], 2, 'They were silver in the book.'),
          q('Who played Holly Golightly in “Breakfast at Tiffany’s”?', ['Audrey Hepburn', 'Grace Kelly', 'Marilyn Monroe', 'Elizabeth Taylor'], 0, '1961.'),
          q('Which film of 1939 is set in Georgia during the American Civil War?', ['Ben-Hur', 'Citizen Kane', 'Doctor Zhivago', 'Gone with the Wind'], 3),
          q('In “Citizen Kane”, what is Rosebud?', ['A horse', 'A sledge', 'A yacht', 'A newspaper'], 1),
          q('Who played Mary Poppins in the film of 1964?', ['Deborah Kerr', 'Debbie Reynolds', 'Julie Andrews', 'Audrey Hepburn'], 2, 'It was her first film, and it won her the Oscar.')
        ] },
        { id: 'family', name: 'Family and Animation', questions: [
          q('What is the cowboy called in “Toy Story”?', ['Woody', 'Buzz', 'Andy', 'Rex'], 0),
          q('What is the snowman called in “Frozen”?', ['Sven', 'Kristoff', 'Hans', 'Olaf'], 3),
          q('What kind of fish is Nemo?', ['Angelfish', 'Clownfish', 'Blue tang', 'Goldfish'], 1, 'Dory is the blue tang.'),
          q('Who is the voice of Donkey in “Shrek”?', ['Mike Myers', 'Chris Rock', 'Eddie Murphy', 'Will Smith'], 2),
          q('Which studio made “Spirited Away” and “My Neighbour Totoro”?', ['Studio Ghibli', 'Pixar', 'DreamWorks', 'Aardman'], 0),
          q('In “The Lion King”, who is Simba’s father?', ['Scar', 'Rafiki', 'Zazu', 'Mufasa'], 3)
        ] },
        { id: 'blockbusters', name: 'Blockbusters', questions: [
          q('Who directed “Jaws”, “E.T.” and “Jurassic Park”?', ['George Lucas', 'James Cameron', 'Steven Spielberg', 'Ridley Scott'], 2),
          q('Who plays Hermione Granger in the “Harry Potter” films?', ['Emma Stone', 'Emma Watson', 'Bonnie Wright', 'Keira Knightley'], 1),
          q('Which film series follows Dominic Toretto and his crew?', ['Fast & Furious', 'Mission: Impossible', 'The Transporter', 'Ocean’s Eleven'], 0),
          q('What are the blue people of “Avatar” called?', ['Wookiees', 'Kree', 'Fremen', 'Na’vi'], 3),
          q('Who plays Iron Man in the Marvel films?', ['Chris Evans', 'Robert Downey Jr.', 'Chris Hemsworth', 'Mark Ruffalo'], 1),
          q('In “The Lord of the Rings”, what is Frodo’s surname?', ['Gamgee', 'Took', 'Baggins', 'Brandybuck'], 2)
        ] },
        { id: 'british', name: 'Bond and British', questions: [
          q('Who was the first actor to play James Bond in the cinema series?', ['Roger Moore', 'George Lazenby', 'David Niven', 'Sean Connery'], 3, '“Dr. No”, 1962.'),
          q('In which film does Hugh Grant play a bookshop owner who falls for a film star?', ['Notting Hill', 'Four Weddings and a Funeral', 'Love Actually', 'About a Boy'], 0),
          q('In which city is “The Full Monty” set?', ['Leeds', 'Sheffield', 'Manchester', 'Newcastle'], 1),
          q('Who plays James Bond in “Skyfall”?', ['Pierce Brosnan', 'Timothy Dalton', 'Daniel Craig', 'Roger Moore'], 2),
          q('Which country does Paddington Bear come from?', ['Peru', 'Brazil', 'Bolivia', 'Canada'], 0, 'Darkest Peru, to be exact.'),
          q('Which studio in Bristol makes the “Wallace & Gromit” films?', ['Laika', 'Cosgrove Hall', 'Illumination', 'Aardman'], 3)
        ] }
      ]
    },
    {
      id: 'food', name: 'Food',
      genres: [
        { id: 'world', name: 'Around the World', questions: [
          q('Which country gave the world sushi?', ['China', 'Japan', 'Thailand', 'Vietnam'], 1),
          q('Paella comes from which country?', ['Portugal', 'Italy', 'Spain', 'Mexico'], 2, 'From Valencia, to be exact.'),
          q('What is hummus mainly made from?', ['Chickpeas', 'Lentils', 'Aubergine', 'Broad beans'], 0),
          q('Which Italian city is the home of pizza?', ['Rome', 'Milan', 'Florence', 'Naples'], 3),
          q('Kimchi is a staple of which country’s cooking?', ['Japan', 'Korea', 'Vietnam', 'China'], 1),
          q('Which bread is baked on the wall of a tandoor oven?', ['Pitta', 'Tortilla', 'Naan', 'Focaccia'], 2)
        ] },
        { id: 'sweet', name: 'Sweet Things', questions: [
          q('Which country does tiramisu come from?', ['Italy', 'France', 'Spain', 'Austria'], 0, 'The name means “pick me up”.'),
          q('Which bean is chocolate made from?', ['Coffee', 'Vanilla', 'Carob', 'Cocoa'], 3),
          q('Which Scottish biscuit is made from just butter, sugar and flour?', ['Flapjack', 'Shortbread', 'Oatcake', 'Tablet'], 1),
          q('Which fruit goes into a Black Forest gateau?', ['Raspberries', 'Blackcurrants', 'Cherries', 'Plums'], 2),
          q('Besides sugar, what is meringue made from?', ['Egg whites', 'Cream', 'Butter', 'Flour'], 0),
          q('What gives Turkish delight its traditional flavour?', ['Lavender', 'Peppermint', 'Aniseed', 'Rosewater'], 3)
        ] },
        { id: 'drinks', name: 'Drinks', questions: [
          q('Which fruit is cider made from?', ['Pears', 'Apples', 'Grapes', 'Plums'], 1, 'Make it from pears and it is perry.'),
          q('Which spirit goes into a mojito?', ['Vodka', 'Gin', 'Rum', 'Tequila'], 2),
          q('What flavours Earl Grey tea?', ['Bergamot', 'Jasmine', 'Lemon', 'Lavender'], 0),
          q('Which sparkling wine comes from the Veneto, in north-east Italy?', ['Asti', 'Lambrusco', 'Cava', 'Prosecco'], 3),
          q('Which plant is tequila made from?', ['Sugar cane', 'Blue agave', 'Prickly pear', 'Maize'], 1),
          q('Which coffee is an espresso topped up with hot water?', ['Macchiato', 'Cortado', 'Americano', 'Ristretto'], 2)
        ] },
        { id: 'british', name: 'British Classics', questions: [
          q('Which meat goes into a shepherd’s pie?', ['Beef', 'Pork', 'Chicken', 'Lamb'], 3, 'Make it with beef and it is a cottage pie.'),
          q('Which sauce is traditionally served with roast lamb?', ['Mint sauce', 'Horseradish', 'Apple sauce', 'Bread sauce'], 0),
          q('What is the Welsh dish of cheese sauce on toast called?', ['Bara brith', 'Welsh rarebit', 'Cawl', 'Laverbread'], 1),
          q('Haggis is traditionally served with neeps and what?', ['Bannocks', 'Skirlie', 'Tatties', 'Stovies'], 2),
          q('A Cornish pasty is filled with beef, potato, onion and which other vegetable?', ['Carrot', 'Swede', 'Parsnip', 'Leek'], 1, 'In Cornwall they call it turnip. Carrot is not allowed.'),
          q('Wensleydale cheese comes from which county?', ['Yorkshire', 'Lancashire', 'Cheshire', 'Somerset'], 0)
        ] }
      ]
    },
    {
      id: 'nature', name: 'Nature',
      genres: [
        { id: 'animals', name: 'Animals', questions: [
          q('Which is the tallest animal on Earth?', ['African elephant', 'Ostrich', 'Giraffe', 'Polar bear'], 2),
          q('What is a female fox called?', ['A doe', 'A vixen', 'A sow', 'A hen'], 1),
          q('Which is the only bird that can fly backwards?', ['Hummingbird', 'Kingfisher', 'Swift', 'Kestrel'], 0),
          q('Which is the largest of the big cats?', ['Lion', 'Jaguar', 'Leopard', 'Tiger'], 3),
          q('What do giant pandas mostly eat?', ['Eucalyptus', 'Sugar cane', 'Bamboo', 'Fish'], 2),
          q('How many legs does a spider have?', ['Six', 'Eight', 'Ten', 'Twelve'], 1)
        ] },
        { id: 'oceans', name: 'Oceans', questions: [
          q('Which is the largest ocean?', ['Pacific', 'Atlantic', 'Indian', 'Southern'], 0),
          q('Which is the biggest fish in the sea?', ['Great white shark', 'Basking shark', 'Ocean sunfish', 'Whale shark'], 3, 'It can grow longer than a bus, and eats plankton.'),
          q('What is the world’s largest coral reef system?', ['Belize Barrier Reef', 'Great Barrier Reef', 'Ningaloo Reef', 'Red Sea Reef'], 1),
          q('Which is the largest whale with teeth?', ['Orca', 'Beluga', 'Sperm whale', 'Narwhal'], 2),
          q('How many arms do most starfish have?', ['Five', 'Four', 'Six', 'Eight'], 0),
          q('What is the deepest part of the world’s oceans called?', ['Puerto Rico Trench', 'Tonga Trench', 'Java Trench', 'Mariana Trench'], 3, 'Nearly 11 kilometres down.')
        ] },
        { id: 'plants-weather', name: 'Plants and Weather', questions: [
          q('What do bees collect from flowers to make honey?', ['Pollen', 'Nectar', 'Sap', 'Resin'], 1),
          q('Which tree do acorns grow on?', ['Beech', 'Ash', 'Oak', 'Sycamore'], 2),
          q('What is it called when plants make food from sunlight?', ['Photosynthesis', 'Respiration', 'Germination', 'Pollination'], 0),
          q('Which scale measures the strength of the wind?', ['Richter', 'Kelvin', 'Mohs', 'Beaufort'], 3),
          q('Which kind of cloud brings a thunderstorm?', ['Cirrus', 'Cumulonimbus', 'Stratus', 'Altocumulus'], 1),
          q('Which flower is worn in Wales on St David’s Day?', ['Thistle', 'Rose', 'Daffodil', 'Shamrock'], 2)
        ] }
      ]
    },
    {
      id: 'history', name: 'History',
      genres: [
        { id: 'ancient', name: 'The Ancient World', questions: [
          q('Which of the Seven Wonders of the Ancient World is still standing?', ['The Hanging Gardens of Babylon', 'The Colossus of Rhodes', 'The Great Pyramid of Giza', 'The Lighthouse of Alexandria'], 2),
          q('Who was the first Roman emperor?', ['Augustus', 'Julius Caesar', 'Nero', 'Caligula'], 0, 'Julius Caesar was never emperor.'),
          q('Which city was buried when Vesuvius erupted in AD 79?', ['Carthage', 'Troy', 'Knossos', 'Pompeii'], 3),
          q('In Greek myth, who is the king of the gods?', ['Apollo', 'Zeus', 'Poseidon', 'Hades'], 1),
          q('Which queen of Egypt was the lover of both Julius Caesar and Mark Antony?', ['Nefertiti', 'Hatshepsut', 'Cleopatra', 'Boudicca'], 2),
          q('Which wall did the Romans build across the north of England?', ['Hadrian’s Wall', 'The Antonine Wall', 'Offa’s Dyke', 'The Great Wall'], 0, 'The Antonine Wall is further north, in Scotland.')
        ] },
        { id: 'royals', name: 'Kings and Queens', questions: [
          q('Who reigned longer than any other British monarch?', ['Victoria', 'George III', 'Elizabeth I', 'Elizabeth II'], 3, 'Seventy years, from 1952 to 2022.'),
          q('Which king was found under a car park in Leicester in 2012?', ['Richard II', 'Richard III', 'Henry VI', 'Edward V'], 1),
          q('Who was the mother of Elizabeth I?', ['Anne Boleyn', 'Catherine of Aragon', 'Jane Seymour', 'Catherine Parr'], 0),
          q('Which king put his seal to Magna Carta in 1215?', ['Richard I', 'Henry III', 'John', 'Edward I'], 2),
          q('Who was Queen Victoria’s husband?', ['Prince Edward', 'Prince Albert', 'Prince George', 'Prince Leopold'], 1),
          q('Which royal house came after the Tudors?', ['Hanover', 'Windsor', 'York', 'Stuart'], 3, 'James VI of Scotland became James I of England in 1603.')
        ] },
        { id: 'twentieth', name: 'The Twentieth Century', questions: [
          q('In which year did the Second World War end?', ['1918', '1939', '1945', '1947'], 2),
          q('Who was Prime Minister for most of the Second World War?', ['Winston Churchill', 'Neville Chamberlain', 'Clement Attlee', 'Anthony Eden'], 0),
          q('In which year did people first land on the Moon?', ['1961', '1969', '1965', '1972'], 1),
          q('Which country did Britain fight over the Falkland Islands in 1982?', ['Chile', 'Spain', 'Brazil', 'Argentina'], 3),
          q('Nelson Mandela became president of which country in 1994?', ['Zimbabwe', 'Kenya', 'South Africa', 'Nigeria'], 2),
          q('In which year did some women first get the vote in UK general elections?', ['1903', '1918', '1928', '1945'], 1, 'Women over 30, in 1918. Equal terms with men came in 1928.')
        ] }
      ]
    },
    {
      id: 'geography', name: 'Geography',
      genres: [
        { id: 'capitals', name: 'Capital Cities', questions: [
          q('What is the capital of Spain?', ['Barcelona', 'Madrid', 'Seville', 'Lisbon'], 1),
          q('What is the capital of Japan?', ['Kyoto', 'Osaka', 'Tokyo', 'Seoul'], 2),
          q('What is the capital of Turkey?', ['Ankara', 'Istanbul', 'Izmir', 'Athens'], 0),
          q('What is the capital of Brazil?', ['Rio de Janeiro', 'São Paulo', 'Buenos Aires', 'Brasília'], 3),
          q('What is the capital of New Zealand?', ['Auckland', 'Wellington', 'Christchurch', 'Sydney'], 1),
          q('What is the capital of Egypt?', ['Cairo', 'Alexandria', 'Luxor', 'Tripoli'], 0)
        ] },
        { id: 'landscape', name: 'Mountains, Rivers and Deserts', questions: [
          q('Which is the highest mountain in the United Kingdom?', ['Snowdon', 'Scafell Pike', 'Ben Nevis', 'Slieve Donard'], 2),
          q('Which river flows through Paris?', ['Seine', 'Loire', 'Rhône', 'Danube'], 0),
          q('Which is the largest hot desert in the world?', ['Gobi', 'Kalahari', 'Arabian', 'Sahara'], 3),
          q('Which mountains lie between France and Spain?', ['The Alps', 'The Pyrenees', 'The Apennines', 'The Dolomites'], 1),
          q('Which river is usually counted the longest in the world?', ['Amazon', 'Yangtze', 'Nile', 'Mississippi'], 2, 'The Amazon runs it close, and some measure it longer.'),
          q('On which continent are the Andes?', ['South America', 'Asia', 'Africa', 'Europe'], 0)
        ] },
        { id: 'british-isles', name: 'The British Isles', questions: [
          q('What is the capital of Wales?', ['Swansea', 'Newport', 'Bangor', 'Cardiff'], 3),
          q('Which is the largest lake in England?', ['Ullswater', 'Windermere', 'Coniston Water', 'Derwentwater'], 1),
          q('Which city stands at the mouth of the River Mersey?', ['Liverpool', 'Newcastle', 'Bristol', 'Hull'], 0),
          q('What is the most northerly point of mainland Britain?', ['John o’ Groats', 'Cape Wrath', 'Dunnet Head', 'Land’s End'], 2, 'A couple of miles further north than John o’ Groats.'),
          q('What is the capital of Northern Ireland?', ['Derry', 'Belfast', 'Dublin', 'Armagh'], 1),
          q('Which stretch of water lies between the Isle of Wight and the mainland?', ['The Wash', 'The Minch', 'The Menai Strait', 'The Solent'], 3)
        ] },
        { id: 'countries', name: 'Flags and Countries', questions: [
          q('Which country’s flag is a red disc on a white background?', ['Japan', 'Bangladesh', 'South Korea', 'China'], 0),
          q('Which country has a maple leaf on its flag?', ['Norway', 'Canada', 'Lebanon', 'Ireland'], 1, 'Lebanon’s tree is a cedar.'),
          q('In which country is the city of Marrakesh?', ['Tunisia', 'Egypt', 'Morocco', 'Algeria'], 2),
          q('Which country is shaped like a boot?', ['Greece', 'Portugal', 'Croatia', 'Italy'], 3),
          q('Which is the largest country in the world by area?', ['Russia', 'Canada', 'China', 'United States'], 0),
          q('Which two colours make up the flag of Poland?', ['Blue and yellow', 'Green and white', 'White and red', 'Black and gold'], 2)
        ] }
      ]
    }
  ]
};
