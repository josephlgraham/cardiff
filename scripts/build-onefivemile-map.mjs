/* The map on One Five Mile: every town and census place along Five Mile Creek
   and its neighbours, with the figures a reader adds up by tapping them.

     node scripts/build-onefivemile-map.mjs

   Writes fivemile-onefivemile-map.json at the repo root. Run it by hand when
   a source moves: a new census, a new ACS release, a town that annexes. It is
   NOT on the schedule, for the same reason as build-area-map.mjs. See
   DECISIONS.md 84 and 95.

   WHERE EVERY NUMBER AND LINE COMES FROM

     Shapes, people, homes, land   US Census Bureau TIGERweb, 2020 Census
                                   incorporated places and census designated
                                   places (POP100, HU100, AREALAND).
     Who lives here, owners,       American Community Survey 5 year estimates,
     age, income                   tables B03002, B25003, B01002 and B19013,
                                   read through Census Reporter, which also
                                   gives each place a page a reader can open.
     The creek                     USGS National Hydrography Dataset.
     I-22                          OpenStreetMap, credited on the map.
     County rank                   2020 Census populations of every city and
                                   town with land in Jefferson County.

   The page reads the file and draws it. Nothing on the page calls a server. */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_FILE = path.join(ROOT, 'fivemile-onefivemile-map.json');
const USER_AGENT = 'fivemile-now-build/1.0 (https://fivemile.now, fivemilec@gmail.com)';

const TIGER = 'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/tigerWMS_Census2020/MapServer/';
const NHD = 'https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer/6/query';
const REPORTER = 'https://api.censusreporter.org/1.0/data/show/latest';
const OVERPASS = [
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.osm.jp/api/interpreter'
];

/* West to east, so the list under the map reads the way the land lies.
   creek: the creek runs through it. foreman: named in the 1998 column.
   next: the two that could come in after ours. See DECISIONS.md 106. */
const PLACES = [
  { name: 'Maytown' },
  { name: 'Mulga' },
  { name: 'Adamsville', creek: true, foreman: true, next: true },
  { name: 'Graysville', creek: true, foreman: true, home: true },
  { name: 'Edgewater' },
  { name: 'McDonald Chapel' },
  { name: 'Minor', foreman: true },
  { name: 'Cardiff', creek: true, home: true },
  { name: 'Brookside', creek: true, foreman: true, home: true },
  { name: 'Forestdale', foreman: true, next: true },
  { name: 'Mount Olive' },
];
/* The coal towns on the creek that are not census places, in creek order like
   Along the creek on Heritage. One point each, from the USGS Geographic Names
   Information System, which spells it Pinkney City. No line and no count.
   label is where the name sits beside the dot: anchor, dx, dy. */
const COAL = [
  { name: 'Coalburg', lat: 33.5937158, lon: -86.8572146, gnis: 116311, label: ['middle', 0, 34] },
  { name: 'Republic', lat: 33.601216, lon: -86.8908266, gnis: 125569, label: ['end', -14, 22] },
  { name: 'New Town', lat: 33.6023271, lon: -86.8869376, gnis: 151381, label: ['start', 14, 14] },
  { name: 'Dogtown', lat: 33.6139936, lon: -86.8838822, gnis: 144135, label: ['start', 14, 8] },
  { name: 'Mineral Springs', lat: 33.6262156, lon: -86.8786045, gnis: 122865, label: ['start', 14, 10] },
  { name: 'Watson', lat: 33.6337155, lon: -86.8794379, gnis: 157222, label: ['start', 14, 4] },
  { name: 'Scarlet Town', lat: 33.6045493, lon: -86.8916601, gnis: 151383, label: ['end', -14, 0] },
  { name: 'Daisey City', lat: 33.6170494, lon: -86.921661, gnis: 117013, label: ['start', 14, 14] },
  { name: 'Pinckney City', lat: 33.6273272, lon: -86.9347169, gnis: 124900, label: ['start', 14, 12] },
  { name: 'Blossburg', lat: 33.6306607, lon: -86.9466618, gnis: 114503, label: ['end', -14, 14] },
  { name: 'Alden', lat: 33.6389941, lon: -86.9652734, gnis: 112973, label: ['end', -14, 8] },
  { name: 'Linn Crossing', lat: 33.677327, lon: -86.9663852, gnis: 152076, label: ['start', 14, 16] },
  { name: 'Chetopa', lat: 33.6789937, lon: -86.9680519, gnis: 116028, label: ['end', -14, -4] },
];
/* Drawn for bearings, not offered: Joe's list is what is above. */
const CONTEXT = ['Birmingham', 'Pleasant Grove', 'Gardendale', 'Fultondale', 'Sylvan Springs'];
const BOX = { south: 33.505, north: 33.712, west: -87.072, east: -86.835 };
const W = 1000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, opts = {}) {
  const res = await fetch(url, { ...opts, headers: { 'User-Agent': USER_AGENT, ...(opts.headers || {}) } });
  if (!res.ok) throw new Error(url + ' answered ' + res.status);
  return res.json();
}
async function overpass(query) {
  for (let round = 1; round <= 3; round++) for (const host of OVERPASS) {
    try {
      const res = await fetch(host, {
        method: 'POST', body: 'data=' + encodeURIComponent(query),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': USER_AGENT }
      });
      const text = await res.text();
      if (res.ok && text.trim().startsWith('{')) return JSON.parse(text);
    } catch (e) { /* next mirror */ }
    await sleep(2500);
  }
  throw new Error('no Overpass mirror answered');
}
function form(obj) {
  return Object.entries(obj).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
}
async function tiger(layer, params) {
  return get(TIGER + layer + '/query', {
    method: 'POST', body: form({ f: 'json', inSR: 4326, outSR: 4326, ...params }),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
  });
}

/* Equirectangular, longitude squeezed by the cosine of the middle latitude. */
const kx = Math.cos(((BOX.north + BOX.south) / 2) * Math.PI / 180);
const spanX = (BOX.east - BOX.west) * kx;
const spanY = BOX.north - BOX.south;
const H = Math.round(W * spanY / spanX);
const px = (lon) => Math.round(((lon - BOX.west) * kx / spanX) * W * 10) / 10;
const py = (lat) => Math.round(((BOX.north - lat) / spanY) * H * 10) / 10;
const ringPath = (ring) => 'M' + ring.map(([lon, lat]) => px(lon) + ' ' + py(lat)).join('L') + 'Z';
function linePath(points) {
  let d = '', pen = false;
  for (const [lon, lat] of points) {
    const out = lat < BOX.south - 0.03 || lat > BOX.north + 0.03 || lon < BOX.west - 0.03 || lon > BOX.east + 0.03;
    if (out) { pen = false; continue; }
    d += (pen ? 'L' : 'M') + px(lon) + ' ' + py(lat);
    pen = true;
  }
  return d;
}
function centre(rings) {
  const ring = rings.slice().sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)))[0];
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[i + 1];
    const c = x1 * y2 - x2 * y1;
    a += c; cx += (x1 + x2) * c; cy += (y1 + y2) * c;
  }
  return a ? [px(cx / (3 * a)), py(cy / (3 * a))] : [px(ring[0][0]), py(ring[0][1])];
}
function area(ring) {
  let a = 0;
  for (let i = 0; i < ring.length - 1; i++) a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  return a / 2;
}

function holds(rings, x, y) {
  let inside = false;
  for (const ring of rings) for (let i = 0; i < ring.length - 1; i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[i + 1];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

async function build() {
  console.log('One Five Mile map:');
  const envelope = [BOX.west, BOX.south, BOX.east, BOX.north].join(',');
  const shapes = {};
  for (const layer of [26, 28]) {
    const d = await tiger(layer, {
      geometry: envelope, geometryType: 'esriGeometryEnvelope', spatialRel: 'esriSpatialRelIntersects',
      outFields: 'NAME,BASENAME,GEOID,POP100,HU100,AREALAND,LSADC', returnGeometry: true, maxAllowableOffset: 0.0005
    });
    if (d.error || !d.features) throw new Error('TIGERweb layer ' + layer + ': ' + JSON.stringify(d.error || d).slice(0, 300));
    for (const f of d.features) shapes[f.attributes.BASENAME] = { ...f, kind: layer === 26 ? 'town' : 'cdp' };
  }
  const missing = PLACES.concat(CONTEXT.map((name) => ({ name }))).filter((p) => !shapes[p.name]).map((p) => p.name);
  if (missing.length) throw new Error('TIGERweb had no shape for ' + missing.join(', '));
  console.log('   TIGERweb: ' + Object.keys(shapes).length + ' places in the frame');

  const ids = PLACES.map((p) => '16000US' + shapes[p.name].attributes.GEOID).join(',');
  const acs = await get(REPORTER + '?table_ids=B03002,B25003,B01002,B19013&geo_ids=' + ids);
  console.log('   ACS: ' + acs.release.name);

  const places = PLACES.map((p) => {
    const s = shapes[p.name];
    const a = s.attributes;
    const x = acs.data['16000US' + a.GEOID];
    const r = x.B03002.estimate;
    const t = x.B25003.estimate;
    return {
      name: p.name,
      kind: s.kind,
      lsad: a.NAME.slice(p.name.length + 1),
      creek: !!p.creek, foreman: !!p.foreman, home: !!p.home, next: !!p.next,
      people: a.POP100, homes: a.HU100,
      land: Math.round(a.AREALAND / 2589988.11 * 100) / 100,
      mix: {
        total: r.B03002001, white: r.B03002003, black: r.B03002004,
        hispanic: r.B03002012, other: r.B03002001 - r.B03002003 - r.B03002004 - r.B03002012
      },
      owned: t.B25003002, occupied: t.B25003001,
      age: x.B01002.estimate.B01002001,
      /* A median income from a sample so small its margin of error is more
         than half the figure says nothing, and Cardiff's is. Left out. */
      income: x.B19013.estimate.B19013001 && x.B19013.error.B19013001 <= 0.5 * x.B19013.estimate.B19013001
        ? x.B19013.estimate.B19013001 : null,
      page: 'https://censusreporter.org/profiles/16000US' + a.GEOID + '/',
      d: s.geometry.rings.map(ringPath).join(''),
      at: centre(s.geometry.rings)
    };
  });
  const coal = COAL.map((c) => {
    const at = PLACES.find((p) => holds(shapes[p.name].geometry.rings, c.lon, c.lat));
    return { name: c.name, gnis: c.gnis, inside: at ? at.name : null, at: [px(c.lon), py(c.lat)], label: c.label };
  });
  const context = CONTEXT.map((name) => ({ name, d: shapes[name].geometry.rings.map(ringPath).join('') }));

  const water = await get(NHD + '?' + form({
    where: "gnis_name='Fivemile Creek'", geometry: envelope, geometryType: 'esriGeometryEnvelope',
    inSR: 4326, outSR: 4326, outFields: 'gnis_name', returnGeometry: true, f: 'json'
  }));
  const creek = (water.features || []).flatMap((f) => f.geometry.paths.map(linePath)).filter(Boolean).join('');
  if (!creek) throw new Error('the hydrography service returned no creek');
  console.log('   USGS: ' + water.features.length + ' creek segments');

  const osm = await overpass(`[out:json][timeout:90];way["highway"="motorway"]["ref"~"I 22|I 65|I 20"](${BOX.south},${BOX.west},${BOX.north},${BOX.east});out tags geom;`);
  const roads = {};
  for (const w of osm.elements || []) {
    const ref = (w.tags.ref || '').match(/I \d+/)[0].replace(' ', '-');
    roads[ref] = (roads[ref] || '') + linePath(w.geometry.map((g) => [g.lon, g.lat]));
  }
  console.log('   OpenStreetMap: ' + Object.keys(roads).join(', '));

  /* Every city and town with land in Jefferson County, for the rank. */
  const county = await tiger(82, { where: "GEOID='01073'", outFields: 'NAME', returnGeometry: true, maxAllowableOffset: 0.002 });
  const cities = await tiger(26, {
    geometry: JSON.stringify({ rings: county.features[0].geometry.rings, spatialReference: { wkid: 4326 } }),
    geometryType: 'esriGeometryPolygon', spatialRel: 'esriSpatialRelIntersects', outFields: 'BASENAME,POP100', returnGeometry: false
  });
  const rank = (cities.features || []).map((f) => [f.attributes.BASENAME, f.attributes.POP100]).sort((a, b) => b[1] - a[1]);
  console.log('   Jefferson County: ' + rank.length + ' cities and towns');

  const out = {
    built: new Date().toISOString().slice(0, 10),
    acs: acs.release.name,
    size: [W, H],
    places, coal, context, creek, roads, rank,
    sources: {
      census: 'https://www.census.gov/programs-surveys/decennial-census/decade/2020/2020-census-main.html',
      acs: 'https://censusreporter.org/',
      creek: 'https://www.usgs.gov/national-hydrography/national-hydrography-dataset',
      names: 'https://www.usgs.gov/us-board-on-geographic-names/domestic-names',
      osm: 'https://www.openstreetmap.org/copyright'
    }
  };
  await fs.writeFile(OUT_FILE, JSON.stringify(out), 'utf8');
  console.log('   Written: fivemile-onefivemile-map.json, ' + Math.round(JSON.stringify(out).length / 1024) + 'KB');
}

build().catch((e) => { console.error(e); process.exit(1); });
