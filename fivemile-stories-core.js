/* ===========================================================================
   fivemile-stories-core.js

   One story, one headline. Four outlets covering the same council vote file
   four headlines, worded four ways, and a reader running down the page should
   meet that vote once, with the other three outlets named and linked under
   it. This file decides which reports are the same story. See DECISIONS.md 103.

   Four readers, one rule:

     scripts/fetch-news.mjs          folds repeats before the live file is written
     fivemile-news.html              folds what the live file and the desk hand it
     fivemile-news-archive.html      folds each month, and draws a running story
     scripts/build-newsletter.mjs    folds the month's stories in the letter

   The two scripts load this file with node's vm, the way build-editions.mjs
   loads the calendar engine, so the rule is written once and cannot drift.

   THE RULE, in the words a reader would use: two reports are the same story
   when they are about the same town, they ran within a day and a half of each
   other, and their headlines share at least two words that carry the news.

   "Carry the news" is the part that needs writing out. Headlines are never
   worded the same: one outlet says dissolve, the next says disband, a third
   says shut down. SAME folds those onto one word. WEAK lists words that are
   in nearly every headline about a place (department, council, help, the town
   itself) and so prove nothing when two headlines share them. Both lists grow
   when a real pair gets through or a real pair gets missed, and not in
   advance, the same as NOT_A_PLACE in fetch-news.mjs.

   A story is also capped at three days from its first report. Without the cap
   a saga that runs a week chains into one headline and the court ruling on
   Friday hides under the vote on Monday. The long arc is what a running story
   is for, below.

   No model, no API, no score from anywhere else. The same two headlines fold
   the same way every time, and when they fold wrongly the reason is a word on
   one of these lists.
   =========================================================================== */
(function (root) {
  'use strict';

  var NEAR_HOURS = 36;
  var SPAN_DAYS = 3;

  /* Words that mean the same thing in a headline, folded onto one. */
  var SAME = {
    dissolve: 'end', dissolves: 'end', dissolving: 'end', dissolved: 'end',
    disband: 'end', disbands: 'end', disbanding: 'end', disbanded: 'end', disbandment: 'end',
    abolish: 'end', abolishes: 'end', abolishing: 'end', abolished: 'end',
    shutdown: 'end', shutting: 'end', shuts: 'end', closure: 'end', closing: 'end', close: 'end', closes: 'end',
    officer: 'police', officers: 'police', policeman: 'police', deputies: 'police', deputy: 'police',
    killed: 'dead', kills: 'dead', dies: 'dead', died: 'dead', death: 'dead', deadly: 'dead', fatal: 'dead',
    blaze: 'fire', fires: 'fire', burning: 'fire', burned: 'fire',
    shooting: 'shot', shootings: 'shot', shots: 'shot', gunfire: 'shot',
    lawsuit: 'court', sues: 'court', suit: 'court', judge: 'court', ruling: 'court',
    sentenced: 'sentence', sentencing: 'sentence', prison: 'sentence',
    crash: 'wreck', crashes: 'wreck', collision: 'wreck', wrecks: 'wreck',
    votes: 'vote', voted: 'vote', voting: 'vote',
    missing: 'missing', disappeared: 'missing'
  };

  /* Words too common in a headline about a place to prove two are the same. */
  var WEAK = toSet(
    'a an and as at be by for from in into is it its of on or over the their this that to up was were with ' +
    'after amid about again before new now says say said will would could may can not no out off ' +
    'town city county jefferson alabama birmingham central north south east west local area ' +
    'department dept council leaders officials city-council mayor chief ' +
    'man woman person people one two three 1 2 3 help asks asking ask public ' +
    'news report reports update updates video photos watch live first latest ' +
    'gin graysville cardiff brookside'
  );

  /* What happens in a place every week. Two headlines sharing only these are
     the same story in a small town and two stories in a big one. */
  var INCIDENT = toSet('dead wreck fire shot police court sentence arrest arrested charged injured hospital');

  /* Places big enough that the line above is needed. */
  var BROAD = toSet('birmingham regional alabama');
  BROAD['jefferson county'] = true;

  function toSet(text) {
    var set = {};
    text.split(/\s+/).forEach(function (w) { if (w) set[w] = true; });
    return set;
  }

  function fold(word) {
    if (SAME[word]) return SAME[word];
    var stem = word.replace(/(ing|ed|es|s)$/, '');
    if (stem.length >= 4 && SAME[stem]) return SAME[stem];
    return stem.length >= 3 ? stem : word;
  }

  /* The words of a headline that carry the news, folded. The town is taken
     out, because every Brookside story says Brookside. */
  function newsWords(title, town) {
    var place = String(town || '').toLowerCase();
    var seen = {};
    var out = [];
    String(title || '').toLowerCase()
      .replace(/[\u2018\u2019']/g, '')
      .replace(/[^a-z0-9 ]/g, ' ')
      .split(/\s+/)
      .forEach(function (w) {
        if (!w || WEAK[w] || w === place) return;
        var f = fold(w);
        if (WEAK[f] || seen[f]) return;
        seen[f] = true;
        out.push(f);
      });
    return out;
  }

  function plainTitle(title) {
    return String(title || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  /* The two shapes a story comes in: the files (outlet, url, published_at)
     and the news page's own (source, link, date as a Date). */
  function timeOf(s) {
    if (!s) return NaN;
    if (s.date instanceof Date) return s.date.getTime();
    return Date.parse(s.published_at || s.date || '');
  }
  function outletOf(s) { return String((s && (s.outlet || s.source)) || ''); }
  function urlOf(s) { return String((s && (s.url || s.link)) || ''); }
  function outletKey(s) { return outletOf(s).toLowerCase().replace(/[^a-z0-9]/g, ''); }
  /* Google News hands back a redirect, never the article. When the outlet's
     own address for the same report is on file, that is the one to link. */
  function isRedirect(s) { return /^https?:\/\/news\.google\.com\//.test(urlOf(s)); }

  function sameStory(a, b) {
    if (!a || !b) return false;
    var townA = String(a.town || '').toLowerCase();
    var townB = String(b.town || '').toLowerCase();
    var ta = timeOf(a);
    var tb = timeOf(b);
    if (!isFinite(ta) || !isFinite(tb)) return false;
    if (Math.abs(ta - tb) > NEAR_HOURS * 3600e3) return false;
    /* The same headline is the same story wherever it is filed. */
    if (plainTitle(a.title) && plainTitle(a.title) === plainTitle(b.title)) return true;
    if (!townA || townA !== townB || townA === 'regional') return false;
    var mine = newsWords(a.title, townA);
    var theirs = newsWords(b.title, townB);
    var shared = 0;
    var telling = 0;
    for (var i = 0; i < mine.length; i++) {
      if (theirs.indexOf(mine[i]) < 0) continue;
      shared++;
      if (!INCIDENT[mine[i]]) telling++;
    }
    if (shared < 2) return false;
    /* Birmingham has a fatal wreck most weekends, so two of them sharing
       "dead" and "wreck" is two wrecks. A small town does not, so there the
       two words are enough. */
    return BROAD[townA] ? telling >= 1 : true;
  }

  /* Fold a list of reports into stories.

     The list comes in the caller's order, which is the order it wants to show
     them in: by score on the news page, newest first in the story index. The
     first report of a story in that order is its headline. The rest become
     `also`, one per outlet, each with its own link. An outlet that filed the
     same story twice, or whose story also arrived through Google, is named
     once, at its own address where there is one.

     Returns [{ lead, also, reports }] in the caller's order. */
  function group(list) {
    var items = (list || []).filter(Boolean);
    var order = items.map(function (s, i) { return { s: s, i: i, t: timeOf(s) }; })
      .sort(function (x, y) { return (x.t || 0) - (y.t || 0) || x.i - y.i; });
    var stories = [];
    order.forEach(function (it) {
      var home = null;
      if (isFinite(it.t) && !it.s.obit && it.s.section !== 'obituaries') {
        for (var k = stories.length - 1; k >= 0 && !home; k--) {
          var st = stories[k];
          if (it.t - st.first > SPAN_DAYS * 864e5) continue;
          if (st.members.some(function (m) { return sameStory(m.s, it.s); })) home = st;
        }
      }
      if (home) home.members.push(it);
      else stories.push({ first: it.t, members: [it] });
    });

    return stories.map(function (st) {
      var members = st.members.slice().sort(function (x, y) { return x.i - y.i; });
      var lead = members[0].s;
      var byOutlet = {};
      var outlets = [];
      members.forEach(function (m) {
        var key = outletKey(m.s) || urlOf(m.s);
        if (!byOutlet[key]) { byOutlet[key] = m.s; outlets.push(key); return; }
        if (isRedirect(byOutlet[key]) && !isRedirect(m.s)) byOutlet[key] = m.s;
      });
      var leadKey = outletKey(lead) || urlOf(lead);
      return {
        lead: lead,
        link: urlOf(byOutlet[leadKey] || lead),
        also: outlets.filter(function (k) { return k !== leadKey; }).map(function (k) { return byOutlet[k]; }),
        reports: members.map(function (m) { return m.s; }),
        at: members[0].i
      };
    }).sort(function (x, y) { return x.at - y.at; });
  }

  /* ------------------------------------------------------------------------
     RUNNING STORIES

     Some stories run for months: Brookside's police department ran from the
     first talk of closing it in October to the vote in December, in more than
     thirty reports. No three day rule ties those together, and no rule should
     guess at it. A running story is named by hand in
     fivemile-running-stories.json, one row each:

       id      the address, fivemile-news-archive.html?story=<id>
       name    what a reader would call it
       town    the town it is about
       words   every one of these must be in the headline, after folding,
               so "police" also catches officers
       not     none of these may be (optional)
       from    the first day it covers
       to      the last (optional; leave it off while it is still running)

     A report belongs to the first running story it fits.
     ------------------------------------------------------------------------ */
  function runningStoryOf(story, running) {
    var list = Array.isArray(running) ? running : [];
    var town = String(story.town || '').toLowerCase();
    var t = timeOf(story);
    if (!town || !isFinite(t)) return null;
    var words = newsWordsAll(story.title);
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      if (!r || String(r.town || '').toLowerCase() !== town) continue;
      if (r.from && t < Date.parse(r.from + 'T00:00:00')) continue;
      if (r.to && t > Date.parse(r.to + 'T23:59:59')) continue;
      var need = (r.words || []).map(function (w) { return fold(String(w).toLowerCase()); });
      var bar = (r.not || []).map(function (w) { return fold(String(w).toLowerCase()); });
      if (!need.length) continue;
      if (need.every(function (w) { return words.indexOf(w) > -1; }) &&
          !bar.some(function (w) { return words.indexOf(w) > -1; })) return r;
    }
    return null;
  }

  /* Every word, folded, weak ones included, for the running story match:
     there the words are chosen by hand and a hand-picked word is never weak. */
  function newsWordsAll(title) {
    return String(title || '').toLowerCase()
      .replace(/[\u2018\u2019']/g, '')
      .replace(/[^a-z0-9 ]/g, ' ')
      .split(/\s+/).filter(Boolean).map(fold);
  }

  var api = {
    NEAR_HOURS: NEAR_HOURS,
    SPAN_DAYS: SPAN_DAYS,
    newsWords: newsWords,
    sameStory: sameStory,
    group: group,
    runningStoryOf: runningStoryOf,
    isRedirect: isRedirect
  };
  root.FivemileStories = api;
})(typeof window !== 'undefined' ? window : this);
