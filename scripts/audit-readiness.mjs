import { readFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { SITE_URL, articles, categories } from '../content/library-data.mjs';
import { htmlFiles, primaryPattern, footerPattern } from './website-shell.mjs';

const dist = resolve('dist');
const read = (path) => readFile(join(dist, path), 'utf8');
const legal = ['about.html', 'privacy-policy.html', 'terms.html', 'contact.html'];
const files = new Map(await Promise.all((await htmlFiles(dist)).map(async file => [relative(dist, file), await readFile(file, 'utf8')])));
const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const toFile = (url) => decodeURIComponent(url.pathname).slice(1) || 'index.html';
const noindex = /<meta\b[^>]*name="(?:robots|googlebot)"[^>]*content="[^"]*\bnoindex\b/i;
const getLinks = (html) => [...html.matchAll(/<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)].map((m) => (m[1] ?? m[2]).replaceAll('&amp;', '&'));
const broken = [];
let checked = 0;
const aliases = new Set();
const redirects = new Map(JSON.parse(await readFile('vercel.json', 'utf8')).redirects.map(({source,destination}) => [source, destination]));
const expectedMenu = files.get('index.html').match(primaryPattern)[0];
const expectedFooter = files.get('index.html').match(footerPattern)[0];
const layout = (html, page) => getLinks(html).map((href) => new URL(href, `${SITE_URL}/${page}`).pathname);
const drafts = articles.filter((a) => a.qualityTier !== 'pillar');
const published = articles.filter((a) => a.qualityTier === 'pillar');
const baseline = process.argv[2];
if (baseline) {
  const oldPaths = await htmlFiles(resolve(baseline));
  for (const file of oldPaths) {
    const page = relative(resolve(baseline), file);
    const before = await readFile(file, 'utf8');
    const after = files.get(page);
    assert.ok(after, page + ': existing path removed');
    const canonical = (html) => html.match(/<link\b[^>]*rel="canonical"[^>]*>/i)?.[0];
    assert.equal(canonical(after), canonical(before), page + ': canonical changed');
    assert.equal(noindex.test(after), noindex.test(before), page + ': indexing directive changed');
  }
  console.log(`${oldPaths.length} baseline HTML paths kept with unchanged canonical and indexing directives.`);
}

for (const [page, html] of files) {
  if (page !== 'privacy.html') {
    assert.deepEqual(layout(html.match(primaryPattern)?.[0] || '', page), layout(expectedMenu, 'index.html'), page + ': navigation');
    assert.deepEqual(layout(html.match(footerPattern)?.[0] || '', page), layout(expectedFooter, 'index.html'), page + ': footer');
  }
  for (const href of getLinks(html)) {
    const url = new URL(href, `${SITE_URL}/${page}`);
    if (url.origin !== SITE_URL) continue;
    checked++;
    if (redirects.has(url.pathname)) {
      aliases.add(url.pathname);
      url.pathname = redirects.get(url.pathname);
    }
    const target = toFile(url);
    if (!files.has(target)) {
      try { await readFile(join(dist, target)); } catch { broken.push(`${page} → ${href}`); }
    } else if (url.hash && ![...files.get(target).matchAll(/\bid=["']([^"']+)["']/g)].some((m) => m[1] === decodeURIComponent(url.hash.slice(1)))) {
      broken.push(`${page} → ${href}`);
    }
  }
}
assert.deepEqual([...new Set(broken)].sort(), [], 'Broken internal links');
const adsBytes = await readFile(join(dist, 'ads.txt'));
assert.deepEqual(adsBytes, await readFile('ads.txt'), 'ads.txt must be copied byte for byte');
const publisher = /^google\.com, (pub-\d{16}), DIRECT, f08c47fec0942fa0\n?$/.exec(adsBytes.toString())?.[1];
assert.ok(publisher, 'Invalid ads.txt');
for (const [page, html] of files) {
  for (const m of html.matchAll(/(?:client=|name="google-adsense-account" content=")(ca-pub-\d+)/g)) assert.equal(m[1], 'ca-' + publisher, page);
  if (page === 'index.html' || page.startsWith('library/')) assert.doesNotMatch(html, /خريطة Google|خارج الفهرسة والإعلانات|اجتازت هذه الصفحة بوابة النشر/);
}
const robots = await read('robots.txt');
assert.match(robots, /^Sitemap:\s*https:\/\/nour-quran\.com\/sitemap\.xml$/m);
assert.doesNotMatch(robots, /^(?:User-agent:\s*(?:Mediapartners-Google|Google-Display-Ads-Bot|Google-adstxt)|Disallow:\s*\/(?:ads\.txt)?\s*$)/im);
const maps = locs(await read('sitemap.xml'));
const urls = (await Promise.all(maps.map((url) => read(toFile(new URL(url))).then(locs)))).flat();
assert.equal(new Set(urls).size, urls.length);
for (const url of urls) {
  const path = new URL(url);
  const html = files.get(toFile(path));
  assert.ok(html && path.origin === SITE_URL && !redirects.has(path.pathname), url);
  assert.doesNotMatch(html, noindex, url);
  assert.ok(html.includes(`rel="canonical" href="${url}"`), url);
}
for (const page of legal) {
  assert.ok(urls.includes(`${SITE_URL}/${page}`), page);
  assert.match(files.get(page), /<title>[^<]+<\/title>/);
  assert.match(files.get(page), /<meta name="description" content="[^"]+"/);
}
for (const page of ['index.html', 'articles.html', 'sitemap.html', 'corrections.html', ...categories.map(({slug}) => `library/${slug}.html`)]) {
  const html = files.get(page);
  for (const {slug} of drafts) assert.ok(!getLinks(html).some((href) => href.endsWith(`/${slug}.html`) || href === `${slug}.html`), page);
}
for (const {slug} of drafts) {
  const html = files.get(`library/${slug}.html`);
  assert.match(html, noindex);
  assert.doesNotMatch(html, /adsbygoogle\.js/);
}
for (const page of ['index.html', 'articles.html', 'sitemap.html', 'corrections.html']) {
  assert.match(files.get(page), new RegExp(`${published.length}(?:</dt><dd>| )(?:(?:مقالاً|ملفاً) معمّقاً)`), page);
}
for (const {slug} of published) {
  const page = files.get(`library/${slug}.html`);
  const summary = page.match(/id="summary"[\s\S]*?<\/section>/)?.[0];
  assert.match(summary, /<p>[^<]{40,}<\/p>/, slug);
  assert.doesNotMatch(summary, /<li>/, slug);
}
console.log(`${files.size} HTML files, ${checked} internal links, zero broken, ${aliases.size} redirect aliases, ${urls.length} sitemap URLs, ${published.length} published articles, ${drafts.length} noindex legacy pages.`);
