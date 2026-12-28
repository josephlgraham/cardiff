/* The Facebook Page.

     node scripts/post-social.mjs                        what the schedule runs: posts, if autoPost is true in fivemile-social.json
     node scripts/post-social.mjs --preview              print today's posts, touch nothing
     node scripts/post-social.mjs --preview --from 2026-12-01 --days 30
                                                         print what a stretch of days would have posted
     node scripts/post-social.mjs --check                ask Facebook if the key works, post nothing
     node scripts/post-social.mjs --post                 post today's, whatever autoPost says
     node scripts/post-social.mjs --say                  post the words in SAY, written by hand, with a link to SAY_LINK
     node scripts/post-social.mjs --picture              draw next month's picture and one of each other kind, hand Facebook the first two hidden, then delete them. Posts nothing
     node scripts/post-social.mjs --draw 2027-02 out.png draw a month's picture to a file, touch nothing else
     node scripts/post-social.mjs --draw-day 2027-01-05 folder
                                                         draw the pictures that day's posts would carry, touch nothing else
     node scripts/post-social.mjs --refresh              have Facebook read every page in sitemap.xml again, post nothing
     node scripts/post-social.mjs --read                 print the last ten days off the Page itself, post nothing

   WHAT IT IS. Once a morning this reads files the site already keeps and puts
   at most two posts on the Page. Every sentence is written below and filled by
   rule, the same as the edition and the letter. Nothing is generated.
   See DECISIONS.md 125.

   WHAT IT POSTS, in the order it picks them:
     a meeting       the morning before, with the day, the hour and the place
     a notice        when it goes up on the Announcements page
     town hall       when a council write-up goes on the Town hall page
     the month       a picture of the dates to know, the day before the month starts
     the edition     when the month's edition comes out
     the news        a story about one of our towns, with a link to the outlet
     the full moon   the morning of, with when it comes up and an old name for it
     high water      the day after the creek gets up past CREEK_HIGH, looking back
     the creek       once a week, how it ran and how much rain we had
     on this day     a dated newspaper item from the history files
     the night sky   once a month, off the Night Sky page
     the garden      once a month, off the planting guide
     the lookout     once a month, animals to watch for, off Nature Watch
     worth knowing   once a month, one of the fieldcraft tips with its source
     holidays        the message the red strip carries that day
     a new season    the first day of each, with the sunrise and sunset
     our station     the first freeze of fall and the first 90 degree day

   EVERY POST HAS A PICTURE that is about that post, Joe's ask. The news shows
   the outlet's own. The rest carry a picture row, which lib/post-card.mjs draws.
   A picture post can't also be a link, so the address goes in the words. If a
   picture won't draw, the post goes up as a link. See DECISIONS.md 139.

   WHAT IT NEVER POSTS. Obituaries, by DECISIONS.md 22. Shootings, deaths, and
   arrests, because a Page brings a comment section with it. Weather warnings,
   because GitHub runs these jobs hours late and an old warning is worse than
   none. High water is only ever told the day after, with its date, and never as
   what the creek is doing now. It reads no comments and answers nobody.

   ANOTHER NETWORK LATER. postsFor() decides what is said and knows nothing
   about Facebook. A second network is a second sender beside sendToFacebook().

   THE KEY. FACEBOOK_TOKEN comes from the environment, which in Actions is a
   repository secret. It is never printed. It belongs to one Page, so the
   script asks Facebook which. FACEBOOK_PAGE_ID settles it if there are ever two. */

process.env.TZ = 'America/Chicago';

import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { cardFor, cardWords, drawCard } from './lib/monthly-card.mjs';
import { drawPicture, pictureWords } from './lib/post-card.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...p) => path.join(ROOT, ...p);
const SITE = 'https://fivemile.now/';
const STATE_FILE = 'fivemile-social.json';
/* Meta retires a version about two years after it comes out. */
const GRAPH = 'https://graph.facebook.com/v27.0/';
const TOWNS = ['Graysville', 'Cardiff', 'Brookside'];
const DAY = 864e5;

const MAX_A_DAY = 2;
/* The hours, Central, when a run nobody started may post. */
const POST_FROM = 6;
const POST_UNTIL = 20;
/* A story older than this is not news on a Page. */
const NEWS_HOURS = 48;
/* Brookside's police department made the news eleven days out of sixty. A
   story named in fivemile-running-stories.json gets a post this often at most. */
const RUNNING_GAP_DAYS = 3;
/* The edition is due on the 2nd and can be a few days late. */
const EDITION_DAYS = 5;
const TOWN_HALL_DAYS = 7;
/* Feet at the Republic gauge. The creek got here about 6 separate times
   a year from 2017 to 2026, so it is news and not a habit. */
const CREEK_HIGH = 6;
/* How long a posted item is remembered. Longer than any window above. */
const KEEP_DAYS = 400;

/* A headline with any of these in it is left for the News page. Grows when a
   real one gets through. */
const HOLD = /\b(shot|shoot\w*|kill\w*|dead|deadly|die[sd]?|dying|death\w*|fatal\w*|murder\w*|homicide|manslaughter|stab\w*|bod(y|ies)|suicide|overdose\w*|rape\w*|sex\w*|assault\w*|abus\w*|molest\w*|kidnap\w*|missing|arrest\w*|charged|indict\w*|suspect\w*|custody|convict\w*|sentenced|jail\w*|robb\w*|burglar\w*|crash\w*|wreck\w*|injur\w*|victim\w*|obituar\w*|funeral\w*)\b/i;

/* A column is somebody's opinion, and the Page doesn't take sides. Same rule:
   a name goes here when one gets through. */
const COLUMN = /^(archibald|whitmire|opinion|editorial|column|letter)\b/i;

/* ---------- small things ---------- */
const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const dayWords = (d) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
const hourWords = (h, m) => (h % 12 || 12) + ':' + pad(m || 0) + (h < 12 ? ' AM' : ' PM');
const listWords = (a) => a.length < 2 ? a.join('') : a.length === 2 ? a.join(' and ') : a.slice(0, -1).join(', ') + ', and ' + a[a.length - 1];
const sentence = (s) => /[.!?]$/.test(s.trim()) ? s.trim() : s.trim() + '.';

/* The first sentence big, and the rest under it. A dot in 109. or p. is not an end. */
function firstOf(s) {
  const m = String(s || '').match(/^(.{12,}?[a-z)][.!?])\s+(?=[A-Z])([\s\S]+)$/);
  return m ? { title: m[1], detail: m[2] } : { title: String(s || ''), detail: '' };
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(at(file), 'utf8'));
  } catch (error) {
    if (fallback !== undefined && error.code === 'ENOENT') return fallback;
    throw new Error(file + ' could not be read: ' + error.message);
  }
}

async function loadShared() {
  const context = vm.createContext({});
  context.window = context;
  for (const file of ['fivemile-season-data.js', 'fivemile-stories-core.js', 'fivemile-sky.js', 'fivemile-almanac-core.js']) {
    vm.runInContext(await fs.readFile(at(file), 'utf8'), context, { filename: file });
  }
  return { season: context.CardiffSeasonData, stories: context.FivemileStories, sky: context.FivemileSky, guide: context.FivemileAlmanac.PLANTING_GUIDE, nature: context.FivemileAlmanac.NATURE_GUIDE, sunTimes: context.FivemileAlmanac.getSunTimes };
}

/* ---------- what there is to say ----------
   Each of these takes the moment and what has been posted, and returns
   { key, kind, text, link, picture } rows. A post always prints the date and never
   says tomorrow, because Facebook shows people posts days old. */

/* No hour, no post. That is what keeps Cardiff's council date off the Page: it
   is only held as needed, and a reminder would send somebody to a dark hall.
   The exception is a meeting marked askTime: the date is good and town hall has
   the time, so the post says to check with them. See DECISIONS.md 128. */
function meetings(now, shared) {
  const out = [];
  for (const ahead of [1, 0]) {
    const day = addDays(now, ahead);
    for (const row of shared.season.getEntriesForMonth(day.getFullYear(), day.getMonth() + 1)) {
      const e = row.entry;
      /* The county's drop-off days print their hours in the summary. */
      if (/^(hhw|electronics)-/.test(e.id) && keyOf(row.start) === keyOf(day) && ahead === 1) {
        out.push({ key: 'meeting:' + e.id + ':' + keyOf(row.start), kind: 'drop-off day', text: e.title + ', ' + dayWords(row.start) + '.\n\n' + e.summary, link: SITE + 'fivemile-calendar.html',
          picture: { type: 'words', kicker: 'Dates to know', date: row.start, title: e.title, detail: String(e.windowLabel || '').split(' · ').slice(1).join(', ') + ' at ' + (/Zoo$/.test(e.ticker.short.split(' · ')[0]) ? 'the ' : '') + e.ticker.short.split(' · ')[0] + '.' } });
        continue;
      }
      if (row.standing || e.ticker === false || e.timeTBD) continue;
      const timed = Number.isFinite(e.hour);
      if (!timed && !e.askTime) continue;
      if (!['civic', 'community', 'market'].includes(String(e.lane || '').toLowerCase())) continue;
      if (keyOf(row.start) !== keyOf(day)) continue;
      if (ahead === 0 && now.getHours() >= (timed ? e.hour - 1 : 12)) continue;
      const when = dayWords(row.start) + ',' + (timed ? ' at ' + hourWords(e.hour, e.minute) : '');
      let text;
      if (e.id === 'tornado-siren-test') {
        text = 'Jefferson County tests its tornado sirens ' + when + '. It\'s only a test, so you don\'t need to do anything.';
      } else if (/ meeting$/.test(e.title) && e.place) {
        text = 'The ' + e.title.replace(/ meeting$/, '') + ' meets ' + when + ' at ' + e.place + '.' +
          (row.shiftNote ? ' ' + sentence(row.shiftNote) : '') +
          (timed
            ? '\n\nDates can change, so it\'s worth checking with ' + (e.checkWith || e.place) + ' before you drive over.'
            : '\n\nCheck with town hall for the exact time before you drive over.' + (e.phone ? ' The number is ' + e.phone + '.' : ''));
      } else {
        text = e.title + ': ' + when + (e.place ? ' at ' + e.place : '') + '.' + (e.summary ? '\n\n' + e.summary : '');
      }
      out.push({ key: 'meeting:' + e.id + ':' + keyOf(row.start), kind: 'meeting', text, link: SITE + 'fivemile-calendar.html',
        picture: { type: 'words', kicker: 'Dates to know', date: row.start, title: e.title,
          detail: (timed ? hourWords(e.hour, e.minute) + (e.place ? ' at ' + e.place : '') : 'Call town hall for the time' + (e.phone ? ': ' + e.phone : '')) + '.' + (e.id === 'tornado-siren-test' ? ' It\'s only a test.' : '') } });
    }
  }
  return out;
}

async function notices(now) {
  const file = await readJson('announcements.json', { announcements: [] });
  return (file.announcements || [])
    .filter((n) => n.headline && /^\d{4}-\d{2}-\d{2}$/.test(n.date || '') && n.date >= keyOf(now))
    .map((n) => {
      const when = dayWords(new Date(n.date + 'T12:00:00')) + (n.time ? ', at ' + n.time : '') + (n.location ? ', at ' + n.location : '');
      const more = n.summary || (Array.isArray(n.body) ? n.body[0] : '') || '';
      return {
        key: 'notice:' + n.date + ':' + n.headline, kind: 'notice',
        text: sentence(n.headline) + '\n' + when + '.' + (more ? '\n\n' + more : ''),
        link: SITE + 'fivemile-announce.html',
        picture: { type: 'words', kicker: n.tag || 'Notice', date: new Date(n.date + 'T12:00:00'), title: n.headline, detail: [n.time, n.location].filter(Boolean).join(', ') }
      };
    });
}

/* The one post with a picture in place of a link. It goes up the last day of
   the month before, because a council can meet on the 1st, and it has three
   more days to find room. After that some of its dates would be over. */
async function monthAhead(now, shared) {
  const ahead = addDays(now, 1);
  if (ahead.getDate() > 4) return [];
  const card = cardFor(shared.season, await readJson('fivemile-monthly-card.json', { months: {} }), ahead.getFullYear(), ahead.getMonth() + 1);
  if (!card) return [];
  return [{
    key: 'month:' + keyOf(ahead).slice(0, 7), kind: 'the month', card,
    text: 'Dates to know in ' + monthName(ahead) + '\n\n' + cardWords(card).join('\n\n') + '\n\nThe rest of the month is on our calendar: ' + SITE + 'fivemile-calendar.html',
    link: null
  }];
}

/* A council write-up, once, in the words written for it by hand. */
async function townHall(now) {
  const file = await readJson('fivemile-meetings.json', { meetings: [] });
  return (file.meetings || [])
    .filter((m) => m.post && /^\d{4}-\d{2}-\d{2}$/.test(m.added || ''))
    .filter((m) => { const age = now - new Date(m.added + 'T00:00:00'); return age >= 0 && age < TOWN_HALL_DAYS * DAY; })
    .map((m) => ({ key: 'town hall:' + m.id, kind: 'town hall', text: m.post, link: SITE + 'fivemile-townhall.html#' + m.id,
      picture: { type: 'words', kicker: m.town + ' council, ' + monthDay(m.date), ...firstOf(m.line) } }));
}

async function edition(now) {
  const index = await readJson('fivemile-editions/index.json', { editions: [] });
  const months = (index.editions || []).map((e) => e.month).sort().reverse();
  for (const month of months) {
    const ed = await readJson('fivemile-editions/' + month + '.json');
    const age = now - new Date(ed.built + 'T00:00:00');
    if (age < 0) continue;
    if (ed.backfilled || age > EDITION_DAYS * DAY) return [];
    return [{
      key: 'edition:' + month, kind: 'edition',
      text: ed.title + ' is out. ' + sentence(ed.lede) + '\n\nIt has how the month went, and the dates to know for the next one.',
      link: SITE + 'fivemile-edition-' + month + '.html',
      picture: { type: 'words', kicker: 'The monthly edition', title: ed.title, detail: ed.lede }
    }];
  }
  return [];
}

async function news(now, shared, posted) {
  const running = (await readJson('fivemile-running-stories.json', { stories: [] })).stories;
  const last = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const reports = [];
  for (const d of [last, now]) {
    const file = await readJson('news-archive/' + keyOf(d).slice(0, 7) + '.json', { stories: [] });
    reports.push(...(file.stories || []));
  }
  const ours = reports
    .filter((s) => TOWNS.includes(s.town) && s.section !== 'obituaries' && !(s.tags || []).includes('Obituary'))
    .filter((s) => /^https?:\/\//.test(s.url || '') && s.title && Date.parse(s.published_at) <= now.getTime())
    .sort((a, b) => a.published_at.localeCompare(b.published_at));
  const seen = new Set(posted.flatMap((p) => p.urls || []));
  const out = [];
  for (const g of shared.stories.group(ours)) {
    if (now - Date.parse(g.lead.published_at) > NEWS_HOURS * 36e5) continue;
    if (g.reports.some((r) => seen.has(r.url) || HOLD.test(r.title) || COLUMN.test(r.title))) continue;
    const run = shared.stories.runningStoryOf(g.lead, running);
    if (run && posted.some((p) => p.running === run.id && now - Date.parse(p.at) < (RUNNING_GAP_DAYS - 0.5) * DAY)) continue;
    /* An outlet's own address before one that goes through Google News, which
       draws no proper card on Facebook. */
    const outlets = [{ outlet: g.lead.outlet, title: g.lead.title, url: g.link || g.lead.url }, ...g.also];
    const lead = outlets.find((s) => !/^https?:\/\/news\.google\.com\//.test(s.url)) || outlets[0];
    const link = lead.url;
    const also = outlets.filter((s) => s !== lead).map((s) => s.outlet);
    out.push({
      key: 'news:' + link, kind: 'news', urls: g.reports.map((r) => r.url), running: run ? run.id : undefined,
      text: 'From ' + lead.outlet + ': ' + sentence(lead.title) + (also.length ? '\n\n' + listWords(also) + ' covered it too.' : ''),
      link
    });
  }
  /* One a day. The newest first, and the rest get their turn inside 48 hours. */
  return out.reverse().slice(0, 1);
}

/* ---------- the creek ---------- */
const feet = (n) => n.toFixed(1) + ' feet';
const monthDay = (key) => new Date(key + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
const median = (a) => { const b = a.slice().sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };

/* Every whole day in one of the archives that is over by now, oldest first. */
async function daysOf(dir, now) {
  const index = await readJson(dir + '/index.json', { years: [] });
  const out = [];
  for (const y of index.years || []) {
    const file = await readJson(dir + '/' + (y.year || y) + '.json', { days: [] });
    out.push(...(file.days || []));
  }
  return out.filter((d) => d.date < keyOf(now)).sort((a, b) => a.date.localeCompare(b.date));
}

/* What the creek's picture shows: each day's high, and the rain if our station
   was up for all of them. */
async function creekDays(days, now) {
  const rain = new Map((await daysOf('fivemile-weather-archive', now)).map((d) => [d.date, d.rain]));
  return days.map((d) => ({ day: new Date(d.date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short' }), high: d.high, rain: rain.get(d.date) }));
}

/* The day after a big rise, and only then. */
async function highWater(now, posted) {
  const days = (await daysOf('fivemile-creek-archive', now)).filter((d) => Number.isFinite(d.high));
  const from = keyOf(addDays(now, -2));
  const top = days.filter((d) => d.date >= from).sort((a, b) => b.high - a.high)[0];
  if (!top || top.high < CREEK_HIGH) return [];
  /* A rise that runs past midnight is one rise, unless the second day beat the first. */
  const near = keyOf(addDays(new Date(top.date + 'T12:00:00'), -3));
  const told = posted.filter((p) => p.kind === 'high water').map((p) => p.key.slice('high water:'.length)).filter((k) => k >= near);
  if (told.some((k) => top.high < ((days.find((d) => d.date === k) || {}).high || 0) + 1)) return [];
  const before = days.filter((d) => d.date < near && d.high >= top.high).pop();
  const since = !before ? '' : before.date.slice(0, 4) === top.date.slice(0, 4) ? monthDay(before.date)
    : new Date(before.date + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const usual = median(days.slice(-365).map((d) => d.mean).filter(Number.isFinite));
  return [{
    key: 'high water:' + top.date, kind: 'high water',
    text: 'Five Mile Creek rose to ' + feet(top.high) + ' on ' + dayWords(new Date(top.date + 'T12:00:00')) + '. It\'s usually around ' + usual.toFixed(1) + '.' +
      (since ? '\n\nThat\'s the highest it\'s been since ' + since + '.' : '') +
      '\n\nThe creek drops fast, so it may already be back down. Our front page has the latest reading from the gauge near Republic.',
    link: SITE,
    picture: {
      type: 'bars', kicker: 'Five Mile Creek', title: 'The creek rose to ' + feet(top.high), usual,
      detail: 'The highest it got each day, in feet. The dashed line is where it usually is.',
      days: await creekDays(days.slice(-7), now)
    }
  }];
}

/* Monday through Sunday, told on Monday, or on Tuesday if Monday was full. */
async function creekWeek(now) {
  const dow = now.getDay();
  if (dow !== 1 && dow !== 2) return [];
  const last = keyOf(addDays(now, -dow));
  const first = keyOf(addDays(now, -dow - 6));
  const inWeek = (d) => d.date >= first && d.date <= last;
  const all = (await daysOf('fivemile-creek-archive', now)).filter((d) => Number.isFinite(d.high) && Number.isFinite(d.low) && Number.isFinite(d.mean));
  const week = all.filter(inWeek);
  if (week.length < 7) return [];
  const top = week.slice().sort((a, b) => b.high - a.high)[0];
  const low = Math.min(...week.map((d) => d.low));
  /* The same dates in every other year on file, give or take a week. */
  const near = new Set();
  for (let i = -7; i < 14; i += 1) near.add(keyOf(addDays(new Date(first + 'T12:00:00'), i)).slice(5));
  const usual = median(all.filter((d) => d.date < first && near.has(d.date.slice(5))).map((d) => d.mean));
  const mid = median(week.map((d) => d.mean));

  const rain = (await daysOf('fivemile-weather-archive', now)).filter((d) => inWeek(d) && Number.isFinite(d.rain));
  const inches = rain.reduce((n, d) => n + d.rain, 0);
  const quiet = top.high - low < 0.5;
  const wet = rain.length < 7 ? '' : inches < 0.01 ? 'We didn\'t get any rain' : inches < 0.1 ? 'We hardly got any rain' : 'We got ' + (inches.toFixed(1) === '1.0' ? 'an inch' : inches.toFixed(1) + ' inches') + ' of rain';
  const gap = mid - usual;
  const size = Math.abs(gap) < 0.35 ? 'a little ' : '';
  const beside = Math.abs(gap) < 0.15 ? 'about normal for this time of year.'
    : size + (gap < 0 ? 'low' : 'high') + ' for this time of year. It\'s usually closer to ' + usual.toFixed(1) + '.';
  const on = new Date(top.date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long' });
  const dates = monthDay(first) + ' to ' + (first.slice(0, 7) === last.slice(0, 7) ? Number(last.slice(8)) : monthDay(last));
  const told = quiet
    ? 'It was a quiet week on the creek. The water stayed around ' + feet(mid) + ', which is ' + beside + (wet ? ' ' + wet + '.' : '')
    /* High on Monday is mostly the weekend's rain still running off. */
    : top.date === first
    ? 'The creek started the week up at ' + feet(top.high) + ' and came back down. Most of the week it was around ' + mid.toFixed(1) + ', which is ' + beside + (wet ? ' ' + wet + '.' : '')
    : (wet ? wet + (inches < 0.1 ? ', but' : ', and') + ' the creek' : 'The creek') + ' came up to ' + feet(top.high) + ' on ' + on + '. Most of the week it was around ' + mid.toFixed(1) + ', which is ' + beside;
  return [{
    key: 'creek week:' + first, kind: 'the creek',
    text: 'Five Mile Creek, ' + dates + '\n\n' + told + '\n\nReadings are from the gauge near Republic.',
    link: SITE + 'fivemile-creek-archive.html',
    picture: {
      type: 'bars', kicker: 'Five Mile Creek', title: dates, usual,
      detail: 'The highest it got each day, in feet. The dashed line is what\'s usual for these dates.',
      days: await creekDays(week, now)
    }
  }];
}

/* ---------- the sky and the garden ---------- */
/* The names and the reasons are the Old Farmer's Almanac's, retold:
   https://www.almanac.com/full-moon-names. The Great Lakes are EarthSky's. */
const MOONS = [
  ['Wolf Moon', 'People gave it that name because they\'d hear wolves howling this time of year.'],
  ['Snow Moon', 'February is when a lot of the country gets its heaviest snow. We don\'t usually see much of it here.'],
  ['Worm Moon', 'That\'s for the earthworms that start coming up when the ground warms.'],
  ['Pink Moon', 'It won\'t look pink. It\'s named for moss pink, a wildflower that blooms early in spring.'],
  ['Flower Moon', 'You can guess that one. It\'s when so much is in bloom.'],
  ['Strawberry Moon', 'It came around when the strawberries were ripe and ready to pick.'],
  ['Buck Moon', 'It\'s named for the bucks, because their antlers are growing in now.'],
  ['Sturgeon Moon', 'Sturgeon are big fish, and people on the Great Lakes caught the most of them this time of year.'],
  ['Corn Moon', 'It came around when the corn was ready to bring in.'],
  ['Hunter\'s Moon', 'People hunted now to put up meat for the winter.'],
  ['Beaver Moon', 'It\'s when beavers settle into their lodges for the winter.'],
  ['Cold Moon', 'The nights are long now, and winter is setting in.']
];

/* The full moon nearest the fall equinox is the Harvest Moon and the next one
   is the Hunter's, whatever months they land in. */
function moonName(full, sky) {
  const year = full.getFullYear();
  const equinox = sky.sunTurning(year, 'fall-equinox');
  if (equinox) {
    const near = [];
    for (let t = addDays(equinox, -45); near.length < 4;) {
      const hit = sky.nextMoonPhase(t, 'Full Moon');
      if (!hit) break;
      near.push(hit);
      t = addDays(hit, 1);
    }
    const best = near.reduce((a, b, i) => Math.abs(b - equinox) < Math.abs(near[a] - equinox) ? i : a, 0);
    if (near[best] && keyOf(near[best]) === keyOf(full)) return ['Harvest Moon', 'It\'s the full moon closest to the first day of fall, and it gave farmers light to work late.'];
    if (near[best + 1] && keyOf(near[best + 1]) === keyOf(full)) return MOONS[9];
  }
  const first = sky.nextMoonPhase(new Date(year, full.getMonth(), 1), 'Full Moon');
  if (first && keyOf(first) !== keyOf(full)) return ['Blue Moon', 'That\'s what people call the second full moon in one month. It won\'t look blue.'];
  return MOONS[full.getMonth()];
}

/* The date is the calendar page's, the local day the moon is full. */
function fullMoon(now, shared) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const full = shared.sky.nextMoonPhase(start, 'Full Moon');
  if (!full || keyOf(full) !== keyOf(now)) return [];
  const rise = shared.sky.moonTimes(start).rise;
  if (!rise || keyOf(rise) !== keyOf(now) || now >= rise) return [];
  const minutes = Math.round((rise.getHours() * 60 + rise.getMinutes()) / 5) * 5;
  const [name, why] = moonName(full, shared.sky);
  return [{
    key: 'full moon:' + keyOf(full), kind: 'the full moon',
    text: 'The moon is full on ' + dayWords(now) + '. Look east at about ' + hourWords(Math.floor(minutes / 60), minutes % 60) + ' to see it come up. If there\'s a hill or trees in the way, give it a little longer.\n\n' +
      'An old name for this one is the ' + name + '. ' + why + '\n\nThe name is from the Old Farmer\'s Almanac.',
    link: SITE + 'fivemile-nightsky.html',
    picture: { type: 'moon', kicker: dayWords(now), title: name, detail: 'Look east at about ' + hourWords(Math.floor(minutes / 60), minutes % 60) + '.' }
  }];
}

/* Once a month, on a day that suits what it says, with four days to find room. */
const SKY_DAY = 12;
const SKY_DAYS = { 3: 20, 7: 10 };       // the Lyrids and the Perseids
const GARDEN_DAY = 5;
const GARDEN_DAYS = { 1: 10, 2: 14, 6: 20 };   // potatoes, the last frost, fall tomatoes
const ROOM_DAYS = 4;
const inTurn = (now, day) => now.getDate() >= day && now.getDate() < day + ROOM_DAYS;
const monthName = (now) => now.toLocaleDateString('en-US', { month: 'long' });

/* The four phases that fall in the month, in order. */
function phasesIn(now, sky) {
  const out = [];
  for (const name of ['New Moon', 'First Quarter', 'Full Moon', 'Last Quarter']) {
    for (let t = new Date(now.getFullYear(), now.getMonth(), 1); ;) {
      const date = sky.nextMoonPhase(t, name);
      if (!date || date.getMonth() !== now.getMonth()) break;
      out.push({ name, date });
      t = addDays(date, 2);
    }
  }
  return out.sort((a, b) => a.date - b.date);
}

async function nightSky(now, shared) {
  const m = now.getMonth();
  if (!inTurn(now, SKY_DAYS[m] || SKY_DAY)) return [];
  const month = ((await readJson('fivemile-skywatch.json')).months || {})[m];
  if (!month) return [];
  /* A title that names a thing in the sky stays. A headline does not. */
  const more = SKY_DAYS[m] ? month.calendar : month.pattern || month.special;
  return [{
    key: 'night sky:' + keyOf(now).slice(0, 7), kind: 'the night sky',
    text: 'The night sky in ' + monthName(now) + '\n\n' + month.opening + (more ? '\n\n' + (/^The /.test(more.title) ? more.title + ': ' : '') + more.note : ''),
    link: SITE + 'fivemile-nightsky.html',
    picture: { type: 'moons', kicker: 'The moon in ' + monthName(now), phases: phasesIn(now, shared.sky) }
  }];
}

/* The one garden picture we have a big copy of. The rest get their words big. */
const GARDEN_PHOTOS = { 9: 'garlic' };

async function garden(now, shared) {
  const m = now.getMonth();
  if (!inTurn(now, GARDEN_DAYS[m] || GARDEN_DAY)) return [];
  const month = shared.guide[m];
  if (!month) return [];
  const items = month.items.filter((i) => i.action !== 'Watch').slice(0, 2);
  const crop = GARDEN_PHOTOS[m];
  const row = crop && (await readJson('fivemile-garden-photos.json')).photos[crop];
  const photo = row ? { ...row, src: 'fivemile_photos/social/' + crop + '.jpg' } : null;
  const kicker = 'In the garden in ' + monthName(now);
  return [{
    key: 'garden:' + keyOf(now).slice(0, 7), kind: 'the garden',
    text: 'In the garden in ' + monthName(now) + '\n\n' + month.lead + ' ' + month.note + '\n\n' + items.map((i) => i.name + ': ' + i.note).join('\n\n') + photoCredit(photo),
    link: SITE + 'fivemile-garden.html',
    picture: photo ? { type: 'photo', kicker, title: items[0].name, photo } : { type: 'words', kicker, title: items.map((i) => sentence(i.name)).join(' '), detail: month.lead }
  }];
}

/* The rows in each month's Nature Watch that are about animals, by their place
   in the list. None of them says where anything we hunt can be found. */
const LOOKOUT_DAY = 17;
const LOOKOUT = [[0, 1], [0], [1, 2], [0, 1], [0, 1], [0, 1], [1], [0, 1], [0], [1, 2], [1, 2], [0, 1]];

/* A field guide photograph for the month, as [species, which one, which of
   the month's rows it goes with], picked by eye
   to be the thing the month's words are about. June and September are about
   fireflies and birds passing over, and we have no picture of either. */
const LOOKOUT_PHOTOS = [['bluejay', 0], ['frog', 0], ['mockingbird', 0], ['bluejay', 2], ['boxturt', 1, 1], null, ['heron', 0], ['ironweed', 2, 1], null, ['squirrel', 1], ['bluejay', 1], ['owls', 1]];
/* The same for the fieldcraft tips. The rest get their words in big letters. */
const TIP_PHOTOS = { 'owls-courting': ['owls', 1], 'first-light': ['mockingbird', 0], copperheads: ['copperhead', 0], 'fall-snakes': ['copperhead', 1], 'tick-check': ['tick', 0] };

/* The words come from the field guide's own row. The picture is a bigger copy of
   the same one, kept in fivemile_photos/social, so a new pick needs its copy too. */
async function guidePhoto(pick) {
  if (!pick) return null;
  const one = (await readJson('fivemile-guide.json')).species.find((s) => s.id === pick[0]);
  const photo = one && one.photos[pick[1]];
  return photo ? { ...photo, src: 'fivemile_photos/social/' + pick[0] + '-' + pick[1] + '.jpg' } : null;
}
/* Most of these licenses ask for the name, the license, and a way back. */
const photoCredit = (p) => p ? '\n\nPhoto by ' + p.credit + ', ' + p.license + ': ' + p.url : '';

async function lookout(now, shared) {
  const m = now.getMonth();
  if (!inTurn(now, LOOKOUT_DAY)) return [];
  const month = shared.nature[m];
  const items = month ? LOOKOUT[m].map((i) => month.items[i]).filter(Boolean) : [];
  if (!items.length) return [];
  const photo = await guidePhoto(LOOKOUT_PHOTOS[m]);
  const kicker = 'Be on the lookout in ' + monthName(now);
  return [{
    key: 'lookout:' + keyOf(now).slice(0, 7), kind: 'the lookout',
    text: 'Be on the lookout in ' + monthName(now) + '\n\n' + month.lead + '\n\n' + items.map((i) => i.title + ': ' + i.note).join('\n\n') +
      '\n\nIf you get a good picture, send it to photos@fivemile.now. We\'d love to see it.' + photoCredit(photo),
    link: SITE + 'fivemile-nature.html',
    picture: photo ? { type: 'photo', kicker, title: items[LOOKOUT_PHOTOS[m][2] || 0].title, photo } : { type: 'words', kicker, title: items[0].title, detail: items[0].note }
  }];
}

/* One fieldcraft tip a month. The ones that run in the fewest months go first,
   because they have the fewest chances, and none comes back inside a year.
   Snow tracks are left out: a post about snow we don't have reads wrong. */
const WORTH_DAY = 25;
async function worthKnowing(now, posted) {
  if (!inTurn(now, WORTH_DAY)) return [];
  const month = keyOf(now).slice(0, 7);
  if (posted.some((p) => p.kind === 'worth knowing' && keyOf(new Date(p.at)).slice(0, 7) === month)) return [];
  const used = new Set(posted.filter((p) => p.kind === 'worth knowing' && now - Date.parse(p.at) < 350 * DAY).map((p) => p.key.split(':')[1]));
  const tip = ((await readJson('fivemile-fieldcraft.json')).items || [])
    .filter((i) => i.months.includes(now.getMonth() + 1) && i.sources.length && i.id !== 'thin-snow' && !used.has(i.id))
    .sort((a, b) => a.months.length - b.months.length)[0];
  if (!tip) return [];
  const photo = await guidePhoto(TIP_PHOTOS[tip.id]);
  return [{
    key: 'worth knowing:' + tip.id + ':' + month, kind: 'worth knowing',
    text: sentence(tip.title) + '\n\n' + tip.body + '\n\nFrom ' + listWords(tip.sources.map((x) => (/^(National|US|Centers|Alabama (Dep|For)|Cornell)/.test(x.name) ? 'the ' : '') + x.name)) + '.' + photoCredit(photo),
    link: SITE + 'fivemile-fieldcraft.html',
    picture: photo ? { type: 'photo', kicker: 'Worth knowing', title: tip.title, photo } : { type: 'words', kicker: 'Worth knowing', title: tip.title, detail: firstOf(tip.body).title }
  }];
}

function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  return new Date(y, Math.floor(n / 31) - 1, n % 31 + 1);
}

/* The rules are the ones fivemile-holidays.json explains at its top. */
function holidayOn(rule, now) {
  if (rule === 'easter') return keyOf(easter(now.getFullYear())) === keyOf(now);
  const [how, m, a, b] = rule.split(':');
  if (!b && how !== 'last') return rule === keyOf(now).slice(5);
  if (now.getMonth() + 1 !== Number(m)) return false;
  if (how === 'nth') return now.getDay() === Number(b) && Math.ceil(now.getDate() / 7) === Number(a);
  return now.getDay() === Number(a) && addDays(now, 7).getMonth() !== now.getMonth();
}

/* The two eves are left to the site, so nobody gets a wish two days running. */
async function holiday(now) {
  const file = await readJson('fivemile-holidays.json', { holidays: [] });
  return (file.holidays || [])
    .filter((h) => !/ Eve$/.test(h.name) && holidayOn(h.day, now))
    .map((h) => ({ key: 'holiday:' + keyOf(now), kind: 'holiday', text: h.message, link: SITE,
      picture: { type: 'wish', kicker: dayWords(now), title: h.message.replace(/,? from FIVEMILE/, '') } }));
}

const SEASONS = [
  ['spring-equinox', 'spring', 'Day and night are about the same length now, and the days keep getting longer from here.'],
  ['summer-solstice', 'summer', 'It\'s also the longest day of the year.'],
  ['fall-equinox', 'fall', 'Day and night are about the same length now, and the nights keep getting longer from here.'],
  ['winter-solstice', 'winter', 'It\'s also the shortest day of the year, so the days start getting longer after this.']
];
function newSeason(now, shared) {
  for (const [id, name, line] of SEASONS) {
    const at = shared.sky.sunTurning(now.getFullYear(), id);
    if (!at || keyOf(at) !== keyOf(now)) continue;
    const sun = shared.sunTimes(new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12));
    const clock = (d) => hourWords(d.getHours(), d.getMinutes());
    return [{
      key: 'season:' + id + ':' + now.getFullYear(), kind: 'a new season',
      text: dayWords(now) + ' is the first day of ' + name + '. ' + line + '\n\nSunrise is at ' + clock(sun.rise) + ' and sunset is at ' + clock(sun.set) + '.',
      link: SITE + 'fivemile-almanac.html',
      picture: { type: 'pairs', kicker: dayWords(now), title: 'The first day of ' + name, pairs: [['Sunrise', clock(sun.rise)], ['Sunset', clock(sun.set)]] }
    }];
  }
  return [];
}

/* A first is only a first if the station saw every day before it, so one
   missing day since the season's start and nothing is said. */
const FIRSTS = [
  { id: 'freeze', from: [9, 1], to: [11, 31], hit: (d) => d.low <= 32, short: 'First freeze of the fall', say: (d) => 'got down to ' + Math.round(d.low), tail: 'That\'s our first freeze of the fall.' },
  { id: 'ninety', from: [3, 1], to: [8, 30], hit: (d) => d.high >= 90, short: 'First 90 degree day of the year', say: (d) => 'got up to ' + Math.round(d.high), tail: 'That\'s our first 90 degree day of the year.' }
];
async function stationFirst(now) {
  const out = [];
  for (const f of FIRSTS) {
    const from = new Date(now.getFullYear(), f.from[0], f.from[1], 12);
    if (now < from || now > new Date(now.getFullYear(), f.to[0], f.to[1], 23)) continue;
    const days = (await daysOf('fivemile-weather-archive', now)).filter((d) => d.date >= keyOf(from) && Number.isFinite(d.high) && Number.isFinite(d.low));
    const i = days.findIndex(f.hit);
    if (i === -1) continue;
    const day = new Date(days[i].date + 'T12:00:00');
    if (keyOf(addDays(from, i)) !== days[i].date || keyOf(addDays(now, -2)) > days[i].date) continue;
    out.push({
      key: 'first ' + f.id + ':' + now.getFullYear(), kind: 'our station',
      text: 'It ' + f.say(days[i]) + ' at our weather station on ' + dayWords(day) + '. ' + f.tail,
      link: SITE + 'fivemile-weather-archive.html',
      picture: { type: 'pairs', kicker: 'Our weather station', title: f.short, pairs: [['High', Math.round(days[i].high) + '°'], ['Low', Math.round(days[i].low) + '°']] }
    });
  }
  return out;
}

/* The date on most rows is the day it ran in the paper, and the thing itself
   may have been days before. So the post says which of the two it is. */
async function onThisDay(now) {
  const file = await readJson('fivemile-heritage-days.json', { days: [] });
  const md = keyOf(now).slice(5);
  const rows = (file.days || []).filter((d) => d.md === md && d.line && d.cite);
  if (!rows.length) return [];
  const d = rows[now.getFullYear() % rows.length];
  const m = d.cite.match(/^(.+), (\d{1,2}) ([A-Z][a-z]+) (\d{4})(?:, p\. (\w+))?$/);
  const printed = m ? new Date(m[3] + ' ' + m[2] + ', ' + m[4] + ' 12:00:00') : null;
  const ranToday = printed && keyOf(printed) === d.year + '-' + d.md;
  const place = d.place && !['The creek', 'Alabama'].includes(d.place) && !d.line.includes(d.place) ? ', in ' + d.place : '';
  const cite = m ? m[1] + ', ' + m[3] + ' ' + m[2] + ', ' + m[4] + (m[5] ? ', page ' + m[5] : '') : d.cite;
  return [{
    key: 'day:' + d.md + ':' + d.year + ':' + now.getFullYear(), kind: 'on this day',
    text: (ranToday ? 'In the paper on this day in ' : 'On this day in ') + d.year + place + ': ' + d.line + '\n\n' + cite,
    link: SITE + 'fivemile-heritage.html',
    picture: { type: 'words', kicker: (ranToday ? 'In the paper on this day in ' : 'On this day in ') + d.year, title: d.line, detail: cite }
  }];
}

/* A post somebody wrote, for a hello or a thank you. A blank line in it is
   typed as a bar, because the box in GitHub's Run workflow is one line. */
function byHand() {
  const text = String(process.env.SAY || '').split('|').map((s) => s.trim()).filter(Boolean).join('\n\n');
  if (!text) throw new Error('SAY is empty, so there is nothing to post.');
  const link = (process.env.SAY_LINK || '').trim() || SITE;
  if (!link.startsWith('https://')) throw new Error('SAY_LINK should start with https://');
  return [{ key: 'by hand:' + text, kind: 'by hand', text, link }];
}

async function postsFor(now, shared, posted) {
  const done = new Set(posted.map((p) => p.key));
  const today = posted.filter((p) => keyOf(new Date(p.at)) === keyOf(now)).length;
  const makers = [
    () => meetings(now, shared), () => notices(now), () => townHall(now), () => holiday(now), () => monthAhead(now, shared), () => fullMoon(now, shared), () => highWater(now, posted), () => edition(now),
    () => newSeason(now, shared), () => stationFirst(now),
    () => news(now, shared, posted), () => creekWeek(now), () => onThisDay(now)
  ];
  /* On a holiday the monthly ones wait. Nobody wants a poison ivy tip on Christmas. */
  const monthly = (await holiday(now)).length ? [] : [
    () => nightSky(now, shared), () => garden(now, shared), () => lookout(now, shared), () => worthKnowing(now, posted)
  ];
  const all = [];
  /* One bad file costs its own post and no other. */
  for (const make of [...makers, ...monthly]) {
    try { all.push(...await make()); } catch (error) { console.error(error.message); }
  }
  return all.filter((p) => !done.has(p.key)).slice(0, Math.max(0, MAX_A_DAY - today));
}

/* ---------- Facebook ---------- */
async function graph(route, options) {
  const res = await fetch(GRAPH + route, { ...options, signal: AbortSignal.timeout(30000) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) {
    const e = body.error || {};
    throw new Error('Facebook said no: HTTP ' + res.status + (e.code ? ', code ' + e.code : '') + (e.message ? ', ' + e.message : '') +
      (e.code === 190 ? '. The key in FACEBOOK_TOKEN has stopped working and needs making again.' : ''));
  }
  return body;
}

/* The secret is a person's or a system user's key. Facebook answers with the
   Pages it can post to, each with a key of its own, which is the one that posts. */
async function pageKey() {
  const id = (process.env.FACEBOOK_PAGE_ID || '').trim();
  const token = (process.env.FACEBOOK_TOKEN || '').trim();
  if (!token) throw new Error('FACEBOOK_TOKEN is not set.');
  const res = await graph('me/accounts?fields=id,name,access_token&limit=100', { headers: { Authorization: 'Bearer ' + token } });
  const pages = (res.data || []).filter((p) => p.access_token && (!id || p.id === id));
  if (pages.length !== 1) {
    throw new Error('The key should reach one Page and it reaches ' + pages.length + '.' +
      (pages.length ? ' Set FACEBOOK_PAGE_ID to one of: ' + pages.map((p) => p.name + ' ' + p.id).join(', ') : ''));
  }
  return { id: pages[0].id, name: pages[0].name, token: pages[0].access_token };
}

async function sendToFacebook(page, post) {
  const res = await graph(page.id + '/feed', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + page.token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: post.text, link: post.link })
  });
  return res.id || null;
}

/* A hidden picture is one nobody can see, for trying the whole path out. */
async function sendPicture(page, png, text, alt, hidden) {
  const form = new FormData();
  form.set('source', new Blob([png], { type: 'image/png' }), 'fivemile.png');
  form.set('caption', text);
  form.set('alt_text_custom', alt);
  if (hidden) form.set('published', 'false');
  const res = await graph(page.id + '/photos', { method: 'POST', headers: { Authorization: 'Bearer ' + page.token }, body: form });
  return hidden ? res.id : res.post_id || res.id || null;
}

const wordsOf = (post) => post.picture ? post.text + '\n\n' + post.link : post.text;
const monthAlt = (card) => card.title + '. ' + cardWords(card).join(' ');

/* The drawing is tried before anything is sent, so a post that falls back to a
   link can't also have gone up as a picture. */
async function send(page, post) {
  if (post.card) return sendPicture(page, await drawCard(post.card), post.text, monthAlt(post.card));
  if (!post.picture) return sendToFacebook(page, post);
  let png;
  try {
    png = await drawPicture(post.picture);
  } catch (error) {
    console.error('No picture for ' + post.key + ', so it goes up as a link. ' + error.message);
    process.exitCode = 1;
    return sendToFacebook(page, post);
  }
  return sendPicture(page, png, wordsOf(post), pictureWords(post.picture));
}

async function tryPicture(shared) {
  const next = new Date(); next.setDate(1); next.setMonth(next.getMonth() + 1);
  const card = cardFor(shared.season, await readJson('fivemile-monthly-card.json', { months: {} }), next.getFullYear(), next.getMonth() + 1);
  /* One of each kind of drawing out of the next two months. */
  const kinds = new Map();
  for (let i = 0; i < 60; i += 1) {
    for (const post of await postsFor(addDays(next, i), shared, [])) {
      if (post.picture && !kinds.has(post.picture.type)) kinds.set(post.picture.type, post);
    }
  }
  const drawn = [];
  for (const [type, post] of kinds) {
    drawn.push({ name: type, png: await drawPicture(post.picture), alt: pictureWords(post.picture) });
    console.log('Drew ' + type + ', for ' + post.key + '.');
  }
  const page = await pageKey();
  for (const p of [{ name: card.title, png: await drawCard(card), alt: monthAlt(card) }, ...drawn.slice(0, 1)]) {
    const id = await sendPicture(page, p.png, 'A test nobody should see.', p.alt, true);
    console.log('Facebook took the picture for ' + p.name + ', hidden.');
    await graph(id, { method: 'DELETE', headers: { Authorization: 'Bearer ' + page.token } });
    console.log('It was deleted. Nothing was posted.');
  }
}

/* Facebook keeps its own copy of a page's title and picture. After either one
   changes it goes on showing the old copy until it is told to look again. */
async function refresh() {
  const page = await pageKey();
  const xml = await fs.readFile(at('sitemap.xml'), 'utf8');
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
  let failed = 0;
  for (let i = 0; i < urls.length; i += 5) {
    await Promise.all(urls.slice(i, i + 5).map(async (url) => {
      try {
        const seen = await graph('?' + new URLSearchParams({ id: url, scrape: 'true' }), {
          method: 'POST', headers: { Authorization: 'Bearer ' + page.token }
        });
        console.log(url + ' -> ' + (((seen.image || [])[0] || {}).url || 'no picture'));
      } catch (error) {
        failed += 1;
        console.error(url + ': ' + error.message);
      }
    }));
  }
  if (failed) throw new Error(failed + ' of ' + urls.length + ' pages were not read again.');
  console.log('Facebook read ' + urls.length + ' pages again. Nothing was posted.');
}

/* What a reader sees on the Page, beside what we have down as posted. Used by
   the weekly look at whether posts went up and had their facts right. It says
   what went wrong and does not fail, because a failed run sends mail. */
async function readBack(posted) {
  const since = Date.now() - 10 * DAY;
  const page = await pageKey();
  const res = await graph(page.id + '/posts?' + new URLSearchParams({
    fields: 'id,created_time,message,permalink_url', since: String(Math.floor(since / 1000)), limit: '50'
  }), { headers: { Authorization: 'Bearer ' + page.token } });
  const up = res.data || [];
  for (const p of up) console.log('--- ' + p.created_time + ' ' + p.id + '\n' + (p.message || '(no words)') + '\n' + (p.permalink_url || '') + '\n');
  const ids = new Set(up.map((p) => p.id));
  const gone = posted.filter((p) => Date.parse(p.at) > since && !ids.has(p.id));
  gone.forEach((p) => console.log('NOT ON THE PAGE: ' + p.key + ', recorded ' + p.at));
  console.log(up.length + ' on the Page in ten days, ' + gone.length + ' recorded and not there.');
}

/* ---------- main ---------- */
const has = (name) => process.argv.includes(name);
function arg(name) {
  const i = process.argv.indexOf(name);
  return i === -1 ? null : process.argv[i + 1] || null;
}
const record = (post, now, id) => ({ key: post.key, kind: post.kind, at: now.toISOString(), id, urls: post.urls, running: post.running });

async function preview(shared, posted) {
  const from = arg('--from');
  const days = Number(arg('--days') || 1);
  if (from && !/^\d{4}-\d{2}-\d{2}$/.test(from)) throw new Error('--from wants a date like 2026-12-01.');
  const start = from ? new Date(from + 'T07:00:00') : new Date();
  const memory = from ? [] : posted.slice();
  let count = 0;
  for (let i = 0; i < days; i += 1) {
    const now = addDays(start, i);
    for (const post of await postsFor(now, shared, memory)) {
      memory.push(record(post, now, null));
      count += 1;
      console.log('--- ' + dayWords(now) + ' (' + post.kind + ')\n' + wordsOf(post) + '\n' + (post.picture ? '[picture: ' + pictureWords(post.picture) + ']' : post.link || 'with a picture') + '\n');
    }
  }
  console.log(count + ' posts over ' + days + (days === 1 ? ' day.' : ' days.'));
}

async function main() {
  if (has('--check')) {
    const page = await pageKey();
    console.log('The key works. The Page is ' + page.name + '. Nothing was posted.');
    return;
  }
  if (has('--refresh')) return refresh();
  const state = await readJson(STATE_FILE, { autoPost: false, posted: [] });
  const posted = state.posted || [];
  if (has('--read')) {
    try { await readBack(posted); } catch (error) { console.log('COULD NOT READ THE PAGE: ' + error.message); }
    return;
  }
  const shared = await loadShared();
  if (has('--preview')) return preview(shared, posted);
  if (has('--picture')) return tryPicture(shared);
  if (has('--draw')) {
    const i = process.argv.indexOf('--draw');
    const [month, out] = process.argv.slice(i + 1, i + 3);
    if (!/^\d{4}-\d{2}$/.test(month || '') || !out) throw new Error('--draw wants a month and a file, like 2027-02 out.png.');
    await fs.writeFile(out, await drawCard(cardFor(shared.season, await readJson('fivemile-monthly-card.json', { months: {} }), ...month.split('-').map(Number))));
    return;
  }
  if (has('--draw-day')) {
    const [day, out] = process.argv.slice(process.argv.indexOf('--draw-day') + 1);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day || '') || !out) throw new Error('--draw-day wants a date and a folder, like 2027-01-05 pictures.');
    await fs.mkdir(out, { recursive: true });
    for (const post of await postsFor(new Date(day + 'T07:00:00'), shared, [])) {
      if (!post.picture) continue;
      const file = path.join(out, day + '-' + post.kind.replace(/ /g, '-') + '.png');
      await fs.writeFile(file, await drawPicture(post.picture));
      console.log(file);
    }
    return;
  }
  if (!state.autoPost && !has('--post') && !has('--say')) {
    console.log('autoPost is off in ' + STATE_FILE + '. Nothing was posted.');
    return;
  }

  const now = new Date();
  /* The unasked runs can come at any hour. Nobody wants a post at 3 am. */
  if (!has('--post') && !has('--say') && (now.getHours() < POST_FROM || now.getHours() >= POST_UNTIL)) {
    console.log('It is outside posting hours. Nothing was posted.');
    return;
  }
  const posts = has('--say') ? byHand() : await postsFor(now, shared, posted);
  if (has('--say') && posted.some((p) => p.key === posts[0].key)) throw new Error('Those same words already went up.');
  if (!posts.length) { console.log('Nothing to post today.'); return; }
  const page = await pageKey();
  for (const post of posts) {
    let id;
    try {
      id = await send(page, post);
    } catch (error) {
      /* A picture that won't draw costs itself and not the post after it. The
         run still ends red, so somebody hears about it. */
      if (!post.card) throw error;
      console.error(error.message);
      process.exitCode = 1;
      continue;
    }
    /* Written after each one, so a failure on the second never repeats the first. */
    state.posted = posted.filter((p) => now - Date.parse(p.at) < KEEP_DAYS * DAY);
    posted.push(record(post, now, id));
    state.posted.push(posted[posted.length - 1]);
    await fs.writeFile(at(STATE_FILE), JSON.stringify(state, null, 2) + '\n');
    console.log('Posted: ' + post.key);
  }
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
