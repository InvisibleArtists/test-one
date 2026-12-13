/* The bar that empties while an answer is up, before the game moves on by
   itself. QMNext.paint(bar, next) draws it for next = {in, ms}: how many
   milliseconds are left, out of how many. With no next, the bar is hidden. */
(function () {
  "use strict";
  function paint(bar, next) {
    if (!bar) return;
    var fill = bar.firstElementChild;
    bar.classList.toggle("hidden", !next);
    if (!next || !fill) return;
    var left = Math.max(0, Math.min(1, next.in / (next.ms || 1)));
    // Jump to where the count has got to, then run down the rest.
    fill.style.transition = "none";
    fill.style.transform = "scaleX(" + left + ")";
    void fill.offsetWidth;
    fill.style.transition = "transform " + Math.max(0, next.in) + "ms linear";
    fill.style.transform = "scaleX(0)";
  }
  function make() {
    var bar = document.createElement("div");
    bar.className = "nextbar hidden";
    bar.setAttribute("aria-hidden", "true");
    bar.appendChild(document.createElement("i"));
    return bar;
  }
  window.QMNext = { paint: paint, make: make };
}());
