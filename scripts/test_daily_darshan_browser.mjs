import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const server = spawn(process.execPath,['scripts/serve_header_preview.mjs'],{env:{...process.env,HDC_PREVIEW_PORT:'4332'},stdio:['ignore','pipe','inherit']});
await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);});
const browser = await chromium.launch(), base='http://127.0.0.1:4332/devotional/';
await mkdir('work/daily-darshan',{recursive:true});
try {
  for (const width of [320,375,768,1024,1440]) for (const theme of ['abp-light','abp-dark']) {
    const context=await browser.newContext({viewport:{width,height:1000},serviceWorkers:'block',reducedMotion:'reduce'});
    await context.addInitScript(()=>localStorage.setItem('abp-japa-state-v1',JSON.stringify({count:27,target:108,name:'Private prayer'})));
    await context.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
    const page=await context.newPage(), errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{const path=new URL(r.url()).pathname;if(/\/javascripts\/abp-(?:daily|japa)\.js$/.test(path))requests.push(path);});
    await page.goto(base);
    await page.locator('[data-daily-resume]:visible').waitFor();
    assert.equal(requests.filter(p=>p.endsWith('/abp-daily.js')).length,1,'base-grade Daily retains one controller request');
    assert.equal(requests.filter(p=>p.endsWith('/abp-japa.js')).length,0,'Daily resume must not load the counter controller');
    await page.evaluate(t=>document.body.setAttribute('data-md-color-scheme',t),theme);
    assert.equal(await page.locator('h1').count(),1);
    assert.equal(await page.locator('.hdc-daily [data-panchang-view="summary"]').count(),1);
    assert.equal(await page.locator('[data-panchang-view="summary"]').count(),1,'never duplicate settings/calculation instances');
    assert.equal(await page.locator('[data-daily-count]').textContent(),'27');
    assert.equal(await page.locator('.hdc-daily-paths a').count(),7);
    const reader=page.getByRole('link',{name:'Sacred Reader Read sacred texts with private reading controls',exact:true});
    assert.equal(await reader.count(),1);
    const centered=await reader.evaluate(el=>{const a=el.getBoundingClientRect(),b=el.parentElement.getBoundingClientRect();return Math.abs((a.left+a.right)-(b.left+b.right))<3;});
    assert.ok(centered,'Reader card centered at every width');
    assert.equal(await page.locator('a[href*="sanctuary/"]').count(),0);
    for(const link of await page.locator('.hdc-daily-paths a').all()){
      assert.ok((await link.boundingBox()).height>=44);
      const url=new URL(await link.getAttribute('href'),base);
      assert.equal((await page.request.get(url.href)).status(),200,url.href);
    }
    await page.locator('.hdc-daily-paths a').first().focus();
    assert.equal(await page.locator('.hdc-daily-paths a').first().evaluate(el=>el===document.activeElement),true);
    assert.ok(await page.evaluate(()=>{
      const lum=color=>color.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
      const panel=getComputedStyle(document.querySelector('.udhc-home')).backgroundColor;
      return [...document.querySelectorAll('.hdc-daily-paths a,.hdc-daily-paths a span,.hdc-daily-note,.hdc-daily-resume a')].every(el=>{
        const card=el.closest('.hdc-daily-paths a'),bg=lum(card?getComputedStyle(card).backgroundColor:panel),fg=lum(getComputedStyle(el).color);
        return (Math.max(bg,fg)+.05)/(Math.min(bg,fg)+.05)>=4.5;
      });
    }),'all new card, note and resume text meets 4.5:1 including focused state');
    if ((width===320 && theme==='abp-light') || (width===1440 && theme==='abp-dark')) {
      await page.getByRole('button',{name:'Choose a verse'}).click();
      const chapter=page.locator('[data-gita-chapter]'),verse=page.locator('[data-gita-verse]');
      await chapter.waitFor();
      assert.equal(await chapter.locator('option').count(),18);
      await chapter.selectOption('2');
      await verse.selectOption('gita-2-46');
      await page.evaluate(()=>{
        dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
        dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
      });
      await page.getByRole('button',{name:'Next verse',exact:true}).click();
      assert.equal(await verse.inputValue(),'gita-2-47','restored controls keep their selected chapter and handlers');
      assert.match(await page.locator('[data-gita-link]').getAttribute('href'),/chapter-2\/#gita-2-47$/);
    }
    await page.locator('.hdc-daily').scrollIntoViewIfNeeded();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no overflow');
    assert.match(await page.locator('.udhc-hero-art img').getAttribute('src'),/temple-ghat-hero.webp$/);
    await page.screenshot({path:`work/daily-darshan/${width}-${theme}.png`});
    assert.deepEqual(errors,[]);
    assert.equal(JSON.parse(await page.evaluate(()=>localStorage.getItem('abp-japa-state-v1'))).count,27,'read-only resume');
    await context.close();console.log(`PASS Daily Darshan ${width}px ${theme}`);
  }
  const context=await browser.newContext({serviceWorkers:'block'}),page=await context.newPage();
  await page.goto(base);
  for(const value of [null,'{','null','{"count":-1}','{"count":"27"}','{"count":1e99}']){
    await page.evaluate(value=>{if(value===null)localStorage.removeItem('abp-japa-state-v1');else localStorage.setItem('abp-japa-state-v1',value);dispatchEvent(new StorageEvent('storage',{key:'abp-japa-state-v1'}));},value);
    assert.equal(await page.locator('[data-daily-resume]').isVisible(),false,'invalid/empty state is never a fake recommendation');
  }
  const other=await context.newPage();await other.goto(base+'japa-counter/');
  await other.evaluate(()=>localStorage.setItem('abp-japa-state-v1','{"count":108}'));
  await page.waitForFunction(()=>document.querySelector('[data-daily-count]').textContent==='108');
  await other.evaluate(()=>localStorage.removeItem('abp-japa-state-v1'));
  await page.waitForFunction(()=>document.querySelector('[data-daily-resume]').hidden);
  await page.evaluate(()=>{
    const get = Storage.prototype.getItem;
    Storage.prototype.getItem = function(key) {if(key==='abp-japa-state-v1')throw new Error('blocked');return get.call(this,key);};
    dispatchEvent(new Event('pageshow'));
  });
  assert.equal(await page.locator('[data-daily-resume]').isVisible(),false,'blocked storage keeps neutral paths usable');
  // Actual chapter interactions update the same local Reader store.
  await other.goto(base+'reader/bhagavad-gita/chapter-1/#gita-1-1');
  await other.locator('[data-bookmark]').click();
  const savedLink=page.locator('[data-daily-reader] a');
  await page.waitForFunction(()=>document.querySelector('[data-daily-reader] a')?.getAttribute('href')==='/devotional/reader/bhagavad-gita/chapter-1/#gita-1-1');
  assert.equal(await savedLink.isVisible(),true);
  assert.equal(await page.locator('[data-hdc-threshold] [data-daily-reader] a').count(),1, 'Resume lives in the home hero');
  await savedLink.click();
  await page.waitForURL(base+'reader/bhagavad-gita/chapter-1/#gita-1-1');
  await page.goto(base);
  await other.goto(base+'reader/ramcharitmanas/chapter-7/part-6/#manas-7-130');
  await other.locator('[data-read]').click();
  await page.waitForFunction(()=>document.querySelector('[data-daily-reader] a')?.getAttribute('href')==='/devotional/reader/ramcharitmanas/chapter-7/part-6/#manas-7-130');
  await savedLink.click();
  await page.waitForURL(base+'reader/ramcharitmanas/chapter-7/part-6/#manas-7-130');
  await page.goto(base);
  // No external, traversal, query-bearing or cross-scope saved link.
  for (const invalid of ['https://example.org/reader/book/chapter-1/','//example.org/reader/book/chapter-1/','/reader/book/chapter-1/','/devotional/reader/../reader/book/chapter-1/','/devotional/reader/book/chapter-1/?private=1']) {
    await page.evaluate(path=>{localStorage.setItem('hdc-reader-v1',JSON.stringify({lastPassage:'gita-1-1',lastReadingPath:path,passages:{'gita-1-1':{bookmark:true}}}));dispatchEvent(new StorageEvent('storage',{key:'hdc-reader-v1'}));},invalid);
    assert.equal(await page.locator('[data-daily-reader]').isVisible(),false);
  }
  await page.evaluate(()=>{localStorage.setItem('hdc-reader-v1','{"bookmark":true}');dispatchEvent(new StorageEvent('storage',{key:'hdc-reader-v1'}));});
  assert.equal(await savedLink.isVisible(),true,'legacy bookmark remains usable');
  assert.equal(new URL(await savedLink.getAttribute('href'),base).href,base+'reader/bhagavad-gita/chapter-2/#gita-2-47');
  assert.equal(await page.evaluate(()=>localStorage.getItem('hdc-reader-v1')),'{"bookmark":true}','resume reads but never migrates user records');
  await context.close();console.log('PASS invalid storage, guest fallback, cross-tab resume, exact chapter links, unsafe path rejection and legacy compatibility');
} finally {await browser.close();server.kill();}
