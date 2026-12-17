import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { devotionAssetVersion } from './enhance-devotions.mjs';

export async function enhanceWebPrivacy(outDir) {
  async function edit(file, update) {
    const path = join(outDir, file);
    const source = await readFile(path, 'utf8');
    await writeFile(path, update(source));
  }

  function swap(text, original, replacement) {
    if (!text.includes(original)) throw new Error('Missing website privacy build anchor: ' + original);
    return text.replace(original, replacement);
  }

  await edit('salat.html', (html) => {
    html = swap(html, '<p id="locationText">جاري تحديد الموقع...</p>', '<p id="locationText" role="status">اختر «استخدام موقعي» لعرض المواقيت والقبلة.</p>\n      <p>عند المتابعة، يرسل المتصفح إحداثياتك إلى AlAdhan لحساب المواقيت والقبلة وإلى BigDataCloud لعرض اسم المدينة. <a href="privacy-policy.html">سياسة الخصوصية</a></p>');
    html = swap(html, '<span id="cityName">...</span>', '<span id="cityName">لم يُحدد الموقع</span>');
    html = swap(html, 'جاري حساب الصلاة القادمة...', 'لم تُحسب الصلاة القادمة بعد');
    html = swap(html, 'تحديث الموقع', 'استخدام موقعي');
    html = swap(html, 'جاري تحميل أوقات الصلاة...', 'لن نطلب موقعك إلا عند الضغط على «استخدام موقعي».');
    html = swap(html, '\n    <section id="prayerTimes"', '\n    <p>المواقيت تقديرية وفق طريقة رابطة العالم الإسلامي؛ تحقّق من الجهة المعتمدة محلياً.</p>\n    <section id="prayerTimes"');
    return swap(html, 'src="salat.js"', 'src="salat.js?v=location-choice-1"');
  });

  await edit('salat.js', (js) => {
    js = swap(js, '  locateUser();\n  $("enableNotificationsBtn")', '  $("enableNotificationsBtn")');
    js = swap(js, '$("locationText").textContent = "المتصفح لا يدعم الموقع الجغرافي";', '$("locationText").textContent = "المتصفح لا يدعم الموقع الجغرافي. راجع المواقيت المحلية.";');
    js = swap(js, '      $("locationText").textContent = "تعذر تحديد الموقع. اسمح بالوصول للموقع.";', '      $("locationText").textContent = error.code === 1 ? "لم يُسمح باستخدام الموقع." : "تعذّر تحديد الموقع. يمكنك إعادة المحاولة.";');
    return swap(js, 'اسمح بالوصول للموقع لعرض الأوقات الصحيحة.', 'يمكنك السماح بالموقع ثم إعادة المحاولة أو الرجوع إلى المواقيت المحلية.');
  });

  await edit('privacy-policy.html', (html) => {
    html = swap(html, 'آخر تحديث: 8 أكتوبر 2026.', 'آخر تحديث: 17 ديسمبر 2026.');
    return swap(html, 'تطلب صفحة مواقيت الصلاة والقبلة صلاحية الموقع عندما تختار تشغيل الميزة. نستخدم الإحداثيات لحساب أو طلب النتيجة المناسبة، وقد تعالجها خدمة المواقيت اللازمة لإرجاع البيانات. يمكنك رفض الإذن أو سحبه من إعدادات المتصفح أو الجهاز. لا تحتاج صفحات القرآن والمقالات إلى موقعك.', 'في الموقع الإلكتروني، لا تطلب صفحة مواقيت الصلاة والقبلة إحداثياتك عند فتحها. يبدأ الطلب عند الضغط على «استخدام موقعي». إذا كان الإذن ممنوحاً، يرسل متصفحك خط العرض والطول إلى AlAdhan لحساب المواقيت واتجاه القبلة، وإلى BigDataCloud لتحديد اسم المدينة. في تطبيق Android قد يُطلب الموقع عند فتح صفحة المواقيت. يمكنك رفض الإذن أو سحبه من إعدادات المتصفح أو الجهاز. لا تحتاج صفحات القرآن والمقالات إلى موقعك.');
  });

  await edit('contact.html', (html) => {
    html = swap(html, '<h2>نموذج التواصل</h2>', '<h2>إعداد رسالة بريد إلكتروني</h2>\n        <p>يفتح الزر مسودة في تطبيق البريد على جهازك. راجعها واضغط «إرسال» هناك. لا تُرسل الرسالة من هذه الصفحة.</p>');
    const email = html.match(/          <div class="form-group">\n            <label for="contactEmail">[\s\S]+?          <\/div>\n\n/);
    if (!email) throw new Error('Missing contact email field');
    html = swap(html, email[0], '');
    html = swap(html, '<span>إرسال الرسالة</span>', '<span>فتح تطبيق البريد</span>');
    html = swap(html, "        var email   = document.getElementById('contactEmail').value.trim();\n", '');
    html = swap(html, '        if (!name || !email || !message) {', '        if (name.length < 2 || message.length < 10) {');
    html = swap(html, 'يرجى ملء جميع الحقول المطلوبة (*).', 'أدخل اسماً من حرفين على الأقل ورسالة من عشرة أحرف على الأقل.');
    return swap(html, 'جاري فتح تطبيق البريد الإلكتروني...', 'لم يُرسل شيء من الموقع. إذا لم تُفتح المسودة، راسلنا عبر البريد المباشر أدناه.');
  });

  // Existing service workers can still serve old files; the versioned prayer
  // script gives new HTML a fresh URL even before the worker upgrade activates.
  await edit('sw.js', (js) => {
    js = swap(swap(js, 'nour-v7', 'nour-v8'), '"./salat.js",', '"./salat.js?v=location-choice-1",');
    for (const asset of ['adhkar.js', 'duas.js', 'adhkar.json']) {
      js = swap(js, '"./' + asset + '",', '"./' + asset + '?v=' + devotionAssetVersion + '",');
    }
    return js;
  });
}
