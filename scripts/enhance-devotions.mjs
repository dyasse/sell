import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { adhkarSources, duaSources } from '../content/devotion-sources.mjs';

export const devotionAssetVersion = 'devotions-1';

function replaceOnce(value, from, to, file) {
  const index = value.indexOf(from);
  if (index === -1 || value.indexOf(from, index + from.length) !== -1) {
    throw new Error(`${file}: expected one devotion build anchor: ${from}`);
  }
  return value.slice(0, index) + to + value.slice(index + from.length);
}

const sourceMarkup = (item) => '<a href="${escapeHtml(' + item + '.url)}" rel="external">${escapeHtml(' + item + '.source)}</a>'
  + '${' + item + '.grade ? " · " + escapeHtml(' + item + '.grade) : ""}'
  + '${' + item + '.note ? "<br>" + escapeHtml(' + item + '.note) : ""}';

export async function enhanceDevotions(outDir) {
  const patch = async (file, transform) => {
    const path = join(outDir, file);
    await writeFile(path, transform(await readFile(path, 'utf8')));
  };

  await patch('duas.js', (original) => {
    let index = 0;
    let js = original.replace(/^    source: ".*",$/gm, () => {
      const ref = duaSources[index++];
      if (!ref) throw new Error('Unexpected extra dua card');
      return Object.entries({ source: ref.label, url: ref.url, grade: ref.grade, note: ref.note })
        .filter(([, value]) => value)
        .map(([key, value]) => `    ${key}: ${JSON.stringify(value)},`).join('\n');
    });
    if (index !== duaSources.length) throw new Error('Missing dua cards');
    for (const [from, to] of [
      ['<div class="dua-source">${escapeHtml(dua.source)}</div>', `<div class="dua-source">${sourceMarkup('dua')}</div>`],
      ['  try {\n    if (navigator.share)', '  const shareText = [dua.text, dua.source, dua.url].join("\\n");\n  try {\n    if (navigator.share)'],
      ['title: "دعاء من تطبيق نور",\n        text: dua.text,', 'title: "دعاء من نور القرآن",\n        text: shareText,'],
      ['navigator.clipboard.writeText(dua.text)', 'navigator.clipboard.writeText(shareText)'],
    ]) js = replaceOnce(js, from, to, 'duas.js');
    return js;
  });

  await patch('adhkar.json', (original) => {
    const data = JSON.parse(original);
    if (Object.keys(data).length !== Object.keys(adhkarSources).length) {
      throw new Error('Adhkar category count changed');
    }
    for (const [key, section] of Object.entries(data)) {
      const refs = adhkarSources[key];
      if (!refs || section.items.length !== Object.keys(refs).length) {
        throw new Error(`Adhkar references do not match category: ${key}`);
      }
      if (new Set(section.items.map(({ id }) => id)).size !== section.items.length) {
        throw new Error(`Adhkar ID collision: ${key}`);
      }
      section.items = section.items.map((item) => {
        const ref = refs[item.id];
        if (!ref) throw new Error(`Missing adhkar reference: ${key}/${item.id}`);
        return {
          ...item,
          text: ref.text ?? item.text,
          repeat: ref.repeat ?? item.repeat,
          source: ref.label, url: ref.url, grade: ref.grade || undefined,
          note: ref.note, mode: ref.mode,
          legacyText: ref.equivalent ? item.text : undefined,
        };
      });
    }
    return JSON.stringify(data, null, 2) + '\n';
  });

  await patch('adhkar.js', (original) => {
    let js = original;
    for (const [from, to] of [
      ['function isFavorite(text) {\n  return getFavorites().some((item) => item.text === text);\n}',
        'function matchesZekr(saved, item) {\n  return saved.text === item.text || (item.legacyText && saved.text === item.legacyText);\n}'],
      ['favorites.some((fav) => fav.text === item.text)', 'favorites.some((fav) => matchesZekr(fav, item))'],
      ['favorites.filter((fav) => fav.text !== item.text)', 'favorites.filter((fav) => !matchesZekr(fav, item))'],
      ['const fav = isFavorite(item.text);', `const fav = getFavorites().some((saved) => matchesZekr(saved, item));
      const countNote = item.mode === "prescribed"
        ? "العدد وارد في الرواية."
        : item.mode === "sequence" ? "" : "العداد للتيسير، لا لتحديد عددٍ شرعي.";`],
      ['<div class="zekr-text">${escapeHtml(item.text)}</div>',
        `<div class="zekr-text">\${escapeHtml(item.text)}</div>
          <p class="dua-source">${sourceMarkup('item')}\${countNote ? "<br>" + countNote : ""}</p>`],
      ['تسبيحة مكتملة', '${item.mode === "sequence" ? "أتممت المجموعة" : "قرأت الذكر"}'],
      ['fetch("adhkar.json")', `fetch("adhkar.json?v=${devotionAssetVersion}")`],
    ]) js = replaceOnce(js, from, to, 'adhkar.js');
    return js;
  });

  for (const [page, asset] of [
    ['duas.html', 'duas.js'], ['adhkar.html', 'adhkar.js'], ['adhkar-details.html', 'adhkar.js'],
  ]) {
    await patch(page, (html) => replaceOnce(html, `src="${asset}"`, `src="${asset}?v=${devotionAssetVersion}"`, page));
  }
}
