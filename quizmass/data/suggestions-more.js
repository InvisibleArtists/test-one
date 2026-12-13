// More suggested questions, by subject. Each list is a genre of its own in
// the editor's "Suggest some questions" and feeds "Create it for me".
const Q = (q, a, c, note) => (note ? { q, a, c, note } : { q, a, c });

module.exports = {
  music: [
    { id: 'christmas-hits', name: 'Christmas hits', questions: [
      Q('Who sang “All I Want for Christmas Is You”?', ['Whitney Houston', 'Mariah Carey', 'Celine Dion', 'Kylie Minogue'], 1, 'Released in 1994.'),
      Q('Which band had a hit with “Merry Xmas Everybody” in 1973?', ['Wizzard', 'Mud', 'Slade', 'T. Rex'], 2),
      Q('The Pogues recorded “Fairytale of New York” with which singer?', ['Kirsty MacColl', 'Sinéad O’Connor', 'Annie Lennox', 'Chrissie Hynde'], 0),
      Q('Which charity single did Band Aid release in 1984?', ['“We Are the World”', '“Feed the World”', '“Do They Know It’s Christmas?”', '“Heal the World”'], 2),
      Q('Who had the 1994 Christmas number one with “Stay Another Day”?', ['Take That', 'East 17', 'Boyzone', 'Blue'], 1),
      Q('Who wrote and sang “Last Christmas” with Wham!?', ['Andrew Ridgeley', 'Elton John', 'George Michael', 'Boy George'], 2),
      Q('Who sang “Driving Home for Christmas”?', ['Chris Rea', 'Cliff Richard', 'Shakin’ Stevens', 'Paul McCartney'], 0),
      Q('Which Spice Girls song was the Christmas number one in 1996?', ['“Wannabe”', '“Goodbye”', '“Too Much”', '“2 Become 1”'], 3)
    ] },
    { id: 'twenty-tens', name: 'Twenty-tens and now', questions: [
      Q('Who released the album “21” in 2011?', ['Adele', 'Amy Winehouse', 'Duffy', 'Lily Allen'], 0),
      Q('Which Ed Sheeran song begins “The club isn’t the best place to find a lover”?', ['“Perfect”', '“Shape of You”', '“Bad Habits”', '“Thinking Out Loud”'], 1),
      Q('Which singer had a 2019 hit with “Someone You Loved”?', ['Sam Smith', 'George Ezra', 'Lewis Capaldi', 'Tom Grennan'], 2),
      Q('Which singer released “Bad Guy” in 2019?', ['Billie Eilish', 'Lorde', 'Olivia Rodrigo', 'Dua Lipa'], 0),
      Q('Which band did Harry Styles first find fame with?', ['The Wanted', 'JLS', 'One Direction', 'Union J'], 2),
      Q('Which singer released “drivers license” in 2021?', ['Billie Eilish', 'Olivia Rodrigo', 'Ariana Grande', 'Miley Cyrus'], 1),
      Q('Which Dua Lipa album came out in 2020?', ['“Future Nostalgia”', '“Golden Hour”', '“Lover”', '“Chromatica”'], 0),
      Q('“Happy” by Pharrell Williams was written for which film?', ['“Trolls”', '“Sing”', '“Minions”', '“Despicable Me 2”'], 3)
    ] }
  ],
  film: [
    { id: 'christmas-films', name: 'Christmas films', questions: [
      Q('In “Home Alone”, what is the name of the boy left behind?', ['Buzz', 'Kevin', 'Billy', 'Charlie'], 1),
      Q('Who plays Buddy in “Elf”?', ['Jim Carrey', 'Steve Carell', 'Will Ferrell', 'Adam Sandler'], 2),
      Q('In “Love Actually”, who plays the Prime Minister?', ['Hugh Grant', 'Colin Firth', 'Liam Neeson', 'Bill Nighy'], 0),
      Q('In “The Muppet Christmas Carol”, who plays Scrooge?', ['Patrick Stewart', 'Michael Caine', 'Albert Finney', 'Alastair Sim'], 1),
      Q('Which film is set in Nakatomi Plaza on Christmas Eve?', ['“Lethal Weapon”', '“Gremlins”', '“Die Hard”', '“Batman Returns”'], 2),
      Q('“It’s a Wonderful Life” is set in which town?', ['Bedford Falls', 'Pottersville Heights', 'Springfield', 'Hill Valley'], 0),
      Q('What is the name of the Grinch’s dog?', ['Rex', 'Toto', 'Buddy', 'Max'], 3),
      Q('In “The Polar Express”, where is the train going?', ['Lapland', 'The North Pole', 'Alaska', 'Greenland'], 1)
    ] },
    { id: 'animation', name: 'Animation', questions: [
      Q('In “Monsters, Inc.”, what is the name of the little girl?', ['Dot', 'Lilo', 'Boo', 'Penny'], 2),
      Q('In “Toy Story”, who owns Woody and Buzz?', ['Andy', 'Sid', 'Al', 'Danny'], 0),
      Q('Which film features the song “Circle of Life”?', ['“Tarzan”', '“The Lion King”', '“The Jungle Book”', '“Madagascar”'], 1),
      Q('What is the name of Shrek’s wife?', ['Fiona', 'Aurora', 'Belle', 'Giselle'], 0),
      Q('In “Up”, what lifts Carl’s house into the air?', ['A hot-air balloon', 'A tornado', 'A rocket', 'Thousands of balloons'], 3),
      Q('Which studio made “Spirited Away”?', ['Pixar', 'Aardman', 'Studio Ghibli', 'DreamWorks'], 2),
      Q('In “Frozen”, what is the name of Anna’s sister?', ['Ariel', 'Elsa', 'Moana', 'Merida'], 1),
      Q('In “Ratatouille”, what is the rat’s name?', ['Remy', 'Emile', 'Linguini', 'Gusteau'], 0)
    ] }
  ],
  food: [
    { id: 'christmas-dinner', name: 'Christmas dinner', questions: [
      Q('In Britain, what are pigs in blankets wrapped in?', ['Pastry', 'Bacon', 'Cabbage', 'Ham'], 1),
      Q('What was traditionally hidden in a Christmas pudding?', ['A ring', 'A walnut', 'A silver coin', 'A bean'], 2, 'A silver sixpence, for luck.'),
      Q('Which spirit is traditionally poured over a Christmas pudding and set alight?', ['Brandy', 'Gin', 'Vodka', 'Whisky'], 0),
      Q('Stollen is a Christmas bread from which country?', ['Sweden', 'Austria', 'Poland', 'Germany'], 3),
      Q('Panettone comes from which country?', ['Italy', 'Spain', 'France', 'Portugal'], 0),
      Q('Which nuts are roasted “on an open fire” in “The Christmas Song”?', ['Walnuts', 'Chestnuts', 'Hazelnuts', 'Almonds'], 1),
      Q('What is the main filling of a traditional mince pie today?', ['Minced beef', 'Marzipan', 'Dried fruit and spices', 'Apple'], 2),
      Q('Which sauce, made with berries, is traditionally served with turkey?', ['Mint sauce', 'Apple sauce', 'Redcurrant jelly', 'Cranberry sauce'], 3)
    ] },
    { id: 'kitchen', name: 'In the kitchen', questions: [
      Q('What is the main ingredient of guacamole?', ['Avocado', 'Courgette', 'Peas', 'Lime'], 0),
      Q('Which pulse is hummus made from?', ['Lentils', 'Butter beans', 'Chickpeas', 'Split peas'], 2),
      Q('Which pasta is shaped like little bow ties?', ['Fusilli', 'Farfalle', 'Penne', 'Rigatoni'], 1),
      Q('Which spice gives paella its yellow colour?', ['Turmeric', 'Paprika', 'Cumin', 'Saffron'], 3),
      Q('What is tofu made from?', ['Rice', 'Soya beans', 'Chickpeas', 'Wheat'], 1),
      Q('Which vegetable is sauerkraut made from?', ['Cabbage', 'Onion', 'Beetroot', 'Cucumber'], 0),
      Q('What does “al dente” mean for pasta?', ['Covered in sauce', 'Cooked until soft', 'Firm to the bite', 'Served cold'], 2),
      Q('Which cheese goes on a classic Margherita pizza?', ['Cheddar', 'Parmesan', 'Ricotta', 'Mozzarella'], 3)
    ] }
  ],
  nature: [
    { id: 'winter', name: 'Winter and the cold', questions: [
      Q('Which bird is most often seen on British Christmas cards?', ['Wren', 'Robin', 'Blackbird', 'Blue tit'], 1),
      Q('What are reindeer called in North America?', ['Elk', 'Moose', 'Caribou', 'Wapiti'], 2),
      Q('What is an animal’s long winter sleep called?', ['Hibernation', 'Migration', 'Estivation', 'Moulting'], 0),
      Q('How many sides does a snowflake have?', ['Four', 'Five', 'Eight', 'Six'], 3),
      Q('Which is the largest species of penguin?', ['King', 'Emperor', 'Gentoo', 'Adélie'], 1),
      Q('Polar bears live around which pole?', ['The North Pole', 'The South Pole', 'Both', 'Neither'], 0),
      Q('Which evergreen with red berries has prickly leaves?', ['Ivy', 'Mistletoe', 'Holly', 'Yew'], 2),
      Q('Mistletoe has berries of which colour?', ['Red', 'Black', 'Blue', 'White'], 3)
    ] },
    { id: 'body', name: 'The human body', questions: [
      Q('How many bones are there in an adult human body?', ['106', '206', '306', '406'], 1),
      Q('What is the largest organ of the human body?', ['The liver', 'The lungs', 'The skin', 'The brain'], 2),
      Q('Which blood cells carry oxygen?', ['Red blood cells', 'White blood cells', 'Platelets', 'Plasma cells'], 0),
      Q('Where is the smallest bone in the body?', ['The toe', 'The nose', 'The wrist', 'The ear'], 3),
      Q('How many chambers does the human heart have?', ['Two', 'Four', 'Three', 'Six'], 1),
      Q('Which part of the eye is coloured?', ['The iris', 'The pupil', 'The retina', 'The lens'], 0),
      Q('What is the hardest substance in the human body?', ['Bone', 'Cartilage', 'Tooth enamel', 'Fingernail'], 2),
      Q('How many teeth does an adult usually have, wisdom teeth included?', ['28', '30', '36', '32'], 3)
    ] }
  ],
  history: [
    { id: 'firsts', name: 'Inventions and firsts', questions: [
      Q('Who was granted the first patent for the telephone, in 1876?', ['Thomas Edison', 'Alexander Graham Bell', 'Guglielmo Marconi', 'Nikola Tesla'], 1),
      Q('Who was the first person to walk on the Moon?', ['Buzz Aldrin', 'Yuri Gagarin', 'Neil Armstrong', 'Michael Collins'], 2),
      Q('Which brothers made the first powered aeroplane flight, in 1903?', ['The Wright brothers', 'The Montgolfier brothers', 'The Lumière brothers', 'The Grimm brothers'], 0),
      Q('Who invented the World Wide Web?', ['Bill Gates', 'Steve Jobs', 'Alan Turing', 'Tim Berners-Lee'], 3),
      Q('Who discovered penicillin in 1928?', ['Louis Pasteur', 'Alexander Fleming', 'Edward Jenner', 'Joseph Lister'], 1),
      Q('Who was the first woman to win a Nobel Prize?', ['Marie Curie', 'Florence Nightingale', 'Rosalind Franklin', 'Ada Lovelace'], 0),
      Q('In which year did the Titanic sink?', ['1905', '1918', '1912', '1921'], 2),
      Q('Who was the first person in space?', ['Neil Armstrong', 'John Glenn', 'Alan Shepard', 'Yuri Gagarin'], 3)
    ] },
    { id: 'christmas-past', name: 'Christmas past', questions: [
      Q('Whose husband, Prince Albert, helped make Christmas trees popular in Britain?', ['Queen Anne', 'Queen Victoria', 'Queen Elizabeth I', 'Queen Mary'], 1),
      Q('Who wrote “A Christmas Carol”?', ['Charles Dickens', 'Thomas Hardy', 'Lewis Carroll', 'Rudyard Kipling'], 0),
      Q('In which year was the Christmas truce on the Western Front?', ['1916', '1918', '1914', '1939'], 2),
      Q('Which country gives London the Trafalgar Square Christmas tree each year?', ['Sweden', 'Finland', 'Canada', 'Norway'], 3),
      Q('Which king gave the first royal Christmas broadcast, in 1932?', ['Edward VII', 'George V', 'Edward VIII', 'George VI'], 1),
      Q('The first commercial Christmas card was sent in which decade?', ['1840s', '1790s', '1900s', '1920s'], 0, 'Sir Henry Cole’s card of 1843.'),
      Q('Christmas celebrations were banned in England in the 1640s and 1650s, during whose time in power?', ['Henry VIII', 'Charles II', 'Oliver Cromwell', 'James I'], 2),
      Q('On which date does Boxing Day fall?', ['24 December', '27 December', '1 January', '26 December'], 3)
    ] }
  ],
  geography: [
    { id: 'landmarks', name: 'Wonders and landmarks', questions: [
      Q('In which city is the Colosseum?', ['Athens', 'Rome', 'Istanbul', 'Naples'], 1),
      Q('Which country is home to Machu Picchu?', ['Peru', 'Mexico', 'Bolivia', 'Chile'], 0),
      Q('The Great Barrier Reef lies off which country?', ['New Zealand', 'Indonesia', 'Australia', 'Fiji'], 2),
      Q('In which city is the Sagrada Família?', ['Madrid', 'Lisbon', 'Seville', 'Barcelona'], 3),
      Q('Which country has the Taj Mahal?', ['Pakistan', 'India', 'Nepal', 'Bangladesh'], 1),
      Q('Mount Kilimanjaro is in which country?', ['Tanzania', 'Kenya', 'Uganda', 'Ethiopia'], 0),
      Q('Which river runs through the Grand Canyon?', ['The Mississippi', 'The Rio Grande', 'The Colorado', 'The Missouri'], 2),
      Q('In which country is the ancient city of Petra?', ['Egypt', 'Turkey', 'Greece', 'Jordan'], 3)
    ] },
    { id: 'christmas-world', name: 'Christmas around the world', questions: [
      Q('Rovaniemi, the “official home of Santa Claus”, is in which country?', ['Norway', 'Finland', 'Iceland', 'Sweden'], 1),
      Q('In Australia, Christmas falls in which season?', ['Summer', 'Autumn', 'Winter', 'Spring'], 0),
      Q('“Silent Night” was first sung in which country?', ['Germany', 'Switzerland', 'Austria', 'England'], 2, 'In Oberndorf, in 1818.'),
      Q('Christmas Island is a territory of which country?', ['New Zealand', 'The United Kingdom', 'France', 'Australia'], 3),
      Q('In which country is a KFC meal a popular Christmas tradition?', ['South Korea', 'Japan', 'China', 'Thailand'], 1),
      Q('Poinsettias first came from which country?', ['Mexico', 'Brazil', 'Spain', 'India'], 0),
      Q('In which city is the Rockefeller Center Christmas tree?', ['Chicago', 'Boston', 'New York', 'Washington'], 2),
      Q('What is the capital of Norway?', ['Bergen', 'Stockholm', 'Copenhagen', 'Oslo'], 3)
    ] }
  ]
};
