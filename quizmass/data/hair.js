/* "Whose hair is it anyway?" for the Full Christmas Special.
 *
 * Eleven people with a Christmas connection. The telly shows only a close-up
 * of their hair, and the first right answer wins; then it pulls back to the
 * whole photo, with its credit and the Christmas connection.
 *
 * The photos are from Wikimedia Commons, each under the free licence named in
 * its note, and are kept on the site in public/hair/. x and y say where the
 * close-up is (0 to 1 across and down the photo), and zoom how close.
 */
const Q = 'Whose hair is it anyway?';
const pic = (file, x, y, zoom) => ({ src: '/hair/' + file + '.jpg', x, y, zoom });

module.exports = {
  rounds: [{
    id: 'whose-hair-christmas',
    name: 'Whose Hair Is It Anyway?',
    kind: 'hair',
    topic: 'mixed',
    only: ['christmas'],
    blurb: 'A close-up of a famous head of hair. First right answer wins, then the camera pulls back.',
    questions: [
      { q: Q, a: ['Noddy Holder', 'Roy Wood', 'Brian May', 'Shakin’ Stevens'], c: 0, image: pic('noddy-holder', 0.22, 0.40, 5.5),
        note: 'Slade, Merry Xmas Everybody. Photo: Andrew King, CC BY-SA 2.0, via Wikimedia Commons' },
      { q: Q, a: ['Mary Berry', 'Delia Smith', 'Prue Leith', 'Nigella Lawson'], c: 0, image: pic('mary-berry', 0.58, 0.13, 5),
        note: 'Queen of the Christmas cake. Photo: Stephen Reed, CC BY-SA 2.0, via Wikimedia Commons' },
      { q: Q, a: ['Hugh Grant', 'Colin Firth', 'Bill Nighy', 'Alan Rickman'], c: 0, image: pic('hugh-grant', 0.40, 0.12, 5),
        note: 'The Prime Minister in Love Actually. Photo: Kurt Kulac, CC BY-SA 3.0, via Wikimedia Commons' },
      { q: Q, a: ['Bill Nighy', 'Hugh Grant', 'Colin Firth', 'Rod Stewart'], c: 0, image: pic('bill-nighy', 0.45, 0.075, 5),
        note: 'Billy Mack in Love Actually. Photo: Harald Krichel, CC BY-SA 3.0, via Wikimedia Commons' },
      { q: Q, a: ['Michael Bublé', 'Harry Connick Jr.', 'Robbie Williams', 'Michael Ball'], c: 0, image: pic('michael-bubl', 0.52, 0.075, 5),
        note: 'Back every December with his Christmas album. Photo: Gage Skidmore, CC BY-SA 2.0, via Wikimedia Commons' },
      { q: Q, a: ['Shakin’ Stevens', 'Cliff Richard', 'Noddy Holder', 'Alvin Stardust'], c: 0, image: pic('shakin-stevens', 0.45, 0.06, 5),
        note: 'Merry Christmas Everyone, Christmas number one in 1985. Photo: Ja Fryta, CC BY-SA 2.0, via Wikimedia Commons' },
      { q: Q, a: ['Cliff Richard', 'Shakin’ Stevens', 'Tom Jones', 'Rod Stewart'], c: 0, image: pic('cliff-richard', 0.45, 0.055, 5),
        note: 'Mistletoe and Wine, Christmas number one in 1988. Photo: Raph_PH, CC BY 2.0, via Wikimedia Commons' },
      { q: Q, a: ['Macaulay Culkin', 'Daniel Radcliffe', 'Elijah Wood', 'Joe Pesci'], c: 0, image: pic('macaulay-culkin', 0.52, 0.075, 5),
        note: 'Kevin in Home Alone. Photo: Kevin Paul, CC BY 4.0, via Wikimedia Commons' },
      { q: Q, a: ['Ed Sheeran', 'Lewis Capaldi', 'Rupert Grint', 'Prince Harry'], c: 0, image: pic('ed-sheeran', 0.50, 0.10, 5),
        note: 'Merry Christmas, with Elton John, Christmas number one in 2021. Photo: Number 10, CC BY 2.0, via Wikimedia Commons' },
      { q: Q, a: ['Elton John', 'Rod Stewart', 'Gary Barlow', 'Paul McCartney'], c: 0, image: pic('elton-john', 0.45, 0.12, 5),
        note: 'Step Into Christmas, 1973. Photo: Raph_PH, CC BY 2.0, via Wikimedia Commons' },
      { q: Q, a: ['Kylie Minogue', 'Mariah Carey', 'Dolly Parton', 'Holly Willoughby'], c: 0, image: pic('kylie-minogue', 0.22, 0.14, 5),
        note: 'Her album Kylie Christmas came out in 2015. Photo: PhilipRomanoPhoto, CC BY 4.0, via Wikimedia Commons' }
    ]
  }]
};
