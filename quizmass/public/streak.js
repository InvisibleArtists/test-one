/* The streak celebration: someone has got twelve right in a row.
 *
 * QMStreak.sync(streak, key, opts) is called with every state. `streak` is
 * { names, n, in, ms } while an answer is up and there is something to
 * celebrate: it starts `in` milliseconds from now and lasts `ms`. Anything
 * else, or a pause, takes it down. `key` names the question, so a redraw of
 * the same one does not start it again. */
(function () {
  "use strict";
  var COLOURS = ["#ffd23f", "#ff5fa2", "#5eead4", "#ff7a3d", "#ffffff", "#9b8cff"];
  var box = null, startTimer = null, endTimer = null, shownKey = "";
  function clear() {
    clearTimeout(startTimer); clearTimeout(endTimer); startTimer = endTimer = null;
    if (box) { box.remove(); box = null; }
  }
  function show(streak, ms, opts) {
    if (box) box.remove();
    box = document.createElement("div");
    box.className = "streakfx";
    box.setAttribute("role", "status");
    for (var i = 0; i < 70; i++) {
      var bit = document.createElement("i");
      bit.style.left = (i * 37 % 100) + "%";
      bit.style.background = COLOURS[i % COLOURS.length];
      bit.style.animationDelay = (i % 14) * 0.12 + "s";
      bit.style.animationDuration = 2.2 + (i % 5) * 0.35 + "s";
      if (i % 3 === 0) bit.style.borderRadius = "50%";
      box.appendChild(bit);
    }
    var card = document.createElement("div");
    card.className = "streakcard";
    var mine = opts && opts.me && streak.names.indexOf(opts.me) >= 0;
    var parts = [["p", "streakflame", "\uD83D\uDD25"], ["p", "streaknum", streak.n + " in a row!"],
      ["p", "streakwho", mine && streak.names.length === 1 ? "That\u2019s you!" : streak.names.join(" and ")]];
    parts.forEach(function (p) { var n = document.createElement(p[0]); n.className = p[1]; n.textContent = p[2]; card.appendChild(n); });
    box.appendChild(card);
    document.body.appendChild(box);
    if (opts && opts.sound) { try { opts.sound(); } catch (e) {} }
    endTimer = setTimeout(clear, ms);
  }
  function sync(streak, key, opts) {
    if (!streak) { shownKey = ""; return clear(); }
    if (key === shownKey) return;
    shownKey = key;
    clear();
    var left = streak.ms + Math.min(0, streak.in);   // some of it may have gone by already
    if (left <= 300) return;
    startTimer = setTimeout(function () { show(streak, left, opts); }, Math.max(0, streak.in));
  }
  window.QMStreak = { sync: sync };
}());
