/* Background music for the telly. The tunes are standard MIDI files in
   /music/, written for Quizzmass (see tools/make-music.js), and a browser
   cannot play a MIDI file by itself, so this reads them and plays the notes
   on a small band made in the browser: no sound files and nothing to
   license. Loaded by the host screen only; phones stay silent. */
(function () {
  "use strict";

  /* ---------- reading a MIDI file ---------- */
  // Returns { notes: [{ t, len, ch, note, vel, program }], seconds, title }.
  function parse(buffer) {
    var d = new Uint8Array(buffer), pos = 0;
    function u32() { var v = (d[pos] << 24 | d[pos + 1] << 16 | d[pos + 2] << 8 | d[pos + 3]) >>> 0; pos += 4; return v; }
    function u16() { var v = d[pos] << 8 | d[pos + 1]; pos += 2; return v; }
    function tag() { var s = String.fromCharCode(d[pos], d[pos + 1], d[pos + 2], d[pos + 3]); pos += 4; return s; }
    function varlen() { var v = 0, b; do { b = d[pos++]; v = (v << 7) | (b & 127); } while (b & 128); return v; }
    if (tag() !== "MThd") throw new Error("Not a MIDI file");
    var headLen = u32(), headEnd = pos + headLen;
    u16();
    var count = u16(), division = u16();
    if (division & 0x8000) throw new Error("Timecode MIDI files are not supported");
    pos = headEnd;
    var tempos = [], raw = [], title = "", lastTick = 0;
    for (var n = 0; n < count && pos < d.length; n++) {
      if (tag() !== "MTrk") throw new Error("Bad MIDI track");
      var len = u32(), end = pos + len, tick = 0, status = 0, program = {}, open = {};
      while (pos < end) {
        tick += varlen();
        var b = d[pos];
        if (b === 0xff) {
          var type = d[pos + 1];
          pos += 2;
          var l = varlen();
          if (type === 0x51 && l === 3) tempos.push({ tick: tick, us: d[pos] << 16 | d[pos + 1] << 8 | d[pos + 2] });
          else if (type === 0x03 && n === 0 && !title) title = new TextDecoder().decode(d.subarray(pos, pos + l));
          pos += l;
        } else if (b === 0xf0 || b === 0xf7) {
          pos += 1;
          pos += varlen();
        } else {
          if (b & 0x80) { status = b; pos += 1; }
          var kind = status & 0xf0, ch = status & 0x0f, a = d[pos], v = d[pos + 1];
          pos += kind === 0xc0 || kind === 0xd0 ? 1 : 2;
          var key = ch + ":" + a;
          if (kind === 0x90 && v > 0) {
            // The same note struck again before it was let go: the first one ends here.
            if (open[key]) { open[key].off = tick; raw.push(open[key]); }
            open[key] = { tick: tick, ch: ch, note: a, vel: v, program: program[ch] || 0 };
          } else if (kind === 0x80 || kind === 0x90) {
            if (open[key]) { open[key].off = tick; raw.push(open[key]); delete open[key]; }
          } else if (kind === 0xc0) program[ch] = a;
        }
        if (tick > lastTick) lastTick = tick;
      }
      pos = end;
    }
    if (!tempos.length || tempos[0].tick > 0) tempos.unshift({ tick: 0, us: 500000 });
    tempos.sort(function (x, y) { return x.tick - y.tick; });
    var at = 0;
    tempos.forEach(function (t, i) {
      t.at = at;
      if (tempos[i + 1]) at += (tempos[i + 1].tick - t.tick) * t.us / division / 1e6;
    });
    function seconds(tick) {
      var t = tempos[0];
      for (var i = 1; i < tempos.length && tempos[i].tick <= tick; i++) t = tempos[i];
      return t.at + (tick - t.tick) * t.us / division / 1e6;
    }
    var notes = raw.map(function (r) {
      var t = seconds(r.tick);
      return { t: t, len: Math.max(0.03, seconds(r.off) - t), ch: r.ch, note: r.note, vel: r.vel, program: r.program };
    }).sort(function (x, y) { return x.t - y.t; });
    return { notes: notes, seconds: seconds(lastTick), title: title };
  }

  /* ---------- the band ---------- */
  function hz(note) { return 440 * Math.pow(2, (note - 69) / 12); }
  var noiseFor = new WeakMap();
  function noise(ctx) {
    var buf = noiseFor.get(ctx);
    if (!buf) {
      buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      var data = buf.getChannelData(0), seed = 22222;
      for (var i = 0; i < data.length; i++) {
        seed = (seed * 16807) % 2147483647;
        data[i] = seed / 1073741823.5 - 1;
      }
      noiseFor.set(ctx, buf);
    }
    return buf;
  }
  // One oscillator with a shaped volume: up in `attack`, down to `hold` of the
  // peak over `decay`, then away after `len`.
  function osc(ctx, out, type, f, t, len, peak, o) {
    o = o || {};
    var node = ctx.createOscillator(), gain = ctx.createGain();
    var attack = o.attack || 0.005, release = o.release || 0.08;
    node.type = type;
    node.frequency.setValueAtTime(f, t);
    if (o.to) node.frequency.exponentialRampToValueAtTime(o.to, t + (o.sweep || len));
    if (o.vibrato) {
      var lfo = ctx.createOscillator(), depth = ctx.createGain();
      lfo.frequency.value = 5.2;
      depth.gain.setValueAtTime(0, t);
      depth.gain.linearRampToValueAtTime(f * 0.006, t + 0.35);
      lfo.connect(depth); depth.connect(node.frequency);
      lfo.start(t); lfo.stop(t + len + release + 0.05);
    }
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(peak, t + attack);
    if (o.ring) {
      // Struck: dies away in its own time, however long the note is written.
      gain.gain.setTargetAtTime(0.0001, t + attack, o.ring);
      len = Math.max(len, o.ring * 4);
    } else {
      gain.gain.setTargetAtTime(peak * (o.hold == null ? 0.6 : o.hold), t + attack, o.decay || 0.2);
      gain.gain.setTargetAtTime(0.0001, t + Math.max(attack, len), release / 3);
    }
    node.connect(gain);
    if (o.lowpass) {
      var lp = ctx.createBiquadFilter();
      lp.type = "lowpass"; lp.frequency.value = o.lowpass;
      gain.connect(lp); lp.connect(out);
    } else gain.connect(out);
    node.start(t);
    node.stop(t + len + release + 0.05);
  }
  function burst(ctx, out, t, len, peak, filter, f, q) {
    var src = ctx.createBufferSource(), gain = ctx.createGain(), bq = ctx.createBiquadFilter();
    src.buffer = noise(ctx); src.loop = true;
    bq.type = filter; bq.frequency.value = f; bq.Q.value = q || 0.7;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(peak, t + 0.003);
    gain.gain.setTargetAtTime(0.0001, t + 0.003, len / 3);
    src.connect(bq); bq.connect(gain); gain.connect(out);
    src.start(t, (t * 7.3) % 0.9);
    src.stop(t + len * 2 + 0.05);
  }
  function drum(ctx, out, n, t) {
    var v = n.vel / 127;
    switch (n.note) {
      case 35: case 36: osc(ctx, out, "sine", 130, t, 0.16, v * 0.9, { to: 46, sweep: 0.11, ring: 0.06 }); break;
      case 37: burst(ctx, out, t, 0.03, v * 0.5, "bandpass", 1900, 3); osc(ctx, out, "triangle", 820, t, 0.03, v * 0.25, { ring: 0.012 }); break;
      case 38: case 40: burst(ctx, out, t, 0.13, v * 0.45, "bandpass", 2600, 0.6); break;
      case 42: burst(ctx, out, t, 0.035, v * 0.32, "highpass", 7200); break;
      case 44: burst(ctx, out, t, 0.05, v * 0.28, "highpass", 6200); break;
      case 46: burst(ctx, out, t, 0.25, v * 0.28, "highpass", 6800); break;
      case 51: case 53: case 59: burst(ctx, out, t, 0.4, v * 0.2, "bandpass", 6400, 1.6); osc(ctx, out, "sine", 5100, t, 0.3, v * 0.03, { ring: 0.12 }); break;
      case 56: osc(ctx, out, "square", 545, t, 0.1, v * 0.12, { ring: 0.045, lowpass: 2400 }); osc(ctx, out, "square", 812, t, 0.1, v * 0.1, { ring: 0.045, lowpass: 2400 }); break;
      case 62: case 63: osc(ctx, out, "sine", 345, t, 0.12, v * 0.5, { to: 300, sweep: 0.08, ring: 0.05 }); break;
      case 64: osc(ctx, out, "sine", 232, t, 0.14, v * 0.55, { to: 200, sweep: 0.1, ring: 0.06 }); break;
      case 69: case 70: burst(ctx, out, t, 0.045, v * 0.26, "highpass", 5600); break;
      case 80: case 81: osc(ctx, out, "sine", 4186, t, 0.6, v * 0.14, { ring: 0.22 }); osc(ctx, out, "sine", 6270, t, 0.4, v * 0.06, { ring: 0.15 }); break;
      case 83: burst(ctx, out, t, 0.11, v * 0.3, "bandpass", 7600, 5); burst(ctx, out, t + 0.012, 0.06, v * 0.18, "bandpass", 9800, 6); break;
      default: burst(ctx, out, t, 0.05, v * 0.2, "highpass", 5000);
    }
  }
  // A pitched note, by its General MIDI family.
  function voice(ctx, out, n, t) {
    var f = hz(n.note), v = n.vel / 127, p = n.program, len = n.len;
    if (p >= 8 && p <= 15) {
      // Struck metal and wood: celesta rings short and bright, vibes long, marimba dry.
      var ring = p === 8 || p === 9 || p === 10 ? 0.28 : p === 12 || p === 13 ? 0.11 : 0.5;
      osc(ctx, out, "sine", f, t, len, v * 0.34, { attack: 0.003, ring: ring });
      osc(ctx, out, "sine", f * (p === 12 || p === 13 ? 4 : 3), t, len, v * 0.07, { attack: 0.002, ring: ring / 4 });
      if (p === 11) osc(ctx, out, "sine", f * 2, t, len, v * 0.05, { ring: 0.3 });
    } else if (p >= 24 && p <= 31) {
      osc(ctx, out, "triangle", f, t, len, v * 0.32, { attack: 0.003, ring: 0.3, lowpass: 2600 });
      osc(ctx, out, "sine", f * 2, t, len, v * 0.08, { attack: 0.003, ring: 0.12 });
    } else if (p >= 32 && p <= 39) {
      osc(ctx, out, "sine", f, t, len, v * 0.55, { attack: 0.008, hold: 0.55, decay: 0.25, release: 0.07 });
      osc(ctx, out, "triangle", f, t, len, v * 0.16, { attack: 0.008, hold: 0.3, decay: 0.15, release: 0.07, lowpass: 900 });
    } else if ((p >= 40 && p <= 55) || (p >= 88 && p <= 95)) {
      osc(ctx, out, "sawtooth", f * 1.003, t, len, v * 0.09, { attack: 0.3, hold: 0.9, release: 0.5, lowpass: 1400 });
      osc(ctx, out, "sawtooth", f * 0.997, t, len, v * 0.09, { attack: 0.3, hold: 0.9, release: 0.5, lowpass: 1400 });
    } else if (p >= 72 && p <= 79) {
      osc(ctx, out, "sine", f, t, len, v * 0.3, { attack: 0.045, hold: 0.85, release: 0.12, vibrato: true });
      osc(ctx, out, "triangle", f, t, len, v * 0.08, { attack: 0.06, hold: 0.7, release: 0.12, lowpass: 3000 });
    } else {
      // Pianos, and anything else: a soft electric piano.
      osc(ctx, out, "sine", f, t, len, v * 0.26, { attack: 0.004, hold: 0.35, decay: 0.5, release: 0.18 });
      osc(ctx, out, "triangle", f, t, len, v * 0.07, { attack: 0.004, hold: 0.2, decay: 0.3, release: 0.18, lowpass: 2000 });
      osc(ctx, out, "sine", f * 4, t, len, v * 0.03, { attack: 0.002, ring: 0.06 });
    }
  }
  function sound(ctx, out, n, t) {
    if (n.ch === 9) drum(ctx, out, n, t);
    else voice(ctx, out, n, t);
  }
  // The band plays into this: a little squeeze so loud moments do not crackle.
  function desk(ctx, to) {
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.01; comp.release.value = 0.2;
    comp.connect(to);
    return comp;
  }

  /* ---------- the player ---------- */
  var actx = null, master = null, room = null;   // room: this tune's own volume knob, so it can be faded and dropped
  var list = [], order = [], place = -1, tune = null;
  var wanted = false, level = 1, volume = 0.5, timer = null, startedAt = 0, offset = 0, next = 0;
  var onChange = function () {}, loading = null, failed = "";
  var AHEAD = 0.9, TICK = 250;
  var HEADROOM = 0.7;   // the band's own level, so the slider at full does not distort

  function context() {
    if (!actx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      actx = new AC();
      master = actx.createGain();
      master.gain.value = volume * level;
      master.connect(actx.destination);
    }
    return actx;
  }
  function tell() {
    onChange({
      playing: wanted && level > 0 && !!tune && !!actx && actx.state === "running",
      blocked: wanted && !!actx && actx.state !== "running",
      title: tune ? tune.title : "", failed: failed, tracks: list.length
    });
  }
  function load() {
    if (!loading) {
      loading = fetch("/music/tracks.json").then(function (r) {
        if (!r.ok) throw new Error("no list");
        return r.json();
      }).then(function (data) {
        list = (data.tracks || []).slice();
        return list;
      }).catch(function () { failed = "The music could not be loaded."; loading = null; list = []; return list; });
    }
    return loading;
  }
  // A fresh running order: every tune once, never the same one twice running.
  function shuffle(avoid) {
    order = list.map(function (x, i) { return i; });
    for (var i = order.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), swap = order[i];
      order[i] = order[j]; order[j] = swap;
    }
    if (order.length > 1 && order[0] === avoid) { order.push(order.shift()); }
    place = 0;
  }
  function fetchTune(index) {
    var entry = list[index];
    if (entry.song) return Promise.resolve(entry.song);
    return fetch("/music/" + entry.file).then(function (r) {
      if (!r.ok) throw new Error("missing");
      return r.arrayBuffer();
    }).then(function (buf) {
      entry.song = parse(buf);
      entry.song.title = entry.title || entry.song.title;
      return entry.song;
    });
  }
  function hush() {
    if (timer) { clearInterval(timer); timer = null; }
    if (room && actx) {
      var old = room;
      try {
        old.gain.setTargetAtTime(0.0001, actx.currentTime, 0.08);
        setTimeout(function () { try { old.disconnect(); } catch (e) {} }, 700);
      } catch (e) {}
    }
    room = null;
  }
  function pump() {
    if (!tune || !room) return;
    var now = actx.currentTime - startedAt + offset;
    while (next < tune.notes.length && tune.notes[next].t < now + AHEAD) {
      var n = tune.notes[next++];
      if (n.t >= now - 0.05) sound(actx, room, n, startedAt + n.t - offset);
    }
    if (now > tune.seconds + 1.2) advance();
  }
  function begin(from) {
    hush();
    if (!tune || !wanted || level <= 0) { tell(); return; }
    var a = context();
    if (!a) { failed = "This browser would not play audio."; tell(); return; }
    if (a.state !== "running") { a.resume().then(function () { if (a.state === "running") begin(from); else tell(); }, tell); tell(); return; }
    room = a.createGain();
    room.gain.setValueAtTime(0.0001, a.currentTime);
    room.gain.linearRampToValueAtTime(HEADROOM, a.currentTime + 0.4);
    room.connect(desk(a, master));
    offset = from || 0;
    startedAt = a.currentTime + 0.12;
    next = 0;
    while (next < tune.notes.length && tune.notes[next].t < offset) next++;
    timer = setInterval(pump, TICK);
    pump();
    tell();
  }
  function advance() {
    if (!list.length) return;
    var last = order[place];
    place += 1;
    if (place >= order.length || place < 0) shuffle(last);
    // The last of this order: line up another now, so there is always a next one to show.
    if (place === order.length - 1) { var done = order, at = place; shuffle(order[at]); order = done.concat(order); place = at; }
    var index = order[place];
    hush();
    tune = null;
    fetchTune(index).then(function (song) {
      if (order[place] !== index) return;
      tune = song;
      failed = "";
      begin(0);
    }).catch(function () { failed = "A tune could not be loaded."; tell(); });
  }
  function settle() {
    if (!wanted || level <= 0) {
      // Remember where the tune had got to, so it carries on from there.
      if (room && tune) offset = Math.max(0, actx.currentTime - startedAt + offset);
      hush();
      tell();
      return;
    }
    if (master) master.gain.setTargetAtTime(volume * level, actx.currentTime, 0.25);
    if (room) { tell(); return; }
    load().then(function () {
      if (!wanted || level <= 0 || room) return;
      if (tune) begin(offset);
      else advance();
    });
  }

  // A page may not make a sound until someone has clicked or pressed a key.
  ["pointerdown", "pointerup", "touchend", "click", "keydown"].forEach(function (name) {
    window.addEventListener(name, function () {
      if (wanted && actx && actx.state !== "running") actx.resume().then(settle, function () {});
      else if (wanted && !actx) settle();
    }, true);
  });

  /* ---------- for the tests: play a tune into a buffer and measure it ---------- */
  function measure(file, seconds) {
    return fetch("/music/" + file).then(function (r) { return r.arrayBuffer(); }).then(function (buf) {
      var song = parse(buf), rate = 22050;
      var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      var off = new OAC(1, Math.floor(rate * seconds), rate);
      var out = off.createGain();
      out.gain.value = HEADROOM;   // as loud as it gets: the slider at full, between rounds
      out.connect(off.destination);
      var bus = desk(off, out), played = 0;
      song.notes.forEach(function (n) { if (n.t < seconds) { sound(off, bus, n, n.t + 0.05); played++; } });
      return off.startRendering().then(function (audio) {
        var d = audio.getChannelData(0), peak = 0, sum = 0, quiet = 0, run = 0, longest = 0;
        for (var i = 0; i < d.length; i++) {
          var x = Math.abs(d[i]);
          if (x > peak) peak = x;
          sum += x * x;
          if (x < 0.002) { run++; if (run > longest) longest = run; } else run = 0;
          if (x !== x) quiet = -1;
        }
        return { notes: song.notes.length, played: played, seconds: song.seconds, peak: peak,
          rms: Math.sqrt(sum / d.length), longestSilence: longest / rate, broken: quiet === -1 };
      });
    });
  }

  window.QMMuzak = {
    parse: parse,
    measure: measure,
    // on: whether music is wanted at all. loudness: 0 to hush it for now, up to 1.
    set: function (on, loudness) {
      wanted = !!on;
      level = Math.max(0, Math.min(1, loudness == null ? 1 : loudness));
      settle();
    },
    volume: function (v) {
      if (v == null) return volume;
      volume = Math.max(0, Math.min(1, v));
      if (master) master.gain.setTargetAtTime(volume * level, actx.currentTime, 0.1);
      return volume;
    },
    skip: function () { if (wanted && level > 0) load().then(advance); },
    title: function () { return tune ? tune.title : ""; },
    nextTitle: function () { var e = list[order[place + 1]]; return (e && e.title) || ""; },
    state: function () {
      return {
        wanted: wanted, level: level, volume: volume, title: tune ? tune.title : "",
        sounding: !!room && !!actx && actx.state === "running",
        at: room && actx ? actx.currentTime - startedAt + offset : offset
      };
    },
    onChange: function (fn) { onChange = fn || function () {}; }
  };
}());
