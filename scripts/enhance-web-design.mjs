import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { htmlFiles } from './website-shell.mjs';

export async function enhanceWebDesign(outDir) {
  const assetName = 'nour-atelier-v1.css';
  const assetVersion = '?v=1';
  const css = await readFile(new URL('./nour-atelier.css', import.meta.url), 'utf8');
  await writeFile(join(outDir, assetName), css);
  for (const file of await htmlFiles(outDir)) {
    let html = await readFile(file, 'utf8');
    if (!/<link\b[^>]*href="[^"]*\bstyles\.css"/.test(html)) continue;
    const asset = relative(dirname(file), join(outDir, assetName)).replaceAll('\\', '/') + assetVersion;
    html = html.replace('</head>', '  <link rel="stylesheet" href="' + asset + '" />\n</head>');
    if (file === join(outDir, 'index.html')) {
      const hero = /(<section class="hero-panel spiritual-home-hero">)\s*<div class="spiritual-orbit orbit-one"[^>]*><\/div>\s*<div class="spiritual-orbit orbit-two"[^>]*><\/div>([\s\S]*?)(<div class="home-hero-verse">[\s\S]*?<\/div>)([\s\S]*?)(<\/section>)/;
      if (!hero.test(html)) throw new Error('Nour home hero markup changed');
      html = html.replace(hero, (_, open, copy, verse, actions, end) =>
        open + '\n      <div class="atelier-hero-copy">' + copy + actions + '\n      </div>\n      ' + verse + '\n    ' + end);
      const actions = /(<a class="premium-cta primary"[^>]*>[\s\S]*?<\/a>)\s*(<a class="premium-cta secondary"[^>]*>[\s\S]*?<\/a>)/;
      if (!actions.test(html)) throw new Error('Nour home action markup changed');
      html = html.replace(actions, '$2\n        $1');
      // Amiri's oversized vowel mark bleeds into the overline at hero scale.
      html = html.replace('<h1>نُور</h1>', '<h1>نور</h1>');
      const topbar = /(<nav class="navbar" aria-label="شريط التطبيق">[\s\S]*?<\/nav>)\s*(<nav class="site-primary-nav"[\s\S]*?<\/nav>)/;
      if (!topbar.test(html)) throw new Error('Nour home navigation markup changed');
      html = html.replace(topbar, '<header class="atelier-masthead">$1\n  $2</header>');
      html = html.replace('<span class="brand-title">Nour</span>', '<span class="atelier-brand-mark" aria-hidden="true"></span><span class="brand-title">نور</span>');
      const entry = /<section id="bookmarkSection"[\s\S]*?<\/section>\s*<section class="apps-grid">[\s\S]*?<\/section>/;
      const start = '<section class="publisher-content library-home-expansion"';
      if (!entry.test(html) || !html.includes(start)) throw new Error('Nour home entry markup changed');
      const quickAccess = html.match(entry)[0];
      html = html.replace(entry, '').replace(start, () => quickAccess + '\n    ' + start);
    }
    await writeFile(file, html);
  }
  const sw = join(outDir, 'sw.js');
  const worker = await readFile(sw, 'utf8');
  if (!worker.includes('const CACHE_VERSION = "nour-v10";') || !worker.includes('"./styles.css",')) {
    throw new Error('Nour worker shell markup changed');
  }
  // Cache the stylesheet alongside the previous offline shell; do not alter request policy.
  await writeFile(sw, worker.replace('"nour-v10"', '"nour-v11"')
    .replace('"./styles.css",', '"./styles.css",\n  "./' + assetName + assetVersion + '",'));
}
