/* One day of the station's five minute readings, boiled down to one row.

   Shared by the twice daily history pull and the CSV import so the two can
   never disagree about what a day was. See DECISIONS.md 113.

   Rain is added up from the rises in the station's daily counter rather than
   read off its highest value. The counter is meant to go back to zero at
   midnight. When it doesn't, the new day opens with the old day's rain still
   on it, and the highest value counts that rain a second time.

   A day also has to be mostly there. A station that comes back at nine at night
   has one evening to report, and an evening is not a high, a low, or a day. */

const HOUR = 60;
const LONGEST_NORMAL_GAP = 30;
const HOURS_NEEDED = 18;

/* readings: [{ minute, temp, gust, rain, humidity }], minute counted from local
   midnight. Returns null when the station was down for too much of the day. */
export function summarizeStationDay(readings) {
  const rows = readings
    .filter((row) => Number.isFinite(row.minute))
    .sort((a, b) => a.minute - b.minute);
  if (!rows.length) return null;

  let down = 0;
  let last = 0;
  for (const minute of [...rows.map((row) => row.minute), 24 * HOUR]) {
    if (minute - last > LONGEST_NORMAL_GAP) down += minute - last;
    last = minute;
  }
  if (24 * HOUR - down < HOURS_NEEDED * HOUR) return null;

  let high = -Infinity;
  let low = Infinity;
  let gust = 0;
  let rain = 0;
  let counter = null;
  let humSum = 0;
  let humCount = 0;
  for (const row of rows) {
    // A reading of exactly 0 for temp or humidity is a sensor dropout, not real.
    if (Number.isFinite(row.temp) && row.temp !== 0) {
      high = Math.max(high, row.temp);
      low = Math.min(low, row.temp);
    }
    if (Number.isFinite(row.gust)) gust = Math.max(gust, row.gust);
    if (Number.isFinite(row.humidity) && row.humidity !== 0) { humSum += row.humidity; humCount += 1; }
    if (Number.isFinite(row.rain)) {
      if (counter !== null) rain += row.rain >= counter ? row.rain - counter : row.rain;
      counter = row.rain;
    }
  }
  const hasTemp = high > -Infinity;
  return {
    high: hasTemp ? Math.round(high) : null,
    low: hasTemp ? Math.round(low) : null,
    rain: Number(rain.toFixed(2)),
    maxGust: Math.round(gust),
    avgHumidity: humCount ? Math.round(humSum / humCount) : null,
    readings: rows.length
  };
}
