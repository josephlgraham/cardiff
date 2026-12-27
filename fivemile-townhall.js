/* The newest council write-up, for the front page and News. It reads
   fivemile-meetings.json and fills the panel marked data-townhall-latest. The
   panel is written with a real one in it, so a file that doesn't load still
   leaves something true. See DECISIONS.md 127. */
(function () {
  "use strict";
  var spots = document.querySelectorAll("[data-townhall-latest]");
  if (!spots.length) return;
  fetch("fivemile-meetings.json").then(function (r) { return r.json(); }).then(function (file) {
    var rows = (file.meetings || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    if (!rows.length) return;
    Array.prototype.forEach.call(spots, function (p) {
      var a = document.createElement("a");
      a.href = "fivemile-townhall.html#" + rows[0].id;
      a.textContent = "Here's what happened";
      p.textContent = rows[0].line + " ";
      p.appendChild(a);
      p.appendChild(document.createTextNode("."));
    });
  }).catch(function () {});
})();
