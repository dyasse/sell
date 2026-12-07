import { readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';

const primary = [
  ['', 'الرئيسية'], ['quran.html', 'القرآن الكريم'], ['adhkar.html', 'الأذكار'],
  ['duas.html', 'الأدعية'], ['journey.html', 'مسارات نور'],
  ['articles.html', 'الموسوعة'], ['app.html', 'تطبيق Android']
];
const legal = [
  ['about.html', 'من نحن'], ['editorial-policy.html', 'سياسة التحرير'],
  ['sources.html', 'المراجع والمنهجية'], ['corrections.html', 'سجل التصحيحات'],
  ['contact.html', 'تواصل معنا'], ['privacy-policy.html', 'سياسة الخصوصية'],
  ['terms.html', 'الشروط والأحكام'], ['sitemap.html', 'خريطة الموقع'],
  ['support.html', 'دعم المشروع'], ['app.html', 'تطبيق Android']
];

export const primaryPattern = /<nav\b[^>]*class="[^"]*\bsite-primary-nav\b[^"]*"[^>]*>[\s\S]*?<\/nav>/i;
export const footerPattern = /<footer\b[^>]*class="[^"]*\bbottom-meta-nav\b[^"]*"[^>]*>[\s\S]*?<\/footer>/i;

export async function htmlFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  return (await Promise.all(entries.map((entry) => entry.isDirectory()
    ? htmlFiles(join(dir, entry.name))
    : entry.name.endsWith('.html') ? [join(dir, entry.name)] : []))).flat();
}

export async function applyWebsiteShell(outDir) {
  for (const file of await htmlFiles(outDir)) {
    const page = relative(outDir, file);
    if (page === 'privacy.html') continue; // Existing permanent redirect.
    const prefix = relative(dirname(file), outDir) || '.';
    const current = page === 'index.html' ? '' : page;
    const render = (links) => links.map(([path, label]) =>
      `<a href="${prefix}/${path}"${path === current ? ' aria-current="page"' : ''}>${label}</a>`).join('\n    ');
    const nav = `<nav class="site-primary-nav" aria-label="التنقل الرئيسي">\n    ${render(primary)}\n  </nav>`;
    const footer = `<footer class="bottom-meta-nav" aria-label="روابط الموقع والسياسات">\n    ${render(legal)}\n  </footer>`;
    let html = await readFile(file, 'utf8');
    if (page === 'about.html') html = html.replace(/<p>منذ 3 أكتوبر 2026[\s\S]*?<\/p>/, '<p>يتولى فريق تحرير نور مقارنة الشرح بالمصادر المذكورة ومتابعة بلاغات التصحيح. كل مقال يبيّن مستوى مراجعته، ولا ننسب مراجعة علمية متخصصة إلى جهة لم تشارك فيها.</p>');
    html = primaryPattern.test(html) ? html.replace(primaryPattern, nav) : html.replace(/<body\b[^>]*>/i, '$&\n  ' + nav);
    html = footerPattern.test(html) ? html.replace(footerPattern, footer) : html.replace(/<\/body>/i, footer + '\n</body>');
    if (page === 'index.html') {
      html = html.replace(/<section class="home-footer-card android-only"[\s\S]*?<\/section>/, '');
      html = html.replace('id="authModal"', 'id="authModal" data-nosnippet');
      html = html.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/g, (all, start, json, end) => {
        const schema = JSON.parse(json);
        const organization = schema['@graph']?.find((entity) => entity['@type'] === 'Organization');
        if (!organization) return all;
        const application = 'https://play.google.com/store/apps/details?id=com.nour.el.quran';
        organization.sameAs = [...new Set([...(organization.sameAs || []), application])];
        return start + JSON.stringify(schema).replaceAll('<', '\\u003c') + end;
      });
    }
    await writeFile(file, html);
  }
}
