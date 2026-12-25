/* Little game-show noises for the telly, made in the browser so there are
   no sound files to load: a ding when an answer turns over, a rude buzz for
   a strike, a blip when a phone buzzes in, and a flourish when a board is
   won. Phones stay silent. */
(function () {
  "use strict";
  var actx = null;
  function ctx() {
    try {
      if (!actx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        actx = new AC();
      }
      if (actx.state === "suspended") actx.resume();
      return actx;
    } catch (e) { return null; }
  }
  // One note: a frequency (or a slide between two), a wave shape, when, how long, how loud.
  function tone(from, to, type, at, dur, vol) {
    var a = ctx();
    if (!a) return;
    var t = a.currentTime + at;
    var osc = a.createOscillator(), gain = a.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    if (to !== from) osc.frequency.linearRampToValueAtTime(to, t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(a.destination);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }
  // A blast that stays at full volume and stops dead, like a buzzer held down.
  function blast(freq, type, at, dur, vol) {
    var a = ctx();
    if (!a) return;
    var t = a.currentTime + at;
    var osc = a.createOscillator(), gain = a.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.008);
    gain.gain.setValueAtTime(vol, t + dur - 0.03);
    gain.gain.linearRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(a.destination);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }
  // The wrong-answer buzzer: "eh-ehh". Two harsh low blasts, the notes a shade
  // apart so that they grate against each other.
  function wrongBuzzer() {
    [[0, 0.26], [0.36, 0.8]].forEach(function (part) {
      blast(117, "sawtooth", part[0], part[1], 0.3);
      blast(124, "square", part[0], part[1], 0.2);
      blast(58.5, "square", part[0], part[1], 0.22);
    });
  }
  window.QMSfx = {
    ding: function () { tone(1319, 1319, "sine", 0, 0.9, 0.5); tone(2637, 2637, "sine", 0, 0.6, 0.18); },
    strike: wrongBuzzer,
    buzz: function () { tone(520, 520, "square", 0, 0.16, 0.3); tone(780, 780, "square", 0.16, 0.22, 0.3); },
    win: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, f, "triangle", i * 0.13, i === 3 ? 0.8 : 0.22, 0.4); }); }
  };
}());
