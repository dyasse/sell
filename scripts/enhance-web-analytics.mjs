import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

// GA4's web-stream ID is public by design, not an API credential.
const productionStreamId = 'G-G92Q1BWMBT';
const scriptUrl = '/nour-web-analytics.js?v=1';
const googleTag = 'pagead2.googlesyndication.com/pagead/js/adsbygoogle.js';
const controls = (kind, prefix) => `<section class="article-note" id="analytics-preferences" aria-labelledby="analytics-preferences-title" data-nour-analytics="${kind}">
  <h2 id="analytics-preferences-title">قياس الزيارات اختياري</h2>
  <p>نستخدم Google Analytics لفهم قراءة المقالات والأدلة بعد موافقتك فقط. اختيارك لا يغيّر إعدادات الإعلانات. <a href="${prefix}privacy-policy.html#analytics-preferences">سياسة الخصوصية وخيارات القياس</a></p>
  <button type="button" data-ga-allow>السماح بقياس الزيارات</button>
  <button type="button" data-ga-reject>رفض قياس الزيارات</button>
  <p role="status" data-ga-status>قياس الزيارات غير مفعّل.</p>
</section>
<script defer src="${scriptUrl}"></script>`;

export async function enhanceWebAnalytics(out) {
  const measurementId = process.env.GA_MEASUREMENT_ID?.trim() || productionStreamId;
  if (!/^G-[A-Z0-9]{6,20}$/.test(measurementId)) throw new Error('Invalid web measurement ID.');
  const client = await readFile(new URL('./nour-analytics.client.js', import.meta.url), 'utf8');
  await writeFile(join(out, 'nour-web-analytics.js'), client.replace('__NOUR_MEASUREMENT__', measurementId));

  const shellPath = join(out, 'app-shell.js');
  const oldShell = await readFile(shellPath, 'utf8');
  const shell = oldShell.replace(/  function initGoogleAnalytics\(\) \{[\s\S]*?(?=  function initVercelAnalytics)/, '')
    .replace('  initGoogleAnalytics();\n', '');
  if (shell === oldShell || /initGoogleAnalytics|GA_MEASUREMENT_ID/.test(shell)) {
    throw new Error('Could not remove the pre-consent analytics loader.');
  }
  await writeFile(shellPath, shell);

  async function visit(folder, relative = '') {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      const file = join(folder, entry.name);
      const path = relative + entry.name;
      if (entry.isDirectory()) { await visit(file, path + '/'); continue; }
      if (!path.endsWith('.html')) continue;
      let html = await readFile(file, 'utf8');
      const editorial = /^(?:library\/|guide-)[a-z-]+\.html$/.test(path) && html.includes(googleTag);
      const policy = path === 'privacy-policy.html';
      if (!editorial && !policy) continue;
      if (!html.includes('</main>')) throw new Error('Analytics placement not found: ' + path);
      if (policy) {
        html = html.replace('آخر تحديث: 8 أكتوبر 2026.', 'آخر تحديث: 17 دجنبر 2026.')
          .replace('<section><h2>6. سجلات الاستضافة والأمان</h2>',
            '<section><h2>قياس زيارات الموقع (اختياري)</h2><p>بعد الموافقة الصريحة فقط، تستخدم مقالات نور وأدلته Google Analytics لعدّ الزيارات. لا نستخدمه في المصحف أو التفسير أو الأذكار أو الدعاء أو الصلاة، ولا نرسل نصوص البحث أو استعلامات عناوين الصفحات أو موقعك الدقيق أو معرّف حسابك. قد تعالج Google معلومات الجهاز والاتصال اللازمة للقياس. لا يُستخدم هذا القياس لتخصيص الإعلانات. يمكنك رفضه أو سحب موافقتك من الخيار أدناه؛ تُوقف الزيارات الجديدة ويُحذف ملف القياس المخصص من هذا المتصفح.</p></section><section><h2>6. سجلات الاستضافة والأمان</h2>');
      }
      const notice = controls(policy ? 'settings' : 'editorial', path.startsWith('library/') ? '../' : '');
      await writeFile(file, html.replace('</main>', notice + '\n</main>'));
    }
  }
  await visit(out);
}
