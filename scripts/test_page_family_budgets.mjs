// Controlled guest performance budgets. Run against the same strict output used for release.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {chromium} from 'playwright';

// Separate limits are deliberate: static reading should not inherit WASM allowances.
// KiB and ms are lab budgets, not a promise of real-world Core Web Vitals.
// Darshan is a distinct room at #darshan; bare Home intentionally hides this scene.
const families = [
  {name:'art', page:'#darshan', visible:'.temple-shot > img#shrine-plate', kib:2250, requests:140, readyMs:12000},
  {name:'art-active', page:'#darshan', visible:'.temple-shot > img#shrine-plate', kib:2250, requests:140, readyMs:12000, motion:'no-preference'},
  {name:'search', page:'find/', visible:'#abp-q', kib:1700, requests:130, readyMs:10000},
  {name:'reader', page:'reader/bhagavad-gita/chapter-2/', visible:'article#gita-2-47[data-reader-passage] > h2', kib:1550, requests:125, readyMs:10000},
  {name:'reader-paippalada', page:'reader/atharvaveda-paippalada/chapter-1/', visible:'article#atharvaveda-paippalada-1-1-1[data-reader-passage] > h2', kib:1550, requests:125, readyMs:10000},
  {name:'reader-malayalam', page:'reader/adhyatma-ramayanam-kilippattu/chapter-1/', visible:'article#adhyatma-ramayanam-kilippattu-1-0-1[data-reader-passage] > h2', kib:1550, requests:125, readyMs:10000},
  {name:'reader-kaivalya', page:'reader/kaivalya-upanishad/chapter-1/', visible:'article#kaivalya-adyar-1[data-reader-passage] > h2', kib:1550, requests:125, readyMs:10000},
  {name:'calculator', page:'tools/indian-ephemeris/', visible:'table[aria-label*="Navagraha positions"]', kib:3600, requests:165, readyMs:22000}
];
const socket=createServer();
await new Promise(resolve=>socket.listen(0,'127.0.0.1',resolve));
const port=socket.address().port;
await new Promise(resolve=>socket.close(resolve));
const server=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{
  env:{...process.env,HDC_PREVIEW_PORT:String(port),HDC_PREVIEW_GZIP:'1'},stdio:['ignore','pipe','inherit']
});
const base='http://127.0.0.1:'+port+'/devotional/';
const origin=new URL(base).origin;
let browser;
const results=[];
try {
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(([code])=>{throw Error('preview exited '+code);})]);
  browser=await chromium.launch();
  for(const f of families){
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block',reducedMotion:f.motion||'reduce'});
    try{
      await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
      const page=await context.newPage();
      const session=await context.newCDPSession(page);
      await session.send('Network.enable');
      await session.send('Network.setCacheDisabled',{cacheDisabled:true});
      await session.send('Network.emulateNetworkConditions',{offline:false,latency:120,downloadThroughput:200000,uploadThroughput:93750});
      await session.send('Emulation.setCPUThrottlingRate',{rate:4});
      const local=new Map(),failed=[],errors=[],resources=[];
      let transferBytes=0,completedRequests=0;
      session.on('Network.requestWillBeSent',e=>{if(e.request.url.startsWith(origin+'/'))local.set(e.requestId,e.request.url);});
      session.on('Network.loadingFinished',e=>{if(local.has(e.requestId)){transferBytes+=e.encodedDataLength;completedRequests++;resources.push({path:new URL(local.get(e.requestId)).pathname,bytes:e.encodedDataLength});}});
      page.on('pageerror',e=>errors.push(e.message));
      page.on('response',r=>{if(r.url().startsWith(origin+'/')&&r.status()>=400)failed.push(r.status()+' '+new URL(r.url()).pathname);});
      const start=performance.now();
      const response=await page.goto(base+f.page,{waitUntil:'domcontentloaded'});
      assert.equal(response?.status(),200,`expected compiled ${f.name} page at ${f.page || '/'}`);
      const surface=f.name==='calculator'?page.getByRole('table',{name:/Navagraha positions/}):page.locator(f.visible).first();
      await surface.waitFor({timeout:30000});
      if(f.name==='art'||f.name==='art-active'){
        const dimensions=await surface.evaluate(async image=>{
          await image.decode();
          return [image.naturalWidth,image.naturalHeight];
        });
        assert.deepEqual(dimensions,[1672,941],'decoded approved Ganesha hero artwork');
      }
      if(f.name==='search')await surface.focus();
      const readinessMs=Math.round(performance.now()-start);
      const expectedBellFiles=["bell-film.mp4","bell-film.webm","bell-film-matte.png"];
      const supersededBellFiles=["bell-clean-403057985705dcc0.png","bell-clean-dfc8c0e5cd0fcd81.png","bell-clean-625f22b3a62266ef.png","bell-clean-d0c895b8adf63c14.png"];
      if(f.name==='art-active')await page.waitForFunction(()=>{const b=document.querySelector('#temple-bell');return b?.dataset.bellPreparation==='ready'&&!b.disabled;},undefined,{timeout:30000});
      await page.waitForLoadState('networkidle',{timeout:30000});
      const receipt={family:f.name,bytes:transferBytes,requests:completedRequests,readinessMs,budget:f,
        errors:[...errors],failed:[...failed],resources:[...resources].sort((a,b)=>b.bytes-a.bytes)};
      for (const name of ['abp-ask-library.js','abp-directory.js','abp-gita-picker.js','abp-japa.js','abp-daily.js'])
        assert(!resources.some(r=>r.path.endsWith('/'+name)), 'irrelevant page omitted feature script '+name);
      if(f.name==='search'){
        const sharedCss=receipt.resources.filter(r=>/\/stylesheets\/hdc-preview-[a-f0-9]{16}\.css$/.test(r.path));
        assert.equal(sharedCss.length,1,'cold guest requests the stable shared stylesheet exactly once');
        const metadata=url=>/\/assets\/(works-index|universal-search(?:-lite)?)\.json$/.test(new URL(url).pathname);
        assert.ok(![...local.values()].some(metadata),'idle Find does not download the deep catalogue');
        const typedAt=performance.now();
        await surface.pressSequentially('Hanuman Chalisa');
        assert.equal(await surface.inputValue(),'Hanuman Chalisa','cold guest Find accepts keyboard input');
        receipt.firstTypingMs=Math.round(performance.now()-typedAt);
        // Keep the cold load and useful keyboard input throttled. The full
        // catalogue is fetched only after explicit action; separately enforce
        // a measured full-search transfer and latency budget on this same profile.
        const catalogues=['works-index.json','universal-search-lite.json'].map(name=>
          page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/assets/'+name),{timeout:30000}));
        const requested=page.waitForEvent('request',{predicate:r=>metadata(r.url()),timeout:30000});
        const fullStart=performance.now();
        await page.getByRole('button',{name:'Search full catalogue',exact:true}).click();
        await requested;
        for(const response of await Promise.all(catalogues)){
          assert.equal(response.status(),200,new URL(response.url()).pathname);
          assert.equal(await response.finished(),null,'catalogue response body finished');
        }
        await page.waitForURL(url=>url.pathname===new URL('find/',base).pathname&&url.searchParams.get('w')==='Hanuman Chalisa',{timeout:45000});
        await page.locator('#abp-results tr').first().waitFor({timeout:45000});
        receipt.firstFullSearchMs=Math.round(performance.now()-fullStart);
        receipt.fullIndexBytes=resources.filter(r=>metadata(new URL(r.path,origin).href)).reduce((n,r)=>n+r.bytes,0);
        assert.equal(resources.some(r=>r.path.endsWith('/assets/universal-search.json')),false,'fast path does not fetch redundant full index');
        assert.ok(receipt.fullIndexBytes<=4500000, 'full catalogue index transport <=4.5 MB');
        assert.ok(receipt.firstFullSearchMs<=35000, 'cold full search <=35 seconds on the existing slow-mobile profile');
        assert.equal(await page.getByRole('button',{name:'Retry search',exact:true}).isVisible(),false,'full catalogue completed without retry');
      }
      if(f.name==='art'||f.name==='art-active'){
        const emblem=receipt.resources.filter(r=>/\/header-living-light-(?:128|256)-[a-f0-9]{16}\.webp$/.test(r.path));
        assert.equal(emblem.length,1,'cold Darshan requests one responsive header emblem');
        assert.ok(emblem[0].path.endsWith('/header-living-light-128-77fbaeefa5654685.webp'),'1x mobile Darshan uses approved 128px emblem');
        assert.ok(emblem[0].bytes<32*1024,'cold Darshan emblem wire budget');
        assert.ok(!receipt.resources.some(r=>r.path.endsWith('/31adb186ec68cff4.png')),'cold Darshan does not also download original PNG');
        const brand=page.locator('.taskbar .brand img');
        await brand.evaluate(image=>image.decode());
        assert.equal(await brand.evaluate(image=>image.currentSrc),new URL('assets/images/hdc-brand/header-living-light-128-77fbaeefa5654685.webp',base).href);
        receipt.emblemWireBytes=emblem[0].bytes;
        const part='assets/living-light/1a4c877e0e4094ea.webp';
        const asset=new URL(part,base).href;
        assert.ok(![...local.values()].includes(asset),'cold Darshan does not request the hidden Library artwork');
        const hiddenMasters=['cba36562bab55481.webp','dhc-reader-lamp-room.webp','9c861220c8d146bc.webp'];
        assert.ok(![...local.values()].some(url=>hiddenMasters.some(name=>url.endsWith('/'+name))),'cold Darshan relies on uncropped atlas derivatives instead of hidden full masters');

        const requested=page.waitForResponse(r=>r.url()===asset && r.status()===200);
        await page.goto(base+'#library');
        const manuscript=page.locator('#library img[src="'+part+'"]');
        await manuscript.scrollIntoViewIfNeeded();
        await manuscript.waitFor({state:'visible'});
        await requested;
        assert.deepEqual(await manuscript.evaluate(async image=>{
          await image.decode();
          return [image.currentSrc,image.naturalWidth,image.naturalHeight];
        }),[asset,1536,1024],'Library still shows the same decoded manuscript');
        await page.goBack();
        await surface.waitFor({state:'visible'});
        const fallback=await browser.newContext({javaScriptEnabled:false});
        try{
          const guest=await fallback.newPage();
          await guest.goto(base);
          const library=guest.locator('noscript a[href="./library/"]').first();
          await library.waitFor({state:'visible'});
          await library.click();
          assert.equal(guest.url(),base+'library/','no-script Library still opens the standalone destination');
        }finally{await fallback.close();}
      }
      if(f.name.startsWith('reader')){
        const emblem=resources.filter(r=>/\/header-living-light-(?:128|256)-[a-f0-9]{16}\.webp$/.test(r.path));
        assert.equal(emblem.length,1,'cold Reader makes exactly one responsive header emblem request');
        assert.ok(emblem[0].path.includes('header-living-light-128-'),'1x mobile Reader uses the 128px lossless emblem');
        assert.ok(emblem[0].bytes<32*1024,'mobile emblem wire budget');
        assert.ok(!resources.some(r=>r.path.endsWith('/31adb186ec68cff4.png')),'cold Reader does not also load the original large PNG');
        assert.ok(![...local.values()].some(url=>/\/assets\/reader-books\/(?:atharvaveda-paippalada|adhyatma-ramayanam-kilippattu|kaivalya-upanishad|edition-sources-level50)[^/]*\.json$/.test(new URL(url).pathname)),
          'Cold Reader page must not request complete corpus or scholarly witness data');
      }
      const bellResources=resources.filter(r=>expectedBellFiles.some(name=>r.path.endsWith('/'+name)));
      if(f.name==='art-active'){
        const names=bellResources.map(r=>r.path.split('/').pop());
        assert.equal(names.length,2,'active Darshan requests one silent film and one matte');
        assert.equal(names.filter(n=>n==='bell-film-matte.png').length,1);
        assert.equal(names.filter(n=>n==='bell-film.mp4'||n==='bell-film.webm').length,1);
        assert(bellResources.reduce((sum,r)=>sum+r.bytes,0)<700*1024,'bounded silent film and matte transfer');
      }else assert.equal(bellResources.length,0,'no bell assets on reduced-motion or unrelated routes');
      assert(!resources.some(r=>supersededBellFiles.some(n=>r.path.endsWith('/'+n))),'no superseded cutout assets fetched');
      results.push(receipt);
    } catch (error) {
      results.push({family:f.name,budget:f,measurementError:String(error)});
    } finally { await context.close(); }
  }
  console.log(JSON.stringify(results,null,2));
  const violations=[];
  for(const r of results){
    if(r.measurementError){ violations.push(r.family+': '+r.measurementError); continue; }
    for(const [metric,value,limit] of [['wire bytes',r.bytes,r.budget.kib*1024],['requests',r.requests,r.budget.requests],['ready ms',r.readinessMs,r.budget.readyMs]]){
      if(!Number.isFinite(value)||value<=0||value>limit)violations.push(r.family+' '+metric+': '+value+' (maximum '+limit+')');
    }
    for(const error of [...r.errors,...r.failed])violations.push(r.family+': '+error);
  }
  assert.deepEqual(violations,[],'per-family guest budgets exceeded');
}finally{
  if(browser)await browser.close();
  server.kill();
}
