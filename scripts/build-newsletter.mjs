/* The monthly letter.

     node scripts/build-newsletter.mjs                       what the schedule runs: draft or send, by fivemile-newsletter.json
     node scripts/build-newsletter.mjs --preview             write the letter to _src/newsletter-preview.html, touch nothing else
     node scripts/build-newsletter.mjs --web                 write the newest letter, without birthdays, to fivemile-letter.html
     node scripts/build-newsletter.mjs --draft               put it in Buttondown as a draft
     node scripts/build-newsletter.mjs --send                send it to every subscriber
     node scripts/build-newsletter.mjs --edition 2026-11     use that edition rather than the newest one

   WHAT IT IS. A short email that goes out the day after the monthly edition.
   It reads the frozen edition (fivemile-editions/YYYY-MM.json) for how the
   month went and what the month ahead holds, the story index
   (news-archive/YYYY-MM.json) for the month's stories from the three towns,
   and the sign up desk for birthday shoutouts. Every sentence is
   written below and filled by rule, the same way the edition is. Nothing is
   generated. See DECISIONS.md 74 and 102.

   KEEPING UP. The card between the two months: what the EPA's list of permits
   on the creek did since the last letter, the road, and anything new or put
   right on the site. The permit counts come from fivemile-echo.json, compared
   with the ones saved with the last issue. The road and the site come from
   fivemile-letter-notes.json, which is written by hand. See DECISIONS.md 115.

   BIRTHDAYS. The sign up form asks for a first name, a place, and a birthday's
   month and day, never the year, and only when the reader ticks "Give me a
   shoutout". A shoutout prints the first name and the place and nothing else.
   Names live in a private Google Sheet and in the sent email only: this
   script never writes one into the repo, because the repo is public.

   DRAFT FIRST. fivemile-newsletter.json holds autoSend. While it is false the
   schedule only leaves a draft in Buttondown for Joe to read and send. It
   records each issue by edition month so one is never sent twice.

   THE KEY. BUTTONDOWN_API_KEY comes from the environment, which in Actions is
   a repository secret. It is never written to a file. */

process.env.TZ = 'America/Chicago';

import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...p) => path.join(ROOT, ...p);
const SITE = 'https://fivemile.now/';
const API = 'https://api.buttondown.com/v1';
const STATE_FILE = 'fivemile-newsletter.json';
const NOTES_FILE = 'fivemile-letter-notes.json';
/* Missing reports for this many quarters or more is what puts a business in
   the lead on What goes in. Keep in step with renderLead in
   fivemile-discharges.js, or the letter and the page count differently. */
const LATE_QUARTERS = 4;
const PREVIEW_FILE = path.join('_src', 'newsletter-preview.html');
/* The newest letter as a page on the site, so a reader who signs up between
   letters can read the one they just missed. The welcome page links to it.
   It never carries birthdays: a reader agreed to a shoutout in the email,
   not to their name and birthday sitting on the open web. */
const WEB_FILE = 'fivemile-letter.html';
const TOWNS = ['Graysville', 'Cardiff', 'Brookside'];
/* Every place the sign up form offers, so a shoutout prints only a place the
   site knows. Keep in step with LETTER_PLACES in fivemile-common.js. */
const PLACES = TOWNS.concat(['Adamsville', 'Alden', 'Blossburg', 'Chetopa', 'Coalburg', 'Daisey City', 'Dogtown', 'Edgewater', 'Forestdale', 'Linn Crossing', 'Maytown', 'McDonald Chapel', 'Mineral Springs', 'Minor', 'Mount Olive', 'Mulga', 'New Town', 'Pinckney City', 'Republic', 'Scarlet Town', 'Sylvan Springs', 'Watson']);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SMALL = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const THIRD_WORD = { above: 'warmer than normal', normal: 'normal', below: 'cooler than normal' };
const TURNING_NAMES = {
  'spring-equinox': 'spring equinox', 'summer-solstice': 'summer solstice',
  'fall-equinox': 'fall equinox', 'autumn-equinox': 'fall equinox', 'winter-solstice': 'winter solstice'
};
/* An issue older than this is not sent on a schedule. A run that was missed
   for weeks should not drop last month's dates into somebody's inbox. */
const STALE_DAYS = 12;
const MAX_STORIES = 8;

/* ---------- words ---------- */
function monthOf(key) { return Number(key.slice(5, 7)); }
function monthName(key) { return MONTHS[monthOf(key) - 1]; }
function onDay(dateKey) { return MONTHS[Number(dateKey.slice(5, 7)) - 1] + ' ' + Number(dateKey.slice(8)); }
function dayOfWeek(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return DAYS[new Date(y, m - 1, d, 12).getDay()];
}
function words(n) { return n >= 0 && n <= 10 ? SMALL[n] : n.toLocaleString('en-US'); }
function counted(n, one, many) { return words(n) + ' ' + (n === 1 ? one : many); }
function times(n) { return n === 1 ? 'once' : n === 2 ? 'twice' : words(n) + ' times'; }
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function listWords(items) {
  if (items.length < 2) return items.join('');
  if (items.length === 2) return items[0] + ' and ' + items[1];
  return items.slice(0, -1).join(', ') + ', and ' + items[items.length - 1];
}
function hoursMinutesWords(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const unit = (n, one, many) => n + ' ' + (n === 1 ? one : many);
  if (!h) return unit(m, 'minute', 'minutes');
  return unit(h, 'hour', 'hours') + (m ? ' and ' + unit(m, 'minute', 'minutes') : '');
}
/* Buttondown fills in {{ }} and {% %} before it mails, so a brace in a headline
   goes in as its code and reads the same. */
function esc(v) {
  return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/\{/g, '&#123;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/* ---------- the email's HTML ----------
   Built the way email has to be: tables for layout and every style inline,
   because Gmail and Outlook ignore stylesheets and most of modern CSS. Plus
   Jakarta Sans falls back to the system sans, and there are no italics and no
   serif. The look follows the site: the brown masthead and red strip, paper
   behind cards with a 14px radius, mono for labels. Buttondown wraps this in
   its own template, which carries the unsubscribe link. */
const SANS = 'Plus Jakarta Sans,Helvetica,Arial,sans-serif';
const MONO = 'DM Mono,Menlo,Consolas,monospace';
const C = { red: '#C8102E', paper: '#F2E8D5', card: '#FAF6EE', ink: '#1C1208', ink2: '#4a3418', mast: '#3D2810', line: '#DDCFB8', soft: '#7a6548' };
const S = {
  h2: 'font-family:' + SANS + ';font-size:22px;line-height:1.25;font-weight:800;color:' + C.ink + ';margin:0 0 4px;',
  h3: 'font-family:' + MONO + ';font-size:12px;letter-spacing:0.12em;text-transform:uppercase;font-weight:500;color:' + C.red + ';margin:20px 0 10px;padding:0 0 6px;border-bottom:1px solid ' + C.line + ';',
  p: 'font-family:' + SANS + ';font-size:16.5px;line-height:1.55;color:' + C.ink2 + ';margin:0 0 12px;',
  a: 'color:' + C.red + ';',
  small: 'font-family:' + MONO + ';font-size:12px;letter-spacing:0.06em;color:' + C.soft + ';'
};
const h2 = (t) => '<h2 style="' + S.h2 + '">' + esc(t) + '</h2>';
const h3 = (t) => '<h3 style="' + S.h3 + '">' + esc(t) + '</h3>';
const p = (html) => '<p style="' + S.p + '">' + html + '</p>';
/* Buttondown paints every link in its accent color over the inline style, so a
   headline that should read in ink carries its color on a span inside. */
const link = (href, text) => '<a href="' + esc(href) + '" style="' + S.a + '">' + esc(text) + '</a>';
const door = (page, text) => '<p style="' + S.p + 'margin:0 0 4px;font-weight:700;font-size:15px;"><a href="' + esc(SITE + page) +
  '" style="color:' + C.red + ';text-decoration:none;">' + esc(text) + ' \u2192</a></p>';
const table = (inner, style) => '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;' + (style || '') + '">' + inner + '</table>';
const card = (inner) => table('<tr><td style="padding:22px 22px 14px;">' + inner + '</td></tr>',
  'background:' + C.card + ';border:1px solid ' + C.line + ';border-radius:14px;') + gap(16);
const gap = (h) => '<div style="height:' + h + 'px;line-height:' + h + 'px;font-size:1px;">&nbsp;</div>';
const rule = '<div style="height:1px;background:' + C.line + ';margin:4px 0 12px;font-size:1px;line-height:1px;">&nbsp;</div>';
/* A button that survives Buttondown and Outlook: the red is on a table cell,
   and the white text sits on a span, because Buttondown paints link text in
   its accent color, which is this same red. */
const button = (href, text) => '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;"><tr>' +
  '<td bgcolor="' + C.red + '" style="background:' + C.red + ';border-radius:14px;">' +
  '<a href="' + esc(href) + '" style="display:inline-block;color:#ffffff;font-family:' + SANS + ';font-size:16px;font-weight:700;line-height:1.2;text-decoration:none;padding:13px 22px;border-radius:14px;">' +
  '<span style="color:#ffffff;">' + esc(text) + '</span></a></td></tr></table>';
/* Every town tag is the same: white on masthead brown. The towns have no
   colors. See DECISIONS.md 11. */
const pill = (town) => '<span style="display:inline-block;font-family:' + MONO + ';font-size:11px;letter-spacing:0.1em;text-transform:uppercase;color:#ffffff;background:' +
  C.mast + ';border-radius:999px;padding:3px 9px;">' + esc(town) + '</span>';

/* The figures across the top: the month in three numbers, taken from what
   the edition has. A tile is a label and a number, not a sentence. */
function tiles(ed) {
  const out = [];
  const s = ed.was.station;
  const c = ed.was.creek;
  const si = ed.was.sightings;
  if (s && s.avg != null) out.push({ big: String(s.avg), unit: '\u00b0', label: 'Average temperature' });
  if (s && s.rain != null) out.push({ big: s.rain.toFixed(2), unit: ' in', label: 'Rain at our station' });
  if (c && c.peak) out.push({ big: c.peak.value.toFixed(2), unit: ' ft', label: 'Creek high, ' + onDay(c.peak.date) });
  if (si && si.count) out.push({ big: String(si.count), label: 'New to our list' });
  if (ed.ahead.dates && ed.ahead.dates.length) out.push({ big: String(ed.ahead.dates.length), label: 'Dates in ' + monthName(ed.ahead.month) });
  const pick = out.slice(0, 3);
  if (!pick.length) return '';
  const w = Math.floor(100 / pick.length);
  return table('<tr>' + pick.map((x, i) =>
    '<td width="' + w + '%" valign="top" style="padding:0 ' + (i === pick.length - 1 ? 0 : 5) + 'px 0 ' + (i === 0 ? 0 : 5) + 'px;">' +
    table('<tr><td style="padding:14px 12px;text-align:center;">' +
      '<div style="font-family:' + SANS + ';font-size:26px;line-height:1.1;font-weight:800;color:' + C.ink + ';white-space:nowrap;">' + esc(x.big) + (x.unit ? '<span style="font-size:15px;font-weight:700;">' + esc(x.unit) + '</span>' : '') + '</div>' +
      '<div style="font-family:' + MONO + ';font-size:11px;line-height:1.35;letter-spacing:0.08em;text-transform:uppercase;color:' + C.soft + ';margin-top:6px;">' + esc(x.label) + '</div>' +
      '</td></tr>', 'background:' + C.card + ';border:1px solid ' + C.line + ';border-radius:14px;') +
    '</td>').join('') + '</tr>') + gap(16);
}

/* ---------- sections ---------- */
function monthSection(ed, stories) {
  const name = monthName(ed.month);
  const out = [h2(name + ' along the creek')];

  const s = ed.was.station;
  if (s) {
    const say = [];
    if (s.tempDiff != null) {
      say.push(Math.abs(s.tempDiff) < 0.5
        ? 'It averaged ' + s.avg + ' degrees, day and night together. That\'s about normal for ' + name + '.'
        : 'It averaged ' + s.avg + ' degrees, day and night together. That\'s ' + Math.abs(s.tempDiff).toFixed(1) + ' degrees ' +
          (s.tempDiff > 0 ? 'warmer' : 'cooler') + ' than normal for ' + name + '.');
    }
    say.push('The hottest day was ' + onDay(s.hot.date) + ' at ' + s.hot.value + ' degrees, and the coldest night was ' +
      onDay(s.cold.date) + ' at ' + s.cold.value + '.');
    say.push('Our station measured ' + s.rain.toFixed(2) + ' inches of rain. The Birmingham airport usually gets ' + s.rainNormal.toFixed(2) + ' in ' + name + '.' + (s.wettest ? ' The wettest day was ' + onDay(s.wettest.date) + ', with ' + s.wettest.value.toFixed(2) + ' inches.' : ''));
    out.push(h3('Weather'), p(esc(say.join(' '))), door('fivemile-weather-archive.html', 'Weather log'));
  }

  const c = ed.was.creek;
  if (c) {
    const say = [c.daysHigh
      ? 'Five Mile Creek went over the high water line on ' + counted(c.daysHigh, 'day', 'days') + '. That line is ' + c.line + ' feet at Republic.'
      : 'Five Mile Creek stayed under the high water line all month. That line is ' + c.line + ' feet at Republic.'];
    if (c.typicalPeak != null) {
      const ratio = c.peak.value / c.typicalPeak;
      const how = ratio >= 1.05 ? 'higher than' : ratio <= 0.95 ? 'lower than' : 'about the same as';
      say.push('The highest it got was ' + c.peak.value.toFixed(2) + ' feet, on ' + onDay(c.peak.date) + '. That\'s ' + how +
        ' usual. It usually tops out around ' + c.typicalPeak.toFixed(2) + ' feet in ' + name + '.');
    }
    out.push(h3('The creek'), p(esc(say.join(' '))), door('fivemile-creek-archive.html', 'Creek log'));
  }

  const si = ed.was.sightings;
  if (si && si.count) {
    out.push(h3('Sightings'), p(esc(cap(counted(si.count, 'plant or animal', 'plants and animals')) + ' went on our list for the first time.' +
      (si.names.length ? (si.names.length < si.count ? ' They include ' : si.count === 1 ? ' It was the ' : ' They were the ') + listWords(si.names) + '.' : ''))), door('fivemile-nature.html', 'Nature Watch'));
  }

  out.push(h3('In the news'));
  if (stories.length) {
    out.push(stories.map((st, i) => (i ? rule : '') +
      '<div style="margin:0 0 6px;">' + pill(st.town) + '</div>' +
      '<p style="' + S.p + 'margin:0 0 4px;"><a href="' + esc(st.url) + '" style="color:' + C.ink + ';font-weight:700;text-decoration:none;"><span style="color:' + C.ink + ';">' + esc(st.title) + '</span></a></p>' +
      '<p style="' + S.small + 'margin:0 0 ' + (st.also.length || st.running ? '4px' : '12px') + ';">' + esc(st.outlet) + ', ' + esc(onDay(localKey(st.published_at))) + '</p>' +
      (st.also.length ? '<p style="' + S.small + 'margin:0 0 ' + (st.running ? '4px' : '12px') + ';">Also ' +
        st.also.map((o) => '<a href="' + esc(o.url) + '" style="' + S.a + '">' + esc(o.outlet) + '</a>').join(', ') + '</p>' : '') +
      (st.running ? '<p style="' + S.small + 'margin:0 0 12px;">' +
        link(SITE + 'fivemile-news-archive.html?story=' + encodeURIComponent(st.running.id), 'Follow the story: ' + st.running.name + ' \u2192') + '</p>' : '')).join(''));
  } else {
    out.push(p(esc('Nothing from our neighborhood made the news in ' + name + '.')));
  }
  out.push(door('fivemile-news-archive.html', 'Story index'));
  return card(out.join(''));
}

function aheadSection(ed) {
  const a = ed.ahead;
  const name = monthName(a.month);
  const out = [h2(name + ' ahead')];

  const say = [];
  if (a.noaa) {
    const piece = (call, kind) => {
      const noun = kind === 'temp' ? 'temperature' : 'rain';
      if (call.cat === 'equal') return 'even odds on ' + noun;
      const warm = kind === 'temp';
      const word = call.cat === 'above' ? (warm ? 'warmer' : 'wetter') : call.cat === 'below' ? (warm ? 'cooler' : 'drier') : 'near normal';
      const what = word === 'near normal' ? 'a normal month' : 'a ' + word + ' than normal month';
      return call.prob != null && call.prob <= 33 ? 'slightly better odds of ' + what : 'a ' + call.prob + ' percent chance of ' + what;
    };
    say.push(a.noaa.temp.cat === 'equal' && a.noaa.rain.cat === 'equal'
      ? 'NOAA, the government\'s weather agency, doesn\'t pick a side for ' + name + ', on temperature or on rain.'
      : 'NOAA, the government\'s weather agency, gives us ' + piece(a.noaa.temp, 'temp') + ', and ' + piece(a.noaa.rain, 'rain') + '.');
  }
  if (a.fivemile) {
    say.push(a.fivemile.cat === 'none'
      ? 'FIVEMILE isn\'t making a guess for ' + name + '. It could go either way.'
      : 'FIVEMILE\'s guess is a ' + THIRD_WORD[a.fivemile.cat] + ' ' + name + '. After a month like this one, ' + name +
        ' has turned out that way in ' + a.fivemile.hits + ' of ' + a.fivemile.n + ' years at the airport.');
  }
  const n = a.normals;
  if (n) {
    const move = (from, to) => (to > from ? 'rise from ' : to < from ? 'fall from ' : 'hold at ') + from + (to !== from ? ' to ' + to : '');
    say.push('Normal highs ' + move(n.highFrom, n.highTo) + ' degrees by the end of the month. The airport usually gets ' + n.rain.toFixed(2) + ' inches of rain.');
  }
  if (say.length) out.push(h3('The outlook'), p(esc(say.join(' '))));

  const sky = a.sky;
  if (sky) {
    const change = sky.last - sky.first;
    const t = ['We ' + (change < 0 ? 'lose ' : 'gain ') + hoursMinutesWords(Math.abs(change)) + ' of daylight in ' + name + '.'];
    if (sky.turning && TURNING_NAMES[sky.turning.name]) t.push('The ' + TURNING_NAMES[sky.turning.name] + ' is ' + onDay(sky.turning.date) + '.');
    out.push(h3('The sun'), p(esc(t.join(' '))));
  }

  if (a.dates && a.dates.length) {
    out.push(h3('Dates'));
    out.push(table(a.dates.map((d, i) => {
      const mon = MONTHS[Number(d.date.slice(5, 7)) - 1].slice(0, 3).toUpperCase();
      const title = d.url
        ? '<a href="' + esc(d.url) + '" style="color:' + C.ink + ';font-weight:700;text-decoration:none;"><span style="color:' + C.ink + ';">' + esc(d.title) + '</span></a>'
        : '<span style="color:' + C.ink + ';font-weight:700;">' + esc(d.title) + '</span>';
      return '<tr><td width="58" valign="top" style="padding:' + (i ? 12 : 2) + 'px 14px 12px 0;">' +
        table('<tr><td style="padding:7px 4px 8px;text-align:center;">' +
          '<div style="font-family:' + MONO + ';font-size:11px;letter-spacing:0.1em;color:' + C.red + ';">' + mon + '</div>' +
          '<div style="font-family:' + SANS + ';font-size:22px;line-height:1.1;font-weight:800;color:' + C.ink + ';">' + Number(d.date.slice(8)) + '</div>' +
          '<div style="font-family:' + MONO + ';font-size:10px;letter-spacing:0.08em;color:' + C.soft + ';">' + dayOfWeek(d.date).slice(0, 3).toUpperCase() + '</div>' +
          '</td></tr>', 'background:' + C.paper + ';border-radius:10px;') +
        '</td><td valign="top" style="padding:' + (i ? 12 : 2) + 'px 0 12px;' + (i ? 'border-top:1px solid ' + C.line + ';' : '') + '">' +
        '<p style="' + S.p + 'margin:0 0 4px;">' + title + '</p>' +
        (d.blurb ? '<p style="' + S.p + 'font-size:15px;margin:0;">' + esc(d.blurb) + '</p>' : '') +
        '</td></tr>';
    }).join('')), gap(8), door('fivemile-calendar.html', 'Calendar'));
  }
  return card(out.join(''));
}

/* Permit numbers and never names, on file or in the letter. A name in an
   email is there for good, and the EPA's record changes. See DECISIONS.md 63. */
function permitSnapshot(echo) {
  const rows = (echo && echo.facilities) || [];
  if (!rows.length) return null;
  const ids = (list) => list.map((f) => f.permit).filter(Boolean).sort();
  return {
    active: ids(rows),
    late: ids(rows.filter((f) => /failure to report/i.test(String(f.main_violation || '')) &&
      Number(f.main_violation_quarters) >= LATE_QUARTERS))
  };
}

function permitWords(now, before) {
  const say = [];
  const n = now.late.length;
  say.push(n
    ? 'The EPA says it is missing a year or more of reports from ' + counted(n, 'business', 'businesses') +
      ' that can put something into Five Mile Creek.'
    : 'The EPA doesn\'t show any business on Five Mile Creek missing a year or more of reports right now.');
  if (before) {
    const was = before.late.length;
    const left = before.late.filter((id) => !now.late.includes(id)).length;
    const joined = now.late.filter((id) => !before.late.includes(id)).length;
    if (!left && !joined) {
      if (n) say.push('That\'s the same as last time.');
    } else {
      if (was !== n) say.push('Last time it was ' + words(was) + '.');
      if (joined) say.push(cap(counted(joined, 'business is', 'businesses are')) + ' new to that list.');
      if (left) {
        say.push(cap(counted(left, 'business', 'businesses')) + ' came off the list. That can mean the reports came in. ' +
          'It can also mean the old ones are too far back for the EPA to count.');
      }
    }
    const added = now.active.filter((id) => !before.active.includes(id)).length;
    const ended = before.active.filter((id) => !now.active.includes(id)).length;
    if (added) say.push(cap(counted(added, 'new permit', 'new permits')) + ' showed up on the creek.');
    if (ended) say.push(cap(counted(ended, 'permit', 'permits')) + ' ended.');
  }
  if (n) say.push('A missing report doesn\'t mean something bad went in. It means nobody can say.');
  return say.join(' ');
}

function keepingUpSection(ed, permits, notes) {
  const of = (about) => notes.filter((x) => x.about === about && x.text && String(x.date || '').slice(0, 7) === ed.month);
  const line = (x) => p(esc(x.text) + (x.page ? ' ' + link(SITE + x.page, x.link || 'Have a look') : ''));
  const out = [h2('What we\'re keeping up with')];
  if (permits.now) {
    out.push(h3('What goes in the creek'), p(esc(permitWords(permits.now, permits.before))), door('fivemile-discharges.html', 'What goes in'));
  }
  const road = of('road');
  out.push(h3('Cardiff-Lynns Crossing Road'),
    road.length ? road.map(line).join('')
      : p(esc('We didn\'t find anything new on record about the road in ' + monthName(ed.month) + '.')),
    door('fivemile-lynns-crossing.html', 'What we know, and who to call'));
  const site = of('site');
  if (site.length) out.push(h3('New on the site'), site.map(line).join(''));
  const fixed = of('fixed');
  if (fixed.length) out.push(h3('What we got wrong'), fixed.map(line).join(''));
  return card(out.join(''));
}

/* One plant or animal from the field guide for the month ahead, picked by hand
   in fivemile-letter-lookout.json. The name, the photo and its credit come
   from the guide, so the letter and the guide never disagree. A month with
   no pick has no card. */
function lookoutSection(monthKey, pick, guide) {
  if (!pick || !guide) return '';
  const sp = (guide.species || []).find((x) => x.id === pick.guide);
  if (!sp) return '';
  // A pick can bring its own photo and credit when the guide has none that fits.
  const ph = pick.img ? (pick.credit || (sp.photos || [])[pick.photo || 0]) : null;
  const img = ph && pick.img ? '<img src="' + esc(SITE + pick.img) + '" width="100%" alt="' + esc(ph.alt || sp.name) +
    '" style="display:block;width:100%;max-width:556px;height:auto;border:0;border-radius:10px;margin:6px 0 6px;">' : '';
  const credit = ph ? '<p style="' + S.small + 'margin:0 0 4px;">Photo: <a href="' + esc(ph.url) + '" style="color:' + C.soft + ';">' +
    esc(ph.credit) + '</a>, ' + esc(ph.license) + (ph.source ? ', ' + esc(ph.source) : '') + '</p>' : '';
  return card(h2('On the lookout in ' + monthName(monthKey)) + h3(pick.title || sp.name) + img + credit + gap(8) +
    (pick.text || []).map((x) => p(esc(x))).join('') +
    door('fivemile-guide.html#' + sp.id, sp.name + ' in the field guide'));
}

function birthdaySection(monthKey, people) {
  if (!people.length) return '';
  const name = monthName(monthKey);
  return card(h2('\uD83C\uDF82 Birthdays in ' + name) + gap(6) +
    people.map((x, i) => (i ? rule : '') + '<p style="' + S.p + 'margin:0 0 12px;"><b style="color:' + C.ink + ';">' + esc(x.name) + '</b>' +
      (x.town ? ' of ' + esc(x.town) : '') + '<span style="' + S.small + '"> &nbsp;' + esc(name + ' ' + x.day).toUpperCase() + '</span></p>').join('') +
    p(esc('Happy birthday from all of us along the creek.')));
}

function letterHtml(ed, stories, birthdays, permits, notes, lookout) {
  const editionPage = 'fivemile-edition-' + ed.month + '.html';
  const issue = monthName(ed.ahead.month) + ' ' + ed.ahead.month.slice(0, 4);
  const masthead = table(
    '<tr><td style="background:' + C.mast + ';padding:22px 24px 18px;border-radius:14px 14px 0 0;">' +
      '<a href="' + SITE + '" style="text-decoration:none;"><span style="font-family:' + SANS + ';font-size:32px;line-height:1;font-weight:800;letter-spacing:0.04em;color:' + C.card + ';">FIVEMILE</span></a>' +
      '<div style="font-family:' + SANS + ';font-size:14px;line-height:1.4;color:#E9DCC3;margin-top:6px;">One creek. One community.</div>' +
    '</td></tr>' +
    '<tr><td style="background:' + C.red + ';height:6px;line-height:6px;font-size:1px;">&nbsp;</td></tr>' +
    '<tr><td style="background:' + C.card + ';padding:14px 24px;border:1px solid ' + C.line + ';border-top:0;border-radius:0 0 14px 14px;">' +
      '<span style="' + S.small + 'color:' + C.red + ';letter-spacing:0.12em;text-transform:uppercase;">The monthly letter \u00b7 ' + esc(issue) + '</span>' +
      (ed.lede ? '<p style="' + S.p + 'color:' + C.ink + ';font-size:18px;font-weight:700;margin:8px 0 2px;">' + esc(ed.lede) + '</p>' : '') +
    '</td></tr>') + gap(16);

  const close = card(h2('The whole edition') +
    p(esc('It has more about the month, and it shows if NOAA and FIVEMILE got their ' + monthName(ed.month) + ' forecasts right.')) +
    '<div style="margin:4px 0 10px;">' + button(SITE + editionPage, 'Read the ' + monthName(ed.month) + ' edition') + '</div>' +
    p(esc('Did we miss something? Reply to this letter and tell us.')));

  const foot = '<p style="' + S.small + 'text-align:center;line-height:1.7;margin:4px 0 0;">FIVEMILE. One creek. One community.<br>' +
    '<a href="' + SITE + '" style="color:' + C.soft + ';">fivemile.now</a> \u00b7 ' +
    '<a href="mailto:letter@fivemile.now" style="color:' + C.soft + ';">letter@fivemile.now</a></p>';

  const body = masthead + tiles(ed) + monthSection(ed, stories) + keepingUpSection(ed, permits, notes) + aheadSection(ed) + (lookout || '') + birthdaySection(ed.ahead.month, birthdays) + close + foot;
  return table('<tr><td align="center" style="padding:20px 12px 28px;">' +
    '<!--[if mso]><table role="presentation" width="600" align="center"><tr><td><![endif]-->' +
    '<div style="max-width:600px;margin:0 auto;text-align:left;">' + body + '</div>' +
    '<!--[if mso]></td></tr></table><![endif]-->' +
    '</td></tr>', 'background:' + C.paper + ';');
}

/* ---------- inputs ---------- */
function localKey(iso) {
  const d = new Date(iso);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

async function readJson(rel, fallback) {
  try { return JSON.parse(await fs.readFile(at(rel), 'utf8')); } catch (e) {
    if (fallback !== undefined) return fallback;
    throw e;
  }
}

async function latestEdition() {
  const files = (await fs.readdir(at('fivemile-editions'))).filter((f) => /^\d{4}-\d{2}\.json$/.test(f)).sort();
  if (!files.length) throw new Error('No edition on file.');
  return files[files.length - 1].slice(0, 7);
}

/* Stories about the three towns. Obituaries never go out in a notification
   of any kind, and this is one. See DECISIONS.md 22.

   Four outlets filing the same council vote are one story, folded by the rule
   in fivemile-stories-core.js, the same one the news page and the story index
   use. The first report is the headline and the rest are named under it. A
   story that belongs to a running story carries it, so the letter can point
   at the whole thing. See DECISIONS.md 104. */
async function storyRule() {
  const context = vm.createContext({});
  vm.runInContext(await fs.readFile(at('fivemile-stories-core.js'), 'utf8'), context, { filename: 'fivemile-stories-core.js' });
  if (!context.FivemileStories) throw new Error('fivemile-stories-core.js did not load');
  return context.FivemileStories;
}

async function townStories(monthKey) {
  const rule = await storyRule();
  const running = await readJson('fivemile-running-stories.json', { stories: [] });
  const file = await readJson(path.join('news-archive', monthKey + '.json'), { stories: [] });
  const reports = (file.stories || [])
    .filter((s) => TOWNS.includes(s.town) && s.section !== 'obituaries' && !(s.tags || []).includes('Obituary') && s.url && s.title)
    .sort((a, b) => String(a.published_at).localeCompare(String(b.published_at)));
  return rule.group(reports)
    .map((g) => ({ ...g.lead, url: g.link || g.lead.url, also: g.also, running: rule.runningStoryOf(g.lead, running.stories) }))
    .sort((a, b) => String(b.published_at).localeCompare(String(a.published_at)))
    .slice(0, MAX_STORIES)
    .sort((a, b) => TOWNS.indexOf(a.town) - TOWNS.indexOf(b.town) || String(a.published_at).localeCompare(String(b.published_at)));
}

/* ---------- Buttondown ---------- */
function headers(key, extra) {
  return { Authorization: 'Token ' + key, 'Content-Type': 'application/json', ...(extra || {}) };
}

/* Birthdays come from the sign up desk, a Google Apps Script beside the
   Google Form the sign up page posts to (scripts/apps-script/letter-signup.gs).
   Buttondown's free plan keeps no details beyond the address. The desk
   answers with first name, town and day, only for readers who ticked the
   shoutout box and are still subscribed. Its address is the secret
   BIRTHDAYS_URL. */
async function shoutouts(url, monthKey) {
  const res = await fetch(url + (url.includes('?') ? '&' : '?') + 'month=' + monthOf(monthKey), { redirect: 'follow' });
  if (!res.ok) throw new Error('Birthday list: HTTP ' + res.status);
  const list = await res.json();
  if (!Array.isArray(list)) throw new Error('Birthday list: not a list');
  return list;
}
/* A first name is printed as typed, after this: letters, spaces, hyphens,
   apostrophes and periods only, at most 24 characters. Anything that does not
   come through whole is left out rather than printed mangled. */
function cleanName(raw) {
  const s = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!s || s.length > 24 || !/^[\p{L}][\p{L} .'\u2019-]*$/u.test(s)) return null;
  return s;
}

function birthdaysFor(list, monthKey) {
  const month = monthOf(monthKey);
  const daysIn = new Date(2024, month, 0).getDate();
  const people = [];
  for (const x of list) {
    const day = Number(x.day);
    if (!Number.isInteger(day) || day < 1 || day > daysIn) continue;
    const name = cleanName(x.name);
    if (!name) continue;
    people.push({ name, town: PLACES.includes(x.town) ? x.town : null, day });
  }
  return people.sort((a, b) => a.day - b.day || a.name.localeCompare(b.name));
}
async function createEmail(key, subject, body, send) {
  const res = await fetch(API + '/emails', {
    method: 'POST',
    headers: headers(key, send ? { 'X-Buttondown-Live-Dangerously': 'true' } : {}),
    body: JSON.stringify({ subject, body, status: send ? 'about_to_send' : 'draft' })
  });
  const text = await res.text();
  if (!res.ok) throw new Error('Buttondown create email: HTTP ' + res.status + ' ' + text.slice(0, 400));
  return JSON.parse(text);
}

/* A draft already made for this edition is updated in place rather than made
   again. Buttondown refuses a second email with the same subject
   (email_duplicate), and Joe should only ever have one draft to read. If the
   draft was deleted in Buttondown, a new one is made. */
async function updateEmail(key, id, subject, body, send) {
  const res = await fetch(API + '/emails/' + encodeURIComponent(id), {
    method: 'PATCH',
    headers: headers(key, send ? { 'X-Buttondown-Live-Dangerously': 'true' } : {}),
    body: JSON.stringify(send ? { subject, body, status: 'about_to_send' } : { subject, body })
  });
  const text = await res.text();
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('Buttondown update email: HTTP ' + res.status + ' ' + text.slice(0, 400));
  return JSON.parse(text);
}

/* ---------- main ---------- */
function arg(name) {
  const i = process.argv.indexOf(name);
  return i === -1 ? null : process.argv[i + 1] || null;
}
const has = (name) => process.argv.includes(name);

async function main() {
  const state = await readJson(STATE_FILE, { autoSend: false, issues: [] });
  const webOnly = has('--web');
  const mode = webOnly ? 'preview' : has('--preview') ? 'preview' : has('--send') ? 'send' : has('--draft') ? 'draft' : (state.autoSend ? 'send' : 'draft');
  const scheduled = !has('--preview') && !has('--send') && !has('--draft') && !webOnly;
  const month = arg('--edition') || await latestEdition();
  const ed = await readJson(path.join('fivemile-editions', month + '.json'));
  const subject = 'FIVEMILE: ' + monthName(ed.month) + ' along the creek, ' + monthName(ed.ahead.month) + ' ahead';

  const done = (state.issues || []).filter((x) => x.edition === month);
  if (mode !== 'preview' && done.some((x) => x.status === 'sent')) {
    console.log('The letter for the ' + month + ' edition already went out. Nothing to do.');
    return;
  }
  if (scheduled && mode === 'draft' && done.some((x) => x.status === 'draft')) {
    console.log('A draft for the ' + month + ' edition is already in Buttondown. Nothing to do.');
    return;
  }
  if (scheduled) {
    const age = (Date.now() - new Date(ed.built + 'T12:00:00').getTime()) / 86400000;
    if (age > STALE_DAYS) {
      console.log('The newest edition, ' + month + ', was built ' + Math.round(age) + ' days ago. Too old to mail on a schedule.');
      return;
    }
  }

  const key = process.env.BUTTONDOWN_API_KEY || '';
  if (!key && mode !== 'preview') throw new Error('BUTTONDOWN_API_KEY is not set.');
  const desk = process.env.BIRTHDAYS_URL || '';
  let birthdays = [];
  if (desk) {
    try {
      birthdays = birthdaysFor(await shoutouts(desk, ed.ahead.month), ed.ahead.month);
    } catch (e) {
      // A letter without birthdays is better than no letter, but a send with
      // a broken list would skip somebody, so a send stops here.
      if (mode === 'send') throw e;
      console.warn('Could not read the birthday list: ' + e.message);
    }
  } else if (mode === 'send') {
    throw new Error('BIRTHDAYS_URL is not set.');
  }
  /* Two made up names so a preview shows what a shoutout looks like. Preview
     only: a draft or a send never takes this. */
  if (mode === 'preview' && has('--sample-birthdays') && !webOnly) {
    birthdays = [{ name: 'Jordan', town: 'Graysville', day: 4 }, { name: 'Sam', town: 'Brookside', day: 19 }];
  }
  const stories = await townStories(ed.month);
  /* A letter already on record keeps the counts it went out with, so its page
     on the site can be written again later and still say the same thing. */
  const issues = state.issues || [];
  const onRecord = issues.find((x) => x.edition === month && x.status === 'sent' && x.permits);
  const earlier = issues.filter((x) => x.edition < month && x.permits).sort((a, b) => a.edition.localeCompare(b.edition)).pop();
  const permits = {
    now: onRecord ? onRecord.permits : permitSnapshot(await readJson('fivemile-echo.json', null)),
    before: earlier ? earlier.permits : null
  };
  const notes = (await readJson(NOTES_FILE, { notes: [] })).notes || [];
  /* --lookout MM shows a month's pick in a preview before its edition exists. */
  const lookMonth = (mode === 'preview' && arg('--lookout')) || ed.ahead.month.slice(5, 7);
  const picks = (await readJson('fivemile-letter-lookout.json', { months: {} })).months || {};
  const lookout = lookoutSection(ed.ahead.month.slice(0, 5) + lookMonth, picks[lookMonth], await readJson('fivemile-guide.json', null));
  const html = letterHtml(ed, stories, birthdays, permits, notes, lookout);
  console.log(subject + ': ' + stories.length + ' stories, ' + (ed.ahead.dates || []).length + ' dates, ' + birthdays.length + ' birthdays.');

  const webHtml = birthdays.length ? letterHtml(ed, stories, [], permits, notes, lookout) : html;
  const writeWeb = async () => {
    const page = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<meta name="robots" content="noindex"><title>' + esc(subject) + '</title>' +
      '<link rel="icon" href="icons/icon-192.png"><meta property="og:image" content="https://fivemile.now/fivemile-card-bold.png">' +
      '</head><body style="margin:0;background:#F2E8D5;">' + webHtml + '</body></html>';
    await fs.writeFile(at(WEB_FILE), page);
    console.log('Wrote ' + WEB_FILE);
  };
  if (webOnly) { await writeWeb(); return; }

  if (mode === 'preview') {
    const page = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>' + esc(subject) + '</title></head><body style="margin:0;background:#F2E8D5;">' +
      '<p style="' + S.small + 'text-align:center;margin:0;padding:14px 12px 0;">Subject: ' + esc(subject) + (has('--sample-birthdays') ? '<br>PREVIEW: the two birthdays are made up samples' : '') + '</p>' + html + '</body></html>';
    await fs.mkdir(at('_src'), { recursive: true });
    await fs.writeFile(at(PREVIEW_FILE), page);
    console.log('Wrote ' + PREVIEW_FILE);
    return;
  }

  const body = '<!-- buttondown-editor-mode: plaintext -->\n' + html;
  const drafted = done.filter((x) => x.status === 'draft' && x.email).pop();
  let email = drafted ? await updateEmail(key, drafted.email, subject, body, mode === 'send') : null;
  if (drafted && email) console.log('Updated the draft already in Buttondown.');
  if (!email) email = await createEmail(key, subject, body, mode === 'send');
  state.issues = (state.issues || []).filter((x) => !(x.edition === month && x.status === 'draft'));
  state.issues.push({ edition: month, status: mode === 'send' ? 'sent' : 'draft', email: email.id || null, at: new Date().toISOString(), permits: permits.now });
  await fs.writeFile(at(STATE_FILE), JSON.stringify(state, null, 2) + '\n');
  if (mode === 'send') await writeWeb();
  console.log((mode === 'send' ? 'Sent' : 'Drafted') + ' in Buttondown: ' + (email.id || '(no id returned)'));
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
