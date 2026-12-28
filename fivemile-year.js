/* ===========================================================================
   fivemile-year.js

   The year in charts: fivemile-year-2026.html and nothing else. It reads the
   files the weather log and the creek log read and works everything out here,
   so there is no second copy of a number to fall out of step.

   Our station's figures and the airport's never mix. The airport gives the
   normal rain marks and one sentence about the days our station was down.
   See DECISIONS.md 72, 113 and 137.
   =========================================================================== */
(function () {
  'use strict';

  var YEAR = 2026;
  var HIGH_WATER = 3.5;
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var RULE = '#E7DBC6';
  var INK = '#1C1208';
  var MUTED = '#6B6156';
  var CHAR = 6.7;
  var redraws = [];

  function byId(id) { return document.getElementById(id); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function load(url) {
    return fetch(url).then(function (r) { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); });
  }
  function optional(url) { return load(url).catch(function () { return null; }); }
  function num(v) { return v == null || v === '' || !isFinite(Number(v)) ? null : Number(v); }
  function stamp(date) { return Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)); }
  function dayIndex(date) { return Math.round((stamp(date) - Date.UTC(YEAR, 0, 1)) / 86400000); }
  function dateAt(index) { return new Date(Date.UTC(YEAR, 0, 1) + index * 86400000).toISOString().slice(0, 10); }
  function monthOf(date) { return Number(date.slice(5, 7)) - 1; }
  function shortDate(date) { return MONTHS[monthOf(date)] + ' ' + Number(date.slice(8, 10)); }
  function longDate(date) { return LONG[monthOf(date)] + ' ' + Number(date.slice(8, 10)); }
  function daysIn(month) { return new Date(Date.UTC(YEAR, month + 1, 0)).getUTCDate(); }
  function sum(rows, key) { return rows.reduce(function (t, d) { return t + (num(d[key]) || 0); }, 0); }
  function pick(rows, key, sign) {
    return rows.reduce(function (best, d) {
      if (num(d[key]) == null) return best;
      return !best || sign * d[key] > sign * best[key] ? d : best;
    }, null);
  }
  function inMonth(rows, month) { return rows.filter(function (d) { return monthOf(d.date) === month; }); }
  function fill(name, value) {
    document.querySelectorAll('[data-y="' + name + '"]').forEach(function (el) { el.textContent = value; });
  }

  var LENGTH = Math.round((Date.UTC(YEAR + 1, 0, 1) - Date.UTC(YEAR, 0, 1)) / 86400000);

  /* The drawing, measured to its own box. See DECISIONS.md 45. */
  function frame(host) {
    var width = Math.max(280, Math.round(host.clientWidth || 640));
    var narrow = width < 520;
    var height = narrow ? 230 : 280;
    var f = { width: width, height: height, narrow: narrow, left: narrow ? 36 : 42, right: width - 4, top: 22, bottom: height - 26 };
    f.plot = f.right - f.left;
    f.x = function (index) { return f.left + ((index + 0.5) / LENGTH) * f.plot; };
    f.scale = function (lo, hi) {
      return function (v) { return f.bottom - ((v - lo) / (hi - lo)) * (f.bottom - f.top); };
    };
    return f;
  }
  function open(f, label) {
    return '<svg viewBox="0 0 ' + f.width + ' ' + f.height + '" role="img" aria-label="' + label + '">';
  }
  function text(x, y, words, anchor, cls) {
    return '<text class="arc-axis' + (cls ? ' ' + cls : '') + '" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" text-anchor="' + (anchor || 'start') + '">' + words + '</text>';
  }
  function grid(f, y, ticks, unit) {
    return ticks.map(function (v) {
      var at = y(v);
      return '<line x1="' + f.left + '" x2="' + f.right + '" y1="' + at.toFixed(1) + '" y2="' + at.toFixed(1) + '" stroke="' + RULE + '"/>' +
        text(f.left - 6, at + 4, v + (unit || ''), 'end');
    }).join('');
  }
  function monthNames(f) {
    var first = 0;
    return MONTHS.map(function (name, m) {
      var x0 = f.left + (first / LENGTH) * f.plot;
      first += daysIn(m);
      var x1 = f.left + (first / LENGTH) * f.plot;
      return text((x0 + x1) / 2, f.height - 8, name.length * CHAR + 6 <= x1 - x0 ? name : name.charAt(0), 'middle');
    }).join('');
  }
  function note(f, x, y, words) {
    var half = words.length * CHAR / 2;
    return text(Math.min(f.right - half, Math.max(f.left + half, x)), y, words, 'middle', 'year-note');
  }

  /* The reading under a chart. It opens on the day the chart is about and
     follows a finger, a mouse or the arrow keys. */
  function follow(host, draw, count, start, indexAt, words, xAt) {
    host.innerHTML = '<div class="year-svg" tabindex="0"></div><p class="year-read" aria-live="polite"></p>';
    var stage = host.firstChild;
    var line = host.lastChild;
    var f;
    var at = start;
    function show(index) {
      at = Math.max(0, Math.min(count - 1, index));
      line.textContent = words(at);
      var hair = stage.querySelector('.year-hair');
      var x = xAt(f, at).toFixed(1);
      if (hair) { hair.setAttribute('x1', x); hair.setAttribute('x2', x); }
    }
    function redraw() {
      f = frame(stage);
      stage.innerHTML = draw(f).replace('</svg>', '<line class="year-hair" y1="' + f.top + '" y2="' + f.bottom + '" stroke="' + MUTED + '" stroke-width="1"/></svg>');
      show(at);
    }
    function touched() { stage.classList.add('is-read'); }
    function move(event) {
      touched();
      var box = stage.getBoundingClientRect();
      show(indexAt(f, (event.clientX - box.left) * (f.width / box.width)));
    }
    stage.addEventListener('pointermove', move);
    stage.addEventListener('pointerdown', move);
    stage.addEventListener('keydown', function (event) {
      var step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (!step) return;
      event.preventDefault();
      touched();
      show(at + step);
    });
    redraws.push(redraw);
    redraw();
  }
  function dayUnder(f, x) { return Math.floor(((x - f.left) / f.plot) * LENGTH); }

  function gaps(have, last) {
    var out = [];
    for (var i = 0; i <= last; i++) {
      if (have[dateAt(i)]) continue;
      var open = out[out.length - 1];
      if (open && open[1] === i - 1) open[1] = i; else out.push([i, i]);
    }
    return out;
  }

  function drawCreek(days) {
    var byDate = {};
    days.forEach(function (d) { byDate[d.date] = d; });
    var top = pick(days, 'high', 1);
    var count = dayIndex(days[days.length - 1].date) + 1;
    follow(byId('yearCreek'), function (f) {
      var hi = Math.ceil((top.high + 0.5) / 2) * 2;
      var y = f.scale(0, hi);
      var path = '';
      var area = '';
      var run = [];
      function close() {
        if (!run.length) return;
        path += 'M' + run.join('L');
        area += 'M' + run[0].split(' ')[0] + ' ' + f.bottom + 'L' + run.join('L') + 'L' + run[run.length - 1].split(' ')[0] + ' ' + f.bottom + 'Z';
        run = [];
      }
      for (var i = 0; i < count; i++) {
        var d = byDate[dateAt(i)];
        if (!d || num(d.high) == null) close();
        else run.push(f.x(i).toFixed(1) + ' ' + y(d.high).toFixed(1));
      }
      close();
      var ticks = [];
      for (var t = 0; t <= hi; t += 2) ticks.push(t);
      var line = y(HIGH_WATER).toFixed(1);
      var x = f.x(dayIndex(top.date));
      return open(f, 'The highest creek level each day of ' + YEAR + ' at Republic') + grid(f, y, ticks) + monthNames(f) +
        '<line x1="' + f.left + '" x2="' + f.right + '" y1="' + line + '" y2="' + line + '" stroke="' + MUTED + '" stroke-width="1.5" stroke-dasharray="6 4"/>' +
        '<path d="' + area + '" fill="var(--hold-creek)" fill-opacity="0.12"/>' +
        '<path d="' + path + '" fill="none" stroke="var(--hold-creek)" stroke-width="' + (f.narrow ? 1.5 : 2) + '" stroke-linejoin="round"/>' +
        text(f.right, Number(line) - 6, 'High water 3.5 ft', 'end', 'year-note') +
        '<circle cx="' + x.toFixed(1) + '" cy="' + y(top.high).toFixed(1) + '" r="4" fill="var(--hold-creek)" stroke="#FAF6EE" stroke-width="2"/>' +
        note(f, x, y(top.high) - 9, top.high.toFixed(2) + ' ft') + '</svg>';
    }, count, dayIndex(top.date), dayUnder, function (i) {
      var d = byDate[dateAt(i)];
      return shortDate(dateAt(i)) + ': ' + (d && num(d.high) != null ? d.high.toFixed(2) + ' feet' : '\u2014');
    }, function (f, i) { return f.x(i); });
  }

  function drawRain(months) {
    var most = months.reduce(function (a, b) { return b.rain > a.rain ? b : a; });
    var hi = Math.ceil((Math.max.apply(null, months.map(function (m) { return Math.max(m.rain, m.normal || 0); })) + 1) / 2) * 2;
    var slot = function (f) { return f.plot / 12; };
    follow(byId('yearRain'), function (f) {
      var y = f.scale(0, hi);
      var wide = Math.min(24, slot(f) - 8);
      var ticks = [];
      for (var t = 0; t <= hi; t += 4) ticks.push(t);
      return open(f, 'Rain each month of ' + YEAR + ' at our station, with the normal at the Birmingham airport') + grid(f, y, ticks) +
        months.map(function (m, i) {
          var mid = f.left + (i + 0.5) * slot(f);
          var x0 = mid - wide / 2;
          var at = y(m.rain);
          var r = Math.min(4, f.bottom - at);
          var out = text(mid, f.height - 8, 3 * CHAR + 3 <= slot(f) ? MONTHS[i] : MONTHS[i].charAt(0), 'middle');
          if (m.rain > 0) {
            out += '<path d="M' + x0.toFixed(1) + ' ' + f.bottom + 'V' + (at + r).toFixed(1) + 'q0 ' + -r + ' ' + r + ' ' + -r + 'h' + (wide - 2 * r).toFixed(1) +
              'q' + r + ' 0 ' + r + ' ' + r + 'V' + f.bottom + 'Z" fill="var(--hold-weather)"' + (m.partial ? ' fill-opacity="0.45"' : '') + '/>';
          }
          if (m.normal) {
            out += '<line x1="' + (mid - wide / 2 - 3).toFixed(1) + '" x2="' + (mid + wide / 2 + 3).toFixed(1) + '" y1="' + y(m.normal).toFixed(1) + '" y2="' + y(m.normal).toFixed(1) +
              '" stroke="' + INK + '" stroke-width="2"/>';
          }
          if (m === most) out += note(f, mid, at - 7, m.rain.toFixed(2) + ' in');
          return out;
        }).join('') + '</svg>';
    }, 12, months.indexOf(most), function (f, x) { return Math.floor((x - f.left) / slot(f)); }, function (i) {
      var m = months[i];
      return MONTHS[i] + ': ' + (m.days ? m.rain.toFixed(2) + ' in' : '\u2014') + (m.partial && m.days ? ' over ' + m.days + ' days' : '') +
        (m.normal ? ', normal ' + m.normal.toFixed(2) : '');
    }, function (f, i) { return f.left + (i + 0.5) * slot(f); });
  }

  /* The airport's days are drawn lighter on the shading and never counted.
     The hottest and coldest days come from our own station only. */
  function drawTemps(days, down, missed) {
    var byDate = {};
    var away = {};
    missed.forEach(function (d) { away[d.date] = d; });
    days.forEach(function (d) { byDate[d.date] = d; });
    var hot = pick(days, 'high', 1);
    var cold = pick(days, 'low', -1);
    var count = dayIndex(days[days.length - 1].date) + 1;
    var all = days.concat(missed);
    var lo = Math.floor((pick(all, 'low', -1).low - 5) / 20) * 20;
    var hi = Math.ceil((pick(all, 'high', 1).high + 4) / 20) * 20;
    follow(byId('yearTemp'), function (f) {
      var y = f.scale(lo, hi);
      var ticks = [];
      for (var t = lo; t <= hi; t += 20) ticks.push(t);
      function strokes(rows, ink) {
        return '<path d="' + rows.map(function (d) {
          return num(d.high) == null || num(d.low) == null ? '' :
            'M' + f.x(dayIndex(d.date)).toFixed(1) + ' ' + y(d.high).toFixed(1) + 'V' + y(d.low).toFixed(1);
        }).join('') + '" stroke="' + ink + '" stroke-width="' + Math.max(0.8, f.plot / LENGTH - 0.4).toFixed(2) + '" fill="none"/>';
      }
      return open(f, 'The low and the high each day of ' + YEAR + ' at our station') +
        down.map(function (g) {
          var x0 = f.x(g[0] - 0.5);
          return '<rect x="' + x0.toFixed(1) + '" width="' + (f.x(g[1] + 0.5) - x0).toFixed(1) + '" y="' + f.top + '" height="' + (f.bottom - f.top) + '" fill="#E3D5BB"/>';
        }).join('') + grid(f, y, ticks, '\u00b0') + monthNames(f) +
        strokes(days, '#5A3E22') + strokes(missed, '#94714A') +
        note(f, f.x(dayIndex(hot.date)), y(hot.high) - 6, hot.high + '\u00b0') +
        note(f, f.x(dayIndex(cold.date)), y(cold.low) + 13, cold.low + '\u00b0') + '</svg>';
    }, count, dayIndex(hot.date), dayUnder, function (i) {
      var d = byDate[dateAt(i)] || away[dateAt(i)];
      return shortDate(dateAt(i)) + ': ' + (d ? d.low + '\u00b0 to ' + d.high + '\u00b0' + (byDate[d.date] ? '' : ' at the airport') : 'station down');
    }, function (f, i) { return f.x(i); });
  }

  function table(months) {
    byId('yearTable').innerHTML = '<table class="arc-table"><thead><tr><th scope="col">Month</th><th scope="col">High</th><th scope="col">Low</th>' +
      '<th scope="col">Rain</th><th scope="col">Creek</th></tr></thead><tbody>' +
      months.map(function (m, i) {
        return '<tr><th scope="row">' + MONTHS[i] + (m.partial && m.days ? '<em>' + m.days + ' days</em>' : '') + '</th>' +
          '<td>' + (m.hot ? m.hot.high + '&deg;' : '&mdash;') + '</td><td>' + (m.cold ? m.cold.low + '&deg;' : '&mdash;') + '</td>' +
          '<td>' + (m.days ? m.rain.toFixed(2) : '&mdash;') + '</td><td>' + (m.creek ? m.creek.high.toFixed(2) : '&mdash;') + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  Promise.all([
    load('fivemile-weather-archive/' + YEAR + '.json'),
    load('fivemile-creek-archive/' + YEAR + '.json'),
    optional('fivemile-airport-normals.json'),
    optional('fivemile-airport-archive/' + YEAR + '.json'),
    optional('fivemile-creek-peaks.json')
  ]).then(function (files) {
    var station = files[0].days;
    var creek = files[1].days;
    var normals = files[2] ? files[2].days : [];
    var airport = files[3] ? files[3].days : [];
    var last = dayIndex(station[station.length - 1].date);
    var have = {};
    station.forEach(function (d) { have[d.date] = true; });
    var down = gaps(have, last);
    var downDays = down.reduce(function (t, g) { return t + g[1] - g[0] + 1; }, 0);

    var months = MONTHS.map(function (name, m) {
      var rows = inMonth(station, m);
      return {
        days: rows.length, partial: rows.length < daysIn(m), rain: sum(rows, 'rain'),
        normal: sum(normals.filter(function (d) { return Number(d.md.slice(0, 2)) === m + 1 && !(LENGTH === 365 && d.md === '02-29'); }), 'rain'),
        hot: pick(rows, 'high', 1), cold: pick(rows, 'low', -1), creek: pick(inMonth(creek, m), 'high', 1)
      };
    });

    byId('yearStamp').textContent = station.length + ' of ' + (last + 1) + ' days from our station';
    var peak = pick(creek, 'high', 1);
    var floor = pick(creek, 'low', -1);
    var hot = pick(station, 'high', 1);
    var cold = pick(station, 'low', -1);
    var onPeak = station.filter(function (d) { return d.date === peak.date; })[0];
    fill('creekHigh', peak.high.toFixed(2));
    fill('creekHighDay', longDate(peak.date));
    fill('wetDay', onPeak ? onPeak.rain.toFixed(2) : '\u2014');
    fill('creekLow', floor.low.toFixed(2));
    fill('creekLowDay', longDate(floor.date));
    fill('highDays', creek.filter(function (d) { return num(d.high) >= HIGH_WATER; }).length);
    if (files[4]) {
      fill('creekRecord', files[4].highest.stage_ft.toFixed(2));
      fill('creekRecordWhen', LONG[monthOf(files[4].highest.date)] + ' ' + files[4].highest.date.slice(0, 4));
    }
    fill('rainTotal', sum(station, 'rain').toFixed(2));
    ['06', '09'].forEach(function (mm) {
      fill('rain' + mm, months[+mm - 1].rain.toFixed(2));
      if (months[+mm - 1].normal) fill('norm' + mm, months[+mm - 1].normal.toFixed(2));
    });
    fill('hot', hot.high);
    fill('hotDay', longDate(hot.date));
    fill('cold', cold.low);
    fill('coldDay', longDate(cold.date));
    fill('ninety', station.filter(function (d) { return d.high >= 90; }).length);

    var missed = airport.filter(function (d) { return !have[d.date] && dayIndex(d.date) <= last; });
    if (down.length) {
      var when = down.map(function (g) {
        return g[0] === g[1] ? 'on ' + longDate(dateAt(g[0])) : 'from ' + longDate(dateAt(g[0])) + ' to ' + longDate(dateAt(g[1]));
      }).join(' and ');
      var wettest = pick(missed, 'rain', 1);
      byId('yearDown').textContent = 'Our station was down ' + when + ', and we don\u2019t count those ' + downDays + ' days. ' +
        (missed.length === downDays ? 'The airport had ' + sum(missed, 'rain').toFixed(2) + ' inches of rain in that time, and ' + wettest.rain.toFixed(2) + ' of it fell on ' + longDate(wettest.date) + '. So our total for the year is probably a little low.' : 'So our total for the year is probably low.');
    } else {
      byId('yearDown').remove();
    }

    drawCreek(creek);
    drawRain(months);
    drawTemps(station, down, missed);
    table(months);

    var wait;
    window.addEventListener('resize', function () {
      clearTimeout(wait);
      wait = setTimeout(function () { redraws.forEach(function (draw) { draw(); }); }, 150);
    });
  }).catch(function (error) { console.error('fivemile-year: ' + error.message); });
}());
