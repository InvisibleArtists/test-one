/* Quizzmass settings: is the sound ready?
 *
 * A sheet for the host screen that shows whether Spotify and YouTube work in
 * THIS browser, connects Spotify, and plays a few seconds of each. The
 * connection belongs to the browser that makes the noise, so this is opened
 * on the telly's computer, not on a phone.
 *
 *   QMSettings.open({ back: "/host", busy: fn, quiet: fn(on) })
 *
 * busy() gives a reason not to play a test just now, or "". quiet(true) holds
 * whatever is playing while a test clip sounds; quiet(false) lets it carry on.
 * Opening and closing the sheet leaves the music alone.
 */
(function () {
  "use strict";
  var SONG = { title: "Eye of the Tiger", artist: "Survivor", uri: "spotify:track:2KH16WveTQWT6KOG9Rg6e2", start: 20 };
  var CLIP = { id: "M7lc1UVf-VE", start: 10, end: 16 };   // YouTube's own demonstration video
  var hear = null;                                         // the open sheet's ear for Spotify
  var listening = false;

  function node(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }
  function button(label, primary, fn) {
    var b = node("button", "btn" + (primary ? " btn-primary" : ""), label);
    b.type = "button";
    b.addEventListener("click", fn);
    return b;
  }
  function section(name, about) {
    var box = node("section", "setpart");
    box.appendChild(node("h3", "", name));
    var status = box.appendChild(node("p", "setstatus", "Checking…"));
    status.setAttribute("role", "status");
    var note = box.appendChild(node("p", "muted small", about));
    var row = box.appendChild(node("div", "row"));
    return {
      box: box, row: row, note: note,
      say: function (text, how) { status.textContent = text; status.className = "setstatus" + (how ? " " + how : ""); }
    };
  }

  function open(opts) {
    if (document.getElementById("settings-sheet")) return;
    var up = true, tube = null, last = document.activeElement;
    var sheet = node("div", "sheet");
    sheet.id = "settings-sheet";
    sheet.setAttribute("role", "dialog");
    sheet.setAttribute("aria-modal", "true");
    sheet.setAttribute("aria-label", "Settings");
    var card = node("div", "card sheetcard setcard");
    card.appendChild(node("h2", "", "Settings"));
    card.appendChild(node("p", "muted small", "Do this in the browser that is on the telly: that is where the music comes from."));

    /* ---- Spotify ---- */
    var sp = section("Spotify", "Plays the song rounds and the jukebox. It needs a Premium account, and stays connected in this browser.");
    var testing = false;
    var test = button("Test the sound", true, function () {
      var why = opts.busy();
      if (why) return sp.say(why, "bad");
      if (tube) tube.stop();
      testing = true;
      sp.say("Cueing up a test clip…");
      opts.quiet(true);
      // A moment for the song that was on to note its place and stop.
      setTimeout(function () {
        if (!up || !testing) return;
        QMSpotify.playClip(SONG, 4000).catch(function () { if (up) opts.quiet(false); });
      }, 500);
    });
    var link = button("Connect Spotify", true, function () {
      if (QMSpotify.connected()) { QMSpotify.disconnect(); return spotify(); }
      sp.say("Opening Spotify…");
      QMSpotify.connect(opts.back).catch(function (e) { sp.say(e.message, "bad"); });
    });
    sp.row.appendChild(test);
    sp.row.appendChild(link);
    function spotify() {
      var on = QMSpotify.connected();
      sp.row.classList.toggle("hidden", !QMSpotify.available());
      if (!QMSpotify.available()) return sp.say("Spotify is not set up on this Quizzmass.", "bad");
      test.classList.toggle("hidden", !on);
      link.textContent = on ? "Disconnect" : "Connect Spotify";
      link.classList.toggle("btn-primary", !on);
      if (!on) return sp.say("Not connected", "bad");
      sp.say("Checking…");
      QMSpotify.me().then(function (who) {
        if (!up || testing || !QMSpotify.connected()) return;
        var name = who.display_name || who.id;
        if (who.product && who.product !== "premium") return sp.say("Connected as " + name + ", but that account is not Premium, so it cannot play here.", "bad");
        sp.say("Connected as " + name, "good");
      }).catch(function (e) {
        if (up && !testing) sp.say(e.message + " If it carries on, disconnect and connect again.", "bad");
      });
    }
    hear = function (what, detail) {
      if (!testing) return;
      if (what === "playing") sp.say("Playing a test clip. Can you hear it?", "good");
      if (what === "stopped") { testing = false; opts.quiet(false); sp.say("The test clip played. If it was silent, check the volume on this computer and the telly.", "good"); }
      if (what === "error") { testing = false; opts.quiet(false); sp.say(detail, "bad"); }
    };
    if (!listening) { listening = true; QMSpotify.on(function (w, d) { if (hear) hear(w, d); }); }

    /* ---- your own background music ---- */
    var bg = null;
    if (opts.background && QMSpotify.available()) {
      bg = section("Background music", "Paste a Spotify playlist and it plays, shuffled, behind the game instead of Quizzmass’s own tunes. It goes quiet for rounds with music of their own, and for the jukebox.");
      var input = node("input");
      input.type = "text"; input.maxLength = 300; input.autocomplete = "off"; input.placeholder = "https://open.spotify.com/playlist/…";
      input.setAttribute("aria-label", "Link to a Spotify playlist");
      var use = button("Use this playlist", true, function () {
        if (!input.value.trim()) return bg.say("Paste a Spotify playlist link first.", "bad");
        use.disabled = true;
        bg.say("Looking it up…");
        fetch("/api/spotify/about?link=" + encodeURIComponent(input.value.trim())).then(function (r) { return r.json(); })
          .catch(function () { return { error: "Could not reach Quizzmass." }; })
          .then(function (d) {
            use.disabled = false;
            if (d.error) return bg.say(d.error, "bad");
            opts.background.set({ uri: d.uri, title: d.title });
            input.value = "";
            drawBg();
          });
      });
      input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); use.click(); } });
      var usual = button("Back to the usual tunes", false, function () { opts.background.set(null); drawBg(); });
      bg.box.insertBefore(input, bg.row);
      bg.row.appendChild(use);
      bg.row.appendChild(usual);
      var drawBg = function () {
        var it = opts.background.get();
        usual.classList.toggle("hidden", !it);
        if (!it) return bg.say("Playing Quizzmass’s own tunes");
        if (!QMSpotify.connected()) return bg.say("“" + it.title + "” is saved. Connect Spotify above to hear it.", "bad");
        bg.say("“" + it.title + "” will play once a game is open.", "good");
      };
      drawBg();
    }

    /* ---- YouTube ---- */
    var yt = section("YouTube", "Plays the video rounds and any YouTube links. There is no account to connect: it only has to be reachable from this browser.");
    var frame = node("div", "vframe setframe");
    var holder = frame.appendChild(node("div", "vplayer"));
    yt.box.insertBefore(frame, yt.row);
    var played = false, slow = null;
    tube = QMYouTube.player(holder, function (what, detail) {
      if (!up) return;
      if (what === "playing") { clearTimeout(slow); played = true; yt.say("Playing a test clip. Can you hear it?", "good"); }
      if (what === "stopped" || what === "error") opts.quiet(false);
      if (what === "stopped" && played) yt.say("The test clip played. If it was silent, check the volume on this computer and the telly.", "good");
      if (what === "error") { clearTimeout(slow); yt.say(detail, "bad"); }
    });
    var BLOCKED = "YouTube is not answering. An ad blocker or the network may be stopping it: allow YouTube, then reload this page.";
    var ytest = button("Test the sound", true, function () {
      var why = opts.busy();
      if (why) return yt.say(why, "bad");
      if (testing) QMSpotify.pause();
      played = false;
      yt.say("Cueing up a test clip…");
      clearTimeout(slow);
      slow = setTimeout(function () { if (up && !played) { opts.quiet(false); yt.say(BLOCKED, "bad"); } }, 12000);
      opts.quiet(true);
      tube.play(CLIP);
    });
    yt.row.appendChild(ytest);
    slow = setTimeout(function () { if (up) yt.say(BLOCKED, "bad"); }, 12000);
    tube.warmUp().then(function () {
      if (!up || played) return;
      clearTimeout(slow);
      yt.say("Ready. Nothing to connect.", "good");
    }, function () { clearTimeout(slow); if (up) yt.say(BLOCKED, "bad"); });

    function shut() {
      if (!up) return;
      if (testing) QMSpotify.pause();
      up = false; hear = null;
      clearTimeout(slow);
      tube.stop();
      sheet.remove();
      document.removeEventListener("keydown", onKey);
      opts.quiet(false);
      if (last && last.focus) last.focus();
    }
    function onKey(e) { if (e.key === "Escape") shut(); }
    var done = button("Done", false, shut);
    sheet.addEventListener("click", function (e) { if (e.target === sheet) shut(); });
    document.addEventListener("keydown", onKey);
    card.appendChild(sp.box);
    if (bg) card.appendChild(bg.box);
    card.appendChild(yt.box);
    card.appendChild(done);
    sheet.appendChild(card);
    document.body.appendChild(sheet);
    done.focus({ preventScroll: true });
    spotify();
  }
  window.QMSettings = { open: open };
}());
