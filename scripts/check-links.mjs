/* Dead links, and numbers on Who to call that the office's own page no longer
   prints. Run once a month from check-links.yml, because GitHub's machines can
   reach the whole web.

   It reads every page in sitemap.xml and the files those pages are written from.
   News stories are left out: an outlet taking an old story down is not something
   we can fix. It opens nothing, changes nothing, and always exits 0, so it never
   sends mail. See DECISIONS.md 129.

   DEAD is a 404, a 410, or a name that no longer exists. UNSURE is everything
   else that wasn't a page: plenty of sites turn robots away and are fine in a
   browser, so somebody has to look before calling one broken.

     node scripts/check-links.mjs */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UA = 'FivemileBot/1.0 (+https://fivemile.now/; fivemilec@gmail.com)';
const PAUSE = 700;       // between asks of the same site, in each of its two lanes
const TIMEOUT = 20000;

/* Files that aren't links a reader follows, or that turn over by themselves. */
const SKIP_FILES = /^(package|package-lock|manifest|fivemile-news-live|fivemile-news-feed|fivemile-news-feed-template|fivemile-observations|fivemile-watershed|fivemile-watershed-weather|fivemile-weather|fivemile-cms-sources|fivemile-social)\.json$/;
/* Addresses a page's code uses, not ones it offers. */
const SKIP_HOSTS = /^(fonts\.(googleapis|gstatic)\.com|www\.googletagmanager\.com|schema\.org|www\.w3\.org|example\.com|api\..*|static\.inaturalist\.org|inaturalist-open-data\..*)$/;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const plain = (s) => s.replace(/&amp;/g, '&').replace(/&#0?39;/g, "'").replace(/&quot;/g, '"');

function urlsInJson(value, add) {
  if (typeof value === 'string') { if (/^https?:\/\/\S+$/.test(value)) add(value); }
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => urlsInJson(v, add));
}

async function gather() {
  const links = new Map();
  const broken = [];
  const add = (url, file) => {
    let u;
    try { u = new URL(url); } catch { broken.push(`${url} in ${file} is not an address`); return; }
    if (SKIP_HOSTS.test(u.hostname)) return;
    u.hash = '';
    if (!links.has(u.href)) links.set(u.href, new Set());
    links.get(u.href).add(file);
  };

  const names = await fs.readdir(ROOT);
  const xml = await fs.readFile(path.join(ROOT, 'sitemap.xml'), 'utf8');
  const pages = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1].trim()).pathname.slice(1) || 'index.html');

  for (const page of pages) {
    let html;
    try { html = await fs.readFile(path.join(ROOT, page), 'utf8'); } catch { broken.push(`${page} is in the sitemap and not on the site`); continue; }
    html = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<script[\s\S]*?<\/script>/g, '');
    for (const m of html.matchAll(/<a\b[^>]*?\bhref="([^"]+)"/g)) {
      const href = plain(m[1]).trim();
      if (/^https?:/.test(href)) { add(href, page); continue; }
      if (/^(#|mailto:|tel:|sms:|data:|javascript:)/.test(href)) continue;
      const file = decodeURIComponent(new URL(href, 'https://fivemile.now/' + page).pathname.slice(1)) || 'index.html';
      try { await fs.access(path.join(ROOT, file)); } catch { broken.push(`${href} on ${page} goes to a page we don't have`); }
    }
  }
  for (const name of names.filter((n) => n.endsWith('.json') && !SKIP_FILES.test(n))) {
    urlsInJson(JSON.parse(await fs.readFile(path.join(ROOT, name), 'utf8')), (u) => add(u, name));
  }
  /* The calendar keeps its sources in a script. */
  const season = await fs.readFile(path.join(ROOT, 'fivemile-season-data.js'), 'utf8');
  for (const m of season.matchAll(/['"](https?:\/\/[^'"\s]+)['"]/g)) add(m[1], 'fivemile-season-data.js');
  return { links, broken, pages: pages.length };
}

async function ask(url, body) {
  try {
    const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html,*/*' }, redirect: 'follow', signal: AbortSignal.timeout(TIMEOUT) });
    const text = body ? await res.text() : '';
    if (!body && res.body) await res.body.cancel();
    return { status: res.status, end: res.url, text };
  } catch (error) {
    const code = (error.cause && error.cause.code) || error.name;
    return { status: 0, code, end: url, text: '' };
  }
}

const isDead = (r) => r.status === 404 || r.status === 410 || r.code === 'ENOTFOUND';

async function checkHost(urls, out) {
  for (const url of urls) {
    let r = await ask(url);
    /* A 403 is a site that doesn't want robots, and asking again won't change it. */
    if (r.status !== 200 && r.status !== 403) { await wait(3000); r = await ask(url); }
    const from = new URL(url); const to = new URL(r.end);
    if (isDead(r)) out.push({ url, kind: 'DEAD', why: r.status || r.code });
    else if (r.status !== 200) out.push({ url, kind: 'UNSURE', why: r.status || r.code });
    /* A page that's gone often lands on the front door instead of a 404. */
    else if (from.pathname.length > 1 && to.pathname === '/' && !to.search) out.push({ url, kind: 'UNSURE', why: 'now goes to the front page, ' + r.end });
    await wait(PAUSE);
  }
}

/* The field guide credits a couple hundred photographs to iNaturalist. Its API
   takes two hundred ids at once, so they cost two asks instead of two hundred. */
const INAT = /^https:\/\/www\.inaturalist\.org\/observations\/(\d+)$/;
async function checkInat(urls, out) {
  for (let i = 0; i < urls.length; i += 200) {
    const batch = new Map(urls.slice(i, i + 200).map((u) => [u.match(INAT)[1], u]));
    const r = await ask(`https://api.inaturalist.org/v1/observations?per_page=200&id=${[...batch.keys()].join(',')}`, true);
    if (r.status !== 200) { out.push({ url: [...batch.values()][0], kind: 'UNSURE', why: `${r.status || r.code}, and ${batch.size - 1} more iNaturalist pages not looked at,` }); continue; }
    const there = new Set(JSON.parse(r.text).results.map((o) => String(o.id)));
    for (const [id, url] of batch) if (!there.has(id)) out.push({ url, kind: 'DEAD', why: 'gone from iNaturalist' });
    await wait(1500);
  }
}

async function phones() {
  const html = (await fs.readFile(path.join(ROOT, 'fivemile-numbers.html'), 'utf8')).replace(/<!--[\s\S]*?-->/g, '');
  const lines = [];
  const squash = (s) => s.replace(/&nbsp;/g, ' ').replace(/[\s().\-\u2010-\u2015\u00a0+]/g, '');
  for (const [, li] of html.matchAll(/<li>([\s\S]*?)<\/li>/g)) {
    const link = li.match(/<a href="(https?:[^"]+)"[^>]*>([^<]+)</);
    const tels = [...li.matchAll(/href="tel:\+?1?(\d{10})"/g)].map((m) => m[1]);
    if (!link || !tels.length) continue;
    const r = await ask(plain(link[1]), true);
    const text = squash(r.text.replace(/<[^>]+>/g, ' ')) + '|' + squash(r.text);
    for (const t of tels) {
      const verdict = text.includes(t) ? 'OK' : r.status === 200 ? 'NOT ON PAGE' : `COULD NOT READ (${r.status || r.code})`;
      lines.push(`${verdict}: ${link[2]} ${t}, ${link[1]}`);
    }
    await wait(PAUSE);
  }
  return lines;
}

async function main() {
  const { links, broken, pages } = await gather();
  const hosts = new Map();
  const inat = [...links.keys()].filter((u) => INAT.test(u));
  for (const url of links.keys()) {
    if (INAT.test(url)) continue;
    const h = new URL(url).hostname;
    if (!hosts.has(h)) hosts.set(h, []);
    hosts.get(h).push(url);
  }
  const out = [];
  await Promise.all([...hosts.values()].flatMap((urls) => [0, 1].map((lane) => checkHost(urls.filter((u, i) => i % 2 === lane), out))).concat(checkInat(inat, out)));

  console.log(`${pages} pages, ${links.size} links to ${hosts.size + (inat.length ? 1 : 0)} sites.`);
  console.log(`\nOUR OWN PAGES: ${broken.length} broken`);
  broken.forEach((b) => console.log('  ' + b));
  for (const kind of ['DEAD', 'UNSURE']) {
    const rows = out.filter((o) => o.kind === kind).sort((a, b) => a.url.localeCompare(b.url));
    console.log(`\n${kind}: ${rows.length}`);
    rows.forEach((o) => console.log(`  ${o.why}  ${o.url}  (${[...links.get(o.url)].join(', ')})`));
  }
  console.log('\nWHO TO CALL');
  (await phones()).forEach((l) => console.log('  ' + l));
}

main().catch((error) => console.log('BROKEN: the check could not run. ' + error.stack));
