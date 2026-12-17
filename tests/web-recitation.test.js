const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const { join } = require('node:path');

function element() {
  const el = new EventTarget();
  el.setAttribute = () => {};
  el.querySelector = () => ({});
  el.parentElement = { appendChild() {} };
  return el;
}

function fixture(playable = () => true) {
  const window = new EventTarget();
  runInNewContext(readFileSync(join(__dirname, '../scripts/web-recitation.js'), 'utf8'), {
    window, AbortController, DOMException, setTimeout, clearTimeout, MediaMetadata: class {
      constructor(data) { Object.assign(this, data); }
    }
  });
  const ui = Object.fromEntries(['audioTrackTitle', 'audioTimeLabel', 'audioPlayPauseBtn',
    'audioSeek', 'audioVolume'].map((id) => [id, element()]));
  const state = new Map();
  const mediaSession = {};
  const audio = new EventTarget();
  Object.assign(audio, {
    paused: true, volume: 1, currentTime: 0, duration: 30, attempted: [],
    async play() {
      this.attempted.push(this.src);
      if (!(await playable(this.src))) throw new Error('simulated media failure');
      this.paused = false;
      this.dispatchEvent(new Event('play'));
    },
    pause() { this.paused = true; this.dispatchEvent(new Event('pause')); },
    load() {}, removeAttribute() { this.src = ''; }
  });
  const controller = window.NourWebRecitation.bind({wrapper: {}, audio}, String, {
    doc: {getElementById: (id) => ui[id], createElement: element, body: {classList: {toggle() {}}}},
    nav: {mediaSession}, storage: {
      setItem(key, value) { state.set(key, value); },
      getItem(key) { return state.get(key) ?? null; },
      removeItem(key) { state.delete(key); }
    }
  });
  return { api: window.NourWebRecitation, controller, mediaSession, audio };
}

test('The verified MP3Quran catalog covers 114 chapters and avoids unnamed or guessed Kandari URLs', () => {
  const { api } = fixture();
  let count = 0;
  for (let i = 1; i <= 114; i++) {
    const sources = api.candidates(i);
    assert.equal(sources.at(-1).id, 'mishary-alafasy');
    assert.ok(sources.every(({url}) => url.startsWith('https://cdn.mp3quran.net/audio/')));
    if (sources.length === 2) count++;
  }
  assert.equal(count, 77);
  assert.equal(api.candidates(3).length, 1);
  assert.equal(api.candidates(65).length, 1);
  assert.equal(api.candidates(500).length, 0);
});

test('Actual successful playback determines the title, media session and source', async () => {
  const f = fixture((u) => !u.includes('fahad-kandari'));
  assert.equal(await f.controller.setTrack({surahId: 1, surahName: 'الفاتحة'}), true);
  assert.equal(f.audio.attempted.length, 2);
  assert.match(f.audio.attempted[0], /fahad-kandari\/r1\/001/);
  assert.match(f.controller.getState().audioUrl, /mishary-alafasy\/r1\/001/);
  assert.equal(f.controller.getState().audioTitle, 'الفاتحة • مشاري العفاسي');
  assert.equal(f.mediaSession.metadata.artist, 'مشاري العفاسي');
  assert.equal(await f.controller.setTrack({surahId: 1, surahName: 'الفاتحة'}), true);
  assert.equal(f.audio.paused, true);
});

test('Exhausted streams never advertise a reciter or stale audio', async () => {
  const f = fixture(() => false);
  assert.equal(await f.controller.setTrack({surahId: 1, surahName: 'الفاتحة'}), false);
  assert.equal(f.controller.getState().reciterId, null);
  assert.equal(f.controller.getState().audioUrl, '');
  assert.equal(f.mediaSession.metadata, null);
  assert.equal(f.audio.src, '');
});

test('Switching surahs invalidates earlier requests and never lets an obsolete fallback overwrite the new title', async () => {
  let release;
  const f = fixture((u) => u.includes('001.mp3') ? new Promise((res) => { release = res; }) : true);
  const obsolete = f.controller.setTrack({surahId: 1, surahName: 'الفاتحة'});
  assert.equal(await f.controller.setTrack({surahId: 3, surahName: 'آل عمران'}), true);
  release(false);
  assert.equal(await obsolete, false);
  assert.equal(f.controller.getState().trackId, 3);
  assert.equal(f.controller.getState().audioTitle, 'آل عمران • مشاري العفاسي');
  assert.equal(f.audio.attempted.length, 2);
});

test('The web build exposes the playback buttons without adding ads to the reader', async () => {
  const { mkdtemp, copyFile, readFile, writeFile, rm } = require('node:fs/promises');
  const { tmpdir } = require('node:os');
  const dir = await mkdtemp(join(tmpdir(), 'nour-recitation-'));
  try {
    const names = ['app-shell.js', 'quran.js', 'details.js', 'quran.html', 'details.html', 'sw.js'];
    await Promise.all(names.map((name) => copyFile(join(__dirname, '..', name), join(dir, name))));
    // The website privacy transform versions the worker before the recitation transform.
    const sw = join(dir, 'sw.js');
    await writeFile(sw, (await readFile(sw, 'utf8')).replace('nour-v7', 'nour-v8'));
    const { enhanceWebRecitation } = await import('../scripts/enhance-web-recitation.mjs');
    await enhanceWebRecitation(dir);
    const read = (name) => readFile(join(dir, name), 'utf8');
    const [list, quran, reader, shell, worker] = await Promise.all(
      ['quran.js', 'quran.html', 'details.html', 'app-shell.js', 'sw.js'].map(read)
    );
    assert.match(list, /class="listen-btn" type="button"/);
    assert.doesNotMatch(list, /listen-btn android-only/);
    assert.match(reader, /class="surah-audio-cta"/);
    assert.doesNotMatch(reader, /surah-audio-cta android-only/);
    assert.doesNotMatch(quran + reader + shell, /adsbygoogle\.js/);
    assert.doesNotMatch(shell, /quranicaudio\.com|\/fhd\/|Alafasy_128kbps/);
    assert.match(quran, /app-shell\.js\?v=recitation-1/);
    assert.match(worker, /\.\/app-shell\.js\?v=recitation-1/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
