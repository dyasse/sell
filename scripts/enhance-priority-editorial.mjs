import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const file = new URL('../content/priority-editorial.json', import.meta.url);
const entries = JSON.parse(await readFile(file, 'utf8'));
const esc = v => String(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const generic = /^(?:ما الفكرة الأساسية في «|ما المصادر التي بُنيت عليها هذه الصفحة؟$|هل يمكن اعتماد هذه المقالة فتوى أو حكماً خاصاً؟$)/u;
const countWords = s => s.trim().split(/\s+/).filter(Boolean).length;
function unique(html, pattern, change, path) {
  let count=0;
  const result=html.replace(pattern,(...args)=>{count++;return change(...args)});
  if (count!==1) throw Error('Editorial anchor mismatch in '+path+' for '+pattern+' ('+count+')');
  return result;
}
export async function enhancePriorityEditorial(outDir) {
  const seen=new Set();
  for (const [path,title,body,refs] of entries) {
    if (!/^(?:library\/|guide-)[a-z-]+\.html$/.test(path) || seen.has(path)) throw Error('Bad path '+path);
    seen.add(path);
    const filename=join(outDir,path);
    let html=await readFile(filename,'utf8');
    if (!html.includes('pagead2.googlesyndication.com/pagead/js/adsbygoogle.js')) throw Error('Not in ad-eligible set: '+path);
    const sources=refs.length?' <small>للقراءة في المصدر: '+refs.map(([label,url])=>'<a href="'+esc(url)+'">'+esc(label)+'</a>').join('، ')+'.</small>':'';
    const panel='<div class="article-note" data-editorial-box="true"><h3>'+esc(title)+'</h3><p><strong>تطبيق تحريري:</strong> '+esc(body)+'</p>'+sources+'</div>';
    if (path.startsWith('library/')) {
      let removed=0, kept=0, removedWords=0;
      html=unique(html,/<section class="article-faq" id="questions" aria-labelledby="faqTitle">([\s\S]*?)<\/section>/g,(_all,contents)=>{
        const real=[...contents.matchAll(/<details><summary>([^<]*)<\/summary><p>([\s\S]*?)<\/p><\/details>/g)].filter(x=>{if(generic.test(x[1])){removed++;removedWords+=countWords(x[1]+' '+x[2]);return false;}return true;});
        kept=real.length;
        return '<section class="article-faq" id="questions" aria-labelledby="faqTitle"><h2 id="faqTitle">من القراءة إلى التطبيق</h2>'+panel+(kept?'<h3>سؤال مرتبط بالمقال</h3>'+real.map(x=>x[0]).join(''):'')+'</section>';
      },path);
      if(removed!==3) throw Error('Expected 3 duplicate questions in '+path+', got '+removed);
      html=unique(html,/<li><a href="#questions">أسئلة شائعة<\/a><\/li>/g,()=>'<li><a href="#questions">من القراءة إلى التطبيق</a></li>',path);
      html=unique(html,/\s*<script type="application\/ld\+json">\{"@context":"https:\/\/schema\.org","@type":"FAQPage",[^\n]*<\/script>/g,()=>'',path);
      html=unique(html,/<script type="application\/ld\+json">(\{"@context":"https:\/\/schema\.org","@type":"Article",[^\n]*?)<\/script>/g,(_a,raw)=>{
        const schema=JSON.parse(raw);
        schema.wordCount+=countWords(title+' '+body)-removedWords;
        schema.citation=[...new Set([...schema.citation,...refs.map(x=>x[1])])];
        return '<script type="application/ld+json">'+JSON.stringify(schema).replace(/</g,'\\u003c')+'</script>';
      },path);
    } else {
      const pattern=path==='guide-gratitude.html'?/<h2>تمرين «ثلاث نعم وأثر واحد»<\/h2><ol>[\s\S]*?<\/ol>/g:/<h2>أسئلة تحملها معك<\/h2><ul class="contemplation-list">[\s\S]*?<\/ul>/g;
      html=unique(html,pattern,()=>'<section><h2>من القراءة إلى التطبيق</h2>'+panel+'</section>',path);
      html=unique(html,/إعداد: فريق نور · مراجعة المصادر:/g,()=> 'إعداد: <a rel="author" href="authors/editorial-team.html">فريق تحرير نور</a> · تدقيق تحريري للمصادر:',path);
    }
    await writeFile(filename,html);
  }
}
