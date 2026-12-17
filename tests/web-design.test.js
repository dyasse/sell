const test = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, writeFile, readFile, rm, mkdir } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

test('web theme is local, keeps named home entry points, and does not mutate nested page SEO, scripts or links', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'nour-design-'));
  t.after(() => rm(directory,{recursive:true,force:true}));
  const head = '<head><link rel="canonical" href="https://nour-quran.com/library/example.html"><link rel="stylesheet" href="../styles.css"><meta name="robots" content="index,follow"><script async src="https://pagead2.googlesyndication.com/ad.js"></script></head>';
  const nested = head + '<body><main><a href="../quran.html">القرآن</a></main></body>';
  await mkdir(join(directory,'library'));
  await writeFile(join(directory,'library/example.html'),nested);
  const original = (await readFile('index.html','utf8')).replace('<section id="bookmarkSection"', '<section class="publisher-content library-home-expansion"><h2 id="publisherContentTitle">Library</h2></section><section id="bookmarkSection"');
  await writeFile(join(directory,'index.html'),original);
  const sw = 'const CACHE_VERSION = "nour-v10";\nconst shell = ["./styles.css", "./"];\nfunction policy() { return fetch("/api", {cache:"no-store"}); }';
  await writeFile(join(directory,'sw.js'),sw);
  const { enhanceWebDesign } = await import('../scripts/enhance-web-design.mjs');
  await enhanceWebDesign(directory);
  const output = await readFile(join(directory,'library/example.html'),'utf8');
  assert.equal(output.replace('  <link rel="stylesheet" href="../nour-atelier-v1.css?v=2" />\n',''),nested);
  const home = await readFile(join(directory,'index.html'),'utf8');
  for (const id of ['installAppBtn','resumeLink','openSettingsBtn','authModal']) {
    assert.equal(home.split('id="' + id + '"').length,2,id);
  }
  assert.match(home, /<h1>نور<\/h1>/);
  const links = source => Array.from(source.matchAll(/href="([^"]*)"/g),m=>m[1]).filter(h=>!h.endsWith('nour-atelier-v1.css?v=2')).sort();
  assert.deepEqual(links(home),links(original));
  assert.ok(home.indexOf('id="bookmarkSection"') < home.indexOf('class="apps-grid"'));
  assert.ok(home.indexOf('class="apps-grid"') < home.indexOf('id="publisherContentTitle"'));
  assert.ok(home.indexOf('class="premium-cta secondary"') < home.indexOf('class="premium-cta primary"'));
  const worker = await readFile(join(directory,'sw.js'),'utf8');
  assert.equal(worker.replace('"nour-v12"','"nour-v10"').replace('\n  "./nour-atelier-v1.css?v=2",',''),sw);
  const css = await readFile(join(directory,'nour-atelier-v1.css'),'utf8');
  assert.doesNotMatch(css,/@import|url\(/i);
  assert.match(css,/@media \(prefers-reduced-motion: reduce\)/);
});

test('night palette foregrounds meet 4.5:1 against the audited dark surfaces', async () => {
  const source = await readFile('scripts/nour-atelier.css', 'utf8');
  const hex = name => source.match(new RegExp('--night-' + name + ': #([0-9a-f]{6});'))[1];
  const lum = name => hex(name).match(/../g).map(x => parseInt(x,16)/255)
    .map(x => x <= .04045 ? x/12.92 : ((x+.055)/1.055)**2.4)
    .reduce((n,x,i) => n+x*[.2126,.7152,.0722][i],0);
  for (const fg of ['text','muted','mint','gold']) for (const bg of ['panel','control','active']) {
    assert.ok((lum(fg)+.05)/(lum(bg)+.05)>=4.5,fg + '/' + bg);
  }
});
