/* FIVEMILE phone alerts: the sign up on fivemile-phone.html.

   A phone that says yes gets an address from Apple, Google, or Mozilla that
   alerts can be sent to. This posts that address, and which alerts the reader
   wants, to a script in the publication's Google account, and only when the
   reader presses the button. The sending is scripts/send-alerts.mjs.
   See DECISIONS.md 142. */
(function () {
  'use strict';

  /* LIST is the web app's address, with no key on it. KEY is the public half
     of the signing key, printed by the workflow's check mode. OPEN shows the
     form to everybody. Until then five taps on the page's title show it. */
  var LIST = '';
  var KEY = '';
  var OPEN = false;

  var STORE = 'fivemile-alert-wants';
  var CHOICES = [
    { id: 'graysville', label: 'Graysville council meetings' },
    { id: 'brookside', label: 'Brookside council meetings' },
    { id: 'dropoff', label: 'County drop-off days' }
  ];

  var section = document.getElementById('alerts');
  var box = document.getElementById('alertsBox');
  if (!section || !box || !LIST || !KEY) return;

  var said = '';

  function isApple() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent || '') ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function onHomeScreen() {
    return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  }
  function canAlert() {
    return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  }
  function savedWants() {
    try { return JSON.parse(localStorage.getItem(STORE)) || null; } catch (e) { return null; }
  }
  function keyBytes() {
    var s = atob(KEY.replace(/-/g, '+').replace(/_/g, '/'));
    var out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  /* Plain text, so the browser sends it without asking Google first. Apps
     Script doesn't answer that question. */
  function tell(body) {
    return fetch(LIST, { method: 'POST', body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .then(function (a) { if (!a.ok) throw new Error('refused'); });
  }
  function current() {
    return navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); });
  }

  function form(isOn) {
    var wants = savedWants() || CHOICES.map(function (c) { return c.id; });
    var html = isOn
      ? '<p>Alerts are on for this phone. We send one for each, usually the day before.</p>'
      : '<p>We can send your phone an alert before a council meeting, or before a day when the county takes old electronics, paint, and other things you can\'t put in the trash. You\'ll get one for each, usually the day before.</p>' +
        '<p>Cardiff\'s council only meets when it needs to, so there aren\'t any dates to send for it.</p>';
    html += '<div class="al-set">';
    CHOICES.forEach(function (c) {
      html += '<label class="al-row"><input type="checkbox" value="' + c.id + '"' +
        (wants.indexOf(c.id) !== -1 ? ' checked' : '') + '><span>' + c.label + '</span></label>';
    });
    html += '</div><div class="al-go"><button type="button" class="btn primary" data-do="on">' +
      (isOn ? 'Save' : 'Turn on alerts') + '</button>' +
      (isOn ? '<button type="button" class="btn ghost" data-do="off">Turn them off</button>' : '') + '</div>' +
      '<p class="al-said" role="status"></p>';
    box.innerHTML = html;
    box.querySelector('.al-said').textContent = said;
    said = '';
  }

  function words(text) { box.innerHTML = '<p></p>'; box.firstChild.textContent = text; }

  function draw() {
    if (isApple() && !onHomeScreen()) {
      return words('Fivemile can send alerts to your iPhone once it\'s on your home screen. Follow the steps above, then open Fivemile from there and come back to this page. You\'ll find it under On your phone, at the bottom of every page.');
    }
    if (!canAlert()) {
      return words(isApple()
        ? 'Your iPhone needs an update before it can get alerts. Look in Settings, under General, for Software Update.'
        : 'This browser can\'t get alerts. Try opening Fivemile in Chrome.');
    }
    if (Notification.permission === 'denied') {
      return words('Alerts from Fivemile are blocked on this phone. You can allow them in your phone\'s settings, under Notifications, and then come back here.');
    }
    return current().then(function (sub) { form(!!sub && Notification.permission === 'granted'); });
  }

  function busy(is) {
    [].forEach.call(box.querySelectorAll('button'), function (b) { b.disabled = is; });
  }
  function say(text) {
    var p = box.querySelector('.al-said');
    if (p) p.textContent = text;
  }

  function turnOn() {
    var wants = [].map.call(box.querySelectorAll('input:checked'), function (i) { return i.value; });
    if (!wants.length) return say('Pick at least one first.');
    busy(true);
    say('');
    var made = false;
    /* The question to the reader has to come straight off the tap, or an
       iPhone won't ask it. */
    Notification.requestPermission().then(function (answer) {
      if (answer !== 'granted') return draw();
      return navigator.serviceWorker.ready.then(function (reg) {
        return reg.pushManager.getSubscription().then(function (had) {
          if (had) return had;
          made = true;
          return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes() });
        });
      }).then(function (sub) {
        return tell({ action: 'on', phone: sub.toJSON(), wants: wants }).catch(function (e) {
          /* Not on the list, so the phone shouldn't say that it is. */
          if (made) return sub.unsubscribe().then(function () { throw e; });
          throw e;
        });
      }).then(function () {
        try { localStorage.setItem(STORE, JSON.stringify(wants)); } catch (e) {}
        said = 'Saved.';
        return draw();
      });
    }).catch(function () { busy(false); say('That didn\'t go through. Check your signal and try again.'); });
  }

  function turnOff() {
    busy(true);
    current().then(function (sub) {
      if (!sub) return;
      var endpoint = sub.endpoint;
      /* Off on the phone first. If the list misses it, the next alert finds
         the address dead and takes it off. */
      return sub.unsubscribe().then(function () { return tell({ action: 'off', endpoint: endpoint }).catch(function () {}); });
    }).then(function () {
      said = 'Alerts are off.';
      return draw();
    }).catch(function () { busy(false); say('That didn\'t go through. Try again.'); });
  }

  box.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-do]');
    if (!b) return;
    if (b.getAttribute('data-do') === 'on') turnOn(); else turnOff();
  });

  function show() { section.hidden = false; draw(); }

  if (OPEN) return show();
  var taps = 0;
  var title = document.querySelector('#main h1');
  title.addEventListener('click', function () {
    if (++taps === 5) { show(); section.scrollIntoView(); }
  });
})();
