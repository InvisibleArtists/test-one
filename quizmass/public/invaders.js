/* Christmas Invaders on a screen.
 *
 * QMInv.screen(canvas, { sound }) draws the game. Give it each state's `inv`
 * with .state(view) and each 'inv' frame with .frame(f); between frames it
 * glides everything along, so sixty pictures a second come from fifteen.
 * QMInv.pad(box, send) is a phone's three buttons: left, throw, right. */
(function () {
  "use strict";
  var ROWS = 4, COLS = 8, DX = 9, DY = 7, PLAYER_Y = 93, TICK = 66;
  var THINGS = ["\uD83C\uDF84", "\u26C4", "\uD83C\uDF81", "\uD83D\uDD14"];   // tree, snowman, present, bell
  var SLEIGHS = ["\uD83C\uDF85", "\uD83E\uDD36"];                               // Santa, Mrs Claus
  var RUDOLPH = "\uD83E\uDD8C";
  var COLOURS = ["#5eead4", "#ffd23f"];

  function bitsOf(hex) {
    var out = [];
    for (var i = 0; i < hex.length; i++) { var n = parseInt(hex[i], 16); out.push(!!(n & 8), !!(n & 4), !!(n & 2), !!(n & 1)); }
    return out;
  }
  function screen(canvas, opts) {
    opts = opts || {};
    var ctx = canvas.getContext("2d"), view = null, prev = null, cur = null, curAt = 0, raf = null, sparks = [], stopped = false;
    var stars = [];
    for (var i = 0; i < 46; i++) stars.push([(i * 37.7) % 100, (i * 61.3) % 78, 0.4 + (i % 3) * 0.3]);
    var actx = null;
    function beep(freq, ms, type, vol) {
      if (!opts.sound) return;
      try {
        actx = actx || new (window.AudioContext || window.webkitAudioContext)();
        if (actx.state !== "running") { actx.resume(); if (actx.state !== "running") return; }
        var o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
        o.type = type || "square"; o.frequency.setValueAtTime(freq, t);
        o.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.5), t + ms / 1000);
        g.gain.setValueAtTime(vol || 0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
        o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + ms / 1000);
      } catch (e) {}
    }
    var NOISES = { "throw": [880, 90, "triangle", 0.04], pop: [520, 140, "square", 0.05], ouch: [160, 420, "sawtooth", 0.08],
      bonus: [1320, 380, "triangle", 0.07], wave: [660, 500, "triangle", 0.07], over: [220, 900, "sawtooth", 0.07] };
    function frame(f) {
      if (cur && f.w === cur.w) {
        // What has just been hit sparkles for a moment.
        var was = bitsOf(cur.a), now = bitsOf(f.a);
        for (var i = 0; i < now.length; i++) {
          if (was[i] && !now[i]) sparks.push({ x: cur.f[0] + (i % COLS) * DX, y: cur.f[1] + Math.floor(i / COLS) * DY, at: Date.now() });
        }
      }
      prev = cur && f.w === cur.w && f.t - cur.t < 6 ? cur : null;
      cur = f; curAt = Date.now();
      (f.e || []).forEach(function (e) { var n = NOISES[e]; if (n) beep(n[0], n[1], n[2], n[3]); });
    }
    function state(v) {
      view = v;
      // Before it starts: the rows, standing still.
      if (v && v.phase === "wait") { prev = null; cur = { t: 0, w: 1, f: [18.5, 15], a: "ffffffff", h: 0, p: [], s: [], b: [], u: null, wait: 1 }; }
      // A screen that opens part way through starts from where the game is.
      if (v && v.frame && (!cur || v.phase !== "play")) { prev = null; cur = v.frame; curAt = Date.now(); }
      if (!raf && !stopped) raf = requestAnimationFrame(draw);
    }
    function mix(a, b, k) { return a + (b - a) * k; }
    function draw() {
      raf = null;
      if (stopped || !canvas.isConnected) return;
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      var w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
      if (!w || !h) { raf = requestAnimationFrame(draw); return; }
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      var X = w / 100, Y = h / 100, u = Math.min(X, Y * 1.2);
      var sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#0b1030"); sky.addColorStop(0.75, "#1b1147"); sky.addColorStop(1, "#2a0b30");
      ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
      var t = Date.now();
      stars.forEach(function (s, i) {
        ctx.globalAlpha = 0.35 + 0.35 * Math.sin(t / 700 + i);
        ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(s[0] * X, s[1] * Y, s[2] * u * 0.35, 0, 7); ctx.fill();
      });
      ctx.globalAlpha = 1;
      // Snow on the ground.
      ctx.fillStyle = "#eef4ff"; ctx.beginPath(); ctx.moveTo(0, h);
      for (var gx = 0; gx <= 100; gx += 5) ctx.lineTo(gx * X, (97.2 + Math.sin(gx / 7) * 0.7) * Y);
      ctx.lineTo(w, h); ctx.fill();

      var f = cur, k = prev ? Math.min(1, (t - curAt) / TICK) : 1;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      var names = (view && view.names) || [];
      if (f) {
        var fx = prev ? mix(prev.f[0], f.f[0], k) : f.f[0], fy = prev ? mix(prev.f[1], f.f[1], k) : f.f[1];
        var alive = bitsOf(f.a);
        ctx.font = Math.round(5.6 * u) + "px system-ui, 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif";
        var bob = Math.sin(t / 260) * 0.5;
        for (var i = 0; i < alive.length; i++) {
          if (!alive[i]) continue;
          var r = Math.floor(i / COLS);
          ctx.fillText(THINGS[r], (fx + (i % COLS) * DX) * X, (fy + r * DY + (i % 2 ? bob : -bob)) * Y);
        }
        if (f.u != null) {
          var ux = prev && prev.u != null ? mix(prev.u, f.u, k) : f.u;
          ctx.font = Math.round(6.4 * u) + "px system-ui, 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif";
          ctx.fillText(RUDOLPH, ux * X, 8 * Y);
        }
        var find = function (list, id) { for (var j = 0; j < list.length; j++) if (list[j][0] === id) return list[j]; return null; };
        // Snowballs.
        f.s.forEach(function (s) {
          var p = prev && find(prev.s, s[0]), x = p ? mix(p[1], s[1], k) : s[1], y = p ? mix(p[2], s[2], k) : s[2];
          ctx.fillStyle = "#fff"; ctx.shadowColor = COLOURS[s[3]] || "#fff"; ctx.shadowBlur = 2.2 * u;
          ctx.beginPath(); ctx.arc(x * X, y * Y, 1.05 * u, 0, 7); ctx.fill();
        });
        ctx.shadowBlur = 0;
        // Coal.
        f.b.forEach(function (b) {
          var p = prev && find(prev.b, b[0]), x = p ? mix(p[1], b[1], k) : b[1], y = p ? mix(p[2], b[2], k) : b[2];
          ctx.fillStyle = "#16161c"; ctx.strokeStyle = "#ff7a3d"; ctx.lineWidth = 0.35 * u;
          ctx.beginPath(); ctx.arc(x * X, y * Y, 1.25 * u, 0, 7); ctx.fill(); ctx.stroke();
        });
        // The sleighs, each on a coloured runner so you can tell yours.
        f.p.forEach(function (p, n) {
          if (p[4]) return;
          var x = prev && prev.p[n] ? mix(prev.p[n][0], p[0], k) : p[0];
          if (p[3] && Math.floor(t / 110) % 2) return;   // just hit: it flickers
          ctx.fillStyle = COLOURS[n]; ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect((x - 4.4) * X, (PLAYER_Y + 2.6) * Y, 8.8 * X, 1.1 * Y, 0.6 * u); else ctx.rect((x - 4.4) * X, (PLAYER_Y + 2.6) * Y, 8.8 * X, 1.1 * Y);
          ctx.fill();
          ctx.font = Math.round(6.6 * u) + "px system-ui, 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif";
          ctx.fillText(SLEIGHS[n], x * X, (PLAYER_Y - 0.6) * Y);
          if (view && view.mine === n) {
            ctx.font = "800 " + Math.round(2.6 * u) + "px system-ui, sans-serif"; ctx.fillStyle = COLOURS[n];
            ctx.fillText("YOU", x * X, (PLAYER_Y - 6.4) * Y);
          }
        });
        // Scores along the top.
        ctx.font = "800 " + Math.round(3.3 * u) + "px system-ui, sans-serif";
        f.p.forEach(function (p, n) {
          var label = (names[n] || "Player " + (n + 1)) + "  " + p[2] + "  " + (p[4] ? "out" : "\u2665".repeat(Math.max(0, p[1])));
          ctx.textAlign = n ? "right" : "left"; ctx.fillStyle = COLOURS[n];
          ctx.fillText(SLEIGHS[n] + " " + label, (n ? 98.5 : 1.5) * X, 3.2 * Y);
        });
        ctx.textAlign = "center"; ctx.fillStyle = "rgba(255,255,255,.75)";
        ctx.font = "800 " + Math.round(2.8 * u) + "px system-ui, sans-serif";
        if (!f.wait) ctx.fillText("Wave " + f.w, 50 * X, 3.2 * Y);
        if (f.h && !f.o) {
          ctx.fillStyle = "#ffd23f"; ctx.font = "800 " + Math.round(7 * u) + "px system-ui, sans-serif";
          ctx.fillText(f.w > 1 ? "Wave " + f.w + "!" : "Here they come!", 50 * X, 60 * Y);
        }
      }
      sparks = sparks.filter(function (s) { return t - s.at < 380; });
      sparks.forEach(function (s) {
        var a = (t - s.at) / 380;
        ctx.globalAlpha = 1 - a; ctx.strokeStyle = "#ffd23f"; ctx.lineWidth = 0.5 * u;
        for (var d = 0; d < 6; d++) {
          var ang = d * Math.PI / 3, r0 = (1 + 3 * a) * u, r1 = (2.2 + 4.5 * a) * u;
          ctx.beginPath(); ctx.moveTo(s.x * X + Math.cos(ang) * r0, s.y * Y + Math.sin(ang) * r0);
          ctx.lineTo(s.x * X + Math.cos(ang) * r1, s.y * Y + Math.sin(ang) * r1); ctx.stroke();
        }
      });
      ctx.globalAlpha = 1;
      if (view && view.phase === "over") { ctx.fillStyle = "rgba(10,8,30,.55)"; ctx.fillRect(0, 0, w, h); }
      raf = requestAnimationFrame(draw);
    }
    return { frame: frame, state: state, stop: function () { stopped = true; if (raf) cancelAnimationFrame(raf); raf = null; } };
  }

  // Left, throw, right. Held down, they keep going; only changes are sent.
  function pad(box, send) {
    var held = { left: false, right: false, fire: false }, last = "", beat = null;
    function tell(force) {
      var msg = { action: "inv", move: (held.right ? 1 : 0) - (held.left ? 1 : 0), fire: held.fire };
      var key = msg.move + "|" + msg.fire;
      if (key === last && !force) return;
      last = key;
      send(msg);
      clearInterval(beat);
      // Said again now and then while held, in case one went astray.
      if (msg.move || msg.fire) beat = setInterval(function () { send({ action: "inv", move: msg.move, fire: msg.fire }); }, 900);
    }
    function key(name, label, cls) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "invkey " + cls; b.textContent = label; b.setAttribute("aria-label", name);
      var down = function (ev) { ev.preventDefault(); held[name] = true; b.classList.add("down"); tell(); };
      var up = function (ev) { ev.preventDefault(); held[name] = false; b.classList.remove("down"); tell(); };
      b.addEventListener("pointerdown", function (ev) { try { b.setPointerCapture(ev.pointerId); } catch (e) {} down(ev); });
      b.addEventListener("pointerup", up); b.addEventListener("pointercancel", up); b.addEventListener("lostpointercapture", up);
      b.addEventListener("contextmenu", function (ev) { ev.preventDefault(); });
      box.appendChild(b);
      return b;
    }
    box.classList.add("invpad");
    key("left", "\u25C0", "side"); key("fire", "\u2744 Throw", "fire"); key("right", "\u25B6", "side");
    var keys = { ArrowLeft: "left", ArrowRight: "right", " ": "fire", ArrowUp: "fire" };
    var kd = function (ev) { var n = keys[ev.key]; if (n && box.isConnected) { ev.preventDefault(); if (!held[n]) { held[n] = true; tell(); } } };
    var ku = function (ev) { var n = keys[ev.key]; if (n && box.isConnected) { held[n] = false; tell(); } };
    document.addEventListener("keydown", kd); document.addEventListener("keyup", ku);
    return { stop: function () { clearInterval(beat); document.removeEventListener("keydown", kd); document.removeEventListener("keyup", ku); } };
  }
  window.QMInv = { screen: screen, pad: pad };
}());
