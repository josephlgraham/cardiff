// Tells Bing, and the other search engines that share IndexNow, which pages
// changed, so a new or edited page is read within hours instead of days.
// See DECISIONS.md 136.
//
//   node scripts/ping-indexnow.mjs <before-sha> <after-sha>   pages changed in a push
//   node scripts/ping-indexnow.mjs --all                       every page in the sitemap
//
// Only pages in sitemap.xml are sent, so stubs and unlisted pages never are.
// A failed request is logged and the run still passes: nothing on the site
// depends on it.
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const HOST = 'fivemile.now';
const SITE = 'https://' + HOST + '/';
// The key is public by design: IndexNow checks that the file at keyLocation
// on our own site holds it, which proves the ping came from whoever runs it.
const keyFile = 'fivemile-indexnow.txt';
if (!existsSync(keyFile)) { console.log('No IndexNow key file at the root. Nothing sent.'); process.exit(0); }
const key = readFileSync(keyFile, 'utf8').trim();

const listed = [...readFileSync('sitemap.xml', 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());

let urls;
if (process.argv[2] === '--all') {
  urls = listed;
} else {
  const [before, after] = process.argv.slice(2);
  if (!before || !after || /^0+$/.test(before)) { console.log('No earlier commit to compare. Nothing sent.'); process.exit(0); }
  let changed = [];
  try {
    changed = execFileSync('git', ['diff', '--name-only', before, after], { encoding: 'utf8' }).split('\n').filter(Boolean);
  } catch (err) {
    console.log('Could not compare commits: ' + err.message);
    process.exit(0);
  }
  const pages = new Set(changed.filter((f) => /\.html$/.test(f)).map((f) => (f === 'index.html' ? SITE : SITE + f)));
  urls = listed.filter((u) => pages.has(u));
}

if (!urls.length) { console.log('No listed pages changed. Nothing sent.'); process.exit(0); }

try {
  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: HOST, key, keyLocation: SITE + keyFile, urlList: urls })
  });
  console.log('IndexNow answered ' + res.status + ' for ' + urls.length + ' page' + (urls.length === 1 ? '' : 's') + ':');
  urls.forEach((u) => console.log('  ' + u));
} catch (err) {
  console.log('IndexNow could not be reached: ' + err.message);
}
