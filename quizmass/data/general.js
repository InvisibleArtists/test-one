// More built-in rounds: the next-lyric round, and the food, nature, history
// and geography rounds. Same shape as questions.js.
//
// "Finish the Line" sticks to old songs that are out of copyright, so the
// lines can be printed here in full.

const q = (q, a, c, note) => ({ q, a, c, note });

module.exports = {
  rounds: [
    {
      id: 'finish-the-line',
      name: 'Finish the Line',
      kind: 'lyric',
      topic: 'music',
      blurb: 'Old songs everybody knows. What comes next?',
      questions: [
        q('“Twinkle, twinkle, little star, how I wonder what you are…”',
          ['Like a diamond in the sky', 'Up above the world so high', 'When the blazing sun is gone', 'Shining through the night so far'], 1,
          'Jane Taylor wrote the words in 1806. The diamond comes one line later.'),
        q('“Should auld acquaintance be forgot, and never brought to mind? Should auld acquaintance be forgot…”',
          ['For the sake of auld lang syne', 'We’ll take a cup of kindness yet', 'And auld lang syne', 'And days of long ago'], 2,
          'Robert Burns, 1788. “For the sake of” is what everyone sings and nobody wrote.'),
        q('“Daisy, Daisy, give me your answer, do…”',
          ['I’m half crazy, all for the love of you', 'It won’t be a stylish marriage', 'I can’t afford a carriage', 'You’ll look sweet upon the seat'], 0,
          '“Daisy Bell”, Harry Dacre, 1892.'),
        q('“It’s a long way to Tipperary, it’s a long way to go. It’s a long way to Tipperary…”',
          ['Goodbye, Piccadilly', 'Farewell, Leicester Square', 'But my heart’s right there', 'To the sweetest girl I know'], 3,
          'Jack Judge, 1912.'),
        q('“Oh, the grand old Duke of York, he had ten thousand men…”',
          ['And he marched them down again', 'He marched them up to the top of the hill', 'And when they were up, they were up', 'He marched them off to war'], 1,
          'A nursery rhyme at least two hundred years old.'),
        q('“Jingle bells, jingle bells, jingle all the way…”',
          ['In a one-horse open sleigh', 'Dashing through the snow', 'Oh, what fun it is to ride', 'Bells on bobtail ring'], 2,
          'James Lord Pierpont, 1857. It was first published as “The One Horse Open Sleigh”.'),
        q('“Good King Wenceslas looked out, on the Feast of Stephen…”',
          ['When the snow lay round about', 'Deep and crisp and even', 'Brightly shone the moon that night', 'Though the frost was cruel'], 0,
          'John Mason Neale, 1853.'),
        q('“Amazing grace, how sweet the sound…”',
          ['I once was lost, but now am found', 'Was blind, but now I see', 'And grace will lead me home', 'That saved a wretch like me'], 3,
          'John Newton, a former slave-ship captain, wrote it in the 1770s.')
      ]
    },
    {
      id: 'food-and-drink',
      name: 'Food for Thought',
      kind: 'quiz',
      topic: 'food',
      blurb: 'Eight questions to chew over.',
      questions: [
        q('Which country does halloumi cheese come from?', ['Greece', 'Cyprus', 'Turkey', 'Lebanon'], 1, 'It has had protected status in the EU since 2021.'),
        q('Which spice comes from a crocus flower?', ['Turmeric', 'Paprika', 'Saffron', 'Cardamom'], 2, 'Each flower gives three threads, which is why it costs so much.'),
        q('Which pasta has a name that means “little worms”?', ['Vermicelli', 'Linguine', 'Farfalle', 'Penne'], 0, 'Linguine are little tongues and farfalle are butterflies.'),
        q('Which nut is marzipan made from?', ['Hazelnut', 'Walnut', 'Pistachio', 'Almond'], 3, 'Ground almonds and sugar.'),
        q('Which fruit is dried to make a prune?', ['Plum', 'Fig', 'Date', 'Apricot'], 0, ''),
        q('The Bakewell tart is named after a town in which county?', ['Yorkshire', 'Devon', 'Derbyshire', 'Lancashire'], 2, 'In Bakewell itself they will sell you a Bakewell pudding.'),
        q('Which vegetable gives borscht its colour?', ['Red cabbage', 'Beetroot', 'Tomato', 'Red pepper'], 1, ''),
        q('What is tofu made from?', ['Rice', 'Chickpeas', 'Coconut', 'Soya beans'], 3, 'Set soya milk, pressed into blocks.')
      ]
    },
    {
      id: 'natural-world',
      name: 'The Natural World',
      kind: 'quiz',
      topic: 'nature',
      blurb: 'Fur, feathers, fins and leaves.',
      questions: [
        q('What is the largest animal known to have lived?', ['African elephant', 'Sperm whale', 'Blue whale', 'Whale shark'], 2, 'Up to about 30 metres long, and bigger than any dinosaur we know of.'),
        q('What is a group of lions called?', ['A pack', 'A pride', 'A herd', 'A troop'], 1, ''),
        q('How many hearts does an octopus have?', ['Three', 'One', 'Two', 'Eight'], 0, 'Two pump blood through the gills and one pumps it round the body.'),
        q('Which bird lays the largest egg?', ['Emu', 'Albatross', 'Mute swan', 'Ostrich'], 3, 'About the weight of two dozen hen’s eggs.'),
        q('Which is the tallest kind of tree in the world?', ['Coast redwood', 'Giant sequoia', 'Douglas fir', 'English oak'], 0, 'The tallest stands over 115 metres. The giant sequoia is the biggest by volume.'),
        q('Which is the only mammal that can truly fly?', ['Flying squirrel', 'Sugar glider', 'Bat', 'Colugo'], 2, 'The others only glide.'),
        q('What is the fastest animal on land?', ['Lion', 'Cheetah', 'Pronghorn', 'Greyhound'], 1, 'Around 60 miles an hour, in short bursts.'),
        q('Which gas do plants take in from the air to make their food?', ['Oxygen', 'Nitrogen', 'Hydrogen', 'Carbon dioxide'], 3, '')
      ]
    },
    {
      id: 'way-back-when',
      name: 'Way Back When',
      kind: 'quiz',
      topic: 'history',
      blurb: 'Dates, battles, kings and queens.',
      questions: [
        q('In which year was the Battle of Hastings?', ['1066', '1215', '1415', '966'], 0, 'William of Normandy beat King Harold on 14 October.'),
        q('How many wives did Henry VIII have?', ['Four', 'Five', 'Six', 'Eight'], 2, 'Divorced, beheaded, died, divorced, beheaded, survived.'),
        q('In which year did the Great Fire of London break out?', ['1566', '1666', '1605', '1766'], 1, 'It began in a bakery on Pudding Lane.'),
        q('Which ship sank on its first voyage in April 1912?', ['Lusitania', 'Britannic', 'Mary Rose', 'Titanic'], 3, ''),
        q('Who was the first person to walk on the Moon?', ['Buzz Aldrin', 'Neil Armstrong', 'Yuri Gagarin', 'Michael Collins'], 1, '21 July 1969, by British clocks.'),
        q('Who was the first woman to be Prime Minister of the United Kingdom?', ['Margaret Thatcher', 'Theresa May', 'Barbara Castle', 'Nancy Astor'], 0, 'From 1979 to 1990.'),
        q('Which wall came down in November 1989?', ['Hadrian’s Wall', 'The Great Wall', 'The Berlin Wall', 'The Western Wall'], 2, 'It had divided the city since 1961.'),
        q('Which people built Machu Picchu?', ['The Aztecs', 'The Maya', 'The Olmecs', 'The Incas'], 3, 'High in the Andes of Peru, in the fifteenth century.')
      ]
    },
    {
      id: 'around-the-world',
      name: 'Around the World',
      kind: 'quiz',
      topic: 'geography',
      blurb: 'Capitals, rivers, mountains and maps.',
      questions: [
        q('What is the capital of Australia?', ['Sydney', 'Melbourne', 'Canberra', 'Perth'], 2, 'Built as a compromise between the other two.'),
        q('Which is the longest river in the United Kingdom?', ['Thames', 'Severn', 'Trent', 'Tay'], 1, '220 miles, a few more than the Thames.'),
        q('Which country has the most people?', ['India', 'China', 'United States', 'Indonesia'], 0, 'India passed China in 2023, by the United Nations’ count.'),
        q('Which is the smallest country in the world?', ['Monaco', 'San Marino', 'Liechtenstein', 'Vatican City'], 3, ''),
        q('On which continent is the Sahara?', ['Asia', 'Africa', 'Australia', 'South America'], 1, ''),
        q('Mount Everest stands on the border of Nepal and which other country?', ['India', 'Bhutan', 'China', 'Pakistan'], 2, ''),
        q('Which is the largest state in the USA by area?', ['Alaska', 'Texas', 'California', 'Montana'], 0, 'More than twice the size of Texas.'),
        q('What is the capital of Canada?', ['Toronto', 'Montreal', 'Vancouver', 'Ottawa'], 3, '')
      ]
    }
  ].map((r) => Object.assign(r, {
    questions: r.questions.map((x) => x.note ? x : { q: x.q, a: x.a, c: x.c })
  }))
};
