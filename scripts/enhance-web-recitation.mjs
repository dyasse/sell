import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const version = 'recitation-1';
const playerPath = new URL('./web-recitation.js', import.meta.url);
const sources = '<p class="recitation-source">التلاوات تُبثّ من <a href="https://www.mp3quran.net/ar" rel="external">المكتبة الصوتية للقرآن الكريم (MP3Quran)</a>. يظهر اسم القارئ الموافق للتسجيل المشغّل.</p>';

function swap(text, old, replacement) {
  const at = text.indexOf(old);
  if (at < 0 || text.indexOf(old, at + old.length) >= 0) throw new Error('Recitation build anchor mismatch: ' + old);
  return text.slice(0, at) + replacement + text.slice(at + old.length);
}

function between(text, start, end, code) {
  const at = text.indexOf(start);
  const next = text.indexOf(end, at + start.length);
  if (at < 0 || next < 0) throw new Error('Recitation build range missing: ' + start);
  return text.slice(0, at) + code + '\n\n' + text.slice(next);
}

export async function enhanceWebRecitation(outDir) {
  async function edit(file, transform) {
    const path = join(outDir, file);
    await writeFile(path, transform(await readFile(path, 'utf8')));
  }

  const player = await readFile(playerPath, 'utf8');
  await edit('app-shell.js', (source) => {
    source = between(source, '  const DEFAULT_TRACK_URL', '  const canUseCapacitorPreferences', '  const state = { theme: LIGHT_THEME, audioTitle: "تلاوة مختارة", volume: 0.8 };');
    source = between(source, '  async function persistAudioState()', '  async function initAppShell()', '');
    source = swap(source, '    await initAudioState();\n', '');
    source = swap(source, '    bindAudioPlayer(player);', '    window.nourAudioPlayer = window.NourWebRecitation.bind(player, formatTime);');
    return player + '\n' + source;
  });

  await edit('quran.js', (js) => {
    js = between(js, 'const AUDIO_BASE_URL', 'let allChapters', '');
    js = swap(js, 'class="listen-btn android-only"', 'class="listen-btn"');
    js = between(js, 'function setupListenEvents()', 'async function loadQuran()', 'function setupListenEvents() {\n' +
      '  document.getElementById("quranContainer")?.addEventListener("click", async (event) => {\n' +
      '    const button = event.target.closest(".listen-btn");\n' +
      '    if (!button) return;\n' +
      '    event.preventDefault();\n' +
      '    const surahId = Number(button.dataset.surahId);\n' +
      '    if (!window.nourAudioPlayer) { showSnackbar("مشغل الصوت غير متاح حالياً."); return; }\n' +
      '    activeLoadingSurahId = surahId;\n    setListenButtonLoading(surahId, true);\n' +
      '    try {\n' +
      '      await window.nourAudioPlayer.setTrack({ surahId, surahName: button.dataset.surahName });\n' +
      '    } catch (error) {\n' +
      '      console.error("Unable to play the surah", error);\n' +
      '      showSnackbar("تعذّر تشغيل التلاوة.");\n' +
      '    } finally {\n      if (activeLoadingSurahId === surahId) { setListenButtonLoading(surahId, false); activeLoadingSurahId = null; }\n    }\n' +
      '  });\n}');
    // Retain the exported helper on web, but derive it from the same validated catalog.
    return between(js, 'function buildSurahAudioUrl(', 'function parseAyah(', 'function buildSurahAudioUrl(surahNumber) {\n' +
      '  return window.NourWebRecitation?.candidates(surahNumber)[0]?.url || "";\n}');
  });

  await edit('details.js', (js) => {
    js = between(js, 'const runtimeEnv', 'function getParams()', '');
    js = between(js, 'function buildSurahAudioUrl(', 'function showSnackbar(', '');
    js = between(js, 'function setupSurahAudioButton(', 'function escapeHtml(', 'function setupSurahAudioButton({ id, surahName }) {\n' +
      '  const button = document.getElementById("playSurahBtn");\n' +
      '  if (!button) return;\n' +
      '  button.dataset.surahId = String(id);\n' +
      '  button.dataset.surahName = surahName || ("سورة " + id);\n' +
      '  if (button.dataset.bound === "1") return;\n' +
      '  button.dataset.bound = "1";\n' +
      '  button.addEventListener("click", async () => {\n' +
      '    if (!window.nourAudioPlayer) { showSnackbar("مشغل الصوت غير متاح حالياً."); return; }\n' +
      '    setPlayButtonLoading(true);\n' +
      '    try {\n' +
      '      await window.nourAudioPlayer.setTrack({ surahId: Number(button.dataset.surahId), surahName: button.dataset.surahName });\n' +
      '    } catch (error) {\n' +
      '      console.error("Unable to play the surah", error);\n' +
      '      showSnackbar("تعذّر تشغيل التلاوة.");\n' +
      '    } finally { setPlayButtonLoading(false); }\n' +
      '  });\n}');
    // No verified verse timings for these exact web recordings; don't apply a different reciter's timings.
    js = between(js, 'function setupAyahAutoSync(', 'function renderSurahNavigation(', '');
    return swap(js, '    setupAyahAutoSync({ id, surahName: chapter.name_arabic });', '');
  });

  await edit('sw.js', (js) => {
    js = swap(js, '"nour-v8"', '"nour-v9"');
    for (const file of ['app-shell.js', 'quran.js', 'details.js']) {
      js = swap(js, '"./' + file + '",', '"./' + file + '?v=' + version + '",');
    }
    return js;
  });

  async function visit(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const file = join(dir, entry.name);
      if (entry.isDirectory()) await visit(file);
      else if (file.endsWith('.html')) {
        const html = await readFile(file, 'utf8');
        let output = html.replace(/src="([^"]*\/)?app-shell\.js"/g, (_, prefix) =>
          'src="' + (prefix || '') + 'app-shell.js?v=' + version + '"');
        if (dir === outDir && ['quran.html', 'details.html'].includes(entry.name)) {
          output = swap(output, '</main>', sources + '\n  </main>');
          const script = entry.name.replace(/html$/, 'js');
          output = swap(output, 'src="' + script + '"', 'src="' + script + '?v=' + version + '"');
          if (entry.name === 'details.html') {
            output = swap(output, '  <script src="src/quran-sync.js"></script>\n', '');
            output = swap(output, 'class="surah-audio-cta android-only"', 'class="surah-audio-cta"');
            output = swap(output, 'تشغيل MP3 للسورة', 'استمع إلى تلاوة السورة');
          }
        }
        if (output !== html) await writeFile(file, output);
      }
    }
  }
  await visit(outDir);
}
