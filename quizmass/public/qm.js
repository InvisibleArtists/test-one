/* Small helpers shared by the Quizzmass pages. */
(function () {
  "use strict";
  // A long press on a button or link opens Android's menu for copying or
  // sharing it. On a touch screen these are only for pressing.
  document.addEventListener("contextmenu", function (e) {
    if (!window.matchMedia || !window.matchMedia("(pointer: coarse)").matches) return;
    var t = e.target;
    if (t && t.closest && t.closest("button, a, label, [role='button']")) e.preventDefault();
  });
  window.QM = {
    el: function (id) { return document.getElementById(id); },
    node: function (tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    },
    // Resolves to {ok, status, d}; never rejects for an HTTP error.
    api: function (method, path, body) {
      var opts = { method: method, headers: {} };
      if (body !== undefined) { opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(body); }
      return fetch(path, opts).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, d: d }; });
      });
    },
    // "Ann", "Ann and Bob", "Ann, Bob and Cy"
    list: function (names) {
      return names.length < 2 ? names.join("") : names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
    },
    possessive: function (name) { return name + (/s$/i.test(name) ? "’" : "’s"); },
    // A box for the organiser's PIN and a button. `choose` is true when the
    // PIN is being chosen (shown as typed) and false when it is being asked
    // for (hidden, as the screen may be the telly). done(pin, fail) is called
    // with the digits; call fail(text) to show what went wrong.
    pinForm: function (label, buttonText, choose, done) {
      var node = window.QM.node;
      var form = node("form", "pinform");
      form.noValidate = true;
      var field = node("div", "field");
      var id = "pin-" + Math.random().toString(36).slice(2, 8);
      var lab = node("label", "", label);
      lab.htmlFor = id;
      var input = node("input");
      input.id = id;
      input.type = choose ? "text" : "password";
      input.inputMode = "numeric";
      input.maxLength = 8;
      input.autocomplete = choose ? "off" : "current-password";
      input.placeholder = choose ? "4 to 8 digits" : "Your PIN";
      var problem = node("p", "notice hidden");
      problem.setAttribute("role", "alert");
      var go = node("button", "btn btn-primary", buttonText);
      go.type = "submit";
      function fail(text) { problem.textContent = text; problem.classList.remove("hidden"); go.disabled = false; input.focus(); }
      input.addEventListener("input", function () { input.value = input.value.replace(/\D/g, ""); });
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var pin = input.value.trim();
        if (!/^\d{4,8}$/.test(pin)) return fail(choose ? "Choose a PIN of 4 to 8 digits." : "Type your PIN: 4 to 8 digits.");
        problem.classList.add("hidden");
        go.disabled = true;
        done(pin, fail);
      });
      field.appendChild(lab); field.appendChild(input);
      form.appendChild(field); form.appendChild(problem); form.appendChild(go);
      return form;
    },
    // "2026-12-24" as "Thursday 24 December".
    niceDate: function (iso, short) {
      var d = new Date(iso + "T12:00:00Z");
      return d.toLocaleDateString("en-GB", short
        ? { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }
        : { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
    },
    // "Isla and Autumn", "Isla, Autumn and Rachel".
    list: function (names) {
      return names.length < 2 ? names.join("") : names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
    },
    // "Who are you?": a button for each person. Tapping yours asks for your
    // PIN. The first time, the PIN you type becomes yours.
    namePicker: function (names, organiser, done) {
      var QM = window.QM, node = QM.node;
      var box = node("div", "names");
      function list(problem) {
        box.textContent = "";
        if (problem) { var p = node("p", "notice", problem); p.setAttribute("role", "alert"); box.appendChild(p); }
        var grid = node("div", "namegrid");
        names.forEach(function (person) {
          var b = node("button", "btn namebtn", person.name);
          b.type = "button";
          b.addEventListener("click", function () { ask(person); });
          grid.appendChild(b);
        });
        box.appendChild(grid);
      }
      function ask(person) {
        box.textContent = "";
        var first = !person.hasPin;
        box.appendChild(node("p", "nameask", "Hello " + person.name));
        box.appendChild(node("p", "muted small", first
          ? "First time? Choose a PIN you will remember. It is how you sign in from now on, on any phone, and it keeps your Secret Santa yours."
          : "Type your PIN and you are in."));
        var form = QM.pinForm(first ? "Choose a PIN" : QM.possessive(person.name) + " PIN", first ? "I’m " + person.name + ": sign me in" : "Sign in", first, function (pin, fail) {
          QM.api("POST", "/api/iam", { id: person.id, pin: pin }).then(function (r) {
            if (r.ok) return done(r.d.you);
            // Somebody chose a PIN for this name a moment ago: ask for it.
            if (r.d.hasPin && first) { person.hasPin = true; ask(person); box.insertBefore(node("p", "notice", r.d.error || ""), box.children[2]); return; }
            fail(r.d.error || "That did not work.");
          }).catch(function () { fail("Could not reach Quizzmass. Try again in a moment."); });
        });
        box.appendChild(form);
        if (!first && !person.organiser) box.appendChild(node("p", "muted small", "Forgotten it? Ask " + organiser + " to reset it for you."));
        var no = node("button", "linkbtn", "Not " + person.name + "? Go back");
        no.type = "button";
        no.addEventListener("click", function () { list(); });
        box.appendChild(no);
        var input = form.querySelector("input");
        if (input) input.focus();
      }
      list();
      return box;
    },
    // "Open on my phone": shows a QR code that signs a phone in as you and
    // opens the page named in `to`. The code lasts a few minutes.
    phone: function (to, name) {
      var QM = window.QM, node = QM.node;
      var old = document.getElementById("phone-sheet");
      if (old) old.remove();
      var sheet = node("div", "sheet");
      sheet.id = "phone-sheet";
      sheet.setAttribute("role", "dialog");
      sheet.setAttribute("aria-modal", "true");
      sheet.setAttribute("aria-label", "Open on your phone");
      var card = node("div", "card sheetcard");
      var state = node("p", "muted small", "Getting a code…");
      var img = node("img", "sheetqr");
      img.alt = "Code to open Quizzmass on your phone";
      var close = node("button", "btn", "Done");
      close.type = "button";
      var timer = null, open = true;
      function shut() { open = false; clearTimeout(timer); sheet.remove(); document.removeEventListener("keydown", onKey); }
      function onKey(e) { if (e.key === "Escape") shut(); }
      function fresh() {
        QM.api("POST", "/api/handoff", { to: to }).then(function (r) {
          if (!open) return;   // closed while the code was on its way
          if (!r.ok) { state.textContent = r.d.error || "Could not get a code."; return; }
          img.src = "/api/handoff/" + r.d.code + "/qr";
          state.textContent = "The code changes every few minutes, so it is safe to leave up.";
          timer = setTimeout(fresh, Math.max(30000, r.d.expiresIn - 30000));
        }).catch(function () { state.textContent = "Could not reach Quizzmass."; });
      }
      close.addEventListener("click", shut);
      sheet.addEventListener("click", function (e) { if (e.target === sheet) shut(); });
      document.addEventListener("keydown", onKey);
      card.appendChild(node("h2", "", "Open on your phone"));
      card.appendChild(node("p", "", "Point your phone’s camera at this and tap the link. Your phone is signed in" + (name ? " as " + name : "") + " and opens this page."));
      card.appendChild(img);
      card.appendChild(state);
      card.appendChild(node("p", "muted small", "Only scan your own screen: whoever scans this is signed in as you."));
      card.appendChild(close);
      sheet.appendChild(card);
      document.body.appendChild(sheet);
      close.focus();
      fresh();
    }
  };
}());
