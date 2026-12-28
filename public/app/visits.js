// One page view for GoatCounter (docs/metrics.md): the public path of the page, the site the visitor comes from, the screen width.
// Never the address bar: a private result link lives there. Nothing is sent when the browser asks not to be tracked.
(function () {
  'use strict';
  if (!/^(www\.)?xn--laprs-thse-26ae\.fr$/.test(location.hostname)) return; // not from a preview or a copy of the site
  if (navigator.globalPrivacyControl || navigator.doNotTrack === '1' || navigator.webdriver || window !== window.parent) return;
  function send() {
    var c = document.querySelector('link[rel="canonical"]'), from = '', tag = new URLSearchParams(location.search).get('utm_campaign') || '';
    try { var u = new URL(document.referrer); if (u.hostname !== location.hostname) from = u.origin; } catch (e) { /* no referrer */ }
    var q = new URLSearchParams({ p: c ? new URL(c.href).pathname : '/404', s: String(screen.width), rnd: Math.random().toString(36).slice(2, 7) });
    if (from) q.set('r', from);
    if (/^[a-z0-9-]{1,30}$/.test(tag)) q.set('q', '?utm_campaign=' + tag);
    try { navigator.sendBeacon('https://apres-these.goatcounter.com/count?' + q); } catch (e) { /* not counted */ }
  }
  if (document.visibilityState === 'visible') send();
  else document.addEventListener('visibilitychange', function seen() { if (document.visibilityState === 'visible') { document.removeEventListener('visibilitychange', seen); send(); } });
})();
