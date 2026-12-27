(function () {
  "use strict";

  /* ==========================================================================
     THE CALENDAR PAGE

     One month. The month either side of it is a step away, and every month the
     site keeps is in the archive room.

     The page used to draw nineteen months at once behind a rail of nineteen
     chips. Joe cut it: a reader opening a calendar wants the month they are
     in, and everything else was furniture standing in front of it. See
     DECISIONS.md 50.

     The engine is fivemile-calendar-core.js, shared with the archive room.
     Nothing in this file knows what Easter is or when the Brookside council
     moves off a holiday. It asks for a month and draws it.
     ========================================================================== */

  var C = window.FivemileCalendar;

  /* The month on screen is the hash, and the hash is the whole of the state.
     A step is a link, the back button works, and the address bar is something
     a reader can send to somebody. */
  function currentMonth(today) {
    var asked = C.parseMonthId(window.location.hash);
    return asked || { year: today.getFullYear(), month: today.getMonth() + 1 };
  }

  function isFirst(m) { return m.year === C.FIRST_YEAR && m.month === 1; }
  function isLast(m)  { return m.year === C.lastYear() && m.month === 12; }

  function shift(m, n) {
    var d = new Date(m.year, m.month - 1 + n, 1);
    return { year: d.getFullYear(), month: d.getMonth() + 1 };
  }

  function dateCount(n) { return C.plural(n, "date", "dates"); }

  /* ------------------------------------------------------------------------
     THE COUNT OF EVERY MONTH

     Worked out once, off the same two sources a drawn month is drawn from,
     and read three times: by the step control, by the picker, and by the
     door. Counting a second time somewhere else is a second answer waiting
     to disagree with the first.
     ------------------------------------------------------------------------ */
  function countMonths(turnings) {
    var last = C.lastYear();
    var out = { total: 0, months: 0, by: {} };
    for (var year = C.FIRST_YEAR; year <= last; year++) {
      for (var month = 1; month <= 12; month++) {
        var n = C.monthItems(year, month, turnings, null).length;
        out.by[C.monthId(year, month)] = n;
        out.total += n;
        out.months++;
      }
    }
    return out;
  }

  function countFor(counts, m) {
    return m ? (counts.by[C.monthId(m.year, m.month)] || 0) : 0;
  }

  /* ------------------------------------------------------------------------
     THE STEP CONTROL

     Three parts across the top of the month: back a month, the month itself,
     forward a month. Each step names the month it goes to and says how many
     dates are in it, which is decision 28 again. A control reading only
     September is a heading with an arrow next to it, and a reader has to spend
     a tap to find out whether September has anything in it at all.

     At the two walls the step is an empty cell rather than a dead button. The
     column stays where it is, so the month title does not slide sideways in
     January.
     ------------------------------------------------------------------------ */
  function stepHtml(target, count, dir) {
    if (!target) return '<span class="mo-step off ' + dir + '" aria-hidden="true"></span>';
    var name = C.MONTH_FULL[target.month - 1];
    var label = (dir === "prev" ? "Back to " : "On to ") + name + " " + target.year;
    /* The count of dates came off in December 2026: Joe found it more than a
       reader needed. See DECISIONS.md 93. */
    var body = '<span class="mo-step-bd"><b>' + name + '</b></span>';
    var arrow = '<span class="mo-arrow" aria-hidden="true">' + (dir === "prev" ? "&lsaquo;" : "&rsaquo;") + "</span>";
    return '<a class="mo-step ' + dir + '" href="#' + C.monthId(target.year, target.month) + '"' +
             ' rel="' + dir + '" aria-label="' + C.esc(label) + '">' +
             (dir === "prev" ? arrow + body : body + arrow) +
           "</a>";
  }

  function navHtml(m, counts, today) {
    var prev = isFirst(m) ? null : shift(m, -1);
    var next = isLast(m)  ? null : shift(m, 1);
    var here = { year: today.getFullYear(), month: today.getMonth() + 1 };
    var away = !(m.year === here.year && m.month === here.month);

    return '<div class="mo-nav">' +
             stepHtml(prev, countFor(counts, prev), "prev") +
             '<div class="mo-now">' +
               '<h1 id="the-month">' + C.MONTH_FULL[m.month - 1] + " " + m.year + "</h1>" +
             "</div>" +
             stepHtml(next, countFor(counts, next), "next") +
           "</div>" +
           '<div class="mo-foot">' +
             pickHtml(m, counts) +
             (away
               ? '<a class="mo-back" href="#' + C.monthId(here.year, here.month) + '">' +
                 "Back to " + C.MONTH_FULL[here.month - 1] + "</a>"
               : "") +
           "</div>";
  }

  /* ------------------------------------------------------------------------
     THE PICKER

     A step is the right control for the month either side and the wrong one
     for next January, which is six taps away and gives a reader nothing on
     the way there. Every month the calendar holds is in here in one tap, and
     each one says how many dates are in it before the tap is spent, which is
     decision 28 again.

     It is a select rather than a grid of chips because on a phone a select is
     the wheel the reader already knows, one thumb and no scrolling past
     thirty five things they did not want. The year is the optgroup, so
     January 2027 is found by looking for 2027 rather than by counting.
     ------------------------------------------------------------------------ */
  function pickHtml(m, counts) {
    var out = "";
    var last = C.lastYear();
    for (var year = C.FIRST_YEAR; year <= last; year++) {
      out += '<optgroup label="' + year + '">';
      for (var month = 1; month <= 12; month++) {
        var id = C.monthId(year, month);
        var on = year === m.year && month === m.month;
        out += '<option value="' + id + '"' + (on ? " selected" : "") + ">" +
                 C.MONTH_FULL[month - 1] + " " + year +
               "</option>";
      }
      out += "</optgroup>";
    }
    return '<select class="mo-pick" id="calPick" aria-label="Go to another month">' + out + "</select>";
  }

  /* ------------------------------------------------------------------------
     THE DOOR

     One panel under the month, built the way the archive hub builds a door:
     three readings and a line, so it says what is behind it before anybody
     spends a tap on it. The figures are counted off the same two sources the
     room itself counts, so the number out here cannot drift from the number
     in there.
     ------------------------------------------------------------------------ */
  function fillDoor(counts) {
    if (!document.getElementById("calArcDates")) return;

    var set = function (id, value) {
      var el = document.getElementById(id);
      if (el) el.textContent = value;
    };
    set("calArcDates", String(counts.total));
    set("calArcMonths", String(counts.months));
    set("calArcSince", "January " + C.FIRST_YEAR);
  }

  /* ------------------------------------------------------------------------
     DAYS

     The month is drawn a day at a time, and each day opens on the same
     dateline the almanac opens on: the day written out, then sunrise, sunset,
     the length of the day and the moon. In the month you are in, the days
     already gone fold into one closed row at the top, so the page opens on
     today. A month stepped back to is shown whole, because somebody went there
     on purpose. See DECISIONS.md 93.
     ------------------------------------------------------------------------ */
  var DAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var shown = [];

  function skyHtml(date) {
    var A = window.FivemileAlmanac;
    if (!A || !A.getSunTimes) return "";
    var sun = A.getSunTimes(date);
    var moon = A.getMoonPhase(date);
    var hours = Math.round(A.dayLengthHours(sun) * 10) / 10;
    return '<ul class="dl-sky">' +
             "<li>Sunrise " + A.formatClock(sun.rise) + "</li>" +
             "<li>Sunset " + A.formatClock(sun.set) + "</li>" +
             "<li>" + hours + " hours of daylight</li>" +
             '<li><i class="dl-mark" role="img" aria-label="' + C.esc(moon.name) + '">' + moon.icon + "</i>" +
               C.esc(moon.name.charAt(0) + moon.name.slice(1).toLowerCase()) + ", " + C.esc(A.moonAgePhrase(date)) + "</li>" +
           "</ul>";
  }

  function stubWithAdd(item) {
    var i = shown.indexOf(item);
    var add = item.word ? "" :
      '<details class="cal-add"><summary>Add to my calendar</summary><div class="cal-to">' +
        '<a href="' + C.esc(googleUrl(item)) + '" target="_blank" rel="noopener">Google Calendar</a>' +
        '<button type="button" data-add="' + i + '">iPhone or Apple Calendar</button>' +
        '<button type="button" data-add="' + i + '">Outlook</button>' +
      "</div></details>";
    return '<div class="cal-item">' + C.stubHtml(item) + add + "</div>";
  }

  /* The sun and moon line is today's only. Joe asked for the almanac's date
     at the top of the calendar, not under every day. See DECISIONS.md 97. */
  function dayHtml(date, list, today) {
    var isToday = date.getTime() === today.getTime();
    return '<section class="cal-day' + (isToday ? " is-today" : "") + '">' +
             '<div class="dateline">' +
               '<h2 class="dl-date">' + DAYS_LONG[date.getDay()] + ", " +
                 C.MONTH_FULL[date.getMonth()] + " " + date.getDate() + "</h2>" +
               (isToday ? skyHtml(date) : "") +
             "</div>" +
             (list.length ? '<div class="rows">' + list.map(stubWithAdd).join("") + "</div>" : "") +
           "</section>";
  }

  function monthHtml(items, m, today) {
    var whole = items.filter(function (it) { return it.word; });
    var days = [];
    var byKey = {};
    items.forEach(function (it) {
      if (it.word) return;
      var key = it.date.getTime();
      if (!byKey[key]) { byKey[key] = []; days.push(it.date); }
      byKey[key].push(it);
    });
    var thisMonth0 = m.year === today.getFullYear() && m.month === today.getMonth() + 1;
    /* Today always gets its dateline in the month you are in, with or
       without a date on it, the way the almanac always opens on today. */
    if (thisMonth0 && !byKey[today.getTime()]) { byKey[today.getTime()] = []; days.push(today); }
    days.sort(function (a, b) { return a - b; });

    var thisMonth = m.year === today.getFullYear() && m.month === today.getMonth() + 1;
    var past = thisMonth ? days.filter(function (d) { return d < today; }) : [];
    var ahead = thisMonth ? days.filter(function (d) { return d >= today; }) : days;

    var out = "";
    if (whole.length) {
      out += '<section class="cal-day cal-whole"><div class="dateline"><h2 class="dl-date">All month</h2></div>' +
             '<div class="rows">' + whole.map(stubWithAdd).join("") + "</div></section>";
    }
    if (past.length) {
      out += '<details class="cal-past"><summary>Earlier in ' + C.MONTH_FULL[m.month - 1] + "</summary>" +
             past.map(function (d) { return dayHtml(d, byKey[d.getTime()], today); }).join("") +
             "</details>";
    }
    out += ahead.map(function (d) { return dayHtml(d, byKey[d.getTime()], today); }).join("");
    return out || '<div class="empty">&mdash;</div>';
  }

  /* ------------------------------------------------------------------------
     ADD TO MY CALENDAR

     Google Calendar opens on a link with the event already filled in, which is
     the one thing that works the same on Android, an iPhone and a computer.
     Everything else takes a file, built in the browser from the row on screen.
     Nothing goes to Google unless somebody taps it. A date with an hour on file
     goes in at that hour, in Central time, with no end, because the end isn't
     known. See DECISIONS.md 93.
     ------------------------------------------------------------------------ */
  function icsDate(d) {
    return d.getFullYear() + C.pad2(d.getMonth() + 1) + C.pad2(d.getDate());
  }
  function icsText(s) {
    return String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  }
  /* The hour as it reads on a clock here, turned into UTC, so a reader's
     calendar has it right wherever the phone thinks it is. */
  function utcStamp(item) {
    var guess = Date.UTC(item.date.getFullYear(), item.date.getMonth(), item.date.getDate(), item.hour, item.minute || 0);
    var here = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", hour: "numeric", hourCycle: "h23" }).format(new Date(guess)));
    var behind = (new Date(guess).getUTCHours() - here + 24) % 24;
    return new Date(guess + behind * 3600000).toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  }
  function hasHour(item) { return typeof item.hour === "number"; }
  function details(item) {
    return [item.blurb, item.shiftNote, item.url, "https://fivemile.now/fivemile-calendar.html"].filter(Boolean).join("\n");
  }
  function googleUrl(item) {
    var when = hasHour(item)
      ? utcStamp(item) + "/" + utcStamp(item)
      : icsDate(item.date) + "/" + icsDate(C.addDays(item.date, 1));
    return "https://calendar.google.com/calendar/render?action=TEMPLATE" +
      "&text=" + encodeURIComponent(item.title) +
      "&dates=" + when +
      "&details=" + encodeURIComponent(details(item)) +
      (hasHour(item) ? "&ctz=America/Chicago" : "") +
      (item.place ? "&location=" + encodeURIComponent(item.place) : "");
  }
  function addToCalendar(item) {
    var ics = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FIVEMILE//Calendar//EN", "CALSCALE:GREGORIAN",
      "BEGIN:VEVENT",
      "UID:" + icsDate(item.date) + "-" + item.title.replace(/[^A-Za-z0-9]+/g, "-").toLowerCase() + "@fivemile.now",
      "DTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "")
    ].concat(hasHour(item)
      ? ["DTSTART:" + utcStamp(item)]
      : ["DTSTART;VALUE=DATE:" + icsDate(item.date), "DTEND;VALUE=DATE:" + icsDate(C.addDays(item.date, 1))]
    ).concat([
      "SUMMARY:" + icsText(item.title),
      "DESCRIPTION:" + icsText(details(item))
    ], item.place ? ["LOCATION:" + icsText(item.place)] : [], ["END:VEVENT", "END:VCALENDAR"]).join("\r\n");
    var blob = new Blob([ics], { type: "text/calendar" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = item.title.replace(/[^A-Za-z0-9 ]+/g, "").trim().replace(/ +/g, "-").toLowerCase() + ".ics";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("button[data-add]");
    if (!b) return;
    var item = shown[Number(b.getAttribute("data-add"))];
    if (item) addToCalendar(item);
  });

  /* ------------------------------------------------------------------------
     DRAWING
     ------------------------------------------------------------------------ */
  function render(turnings, counts, today, opts) {
    var m = currentMonth(today);
    var items = C.monthItems(m.year, m.month, turnings, today);

    var nav = document.getElementById("calNav");
    if (nav) {
      /* The steps and the picker are drawn again with every month, so whoever
         is working them from a keyboard gets put back on the same one. */
      var held = nav.contains(document.activeElement) ? document.activeElement : null;
      var again = !held ? "" : held.id === "calPick" ? "#calPick" :
        held.classList.contains("next") ? "a.mo-step.next" :
        held.classList.contains("prev") ? "a.mo-step.prev" : "#calPick";
      nav.innerHTML = navHtml(m, counts, today);
      var back = again && (nav.querySelector(again) || nav.querySelector("#calPick"));
      if (back) back.focus({ preventScroll: true });
      /* The picker writes the hash and the hashchange draws the month, so it
         goes down the same road a step goes down. Nothing here draws. */
      var pick = document.getElementById("calPick");
      if (pick) {
        pick.addEventListener("change", function () {
          window.location.hash = this.value;
        });
      }
    }

    var rows = document.getElementById("calMonth");
    if (rows) {
      shown = items;
      rows.innerHTML = items.length ? monthHtml(items, m, today) : '<div class="empty">&mdash;</div>';
    }

    document.title = C.MONTH_FULL[m.month - 1] + " " + m.year + " events in Graysville, Cardiff, and Brookside · FIVEMILE";

    /* Somebody arriving on a link to March lands on March. Somebody stepping
       from August to September, with the control already in front of them,
       does not get thrown down the page: the rows change and the control stays
       exactly where their thumb left it. */
    var block = document.getElementById("the-month-block");
    if (block && opts && opts.jump) {
      var top = block.getBoundingClientRect().top;
      if (opts.first || top < 0 || top > window.innerHeight) {
        block.scrollIntoView({ block: "start", behavior: opts.first ? "auto" : "smooth" });
      }
    }
  }

  function boot() {
    var now = new Date();
    var today = C.atNoon(now.getFullYear(), now.getMonth() + 1, now.getDate());

    var stamp = document.getElementById("calStamp");
    if (stamp) {
      stamp.textContent = C.MONTH_FULL[today.getMonth()] + " " + today.getDate() + ", " + today.getFullYear();
    }

    C.loadTurnings().then(function (turnings) {
      var counts = countMonths(turnings);
      var deep = !!C.parseMonthId(window.location.hash);
      render(turnings, counts, today, { jump: deep, first: true });
      fillDoor(counts);

      window.addEventListener("hashchange", function () {
        render(turnings, counts, today, { jump: true, first: false });
      });

      requestAnimationFrame(function () {
        document.querySelectorAll(".reveal").forEach(function (el) { el.classList.add("visible"); });
      });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
