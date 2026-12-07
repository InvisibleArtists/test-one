/* The marquee clock shared by the host screen and the phone.
   Bulbs.mount(timerEl, count) fills a .timer with bulbs and a seconds
   readout; Bulbs.paint(timerEl, leftMs, limitMs) lights the right number. */
(function () {
  "use strict";
  function mount(timer, count) {
    if (timer.querySelector(".bulbs")) return;
    var row = document.createElement("div");
    row.className = "bulbs";
    for (var i = 0; i < count; i++) row.appendChild(document.createElement("i"));
    var secs = document.createElement("span");
    secs.className = "secs";
    timer.textContent = "";
    timer.appendChild(row);
    timer.appendChild(secs);
    timer.setAttribute("role", "timer");
  }

  function paint(timer, leftMs, limitMs) {
    var row = timer.querySelector(".bulbs");
    if (!row) return;
    var bulbs = row.children;
    var frac = limitMs > 0 ? Math.max(0, Math.min(1, leftMs / limitMs)) : 0;
    var lit = Math.ceil(frac * bulbs.length);
    for (var i = 0; i < bulbs.length; i++) bulbs[i].classList.toggle("on", i < lit);
    var secs = Math.ceil(leftMs / 1000);
    var label = timer.querySelector(".secs");
    if (label && label.textContent !== String(secs)) {
      label.textContent = String(secs);
      timer.setAttribute("aria-label", secs + " seconds left");
    }
    timer.classList.toggle("low", frac < 0.3);
  }

  window.Bulbs = { mount: mount, paint: paint };
}());
