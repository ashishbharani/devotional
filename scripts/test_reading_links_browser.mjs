import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile, stat, mkdir} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
const site=path.resolve('site'), shots='work/reading-links';
const raw=JSON.parse(await readFile('data/collection.json','utf8'));
const readers=JSON.parse(await readFile('hooks/library_readers.json','utf8'));
const edition=JSON.parse(await readFile('hooks/library_v15.json','utf8'));
const existing=raw.library.flatMap(s=>s.books);
const books=existing.concat(edition.shelves.flatMap(s=>s.books));
const labels={open:'EXTERNAL EDITION',english:'ENGLISH',hindi:'HINDI',sanskrit:'SANSKRIT',
 find_english:'FIND EN',find_hindi:'FIND HI',find_text:'FIND TEXT',listen:'FIND RECORDINGS'};
const native=new Map([['Bhagavad Gita','bhagavad-gita'],['Valmiki Ramayana','valmiki-ramayana'],['Ramcharitmanas','ramcharitmanas'],['Mahabharata','mahabharata']]);
const sanskritTitle='Shvetashvatara Upanishad';
const sanskritSource='https://gretil.sub.uni-goettingen.de/gretil/corpustei/transformations/html/sa_zvetAzvataropaniSad.htm';
const sanskritActions=['english','find_text','find_hindi','listen','sanskrit'];
const sampled=new Set(['Chandogya Upanishad','Adhyatma Ramayanam Kilippattu','Garga Samhita','Padma Samhita']);
const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://localhost');
 assert.ok(url.pathname.startsWith('/devotional/'));
 let file=path.resolve(site,decodeURIComponent(url.pathname.slice(12)));
 assert.ok(file===site||file.startsWith(site+path.sep));
 if((await stat(file)).isDirectory())file=path.join(file,'index.html');
 res.writeHead(200,{'Content-Type':({'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.wasm':'application/wasm'})[path.extname(file)]||'application/octet-stream'}).end(await readFile(file));
}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}/devotional/`;
const browser=await chromium.launch({...(process.env.PANCHANG_BROWSER?{executablePath:process.env.PANCHANG_BROWSER}:{})});
await mkdir(shots,{recursive:true});
try {
 for(const width of [320,768,1440]) {
  const context=await browser.newContext({viewport:{width,height:1000},serviceWorkers:'block',reducedMotion:'reduce'});
  // Real reading samples are separately verified by the opt-in live audit.
  // Here we test our handoff without external network/login dependencies.
  await context.route('https://**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:'<title>External destination fixture</title>'}));
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  for(const route of ['', 'library/']) {
   await page.goto(base+route);
   if(!route)await page.locator('.abp-home-library > summary').click();
   assert.equal(await page.locator('.abp-book').count(),80);
   if(route) {
     const firstBook=await page.locator('.abp-book h3').first().boundingBox();
     assert.ok(firstBook && firstBook.y<850,`the first real title is visible without scrolling at ${width}px (top: ${firstBook?.y ?? "missing"}px)`);
   }
   for(const b of books) {
    const card=page.locator('.abp-book').filter({has:page.getByRole('heading',{name:b.title,exact:true})});
    assert.equal(await card.count(),1);
    const actions=await card.locator('[data-book-action]').evaluateAll(links=>links.map(link=>link.dataset.bookAction).sort());
    const expectedActions=b.title===sanskritTitle?sanskritActions:Object.keys(b.links);
    assert.equal(expectedActions.length,b.title===sanskritTitle?5:4,b.title);
    assert.deepEqual(actions,[...expectedActions].sort(),b.title);
    const readHere=card.locator('[data-book-reader]');
    assert.equal(await readHere.count(),native.has(b.title)?1:0);
    if(native.has(b.title)) {
      assert.equal(await readHere.getAttribute('target'),null);
      const dest=new URL(await readHere.getAttribute('href'),page.url());
      assert.equal(dest.pathname,`/devotional/reader/${native.get(b.title)}/`);
      assert.equal((await page.request.get(dest.href)).status(),200);
    }
    const override=readers[b.title]||{};
    for(const key of expectedActions) {
     const link=card.locator(`[data-book-action="${key}"]`);
     assert.equal((await link.locator('span').textContent()).trim(),labels[key]);
     const expected=b.title===sanskritTitle&&key==='sanskrit'?sanskritSource:override[key]||b.links[key];
     assert.equal(await link.getAttribute('href'),expected);
     assert.equal(await link.getAttribute('target'),'_blank');
     assert.equal(await link.getAttribute('rel'),'noopener noreferrer');
     assert.match(await link.getAttribute('aria-label'),/opens in a new tab/);
     const host=new URL(expected).hostname.replace(/^www\./,'');
     const kind=key.startsWith('find_')?'edition-search':key==='listen'?'audio-search':'source';
     const cue=kind==='edition-search'?'Web search':kind==='audio-search'?'YouTube search':host;
     assert.equal(await link.getAttribute('data-book-link-kind'),kind);
     assert.equal(await link.getAttribute('aria-description'),cue + '. Internet needed.');
     assert.equal(await link.locator('small').innerText(),cue + ' · Internet needed');
     if(key.startsWith('find_') || key==='listen') {
      const visible=(await link.locator('span').innerText()).trim();
      assert.ok((await link.getAttribute('aria-label')).startsWith(visible+': '),
       'The spoken name must begin with the visible FIND label');
     }
     if((existing.includes(b)&&key==='english')||sampled.has(b.title)||(b.title===sanskritTitle&&key==='sanskrit')) {
      const pending=page.waitForEvent('popup');await link.click();const popup=await pending;
      await popup.waitForLoadState();assert.equal(popup.url(),new URL(expected).href);await popup.close();
      const box=await link.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width+1);
     }
    }
   }
   assert.equal(await page.locator('iframe,dialog.abp-library-reader').count(),0,'rejected in-page reader must not return');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   const card=page.locator('.abp-book').filter({has:page.getByRole('heading',{name:'Valmiki Ramayana',exact:true})});
   await card.screenshot({path:`${shots}/${route?'library':'home'}-${width}.png`});
   console.log(`PASS ${route||'home'} ${width}px: 80 books, 321 correct links, safe sampled popups, Listen/Hindi preserved, no iframe or overflow`);
  }
  await page.goto(base);
  await page.locator('.udhc-category').filter({hasText:'Vrat Katha & Parayan'}).click();
  await page.waitForURL('**/vrat-katha-parayan/');
  for(const id of ['vrat-katha','parayan','vrata-observances']) {
   assert.ok(await page.locator('#'+id).isVisible());
  }
  const hubLinks=await page.locator('.abp-page .abp-cards a').evaluateAll(a=>a.map(x=>({text:x.textContent,url:x.href})));
  assert.ok(hubLinks.some(x=>x.text==='Parayan'));
  assert.ok(hubLinks.some(x=>x.text==='Katha / Vrat Katha'));
  assert.ok(await page.locator('.abp-page .abp-card h3').first().evaluate(el=>el.getBoundingClientRect().width>100),'card content must fill its column, not the icon column');
  assert.equal(await page.locator('.abp-reading-footer a.abp-reading-link').count(),3,'all three footer links use the accessible collection-link style');
  assert.ok(await page.locator('.abp-reading-link').evaluateAll(a=>a.every(el=>el.getBoundingClientRect().height>=44)),'new collection and footer links have 44px touch targets');
  for(const name of ['Parayan','Katha / Vrat Katha']) {
   const link=page.getByRole('link',{name,exact:true});
   const destination=new URL(await link.getAttribute('href'),page.url()).href;
   await link.click();await page.waitForURL(destination);
   await page.locator('tr[data-work-id]').first().waitFor();
   assert.ok(await page.locator('h1').isVisible());
   assert.ok((await page.locator('tr[data-work-id]').count())>0,'canonical catalogue rows actually load');
   await page.goBack();await page.locator('#vrat-katha').waitFor();
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.locator('.abp-page').screenshot({path:`${shots}/hub-${width}.png`});
  await page.locator('#vrat-katha').scrollIntoViewIfNeeded();
  await page.screenshot({path:`${shots}/hub-top-${width}.png`});
  assert.deepEqual(errors,[]);await context.close();
  console.log(`PASS discovery hub ${width}px: homepage tile, both canonical reading groups, browser Back, no overflow/JS errors`);
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
