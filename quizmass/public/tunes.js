/* Melodies for the tune round, synthesised in the browser so the quiz
   needs no audio files and no internet. Loaded by the host screen only:
   phones are buzzers and stay silent. */
(function () {
  "use strict";
  var SEMI = { C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, "A#": 10, B: 11 };
  var actx = null, voices = [], playing = false, onChange = function () {};

  function freq(note) {
    var m = /^([A-G]#?)(\d)$/.exec(note);
    if (!m) return 0;
    var midi = SEMI[m[1]] + (Number(m[2]) + 1) * 12;
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function stop() {
    playing = false;
    voices.forEach(function (v) {
      try {
        if (typeof v === "number") clearTimeout(v);
        else if (v.stop) v.stop();
        else if (v.disconnect) v.disconnect();
      } catch (e) {}
    });
    voices = [];
    onChange(false);
  }

  function play(tune) {
    if (!tune || !tune.notes) return false;
    try {
      if (!actx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        actx = new AC();
      }
      if (actx.state === "suspended") actx.resume();
    } catch (e) { return false; }

    stop();
    playing = true;
    onChange(true);

    var beat = 60 / (tune.tempo || 100);
    var t = actx.currentTime + 0.08;
    var master = actx.createGain();
    master.gain.value = 0.9;
    master.connect(actx.destination);
    voices.push(master);

    tune.notes.forEach(function (pair) {
      var dur = pair[1] * beat;
      if (pair[0] !== "r") {
        var f = freq(pair[0]);
        // Two detuned voices plus a hint of the octave: enough of a piano to guess by.
        [[1, 0.5, "triangle"], [1, 0.22, "sine"], [2, 0.07, "sine"]].forEach(function (layer) {
          var osc = actx.createOscillator();
          var gain = actx.createGain();
          osc.type = layer[2];
          osc.frequency.value = f * layer[0];
          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.exponentialRampToValueAtTime(layer[1], t + 0.012);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.12, dur * 0.95));
          osc.connect(gain); gain.connect(master);
          osc.start(t);
          osc.stop(t + dur + 0.1);
          voices.push(osc);
        });
      }
      t += dur;
    });

    voices.push(setTimeout(function () {
      playing = false;
      onChange(false);
    }, (t - actx.currentTime) * 1000));
    return true;
  }

  window.Tunes = {
    play: play,
    stop: stop,
    isPlaying: function () { return playing; },
    onChange: function (fn) { onChange = fn || function () {}; }
  };
}());
