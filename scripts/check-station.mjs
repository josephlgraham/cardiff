/* Is our weather station still sending, and do its readings make sense?

   check-freshness.mjs already opens an issue when the newest reading is twelve
   hours old. It speaks once, and it can't tell a quiet station from a late
   GitHub run, because both leave an old reading behind. This looks at what that
   one can't see:

     quiet     our job ran and the station had nothing newer to give it
     missing   a day that never made the weather log, or made it with hours gone
     stuck     no wind for days, as in August 2026
     rain      a wet stretch at the airport and next to nothing here, or a soaking
               here on a day the airport stayed dry, which is what a rain counter
               that didn't reset looks like
     heat      a high or a low a long way off the airport's

   The limits were set against every day of 2026. The only ones past them were
   the known bad stretches. It prints what it found, opens nothing, changes
   nothing, and always exits 0. See DECISIONS.md 130.

     node scripts/check-station.mjs
     node scripts/check-station.mjs --now 2026-11-10T14:00:00Z --root /some/older/copy */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function arg(name) {
  const i = process.argv.indexOf(name);
  return i === -1 ? null : process.argv[i + 1] || null;
}

const ROOT = arg('--root') || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NOW = arg('--now') ? Date.parse(arg('--now')) : Date.now();
const ZONE = 'America/Chicago';
const HOUR = 36e5;

const QUIET_HOURS = 2;      // between our run and the reading it was given
const JOB_HOURS = 12;       // since our own job last wrote the file
const FEW_READINGS = 240;   // of 288 in a day, so four hours gone
const LOOK_BACK = 7;        // days of the log to look over
const CALM_DAYS = 4;        // in a row with no gust over 1 mph
const RAIN_DAYS = 14;

const dayKey = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
const shift = (key, n) => new Date(Date.parse(key + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const when = (ms) => new Intl.DateTimeFormat('en-US', { timeZone: ZONE, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(ms));
const read = async (file) => JSON.parse(await fs.readFile(path.join(ROOT, file), 'utf8'));

/* This year's days and last year's, so the first week of January can look back. */
async function daysOf(folder, today) {
  const year = Number(today.slice(0, 4));
  const map = new Map();
  for (const y of [year - 1, year]) {
    try {
      for (const d of (await read(`${folder}/${y}.json`)).days || []) map.set(d.date, d);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  return map;
}

async function main() {
  const found = [];
  const today = dayKey(NOW);

  const file = await read('fivemile-weather.json');
  const ran = Date.parse(file.updatedAt);
  const obs = Date.parse((file.current && file.current.obsTime) || file.lastUpdated);
  console.log(`Newest reading ${when(obs)} Central, picked up ${when(ran)}.`);
  if (ran - obs > QUIET_HOURS * HOUR) {
    found.push(`QUIET: the station had sent nothing since ${when(obs)} when we asked it at ${when(ran)}.`);
  }
  if (NOW - ran > JOB_HOURS * HOUR) {
    found.push(`JOB: our own weather job last wrote at ${when(ran)}, so this says nothing about the station. GitHub is late or the job is failing.`);
  }

  const ours = await daysOf('fivemile-weather-archive', today);
  const airport = await daysOf('fivemile-airport-archive', today);
  /* Yesterday can still be on its way into the log this morning, so the newest
     day expected is the one before it. */
  for (let i = LOOK_BACK + 1; i >= 2; i -= 1) {
    const key = shift(today, -i);
    const d = ours.get(key);
    if (!d) { found.push(`MISSING: ${key} is not in the weather log.`); continue; }
    if (Number.isFinite(d.readings) && d.readings < FEW_READINGS) found.push(`MISSING: ${key} has ${d.readings} of 288 readings.`);
    const a = airport.get(key);
    if (!a) continue;
    if (Math.abs(d.high - a.high) > 9 || Math.abs(d.low - a.low) > 14) {
      found.push(`HEAT: ${key} was ${d.high} and ${d.low} here, ${a.high} and ${a.low} at the airport.`);
    }
    const near = [-1, 0, 1].map((n) => (airport.get(shift(key, n)) || {}).rain || 0);
    if (d.rain >= 0.75 && Math.max(...near) < 0.05) found.push(`RAIN: ${key} has ${d.rain} inches here and the airport was dry.`);
  }

  const last = [...ours.keys()].sort().filter((k) => k < today).slice(-CALM_DAYS).map((k) => ours.get(k));
  if (last.length === CALM_DAYS && last.every((d) => Number.isFinite(d.maxGust) && d.maxGust <= 1)) {
    found.push(`STUCK: no gust over 1 mph since ${last[0].date}.`);
  }

  let here = 0; let there = 0; let both = 0;
  for (let i = 1; i <= RAIN_DAYS; i += 1) {
    const d = ours.get(shift(today, -i)); const a = airport.get(shift(today, -i));
    if (!d || !a || !Number.isFinite(d.rain) || !Number.isFinite(a.rain)) continue;
    here += d.rain; there += a.rain; both += 1;
  }
  console.log(`Rain over ${both} days on both records: ${here.toFixed(2)} here, ${there.toFixed(2)} at the airport.`);
  if (there >= 1.5 && here < there * 0.2) found.push(`RAIN: ${here.toFixed(2)} inches here in ${both} days and ${there.toFixed(2)} at the airport.`);

  console.log(found.length ? found.join('\n') : 'All good.');
}

main().catch((error) => console.log('BROKEN: the check could not run. ' + error.message));
