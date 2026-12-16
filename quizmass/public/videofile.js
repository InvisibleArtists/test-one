/* Quizzmass and your own video files.
 *
 * Plays part of a video you uploaded, from `start` to `end` seconds, in the
 * browser's own video player on the host screen. It has the same shape as
 * QMYouTube and QMTikTok, so the host screen can use any of them:
 *
 *   var p = QMFile.player(containerElement, onChange);
 *   p.play(video)          the clip, start to end, then it holds on that frame
 *   p.playOn(video, secs)  carry on from the end, for secs or to the end of the video
 *   p.stop()
 *
 * onChange(what, detail) hears "loading", "playing", "stopped", "ended",
 * "shape" (its width over its height) and "error" (with a message fit to
 * show the host).
 */
(function () {
  "use strict";

  function player(container, onChange) {
    var v = null, token = 0, playing = false, stopAt = null, frame = null;
    var tell = function (what, detail) { try { if (onChange) onChange(what, detail); } catch (e) {} };

    function halt() {
      stopAt = null;
      cancelAnimationFrame(frame);
      try { v.pause(); } catch (e) {}
      if (playing) { playing = false; tell("stopped"); }
    }
    // Checked every frame, so a two-second start stops at two seconds, not a
    // quarter of a second later.
    function watch() {
      cancelAnimationFrame(frame);
      var tick = function () {
        if (!v || stopAt === null) return;
        if (v.currentTime >= stopAt - 0.03) return halt();
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }
    function make() {
      if (v) return v;
      v = document.createElement("video");
      v.playsInline = true;
      v.setAttribute("playsinline", "");
      v.preload = "auto";
      v.disablePictureInPicture = true;
      v.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000";
      container.textContent = "";
      container.appendChild(v);
      v.addEventListener("playing", function () { if (!playing) { playing = true; tell("playing"); } });
      v.addEventListener("ended", function () {
        stopAt = null;
        if (playing) { playing = false; tell("stopped"); }
        tell("ended");
      });
      v.addEventListener("error", function () {
        playing = false;
        stopAt = null;
        tell("error", "This browser could not play that video. On an iPhone, a video sent through WhatsApp, or set to Most Compatible in the camera settings, plays everywhere.");
      });
      v.addEventListener("loadedmetadata", function () {
        if (v.videoWidth && v.videoHeight) tell("shape", v.videoWidth / v.videoHeight);
      });
      return v;
    }
    function load(id) {
      make();
      var src = "/api/video/" + id;
      if (v.getAttribute("src") !== src) { v.setAttribute("src", src); v.load(); }
      if (v.readyState >= 1) return Promise.resolve();
      return new Promise(function (resolve, reject) {
        var done = function (ok) {
          v.removeEventListener("loadedmetadata", yes);
          v.removeEventListener("error", no);
          if (ok) resolve(); else reject(new Error("no"));
        };
        var yes = function () { done(true); }, no = function () { done(false); };
        v.addEventListener("loadedmetadata", yes);
        v.addEventListener("error", no);
      });
    }
    function run(id, from, to) {
      var mine = ++token;
      tell("loading");
      return load(id).then(function () {
        if (mine !== token) return;
        stopAt = to === null || to === undefined ? null : to;
        v.currentTime = from || 0;
        v.muted = false;
        v.volume = 1;
        var started = v.play();
        if (stopAt !== null) watch();
        if (started && started.catch) {
          started.catch(function () {
            if (mine !== token) return;
            playing = false;
            tell("error", "The browser would not start the video. Click anywhere on this page once, then play it again.");
          });
        }
      }, function () { /* the error event has said why */ });
    }

    return {
      warmUp: function () { make(); return Promise.resolve(); },
      // Fetch it ahead, so the first frame is ready before it is needed.
      prepare: function (video) { return load(video.id).catch(function () {}); },
      play: function (video) { return run(video.id, video.start || 0, video.end); },
      playOn: function (video, secs) { return run(video.id, video.end, secs ? video.end + secs : null); },
      stop: function () { token++; if (v) halt(); },
      isPlaying: function () { return playing; }
    };
  }

  window.QMFile = { player: player };
}());
