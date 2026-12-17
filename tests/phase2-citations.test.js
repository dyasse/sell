const test = require('node:test');
const assert = require('node:assert/strict');
const { copyFile, mkdtemp, readFile, rm } = require('node:fs/promises');
const { join } = require('node:path');
const { tmpdir } = require('node:os');

test('Phase 2 covers twenty published articles while leaving the rest outside this review', async () => {
  const { articles, sources } = await import('../content/library-data.mjs');
  const { exactVerse, phase2Articles, phase2Sources } = await import('../content/phase2-citations.mjs');
  assert.equal(Object.keys(phase2Articles).length, 20);
  const reviewed = articles.filter((a) => a.claimCitationsReviewed);
  assert.equal(reviewed.length, 20);
  for (const a of reviewed) {
    assert.equal(a.qualityTier, 'pillar');
    assert.equal(a.sections.length, 9);
    let grounded = 0;
    for (const [, paragraph, ref, kind] of a.sections) {
      assert.ok(paragraph.length >= 100);
      if (ref === null) assert.equal(kind, 'editorial');
      else {
        grounded++;
        assert.equal(kind, null);
        assert.ok(exactVerse.test(ref) || (a.sourceKeys.includes(ref) && sources[ref].url.startsWith('https://')));
      }
    }
    assert.ok(grounded >= 1, a.slug + ': NOT enough direct evidence');
  }
  const used = new Set(reviewed.flatMap((a) => a.sections.map((row) => row[2])));
  for (const key of Object.keys(phase2Sources)) assert.ok(used.has(key), key + ': unused new source');
});

test('Generated Phase 2 pages separate every editorial passage and exact citation', async () => {
  const { articles } = await import('../content/library-data.mjs');
  const { generateLibrary } = await import('../scripts/generate-library.mjs');
  const dir = await mkdtemp(join(tmpdir(), 'nour-phase2-'));
  try {
    await copyFile(join(__dirname, "..", "index.html"), join(dir, "index.html"));
    await generateLibrary(dir);
    for (const a of articles.filter((a) => a.claimCitationsReviewed)) {
      const html = await readFile(join(dir, 'library', a.slug + '.html'), 'utf8');
      const sections = [...html.matchAll(/<section id="section-(\d+)">([\s\S]*?)<\/section>/g)];
      assert.equal(sections.length, 9);
      for (const [, index, section] of sections) {
        const ref = a.sections[Number(index) - 1][2];
        assert.equal(section.includes('class="editorial-note"'), ref === null);
        assert.equal(section.includes('class="inline-citation"'), ref !== null);
        if (ref?.includes('/')) {
          assert.ok(section.includes('href="https://quran.com/' + ref + '"'));
          assert.ok(html.includes('"https://quran.com/' + ref + '"'));
        } else if (ref) {
          assert.ok(section.includes('href="#ref-' + ref + '"'));
          assert.ok(html.includes('id="ref-' + ref + '"'));
        }
      }
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
