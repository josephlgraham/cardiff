/* ===========================================================================
   fivemile-heritage-mosaic.js
   Turns Along the creek on the heritage hub from a list into tiles. The list
   stays the markup, so the page reads whole without this and a search engine
   sees every word. A tile opens to the full width on a tap; a link in the
   page to #coalburg opens that one. See DECISIONS.md 99.
   =========================================================================== */
(function () {
  'use strict';
  var list = document.querySelector('#along-the-creek .hz-list');
  if (!list) return;

  function firstSentence(text) {
    var t = text.replace(/\s+/g, ' ').trim();
    var m = t.match(/^.{40,}?[.!?](\s|$)/);
    return m ? m[0].trim() : t;
  }

  var rows = Array.prototype.slice.call(list.querySelectorAll('.hz-row'));
  rows.forEach(function (row) {
    var notes = row.querySelectorAll('.hz-note');
    if (!notes.length) return;
    var size = row.textContent.length;
    if (size > 1400) row.classList.add('t-big');
    else if (size > 800) row.classList.add('t-wide');

    var more = document.createElement('div');
    more.className = 'hz-more';
    Array.prototype.slice.call(row.children).forEach(function (child) {
      if (!child.classList.contains('hz-id')) more.appendChild(child);
    });
    var tease = document.createElement('p');
    tease.className = 'hz-tease';
    tease.textContent = firstSentence(notes[0].textContent);
    var open = document.createElement('button');
    open.type = 'button';
    open.className = 'hz-open';
    open.setAttribute('aria-expanded', 'false');
    open.setAttribute('aria-controls', row.id + '-more');
    more.id = row.id + '-more';
    open.textContent = 'Read more';
    row.appendChild(tease);
    row.appendChild(more);
    row.appendChild(open);
  });

  function setOpen(row, yes, scroll) {
    row.classList.toggle('is-open', yes);
    var b = row.querySelector('.hz-open');
    if (b) { b.setAttribute('aria-expanded', yes ? 'true' : 'false'); b.textContent = yes ? 'Close' : 'Read more'; }
    if (yes && scroll) row.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  list.addEventListener('click', function (e) {
    if (e.target.closest('a')) return;
    var row = e.target.closest('.hz-row');
    if (!row) return;
    var btn = e.target.closest('.hz-open');
    if (row.classList.contains('is-open') && !btn) return;
    var yes = !row.classList.contains('is-open');
    rows.forEach(function (r) { if (r !== row) setOpen(r, false); });
    setOpen(row, yes, yes);
  });

  list.classList.add('is-mosaic');
  list.parentElement.classList.add('is-mosaic');

  function fromHash() {
    var id = location.hash.slice(1);
    var row = id && document.getElementById(id);
    if (row && row.classList.contains('hz-row')) {
      rows.forEach(function (r) { setOpen(r, r === row); });
      row.scrollIntoView({ block: 'start' });
    }
  }
  window.addEventListener('hashchange', fromHash);
  fromHash();
})();
