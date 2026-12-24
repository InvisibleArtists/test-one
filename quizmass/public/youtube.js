/* Quizzmass and YouTube.
 *
 * Plays a part of a YouTube video, from `start` to `end` seconds, in
 * YouTube's own embedded player on the host screen. Nothing is downloaded:
 * it is the same player any website uses to show a YouTube video.
 *
 *   var p = QMYouTube.player(containerElement, onChange);
 *   p.play(video)        the clip, start to end
 *   p.playOn(video, 30)  carry on from the end for 30 seconds
 *   p.stop()
 *
 * onChange(what, detail) hears "loading", "playing", "stopped" and
 * "error" (with a message fit to show the host).
 */
(function () {
  "use strict";
  var apiReady = null;

  function loadApi() {
    if (window.YT && window.YT.Player) return Promise.resolve();
    if (apiReady) return apiReady;
    apiReady = new Promise(function (resolve, reject) {
      var previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () { if (previous) previous(); resolve(); };
      var s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      s.onerror = function () { apiReady = null; reject(new Error("Could not reach YouTube.")); };
      document.head.appendChild(s);
    });
    return apiReady;
  }

  var ERRORS = {
    2: "That YouTube link does not look right.",
    5: "This browser could not play that video.",
    100: "That video has gone, or it is private.",
    101: "YouTube will not play that video here. It may be private, gone, or its owner does not allow other sites. Try another upload of the same clip.",
    150: "YouTube will not play that video here. It may be private, gone, or its owner does not allow other sites. Try another upload of the same clip.",
    153: "YouTube would not play it here. Try another upload of the same clip."
  };

  // Accepts a full link, a short youtu.be link, a Shorts link, or a bare id.
  // Returns {id, start} or null. `start` comes from a ?t= in the link.
  function parse(text) {
    text = String(text || "").trim();
    if (/^[A-Za-z0-9_-]{11}$/.test(text)) return { id: text, start: null };
    var url;
    try { url = new URL(/^https?:\/\//i.test(text) ? text : "https://" + text); } catch (e) { return null; }
    var host = url.hostname.replace(/^www\.|^m\.|^music\./, "");
    var id = null;
    if (host === "youtu.be") id = url.pathname.slice(1).split("/")[0];
    else if (host === "youtube.com" || host === "youtube-nocookie.com") {
      id = url.searchParams.get("v");
      var m = url.pathname.match(/^\/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{11})/);
      if (!id && m) id = m[1];
    }
    if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
    var t = url.searchParams.get("t") || url.searchParams.get("start");
    var start = null;
    if (t) {
      var hms = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(t);
      if (hms && (hms[1] || hms[2] || hms[3])) start = (+hms[1] || 0) * 3600 + (+hms[2] || 0) * 60 + (+hms[3] || 0);
    }
    return { id: id, start: start };
  }

  function player(container, onChange) {
    var yt = null, ready = null, timer = null, token = 0, playing = false, loud = 1;
    var tell = function (what, detail) { try { if (onChange) onChange(what, detail); } catch (e) {} };

    function make() {
      if (ready) return ready;
      ready = loadApi().then(function () {
        return new Promise(function (resolve) {
          var holder = document.createElement("div");
          container.textContent = "";
          container.appendChild(holder);
          yt = new window.YT.Player(holder, {
            width: "100%", height: "100%",
            host: "https://www.youtube-nocookie.com",
            playerVars: { controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, playsinline: 1, rel: 0, cc_load_policy: 0 },
            events: {
              onReady: function () { resolve(); },
              onStateChange: function (e) {
                if (e.data === 1) { if (!playing) { playing = true; tell("playing"); } }
                else if (e.data === 0 || e.data === 2) {
                  if (playing) { playing = false; tell("stopped"); }
                  if (e.data === 0) tell("ended");
                }
              },
              onError: function (e) {
                playing = false;
                clearTimeout(timer);
                tell("error", ERRORS[e.data] || "YouTube would not play that video.");
              }
            }
          });
        });
      }, function (e) { ready = null; throw e; });
      return ready;
    }

    function run(id, from, to) {
      var mine = ++token;
      clearTimeout(timer);
      tell("loading");
      return make().then(function () {
        if (mine !== token) return;
        yt.loadVideoById({ videoId: id, startSeconds: from, endSeconds: to });
        yt.unMute();
        yt.setVolume(100);
        // endSeconds stops it, but keep a fallback in case the video is
        // shorter than we were told, or YouTube ignores it.
        timer = setTimeout(function () {
          if (mine === token) { try { yt.pauseVideo(); } catch (e) {} if (playing) { playing = false; tell("stopped"); } }
        }, (to - from) * 1000 + 6000);
      }).catch(function (e) { tell("error", e.message); });
    }

    return {
      warmUp: make,
      play: function (v) { return run(v.id, v.start || 0, v.end); },
      playOn: function (v, secs) { return run(v.id, v.end, v.end + (secs || 30)); },
      stop: function () {
        token++;
        clearTimeout(timer);
        if (yt && yt.pauseVideo) { try { yt.pauseVideo(); } catch (e) {} }
        if (playing) { playing = false; tell("stopped"); }
      },
      // The whole video, for the jukebox: no end to stop at, and it can be
      // held and carried on from where it was.
      playAll: function (id) {
        var mine = ++token;
        clearTimeout(timer);
        tell("loading");
        return make().then(function () {
          if (mine !== token) return;
          yt.loadVideoById({ videoId: id, startSeconds: 0 });
          if (yt.unMute) yt.unMute();
          if (yt.setVolume) yt.setVolume(Math.round(loud * 100));
          yt.unMute();
          yt.setVolume(100);
        }).catch(function (e) { tell("error", e.message); });
      },
      hold: function () { if (yt && yt.pauseVideo) { try { yt.pauseVideo(); } catch (e) {} } },
      carryOn: function () { if (yt && yt.playVideo) { try { yt.playVideo(); } catch (e) {} } },
      isPlaying: function () { return playing; },
      volume: function (v) { if (v === loud) return; loud = v; if (yt && yt.setVolume) { try { yt.setVolume(Math.round(v * 100)); } catch (e) {} } }
    };
  }

  window.QMYouTube = { parse: parse, player: player };
}());
