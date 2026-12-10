/* Small helpers shared by the Quizzmass pages. */
(function () {
  "use strict";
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
    // "Who are you?": one button for each name nobody has used yet. Tapping
    // one asks first, because each name only works once.
    namePicker: function (names, organiser, done) {
      var QM = window.QM, node = QM.node;
      var box = node("div", "names");
      function list(problem) {
        box.textContent = "";
        if (problem) { var p = node("p", "notice", problem); p.setAttribute("role", "alert"); box.appendChild(p); }
        names.forEach(function (person) {
          var b = node("button", "btn namebtn", person.name);
          b.type = "button";
          b.addEventListener("click", function () { ask(person); });
          box.appendChild(b);
        });
      }
      function ask(person) {
        box.textContent = "";
        box.appendChild(node("p", "nameask", "Are you " + person.name + "?"));
        box.appendChild(node("p", "muted small", "Only tap your own name. It works once, and it shows " + QM.possessive(person.name) + " Secret Santa."));
        var yes = node("button", "btn btn-primary", "Yes, I’m " + person.name);
        yes.type = "button";
        var no = node("button", "btn", "No, go back");
        no.type = "button";
        no.addEventListener("click", function () { list(); });
        yes.addEventListener("click", function () {
          yes.disabled = true; no.disabled = true;
          QM.api("POST", "/api/iam", { id: person.id }).then(function (r) {
            if (r.ok) return done(r.d.you);
            if (r.status === 409) names = names.filter(function (n) { return n.id !== person.id; });
            list(r.d.error || "That did not work.");
          }).catch(function () { list("Could not reach Quizzmass. Try again in a moment."); });
        });
        box.appendChild(yes); box.appendChild(no);
        yes.focus();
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
      var timer = null;
      function shut() { clearTimeout(timer); sheet.remove(); document.removeEventListener("keydown", onKey); }
      function onKey(e) { if (e.key === "Escape") shut(); }
      function fresh() {
        QM.api("POST", "/api/handoff", { to: to }).then(function (r) {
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
