/* Quizzmass welcome: the logo pops in, a gloss runs across the balloon
   letters, confetti bursts and a welcome line springs in letter by letter.
   About four seconds, once per browser session (add ?intro to
   the address to see it again). A tap or a key skips it. */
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
  root.appendChild(card); root.appendChild(msg); root.appendChild(sub); root.appendChild(skip);

  function words() {
    msg.textContent = "";
    var text = name ? "Welcome, " + name + "!" : "Welcome to Quizzmass!";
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
    var done = function () { root.remove(); style.remove(); };
    var out = play(root, [{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(1.06)" }], { duration: calm ? 300 : 480, easing: "ease-in", fill: "forwards" });
    if (out) out.onfinish = done; else done();
  }

  function start() {
    document.head.appendChild(style);
    document.body.appendChild(root);
    root.addEventListener("click", leave);
    document.addEventListener("keydown", leave, { once: true });
    if (calm) {
      card.style.opacity = 1; card.style.transform = "none"; sub.style.opacity = 1; words();
      setTimeout(leave, 2200);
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

  window.QMWelcome = {
    // Called once /api/me answers: greets the person by name, if the line has not started yet.
    name: function (n) { if (n && !built) name = n; }
  };
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();
