// Built-in party rounds: the ones that are more game than quiz.
//
//   emoji     a film or a song written in emojis, four answers
//   closest   a number question: everyone types a guess, nearest wins
//   likely    "who is most likely to…": vote for someone in the room
//   bluff     an odd question: everyone writes a fake answer, then all
//             try to pick the real one out of the fakes
//   charades  one person's phone has the prompt, and they act it out
//   wager     double or nothing: stake your points, then answer
//
// The emojis are kept to plain ones that every phone and telly can draw:
// no flags and no joined-up figures.

const pick = (q, a, c, note) => {
  const out = { q, a, c };
  if (note) out.note = note;
  return out;
};
const number = (q, n, unit, note) => {
  const out = { q, n, a: [String(n)], c: 0 };
  if (unit) out.unit = unit;
  if (note) out.note = note;
  return out;
};
const ask = (q) => ({ q, a: [], c: 0 });
const rather = (one, other) => ({ q: 'Would you rather…', a: [one, other], c: 0 });
// The real answer, then two lies of the house's own, so there is always
// something to pick from even if nobody writes one.
const bluff = (q, truth, lies, note) => {
  const out = { q, a: [truth], c: 0, d: lies };
  if (note) out.note = note;
  return out;
};
const act = (q, hint) => ({ q, hint, a: [q], c: 0 });
const stake = (hint, q, a, c, note) => Object.assign(pick(q, a, c, note), { hint });

module.exports = {
  rounds: [
    {
      id: 'emoji-films',
      name: 'Emoji Films',
      kind: 'emoji',
      topic: 'film',
      also: ['christmas'],
      blurb: 'A Christmas film told in four little pictures. Which one is it?',
      questions: [
        pick('🏠👦😱🎄', ['Home Alone', 'Elf', 'The Santa Clause', 'Jingle All the Way'], 0),
        pick('🧝🍝🍁🗽', ['Arthur Christmas', 'Elf', 'Fred Claus', 'Noelle'], 1, 'Spaghetti with maple syrup, in New York.'),
        pick('🚂❄️🎫🔔', ['The Snowman', 'Klaus', 'The Polar Express', 'Arthur Christmas'], 2),
        pick('🐸🐷👻🎩', ['Scrooged', 'A Christmas Carol', 'The Muppet Christmas Carol', 'Scrooge'], 2),
        pick('💚😠🎁⛰️', ['Shrek the Halls', 'The Grinch', 'Elf', 'Gremlins'], 1),
        pick('⛄🥕👸❄️', ['The Snowman', 'Jack Frost', 'Frozen', 'The Snow Queen'], 2),
        pick('🎃💀🎅🌙', ['Corpse Bride', 'Coraline', 'Hocus Pocus', 'The Nightmare Before Christmas'], 3),
        pick('💕🛬🎤🎄', ['The Holiday', 'Love Actually', 'Last Christmas', 'Bridget Jones’s Diary'], 1, 'It opens and closes at the arrivals gate.'),
        pick('👼🔔🌉💵', ['Miracle on 34th Street', 'It’s a Wonderful Life', 'The Bishop’s Wife', 'White Christmas'], 1, 'Every time a bell rings, an angel gets his wings.'),
        pick('🏠🔁🏡💑', ['Home Alone', 'Love Actually', 'The Holiday', 'Four Christmases'], 2, 'A house swap for Christmas.'),
        pick('🐻🧳🥪🚉', ['Paddington', 'The Jungle Book', 'Ted', 'Winnie the Pooh'], 0),
        pick('🏢💥👮🎄', ['Lethal Weapon', 'Die Hard', 'Home Alone 2', 'The Long Kiss Goodnight'], 1)
      ]
    },
    {
      id: 'emoji-songs',
      name: 'Emoji Christmas Songs',
      kind: 'emoji',
      topic: 'music',
      also: ['christmas'],
      blurb: 'A Christmas song in a handful of little pictures. Name that tune without hearing a note.',
      questions: [
        pick('🔔🔔🎸', ['Jingle Bells', 'Jingle Bell Rock', 'Ding Dong Merrily on High', 'Silver Bells'], 1),
        pick('⛄🎩❄️', ['Let It Snow', 'Walking in the Air', 'Frosty the Snowman', 'Winter Wonderland'], 2),
        pick('🦌🔴👃', ['Rudolph the Red-Nosed Reindeer', 'Run Rudolph Run', 'Up on the Housetop', 'Here Comes Santa Claus'], 0),
        pick('🤫🌃', ['O Holy Night', 'Silent Night', 'In the Bleak Midwinter', 'Fairytale of New York'], 1),
        pick('🎅➡️🏘️', ['Santa Baby', 'Here Comes Santa Claus', 'Santa Claus Is Comin’ to Town', 'I Saw Mommy Kissing Santa Claus'], 2),
        pick('🚗🏠🎄', ['I’ll Be Home for Christmas', 'Driving Home for Christmas', 'Christmas Wrapping', 'Stay Another Day'], 1),
        pick('👑👑👑', ['Good King Wenceslas', 'We Three Kings', 'The First Noel', 'O Come, All Ye Faithful'], 1),
        pick('🥁👦', ['The Little Drummer Boy', 'Little Donkey', 'Mary’s Boy Child', 'Stop the Cavalry'], 0),
        pick('⚪🎄', ['Blue Christmas', 'Winter Wonderland', 'White Christmas', 'Let It Snow'], 2),
        pick('🎸💃🎄', ['Step into Christmas', 'Jingle Bell Rock', 'Merry Xmas Everybody', 'Rockin’ Around the Christmas Tree'], 3),
        pick('🚶☁️⛄', ['Walking in the Air', 'Winter Wonderland', 'Frosty the Snowman', 'Let It Snow'], 0),
        pick('🔙🎄💔', ['Blue Christmas', 'Lonely This Christmas', 'Last Christmas', 'Stay Another Day'], 2)
      ]
    },
    {
      id: 'closest-wins',
      name: 'Closest Wins',
      kind: 'closest',
      topic: 'mixed',
      blurb: 'Nobody knows these exactly. Type your best guess: the nearest takes the points.',
      questions: [
        number('Add up every present in The Twelve Days of Christmas, counting each day’s lot again. How many gifts is that?', 364, 'gifts', 'One for nearly every day of the year.'),
        number('In what year was A Christmas Carol first published?', 1843),
        number('How long is the film Home Alone, in minutes?', 103, 'minutes'),
        number('In what year was the monarch’s Christmas message first shown on television?', 1957, '', 'It began on the wireless in 1932.'),
        number('In what year did Band Aid release Do They Know It’s Christmas?', 1984),
        number('How many keys are there on a full-size piano?', 88, 'keys'),
        number('How many bones are there in a grown-up’s body?', 206, 'bones'),
        number('How high is Ben Nevis, in metres?', 1345, 'metres'),
        number('How many countries are members of the United Nations?', 193, 'countries'),
        number('How many dots are there on a pair of dice?', 42, 'dots'),
        number('How many minutes are there in a day?', 1440, 'minutes'),
        number('How tall is the Eiffel Tower, in metres, to the very tip?', 330, 'metres')
      ]
    },
    {
      id: 'would-you-rather',
      name: 'Would You Rather',
      kind: 'rather',
      topic: 'mixed',
      blurb: 'Two daft choices and no right answer. Score by siding with most of the room.',
      questions: [
        rather('have nipples the size of pizzas', 'have pizzas the size of nipples'),
        rather('have fingers as long as your legs', 'have legs as short as your fingers'),
        rather('sneeze glitter', 'burp Christmas carols'),
        rather('have a nose that honks when you laugh', 'have feet that squeak when you walk'),
        rather('only be able to whisper', 'only be able to shout'),
        rather('eat a sprout-flavoured ice cream', 'eat an ice-cream-flavoured sprout'),
        rather('have Christmas every week', 'have your birthday every month'),
        rather('fight one horse-sized duck', 'fight a hundred duck-sized horses'),
        rather('have spaghetti for hair', 'sweat gravy'),
        rather('always have to hop everywhere', 'always have to walk backwards'),
        rather('have a pet dragon the size of a cat', 'have a pet cat the size of a dragon'),
        rather('be able to talk to animals', 'be able to speak every language'),
        rather('never eat chocolate again', 'never eat cheese again'),
        rather('have hiccups for a year', 'feel a sneeze coming for a year and never sneeze'),
        rather('wear wet socks for ever', 'wear a scratchy Christmas jumper for ever'),
        rather('have a rewind button for your life', 'have a pause button for your life'),
        rather('live in a gingerbread house', 'live in an igloo'),
        rather('be Santa for one night', 'be the King for one day'),
        rather('have a tail that wags when you are happy', 'have ears that go red when you fib'),
        rather('only eat Christmas dinner for a year', 'never eat Christmas dinner again'),
        rather('have hands for feet', 'have feet for hands'),
        rather('be three feet tall', 'be nine feet tall'),
        rather('always smell faintly of onions', 'always hear faint bagpipes'),
        rather('have a personal theme tune that plays when you walk in', 'have a laugh track after everything you say'),
        rather('be chased by one angry goose every day', 'be followed by fifty friendly pigeons for ever'),
        rather('have to sing everything you say', 'have to dance everywhere you go'),
        rather('give up your phone for a month', 'give up your bed for a month'),
        rather('have teeth made of chocolate', 'have hair made of candyfloss'),
        rather('know when the biscuits will run out', 'know who ate the last one'),
        rather('meet your great-great-grandchildren', 'meet your great-great-grandparents'),
        rather('have eyebrows that never stop growing', 'have no eyebrows at all'),
        rather('be stuck in a lift with a brass band', 'be stuck in a lift with a hungry toddler'),
        rather('wake up as a different animal each Monday', 'wake up in a different country each Monday'),
        rather('have every film spoiled', 'have every present spoiled'),
        rather('be the funniest person in the room', 'be the cleverest person in the room'),
        rather('have a snowman who comes to life', 'have a reindeer who can fly'),
        rather('eat cereal with orange juice', 'eat chips with custard'),
        rather('be able to fly, but only as fast as you walk', 'be able to turn invisible, but only when nobody is looking'),
        rather('lose every board game for ever', 'never be allowed to play one again'),
        rather('have a doorbell for a belly button', 'have a car horn for a sneeze')
      ]
    },
    {
      id: 'most-niche-wins',
      name: 'Most Niche Wins',
      kind: 'niche',
      topic: 'mixed',
      blurb: 'Type the most obscure answer you can think of. The host picks the most niche, and it has to be real.',
      questions: [
        ask('Name a cheese.'),
        ask('Name a Christmas song.'),
        ask('Name a film with a dog in it.'),
        ask('Name a British town or village.'),
        ask('Name a biscuit.'),
        ask('Name a bird.'),
        ask('Name a board game.'),
        ask('Name a sitcom.'),
        ask('Name a vegetable.'),
        ask('Name a character from a children’s book.'),
        ask('Name a football club.'),
        ask('Name something you would find in a toolbox.'),
        ask('Name a band from the 1980s.'),
        ask('Name a sweet or chocolate bar that is no longer made.'),
        ask('Name a capital city.'),
        ask('Name a sport played at the Olympics.')
      ]
    },
    {
      id: 'most-likely',
      name: 'Most Likely To',
      kind: 'likely',
      topic: 'mixed',
      only: ['christmas'],
      blurb: 'No right answers. Vote for whoever fits best, and score if the room agrees with you.',
      questions: [
        ask('Who is most likely to fall asleep before the King’s speech?'),
        ask('Who is most likely to eat the last chocolate in the tin?'),
        ask('Who is most likely to have peeked at their presents?'),
        ask('Who is most likely to burn the roast potatoes?'),
        ask('Who is most likely to cheat at a board game?'),
        ask('Who is most likely to still be in pyjamas at lunchtime?'),
        ask('Who is most likely to start singing a carol with no warning?'),
        ask('Who is most likely to forget where they hid a present?'),
        ask('Who is most likely to cry at a Christmas advert?'),
        ask('Who is most likely to give away a present they were given?'),
        ask('Who is most likely to fall asleep in front of the film?'),
        ask('Who is most likely to win this quiz?')
      ]
    },
    {
      id: 'bluff-words',
      name: 'Bluff: Odd Words',
      kind: 'bluff',
      topic: 'mixed',
      blurb: 'Nobody knows the answer, so make one up. Fool the others with your fake, then spot the real one.',
      questions: [
        bluff('What is a tittle?', 'The dot over an i or a j', ['A small Tudor biscuit', 'The knot at the end of a thread']),
        bluff('What is an aglet?', 'The tip on the end of a shoelace', ['A young eagle', 'The notch in the end of an arrow']),
        bluff('Where on your body is your glabella?', 'Between your eyebrows', ['Behind your knee', 'Under your tongue']),
        bluff('What is a lunula?', 'The pale half-moon at the base of a fingernail', ['A small moth that flies by day', 'A Roman soup spoon']),
        bluff('What is borborygmus?', 'A rumbling tummy', ['A fear of long words', 'A fungus that grows on oak trees']),
        bluff('What is the punt of a wine bottle?', 'The dent in the bottom', ['The foil over the cork', 'The last glass left in it']),
        bluff('What does a vexillologist study?', 'Flags', ['Insect bites', 'Old maps']),
        bluff('In the oldest words of The Twelve Days of Christmas, the four calling birds were “colly birds”. What is a colly bird?', 'A blackbird', ['A collared dove', 'A singing canary'], 'Colly meant black as coal.'),
        bluff('What is petrichor?', 'The smell of rain on dry ground', ['A stone turned up by a plough', 'The green crust on old copper']),
        bluff('What is a ferrule?', 'The metal band that holds the rubber on a pencil', ['A young ferret', 'A small river ferry']),
        bluff('What is a snollygoster?', 'A clever person with no principles', ['A Victorian sweet made of treacle', 'A sneeze that will not come']),
        bluff('Where on your body is your philtrum?', 'The groove between your nose and top lip', ['The soft part of your earlobe', 'The arch of your foot'])
      ]
    },
    {
      id: 'christmas-charades',
      name: 'Christmas Charades',
      kind: 'charades',
      topic: 'mixed',
      only: ['christmas'],
      blurb: 'One phone gets the secret. Act it out with no talking, and score with whoever shouts it first.',
      questions: [
        act('Home Alone', 'A film'),
        act('Wrapping a present', 'Something you do'),
        act('Jingle Bells', 'A song'),
        act('Father Christmas stuck in the chimney', 'A sorry sight'),
        act('Frozen', 'A film'),
        act('Pulling a cracker', 'Something you do'),
        act('Rudolph the Red-Nosed Reindeer', 'A song'),
        act('Untangling the fairy lights', 'Something you do'),
        act('The Snowman', 'A film'),
        act('Carving the turkey', 'Something you do'),
        act('Silent Night', 'A song'),
        act('Building a snowman', 'Something you do')
      ]
    },
    {
      id: 'double-or-nothing',
      name: 'Double or Nothing',
      kind: 'wager',
      topic: 'mixed',
      only: ['christmas'],
      blurb: 'One for the end. See the subject, stake your points, then answer. Right and you win your stake; wrong and it is gone.',
      questions: [
        stake('Christmas films', 'In Home Alone, where is the family flying to for Christmas?', ['London', 'Paris', 'Rome', 'Florida'], 1),
        stake('Carols', 'In The Twelve Days of Christmas, what arrives on the seventh day?', ['Geese a-laying', 'Maids a-milking', 'Swans a-swimming', 'Ladies dancing'], 2),
        stake('Christmas trees', 'Which country sends London the Christmas tree in Trafalgar Square every year?', ['Sweden', 'Finland', 'Denmark', 'Norway'], 3, 'A thank-you for Britain’s help in the Second World War, every year since 1947.'),
        stake('Reindeer', 'Which of these reindeer is not in the poem that begins “’Twas the night before Christmas”?', ['Vixen', 'Prancer', 'Rudolph', 'Cupid'], 2, 'Rudolph came along more than a century later, in 1939.'),
        stake('Christmas pudding', 'What was traditionally stirred into a Christmas pudding for one lucky person to find?', ['A silver sixpence', 'A gold ring', 'A brass button', 'A whole walnut'], 0)
      ]
    }
  ]
};
