// Backfill fivemile-weather-archive/ from an Ambient Weather Network CSV export.
//
//   node scripts/import-awn-csv.mjs <path-to-AWN-export.csv>
//
// The CSV is treated as the source of truth: every complete local day it covers
// overwrites the matching archive entry and is stamped source:"awn-csv". The
// final calendar day in the file is skipped, because a mid-day export only holds
// a partial day — the live daily pull fills today/yesterday going forward.

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readYearArchive, writeYearArchive } from './lib/year-archive.mjs';
import { summarizeStationDay } from './lib/station-day.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const ARCHIVE_DIR = path.join(ROOT, 'fivemile-weather-archive');

function findColumn(headers, predicate) {
  const index = headers.findIndex(predicate);
  if (index === -1) throw new Error('Could not locate an expected column in the CSV header.');
  return index;
}

function readingsByDate(rows, cols) {
  const byDate = new Map();
  for (const row of rows) {
    const stamp = /^"?(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})/.exec(row[cols.simpleDate] || '');
    if (!stamp) continue;
    if (!byDate.has(stamp[1])) byDate.set(stamp[1], []);
    byDate.get(stamp[1]).push({
      minute: Number(stamp[2]) * 60 + Number(stamp[3]),
      temp: Number(row[cols.temp]),
      gust: Number(row[cols.gust]),
      rain: Number(row[cols.dailyRain]),
      humidity: Number(row[cols.humidity])
    });
  }
  return byDate;
}

async function main() {
  const csvPath = process.argv[2];
  if (!csvPath) {
    console.error('Usage: node scripts/import-awn-csv.mjs <path-to-AWN-export.csv>');
    process.exitCode = 1;
    return;
  }

  const raw = await fs.readFile(csvPath, 'utf8');
  const lines = raw.split(/\r?\n/).filter((line) => line.trim().length);
  if (lines.length < 2) throw new Error('CSV has no data rows.');

  const headers = lines[0].split(',').map((h) => h.replace(/^"|"$/g, '').trim());
  const cols = {
    simpleDate: findColumn(headers, (h) => h === 'Simple Date'),
    temp: findColumn(headers, (h) => h.includes('Outdoor Temperature')),
    gust: findColumn(headers, (h) => h.includes('Wind Gust')),
    dailyRain: findColumn(headers, (h) => h.includes('Daily Rain')),
    humidity: findColumn(headers, (h) => h.startsWith('Humidity'))
  };

  const rows = lines.slice(1).map((line) => line.split(','));
  const byDate = readingsByDate(rows, cols);
  if (!byDate.size) throw new Error('No row in the CSV carries a date and a time in its Simple Date column.');

  const sortedDates = [...byDate.keys()].sort();
  const partialDay = sortedDates[sortedDates.length - 1];

  const archive = await readYearArchive(ARCHIVE_DIR, { days: [] });
  const days = new Map((archive.days || []).map((d) => [d.date, d]));

  // Drop a stale partial-day entry unless something authoritative already owns it.
  const existingPartial = days.get(partialDay);
  if (existingPartial && existingPartial.source !== 'awn-csv' && existingPartial.source !== 'awn-history') {
    days.delete(partialDay);
  }

  let written = 0;
  for (const date of sortedDates) {
    if (date === partialDay) continue;
    const day = summarizeStationDay(byDate.get(date));
    if (!day) {
      console.warn(`The station was down for too much of ${date} to count it.`);
      continue;
    }
    days.set(date, { date, ...day, source: 'awn-csv' });
    written += 1;
  }

  const merged = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
  const payload = { updatedAt: new Date().toISOString(), days: merged };
  await writeYearArchive(ARCHIVE_DIR, payload);

  console.log(`Imported ${written} complete day(s) from ${path.basename(csvPath)}.`);
  console.log(`Skipped partial export day: ${partialDay}.`);
  console.log(`Archive now holds ${merged.length} day(s): ${merged[0].date} -> ${merged[merged.length - 1].date}.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
