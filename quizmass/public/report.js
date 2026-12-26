/* Quizzmass: one player's game, answer by answer, and a picture of it to share.
 *
 *   QMReport.panel(report)          the breakdown: totals, then a drop-down for each round
 *   QMReport.share(card)            buttons: share, save the picture, save a PDF
 *
 * A card is { name, rank, of, score, report, title }. The picture is drawn on a
 * canvas here in the browser; nothing is uploaded anywhere.
 */
(function () {
  function node(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function secs(ms) { return ms == null ? "–" : (Math.round(ms / 100) / 10).toFixed(1) + "s"; }
  function ordinal(n) {
    if (!n) return "";
    var s = ["th", "st", "nd", "rd"], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }
  function tile(big, small) {
    var t = node("div", "rptile");
    t.appendChild(node("b", "", big));
    t.appendChild(node("span", "", small));
    return t;
  }

  // Drop-downs stay as they were left when the page redraws itself.
  var opened = {};
  function keep(details, key) {
    if (!key) return details;
    if (opened[key]) details.open = true;
    details.addEventListener("toggle", function () { opened[key] = details.open; });
    return details;
  }
  function panel(report, id) {
    var box = node("div", "report");
    if (!report || !report.asked) {
      box.appendChild(node("p", "muted small", "Nothing to break down: no questions were answered in this game."));
      return box;
    }
    var tiles = box.appendChild(node("div", "rptiles"));
    tiles.appendChild(tile(report.right + " of " + report.asked, "right"));
    tiles.appendChild(tile(secs(report.avgMs), "average answer"));
    tiles.appendChild(tile(secs(report.fastestMs), "fastest right answer"));
    if (report.best) box.appendChild(node("p", "muted small", "Best round: " + report.best + "."));
    report.rounds.forEach(function (r, ri) {
      var d = keep(box.appendChild(node("details", "rpround")), id && id + ":r" + ri);
      var sum = d.appendChild(node("summary", ""));
      sum.appendChild(node("span", "rpname", r.name));
      sum.appendChild(node("span", "rpsum", r.right + "/" + r.of + " · " + secs(r.avgMs) + " · " + (r.points < 0 ? "−" + Math.abs(r.points) : r.points).toLocaleString("en-GB")));
      r.answers.forEach(function (a, i) {
        var one = keep(d.appendChild(node("details", "rpanswer " + (a.right ? "ok" : a.missed ? "miss" : "no"))), id && id + ":r" + ri + "a" + i);
        var s2 = one.appendChild(node("summary", ""));
        s2.appendChild(node("span", "rpmark", a.right ? "✓" : a.missed ? "–" : "✗"));
        s2.appendChild(node("span", "rpq", (i + 1) + ". " + a.q));
        s2.appendChild(node("span", "rppts", (a.points > 0 ? "+" : a.points < 0 ? "−" : "") + Math.abs(a.points)));
        var more = one.appendChild(node("div", "rpmore"));
        more.appendChild(node("p", "", a.missed ? "No answer." : a.said ? "Answered: " + a.said : a.right ? "Right." : "No points."));
        if (a.answer && a.answer !== a.said) more.appendChild(node("p", "", "The answer: " + a.answer));
        if (a.ms != null) more.appendChild(node("p", "", "Time: " + secs(a.ms)));
      });
    });
    return box;
  }

  /* ---- the picture ---- */
  function loadLogo() {
    return new Promise(function (done) {
      var img = new Image();
      img.onload = function () { done(img); };
      img.onerror = function () { done(null); };
      img.src = "/logo-round.webp";
    });
  }
  function fit(ctx, text, max, size, family, weight) {
    do { ctx.font = (weight || "700") + " " + size + "px " + family; size -= 4; } while (ctx.measureText(text).width > max && size > 24);
  }
  function draw(card) {
    var fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    return Promise.all([loadLogo(), fontsReady]).then(function (got) {
      var W = 1080, H = 1350, c = document.createElement("canvas");
      c.width = W; c.height = H;
      var x = c.getContext("2d"), css = getComputedStyle(document.documentElement);
      var display = (css.getPropertyValue("--font-display") || "").trim() || "Georgia, serif";
      var body = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
      var g = x.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#d81e5b"); g.addColorStop(.55, "#ff7a3d"); g.addColorStop(1, "#ffd23f");
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      // The plum card, with two clipped corners.
      var m = 60, cut = 70;
      x.beginPath();
      x.moveTo(m + cut, m); x.lineTo(W - m, m); x.lineTo(W - m, H - m - cut); x.lineTo(W - m - cut, H - m); x.lineTo(m, H - m); x.lineTo(m, m + cut); x.closePath();
      x.fillStyle = "rgba(42, 11, 48, .93)"; x.fill();
      x.lineWidth = 8; x.strokeStyle = "#fff"; x.stroke();
      x.textAlign = "center"; x.textBaseline = "alphabetic";
      if (got[0]) x.drawImage(got[0], W / 2 - 130, 100, 260, 260);
      x.fillStyle = "#ffd23f"; x.font = "800 30px " + body;
      x.fillText((card.title || "QUIZZMASS").toUpperCase().split("").join(" "), W / 2, 420);
      x.fillStyle = "#fff"; fit(x, card.name, W - 240, 110, display, "700");
      x.fillText(card.name, W / 2, 540);
      x.fillStyle = "#ffd23f"; x.font = "700 150px " + display;
      x.fillText(Number(card.score || 0).toLocaleString("en-GB"), W / 2, 720);
      x.fillStyle = "#fff"; x.font = "700 40px " + body;
      x.fillText("points" + (card.rank ? " · " + ordinal(card.rank) + (card.of ? " of " + card.of : "") : ""), W / 2, 785);
      var r = card.report || {}, tiles = [[(r.right || 0) + "/" + (r.asked || 0), "right"], [secs(r.avgMs), "average answer"], [secs(r.fastestMs), "fastest"]];
      tiles.forEach(function (t, i) {
        var tw = 280, tx = 120 + i * (tw + 0), cx = tx + tw / 2;
        x.fillStyle = "rgba(255,255,255,.1)"; x.fillRect(tx + 8, 850, tw - 16, 190);
        x.fillStyle = "#19c9b0"; x.font = "700 68px " + display; x.fillText(t[0], cx, 945);
        x.fillStyle = "#fff"; x.font = "700 28px " + body; x.fillText(t[1], cx, 1000);
      });
      if (r.best) { x.fillStyle = "#fff"; fit(x, "Best round: " + r.best, W - 260, 40, body, "700"); x.fillText("Best round: " + r.best, W / 2, 1120); }
      x.fillStyle = "#ffd23f"; x.font = "800 36px " + body; x.fillText("quizzmass.com", W / 2, 1220);
      return c;
    });
  }
  function toBlob(canvas, type, q) {
    return new Promise(function (done) { canvas.toBlob(done, type, q); });
  }
  // A one-page PDF holding the picture: a JPEG needs no encoding of our own.
  function pdfOf(canvas) {
    var jpg = atob(canvas.toDataURL("image/jpeg", .92).split(",")[1]);
    var w = canvas.width, h = canvas.height, pw = 595, ph = Math.round(595 * h / w);
    var parts = [], offs = [], pos = 0;
    function push(s) { parts.push(s); pos += s.length; }
    function obj(n, text) { offs[n] = pos; push(n + " 0 obj\n" + text + "\nendobj\n"); }
    push("%PDF-1.4\n");
    obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
    obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
    obj(3, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + pw + " " + ph + "] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>");
    obj(4, "<< /Type /XObject /Subtype /Image /Width " + w + " /Height " + h + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + jpg.length + " >>\nstream\n" + jpg + "\nendstream");
    var paint = "q " + pw + " 0 0 " + ph + " 0 0 cm /Im0 Do Q";
    obj(5, "<< /Length " + paint.length + " >>\nstream\n" + paint + "\nendstream");
    var xref = pos;
    push("xref\n0 6\n0000000000 65535 f \n");
    for (var i = 1; i <= 5; i++) push(("0000000000" + offs[i]).slice(-10) + " 00000 n \n");
    push("trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF");
    var all = parts.join(""), bytes = new Uint8Array(all.length);
    for (var k = 0; k < all.length; k++) bytes[k] = all.charCodeAt(k) & 255;
    return new Blob([bytes], { type: "application/pdf" });
  }
  function save(blob, name) {
    var a = document.createElement("a"), url = URL.createObjectURL(blob);
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  function share(card) {
    var row = node("div", "rpshare"), note = node("p", "muted small", "");
    var base = "quizzmass-" + String(card.name || "score").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    function button(label, cls, go) {
      var b = node("button", "btn " + (cls || ""), label);
      b.type = "button";
      b.addEventListener("click", function () {
        b.disabled = true; note.textContent = "";
        draw(card).then(go).catch(function (e) { if (!e || e.name !== "AbortError") note.textContent = "That did not work on this device. Try saving the picture instead."; })
          .then(function () { b.disabled = false; });
      });
      row.appendChild(b);
    }
    button("Share", "btn-primary", function (canvas) {
      return toBlob(canvas, "image/png").then(function (blob) {
        var file = new File([blob], base + ".png", { type: "image/png" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) return navigator.share({ files: [file], title: "Quizzmass", text: card.name + " scored " + Number(card.score || 0).toLocaleString("en-GB") + " at Quizzmass" });
        save(blob, base + ".png");
        note.textContent = "This device cannot share straight from the page, so the picture was saved instead.";
      });
    });
    button("Save picture", "", function (canvas) { return toBlob(canvas, "image/png").then(function (blob) { save(blob, base + ".png"); note.textContent = "Saved the picture."; }); });
    button("Save PDF", "", function (canvas) { save(pdfOf(canvas), base + ".pdf"); note.textContent = "Saved the PDF."; });
    var wrap = node("div", "");
    wrap.appendChild(row); wrap.appendChild(note);
    return wrap;
  }
  window.QMReport = { keep: keep, panel: panel, share: share, draw: draw, pdfOf: pdfOf, secs: secs };
})();
