// Heads Up: one player has their back to the telly, which shows a name. They
// ask yes-or-no questions to work out who they are. Each turn has its own
// pile of names, shuffled, so no name comes up in two turns of one game.
// Everyone here should be known to a family of mixed ages.

module.exports = {
  rounds: [{
    id: 'heads-up',
    name: 'Heads Up',
    kind: 'headsup',
    topic: 'mixed',
    blurb: 'Back to the telly! Ask yes or no questions to work out who you are. 60 seconds a turn.',
    questions: [
      { q: 'Heads Up', names: ["Father Christmas", "Harry Potter", "The King", "Taylor Swift", "David Attenborough", "Paddington Bear", "Elsa from Frozen", "James Bond", "Mary Berry", "Spider-Man", "Ed Sheeran", "Mr Bean", "Cinderella", "David Beckham", "Shrek", "Adele", "Sherlock Holmes", "Mickey Mouse"], a: ["Father Christmas"], c: 0 },
      { q: 'Heads Up', names: ["Rudolph", "Darth Vader", "The Grinch", "Harry Kane", "Winnie the Pooh", "Beyoncé", "Wallace from Wallace and Gromit", "Ant and Dec", "Peter Pan", "Elton John", "Homer Simpson", "Mary Poppins", "Gary Lineker", "Batman", "Dolly Parton", "Peppa Pig", "Albert Einstein", "Buddy the Elf"], a: ["Rudolph"], c: 0 },
      { q: 'Heads Up', names: ["Frosty the Snowman", "Hermione Granger", "Paul McCartney", "Superman", "Willy Wonka", "Serena Williams", "Snow White", "Stephen Fry", "Bluey", "Freddie Mercury", "Robin Hood", "Lewis Hamilton", "The Gruffalo", "Michael Jackson", "Dumbledore", "Claudia Winkleman", "Yoda", "Kevin from Home Alone"], a: ["Frosty the Snowman"], c: 0 },
      { q: 'Heads Up', names: ["Scrooge", "Wonder Woman", "Harry Styles", "Postman Pat", "William Shakespeare", "Simon Cowell", "Buzz Lightyear", "Usain Bolt", "Mrs Claus", "Elvis Presley", "Captain Jack Sparrow", "Jamie Oliver", "Bart Simpson", "Lionel Messi", "Matilda", "Gordon Ramsay", "Thomas the Tank Engine", "Dua Lipa"], a: ["Scrooge"], c: 0 },
      { q: 'Heads Up', names: ["The Snowman", "Indiana Jones", "Kylie Minogue", "Olaf", "Andy Murray", "Dracula", "Queen Elizabeth II", "Luke Skywalker", "Bob the Builder", "Lady Gaga", "Tom Cruise", "Pikachu", "Mo Farah", "Alice in Wonderland", "Michael Bublé", "Hagrid", "Stormzy", "Mariah Carey"], a: ["The Snowman"], c: 0 },
      { q: 'Heads Up', names: ["Jack Frost", "Mario", "Emma Watson", "Cristiano Ronaldo", "Gandalf", "Rihanna", "Wednesday Addams", "Bear Grylls", "Simba", "Madonna", "Doctor Who", "Tom Hanks", "Gromit", "Jessica Ennis-Hill", "The Tooth Fairy", "Bruno Mars", "Barbie", "Noddy Holder"], a: ["Jack Frost"], c: 0 },
      { q: 'Heads Up', names: ["An elf", "Kermit the Frog", "Marcus Rashford", "Aladdin", "Billie Eilish", "Sonic the Hedgehog", "Charles Dickens", "Miss Piggy", "Daniel Craig", "Moana", "Tom Jones", "Woody from Toy Story", "Judi Dench", "Fireman Sam", "Lewis Capaldi", "Tinker Bell", "Ian McKellen", "Cliff Richard"], a: ["An elf"], c: 0 },
      { q: 'Heads Up', names: ["The Christmas turkey", "Iron Man", "Olivia Colman", "Scooby-Doo", "Roald Dahl", "Ariana Grande", "Captain Hook", "Mo Salah", "Rapunzel", "Robbie Williams", "The Easter Bunny", "Bradley Walsh", "Tigger", "Emma Thompson", "Hulk", "Shirley Bassey", "Bilbo Baggins", "Noel Edmonds"], a: ["The Christmas turkey"], c: 0 }
    ]
  }]
};
