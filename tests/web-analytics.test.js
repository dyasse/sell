const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const id = 'G-TEST123456';
const source = readFileSync('scripts/nour-analytics.client.js', 'utf8').replace('__NOUR_MEASUREMENT__', id);
const key = 'nour.web.analytics-consent.v1';

function harness({ saved, section = 'editorial', host = 'nour-quran.com', platform = 'web', blocked = false } = {}) {
  const state = { saved, scripts: [], cookies: [], listeners: {} };
  const button = () => ({ addEventListener(_, fn) { this.click = fn; } });
  const yes = button(), no = button(), status = {};
  const panel = section ? {
    dataset: { nourAnalytics: section },
    querySelector: s => ({'[data-ga-allow]':yes,'[data-ga-reject]':no,'[data-ga-status]':status})[s]
  } : null;
  const document = {
    querySelector: () => panel, createElement: () => ({ dataset: {} }),
    head: { append(element) { state.scripts.push(element); } },
    referrer: 'https://example.com/search?q=private',
    get cookie() { return 'nour_ga4_ga_TEST=x; unrelated=y'; },
    set cookie(v) { state.cookies.push(v); }
  };
  const location = { hostname: host, origin: 'https://' + host, pathname:'/library/tawbah-repair.html' };
  const window = { Capacitor: { getPlatform: () => platform }, dataLayer: ['ads-untouched'],
    addEventListener(evt, fn) { state.listeners[evt] = fn; }};
  const localStorage = { getItem: () => state.saved, setItem(_, value) { if (!blocked) state.saved = value; } };
  vm.runInNewContext(source, { window, localStorage, document, location, URL, encodeURIComponent });
  return { state, yes, no, status, window };
}

test('Nour GA4 does not load or transmit a denied or undecided visit', () => {
  for (const saved of [undefined, 'denied']) {
    const h = harness({ saved });
    assert.equal(h.state.scripts.length, 0);
    assert.equal(h.window['ga-disable-' + id], true);
    assert.equal(h.window.nourAnalyticsLayer, undefined);
    assert.deepEqual(h.window.dataLayer, ['ads-untouched']);
  }
});
test('Nour GA4 sends one page view after consent and leaves AdSense alone', () => {
  const h = harness();
  h.yes.click(); h.yes.click();
  assert.equal(h.state.scripts.length, 1);
  assert.equal(h.state.scripts[0].src, 'https://www.googletagmanager.com/gtag/js?id=' + id + '&l=nourAnalyticsLayer');
  const queued = Array.from(h.window.nourAnalyticsLayer, call => Array.from(call));
  assert.equal(queued.filter(call => call[0] === 'event').length, 1);
  assert.equal(queued[1][2].allow_google_signals, false);
  assert.equal(queued[1][2].allow_ad_personalization_signals, false);
  assert.equal(queued[2][2].page_referrer, 'https://example.com/');
  assert.equal(queued[2][2].page_location, 'https://nour-quran.com/library/tawbah-repair.html');
  h.no.click();
  assert.equal(h.window['ga-disable-' + id], true);
  assert.equal(h.state.saved, 'denied');
  assert.equal(h.state.cookies.length, 2);
  assert.ok(h.state.cookies.every(c => c.startsWith('nour_ga4_ga_TEST=')));
  assert.deepEqual(h.window.dataLayer, ['ads-untouched']);
});
test('Privacy settings, previews, Android, no-scope and blocked storage never measure a visit', () => {
  for (const opt of [{section:'settings',saved:'granted'}, {host:'preview.vercel.app',saved:'granted'}, {platform:'android',saved:'granted'}, {section:null,saved:'granted'}, {blocked:true}]) {
    const h = harness(opt); h.yes.click?.();
    assert.equal(h.state.scripts.length, 0);
  }
});
test('Withdrawing in another tab disables already enabled analytics', () => {
  const h = harness({ saved: 'granted' });
  assert.equal(h.state.scripts.length, 1);
  h.state.saved = 'denied'; h.state.listeners.storage({ key });
  assert.equal(h.window['ga-disable-' + id], true);
});
