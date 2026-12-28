/* The picture on every Facebook post but the news, which shows the outlet's own,
   and the monthly one, which is monthly-card.mjs.

   post-social.mjs hands over a plain object with a type and the words, and this
   draws it. Every number on a picture comes from the same file the post reads.
   A photograph is one the site already runs, with the photographer named on it.
   The rest is lettering, a chart, or a flat drawing of the moon, never anything
   made to look like a photograph. See DECISIONS.md 139. */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { faces, shoot } from './monthly-card.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SIZE = 1080;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/* GitHub's machine may not have the little pictures, and they'd print as boxes. */
const bare = (s) => String(s).replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, '').replace(/ +/g, ' ').trim();
const plain = (s) => esc(bare(s));
const fit = (s, steps) => { for (const [most, px] of steps) if (String(s).length <= most) return px; return steps[steps.length - 1][1]; };
const h1 = (s) => '<h1 style="font-size:' + fit(s, [[30, 100], [60, 82], [100, 66], [150, 56], [999, 48]]) + 'px">' + plain(s) + '</h1>';

/* The lit part of the moon, as seen from here: it fills from the right. */
function moon(r, phase) {
  const lit = '#F2E8D5', dark = '#5A4128';
  const half = (right) => '<path d="M0 ' + -r + 'A' + r + ' ' + r + ' 0 0 ' + (right ? 1 : 0) + ' 0 ' + r + 'Z" fill="' + lit + '"/>';
  return '<svg width="' + r * 2 + '" height="' + r * 2 + '" viewBox="' + [-r, -r, r * 2, r * 2].join(' ') + '"><circle r="' + r + '" fill="' + (phase === 'Full Moon' ? lit : dark) + '"/>' +
    (phase === 'First Quarter' ? half(true) : phase === 'Last Quarter' ? half(false) : '') + '</svg>';
}

const DRAW = {
  words: (c) => '<main>' + (c.date
    ? '<div class="tile">' + c.date.toLocaleDateString('en-US', { weekday: 'long' }) + '<b>' + c.date.getDate() + '</b>' + c.date.toLocaleDateString('en-US', { month: 'long' }) + '</div>' : '') +
    h1(c.title) + (c.detail ? '<p>' + plain(c.detail) + '</p>' : '') + '</main>',

  /* A holiday. The glad ones are red and the days for remembering are brown. */
  wish: (c) => '<main class="night wish"' + (/^(Happy|Merry)/.test(bare(c.title)) ? ' style="background:#C8102E"' : '') + '>' + h1(c.title) + '</main>',

  pairs: (c) => '<main>' + h1(c.title) + '<div class="pairs">' + c.pairs.map(([label, value]) => '<div>' + esc(label) + '<b>' + esc(value) + '</b></div>').join('') + '</div></main>',

  /* One bar a day from zero, each with its number, and a line where the creek
     usually is. Rain goes under the days as numbers, not on a second scale. */
  bars: (c) => {
    const W = 952, H = 470, slot = W / c.days.length, wide = Math.min(92, slot - 28);
    const top = Math.max(...c.days.map((d) => d.high), c.usual * 1.15);
    const y = (n) => H - n / top * (H - 60);
    const bars = c.days.map((d, i) => {
      const x = i * slot + (slot - wide) / 2, up = y(d.high);
      return '<path d="M' + x + ' ' + H + 'V' + (up + 8) + 'q0 -8 8 -8h' + (wide - 16) + 'q8 0 8 8V' + H + 'Z" fill="#2B6A88"/>';
    }).join('');
    /* A number sits above its bar, and above the line when the two would touch. */
    const nums = c.days.map((d, i) => {
      let at = y(d.high) - 14;
      if (at > y(c.usual) - 8 && at - 34 < y(c.usual) + 6) at = y(c.usual) - 14;
      return '<text x="' + (i + 0.5) * slot + '" y="' + at + '" text-anchor="middle" class="n">' + d.high.toFixed(1) + '</text>';
    }).join('');
    const rain = c.days.every((d) => Number.isFinite(d.rain));
    return '<main class="chart">' + h1(c.title) + '<p>' + plain(c.detail) + '</p>' +
      '<svg width="' + W + '" height="' + (H + 60 + (rain ? 116 : 0)) + '" viewBox="0 0 ' + W + ' ' + (H + 60 + (rain ? 116 : 0)) + '">' + bars +
      '<line x1="0" x2="' + W + '" y1="' + y(c.usual) + '" y2="' + y(c.usual) + '" stroke="#1C1208" stroke-width="4" stroke-dasharray="14 12"/>' + nums +
      '<line x1="0" x2="' + W + '" y1="' + H + '" y2="' + H + '" stroke="#1C1208" stroke-width="3"/>' +
      c.days.map((d, i) => '<text x="' + (i + 0.5) * slot + '" y="' + (H + 46) + '" text-anchor="middle" class="d">' + d.day + '</text>' +
        (rain ? '<text x="' + (i + 0.5) * slot + '" y="' + (H + 154) + '" text-anchor="middle" class="n">' + (d.rain ? d.rain.toFixed(2) : '0') + '</text>' : '')).join('') +
      (rain ? '<text x="0" y="' + (H + 106) + '" class="d">Inches of rain</text>' : '') + '</svg></main>';
  },

  moon: (c) => '<main class="night">' + moon(250, 'Full Moon') + h1(c.title) + '<p>' + plain(c.detail) + '</p></main>',

  moons: (c) => '<main class="night"><div class="moons">' + c.phases.map((p) => '<div>' + moon(105, p.name) + '<b>' + p.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + '</b>' + esc(p.name.replace(' Moon', ' moon').replace(' Quarter', ' quarter')) + '</div>').join('') + '</div></main>',

  photo: async (c) => {
    const data = (await fs.readFile(path.join(ROOT, c.photo.src))).toString('base64');
    return '<div class="photo" style="background-image:url(data:image/jpeg;base64,' + data + ');background-position:' + (c.photo.at || 'center') + '"><span>Photo: ' + esc(c.photo.credit) + '</span></div>' +
      '<div class="under"><h1 style="font-size:' + fit(c.title, [[24, 72], [40, 58], [999, 48]]) + 'px">' + plain(c.title) + '</h1></div>';
  }
};

const CSS = '*{box-sizing:border-box;margin:0}' +
  'body{width:' + SIZE + 'px;height:' + SIZE + 'px;overflow:hidden;background:#F2E8D5;color:#1C1208;font:600 40px/1.35 Jakarta;display:flex;flex-direction:column}' +
  'header{flex:none;background:#3D2810;color:#F2E8D5;border-bottom:12px solid #C8102E;padding:28px 64px 24px;display:flex;justify-content:space-between;align-items:center;gap:40px}' +
  '.w{font:800 54px/1 Playfair;letter-spacing:.08em}.k{font-weight:800;font-size:36px;line-height:1.15;text-align:right}' +
  'p{text-wrap:pretty}main{flex:1;min-height:0;padding:44px 64px;display:flex;flex-direction:column;justify-content:center;gap:34px}' +
  'h1{font-weight:800;line-height:1.14;text-wrap:balance}' +
  '.tile{width:300px;background:#C8102E;color:#fff;border-radius:14px;text-align:center;font-weight:800;font-size:40px;line-height:1.15;padding:26px 0}.tile b{display:block;font-size:130px;line-height:1.05}' +
  '.pairs{display:flex;gap:28px}.pairs div{flex:1;background:#FAF6EE;border:2px solid #DDCFB8;border-radius:14px;padding:34px 36px}.pairs b{display:block;font-weight:800;font-size:82px;line-height:1.2;white-space:nowrap}' +
  '.chart{gap:14px;padding:34px 64px 26px}.chart h1{font-size:58px!important}.chart p{font-size:36px}.n{font:800 38px Jakarta;fill:#1C1208}.d{font:600 34px Jakarta;fill:#1C1208}' +
  '.night{background:#241708;color:#F2E8D5;align-items:center;text-align:center}' +
  '.moons{display:grid;grid-template-columns:1fr 1fr;gap:44px 130px}.moons b{display:block;font-weight:800;font-size:56px;line-height:1.2;margin-top:12px}' +
  '.photo{flex:1;min-height:0;background-size:cover;position:relative}.photo span{position:absolute;right:0;bottom:0;background:#1C1208;color:#F2E8D5;font-size:26px;padding:8px 18px}' +
  '.under{padding:28px 64px 32px}';

/* Returns the picture as a PNG, 2160 square. */
export async function drawPicture(c) {
  if (!DRAW[c.type]) throw new Error('There is no picture called ' + c.type + '.');
  return shoot('<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><style>' + await faces() + CSS + '</style></head><body><header><div class="w">FIVEMILE</div><div class="k">' +
    esc(c.kicker) + '</div></header>' + await DRAW[c.type](c) + '</body></html>', SIZE, SIZE);
}

/* What the picture says, for anybody who can't see it. */
export function pictureWords(c) {
  const more = c.type === 'bars' ? c.days.map((d) => d.day + ' ' + d.high.toFixed(1) + ' feet' + (Number.isFinite(d.rain) ? ', ' + d.rain.toFixed(2) + ' inches of rain' : '')).join('. ')
    : c.type === 'pairs' ? c.pairs.map((p) => p.join(' ')).join('. ')
    : c.type === 'moons' ? c.phases.map((p) => p.name + ' ' + p.date.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })).join('. ')
    : c.type === 'photo' ? c.photo.alt : '';
  const day = c.date ? c.date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) : '';
  return [c.kicker, day, c.title, c.detail, more].filter(Boolean).map((s) => bare(s).replace(/[.\s]+$/, '')).join('. ') + '.';
}
