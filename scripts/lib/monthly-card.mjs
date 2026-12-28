/* The picture the Facebook Page gets once a month: the dates to know, and up
   to two boxes typed by hand in fivemile-monthly-card.json.

   cardFor() works out what it says and drawCard() draws it. The drawing is a
   page of HTML that Chrome takes a picture of, because Chrome is already on the
   machine GitHub runs this on. The three typefaces ride along in scripts/fonts,
   so it comes out the same with no network. See DECISIONS.md 129. */

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const FONTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fonts');
const WIDTH = 1080;
const HEIGHT = 1350;
const MAX_DATES = 4;
const MAX_BOXES = 2;

const pad = (n) => String(n).padStart(2, '0');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ordinal = (n) => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
const hourWords = (h, m) => (h % 12 || 12) + ':' + pad(m || 0) + (h < 12 ? ' AM' : ' PM');

/* Councils and the county's drop-off days. Cardiff has no hour on its date, so
   it stays off, the same as in the posts. A council that meets twice gets one
   row that names both days. */
function datesIn(season, year, month) {
  const rows = [];
  const seen = new Map();
  for (const { entry: e, start, standing } of season.getEntriesForMonth(year, month)) {
    if (standing || e.ticker === false || e.timeTBD) continue;
    const day = start.getDate();
    const drop = e.id.match(/^(hhw|electronics)-/);
    if (drop) {
      const [place] = e.ticker.short.split(' · ');
      const hours = (e.windowLabel.split(' · ')[1] || '').replace(/^(\d+:\d+) AM to (.+ AM)$/, '$1 to $2');
      rows.push({
        start, title: drop[1] === 'hhw' ? 'Free drop-off for old paint and chemicals' : 'Free electronics drop-off',
        line: hours + ' at ' + (/^Birmingham Zoo$/.test(place) ? 'the ' : '') + place + '.' + (/shred/.test(e.summary) ? ' They\'ll shred your papers too.' : '')
      });
      continue;
    }
    if (!/ Council meeting$/.test(e.title) || !e.place) continue;
    const timed = Number.isFinite(e.hour);
    if (!timed && !e.askTime) continue;
    if (seen.has(e.id)) { seen.get(e.id).again.push(day); continue; }
    const row = {
      start, again: [], title: (e.town || e.title.split(' ')[0]) + ' council',
      line: timed ? hourWords(e.hour, e.minute) + ' at ' + (/City Hall$/.test(e.place) ? 'City Hall' : 'Town Hall') + '.'
        : 'Call ' + (e.phone ? e.phone.replace(/^(\d{3})-/, '($1) ') : 'town hall') + ' for the time.'
    };
    seen.set(e.id, row);
    rows.push(row);
  }
  for (const r of rows) if (r.again && r.again.length) r.line += ' Again on the ' + r.again.map(ordinal).join(' and the ') + '.';
  return rows.sort((a, b) => a.start - b.start).slice(0, MAX_DATES);
}

export function cardFor(season, file, year, month) {
  const dates = datesIn(season, year, month);
  if (!dates.length) return null;
  const boxes = ((file.months || {})[year + '-' + pad(month)] || []).filter((b) => b.title && b.line).slice(0, MAX_BOXES);
  const title = new Date(year, month - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  return { title, dates, boxes };
}

/* The same words, for the post and for anybody who can't see a picture. */
export function cardWords(card) {
  return [
    ...card.dates.map((d) => d.title + ', ' + d.start.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) + '. ' + d.line),
    ...card.boxes.map((b) => b.title + ': ' + b.line)
  ];
}

/* The three typefaces, as CSS. post-card.mjs draws with these too. */
export async function faces() {
  const face = async (name, weight, file) => '@font-face{font-family:"' + name + '";font-weight:' + weight + ';src:url(data:font/woff2;base64,' +
    (await fs.readFile(path.join(FONTS, file))).toString('base64') + ')}';
  return (await Promise.all([
    face('Jakarta', 600, 'plus-jakarta-sans-latin-600-normal.woff2'),
    face('Jakarta', 800, 'plus-jakarta-sans-latin-800-normal.woff2'),
    face('Playfair', 800, 'playfair-display-latin-800-normal.woff2')
  ])).join('');
}

async function html(card) {
  return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><style>' + await faces() +
    '*{box-sizing:border-box;margin:0}' +
    'body{width:' + WIDTH + 'px;height:' + HEIGHT + 'px;overflow:hidden;background:#F2E8D5;color:#1C1208;font:600 38px/1.3 Jakarta;display:flex;flex-direction:column}' +
    'header{background:#3D2810;color:#F2E8D5;border-bottom:14px solid #C8102E;padding:38px 64px 32px;display:flex;justify-content:space-between;align-items:center}' +
    '.w{font:800 66px/1 Playfair;letter-spacing:.08em}.m{font-weight:800;font-size:44px}' +
    'main{flex:1;min-height:0;padding:40px 64px;display:flex;flex-direction:column;justify-content:space-evenly}' +
    '.r{display:flex;gap:36px;align-items:center}' +
    '.d{flex:none;width:176px;height:156px;background:#C8102E;color:#fff;border-radius:14px;text-align:center;font-weight:800;font-size:34px;line-height:1.1;padding-top:26px}' +
    '.d b{display:block;font-size:68px;line-height:1}' +
    'h2{font-size:48px;line-height:1.14;font-weight:800;margin-bottom:6px}' +
    '.t{background:#FAF6EE;border:2px solid #DDCFB8;border-radius:14px;padding:26px 34px}' +
    'footer{background:#3D2810;color:#F2E8D5;font-weight:800;font-size:44px;text-align:center;padding:24px}' +
    '</style></head><body><header><div class="w">FIVEMILE</div><div class="m">' + esc(card.title) + '</div></header><main>' +
    card.dates.map((d) => '<div class="r"><div class="d">' + d.start.toLocaleDateString('en-US', { weekday: 'short' }) + '<b>' + d.start.getDate() + '</b></div><div><h2>' +
      esc(d.title) + '</h2>' + esc(d.line) + '</div></div>').join('') +
    card.boxes.map((b) => '<div class="t"><h2>' + esc(b.title) + '</h2>' + esc(b.line) + '</div>').join('') +
    '</main><footer>fivemile.now</footer></body></html>';
}

/* Takes the picture of a page of HTML, as a PNG at twice the size asked for. */
export async function shoot(markup, width, height) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fivemile-card-'));
  try {
    const page = path.join(dir, 'card.html');
    const out = path.join(dir, 'card.png');
    await fs.writeFile(page, markup);
    await promisify(execFile)(process.env.CHROME || 'google-chrome', [
      '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--user-data-dir=' + path.join(dir, 'profile'),
      '--force-device-scale-factor=2', '--window-size=' + width + ',' + height, '--screenshot=' + out, 'file://' + page
    ], { timeout: 60000 });
    const png = await fs.readFile(out);
    const size = png.readUInt32BE(16) + 'x' + png.readUInt32BE(20);
    if (size !== width * 2 + 'x' + height * 2) throw new Error('The picture came out ' + size + '.');
    return png;
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

/* Returns the picture as a PNG, 2160 by 2700. */
export async function drawCard(card) {
  return shoot(await html(card), WIDTH, HEIGHT);
}
