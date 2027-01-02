# FIVEMILE

A community publication for Graysville, Cardiff, and Brookside, Alabama, the
three towns at the lower end of Five Mile Creek. Weather, creek conditions,
civic dates, local history, and things worth knowing about. Live at
fivemile.now.

Run by Joe Graham. Contact hello@fivemile.now. Each job has its own address
(hello, news, editor, joe, photos, creek, history, letter, all @fivemile.now),
forwarded by Porkbun to fivemilec@gmail.com and listed in `fivemile-brand.js`.
Pages use the one that fits. Fetch scripts keep the Gmail address in their
User-Agent, since no reader sees it.

Joe's personal address never appears on the site. Every contact point, every
mailto, and every form target is the site address. If you are copying a form
from an older page, check the address before you paste it.

**There is a veil between Joe and the publication.** The site reports; it does
not narrate the person running it or where he keeps his things. The address is
the obvious case and it is not the only one:

- **The weather station has no location in copy.** It is "the FIVEMILE weather
  station" in prose and "Our station" on a label. Never a town, never a road,
  never a house. A station's town is an address with extra steps.
- **No sentence about how the site is kept.** Which instrument, which service,
  what gets committed where. That is interesting to whoever built it and to
  nobody standing on a bank deciding whether to go out. The one exception is
  the rhythm, because a reader plans around it: the news comes out in a morning
  edition and an evening one, and conditions are read again every few hours.
  Say it only as tightly as the robots keep it, which is why no page prints a
  clock time for the next one. See DECISIONS.md 69.
- **Nothing the site knows is attributed to Joe personally.** What readers have
  caught, seen, or reported is attributed to readers. See DECISIONS.md 55.
- **HTML comments are served.** A comment is not rendered but anybody can read
  it in the source, so a private opinion or a personal note does not go in one.

His name on a photograph he took is a byline and stays. His name on the About
page as the person running it stays. The veil is over what he does and where he
is, not over who publishes this.

## The point

**Get people informed and interested in what is going on locally.** That is the
mission in Joe's words, and it is the test a new feature has to pass. A meeting
somebody can turn up to, a vote that changes the ground here, a reading off the
creek gauge, a date worth planning around.

Interested is half of it and it is the half that gets dropped. Nobody turns up
to a meeting they never heard was worth turning up to, so a council date is not
a line in a table. It says when, where, and what is on the agenda, and it says
it in a sentence a person would actually say.

Facebook groups are fine for talking and useless for remembering. This site
keeps things. Nothing here scrolls away.

The Archive is where that promise is kept and where it can be checked. It is a
hub, `fivemile-archive.html`, and seven rooms: the gallery, the weather log, the
creek log, the story index, the date index, the editions, and the species list. Each room reads the same file
the live page reads, so nothing is archived by hand and nothing can fall out of
step. The date index is the one exception and only in form: the calendar has no
file, so the room asks the same engine the calendar page asks and gets the same
answer. If you add something the site keeps, give it a room. If you add a
rolling window that overwrites itself, you have added something that scrolls
away, and the creek archive in DECISIONS.md 36 is the pattern for fixing it.

The hub opens on four records, not four counts: the creek crest, the wettest
day, the hottest day and the deepest snow, each a door to the room that proves
it. How much is on file belongs on the room panels below. See DECISIONS.md 88.

The hub also carries the search, `fivemile-search.js`. It reads the same files
and every page in `sitemap.xml`, and it answers a question only when a rule
written in that file can count the answer from the record. It is not a chatbot
and must not become one: no model, no API, no generated text. A question with
no rule gets the matching pages and records. If you add a page, put it in the
sitemap and it is searchable. Old newspaper clippings are searchable through
`fivemile-newspapers.json`, one cited row per clipping. See DECISIONS.md 101. The search desk at the top of the hub says how to ask it, which
is the one deliberate exception to never explaining the UI in copy, and every
example question in that copy must be run against the search before it ships.
See DECISIONS.md 73.

The monthly edition comes out on its own on the 2nd, from
`scripts/build-editions.mjs`: how the month went, how NOAA's outlook and
FIVEMILE's own call for it did, and the month ahead. Every sentence is written in
advance and filled by rule, and an edition is frozen once it is written, because
its call for next month is what the next edition scores. An old saying runs only
with a published source, its own test against the airport record, and a
definition for any old word in it; words a source did not give are never set in
quotation marks. See DECISIONS.md 74.

Four outlets covering one story make one headline, with the others named and
linked under it. The rule is `fivemile-stories-core.js`, read by every page
and script that lists news. A story that runs for months is named by hand in
`fivemile-running-stories.json` and gets its own page in the story index. See
DECISIONS.md 104.

The calendar page itself holds one month, with a step to the month either side.
It is not a rolling window: everything behind and ahead of it is in the date
index, reachable from a door under the month. See DECISIONS.md 50.

## Stack

Fully static. GitHub Pages, vanilla JS, no bundler, no frameworks, no build
step. Every piece of data is a JSON file in the repo, written either by a
scheduled GitHub Action or by hand.

There is no backend. No database, no Supabase, no serverless functions, no
third party form services, no ad networks. If a feature seems to need one, say
so and stop rather than adding one. The one exception is the monthly letter:
the sign up form on `fivemile-signup.html` posts to a Google Form that feeds Buttondown, and a scheduled job mails the
letter. See DECISIONS.md 102 and 124. News of the road, new pages, and corrections for the
letter go in `fivemile-letter-notes.json` by hand. See DECISIONS.md 115.
The Facebook Page is the other thing that leaves the site: a scheduled job,
`scripts/post-social.mjs`, posts to it from the same files. No page loads
anything from Facebook. See DECISIONS.md 125.
Phone alerts are the other form that posts out, to a script in our own Google
account, and a scheduled job sends them. See DECISIONS.md 142.

Nothing on a page talks to the outside world. The browser reads JSON files
committed to this repo and nothing else. No third party API is called at
runtime, and no API key ever appears in browser code. If a page needs a number
from somewhere else, a scheduled job fetches it and commits it, and the page
reads the file.

Prefer the simpler option. If a flat file does the job, use a flat file rather
than a service.

## Data

Every fetch happens at build time, in GitHub Actions, on a schedule. The job
writes a plain JSON file into the repo and commits it. A visitor waits on this
repo and never on someone else's server, so a bad day at USGS or the EPA is not
a bad day for the site.

Google Sheets is the editorial surface. Joe types into a spreadsheet, the next
scheduled run picks it up, and the site updates. No admin login, no database,
no deploy step.

Conventions:

- ES modules, `.mjs`, Node 24. Node 20 reached end of life in April 2026.
- Fetchers live in `/scripts`. New ones are one file per source. The older
  combined scripts get split the same way as we touch them, not in one pass.
- Output is a committed `fivemile-*.json` at the repo root, alongside the rest.
  There is no `/data` directory, and adding one would strand every fetch path
  in the front end and every entry in the service worker cache list.
- One source being down never fails the run. Catch it, keep the last good file,
  log what happened, and let every other source finish.
- Because of that, a dead source is silent. `scripts/check-freshness.mjs` opens
  an issue when a file's data gets too old. A new feed gets a line in it, read
  from the time the data is from and not the time it was committed. See
  DECISIONS.md 79.

## Hard rules

**Town order is Graysville, Cardiff, Brookside.** West to east. Every list,
nav, card row, table, JSON array, heading order, and tagline. This is
deliberately NOT the direction the creek flows, and that is intentional. If
this looks like a bug, it is not. Creek order (Brookside, Cardiff, Graysville)
is used only when describing travel along the water: paddle routes, upstream
and downstream, where a gauge reading comes from. Never for listing the towns.

**No em dashes.** Not in copy, not in code comments, not in commit messages.
Use commas, colons, periods, or rewrite the sentence.

**Mobile is the primary target.** Minimum 44px tap targets. Minimum 16px body
text; readers skew older. Test at 390px width.

**The red announcement strip below the masthead is always visible.** It scrolls
text when there is content and stays a solid red accent bar when empty. It
never collapses or hides. The name above it scrolls away; the menu and the strip
stay.

**No dark mode. No serif fonts. No italics.**

**Never generate an image.** No AI-generated photographs, illustrations of real
places, historical images, portraits, or textures that could be mistaken for a
photograph. Every image on this site is a real photograph with a source, or a
flat illustration clearly drawn as one. If a layout needs an image that does not
exist, use the paper-colored placeholder block and tell Joe. This is the one
rule on this list with no exceptions.

**Never invent a fact to fill a gap.** No plausible-sounding dates, names,
phone numbers, meeting times, quotes, or history. Use an em dash placeholder and
an HTML comment reading NEEDS-CONFIRMATION. Saying something is unknown is
always better than guessing, and a reader here may well know the real answer.

**Link back to the source whenever there is one.** Every fact, item, or
card that came from somewhere links to the original, opening in a new tab.
Where there is nothing online to link to, such as a newspaper page with no
free copy, print the citation (paper, date, page) so a reader can find it.
Joe's standing rule, December 2026. See DECISIONS.md 94.

**Never explain the UI in copy.** No "click here to see", no "this section
shows". The site should be intuitive, not annotated.

## Design tokens

- Type: Plus Jakarta Sans (body, UI, and the reading on a card), DM Mono
  (labels, kickers, captions, and the archive tables). Mono names a thing,
  the sans says it. See DECISIONS.md 66.
- Red `#C8102E`, paper `#F2E8D5`, card `#FAF6EE`, ink `#1C1208`, masthead `#3D2810`
- Prose in a card is one size, first paragraph included: 16.5px in ink2
  `#4a3418`. No standfirst, no lead paragraph set larger. A caption under a
  figure, date, or photograph and a saying set on display keep their own size,
  because they have a different job. See DECISIONS.md 80.
- Border radius 14px on all cards and infoboxes
- Separators: 1px `#DDCFB8`, 40px margin top and bottom, no shadow
- Nothing is set smaller than 13px, except the line under the wordmark and the
  numbers inside a chart. See DECISIONS.md 135.
- Empty states: an em dash only. No "loading" or "will appear here" text. The one
  exception is a search with no match, which says so.

## Coverage

We run: photographs, announcements, events, weather and creek conditions,
local history, gardening, fishing, obituaries.

Obituaries run on the news page only. No photograph, no beat color, never in
the announcement strip, never a push notification. See DECISIONS.md 22.

Politics runs when it lands here. Zoning, a permit, a hearing date, a council
vote, an incorporation question, anything that changes Graysville, Cardiff, or
Brookside or the ground around them. Post the facts and the dates and let people
decide. No national politics, no party politics, no endorsements, and no telling
a reader what to think. See DECISIONS.md 35.

We do not run: sports, or hunting location content of any kind. Season dates
only, never spots or maps.

**Write it plain, at a sixth grade reading level or below.** Joe's rule for
copy throughout the site, December 2026, and one he asks to be held to. Short
sentences, everyday words, one idea at a time. A hard word that has to be there
gets explained the first time. The conversational voice, doesn't, here's, we'd,
is for the important points and for getting a message across. A little formal
is fine around serious things: a death, a flood, the law, the mines.
Quotations, and wording Joe has given himself, stay exactly as they are.

**Explain what is not black and white.** When a thing is partly true, not
settled, or depends on something, say so in plain words: what it means and what
it doesn't mean. The Beltline ramp on One Five Mile is the pattern.

**It must not read like AI wrote it.** The main habit to break is listing and
grouping. No strings of three, no row of bold lead-ins with a sentence after
each, no grouping things because they come in a set. Say one thing, then the
next, in paragraphs. A real list, steps in order or a table of dates, is still
a list. Also out: a sentence that only sums up the one before it, a neat saying
to close a paragraph, and "not this, but that". See DECISIONS.md 107.

## File naming

Everything is `fivemile-*`. Pages, styles, scripts, data files.

- `index.html` keeps its name.
- Build scripts and workflow YAML keep their filenames. Their contents
  reference `fivemile-*`.
- Stub files remain at the old `cardiff-*.html` paths with a meta refresh and
  a canonical link. Do not delete them and do not add anything to them.
- `sw.js` and `cardiff-sw.js` are both self-unregistering tombstones for
  anyone who installed the PWA under an older path. Do not delete either. The
  live service worker is `fivemile-sw.js`. `sw.js` is the one with real
  installs behind it, because that is the path the site registered right up
  until the rename; `cardiff-sw.js` is from a round before that.

`ticker.json`, `announcements.json`, `turnings.json`, and `offline.html` keep
their names. They never carried a town in them, so there was nothing to fix.
`news-archive/YYYY-MM.json` and `news-archive/index.json` are the same case.

If a `cardiff-` **filename** turns up anywhere other than those stubs and the
two tombstones, it is a bug from the rename pass.

**Cardiff never stands in for the whole watershed in copy.** Naming Cardiff is
right when Cardiff is what is meant: its council, its charter, its history, its
part of the creek. It is wrong as shorthand for the area, and no town is
ever given as the location of the weather station, which is behind the veil
above. "Yesterday around Cardiff" and "the most
visible large mammal in Cardiff" both tell a reader in Graysville that this site
is about somewhere else. Write our area, the neighborhood, along the creek,
here, or this part of Jefferson County. See DECISIONS.md 42 and 103.

**Say our area, not the three towns.** In reader-facing copy the place is "our
area", "the neighborhood", "around here", or "us", so it reads as somewhere
people live and not as a coverage zone. "The three towns" and "these three
towns" are out, Joe's call in December 2026. When the sentence is about the
towns themselves, name them, Graysville, Cardiff, and Brookside in that order,
or say "our towns". Code comments and DECISIONS.md can keep the old phrase.
See DECISIONS.md 103.

Three kinds of `cardiff` are correct and must be left alone:

- **The town.** Cardiff is one of the three towns. It appears in copy, in town
  badges, in data, and in photograph filenames, and always should.
- **Class names and data ids.** `cardiff-masthead`, `cardiff-site-footer`,
  `cardiff-app-*`, `cardiff-city-council`, `cardiff-traffic-report` and the
  rest were deliberately not renamed. See DECISIONS.md 10.
The domain is `fivemile.now`. `cardiffalabama.info` is gone from the repo
entirely, including `CNAME`. See DECISIONS.md 26 for what has to be true in
DNS and in repo settings for that to work.

## Git

`git pull` first, always. Scheduled workflows commit data files on their own.
Then `git add .`, `git commit -m "..."`, `git push`.

## Before changing anything that looks like a mistake

Read DECISIONS.md. Several things in this repo are deliberate and
counterintuitive, and the reasons are written down there. If a decision is
listed, do not undo it without asking Joe.
