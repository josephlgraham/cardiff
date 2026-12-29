/**
 * Phone alerts for council meetings and the county's drop-off days.
 * See DECISIONS.md 142.
 *
 * Reads the calendar engine, so an alert can never disagree with the calendar.
 * Every sentence is written here and filled by rule. The list of phones comes
 * from the Apps Script in scripts/apps-script/phone-alerts.gs.
 *
 *   node scripts/send-alerts.mjs              send what's due, if "on" is true
 *   node scripts/send-alerts.mjs --preview    print the next 60 days, send nothing
 *   node scripts/send-alerts.mjs --check      print the public key and how many phones
 *   node scripts/send-alerts.mjs --test       send the next alert now, only while "on" is false
 *
 * The logs are public, so a phone's address is never printed.
 */
process.env.TZ = 'America/Chicago';

import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...p) => path.join(ROOT, ...p);
const STATE_FILE = 'fivemile-phone-alerts.json';
const PAGE = '/fivemile-calendar.html';
const MAIL = 'mailto:hello@fivemile.now';

/* Nobody's phone should buzz at five in the morning. */
const SEND_FROM = 8;
const SEND_UNTIL = 20;
const KEEP_DAYS = 60;
/* The same list the Apps Script keeps. The addresses come from strangers, so
   nothing is ever sent anywhere else. */
const HOSTS = /^https:\/\/(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)\//;

const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const dayWords = (d) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
const hourWords = (h, m) => (h % 12 || 12) + ':' + pad(m || 0) + (h < 12 ? ' AM' : ' PM');

const COUNCILS = { 'graysville-city-council': 'graysville', 'brookside-town-council': 'brookside' };

async function loadSeason() {
  const context = vm.createContext({});
  context.window = context;
  for (const file of ['fivemile-season-data.js']) {
    vm.runInContext(await fs.readFile(at(file), 'utf8'), context, { filename: file });
  }
  return context.CardiffSeasonData;
}

/* What falls on one day. Each alert says the date and never says tomorrow,
   because a phone that was off can show it late. Cardiff's council isn't here:
   it only meets as needed, so there is no date to send. `over` is when there
   is no use hearing about it any more. */
export function alertsOn(day, season) {
  const out = [];
  for (const row of season.getEntriesForMonth(day.getFullYear(), day.getMonth() + 1)) {
    const e = row.entry;
    if (keyOf(row.start) !== keyOf(day) || e.timeTBD) continue;
    const over = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 11);
    const id = e.id + ':' + keyOf(day);
    if (COUNCILS[e.id]) {
      const timed = Number.isFinite(e.hour);
      if (!timed && !e.askTime) continue;
      if (timed) over.setHours(e.hour, e.minute || 0);
      else over.setHours(16);
      out.push({ id, wants: COUNCILS[e.id], over, title: e.title,
        body: dayWords(day) + (timed ? ' at ' + hourWords(e.hour, e.minute) : '') + ', at ' + e.place + '.' +
          (timed ? '' : ' Call ' + (e.phone || 'town hall') + ' for the time.') });
    } else if (/^(hhw|electronics)-/.test(e.id)) {
      const place = String(e.ticker.short).split(' · ')[0];
      const hours = String(e.windowLabel || '').split(' · ').slice(1).join(', ');
      out.push({ id, wants: 'dropoff', over, title: e.title,
        body: dayWords(day) + (hours ? ', ' + hours : '') + ', at ' + (/Zoo$/.test(place) ? 'the ' : '') + place + '.' });
    }
  }
  return out;
}

/* The day before, and the day itself for anything the day before missed. */
export function dueNow(now, season, sent) {
  if (now.getHours() < SEND_FROM || now.getHours() >= SEND_UNTIL) return [];
  return [...alertsOn(now, season), ...alertsOn(addDays(now, 1), season)]
    .filter((a) => !sent[a.id] && a.over - now > 2 * 36e5);
}

/* ---------- the list and the key ---------- */
function listUrl() {
  const url = process.env.ALERTS_LIST_URL;
  if (!url) throw new Error('ALERTS_LIST_URL is not set.');
  const key = new URL(url).searchParams.get('key');
  if (!key || key.length < 40) throw new Error('ALERTS_LIST_URL has no key on the end of it.');
  return { url, key };
}

/* Phones only take alerts signed by the key they signed up under. It is worked
   out from the list's own key so there is one secret to look after and not two. */
export function signingKeys(key) {
  const ec = crypto.createECDH('prime256v1');
  ec.setPrivateKey(crypto.createHash('sha256').update('fivemile phone alerts 1:' + key).digest());
  /* getPrivateKey drops leading zeros, and the library wants all 32 bytes. */
  const priv = Buffer.concat([Buffer.alloc(32), ec.getPrivateKey()]).subarray(-32);
  return { publicKey: ec.getPublicKey().toString('base64url'), privateKey: priv.toString('base64url') };
}

async function readList() {
  let answer;
  try {
    answer = await (await fetch(listUrl().url, { signal: AbortSignal.timeout(60000) })).json();
  } catch {
    /* Said plainly, because the real message can have the address in it. */
    throw new Error('The list of phones could not be read.');
  }
  if (!answer.ok) throw new Error('The list turned the key down.');
  return answer.phones.filter((p) => HOSTS.test(p.phone.endpoint));
}

async function dropGone(gone) {
  if (!gone.length) return;
  const { url, key } = listUrl();
  try {
    const answer = await (await fetch(url.split('?')[0], { method: 'POST', body: JSON.stringify({ key, gone }), signal: AbortSignal.timeout(60000) })).json();
    if (!answer.ok) throw new Error();
    console.log('Took ' + gone.length + ' phones off the list that no longer want alerts.');
  } catch {
    console.log('Could not take ' + gone.length + ' old phones off the list. The next run tries again.');
  }
}

/* ---------- sending ---------- */
async function sendOne(webpush, phone, alert, now, keys) {
  const payload = JSON.stringify({ title: alert.title, body: alert.body, tag: alert.id, url: PAGE });
  const options = {
    vapidDetails: { subject: MAIL, ...keys },
    /* A phone that's off until it's over never shows it. */
    TTL: Math.max(60, Math.min(Math.round((alert.over - now) / 1000), 7 * 86400)),
    timeout: 20000
  };
  for (let attempt = 0; ; attempt++) {
    try {
      await webpush.sendNotification(phone, payload, options);
      return 'sent';
    } catch (error) {
      const code = error.statusCode || 0;
      if (code === 404 || code === 410) return 'gone';
      if (attempt < 2 && (code === 0 || code === 429 || code >= 500)) {
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        continue;
      }
      return 'failed ' + (code || 'to connect');
    }
  }
}

async function sendAll(alerts, phones, now) {
  const { default: webpush } = await import('web-push');
  const keys = signingKeys(listUrl().key);
  const gone = new Set();
  const reached = [];
  let bad = 0;
  for (const alert of alerts) {
    const who = phones.filter((p) => p.wants.includes(alert.wants) && !gone.has(p.phone.endpoint));
    const tally = {};
    for (let i = 0; i < who.length; i += 20) {
      await Promise.all(who.slice(i, i + 20).map(async (p) => {
        const result = await sendOne(webpush, p.phone, alert, now, keys);
        tally[result] = (tally[result] || 0) + 1;
        if (result === 'gone') gone.add(p.phone.endpoint);
        if (result.startsWith('failed')) bad++;
      }));
    }
    console.log(alert.id + ': ' + (who.length ? JSON.stringify(tally) : 'nobody asked for it'));
    if (tally.sent) reached.push(alert);
  }
  await dropGone([...gone]);
  return { reached, bad };
}

async function main() {
  const mode = process.argv.slice(2).find((a) => a.startsWith('--')) || '--send';
  const now = new Date();
  const season = await loadSeason();
  const state = JSON.parse(await fs.readFile(at(STATE_FILE), 'utf8'));

  if (mode === '--preview') {
    for (let i = 0; i <= 60; i++) {
      for (const a of alertsOn(addDays(now, i), season)) console.log(a.wants + ' | ' + a.title + ' | ' + a.body);
    }
    return;
  }
  if (mode === '--check') {
    console.log('Public key: ' + signingKeys(listUrl().key).publicKey);
    console.log('Phones on the list: ' + (await readList()).length);
    return;
  }
  if (mode === '--test') {
    if (state.on) throw new Error('Alerts are on for everybody, so a test would go to everybody.');
    const phones = await readList();
    let next;
    for (let i = 1; i <= 90 && !next; i++) next = alertsOn(addDays(now, i), season)[0];
    if (!next) throw new Error('Nothing on the calendar to test with.');
    /* Everybody on the list gets it, whatever they ticked. */
    const { reached } = await sendAll([next], phones.map((p) => ({ ...p, wants: [next.wants] })), now);
    if (!reached.length) throw new Error('The test did not reach any phone.');
    return;
  }
  if (mode !== '--send') throw new Error('No such mode: ' + mode);

  if (!state.on) return console.log('Alerts are off.');
  const due = dueNow(now, season, state.sent);
  if (!due.length) return console.log('Nothing due.');
  const { reached, bad } = await sendAll(due, await readList(), now);
  for (const a of reached) state.sent[a.id] = now.toISOString();
  const oldest = addDays(now, -KEEP_DAYS).toISOString();
  for (const id of Object.keys(state.sent)) if (state.sent[id] < oldest) delete state.sent[id];
  await fs.writeFile(at(STATE_FILE), JSON.stringify(state, null, 2) + '\n');
  /* Red, so a dead key doesn't go quietly. */
  if (bad && !reached.length) throw new Error('No alert got through.');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
