const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFile,writeFile,mkdtemp,rm} = require('node:fs/promises');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const vm = require('node:vm');

test('web theme controls share one persisted preference, including drawer, toolbar, existing settings button and other tabs', async t => {
  const out=await mkdtemp(join(tmpdir(),'nour-theme-'));
  t.after(()=>rm(out,{recursive:true,force:true}));
  for(const f of ['app-shell.js','script.js','index.html','sw.js']) {
    let src=await readFile(f,'utf8');
    if(f==='sw.js') src=src.replace('"nour-v7"','"nour-v13"').replace('"./app-shell.js"','"./app-shell.js?v=recitation-1"');
    if(f==='index.html') src=src.replace('app-shell.js"','app-shell.js?v=recitation-1"');
    await writeFile(join(out,f),src);
  }
  const {enhanceWebTheme}=await import('../scripts/enhance-web-theme.mjs');
  await enhanceWebTheme(out);
  const shell=await readFile(join(out,'app-shell.js'),'utf8');
  const script=await readFile(join(out,'script.js'),'utf8');
  assert.doesNotMatch(script,/nour_theme|darkModeToggle/);
  assert.match(script,/nour_prayer_offset_minutes/);
  const section=shell.slice(shell.indexOf('  function applyTheme('),shell.indexOf('  function formatTime('));
  const node=()=>({attrs:{}, handlers:{}, classList:{toggle(){}}, setAttribute(k,v){this.attrs[k]=v},
    addEventListener(k,v){this.handlers[k]=v}, querySelector(){return {}}});
  const root=node(), body=node(), toggle=node(), drawer=node(), window=node();
  const values={nour_theme:'dark'};
  const elements={themeToggleBtn:toggle,darkModeToggle:drawer};
  const localStorage={getItem:k=>values[k],setItem(k,v){values[k]=v}};
  const document={documentElement:root,body,getElementById:k=>elements[k],querySelector:()=>null};
  const ctx=vm.createContext({document,localStorage,window,THEME_KEY:'nour_theme_mode',DEFAULT_THEME:'light',DARK_THEME:'dark',LIGHT_THEME:'light',state:{}});
  vm.runInContext(section+'\ninitTheme(); buildThemeToggle();',ctx);
  const mode=value=>{assert.equal(root.attrs['data-theme'],value);assert.equal(body.attrs['data-theme'],value);assert.equal(drawer.checked,value==='dark');};
  mode('dark');
  toggle.handlers.click(); mode('light'); assert.equal(values.nour_theme_mode,'light');
  drawer.handlers.change({target:{checked:true}}); mode('dark'); assert.equal(values.nour_theme_mode,'dark');
  window.handlers.storage({key:'nour_theme_mode',newValue:'light'}); mode('light');
  values.nour_theme_mode='light'; vm.runInContext('initTheme();',ctx); mode('light');
  assert.match(await readFile(join(out,'sw.js'),'utf8'),/"\.\/script\.js\?v=theme-1"/);
  assert.match(await readFile(join(out,'index.html'),'utf8'),/src="app-shell\.js\?v=theme-1"/);
});
