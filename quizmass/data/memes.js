// What Do You Meme? Famous six-second clips (most began on Vine), played
// from YouTube. Each one plays for a second or two and freezes; everyone
// picks what happens next, or what is said next, and then it plays on.
// `end` is where it freezes: early on purpose, so that nothing is given away,
// and the question says what has just been seen. Nobody has watched these
// freeze points on a telly yet: check them on the night, and nudge any
// that stop late.

const meme = (id, end, q, a, c, note) => ({ q, video: { id, start: 0, end }, a, c, note });

module.exports = {
  rounds: [{
    id: 'what-do-you-meme',
    name: 'What Do You Meme?',
    kind: 'whatnext',
    topic: 'mixed',
    blurb: 'Famous six-second clips from YouTube. What happens next? What do they say next?',
    questions: [
      meme('9sPthPleEKo', 2, 'He drives past a sign that says “Road work ahead”. What does he say next?',
        ['“Uh, yeah, I sure hope it does”', '“Not on my watch”', '“Better turn around, then”', '“Somebody call my boss”'], 0, 'Drew Gooden, on Vine.'),
      meme('bs53JQTuEc0', 1, 'A man steps out in his pants. What does he say next?',
        ['“Table for two?”', '“Hi, welcome to Chili’s”', '“We’re closed”', '“Who ordered the pizza?”'], 1, 'Adam Perkins, on Vine.'),
      meme('Zpr2BGoKLF0', 1.5, 'She runs towards a flock of geese. What does she shout next?',
        ['“Come here, ducks!”', '“Who let the birds out?”', '“Look at all those chickens!”', '“Dinner time!”'], 2, 'They were geese.'),
      meme('du-TY1GUFGk', 3, 'He tells us what day it is. What happens next?',
        ['He does a backflip', 'He falls off his chair', 'He bursts into song', 'He screams'], 3, '“It is Wednesday, my dudes.”'),
      meme('oY_2QQtv1fg', 3, 'He is in his mum’s car: “Broom broom!” What does his mum say next?',
        ['“Get out me car”', '“Mind the gears”', '“Where are we going?”', '“Seatbelt on”'], 0, 'Tish Simmonds, on Vine.'),
      meme('b47lTRdM8hg', 2, 'He is back at it again at Krispy Kreme. What happens next?',
        ['He drops a tray of doughnuts', 'He backflips into the shop’s sign', 'He slips on the wet floor', 'He salutes and walks out'], 1, 'He did not land it.'),
      meme('k-cavEKkirc', 1, 'He unwraps a present. What is inside?',
        ['A potato', 'A single sock', 'An avocado', 'A pineapple'], 2, '“It’s an avocado! Thanks…”'),
      meme('ScSp4mGIrdE', 1.5, 'Somebody makes him jump. What does he say he nearly dropped?',
        ['His phone', 'His cup of tea', 'His sandwich', 'His croissant'], 3, '“Stop! I could have dropped my croissant!”'),
      meme('cK7RCMFkT78', 1, 'She has a Christmas greeting for everyone. What is it?',
        ['“Merry Chrysler”', '“Happy Crimbo”', '“Merry Twixmas”', '“Jingle all the way”'], 0, 'Christine Sydelko, on Vine.'),
      meme('9__ZAwfmitg', 1, 'She reads a sign out loud, very slowly. What does the sign say?',
        ['Free guacamole', 'Fresh avocado', 'French toast', 'Fresh tomato'], 1, '“Fr-e-sh-a-voca-do.”'),
      meme('Hryj-AszEZc', 1.5, 'A little girl has something to tell the camera. What is it?',
        ['“I want a pony”', '“I am the boss”', '“I smell like beef”', '“I lost my shoe”'], 2, 'Ava Ryan, aged about four.'),
      meme('0EqSXDwTq6U', 8, 'Two brothers are sitting in a chair. What happens next?',
        ['The baby falls asleep', 'The big brother starts to sing', 'They both fall off the chair', 'The baby bites his brother’s finger'], 3, '“Charlie bit my finger”, 2007.')
    ]
  }]
};
