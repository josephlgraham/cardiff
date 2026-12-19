/* FIVEMILE monthly letter: the sign up desk.

   This is a Google Apps Script project in Joe's Google account. It is kept
   here so the code is on record. The live copy is the one in the editor at
   script.google.com, and it holds no key in its text. See DECISIONS.md 102.

   WHY IT EXISTS. Buttondown's free plan keeps no subscriber details beyond
   the address, so a first name, a place and a birthday have nowhere to go
   there. The footer form posts to a Google Form instead. This script:

     1. on every response, adds the address to Buttondown, which sends its
        own confirmation email, and
     2. answers the monthly letter's question "whose birthday is in month M?"
        with first name, place and day only, for people who ticked the
        shoutout box and are still subscribed.

   SETUP, ONCE.
     - Run setup(). It makes the form and its response sheet, wires the
       trigger, and logs the form's address and field names for the site.
     - Project Settings, Script properties: add BUTTONDOWN_API_KEY.
     - Deploy, New deployment, Web app, execute as me, anyone can access.
       The web app address goes into the GitHub secret BIRTHDAYS_URL. The
       address is the secret: anybody holding it could read the shoutout list
       for a month, which is the same names and towns the letter prints. */

var API = 'https://api.buttondown.com/v1';
var PLACES = ['Graysville', 'Cardiff', 'Brookside', 'Adamsville', 'Alden', 'Blossburg', 'Chetopa', 'Coalburg', 'Daisey City', 'Dogtown', 'Edgewater', 'Forestdale', 'Linn Crossing', 'Maytown', 'McDonald Chapel', 'Mineral Springs', 'Minor', 'Mount Olive', 'Mulga', 'New Town', 'Pinckney City', 'Republic', 'Scarlet Town', 'Sylvan Springs', 'Watson'];
var FIELDS = [
  ['email', 'Email'],
  ['first_name', 'First name'],
  ['town', 'Place'],
  ['shoutout', 'Birthday shoutout'],
  ['birthday_month', 'Birthday month'],
  ['birthday_day', 'Birthday day']
];

function props() { return PropertiesService.getScriptProperties(); }

function setup() {
  var p = props();
  var form = p.getProperty('FORM_ID') ? FormApp.openById(p.getProperty('FORM_ID')) : null;
  if (!form) {
    form = FormApp.create('FIVEMILE monthly letter');
    form.setDescription('Sign up for the FIVEMILE monthly letter.');
    form.setCollectEmail(false);
    form.setLimitOneResponsePerUser(false);
    form.setShowLinkToRespondAgain(false);
    form.setConfirmationMessage('Thanks. Check your email to confirm.');
    FIELDS.forEach(function (f) { form.addTextItem().setTitle(f[1]).setRequired(f[0] === 'email'); });
    var sheet = SpreadsheetApp.create('FIVEMILE monthly letter sign ups');
    form.setDestination(FormApp.DestinationType.SPREADSHEET, sheet.getId());
    p.setProperty('FORM_ID', form.getId());
    p.setProperty('SHEET_ID', sheet.getId());
  }
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('onSignup').forForm(form).onFormSubmit().create();
  ScriptApp.newTrigger('retryFailed').timeBased().everyHours(1).create();

  // The field names the site's form posts. A prefilled link carries them.
  var response = form.createResponse();
  form.getItems().forEach(function (item, i) {
    response.withItemResponse(item.asTextItem().createResponse('F' + i));
  });
  var url = response.toPrefilledUrl();
  var names = {};
  url.split('?')[1].split('&').forEach(function (pair) {
    var kv = pair.split('=');
    var i = Number(decodeURIComponent(kv[1]).slice(1));
    if (kv[0].indexOf('entry.') === 0 && FIELDS[i]) names[FIELDS[i][0]] = kv[0];
  });
  Logger.log(JSON.stringify({ action: form.getPublishedUrl().replace(/\/viewform.*$/, '/formResponse'), names: names }));
}

function valuesOf(itemResponses) {
  var out = {};
  itemResponses.forEach(function (r) {
    var title = r.getItem().getTitle();
    FIELDS.forEach(function (f) { if (f[1] === title) out[f[0]] = String(r.getResponse() || '').trim(); });
  });
  return out;
}

function addToButtondown(email) {
  var key = props().getProperty('BUTTONDOWN_API_KEY');
  if (!key) throw new Error('BUTTONDOWN_API_KEY is not set in Script properties.');
  var call = function (bypass) {
    var headers = { Authorization: 'Token ' + key };
    if (bypass) headers['X-Buttondown-Bypass-Firewall'] = 'true';
    return UrlFetchApp.fetch(API + '/subscribers', {
      method: 'post', contentType: 'application/json', headers: headers, muteHttpExceptions: true,
      // Unactivated, so Buttondown sends its own confirmation email. An address
      // already on the list is refused and left as it is, so signing up again
      // only updates the birthday in the sheet.
      payload: JSON.stringify({ email_address: email, type: 'unactivated' })
    });
  };
  var res = call(false);
  var code = res.getResponseCode();
  // Every sign up comes from Google's servers, so the firewall may take a
  // run of them for a bot. Try once more past it; that is limited to a few
  // an hour, and anything left over is retried every hour.
  if (code >= 400 && /firewall|suspicious|blocked/i.test(res.getContentText())) {
    res = call(true);
    code = res.getResponseCode();
  }
  if (code < 300) return 'added';
  var text = res.getContentText();
  if (/already|exists|subscriber_already/i.test(text)) return 'already';
  return 'failed ' + code + ' ' + text.slice(0, 160);
}

function statusColumn(sheet) {
  var head = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var col = head.indexOf('Buttondown') + 1;
  if (!col) {
    col = sheet.getLastColumn() + 1;
    sheet.getRange(1, col).setValue('Buttondown');
  }
  return col;
}

function responsesSheet() {
  return SpreadsheetApp.openById(props().getProperty('SHEET_ID')).getSheets()[0];
}

function onSignup(e) {
  var v = valuesOf(e.response.getItemResponses());
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email || '')) return;
  var result;
  try { result = addToButtondown(v.email); } catch (err) { result = 'failed ' + err.message; }
  var sheet = responsesSheet();
  var col = statusColumn(sheet);
  // The response row is the newest one in the sheet.
  sheet.getRange(sheet.getLastRow(), col).setValue(result);
}

function retryFailed() {
  var sheet = responsesSheet();
  var col = statusColumn(sheet);
  var head = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var emailCol = head.indexOf('Email');
  var rows = sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues() : [];
  rows.forEach(function (row, i) {
    var status = String(row[col - 1] || '');
    if (status && status.indexOf('failed') !== 0) return;
    var email = String(row[emailCol] || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;
    var result;
    try { result = addToButtondown(email); } catch (err) { result = 'failed ' + err.message; }
    sheet.getRange(i + 2, col).setValue(result);
  });
}

function activeEmails() {
  var key = props().getProperty('BUTTONDOWN_API_KEY');
  var out = {};
  var url = API + '/subscribers?type=regular';
  for (var guard = 0; url && guard < 200; guard++) {
    var res = UrlFetchApp.fetch(url, { headers: { Authorization: 'Token ' + key }, muteHttpExceptions: true });
    if (res.getResponseCode() >= 300) throw new Error('Buttondown subscribers: HTTP ' + res.getResponseCode());
    var body = JSON.parse(res.getContentText());
    (body.results || []).forEach(function (s) { out[String(s.email_address).toLowerCase()] = true; });
    url = body.next || null;
  }
  return out;
}

/* GET ?month=12 returns [{ name, town, day }]. A person's latest response
   wins, so a reader who signs up again with a new birthday or without the
   shoutout box is taken at their word. */
function doGet(e) {
  var month = Number((e && e.parameter && e.parameter.month) || 0);
  var out = [];
  if (month >= 1 && month <= 12) {
    var sheet = responsesSheet();
    var head = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    var at = {};
    FIELDS.forEach(function (f) { at[f[0]] = head.indexOf(f[1]); });
    var rows = sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues() : [];
    var latest = {};
    rows.forEach(function (row) {
      var email = String(row[at.email] || '').trim().toLowerCase();
      if (email) latest[email] = row;
    });
    var active = activeEmails();
    Object.keys(latest).forEach(function (email) {
      if (!active[email]) return;
      var row = latest[email];
      if (String(row[at.shoutout]).toLowerCase() !== 'yes') return;
      if (Number(row[at.birthday_month]) !== month) return;
      var town = String(row[at.town] || '');
      out.push({
        name: String(row[at.first_name] || '').trim(),
        town: PLACES.indexOf(town) === -1 ? '' : town,
        day: Number(row[at.birthday_day])
      });
    });
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
