import assert from "node:assert/strict";
import {createServer} from "node:http";
import {createReadStream, statSync} from "node:fs";
import {resolve, sep, extname} from "node:path";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||"playwright");
const build=resolve(process.env.HDC_SITE_DIR||"site");
const mime={".html":"text/html;charset=utf-8",".css":"text/css",".js":"text/javascript",".json":"application/json",".woff2":"font/woff2",".webp":"image/webp",".png":"image/png"};
const server=createServer((req,res)=>{
  const u=new URL(req.url,"http://local");
  if(!u.pathname.startsWith("/devotional/"))return res.writeHead(404).end();
  const p=decodeURIComponent(u.pathname.slice("/devotional/".length));
  const f=resolve(build,p.endsWith("/")||!p?p+"index.html":p);
  if(!f.startsWith(build+sep))return res.writeHead(404).end();
  try{if(!statSync(f).isFile())return res.writeHead(404).end();}
  catch{return res.writeHead(404).end();}
  res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});
  createReadStream(f).pipe(res);
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port+"/devotional/";
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});

try {
 // Real catalogue source-access roles, composed with existing title search.
 for (const width of [320,390,1440]) {
  const ctx=await browser.newContext({viewport:{width,height:850},hasTouch:width<500,serviceWorkers:"block",reducedMotion:"reduce"});
  try {
   await ctx.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
   const p=await ctx.newPage(), requests=[];
   p.on("request",r=>requests.push(r.url()));
   await p.goto(base+"library/");
   const facet=p.getByLabel("Access type",{exact:true}), query=p.locator("#hdc-library-query");
   await facet.waitFor({state:"visible"});
   assert.equal(await facet.inputValue(),"all");
   const moved=p.locator("[data-library-moved-list]"), totalCards=await p.locator(".abp-book").count();
   const originalRows=await moved.locator("[data-library-moved-title]").count();
   assert.ok(totalCards>0&&originalRows>0);
   const baseline=await p.locator(".abp-book:visible").count();
   assert.equal(baseline,totalCards);
   const shelfList=p.locator("[data-library-shelves]");
   assert.equal(await shelfList.isVisible(),true);
   const shelfLinks=await shelfList.locator("nav a").count();
   assert.ok(shelfLinks>0);
   await shelfList.locator("summary").click();
   assert.equal(await shelfList.locator("nav a:visible").count(),shelfLinks);
   await query.fill("Nārāyaṇīya");
   assert.equal(await p.locator("[data-library-count]").textContent(),"0 Library titles · 1 Sacred Reader title");
   assert.equal(await shelfList.isVisible(),false,"Moved-only results hide an empty shelves disclosure");
   assert.notEqual(await shelfList.getAttribute("open"),null,"Filtering preserves the prior disclosure state");
   await query.fill("zzzz-no-library-match");
   assert.match(await p.locator("[data-library-count]").textContent(),/No matching titles/);
   assert.equal(await shelfList.isVisible(),false,"No-match results hide an empty shelves disclosure");
   await query.fill("Dnyaneshwari");
   assert.equal(await p.locator(".abp-book:visible").count(),1);
   assert.equal(await shelfList.isVisible(),true);
   assert.equal(await shelfList.locator("nav a:visible").count(),1);
   await p.locator("[data-library-clear]").click();
   assert.equal(await shelfList.locator("nav a:visible").count(),shelfLinks);
   assert.equal(await query.evaluate(el=>el===document.activeElement),true);
   await shelfList.locator("summary").click();
   assert.ok((await facet.boundingBox()).height>=44);
   await facet.focus();
   assert.ok(await facet.evaluate(el=>el===document.activeElement&&getComputedStyle(el).outlineStyle!=="none"));
   assert.ok(await facet.evaluate(el=>{
    const style=getComputedStyle(el),ctx=document.createElement("canvas").getContext("2d");
    ctx.font=style.font;
    const available=el.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)-28;
    return [...el.options].every(option=>ctx.measureText(option.textContent).width<=available+1);
   }),"Access labels must fit within the closed select");
   if(width<500){await facet.tap();await p.keyboard.press("Escape");}
   await facet.focus(); await p.keyboard.press("ArrowDown");
   assert.equal(await facet.inputValue(),"original");
   assert.equal(await moved.locator("[data-library-moved-title]:visible").count(),originalRows);
   assert.ok(await p.locator(".abp-book:visible").evaluateAll(cards=>cards.every(c=>c.querySelector("[data-book-reader]"))));
   await query.fill("Nārāyaṇīya");
   assert.equal(await moved.locator("[data-library-moved-title]:visible").count(),1);
   assert.equal(await p.locator(".abp-book:visible").count(),0);
   await facet.selectOption("related");
   assert.equal(await moved.isVisible(),false);
   assert.equal(await p.locator(".abp-book:visible").count(),0);
   assert.equal(await shelfList.isVisible(),false,"Access and title filters producing zero matches hide Browse shelves");
   await query.fill("");
   const relatedCards=p.locator(".abp-book:visible");
   assert.ok(await relatedCards.getByRole("heading",{name:"Markandeya Purana",exact:true}).count());
   assert.equal(await relatedCards.getByRole("heading",{name:"Kaushitaki Upanishad",exact:true}).count(),0,"Complete original now has one moved-title row");
   const muller=relatedCards.filter({has:p.getByRole("heading",{name:"Shvetashvatara Upanishad",exact:true})});
   const mullerLink=muller.getByRole("link",{name:"Read Müller’s 1884 English translation in Sacred Reader",exact:true});
   assert.equal(await mullerLink.count(),1,"New historical edition is discoverable under separate Reader texts");
   assert.equal(await mullerLink.getAttribute("data-book-reader"),null,"Müller is not classified as 1917 original");
   assert.match(await muller.textContent(),/Separate historical edition, not a parallel rendering of the 1917 Sanskrit/);
   assert.equal(await muller.locator('[data-book-reader] a, a[data-book-reader]').count(),1,"Original 1917 Sanskrit remains distinct");

   const maitri=relatedCards.filter({has:p.getByRole("heading",{name:"Maitri Upanishad",exact:true})});
   assert.equal(await maitri.count(),1,"Maitri remains a Library card with a separate English Reader text");
   const maitriLink=maitri.locator("[data-library-related-reader]");
   assert.equal(new URL(await maitriLink.getAttribute("href"),p.url()).href,base+"reader/maitri-upanishad-muller-1884/");
   assert.equal(await maitri.locator("[data-book-reader]").count(),0);
   assert.match(await maitri.textContent(),/Separate historical edition; external editions are retained, and no aligned Sanskrit original is supplied/);
   assert.ok(await relatedCards.getByRole("heading",{name:"Atharva Veda",exact:true}).count());
   assert.ok(await relatedCards.evaluateAll(cards=>cards.every(c=>[...c.querySelectorAll(".abp-book__edition a[href], [data-library-related-reader]")].some(a=>a.href.includes("/devotional/reader/")&&!a.hasAttribute("data-book-reader")))));
   const countRelated=await relatedCards.count();
   await query.fill("Sanatsujatiya");
   const sanatsujatiya=moved.locator("[data-library-moved-title]:visible");
   assert.equal(await sanatsujatiya.count(),1,"One moved original/section title has a separate historical edition");
   assert.equal(new URL(await sanatsujatiya.locator("[data-library-related-reader]").getAttribute("href"),p.url()).href,base+"reader/sanatsujatiya-telang-1882/");
   assert.equal(new URL(await sanatsujatiya.getByRole("link",{name:"Read Sanatsujatiya in Sacred Reader",exact:true}).getAttribute("href"),p.url()).href,base+"reader/mahabharata/chapter-704/");
   assert.equal(await sanatsujatiya.locator("[data-library-related-reader]").getAttribute("data-book-reader"),null);
   // Search the authored alternate-edition labels on the moved title rows.
   // The original row still counts once; its historical edition is not the original.
   await p.waitForLoadState("networkidle");
   const catalogueLinks=()=>p.locator(".abp-book a[href], [data-library-moved-title] a[href]").evaluateAll(links=>links.map(a=>[a.getAttribute("href"),a.textContent,a.hasAttribute("data-book-reader")]));
   const savedLinks=await catalogueLinks();
   const readLocal=()=>p.evaluate(()=>Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])));
   const savedLocal=await readLocal(), requestStart=requests.length;
   const cases=[
    ["Sanatsujatiya","mahabharata/chapter-704/","sanatsujatiya-telang-1882/",["SANATSUJATIYA TELANG 1882"]],
    ["Kaivalya Upanishad","kaivalya-upanishad/","kaivalya-upanishad-aiyar-1914/",["KĀIVALYA AIYAR 1914"]],
    ["Kena Upanishad","kena-upanishad/","kena-upanishad-muller-1879/",["KENA MULLER 1879","Kena Müller 1879"]],
    ["Manache Shlok","manache-shlok/","manache-shlok-1891/",["Manache Shlok 1891"]],
    ["Kaushitaki Upanishad","kaushitaki-upanishad/","kaushitaki-upanishad-cowell-1861/",["Kaushitaki Cowell 1861"]]
   ];
   for(const [title,original,related,queries] of cases){
    for(const term of [title,...queries]){
     await query.fill(term);
     const rows=moved.locator("[data-library-moved-title]:visible");
     assert.equal(await rows.count(),1,term+" must reveal its one moved title at "+width);
     const main=rows.getByRole("link",{name:"Read "+title+" in Sacred Reader",exact:true});
     assert.equal(await main.evaluate(a=>a.href),base+"reader/"+original);
     const alternate=rows.locator("[data-library-related-reader]");
     assert.equal(await alternate.count(),1);
     assert.equal(await alternate.evaluate(a=>a.href),base+"reader/"+related);
     assert.equal(await alternate.getAttribute("data-book-reader"),null);
     assert.equal(await p.locator(".abp-book:visible").count(),0);
     assert.equal(await p.locator("[data-library-count]").textContent(),"0 Library titles · 1 Sacred Reader title");
    }
   }
   await facet.selectOption("direct");
   assert.equal(await moved.isVisible(),false,"Related edition search must not bypass access filters");
   await facet.selectOption("related");
   assert.equal(await moved.locator("[data-library-moved-title]:visible").count(),1);
   await query.fill("Kena Aiyar 1914");
   assert.equal(await moved.isVisible(),false,"Unrelated author/year must not match the Kena row");
   assert.equal(await p.locator(".abp-book:visible").count(),0);
   assert.match(await p.locator("[data-library-count]").textContent(),/No matching titles/);
   const clearRelated=p.locator("[data-library-clear]");
   await clearRelated.focus(); await p.keyboard.press("Enter");
   assert.equal(await facet.inputValue(),"all");
   assert.equal(await query.inputValue(),"");
   assert.equal(await query.evaluate(el=>el===document.activeElement),true);
   assert.equal(await moved.getAttribute("open"),null);
   assert.equal(await p.locator(".abp-book:visible").count(),baseline);
   assert.equal(await moved.locator("[data-library-moved-title]").count(),originalRows);
   assert.deepEqual(await catalogueLinks(),savedLinks,"Filtering never changes catalogue identities or links");
   assert.deepEqual(await readLocal(),savedLocal,"Filtering never changes local reading state");
   assert.ok(!requests.slice(requestStart).some(u=>!u.startsWith(base)||new URL(u).pathname.endsWith(".json")),"Related edition filtering must not request catalogue data or an external service");
   await query.fill("");
   await facet.selectOption("direct");
   const directCards=p.locator(".abp-book:visible");
   assert.ok(await directCards.count()>0);
   assert.ok(await directCards.evaluateAll(cards=>cards.every(c=>c.querySelector('[data-book-link-kind="source"]:is([data-book-action="open"],[data-book-action="english"],[data-book-action="hindi"],[data-book-action="sanskrit"])'))));
   assert.equal(await moved.isVisible(),false);
   await facet.selectOption("editionSearch");
   const searchCards=p.locator(".abp-book:visible");
   assert.ok(await searchCards.count()>0);
   assert.ok(await searchCards.evaluateAll(cards=>cards.every(c=>c.querySelector('[data-book-link-kind="edition-search"]'))));
   const countEditionSearch=await searchCards.count();
   await facet.selectOption("audioSearch");
   const recordingSearchCards=p.locator(".abp-book:visible");
   assert.ok(await recordingSearchCards.count()>0);
   assert.ok(await recordingSearchCards.evaluateAll(cards=>cards.every(c=>c.querySelector('[data-book-link-kind="audio-search"]'))));
   const countAudioSearch=await recordingSearchCards.count();
   await p.locator("[data-library-clear]").click();
   assert.equal(await facet.inputValue(),"all");
   assert.equal(await p.locator(".abp-book:visible").count(),baseline);
   assert.equal(await moved.getAttribute("open"),null);
   assert.equal(await query.evaluate(el=>el===document.activeElement),true);
   const results = [];
   for(const theme of ["abp-light","abp-dark"]){
    for(const high of [false,true]){
     await p.evaluate(([theme,high])=>{document.body.dataset.mdColorScheme=theme;document.documentElement.classList.toggle("abp-hc",high);},[theme,high]);
     const metrics=await facet.evaluate(el=>{
      const style=getComputedStyle(el);
      const rgb=s=>(s.match(/[\d.]+/g)||[]).slice(0,3).map(Number);
      const lum=s=>rgb(s).map(i=>{const x=i/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
      const a=lum(style.color),b=lum(style.backgroundColor);
      return {color:style.color,bg:style.backgroundColor,contrast:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),height:el.getBoundingClientRect().height,overflow:document.documentElement.scrollWidth>innerWidth+1};
     });
     assert.ok(metrics.contrast>=4.5 && metrics.height>=44 && !metrics.overflow);
     results.push({theme,high,...metrics});
    }
   }
   console.log(JSON.stringify({width,results}));
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.ok(!requests.some(u=>/search_index[.]json|works-index[.]json|universal-search(?:-lite)?[.]json/.test(u)),"Facet must not download catalogue index");
   console.log(JSON.stringify({libraryAccessWidth:width,totalCards,originalRows,related:countRelated,editionSearch:countEditionSearch,audioSearch:countAudioSearch}));
  } finally {await ctx.close();}
 }
 const noJs=await browser.newContext({viewport:{width:320,height:850},javaScriptEnabled:false});
 try {
  const p=await noJs.newPage();
  await p.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
  await p.goto(base+"library/");
  assert.equal(await p.locator("#hdc-library-access").count(),0);
  assert.ok(await p.locator(".abp-book:visible").count()>0);
  await p.locator("[data-library-moved-list] > summary").click();
  assert.ok(await p.locator("[data-library-moved-title]:visible").count()>0);
  for(const slug of ["sanatsujatiya-telang-1882","kaivalya-upanishad-aiyar-1914","kena-upanishad-muller-1879"]){
   const link=p.locator('a[data-library-related-reader][href="../reader/'+slug+'/"]');
   assert.equal(await link.count(),1);
   assert.equal(await link.isVisible(),true,"Native related edition link remains visible without JavaScript");
  }
 } finally {await noJs.close();}
 const tests=[
  ['hanuman-chalisa','chalisa-chaupai-40','awa',43],
  ['ashtavakra-gita','ashtavakra-1-1','sa-Deva',20],
  ['patanjali-yoga-sutras','yoga-1-1','sa-Deva',25],
  ['katha-upanishad','katha-1-1','sa-Deva',25],
  ['isha-upanishad','isha-1-1','sa',18],
  ['kena-upanishad','kena-1-1','sa',9],
  ['mundaka-upanishad','mundaka-1-1-1','sa',9],
  ['aitareya-upanishad','aitareya-1-1','sa',4],
  ['prashna-upanishad','prashna-1-1','sa-Deva',16],
  ['taittiriya-upanishad','taittiriya-1-1-1','sa-Deva',23],
  ['tiruppavai','tiruppavai-1','ta',10],
  ['manache-shlok','manache-1','mr',25],
  ['gunamala','gunamala-1','as',5],
  ['yamuna-catuhshloki','yamuna-catuhshloki-1','sa-Deva',4],
  ['yamuna-stotraratna','yamuna-stotraratna-1','sa-Deva',25],
  ['hatha-yoga-pradipika','hatha-yoga-1-1','sa-Deva',25],
  ['devi-mahatmya','devi-mahatmya-1-1','sa-Deva',25],
  ['yajnavalkya-smriti','yajnavalkya-1-1','sa-Deva',25],
  ['atharvaveda-paippalada','atharvaveda-paippalada-1-1-1','sa-Latn',25],
  ['adhyatma-ramayanam-kilippattu','adhyatma-ramayanam-kilippattu-1-0-1','ml',25],
  ['kaivalya-upanishad','kaivalya-adyar-1','sa',25],
  ['narayana-upanishad','narayana-upanishad-1948-1','sa',9],
  ['shvetashvatara-upanishad','shvetashvatara-upanishad-1917-1-1','sa',21],
  ['paduka-panchaka','paduka-panchaka-1924-1','sa',7],
  ['kaushitaki-upanishad-cowell-1861','kaushitaki-upanishad-cowell-1861-1-1','en',7],
  ['shvetashvatara-upanishad-muller-1884','shvetashvatara-upanishad-muller-1884-1-1','en',16],
  ['sanatsujatiya-telang-1882','sanatsujatiya-telang-1882-c1-p149','en',3],
  ['maitri-upanishad-muller-1884','maitri-upanishad-muller-1884-p1-1','en',4],
  ['kena-upanishad-muller-1879','kena-upanishad-muller-1879-p1-1','en',9],
  ['chandogya-upanishad','chandogya-1-1-1','sa',25],
  ['manache-shlok-1891','manache-shlok-1891-1','mr',13],
  ['kaushitaki-upanishad','kaushitaki-upanishad-1861-1-1','sa',7],
 ];
 const route=p=>p.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
 for (const width of [320,390,1440]) {
  const p=await browser.newPage({viewport:{width,height:850},serviceWorkers:'block',reducedMotion:'reduce'});
  const errors=[]; p.on('pageerror',e=>errors.push(e.message)); await route(p);
  for (const [slug,id,lang,count] of tests) {
   assert((await p.goto(base+'reader/')).ok());
   const hub=p.locator('[data-reader-edition="'+slug+'"]');
   await hub.getByRole('link').last().click();
   if(slug!=='hanuman-chalisa') await p.locator('[data-book-contents] a').first().click();
   await p.waitForURL('**/reader/'+slug+'/chapter-1/');
   await p.locator('[data-reader-passage]').first().waitFor();
   assert.equal(await p.locator('[data-reader-passage]').count(),count);
   assert.equal(await p.locator('#'+id+' > .hdc-verse').getAttribute('lang'),lang);
   if (lang!=='awa') {
    await p.locator('[data-bookmark]').click();
    assert.equal(await p.locator('[data-bookmark]').getAttribute('aria-pressed'),'true',slug+' original text controls did not activate');
    await p.locator('[data-bookmark]').click();
   }
   if(width===390&&['ta','mr','as','ml','sa-Latn'].includes(lang)){
    await p.locator('[data-reader-options] summary').click();
    const field=p.locator('[data-reader-query]');
    const verse=p.locator('#'+id);
    const original=(await verse.locator('.hdc-verse').innerText()).trim().split(/\s+/).slice(0,1).join(' ');
    await field.fill(original);
    assert(await verse.isVisible());
    await field.fill('000-No such passage 000');
    await p.locator('[data-reader-empty]').waitFor();
    await field.fill('');
    assert(await verse.isVisible());
   }
   const credits=p.locator('details').filter({has:p.getByText('Edition and reuse',{exact:true})});
   await credits.locator('summary').click();
   assert(await credits.getByRole('link',{name:'Source manifest'}).isVisible());
   assert.equal(await credits.getByRole('link',{name:'Edition data'}).count(),1);
   for(const mode of ['abp-light','abp-dark']){
    await p.evaluate(m=>document.body.setAttribute('data-md-color-scheme',m),mode);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),slug+' overflows at '+width);
   }
   if(slug==='kaushitaki-upanishad-cowell-1861'){
    assert.equal(await p.locator('[data-reader-parallel-controls]').count(),0);
    assert.equal(await p.locator('audio, [data-reader-listen]').count(),0);
    assert.match(await p.locator('[data-reader-translation-status]').textContent(),/Historical English translation preserved/);
    for(const [chapter,n] of [[2,15],[3,8],[4,19]]){
     await p.goto(base+'reader/'+slug+'/chapter-'+chapter+'/');
     assert.equal(await p.locator('[data-reader-passage]').count(),n);
     assert.equal(await p.locator('article[data-reader-passage] > p.hdc-verse[lang="en"]').count(),n);
     assert.equal(await p.locator('[data-reader-passage-source]').count(),n);
     assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    }
   }
   if(slug==='maitri-upanishad-muller-1884'){
    assert.equal(await p.locator('[data-reader-parallel-controls], audio, [data-reader-listen]').count(),0);
    assert.match(await p.locator('[data-reader-translation-status]').textContent(),/Historical English translation preserved/);
    for(const [route,count,last] of [['chapter-6/',25,25],['chapter-6/part-2/',13,38],['chapter-7/',11,11]]){
     const chapter=route.startsWith('chapter-6')?6:7;
     assert((await p.goto(base+'reader/'+slug+'/'+route)).ok());
     assert.equal(await p.locator('[data-reader-passage]').count(),count);
     assert.equal(await p.locator('article[data-reader-passage] > p.hdc-verse[lang="en"]').count(),count);
     assert.equal(await p.locator('[data-reader-passage-source]').count(),count);
     assert(await p.locator('#'+slug+'-p'+chapter+'-'+last).isVisible());
     assert.equal(await p.locator('[data-reader-parallel-controls], audio, [data-reader-listen]').count(),0);
     for(const mode of ['abp-light','abp-dark']){
      await p.evaluate(m=>document.body.setAttribute('data-md-color-scheme',m),mode);
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),slug+' '+route+' overflows at '+width);
     }
    }
   }
   if(slug==='kena-upanishad-muller-1879'){
    assert.equal(await p.locator('[data-reader-parallel-controls], audio, [data-reader-listen]').count(),0);
    assert.match(await p.locator('[data-reader-translation-status]').textContent(),/Historical English translation preserved/);
    for(const [chapter,n] of [[2,5],[3,12],[4,9]]){
     await p.goto(base+'reader/'+slug+'/chapter-'+chapter+'/');
     assert.equal(await p.locator('[data-reader-passage]').count(),n);
     assert.equal(await p.locator('article[data-reader-passage] > p.hdc-verse[lang="en"]').count(),n);
     assert.equal(await p.locator('[data-reader-passage-source]').count(),n);
     assert(await p.locator('#'+slug+'-p'+chapter+'-'+n).isVisible());
     assert.equal(await p.locator('[data-reader-parallel-controls], audio, [data-reader-listen]').count(),0);
     for(const mode of ['abp-light','abp-dark']){
      await p.evaluate(m=>document.body.setAttribute('data-md-color-scheme',m),mode);
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),slug+' '+chapter+' overflows at '+width);
     }
    }
   }
   if(slug==='chandogya-upanishad'){
    assert.equal(await credits.getByRole('link',{name:'CC BY-SA 4.0',exact:true}).getAttribute('href'),'https://creativecommons.org/licenses/by-sa/4.0/');
    assert(await credits.getByRole('link',{name:'Pinned source revisions and contributor histories (JSON)'}).isVisible());
    assert.equal(await p.locator('audio').count(),0);
    for(let chapter=2;chapter<=8;chapter++){
     assert((await p.goto(base+'reader/'+slug+'/chapter-'+chapter+'/')).ok());
     assert(await p.locator('#chandogya-'+chapter+'-1-1').isVisible());
     assert.equal(await p.locator('#chandogya-'+chapter+'-1-1 > .hdc-verse').getAttribute('lang'),'sa');
     assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
     assert.equal(await p.locator('audio').count(),0);
    }
    assert((await p.goto(base+'reader/'+slug+'/chapter-8/part-3/')).ok());
    assert(await p.locator('#chandogya-closing-invocation').isVisible());
    assert(await p.locator('#chandogya-colophon').isVisible());
   }
   if(slug==='kaushitaki-upanishad'){
    assert.equal(await credits.getByRole('link',{name:'Public domain (historical Sanskrit text)',exact:true}).getAttribute('href'),'https://creativecommons.org/publicdomain/mark/1.0/');
    assert(await credits.getByRole('link',{name:'Historical print source locators and variant references (JSON)'}).isVisible());
    for(const [chapter,n] of [[1,7],[2,15],[3,8],[4,20]]){
     assert((await p.goto(base+'reader/'+slug+'/chapter-'+chapter+'/')).ok());
     assert.equal(await p.locator('[data-reader-passage]').count(),n);
     assert.equal(await p.locator('article[data-reader-passage] > p.hdc-verse[lang="sa"]').count(),n);
     assert.equal(await p.locator('[data-reader-passage-source]').count(),n);
     assert.equal(await p.locator('audio').count(),0);
     assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
     if(chapter===2){
      assert.match(await p.locator('#kaushitaki-upanishad-1861-2-4 [data-reader-passage-source]').textContent(),/वातादा/);
      assert.match(await p.locator('#kaushitaki-upanishad-1861-2-11 [data-reader-passage-source]').textContent(),/ऋजीषि|नृजीषि/);
     }
     if(chapter===4) assert.match(await p.locator('#kaushitaki-upanishad-1861-4-20 [data-reader-passage-source]').textContent(),/पर्यैतथो/);
    }
   }
   if(slug==='manache-shlok-1891'){
    assert.equal(await credits.getByRole('link',{name:'Public domain (historical Marathi text)',exact:true}).getAttribute('href'),'https://creativecommons.org/publicdomain/mark/1.0/');
    assert(await credits.getByRole('link',{name:'Historical print source locators and variant references (JSON)'}).isVisible());
    assert.equal(await p.locator('audio, [data-reader-listen]').count(),0);
    assert((await p.goto(base+'reader/'+slug+'/chapter-16/')).ok());
    assert.equal(await p.locator('[data-reader-passage]').count(),10);
    assert.equal(await p.locator('#manache-shlok-1891-196 > .hdc-verse').getAttribute('lang'),'mr');
    assert.match(await p.locator('#manache-shlok-1891-196 [data-reader-passage-source]').textContent(),/सर्वें.*सर्व/);
    assert(await p.locator('#manache-shlok-1891-205').isVisible());
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.equal(await p.locator('audio, [data-reader-listen]').count(),0);
   }
   if(slug==='hanuman-chalisa'&&width===390){
    await p.goto(base+'works/hanuman-chalisa/');
    await p.getByRole('link',{name:'Read the complete original Awadhi text'}).click();
    await p.waitForURL('**/reader/hanuman-chalisa/chapter-1/');
    await p.locator('[data-reader-options] summary').click();
    await p.locator('[data-reader-query]').fill('Chaupai 40');
    await p.waitForFunction(()=>[...document.querySelectorAll('[data-reader-passage]')].filter(x=>!x.hidden).length===1);
    await p.locator('[data-bookmark]').click();
    await p.locator('[data-reader-cite]').click();
    await p.waitForFunction(()=>/citation/i.test(document.querySelector('[data-reader-status]').textContent)||!document.querySelector('[data-reader-citation]').hidden);
    await p.goto(base+'reader/');
    const resume=p.locator('[data-reader-hub-continue]');
    await resume.waitFor();
    assert.match(await resume.getAttribute('href'),/chapter-1\/#chalisa-chaupai-40$/);
    await resume.click(); await p.waitForURL('**/#chalisa-chaupai-40');
    assert.equal(await p.locator('[data-bookmark]').getAttribute('aria-pressed'),'true');
   }
  }
  assert.deepEqual(errors,[]);
  await p.close();
 }
 const library=await browser.newPage({viewport:{width:390,height:850},serviceWorkers:'block',reducedMotion:'reduce'});
 await route(library);
 assert((await library.goto(base+'library/')).ok());
 const retained=await library.locator('.abp-book h3').allTextContents();
 const migration=library.locator('[data-library-reader-migration]');
 const readerHub=await browser.newPage({viewport:{width:390,height:850},serviceWorkers:'block'});
 await route(readerHub);
 assert((await readerHub.goto(base+'reader/')).ok());
 const brahmaHosted=await readerHub.locator('[data-reader-edition="brahma-sutra"]').count()===1;
 await readerHub.close();
 const expectedRetained=brahmaHosted?52:53;
 assert(!retained.includes('Chandogya Upanishad'));
 assert(!retained.includes('Kaushitaki Upanishad'));
 assert(!retained.includes("Adhyatma Ramayanam Kilippattu"));
 assert(!retained.includes("Kaivalya Upanishad"));
 assert(retained.includes("Atharva Veda"));
 assert.equal(await library.getByRole("link",{name:"Read here: Narayana Upanishad"}).count(),1);
 assert(retained.includes("Shvetashvatara Upanishad"));
 assert(retained.includes("Paduka Panchaka"));
 assert.equal(await library.getByRole("link",{name:"Read the 1924 original in Sacred Reader"}).count(),1);
 assert.equal(await library.getByRole("link",{name:"Read the 1917 original in Sacred Reader"}).count(),1);
 assert.equal(await library.locator('a[href="https://gretil.sub.uni-goettingen.de/gretil/corpustei/transformations/html/sa_zvetAzvataropaniSad.htm"]').count(),1);
 assert.equal(await library.getByRole("link",{name:"Read the distinct Paippalāda recension in Sacred Reader"}).count(),1);
 for(const title of ['Sundara Kanda','Narayaniya (Mahabharata)','Sanatsujatiya','Yajnavalkya Smriti']) assert(!retained.includes(title));
 assert.equal(retained.includes('Brahma Sutras'),!brahmaHosted);
 assert(retained.includes('Shankara Brahma Sutra Bhashya'),'Separate commentary is not the hosted root text');
 assert.equal(retained.length,expectedRetained,'Only verified hosted editions leave the 80-card Library');
 assert.equal(new Set(retained).size,expectedRetained);
 for(const title of ['Bhagavad Gita','Hanuman Chalisa','Gunamala','Mahabharata','Valmiki Ramayana','Ramcharitmanas','Hatha Yoga Pradipika','Devi Mahatmya'])
  assert(!retained.includes(title),title+' must no longer be a duplicate card');
 for(const title of ['Dnyaneshwari','Srimad Bhagavata Purana'])
  assert(retained.includes(title),title+' must stay until a complete on-site edition is verified');
 assert.equal(await library.locator('[data-library-hosted-only]').count(),0);
 const moved=library.locator('[data-library-moved-list]');
 const movedCount=80-expectedRetained;
 assert.equal(await moved.locator('[data-library-moved-title]').count(),movedCount);
 assert.equal(await moved.getAttribute('open'),null);
 await library.locator('#hdc-library-query').fill('Chandogya Upanishad');
 assert.equal(await library.locator('.abp-book:visible').count(),0);
 assert.equal(await moved.locator('[data-library-moved-title]:visible').count(),1);
 assert.equal(await moved.getByRole('link',{name:'Read Chandogya Upanishad in Sacred Reader',exact:true}).evaluate(a=>a.href),base+'reader/chandogya-upanishad/');
 await library.locator('[data-library-clear]').click();
 await library.locator('#hdc-library-query').fill('Nārāyaṇīya');
 assert.equal(await library.locator('.abp-book:visible').count(),0);
 assert.equal(await moved.locator('[data-library-moved-title]:visible').count(),1);
 const narayaniya=moved.getByRole('link',{name:'Read Narayaniya (Mahabharata) in Sacred Reader',exact:true});
 assert.equal(new URL(await narayaniya.getAttribute('href'),library.url()).href,base+'reader/mahabharata/chapter-1649/');
 assert.equal(await library.locator('[data-library-count]').textContent(),'0 Library titles · 1 Sacred Reader title');
 await library.locator('[data-library-clear]').click();
 assert.equal(await moved.getAttribute('open'),null);
 const mark=library.locator('.abp-book').filter({has:library.getByRole('heading',{name:'Markandeya Purana',exact:true})});
 assert.equal(new URL(await mark.locator('[data-library-related-reader]').getAttribute('href'),library.url()).href,base+'reader/devi-mahatmya/');
 assert.match(await mark.textContent(),/not the whole Purāṇa/);
 assert.ok(await mark.locator('[data-book-action]').count()>0);
 await library.locator('#hdc-library-query').fill('Dnyaneshwari');
 assert.equal(await library.locator('.abp-book:visible').count(),1);
 await library.locator('[data-library-clear]').click();
 assert.equal(await library.locator('.abp-book:visible').count(),expectedRetained);
 await migration.getByRole('link',{name:'Open Sacred Reader'}).click();
 await library.waitForURL(base+'reader/');
 const embedded=library.locator('[data-reader-embedded-sections]');
 for(const [name,start] of [['Sundara Kanda','valmiki-ramayana/chapter-339/'],['Narayaniya (Mahabharata)','mahabharata/chapter-1649/'],['Sanatsujatiya','mahabharata/chapter-704/']]){
  const link=embedded.getByRole('link',{name,exact:true});
  const destination=base+'reader/'+start;
  assert.equal(new URL(await link.getAttribute('href'),library.url()).href,destination);
  assert((await library.request.get(destination)).ok());
  await link.click();
  await library.waitForURL(destination);
  await library.locator('[data-reader-passage]').first().waitFor();
  await library.goto(base+'reader/');
 }
 const resources=library.locator('[data-reader-library-resources]');
 assert.equal(await resources.locator('[data-book-action]').count(),brahmaHosted?36:32);
 assert.ok(await resources.locator('[data-book-action]').evaluateAll(links=>links.every(a=>a.target==='_blank' && a.rel.includes('noopener') && a.getAttribute('aria-description').includes('Internet needed'))));
 for(const slug of ['bhagavad-gita','hanuman-chalisa','gunamala','mahabharata','valmiki-ramayana','ramcharitmanas','hatha-yoga-pradipika','devi-mahatmya'])
  assert.equal(await library.locator('[data-reader-edition="'+slug+'"]').count(),1);
 await library.close();
 console.log('PASS migrated duplicates removed, '+expectedRetained+' other records retained, search count and Reader handoff correct');
 const nojs=await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:850}});
 await route(nojs);
 await nojs.goto(base+'reader/hanuman-chalisa/chapter-1/#chalisa-chaupai-40');
 assert.equal(await nojs.locator('[data-reader-passage]').count(),43);
 assert(await nojs.locator('#chalisa-chaupai-40').isVisible());
 await nojs.goto(base+'reader/hatha-yoga-pradipika/chapter-4/part-5/#hatha-yoga-4-114');
 assert.equal(await nojs.locator('[data-reader-passage]').count(),14);
 assert(await nojs.locator('#hatha-yoga-4-114').isVisible());
 await nojs.goto(base+'reader/devi-mahatmya/chapter-13/#devi-mahatmya-13-17');
 assert.equal(await nojs.locator('[data-reader-passage]').count(),17);
 assert(await nojs.locator('#devi-mahatmya-13-17').isVisible());
 await nojs.goto(base+'reader/kaushitaki-upanishad-cowell-1861/chapter-4/#kaushitaki-upanishad-cowell-1861-4-19');
 assert.equal(await nojs.locator('[data-reader-passage]').count(),19);
 assert(await nojs.locator('#kaushitaki-upanishad-cowell-1861-4-19').isVisible());
 await nojs.goto(base+'reader/maitri-upanishad-muller-1884/chapter-6/part-2/#maitri-upanishad-muller-1884-p6-38');
 assert.equal(await nojs.locator('[data-reader-passage]').count(),13);
 assert(await nojs.locator('#maitri-upanishad-muller-1884-p6-38').isVisible());
 assert.equal(await nojs.locator('[data-reader-passage-source]').count(),13);
 await nojs.goto(base+'reader/kena-upanishad-muller-1879/chapter-4/#kena-upanishad-muller-1879-p4-9');
 assert.equal(await nojs.locator('[data-reader-passage]').count(),9);
 assert(await nojs.locator('#kena-upanishad-muller-1879-p4-9').isVisible());
 assert.equal(await nojs.locator('[data-reader-passage-source]').count(),9);
 await nojs.goto(base+"library/");
 const nojsShelves=nojs.locator("[data-library-shelves]");
 assert.equal(await nojsShelves.isVisible(),true,"Static shelf navigation remains available without JavaScript");
 await nojsShelves.locator("summary").click();
 assert.ok(await nojsShelves.locator("nav a:visible").count()>0);
 await nojs.close();
 const offlineContext=await browser.newContext({serviceWorkers:'allow'});
 const offlinePage=await offlineContext.newPage();
 try {
  await offlinePage.goto(base+'reader/');
  await offlinePage.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
  const seen=base+'reader/hanuman-chalisa/chapter-1/';
  const second=base+'reader/gunamala/chapter-1/';
  const latest=base+'reader/devi-mahatmya/chapter-13/';
  const unseen=base+'reader/katha-upanishad/chapter-2/';
  for(const url of [seen,second,latest,unseen])
   assert.equal(await offlinePage.evaluate(async u=>Boolean(await caches.match(u)),url),false,'No Reader chapter is precached');
  // Material's instant navigation reads HTML through a same-origin fetch,
  // which is not a document navigation from the service worker's perspective.
  for(const url of [seen,second,latest]) {
   assert(await offlinePage.evaluate(async u=>(await fetch(u)).ok,url));
   assert(await offlinePage.evaluate(async u=>Boolean(await caches.match(u)),url),url+' was not retained after an instant HTML fetch');
  }
  assert.equal(await offlinePage.evaluate(async u=>Boolean(await caches.match(u)),unseen),false);
  await offlineContext.setOffline(true);
  await offlinePage.goto(seen+'#chalisa-chaupai-40');
  assert.equal(await offlinePage.locator('[data-reader-passage]').count(),43);
  await offlinePage.goto(second);
  assert.equal(await offlinePage.locator('[data-reader-passage]').count(),5);
  await offlinePage.goto(latest+'#devi-mahatmya-13-17');
  assert.equal(await offlinePage.locator('[data-reader-passage]').count(),17);
  assert(await offlinePage.locator('#devi-mahatmya-13-17').isVisible());
  console.log('PASS real installed worker: newly added Reader editions retained after instant HTML fetch without precaching unvisited chapters');
 } finally {await offlineContext.close();}

 console.log('PASS '+tests.length+' native routes and edition credits, 320/390/1440 both modes, Awadhi search/bookmark/citation/resume, and all 43 without JS');
} finally { await browser.close(); server.close(); }
