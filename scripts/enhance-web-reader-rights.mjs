import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export async function enhanceWebReaderRights(outDir, { android = false } = {}) {
  async function edit(name, pairs) {
    const path = join(outDir, name);
    let text = await readFile(path, 'utf8');
    for (const [before, after] of pairs) {
      if (text.split(before).length !== 2) throw new Error('Reader rights anchor mismatch: ' + name + ': ' + before);
      text = text.replace(before, () => after);
    }
    await writeFile(path, text);
  }
  const api = '  if (isApiRequest(request, requestUrl)) {';
  if (!android) await edit('sw.js', [
    ['"nour-v9"', '"nour-v10"'],
    ['    requestUrl.hostname.endsWith("quran.com") ||\n', ''],
    ['"./quran.js?v=recitation-1"', '"./quran.js?v=cache-rights-1"'],
    ['"./details.js?v=recitation-1"', '"./details.js?v=islamhouse-1"'],
    ['\n  self.clients.claim();\n', '\n'],
    [`keys.filter((key) => !validCaches.includes(key)).map((key) => caches.delete(key))
    ))`, `keys.filter((key) => /^nour-v\\d+-(?:static|runtime|api|fonts|audio-manifest)$/.test(key) && !validCaches.includes(key)).map((key) => caches.delete(key))
    )).then(() => self.clients.claim())`],
    [api, `  // Do not store or serve offline copies of third-party verse/tafsir responses.
  const contentHost = requestUrl.hostname;
  const onlineContent =
    contentHost === "api.quran.com" ||
    contentHost === "api.qurancdn.com" ||
    contentHost === "apis.quran.foundation" ||
    (contentHost === "quranenc.com" && requestUrl.pathname.startsWith("/api/v1/")) ||
    (contentHost === "api.alquran.cloud" && requestUrl.pathname.startsWith("/v1/ayah/"));
  if (onlineContent) {
    event.respondWith(fetch(request, { cache: "no-store" }));
    return;
  }

` + api],
    ['networkFirst(request, RUNTIME_CACHE).catch(() => caches.match("./index.html"))', `networkFirst(request, RUNTIME_CACHE).catch(async () => {
        if (isSameOrigin(requestUrl) && ["/quran.html", "/details.html"].includes(requestUrl.pathname)) {
          const shell = await caches.match(requestUrl.origin + requestUrl.pathname);
          if (shell) return shell;
        }
        return caches.match("./index.html");
      })`]
  ]);
  if (android) await edit('sw.js', [
    ['"nour-v7"', '"nour-v15"'],
    [api, '  if (requestUrl.hostname === "quranenc.com" || requestUrl.hostname === "api.quran.com") {\n    event.respondWith(fetch(request, { cache: "no-store" }));\n    return;\n  }\n' + api]
  ]);
  if (!android) await edit('quran.html', [['quran.js?v=recitation-1', 'quran.js?v=cache-rights-1']]);
  await edit('details.html', [
    ...(android ? [] : [['details.js?v=recitation-1', 'details.js?v=islamhouse-1']]),
    ['<p id="tBody">جاري جلب التفسير...</p>', `<p id="tBody" role="status" style="white-space: pre-wrap">جاري جلب التفسير...</p>
        <p id="tFootnotes" style="white-space: pre-wrap" hidden></p>
        <p><small>التفسير الميسّر · مجمع الملك فهد لطباعة المصحف الشريف ·
          <a id="tSource" href="https://quranenc.com/ar/browse/arabic_moyassar" referrerpolicy="no-referrer">المصدر: QuranEnc.com</a> · الإصدار: <bdi id="tVersion">—</bdi> ·
          <a href="mailto:admin@islamhouse.com" referrerpolicy="no-referrer">إرسال ملاحظة للمصدر</a>
        </small></p>`]
  ]);
  await edit('quran.js', [
    ['fetch(SURAH_API_URL)', 'fetch(SURAH_API_URL, { cache: "no-store" })'],
    ['container.innerHTML = "تعذر تحميل فهرس السور حالياً. حاول مرة أخرى.";', 'container.textContent = navigator.onLine === false ? "فهرس السور يحتاج اتصالاً بالإنترنت." : "تعذر تحميل فهرس السور حالياً. حاول مرة أخرى.";']
  ]);
  await edit('details.js', [
    ['?language=ar`),', '?language=ar`, { cache: "no-store" }),'],
    ['?chapter_number=${id}`)', '?chapter_number=${id}`, { cache: "no-store" })'],
    ['وقع خطأ أثناء تحميل السورة. حاول مرة أخرى.', '${navigator.onLine === false ? "قراءة السورة تحتاج اتصالاً بالإنترنت. تبقى علامة القراءة محفوظة على جهازك." : "تعذر تحميل السورة حالياً. حاول مرة أخرى."}'],
    ['function saveAndTafsir(id, verse, name) {', 'function saveAndTafsirLegacy(id, verse, name) {'],
    ['function closeTafsir() {', 'function closeTafsir() {\n  tafsirRequest?.abort();']
  ]);
  const readerPath = join(outDir, 'details.js');
  const reader = await readFile(readerPath, 'utf8');
  const start = reader.indexOf('function saveAndTafsirLegacy(');
  const end = reader.indexOf('function closeTafsir()', start);
  if (start < 0 || end < start) throw new Error('Tafsir function anchors missing');
  await writeFile(readerPath, reader.slice(0, start) + `
let tafsirRequest;
async function saveAndTafsir(id, verse, name) {
  if (!Number.isInteger(Number(id)) || Number(id) < 1 || Number(id) > 114 ||
      !Number.isInteger(Number(verse)) || Number(verse) < 1 || Number(verse) > 286) return;
  tafsirRequest?.abort();
  saveBookmark(id, verse, name);
  const body = openTafsirModal(name, verse);
  const footnotes = document.getElementById("tFootnotes");
  const source = document.getElementById("tSource");
  const version = document.getElementById("tVersion");
  if (!body || !footnotes || !source || !version) return;
  version.textContent = "—";

  footnotes.textContent = "";
  footnotes.hidden = true;
  const ref = Number(id) + "/" + Number(verse);
  source.href = "https://quranenc.com/ar/browse/arabic_moyassar/" + ref;
  const controller = new AbortController();
  tafsirRequest = controller;
  const timer = setTimeout(() => controller.abort("timeout"), 10000);
  try {
    const options = { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", signal: controller.signal };
    const metadataResponse = await fetch("https://quranenc.com/api/v1/translations/list/ar/?localization=ar", options);
    if (!metadataResponse.ok) throw new Error("Translation metadata unavailable");
    const entries = (await metadataResponse.json())?.translations;
    const edition = Array.isArray(entries) && entries.find(item => item.key === "arabic_moyassar");
    if (!edition || typeof edition.version !== "string" || !/^v?\\d+(?:\\.\\d+)+$/i.test(edition.version)) {
      throw new Error("Missing edition version");
    }
    if (tafsirRequest !== controller || controller.signal.aborted) return;
    const response = await fetch("https://quranenc.com/api/v1/translation/aya/arabic_moyassar/" + ref, options);
    if (!response.ok) throw new Error("Tafsir HTTP " + response.status);
    const result = (await response.json())?.result;
    if (!result || Number(result.sura) !== Number(id) || Number(result.aya) !== Number(verse) ||
        typeof result.translation !== "string" || !result.translation.trim() ||
        (result.footnotes != null && typeof result.footnotes !== "string")) {
      throw new Error("Invalid or mismatched tafsir");
    }
    if (tafsirRequest !== controller || controller.signal.aborted) return;
    version.textContent = edition.version;
    body.textContent = result.translation;
    footnotes.textContent = result.footnotes || "";
    footnotes.hidden = !footnotes.textContent.trim();
  } catch {
    if (tafsirRequest !== controller || (controller.signal.aborted && controller.signal.reason !== "timeout")) return;
    body.textContent = navigator.onLine === false
      ? "عرض التفسير يحتاج اتصالاً بالإنترنت."
      : "تعذر تحميل التفسير حالياً. أعد المحاولة أو افتح الآية لدى المصدر.";
  } finally {
    clearTimeout(timer);
  }
}

` + reader.slice(end));

  await edit('about.html', [[
    '<li><strong>التفسير:</strong> قد يُطلب من AlQuran.Cloud. نراجع حالياً نطاق الترخيص قبل أي استعمال تجاري أو إعلاني.</li>',
    '<li><strong>التفسير الميسّر:</strong> صادر عن مجمع الملك فهد لطباعة المصحف الشريف، ويُعرض من <a href="https://quranenc.com/ar/browse/arabic_moyassar">QuranEnc.com</a> مع رقم الإصدار المسترجع من المصدر عند القراءة وفق <a href="https://quranenc.com/ar/home/api/terms">شروط إعادة النشر</a>. لا نعرض إعلانات على صفحة القراءة أو في نافذة التفسير. المحتوى مجاني، وأي ملاحظة على المحتوى يمكن إرسالها إلى <a href="mailto:admin@islamhouse.com">فريق IslamHouse</a>.</li>'
  ]]);
  await edit('privacy-policy.html', [
    ['Quran.com أو AlQuran.Cloud', 'Quran.com أو QuranEnc.com'],
    ['لا تُرسل تلقائياً إلى حساب سحابي إلا عند تفعيل ميزة تتطلب ذلك.</p>',
    'لا تُرسل تلقائياً إلى حساب سحابي إلا عند تفعيل ميزة تتطلب ذلك.</p><p>يحتاج تحميل فهرس السور ونص الآيات إلى الاتصال بخدمة Quran.com، ويُرسل رقم السورة والآية إلى QuranEnc عند فتح التفسير. لا يحتفظ الموقع بنسخة من هذه الردود للقراءة دون اتصال. تبقى العلامات والتفضيلات محفوظة محلياً. راجع <a href="guide-privacy-offline.html">دليل العمل دون اتصال</a>.</p>']
  ]);

  await edit('guide-privacy-offline.html', [
    ['لكن النصوص أو المواقيت التي تُجلب من خدمات خارجية قد لا تتوفر أول مرة دون شبكة، وقد تصبح البيانات القديمة غير مناسبة لتاريخ جديد.', 'يتطلب فهرس السور ونص الآيات والتفسير اتصالاً عند التحميل. تبقى علامة القراءة والتفضيلات المحفوظة على جهازك. تحتاج المواقيت الجديدة إلى اتصال إذا لم تتوفر بيانات مناسبة لليوم والمكان.']
  ]);
}
