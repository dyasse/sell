const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
const { cp, mkdtemp, readFile, rm } = require('node:fs/promises');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const vm = require('node:vm');

let target;
const read = (file) => readFile(join(target, file), 'utf8');

before(async () => {
  target = await mkdtemp(join(tmpdir(), 'nour-devotions-'));
  await Promise.all(['duas.js', 'duas.html', 'adhkar.js', 'adhkar.html', 'adhkar-details.html', 'adhkar.json'].map(
    (file) => cp(join(__dirname, '..', file), join(target, file))
  ));
  const { enhanceDevotions } = await import('../scripts/enhance-devotions.mjs');
  await enhanceDevotions(target);
});
after(async () => { if (target) await rm(target, { recursive: true, force: true }); });

const sourcePattern = /https:\/\/(?:sunnah|quran)\.com\//;
function makeRuntime() {
  const nodes = {};
  const listeners = [];
  let stored = '[]';
  const context = {
    document: {
      getElementById(id) { return nodes[id] ??= {}; },
      querySelectorAll() { return []; },
      addEventListener(_event, fn) { listeners.push(fn); },
    },
    window: { location: { search: '', origin: 'https://nour-quran.com' } },
    localStorage: {
      getItem() { return stored; },
      setItem(_k, value) { stored = value; },
    },
    navigator: {},
    alert() {},
    console,
    URLSearchParams,
  };
  return { context: vm.createContext(context), nodes, listeners };
}

test('Web dua cards render 8 direct references and share references through both APIs', async () => {
  const { context, nodes, listeners } = makeRuntime();
  vm.runInContext(await read('duas.js'), context);
  listeners[0]();
  const html = nodes.duasContainer.innerHTML;
  assert.equal((html.match(/class="dua-card"/g) ?? []).length, 8);
  assert.equal((html.match(/href="https:\/\/(sunnah|quran)\.com\//g) ?? []).length, 8);
  let copied;
  context.navigator.clipboard = { writeText(text) { copied = text; } };
  await context.shareDuaByIndex(0);
  assert.equal(copied.split('\n')[2], 'https://quran.com/2/201');
  context.navigator.share = ({ text }) => { copied = text; };
  await context.shareDuaByIndex(7);
  assert.equal(copied.split('\n')[2], 'https://sunnah.com/ibnmajah:3850');
  context.toggleFavoriteByIndex(0);
  assert.match(context.localStorage.getItem(), /البقرة، الآية 201/);
});

test('Web adhkar cards render all 19 verified-source links and count guidance', async () => {
  const data = JSON.parse(await read('adhkar.json'));
  assert.equal(Object.values(data).flatMap((category) => category.items).length, 19);
  const { context, nodes, listeners } = makeRuntime();
  context.fetch = async (url) => {
    assert.equal(url, 'adhkar.json?v=devotions-1');
    return { ok: true, json: async () => data };
  };
  vm.runInContext(await read('adhkar.js'), context);
  await listeners[0]();
  assert.match(nodes.adhkarList.innerHTML, /مقتطف من ذكر الصباح/);
  for (const group of Object.values(data)) {
    context.renderAdhkar(group);
    assert.equal((nodes.adhkarList.innerHTML.match(/<a href=/g) ?? []).length, group.items.length);
    for (const item of group.items) {
      assert.match(item.url, sourcePattern);
      assert.ok(nodes.adhkarList.innerHTML.includes(item.url));
    }
  }
  assert.deepEqual(Object.values(data).flatMap((group) => group.items)
    .filter((item) => item.mode === 'prescribed').map((item) => item.repeat), [100, 3, 3]);
  assert.equal(data.sabah.items[3].repeat, 1);
  assert.equal(data.nawm.items[1].repeat, 1);
  assert.equal(data.nawm.items[2].mode, 'sequence');
  assert.match(data.nawm.items[2].text, /33.*33.*34/);
  assert.equal(data.dokhol.items[0].text, 'بسم الله.');
  assert.match(data.dokhol.items[1].note, /ليس حديثًا مرفوعًا/);
  context.renderAdhkar(data.nawm);
  assert.match(nodes.adhkarList.innerHTML, /أتممت المجموعة/);
  context.localStorage.setItem('nour_favorites', JSON.stringify([{ type: 'zekr', text: data.nawm.items[3].legacyText }]));
  context.renderAdhkar(data.nawm);
  assert.equal((nodes.adhkarList.innerHTML.match(/إزالة من المفضلة/g) || []).length, 1);
  context.toggleFavoriteByIndex(3);
  assert.equal(context.localStorage.getItem('nour_favorites'), '[]');
});

test('Web pages consistently request versioned devotion assets', async () => {
  assert.match(await read('duas.html'), /src="duas\.js\?v=devotions-1"/);
  for (const p of ['adhkar.html', 'adhkar-details.html']) {
    assert.match(await read(p), /src="adhkar\.js\?v=devotions-1"/);
  }
});
