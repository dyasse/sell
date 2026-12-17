const test = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, copyFile, readFile, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');

async function withWebAssets(fn) {
  const path = await mkdtemp(join(tmpdir(), 'nour-privacy-'));
  try {
    for (const file of ['salat.html', 'salat.js', 'contact.html', 'privacy-policy.html', 'sw.js']) {
      await copyFile(join(__dirname, '..', file), join(path, file));
    }
    const { enhanceWebPrivacy } = await import('../scripts/enhance-web-privacy.mjs');
    await enhanceWebPrivacy(path);
    await fn((file) => readFile(join(path, file), 'utf8'));
  } finally {
    await rm(path, { recursive: true, force: true });
  }
}

test('Web prayer page requests no position on load and no API on denial', () => withWebAssets(async (read) => {
  const callbacks = {}, nodes = new Map(), requests = [];
  let locationCalls = 0;
  const node = (id) => {
    if (!nodes.has(id)) nodes.set(id, { addEventListener: (_, fn) => { callbacks[id] = fn; } });
    return nodes.get(id);
  };
  const document = { getElementById: node, addEventListener: (name, fn) => { callbacks[name] = fn; } };
  const navigator = { geolocation: { getCurrentPosition: (_success, error) => { locationCalls++; error({code: 1}); } } };
  runInNewContext(await read('salat.js'), {window: {}, document, navigator, console: {error() {}}, fetch: (...args) => requests.push(args)});
  callbacks.DOMContentLoaded();
  assert.equal(locationCalls, 0);
  assert.equal(requests.length, 0);
  callbacks.refreshLocationBtn();
  assert.equal(locationCalls, 1);
  assert.equal(requests.length, 0);
  assert.match(node('locationText').textContent, /لم يُسمح/);
  assert.match(await read('salat.html'), /salat\.js\?v=location-choice-1/);
  assert.match(await read('sw.js'), /salat\.js\?v=location-choice-1/);
}));

test('Contact creates a local draft, validates lengths, does not request email, and sends nothing', () => withWebAssets(async (read) => {
  const html = await read('contact.html');
  assert.doesNotMatch(html, /id="contactEmail"/);
  assert.match(html, /لا تُرسل الرسالة من هذه الصفحة/);
  const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((s) => s.includes('contactFormStatus'));
  const window = {location: {href: ''}};
  const status = {};
  const name = {value: ' '};
  const message = {value: 'رسالة تجريبية لا تُرسل'};
  let submit;
  const elements = {
    contactForm: { addEventListener: (_, fn) => {submit = fn;} },
    contactFormStatus: status, contactName: name, contactMessage: message, contactSubject: { value: 'bug' }
  };
  runInNewContext(script, {window, document: {getElementById: (key) => elements[key]}});
  submit({preventDefault() {}});
  assert.equal(window.location.href, '');
  assert.equal(status.hidden, false);
  name.value = 'مراجع';
  submit({preventDefault() {}});
  const draft = new URL(window.location.href);
  assert.equal(draft.protocol, 'mailto:');
  assert.equal(draft.pathname, 'support@nour-quran.com');
  assert.ok(draft.searchParams.get('body').includes(message.value));
}));
