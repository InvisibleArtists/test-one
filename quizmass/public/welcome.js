/* Quizzmass welcome: the logo pops in, a gloss runs across the balloon
   letters, confetti bursts and a welcome line springs in letter by letter.
   About four seconds, once per browser session (add ?intro to
   the address to see it again). A tap or a key skips it.

   It has a sound to match, made in the browser. Browsers keep a page silent
   until it is tapped, so where sound is not allowed yet the logo waits a few
   seconds for a tap to open it, and slips away quietly if none comes. */
(function () {
  "use strict";
  var KEY = "qm_welcomed";
  var force = /[?&]intro\b/.test(location.search);
  try { if (!force && sessionStorage.getItem(KEY)) return; sessionStorage.setItem(KEY, "1"); } catch (e) {}

  var calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var name = null, built = false, gone = false;
  var COLOURS = ["#19c9b0", "#ffd23f", "#ff3d7f", "#ff7a3d", "#ffffff", "#5ff0dc"];
  // Where the stars, the hat's bobble and the baubles sit in welcome.webp, as % of its width and height.
  var TWINKLES = [[46.6, 29.6, 1], [63, 26.4, 1.2], [81, 63, 0.8], [20.6, 30.5, 0.7], [44.5, 74, 0.6], [75.4, 74, 0.6]];

  /* ---- the sound ---- */
  var actx = null, out = null;
  // Writes the whole welcome onto an audio context, in step with the pictures: a rising whistle as the
  // logo grows, a pop with the confetti, a shimmer with the gloss, a pluck for each letter, then ta-da.
  function score(a, dest, at, letters) {
    var len = a.sampleRate, noise = a.createBuffer(1, len, a.sampleRate), d = noise.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    function env(t, dur, vol, attack) {
      var g = a.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + (attack || 0.008));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      g.connect(dest);
      return g;
    }
    function note(freq, t, dur, vol, type, attack, to) {
      t += at;
      var o = a.createOscillator();
      o.type = type || "sine";
      o.frequency.setValueAtTime(freq, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
      o.connect(env(t, dur, vol, attack));
      o.start(t); o.stop(t + dur + 0.05);
    }
    function hiss(t, dur, vol, type, freq, to, attack) {
      t += at;
      var n = a.createBufferSource(), f = a.createBiquadFilter();
      n.buffer = noise; n.loop = true;
      f.type = type; f.Q.value = 0.9;
      f.frequency.setValueAtTime(freq, t);
      if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
      n.connect(f); f.connect(env(t, dur, vol, attack));
      n.start(t); n.stop(t + dur + 0.05);
    }
    function brass(freq, t, dur, vol) {
      t += at;
      var f = a.createBiquadFilter(), e = env(t, dur, vol, 0.03);
      f.type = "lowpass";
      f.frequency.setValueAtTime(500, t);
      f.frequency.linearRampToValueAtTime(3200, t + 0.07);
      f.frequency.exponentialRampToValueAtTime(900, t + dur);
      f.connect(e);
      [-5, 5].forEach(function (cents) {
        var o = a.createOscillator();
        o.type = "sawtooth"; o.frequency.value = freq; o.detune.value = cents;
        o.connect(f); o.start(t); o.stop(t + dur + 0.05);
      });
    }
    function bells(t, vol) { hiss(t, 0.13, vol, "highpass", 7500); [4186, 5274, 6272].forEach(function (f) { note(f, t, 0.16, vol * 0.16); }); }

    note(260, 0, 0.42, 0.2, "triangle", 0.12, 1050);
    hiss(0, 0.44, 0.1, "bandpass", 500, 4200, 0.3);
    note(420, 0.4, 0.16, 0.6, "sine", 0.004, 85);
    hiss(0.4, 0.3, 0.32, "bandpass", 2600, 700, 0.004);
    [1047, 1175, 1319, 1568, 1760, 2093, 2349, 2637, 3136, 3520].forEach(function (f, i) { note(f, 0.6 + i * 0.045, 0.5, 0.05); });
    // One pluck a letter, always coming to rest on the top C as the last one lands.
    var scale = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760, 2093];
    for (var k = 0; k < letters; k += 2) {
      note(scale[Math.round(k / Math.max(1, letters - 1) * (scale.length - 1))], 1.05 + k * 0.042, 0.2, 0.17, "triangle", 0.004);
    }
    // Ta, ta, da-aa! with sleigh bells.
    var land = 2.1;
    [[392, 0], [523, 0.15]].forEach(function (n) { brass(n[0], land + n[1], 0.15, 0.17); brass(n[0] * 1.26, land + n[1], 0.15, 0.1); });
    [262, 523, 659, 784, 1047].forEach(function (f, i) { brass(f, land + 0.32, 1.35, i ? 0.1 : 0.15); });
    note(131, land + 0.32, 0.9, 0.35, "sine", 0.01);
    hiss(land + 0.32, 1.1, 0.11, "highpass", 5200);
    [2093, 2637, 3136, 4186].forEach(function (f, i) { note(f, land + 0.45 + i * 0.07, 0.8, 0.07); });
    for (var b = 0; b < 8; b++) bells(land + b * 0.16, b % 2 ? 0.05 : 0.09);
  }
  function audio() {
    if (actx) return actx;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      actx = new AC();
      out = actx.createGain(); out.gain.value = 0.75;
      var squash = actx.createDynamicsCompressor();
      out.connect(squash); squash.connect(actx.destination);
    } catch (e) { actx = null; }
    return actx;
  }
  // Tells `then` whether the page may make a noise: soon, whatever the browser does.
  function canSound(then) {
    var a = audio(), told = false;
    function tell() { if (told) return; told = true; then(!!a && a.state === "running"); }
    if (!a) return tell();
    try { a.resume().then(tell, tell); } catch (e) { tell(); }
    setTimeout(tell, 250);
  }

  var css = [
    ".qmw{position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(14px,3.5vh,30px);",
    // The backdrop carries on the picture's own colours, sampled from it and lined up with where the
    // picture sits (--w wide, centred), so its faded edges melt into the background on any screen.
    "--w:min(108vw,128vh,1150px);",
    "background:linear-gradient(180deg,rgba(255,255,255,0) 55%,rgba(255,255,255,.07)),",
    "linear-gradient(90deg,#d71b3d calc(50% - var(--w)/2),#e0423f calc(50% - var(--w)/4),#e2683a 50%,",
    "#e19122 calc(50% + var(--w)/4),#e29620 calc(50% + var(--w)/2));",
    "overflow:hidden;cursor:pointer;-webkit-tap-highlight-color:transparent}",
    // No frame: the picture's edges fade out (the letters sit between 7% and 95% across), so only the logo shows.
    ".qmw-card{position:relative;width:var(--w);aspect-ratio:16/9;flex:none;",
    "-webkit-mask-image:linear-gradient(90deg,transparent,#000 5.5%,#000 96%,transparent),linear-gradient(180deg,transparent,#000 11%,#000 86%,transparent);",
    "-webkit-mask-composite:source-in;mask-image:linear-gradient(90deg,transparent,#000 5.5%,#000 96%,transparent),linear-gradient(180deg,transparent,#000 11%,#000 86%,transparent);",
    "mask-composite:intersect;transform:scale(.2) rotate(-8deg);opacity:0;will-change:transform}",
    ".qmw-card img{display:block;width:100%;height:100%;object-fit:cover}",
    ".qmw-shine{position:absolute;inset:0;pointer-events:none;mix-blend-mode:soft-light;",
    "background:linear-gradient(105deg,transparent 30%,rgba(255,255,255,.95) 45%,rgba(255,255,255,.95) 52%,transparent 68%);",
    "background-size:250% 100%;background-position:150% 0}",
    ".qmw-tw{position:absolute;width:6%;aspect-ratio:1;margin:-3% 0 0 -3%;pointer-events:none;opacity:0}",
    ".qmw-tw svg{width:100%;height:100%;filter:drop-shadow(0 0 6px #fff8c0)}",
    ".qmw-msg{margin:0;font-family:\"Fredoka\",\"Nunito\",system-ui,sans-serif;font-weight:700;font-size:clamp(2rem,7.5vw,4.4rem);line-height:1.05;",
    "color:#ffd23f;text-align:center;letter-spacing:.01em;text-shadow:0 4px 0 #8a1238,0 10px 24px rgba(90,10,40,.4);padding:0 4vw}",
    ".qmw-msg span{display:inline-block;opacity:0;transform:translateY(60%) scale(.3) rotate(-12deg)}",
    ".qmw-sub{margin:0;font-family:\"Nunito\",system-ui,sans-serif;font-weight:800;font-size:clamp(1rem,3.2vw,1.5rem);color:#fff;",
    "letter-spacing:.14em;text-transform:uppercase;opacity:0;text-shadow:0 2px 8px rgba(90,10,40,.45)}",
    ".qmw-skip{position:absolute;bottom:max(14px,env(safe-area-inset-bottom));right:18px;font:700 .8rem Nunito,system-ui,sans-serif;",
    "color:rgba(255,255,255,.75);letter-spacing:.1em;text-transform:uppercase}",
    ".qmw-bit{position:absolute;left:50%;top:42%;width:10px;height:14px;border-radius:2px;pointer-events:none}",
    ".qmw-open{border:4px solid #fff;border-radius:999px;background:#ffd23f;color:#3a0a2e;font:700 clamp(1.2rem,4.5vw,1.9rem) Fredoka,Nunito,system-ui,sans-serif;",
    "padding:.55em 1.3em;box-shadow:0 6px 0 #8a1238;cursor:pointer}",
    "@keyframes qmw-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.07)}}",
    "@keyframes qmw-float{0%,100%{transform:translateY(0) rotate(0)}50%{transform:translateY(-7px) rotate(-.6deg)}}",
    "@keyframes qmw-tw{0%,100%{opacity:0;transform:scale(.3) rotate(0)}45%{opacity:1;transform:scale(1.15) rotate(45deg)}70%{opacity:.8;transform:scale(.9) rotate(70deg)}}"
  ].join("");

  function star() {
    return '<svg viewBox="0 0 24 24"><path fill="#fff" d="M12 0c.6 6.5 5.5 11.4 12 12-6.5.6-11.4 5.5-12 12-.6-6.5-5.5-11.4-12-12C6.5 11.4 11.4 6.5 12 0z"/></svg>';
  }
  function el(tag, cls, html) { var n = document.createElement(tag); if (cls) n.className = cls; if (html) n.innerHTML = html; return n; }
  function play(node, frames, opts) { return node.animate ? node.animate(frames, opts) : null; }

  var style = el("style"); style.textContent = css;
  var root = el("div", "qmw"); root.setAttribute("role", "img"); root.setAttribute("aria-label", "Welcome to Quizzmass");
  var card = el("div", "qmw-card");
  var img = el("img"); img.src = "/welcome.webp"; img.alt = ""; img.decoding = "async";
  var shine = el("div", "qmw-shine");
  card.appendChild(img); card.appendChild(shine);
  TWINKLES.forEach(function (t, i) {
    var s = el("div", "qmw-tw", star());
    s.style.left = t[0] + "%"; s.style.top = t[1] + "%"; s.style.width = (6 * t[2]) + "%";
    if (!calm) s.style.animation = "qmw-tw " + (1.3 + i * 0.17) + "s ease-in-out " + (0.9 + i * 0.23) + "s infinite";
    card.appendChild(s);
  });
  var msg = el("p", "qmw-msg");
  var sub = el("p", "qmw-sub"); sub.textContent = "Let's get quizzing!";
  var skip = el("div", "qmw-skip"); skip.textContent = "Tap to skip";
  var open = el("button", "qmw-open"); open.type = "button"; open.textContent = "Tap to open";
  root.appendChild(card); root.appendChild(msg); root.appendChild(sub); root.appendChild(skip);

  function line() { return name ? "Welcome, " + name + "!" : "Welcome to Quizzmass!"; }
  function words() {
    msg.textContent = "";
    var text = line();
    Array.prototype.forEach.call(text, function (ch, i) {
      var s = el("span"); s.textContent = ch === " " ? "\u00a0" : ch; msg.appendChild(s);
      if (calm) { s.style.opacity = 1; s.style.transform = "none"; return; }
      play(s, [
        { opacity: 0, transform: "translateY(60%) scale(.3) rotate(-12deg)" },
        { opacity: 1, transform: "translateY(-14%) scale(1.18) rotate(4deg)", offset: 0.6 },
        { opacity: 1, transform: "translateY(0) scale(1) rotate(0)" }
      ], { duration: 520, delay: i * 42, easing: "cubic-bezier(.3,1.5,.5,1)", fill: "forwards" });
    });
    built = true;
  }

  function confetti() {
    for (var i = 0; i < 70; i++) {
      var b = el("div", "qmw-bit");
      b.style.background = COLOURS[i % COLOURS.length];
      if (i % 3 === 0) { b.style.width = "8px"; b.style.height = "8px"; b.style.borderRadius = "50%"; }
      root.appendChild(b);
      var a = Math.random() * Math.PI * 2, d = 26 + Math.random() * 34;
      var x = Math.cos(a) * d, y = Math.sin(a) * d * 0.75 - 12, spin = (Math.random() - 0.5) * 1080;
      play(b, [
        { transform: "translate(-50%,-50%) rotate(0) scale(.4)", opacity: 1 },
        { transform: "translate(calc(-50% + " + x + "vw), calc(-50% + " + y + "vh)) rotate(" + spin / 2 + "deg) scale(1)", opacity: 1, offset: 0.35 },
        { transform: "translate(calc(-50% + " + x * 1.15 + "vw), calc(-50% + " + (y + 70) + "vh)) rotate(" + spin + "deg) scale(.9)", opacity: 0 }
      ], { duration: 2200 + Math.random() * 1200, delay: Math.random() * 160, easing: "cubic-bezier(.15,.7,.35,1)", fill: "forwards" });
    }
  }

  function leave() {
    if (gone) return;
    gone = true;
    document.removeEventListener("keydown", onKey);
    if (actx) {
      try { out.gain.setTargetAtTime(0, actx.currentTime, 0.12); } catch (e) {}
      setTimeout(function () { try { actx.close(); } catch (e) {} }, 900);
    }
    var done = function () { root.remove(); style.remove(); };
    var fade = play(root, [{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(1.06)" }], { duration: calm ? 300 : 480, easing: "ease-in", fill: "forwards" });
    if (fade) fade.onfinish = done; else done();
  }

  // "asking" until we know about sound, "waiting" for a tap, then "showing".
  var phase = "asking", waitTimer = 0;
  function press() {
    if (phase === "showing") return leave();
    if (phase === "waiting") canSound(show);
  }
  function onKey(e) {
    if (/^(Shift|Control|Alt|Meta|Tab)$/.test(e.key)) return;
    if (e.key === "Escape") return leave();
    if (phase === "waiting" && e.target === open) return; // the button's own click does it
    press();
  }

  function wait() {
    phase = "waiting";
    msg.style.display = sub.style.display = "none"; // room for the button on a short screen
    root.insertBefore(open, skip);
    skip.textContent = "Skip";
    if (calm) { card.style.opacity = 1; card.style.transform = "none"; }
    else {
      play(card, [{ opacity: 0, transform: "scale(.5)" }, { opacity: 1, transform: "scale(1)" }], { duration: 420, easing: "ease-out", fill: "forwards" });
      open.style.animation = "qmw-pulse 1.1s ease-in-out infinite";
    }
    waitTimer = setTimeout(leave, 7000);
  }

  function show(loud) {
    if (gone || phase === "showing") return;
    phase = "showing";
    clearTimeout(waitTimer);
    open.remove();
    msg.style.display = sub.style.display = "";
    skip.textContent = "Tap to skip";
    if (loud) try { score(actx, out, actx.currentTime + 0.03, line().length); } catch (e) {}
    if (calm) {
      card.style.opacity = 1; card.style.transform = "none"; sub.style.opacity = 1; words();
      setTimeout(leave, loud ? 4000 : 2200);
      return;
    }
    play(card, [
      { opacity: 0, transform: "scale(.2) rotate(-8deg)" },
      { opacity: 1, transform: "scale(1.08) rotate(2deg)", offset: 0.55 },
      { opacity: 1, transform: "scale(.97) rotate(-.5deg)", offset: 0.78 },
      { opacity: 1, transform: "scale(1) rotate(0)" }
    ], { duration: 820, easing: "cubic-bezier(.25,1.2,.5,1)", fill: "forwards" }).onfinish = function () {
      if (!gone) card.style.animation = "qmw-float 3s ease-in-out infinite";
    };
    setTimeout(confetti, 380);
    play(shine, [{ backgroundPosition: "150% 0" }, { backgroundPosition: "-60% 0" }], { duration: 1100, delay: 650, easing: "ease-in-out", fill: "forwards" });
    setTimeout(words, 1000);
    play(sub, [{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "translateY(0)" }], { duration: 500, delay: 1950, easing: "ease-out", fill: "forwards" });
    setTimeout(leave, 4200);
  }

  function start() {
    document.head.appendChild(style);
    document.body.appendChild(root);
    root.addEventListener("click", press);
    skip.addEventListener("click", function (e) { e.stopPropagation(); leave(); });
    document.addEventListener("keydown", onKey);
    canSound(function (ok) {
      if (gone) return;
      if (ok || !audio()) show(ok); else wait();
    });
  }

  window.QMWelcome = {
    // Called once /api/me answers: greets the person by name, if the line has not started yet.
    name: function (n) { if (n && !built) name = n; },
    score: score
  };
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();
