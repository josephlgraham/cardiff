// FIVEMILE service worker.
// Handles caching, offline support, and pinned-message polling.

// Bumped for the FIVEMILE rebrand. Anyone who installed the site to their home
// screen has the old masthead, the old name, and the old CSS cached. Changing
// the manifest does not evict that. Bumping this constant does, because the
// activate handler below deletes every cache that is not this one.
// Bump it again on any change readers must not miss.
// v8 is the rename pass. This worker moved from /sw.js to /fivemile-sw.js and
// every path in the precache list below changed with it, so nothing a
// returning reader has cached is still valid.
// v9 drops the hairline under the masthead identity bar. CSS is served
// cache-first below, so without this bump a reader who already has
// fivemile-common.css keeps the old rule and the pale strip stays put. Any
// future masthead or stylesheet change needs the same treatment.
// v15 rebuilds the heritage page. It has a stylesheet and a script it did not
// have before, and the old page carried every rule it used inline, so without
// this a returning reader gets the new markup and nothing that draws it.
// v16 lays that page out as chapters and puts photographs on it. Same reason
// as v15: the stylesheet and the script both changed shape, and cache-first
// would hand a returning reader one of them and not the other.
// v23 is the nav rebuild: seven tabs in a new order, a stretched masthead
// intro that now plays once a day, and Hills and Hollers shelved and dropped
// from the list below. Every page's markup changed and so did
// fivemile-common.css and fivemile-intro.js. Without this bump a returning
// reader gets the old five-tab nav out of the cache and keeps it.
// v27 rebuilds the calendar. The page dropped its inline styles for
// fivemile-calendar.css and now shares the shell and the card system, its
// script and fivemile-season-data.js both changed shape, and turnings.json
// gained the garden dates. All of those are served cache-first, so without
// this bump a returning reader gets the new markup drawn by the old rules.
// v28 goes with v27 and takes the Cardiff slant out of the copy: the ticker
// default, the field guide, the almanac's weather sentences. All three of those
// are cached, and the ticker default in particular is the first thing a
// returning reader sees. See DECISIONS.md 42.
// v28 also moves fivemile-season-data.js to network-first, which is the fix for
// a returning reader seeing half a calendar. Read the note in the fetch handler
// before touching the routing there. See DECISIONS.md 43.
// v35 simplifies the calendar to one month and opens the dates room. The
// calendar page, its stylesheet, its script, fivemile-cards.css and
// fivemile-archive.js all changed, the engine moved into a new file, and
// fivemile-calendar-archive.html is new. Every one of those is served
// cache-first, so without this bump a returning reader gets a page built for
// the old markup. fivemile-calendar-core.js is code rather than data and stays
// cache-first with the rest of the scripts. See DECISIONS.md 50.
// v63 writes the measured readings into the markup of index.html, the almanac,
// and the fishing, garden and nature desks. All five are precached and served
// cache-first, so a returning reader would otherwise keep the copy installed
// before the markers went in. Nothing a reader sees depends on this: the page
// still redraws from the JSON on load, and always did. The bump is so the
// cached copy is the one carrying the markers rather than the one without them.
// The prerendered figures inside those markers go stale every ten minutes by
// design and are not what the cache is being versioned for. See DECISIONS.md 61.
// v64 takes the instrument and the polling interval out of the two source notes
// that still named them, on fivemile-archive.html and fivemile-weather-archive.html.
// Both are precached and served cache-first, so a returning reader would keep
// reading the old wording until the cache turned over. See DECISIONS.md 58.
// v65 rebuilds the top of fivemile-news.html and fivemile-calendar.html: both
// gained an opening panel, the lead story moved above the morning report on the
// news page and took the share row with it, and the calendar moved its share
// row up into the new panel. fivemile-common.js changed too, in a comment only.
// All three are precached and served cache-first, so without this bump a
// returning reader keeps the old order and never sees the opening prose.
// See DECISIONS.md 62.
// v66 puts the news page share row inside its opening panel, which is where
// the calendar put its own in v65 and where the other sixteen have had theirs
// since decision 54. fivemile-news.html and fivemile-common.js both changed and
// both are precached and served cache-first. See DECISIONS.md 62.
// v67 writes the finding on fivemile-discharges.html into its markup: the lead
// count and sentences, the EPA condition and uses, the oxygen record and the
// permit tally. The page is precached and served cache-first, so a returning
// reader would keep the copy that ships em dashes there. The business names are
// deliberately not in the markup and still render in the browser.
// See DECISIONS.md 63.
// v68 gives the news page report an afternoon and an evening shape and swaps
// them on the clock here, and moves the hour-here helper into
// fivemile-common.js so the almanac and the news page agree about noon.
// fivemile-news.html, fivemile-common.js and fivemile-almanac.js all changed
// and all three are precached and served cache-first. See DECISIONS.md 64.
// v69 makes the overall verdict chip readable on the red bar of the fishing
// desk read card, and stops the slot it sits in fading its own children.
// fivemile-cards.css and fivemile-almanac.css both changed, and stylesheets are
// the thing this cache is most cache-first about: without the bump a returning
// reader keeps the unreadable chip. See DECISIONS.md 65.
// v72 puts the equinoxes and solstices on the sky engine. turnings.json and
// fivemile-season-data.js are network-first and now ask fivemile-sky.js and
// fivemile-calendar-core.js for those dates, and both of those are cache-first,
// so without the bump a returning reader's calendar drops the four rows.
// See DECISIONS.md 68.
// v73 says the rhythm the robots actually keep. fivemile-news.html names the
// next edition in its stamp and both it and fivemile-almanac.html stopped
// promising a reading every ten minutes. Both pages are precached and served
// cache-first. See DECISIONS.md 69.
// v75 stops the creek chart printing a day number on top of the date at either
// end of it, which happened on a phone in both the week and the month view,
// and rebuilds the creek room around every day since 1988. fivemile-almanac.js,
// fivemile-almanac.css, fivemile-almanac.html, fivemile-archive.js,
// fivemile-archive.css and fivemile-creek-archive.html all changed, and every
// one of them is served cache-first. See DECISIONS.md 71. The same version
// rebuilds the weather room around the official Birmingham record since 1930,
// which changed fivemile-weather-archive.html as well. The airport's year
// files and normals are JSON and come network-first. See DECISIONS.md 72.
// v76 puts the search on the Archive hub. fivemile-search.js is new, and
// fivemile-archive.html, fivemile-archive.css, fivemile-archive.js,
// fivemile-common.js, fivemile-almanac-core.js and fivemile-fishing.js all
// changed, the last three because the creek lines moved into common.js. All
// of them are cache-first, and a returning reader holding the old common.js
// with the new almanac core would find no creek lines at all.
// See DECISIONS.md 73.
// v77 swaps the strip of sample questions on the hub for one button that
// turns up a fact off the record. fivemile-archive.html, fivemile-archive.css
// and fivemile-search.js all changed, and a returning reader holding the old
// stylesheet would get an unstyled button. See DECISIONS.md 73. The same
// version takes the italic off every placeholder in fivemile-common.css, which
// broke the no italics rule on every search box on the site, and adds the
// hub's two paragraphs on how to ask the search.
// v78 mounts the search on the Archive hub in its own brown desk and puts
// the question the next press answers under the fact button, turning over
// every few seconds. fivemile-archive.html, fivemile-archive.css and
// fivemile-search.js all changed, and a returning reader holding the old
// stylesheet would get the new desk with none of its styles. See DECISIONS.md 73.
// v79 adds the monthly edition. fivemile-edition.css and the Editions room
// are new, fivemile-cards.css gained the shared feature panel the search desk
// now stands on, and fivemile-archive.html, fivemile-archive.css,
// fivemile-archive.js and fivemile-news.html all changed. A returning reader
// holding the old cards stylesheet would get a search desk with no brown
// behind it. The edition pages are not precached: there is one a month and the
// runtime cache keeps the ones a reader opens. Their PDFs match none of the
// rules below and go straight to the network, which is right for a file a
// reader downloads on purpose. The same
// version adds the Download tile to the share row, so fivemile-common.js and
// fivemile-common.css changed too. See DECISIONS.md 74.
// v82 has fivemile-search.js tell analytics what was typed at the box, and a
// reader holding the old script would keep asking without it. See DECISIONS.md 78.
// v83 sets every paragraph in a panel at one size, and a reader holding the old
// shell would keep the larger first paragraph. See DECISIONS.md 80. It also
// carries the sightings rewording for the three towns in the nature page and
// the search. See DECISIONS.md 81.
// v84 opens the species room. fivemile-species-archive.html is new, and
// fivemile-archive.html, fivemile-archive.css, fivemile-archive.js,
// fivemile-nature.html, fivemile-nature.js and fivemile-search.js all changed.
// See DECISIONS.md 82.
// v85 carries decision 80 past the panels to every sentence in a card, on
// every page: the desk cards, the row lists, the fish cards, the guide, the
// news notes, heritage, civic, kitchen, announce, and offline.html. A reader
// holding the old stylesheets would keep a card in two sizes. See DECISIONS.md 80.
// v86 puts a photograph of each species on the sightings rows and in the
// species room, and mounts the sightings intro on a panel. fivemile-nature.js,
// fivemile-nature.html, fivemile-archive.js, fivemile-almanac.css,
// fivemile-archive.css and fivemile-shell.css all changed, and all are served
// cache-first. The photographs themselves are not precached, the same as the
// field guide's. See DECISIONS.md 83.
// v87 puts the area map on the almanac's creek section.
// fivemile-area-map.svg is new, fivemile-common.js gained the loader that
// inlines it, and fivemile-almanac.html and fivemile-almanac.css both
// changed. All are served cache-first. See DECISIONS.md 84.
// v88 puts the same map on three more pages, the creek room, About, and the
// charters chapter, and moves its rules into fivemile-cards.css where all four
// can reach them. Those three pages, fivemile-cards.css and
// fivemile-almanac.css all changed and all are served cache-first.
// See DECISIONS.md 84.
// v89 opens the water quality block in the creek room: what the gauge has
// read in the water since 1988, by year. fivemile-creek-archive.html and
// fivemile-archive.js both changed and both are served cache-first.
// See DECISIONS.md 85.
// v90 adds two more blocks to the same room: how hard the creek rises and
// falls, and every water sample anybody has taken along it since 1952.
// fivemile-creek-archive.html, fivemile-archive.js and fivemile-archive.css
// all changed and all are served cache-first. See DECISIONS.md 86.
// v91 names Coalburg and Republic in the opening on the home page and says
// what the five places have in common. index.html is the only file that
// changed and it is served cache-first. Neither one is a town and nothing
// about the three town order moved. See DECISIONS.md 70.
// v92 widens the heritage section from two places up the creek to every
// community on the lower creek, sixteen of them, and stops calling the
// unincorporated ones something other than towns. The section is renamed
// Along the creek and its anchor with it, so fivemile-heritage.css has to
// arrive with fivemile-heritage.html or the panel loses its top margin.
// fivemile-heritage.html, fivemile-heritage.css, index.html and
// fivemile-about.html all changed and all are served cache-first.
// See DECISIONS.md 70, which was rewritten.
// v93 works the 1908 strike into the record: the Battle of Jefferson at the
// Jefferson Tunnel, the 1906 strike the miners won, and what the state did to
// break an interracial union. It also stops counting the chapters, since the
// number was never the point, and links the Along the creek entries into the
// chapters that carry their years. fivemile-heritage.html, the seven chapter
// pages and fivemile-heritage-core.js all changed and all are served
// cache-first. See DECISIONS.md 70.
// v94 gives Along the creek a two column layout on desktop, so sixteen
// entries read as a gazetteer rather than a stack, which means
// fivemile-heritage.css has to arrive with fivemile-heritage.html again.
// It also settles the Brookside coke oven count at two hundred, adds nine
// facts off the Bhamwiki Brookside and Cane Creek articles, and moves a quiz
// answer that the charter conflict had made unsafe. fivemile-heritage.html,
// fivemile-heritage.css, the seven chapter pages and
// fivemile-hollers-rotator.json all changed. See DECISIONS.md 70 and 87.
// v95 settles Brookside's charter year at 1898, prints it without the
// hedge, and gives Along the creek two paragraphs on why there are sixteen
// names and what the census says became of them. fivemile-heritage.html,
// fivemile-heritage-charters.html and fivemile-hollers-rotator.json changed,
// and the first two are served cache-first. See DECISIONS.md 70.
// v96 puts four records across the top of the Archive hub: the highest the
// creek has come, the wettest day, the hottest day and the deepest snow. The
// three weather figures are worked out into fivemile-airport-archive/index.json
// when a record is broken, and fivemile-archive.html and fivemile-archive.js
// both changed. A returning reader holding the old script would get four tiles
// of em dashes. See DECISIONS.md 88.
// v100 puts step arrows at each end of every reel in the archive family, for
// a mouse, which cannot push a reel sideways. fivemile-archive.css and
// fivemile-archive.js both changed, and the stylesheet is served cache-first.
// v101 changes the masthead line to One creek. One community., moves the
// calendar's opening prose to the foot, and opens the heritage hub on dated
// items around today instead of a description of the page. fivemile-brand.js,
// fivemile-intro.js, every page's masthead, fivemile-heritage.html, its css,
// fivemile-heritage-core.js and the new fivemile-heritage-days.js all changed.
// See DECISIONS.md 89, 90 and 91.
// v102 draws the calendar a day at a time with the almanac's dateline, folds
// the days already gone, adds a calendar file per date, links the almanac's
// date to the calendar, moves the dated heritage items to the archive hub,
// takes The three towns off heritage and the home page, and takes the News
// heading off the news page. Calendar, almanac, archive, heritage, home and
// news pages, scripts and styles all changed. See DECISIONS.md 93.
// v103 links the front page fact to its sources and gives its tab room
// under the section rule. index.html and fivemile-cards.css changed.
// See DECISIONS.md 94.
// v104 rebuilds One Five Mile: a map to build a town on, read from the new
// fivemile-onefivemile-map.json, the new clipping, the ramp in Brookside.
// See DECISIONS.md 95.
// v105 sets the One Five Mile motto across the card, puts the column's text
// on a card, and narrows the map to the twelve places Joe chose. See 95.
// v106 stops the news page's Coming up stubs stretching. fivemile-news.html
// changed. See DECISIONS.md 96.
// v107 keeps the sun and moon line on today only and adds every full and
// new moon to the calendar. fivemile-calendar.js and fivemile-calendar-core.js
// changed. See DECISIONS.md 97.
// v108 publishes One Five Mile and evens the map with the tally beside it.
// The page, its styles and index.html changed. See DECISIONS.md 98.
// v109 puts One Five Mile in the nav between Heritage and Archive on every
// page, and in the menu. See DECISIONS.md 98.
// v110 writes the twelve places' sum into One Five Mile as text. See 98.
// v111 turns Along the creek into a mosaic and adds Adamsville and
// Forestdale. See DECISIONS.md 99.
// v112 puts the newspaper index in the Archive search. fivemile-search.js
// and fivemile-archive.css changed, and fivemile-newspapers.json is new.
// See DECISIONS.md 101.
// v113 puts the monthly letter's sign up form in the footer on every page.
// fivemile-common.js and fivemile-common.css changed. See DECISIONS.md 102.
// v117 says our area and the neighborhood where the copy said the three
// towns, across pages, the search, the almanac and the heritage chapters.
// See DECISIONS.md 103.
// v118 folds repeat coverage into one headline and adds running stories.
// fivemile-stories-core.js is new; the news page, the homepage, the story
// index and fivemile-cards.css changed. See DECISIONS.md 104.
// v119 turns the almanac's One thing worth knowing into fieldcraft by the
// season, read from the new fivemile-fieldcraft.json, with every item on the
// new fivemile-fieldcraft.html. The map is off the almanac and the creek card
// links to the gauge from above. fivemile-almanac.html, fivemile-almanac.js
// and fivemile-almanac-core.js changed. See DECISIONS.md 105.
// v120 rewords the heritage chapters in plainer, more neighborly language.
// fivemile-heritage.json and the heritage pages changed.
// v121 rewords One Five Mile, adds the ladder of cities under the map, adds
// fivemile-cardiff.html, and takes the civic page down. See DECISIONS.md 106.
// v122 lines the One Five Mile place buttons up with the cards.
// v123 rewords One Five Mile to sound more like talk. See DECISIONS.md 107.
// v124 puts One Five Mile in plainer words. See DECISIONS.md 107.
// v125 is skipped: v126 went live first.
// v126 adds the road page and its doors on the front page, Heritage and
// Cardiff's page. v125 is the front page rewording. See DECISIONS.md 108.
// v128 puts the county votes, the maps and the road number on the road page.
// See DECISIONS.md 108.
// v129 moves Cardiff's start to 1890, rewrites every heritage chapter and folds
// the heritage timelines. See DECISIONS.md 109.
// v130 rewords the front page's About, turns two lists on One Five Mile into
// paragraphs, puts the coal towns on its map, adds the 1754 snake, and
// credits the Town Hall photograph. See DECISIONS.md 106 and 107.
// v131 rewords the fishing page in plainer words. See DECISIONS.md 107.
// v132 rewords the garden page and the planting guide the almanac shares, and
// fixes which ground frosts first. See DECISIONS.md 107.
// v133 shrinks the 1754 snake. The files saved at install now come from the
// server, not from the browser's own copy, which can be ten minutes old.
// v134 takes styles and scripts from the network first. See DECISIONS.md 111.
// v135 lets the list of cities on One Five Mile scroll. See DECISIONS.md 106.
// v136 evens the spacing on One Five Mile. See DECISIONS.md 106.
// v137 rewords the News page in plain words. See DECISIONS.md 107.
// v138 rewords the calendar and its entries. See DECISIONS.md 107.
// v139 has five towns at the core of One Five Mile. See DECISIONS.md 106.
// v140 rewords the Almanac. See DECISIONS.md 107.
// v141 adds Google Calendar to the calendar and redraws the share row. See
// DECISIONS.md 93 and 112.
// v142 rewords Night Sky and Nature Watch. See DECISIONS.md 107.
// v143 shows the airport's readings for days our station was down. See
// DECISIONS.md 113.
// v144 puts a correction on the January and March editions. See
// DECISIONS.md 114.
// v145 rewords the creek log and what goes in. See DECISIONS.md 107.
// v146 rewords the field guide's creek entries and its opening. See
// DECISIONS.md 107 and 116.
// v147 links the WBRC videos on the road page. See DECISIONS.md 108.
// v148 rewords the rest of the field guide. See DECISIONS.md 107.
// v149: About, the archive and its rooms, and the small pages are in plainer
// words, along with the notes under the search answers. The Kitchen is gone.
// See DECISIONS.md 118.
// v150: the search answers again when a word is in the news, reads the yearly
// creek crests, opens the one heritage event, and forgives a misspelling. The
// front page has its box. See DECISIONS.md 119.
// v151: the search knows who to call and how many people live here. Who to call
// has its own page and came off News. See
// DECISIONS.md 121.
// v152: holiday messages in the red strip, from fivemile-holidays.json, and
// four small fixes on the almanac. See DECISIONS.md 123.
// v153: the letter's sign up form has its own page and is out of the footer.
// See DECISIONS.md 124.
// v154 adds the worst part and the records request to the road page.
// fivemile-heritage.css changed too. See DECISIONS.md 108.
// v155 rewords the worst part and takes up the score of 99 on the road page.
// See DECISIONS.md 108.
// v156 adds the Town hall page. See DECISIONS.md 127.
// v157 opens Town hall on the area. See DECISIONS.md 127.
// v158 takes the hour off Brookside's council meeting. See DECISIONS.md 128.
// v159 adds the county's 2027 drop-off days.
// v160 mends six dead links. See DECISIONS.md 130.
// v161 adds the state's germ tests to What goes in. See DECISIONS.md 131.
// v162 stops links into a page from landing under the masthead, and mends
// other small things. See DECISIONS.md 132.
// v163 lets the name scroll away, and sets no type smaller than 13px.
// See DECISIONS.md 135.
// v164 adds the 1983 expressway hearing to Heritage and One Five Mile.
// v165 keeps code in a news feed from running here. See DECISIONS.md 137.
// v166 adds the 1983 Graysville post office to Heritage.
// v167 adds county school and commission dates to the calendar.
// v168 takes the old-country days off the calendar. See DECISIONS.md 138.
// v169 adds the winter piece to Heritage. See DECISIONS.md 138.
// v170 swaps 49 field guide photographs. See DECISIONS.md 140.
// v171 adds the page on putting Fivemile on your phone. See DECISIONS.md 141.
const CACHE_NAME = 'fivemile-v171';
// Renamed with everything else. These are cache keys rather than files, so
// nothing breaks either way, but leaving them would have been the one
// cardiff- string left in the source and the next person to grep would
// reasonably read it as a bug from the rename pass. The activate handler
// clears the old key on its own, and a reader whose stored message goes with
// it gets a silent re-bootstrap rather than a spurious notification.
const STATE_CACHE = 'fivemile-state';
const TICKER_URL = '/ticker.json';
const STATE_KEY = 'fivemile-ticker-state';

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/fivemile-calendar.html',
  '/fivemile-guide.html',
  '/fivemile-heritage.html',
  // The seven heritage chapters. Same footing as the almanac desks and the
  // archive rooms: a reader who opened one and lost signal should get the
  // chapter rather than the offline card.
  '/fivemile-heritage-winter.html',
  '/fivemile-heritage-before.html',
  '/fivemile-heritage-camps.html',
  '/fivemile-heritage-charters.html',
  '/fivemile-heritage-peak.html',
  '/fivemile-heritage-close.html',
  '/fivemile-heritage-after.html',
  '/fivemile-heritage-back.html',
  '/fivemile-about.html',
  '/fivemile-signup.html',
  '/fivemile-phone.html',
  '/fivemile-privacy.html',
  '/fivemile-news.html',
  '/fivemile-announce.html',
  '/fivemile-numbers.html',
  '/fivemile-townhall.html',
  '/fivemile-townhall.js',
  '/fivemile-meetings.json',
  '/fivemile-almanac.html',
  // The four almanac desks. Same footing as the almanac itself: a reader who
  // opened one and lost signal should still get the page rather than the
  // offline card.
  '/fivemile-fishing.html',
  '/fivemile-garden.html',
  '/fivemile-nightsky.html',
  '/fivemile-nature.html',
  // Every fieldcraft item, a door from the almanac's One thing worth
  // knowing, with the one file it and the almanac card both read.
  '/fivemile-fieldcraft.html',
  '/fivemile-fieldcraft.js',
  '/fivemile-fieldcraft.json',
  // The archive hub and its six rooms. Same footing as the almanac desks: a
  // reader who opened one and lost signal should get the page rather than the
  // offline card.
  '/fivemile-archive.html',
  '/fivemile-gallery.html',
  '/fivemile-weather-archive.html',
  '/fivemile-creek-archive.html',
  '/fivemile-discharges.html',
  '/fivemile-news-archive.html',
  '/fivemile-calendar-archive.html',
  '/fivemile-edition-archive.html',
  '/fivemile-species-archive.html',
  /* The area map. One file, 64KB, and About and the creek room are
     precached, so a reader who loses signal there still has the map. */
  '/fivemile-area-map.svg',
  '/offline.html',
  '/fivemile-common.css',
  '/fivemile-cards.css',
  // The page shell, shared by twenty-one pages. Six pages deliberately do not
  // load it; see DECISIONS.md 40.
  '/fivemile-shell.css',
  '/fivemile-news.css',
  '/fivemile-calendar.css',
  '/fivemile-almanac.css',
  '/fivemile-archive.css',
  '/fivemile-edition.css',
  '/fivemile-archive.js',
  '/fivemile-search.js',
  '/fivemile-heritage.css',
  '/fivemile-guide.css',
  '/fivemile-guide.js',
  // The guide is one page reading one file, so the file has to come with it.
  // The photographs are not precached: there are two hundred of them and the
  // runtime cache picks up the ones a reader actually opens.
  '/fivemile-guide.json',
  '/fivemile-common.js',
  // The calendar and the dates room both read turnings.json through the shared
  // engine, and both pages are precached above, so the file they draw
  // themselves from comes with them. The hub loads the engine too, to count
  // the figures on its fifth panel.
  '/fivemile-calendar.js',
  '/fivemile-calendar-core.js',
  '/fivemile-stories-core.js',
  '/fivemile-season-data.js',
  '/turnings.json',
  '/fivemile-holidays.json',
  '/fivemile-almanac-core.js',
  // The sky arithmetic and the block that renders it. Both are wanted by the
  // news page and by two of the almanac desks, and none of them can draw a
  // moonrise or a planet without them.
  '/fivemile-sky.js',
  '/fivemile-skynow.js',
  '/fivemile-heritage.js',
  '/fivemile-heritage-mosaic.js',
  '/fivemile-heritage-days.js',
  '/fivemile-brand.js',
  '/fivemile-intro.js',
  '/manifest.json',
  '/favicon.svg',
  '/icons/icon-192.svg',
  '/icons/icon-512.svg',
  // Precached because the notification above uses it, and a notification that
  // fires while the phone is offline still has to find its icon.
  '/icons/icon-192.png',
];

// â”€â”€ Install â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      // addAll fails hard on any error; use individual adds so missing files
      // don't block install
      return Promise.allSettled(
        PRECACHE_URLS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => { /* ignore missing optional assets */ })
        )
      );
    }).then(() => self.skipWaiting())
  );
});

// â”€â”€ Activate â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME && key !== STATE_CACHE) {
            return caches.delete(key);
          }
        })
      )
    ).then(() => self.clients.claim())
  );
});

// â”€â”€ Fetch â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Styles and scripts: ask the server first, and skip the browser's own copy,
// which can be ten minutes old. If there is no answer in four seconds, or no
// connection, use the saved one. See DECISIONS.md 111.
const CODE_WAIT_MS = 4000;
function freshCode(event) {
  const request = event.request;
  const saved = () => caches.match(request, { ignoreSearch: true });
  const network = fetch(request.url, { cache: 'no-cache' }).then((response) => {
    if (response.ok) {
      const clone = response.clone();
      event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, clone)));
    }
    return response;
  });
  const late = new Promise((resolve) => setTimeout(resolve, CODE_WAIT_MS))
    .then(saved)
    .then((copy) => copy || network);
  return Promise.race([network, late])
    .catch(() => saved().then((copy) => copy || Response.error()));
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Only handle same-origin or the ticker URL
  if (url.origin !== self.location.origin) return;

  // Data files that are not called .json. There is one, and it is the reason
  // this list exists: fivemile-season-data.js holds the civic calendar, every
  // council meeting on the site, and it changes when the dates change rather
  // than when the code does.
  //
  // Under the extension rules below it was a script, so it was served
  // cache-first while turnings.json beside it was served network-first. That
  // is the worst of both: the calendar drew a fresh copy of one half of its
  // data and a stale copy of the other. It shipped that way, and what a reader
  // saw was Labor Day carrying a note about the Brookside meeting moving, and
  // no Brookside meeting anywhere on the page, because the entry for it was in
  // the half that came out of the cache.
  //
  // A stale council date is the one thing this site cannot serve. See
  // DECISIONS.md 43.
  const DATA_SCRIPTS = ['/fivemile-season-data.js'];

  const isJson = url.pathname.endsWith('.json');
  const isDataScript = DATA_SCRIPTS.indexOf(url.pathname) !== -1;
  const isNavigate = request.mode === 'navigate';
  const isCode = /\.(?:css|js)$/.test(url.pathname);
  const isAsset = /\.(?:svg|png|jpg|jpeg|webp|ico|woff2?|ttf)$/.test(url.pathname);

  if (isCode && !isDataScript) {
    event.respondWith(freshCode(event));
    return;
  }

  // Network-first for JSON, for the data scripts above, and for navigation
  if (isJson || isDataScript || isNavigate) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then(
            (cached) => cached || caches.match('/offline.html')
          )
        )
    );
    return;
  }

  // Cache-first for static assets
  if (isAsset) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request).then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        });
        return cached || networkFetch;
      })
    );
  }
});

// â”€â”€ Ticker state helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
async function getStoredMessage() {
  try {
    const cache = await caches.open(STATE_CACHE);
    const response = await cache.match(STATE_KEY);
    if (!response) return null;
    const data = await response.json();
    return data.pinnedMessage ?? null;
  } catch {
    return null;
  }
}

async function storeMessage(message) {
  const cache = await caches.open(STATE_CACHE);
  const payload = JSON.stringify({ pinnedMessage: message, updatedAt: Date.now() });
  await cache.put(
    STATE_KEY,
    new Response(payload, { headers: { 'Content-Type': 'application/json' } })
  );
}

// â”€â”€ Core ticker check â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
async function checkTicker() {
  let data;
  try {
    const res = await fetch(TICKER_URL, { cache: 'no-store' });
    if (!res.ok) return;
    data = await res.json();
  } catch {
    return; // Network unavailable, silently skip
  }

  const newMessage = (data.pinnedMessage || '').trim();
  const oldMessage = await getStoredMessage();

  // Always store current value so first-run bootstraps silently
  if (oldMessage === null) {
    await storeMessage(newMessage);
    return;
  }

  if (newMessage && newMessage !== oldMessage) {
    await storeMessage(newMessage);
    await showTickerNotification(newMessage);
  }
}

async function showTickerNotification(message) {
  // Check permission before attempting to show
  if (self.Notification && Notification.permission !== 'granted') return;

  // The worker cannot read fivemile-brand.js, so the name is written out here.
  // If the publication is ever renamed again, this is one of the few places a
  // find and replace has to reach.
  // PNG rather than SVG: Android will not render an SVG notification icon.
  await self.registration.showNotification('FIVEMILE', {
    body: message,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: 'fivemile-pinned',
    renotify: true,
    data: { url: '/' },
    vibrate: [200, 100, 200],
  });
}

// â”€â”€ Periodic Sync â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'check-ticker') {
    event.waitUntil(checkTicker());
  }
});

// â”€â”€ Message from page â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'CHECK_TICKER') {
    event.waitUntil
      ? event.waitUntil(checkTicker())
      : checkTicker();
  }
});

// â”€â”€ Notification click â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // Focus an existing Cardiff tab if possible
      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          return client.focus();
        }
      }
      // Otherwise open a new tab
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
