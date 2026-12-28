(function () {
  "use strict";

  const YEAR_WINDOW_DAYS = 366;
  const DAY_MS = 24 * 60 * 60 * 1000;

  const SEASON_ENTRIES = [
    {
      id: "incorporation-anniversary",
      title: "Cardiff incorporation anniversary",
      category: "Civic",
      lane: "civic",
      kind: "day",
      month: 1,
      day: 1,
      windowLabel: "January 1900",
      calendarLabel: "Jan 1",
      ticker: false,
      summary: "The town's birthday. It was incorporated in January 1900."
    },
    {
      id: "tornado-siren-test",
      title: "Jefferson County tornado siren test",
      category: "Civic",
      lane: "civic",
      kind: "recurring-weekday",
      nth: 1,
      weekday: 3,
      hour: 10,
      windowLabel: "First Wednesday of each month, 10:00 AM",
      calendarLabel: "First Wednesday, 10:00 AM",
      ticker: { emoji: "🚨", short: "Sirens test at 10:00 AM, no action needed" },
      summary: "Jefferson County tests its outdoor warning sirens on the first Wednesday of each month at 10:00 AM. It's only a test, so you don't need to do anything."
    },
    {
      /* Twice a month, which is why nth is a list. The recurrence code takes
         either a single number or a list of them. */
      id: "graysville-city-council",
      title: "Graysville City Council meeting",
      category: "Civic",
      lane: "civic",
      town: "Graysville",
      kind: "recurring-weekday",
      nth: [1, 3],
      weekday: 4,
      hour: 18,
      place: "Graysville City Hall",
      windowLabel: "First and third Thursday of each month, 6:00 PM",
      calendarLabel: "First and third Thursday, 6:00 PM",
      ticker: { emoji: "🏛️", short: "Graysville City Hall · 6:00 PM" },
      summary: "Graysville's council meets twice a month, on the first and third Thursday, at 6:00 PM at Graysville City Hall."
    },
    {
      /* The date stays, but nobody should just turn up, so there is no hour
         on it and every place that prints it says meetings are only held as
         needed. The front page and the news page print only the first
         sentence of the summary, which is why that comes first. See DECISIONS.md 110. */
      id: "cardiff-city-council",
      title: "Cardiff City Council meeting",
      category: "Civic",
      lane: "civic",
      kind: "recurring-weekday",
      nth: 2,
      weekday: 2,
      exceptMonths: [{year: 2026, month: 4}],
      windowLabel: "Second Tuesday of each month, only as needed",
      calendarLabel: "Second Tuesday, only as needed",
      ticker: { emoji: "🏛️", short: "Only held as needed, write to joe@fivemile.now first" },
      tilePhrase: "is only held as needed",
      summary: "Cardiff is still a town, but its government is dormant, so meetings are only held as needed. If you need one, write to joe@fivemile.now. The second Tuesday of the month is the night set aside."
    },
    {
      id: "cardiff-town-council-april-2026",
      title: "Cardiff Town Council Meeting",
      category: "Civic",
      lane: "civic",
      kind: "day",
      year: 2026,
      month: 4,
      day: 13,
      hour: 18,
      windowLabel: "Apr 13, 2026 · 6:00 PM",
      calendarLabel: "Apr 13, 2026",
      ticker: { emoji: "🏛️", short: "Town Hall · 6:00 PM · All welcome" },
      summary: "Cardiff Town Council meeting, the first step toward restarting active local government. All residents welcome. Cardiff Town Hall, 6:00 PM. No agenda required to attend."
    },
    {
      /* Brookside meets on the first Monday. When that Monday is a holiday the
         meeting moves to the second Monday, which is what happens every
         September because the first Monday is Labor Day. holidayShift below is
         what works that out, rather than a list of exceptions somebody has to
         remember to extend.

         No hour, Joe's call: the town's own site listed a meeting at 5:30 and this
         said 6:00. The date stays and town hall gives the time. askTime is what
         lets the Facebook Page post a meeting with no hour. The first sentence
         of the summary carries it, because News prints only that one. See
         DECISIONS.md 128. */
      id: "brookside-town-council",
      title: "Brookside Town Council meeting",
      category: "Civic",
      lane: "civic",
      town: "Brookside",
      kind: "recurring-weekday",
      nth: 1,
      weekday: 1,
      askTime: true,
      phone: "205-674-9275",
      holidayShift: true,
      place: "Brookside Town Hall",
      windowLabel: "First Monday of each month, check with town hall for the time",
      calendarLabel: "First Monday, check for the time",
      ticker: { emoji: "🏛️", short: "Brookside Town Hall · check with them for the time" },
      summary: "Brookside's council meets on the first Monday of the month at Brookside Town Hall, and you can call them at 205-674-9275 for the exact time. When that Monday falls on a holiday the meeting moves to the second Monday."
    },
    {
      /* Two Brookside events off the town's own listing. The lane is community
         rather than civic: a duck race is not a council meeting, and the two
         want telling apart in the data even though a reader wants both. */
      id: "brookside-duck-race-2026",
      title: "Five Mile Creek Rubber Duck Race",
      category: "Community",
      lane: "community",
      town: "Brookside",
      kind: "day",
      year: 2026,
      month: 6,
      day: 12,
      hour: 12,
      place: "Brookside Ballpark",
      windowLabel: "Jun 12, 2026 · 12:00 PM",
      calendarLabel: "Jun 12, 2026",
      ticker: { emoji: "🦆", short: "Brookside Ballpark · registration noon, race at 1 PM" },
      summary: "Registration at noon at the Brookside Ballpark and the race starts at one. Tickets are $20 for a chance at $1,000, and the proceeds go back into community events."
    },
    {
      id: "brookside-awareness-walk-2026",
      title: "Suicide Awareness Walk",
      category: "Community",
      lane: "community",
      town: "Brookside",
      kind: "day",
      year: 2026,
      month: 9,
      day: 12,
      hour: 9,
      place: "Brookside Ballpark",
      windowLabel: "Sep 12, 2026 · 9:00 AM",
      calendarLabel: "Sep 12, 2026",
      ticker: { emoji: "💛", title: "Suicide Awareness Walk, Brookside", short: "Brookside Ballpark · registration 9 AM, walk at 10" },
      summary: "Registration at nine at the Brookside Ballpark and the walk sets off at ten. Stephanie Hodges has the details on 205-572-2678. The 988 Suicide and Crisis Lifeline answers calls and texts at any hour, on any day."
    },
    {
      /* The market is the only weekly entry on the site, and it is deliberately
         not in the civic lane. The homepage takes the next three civic dates
         and nothing else, and a market that comes round every Thursday would
         win all three slots and push the council meetings off the front page.
         The news page takes anything inside ten days regardless of lane, so
         the market does earn a row in Coming up, which is right: it is a real
         thing happening this week. */
      id: "gardendale-farmers-market",
      title: "Gardendale Farmers Market",
      category: "Market",
      lane: "market",
      town: "Gardendale",
      kind: "weekly",
      weekday: 4,
      hour: 9,
      endHour: 13,
      /* It runs May through September and is not a date at all the rest of the
         year, so the months are on the entry rather than only in the sentence.
         A month outside the window prints no row. */
      seasonStartMonth: 5,
      seasonEndMonth: 9,
      place: "Bill Noble Park, 5895 Bill Noble Drive, Gardendale",
      windowLabel: "Thursdays, 9:00 AM to 1:00 PM",
      calendarLabel: "Thursdays",
      summary: "Growers set up on Thursday mornings at Bill Noble Park in Gardendale, which isn't a long drive from here. It runs from nine until one, May through September."
    },
    {
      id: "great-horned-owls",
      title: "Great horned owls nesting",
      category: "Worth a listen",
      lane: "nature",
      kind: "range",
      startMonth: 1,
      startDay: 1,
      endMonth: 2,
      endDay: 15,
      windowLabel: "Jan - mid Feb",
      calendarLabel: "Jan - mid Feb",
      summary: "These owls nest before anything else in the woods. On cold, still nights in January you can hear the pairs call back and forth across the bottoms. They're getting ready to raise their young while it's still winter."
    },
    {
      id: "quadrantids",
      title: "Quadrantid meteor shower",
      category: "Celestial",
      lane: "celestial",
      kind: "range",
      startMonth: 1,
      startDay: 2,
      endMonth: 1,
      endDay: 4,
      windowLabel: "Around Jan 3 - 4",
      calendarLabel: "Around Jan 3 - 4",
      summary: "The first big meteor shower of the year, and a short one. The best of it lasts only a few hours, so look on a clear night around the third or fourth. Bundle up and find a dark spot by the creek."
    },
    {
      id: "winter-wild-greens",
      title: "Winter wild greens",
      category: "Foraging",
      lane: "nature",
      kind: "range",
      startMonth: 1,
      startDay: 15,
      endMonth: 3,
      endDay: 15,
      windowLabel: "Mid Jan - mid Mar",
      calendarLabel: "Mid Jan - mid Mar",
      summary: "Chickweed, henbit, and bittercress come up green in the cool months, when not much else will. Look along fence lines and garden edges. They're mild and tender now, and they turn bitter once it gets hot."
    },
    {
      id: "red-maple-bloom",
      title: "Red maple bloom (first color)",
      category: "Worth a look",
      lane: "nature",
      kind: "range",
      startMonth: 1,
      startDay: 25,
      endMonth: 3,
      endDay: 1,
      windowLabel: "Late Jan - Feb",
      calendarLabel: "Late Jan - Feb",
      summary: "Red maples bloom before they have any leaves. On a warm day late in winter, the treetops turn a dull red across the bottoms. It's one of the first signs that spring is coming."
    },
    {
      id: "candlemas-imbolc",
      title: "Candlemas & Imbolc",
      category: "Tradition",
      lane: "tradition",
      kind: "range",
      startMonth: 2,
      startDay: 1,
      endMonth: 2,
      endDay: 2,
      windowLabel: "Feb 1 - 2",
      calendarLabel: "Feb 1 - 2",
      summary: "This is the halfway point between the first day of winter and the first day of spring. People used to light candles and watch the weather for a sign that winter was ending. That's where Groundhog Day comes from."
    },
    {
      id: "spring-peepers",
      title: "Spring peepers & chorus frogs",
      category: "Worth a listen",
      lane: "nature",
      kind: "range",
      startMonth: 2,
      startDay: 1,
      endMonth: 3,
      endDay: 20,
      windowLabel: "Feb - Mar",
      calendarLabel: "Feb - Mar",
      summary: "On warm, wet evenings the peepers and chorus frogs start up in the low ground and the ditches. You can hear them a long way off, well before the trees leaf out. It's the first real sound of spring."
    },
    {
      id: "ramps",
      title: "Ramps & wild onions",
      category: "Foraging",
      lane: "nature",
      kind: "range",
      startMonth: 2,
      startDay: 15,
      endMonth: 4,
      endDay: 1,
      windowLabel: "Feb 15 - Apr 1",
      calendarLabel: "Feb 15 - Apr 1",
      summary: "The first green on the creek bottoms. Look for broad, flat leaves before anything else has leafed out. If you aren't sure, the smell will tell you."
    },
    {
      id: "morels",
      title: "Morels",
      category: "Foraging",
      lane: "nature",
      kind: "range",
      startMonth: 3,
      startDay: 1,
      endMonth: 4,
      endDay: 30,
      windowLabel: "Mar - Apr",
      calendarLabel: "Mar - Apr",
      summary: "Look on warm, wet days, under tulip poplars and in old orchards. Most people who find a good spot keep it to themselves."
    },
    {
      id: "spring-equinox",
      title: "Spring equinox",
      category: "Celestial",
      lane: "celestial",
      kind: "day",
      sun: "spring-equinox",
      month: 3,
      day: 20,
      windowLabel: "Around Mar 20",
      calendarLabel: "Around Mar 20",
      summary: "Day and night are about the same length. In older planting calendars, this was when the new season really began."
    },
    {
      id: "may-day-echoes",
      title: "May Day & old spring customs",
      category: "Tradition",
      lane: "tradition",
      kind: "day",
      month: 5,
      day: 1,
      windowLabel: "May 1",
      calendarLabel: "May 1",
      summary: "People in Europe used to mark the start of May with flowers, ribbons, and bonfires. It isn't a legal holiday here, but it's one of the old turns of the year."
    },
    {
      id: "easter-season",
      title: "Easter season",
      category: "Christian calendar",
      lane: "tradition",
      kind: "range",
      startMonth: 3,
      startDay: 29,
      endMonth: 4,
      endDay: 12,
      windowLabel: "Late Mar - early Apr",
      calendarLabel: "Moves each spring",
      summary: "Christians celebrate the resurrection of Jesus. Many churches hold a service at sunrise. The date moves from year to year."
    },
    {
      id: "last-spring-frost",
      title: "Last spring frost",
      category: "Garden",
      lane: "frost",
      kind: "day",
      month: 3,
      day: 20,
      windowLabel: "Around Mar 20",
      calendarLabel: "Around Mar 20",
      summary: "Most people around here plan their gardens by this date. Low ground by the creek can still get a frost after it."
    },
    {
      id: "turkey-season",
      title: "Turkey season",
      category: "Hunting",
      lane: "hunting",
      kind: "range",
      startMonth: 3,
      startDay: 15,
      endMonth: 5,
      endDay: 8,
      windowLabel: "Spring (Mar - May)",
      calendarLabel: "Approx. Mar - May",
      summary: "Turkey season starts early in the morning, about when the woods turn green. The state sets the dates each year, so check them before you go."
    },
    {
      id: "fireflies",
      title: "Fireflies (first light)",
      category: "Worth a look",
      lane: "nature",
      kind: "range",
      startMonth: 5,
      startDay: 20,
      endMonth: 6,
      endDay: 15,
      windowLabel: "Late May - Jun",
      calendarLabel: "Late May - Jun",
      summary: "They usually show for about two weeks, from late May into early June, in the creek bottoms. It's a good reason to be out after dark."
    },
    {
      id: "catfish-noodling",
      title: "Catfish noodling",
      category: "Oddball season",
      lane: "hunting",
      kind: "range",
      startMonth: 5,
      startDay: 1,
      endMonth: 8,
      endDay: 31,
      windowLabel: "May 1 - Aug 31",
      calendarLabel: "May 1 - Aug 31",
      summary: "It's legal in Alabama from May 1 through August 31. It's half joke and half tradition, and it belongs on the list."
    },
    {
      id: "summer-solstice",
      title: "Summer solstice",
      category: "Celestial",
      lane: "celestial",
      kind: "day",
      sun: "summer-solstice",
      month: 6,
      day: 21,
      windowLabel: "Around Jun 21",
      calendarLabel: "Around Jun 21",
      summary: "The longest day of the year. Native people across the Southeast watched the sun for days like this one long before anybody here had a printed calendar."
    },
    {
      id: "midsummer-customs",
      title: "Midsummer customs",
      category: "Tradition",
      lane: "tradition",
      kind: "range",
      startMonth: 6,
      startDay: 21,
      endMonth: 6,
      endDay: 24,
      windowLabel: "Around Jun 21 - 24",
      calendarLabel: "Around Jun 21 - 24",
      summary: "In much of Europe, people kept the longest days of the year with bonfires and flowers. The customs are older than the names we have for them."
    },
    {
      id: "blackberries",
      title: "Blackberries",
      category: "Foraging",
      lane: "nature",
      kind: "range",
      startMonth: 6,
      startDay: 20,
      endMonth: 7,
      endDay: 31,
      windowLabel: "Late Jun - Jul",
      calendarLabel: "Late Jun - Jul",
      summary: "They ripen from late June into July, along field edges and old clearings. The canes were a nuisance all spring, and now they pay you back."
    },
    {
      id: "perseids",
      title: "Perseid meteor shower",
      category: "Celestial",
      lane: "celestial",
      kind: "range",
      startMonth: 8,
      startDay: 11,
      endMonth: 8,
      endDay: 13,
      windowLabel: "Around Aug 11 - 13",
      calendarLabel: "Around Aug 11 - 13",
      summary: "The meteor shower you can count on most. It comes in warm weather, and a dark spot by the creek is a fine place to watch."
    },
    {
      id: "muscadines",
      title: "Muscadines",
      category: "Foraging",
      lane: "nature",
      kind: "range",
      startMonth: 8,
      startDay: 1,
      endMonth: 9,
      endDay: 30,
      windowLabel: "Aug - Sep",
      calendarLabel: "Aug - Sep",
      summary: "They ripen from August into September, along the creek and on old fence lines. They grow wild, and they've always been from here."
    },
    {
      id: "green-corn-time",
      title: "Green Corn time (regional)",
      category: "Tradition",
      lane: "tradition",
      kind: "range",
      startMonth: 8,
      startDay: 1,
      endMonth: 8,
      endDay: 31,
      windowLabel: "Aug",
      calendarLabel: "August",
      summary: "Many Native people across the Southeast held a ceremony when the corn came ripe. It didn't have one set date. It depended on the people, the place, and the corn."
    },
    {
      id: "dove-season",
      title: "Dove season",
      category: "Hunting",
      lane: "hunting",
      kind: "range",
      startMonth: 9,
      startDay: 1,
      endMonth: 10,
      endDay: 31,
      windowLabel: "Sep 1 - Oct",
      calendarLabel: "Approx. Sep - Oct",
      summary: "Opens September 1 in Alabama. It's a big deal out in the country."
    },
    {
      id: "fall-equinox",
      title: "Fall equinox",
      category: "Celestial",
      lane: "celestial",
      kind: "day",
      sun: "fall-equinox",
      month: 9,
      day: 22,
      windowLabel: "Around Sep 22",
      calendarLabel: "Around Sep 22",
      summary: "Day and night are about the same length again. From here on the nights get longer, and it starts to feel like fall."
    },
    {
      id: "all-hallows-turn",
      title: "All Hallows turning",
      category: "Tradition",
      lane: "tradition",
      kind: "range",
      startMonth: 10,
      startDay: 31,
      endMonth: 11,
      endDay: 1,
      windowLabel: "Oct 31 - Nov 1",
      calendarLabel: "Oct 31 - Nov 1",
      summary: "People marked the end of the harvest and the start of winter around this time, long before anybody set a pumpkin on a porch."
    },
    {
      id: "christmas-tide",
      title: "Christmas tide",
      category: "Christian calendar",
      lane: "tradition",
      kind: "range",
      startMonth: 12,
      startDay: 24,
      endMonth: 1,
      endDay: 6,
      windowLabel: "Dec 24 - Jan 6",
      calendarLabel: "Dec 24 - Jan 6",
      summary: "Christians celebrate the birth of Jesus. It comes at the darkest time of the year, when people already had old customs of fires, feasts, and evergreens."
    },
    {
      id: "squirrel-season",
      title: "Squirrel season",
      category: "Hunting",
      lane: "hunting",
      kind: "range",
      startMonth: 10,
      startDay: 1,
      endMonth: 2,
      endDay: 28,
      windowLabel: "Oct - Feb",
      calendarLabel: "Approx. Oct - Feb",
      summary: "This is a good one to learn on, because it isn't hard to tell where they've been."
    },
    {
      id: "orionids",
      title: "Orionid meteor shower",
      category: "Celestial",
      lane: "celestial",
      kind: "day",
      month: 10,
      day: 21,
      windowLabel: "Around Oct 21",
      calendarLabel: "Around Oct 21",
      summary: "It's at its best around October 21. The streaks are dust left behind by Halley's Comet. Look from a dark spot by the creek on a night without much moon."
    },
    {
      id: "deer-season",
      title: "Deer season",
      category: "Hunting",
      lane: "hunting",
      kind: "range",
      startMonth: 11,
      startDay: 15,
      endMonth: 1,
      endDay: 31,
      windowLabel: "Nov - Jan",
      calendarLabel: "Approx. Nov - Jan",
      summary: "It's still what people talk about once the leaves turn and the mornings get cold."
    },
    {
      id: "first-fall-frost",
      title: "First fall frost",
      category: "Garden",
      lane: "frost",
      kind: "day",
      month: 11,
      day: 15,
      windowLabel: "Around Nov 15",
      calendarLabel: "Around Nov 15",
      summary: "On clear, still nights the low ground by the creek can get frost before the ridges do."
    },
    {
      id: "persimmons",
      title: "Persimmons",
      category: "Foraging",
      lane: "nature",
      kind: "range",
      startMonth: 11,
      startDay: 15,
      endMonth: 12,
      endDay: 15,
      windowLabel: "After first frost",
      calendarLabel: "After first frost (around mid-November)",
      summary: "Wait for the first frost. Before it, they'll pucker your mouth. After it, they're worth the walk. They last longest on the ridges."
    },
    {
      id: "leonids",
      title: "Leonid meteor shower",
      category: "Celestial",
      lane: "celestial",
      kind: "day",
      month: 11,
      day: 17,
      windowLabel: "Around Nov 17",
      calendarLabel: "Around Nov 17",
      summary: "It's at its best around November 17. Some years it puts on a real show. It's worth stepping outside even in a quiet year."
    },
    {
      id: "geminids",
      title: "Geminid meteor shower",
      category: "Celestial",
      lane: "celestial",
      kind: "range",
      startMonth: 12,
      startDay: 13,
      endMonth: 12,
      endDay: 14,
      windowLabel: "Around Dec 13 - 14",
      calendarLabel: "Around Dec 13 - 14",
      summary: "It's cold out, but it's worth it. This is often the busiest meteor shower of the year. Most showers come from a comet, and this one doesn't."
    },
    {
      id: "winter-solstice",
      title: "Winter solstice",
      category: "Celestial",
      lane: "celestial",
      kind: "day",
      sun: "winter-solstice",
      month: 12,
      day: 21,
      windowLabel: "Around Dec 21",
      calendarLabel: "Around Dec 21",
      summary: "The shortest day of the year. Long before Christmas was on a calendar, people marked this day with fires and evergreens, because the light was about to come back."
    },
    {
      id: "hhw-collection-spring-2026",
      title: "Household Hazardous Waste Collection",
      category: "Civic",
      lane: "civic",
      kind: "day",
      year: 2026,
      month: 4,
      day: 25,
      windowLabel: "Apr 25, 2026 · 8:00 AM to 11:30 AM",
      calendarLabel: "Apr 25, 2026",
      ticker: { emoji: "♻️", title: "Household Hazardous Waste Drop-Off", short: "First Baptist Gardendale · 8 AM to 11:30 AM" },
      link: "https://www.jccal.org/Default.asp?ID=2294&pg=Electronics+Hazardous+Materials",
      summary: "The county will take your old paint, batteries, and household chemicals. The closest site to us is First Baptist Church, Gardendale (940 Main St.). 8:00 AM to 11:30 AM."
    },
    {
      id: "electronics-dropoff-may-2026",
      title: "Electronics & Paper Shredding Drop-Off",
      category: "Civic",
      lane: "civic",
      kind: "day",
      year: 2026,
      month: 5,
      day: 9,
      windowLabel: "May 9, 2026 · 9:00 AM to 11:30 AM",
      calendarLabel: "May 9, 2026",
      ticker: { emoji: "♻️", short: "Center Point Satellite Courthouse · 9 AM to 11:30 AM" },
      link: "https://www.jccal.org/Default.asp?ID=2294&pg=Electronics+Hazardous+Materials",
      summary: "The county will take old electronics and shred your papers at Center Point Satellite Courthouse, 2651 Center Point Parkway. Bring old computers, TVs, phones, printers, and cables. 9:00 AM to 11:30 AM."
    },
    {
      id: "electronics-dropoff-june-2026",
      title: "Electronics & Paper Shredding Drop-Off",
      category: "Civic",
      lane: "civic",
      kind: "day",
      year: 2026,
      month: 6,
      day: 13,
      windowLabel: "Jun 13, 2026 · 9:00 AM to 11:30 AM",
      calendarLabel: "Jun 13, 2026",
      ticker: { emoji: "♻️", short: "Valley Reclamation Facility, Bessemer · 9 AM to 11:30 AM" },
      link: "https://www.jccal.org/Default.asp?ID=2294&pg=Electronics+Hazardous+Materials",
      summary: "The county will take old electronics and shred your papers at Valley Reclamation Facility, 3923 Clear Water Drive, Bessemer. Bring old computers, TVs, phones, printers, and cables. 9:00 AM to 11:30 AM."
    },
    {
      id: "hhw-collection-fall-2026",
      title: "Household Hazardous Waste Collection",
      category: "Civic",
      lane: "civic",
      kind: "day",
      year: 2026,
      month: 10,
      day: 17,
      windowLabel: "Oct 17, 2026 · 8:00 AM to 11:30 AM",
      calendarLabel: "Oct 17, 2026",
      ticker: { emoji: "♻️", title: "Household Hazardous Waste Drop-Off", short: "Camp Ketona · 8 AM to 11:30 AM" },
      link: "https://www.jccal.org/Default.asp?ID=2294&pg=Electronics+Hazardous+Materials",
      summary: "The county will take your old paint, batteries, and household chemicals. The closest site to us is Camp Ketona (121 County Shop Road). 8:00 AM to 11:30 AM."
    },
    {
      id: "electronics-dropoff-sep-2026",
      title: "Electronics & Paper Shredding Drop-Off",
      category: "Civic",
      lane: "civic",
      kind: "day",
      year: 2026,
      month: 9,
      day: 12,
      windowLabel: "Sep 12, 2026 · 9:00 AM to 11:30 AM",
      calendarLabel: "Sep 12, 2026",
      ticker: { emoji: "♻️", short: "Birmingham City Hall/Lynn Henley Park · 9 AM to 11:30 AM" },
      link: "https://www.jccal.org/Default.asp?ID=2294&pg=Electronics+Hazardous+Materials",
      summary: "The county will take old electronics and shred your papers at Birmingham City Hall/Lynn Henley Park, 710 20th Street North. Bring old computers, TVs, phones, printers, and cables. 9:00 AM to 11:30 AM."
    },
    {
      id: "electronics-dropoff-january-2027",
      title: "Electronics, Paper Shredding & Recycling Drop-Off",
      category: "Civic",
      lane: "civic",
      kind: "day",
      year: 2027,
      month: 1,
      day: 30,
      windowLabel: "Jan 30, 2027 · 9:00 AM to 11:30 AM",
      calendarLabel: "Jan 30, 2027",
      ticker: { emoji: "♻️", title: "Electronics, Shredding & Recycling Drop-Off", short: "Birmingham Zoo · 9 AM to 11:30 AM" },
      link: "https://www.jccal.org/CivicAlerts.aspx?AID=171",
      summary: "The county will take old electronics, papers to shred, and recycling at the Birmingham Zoo, 2630 Cahaba Road, from 9:00 to 11:30 AM. It's free. Rinse your recyclables first, and you can bring cardboard too."
    },
    {
      id: "electronics-dropoff-march-2027",
      title: "Electronics, Paper Shredding & Recycling Drop-Off",
      category: "Civic",
      lane: "civic",
      kind: "day",
      year: 2027,
      month: 3,
      day: 13,
      windowLabel: "Mar 13, 2027 · 9:00 AM to 11:30 AM",
      calendarLabel: "Mar 13, 2027",
      ticker: { emoji: "♻️", title: "Electronics, Shredding & Recycling Drop-Off", short: "Village Water Reclamation Facility · 9 AM to 11:30 AM" },
      link: "https://www.jccal.org/CivicAlerts.aspx?AID=171",
      summary: "The county will take old electronics, papers to shred, and recycling at the Village Water Reclamation Facility, 1440 Pleasant Hill Road, from 9:00 to 11:30 AM. It's free. Rinse your recyclables first, and you can bring cardboard too."
    },
    {
      id: "hhw-collection-april-2027",
      title: "Household Hazardous Waste Collection",
      category: "Civic",
      lane: "civic",
      kind: "day",
      year: 2027,
      month: 4,
      day: 10,
      windowLabel: "Apr 10, 2027 · 8:00 AM to 11:30 AM",
      calendarLabel: "Apr 10, 2027",
      ticker: { emoji: "♻️", title: "Household Hazardous Waste Drop-Off", short: "First Baptist Gardendale · 8 AM to 11:30 AM" },
      link: "https://www.jccal.org/CivicAlerts.aspx?AID=171",
      summary: "The county will take household hazardous waste, like old paint and chemicals, at First Baptist Church of Gardendale, 940 Main Street, from 8:00 to 11:30 AM. It's free. You can also bring electronics, papers to shred, rinsed recyclables, and cardboard. There are sites in Bessemer and Irondale the same morning."
    },
    {
      id: "electronics-dropoff-may-2027",
      title: "Electronics, Paper Shredding & Recycling Drop-Off",
      category: "Civic",
      lane: "civic",
      kind: "day",
      year: 2027,
      month: 5,
      day: 8,
      windowLabel: "May 8, 2027 · 9:00 AM to 11:30 AM",
      calendarLabel: "May 8, 2027",
      ticker: { emoji: "♻️", title: "Electronics, Shredding & Recycling Drop-Off", short: "Center Point Satellite Courthouse · 9 AM to 11:30 AM" },
      link: "https://www.jccal.org/CivicAlerts.aspx?AID=171",
      summary: "The county will take old electronics, papers to shred, and recycling at Center Point Satellite Courthouse, 2651 Center Point Parkway, from 9:00 to 11:30 AM. It's free. Rinse your recyclables first, and you can bring cardboard too."
    },
    {
      id: "hhw-collection-june-2027",
      title: "Household Hazardous Waste Collection",
      category: "Civic",
      lane: "civic",
      kind: "day",
      year: 2027,
      month: 6,
      day: 12,
      windowLabel: "Jun 12, 2027 · 8:00 AM to 11:30 AM",
      calendarLabel: "Jun 12, 2027",
      ticker: { emoji: "♻️", title: "Household Hazardous Waste Drop-Off", short: "Camp Ketona · 8 AM to 11:30 AM" },
      link: "https://www.jccal.org/CivicAlerts.aspx?AID=171",
      summary: "The county will take household hazardous waste, like old paint and chemicals, at Camp Ketona, 121 County Shop Road, from 8:00 to 11:30 AM. It's free. You can also bring electronics, papers to shred, rinsed recyclables, and cardboard. Camp Bessemer, 3295 King Street, is open the same morning."
    },
    {
      id: "electronics-dropoff-september-2027",
      title: "Electronics, Paper Shredding & Recycling Drop-Off",
      category: "Civic",
      lane: "civic",
      kind: "day",
      year: 2027,
      month: 9,
      day: 11,
      windowLabel: "Sep 11, 2027 · 9:00 AM to 11:30 AM",
      calendarLabel: "Sep 11, 2027",
      ticker: { emoji: "♻️", title: "Electronics, Shredding & Recycling Drop-Off", short: "Birmingham City Hall/Linn Park · 9 AM to 11:30 AM" },
      link: "https://www.jccal.org/CivicAlerts.aspx?AID=171",
      summary: "The county will take old electronics, papers to shred, and recycling at Birmingham City Hall and Linn Park, 710 20th Street North, from 9:00 to 11:30 AM. It's free. Rinse your recyclables first, and you can bring cardboard too."
    },
    {
      id: "hhw-collection-october-2027",
      title: "Household Hazardous Waste Collection",
      category: "Civic",
      lane: "civic",
      kind: "day",
      year: 2027,
      month: 10,
      day: 16,
      windowLabel: "Oct 16, 2027 · 8:00 AM to 11:30 AM",
      calendarLabel: "Oct 16, 2027",
      ticker: { emoji: "♻️", title: "Household Hazardous Waste Drop-Off", short: "Camp Ketona · 8 AM to 11:30 AM" },
      link: "https://www.jccal.org/CivicAlerts.aspx?AID=171",
      summary: "The county will take household hazardous waste, like old paint and chemicals, at Camp Ketona, 121 County Shop Road, from 8:00 to 11:30 AM. It's free. You can also bring electronics, papers to shred, rinsed recyclables, and cardboard. Camp Bessemer, 3295 King Street, is open the same morning."
    },
    {
      id: "county-schools-return-2027",
      title: "Students go back to county schools",
      category: "School",
      lane: "community",
      kind: "day",
      year: 2027,
      month: 1,
      day: 6,
      windowLabel: "Jan 6, 2027",
      calendarLabel: "Jan 6, 2027",
      ticker: { emoji: "🏫", short: "Jefferson County Schools" },
      link: "https://www.jefcoed.com/o/minorhs/events",
      summary: "Christmas break is over and Jefferson County's schools start back on January 6. Teachers go back two days before."
    },
    {
      id: "county-commission-january-7-2027",
      title: "Jefferson County Commission meeting",
      category: "Civic",
      lane: "civic",
      kind: "day",
      year: 2027,
      month: 1,
      day: 7,
      hour: 9,
      place: "the Commission Chambers in Birmingham",
      checkWith: "the county",
      windowLabel: "Jan 7, 2027 · 9:00 AM",
      calendarLabel: "Jan 7, 2027",
      ticker: { emoji: "🏛️", short: "the Commission Chambers in Birmingham · 9:00 AM" },
      link: "https://jeffersoncountyal.iqm2.com/Citizens/Default.aspx",
      summary: "The Jefferson County Commission meets at 9:00 AM at 716 Richard Arrington Jr Boulevard North in Birmingham, Room 270. The agenda goes up on the county's site before the meeting."
    },
    {
      id: "county-schools-closed-mlk-2027",
      title: "County schools closed",
      category: "School",
      lane: "community",
      kind: "day",
      year: 2027,
      month: 1,
      day: 18,
      windowLabel: "Jan 18, 2027",
      calendarLabel: "Jan 18, 2027",
      ticker: { emoji: "🏫", short: "Martin Luther King Jr Day" },
      link: "https://www.jefcoed.com/o/minorhs/events",
      summary: "Jefferson County's schools and offices are closed for Martin Luther King Jr Day."
    },
    {
      id: "county-commission-january-21-2027",
      title: "Jefferson County Commission meeting",
      category: "Civic",
      lane: "civic",
      kind: "day",
      year: 2027,
      month: 1,
      day: 21,
      hour: 9,
      place: "the Bessemer Justice Center",
      checkWith: "the county",
      windowLabel: "Jan 21, 2027 · 9:00 AM",
      calendarLabel: "Jan 21, 2027",
      ticker: { emoji: "🏛️", short: "the Bessemer Justice Center · 9:00 AM" },
      link: "https://jeffersoncountyal.iqm2.com/Citizens/Default.aspx",
      summary: "The Jefferson County Commission meets at 9:00 AM in Bessemer this time, at the Bessemer Justice Center, 1801 2nd Avenue North, Courtroom 340. The agenda goes up on the county's site before the meeting."
    },
    {
      id: "county-schools-elearning-february-2027",
      title: "E-learning day for county schools",
      category: "School",
      lane: "community",
      kind: "day",
      year: 2027,
      month: 2,
      day: 12,
      windowLabel: "Feb 12, 2027",
      calendarLabel: "Feb 12, 2027",
      ticker: { emoji: "🏫", short: "Teacher workday" },
      link: "https://www.jefcoed.com/o/minorhs/events",
      summary: "It's an e-learning day for Jefferson County's schools and a workday for teachers. Your school can tell you what students need to do."
    },
    {
      id: "county-schools-closed-presidents-2027",
      title: "County schools closed",
      category: "School",
      lane: "community",
      kind: "day",
      year: 2027,
      month: 2,
      day: 15,
      windowLabel: "Feb 15, 2027",
      calendarLabel: "Feb 15, 2027",
      ticker: { emoji: "🏫", short: "Presidents' Day, unless it's a weather make-up day" },
      link: "https://www.jefcoed.com/o/minorhs/events",
      summary: "Jefferson County's schools are closed for Presidents' Day, unless they need the day to make up for bad weather."
    },
    {
      id: "county-schools-spring-break-2027",
      title: "Spring break for county schools",
      category: "School",
      lane: "community",
      kind: "day",
      year: 2027,
      month: 3,
      day: 22,
      windowLabel: "Mar 22, 2027",
      calendarLabel: "Mar 22, 2027",
      ticker: { emoji: "🏫", short: "Out through Friday, March 26" },
      link: "https://www.jefcoed.com/o/minorhs/events",
      summary: "Jefferson County's schools are out from Monday, March 22, through Friday, March 26. That Monday and Tuesday could turn into school days to make up for bad weather."
    }
  ];

  function atNoon(year, month, day) {
    return new Date(year, month - 1, day, 12, 0, 0, 0);
  }

  function cloneDate(date) {
    return new Date(date.getTime());
  }

  function addDays(date, days) {
    return new Date(date.getTime() + days * DAY_MS);
  }

  function formatMonthDay(date) {
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }

  function formatFullDate(date) {
    return date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  }

  function formatTime(hour) {
    const period = hour >= 12 ? "PM" : "AM";
    const h = hour > 12 ? hour - 12 : hour === 0 ? 12 : hour;
    return h + ":00\u202f" + period;
  }

  // Returns the day-of-month for the nth occurrence of weekday (0=Sun) in the given month,
  // or null if that occurrence does not exist in the month.
  function nthWeekdayOfMonth(year, month, weekday, nth) {
    const firstDay = new Date(year, month - 1, 1);
    const firstWeekday = firstDay.getDay();
    const day = 1 + ((weekday - firstWeekday + 7) % 7) + (nth - 1) * 7;
    const daysInMonth = new Date(year, month, 0).getDate();
    return day <= daysInMonth ? day : null;
  }

  // Last occurrence of a weekday in a month, 0=Sun. Memorial Day and the
  // February tax holiday weekend are both counted from the end of the month.
  function lastWeekdayOfMonth(year, month, weekday) {
    const last = new Date(year, month, 0);
    return last.getDate() - ((last.getDay() - weekday + 7) % 7);
  }

  /* The federal holidays that can land on a Monday, which is the only thing a
     first Monday meeting can collide with. Returns the holiday's name when the
     given date is one, so the shift can say why it moved rather than moving in
     silence.

     Not the whole federal list: MLK, Presidents, Columbus, and Veterans days
     are the third, third, second, and eleventh, so none of them can be a first
     Monday, and Memorial Day is the last Monday of May. What is left is New
     Year's Day, Independence Day, and Labor Day. */
  function fixedHoliday(month, day) {
    if (month === 1 && day === 1) return "New Year's Day";
    if (month === 6 && day === 19) return "Juneteenth";
    if (month === 7 && day === 4) return "Independence Day";
    if (month === 11 && day === 11) return "Veterans Day";
    if (month === 12 && day === 25) return "Christmas Day";
    return null;
  }

  function mondayHoliday(year, month, day) {
    const onTheDay = fixedHoliday(month, day);
    if (onTheDay) return onTheDay;

    const date = new Date(year, month - 1, day);
    if (date.getDay() === 1) {
      /* A fixed holiday that lands on the Sunday before is kept on this
         Monday, and town hall is shut either way. July 2027 is the case: the
         Fourth is a Sunday and the first Monday is the fifth. */
      const before = new Date(year, month - 1, day - 1);
      const observed = fixedHoliday(before.getMonth() + 1, before.getDate());
      if (observed) return observed;
    }

    if (month === 9 && day === nthWeekdayOfMonth(year, 9, 1, 1)) return "Labor Day";
    return null;
  }

  /* Every time a recurring entry comes round in one month. Graysville meets
     twice, everything else once, so `nth` is read as a list either way and a
     plain number is a list of one. */
  function buildRecurringOccurrencesForYearMonth(entry, year, month) {
    if (entry.exceptMonths && entry.exceptMonths.some(function(e) { return e.year === year && e.month === month; })) return [];

    const nths = Array.isArray(entry.nth) ? entry.nth : [entry.nth];
    const out = [];

    nths.forEach(function (nth) {
      let day = nthWeekdayOfMonth(year, month, entry.weekday, nth);
      if (day === null) return;

      /* A meeting that moves off a holiday goes to the next week. The note
         travels with the occurrence so the calendar can print the reason. */
      let shiftNote = null;
      if (entry.holidayShift) {
        const holiday = mondayHoliday(year, month, day);
        if (holiday) {
          const shifted = nthWeekdayOfMonth(year, month, entry.weekday, nth + 1);
          if (shifted !== null) {
            shiftNote = "Moved a week later this month because the usual date is " + holiday + ".";
            day = shifted;
          }
        }
      }

      out.push({ start: atNoon(year, month, day), end: atNoon(year, month, day), shiftNote: shiftNote });
    });

    return out.sort(function (a, b) { return a.start - b.start; });
  }

  /* A weekly entry can keep a season. The market runs May through September and
     is not a date at all the rest of the year, so a month outside the window
     gets no row and the next occurrence in October is next May. An entry with
     no season months set runs the year round, which is what the councils and
     the siren test want. */
  function inWeeklySeason(entry, date) {
    if (!entry.seasonStartMonth || !entry.seasonEndMonth) return true;
    const month = date.getMonth() + 1;
    if (entry.seasonStartMonth <= entry.seasonEndMonth) {
      return month >= entry.seasonStartMonth && month <= entry.seasonEndMonth;
    }
    return month >= entry.seasonStartMonth || month <= entry.seasonEndMonth;
  }

  /* The next time a weekly entry comes round, on or after the reference day.
     Out of season it steps a week at a time until it is back inside the window,
     and fifty three steps is a whole year, so it cannot run away. */
  function buildWeeklyOccurrence(entry, today) {
    const ahead = (entry.weekday - today.getDay() + 7) % 7;
    let start = addDays(today, ahead);
    for (let step = 0; step < 53 && !inWeeklySeason(entry, start); step++) {
      start = addDays(start, 7);
    }
    return { start: atNoon(start.getFullYear(), start.getMonth() + 1, start.getDate()), end: atNoon(start.getFullYear(), start.getMonth() + 1, start.getDate()) };
  }

  /* The local day an entry falls on in a given year. The equinoxes and
     solstices carry a `sun` key and ask fivemile-sky.js, because they move
     between the 19th and the 23rd and a typed month and day is wrong in some
     years. The month and day on those entries are only the fallback for a page
     that has not loaded the engine, and none of the pages that show a sky date
     are one. See DECISIONS.md 68. */
  function dayOf(entry, year) {
    const sky = window.FivemileSky;
    if (entry.sun && sky && typeof sky.sunTurning === "function") {
      const instant = sky.sunTurning(year, entry.sun);
      if (instant) return atNoon(instant.getFullYear(), instant.getMonth() + 1, instant.getDate());
    }
    return atNoon(year, entry.month, entry.day);
  }

  function buildOccurrence(entry, year) {
    if (entry.kind === "day") {
      const start = dayOf(entry, year);
      const end = cloneDate(start);
      return { start, end };
    }

    const start = atNoon(year, entry.startMonth, entry.startDay);
    let end = atNoon(year, entry.endMonth, entry.endDay);
    if (end < start) end = atNoon(year + 1, entry.endMonth, entry.endDay);
    return { start, end };
  }

  function monthsApart(from, to) {
    return (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
  }

  // Badge text is derived from timing, not stored per entry: active items get a
  // category-flavored status word, upcoming items get a plain "when".
  function computeBadge(entry, active, daysUntil, today, start) {
    const lane = String(entry.lane || "").toLowerCase();
    const category = String(entry.category || "").toLowerCase();
    const title = String(entry.title || "").toLowerCase();

    if (active) {
      if (lane === "hunting") return "in season";
      if (lane === "celestial") return title.includes("meteor") ? "tonight" : "today";
      if (lane === "frost") return "any day now";
      if (lane === "tradition") return "here now";
      if (lane === "civic") return "today";
      if (lane === "nature") return category === "foraging" ? "ready now" : "active now";
      return "on now";
    }

    if (daysUntil <= 7) return "this week";
    const months = monthsApart(today, start);
    if (months <= 0) return "this month";
    if (months === 1) return "next month";
    if (start.getFullYear() === today.getFullYear()) return "later this year";
    if (start.getFullYear() === today.getFullYear() + 1) return "next year";
    return "later";
  }

  function describeOccurrence(entry, occurrence, today) {
    const active = today >= occurrence.start && today <= addDays(occurrence.end, 1);
    const nextRelevant = active ? today : occurrence.start;
    const daysUntil = Math.round((occurrence.start - today) / DAY_MS);

    let dateLabel;
    let longDateLabel;
    if (entry.kind === "day") {
      const timePart = entry.timeTBD ? "time TBD" : (entry.hour !== undefined ? formatTime(entry.hour) : null);
      dateLabel = formatMonthDay(occurrence.start) + (timePart ? ", " + timePart : "");
      longDateLabel = formatFullDate(occurrence.start) + (timePart ? " \u00b7 " + timePart : "");
    } else if (entry.kind === "recurring-weekday") {
      const timePart = entry.timeTBD ? "time TBD" : (entry.hour !== undefined ? formatTime(entry.hour) : null);
      dateLabel = formatMonthDay(occurrence.start) + (timePart ? ", " + timePart : "");
      longDateLabel = formatFullDate(occurrence.start) + (timePart ? " \u00b7 " + timePart : "");
    } else if (entry.kind === "weekly") {
      dateLabel = entry.windowLabel;
      longDateLabel = formatFullDate(occurrence.start);
    } else {
      dateLabel = entry.windowLabel;
      longDateLabel = `${formatMonthDay(occurrence.start)} - ${formatMonthDay(occurrence.end)}`;
    }

    return {
      ...entry,
      start: occurrence.start,
      end: occurrence.end,
      active,
      daysUntil,
      nextRelevant,
      dateLabel,
      longDateLabel,
      shiftNote: occurrence.shiftNote || null,
      badge: computeBadge(entry, active, daysUntil, today, occurrence.start)
    };
  }

  function resolveEntry(entry, referenceDate) {
    const today = atNoon(referenceDate.getFullYear(), referenceDate.getMonth() + 1, referenceDate.getDate());

    if (entry.kind === "weekly") {
      return describeOccurrence(entry, buildWeeklyOccurrence(entry, today), today);
    }

    if (entry.kind === "recurring-weekday") {
      const refYear = today.getFullYear();
      const refMonth = today.getMonth() + 1;
      const occurrences = [];
      for (let offset = -1; offset <= 13; offset++) {
        const d = new Date(refYear, refMonth - 1 + offset, 1);
        buildRecurringOccurrencesForYearMonth(entry, d.getFullYear(), d.getMonth() + 1).forEach(function (occ) {
          occurrences.push(describeOccurrence(entry, occ, today));
        });
      }
      const active = occurrences.find((item) => item.active);
      if (active) return active;
      const upcoming = occurrences
        .filter((item) => item.start >= today)
        .sort((a, b) => a.start - b.start)[0];
      return upcoming || occurrences.sort((a, b) => a.start - b.start).pop();
    }

    const year = today.getFullYear();
    const candidateYears = entry.year ? [entry.year] : [year - 1, year, year + 1];
    const occurrences = candidateYears
      .map((candidateYear) => describeOccurrence(entry, buildOccurrence(entry, candidateYear), today))
      .filter((item) => Math.abs(item.start - today) < YEAR_WINDOW_DAYS * DAY_MS);

    const active = occurrences.find((item) => item.active);
    if (active) return active;

    const upcoming = occurrences
      .filter((item) => item.start >= today)
      .sort((a, b) => a.start - b.start)[0];

    /* A dated entry more than a year gone has no occurrence left in the
       window, and comes back as null rather than undefined. Every getter
       below drops it. Without that, the first one-off entry to pass its first
       anniversary threw inside every page that reads this file. */
    return upcoming || occurrences.sort((a, b) => a.start - b.start)[0] || null;
  }

  function resolveAll(today) {
    return SEASON_ENTRIES
      .map((entry) => resolveEntry(entry, today))
      .filter(Boolean);
  }

  function getSeasonEntries(referenceDate, monthsAhead) {
    const today = referenceDate ? new Date(referenceDate) : new Date();
    const horizon = addDays(today, Math.round((monthsAhead || 3) * 31));

    return resolveAll(today)
      .filter((entry) => entry.active || entry.start <= horizon)
      .sort((a, b) => {
        if (a.active !== b.active) return a.active ? -1 : 1;
        return a.start - b.start;
      });
  }

  function getAllEntries(referenceDate) {
    const today = referenceDate ? new Date(referenceDate) : new Date();
    return resolveAll(today)
      .sort((a, b) => a.start - b.start);
  }

  function getUpcomingCalendar(referenceDate, limit) {
    const today = referenceDate ? new Date(referenceDate) : new Date();
    const items = resolveAll(today)
      .filter((entry) => entry.active || entry.start >= addDays(today, -14))
      .sort((a, b) => {
        if (a.active !== b.active) return a.active ? -1 : 1;
        return a.start - b.start;
      });
    return typeof limit === "number" ? items.slice(0, limit) : items;
  }

  function markerTitle(entry, edge) {
    if (edge === "start") return entry.title + " opens";
    if (String(entry.title || "").toLowerCase().includes("season")) return entry.title + " closes";
    return entry.title + " winds down";
  }

  function markerSummary(entry, edge) {
    const lane = String(entry.lane || "").toLowerCase();
    const category = String(entry.category || "").toLowerCase();
    const title = String(entry.title || "");

    if (edge === "start") {
      if (title === "Easter season") return "Easter season starts here this year. The date moves from year to year.";
      if (title === "Christmas tide") return "Christmas season starts here.";
      if (lane === "hunting") return "The season opens here. Check this year's Alabama rules before you go.";
      if (lane === "nature") return "This is about when you'll start to see the first signs of it.";
      if (lane === "tradition" || category === "christian calendar" || category === "tradition") return "This starts here on this year's calendar.";
      if (lane === "celestial") return "This is when to start watching the sky for it.";
      return "This is about when it starts.";
    }

    if (title === "Easter season") return "Easter season ends here this year.";
    if (title === "Christmas tide") return "Christmas season ends here.";
    if (lane === "hunting") return "The season closes here. After this it isn't legal until it opens again.";
    if (lane === "nature") return "This is about when it ends for the year.";
    if (lane === "tradition" || category === "christian calendar" || category === "tradition") return "This ends here on this year's calendar.";
    if (lane === "celestial") return "This is about your last good chance to see it this year.";
    return "This is about when it ends.";
  }

  function getCalendarMonths(referenceDate, monthCount) {
    const today = referenceDate ? new Date(referenceDate) : new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), 1, 12, 0, 0, 0);
    const months = [];

    for (let index = 0; index < (monthCount || 6); index += 1) {
      const monthStart = new Date(start.getFullYear(), start.getMonth() + index, 1, 12, 0, 0, 0);
      const monthEnd = new Date(start.getFullYear(), start.getMonth() + index + 1, 0, 12, 0, 0, 0);
      const items = resolveAll(monthStart)
        .flatMap((entry) => {
          if (entry.end < monthStart || entry.start > monthEnd) return [];
          if (entry.kind !== "range") return [entry];

          const startInMonth = entry.start >= monthStart && entry.start <= monthEnd;
          const endInMonth = entry.end >= monthStart && entry.end <= monthEnd;
          if (startInMonth && endInMonth) return [entry];

          const markers = [];
          if (startInMonth) {
            markers.push({
              ...entry,
              title: markerTitle(entry, "start"),
              dateLabel: formatMonthDay(entry.start),
              longDateLabel: formatFullDate(entry.start),
              summary: markerSummary(entry, "start"),
              sortDate: entry.start
            });
          }
          if (endInMonth) {
            markers.push({
              ...entry,
              title: markerTitle(entry, "end"),
              dateLabel: formatMonthDay(entry.end),
              longDateLabel: formatFullDate(entry.end),
              summary: markerSummary(entry, "end"),
              sortDate: entry.end
            });
          }
          return markers;
        })
        .sort((a, b) => {
          const aDate = a.sortDate || a.start;
          const bDate = b.sortDate || b.start;
          return aDate - bDate;
        });
      months.push({
        key: `${monthStart.getFullYear()}-${monthStart.getMonth() + 1}`,
        label: monthStart.toLocaleDateString("en-US", { month: "long", year: "numeric" }),
        items
      });
    }

    return months;
  }

  /* Everything that lands in one named calendar month, for the calendar page.

     The calendar used to work the recurrences out for itself, which meant two
     files held the same rule and only one of them knew about the holiday
     shift. The recurrence rules live in this file and nothing else
     re-implements them.

     Ranges are left out on purpose. A window that runs from March to May is
     the almanac's object, not a date on a calendar, and decision 27 put those
     on the nature and garden desks. */
  function getEntriesForMonth(year, month) {
    const daysInMonth = new Date(year, month, 0).getDate();
    const monthStart = atNoon(year, month, 1);
    const monthEnd = atNoon(year, month, daysInMonth);
    const out = [];

    SEASON_ENTRIES.forEach(function (entry) {
      if (entry.kind === "day") {
        if (entry.year && entry.year !== year) return;
        const start = dayOf(entry, year);
        if (start.getMonth() + 1 !== month) return;
        out.push({ entry: entry, start: start, shiftNote: null, standing: false });
        return;
      }
      if (entry.kind === "recurring-weekday") {
        buildRecurringOccurrencesForYearMonth(entry, year, month).forEach(function (occ) {
          if (occ.start >= monthStart && occ.start <= monthEnd) {
            out.push({ entry: entry, start: occ.start, shiftNote: occ.shiftNote || null, standing: false });
          }
        });
        return;
      }
      if (entry.kind === "weekly") {
        if (!inWeeklySeason(entry, monthStart)) return;
        /* One row a month, not four or five. A market that comes round every
           Thursday is a standing arrangement, and printing it five times turns
           the month into a list of the same sentence. */
        out.push({ entry: entry, start: monthStart, shiftNote: null, standing: true });
      }
    });

    return out.sort(function (a, b) { return a.start - b.start; });
  }

  window.CardiffSeasonData = {
    entries: SEASON_ENTRIES.slice(),
    getAllEntries,
    getSeasonEntries,
    getUpcomingCalendar,
    getCalendarMonths,
    getEntriesForMonth
  };
})();
