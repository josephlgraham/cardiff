/**
 * Cardiff, Alabama — PWA bootstrap
 * Registers the service worker and shows a subtle install banner when
 * appropriate. Phone alerts live in fivemile-phone-alerts.js.
 * No external dependencies.
 */
(function () {
  'use strict';

  // ── Constants ────────────────────────────────────────────────────────────
  var SW_URL = '/fivemile-sw.js';
  var SW_SCOPE = '/';

  // ── State ────────────────────────────────────────────────────────────────
  var _deferredInstallPrompt = null;
  var _bannerEl = null;

  // ── PWA install prompt ───────────────────────────────────────────────────
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    _deferredInstallPrompt = e;
    tellPage();
    maybeShowInstallBanner();
  });

  window.addEventListener('appinstalled', function () {
    _deferredInstallPrompt = null;
    tellPage();
    removeInstallBanner();
  });

  /* fivemile-phone.html has a button of its own that only works while Chrome is
     holding a prompt for us, so it asks, and it hears when that changes. */
  function tellPage() {
    window.dispatchEvent(new Event('fivemile-install-change'));
  }
  window.fivemileCanInstall = function () { return !!_deferredInstallPrompt; };

  /** Programmatically trigger the install prompt (exposed globally). */
  window.fivemileInstallPWA = function () {
    if (!_deferredInstallPrompt) return;
    _deferredInstallPrompt.prompt();
    _deferredInstallPrompt.userChoice.then(function () {
      _deferredInstallPrompt = null;
      tellPage();
      removeInstallBanner();
    });
  };

  // ── Service worker registration ──────────────────────────────────────────
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;

    navigator.serviceWorker
      .register(SW_URL, { scope: SW_SCOPE })
      .catch(function (err) {
        console.warn('[Cardiff PWA] SW registration failed:', err);
      });
  }

  // ── Install banner ───────────────────────────────────────────────────────
  function isStandalone() {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true
    );
  }

  /* iPadOS reports itself as a Mac, so the touch point count is what separates
     an iPad from a desktop. This is only used to decide which half of the
     banner to show, never to withhold anything. */
  function isIOS() {
    var ua = navigator.userAgent || '';
    if (/iphone|ipad|ipod/i.test(ua)) return true;
    return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  }

  /* Two ways in, because the platforms differ and the reader should not have
     to care which one they are on.

     Chrome on Android hands us beforeinstallprompt, so a button can open the
     native dialog. Safari has no equivalent API and never will have fired that
     event, so an iPhone gets the same sentence and a link to the page with a
     drawing of each tap. Apple has moved the button twice, so one line here
     could not be right for everybody. See DECISIONS.md 141. */
  function maybeShowInstallBanner() {
    if (isStandalone()) return;
    if (/fivemile-phone(\.html)?$/.test(window.location.pathname)) return;
    if (_bannerEl) return; // already showing

    var canPrompt = !!_deferredInstallPrompt;
    if (!canPrompt && !isIOS()) return;

    var banner = document.createElement('div');
    banner.id = 'fivemile-install-banner';
    banner.setAttribute('role', 'banner');
    banner.style.cssText = [
      'position:fixed',
      'bottom:0',
      'left:0',
      'right:0',
      'z-index:9999',
      'display:flex',
      'align-items:center',
      'justify-content:space-between',
      'gap:12px',
      'padding:12px 16px',
      'background:#3d2810',
      'border-top:2px solid #C8102E',
      'color:#f5ead8',
      'font-family:var(--sans,"Plus Jakarta Sans",system-ui,sans-serif)',
      'font-size:15px',
      'box-shadow:0 -2px 12px rgba(0,0,0,0.35)',
    ].join(';');

    var text = document.createElement('span');
    // No app, no install, no progressive web anything. The reader is being
    // asked to put an icon on their home screen, so that is what it says.
    text.textContent = 'Add ' + ((window.BRAND && window.BRAND.name) || 'FIVEMILE') +
      ' to your home screen.';
    text.style.cssText = 'flex:1;line-height:1.4';

    var installBtn = null;
    if (canPrompt) {
      installBtn = document.createElement('button');
      installBtn.textContent = 'Add';
      installBtn.style.cssText = [
        'background:#C8102E',
        'color:#fff',
        'border:none',
        'border-radius:6px',
        'padding:10px 18px',
        'min-height:44px',
        'font:inherit',
        'font-weight:700',
        'cursor:pointer',
        'white-space:nowrap',
        'flex-shrink:0',
      ].join(';');
      installBtn.addEventListener('click', function () {
        window.fivemileInstallPWA();
      });
    }

    if (!canPrompt) {
      installBtn = document.createElement('a');
      installBtn.href = '/fivemile-phone.html';
      installBtn.textContent = 'See how';
      installBtn.style.cssText = 'display:inline-flex;align-items:center;min-height:44px;' +
        'padding:0 18px;border-radius:6px;background:#C8102E;color:#fff;font-weight:700;' +
        'text-decoration:none;white-space:nowrap;flex-shrink:0';
    }

    var dismissBtn = document.createElement('button');
    dismissBtn.textContent = '✕';
    dismissBtn.setAttribute('aria-label', 'Dismiss');
    dismissBtn.style.cssText = [
      'background:transparent',
      'color:rgba(245,234,216,0.7)',
      'border:none',
      'font-size:20px',
      'line-height:1',
      'cursor:pointer',
      'min-width:44px',
      'min-height:44px',
      'flex-shrink:0',
    ].join(';');
    dismissBtn.addEventListener('click', function () {
      removeInstallBanner();
      // Suppress for this session
      try { sessionStorage.setItem('fivemile-install-dismissed', '1'); } catch (e) {}
    });

    // Don't show again if dismissed this session
    try {
      if (sessionStorage.getItem('fivemile-install-dismissed')) return;
    } catch (e) {}

    banner.appendChild(text);
    if (installBtn) banner.appendChild(installBtn);
    banner.appendChild(dismissBtn);

    document.body.appendChild(banner);
    _bannerEl = banner;
  }

  function removeInstallBanner() {
    if (_bannerEl) {
      _bannerEl.parentNode && _bannerEl.parentNode.removeChild(_bannerEl);
      _bannerEl = null;
    }
  }

  // ── Boot ─────────────────────────────────────────────────────────────────
  /* The banner has to be offered on its own as well as from the prompt event,
     because Safari never fires that event and an iPhone would otherwise never
     be told the site can go on a home screen at all. */
  function boot() {
    registerServiceWorker();
    maybeShowInstallBanner();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
