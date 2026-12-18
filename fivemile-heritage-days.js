/* ===========================================================================
   fivemile-heritage-days.js

   On this day along the creek, at the top of the heritage hub. Reads
   fivemile-heritage-days.json and shows the nearest dated item on or before
   today and the next two after it, so the page opens on the history and the
   top of it turns with the year. A day with its own item says On this day.
   Every row prints its newspaper citation. See DECISIONS.md 91.
   =========================================================================== */
(function () {
  'use strict';

  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'];

  function esc(s) {
    var d = document.createElement('div');
    d.textContent = s == null ? '' : String(s);
    return d.innerHTML;
  }

  function mdOf(date) {
    var m = date.getMonth() + 1, d = date.getDate();
    return (m < 10 ? '0' : '') + m + '-' + (d < 10 ? '0' : '') + d;
  }

  function label(md) {
    var p = md.split('-');
    return Number(p[1]) + ' ' + MONTHS[Number(p[0]) - 1];
  }

  function pick(days, today) {
    var sorted = days.slice().sort(function (a, b) {
      return a.md < b.md ? -1 : a.md > b.md ? 1 : a.year - b.year;
    });
    var n = sorted.length;
    var i = 0;
    while (i < n && sorted[i].md <= today) i++;
    /* i is the first item after today. The one before it, wrapping round the
       new year, is the nearest on or behind. */
    var out = [];
    for (var k = -1; k < 2 && out.length < Math.min(3, n); k++) {
      out.push(sorted[((i + k) % n + n) % n]);
    }
    return out;
  }

  function row(item, today) {
    var when = item.md === today ? 'On this day' : label(item.md);
    return '<li class="otd-row' + (item.md === today ? ' is-today' : '') + '">' +
      '<div class="otd-when"><span class="otd-day">' + esc(when) + '</span>' +
      '<span class="otd-year">' + esc(item.year) + '</span></div>' +
      '<div class="otd-bd"><span class="town-badge">' + esc(item.place) + '</span>' +
      '<p class="otd-line">' + esc(item.line) + '</p>' +
      '<div class="hz-src"><span>' + esc(item.cite) + '</span></div></div></li>';
  }

  function render(data) {
    var target = document.getElementById('onThisDay');
    if (!target || !data || !data.days || !data.days.length) return;
    var today = mdOf(new Date());
    var items = pick(data.days, today);
    target.innerHTML = '<h2 class="otd-head">Along the creek, this time of year</h2>' +
      '<ol class="otd-list">' + items.map(function (it) { return row(it, today); }).join('') + '</ol>';
  }

  fetch('fivemile-heritage-days.json', { cache: 'no-cache' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(render)
    .catch(function () {});
})();
