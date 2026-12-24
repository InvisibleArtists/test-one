// Pictures for the ready-made questions. The photos in public/pics/ are free
// ones from Wikimedia Commons, each shown with its credit; song and album
// covers come from Spotify. `by` is by question (and its right answer),
// `answers` by the answer alone, so it also suits questions you write.
const credits = {
"/pics/queen-band.webp": "Koh Hasebe; Distributed by Elektra Records, Public domain, Wikimedia Commons",
"/pics/rick-astley.webp": "JaceMerlyn, CC BY-SA 4.0, Wikimedia Commons",
"/pics/journey-band.webp": "Travis Shinn, CC BY-SA 3.0, Wikimedia Commons",
"/pics/nirvana-band.webp": "P.B. Rage from USA, CC BY-SA 2.0, Wikimedia Commons",
"/pics/r-e-m.webp": "A derivative work by CityFeedback, from a vari…, CC BY-SA 2.0, Wikimedia Commons",
"/pics/george-ezra.webp": "Raph_PH, CC BY 4.0, Wikimedia Commons",
"/pics/humphrey-bogart.webp": "Elmer Fryer, Public domain, Wikimedia Commons",
"/pics/great-white-shark.webp": "Pterantula at en.wikipedia, CC BY 2.5, Wikimedia Commons",
"/pics/meg-ryan.webp": "David Shankbone, CC BY 3.0, Wikimedia Commons",
"/pics/mel-gibson.webp": "Georges Biard, CC BY-SA 3.0, Wikimedia Commons",
"/pics/patrick-swayze.webp": "Alan Light, CC BY 2.0, Wikimedia Commons",
"/pics/marlon-brando.webp": "None visible/Paramount Pictures, Public domain, Wikimedia Commons",
"/pics/judy-garland.webp": "Eric Carpenter for en:Metro-Goldwyn-Mayer, Public domain, Wikimedia Commons",
"/pics/adele.webp": "Marc E., CC BY 2.0, Wikimedia Commons",
"/pics/michael-jackson.webp": "Matthew Rolston; Distributed by Epic Records, Public domain, Wikimedia Commons",
"/pics/abba.webp": "AVRO, CC BY-SA 3.0 nl, Wikimedia Commons",
"/pics/amy-winehouse.webp": "Rama, CC BY-SA 2.0 fr, Wikimedia Commons",
"/pics/prince-musician.webp": "Unknown authorUnknown author, based on File:Pr…, Public domain, Wikimedia Commons",
"/pics/oasis-band.webp": "Raph_PH, CC BY 4.0, Wikimedia Commons",
"/pics/ed-sheeran.webp": "Number 10, CC BY 2.0, Wikimedia Commons",
"/pics/heath-ledger.webp": "Howie, CC BY-SA 2.0, Wikimedia Commons",
"/pics/keanu-reeves.webp": "Gabriel Hutchinson, CC BY-SA 4.0, Wikimedia Commons",
"/pics/emma-watson.webp": "Georges Biard, CC BY-SA 3.0, Wikimedia Commons",
"/pics/meryl-streep.webp": "Ministry of culture, sports and Tourism- Lee J…, CC BY-SA 4.0, Wikimedia Commons",
"/pics/eddie-murphy.webp": "David Shankbone, Public domain, Wikimedia Commons",
"/pics/daniel-craig.webp": "Max Surprenant, CC BY 4.0, Wikimedia Commons",
"/pics/johnny-depp.webp": "Harald Krichel, CC BY-SA 3.0, Wikimedia Commons",
"/pics/devils-tower.webp": "James St. John, CC BY 4.0, Wikimedia Commons",
"/pics/star.webp": "Matúš Motlo, CC BY-SA 4.0, Wikimedia Commons",
"/pics/robert-burns.webp": "Alexander Nasmyth, Public domain, Wikimedia Commons",
"/pics/common-daisy.webp": "Stefan.lefnaer, CC BY-SA 4.0, Wikimedia Commons",
"/pics/county-tipperary.webp": "Island_of_Ireland_location_map.svg: *Ireland_l…, CC BY-SA 3.0, Wikimedia Commons",
"/pics/hill.webp": "Rics1299, CC BY-SA 3.0, Wikimedia Commons",
"/pics/sleigh.webp": "Pete Markham from Loretto, USA, CC BY-SA 2.0, Wikimedia Commons",
"/pics/snow.webp": "Kabelleger / David Gubler., CC BY-SA 3.0, Wikimedia Commons",
"/pics/john-newton.webp": "Contemporary portrait, Public domain, Wikimedia Commons",
"/pics/halloumi.webp": "Halloumislicefresh.jpg: J.P.Lon derivative wor…, Public domain, Wikimedia Commons",
"/pics/saffron.webp": "Shaharbano, CC BY 4.0, Wikimedia Commons",
"/pics/almond.webp": "Ivar Leidus, CC BY-SA 4.0, Wikimedia Commons",
"/pics/marzipan.webp": "James Petts from London, England, CC BY-SA 2.0, Wikimedia Commons",
"/pics/plum.webp": "Ivar Leidus, CC BY-SA 4.0, Wikimedia Commons",
"/pics/prune.webp": "Emőke Dénes, CC BY-SA 4.0, Wikimedia Commons",
"/pics/derbyshire.webp": "Photograph by Mike Peel. crop by A.D.Hope, CC BY-SA 4.0, Wikimedia Commons",
"/pics/bakewell-tart.webp": "Brynn, CC BY-SA 3.0, Wikimedia Commons",
"/pics/beetroot.webp": "BriannaWalther, CC BY-SA 3.0, Wikimedia Commons",
"/pics/borscht.webp": "liz west from Boxborough, MA, CC BY 2.0, Wikimedia Commons",
"/pics/tofu.webp": "DryPot, CC BY-SA 3.0, Wikimedia Commons",
"/pics/blue-whale.webp": "NOAA Photo Library, Public domain, Wikimedia Commons",
"/pics/lion.webp": "Giles Laurent, CC BY-SA 4.0, Wikimedia Commons",
"/pics/octopus.webp": "albert kok, CC BY-SA 3.0, Wikimedia Commons",
"/pics/ostrich.webp": "PaleoNeolitic Diego Delso ninara, CC BY 2.0, Wikimedia Commons",
"/pics/coast-redwood.webp": "Allie_Caulfield from Germany, CC BY 2.0, Wikimedia Commons",
"/pics/bat.webp": "PD-USGov, exact author unknown, Public domain, Wikimedia Commons",
"/pics/cheetah.webp": "AfricanConservation, CC BY-SA 4.0, Wikimedia Commons",
"/pics/carbon-dioxide.webp": "Alessio Damato, Public domain, Wikimedia Commons",
"/pics/battle-of-hastings.webp": "Myrabella, Public domain, Wikimedia Commons",
"/pics/henry-viii-of-england.webp": "Workshop of Hans Holbein the Younger, Public domain, Wikimedia Commons",
"/pics/great-fire-of-london.webp": "Unknown artistUnknown artist, Public domain, Wikimedia Commons",
"/pics/rms-titanic.webp": "Francis Godolphin Osbourne Stuart, Public domain, Wikimedia Commons",
"/pics/neil-armstrong.webp": "Unknown authorUnknown author, Public domain, Wikimedia Commons",
"/pics/moon.webp": "Gregory H. Revera, CC BY-SA 3.0, Wikimedia Commons",
"/pics/margaret-thatcher.webp": "derivative work by Begoon, Copyrighted free use, Wikimedia Commons",
"/pics/berlin-wall.webp": "Noir, CC BY-SA 3.0, Wikimedia Commons",
"/pics/machu-picchu.webp": "Draceane, CC BY-SA 4.0, Wikimedia Commons",
"/pics/canberra.webp": "The 3B's, CC BY 2.0, Wikimedia Commons",
"/pics/river-severn.webp": "The original uploader was Chrisbayley at Engli…, CC BY-SA 2.5, Wikimedia Commons",
"/pics/india.webp": "Photo, PD-India, Wikimedia Commons",
"/pics/sahara.webp": "Project Apollo Archive, Public domain, Wikimedia Commons",
"/pics/mount-everest.webp": "Rdevany, CC BY-SA 3.0, Wikimedia Commons",
"/pics/alaska.webp": "Benny Benson, Public domain, Wikimedia Commons",
"/pics/ottawa.webp": "No machine-readable author provided. Arctic.gn…, CC BY 2.5, Wikimedia Commons",
"/pics/ring-jewellery.webp": "ネックレス, CC BY-SA 4.0, Wikimedia Commons",
"/pics/reindeer.webp": "Are G Nilsen, CC BY-SA 3.0, Wikimedia Commons",
"/pics/mistletoe.webp": "George Chernilevsky, CC BY 4.0, Wikimedia Commons",
"/pics/oslo.webp": "Orjanarvola, CC BY-SA 4.0, Wikimedia Commons",
"/pics/trafalgar-square.webp": "Diliff, CC BY-SA 3.0, Wikimedia Commons",
"/pics/macaulay-culkin.webp": "Kevin Paul, CC BY 4.0, Wikimedia Commons",
"/pics/charles-dickens.webp": "Jeremiah Gurney, Public domain, Wikimedia Commons",
"/pics/ghost.webp": "Photo, Public domain, Wikimedia Commons",
"/pics/christmas-tree.webp": "William Warby, CC BY 2.0, Wikimedia Commons",
"/pics/christmas-pudding.webp": "James Petts from London, England, CC BY-SA 2.0, Wikimedia Commons",
"/pics/mars.webp": "Kevin Gill from Los Angeles, CA, United States, CC BY 2.0, Wikimedia Commons",
"/pics/gold.webp": "Alchemist-hp www.pse-mendelejew.de, CC BY-SA 3.0 de, Wikimedia Commons",
"/pics/leonardo-da-vinci.webp": "Attributed to Francesco Melzi, Public domain, Wikimedia Commons",
"/pics/mona-lisa.webp": "Leonardo da Vinci, Public domain, Wikimedia Commons",
"/pics/pacific-ocean.webp": "CIA World Factbook, Public domain, Wikimedia Commons",
"/pics/association-football.webp": "Rick Dikeman, CC BY-SA 3.0, Wikimedia Commons",
"/pics/james-stewart.webp": "Studio publicity still, Public domain, Wikimedia Commons",
"/pics/raymond-briggs.webp": "Rob Croes for Anefo, CC0, Wikimedia Commons",
"/pics/kristen-bell.webp": "Colleen Sturtevant, CC BY-SA 4.0, Wikimedia Commons",
"/pics/bruce-willis.webp": "Gage Skidmore, CC BY-SA 3.0, Wikimedia Commons",
"/pics/edmund-gwenn.webp": "Barkin, Herman & Associates-public relations f…, Public domain, Wikimedia Commons",
"/pics/michael-caine.webp": "Photo, CC BY 4.0, Wikimedia Commons",
"/pics/hugh-grant.webp": "Kurt Kulac, CC BY-SA 3.0, Wikimedia Commons",
"/pics/joe-dante.webp": "Super Festivals from Ft. Lauderdale, USA, CC BY 2.0, Wikimedia Commons",
"/pics/gene-kelly.webp": "Metro-Goldwyn-Mayer, Public domain, Wikimedia Commons",
"/pics/alfred-hitchcock.webp": "Ante Brkan, Public domain, Wikimedia Commons",
"/pics/sean-connery.webp": "Unknown authorUnknown author – Comet Photo AG, CC BY-SA 4.0, Wikimedia Commons",
"/pics/julie-andrews.webp": "Eva Rinaldi, CC BY-SA 2.0, Wikimedia Commons",
"/pics/rudyard-kipling.webp": "Elliott & Fry, Public domain, Wikimedia Commons",
"/pics/dick-van-dyke.webp": "Gage Skidmore from Surprise, AZ, United States…, CC BY-SA 2.0, Wikimedia Commons",
"/pics/mark-hamill.webp": "Kevin Paul, CC BY 4.0, Wikimedia Commons",
"/pics/john-travolta.webp": "RON RAFFETY, CC BY-SA 2.0, Wikimedia Commons",
"/pics/sigourney-weaver.webp": "Desmond Herzfelder, CC BY 4.0, Wikimedia Commons",
"/pics/steven-spielberg.webp": "Martin Kraft, CC BY-SA 4.0, Wikimedia Commons",
"/pics/bill-murray.webp": "Timelessblue, CC BY-SA 4.0, Wikimedia Commons",
"/pics/michael-j-fox.webp": "Chuck Kennedy, Public domain, Wikimedia Commons",
"/pics/grumman-f-14-tomcat.webp": "U.S. Navy photo, Public domain, Wikimedia Commons",
"/pics/russell-crowe.webp": "Colleen Sturtevant, CC BY-SA 4.0, Wikimedia Commons",
"/pics/mike-myers.webp": "PhilipRomano, CC BY-SA 4.0, Wikimedia Commons",
"/pics/james-cameron.webp": "Kevin Paul, CC BY 4.0, Wikimedia Commons",
"/pics/leonardo-dicaprio.webp": "Raph_PH, CC BY 4.0, Wikimedia Commons",
"/pics/ben-whishaw.webp": "Everwest, CC BY 4.0, Wikimedia Commons",
"/pics/hugh-jackman.webp": "Bryan Berlin, CC BY-SA 4.0, Wikimedia Commons",
"/pics/margot-robbie.webp": "Ondine Goat, CC0, Wikimedia Commons",
"/pics/steam-locomotive.webp": "PTG Dudva, CC BY-SA 3.0, Wikimedia Commons",
"/pics/dr-seuss.webp": "Al Ravenna, Public domain, Wikimedia Commons",
"/pics/cameron-diaz.webp": "Kevin Paul, CC BY 4.0, Wikimedia Commons",
"/pics/bobby-helms.webp": "Little Darlin', Public domain, Wikimedia Commons",
"/pics/snowman.webp": "GutMaze, CC BY-SA 3.0, Wikimedia Commons",
"/pics/franz-xaver-gruber.webp": "Sebastian Stief, Public domain, Wikimedia Commons",
"/pics/santa-claus.webp": "Thomas Nast, Public domain, Wikimedia Commons",
"/pics/chris-rea.webp": "Alexandre Boucher, CC BY-SA 4.0, Wikimedia Commons",
"/pics/magi.webp": "Nickmard Khoey, CC BY-SA 2.0, Wikimedia Commons",
"/pics/drum.webp": "NPS, Public domain, Wikimedia Commons",
"/pics/bing-crosby.webp": "AnonymousUnknown author, Public domain, Wikimedia Commons",
"/pics/brenda-lee.webp": "MCA Records/Billy Smith-management, Public domain, Wikimedia Commons",
"/pics/howard-blake.webp": "Kirsty Downs, Public domain, Wikimedia Commons",
"/pics/george-michael.webp": "University of Houston Digital Library, Public domain, Wikimedia Commons",
"/pics/partridge.webp": "cuatrok77, CC BY 2.0, Wikimedia Commons",
"/pics/elizabeth-ii.webp": "Donald McKague, Public domain, Wikimedia Commons",
"/pics/bob-geldof.webp": "International Monetary Fund Photograph/Stephen…, Public domain, Wikimedia Commons",
"/pics/piano.webp": "Gryffindor, CC BY-SA 3.0, Wikimedia Commons",
"/pics/human-skeleton.webp": "Sklmsta, CC0, Wikimedia Commons",
"/pics/ben-nevis.webp": "Thincat, Public domain, Wikimedia Commons",
"/pics/united-nations.webp": "See File history below for details. Denelson83…, Public domain, Wikimedia Commons",
"/pics/dice.webp": "Diacritica, CC BY-SA 3.0, Wikimedia Commons",
"/pics/clock.webp": "Christoph Braun, CC0, Wikimedia Commons",
"/pics/eiffel-tower.webp": "Benh LIEU SONG, Public domain, Wikimedia Commons",
"/pics/shoelace.webp": "Jonas Bergsten, Public domain, Wikimedia Commons",
"/pics/forehead.webp": "Frank Vincentz, CC BY-SA 3.0, Wikimedia Commons",
"/pics/fingernail.webp": "Hariadhi, CC BY-SA 4.0, Wikimedia Commons",
"/pics/stomach.webp": "Henry Vandyke Carter, Public domain, Wikimedia Commons",
"/pics/wine-bottle.webp": "Cabe6403 at English Wikipedia, CC BY 2.5, Wikimedia Commons",
"/pics/flag.webp": "Tom Page, CC BY-SA 2.0, Wikimedia Commons",
"/pics/common-blackbird.webp": "Andreas Trepte, CC BY-SA 2.5, Wikimedia Commons",
"/pics/rain.webp": "W.carter, CC0, Wikimedia Commons",
"/pics/pencil.webp": "Original uploader was Dmgerman at en.wikipedia, CC BY 3.0, Wikimedia Commons",
"/pics/philtrum.webp": "Rick Kimpel, CC BY-SA 2.0, Wikimedia Commons",
"/pics/paris.webp": "Yann Caradec from Paris, France, CC BY-SA 2.0, Wikimedia Commons",
"/pics/airliner.webp": "G B_NZ, CC BY-SA 2.0, Wikimedia Commons",
"/pics/mute-swan.webp": "Sanchezn, CC BY-SA 3.0, Wikimedia Commons",
"/pics/norway.webp": "Original: Fredrik Meltzer Vector: Gutten på He…, Public domain, Wikimedia Commons",
"/pics/elvis-presley.webp": "Metro-Goldwyn-Mayer, Inc. Reproduction Number:…, Public domain, Wikimedia Commons",
"/pics/fleetwood-mac.webp": "Warner Bros. Records, Public domain, Wikimedia Commons",
"/pics/david-bowie.webp": "Adam Bielawski, CC BY-SA 3.0, Wikimedia Commons",
"/pics/a-ha.webp": "Kerrin Key, CC BY-SA 2.0, Wikimedia Commons",
"/pics/madonna.webp": "Raph_PH, CC BY 2.0, Wikimedia Commons",
"/pics/pet-shop-boys.webp": "The Sound Stage, CC BY 3.0, Wikimedia Commons",
"/pics/spice-girls.webp": "Ezekiel., Public domain, Wikimedia Commons",
"/pics/blur-band.webp": "Raph_PH, CC BY 2.0, Wikimedia Commons",
"/pics/britney-spears.webp": "Glenn Francis, CC BY-SA 4.0, Wikimedia Commons",
"/pics/arctic-monkeys.webp": "Bill Ebbesen, CC BY 3.0, Wikimedia Commons",
"/pics/bruno-mars.webp": "slgckgc, CC BY 4.0, Wikimedia Commons",
"/pics/beyonc.webp": "Raph_PH, CC BY 2.0, Wikimedia Commons",
"/pics/andrew-lloyd-webber.webp": "PhilipRomanoPhoto, CC BY-SA 4.0, Wikimedia Commons",
"/pics/leonard-bernstein.webp": "Jack Mitchell, CC BY-SA 4.0, Wikimedia Commons",
"/pics/stephen-schwartz.webp": "PhilipRomano, CC BY-SA 4.0, Wikimedia Commons",
"/pics/lin-manuel-miranda.webp": "PhilipRomano, CC BY-SA 4.0, Wikimedia Commons",
"/pics/mariah-carey.webp": "Shawn Miller, Public domain, Wikimedia Commons",
"/pics/slade.webp": "AVRO, CC BY-SA 3.0 nl, Wikimedia Commons",
"/pics/kirsty-maccoll.webp": "K8 fan at English Wikipedia, Public domain, Wikimedia Commons",
"/pics/east-17.webp": "Loadedstudios, CC BY-SA 4.0, Wikimedia Commons",
"/pics/lewis-capaldi.webp": "Raph_PH, CC BY 4.0, Wikimedia Commons",
"/pics/billie-eilish.webp": "Raph_PH, CC BY 4.0, Wikimedia Commons",
"/pics/one-direction.webp": "Eva Rinaldi, CC BY-SA 2.0, Wikimedia Commons",
"/pics/olivia-rodrigo.webp": "Raph_PH, CC BY 4.0, Wikimedia Commons",
"/pics/dua-lipa.webp": "Harald Krichel, CC BY-SA 4.0, Wikimedia Commons",
"/pics/steve-carell.webp": "Kevin Paul, CC BY 4.0, Wikimedia Commons",
"/pics/ruby.webp": "Robert M. Lavinsky, CC BY-SA 3.0, Wikimedia Commons",
"/pics/audrey-hepburn.webp": "Bud Fraker [1], Public domain, Wikimedia Commons",
"/pics/clark-gable.webp": "Unknown, Public domain, Wikimedia Commons",
"/pics/orson-welles.webp": "Carl Van Vechten, Public domain, Wikimedia Commons",
"/pics/clownfish.webp": "Nick Hobgood, CC BY-SA 3.0, Wikimedia Commons",
"/pics/studio-ghibli.webp": "Akonnchiroll, CC BY-SA 4.0, Wikimedia Commons",
"/pics/robert-downey-jr.webp": "PhilipRomano, CC BY-SA 4.0, Wikimedia Commons",
"/pics/elijah-wood.webp": "Miguel Discart & Kiri Karma, CC BY-SA 4.0, Wikimedia Commons",
"/pics/sheffield.webp": "Tigerbww, CC BY-SA 4.0, Wikimedia Commons",
"/pics/peru.webp": "David Benbennick, Public domain, Wikimedia Commons",
"/pics/aardman-animations.webp": "yellow book, CC BY 2.0, Wikimedia Commons",
"/pics/north-pole.webp": "Quentin Bernard, CC BY-SA 4.0, Wikimedia Commons",
"/pics/balloon.webp": "Photographer: Warren Denning. Creative Directo…, Public domain, Wikimedia Commons",
"/pics/idina-menzel.webp": "PhilipRomanoPhoto, CC BY-SA 4.0, Wikimedia Commons",
"/pics/rat.webp": "Dunpharlain, CC BY-SA 4.0, Wikimedia Commons",
"/pics/japan.webp": "Photo, PD, Wikimedia Commons",
"/pics/spain.webp": "Photo, PD, Wikimedia Commons",
"/pics/paella.webp": "Jan Harenburg, CC BY-SA 4.0, Wikimedia Commons",
"/pics/chickpea.webp": "Prathyush Thomas, GFDL 1.2, Wikimedia Commons",
"/pics/naples.webp": "Richard Nevell, CC BY-SA 4.0, Wikimedia Commons",
"/pics/south-korea.webp": "Original: Government of the Republic of Korea …, Public domain, Wikimedia Commons",
"/pics/kimchi.webp": "국립국어원, CC BY-SA 2.0 kr, Wikimedia Commons",
"/pics/naan.webp": "snowpea&bokchoi, CC BY 2.0, Wikimedia Commons",
"/pics/italy.webp": "Photo, PD, Wikimedia Commons",
"/pics/tiramisu.webp": "Raffaele Diomede from Pordenone, ITALIA, CC BY 2.0, Wikimedia Commons",
"/pics/cocoa-bean.webp": "Photo by Medicaster., Public domain, Wikimedia Commons",
"/pics/chocolate.webp": "Lynnereal, CC BY-SA 4.0, Wikimedia Commons",
"/pics/shortbread.webp": "Elumineau, CC BY-SA 4.0, Wikimedia Commons",
"/pics/cherry.webp": "spurekar, CC BY 2.0, Wikimedia Commons",
"/pics/meringue.webp": "Mike Lehmann, Mike Switzerland 12:44, 27 Janua…, CC BY-SA 3.0, Wikimedia Commons",
"/pics/rose-water.webp": "Hossein Khosravi, CC BY 4.0, Wikimedia Commons",
"/pics/turkish-delight.webp": "Quick fix, CC BY-SA 2.0, Wikimedia Commons",
"/pics/apple.webp": "fir0002 flagstaffotos [at] gmail.com Canon 20D…, GFDL 1.2, Wikimedia Commons",
"/pics/rum.webp": "Linus Bohman from Malmö, Sweden, CC BY 2.0, Wikimedia Commons",
"/pics/mojito.webp": "Ralf Roletschek, CC BY-SA 3.0, Wikimedia Commons",
"/pics/bergamot-orange.webp": "Ivar Leidus, CC BY-SA 4.0, Wikimedia Commons",
"/pics/earl-grey-tea.webp": "soultea.de/André Helbig, CC BY-SA 3.0, Wikimedia Commons",
"/pics/prosecco.webp": "Sandstein, CC BY 3.0, Wikimedia Commons",
"/pics/agave-tequilana.webp": "Stan Shebs, CC BY-SA 3.0, Wikimedia Commons",
"/pics/tequila.webp": "T2O media México, CC BY-SA 4.0, Wikimedia Commons",
"/pics/caff-americano.webp": "User:Sameer.siddhanti, Public domain, Wikimedia Commons",
"/pics/lamb-and-mutton.webp": "I would appreciate being notified if you use m…, CC BY-SA 3.0, Wikimedia Commons",
"/pics/shepherd-s-pie.webp": "Oxfordian Kissuth, CC BY-SA 3.0, Wikimedia Commons",
"/pics/mint-sauce.webp": "rjp, CC BY-SA 2.0, Wikimedia Commons",
"/pics/potato.webp": "Scott Bauer, USDA ARS, Public domain, Wikimedia Commons",
"/pics/haggis.webp": "Chris Brown, CC BY 2.0, Wikimedia Commons",
"/pics/rutabaga.webp": "Picasa user Seedambassadors, CC BY-SA 3.0, Wikimedia Commons",
"/pics/pasty.webp": "David Johnson [1], CC BY-SA 3.0, Wikimedia Commons",
"/pics/wensleydale-cheese.webp": "Jon Sullivan, Public domain, Wikimedia Commons",
"/pics/bacon.webp": "Made20rder555, Public domain, Wikimedia Commons",
"/pics/coin.webp": "Michael Sander, CC BY-SA 4.0, Wikimedia Commons",
"/pics/brandy.webp": "Didier Descouens, CC BY-SA 3.0, Wikimedia Commons",
"/pics/germany.webp": "Photo, PD, Wikimedia Commons",
"/pics/stollen.webp": "Gürgi, Public domain, Wikimedia Commons",
"/pics/panettone.webp": "N i c o l a from Fiumicino, Italy, CC BY 2.0, Wikimedia Commons",
"/pics/mince-pie.webp": "en:User:Jmb, CC BY 2.5, Wikimedia Commons",
"/pics/cranberry-sauce.webp": "Veganbaking.net from USA, CC BY-SA 2.0, Wikimedia Commons",
"/pics/avocado.webp": "B.navez, CC BY-SA 3.0, Wikimedia Commons",
"/pics/guacamole.webp": "Nikodem Nijaki, CC BY-SA 3.0, Wikimedia Commons",
"/pics/farfalle.webp": "Liveon001 © Travis K. Witt, CC BY-SA 3.0, Wikimedia Commons",
"/pics/cabbage.webp": "fir0002 flagstaffotos [at] gmail.com Canon 20D…, GFDL 1.2, Wikimedia Commons",
"/pics/sauerkraut.webp": "Annakareninerussie, CC BY-SA 4.0, Wikimedia Commons",
"/pics/al-dente.webp": "Eloquence at English Wikipedia Later versions …, Public domain, Wikimedia Commons",
"/pics/mozzarella.webp": "Popo le Chien, CC BY-SA 3.0, Wikimedia Commons",
"/pics/giraffe.webp": "Muhammad Mahdi Karim Facebook The making of th…, GFDL 1.2, Wikimedia Commons",
"/pics/red-fox.webp": "ClaudiaTen, CC BY-SA 4.0, Wikimedia Commons",
"/pics/hummingbird.webp": "Charles J. Sharp, CC BY-SA 4.0, Wikimedia Commons",
"/pics/bamboo.webp": "Kamakura, CC BY-SA 3.0, Wikimedia Commons",
"/pics/spider.webp": "Michael Gäbler, CC BY-SA 3.0, Wikimedia Commons",
"/pics/great-barrier-reef.webp": "NASA/Kjell Lindgren, Public domain, Wikimedia Commons",
"/pics/sperm-whale.webp": "Gabriel Barathieu, CC BY-SA 2.0, Wikimedia Commons",
"/pics/starfish.webp": "Top left: Klaus Rassinger Top right: Katie Ahl…, CC BY-SA 4.0, Wikimedia Commons",
"/pics/mariana-trench.webp": "wallace, CC BY 2.5, Wikimedia Commons",
"/pics/nectar.webp": "Daiju Azuma, CC BY-SA 2.5, Wikimedia Commons",
"/pics/honey-bee.webp": "Tanner Smida, CC BY 4.0, Wikimedia Commons",
"/pics/oak.webp": "Photo, CC BY-SA 3.0, Wikimedia Commons",
"/pics/acorn.webp": "Ivar Leidus, CC BY-SA 4.0, Wikimedia Commons",
"/pics/photosynthesis.webp": "At09kg, Wattcle, Nefronus At09kg: original Wat…, CC BY-SA 4.0, Wikimedia Commons",
"/pics/cumulonimbus-cloud.webp": "Kamil Nowacki, CC BY-SA 4.0, Wikimedia Commons",
"/pics/daffodil.webp": "Photo, CC BY-SA 3.0, Wikimedia Commons",
"/pics/european-robin.webp": "Francis C. Franklin, CC BY-SA 3.0, Wikimedia Commons",
"/pics/caribou.webp": "Are G Nilsen, CC BY-SA 3.0, Wikimedia Commons",
"/pics/hibernation.webp": "メルビル, CC BY-SA 4.0, Wikimedia Commons",
"/pics/snowflake.webp": "Janek Lass, CC BY 4.0, Wikimedia Commons",
"/pics/emperor-penguin.webp": "Ian Duffy from UK, CC BY 2.0, Wikimedia Commons",
"/pics/polar-bear.webp": "Alan Wilson, CC BY-SA 3.0, Wikimedia Commons",
"/pics/holly.webp": "Jürgen Howaldt, CC BY-SA 2.0 de, Wikimedia Commons",
"/pics/human-skin.webp": "Photo, CC BY-SA 3.0, Wikimedia Commons",
"/pics/red-blood-cell.webp": "BruceBlaus. When using this image in external …, CC BY 3.0, Wikimedia Commons",
"/pics/ear.webp": "Genusfotografen / Wikimedia Sverige, CC BY-SA 4.0, Wikimedia Commons",
"/pics/human-heart.webp": "Jerm, CC BY 2.5, Wikimedia Commons",
"/pics/iris-anatomy.webp": "Rapidreflex, CC BY-SA 4.0, Wikimedia Commons",
"/pics/great-pyramid-of-giza.webp": "Douwe C. van der Zee, CC BY-SA 4.0, Wikimedia Commons",
"/pics/augustus.webp": "Justin Benttinen, CC BY-SA 4.0, Wikimedia Commons",
"/pics/pompeii.webp": "Carsten Steger, CC BY-SA 4.0, Wikimedia Commons",
"/pics/mount-vesuvius.webp": "pietro scerrato, CC BY 3.0, Wikimedia Commons",
"/pics/cleopatra.webp": "Louis le Grand, Public domain, Wikimedia Commons",
"/pics/hadrian-s-wall.webp": "Hadrians_Wall_map.png: Created by NormanEinste…, CC BY-SA 3.0, Wikimedia Commons",
"/pics/richard-iii-of-england.webp": "Barthel ii, Public domain, Wikimedia Commons",
"/pics/anne-boleyn.webp": "English school, Public domain, Wikimedia Commons",
"/pics/john-king-of-england.webp": "HISTORY OF ENGLAND by SAMUEL R. GARDINER, Public domain, Wikimedia Commons",
"/pics/magna-carta.webp": "Original authors were the barons and King John…, Public domain, Wikimedia Commons",
"/pics/prince-albert-of-saxe-coburg-and-gotha.webp": "Vernon Heath, published by Samuel E. Poulton, Public domain, Wikimedia Commons",
"/pics/queen-victoria.webp": "Alexander Bassano, Public domain, Wikimedia Commons",
"/pics/house-of-stuart.webp": "Photo, CC BY-SA 3.0, Wikimedia Commons",
"/pics/second-world-war.webp": "Richard Opitz, CC BY-SA 3.0 de, Wikimedia Commons",
"/pics/apollo-11.webp": "Neil A. Armstrong, Public domain, Wikimedia Commons",
"/pics/argentina.webp": "Manuel Belgrano, Public domain, Wikimedia Commons",
"/pics/falkland-islands.webp": "Original: Government of the United Kingdom Vec…, Public domain, Wikimedia Commons",
"/pics/south-africa.webp": "Flag design by Frederick Brownell, image by Wi…, Public domain, Wikimedia Commons",
"/pics/nelson-mandela.webp": "Kingkongphoto & www.celebrity-photos.com from …, CC BY-SA 2.0, Wikimedia Commons",
"/pics/alexander-graham-bell.webp": "Unknown authorUnknown author, CC0, Wikimedia Commons",
"/pics/alexander-fleming.webp": "Official photographer, Public domain, Wikimedia Commons",
"/pics/marie-curie.webp": "Henri Manuel, Public domain, Wikimedia Commons",
"/pics/christmas-truce.webp": "A. C. Michael, PD-US, Wikimedia Commons",
"/pics/george-v.webp": "Bassano Ltd, Public domain, Wikimedia Commons",
"/pics/christmas-card.webp": "Nasjonalbiblioteket from Norway, CC BY 2.0, Wikimedia Commons",
"/pics/oliver-cromwell.webp": "After Samuel Cooper, Public domain, Wikimedia Commons",
"/pics/boxing-day.webp": "Chickenwaddle77, CC BY-SA 4.0, Wikimedia Commons",
"/pics/madrid.webp": "Zarateman, CC0, Wikimedia Commons",
"/pics/ankara.webp": "Boubacar Amadou Cisse, CC BY-SA 4.0, Wikimedia Commons",
"/pics/bras-lia.webp": "Arturdiasr, CC BY-SA 4.0, Wikimedia Commons",
"/pics/cairo.webp": "Wael El Sisi, CC BY-SA 3.0, Wikimedia Commons",
"/pics/seine.webp": "Mortimer62, CC BY-SA 2.0, Wikimedia Commons",
"/pics/pyrenees.webp": "kallerna, CC BY-SA 4.0, Wikimedia Commons",
"/pics/nile.webp": "Fiktube, CC BY-SA 4.0, Wikimedia Commons",
"/pics/south-america.webp": "derivative work: Luan by Luan, CC BY 3.0, Wikimedia Commons",
"/pics/cardiff.webp": "grahamwell / Graham profile at Flickr website, CC BY-SA 2.0, Wikimedia Commons",
"/pics/liverpool.webp": "Peter Tarleton, CC BY-SA 2.0, Wikimedia Commons",
"/pics/dunnet-head.webp": "Mike Pennington, CC BY-SA 2.0, Wikimedia Commons",
"/pics/belfast.webp": "Davidw1406, CC0, Wikimedia Commons",
"/pics/solent.webp": "Photo, Public domain, Wikimedia Commons",
"/pics/flag-of-japan.webp": "Photo, PD, Wikimedia Commons",
"/pics/flag-of-canada.webp": "Original: George F. G. Stanley Modified by: Th…, Public domain, Wikimedia Commons",
"/pics/marrakesh.webp": "Holger Uwe Schmitt, CC BY-SA 4.0, Wikimedia Commons",
"/pics/russia.webp": "Photo, Public domain, Wikimedia Commons",
"/pics/flag-of-poland.webp": "Photo, Public domain, Wikimedia Commons",
"/pics/rome.webp": "Anil Öztas, CC BY 4.0, Wikimedia Commons",
"/pics/colosseum.webp": "FeaturedPics, CC BY-SA 4.0, Wikimedia Commons",
"/pics/australia.webp": "Unknown, Public domain, Wikimedia Commons",
"/pics/barcelona.webp": "M McBey, CC BY 2.0, Wikimedia Commons",
"/pics/sagrada-fam-lia.webp": "ProtoplasmaKid, CC BY 4.0, Wikimedia Commons",
"/pics/taj-mahal.webp": "Yann; edited by Jim Carter, CC BY-SA 4.0, Wikimedia Commons",
"/pics/mount-kilimanjaro.webp": "Sergey Pesterev, CC BY-SA 4.0, Wikimedia Commons",
"/pics/colorado-river.webp": "Charles Wang, CC BY-SA 4.0, Wikimedia Commons",
"/pics/grand-canyon.webp": "Lennart Sikkema, CC BY 3.0, Wikimedia Commons",
"/pics/petra.webp": "Azurfrog, CC BY-SA 3.0, Wikimedia Commons",
"/pics/rovaniemi.webp": "Jari Kolehmainen, Flickr user lindstormORG, Id…, CC BY-SA 3.0, Wikimedia Commons",
"/pics/oberndorf-bei-salzburg.webp": "No machine-readable author provided. Gakuro as…, CC BY-SA 3.0, Wikimedia Commons",
"/pics/christmas-island.webp": "Tony Couch, Public domain, Wikimedia Commons",
"/pics/kfc.webp": "Ktkvtsh, CC BY 4.0, Wikimedia Commons",
"/pics/poinsettia.webp": "André Karwath aka Aka, CC BY-SA 2.5, Wikimedia Commons",
"/pics/new-york-city.webp": "Dllu, CC BY-SA 4.0, Wikimedia Commons",
"/pics/rockefeller-center.webp": "Rockefeller Group/Mitsubishi Estate, Public domain, Wikimedia Commons",
"/pics/diamond.webp": "Aurelienreys, CC BY-SA 3.0, Wikimedia Commons",
"/pics/seneca-falls-new-york.webp": "RochesterNY, Public domain, Wikimedia Commons",
"/pics/black-forest-gateau.webp": "Mikelo, CC BY-SA 2.0, Wikimedia Commons",
"/pics/hummus.webp": "Beyrouthhh at English Wikipedia, CC BY 3.0, Wikimedia Commons"
};
const logos = [
"/pics/rockefeller-center.webp"
];
const pic = (src) => Object.assign({ src, credit: credits[src] }, logos.includes(src) ? { logo: true } : {});
const by = {
"“Is this the real life? Is this just fantasy?”|Bohemian Rhapsody": {
"answer": "/pics/queen-band.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02fdab4a163ab9f6db72c952ee"
},
"“We’re no strangers to love, you know the rules and so do I”|Never Gonna Give You Up": {
"answer": "/pics/rick-astley.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e0215ebbedaacef61af244262a8"
},
"“Just a small town girl, livin’ in a lonely world”|Don’t Stop Believin’": {
"answer": "/pics/journey-band.webp",
"cover": "https://image-cdn-ak.spotifycdn.com/image/ab67616d00001e0223290120a609a65e14cfe018"
},
"“Load up on guns, bring your friends”|Smells Like Teen Spirit": {
"answer": "/pics/nirvana-band.webp"
},
"“Oh, life is bigger, it’s bigger than you”|Losing My Religion": {
"answer": "/pics/r-e-m.webp"
},
"“I’ve got a feeling in my bones, and it’s telling me that we should go”|Shotgun": {
"answer": "/pics/george-ezra.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e024dc97826ec57146f19c8e228"
},
"“Here’s looking at you, kid.”|Casablanca": {
"answer": "/pics/humphrey-bogart.webp"
},
"“You’re gonna need a bigger boat.”|Jaws": {
"answer": "/pics/great-white-shark.webp"
},
"“I’ll have what she’s having.”|When Harry Met Sally…": {
"answer": "/pics/meg-ryan.webp"
},
"“They may take our lives, but they’ll never take our freedom!”|Braveheart": {
"answer": "/pics/mel-gibson.webp"
},
"“Nobody puts Baby in a corner.”|Dirty Dancing": {
"answer": "/pics/patrick-swayze.webp"
},
"“I’m going to make him an offer he can’t refuse.”|The Godfather": {
"answer": "/pics/marlon-brando.webp"
},
"“There’s no place like home.”|The Wizard of Oz": {
"answer": "/pics/judy-garland.webp"
},
"Who sang “Rolling in the Deep”?|Adele": {
"answer": "/pics/adele.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02e63ac9f24aab9acc90f81960"
},
"Who sang “Billie Jean”?|Michael Jackson": {
"answer": "/pics/michael-jackson.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e0232a7d87248d1b75463483df5"
},
"Who sang “Dancing Queen”?|ABBA": {
"answer": "/pics/abba.webp"
},
"Who sang “Rehab”?|Amy Winehouse": {
"answer": "/pics/amy-winehouse.webp"
},
"Who sang “Purple Rain”?|Prince": {
"answer": "/pics/prince-musician.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e028a2ce3f148f57584269c3782"
},
"Who sang “Wonderwall”?|Oasis": {
"answer": "/pics/oasis-band.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e022f2eeee9b405f4d00428d84c"
},
"Who sang “Shape of You”?|Ed Sheeran": {
"answer": "/pics/ed-sheeran.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02ba5db46f4b838ef6027e6f96"
},
"Who played the Joker in The Dark Knight?|Heath Ledger": {
"answer": "/pics/heath-ledger.webp"
},
"Who played Neo in The Matrix?|Keanu Reeves": {
"answer": "/pics/keanu-reeves.webp"
},
"Who played Hermione Granger?|Emma Watson": {
"answer": "/pics/emma-watson.webp"
},
"Who played Miranda Priestly in The Devil Wears Prada?|Meryl Streep": {
"answer": "/pics/meryl-streep.webp"
},
"Who voiced Donkey in Shrek?|Eddie Murphy": {
"answer": "/pics/eddie-murphy.webp"
},
"Who played James Bond in Casino Royale (2006)?|Daniel Craig": {
"answer": "/pics/daniel-craig.webp"
},
"Who played Captain Jack Sparrow?|Johnny Depp": {
"answer": "/pics/johnny-depp.webp"
},
"Tune 5|Close Encounters of the Third Kind": {
"answer": "/pics/devils-tower.webp"
},
"“Twinkle, twinkle, little star, how I wonder what you are…”|Up above the world so high": {
"answer": "/pics/star.webp"
},
"“Should auld acquaintance be forgot, and never brought to mind? Should auld acquaintance be forgot…”|And auld lang syne": {
"answer": "/pics/robert-burns.webp"
},
"“Daisy, Daisy, give me your answer, do…”|I’m half crazy, all for the love of you": {
"answer": "/pics/common-daisy.webp"
},
"“It’s a long way to Tipperary, it’s a long way to go. It’s a long way to Tipperary…”|To the sweetest girl I know": {
"answer": "/pics/county-tipperary.webp"
},
"“Oh, the grand old Duke of York, he had ten thousand men…”|He marched them up to the top of the hill": {
"answer": "/pics/hill.webp"
},
"“Jingle bells, jingle bells, jingle all the way…”|Oh, what fun it is to ride": {
"answer": "/pics/sleigh.webp"
},
"“Good King Wenceslas looked out, on the Feast of Stephen…”|When the snow lay round about": {
"answer": "/pics/snow.webp"
},
"“Amazing grace, how sweet the sound…”|That saved a wretch like me": {
"answer": "/pics/john-newton.webp"
},
"Which country does halloumi cheese come from?|Cyprus": {
"answer": "/pics/halloumi.webp",
"ask": "/pics/halloumi.webp"
},
"Which spice comes from a crocus flower?|Saffron": {
"answer": "/pics/saffron.webp"
},
"Which nut is marzipan made from?|Almond": {
"answer": "/pics/almond.webp",
"ask": "/pics/marzipan.webp"
},
"Which fruit is dried to make a prune?|Plum": {
"answer": "/pics/plum.webp",
"ask": "/pics/prune.webp"
},
"The Bakewell tart is named after a town in which county?|Derbyshire": {
"answer": "/pics/derbyshire.webp",
"ask": "/pics/bakewell-tart.webp"
},
"Which vegetable gives borscht its colour?|Beetroot": {
"answer": "/pics/beetroot.webp",
"ask": "/pics/borscht.webp"
},
"What is tofu made from?|Soya beans": {
"answer": "/pics/tofu.webp",
"ask": "/pics/tofu.webp"
},
"What is the largest animal known to have lived?|Blue whale": {
"answer": "/pics/blue-whale.webp"
},
"What is a group of lions called?|A pride": {
"answer": "/pics/lion.webp",
"ask": "/pics/lion.webp"
},
"How many hearts does an octopus have?|Three": {
"answer": "/pics/octopus.webp",
"ask": "/pics/octopus.webp"
},
"Which bird lays the largest egg?|Ostrich": {
"answer": "/pics/ostrich.webp"
},
"Which is the tallest kind of tree in the world?|Coast redwood": {
"answer": "/pics/coast-redwood.webp"
},
"Which is the only mammal that can truly fly?|Bat": {
"answer": "/pics/bat.webp"
},
"What is the fastest animal on land?|Cheetah": {
"answer": "/pics/cheetah.webp"
},
"Which gas do plants take in from the air to make their food?|Carbon dioxide": {
"answer": "/pics/carbon-dioxide.webp"
},
"In which year was the Battle of Hastings?|1066": {
"answer": "/pics/battle-of-hastings.webp"
},
"How many wives did Henry VIII have?|Six": {
"answer": "/pics/henry-viii-of-england.webp"
},
"In which year did the Great Fire of London break out?|1666": {
"answer": "/pics/great-fire-of-london.webp"
},
"Which ship sank on its first voyage in April 1912?|Titanic": {
"answer": "/pics/rms-titanic.webp"
},
"Who was the first person to walk on the Moon?|Neil Armstrong": {
"answer": "/pics/neil-armstrong.webp",
"ask": "/pics/moon.webp"
},
"Who was the first woman to be Prime Minister of the United Kingdom?|Margaret Thatcher": {
"answer": "/pics/margaret-thatcher.webp"
},
"Which wall came down in November 1989?|The Berlin Wall": {
"answer": "/pics/berlin-wall.webp"
},
"Which people built Machu Picchu?|The Incas": {
"answer": "/pics/machu-picchu.webp",
"ask": "/pics/machu-picchu.webp"
},
"What is the capital of Australia?|Canberra": {
"answer": "/pics/canberra.webp"
},
"Which is the longest river in the United Kingdom?|Severn": {
"answer": "/pics/river-severn.webp"
},
"Which country has the most people?|India": {
"answer": "/pics/india.webp"
},
"On which continent is the Sahara?|Africa": {
"answer": "/pics/sahara.webp",
"ask": "/pics/sahara.webp"
},
"Mount Everest stands on the border of Nepal and which other country?|China": {
"answer": "/pics/mount-everest.webp",
"ask": "/pics/mount-everest.webp"
},
"Which is the largest state in the USA by area?|Alaska": {
"answer": "/pics/alaska.webp"
},
"What is the capital of Canada?|Ottawa": {
"answer": "/pics/ottawa.webp"
},
"In “The Twelve Days of Christmas”, what does my true love send on the fifth day?|Five gold rings": {
"answer": "/pics/ring-jewellery.webp"
},
"Which reindeer is named first in “’Twas the Night Before Christmas”?|Dasher": {
"answer": "/pics/reindeer.webp"
},
"What colour are the berries on mistletoe?|White": {
"answer": "/pics/mistletoe.webp"
},
"Which city has sent London the Trafalgar Square Christmas tree every year since 1947?|Oslo": {
"answer": "/pics/oslo.webp",
"ask": "/pics/trafalgar-square.webp"
},
"In “Home Alone”, what is the first name of the boy left behind?|Kevin": {
"answer": "/pics/macaulay-culkin.webp"
},
"Which Charles Dickens story has Ebenezer Scrooge in it?|A Christmas Carol": {
"answer": "/pics/charles-dickens.webp"
},
"Counting Jacob Marley, how many ghosts visit Scrooge?|Four": {
"answer": "/pics/ghost.webp"
},
"Which country started the tradition of the decorated Christmas tree?|Germany": {
"answer": "/pics/christmas-tree.webp"
},
"What is traditionally hidden inside a Christmas pudding?|A coin": {
"answer": "/pics/christmas-pudding.webp",
"ask": "/pics/christmas-pudding.webp"
},
"Which planet is known as the Red Planet?|Mars": {
"answer": "/pics/mars.webp"
},
"What is the chemical symbol for gold?|Au": {
"answer": "/pics/gold.webp"
},
"Who painted the Mona Lisa?|Leonardo da Vinci": {
"answer": "/pics/leonardo-da-vinci.webp",
"ask": "/pics/mona-lisa.webp"
},
"Which is the largest ocean on Earth?|The Pacific": {
"answer": "/pics/pacific-ocean.webp"
},
"Which is the longest river in the United Kingdom?|The Severn": {
"answer": "/pics/river-severn.webp"
},
"In which year did the Titanic sink?|1912": {
"answer": "/pics/rms-titanic.webp"
},
"How many players does a football team have on the pitch?|Eleven": {
"answer": "/pics/association-football.webp"
},
"Home Alone|1990": {
"answer": "/pics/macaulay-culkin.webp"
},
"It’s a Wonderful Life|1946": {
"answer": "/pics/james-stewart.webp"
},
"The Snowman|1982": {
"answer": "/pics/raymond-briggs.webp"
},
"Frozen|2013": {
"answer": "/pics/kristen-bell.webp"
},
"Die Hard|1988": {
"answer": "/pics/bruce-willis.webp"
},
"Miracle on 34th Street, the original|1947": {
"answer": "/pics/edmund-gwenn.webp"
},
"The Muppet Christmas Carol|1992": {
"answer": "/pics/michael-caine.webp"
},
"Love Actually|2003": {
"answer": "/pics/hugh-grant.webp"
},
"Gremlins|1984": {
"answer": "/pics/joe-dante.webp"
},
"The Wizard of Oz|1939": {
"answer": "/pics/judy-garland.webp"
},
"Casablanca|1942": {
"answer": "/pics/humphrey-bogart.webp"
},
"Singin’ in the Rain|1952": {
"answer": "/pics/gene-kelly.webp"
},
"Psycho|1960": {
"answer": "/pics/alfred-hitchcock.webp"
},
"Dr. No|1962": {
"answer": "/pics/sean-connery.webp"
},
"Mary Poppins|1964": {
"answer": "/pics/julie-andrews.webp"
},
"The Sound of Music|1965": {
"answer": "/pics/julie-andrews.webp"
},
"The Jungle Book|1967": {
"answer": "/pics/rudyard-kipling.webp"
},
"Chitty Chitty Bang Bang|1968": {
"answer": "/pics/dick-van-dyke.webp"
},
"The Godfather|1972": {
"answer": "/pics/marlon-brando.webp"
},
"Jaws|1975": {
"answer": "/pics/great-white-shark.webp"
},
"Star Wars|1977": {
"answer": "/pics/mark-hamill.webp"
},
"Grease|1978": {
"answer": "/pics/john-travolta.webp"
},
"Alien|1979": {
"answer": "/pics/sigourney-weaver.webp"
},
"E.T. the Extra-Terrestrial|1982": {
"answer": "/pics/steven-spielberg.webp"
},
"Ghostbusters|1984": {
"answer": "/pics/bill-murray.webp"
},
"Back to the Future|1985": {
"answer": "/pics/michael-j-fox.webp"
},
"Top Gun|1986": {
"answer": "/pics/grumman-f-14-tomcat.webp"
},
"Dirty Dancing|1987": {
"answer": "/pics/patrick-swayze.webp"
},
"The Lion King|1994": {
"answer": "/pics/lion.webp"
},
"Titanic|1997": {
"answer": "/pics/rms-titanic.webp"
},
"The Matrix|1999": {
"answer": "/pics/keanu-reeves.webp"
},
"Gladiator|2000": {
"answer": "/pics/russell-crowe.webp"
},
"Shrek|2001": {
"answer": "/pics/mike-myers.webp"
},
"Mamma Mia!|2008": {
"answer": "/pics/meryl-streep.webp"
},
"Avatar|2009": {
"answer": "/pics/james-cameron.webp"
},
"Inception|2010": {
"answer": "/pics/leonardo-dicaprio.webp"
},
"Skyfall|2012": {
"answer": "/pics/daniel-craig.webp"
},
"Paddington|2014": {
"answer": "/pics/ben-whishaw.webp"
},
"The Greatest Showman|2017": {
"answer": "/pics/hugh-jackman.webp"
},
"Barbie|2023": {
"answer": "/pics/margot-robbie.webp"
},
"🏠👦😱🎄|Home Alone": {
"answer": "/pics/macaulay-culkin.webp"
},
"🚂❄️🎫🔔|The Polar Express": {
"answer": "/pics/steam-locomotive.webp"
},
"🐸🐷👻🎩|The Muppet Christmas Carol": {
"answer": "/pics/michael-caine.webp"
},
"💚😠🎁⛰️|The Grinch": {
"answer": "/pics/dr-seuss.webp"
},
"⛄🥕👸❄️|Frozen": {
"answer": "/pics/kristen-bell.webp"
},
"💕🛬🎤🎄|Love Actually": {
"answer": "/pics/hugh-grant.webp"
},
"👼🔔🌉💵|It’s a Wonderful Life": {
"answer": "/pics/james-stewart.webp"
},
"🏠🔁🏡💑|The Holiday": {
"answer": "/pics/cameron-diaz.webp"
},
"🐻🧳🥪🚉|Paddington": {
"answer": "/pics/ben-whishaw.webp"
},
"🏢💥👮🎄|Die Hard": {
"answer": "/pics/bruce-willis.webp"
},
"🔔🔔🎸|Jingle Bell Rock": {
"answer": "/pics/bobby-helms.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e0281196c091f34455a99236f55"
},
"⛄🎩❄️|Frosty the Snowman": {
"answer": "/pics/snowman.webp"
},
"🦌🔴👃|Rudolph the Red-Nosed Reindeer": {
"answer": "/pics/reindeer.webp"
},
"🤫🌃|Silent Night": {
"answer": "/pics/franz-xaver-gruber.webp"
},
"🎅➡️🏘️|Santa Claus Is Comin’ to Town": {
"answer": "/pics/santa-claus.webp"
},
"🚗🏠🎄|Driving Home for Christmas": {
"answer": "/pics/chris-rea.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02d07faee12aa7e1f801a74264"
},
"👑👑👑|We Three Kings": {
"answer": "/pics/magi.webp"
},
"🥁👦|The Little Drummer Boy": {
"answer": "/pics/drum.webp"
},
"⚪🎄|White Christmas": {
"answer": "/pics/bing-crosby.webp"
},
"🎸💃🎄|Rockin’ Around the Christmas Tree": {
"answer": "/pics/brenda-lee.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e027d2cb999a77b834b747209b1"
},
"🚶☁️⛄|Walking in the Air": {
"answer": "/pics/howard-blake.webp"
},
"🔙🎄💔|Last Christmas": {
"answer": "/pics/george-michael.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02f2d2adaa21ad616df6241e7d"
},
"Add up every present in The Twelve Days of Christmas, counting each day’s lot again. How many gifts is that?|364": {
"answer": "/pics/partridge.webp"
},
"In what year was A Christmas Carol first published?|1843": {
"answer": "/pics/charles-dickens.webp",
"ask": "/pics/charles-dickens.webp"
},
"How long is the film Home Alone, in minutes?|103": {
"answer": "/pics/macaulay-culkin.webp"
},
"In what year was the monarch’s Christmas message first shown on television?|1957": {
"answer": "/pics/elizabeth-ii.webp",
"ask": "/pics/elizabeth-ii.webp"
},
"In what year did Band Aid release Do They Know It’s Christmas?|1984": {
"answer": "/pics/bob-geldof.webp"
},
"How many keys are there on a full-size piano?|88": {
"answer": "/pics/piano.webp",
"ask": "/pics/piano.webp"
},
"How many bones are there in a grown-up’s body?|206": {
"answer": "/pics/human-skeleton.webp",
"ask": "/pics/human-skeleton.webp"
},
"How high is Ben Nevis, in metres?|1345": {
"answer": "/pics/ben-nevis.webp",
"ask": "/pics/ben-nevis.webp"
},
"How many countries are members of the United Nations?|193": {
"answer": "/pics/united-nations.webp",
"ask": "/pics/united-nations.webp"
},
"How many dots are there on a pair of dice?|42": {
"answer": "/pics/dice.webp",
"ask": "/pics/dice.webp"
},
"How many minutes are there in a day?|1440": {
"answer": "/pics/clock.webp"
},
"How tall is the Eiffel Tower, in metres, to the very tip?|330": {
"answer": "/pics/eiffel-tower.webp",
"ask": "/pics/eiffel-tower.webp"
},
"What is an aglet?|The tip on the end of a shoelace": {
"answer": "/pics/shoelace.webp"
},
"Where on your body is your glabella?|Between your eyebrows": {
"answer": "/pics/forehead.webp"
},
"What is a lunula?|The pale half-moon at the base of a fingernail": {
"answer": "/pics/fingernail.webp"
},
"What is borborygmus?|A rumbling tummy": {
"answer": "/pics/stomach.webp"
},
"What is the punt of a wine bottle?|The dent in the bottom": {
"answer": "/pics/wine-bottle.webp",
"ask": "/pics/wine-bottle.webp"
},
"What does a vexillologist study?|Flags": {
"answer": "/pics/flag.webp"
},
"In the oldest words of The Twelve Days of Christmas, the four calling birds were “colly birds”. What is a colly bird?|A blackbird": {
"answer": "/pics/common-blackbird.webp"
},
"What is petrichor?|The smell of rain on dry ground": {
"answer": "/pics/rain.webp"
},
"What is a ferrule?|The metal band that holds the rubber on a pencil": {
"answer": "/pics/pencil.webp"
},
"Where on your body is your philtrum?|The groove between your nose and top lip": {
"answer": "/pics/philtrum.webp"
},
"In Home Alone, where is the family flying to for Christmas?|Paris": {
"answer": "/pics/paris.webp",
"ask": "/pics/airliner.webp"
},
"In The Twelve Days of Christmas, what arrives on the seventh day?|Swans a-swimming": {
"answer": "/pics/mute-swan.webp"
},
"Which country sends London the Christmas tree in Trafalgar Square every year?|Norway": {
"answer": "/pics/norway.webp",
"ask": "/pics/trafalgar-square.webp"
},
"Which of these reindeer is not in the poem that begins “’Twas the night before Christmas”?|Rudolph": {
"answer": "/pics/reindeer.webp"
},
"What was traditionally stirred into a Christmas pudding for one lucky person to find?|A silver sixpence": {
"answer": "/pics/christmas-pudding.webp"
},
"Who was known as “the King of Rock and Roll”?|Elvis Presley": {
"answer": "/pics/elvis-presley.webp"
},
"Which Fleetwood Mac album of 1977 has “Dreams” and “Go Your Own Way” on it?|Rumours": {
"answer": "/pics/fleetwood-mac.webp",
"cover": "https://image-cdn-ak.spotifycdn.com/image/ab67616d00001e0257df7ce0eac715cf70e519a7"
},
"Which David Bowie character had a band called the Spiders from Mars?|Ziggy Stardust": {
"answer": "/pics/david-bowie.webp"
},
"Which Michael Jackson album is the best-selling album of all time?|Thriller": {
"answer": "/pics/michael-jackson.webp"
},
"Which band sang “Take On Me”?|a-ha": {
"answer": "/pics/a-ha.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02e8dd4db47e7177c63b0b7d53"
},
"Who sang “Like a Virgin”?|Madonna": {
"answer": "/pics/madonna.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e0299d424b0873a9a714279a9f3"
},
"Which duo had hits with “West End Girls” and “It’s a Sin”?|Pet Shop Boys": {
"answer": "/pics/pet-shop-boys.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e023540f5cb8e1e7a54125f84db"
},
"Whose “Purple Rain” was both an album and a film?|Prince": {
"answer": "/pics/prince-musician.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e028a2ce3f148f57584269c3782"
},
"Which group’s first single was “Wannabe”?|Spice Girls": {
"answer": "/pics/spice-girls.webp"
},
"Which band did Oasis race to number one in the “Battle of Britpop” of 1995?|Blur": {
"answer": "/pics/blur-band.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02d2076e92f4d4bcef3c9722d6"
},
"Which Nirvana album has a swimming baby on the cover?|Nevermind": {
"answer": "/pics/nirvana-band.webp"
},
"Who sang “…Baby One More Time”?|Britney Spears": {
"answer": "/pics/britney-spears.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e0236cf58e3e7cf36a145b1da18"
},
"Which Whitney Houston hit from “The Bodyguard” was written by Dolly Parton?|I Will Always Love You": {
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02456c0b5d0316a80dc600802e"
},
"Which Adele album has “Someone Like You” on it?|21": {
"answer": "/pics/adele.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02e63ac9f24aab9acc90f81960"
},
"Which band’s first album was “Whatever People Say I Am, That’s What I’m Not”?|Arctic Monkeys": {
"answer": "/pics/arctic-monkeys.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e026b3fa88bdd4af566fbbf2bbf"
},
"Which Ed Sheeran album has “Shape of You” on it?|÷ (Divide)": {
"answer": "/pics/ed-sheeran.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02ba5db46f4b838ef6027e6f96"
},
"Who sang “Uptown Funk” with Mark Ronson?|Bruno Mars": {
"answer": "/pics/bruno-mars.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e029860171ddfee17f77a570cf6"
},
"Whose albums include “Lemonade” and “Renaissance”?|Beyoncé": {
"answer": "/pics/beyonc.webp"
},
"Which musical has the songs “Memory” and “Mr. Mistoffelees”?|Cats": {
"answer": "/pics/andrew-lloyd-webber.webp"
},
"In which musical do the Jets face the Sharks?|West Side Story": {
"answer": "/pics/leonard-bernstein.webp"
},
"Which musical is built from the songs of ABBA?|Mamma Mia!": {
"answer": "/pics/abba.webp"
},
"Which musical tells the story of the witches of Oz before Dorothy dropped in?|Wicked": {
"answer": "/pics/stephen-schwartz.webp"
},
"Who wrote the musical “Hamilton”?|Lin-Manuel Miranda": {
"answer": "/pics/lin-manuel-miranda.webp"
},
"Who sang “All I Want for Christmas Is You”?|Mariah Carey": {
"answer": "/pics/mariah-carey.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02c0862332847213b151ffab31"
},
"Which band had a hit with “Merry Xmas Everybody” in 1973?|Slade": {
"answer": "/pics/slade.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02efca0e2ea88254236356104c"
},
"The Pogues recorded “Fairytale of New York” with which singer?|Kirsty MacColl": {
"answer": "/pics/kirsty-maccoll.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02d78a4f4946cd9081bd6b57b5"
},
"Who had the 1994 Christmas number one with “Stay Another Day”?|East 17": {
"answer": "/pics/east-17.webp"
},
"Who wrote and sang “Last Christmas” with Wham!?|George Michael": {
"answer": "/pics/george-michael.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02f2d2adaa21ad616df6241e7d"
},
"Who sang “Driving Home for Christmas”?|Chris Rea": {
"answer": "/pics/chris-rea.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02d07faee12aa7e1f801a74264"
},
"Which Spice Girls song was the Christmas number one in 1996?|“2 Become 1”": {
"answer": "/pics/spice-girls.webp"
},
"Who released the album “21” in 2011?|Adele": {
"answer": "/pics/adele.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02e63ac9f24aab9acc90f81960"
},
"Which Ed Sheeran song begins “The club isn’t the best place to find a lover”?|“Shape of You”": {
"answer": "/pics/ed-sheeran.webp",
"cover": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02ba5db46f4b838ef6027e6f96"
},
"Which singer had a 2019 hit with “Someone You Loved”?|Lewis Capaldi": {
"answer": "/pics/lewis-capaldi.webp"
},
"Which singer released “Bad Guy” in 2019?|Billie Eilish": {
"answer": "/pics/billie-eilish.webp"
},
"Which band did Harry Styles first find fame with?|One Direction": {
"answer": "/pics/one-direction.webp"
},
"Which singer released “drivers license” in 2021?|Olivia Rodrigo": {
"answer": "/pics/olivia-rodrigo.webp"
},
"Which Dua Lipa album came out in 2020?|“Future Nostalgia”": {
"answer": "/pics/dua-lipa.webp",
"cover": "https://image-cdn-ak.spotifycdn.com/image/ab67616d00001e02c88bae7846e62a8ba59ee0bd"
},
"“Happy” by Pharrell Williams was written for which film?|“Despicable Me 2”": {
"answer": "/pics/steve-carell.webp"
},
"Who directed “Psycho” and “Vertigo”?|Alfred Hitchcock": {
"answer": "/pics/alfred-hitchcock.webp"
},
"In the film “The Wizard of Oz”, what colour are Dorothy’s slippers?|Ruby": {
"answer": "/pics/ruby.webp"
},
"Who played Holly Golightly in “Breakfast at Tiffany’s”?|Audrey Hepburn": {
"answer": "/pics/audrey-hepburn.webp"
},
"Which film of 1939 is set in Georgia during the American Civil War?|Gone with the Wind": {
"answer": "/pics/clark-gable.webp"
},
"In “Citizen Kane”, what is Rosebud?|A sledge": {
"answer": "/pics/orson-welles.webp"
},
"Who played Mary Poppins in the film of 1964?|Julie Andrews": {
"answer": "/pics/julie-andrews.webp"
},
"What is the snowman called in “Frozen”?|Olaf": {
"answer": "/pics/snowman.webp"
},
"What kind of fish is Nemo?|Clownfish": {
"answer": "/pics/clownfish.webp"
},
"Who is the voice of Donkey in “Shrek”?|Eddie Murphy": {
"answer": "/pics/eddie-murphy.webp"
},
"Which studio made “Spirited Away” and “My Neighbour Totoro”?|Studio Ghibli": {
"answer": "/pics/studio-ghibli.webp"
},
"In “The Lion King”, who is Simba’s father?|Mufasa": {
"answer": "/pics/lion.webp"
},
"Who directed “Jaws”, “E.T.” and “Jurassic Park”?|Steven Spielberg": {
"answer": "/pics/steven-spielberg.webp"
},
"Who plays Hermione Granger in the “Harry Potter” films?|Emma Watson": {
"answer": "/pics/emma-watson.webp"
},
"What are the blue people of “Avatar” called?|Na’vi": {
"answer": "/pics/james-cameron.webp"
},
"Who plays Iron Man in the Marvel films?|Robert Downey Jr.": {
"answer": "/pics/robert-downey-jr.webp"
},
"In “The Lord of the Rings”, what is Frodo’s surname?|Baggins": {
"answer": "/pics/elijah-wood.webp"
},
"Who was the first actor to play James Bond in the cinema series?|Sean Connery": {
"answer": "/pics/sean-connery.webp"
},
"In which film does Hugh Grant play a bookshop owner who falls for a film star?|Notting Hill": {
"answer": "/pics/hugh-grant.webp"
},
"In which city is “The Full Monty” set?|Sheffield": {
"answer": "/pics/sheffield.webp"
},
"Who plays James Bond in “Skyfall”?|Daniel Craig": {
"answer": "/pics/daniel-craig.webp"
},
"Which country does Paddington Bear come from?|Peru": {
"answer": "/pics/peru.webp"
},
"Which studio in Bristol makes the “Wallace & Gromit” films?|Aardman": {
"answer": "/pics/aardman-animations.webp"
},
"In “Home Alone”, what is the name of the boy left behind?|Kevin": {
"answer": "/pics/macaulay-culkin.webp"
},
"In “Love Actually”, who plays the Prime Minister?|Hugh Grant": {
"answer": "/pics/hugh-grant.webp"
},
"In “The Muppet Christmas Carol”, who plays Scrooge?|Michael Caine": {
"answer": "/pics/michael-caine.webp"
},
"Which film is set in Nakatomi Plaza on Christmas Eve?|“Die Hard”": {
"answer": "/pics/bruce-willis.webp"
},
"In “The Polar Express”, where is the train going?|The North Pole": {
"answer": "/pics/north-pole.webp"
},
"Which film features the song “Circle of Life”?|“The Lion King”": {
"answer": "/pics/lion.webp"
},
"What is the name of Shrek’s wife?|Fiona": {
"answer": "/pics/cameron-diaz.webp"
},
"In “Up”, what lifts Carl’s house into the air?|Thousands of balloons": {
"answer": "/pics/balloon.webp"
},
"Which studio made “Spirited Away”?|Studio Ghibli": {
"answer": "/pics/studio-ghibli.webp"
},
"In “Frozen”, what is the name of Anna’s sister?|Elsa": {
"answer": "/pics/idina-menzel.webp"
},
"In “Ratatouille”, what is the rat’s name?|Remy": {
"answer": "/pics/rat.webp"
},
"Which country gave the world sushi?|Japan": {
"answer": "/pics/japan.webp"
},
"Paella comes from which country?|Spain": {
"answer": "/pics/spain.webp",
"ask": "/pics/paella.webp"
},
"What is hummus mainly made from?|Chickpeas": {
"answer": "/pics/chickpea.webp"
},
"Which Italian city is the home of pizza?|Naples": {
"answer": "/pics/naples.webp"
},
"Kimchi is a staple of which country’s cooking?|Korea": {
"answer": "/pics/south-korea.webp",
"ask": "/pics/kimchi.webp"
},
"Which bread is baked on the wall of a tandoor oven?|Naan": {
"answer": "/pics/naan.webp"
},
"Which country does tiramisu come from?|Italy": {
"answer": "/pics/italy.webp",
"ask": "/pics/tiramisu.webp"
},
"Which bean is chocolate made from?|Cocoa": {
"answer": "/pics/cocoa-bean.webp",
"ask": "/pics/chocolate.webp"
},
"Which Scottish biscuit is made from just butter, sugar and flour?|Shortbread": {
"answer": "/pics/shortbread.webp"
},
"Which fruit goes into a Black Forest gateau?|Cherries": {
"answer": "/pics/cherry.webp"
},
"Besides sugar, what is meringue made from?|Egg whites": {
"answer": "/pics/meringue.webp",
"ask": "/pics/meringue.webp"
},
"What gives Turkish delight its traditional flavour?|Rosewater": {
"answer": "/pics/rose-water.webp",
"ask": "/pics/turkish-delight.webp"
},
"Which fruit is cider made from?|Apples": {
"answer": "/pics/apple.webp"
},
"Which spirit goes into a mojito?|Rum": {
"answer": "/pics/rum.webp",
"ask": "/pics/mojito.webp"
},
"What flavours Earl Grey tea?|Bergamot": {
"answer": "/pics/bergamot-orange.webp",
"ask": "/pics/earl-grey-tea.webp"
},
"Which sparkling wine comes from the Veneto, in north-east Italy?|Prosecco": {
"answer": "/pics/prosecco.webp"
},
"Which plant is tequila made from?|Blue agave": {
"answer": "/pics/agave-tequilana.webp",
"ask": "/pics/tequila.webp"
},
"Which coffee is an espresso topped up with hot water?|Americano": {
"answer": "/pics/caff-americano.webp"
},
"Which meat goes into a shepherd’s pie?|Lamb": {
"answer": "/pics/lamb-and-mutton.webp",
"ask": "/pics/shepherd-s-pie.webp"
},
"Which sauce is traditionally served with roast lamb?|Mint sauce": {
"answer": "/pics/mint-sauce.webp"
},
"Haggis is traditionally served with neeps and what?|Tatties": {
"answer": "/pics/potato.webp",
"ask": "/pics/haggis.webp"
},
"A Cornish pasty is filled with beef, potato, onion and which other vegetable?|Swede": {
"answer": "/pics/rutabaga.webp",
"ask": "/pics/pasty.webp"
},
"Wensleydale cheese comes from which county?|Yorkshire": {
"ask": "/pics/wensleydale-cheese.webp"
},
"In Britain, what are pigs in blankets wrapped in?|Bacon": {
"answer": "/pics/bacon.webp"
},
"What was traditionally hidden in a Christmas pudding?|A silver coin": {
"answer": "/pics/coin.webp"
},
"Which spirit is traditionally poured over a Christmas pudding and set alight?|Brandy": {
"answer": "/pics/brandy.webp"
},
"Stollen is a Christmas bread from which country?|Germany": {
"answer": "/pics/germany.webp",
"ask": "/pics/stollen.webp"
},
"Panettone comes from which country?|Italy": {
"answer": "/pics/italy.webp",
"ask": "/pics/panettone.webp"
},
"What is the main filling of a traditional mince pie today?|Dried fruit and spices": {
"answer": "/pics/mince-pie.webp"
},
"Which sauce, made with berries, is traditionally served with turkey?|Cranberry sauce": {
"answer": "/pics/cranberry-sauce.webp"
},
"What is the main ingredient of guacamole?|Avocado": {
"answer": "/pics/avocado.webp",
"ask": "/pics/guacamole.webp"
},
"Which pulse is hummus made from?|Chickpeas": {
"answer": "/pics/chickpea.webp"
},
"Which pasta is shaped like little bow ties?|Farfalle": {
"answer": "/pics/farfalle.webp"
},
"Which spice gives paella its yellow colour?|Saffron": {
"answer": "/pics/saffron.webp",
"ask": "/pics/paella.webp"
},
"Which vegetable is sauerkraut made from?|Cabbage": {
"answer": "/pics/cabbage.webp",
"ask": "/pics/sauerkraut.webp"
},
"What does “al dente” mean for pasta?|Firm to the bite": {
"answer": "/pics/al-dente.webp"
},
"Which cheese goes on a classic Margherita pizza?|Mozzarella": {
"answer": "/pics/mozzarella.webp"
},
"Which is the tallest animal on Earth?|Giraffe": {
"answer": "/pics/giraffe.webp"
},
"What is a female fox called?|A vixen": {
"answer": "/pics/red-fox.webp"
},
"Which is the only bird that can fly backwards?|Hummingbird": {
"answer": "/pics/hummingbird.webp"
},
"What do giant pandas mostly eat?|Bamboo": {
"answer": "/pics/bamboo.webp"
},
"How many legs does a spider have?|Eight": {
"answer": "/pics/spider.webp"
},
"Which is the largest ocean?|Pacific": {
"answer": "/pics/pacific-ocean.webp"
},
"What is the world’s largest coral reef system?|Great Barrier Reef": {
"answer": "/pics/great-barrier-reef.webp"
},
"Which is the largest whale with teeth?|Sperm whale": {
"answer": "/pics/sperm-whale.webp"
},
"How many arms do most starfish have?|Five": {
"answer": "/pics/starfish.webp"
},
"What is the deepest part of the world’s oceans called?|Mariana Trench": {
"answer": "/pics/mariana-trench.webp"
},
"What do bees collect from flowers to make honey?|Nectar": {
"answer": "/pics/nectar.webp",
"ask": "/pics/honey-bee.webp"
},
"Which tree do acorns grow on?|Oak": {
"answer": "/pics/oak.webp",
"ask": "/pics/acorn.webp"
},
"What is it called when plants make food from sunlight?|Photosynthesis": {
"answer": "/pics/photosynthesis.webp"
},
"Which kind of cloud brings a thunderstorm?|Cumulonimbus": {
"answer": "/pics/cumulonimbus-cloud.webp"
},
"Which flower is worn in Wales on St David’s Day?|Daffodil": {
"answer": "/pics/daffodil.webp"
},
"Which bird is most often seen on British Christmas cards?|Robin": {
"answer": "/pics/european-robin.webp"
},
"What are reindeer called in North America?|Caribou": {
"answer": "/pics/caribou.webp"
},
"What is an animal’s long winter sleep called?|Hibernation": {
"answer": "/pics/hibernation.webp"
},
"How many sides does a snowflake have?|Six": {
"answer": "/pics/snowflake.webp"
},
"Which is the largest species of penguin?|Emperor": {
"answer": "/pics/emperor-penguin.webp"
},
"Polar bears live around which pole?|The North Pole": {
"answer": "/pics/north-pole.webp",
"ask": "/pics/polar-bear.webp"
},
"Which evergreen with red berries has prickly leaves?|Holly": {
"answer": "/pics/holly.webp"
},
"Mistletoe has berries of which colour?|White": {
"answer": "/pics/mistletoe.webp"
},
"How many bones are there in an adult human body?|206": {
"answer": "/pics/human-skeleton.webp",
"ask": "/pics/human-skeleton.webp"
},
"What is the largest organ of the human body?|The skin": {
"answer": "/pics/human-skin.webp"
},
"Which blood cells carry oxygen?|Red blood cells": {
"answer": "/pics/red-blood-cell.webp"
},
"Where is the smallest bone in the body?|The ear": {
"answer": "/pics/ear.webp"
},
"How many chambers does the human heart have?|Four": {
"answer": "/pics/human-heart.webp"
},
"Which part of the eye is coloured?|The iris": {
"answer": "/pics/iris-anatomy.webp"
},
"Which of the Seven Wonders of the Ancient World is still standing?|The Great Pyramid of Giza": {
"answer": "/pics/great-pyramid-of-giza.webp"
},
"Who was the first Roman emperor?|Augustus": {
"answer": "/pics/augustus.webp"
},
"Which city was buried when Vesuvius erupted in AD 79?|Pompeii": {
"answer": "/pics/pompeii.webp",
"ask": "/pics/mount-vesuvius.webp"
},
"Which queen of Egypt was the lover of both Julius Caesar and Mark Antony?|Cleopatra": {
"answer": "/pics/cleopatra.webp"
},
"Which wall did the Romans build across the north of England?|Hadrian’s Wall": {
"answer": "/pics/hadrian-s-wall.webp"
},
"Who reigned longer than any other British monarch?|Elizabeth II": {
"answer": "/pics/elizabeth-ii.webp"
},
"Which king was found under a car park in Leicester in 2012?|Richard III": {
"answer": "/pics/richard-iii-of-england.webp"
},
"Who was the mother of Elizabeth I?|Anne Boleyn": {
"answer": "/pics/anne-boleyn.webp"
},
"Which king put his seal to Magna Carta in 1215?|John": {
"answer": "/pics/john-king-of-england.webp",
"ask": "/pics/magna-carta.webp"
},
"Who was Queen Victoria’s husband?|Prince Albert": {
"answer": "/pics/prince-albert-of-saxe-coburg-and-gotha.webp",
"ask": "/pics/queen-victoria.webp"
},
"Which royal house came after the Tudors?|Stuart": {
"answer": "/pics/house-of-stuart.webp"
},
"In which year did the Second World War end?|1945": {
"answer": "/pics/second-world-war.webp"
},
"In which year did people first land on the Moon?|1969": {
"answer": "/pics/apollo-11.webp"
},
"Which country did Britain fight over the Falkland Islands in 1982?|Argentina": {
"answer": "/pics/argentina.webp",
"ask": "/pics/falkland-islands.webp"
},
"Nelson Mandela became president of which country in 1994?|South Africa": {
"answer": "/pics/south-africa.webp",
"ask": "/pics/nelson-mandela.webp"
},
"Who was granted the first patent for the telephone, in 1876?|Alexander Graham Bell": {
"answer": "/pics/alexander-graham-bell.webp"
},
"Who discovered penicillin in 1928?|Alexander Fleming": {
"answer": "/pics/alexander-fleming.webp"
},
"Who was the first woman to win a Nobel Prize?|Marie Curie": {
"answer": "/pics/marie-curie.webp"
},
"Whose husband, Prince Albert, helped make Christmas trees popular in Britain?|Queen Victoria": {
"answer": "/pics/queen-victoria.webp"
},
"Who wrote “A Christmas Carol”?|Charles Dickens": {
"answer": "/pics/charles-dickens.webp"
},
"In which year was the Christmas truce on the Western Front?|1914": {
"answer": "/pics/christmas-truce.webp"
},
"Which country gives London the Trafalgar Square Christmas tree each year?|Norway": {
"answer": "/pics/norway.webp",
"ask": "/pics/trafalgar-square.webp"
},
"Which king gave the first royal Christmas broadcast, in 1932?|George V": {
"answer": "/pics/george-v.webp"
},
"The first commercial Christmas card was sent in which decade?|1840s": {
"answer": "/pics/christmas-card.webp"
},
"Christmas celebrations were banned in England in the 1640s and 1650s, during whose time in power?|Oliver Cromwell": {
"answer": "/pics/oliver-cromwell.webp"
},
"On which date does Boxing Day fall?|26 December": {
"answer": "/pics/boxing-day.webp"
},
"What is the capital of Spain?|Madrid": {
"answer": "/pics/madrid.webp"
},
"What is the capital of Turkey?|Ankara": {
"answer": "/pics/ankara.webp"
},
"What is the capital of Brazil?|Brasília": {
"answer": "/pics/bras-lia.webp"
},
"What is the capital of Egypt?|Cairo": {
"answer": "/pics/cairo.webp"
},
"Which is the highest mountain in the United Kingdom?|Ben Nevis": {
"answer": "/pics/ben-nevis.webp"
},
"Which river flows through Paris?|Seine": {
"answer": "/pics/seine.webp",
"ask": "/pics/paris.webp"
},
"Which is the largest hot desert in the world?|Sahara": {
"answer": "/pics/sahara.webp"
},
"Which mountains lie between France and Spain?|The Pyrenees": {
"answer": "/pics/pyrenees.webp"
},
"Which river is usually counted the longest in the world?|Nile": {
"answer": "/pics/nile.webp"
},
"On which continent are the Andes?|South America": {
"answer": "/pics/south-america.webp"
},
"What is the capital of Wales?|Cardiff": {
"answer": "/pics/cardiff.webp"
},
"Which city stands at the mouth of the River Mersey?|Liverpool": {
"answer": "/pics/liverpool.webp"
},
"What is the most northerly point of mainland Britain?|Dunnet Head": {
"answer": "/pics/dunnet-head.webp"
},
"What is the capital of Northern Ireland?|Belfast": {
"answer": "/pics/belfast.webp"
},
"Which stretch of water lies between the Isle of Wight and the mainland?|The Solent": {
"answer": "/pics/solent.webp"
},
"Which country’s flag is a red disc on a white background?|Japan": {
"answer": "/pics/flag-of-japan.webp"
},
"Which country has a maple leaf on its flag?|Canada": {
"answer": "/pics/flag-of-canada.webp"
},
"In which country is the city of Marrakesh?|Morocco": {
"answer": "/pics/marrakesh.webp",
"ask": "/pics/marrakesh.webp"
},
"Which country is shaped like a boot?|Italy": {
"answer": "/pics/italy.webp"
},
"Which is the largest country in the world by area?|Russia": {
"answer": "/pics/russia.webp"
},
"Which two colours make up the flag of Poland?|White and red": {
"answer": "/pics/flag-of-poland.webp"
},
"In which city is the Colosseum?|Rome": {
"answer": "/pics/rome.webp",
"ask": "/pics/colosseum.webp"
},
"Which country is home to Machu Picchu?|Peru": {
"answer": "/pics/machu-picchu.webp",
"ask": "/pics/machu-picchu.webp"
},
"The Great Barrier Reef lies off which country?|Australia": {
"answer": "/pics/australia.webp",
"ask": "/pics/great-barrier-reef.webp"
},
"In which city is the Sagrada Família?|Barcelona": {
"answer": "/pics/barcelona.webp",
"ask": "/pics/sagrada-fam-lia.webp"
},
"Which country has the Taj Mahal?|India": {
"answer": "/pics/taj-mahal.webp",
"ask": "/pics/taj-mahal.webp"
},
"Mount Kilimanjaro is in which country?|Tanzania": {
"answer": "/pics/mount-kilimanjaro.webp",
"ask": "/pics/mount-kilimanjaro.webp"
},
"Which river runs through the Grand Canyon?|The Colorado": {
"answer": "/pics/colorado-river.webp",
"ask": "/pics/grand-canyon.webp"
},
"In which country is the ancient city of Petra?|Jordan": {
"answer": "/pics/petra.webp",
"ask": "/pics/petra.webp"
},
"Rovaniemi, the “official home of Santa Claus”, is in which country?|Finland": {
"answer": "/pics/rovaniemi.webp",
"ask": "/pics/rovaniemi.webp"
},
"“Silent Night” was first sung in which country?|Austria": {
"answer": "/pics/oberndorf-bei-salzburg.webp"
},
"Christmas Island is a territory of which country?|Australia": {
"answer": "/pics/christmas-island.webp",
"ask": "/pics/christmas-island.webp"
},
"In which country is a KFC meal a popular Christmas tradition?|Japan": {
"answer": "/pics/japan.webp",
"ask": "/pics/kfc.webp"
},
"Poinsettias first came from which country?|Mexico": {
"answer": "/pics/poinsettia.webp",
"ask": "/pics/poinsettia.webp"
},
"In which city is the Rockefeller Center Christmas tree?|New York": {
"answer": "/pics/new-york-city.webp",
"ask": "/pics/rockefeller-center.webp"
},
"What is the capital of Norway?|Oslo": {
"answer": "/pics/oslo.webp"
}
};
const answers = {
"a-ha": "/pics/a-ha.webp",
"abba": "/pics/abba.webp",
"aardman animations": "/pics/aardman-animations.webp",
"adele": "/pics/adele.webp",
"agave tequilana": "/pics/agave-tequilana.webp",
"airliner": "/pics/airliner.webp",
"al dente": "/pics/al-dente.webp",
"alaska": "/pics/alaska.webp",
"alexander fleming": "/pics/alexander-fleming.webp",
"alexander graham bell": "/pics/alexander-graham-bell.webp",
"alfred hitchcock": "/pics/alfred-hitchcock.webp",
"almond": "/pics/almond.webp",
"amy winehouse": "/pics/amy-winehouse.webp",
"andrew lloyd webber": "/pics/andrew-lloyd-webber.webp",
"ankara": "/pics/ankara.webp",
"anne boleyn": "/pics/anne-boleyn.webp",
"apollo 11": "/pics/apollo-11.webp",
"apple": "/pics/apple.webp",
"arctic monkeys": "/pics/arctic-monkeys.webp",
"argentina": "/pics/argentina.webp",
"association football": "/pics/association-football.webp",
"audrey hepburn": "/pics/audrey-hepburn.webp",
"augustus": "/pics/augustus.webp",
"australia": "/pics/australia.webp",
"avocado": "/pics/avocado.webp",
"bacon": "/pics/bacon.webp",
"balloon": "/pics/balloon.webp",
"bamboo": "/pics/bamboo.webp",
"barcelona": "/pics/barcelona.webp",
"bat": "/pics/bat.webp",
"battle of hastings": "/pics/battle-of-hastings.webp",
"beetroot": "/pics/beetroot.webp",
"belfast": "/pics/belfast.webp",
"ben nevis": "/pics/ben-nevis.webp",
"ben whishaw": "/pics/ben-whishaw.webp",
"bergamot orange": "/pics/bergamot-orange.webp",
"berlin wall": "/pics/berlin-wall.webp",
"beyoncé": "/pics/beyonc.webp",
"bill murray": "/pics/bill-murray.webp",
"billie eilish": "/pics/billie-eilish.webp",
"bing crosby": "/pics/bing-crosby.webp",
"blue whale": "/pics/blue-whale.webp",
"bob geldof": "/pics/bob-geldof.webp",
"bobby helms": "/pics/bobby-helms.webp",
"boxing day": "/pics/boxing-day.webp",
"brandy": "/pics/brandy.webp",
"brasília": "/pics/bras-lia.webp",
"brenda lee": "/pics/brenda-lee.webp",
"britney spears": "/pics/britney-spears.webp",
"bruce willis": "/pics/bruce-willis.webp",
"bruno mars": "/pics/bruno-mars.webp",
"cabbage": "/pics/cabbage.webp",
"caffè americano": "/pics/caff-americano.webp",
"cairo": "/pics/cairo.webp",
"cameron diaz": "/pics/cameron-diaz.webp",
"canberra": "/pics/canberra.webp",
"carbon dioxide": "/pics/carbon-dioxide.webp",
"cardiff": "/pics/cardiff.webp",
"caribou": "/pics/caribou.webp",
"charles dickens": "/pics/charles-dickens.webp",
"cheetah": "/pics/cheetah.webp",
"cherry": "/pics/cherry.webp",
"chickpea": "/pics/chickpea.webp",
"chris rea": "/pics/chris-rea.webp",
"christmas island": "/pics/christmas-island.webp",
"christmas card": "/pics/christmas-card.webp",
"christmas pudding": "/pics/christmas-pudding.webp",
"christmas tree": "/pics/christmas-tree.webp",
"christmas truce": "/pics/christmas-truce.webp",
"clark gable": "/pics/clark-gable.webp",
"cleopatra": "/pics/cleopatra.webp",
"clownfish": "/pics/clownfish.webp",
"coast redwood": "/pics/coast-redwood.webp",
"cocoa bean": "/pics/cocoa-bean.webp",
"colorado river": "/pics/colorado-river.webp",
"common blackbird": "/pics/common-blackbird.webp",
"common daisy": "/pics/common-daisy.webp",
"county tipperary": "/pics/county-tipperary.webp",
"cranberry sauce": "/pics/cranberry-sauce.webp",
"cumulonimbus cloud": "/pics/cumulonimbus-cloud.webp",
"daffodil": "/pics/daffodil.webp",
"daniel craig": "/pics/daniel-craig.webp",
"david bowie": "/pics/david-bowie.webp",
"derbyshire": "/pics/derbyshire.webp",
"devils tower": "/pics/devils-tower.webp",
"diamond": "/pics/diamond.webp",
"dice": "/pics/dice.webp",
"dick van dyke": "/pics/dick-van-dyke.webp",
"dr. seuss": "/pics/dr-seuss.webp",
"dua lipa": "/pics/dua-lipa.webp",
"dunnet head": "/pics/dunnet-head.webp",
"east 17": "/pics/east-17.webp",
"ed sheeran": "/pics/ed-sheeran.webp",
"eddie murphy": "/pics/eddie-murphy.webp",
"edmund gwenn": "/pics/edmund-gwenn.webp",
"eiffel tower": "/pics/eiffel-tower.webp",
"elijah wood": "/pics/elijah-wood.webp",
"elizabeth ii": "/pics/elizabeth-ii.webp",
"elvis presley": "/pics/elvis-presley.webp",
"emma watson": "/pics/emma-watson.webp",
"emperor penguin": "/pics/emperor-penguin.webp",
"european robin": "/pics/european-robin.webp",
"farfalle": "/pics/farfalle.webp",
"fingernail": "/pics/fingernail.webp",
"flag of canada": "/pics/flag-of-canada.webp",
"flag of japan": "/pics/flag-of-japan.webp",
"flag of poland": "/pics/flag-of-poland.webp",
"fleetwood mac": "/pics/fleetwood-mac.webp",
"franz xaver gruber": "/pics/franz-xaver-gruber.webp",
"gene kelly": "/pics/gene-kelly.webp",
"george ezra": "/pics/george-ezra.webp",
"george michael": "/pics/george-michael.webp",
"george v": "/pics/george-v.webp",
"germany": "/pics/germany.webp",
"giraffe": "/pics/giraffe.webp",
"gold": "/pics/gold.webp",
"great barrier reef": "/pics/great-barrier-reef.webp",
"great fire of london": "/pics/great-fire-of-london.webp",
"great pyramid of giza": "/pics/great-pyramid-of-giza.webp",
"great white shark": "/pics/great-white-shark.webp",
"grumman f-14 tomcat": "/pics/grumman-f-14-tomcat.webp",
"hadrian’s wall": "/pics/hadrian-s-wall.webp",
"halloumi": "/pics/halloumi.webp",
"heath ledger": "/pics/heath-ledger.webp",
"henry viii of england": "/pics/henry-viii-of-england.webp",
"hibernation": "/pics/hibernation.webp",
"holly": "/pics/holly.webp",
"house of stuart": "/pics/house-of-stuart.webp",
"howard blake": "/pics/howard-blake.webp",
"hugh grant": "/pics/hugh-grant.webp",
"hugh jackman": "/pics/hugh-jackman.webp",
"human heart": "/pics/human-heart.webp",
"human skeleton": "/pics/human-skeleton.webp",
"human skin": "/pics/human-skin.webp",
"hummingbird": "/pics/hummingbird.webp",
"humphrey bogart": "/pics/humphrey-bogart.webp",
"idina menzel": "/pics/idina-menzel.webp",
"india": "/pics/india.webp",
"italy": "/pics/italy.webp",
"james cameron": "/pics/james-cameron.webp",
"james stewart": "/pics/james-stewart.webp",
"japan": "/pics/japan.webp",
"joe dante": "/pics/joe-dante.webp",
"john newton": "/pics/john-newton.webp",
"john travolta": "/pics/john-travolta.webp",
"john, king of england": "/pics/john-king-of-england.webp",
"johnny depp": "/pics/johnny-depp.webp",
"judy garland": "/pics/judy-garland.webp",
"julie andrews": "/pics/julie-andrews.webp",
"keanu reeves": "/pics/keanu-reeves.webp",
"kirsty maccoll": "/pics/kirsty-maccoll.webp",
"kristen bell": "/pics/kristen-bell.webp",
"lamb and mutton": "/pics/lamb-and-mutton.webp",
"leonard bernstein": "/pics/leonard-bernstein.webp",
"leonardo dicaprio": "/pics/leonardo-dicaprio.webp",
"leonardo da vinci": "/pics/leonardo-da-vinci.webp",
"lewis capaldi": "/pics/lewis-capaldi.webp",
"lin-manuel miranda": "/pics/lin-manuel-miranda.webp",
"liverpool": "/pics/liverpool.webp",
"macaulay culkin": "/pics/macaulay-culkin.webp",
"machu picchu": "/pics/machu-picchu.webp",
"madonna": "/pics/madonna.webp",
"madrid": "/pics/madrid.webp",
"magi": "/pics/magi.webp",
"magna carta": "/pics/magna-carta.webp",
"margaret thatcher": "/pics/margaret-thatcher.webp",
"margot robbie": "/pics/margot-robbie.webp",
"mariah carey": "/pics/mariah-carey.webp",
"mariana trench": "/pics/mariana-trench.webp",
"marie curie": "/pics/marie-curie.webp",
"mark hamill": "/pics/mark-hamill.webp",
"marlon brando": "/pics/marlon-brando.webp",
"marrakesh": "/pics/marrakesh.webp",
"mars": "/pics/mars.webp",
"meg ryan": "/pics/meg-ryan.webp",
"mel gibson": "/pics/mel-gibson.webp",
"meringue": "/pics/meringue.webp",
"meryl streep": "/pics/meryl-streep.webp",
"michael caine": "/pics/michael-caine.webp",
"michael j. fox": "/pics/michael-j-fox.webp",
"michael jackson": "/pics/michael-jackson.webp",
"mike myers": "/pics/mike-myers.webp",
"mince pie": "/pics/mince-pie.webp",
"mint sauce": "/pics/mint-sauce.webp",
"mistletoe": "/pics/mistletoe.webp",
"moon": "/pics/moon.webp",
"mount everest": "/pics/mount-everest.webp",
"mount kilimanjaro": "/pics/mount-kilimanjaro.webp",
"mozzarella": "/pics/mozzarella.webp",
"mute swan": "/pics/mute-swan.webp",
"naan": "/pics/naan.webp",
"naples": "/pics/naples.webp",
"nectar": "/pics/nectar.webp",
"neil armstrong": "/pics/neil-armstrong.webp",
"new york city": "/pics/new-york-city.webp",
"nile": "/pics/nile.webp",
"north pole": "/pics/north-pole.webp",
"norway": "/pics/norway.webp",
"oak": "/pics/oak.webp",
"oberndorf bei salzburg": "/pics/oberndorf-bei-salzburg.webp",
"octopus": "/pics/octopus.webp",
"oliver cromwell": "/pics/oliver-cromwell.webp",
"olivia rodrigo": "/pics/olivia-rodrigo.webp",
"one direction": "/pics/one-direction.webp",
"orson welles": "/pics/orson-welles.webp",
"oslo": "/pics/oslo.webp",
"ostrich": "/pics/ostrich.webp",
"ottawa": "/pics/ottawa.webp",
"pacific ocean": "/pics/pacific-ocean.webp",
"paris": "/pics/paris.webp",
"partridge": "/pics/partridge.webp",
"patrick swayze": "/pics/patrick-swayze.webp",
"pencil": "/pics/pencil.webp",
"peru": "/pics/peru.webp",
"pet shop boys": "/pics/pet-shop-boys.webp",
"petra": "/pics/petra.webp",
"philtrum": "/pics/philtrum.webp",
"photosynthesis": "/pics/photosynthesis.webp",
"piano": "/pics/piano.webp",
"plum": "/pics/plum.webp",
"poinsettia": "/pics/poinsettia.webp",
"pompeii": "/pics/pompeii.webp",
"potato": "/pics/potato.webp",
"prince albert of saxe-coburg and gotha": "/pics/prince-albert-of-saxe-coburg-and-gotha.webp",
"prosecco": "/pics/prosecco.webp",
"pyrenees": "/pics/pyrenees.webp",
"queen victoria": "/pics/queen-victoria.webp",
"r.e.m.": "/pics/r-e-m.webp",
"rms titanic": "/pics/rms-titanic.webp",
"raymond briggs": "/pics/raymond-briggs.webp",
"red blood cell": "/pics/red-blood-cell.webp",
"red fox": "/pics/red-fox.webp",
"reindeer": "/pics/reindeer.webp",
"richard iii of england": "/pics/richard-iii-of-england.webp",
"rick astley": "/pics/rick-astley.webp",
"river severn": "/pics/river-severn.webp",
"robert burns": "/pics/robert-burns.webp",
"robert downey jr.": "/pics/robert-downey-jr.webp",
"rome": "/pics/rome.webp",
"rose water": "/pics/rose-water.webp",
"rovaniemi": "/pics/rovaniemi.webp",
"ruby": "/pics/ruby.webp",
"rudyard kipling": "/pics/rudyard-kipling.webp",
"rum": "/pics/rum.webp",
"russell crowe": "/pics/russell-crowe.webp",
"russia": "/pics/russia.webp",
"rutabaga": "/pics/rutabaga.webp",
"saffron": "/pics/saffron.webp",
"sahara": "/pics/sahara.webp",
"santa claus": "/pics/santa-claus.webp",
"sean connery": "/pics/sean-connery.webp",
"second world war": "/pics/second-world-war.webp",
"seine": "/pics/seine.webp",
"seneca falls, new york": "/pics/seneca-falls-new-york.webp",
"sheffield": "/pics/sheffield.webp",
"shortbread": "/pics/shortbread.webp",
"sigourney weaver": "/pics/sigourney-weaver.webp",
"slade": "/pics/slade.webp",
"snowflake": "/pics/snowflake.webp",
"snowman": "/pics/snowman.webp",
"solent": "/pics/solent.webp",
"south africa": "/pics/south-africa.webp",
"south america": "/pics/south-america.webp",
"south korea": "/pics/south-korea.webp",
"spain": "/pics/spain.webp",
"sperm whale": "/pics/sperm-whale.webp",
"spice girls": "/pics/spice-girls.webp",
"spider": "/pics/spider.webp",
"starfish": "/pics/starfish.webp",
"steam locomotive": "/pics/steam-locomotive.webp",
"stephen schwartz": "/pics/stephen-schwartz.webp",
"steve carell": "/pics/steve-carell.webp",
"steven spielberg": "/pics/steven-spielberg.webp",
"studio ghibli": "/pics/studio-ghibli.webp",
"taj mahal": "/pics/taj-mahal.webp",
"tofu": "/pics/tofu.webp",
"united nations": "/pics/united-nations.webp",
"wine bottle": "/pics/wine-bottle.webp",
"acorn": "/pics/acorn.webp",
"bakewell tart": "/pics/bakewell-tart.webp",
"black forest gateau": "/pics/black-forest-gateau.webp",
"borscht": "/pics/borscht.webp",
"chocolate": "/pics/chocolate.webp",
"colosseum": "/pics/colosseum.webp",
"earl grey tea": "/pics/earl-grey-tea.webp",
"falkland islands": "/pics/falkland-islands.webp",
"grand canyon": "/pics/grand-canyon.webp",
"guacamole": "/pics/guacamole.webp",
"haggis": "/pics/haggis.webp",
"honey bee": "/pics/honey-bee.webp",
"hummus": "/pics/hummus.webp",
"kfc": "/pics/kfc.webp",
"kimchi": "/pics/kimchi.webp",
"marzipan": "/pics/marzipan.webp",
"mojito": "/pics/mojito.webp",
"mona lisa": "/pics/mona-lisa.webp",
"mount vesuvius": "/pics/mount-vesuvius.webp",
"nelson mandela": "/pics/nelson-mandela.webp",
"paella": "/pics/paella.webp",
"panettone": "/pics/panettone.webp",
"pasty": "/pics/pasty.webp",
"polar bear": "/pics/polar-bear.webp",
"prune": "/pics/prune.webp",
"rockefeller center": "/pics/rockefeller-center.webp",
"sagrada família": "/pics/sagrada-fam-lia.webp",
"sauerkraut": "/pics/sauerkraut.webp",
"shepherd’s pie": "/pics/shepherd-s-pie.webp",
"stollen": "/pics/stollen.webp",
"tequila": "/pics/tequila.webp",
"tiramisu": "/pics/tiramisu.webp",
"trafalgar square": "/pics/trafalgar-square.webp",
"turkish delight": "/pics/turkish-delight.webp",
"wensleydale cheese": "/pics/wensleydale-cheese.webp"
};
const covers = {
"Last Christmas|Wham!": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02f2d2adaa21ad616df6241e7d",
"All I Want for Christmas Is You|Mariah Carey": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02c0862332847213b151ffab31",
"Merry Xmas Everybody|Slade": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02efca0e2ea88254236356104c",
"Rockin’ Around the Christmas Tree|Brenda Lee": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e027d2cb999a77b834b747209b1",
"Fairytale of New York|The Pogues and Kirsty MacColl": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02d78a4f4946cd9081bd6b57b5",
"Feliz Navidad|José Feliciano": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02ddf52275ffabcc1151c65cae",
"Merry Christmas|Ed Sheeran and Elton John": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e024ff915c9d30f389fa1742d04",
"It’s the Most Wonderful Time of the Year|Andy Williams": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02bc5b8079eaec602335cc6e5d",
"Jingle Bell Rock|Bobby Helms": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e0281196c091f34455a99236f55",
"Bohemian Rhapsody|Queen": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02fdab4a163ab9f6db72c952ee",
"Uptown Funk|Mark Ronson and Bruno Mars": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e029860171ddfee17f77a570cf6",
"Like a Prayer|Madonna": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02744ce5f9db16330eb4027f26",
"Crazy in Love|Beyoncé": "https://image-cdn-ak.spotifycdn.com/image/ab67616d00001e0245680a4a57c97894490a01c1",
"As It Was|Harry Styles": "https://image-cdn-ak.spotifycdn.com/image/ab67616d00001e0282ce362511fb3d9dda6578ee",
"Girls Just Want to Have Fun|Cyndi Lauper": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02ce023ce7dfdd5199bcdfd5a1",
"...Baby One More Time|Britney Spears": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e0236cf58e3e7cf36a145b1da18",
"Jailhouse Rock|Elvis Presley": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e0265e7f92b6667ac6cbb239845",
"Respect|Aretha Franklin": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e026aa9314b7ddfbd8f036ba3ac",
"(Sittin’ On) The Dock of the Bay|Otis Redding": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e020cc9bdacbe3728b30b3228bf",
"Space Oddity|David Bowie": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e023395f3e809dfbc2b1101d464",
"Bridge Over Troubled Water|Simon and Garfunkel": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e028453b853c2cc9c077828eefb",
"Eye of the Tiger|Survivor": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e024e2755e7a96ec5e062c76aac",
"Never Gonna Give You Up|Rick Astley": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e0215ebbedaacef61af244262a8",
"Nothing Compares 2 U|Sinéad O’Connor": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02919c02d20d8634f96ccd75ae",
"I Will Always Love You|Whitney Houston": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02456c0b5d0316a80dc600802e",
"Wonderwall|Oasis": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e022f2eeee9b405f4d00428d84c",
"Hips Don’t Lie|Shakira": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e0285432abc16fd92be0d435cb9",
"Viva la Vida|Coldplay": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02be592342bbc8e3bfce593b16",
"Someone Like You|Adele": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02e63ac9f24aab9acc90f81960",
"Happy|Pharrell Williams": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02e89d2c2a3db129062b3b4e4f",
"Shape of You|Ed Sheeran": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02ba5db46f4b838ef6027e6f96",
"Flowers|Miley Cyrus": "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e0266fd0917f38d472c8576754e"
};
for (const p of Object.values(by)) { if (p.answer) p.answer = pic(p.answer); if (p.ask) p.ask = pic(p.ask); }
for (const k of Object.keys(answers)) answers[k] = pic(answers[k]);
module.exports = { by, answers, covers };
