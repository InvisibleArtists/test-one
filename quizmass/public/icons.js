/* Quizzmass icons: small line drawings, one per kind of round, subject and
   main button, so each has a picture as well as a name. Drawn on a 24 by 24
   grid in the colour of the text around them. */
(function () {
  "use strict";

  var F = ' fill="currentColor" stroke="none"';
  var ICONS = {
    // ---- is a round done? A solid tick, or an empty ring still to fill
    done: '<circle cx="12" cy="12" r="10"' + F + '/><path d="M7.2 12.4l3.3 3.3 6.4-7" stroke="#1a0620" stroke-width="2.6"/>',
    tick: '<path d="M4 12.8l5.4 5.4L20.5 6.4" stroke-width="4"/>',
    half: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z"' + F + '/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    todo: '<circle cx="12" cy="12" r="9" stroke-dasharray="3.6 3.47"/>',
    // ---- how a round plays
    quiz: '<circle cx="12" cy="12" r="9"/><path d="M9.3 9.6a2.8 2.8 0 1 1 4.3 2.3c-.9.6-1.6 1.2-1.6 2.3"/><circle cx="12" cy="17.2" r="1"' + F + '/>',
    note: '<path d="M9 18V5.5l11-2.5v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
    piano: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M9 13v6M15 13v6"/><path d="M7.5 5h3v8h-3zM13.5 5h3v8h-3z"' + F + '/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>',
    video: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9v6l5-3z"' + F + '/>',
    // What happens next?: a frame on pause, and the question mark of what comes after.
    whatnext: '<rect x="2.5" y="5" width="13" height="14" rx="2.5"/><path d="M7 9.5v5M10.5 9.5v5"/><path d="M18 9.2a2.2 2.2 0 1 1 3 2.05c-.6.25-.9.7-.9 1.35v.4"/><circle cx="20.1" cy="16.6" r=".6"' + F + '/>',
    camera: '<path d="M4 8h3l1.5-2.5h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>',
    scissors: '<circle cx="6" cy="6.5" r="2.5"/><circle cx="6" cy="17.5" r="2.5"/><path d="M8.2 8 20 18M8.2 16 20 6"/>',
    buzzer: '<path d="M6 15a6 6 0 0 1 12 0z"/><rect x="3.5" y="15" width="17" height="4.5" rx="1.5"/><path d="M12 3v2.5M5.5 5.5l1.6 1.8M18.5 5.5l-1.6 1.8"/>',
    people: '<circle cx="8.5" cy="8" r="3"/><circle cx="17" cy="9.5" r="2.4"/><path d="M3 19a5.5 5.5 0 0 1 11 0M15.5 15.2a4.3 4.3 0 0 1 5.5 3.8"/>',
    stopwatch: '<circle cx="12" cy="14" r="7"/><path d="M12 14v-3.5M10 3h4M12 3v4M18.5 7.5l-1.3 1.3"/>',
    headsup: '<circle cx="12" cy="14" r="5"/><path d="M7 21c1-2 3-3 5-3s4 1 5 3"/><rect x="6" y="3" width="12" height="5" rx="1"/>',
    scales: '<path d="M12 3v18"/><path d="M7 21h10"/><path d="M4 7h16"/><path d="m6 7-3 7a3 3 0 0 0 6 0z"/><path d="m18 7-3 7a3 3 0 0 0 6 0z"/>',
    gem: '<path d="M6 3h12l4 6-10 12L2 9z"/><path d="M2 9h20"/><path d="m9 3-1 6 4 12 4-12-1-6"/>',
    magnifier: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/>',
    timeline: '<path d="M2.5 16h19"/><circle cx="6" cy="16" r="1.9"' + F + '/><circle cx="18" cy="16" r="1.9"' + F + '/><rect x="8.5" y="3" width="7" height="6" rx="1.2"/><path d="M12 9v6.5M10 13.5l2 2 2-2"/>',
    smile: '<circle cx="12" cy="12" r="9"/><path d="M8.3 14.2c1 1.6 2.3 2.4 3.7 2.4s2.7-.8 3.7-2.4"/><circle cx="9" cy="9.8" r="1.1"' + F + '/><circle cx="15" cy="9.8" r="1.1"' + F + '/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4"' + F + '/>',
    crown: '<path d="M4.5 19h15M5 15.5 3.5 7l5 4L12 5l3.5 6 5-4L19 15.5z"/>',
    mask: '<path d="M4 5c5.2 1.6 10.8 1.6 16 0v6.5c0 5-3.8 8.5-8 8.5s-8-3.5-8-8.5z"/><path d="M7.5 10.2h3M13.5 10.2h3M9 15c2 1.4 4 1.4 6 0"/>',
    act: '<circle cx="12" cy="5.2" r="2.2"/><path d="M12 7.8v6.7M12 14.5l-3.5 6M12 14.5l3.5 6M4.5 5.5 8.5 10h7l4-4.5"/>',
    dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="8.5" cy="8.5" r="1.1"' + F + '/><circle cx="15.5" cy="8.5" r="1.1"' + F + '/><circle cx="12" cy="12" r="1.1"' + F + '/><circle cx="8.5" cy="15.5" r="1.1"' + F + '/><circle cx="15.5" cy="15.5" r="1.1"' + F + '/>',
    // ---- what a round is about
    clapper: '<path d="M3.5 10.5h17V19a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1z"/><path d="M3.5 10.5 20 6l-.8-2.9L2.7 7.6zM8 6.2l2 3.2M13 4.8l2 3.2"/>',
    food: '<path d="M6 3v6.5a2 2 0 0 0 4 0V3M8 3v18M17.5 3C15.5 5 14.5 8 14.5 12h3zM17.5 3v18"/>',
    leaf: '<path d="M6 18.5C4 11 9.5 4.5 20 4c.5 10.5-5.5 16-14 14.5zM4 21c2.5-5.5 6-9 11-11.5"/>',
    hourglass: '<path d="M6 3h12M6 21h12M7.5 3c0 5.5 4.5 6 4.5 9s-4.5 3.5-4.5 9M16.5 3c0 5.5-4.5 6-4.5 9s4.5 3.5 4.5 9"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3.5 3 3.5 15 0 18M12 3c-3.5 3-3.5 15 0 18"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.2 6-5.5-3-5.5 3 1.2-6-4.5-4.2 6.1-.8z"/>',
    tree: '<path d="M12 2.5 7.5 8.5H10L6 14h3l-4 5.5h14L15 14h3l-4-5.5h2.5zM12 19.5V22"/>',
    // ---- the main buttons
    tv: '<rect x="3" y="4.5" width="18" height="12.5" rx="2"/><path d="M8 21h8M12 17v4"/>',
    pencil: '<path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 3L8 18.5zM14.5 6l3 3"/>',
    gift: '<rect x="4.5" y="11" width="15" height="9.5" rx="1"/><path d="M3 7.5h18V11H3zM12 7.5v13M12 7.5C10.5 3.5 6 4 7 6.3c.6 1.2 3 1.2 5 1.2zM12 7.5c1.5-4 6-3.5 5-1.2-.6 1.2-3 1.2-5 1.2z"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3M21 14v3M14 21h3M20.5 20.5h.5"/>',
    bulb: '<path d="M9 18h6M10 21h4M8.5 15a6 6 0 1 1 7 0c-.6.5-1 1.2-1 2h-5c0-.8-.4-1.5-1-2z"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18h2"/>',
    grid: '<path d="M9 3v18M15 3v18M3 9h18M3 15h18"/><circle cx="12" cy="12" r="1.6"/>',
    robot: '<rect x="4.5" y="8" width="15" height="11" rx="2.5"/><path d="M12 8V4.5M9.5 16h5M2.5 12.5v3M21.5 12.5v3"/><circle cx="12" cy="3.5" r="1"/><circle cx="9" cy="12.5" r="1.2"/><circle cx="15" cy="12.5" r="1.2"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 5.5H4.5c0 3 1.5 4.5 3.8 4.8M16 5.5h3.5c0 3-1.5 4.5-3.8 4.8M12 13v4M8.5 20h7M9.5 17h5"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    play: '<path d="M7 4.5l12 7.5-12 7.5z"' + F + '/>',
    pause: '<rect x="6" y="5" width="4" height="14" rx="1"' + F + '/><rect x="14" y="5" width="4" height="14" rx="1"' + F + '/>',
    skip: '<path d="M5 5.5l9 6.5-9 6.5z"/><path d="M18.5 5.5v13"/>',
    lifebuoy: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><path d="M5.6 5.6l3.9 3.9M14.5 14.5l3.9 3.9M18.4 5.6l-3.9 3.9M9.5 14.5l-3.9 3.9"/>',
    remote: '<rect x="7.5" y="2.5" width="9" height="19" rx="3"/><circle cx="12" cy="7.5" r="1.7"/><path d="M10.5 12.5h3M10.5 15.5h3"/>'
  };

  // Which picture goes with which kind of round, subject and kind of game.
  var KIND = { quiz: "quiz", tune: "piano", song: "note", lyric: "mic", video: "video", whatnext: "whatnext", photo: "camera", hair: "scissors",
    buzz: "buzzer", survey: "people", intro: "stopwatch", reveal: "magnifier", timeline: "timeline",
    emoji: "smile", closest: "target", likely: "crown", niche: "gem", rather: "scales", headsup: "headsup", bluff: "mask", charades: "act", wager: "dice", santa: "gift" };
  var TOPIC = { music: "note", film: "clapper", food: "food", nature: "leaf", history: "hourglass", geography: "globe", mixed: "star" };
  var GAME = { christmas: "tree", music: "note", film: "clapper", general: "globe", own: "pencil" };

  // An ordinary question round is better told by its subject.
  function forRound(kind, topic) {
    if (kind && kind !== "quiz" && KIND[kind]) return KIND[kind];
    return TOPIC[topic] || "quiz";
  }

  function markup(name) {
    return '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (ICONS[name] || ICONS.quiz) + '</svg>';
  }
  // Whether a round has been played: the symbol and a word for it.
  var MARKS = { played: ["tick", "Played"], part: ["half", "Part played"], earlier: ["clock", "Played earlier"], spent: ["clock", "All asked today"], todo: ["todo", "To do"] };
  function status(mark) {
    var s = document.createElement("span");
    var m = MARKS[mark] || MARKS.todo;
    s.className = "rstatus is-" + (MARKS[mark] ? mark : "todo");
    s.appendChild(make(m[0]));
    s.appendChild(document.createTextNode(m[1]));
    return s;
  }
  // Points made in the round, for the results: +1,250, -50, 0, or a dash for nobody yet.
  function gained(n) {
    var s = document.createElement("span");
    s.className = "gain" + (n > 0 ? " up" : n < 0 ? " down" : "");
    s.textContent = n === null || n === undefined ? "\u2013" : (n > 0 ? "+" : n < 0 ? "\u2212" : "") + Math.abs(n).toLocaleString("en-GB");
    return s;
  }
  function make(name, cls) {
    var holder = document.createElement("span");
    holder.innerHTML = markup(name);          // our own drawings, never anyone's text
    var svg = holder.firstChild;
    if (cls) svg.setAttribute("class", "ico " + cls);
    return svg;
  }
  // Put an icon at the front of an element, once.
  function lead(el, name, cls) {
    if (!el) return;
    var had = el.firstChild && el.firstChild.nodeType === 1 && el.firstChild.getAttribute("data-ico");
    if (had === name) return;
    if (had) el.removeChild(el.firstChild);
    var svg = make(name, cls);
    svg.setAttribute("data-ico", name);
    el.insertBefore(svg, el.firstChild);
  }
  // Text with an icon in front of it.
  function label(el, name, text) {
    if (!el) return;
    if (el.getAttribute("data-label") === name + "|" + text) return;
    el.setAttribute("data-label", name + "|" + text);
    el.textContent = "";
    el.appendChild(make(name));
    el.appendChild(document.createTextNode(text));
  }
  // Anything written into a page as <span data-icon="gift"></span>.
  function fill(root) {
    var marked = (root || document).querySelectorAll("[data-icon]");
    for (var i = 0; i < marked.length; i++) {
      if (!marked[i].firstChild) marked[i].appendChild(make(marked[i].getAttribute("data-icon")));
    }
  }

  var api = { ICONS: ICONS, KIND: KIND, TOPIC: TOPIC, GAME: GAME, forRound: forRound, markup: markup, make: make, status: status, gained: gained, lead: lead, label: label, fill: fill };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else {
    window.QMIcons = api;
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { fill(); });
    else fill();
  }
}());
