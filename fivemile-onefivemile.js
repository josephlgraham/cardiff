/* ===========================================================================
   fivemile-onefivemile.js
   The moving parts of One Five Mile: the map you build a town on, and the
   timeline as it scrolls in. The map reads fivemile-onefivemile-map.json,
   written by scripts/build-onefivemile-map.mjs. See DECISIONS.md 92 and 95.
   =========================================================================== */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(n) { return Math.round(n).toLocaleString('en-US'); }
  function money(n) { return '$' + fmt(n); }
  function pct(a, b) { return b ? Math.round(100 * a / b) : 0; }
  function ordinal(n) {
    var s = ['th', 'st', 'nd', 'rd'], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }
  var NUM = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  function words(n) { return n <= 10 ? NUM[n] : String(n); }

  /* --- the map ----------------------------------------------------------- */
  var data = null;
  var on = {};
  var all = [];
  var last = null;
  var CREEK = ['Republic', 'New Town', 'Dogtown', 'Mineral Springs', 'Watson', 'Scarlet Town', 'Daisey City',
    'Brookside', 'Pinckney City', 'Cardiff', 'Blossburg', 'Graysville', 'Alden', 'Linn Crossing', 'Chetopa'];
  var SETS = {
    home: function (p) { return p.home || p.coal; },
    next: function (p) { return p.home || p.coal || p.next; },
    foreman: function (p) { return p.foreman || (p.coal && p.inside === 'Graysville'); },
    all: function () { return true; }
  };

  function drawMap() {
    var w = data.size[0], h = data.size[1];
    var svg = '<svg viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="Map of the towns and census places along Five Mile Creek">' +
      data.context.map(function (c) { return '<path class="ofm-ctx" d="' + c.d + '"/>'; }).join('') +
      data.places.map(function (p, i) {
        return '<path class="ofm-shape" data-i="' + i + '" d="' + p.d + '"><title>' + esc(p.name) + '</title></path>';
      }).join('') +
      Object.keys(data.roads).map(function (k) { return '<path class="ofm-road" d="' + data.roads[k] + '"/>'; }).join('') +
      '<path class="ofm-creek" d="' + data.creek + '"/>' +
      data.places.map(function (p, i) {
        var x = Math.max(30, Math.min(w - 30, p.at[0])), y = Math.max(18, Math.min(h - 10, p.at[1]));
        return '<text class="ofm-lbl' + (p.home ? ' is-home' : '') + '" data-i="' + i + '" x="' + x + '" y="' + y + '">' + esc(p.name) + '</text>';
      }).join('') +
      data.coal.map(function (c, k) {
        var i = data.places.length + k;
        return '<circle class="ofm-dot" data-i="' + i + '" cx="' + c.at[0] + '" cy="' + c.at[1] + '" r="9"><title>' + esc(c.name) + '</title></circle>' +
          '<text class="ofm-lbl is-coal" data-i="' + i + '" x="' + (c.at[0] + c.label[1]) + '" y="' + (c.at[1] + c.label[2]) + '" style="text-anchor:' + c.label[0] + '">' + esc(c.name) + '</text>';
      }).join('') +
      '<text class="ofm-credit" x="' + (w - 8) + '" y="' + (h - 8) + '">USGS, US Census Bureau, \u00a9 OpenStreetMap contributors</text>' +
      '</svg>';
    $('ofmMap').innerHTML = svg;
    $('ofmMap').addEventListener('click', function (e) {
      var t = e.target.closest('[data-i]');
      if (t) toggle(Number(t.getAttribute('data-i')));
    });
  }

  function drawChips() {
    var chip = function (p) {
      return '<button type="button" class="ofm-place" data-i="' + all.indexOf(p) + '" aria-pressed="false">' + esc(p.name) +
        (p.coal ? '' : '<b>' + fmt(p.people) + '</b>') + '</button>';
    };
    /* Creek order, Republic down to Chetopa, as on Heritage. */
    var ours = CREEK.map(function (n) { return all.filter(function (p) { return p.name === n; })[0]; });
    $('ofmPlaces').innerHTML = '<h3 class="ofm-mixhd">Our coal towns</h3><div class="ofm-chips is-core">' + ours.map(chip).join('') + '</div>' +
      '<h3 class="ofm-mixhd">Neighbors who could join</h3><div class="ofm-chips">' +
      data.places.filter(function (p) { return !p.home; }).map(chip).join('') + '</div>';
    $('ofmPlaces').addEventListener('click', function (e) {
      var b = e.target.closest('[data-i]');
      if (b) toggle(Number(b.getAttribute('data-i')));
    });
  }

  function toggle(i) {
    on[i] = !on[i];
    last = on[i] ? i : null;
    document.querySelectorAll('.ofm-set').forEach(function (b) { b.classList.remove('is-on'); });
    paint();
  }

  function useSet(name) {
    on = {};
    all.forEach(function (p, i) { if (SETS[name](p)) on[i] = true; });
    last = null;
    document.querySelectorAll('.ofm-set').forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-set') === name); });
    paint();
  }

  function paint() {
    /* picked has figures from the census. dots are the coal towns with none. */
    var picked = data.places.filter(function (p, i) { return on[i]; });
    var dots = all.filter(function (p, i) { return on[i] && p.coal; });
    document.querySelectorAll('#ofmMap [data-i]').forEach(function (el) {
      el.classList.toggle('is-on', !!on[el.getAttribute('data-i')]);
      el.classList.toggle('is-last', Number(el.getAttribute('data-i')) === last);
    });
    document.querySelectorAll('.ofm-place').forEach(function (b) {
      var yes = !!on[b.getAttribute('data-i')];
      b.classList.toggle('is-on', yes);
      b.setAttribute('aria-pressed', yes ? 'true' : 'false');
    });
    $('ofmHead').innerHTML = head(picked, dots);
    $('ofmTally').innerHTML = tally(picked);
    paintLadder(picked, dots);
  }

  /* --- the ladder ---------------------------------------------------------
     Every city and town with land in Jefferson County, largest first, and the
     new town among them. A town that joins leaves the list, as it does in the
     rank line. Nine rungs beside the map, three on a phone, and the rest are a
     scroll away. A tap brings the new town back to the middle. Bars are
     measured against the largest rung on show. */
  var RUNG = 42;
  var narrow = window.matchMedia('(max-width: 899px)');
  var rungs = null;
  var order = [];

  function drawLadder() {
    var row = function (cls, name) {
      return '<div class="ofm-rung' + cls + '"><i></i><b>' + esc(name) + '</b><span><u></u></span><em></em></div>';
    };
    $('ofmLadder').innerHTML = '<div class="ofm-run">' + data.rank.map(function (r) { return row('', r[0]); }).join('') + row(' is-us', 'Our new town') + '</div>';
    var els = $('ofmLadder').querySelectorAll('.ofm-rung');
    rungs = data.rank.map(function (r, i) { return { name: r[0], people: r[1], el: els[i] }; });
    rungs.push({ us: true, people: 0, el: els[els.length - 1] });
    $('ofmLadder').setAttribute('role', 'group');
    $('ofmLadder').setAttribute('tabindex', '0');
    var waiting = false;
    $('ofmLadder').addEventListener('scroll', function () {
      if (waiting) return;
      waiting = true;
      requestAnimationFrame(function () { waiting = false; paintBars($('ofmLadder').scrollTop); });
    }, { passive: true });
  }

  /* The bars for the rungs in view when the list is scrolled this far. */
  function paintBars(y) {
    if (!order.length) return;
    var top = Math.max(0, Math.min(order.length - 1, Math.floor(y / RUNG + 0.5)));
    var most = order[top].people;
    order.forEach(function (r) { r.el.querySelector('u').style.width = Math.min(100, 100 * r.people / most) + '%'; });
  }

  function paintLadder(picked, dots) {
    var joined = {};
    picked.forEach(function (p) { joined[p.name] = true; });
    var us = rungs[rungs.length - 1];
    us.people = picked.reduce(function (a, p) { return a + p.people; }, 0);
    us.el.querySelector('b').textContent = picked.length === 1 && !dots.length ? picked[0].name : 'Our new town';

    var list = rungs.filter(function (r) { return r.us ? picked.length : !joined[r.name]; });
    list.sort(function (a, b) { return b.people - a.people || (a.us ? -1 : b.us ? 1 : 0); });
    var first = !order.length;
    order = list;
    var SHOW = narrow.matches ? 3 : 9;
    var at = picked.length ? list.indexOf(us) : list.length - 1;
    var top = Math.max(0, Math.min(list.length - SHOW, at - Math.floor(SHOW / 2)));

    rungs.forEach(function (r) {
      var i = list.indexOf(r);
      r.el.classList.toggle('is-gone', i < 0);
      if (i < 0) return;
      r.el.style.transform = 'translateY(' + i * RUNG + 'px)';
      r.el.querySelector('i').textContent = i + 1;
      r.el.querySelector('em').textContent = fmt(r.people);
    });
    var box = $('ofmLadder');
    box.firstChild.style.height = list.length * RUNG + 'px';
    var still = first || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.scrollTo({ top: top * RUNG, behavior: still ? 'instant' : 'smooth' });
    paintBars(top * RUNG);
    box.setAttribute('aria-label', 'Cities and towns by people. ' + list.slice(top, top + SHOW).map(function (r, i) {
      return (top + i + 1) + ', ' + r.el.querySelector('b').textContent + ', ' + fmt(r.people);
    }).join('; '));
  }

  function head(picked, dots) {
    if (!picked.length) return '<p class="ofm-none">&mdash;</p>';
    var many = picked.length + dots.length;
    /* A coal town outside every town line has no census figure to add. */
    var out = dots.filter(function (p) { return !p.inside; }).length;
    var people = picked.reduce(function (a, p) { return a + p.people; }, 0);
    /* The rank, among every city and town with land in Jefferson County,
       leaving out the ones that would be inside this new town. */
    var names = {};
    picked.forEach(function (p) { names[p.name] = true; });
    var others = data.rank.filter(function (r) { return !names[r[0]]; });
    var place = 1;
    while (place <= others.length && others[place - 1][1] > people) place++;
    var above = others[place - 2], below = others[place - 1];
    var rankLine = picked.length < 2 ? '' :
      '<p class="ofm-rank">As one town, it would be the ' + ordinal(place) + ' largest of ' + (others.length + 1) +
      ' cities and towns in Jefferson County' +
      (above && below ? ', between ' + esc(above[0]) + ' and ' + esc(below[0]) : above ? ', just after ' + esc(above[0]) : '') + '.</p>';
    return '<div class="ofm-total"><span class="ofm-num">' + fmt(people) + '</span><span class="ofm-unit">people in ' +
      words(many) + ' place' + (many === 1 ? '' : 's') + '</span></div>' + rankLine +
      (out ? '<p class="ofm-out">' + (out === 1 ? 'One coal town isn\'t' : words(out).charAt(0).toUpperCase() + words(out).slice(1) + ' of the coal towns aren\'t') +
        ' in that number. The census doesn\'t count ' + (out === 1 ? 'it' : 'them') + ' on ' + (out === 1 ? 'its' : 'their') + ' own.</p>' : '');
  }

  function tally(picked) {
    if (!picked.length) return '<p class="ofm-none">&mdash;</p>';
    var sum = function (k) { return picked.reduce(function (a, p) { return a + k(p); }, 0); };
    var homes = sum(function (p) { return p.homes; });
    var land = sum(function (p) { return p.land; });
    var mix = ['white', 'black', 'hispanic', 'other'].map(function (k) { return sum(function (p) { return p.mix[k]; }); });
    var total = sum(function (p) { return p.mix.total; });
    var owned = sum(function (p) { return p.owned; }), occ = sum(function (p) { return p.occupied; });
    var incomes = picked.filter(function (p) { return p.income; }).map(function (p) { return p.income; }).sort(function (a, b) { return a - b; });
    var ages = picked.map(function (p) { return p.age; }).sort(function (a, b) { return a - b; });

    var LABEL = ['White', 'Black', 'Hispanic or Latino', 'Another race or more than one'];
    var bar = '<div class="ofm-mix" aria-hidden="true">' + mix.map(function (m, k) {
      return '<span class="m' + k + '" style="width:' + (100 * m / total) + '%"></span>';
    }).join('') + '</div>' +
      '<ul class="ofm-key">' + mix.map(function (m, k) {
        return '<li><i class="m' + k + '"></i>' + LABEL[k] + ' <b>' + pct(m, total) + '%</b></li>';
      }).join('') + '</ul>';

    var range = function (a, f) { return a.length === 1 || a[0] === a[a.length - 1] ? f(a[0]) : f(a[0]) + ' to ' + f(a[a.length - 1]); };
    var lastLink = last !== null && data.places[last] ? '<p class="hz-src ofm-last">' + esc(data.places[last].name) + ' in the census: <a href="' +
      esc(data.places[last].page) + '" target="_blank" rel="noopener">Census Reporter &#8599;</a></p>' : '';

    return '<div class="ofm-facts2"><div>' +
      '<dl class="ofm-dl">' +
      '<div><dt>Homes</dt><dd>' + fmt(homes) + '</dd></div>' +
      '<div><dt>Land</dt><dd>' + (Math.round(land * 10) / 10) + ' sq mi</dd></div>' +
      '<div><dt>Own their home</dt><dd>' + pct(owned, occ) + '%</dd></div>' +
      '<div><dt>Median age</dt><dd>' + range(ages, function (a) { return String(a); }) + '</dd></div>' +
      (incomes.length ? '<div><dt>Household income</dt><dd>' + range(incomes, money) + '</dd></div>' : '') +
      '</dl></div>' +
      '<div><p class="ofm-mixhd">Who lives here</p>' + bar + lastLink + '</div></div>';
  }

  document.querySelectorAll('.ofm-set').forEach(function (b) {
    b.addEventListener('click', function () { useSet(b.getAttribute('data-set')); });
  });

  if ($('ofmMap')) {
    fetch('fivemile-onefivemile-map.json').then(function (r) { return r.json(); }).then(function (d) {
      data = d;
      d.coal.forEach(function (c) { c.coal = true; });
      all = d.places.concat(d.coal);
      drawMap();
      drawChips();
      drawLadder();
      useSet('home');
      narrow.addEventListener('change', paint);
    }).catch(function () { /* the dash stays */ });
  }

  /* --- the timeline ------------------------------------------------------- */
  var time = document.querySelector('.ofm-time');
  if (time && 'IntersectionObserver' in window) {
    time.classList.add('is-armed');
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-seen'); io.unobserve(e.target); }
      });
    }, { threshold: 0.2 });
    time.querySelectorAll('li').forEach(function (li) { io.observe(li); });
  }
})();
