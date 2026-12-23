const { test } = require('node:test');
const assert = require('node:assert/strict');
const {mkdtemp, writeFile, readFile, cp, rm} = require('node:fs/promises');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const vm = require('node:vm');

async function worker(t) {
  const dir = await mkdtemp(join(tmpdir(),'nour-worker-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  await Promise.all(['sw.js','quran.js','quran.html','details.js','details.html','guide-privacy-offline.html','about.html','privacy-policy.html'].map(async f=>cp(join(__dirname,'..',f),join(dir,f))));
  const raw=await readFile(join(dir,'sw.js'),'utf8');
  await writeFile(join(dir,'sw.js'),raw.replace('"nour-v7"','"nour-v9"').replace(/"(\.\/(?:details|quran)\.js)"/g,'"$1?v=recitation-1"'));
  for(const name of ['quran','details']){
    const html=join(dir,name+'.html');
    await writeFile(html,(await readFile(html,'utf8')).replace(name+'.js"',name+'.js?v=recitation-1"'));
  }
  await (await import('../scripts/enhance-web-reader-rights.mjs')).enhanceWebReaderRights(dir);
  const handlers={}, calls=[], log=[], content=new Map();
  function add(name) {
    if (!content.has(name)) content.set(name,new Map());
    return content.get(name);
  }
  const caches = {
    keys: async()=>[...content.keys()],
    open: async name=>({
      put: async (req,res)=>add(name).set(req.url,res),
      match: async req=>add(name).get(req.url)?.clone()
    }),
    delete: async key=>{log.push('delete:'+key);return content.delete(key)},
    match: async req=>{for(const map of content.values()) if(map.has(req.url))return map.get(req.url).clone()}
  };
  const self={location:{origin:'https://nour-quran.com'},clients:{claim:()=>log.push('claim')},addEventListener:(n,f)=>{handlers[n]=f;}};
  let offline=false;
  const fetch=async(request,options)=> {
    calls.push([request.url,options?.cache]);
    if(offline) throw Error('offline simulation');
    return new Response('online');
  };
  vm.runInNewContext(await readFile(join(dir,'sw.js'),'utf8'),{URL,self,caches,fetch});
  const request=(url,options)=>new Request(url,options);
  return {dir,add,content,calls,log,request,offline(value){offline=value}, dispatch(name,request){let promise;
    handlers[name]({request,waitUntil:p=>{promise=p},respondWith:p=>{promise=p}});
    return promise;
  }};
}
test('published-path fixtures: publisher requests bypass storage and old responses offline',async t=>{
  const w=await worker(t);
  for (const url of ['https://api.quran.com/api/v4/chapters/1?language=ar','https://api.quran.com/api/v4/quran/verses/uthmani?chapter_number=1','https://api.alquran.cloud/v1/ayah/1:1/ar.muyassar','https://quranenc.com/api/v1/translation/aya/arabic_moyassar/1/1']) {
    const req=w.request(url, {headers:{accept:'application/json'}});
    w.add('nour-v9-api').set(url,new Response('old'));
    assert.equal(await (await w.dispatch('fetch',req)).text(),'online');
    assert.deepEqual(w.calls.at(-1),[url,'no-store']);
    assert.equal(w.content.has('nour-v10-api'),false);
    w.offline(true);
    await assert.rejects(w.dispatch('fetch',req),/offline simulation/);
    w.offline(false);
  }
});
test('worker upgrades only its own caches before claiming returning clients',async t=>{
  const w=await worker(t);
  for(const name of ['nour-v8-api','nour-v9-static','nour-v9-api','nour-v10-static','unrelated-api'])w.add(name);
  await w.dispatch('activate');
  assert.deepEqual([...w.content.keys()],['nour-v10-static','unrelated-api']);
  assert.equal(w.log.at(-1),'claim');
});
test('versioned shell still loads from its own cache while offline',async t=>{
  const w=await worker(t), url='https://nour-quran.com/adhkar.js?v=devotions-1';
  w.add('nour-v10-static').set(url,new Response('shell'));
  w.offline(true);
  assert.equal(await (await w.dispatch('fetch',w.request(url))).text(),'shell');
  assert.equal(w.calls.length,0);
});

test('reader ties unmodified text and footnotes to the selected verse, never to an older request', async t => {
  const { dir } = await worker(t);
  const els = Object.fromEntries(['tafsirModal','tTitle','tBody','tFootnotes','tSource','tVersion'].map(id => [id,{style:{}}]));
  const calls = [], bookmarks = {};
  let editionVersion = '1.0.2';
  const ctx = vm.createContext({
    document:{getElementById:id=>els[id],addEventListener(){}},
    localStorage:{setItem:(key,value)=>{bookmarks[key]=JSON.parse(value);}},
    window:{addEventListener(){}}, navigator:{onLine:true}, AbortController, setTimeout, clearTimeout,
    fetch:(url,options)=>{
      if(url.includes('/translations/list/')) return Promise.resolve({ok:true,json:async()=>({translations:[{key:'arabic_moyassar',version:editionVersion}]})});
      return new Promise(resolve=>calls.push({url,options,resolve}));
    }
  });
  vm.runInContext(await readFile(join(dir,'details.js'),'utf8'),ctx);
  const run = code => vm.runInContext(code,ctx);
  const first = run('saveAndTafsir(1, 1, "الفاتحة")');
  await new Promise(setImmediate);
  const second = run('saveAndTafsir(1, 2, "الفاتحة")');
  await new Promise(setImmediate);
  assert.equal(calls[0].options.signal.aborted,true);
  assert.equal(calls[1].url,'https://quranenc.com/api/v1/translation/aya/arabic_moyassar/1/2');
  assert.equal(calls[1].options.cache,'no-store');
  assert.equal(calls[1].options.credentials,'omit');
  assert.equal(calls[1].options.referrerPolicy,'no-referrer');
  const response = (aya, translation, footnotes) => ({ok:true,json:async()=>({result:{sura:'1',aya,translation,footnotes}})});
  calls[1].resolve(response('2',' نصّ المصدر ','حاشية\nثانية'));
  await second;
  calls[0].resolve(response('1','old',''));
  await first;
  assert.equal(els.tBody.textContent,' نصّ المصدر ');
  assert.equal(els.tFootnotes.textContent,'حاشية\nثانية');
  assert.equal(els.tFootnotes.hidden,false);
  assert.equal(els.tVersion.textContent,'1.0.2');
  assert.match(els.tSource.href,/arabic_moyassar\/1\/2$/);
  assert.equal(bookmarks.nour_bookmark.verse,2);
  const wrong = run('saveAndTafsir(1, 3, "الفاتحة")');
  await new Promise(setImmediate);
  calls[2].resolve(response('2','wrong verse',''));
  await wrong;
  assert.match(els.tBody.textContent,/تعذر تحميل/);
  assert.equal(els.tFootnotes.hidden,true);
  const closing = run('saveAndTafsir(1, 3, "الفاتحة")');
  await new Promise(setImmediate);
  run('closeTafsir()');
  calls[3].resolve(response('3','closed',''));
  await closing;
  assert.equal(calls[3].options.signal.aborted,true);
  assert.equal(els.tafsirModal.style.display,'none');
  assert.notEqual(els.tBody.textContent,'closed');
  editionVersion = '';
  await run('saveAndTafsir(1, 4, "الفاتحة")');
  assert.match(els.tBody.textContent,/تعذر تحميل/);
  assert.equal(els.tVersion.textContent,'—');
  assert.equal(calls.length,4, 'No verse fetch without valid metadata');
});
