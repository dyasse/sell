import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { htmlFiles } from './website-shell.mjs';

const version = 'theme-1';
function swap(source, oldValue, newValue) {
  if (source.split(oldValue).length !== 2) throw new Error('Web theme anchor changed: ' + oldValue);
  return source.replace(oldValue, () => newValue);
}

export async function enhanceWebTheme(out) {
  async function edit(file, transform) {
    const path = join(out, file);
    await writeFile(path, transform(await readFile(path, 'utf8')));
  }
  await edit('app-shell.js', source => {
    source = swap(source, '    const btn = document.getElementById("themeToggleBtn");', `    const drawerToggle = document.getElementById("darkModeToggle");
    if (drawerToggle) drawerToggle.checked = resolvedTheme === DARK_THEME;

    const btn = document.getElementById("themeToggleBtn");`);
    const start = source.indexOf('  async function initTheme() {');
    const end = source.indexOf('  function formatTime(', start);
    if (start < 0 || end < start) throw new Error('Web theme setup changed');
    return source.slice(0, start) + `  function initTheme() {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      const legacy = localStorage.getItem("nour_theme");
      const preferred = [LIGHT_THEME, DARK_THEME].includes(saved) ? saved : legacy;
      state.theme = preferred === DARK_THEME ? DARK_THEME : LIGHT_THEME;
    } catch {
      state.theme = DEFAULT_THEME;
    }
    applyTheme(state.theme);
  }

  function setWebTheme(next) {
    state.theme = next === DARK_THEME ? DARK_THEME : LIGHT_THEME;
    applyTheme(state.theme);
    try { localStorage.setItem(THEME_KEY, state.theme); } catch { /* theme still works on this page */ }
  }

  function buildThemeToggle() {
    let button = document.getElementById("themeToggleBtn");
    const navbar = document.querySelector(".navbar");
    if (!button && navbar) {
      let actions = navbar.querySelector(".nav-actions");
      if (!actions) {
        actions = document.createElement("div");
        actions.className = "nav-actions";
        navbar.appendChild(actions);
      }
      if (!document.getElementById("openSettingsBtn")) {
        const settingsLink = document.createElement("a");
        settingsLink.id = "openSettingsBtn";
        settingsLink.className = "share-app-btn";
        settingsLink.href = "settings.html";
        settingsLink.setAttribute("aria-label", "الإعدادات");
        settingsLink.innerHTML = '<i class="fa-solid fa-gear"></i>';
        actions.prepend(settingsLink);
      }
      button = document.createElement("button");
      button.id = "themeToggleBtn";
      button.className = "share-app-btn theme-toggle-btn";
      button.type = "button";
      button.innerHTML = '<i class="fa-solid fa-moon"></i>';
      actions.prepend(button);
    }
    button?.addEventListener("click", () =>
      setWebTheme(state.theme === DARK_THEME ? LIGHT_THEME : DARK_THEME)
    );
    document.getElementById("darkModeToggle")?.addEventListener("change", event =>
      setWebTheme(event.target.checked ? DARK_THEME : LIGHT_THEME)
    );
    window.addEventListener("storage", event => {
      if (event.key !== THEME_KEY) return;
      state.theme = event.newValue === DARK_THEME ? DARK_THEME : LIGHT_THEME;
      applyTheme(state.theme);
    });
    applyTheme(state.theme);
  }

` + source.slice(end);
  });
  await edit('script.js', source => {
    source = swap(source, '  const darkModeToggle = document.getElementById("darkModeToggle");\n', '');
    source = swap(source, '  const THEME_KEY = "nour_theme";\n', '');
    const start = source.indexOf('  const applyTheme = (theme) => {');
    const end = source.indexOf('  let offset = ', start);
    if (start < 0 || end < start) throw new Error('Legacy home theme anchors changed');
    return source.slice(0, start) + source.slice(end);
  });
  for (const htmlFile of await htmlFiles(out)) {
    const page = await readFile(htmlFile, 'utf8');
    const fresh = page.replaceAll('app-shell.js?v=recitation-1"', 'app-shell.js?v=' + version + '"')
      .replaceAll('src="script.js"', 'src="script.js?v=' + version + '"');
    if (page !== fresh) await writeFile(htmlFile, fresh);
  }
  await edit('sw.js', source => swap(swap(swap(source, '"nour-v13"', '"nour-v14"'),
    '"./app-shell.js?v=recitation-1"', '"./app-shell.js?v=' + version + '"'),
    '"./script.js"', '"./script.js?v=' + version + '"'));
}
