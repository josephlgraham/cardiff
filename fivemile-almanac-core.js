/* ===========================================================================
   FIVEMILE almanac core

   Everything the five almanac-family pages share: the desk rail, the sun and
   moon arithmetic, the small formatting helpers, and the month tables the
   garden and nature desks read.

   This file was cut out of fivemile-almanac.js when the almanac split into
   five pages. The rule is that a table or a calculation used by more than one
   page lives here and nowhere else. The almanac page still owns its own
   rendering, and each desk owns its own, but none of them keeps a second copy
   of the planting year or a second way of working out the moon.

   Load order on every family page: this file, then the page's own script.
   fivemile-season-data.js is separate and stays separate. It is the calendar's
   data and the calendar page reads it too.

   The topographic background, the ticker strip, the masthead creek reading and
   the footer are all fivemile-common.js. Nothing in here touches them.
   =========================================================================== */
(function () {
  "use strict";

  /* The middle of the three, near enough for sun times across towns that sit inside
     four miles of each other. */
  const LAT = 33.640;
  const LON = -86.870;

  const WX_URL = "fivemile-weather.json";
  const WATERSHED_URL = "fivemile-watershed.json";
  const SKY_WATCH_URL = "fivemile-skywatch.json";
  const AIR_QUALITY_URL = "fivemile-air-quality.json";

  /* The gauge the creek reads off. Republic is the only live gauge left in the
     watershed, and a dead gauge answers 200 with zeros rather than failing, so
     the id is pinned here and the link out goes to the real station page. */
  const LEAD_GAUGE_ID = "02457595";
  const LEAD_GAUGE_URL = "https://waterdata.usgs.gov/monitoring-location/02457595/";

  const WDIRS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
  const DAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const DAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  /* -------------------------------------------------------------------------
     THE DESK RAIL

     One definition, five pages. A page calls renderRail with its own key and
     gets the control back with itself lit.
     ------------------------------------------------------------------------- */
  const DESKS = [
    { key: "almanac", href: "fivemile-almanac.html",  mark: "🌊", name: "Almanac" },
    { key: "fishing", href: "fivemile-fishing.html",  mark: "🎣", name: "Fishing" },
    { key: "garden",  href: "fivemile-garden.html",   mark: "🌱", name: "Garden" },
    { key: "sky",     href: "fivemile-nightsky.html", mark: "🌙", name: "Night Sky" },
    { key: "nature",  href: "fivemile-nature.html",   mark: "🍃", name: "Nature", more: " Watch" }
  ];

  /* A segmented control: five parts of one almanac in one bar, the page you
     are on filled in masthead brown. See DECISIONS.md 76.

     Every item carries a mark, the same idiom the gauge tiles and the cells
     inside a department panel use. The marks are the site's own: the creek is
     the wave, fishing the rod, the garden the seedling, the sky the moon,
     nature the leaf. Decoration only, so they are hidden from a screen reader,
     and never the only place a subject is named. The lit page's mark is in
     full color and the other four are drained, so the color says where you are
     before the words do.

     more is the part of a name a phone has no room for. A fifth of a 390px
     screen holds Night Sky and does not hold Nature Watch, so the tail is its
     own span and the stylesheet drops it at that width. */
  function renderRail(currentKey) {
    const host = document.querySelector("[data-desk-rail]");
    if (!host) return;
    host.innerHTML = '<div class="desk-seg">' + DESKS.map((desk) => {
      const current = desk.key === currentKey;
      return '<a class="desk-item" data-desk="' + desk.key + '" href="' + desk.href + '"' +
        (current ? ' aria-current="page"' : "") + ">" +
        '<i class="desk-mark" aria-hidden="true">' + desk.mark + "</i>" +
        '<span class="desk-name">' + escapeHtml(desk.name) +
          (desk.more ? '<span class="desk-more">' + escapeHtml(desk.more) + "</span>" : "") +
        "</span></a>";
    }).join("") + "</div>";
  }

  /* The way back at the foot of a desk page. Written into whatever carries
     data-desk-back, so the four desk pages do not each keep their own copy of
     the markup. */
  function renderBackLink() {
    const host = document.querySelector("[data-desk-back]");
    if (!host) return;
    host.innerHTML = '<a class="desk-back" href="fivemile-almanac.html">' +
      '<span class="a" aria-hidden="true">&larr;</span>' +
      "<span><b>Almanac</b><i>The creek at Republic, yesterday's weather, and the week ahead.</i></span>" +
      "</a>";
  }

  /* The mark on a gauge tile, where the mark itself carries a reading: the
     creek at its level, the creek rising or falling, the moon at its phase.
     The five pages each keep their own paintTile for the value and sentence,
     and this is the one part of a tile that has to agree with the homepage,
     so it lives here rather than in five copies. Silent when the tile is not
     on the page. Decoration by default, labelled when the mark says something
     the tile does not say in words underneath. */
  function setTileMark(id, char, label) {
    const node = document.querySelector("#" + id + "Tile .g-mark");
    if (!node || !char) return;
    node.textContent = char;
    if (label) {
      node.setAttribute("role", "img");
      node.setAttribute("aria-label", label);
      node.removeAttribute("aria-hidden");
    }
  }

  /* -------------------------------------------------------------------------
     DOM AND TEXT HELPERS
     ------------------------------------------------------------------------- */
  function setText(id, value) {
    const node = document.getElementById(id);
    if (node) node.textContent = value;
  }

  function setHTML(id, value) {
    const node = document.getElementById(id);
    if (node) node.innerHTML = value;
  }

  function escapeHtml(value) {
    return String(value === null || value === undefined ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /* Emoji is wrapped so it takes the emoji stack rather than Plus Jakarta
     Sans, which renders several of these as tofu. */
  function iconHtml(icon) {
    return '<i class="emoji" aria-hidden="true">' + escapeHtml(icon) + "</i>";
  }

  function formatInches(value) {
    return Number.isFinite(value) ? value.toFixed(2) + '"' : "—";
  }

  function formatTemp(value) {
    return Number.isFinite(value) ? Math.round(value) + "°" : "—";
  }

  function formatFeet(value) {
    return Number.isFinite(value) ? value.toFixed(2) + " ft" : "—";
  }

  function formatCfs(value) {
    return Number.isFinite(value) ? Math.round(value).toLocaleString("en-US") + " cfs" : "—";
  }

  async function fetchJSON(url) {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error("fetch failed: " + url);
    return response.json();
  }

  /* -------------------------------------------------------------------------
     SUN, MOON, AND THE DATE

     Lifted unchanged from the almanac. The sunrise and sunset arithmetic is
     the NOAA general solar position approximation, accurate to about a minute
     at this latitude and needing no network.
     ------------------------------------------------------------------------- */
  function dayOfYear(date) {
    const start = new Date(date.getFullYear(), 0, 0);
    return Math.floor((date - start) / 86400000);
  }

  /* Today's item from fivemile-fieldcraft.json: the ones whose months take
     in today, in file order, stepped through one a day. The almanac card and
     the fieldcraft page both ask this, so they agree. See DECISIONS.md 105. */
  function fieldcraftInSeason(items, date) {
    const month = date.getMonth() + 1;
    return (Array.isArray(items) ? items : []).filter((item) =>
      item && Array.isArray(item.months) && item.months.indexOf(month) !== -1);
  }

  function fieldcraftForDay(items, date) {
    const season = fieldcraftInSeason(items, date);
    if (!season.length) return null;
    return season[dayOfYear(date) % season.length];
  }

  function formatClock(date) {
    return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  }

  function minutesToTime(date, minutes) {
    const normalized = ((minutes % 1440) + 1440) % 1440;
    const hours = Math.floor(normalized / 60);
    const mins = Math.round(normalized % 60);
    const out = new Date(date);
    out.setHours(hours, mins, 0, 0);
    return out;
  }

  function getSunTimes(date) {
    const day = dayOfYear(date);
    const gamma = 2 * Math.PI / 365 * (day - 1 + ((date.getHours() - 12) / 24));
    const eqtime = 229.18 * (0.000075 + 0.001868 * Math.cos(gamma) - 0.032077 * Math.sin(gamma) - 0.014615 * Math.cos(2 * gamma) - 0.040849 * Math.sin(2 * gamma));
    const decl = 0.006918 - 0.399912 * Math.cos(gamma) + 0.070257 * Math.sin(gamma) - 0.006758 * Math.cos(2 * gamma) + 0.000907 * Math.sin(2 * gamma) - 0.002697 * Math.cos(3 * gamma) + 0.00148 * Math.sin(3 * gamma);
    const latRad = LAT * Math.PI / 180;
    const hourAngle = Math.acos((Math.cos(90.833 * Math.PI / 180) / (Math.cos(latRad) * Math.cos(decl))) - Math.tan(latRad) * Math.tan(decl));
    const timezoneOffsetHours = -date.getTimezoneOffset() / 60;
    const solarNoonMinutes = 720 - (4 * LON) - eqtime + (timezoneOffsetHours * 60);
    const sunriseMinutes = solarNoonMinutes - (hourAngle * 180 / Math.PI) * 4;
    const sunsetMinutes = solarNoonMinutes + (hourAngle * 180 / Math.PI) * 4;
    return { rise: minutesToTime(date, sunriseMinutes), set: minutesToTime(date, sunsetMinutes) };
  }

  function dayLengthHours(sun) {
    return (sun.set - sun.rise) / 3600000;
  }

  function directionFromDegrees(deg) {
    if (!Number.isFinite(deg)) return "Calm";
    return WDIRS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
  }

  /* -------------------------------------------------------------------------
     THE MOON

     The eight phases in order from new. The windows either side of each are
     deliberately not equal. The four named phases are narrow, about twenty two
     hours either side of the exact instant, because a reader told it is a full
     moon should be able to step outside and see one. The crescent and gibbous
     stretches take the rest of the month between them.

     The edges are worked out below rather than written down here. Written down
     they drifted: every one of them used to sit half a window late, so a phase
     began at its exact instant instead of straddling it and the night before a
     full moon was filed under waxing gibbous.
     ------------------------------------------------------------------------- */
  const SYNODIC_MONTH = 29.530588;

  /* The eight, in the engine's order, because that is what indexes into this
     table. What is kept here is the writing and the icon. Which phase the moon
     is in tonight is fivemile-sky.js's answer and not this file's. */
  const MOON_PHASES = [
    { name: "New Moon", icon: "🌑", lore: "Dark nights make stars stronger and animal movement easier to hear than see.", science: "A new moon means the moon is roughly between Earth and the sun, so the lit side faces away from us." },
    { name: "Waxing Crescent", icon: "🌒", lore: "Old almanac readers took the first light as a sign to start adding things back into the week.", science: "The illuminated fraction grows each evening, adding a little more moonlight after sunset." },
    { name: "First Quarter", icon: "🌓", lore: "Half-lit nights are a good time to notice how moonlight changes the feel of fields and creek bends.", science: "From Earth we see half the near side lit because the moon has moved one quarter of the way around its orbit." },
    { name: "Waxing Gibbous", icon: "🌔", lore: "This is when the moon begins to dominate the evening sky and stretch useful light later into the night.", science: "The moon is approaching full, so the visible illuminated portion keeps expanding toward a complete disk." },
    { name: "Full Moon", icon: "🌕", lore: "Bright nights change how the woods look and how people move through them. Even the creek sounds different under a full moon.", science: "The Earth sits roughly between the sun and moon, so the moon's Earth-facing side is fully illuminated." },
    { name: "Waning Gibbous", icon: "🌖", lore: "After full, the bright hours shift later into the night and toward dawn.", science: "The moon is still mostly lit, but the illuminated area shrinks a little each night after full." },
    { name: "Last Quarter", icon: "🌗", lore: "Morning people notice this one first. It hangs over the early day rather than the evening.", science: "Again we see a half-lit moon, but now it is the opposite half compared with first quarter." },
    { name: "Waning Crescent", icon: "🌘", lore: "The moon gives back the night a little at a time before the cycle resets.", science: "Only a thin illuminated slice remains visible before the moon returns to new." }
  ];

  /* Days since new, from the sky engine, which takes it off the real angle
     between the moon and the sun rather than counting mean months off a known
     new moon. A mean count runs up to about half a day either side of the
     truth, which is enough to name the wrong phase, and for a while here it
     did.

     The fallback is that mean count, for a page that shows a phase without
     loading the engine. Every page that shows one loads it, so the fallback
     should never run. It is kept honest anyway: the epoch below is the new
     moon of 2000 January 6 at 18:14 UT, given in UT rather than in whatever
     zone the reader's browser is set to. */
  function moonAge(date) {
    const sky = window.FivemileSky;
    if (sky) return sky.moonAge(date);
    const knownNew = Date.UTC(2000, 0, 6, 18, 14);
    return (((date - knownNew) / 86400000) % SYNODIC_MONTH + SYNODIC_MONTH) % SYNODIC_MONTH;
  }

  /* How far into the cycle, for the stamp under a phase. Two pages want the
     same words, so they are written once. The count is whole days because a
     decimal on a moon is a number nobody asked for. */
  function moonAgePhrase(date) {
    const days = Math.round(moonAge(date));
    return days + (days === 1 ? " day in" : " days in");
  }

  /* Which of the eight, tonight. The engine decides and this hands back the
     entry that goes with it, so the phase named on the almanac, on the night
     sky page and on the news page is one decision made in one place.

     Without the engine it falls back to the nearest eighth of the mean month,
     which is a coarser answer and deliberately so: the window rules are the
     engine's and there is no second copy of them here to fall out of step. */
  function getMoonPhase(date) {
    const sky = window.FivemileSky;
    if (sky) return MOON_PHASES[sky.moonPhase(date).index];
    const eighth = SYNODIC_MONTH / 8;
    return MOON_PHASES[Math.round(moonAge(date) / eighth) % 8];
  }

  /* The next time the moon reaches a named phase. The engine answers with the
     instant, which is the date the calendar prints for the harvest moon, so
     the two pages name the same night.

     It used to walk forward a day at a time looking for the first day the
     phase window covered, and a window opens about twenty two hours early, so
     a full moon late in the evening came back as the morning after. The walk
     is still here for a page with no engine, and it is still a day late on
     those. See DECISIONS.md 67. */
  function nextMoonPhase(date, name) {
    const sky = window.FivemileSky;
    if (sky) return sky.nextMoonPhase(date, name);
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    for (let i = 1; i <= 40; i += 1) {
      const probe = new Date(start);
      probe.setDate(start.getDate() + i);
      const before = new Date(probe.getTime() - 86400000);
      if (getMoonPhase(probe).name === name && getMoonPhase(before).name !== name) return probe;
    }
    return null;
  }

  /* -------------------------------------------------------------------------
     WEATHER READINGS

     The station file is written by the daily Ambient Weather pull. Everything
     below turns a reading into a sentence, which is the almanac's whole job. A
     number with no meaning attached is a widget.
     ------------------------------------------------------------------------- */
  function weatherCondition(cur) {
    const temp = Number(cur.temp);
    const humidity = Number(cur.humidity);
    const hourlyRain = Number(cur.hourlyRain || cur.precipRate || 0);
    const solar = Number(cur.solarRadiation || 0);
    const wind = Number(cur.windSpeed || 0);
    const hour = new Date().getHours();
    if (hourlyRain > 0.05) return "Rain";
    if (solar > 700) return "Sunny";
    if (solar > 350) return "Partly cloudy";
    if (solar < 30 && hour > 7 && hour < 19) return "Overcast";
    if (temp > 90) return "Hot";
    if (temp > 76) return humidity > 72 ? "Warm & humid" : "Warm";
    if (temp > 58) return wind > 12 ? "Breezy" : "Mild";
    return "Cold";
  }

  function conditionIcon(condition) {
    if (condition === "Rain") return "🌧";
    if (condition === "Sunny") return "☀️";
    if (condition === "Hot") return "🌡";
    if (condition === "Overcast") return "☁️";
    if (condition === "Breezy") return "🌬";
    if (condition === "Cold") return "🥶";
    if (condition === "Warm & humid") return "💧";
    return "🌤";
  }

  function pressureNote(pressureIn) {
    if (!Number.isFinite(pressureIn)) return { label: "Steady", note: "No pressure signal available.", icon: "🧭" };
    if (pressureIn >= 30.15) return { label: "High and settled", note: "Usually steadier skies and more predictable creek conditions.", icon: "📈" };
    if (pressureIn >= 29.95) return { label: "Moderate", note: "A fair-weather middle ground with no strong front signal.", icon: "🧭" };
    return { label: "Lower pressure", note: "Often means a front is near or the air is turning more unsettled.", icon: "🌦️" };
  }

  function groundCondition(precipTotal, humidity) {
    if (precipTotal >= 0.3) return { title: "Soft and muddy", note: "The ground is soaking up rain right now.", icon: "🫧" };
    if (precipTotal >= 0.05) return { title: "Freshly damp", note: "The ground is soft, and the creek banks will be slick.", icon: "🥾" };
    if (humidity >= 80) return { title: "Holding moisture", note: "The shade and the low spots will stay damp longer than open ground.", icon: "🌿" };
    if (humidity >= 60) return { title: "Normal footing", note: "The ground isn't too dry or too wet in most spots.", icon: "🪵" };
    return { title: "Dry on top", note: "Open ground will dry out faster than the shade along the creek.", icon: "☀️" };
  }

  /* Normalized station reading, or null when the file is not answering. Every
     desk that wants the weather calls this rather than reaching into the JSON
     shape itself, so a change to the feed is one edit. */
  async function readWeather() {
    try {
      const data = await fetchJSON(WX_URL);
      const cur = data.current;
      if (!cur) return null;
      const wx = {
        temp: Math.round(Number(cur.temp)),
        feels: Math.round(Number(cur.feelsLike || cur.feels || cur.temp)),
        humidity: Math.round(Number(cur.humidity || 0)),
        windSpeed: Number(cur.windSpeed || 0),
        windDir: cur.windDir || "Calm",
        precipRate: Number(cur.hourlyRain || cur.precipRate || 0),
        precipTotal: Number(cur.dailyRain || cur.precipTotal || 0),
        pressureIn: Number(cur.pressure || cur.pressureIn || 0),
        uv: Number(cur.uv),
        obsTime: cur.lastUpdated || cur.obsTime,
        condition: cur.condition || weatherCondition(cur)
      };
      wx.raw = data;
      return wx;
    } catch (error) {
      return null;
    }
  }

  /* The lead gauge, or null. Same contract as readWeather. */
  async function readCreek() {
    try {
      const data = await fetchJSON(WATERSHED_URL);
      const gauges = Array.isArray(data.gauges) ? data.gauges : [];
      const lead = gauges.find((gauge) => gauge.id === (data.leadGaugeId || LEAD_GAUGE_ID)) ||
        gauges.find((gauge) => gauge.role === "lead") || gauges[0] || null;
      if (!lead) return null;
      return {
        gauge: lead,
        stage: Number(lead.stage_ft),
        discharge: Number(lead.discharge_cfs),
        trend: lead.trend || "steady",
        /* Feet an hour, signed. The gauge reports it and nothing was reading
           it, which left the fishing desk calling a creek coming up an inch a
           day and one coming up a foot an hour by the same word. */
        riseRate: Number(lead.rise_rate_ft_per_hr),
        /* Republic reports both of these alongside the stage and Sayre does
           not, so either can come back as NaN and every caller has to cope
           with that rather than assume a number. A water temperature measured
           in the water is worth a great deal more than one worked out from the
           air, and nothing on this site was reading it. */
        waterTemp: Number(lead.water_temp_f),
        oxygen: Number(lead.dissolved_oxygen_mgl),
        history: Array.isArray(lead.stage_history) ? lead.stage_history : [],
        summary: data.summary || "",
        rain: data.rainContext || null,
        updatedAt: data.updatedAt || lead.updated_at || null,
        raw: data
      };
    } catch (error) {
      return null;
    }
  }

  /* What a stage reading means to somebody standing on the bank. The bands and
     the wording are the almanac's own and predate the split. A creek read is
     never a safety clearance: the top band tells a reader to respect the water,
     it does not tell anybody the water is fine.

     phrase is the band as it sits inside a sentence, after "the creek is". A
     label is a heading and does not read aloud: "the creek is creek-peeking
     level" is nobody's English. */
  function creekMood(stage) {
    /* The lines are fivemile-common.js's, which every page loads first. */
    const lines = window.FivemileCreekLines;
    if (!Number.isFinite(stage)) {
      return { icon: "📡", label: "Gauge watch", phrase: "", boat: "Desk lamp only", note: "Waiting on a fresh creek read." };
    }
    if (stage < lines.wadable) {
      return { icon: "🥾", label: "Low and wadable", phrase: "low and wadable", boat: "Boot water", note: "More boots than boat at this level." };
    }
    if (stage < lines.lively) {
      return { icon: "🛶", label: "Creek-peeking level", phrase: "up enough to look lively", boat: "Canoe daydream", note: "Enough water to look lively without feeling pushy." };
    }
    if (stage < lines.high) {
      return { icon: "🚣", label: "Moving with purpose", phrase: "moving with purpose", boat: "Paddle craft energy", note: "The channel has more muscle and less loafing." };
    }
    return { icon: "🛟", label: "High-water caution", phrase: "running high", boat: "No joke boat water", note: "Fast, higher water deserves a respectful eye." };
  }

  /* What a dissolved oxygen reading means to a fish, and to somebody deciding
     whether to bother going. Milligrams per litre, straight off the Republic
     gauge, which is a measurement almost no creek this size gets published.

     The bands are the ordinary fisheries ones: above 7 nothing is limited by
     oxygen, 5 to 7 is comfortable, 4 to 5 is where feeding falls off, and
     under 4 warm water fish are under real stress. Cold water holds more
     oxygen than warm water can, which is why the worst reading of the year
     here lands in an August calm rather than in January, and why the hardest
     month to catch anything is the hottest one and not the coldest.

     The mark is the bubbles. groundCondition uses the same character for soft
     muddy ground, and that is not the collision decision 51 is about: this is
     a subject mark on a gauge tile and that is a state icon inside a sentence,
     which is the same distinction as the creek being the wave on a tile and an
     arrow when it is rising.

     A reading about the water is never a clearance to eat what comes out of
     it. The advisory says that and it is a block of its own. */
  function oxygenNote(mgl) {
    if (!Number.isFinite(mgl)) {
      return { label: "Not reporting", verdict: "fair", icon: "🫧", note: "The gauge is not sending an oxygen reading right now." };
    }
    if (mgl >= 7) return { label: "Plenty", verdict: "good", icon: "🫧", note: "Nothing in this creek is short of oxygen at that level." };
    if (mgl >= 5) return { label: "Comfortable", verdict: "good", icon: "🫧", note: "Enough for everything here to feed normally." };
    if (mgl >= 4) return { label: "Getting thin", verdict: "fair", icon: "🫧", note: "Low enough that fish feed less and hold where the water is moving." };
    if (mgl >= 3) return { label: "Low", verdict: "slow", icon: "🫧", note: "Warm water fish are working for breath at this level and they are not eating much." };
    return { label: "Very low", verdict: "tough", icon: "🫧", note: "That is stress rather than fishing weather. What is left will be in the riffles." };
  }

  /* Rising, falling, holding. The arrows rather than the chart glyphs, because
     the homepage marks the creek the same way on its own gauge tile and one
     creek should not be going up in two different alphabets. */
  function trendEmoji(trend) {
    if (trend === "rising") return "⬆️";
    if (trend === "falling") return "⬇️";
    return "🟰";
  }

  function estimateWaterTemp(temp, monthIndex) {
    const seasonalOffset = [-8, -8, -6, -4, -2, 0, 2, 2, 0, -2, -5, -7][monthIndex];
    return Math.max(40, Math.min(86, Math.round(temp + seasonalOffset)));
  }

  /* The daily ratings the fishing desk and the almanac both show. Three stars
     is the ceiling and it is not generous: a creek is a creek. */
  function fishingRows(wx) {
    const water = estimateWaterTemp(wx.temp, new Date().getMonth());
    const pressure = pressureNote(wx.pressureIn);
    const catfishScore = (wx.condition === "Rain" ? 3 : 2) + (water >= 58 ? 1 : 0);
    const bassScore = (pressure.label === "High and settled" ? 3 : 2) + (water >= 55 && water <= 75 ? 1 : 0);
    const breamScore = water >= 68 ? 3 : 2;
    return [
      {
        key: "catfish",
        icon: "🐟",
        stars: catfishScore >= 4 ? "★★★" : "★★",
        cls: catfishScore >= 4 ? "f-good" : "f-mid",
        name: "Catfish",
        note: wx.condition === "Rain" ? "Fresh color and moving water can make the creek feel alive for catfish." : "Stable warm water keeps catfish worth a try around deeper bends and cover."
      },
      {
        key: "bass",
        icon: "🐠",
        stars: bassScore >= 4 ? "★★★" : "★★",
        cls: bassScore >= 4 ? "f-good" : "f-mid",
        name: "Largemouth and spotted bass",
        note: pressure.label === "High and settled" ? "Settled weather helps fish hold more predictable edges and ambush cover." : "A changing barometer can scatter bass, so slow down and fish the obvious structure."
      },
      {
        key: "bream",
        icon: "🐡",
        stars: breamScore >= 3 ? "★★★" : "★",
        cls: breamScore >= 3 ? "f-good" : "f-low",
        name: "Bream",
        note: water >= 68 ? "Warm shallows and quiet banks make bluegill and shellcracker a solid bet." : "They are still around, but the bite usually improves once the water warms more."
      }
    ];
  }

  function bestFishingWindow(wx) {
    if (wx.temp >= 82) return { time: "First light", icon: "🌅", note: "Cooler water and softer light help." };
    if (wx.condition === "Rain") return { time: "Before the shower", icon: "🌦️", note: "Pressure changes can wake things up briefly." };
    return { time: "Late afternoon", icon: "🌇", note: "A stable evening window looks strongest." };
  }

  /* -------------------------------------------------------------------------
     THE YEAR GRID

     The fishing, garden, and nature desks each carry a twelve month table, and
     each of them drew it in January to December order with the current month
     outlined somewhere in the middle. That is a reference table pretending to
     be a page: in August a reader met seven months that had already gone
     before reaching the one they are standing in.

     It reads from where the reader is now. This month first, then forward
     round the year, and only three of them until the rest is asked for. The
     three are this month and the two coming, which is the horizon anybody
     plans a garden or a fishing trip on.

     One function, three desks, because three copies of a twelve month loop is
     how the three of them drifted apart in the first place. A desk hands over
     its host, its button, and a function that turns a month index into a lead
     and a note.
     ------------------------------------------------------------------------- */
  const YEAR_PREVIEW = 3;

  function renderMonthYear(hostId, toggleId, monthIndex, entryFor, options) {
    const host = document.getElementById(hostId);
    if (!host) return;
    const opts = options || {};
    const order = [];
    for (let step = 0; step < 12; step += 1) order.push((monthIndex + step) % 12);

    function draw(expanded) {
      const shown = expanded ? order : order.slice(0, YEAR_PREVIEW);
      host.innerHTML = shown.map(function (i) {
        const entry = entryFor(i) || {};
        return '<div class="month-cell' + (i === monthIndex ? " on" : "") + '">' +
          '<div class="month-name">' + escapeHtml(MONTHS_LONG[i]) + "</div>" +
          '<div class="month-lead">' + escapeHtml(entry.lead || "") + "</div>" +
          '<div class="month-note">' + escapeHtml(entry.note || "") + "</div>" +
          "</div>";
      }).join("");

      const toggle = document.getElementById(toggleId);
      if (!toggle) return;
      toggle.hidden = false;
      toggle.textContent = expanded ? "Show this month and the two ahead" : "Show the rest of the year";
      toggle.setAttribute("aria-expanded", expanded ? "true" : "false");
      toggle.onclick = function () { draw(!expanded); };
      if (opts.stampId) {
        setText(opts.stampId, expanded
          ? "All twelve, from " + MONTHS_LONG[monthIndex]
          : MONTHS_LONG[monthIndex] + " and the two ahead");
      }
    }

    draw(false);
  }

  /* -------------------------------------------------------------------------
     THE PLANTING YEAR

     Zone 7b to 8a, creek bottomland. The two frost dates the whole table hangs
     off are the ones already carried in fivemile-season-data.js: last spring
     frost around March 20, first fall frost around November 15. They are not
     restated as data here, so there is one place to correct them.

     Timing follows the Alabama Cooperative Extension planting guide for
     Central Alabama. The garden page carries the link and says so, because a
     planting date with no source is somebody's opinion.
     ------------------------------------------------------------------------- */
  const PLANTING_GUIDE = {
    0: {
      tag: "Steady winter work",
      lead: "Not much goes in the ground this month. It's a good time to plan.",
      note: "Order your seed and keep the winter greens picked. Think about what didn't work last year.",
      items: [
        { icon: "🥬", name: "Collards and mustard", action: "Harvest", note: "Keep cutting the outside leaves. Cold weather makes them sweeter." },
        { icon: "🧅", name: "Onion starts", action: "Plan", note: "Order little onion plants now, so you have them when it warms up late in the winter." },
        { icon: "🌱", name: "Seed order", action: "Plan", note: "If you'll start plants inside, order the seed this month so they're ready on time." }
      ]
    },
    1: {
      tag: "The first opening",
      lead: "You can start digging again, and the first crops that like cool weather go in.",
      note: "People here have always put in potatoes and English peas in February.",
      items: [
        { icon: "🥔", name: "Irish potatoes", action: "Plant", note: "Plant in the middle of February, once the ground is dry enough to dig." },
        { icon: "🫘", name: "English peas", action: "Plant", note: "They like it cool, so it's better to be early than late." },
        { icon: "🌱", name: "Tomato and pepper seed", action: "Start", note: "Start them inside now, and they'll be ready to go out after the last frost." }
      ]
    },
    2: {
      tag: "Cool season opens",
      lead: "It's a busy month. Plants that can take a light frost go in now.",
      note: "The last frost is around March 20, so tomatoes and other tender plants have to wait.",
      items: [
        { icon: "🥕", name: "Carrots and radishes", action: "Plant", note: "Plant the seed right in loose dirt. If your garden is low, make sure water doesn't stand in it first." },
        { icon: "🥬", name: "Lettuce and spinach", action: "Plant", note: "Plant a little every week or two, not all at once. When it gets warm they go to seed and turn bitter." },
        { icon: "🥦", name: "Broccoli and cabbage", action: "Set out", note: "Set out young plants. They can take a light frost. If you start from seed now, it's usually too late." }
      ]
    },
    3: {
      tag: "The main planting",
      lead: "The last frost is likely over, and the summer garden goes in.",
      note: "This is the biggest planting month of the year around here.",
      items: [
        { icon: "🍅", name: "Tomatoes", action: "Set out", note: "Put your plants out after the last frost. Stake them the same day." },
        { icon: "🫑", name: "Peppers", action: "Set out", note: "They like the dirt warmer than tomatoes do, so wait for the second half of April." },
        { icon: "🫘", name: "Beans", action: "Plant", note: "You can plant snap beans all through April. Get pole beans in during the first three weeks." },
        { icon: "🌽", name: "Corn", action: "Plant", note: "Plant a few short rows side by side, not one long one. The wind has to blow pollen from plant to plant to make full ears." }
      ]
    },
    4: {
      tag: "Heat crops in",
      lead: "The last of the summer garden goes in, and you start picking.",
      note: "Okra, southern peas and sweet potatoes go in now and keep going all summer.",
      items: [
        { icon: "🌿", name: "Okra", action: "Plant", note: "It likes hot dirt. If you plant it too early, it just sits there." },
        { icon: "🫘", name: "Southern peas", action: "Plant", note: "Field peas and crowders can take heat that stops most other plants." },
        { icon: "🍠", name: "Sweet potato slips", action: "Set out", note: "Slips are the little sprouts you plant. Put them out once the nights stay warm, and the vines will grow all summer." }
      ]
    },
    5: {
      tag: "Tending and picking",
      lead: "You won't plant much now. Keep things watered and pick every day.",
      note: "A garden by the creek dries out in some spots before others. Check the low corner before you water all of it.",
      items: [
        { icon: "🍅", name: "Tomatoes", action: "Harvest", note: "Pick them when they first start to turn and let them ripen inside. That way the birds don't get them and they don't split." },
        { icon: "🥒", name: "Cucumbers and squash", action: "Harvest", note: "Pick them small and pick often. If you leave a big one on, the plant slows down and makes less." },
        { icon: "🌿", name: "Mulch", action: "Tend", note: "Put down straw or leaves now, and the ground will stay damp longer in July." }
      ]
    },
    6: {
      tag: "The hard middle",
      lead: "It's hot, and what you planted in spring is about done. Now you start on the fall garden.",
      note: "Late July is the time for fall tomatoes, and for starting broccoli and cabbage from seed.",
      items: [
        { icon: "🌽", name: "Okra and southern peas", action: "Harvest", note: "These two keep going in heat that finishes off most other plants." },
        { icon: "🍅", name: "Fall tomatoes", action: "Set out", note: "Put out new plants in late July, and you can have tomatoes until frost." },
        { icon: "🥦", name: "Broccoli and cabbage seed", action: "Start", note: "Start broccoli, cabbage and collards now, and put the plants out in September." }
      ]
    },
    7: {
      tag: "Turning to fall",
      lead: "It's time to plant for fall and pull up what's left from spring.",
      note: "You can plant greens all through August, and they'll last into winter.",
      items: [
        { icon: "🥬", name: "Collards", action: "Plant", note: "Plant the seed right in the garden. Cut the outside leaves as you need them, all winter long." },
        { icon: "🌱", name: "Turnips and mustard", action: "Plant", note: "Plant now and you can pick well into winter. The turnips get sweeter after the first frost." },
        { icon: "🌱", name: "Clear spring beds", action: "Tend", note: "Pull up the old plants. Bugs live in them if you leave them standing." }
      ]
    },
    8: {
      tag: "The fall garden",
      lead: "Plants that like cool weather go in, and it's nicer to be outside again.",
      note: "September is a good, steady month to plant.",
      items: [
        { icon: "🥦", name: "Broccoli and cabbage", action: "Set out", note: "The plants you started in July go out now, and you'll cut them late in the fall." },
        { icon: "🥬", name: "Collards and turnips", action: "Plant", note: "This is what people here have always planted in fall. They taste better after the first frost." },
        { icon: "🧄", name: "Garlic", action: "Plan", note: "Order it now. You'll plant it late in October when the ground cools off." }
      ]
    },
    9: {
      tag: "Last plantings",
      lead: "This is your last chance to plant. What goes in now will stay in all winter.",
      note: "Garlic and a cover crop won't do much for you now, but you'll be glad next year.",
      items: [
        { icon: "🧄", name: "Garlic", action: "Plant", note: "Break it into cloves and plant them once the ground cools. It'll be ready in June." },
        { icon: "🥬", name: "Spinach and lettuce", action: "Plant", note: "They'll make it through most winters here if you cover them or plant them out of the wind." },
        { icon: "🌱", name: "Cover crop", action: "Plant", note: "That's something like clover or rye that you plant to hold the dirt. Without it, winter rain washes the dirt away." }
      ]
    },
    10: {
      tag: "Frost arrives",
      lead: "The first frost comes around the middle of the month, and that's the end of the summer garden.",
      note: "On clear, still nights the low ground by the creek can get frost before the ridges do.",
      items: [
        { icon: "🥬", name: "Greens", action: "Harvest", note: "Collards, kale and turnip greens all taste better after a frost." },
        { icon: "🍂", name: "Beds", action: "Tend", note: "Cover any bare dirt with leaves or straw before the winter rain washes it away." },
        { icon: "🧄", name: "Garlic", action: "Watch", note: "If you see green tips coming up, that's fine. Leave it alone." }
      ]
    },
    11: {
      tag: "Rest and repair",
      lead: "There's nothing to plant, so it's a good time to fix things.",
      note: "Work on your tools and your fences. Write down what you want to do different next year.",
      items: [
        { icon: "🥬", name: "Winter greens", action: "Harvest", note: "Keep cutting. The cold makes collards and kale sweeter." },
        { icon: "🧄", name: "Garlic", action: "Watch", note: "Leave it covered and let the roots grow over the winter." },
        { icon: "🌱", name: "Cover beds", action: "Rest", note: "Cover the dirt with leaves now, and it'll be better to work with in spring." }
      ]
    }
  };

  function plantActionClass(action) {
    if (/plant|set out|start/i.test(action)) return "pa-plant";
    if (/harvest/i.test(action)) return "pa-harvest";
    return "pa-wait";
  }

  /* The two frost dates, looked up by id in fivemile-season-data.js so the
     garden desk and the almanac card cannot drift apart from the calendar. That
     file numbers its months from one, the way a person writes a date, and
     everything here is a JavaScript month index.

     The fallbacks match what that file currently carries and exist only so a
     page still says something if the data file fails to load. */
  const FROST_FALLBACK = {
    spring: { month: 2, day: 20, label: "Around Mar 20" },
    fall: { month: 10, day: 15, label: "Around Nov 15" }
  };

  function frostDates() {
    const source = window.CardiffSeasonData;
    const entries = source && Array.isArray(source.entries) ? source.entries : [];
    function find(id, fallback) {
      const entry = entries.find(function (item) { return item.id === id; });
      if (!entry || !Number.isFinite(entry.month) || !Number.isFinite(entry.day)) return fallback;
      return { month: entry.month - 1, day: entry.day, label: entry.windowLabel || fallback.label };
    }
    return {
      spring: find("last-spring-frost", FROST_FALLBACK.spring),
      fall: find("first-fall-frost", FROST_FALLBACK.fall)
    };
  }

  function nextOccurrence(date, marker) {
    const today = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const thisYear = new Date(date.getFullYear(), marker.month, marker.day);
    return thisYear >= today ? thisYear : new Date(date.getFullYear() + 1, marker.month, marker.day);
  }

  function daysBetween(a, b) {
    return Math.round((b - a) / 86400000);
  }

  /* Whichever frost date comes round next, and how far off it is. */
  function nextFrost(date) {
    const frost = frostDates();
    const today = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const spring = nextOccurrence(date, frost.spring);
    const fall = nextOccurrence(date, frost.fall);
    const next = spring < fall
      ? { when: spring, kind: "Last spring frost" }
      : { when: fall, kind: "First fall frost" };
    next.days = daysBetween(today, next.when);
    next.label = MONTHS_SHORT[next.when.getMonth()] + " " + next.when.getDate();
    next.dates = frost;
    return next;
  }

  /* -------------------------------------------------------------------------
     THE NATURE YEAR

     What is moving, blooming, calling, or changing, month by month. Written as
     things a reader can go outside and check, not as claims about particular
     animals in particular places.
     ------------------------------------------------------------------------- */
  const NATURE_GUIDE = {
    0: {
      tag: "Bare woods",
      lead: "The quietest month, and the easiest one for seeing into the woods.",
      items: [
        { icon: "🦆", title: "Winter birds on the move", note: "Creek edges and open fields stay busy with mixed flocks while the hardwood canopy is bare." },
        { icon: "🌤", title: "Clear-sky tracking", note: "Low leaves and soft ground make it easier to read prints and crossings after a cold night." },
        { icon: "🌿", title: "Moss brightens first", note: "Even in the quietest month, wet banks glow green before almost anything else does." }
      ]
    },
    1: {
      tag: "First stirrings",
      lead: "The first signs that the year has turned, and most of them are heard before they are seen.",
      items: [
        { icon: "🐸", title: "First frog talk", note: "Warm evenings can wake up the earliest calls from wet ground near the creek." },
        { icon: "🌼", title: "Edges start greening", note: "Sunny fence lines and ditch banks begin the spring show before the woods do." },
        { icon: "🪶", title: "Swelling buds", note: "Maples and elms show color in the twigs well before anything opens." }
      ]
    },
    2: {
      tag: "Green-up",
      lead: "The month everything happens at once.",
      items: [
        { icon: "🌸", title: "Understory blooms", note: "Redbud and dogwood mark the woods edges before the canopy closes over them." },
        { icon: "🐦", title: "Migrants arriving", note: "The dawn chorus gets noticeably longer and more crowded through the month." },
        { icon: "🐝", title: "First pollinators", note: "Early bees work whatever is open, which in March is mostly maples and fruit trees." }
      ]
    },
    3: {
      tag: "Full spring",
      lead: "Peak birdsong, peak green, and the creek at its most alive.",
      items: [
        { icon: "🐦", title: "Peak dawn chorus", note: "The half hour before sunrise is the loudest it will be all year." },
        { icon: "🦋", title: "Butterflies working", note: "Warm still afternoons bring them to damp ground along the creek edges." },
        { icon: "🌿", title: "Canopy closes", note: "Once the leaves are out the woods floor goes dark and the spring flowers finish." }
      ]
    },
    4: {
      tag: "Nesting",
      lead: "Loud, busy, and the month to leave young animals exactly where you find them.",
      items: [
        { icon: "🪺", title: "Nests everywhere", note: "If you find young alone, leave them. The adult is almost always nearby and waiting on you to go." },
        { icon: "🐢", title: "Turtles crossing", note: "They move to lay eggs this time of year, which is why they turn up on roads." },
        { icon: "🌾", title: "Grass heads up", note: "Field edges set seed, and that is what the seed-eating birds spend June on." }
      ]
    },
    5: {
      tag: "Early summer",
      lead: "The noise moves from birds to insects.",
      items: [
        { icon: "🪲", title: "Fireflies", note: "Damp low ground along the creek holds them longest after dark." },
        { icon: "🦗", title: "Night insects take over", note: "The evening soundscape shifts from birdsong to a steady insect wall." },
        { icon: "🌻", title: "Roadside bloom", note: "Unmowed edges carry more flower than anywhere else this month." }
      ]
    },
    6: {
      tag: "High summer",
      lead: "Everything moves early or late and hides in the middle of the day.",
      items: [
        { icon: "🦎", title: "Midday shutdown", note: "Look at first light and last light. The middle of a July day is empty on purpose." },
        { icon: "💧", title: "Water draws everything", note: "A shrinking creek concentrates tracks and birds at the few reliable spots." },
        { icon: "🌿", title: "Second growth", note: "Anything cut or browsed in spring is putting on soft new leaf now." }
      ]
    },
    7: {
      tag: "Late summer",
      lead: "The soundscape peaks and the first hints of fall show up in the light.",
      items: [
        { icon: "🦗", title: "Cicadas and katydids", note: "The loudest weeks of the year, and the easiest ones for learning calls by ear." },
        { icon: "🦋", title: "Late butterflies", note: "Goldenrod and ironweed start pulling the late-season insects into the open." },
        { icon: "🌾", title: "Seed set", note: "Grasses and weeds finish seeding, which sets up the whole autumn food supply." }
      ]
    },
    8: {
      tag: "The turn",
      lead: "Migration starts, and the heat finally breaks.",
      items: [
        { icon: "🐦", title: "Southbound migration", note: "Small birds move through in waves, mostly overnight and mostly unnoticed." },
        { icon: "🌼", title: "Goldenrod peak", note: "The single most important late-season nectar source in these fields." },
        { icon: "🌰", title: "Mast starts dropping", note: "Acorns and hickory nuts begin coming down, which moves every animal that eats them." }
      ]
    },
    9: {
      tag: "Color and mast",
      lead: "The woods change color and the ground fills up with food.",
      items: [
        { icon: "🍂", title: "Leaf color", note: "The creek bottoms usually turn later than the ridges, and hold color longer." },
        { icon: "🐿", title: "Caching season", note: "Squirrels are burying more than they will ever find, which is how oaks travel." },
        { icon: "🕷", title: "Orb weavers", note: "The big webs across a path in October have been there all year, just smaller." }
      ]
    },
    10: {
      tag: "First frost",
      lead: "The frost date lands mid-month and the year closes down fast after it.",
      items: [
        { icon: "❄️", title: "Frost changes the menu", note: "Persimmons stop puckering and greens sweeten. Both happen the same week." },
        { icon: "🦅", title: "Bare-canopy birding", note: "Once the leaves drop the same birds that were invisible in July are obvious." },
        { icon: "🍃", title: "Leaf fall finishes", note: "The creek fills with leaf litter, which is what feeds the whole aquatic system." }
      ]
    },
    11: {
      tag: "Winter woods",
      lead: "Cold, open, and the best month of the year for actually seeing things.",
      items: [
        { icon: "🦉", title: "Owls calling", note: "Great horned owls start their nesting season in the middle of winter, not spring." },
        { icon: "🐾", title: "Tracks hold", note: "Frost and mud both take a print well, and there is nothing growing to cover it." },
        { icon: "🌲", title: "Evergreens stand out", note: "Cedar, pine, and holly are the only green left, which makes them easy to map." }
      ]
    }
  };

  /* -------------------------------------------------------------------------
     METEOR SHOWERS

     The seven named showers worth a look from a backyard in Jefferson County.
     Peak dates shift a day either way from year to year, which is why every
     line reads around.
     ------------------------------------------------------------------------- */
  const METEOR_SHOWERS = [
    { name: "Quadrantids", month: 0, day: 3, note: "A short, sharp peak that rewards a cold pre-dawn watch." },
    { name: "Lyrids", month: 3, day: 22, note: "One of spring's dependable meteor checks when the sky stays dark enough." },
    { name: "Eta Aquariids", month: 4, day: 5, note: "Best before dawn, with fast meteors and a low radiant from our latitude." },
    { name: "Perseids", month: 7, day: 12, note: "The annual crowd favorite, best after midnight and before the first hint of dawn." },
    { name: "Orionids", month: 9, day: 21, note: "A strong fall shower tied to Halley's Comet, often best in the late-night hours." },
    { name: "Leonids", month: 10, day: 17, note: "Usually modest now, but still one of the named fall events worth a look." },
    { name: "Geminids", month: 11, day: 13, note: "Often the steadiest rich shower of the whole year if the moon cooperates." }
  ];

  function nextMeteorShower(date) {
    const year = date.getFullYear();
    return METEOR_SHOWERS
      .map((shower) => {
        let when = new Date(year, shower.month, shower.day);
        if (when < date) when = new Date(year + 1, shower.month, shower.day);
        return Object.assign({}, shower, { when: when });
      })
      .sort((a, b) => a.when - b.when)[0] || null;
  }

  /* -------------------------------------------------------------------------
     SEASON WINDOWS

     Read straight from fivemile-season-data.js, filtered by lane. The nature
     desk takes the natural lanes, the night sky desk takes the celestial ones,
     and the garden desk takes the frost dates. Civic dates belong to the
     calendar and never appear on a desk.
     ------------------------------------------------------------------------- */
  function seasonEntries(date, lanes, months) {
    const source = window.CardiffSeasonData;
    if (!source || typeof source.getUpcomingCalendar !== "function") return [];
    const wanted = Array.isArray(lanes) ? lanes : [lanes];
    const all = Number.isFinite(months) && typeof source.getSeasonEntries === "function"
      ? source.getSeasonEntries(date, months)
      : source.getUpcomingCalendar(date);
    return all.filter((entry) => wanted.indexOf(entry.lane) !== -1);
  }

  function seasonIcon(entry) {
    const title = (entry.title || "").toLowerCase();
    if (title.includes("frost")) return title.includes("spring") ? "❄️" : "🍂";
    if (title.includes("meteor") || title.includes("shower")) return "☄️";
    if (title.includes("moon")) return "🌕";
    if (title.includes("equinox") || title.includes("solstice")) return "🌞";
    if (title.includes("turkey")) return "🦃";
    if (title.includes("deer")) return "🦌";
    if (title.includes("fish") || title.includes("spawn")) return "🎣";
    if (title.includes("berry") || title.includes("persimmon") || title.includes("muscadine")) return "🍇";
    return "🌿";
  }

  /* ------------------------------------------------------------------------- */
  window.FivemileAlmanac = {
    LAT: LAT,
    LON: LON,
    WX_URL: WX_URL,
    WATERSHED_URL: WATERSHED_URL,
    SKY_WATCH_URL: SKY_WATCH_URL,
    AIR_QUALITY_URL: AIR_QUALITY_URL,
    LEAD_GAUGE_ID: LEAD_GAUGE_ID,
    LEAD_GAUGE_URL: LEAD_GAUGE_URL,
    DAYS_LONG: DAYS_LONG,
    DAYS_SHORT: DAYS_SHORT,
    MONTHS_LONG: MONTHS_LONG,
    MONTHS_SHORT: MONTHS_SHORT,
    MOON_PHASES: MOON_PHASES,
    PLANTING_GUIDE: PLANTING_GUIDE,
    NATURE_GUIDE: NATURE_GUIDE,
    METEOR_SHOWERS: METEOR_SHOWERS,
    DESKS: DESKS,

    renderRail: renderRail,
    renderBackLink: renderBackLink,
    renderMonthYear: renderMonthYear,
    setTileMark: setTileMark,
    setText: setText,
    setHTML: setHTML,
    escapeHtml: escapeHtml,
    iconHtml: iconHtml,
    formatInches: formatInches,
    formatTemp: formatTemp,
    formatFeet: formatFeet,
    formatCfs: formatCfs,
    fetchJSON: fetchJSON,

    dayOfYear: dayOfYear,
    fieldcraftInSeason: fieldcraftInSeason,
    fieldcraftForDay: fieldcraftForDay,
    formatClock: formatClock,
    minutesToTime: minutesToTime,
    getSunTimes: getSunTimes,
    dayLengthHours: dayLengthHours,
    directionFromDegrees: directionFromDegrees,
    moonAge: moonAge,
    moonAgePhrase: moonAgePhrase,
    getMoonPhase: getMoonPhase,
    nextMoonPhase: nextMoonPhase,

    weatherCondition: weatherCondition,
    conditionIcon: conditionIcon,
    pressureNote: pressureNote,
    groundCondition: groundCondition,
    readWeather: readWeather,
    readCreek: readCreek,
    creekMood: creekMood,
    oxygenNote: oxygenNote,
    trendEmoji: trendEmoji,
    estimateWaterTemp: estimateWaterTemp,
    fishingRows: fishingRows,
    bestFishingWindow: bestFishingWindow,
    plantActionClass: plantActionClass,
    frostDates: frostDates,
    nextOccurrence: nextOccurrence,
    daysBetween: daysBetween,
    nextFrost: nextFrost,
    seasonEntries: seasonEntries,
    seasonIcon: seasonIcon,
    nextMeteorShower: nextMeteorShower
  };
})();
