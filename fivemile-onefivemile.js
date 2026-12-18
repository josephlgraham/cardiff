/* ===========================================================================
   fivemile-onefivemile.js
   The moving parts of One Five Mile: the clipping pager and the timeline as
   it scrolls in. See DECISIONS.md 92.
   =========================================================================== */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }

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
