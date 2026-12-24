/* Quizzmass jukebox, on a phone.
 *
 * One queue for the room, played on the telly. This is the panel a player
 * or the host sees on their own phone: what is playing, pause and skip, a
 * box to search Spotify or paste a YouTube link, and what is up next.
 *
 *   var panel = QMJuke.panel(boxElement, function () { return { pin: …, token: … }; });
 *   panel.draw(state.juke);      // on every update; null hides it
 */
(function () {
  "use strict";
  function h(parent, tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    if (parent) parent.appendChild(n);
    return n;
  }
  // "Song", or for a playlist the song it has reached.
  function titleOf(it) { return it.track ? it.track.title : it.title; }
  function byOf(it) {
    var by = it.track ? it.track.by : it.by;
    return (by ? by + " · " : "") + (it.track ? "from “" + it.title + "” · " : "") + "added by " + it.from;
  }

  // A cover, or nothing if there is not one or it will not load.
  function cover(img, src) {
    if (img.getAttribute("data-src") === (src || "")) return;
    img.setAttribute("data-src", src || "");
    img.classList.add("hidden");
    img.onload = function () { img.classList.remove("hidden"); };
    if (src) img.src = src; else img.removeAttribute("src");
  }
  function thumb(parent, src) {
    var img = h(parent, "img", "jart");
    img.alt = "";
    cover(img, src);
    return img;
  }

  // Play or Pause, with its symbol.
  function playButton(b, paused) {
    var text = paused ? "Play" : "Pause";
    if (b.dataset.says === text) return;
    b.dataset.says = text;
    b.textContent = text;
    QMIcons.lead(b, paused ? "play" : "pause");
  }
  // The song about to play.
  function nextRow(box) {
    var art = thumb(box, ""), text = h(box, "div", "jl");
    var line = h(text, "p", "t"), by = h(text, "p", "muted small");
    return function (n) {
      box.classList.toggle("hidden", !n);
      if (!n) return;
      cover(art, n.art);
      line.textContent = "";
      h(line, "span", "nx", "Next");
      line.appendChild(document.createTextNode(" " + n.title));
      by.textContent = n.by || "";
    };
  }
  // One volume, shared by the telly and every phone. While a finger is on the
  // slider, what the others say is ignored, so it does not jump about.
  function volumeRow(box, change) {
    h(box, "span", "", "Volume");
    var s = h(box, "input"), held = 0, timer = null;
    s.type = "range"; s.min = 0; s.max = 100; s.step = 5;
    s.setAttribute("aria-label", "Jukebox volume");
    s.addEventListener("input", function () {
      held = Date.now();
      if (!timer) timer = setTimeout(function () { timer = null; change(Number(s.value)); }, 150);
    });
    return function (v) { if (v != null && Date.now() - held > 900) s.value = v; };
  }
  // Between songs: the host's own playlist, or Quizzmass's Musac.
  function musacSwitch(box, choose) {
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", "Background music");
    var btns = [["Playlist", false], ["Musac", true]].map(function (o) {
      var b = h(box, "button", "", o[0]);
      b.type = "button";
      b.addEventListener("click", function () { choose(o[1]); });
      return b;
    });
    return function (j) {
      box.classList.toggle("hidden", !j.list);
      btns.forEach(function (b, i) { b.setAttribute("aria-pressed", String(j.musac === !!i)); });
    };
  }

  function panel(box, who) {
    box.classList.add("juke");
    box.textContent = "";
    var summary = h(box, "summary", "", "Jukebox");
    var body = h(box, "div", "jukebody");
    var now = h(body, "div", "jukenow");
    var nowArt = thumb(now, "");
    nowArt.classList.add("big");
    var nowText = h(now, "div", "jn");
    var title = h(nowText, "p", "t", "Nothing playing");
    var by = h(nowText, "p", "muted small", "");
    var btns = h(now, "div", "jukebtns");
    var pause = h(btns, "button", "btn", "Pause");
    var skip = h(btns, "button", "btn", "Next");
    pause.type = skip.type = "button";
    var after = nextRow(h(body, "div", "jukeafter"));
    var loud = volumeRow(h(body, "label", "jukevol"), function (v) { send({ op: "volume", v: v }); });
    var pick = musacSwitch(h(body, "div", "jukepick"), function (on) { send({ op: "musac", on: on }); });
    var form = h(body, "form", "jukeform");
    var input = h(form, "input");
    input.type = "text"; input.maxLength = 300; input.autocomplete = "off"; input.enterKeyHint = "search";
    input.setAttribute("aria-label", "Search Spotify, or paste a YouTube link");
    var go = h(form, "button", "btn btn-primary", "Find");
    go.type = "submit";
    var status = h(body, "p", "savestate", "");
    status.setAttribute("role", "status");
    var results = h(body, "ul", "jukelist");
    var nextHead = h(body, "p", "eyebrow", "Up next");
    var next = h(body, "ol", "jukelist");
    var state = null, shown = "", waiting = null, noted = "";

    // Closed, the one line says what is on; open, the panel says it itself.
    function drawSummary() {
      var it = state && state.now;
      summary.textContent = box.open ? "Jukebox" : "Jukebox" + (it ? " · " + (state.paused ? "paused" : "playing") + ": " + titleOf(it) : " · add a song for the telly");
    }
    box.addEventListener("toggle", drawSummary);
    function say(text, bad) {
      status.classList.toggle("bad", !!bad);
      status.textContent = text || "";
    }
    function send(payload) {
      var w = who();
      payload.action = "juke";
      payload.pin = w.pin;
      payload.token = w.token;
      return fetch("/api/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
        .then(function (r) { return r.json(); })
        .catch(function () { return { error: "Could not reach Quizzmass." }; })
        .then(function (d) { if (d && d.error) say(d.error, true); return d || {}; });
    }
    pause.addEventListener("click", function () { if (state) send({ op: "pause", on: !state.paused }); });
    skip.addEventListener("click", function () { send({ op: "skip" }); });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var text = input.value.trim();
      if (!text) return;
      if (/youtu\.?be/i.test(text)) {
        say("Asking YouTube…");
        go.disabled = true;
        send({ op: "link", text: text }).then(function (d) {
          go.disabled = false;
          if (!d.ok) return;
          input.value = "";
          say(d.added === 1 ? "Added to the jukebox." : "Added " + d.added + " clips to the jukebox.");
        });
        return;
      }
      if (/^https?:\/\//i.test(text) && !/spotify/i.test(text)) return say("Only YouTube and Spotify links work here.", true);
      say("Searching Spotify…");
      clearTimeout(waiting);
      waiting = setTimeout(function () {
        if (state && state.found && state.found.items === null) say("The telly did not answer. Is it still showing the game?", true);
      }, 9000);
      send({ op: "search", text: text });
    });

    function drawFound(found) {
      var key = JSON.stringify(found || null);
      if (key === shown) return;
      shown = key;
      results.textContent = "";
      if (!found) return;
      if (found.items === null) return say("Searching Spotify for “" + found.text + "”…");
      clearTimeout(waiting);
      if (!found.items.length) return say(found.error || "Spotify found nothing for that.", true);
      say("Tap one to add it.");
      found.items.forEach(function (it) {
        var li = h(results, "li");
        thumb(li, it.art);
        var text = h(li, "div", "jl");
        h(text, "p", "t", it.title);
        h(text, "p", "muted small", it.list && !/^Playlist/.test(it.by) ? it.by + " · album" : it.by);
        var add = h(li, "button", "btn", "Add");
        add.type = "button";
        add.addEventListener("click", function () {
          add.disabled = true;
          send({ op: "add", item: { uri: it.uri, title: it.title, by: it.by, art: it.art } }).then(function (d) {
            if (d.ok) { add.textContent = "Added"; say("Added “" + it.title + "”."); } else add.disabled = false;
          });
        });
      });
    }

    return {
      draw: function (j) {
        state = j || null;
        box.classList.toggle("hidden", !j);
        if (!j) return;
        var it = j.now;
        drawSummary();
        cover(nowArt, it ? it.art : j.back.art);
        title.textContent = it ? titleOf(it) : j.back.title + (j.paused ? " (paused)" : "");
        by.textContent = it ? byOf(it) : (j.back.by ? j.back.by + " · " : "") + "background music. Add a song and it plays next.";
        pick(j);
        after(j.next);
        loud(j.volume);
        playButton(pause, j.paused);
        QMIcons.lead(skip, "skip");
        input.placeholder = j.spotify ? "Search Spotify, or paste a YouTube link" : "Paste a YouTube link or playlist";
        if (j.note && j.note !== noted) say(j.note, true);
        noted = j.note || "";
        drawFound(j.found);
        next.textContent = "";
        nextHead.classList.toggle("hidden", !j.queue.length);
        j.queue.forEach(function (q) {
          var li = h(next, "li");
          thumb(li, q.art);
          var text = h(li, "div", "jl");
          h(text, "p", "t", q.title);
          h(text, "p", "muted small", (q.by ? q.by + " · " : "") + q.from);
          if (q.mine || j.asks) {
            var off = h(li, "button", "btn-ghost small", "Remove");
            off.type = "button";
            off.addEventListener("click", function () { send({ op: "remove", id: q.id }); });
          }
        });
        if (j.more) h(next, "li", "muted small", "and " + j.more + " more");
      }
    };
  }

  window.QMJuke = { musacSwitch: musacSwitch, playButton: playButton, nextRow: nextRow, volumeRow: volumeRow, panel: panel, cover: cover, thumb: thumb, titleOf: titleOf, byOf: byOf };
}());
