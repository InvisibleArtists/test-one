/* Small helpers shared by the Quizmass pages. */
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
      img.alt = "Code to open Quizmass on your phone";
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
        }).catch(function () { state.textContent = "Could not reach Quizmass."; });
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
