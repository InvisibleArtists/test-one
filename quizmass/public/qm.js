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
    possessive: function (name) { return name + (/s$/i.test(name) ? "’" : "’s"); }
  };
}());
