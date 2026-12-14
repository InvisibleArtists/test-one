/* Famous faces for photo rounds: people to suggest, and a way to fetch a
   freely licensed photo of anyone from Wikipedia, with its credit.
   The lookups run in the editor's own browser, not on the Quizzmass server. */
(function () {
  "use strict";

  // g is only used to pick believable wrong answers for a multiple choice.
  var GROUPS = [
    { id: "music", name: "Music", people: [
      ["Taylor Swift", "f"], ["Ed Sheeran", "m"], ["Adele", "f"], ["Harry Styles", "m"], ["Dua Lipa", "f"],
      ["Elton John", "m"], ["Paul McCartney", "m"], ["Beyoncé", "f"], ["Billie Eilish", "f"], ["Stormzy", "m"],
      ["Kylie Minogue", "f"], ["Mariah Carey", "f"], ["Michael Bublé", "m"], ["Olivia Rodrigo", "f"],
      ["Sabrina Carpenter", "f"], ["Lewis Capaldi", "m"], ["Robbie Williams", "m"], ["Lady Gaga", "f"],
      ["Bruno Mars", "m"], ["Rihanna", "f"]
    ] },
    { id: "film", name: "Film", people: [
      ["Tom Hanks", "m"], ["Emma Watson", "f"], ["Daniel Radcliffe", "m"], ["Zendaya", "f"], ["Timothée Chalamet", "m"],
      ["Hugh Grant", "m"], ["Emma Thompson", "f"], ["Olivia Colman", "f"], ["Idris Elba", "m"], ["Margot Robbie", "f"],
      ["Ryan Reynolds", "m"], ["Will Ferrell", "m"], ["Macaulay Culkin", "m"], ["Keira Knightley", "f"],
      ["Tom Holland", "m"], ["Florence Pugh", "f"], ["David Tennant", "m"], ["Judi Dench", "f"],
      ["Jim Carrey", "m"], ["Jennifer Lawrence", "f"]
    ] },
    { id: "telly", name: "Telly", people: [
      ["David Attenborough", "m"], ["Claudia Winkleman", "f"], ["Graham Norton", "m"], ["Mary Berry", "f"],
      ["Gordon Ramsay", "m"], ["Stephen Fry", "m"], ["Alison Hammond", "f"], ["Jamie Oliver", "m"],
      ["Nigella Lawson", "f"], ["Davina McCall", "f"], ["Romesh Ranganathan", "m"], ["Sandi Toksvig", "f"],
      ["Paul Hollywood", "m"], ["Tess Daly", "f"]
    ] },
    { id: "sport", name: "Sport", people: [
      ["Lionel Messi", "m"], ["Serena Williams", "f"], ["Lewis Hamilton", "m"], ["Harry Kane", "m"],
      ["Jude Bellingham", "m"], ["Simone Biles", "f"], ["Andy Murray", "m"], ["Mo Farah", "m"],
      ["Leah Williamson", "f"], ["Usain Bolt", "m"], ["Emma Raducanu", "f"], ["Cristiano Ronaldo", "m"],
      ["Mary Earps", "f"], ["Jessica Ennis-Hill", "f"]
    ] }
  ];

  var API = "https://en.wikipedia.org/w/api.php";
  function query(params) {
    return API + "?" + Object.keys(params).map(function (k) { return k + "=" + encodeURIComponent(params[k]); }).join("&");
  }
  // Only photos anyone may reuse (pilicense=free), at a size a telly can show.
  function lookupUrl(name, exact) {
    var p = { action: "query", format: "json", formatversion: "2", origin: "*",
      prop: "pageimages|description", piprop: "thumbnail|name", pithumbsize: "960", pilicense: "free" };
    if (exact) { p.redirects = "1"; p.titles = name; }
    else { p.generator = "search"; p.gsrsearch = name; p.gsrlimit = "1"; p.gsrnamespace = "0"; }
    return query(p);
  }
  function creditUrl(file) {
    return query({ action: "query", format: "json", formatversion: "2", origin: "*", titles: "File:" + file,
      prop: "imageinfo", iiprop: "extmetadata", iiextmetadatafilter: "Artist|LicenseShortName" });
  }
  function firstPage(json) {
    var pages = json && json.query && json.query.pages;
    return pages && pages.length ? pages[0] : null;
  }
  // What a lookup found: a person and a photo, or nothing usable.
  function readLookup(json) {
    var page = firstPage(json);
    if (!page || page.missing || !page.thumbnail || !page.thumbnail.source || !page.pageimage) return null;
    // Wikimedia serves pictures from more than one of its own addresses
    // (upload., thumb.), and has moved them before. Any of them will do.
    if (!/^https:\/\/([a-z0-9-]+\.)*wikimedia\.org\//i.test(page.thumbnail.source)) return null;
    return { name: String(page.title || "").slice(0, 80), about: String(page.description || "").slice(0, 120),
      thumb: page.thumbnail.source, file: page.pageimage };
  }
  function plain(html) {
    return String(html || "").replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "’")
      .replace(/&[a-z]+;|&#\d+;/g, " ").replace(/\s+/g, " ").trim();
  }
  // "Photo: Raph_PH, CC BY 2.0, via Wikimedia Commons"
  function readCredit(json) {
    var page = firstPage(json);
    var meta = page && page.imageinfo && page.imageinfo[0] && page.imageinfo[0].extmetadata || {};
    var artist = plain(meta.Artist && meta.Artist.value).slice(0, 60);
    var licence = plain(meta.LicenseShortName && meta.LicenseShortName.value).slice(0, 30);
    var parts = [];
    if (artist) parts.push(artist);
    if (licence) parts.push(licence);
    parts.push("via Wikimedia Commons");
    return "Photo: " + parts.join(", ");
  }

  function entry(name) {
    for (var g = 0; g < GROUPS.length; g++) {
      for (var i = 0; i < GROUPS[g].people.length; i++) {
        if (GROUPS[g].people[i][0].toLowerCase() === String(name).toLowerCase()) return { group: GROUPS[g], person: GROUPS[g].people[i] };
      }
    }
    return null;
  }
  // Three other people of the same kind, for the wrong answers.
  function decoys(name, random) {
    var found = entry(name);
    if (!found) return [];
    var pool = found.group.people.filter(function (p) { return p[1] === found.person[1] && p[0] !== found.person[0]; })
      .map(function (p) { return p[0]; });
    var rnd = random || Math.random, out = [];
    while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
    return out;
  }

  function getJson(url) {
    return fetch(url).then(function (r) {
      if (r.status === 429) throw new Error("Wikipedia is busy just now. Try again in a minute.");
      if (!r.ok) throw new Error("Could not reach Wikipedia just now. Try again in a minute.");
      return r.json();
    }, function () { throw new Error("Could not reach Wikipedia just now. Try again in a minute."); });
  }
  // A suggested name is looked up exactly; a typed one is searched for.
  function find(name) {
    var known = entry(name);
    var title = known ? known.person[0] : name;
    return getJson(lookupUrl(title, !!known)).then(function (json) {
      var hit = readLookup(json);
      if (hit || !known) return hit;
      return getJson(lookupUrl(title, false)).then(readLookup);
    }).then(function (hit) {
      if (!hit) throw new Error("Wikipedia has no free photo of " + title + ". Try someone else.");
      return getJson(creditUrl(hit.file)).then(readCredit, function () { return "Photo: via Wikimedia Commons"; })
        .then(function (credit) { hit.credit = credit; return hit; });
    });
  }
  function photo(hit) {
    return fetch(hit.thumb).then(function (r) {
      if (!r.ok) throw new Error("Could not fetch that photo. Try again in a minute.");
      return r.blob();
    }, function () { throw new Error("Could not fetch that photo. Check the internet and try again."); });
  }

  var api = { GROUPS: GROUPS, lookupUrl: lookupUrl, creditUrl: creditUrl, readLookup: readLookup, readCredit: readCredit,
    plain: plain, entry: entry, decoys: decoys, find: find, photo: photo };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else window.QMFamous = api;
}());
