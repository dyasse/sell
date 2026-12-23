const test = require('node:test');
const assert = require('node:assert/strict');
const { readFile, stat } = require('node:fs/promises');
const { join } = require('node:path');
const { spawnSync } = require('node:child_process');

const rootDir = join(__dirname, '..');

test('religious library has a substantial, uniquely addressed catalog', async () => {
  const { articles, categories } = await import('../content/library-data.mjs');
  const slugs = articles.map((article) => article.slug);

  assert.ok(articles.length >= 50, 'expected at least 50 original foundation articles');
  assert.equal(new Set(slugs).size, slugs.length, 'article slugs must be unique');
  assert.ok(categories.length >= 4);
  assert.ok(categories.every((category) =>
    articles.filter((article) => article.category === category.slug).length >= 5));
});

test('every article declares Quran locations, references, review date, and substantive sections', async () => {
  const { articles, sources } = await import('../content/library-data.mjs');

  for (const article of articles) {
    assert.ok(article.description.length >= 70, `${article.slug}: description is too short`);
    assert.ok(article.quranRefs.length >= 1, `${article.slug}: missing Quran reference`);
    assert.ok(article.sections.length >= 3, `${article.slug}: missing sections`);
    assert.ok(article.sections.every(([heading, paragraph]) =>
      heading.length >= 8 && paragraph.length >= 100), `${article.slug}: thin section`);
    assert.ok(article.sourceKeys.length >= 2, `${article.slug}: not enough sources`);
    assert.ok(article.sourceKeys.every((key) => sources[key]?.url.startsWith('https://')),
      `${article.slug}: invalid source`);
    assert.match(article.reviewedAt, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(article.publishedAt, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(article.reviewLevel, /لا تُعد مراجعة شرعية متخصصة/);
    assert.ok(['pillar', 'brief'].includes(article.qualityTier));
    if (article.qualityTier === 'pillar') {
      assert.ok(article.sections.length >= 9, `${article.slug}: pillar is not deep enough`);
    }
    if (article.category === 'prophetic-hadith') {
      assert.ok(article.hadithRefs?.length >= 1, `${article.slug}: missing hadith reference`);
      assert.ok(article.hadithRefs.every((reference) =>
        reference.text.length >= 20 &&
        reference.narrator.includes('رضي الله عنه') &&
        /صحيح/.test(reference.grade) &&
        /^https:\/\/hadeethenc\.com\/ar\/browse\/hadith\/\d+$/.test(reference.url)
      ), `${article.slug}: hadith text, narrator, grade, or source is not verifiable`);
    }
  }
});

test('the 200-topic roadmap stays private until every topic passes the publication gate', async () => {
  const { editorialRoadmap, publicationGate } = await import('../content/editorial-roadmap.mjs');
  const ids = editorialRoadmap.map((topic) => topic.id);

  assert.equal(editorialRoadmap.length, 200);
  assert.equal(new Set(ids).size, ids.length, 'roadmap IDs must be unique');
  assert.ok(editorialRoadmap.every((topic) => topic.status === 'planned' && topic.indexable === false));
  assert.ok(publicationGate.length >= 7);
});

test('website build generates discoverable pages, structured data, and a complete sitemap', async () => {
  const result = spawnSync(process.execPath, ['scripts/build-web.mjs'], {
    cwd: rootDir,
    encoding: 'utf8'
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);

  const { articles, categories } = await import('../content/library-data.mjs');
  const pillar = articles.find((article) => article.qualityTier === 'pillar');
  const drafts = articles.filter((article) => article.qualityTier === 'brief');
  const samplePath = join(rootDir, 'dist', 'library', `${pillar.slug}.html`);
  const sample = await readFile(samplePath, 'utf8');
  const sitemap = await readFile(join(rootDir, 'dist', 'sitemap.xml'), 'utf8');
  const encyclopediaSitemap = await readFile(join(rootDir, 'dist', 'sitemaps', 'encyclopedia.xml'), 'utf8');
  const coreSitemap = await readFile(join(rootDir, 'dist', 'sitemaps', 'core.xml'), 'utf8');
  const index = await readFile(join(rootDir, 'dist', 'articles.html'), 'utf8');
  const home = await readFile(join(rootDir, 'dist', 'index.html'), 'utf8');
  const ramadanHub = await readFile(join(rootDir, 'dist', 'library', 'ramadan.html'), 'utf8');
  const ramadan = articles.filter(({category}) => category === 'ramadan');
  assert.equal(ramadan.length, 6);
  for (const page of [home, index, encyclopediaSitemap]) {
    assert.ok(page.includes('library/ramadan.html'));
  }
  for (const {slug, sections, sourceKeys} of ramadan) {
    assert.ok(ramadanHub.includes(`href="../library/${slug}.html"`));
    assert.ok(encyclopediaSitemap.includes(`/library/${slug}.html`));
    assert.ok(sections.every(([, , citation]) => (!citation && slug === 'ramadan-duas') || /^\d+\/\d+(?:-\d+)?$/.test(citation) || sourceKeys.includes(citation)));
  }
  const ramadanDuas = await readFile(join(rootDir, 'dist', 'library', 'ramadan-duas.html'), 'utf8');
  assert.ok(ramadanDuas.includes('https://sunnah.com/ibnmajah:3850'));
  const author = await readFile(join(rootDir, 'dist', 'authors', 'editorial-team.html'), 'utf8');
  const appPage = await readFile(join(rootDir, 'dist', 'app.html'), 'utf8');
  const quranPage = await readFile(join(rootDir, 'dist', 'quran.html'), 'utf8');
  const guidePage = await readFile(join(rootDir, 'dist', 'guide-dua-etiquette.html'), 'utf8');

  assert.match(sample, /"@type":"Article"/);
  assert.match(sample, /المراجع المستخدمة/);
  assert.match(sample, /اقرأ بعد ذلك/);
  assert.match(sample, /"@type":"FAQPage"/);
  assert.match(sample, /حالة المراجعة بشفافية/);
  for (const article of articles) {
    const html = await readFile(join(rootDir, 'dist', 'library', article.slug + '.html'), 'utf8');
    const segments = [...html.matchAll(/<section id="section-(\d+)">([\s\S]*?)<\/section>/g)];
    assert.equal(segments.length, article.sections.length, article.slug);
    for (const [, number, section] of segments) {
      const explicit = article.sections[Number(number) - 1][2];
      assert.equal(section.includes('class="inline-citation"'), Boolean(explicit), article.slug + ':' + number);
      if (!explicit) continue;
      const href = section.match(/class="inline-citation" href="([^"]+)"/)[1];
      if (/^\d+\/\d+(?:-\d+)?$/.test(explicit)) {
        assert.equal(href, 'https://quran.com/' + explicit);
      } else {
        assert.equal(href, '#ref-' + explicit);
        assert.ok(html.includes('id="ref-' + explicit + '"'));
      }
    }
  }
  assert.match(sample, /فريق تحرير نور/);
  assert.match(index, /data-library-card/);
  assert.match(index, new RegExp(`${articles.filter((article) => article.qualityTier === 'pillar').length}.*مقالاً معمّقاً`, 's'));
  assert.match(home, /library-home-expansion/);
  assert.ok(home.indexOf('library-home-expansion') < home.indexOf('premium-manifesto'), 'show editorial library before companion features');
  assert.match(home, /href="library\.css"/);
  assert.match(author, /لا ندّعي مراجعة شرعية خارجية غير موجودة/);
  assert.match(sitemap, /<sitemapindex/);
  assert.match(coreSitemap, /https:\/\/nour-quran\.com\/app\.html/);
  assert.match(coreSitemap, /https:\/\/nour-quran\.com\/app\.html<\/loc><lastmod>2026-10-14<\/lastmod>/);
  assert.match(appPage, /"@type":"SoftwareApplication"/);
  assert.match(appPage, /"@type":"BreadcrumbList"/);
  assert.match(appPage, /https:\/\/nour-quran\.com\/assets\/images\/nour-logo\.png/);
  assert.match(appPage, /com\.nour\.el\.quran/);
  assert.match(quranPage, /<title>فهرس سور القرآن الكريم والبحث في السور \| نور<\/title>/);
  assert.match(quranPage, /"@type":"CollectionPage"/);
  assert.match(quranPage, /"@type":"BreadcrumbList"/);
  assert.match(guidePage, /"@type":"Article"/);
  assert.match(guidePage, /"dateModified":"2026-10-14"/);
  assert.match(guidePage, /property="article:published_time"/);

  const hadithArticle = articles.find((article) => article.category === 'prophetic-hadith');
  const hadithPage = await readFile(join(rootDir, 'dist', 'library', `${hadithArticle.slug}.html`), 'utf8');
  assert.match(hadithPage, /نص الحديث وتخريجه/);
  assert.match(hadithPage, /hadeethenc\.com\/ar\/browse\/hadith\/\d+/);
  assert.match(hadithPage, /الدرجة والمصدر/);
  assert.match(hadithPage, /المصدر: HadeethEnc\.com/);
  assert.doesNotMatch(hadithPage, /adsbygoogle\.js/);
  assert.doesNotMatch(hadithPage, /<blockquote><p>/);
  const catalogs = [index, home, encyclopediaSitemap, await readFile(join(rootDir, 'dist', 'feed.xml'), 'utf8'), ...await Promise.all(categories.map(({ slug }) => readFile(join(rootDir, 'dist', 'library', `${slug}.html`), 'utf8')))];
  for (const draft of drafts) {
    const legacy = await readFile(join(rootDir, 'dist', 'library', `${draft.slug}.html`), 'utf8');
    assert.match(legacy, /name="robots" content="noindex,follow"/);
    assert.doesNotMatch(legacy, /pagead2\.googlesyndication\.com/);
    assert.ok(catalogs.every((html) => !html.includes(`/library/${draft.slug}.html`) && !html.includes(`href="${draft.slug}.html`)));
  }
  assert.ok(catalogs.every((html) => !/قيد التوسعة|مفهرس|بوابة النشر|مسار التطوير/.test(html)));

  const visibleText = sample
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[^;]+;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  assert.ok(visibleText.split(/\s+/).length >= 800, 'generated pillar is still too thin');

  for (const article of articles) {
    if (article.qualityTier === 'pillar') {
      assert.match(encyclopediaSitemap, new RegExp(`/library/${article.slug}\\.html`));
    } else {
      assert.doesNotMatch(encyclopediaSitemap, new RegExp(`/library/${article.slug}\\.html`));
    }
    if (article.qualityTier === 'pillar') await stat(join(rootDir, 'dist', 'library', `${article.slug}.html`));
  }
  for (const category of categories) {
    assert.match(encyclopediaSitemap, new RegExp(`/library/${category.slug}\\.html`));
  }
});

test('website build connects AdSense only to approved editorial surfaces', async () => {
  const result = spawnSync(process.execPath, ['scripts/build-web.mjs'], {
    cwd: rootDir,
    encoding: 'utf8'
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);

  const accountMeta = /name="google-adsense-account" content="ca-pub-2350255696934759"/;
  const adsenseScript = /pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js\?client=ca-pub-2350255696934759/;
  const { articles, categories } = await import('../content/library-data.mjs');
  const monetized = [
    'guide-dua-etiquette.html',
    'guide-adhkar-meaning.html',
    'guide-contemplating-creation.html',
    'guide-gratitude.html',
    'guide-daily-quran.html',
    'guide-prayer-times.html',
    'guide-privacy-offline.html',
    ...articles.filter(({ qualityTier, hadithRefs }) => qualityTier === 'pillar' && !hadithRefs?.length).map(({ slug }) => `library/${slug}.html`)
  ];
  const protectedPages = [
    ...articles.filter(a => a.hadithRefs?.length).map(a => `library/${a.slug}.html`),
    'index.html',
    'articles.html',
    'journey.html',
    ...categories.map(({ slug }) => `library/${slug}.html`),
    'quran.html',
    'adhkar.html',
    'duas.html',
    'salat.html',
    'privacy-policy.html',
    'terms.html'
  ];

  for (const file of monetized) {
    const html = await readFile(join(rootDir, 'dist', file), 'utf8');
    assert.match(html, accountMeta, `${file}: missing AdSense account meta`);
    assert.match(html, adsenseScript, `${file}: missing AdSense loader`);
  }

  for (const file of protectedPages) {
    const html = await readFile(join(rootDir, 'dist', file), 'utf8');
    assert.match(html, accountMeta, `${file}: missing ownership meta`);
    assert.doesNotMatch(html, adsenseScript, `${file}: must remain ad-free`);
  }

  const { readdir } = await import('node:fs/promises');
  const dist = join(rootDir, 'dist');
  const filesWithLoader = [];
  for (const file of (await readdir(dist, { recursive: true })).filter((entry) => entry.endsWith('.html'))) {
    const html = await readFile(join(dist, file), 'utf8');
    if (adsenseScript.test(html)) filesWithLoader.push(file.split(require('node:path').sep).join('/'));
  }
  assert.deepEqual(filesWithLoader.sort(), [...monetized].sort());

  assert.equal((await readFile(join(rootDir, 'dist', 'ads.txt'), 'utf8')).trim(),
    'google.com, pub-2350255696934759, DIRECT, f08c47fec0942fa0');
});

test('Android web build keeps the original compact library and excludes generated website pages', async () => {
  const result = spawnSync(process.execPath, ['scripts/build-web.mjs', '--android'], {
    cwd: rootDir,
    encoding: 'utf8'
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);

  const androidLibrary = await readFile(join(rootDir, 'dist', 'articles.html'), 'utf8');
  const androidQuran = await readFile(join(rootDir, 'dist', 'quran.html'), 'utf8');
  const nativeRuntime = /<script src="ad-policy\.js"><\/script>\s*<script src="monetization\.js"><\/script>/;

  assert.match(androidLibrary, /7<\/strong><span>أدلة أصلية/);
  assert.match(androidLibrary, nativeRuntime);
  assert.match(androidQuran, nativeRuntime);
  assert.doesNotMatch(androidLibrary, /pagead2\.googlesyndication\.com/);
  assert.doesNotMatch(androidQuran, /pagead2\.googlesyndication\.com/);
  const androidReader = await readFile(join(rootDir, 'dist', 'details.html'), 'utf8');
  const androidReaderJS = await readFile(join(rootDir, 'dist', 'details.js'), 'utf8');
  assert.match(androidReader, /المصدر: QuranEnc\.com/);
  assert.match(androidReader, /id="tVersion"/);
  assert.doesNotMatch(androidReader, /adsbygoogle\.js/);
  assert.match(androidReaderJS, /quranenc\.com\/api\/v1\/translation\/aya\/arabic_moyassar/);
  assert.doesNotMatch(androidReaderJS, /translations\/list/);
  assert.match(androidReaderJS, /V1\.0\.1/);
  assert.match(androidReader, /آخر إصدار معلن على صفحة المصدر/);
  assert.doesNotMatch(androidReaderJS, /api\.alquran\.cloud/);
  assert.doesNotMatch(androidQuran, /data-web-seo-content/);
  assert.doesNotMatch(androidQuran, /كيف تستعمل فهرس القرآن من غير أن تفصل الآية عن سياقها/);
  await assert.rejects(stat(join(rootDir, 'dist', 'library', 'quran-stories.html')));
});
