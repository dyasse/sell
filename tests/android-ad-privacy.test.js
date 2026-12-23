const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const policy = require('../ad-policy.js');
const source = readFileSync(join(__dirname, '../monetization.js'), 'utf8');

async function runPage(path, hasPrivacyEntry) {
  let required = false;
  const calls = { consent: 0, privacy: 0, banner: 0, interstitial: 0, removal: 0 };
  const entry = { classList: { toggle(name, val) { assert.equal(name, 'is-required'); required = val; } }, addEventListener() {} };
  const consent = { privacyOptionsRequirementStatus: 'REQUIRED', canRequestAds: true };
  const admob = {
    async initialize() {},
    async requestConsentInfo() { calls.consent++; return consent; },
    async showPrivacyOptionsForm() { calls.privacy++; },
    async showBanner() { calls.banner++; },
    async prepareInterstitial() { calls.interstitial++; },
    async removeBanner() { calls.removal++; }
  };
  const document = {
    readyState: 'complete',
    querySelector() { return hasPrivacyEntry ? entry : null; },
    querySelectorAll() { return hasPrivacyEntry ? [entry] : []; },
    body: { classList: { remove() {}, add() {} } },
    documentElement: { style: { removeProperty() {}, setProperty() {} } },
    addEventListener() {}
  };
  const window = {
    NourAdPolicy: policy,
    Capacitor: { getPlatform: () => 'android', Plugins: { AdMob: admob, AndroidAdConfig: { async getConfig() { return { bannerAdUnitId: 'test-banner', interstitialAdUnitId: 'test-interstitial', isTesting: true }; } } } },
    location: { pathname: path }, addEventListener() {}
  };
  const values = new Map();
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  vm.runInNewContext(source, { window, document, localStorage: storage, sessionStorage: storage, console });
  await new Promise(setImmediate);
  return { calls, required: () => required, window };
}

test('settings and home refresh privacy options without loading ads', async () => {
  for (const path of ['/settings.html', '/index.html']) {
    const page = await runPage(path, true);
    assert.equal(page.required(), true);
    assert.equal(page.calls.consent, 1);
    assert.equal(await page.window.NourAds.showPrivacyOptions(), true);
    assert.equal(page.calls.privacy, 1);
    assert.equal(page.calls.consent, 2);
    assert.equal(page.calls.banner, 0);
    assert.equal(page.calls.interstitial, 0);
  }
});

test('protected Quran reader removes stale banner without consent or ad requests', async () => {
  const page = await runPage('/details.html', false);
  assert.equal(page.calls.removal, 1);
  assert.equal(page.calls.consent, 0);
  assert.equal(page.calls.banner, 0);
  assert.equal(page.calls.interstitial, 0);
});
