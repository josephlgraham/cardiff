/* FIVEMILE phone alerts: the list.

   This is a Google Apps Script project in Joe's Google account. It is kept
   here so the code is on record. The live copy is the one in the editor at
   script.google.com. See DECISIONS.md 142.

   WHAT IT KEEPS. When somebody turns alerts on, their phone hands out an
   address that alerts can be sent to. It isn't a phone number and it has no
   name on it. This script keeps that address and what the person asked for in
   a private sheet. scripts/send-alerts.mjs reads the list and does the sending.

   SETUP, ONCE.
     - Run setup(). It makes the sheet and a key, and logs the key.
     - Deploy, New deployment, Web app, execute as me, anyone can access.
     - The web app address goes in fivemile-phone-alerts.js, where phones post
       to it. Anybody can see that address, and all they can do with it is
       add or remove a phone.
     - The address with ?key= and the key on the end goes in the GitHub secret
       ALERTS_LIST_URL. That one reads the list, so it goes nowhere else. The
       key also signs every alert: change it and everybody has to sign up
       again. */

var WANTS = ['graysville', 'brookside', 'dropoff'];
var MOST = 5000;
/* The only places a phone's address can be. The sender keeps the same list. */
var HOSTS = /^https:\/\/(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)\//;

function props() { return PropertiesService.getScriptProperties(); }

function setup() {
  var p = props();
  if (!p.getProperty('SHEET_ID')) {
    var book = SpreadsheetApp.create('FIVEMILE phone alerts');
    book.getSheets()[0].appendRow(['Address', 'Phone', 'Wants', 'Added']);
    p.setProperty('SHEET_ID', book.getId());
  }
  if (!p.getProperty('LIST_KEY')) {
    p.setProperty('LIST_KEY', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
  }
  Logger.log('The key: ' + p.getProperty('LIST_KEY'));
}

function sheet() { return SpreadsheetApp.openById(props().getProperty('SHEET_ID')).getSheets()[0]; }

function rowsOf(s) {
  return s.getLastRow() > 1 ? s.getRange(2, 1, s.getLastRow() - 1, 4).getValues() : [];
}

function answer(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function isKey(k) {
  var key = props().getProperty('LIST_KEY');
  return !!key && k === key;
}

/* From a phone: { action: 'on', phone: { endpoint, keys }, wants } or
   { action: 'off', endpoint }. From the sender: { key, gone: [endpoints] },
   for phones that have turned alerts off or taken Fivemile away. */
function doPost(e) {
  var body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return answer({ ok: false }); }
  if (!body) return answer({ ok: false });
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return answer({ ok: false });
  try {
    var s = sheet();
    if (body.gone) {
      if (!isKey(body.key)) return answer({ ok: false });
      remove(s, body.gone);
      return answer({ ok: true });
    }
    if (body.action === 'off') {
      remove(s, [String(body.endpoint || '')]);
      return answer({ ok: true });
    }
    if (body.action !== 'on') return answer({ ok: false });
    var phone = body.phone || {};
    var keys = phone.keys || {};
    var endpoint = String(phone.endpoint || '');
    if (endpoint.length > 1500 || !HOSTS.test(endpoint)) return answer({ ok: false });
    if (!/^[\w-]{80,100}=*$/.test(keys.p256dh || '') || !/^[\w-]{20,30}=*$/.test(keys.auth || '')) return answer({ ok: false });
    var wants = WANTS.filter(function (w) { return (body.wants || []).indexOf(w) !== -1; });
    if (!wants.length) return answer({ ok: false });
    var row = [endpoint, JSON.stringify({ endpoint: endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } }), wants.join(','), new Date()];
    var rows = rowsOf(s);
    for (var i = 0; i < rows.length; i++) {
      if (rows[i][0] === endpoint) {
        s.getRange(i + 2, 1, 1, 4).setValues([row]);
        return answer({ ok: true });
      }
    }
    if (rows.length >= MOST) return answer({ ok: false });
    s.appendRow(row);
    return answer({ ok: true });
  } finally {
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

function remove(s, endpoints) {
  var rows = rowsOf(s);
  for (var i = rows.length - 1; i >= 0; i--) {
    if (endpoints.indexOf(rows[i][0]) !== -1) s.deleteRow(i + 2);
  }
}

function doGet(e) {
  if (!isKey(e && e.parameter && e.parameter.key)) return answer({ ok: false });
  return answer({ ok: true, phones: rowsOf(sheet()).map(function (r) {
    return { phone: JSON.parse(r[1]), wants: String(r[2]).split(',') };
  }) });
}
