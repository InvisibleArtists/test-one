/* Quizzmass and Spotify.
 *
 * Only the host screen plays music, so only the host's browser talks to
 * Spotify, with the host's own Premium account. It signs in with Spotify's
 * PKCE flow (no secret on the server), then plays clips through the Web
 * Playback SDK, which turns this browser tab into a Spotify speaker.
 *
 * Named QMSpotify because Spotify's own SDK takes window.Spotify.
 */
(function () {
  "use strict";
  var KEY = "quizmass-spotify";
  var SCOPES = "streaming user-read-email user-read-private user-modify-playback-state user-read-playback-state";
  var clientId = null;
  var player = null, deviceId = null, readyWaiters = [], sdkLoading = null;
  var uriCache = {};
  var stopTimer = null, clipToken = 0;
  var listeners = [];

  function redirectUri() { return location.origin + "/spotify/callback"; }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; } }
  function keep(t) { try { localStorage.setItem(KEY, JSON.stringify(t)); } catch (e) {} }
  function emit(what, detail) { listeners.forEach(function (fn) { try { fn(what, detail); } catch (e) {} }); }

  function randomString(n) {
    var bytes = new Uint8Array(n);
    crypto.getRandomValues(bytes);
    return Array.prototype.map.call(bytes, function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
  }
  function base64url(buf) {
    var s = String.fromCharCode.apply(null, new Uint8Array(buf));
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function tokenRequest(params) {
    var body = new URLSearchParams(params);
    return fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString()
    }).then(function (r) {
      return r.json().then(function (d) {
        if (!r.ok) throw new Error(d.error_description || d.error || "Spotify said no.");
        return d;
      });
    }).then(function (d) {
      var old = load() || {};
      var t = {
        access: d.access_token,
        refresh: d.refresh_token || old.refresh,
        expires: Date.now() + (d.expires_in - 60) * 1000
      };
      keep(t);
      return t;
    });
  }

  var refreshing = null;
  function accessToken() {
    var t = load();
    if (!t || !t.refresh) return Promise.reject(new Error("Spotify is not connected."));
    if (t.access && Date.now() < t.expires) return Promise.resolve(t.access);
    if (!refreshing) {
      refreshing = tokenRequest({ grant_type: "refresh_token", refresh_token: t.refresh, client_id: clientId })
        .then(function (n) { refreshing = null; return n.access; },
              function (e) { refreshing = null; throw e; });
    }
    return refreshing;
  }

  function api(method, path, body) {
    return accessToken().then(function (token) {
      return fetch("https://api.spotify.com/v1" + path, {
        method: method,
        headers: Object.assign({ Authorization: "Bearer " + token }, body ? { "Content-Type": "application/json" } : {}),
        body: body ? JSON.stringify(body) : undefined
      });
    }).then(function (r) {
      if (r.status === 204) return null;
      return r.text().then(function (text) {
        var d = null;
        try { d = text ? JSON.parse(text) : null; } catch (e) {}
        if (!r.ok) {
          var msg = (d && d.error && d.error.message) || ("Spotify error " + r.status);
          if (r.status === 403) msg = "Spotify refused. The account needs Premium, and must be on the app’s user list.";
          var err = new Error(msg);
          err.status = r.status;
          throw err;
        }
        return d;
      });
    });
  }

  /* ---- the player in this tab ---- */
  function loadSdk() {
    if (sdkLoading) return sdkLoading;
    sdkLoading = new Promise(function (resolve, reject) {
      window.onSpotifyWebPlaybackSDKReady = function () { resolve(); };
      var s = document.createElement("script");
      s.src = "https://sdk.scdn.co/spotify-player.js";
      s.onerror = function () { sdkLoading = null; reject(new Error("Could not load Spotify’s player.")); };
      document.head.appendChild(s);
    });
    return sdkLoading;
  }

  // Why Spotify last went quiet, in words for the host. Its player reports
  // these on the side, not as an answer to being asked to play.
  var trouble = "";
  function drop() {
    var old = player;
    player = null; deviceId = null;
    if (old) { try { old.disconnect(); } catch (e) {} }
  }
  function startPlayer() {
    if (deviceId) return Promise.resolve(deviceId);
    return new Promise(function (resolve, reject) {
      readyWaiters.push({ resolve: resolve, reject: reject });
      if (player) return patience(player);
      loadSdk().then(function () {
        if (player) return;
        var mine = player = new window.Spotify.Player({
          name: "Quizzmass",
          volume: loud,
          getOAuthToken: function (cb) { accessToken().then(cb, function () { cb(""); }); }
        });
        var on = function (what, fn) { mine.addListener(what, function (e) { if (player === mine) fn(e || {}); }); };
        // A player that could not start is thrown away, so the next go makes a new one.
        var fail = function (message) { drop(); failed(message); };
        on("ready", function (e) {
          deviceId = e.device_id;
          var waiting = readyWaiters; readyWaiters = [];
          waiting.forEach(function (w) { w.resolve(deviceId); });
          emit("ready");
        });
        on("not_ready", function () { deviceId = null; });
        on("initialization_error", function (e) { fail("This browser cannot play Spotify: " + e.message); });
        on("authentication_error", function () { fail("Spotify sign-in has lapsed. Connect it again."); });
        on("account_error", function () { fail("Spotify needs a Premium account to play here."); });
        on("autoplay_failed", function () { trouble = "The browser blocked the sound. Click once on this page, then play it again."; });
        on("playback_error", function (e) { trouble = "Spotify could not play it: " + (e.message || "no reason given") + "."; });
        on("player_state_changed", function (s) { if (s && !s.paused) trouble = ""; emit("state", s); });
        mine.connect();
        patience(mine);
      }, function (e) { failed(e.message); });
    });
  }
  function failed(message) {
    var waiting = readyWaiters; readyWaiters = [];
    waiting.forEach(function (w) { w.reject(new Error(message)); });
    emit("error", message);
  }
  // A player that lost its connection (the laptop slept, the wifi blinked) may
  // never come back by itself. Give it a moment, then let go of it.
  function patience(who) {
    setTimeout(function () {
      if (player !== who || deviceId || !readyWaiters.length) return;
      drop();
      failed("Spotify’s player did not connect. Check the internet, then play it again.");
    }, 12000);
  }

  // Find a song's track if the question did not come with one.
  function resolve(song) {
    if (song.uri) return Promise.resolve(song.uri);
    var key = (song.title + "|" + (song.artist || "")).toLowerCase();
    if (uriCache[key]) return Promise.resolve(uriCache[key]);
    // Spotify's search wants plain apostrophes and no quote marks.
    var plain = function (t) { return String(t || "").replace(/[\u2018\u2019]/g, "'").replace(/["\u201c\u201d]/g, ""); };
    var q = 'track:"' + plain(song.title) + '"' + (song.artist ? ' artist:"' + plain(song.artist) + '"' : "");
    return api("GET", "/search?type=track&limit=1&q=" + encodeURIComponent(q)).then(function (d) {
      var hit = d && d.tracks && d.tracks.items && d.tracks.items[0];
      if (!hit) {
        // A looser search if the exact one finds nothing.
        return api("GET", "/search?type=track&limit=1&q=" + encodeURIComponent(plain(song.title) + " " + plain(song.artist)))
          .then(function (d2) { return d2 && d2.tracks && d2.tracks.items && d2.tracks.items[0]; });
      }
      return hit;
    }).then(function (hit) {
      if (!hit) throw new Error("Spotify could not find “" + song.title + "”.");
      uriCache[key] = hit.uri;
      return hit.uri;
    });
  }

  function search(text) {
    return api("GET", "/search?type=track&limit=8&q=" + encodeURIComponent(text)).then(function (d) {
      return ((d && d.tracks && d.tracks.items) || []).map(function (t) {
        return { uri: t.uri, title: t.name, artist: t.artists.map(function (a) { return a.name; }).join(", "), ms: t.duration_ms };
      });
    });
  }

  // The songs behind a link: your own playlist, an album, or single songs.
  // Spotify only gives out the contents of playlists the connected account made.
  function songOf(t) {
    if (!t || !t.uri || !/^spotify:track:[A-Za-z0-9]{22}$/.test(t.uri) || !t.name) return null;
    return { uri: t.uri, title: t.name, artist: (t.artists || []).map(function (a) { return a.name; }).join(", ") };
  }
  function songs(kind, id) {
    if (!/^[A-Za-z0-9]{22}$/.test(id)) return Promise.reject(new Error("That does not look like a Spotify link."));
    if (kind === "track") {
      return api("GET", "/tracks/" + id).then(function (t) { var s = songOf(t); return s ? [s] : []; });
    }
    if (kind === "album") {
      return api("GET", "/albums/" + id + "/tracks?limit=50").then(function (d) {
        return ((d && d.items) || []).map(songOf).filter(Boolean);
      });
    }
    return api("GET", "/playlists/" + id + "/items?limit=50").then(function (d) {
      var found = ((d && d.items) || []).map(function (it) { return songOf(it.item || it.track); }).filter(Boolean);
      if (!found.length) throw new Error("Spotify showed no songs in that playlist. It only shares playlists made by the account connected here.");
      return found;
    }, function (e) {
      if (e.status === 403 || e.status === 404) throw new Error("Spotify would not open that playlist. It only shares playlists made by the account connected here.");
      throw e;
    });
  }

  /* ---- the jukebox: whole songs, albums and playlists ---- */
  var LINK = /(?:open\.spotify\.com\/(?:intl-[a-z-]+\/)?|spotify:)(playlist|track|album)[\/:]([A-Za-z0-9]{22})/;
  function names(list) { return (list || []).map(function (a) { return a.name; }).join(", "); }
  // The cover, at a size that is quick to fetch.
  function art(images) {
    var a = (images || []).filter(function (i) { return i && i.url; });
    return a.length ? (a.filter(function (i) { return i.width && i.width <= 320 && i.width >= 150; })[0] || a[0]).url : "";
  }
  // Songs and playlists for some words, or whatever a pasted Spotify link is.
  function find(text) {
    var link = LINK.exec(text);
    if (link) {
      return api("GET", "/" + link[1] + "s/" + link[2]).then(function (d) {
        if (!d || !d.uri || !d.name) return [];
        var by = link[1] === "playlist" ? "Playlist" + (d.owner && d.owner.display_name ? " by " + d.owner.display_name : "") : names(d.artists);
        return [{ uri: d.uri, title: d.name, by: by, art: art(d.images || (d.album && d.album.images)) }];
      }).catch(function (e) {
        // Spotify will play some playlists that it will not describe to us.
        return fetch("/api/spotify/about?link=" + encodeURIComponent(link[0])).then(function (r) { return r.json(); }).then(function (d) {
          if (!d.uri) throw e;
          return [{ uri: d.uri, title: d.title, by: link[1] === "playlist" ? "Playlist" : "" }];
        });
      });
    }
    return api("GET", "/search?type=track,playlist&limit=6&q=" + encodeURIComponent(text)).then(function (d) {
      var tracks = ((d && d.tracks && d.tracks.items) || []).filter(Boolean).map(function (t) {
        return { uri: t.uri, title: t.name, by: names(t.artists), art: art(t.album && t.album.images) };
      });
      var lists = ((d && d.playlists && d.playlists.items) || []).filter(Boolean).slice(0, 3).map(function (p) {
        return { uri: p.uri, title: p.name, by: "Playlist" + (p.owner && p.owner.display_name ? " by " + p.owner.display_name : ""), art: art(p.images) };
      });
      return tracks.concat(lists);
    });
  }
  // Play a song, or a whole album or playlist, to the end. `at` picks a
  // playlist or song back up: { position: ms, track: the song's uri }.
  // `mix` shuffles it, and starts it on any song: Spotify opens even a
  // shuffled playlist on its first song, so that one is skipped, unheard.
  var mixed = false;
  function shuffle(device, on) {
    return api("PUT", "/me/player/shuffle?state=" + on + "&device_id=" + encodeURIComponent(device)).then(function () { mixed = on; return true; }, function () { return false; });
  }
  var jumpTimer = null;
  function jumpOff() {
    if (!jumpTimer) return;
    clearTimeout(jumpTimer);
    jumpTimer = null;
    if (player && player.setVolume) player.setVolume(loud).catch(function () {});
  }
  function playWhole(uri, at, mix) {
    jumpOff();
    clearTimeout(stopTimer);
    clipToken++;
    clipOn = false;
    if (player && player.activateElement) { try { player.activateElement(); } catch (e) {} }
    return startPlayer().then(function (device) {
      var body = /^spotify:track:/.test(uri) ? { uris: [uri] } : { context_uri: uri };
      if (at && at.position > 0) body.position_ms = Math.round(at.position);
      if (at && at.track && body.context_uri) body.offset = { uri: at.track };
      var ask = function () { return api("PUT", "/me/player/play?device_id=" + encodeURIComponent(device), body); };
      var want = !!mix;
      var jump = want && !(at && at.track) && !!body.context_uri;
      var mine = clipToken;
      function loudAgain() { if (jump && player && player.setVolume) player.setVolume(loud).catch(function () {}); }
      if (jump && player && player.setVolume) player.setVolume(0).catch(function () {});
      // Asked every time: the Spotify app may have changed it since.
      return (want === mixed && !want ? Promise.resolve(true) : shuffle(device, want)).then(function (set) {
        return ask().catch(function (e) {
          if (e.status !== 404 && e.status !== 502) throw e;
          return new Promise(function (go) { setTimeout(go, 1200); }).then(ask);
        // A player that has not played yet will not shuffle until it does.
        }).then(function () { return set || shuffle(device, want); }).then(function () {
          if (!jump) return;
          if (mine !== clipToken) return loudAgain();
          jumpTimer = setTimeout(function () {
            jumpTimer = null;
            var next = mine === clipToken && player && player.nextTrack ? player.nextTrack() : null;
            Promise.resolve(next).catch(function () {}).then(function () { setTimeout(loudAgain, 350); });
          }, 600);
        });
      }).catch(function (e) { loudAgain(); throw e; });
    });
  }
  function skip() { if (player && player.nextTrack) player.nextTrack().catch(function () {}); }
  // What this tab's player is doing right now, or null.
  function current() {
    if (!player || !player.getCurrentState) return Promise.resolve(null);
    return player.getCurrentState().catch(function () { return null; });
  }
  // How loud: the jukebox drops back while a question is being asked.
  var loud = 0.85;
  function level(v) {
    if (v === loud) return;
    loud = v;
    if (player && player.setVolume) player.setVolume(v).catch(function () {});
  }
  function hush() { jumpOff(); if (player) player.pause().catch(function () {}); }

  // Stop a quiz clip. The jukebox's own song is left alone: screens call
  // this freely to make sure no clip is still running.
  var clipOn = false;
  function pause() {
    clearTimeout(stopTimer);
    clipToken++;
    if (player && clipOn) player.pause().catch(function () {});
    clipOn = false;
    emit("stopped");
  }

  // Play `ms` milliseconds of the song from its start point (plus `offset`
  // seconds). The clock for the clip starts when Spotify says it is playing,
  // not when we ask, so a slow network does not eat the clip.
  function playClip(song, ms, offset) {
    clearTimeout(stopTimer);
    var mine = ++clipToken;
    clipOn = true;
    if (player && player.activateElement) { try { player.activateElement(); } catch (e) {} }
    emit("loading");
    return Promise.all([startPlayer(), resolve(song)]).then(function (both) {
      if (mine !== clipToken) return;
      var started = false;
      var begin = function () {
        if (started || mine !== clipToken) return;
        started = true;
        emit("playing", ms);
        stopTimer = setTimeout(function () { if (mine === clipToken) pause(); }, ms);
      };
      var onState = function (what, s) {
        if (what === "state" && s && !s.paused) begin();
      };
      listeners.push(onState);
      setTimeout(function () { var i = listeners.indexOf(onState); if (i >= 0) listeners.splice(i, 1); }, 30000);
      var device = both[0];
      trouble = "";
      var ask = function () {
        return api("PUT", "/me/player/play?device_id=" + encodeURIComponent(device), {
          uris: [both[1]],
          position_ms: Math.max(0, Math.round(((song.start || 0) + (offset || 0)) * 1000))
        });
      };
      var over = function () { return started || mine !== clipToken; };
      // Is anything really coming out of the speaker?
      var sounding = function () {
        // No answer at all means this player is not the one playing.
        if (!player || !player.getCurrentState) return Promise.resolve(!player ? false : true);
        return player.getCurrentState().then(function (s) { return !!s && !s.paused; }, function () { return true; });
      };
      // Look after a while: if it is silent, do `next`.
      var look = function (after, next) {
        setTimeout(function () {
          if (over()) return;
          sounding().then(function (yes) { if (over()) return; if (yes) begin(); else next(); });
        }, after);
      };
      var giveUp = function (why) {
        if (over()) return;
        pause();
        emit("error", why || trouble || "Spotify took the song but played nothing. Close Spotify in any other tab, reload this page, then try again.");
      };
      // Silent? Ask again. Still silent? Spotify can say yes to a player it has
      // lost touch with, so make a new one and play it there. Only then say so,
      // with Spotify's own reason if it gave one.
      look(2500, function () {
        ask().catch(function () {});
        look(2000, function () {
          drop();
          startPlayer().then(function (fresh) {
            if (over()) return;
            device = fresh;
            if (player.activateElement) { try { player.activateElement(); } catch (e) {} }
            var again = function () { return ask().catch(function (e) {
              if (e.status !== 404 && e.status !== 502) throw e;
              return new Promise(function (go) { setTimeout(go, 1200); }).then(function () { if (!over()) return ask(); });
            }); };
            return again().then(function () { look(4500, function () { giveUp(); }); });
          }).catch(function (e) { giveUp(e.message); });
        });
      });
      // A brand new player can take a moment to be known to Spotify.
      return ask().catch(function (e) {
        if (mine !== clipToken || (e.status !== 404 && e.status !== 502)) throw e;
        return new Promise(function (go) { setTimeout(go, 1200); }).then(function () { if (mine === clipToken) return ask(); });
      });
    }).catch(function (e) {
      if (mine === clipToken) emit("error", e.message);
      throw e;
    });
  }

  window.QMSpotify = {
    configure: function (id) { clientId = id || null; },
    available: function () { return !!clientId; },
    connected: function () { var t = load(); return !!(t && t.refresh); },
    connect: function (returnTo) {
      if (!clientId) return Promise.reject(new Error("Spotify is not set up on this Quizzmass."));
      var verifier = randomString(48), stateKey = randomString(12);
      return crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)).then(function (hash) {
        try {
          sessionStorage.setItem("quizmass-spotify-pkce", JSON.stringify({ verifier: verifier, state: stateKey, back: returnTo || location.pathname + location.search }));
        } catch (e) {}
        location.href = "https://accounts.spotify.com/authorize?" + new URLSearchParams({
          response_type: "code",
          client_id: clientId,
          scope: SCOPES,
          redirect_uri: redirectUri(),
          code_challenge_method: "S256",
          code_challenge: base64url(hash),
          state: stateKey
        }).toString();
      });
    },
    // Called by /spotify/callback with what Spotify sent back.
    finish: function (params) {
      var saved = null;
      try { saved = JSON.parse(sessionStorage.getItem("quizmass-spotify-pkce") || "null"); } catch (e) {}
      if (params.get("error")) return Promise.reject(new Error(params.get("error") === "access_denied" ? "You said no to Spotify." : params.get("error")));
      if (!saved || saved.state !== params.get("state")) return Promise.reject(new Error("That sign-in did not start here. Try again."));
      return tokenRequest({
        grant_type: "authorization_code",
        code: params.get("code"),
        redirect_uri: redirectUri(),
        client_id: clientId,
        code_verifier: saved.verifier
      }).then(function () {
        try { sessionStorage.removeItem("quizmass-spotify-pkce"); } catch (e) {}
        return saved.back || "/host";
      });
    },
    disconnect: function () {
      pause();
      try { localStorage.removeItem(KEY); } catch (e) {}
      drop();
    },
    me: function () { return api("GET", "/me"); },
    warmUp: function () { return startPlayer(); },
    ready: function () { return !!clientId && !!(load() || {}).refresh; },
    // Browsers only let a page make sound after a click. Call this from one.
    touch: function () { if (player && player.activateElement) { try { player.activateElement(); } catch (e) {} } },
    resolve: resolve,
    search: search,
    songs: songs,
    find: find, art: art,
    playWhole: playWhole,
    current: current,
    hush: hush, level: level, skip: skip,
    playClip: playClip,
    pause: pause,
    on: function (fn) { listeners.push(fn); }
  };
}());
