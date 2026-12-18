/* ===========================================================================
   fivemile-onefivemile.js
   The moving parts of One Five Mile: the town sum, the clipping pager, the
   timeline as it scrolls in. See DECISIONS.md 92.
   =========================================================================== */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function fmt(n) { return n.toLocaleString('en-US'); }

  /* --- the sum ----------------------------------------------------------- */
  var ALL = 3255;
  var chips = document.querySelectorAll('#together .ofm-chip');
  var shown = ALL;
  var SAID = {
    0: '\u2014',
    1: 'One town on its own, talked to on its own.',
    2: 'Two towns, still one short.',
    3: 'Three towns, one voice in front of the county, the state and the highway department.'
  };
  function animateTo(target) {
    var from = shown, start = null;
    function step(t) {
      if (start === null) start = t;
      var k = Math.min(1, (t - start) / 500);
      shown = Math.round(from + (target - from) * (1 - Math.pow(1 - k, 3)));
      $('ofmTotal').textContent = fmt(shown);
      if (k < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  function sum() {
    var total = 0, count = 0;
    chips.forEach(function (c) {
      if (c.classList.contains('on')) { total += Number(c.getAttribute('data-pop')); count++; }
    });
    animateTo(total);
    $('ofmBar').style.width = (100 * total / ALL) + '%';
    $('ofmSaid').textContent = SAID[count];
  }
  chips.forEach(function (c) {
    c.addEventListener('click', function () {
      var on = !c.classList.contains('on');
      c.classList.toggle('on', on);
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
      sum();
    });
  });
  if ($('ofmBar')) $('ofmBar').style.width = '100%';

  /* --- the clipping ------------------------------------------------------- */
  var pages = document.querySelectorAll('.ofm-page');
  var steps = document.querySelectorAll('.ofm-step');
  steps.forEach(function (b) {
    b.addEventListener('click', function () {
      var go = b.getAttribute('data-go');
      pages.forEach(function (p) { p.classList.toggle('is-on', p.getAttribute('data-page') === go); });
      steps.forEach(function (s) { s.classList.toggle('is-on', s === b); });
    });
  });

  /* --- the timeline ------------------------------------------------------- */
  var time = document.querySelector('.ofm-time');
  if (time && 'IntersectionObserver' in window) {
    time.classList.add('is-armed');
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-seen'); io.unobserve(e.target); }
      });
    }, { threshold: 0.3 });
    time.querySelectorAll('li').forEach(function (li) { io.observe(li); });
  }

})();
