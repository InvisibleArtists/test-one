/* Noughts and crosses boards, shared by the phone (which plays) and the
   telly (which only shows). QMTtt.draw(box, game, onMove) fills box with a
   3 by 3 grid for game = {cells, fading, line, winner}. With onMove, empty
   squares are buttons. */
(function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  function mark(side) {
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 40 40");
    svg.setAttribute("aria-hidden", "true");
    var shape = document.createElementNS(NS, side === "x" ? "path" : "circle");
    if (side === "x") shape.setAttribute("d", "M8 8 L32 32 M32 8 L8 32");
    else { shape.setAttribute("cx", "20"); shape.setAttribute("cy", "20"); shape.setAttribute("r", "13"); }
    shape.setAttribute("fill", "none");
    shape.setAttribute("stroke", "currentColor");
    shape.setAttribute("stroke-width", "7");
    shape.setAttribute("stroke-linecap", "round");
    svg.appendChild(shape);
    return svg;
  }
  var NAMES = { x: "cross", o: "nought" };
  function draw(box, game, onMove) {
    box.textContent = "";
    box.classList.add("ttt");
    var fading = game.fading || {};
    for (var i = 0; i < 9; i++) {
      (function (index) {
        var side = game.cells[index];
        var playable = !!onMove && !side;
        var cell = document.createElement(onMove ? "button" : "div");
        cell.className = "cell" + (side ? " " + side : "");
        if (onMove) {
          cell.type = "button";
          cell.disabled = !playable;
          cell.setAttribute("aria-label", "Square " + (index + 1) + (side ? ", " + NAMES[side] : ", empty"));
          if (playable) cell.addEventListener("click", function () { onMove(index); });
        }
        if (side) cell.appendChild(mark(side));
        if (side && fading[side] === index) cell.classList.add("fade");
        if (game.line && game.line.indexOf(index) >= 0) cell.classList.add("win");
        box.appendChild(cell);
      }(i));
    }
    return box;
  }
  window.QMTtt = { draw: draw, mark: mark };
}());
