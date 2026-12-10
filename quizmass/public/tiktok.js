/* Quizzmass and TikTok.
 *
 * Plays part of a TikTok video, from `start` to `end` seconds, in TikTok's
 * own embedded player on the host screen. It has the same shape as
 * QMYouTube, so the host screen can use either:
 *
 *   var p = QMTikTok.player(containerElement, onChange);
 *   p.play(video)        the clip, start to end
 *   p.playOn(video, 30)  carry on from the end for 30 seconds
 *   p.stop()
 *
 * TikTok's player is an iframe that is driven by messages, and tells us
 * what it is doing the same way.
 */
(function () {
  "use strict";
  var ORIGIN = "https://www.tiktok.com";

  // A full link says which video it is. A share link from the app
  // (vm.tiktok.com/..., tiktok.com/t/...) does not, so the server looks it
  // up. Returns {id}, {lookup: link} or null.
  function parse(text) {
    text = String(text || "").trim();
    if (/^\d{8,25}$/.test(text)) return { id: text };
    var url;
    try { url = new URL(/^https?:\/\//i.test(text) ? text : "https://" + text); } catch (e) { return null; }
    if (url.hostname !== "tiktok.com" && !/\.tiktok\.com$/.test(url.hostname)) return null;
    var m = url.pathname.match(/\/(?:video|photo|v|embed(?:\/v\d)?|player\/v1)\/(\d{8,25})(?:[\/.]|$)/);
    if (m) return { id: m[1] };
    return url.pathname.length > 1 ? { lookup: "https://" + url.hostname + url.pathname } : null;
  }

  function player(container, onChange) {
    var frame = null, loadedId = null, ready = null, token = 0, playing = false;
    var stopAt = null, startAt = 0, timer = null, giveUp = null, whenReady = null;
    var tell = function (what, detail) { try { if (onChange) onChange(what, detail); } catch (e) {} };

    function send(type, value) {
      if (!frame || !frame.contentWindow) return;
      var message = { type: type, "x-tiktok-player": true };
      if (value !== undefined) message.value = value;
      frame.contentWindow.postMessage(message, ORIGIN);
    }
    function halt() {
      clearTimeout(timer);
      stopAt = null;
      send("pause");
      if (playing) { playing = false; tell("stopped"); }
    }

    window.addEventListener("message", function (ev) {
      if (!frame || ev.source !== frame.contentWindow || ev.origin !== ORIGIN) return;
      var d = ev.data;
      if (!d || !d["x-tiktok-player"]) return;
      if (d.type === "onPlayerReady") {
        clearTimeout(giveUp);
        if (whenReady) { var go = whenReady; whenReady = null; go(); }
      } else if (d.type === "onStateChange") {
        if (d.value === 1) {
          if (!playing) {
            playing = true;
            tell("playing");
            // A fresh player can start from the top whatever it was told.
            if (startAt > 0) send("seekTo", startAt);
          }
        } else if (d.value === 0 || d.value === 2) {
          if (playing) { playing = false; clearTimeout(timer); tell("stopped"); }
        }
      } else if (d.type === "onCurrentTime") {
        if (stopAt !== null && d.value && d.value.currentTime >= stopAt) halt();
      } else if (d.type === "onError" || d.type === "onPlayerError") {
        clearTimeout(timer);
        playing = false;
        var busy = d.value && d.value.errorType === "TOO_MANY_REQUESTS";
        tell("error", busy
          ? "TikTok is turning this screen away for now. Give it a minute and try again."
          : "TikTok would not play that video here. It may be private, gone, or not allowed on other sites.");
      }
    });

    function load(id) {
      if (frame && loadedId === id && ready) return ready;
      loadedId = id;
      ready = new Promise(function (resolve, reject) {
        container.textContent = "";
        frame = document.createElement("iframe");
        frame.setAttribute("allow", "autoplay; encrypted-media; fullscreen");
        frame.setAttribute("title", "TikTok clip");
        whenReady = resolve;
        giveUp = setTimeout(function () {
          whenReady = null; ready = null; loadedId = null;
          reject(new Error("TikTok did not load. Check the connection and try again."));
        }, 15000);
        frame.src = ORIGIN + "/player/v1/" + encodeURIComponent(id) +
          "?controls=0&progress_bar=0&play_button=0&volume_control=0&fullscreen_button=0&timestamp=0" +
          "&loop=0&autoplay=0&music_info=0&description=0&rel=0&native_context_menu=0&closed_caption=0";
        container.appendChild(frame);
      });
      return ready;
    }

    function run(id, from, to) {
      var mine = ++token;
      clearTimeout(timer);
      stopAt = null;
      tell("loading");
      return load(id).then(function () {
        if (mine !== token) return;
        startAt = from;
        stopAt = to;
        send("unMute");
        send("seekTo", from);
        send("play");
        // The player reports the time as it goes, which is what stops the
        // clip. This is the fallback if it goes quiet.
        timer = setTimeout(function () { if (mine === token) halt(); }, (to - from) * 1000 + 6000);
      }).catch(function (e) { if (mine === token) tell("error", e.message); });
    }

    return {
      warmUp: function () { return Promise.resolve(); },
      play: function (v) { return run(v.id, v.start || 0, v.end); },
      playOn: function (v, secs) { return run(v.id, v.end, v.end + (secs || 30)); },
      stop: function () { token++; halt(); },
      isPlaying: function () { return playing; }
    };
  }

  window.QMTikTok = { parse: parse, player: player };
}());
