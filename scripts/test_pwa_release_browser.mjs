import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,stat,writeFile,readdir,readFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {layoutMetrics} from './lab_metrics.mjs';
import {runInNewContext} from 'node:vm';

// Exercise the actual worker template with deterministic storage/network failures.
// This is a focused VM regression, not a real browser quota observation.
{
 const handlers={},warn=[],online={ok:true,type:'basic',clone(){return this;}},cached={name:'cached'},offline={name:'offline'},failed={name:'network-error'};
 let mode='put-fails',net=true,reads=true,hasCache=false;
 const worker=(await readFile('hooks/sw.template.js','utf8')).replace('__UDHC_VERSION__','fixture').replace('__UDHC_SHELL__','[]').replace('__UDHC_READER_BOOKS__','["bhagavad-gita","hanuman-chalisa"]').replace('__HDC_PRACTICE_GRAPH__','{}').replace('__HDC_ACCOUNT_BUNDLES__','{}');
 const scope='https://example.test/devotional/';
 const api=runInNewContext(worker+'\n({networkFirst,staleWhileRevalidate})',{
  self:{registration:{scope},addEventListener:(name,fn)=>{handlers[name]=fn;}},
  URL,Response:{error:()=>failed},
  console:{warn:m=>warn.push(m)},
  fetch:async()=>{if(!net)throw Error('offline');return online;},
  caches:{open:async()=>{if(mode==='open-fails')throw Error('blocked');return {put:async()=>{if(mode==='put-fails')throw Error('quota');}};},
   match:async request=>{if(!reads)throw Error('blocked read');if(request===scope+'offline/')return offline;return hasCache?cached:undefined;}}
 });
 const request={url:scope+'reader/bhagavad-gita/chapter-1/',method:'GET',mode:'navigate'};
 assert.equal(await api.networkFirst(request,true),online,'quota failure must retain successful HTML');
 mode='open-fails';
 assert.equal(await api.networkFirst(request,true),online,'blocked cache must retain successful HTML');
 reads=false;
 assert.equal(await api.staleWhileRevalidate(request),online,'blocked cache read must still fetch online');
 assert.equal(warn.length,1,'cache-write warning is bounded');
 reads=true;net=false;hasCache=true;
 assert.equal(await api.networkFirst(request,true),cached,'offline visited page retained');
 hasCache=false;
 assert.equal(await api.networkFirst(request,true),offline,'uncached offline HTML uses offline page');
 assert.equal(await api.networkFirst({url:scope+'stylesheets/navigation.css'}),failed,'CSS failure must not return HTML');
 reads=false;
 assert.equal(await api.networkFirst(request,true),failed,'cache failure has explicit error fallback');
 net=true;reads=true;
 let response;
 handlers.fetch({request:{url:scope+'assets/translations/hi.json',method:'GET'},respondWith:value=>{response=value;}});
 assert.equal(await response,online,'selected locale pack retained after cache-write failure');
 handlers.fetch({request:{url:scope+'assets/works-index.json',method:'GET'},respondWith:value=>{response=value;}});
 assert.equal(await response,online,'search index response retained after cache-write failure');
 net=false;hasCache=true;
 handlers.fetch({request:{url:scope+'assets/works-index.json',method:'GET'},respondWith:value=>{response=value;}});
 assert.equal(await response,cached,'offline index retains its matching cached response');
 net=true;
 handlers.fetch({request:{url:scope+'assets/legacy-work-refs/a.json',method:'GET'},respondWith:value=>{response=value;}});
 assert.equal(await response,online,'v15 legacy reference shard survives cache-write failure');
 net=false;
 handlers.fetch({request:{url:scope+'assets/legacy-work-refs/a.json',method:'GET'},respondWith:value=>{response=value;}});
 assert.equal(await response,cached,'v15 legacy reference shard is available from offline cache');
 hasCache=false;
 handlers.fetch({request:{url:scope+'reader/bhagavad-gita/chapter-1/example.js',method:'GET'},respondWith:value=>{response=value;}});
 assert.equal(await response,failed,'Reader-subtree asset failure must not return HTML');
 handlers.fetch({request:{url:scope+'reader/bhagavad-gita/chapter-1/',method:'GET'},respondWith:value=>{response=value;}});
 assert.equal(await response,offline,'instant navigation chapter HTML gets the offline page');
 handlers.fetch({request:{url:scope+'reader/hanuman-chalisa/chapter-1/',method:'GET'},respondWith:value=>{response=value;}});
 assert.equal(await response,offline,'added Reader editions also use the document fallback');
 response=undefined;
 handlers.fetch({request:{url:scope+'reader/not-a-hosted-edition/chapter-1/',method:'GET'},respondWith:value=>{response=value;}});
 assert.equal(response,undefined,'unregistered Reader routes do not become cacheable instant HTML');
 console.log('PASS service-worker cache failure handling and response-type boundaries (17 focused cases)');
}

const server=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{env:{...process.env,HDC_PREVIEW_PORT:'4337'},stdio:['ignore','pipe','inherit']});
await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);});
const browser=await chromium.launch(),base='http://127.0.0.1:4337/devotional/';
await mkdir('work/release-qa',{recursive:true});
const report={scope:'Local lab only. Not physical-device installation, field LCP/INP/CLS or authenticated sync certification.',bytes:0,lab:[]};
try{
 const toolsMarkup=await readFile('site/tools/index.html','utf8');
 const living=/src="[^"]*abp-living-festivals[.]js/.test(toolsMarkup);
 const initial = ['javascripts/abp-local-state.js','javascripts/abp-practice-loader.js','javascripts/abp-discovery.js',
  'javascripts/abp-sharing.js','javascripts/abp-japa-history.js','javascripts/abp-section-shortcuts.js','stylesheets/practice.css',
  ...(living?['javascripts/abp-living-festivals.js','stylesheets/living-festivals.css','assets/festivals/living-scheduler.mjs','assets/festivals/living-presentation.mjs']:
  ['javascripts/abp-festivals.js','stylesheets/festivals.css','assets/festivals/themes.mjs'])];
 for(const path of initial) report.bytes+=(await stat('docs/'+path)).size;
 assert.ok(report.bytes<100*1024,'initial practice source stays below the existing 100 KiB budget');
 report.deferred={reader:(await stat('docs/javascripts/abp-practice.js')).size,journey:(await stat('docs/javascripts/abp-journeys.js')).size};
 assert.ok(report.deferred.reader<50*1024&&report.deferred.journey<25*1024,'cap each deferred module');
 {
  const lazy=await browser.newContext({serviceWorkers:'block'});
  const page=await lazy.newPage(), requests=[];
  page.on('request', request=>requests.push(new URL(request.url()).pathname));
  await page.goto(base+'find/');
  assert.ok(!requests.some(x=>x.endsWith('/abp-practice.js')||x.endsWith('/abp-journeys.js')),'non-practice pages load neither deferred module');
  await page.goto(base+'reader/bhagavad-gita/chapter-2/');
  await page.waitForFunction(()=>[...document.scripts].some(el=>el.src.endsWith('/abp-practice.js')));
  await page.goto(base+'journeys/');
  await page.locator('[data-journey-ready]').waitFor({state:'attached'});
  assert.ok(requests.some(x=>x.endsWith('/abp-journeys.js')),'Journey module loads when requested');
  await lazy.close();
 }
 const helpers=['sitemap.xml','assets/i18n.json','search/search_index.json',...(await readdir('site/assets/javascripts/workers')).filter(n=>/^search\..*\.min\.js$/.test(n)).map(n=>'assets/javascripts/workers/'+n)];
 const bundled=JSON.parse(await readFile('site/assets/stylesheet-bundle.json','utf8'));
 helpers.push(bundled.bundle,'assets/stylesheet-bundle.json');
 // Measure both decoded cache content and the compressible transfer size.
 // Full v15 section coverage makes the native index itself about 4 MiB.
 report.offlineHelperBytes=0;
 report.offlineHelperGzipBytes=0;
 for(const path of helpers){
  const bytes=await readFile('site/'+path);
  report.offlineHelperBytes+=bytes.length;
  report.offlineHelperGzipBytes+=gzipSync(bytes).length;
 }
 assert.ok(report.offlineHelperBytes<6*1024*1024,'decoded offline helpers stay below 6 MiB with full catalogue coverage');
 assert.ok(report.offlineHelperGzipBytes<1024*1024,'gzip-equivalent offline helper transfer stays below 1 MiB');
 for(const width of [375,768,1440]){
  const context=await browser.newContext({viewport:{width,height:1000},serviceWorkers:'block'});
  await context.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
  const page=await context.newPage();await page.addInitScript(()=>{
   window.__lab={lcp:null,shifts:[],sources:[],supported:PerformanceObserver.supportedEntryTypes};
   try{new PerformanceObserver(list=>{for(const entry of list.getEntries())window.__lab.lcp=entry.startTime;}).observe({type:'largest-contentful-paint',buffered:true});}catch(_){}
   try{new PerformanceObserver(list=>{for(const entry of list.getEntries()){
    window.__lab.shifts.push({startTime:entry.startTime,value:entry.value,hadRecentInput:entry.hadRecentInput});
    if(entry.value>.05&&window.__lab.sources.length<8)window.__lab.sources.push({startTime:entry.startTime,value:entry.value,nodes:entry.sources.map(s=>({tag:s.node?.nodeName,id:s.node?.id,class:s.node?.getAttribute?.('class'),previous:s.previousRect.toJSON(),current:s.currentRect.toJSON()}))});
   }}).observe({type:'layout-shift',buffered:true});}catch(_){}
  });
  await page.goto(base);await page.locator('img[src$="quiet-ghat-960.webp"], .udhc-hero-art img').first().evaluate(img=>img.decode());
  // A declared observation interval, not a readiness workaround. Snapshot before
  // screenshot capture so its instrumentation is outside the measurement.
  await page.waitForTimeout(1000);
  const sample=await page.evaluate(()=>({observedLcpMs:window.__lab.lcp,shifts:window.__lab.shifts,largeShiftSources:window.__lab.sources,supported:window.__lab.supported,visibility:document.visibilityState,domContentLoadedMs:performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd,resources:performance.getEntriesByType('resource').length}));
  const {shifts,...values}=sample;
  report.lab.push({width,...values,...layoutMetrics(shifts),notes:'Unthrottled localhost; external font CSS stubbed; 1000ms observation after load/image decode, before capture. Session-window lab CLS, not field CWV. INP not measured.'});
  await page.screenshot({path:`work/release-qa/lab-${width}.png`});
  await context.close();
 }
 // Existing approved Home emblem uses the same two responsive payloads as
 // inner headers. Verify exact bytes and native selection, not timing guesses.
 const homeMarkup=await readFile('site/index.html','utf8');
 const approvedHome=/<html[^>]*\bdata-living-light-home\b/.test(homeMarkup);
 if(process.env.HDC_CINEMATIC_REVIEW==='1'&&process.env.HDC_LIVING_FESTIVAL_RELEASE==='1')
  assert.ok(approvedHome,'approved Living Light profile must install literal Home');
 const emblemPaths={
  original:'assets/living-light/31adb186ec68cff4.png',
  small:'assets/images/hdc-brand/header-living-light-128-77fbaeefa5654685.webp',
  large:'assets/images/hdc-brand/header-living-light-256-cb9931cfb9037f4d.webp'
 };
 if(approvedHome){
  for(const [key,hash] of Object.entries({
   original:'31adb186ec68cff43440efac1abaaec547d698dc8c8eb3a20de247ca7860171c',
   small:'77fbaeefa565468502e8c43e189d672b37c743525d7e36953bb6090fc80e9e85',
   large:'cb9931cfb9037f4d07407f93c3cd977169c90a136163fe8c771067961f4c5a8f'
  }))assert.equal(createHash('sha256').update(await readFile('site/'+emblemPaths[key])).digest('hex'),hash,'exact approved emblem '+key);
  const emblemUrls=new Set(Object.values(emblemPaths).map(path=>base+path));
  const media=/\.(?:mp3|mp2|mpeg|mpg|m4a|m4b|m4p|mp4|m4v|webm|weba|ogg|oga|ogv|wav|flac|aac|opus|mid|midi|aif|aiff|aifc|amr|wma|wmv|mov|avi|mkv|mka|m3u|m3u8|mpd|pls|ts|m2ts|mts|3gp|3g2|ac3|eac3|au|caf|ra|rm|asf|vtt|srt)(?:$|[/?#;])/i;
  const cases=[
   [320,1,'small',true,'#darshan'],[390,2,'small',false,'#darshan'],
   [620,3,'small',true,''],[620,4,'large',true,'#darshan'],
   [621,3,'large',true,''],[1440,2,'small',true,'#darshan'],
   [1440,4,'large',true,'']
  ];
  for(const [width,dpr,expected,js,room] of cases){
   const guest=await browser.newContext({viewport:{width,height:900},deviceScaleFactor:dpr,isMobile:width<=620,hasTouch:width<=620,javaScriptEnabled:js,reducedMotion:'reduce',serviceWorkers:'block'});
   try{
    await guest.route('**/*',route=>{
     const q=route.request(),u=new URL(q.url());
     return q.url().startsWith(base)&&q.resourceType()!=='media'&&!media.test(u.pathname)?route.continue():route.abort();
    });
    const p=await guest.newPage(),requests=[];
    p.on('request',r=>{if(emblemUrls.has(r.url()))requests.push(r.url());});
    const response=await p.goto(base+room,{waitUntil:'load'});assert.ok(response?.ok());
    const logo=p.locator('.taskbar .brand img');await logo.waitFor({state:'visible'});
    const measured=await logo.evaluate(async img=>{await img.decode();const r=img.getBoundingClientRect();return {src:img.currentSrc,width:r.width,height:r.height,alt:img.getAttribute('alt'),fallback:img.getAttribute('src')}});
    assert.deepEqual(measured,{src:base+emblemPaths[expected],width:width<=620?34:49,height:width<=620?34:49,alt:'',fallback:emblemPaths.original},'native responsive emblem '+width+' @'+dpr+' '+room);
    assert.deepEqual(requests,[base+emblemPaths[expected]],'single emblem request, no full PNG duplicate');
    const link=p.locator('.taskbar .brand');
    assert.equal(await link.getAttribute('href'),'#welcome');assert.equal(await link.getAttribute('aria-label'),'Divine Hindu Cosmos, home');
    assert.ok(await link.isVisible());
   }finally{await guest.close();}
  }
  console.log('PASS approved Home responsive emblem: 7 exact cold DPR/breakpoint cases, native no-JS, same geometry and one payload');
 }
 const context=await browser.newContext({serviceWorkers:'allow'}),page=await context.newPage();
 await page.goto(base);await page.evaluate(()=>navigator.serviceWorker.ready);await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
 for(const path of helpers)assert.ok(await page.evaluate(async url=>Boolean(await caches.match(url)),base+path),'offline Material/language helper installed: '+path);
 await page.evaluate(()=>{localStorage.setItem('abp-japa-state-v1','{"count":54}');localStorage.setItem('hdc-journey-state-v1','{"name":"Offline test routine","minutes":10,"journal":"","sessions":[]}');});
 assert.equal(await page.evaluate(async url=>Boolean(await caches.match(url)),base+'sanctuary/'),false,'retired route is not precached');
 await context.setOffline(true);
 if(approvedHome){
  for(const path of Object.values(emblemPaths))assert.ok(await page.evaluate(async url=>Boolean(await caches.match(url)),base+path),'existing installed emblem cached: '+path);
  const home=await page.goto(base,{waitUntil:'load'});
  assert.ok(home?.ok()&&home.fromServiceWorker(),'first-install offline Home is served by the actual controlling worker');
  const logo=page.locator('.taskbar .brand img');await logo.waitFor({state:'visible'});
  assert.equal(await logo.evaluate(async img=>{await img.decode();return img.currentSrc}),base+emblemPaths.small,'responsive emblem decodes in installed offline Home');
  console.log('PASS installed offline Home retains both responsive emblems and original fallback; actual decoded emblem from controlled page');
 }
 await page.goto(base+'journeys/');await page.locator('[data-routine-start]').click();await page.waitForURL(/reader\/$/);
 await page.getByRole('heading',{name:'Sacred Reader',exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>localStorage.getItem('abp-japa-state-v1')),'{"count":54}');
 await context.setOffline(false);await page.goto(base+'reader/bhagavad-gita/chapter-2/');assert.equal(await page.locator('#gita-2-47').isVisible(),true);
 await context.close();report.offlineReader='PASS: retired Sanctuary not precached; offline Journey-to-Reader handoff and online recovery; legacy counter intact';
 console.log('PASS retired Sanctuary absent from cache, offline Reader handoff, online recovery and incremental source budget');
}finally{await writeFile('work/release-qa/performance.json',JSON.stringify(report,null,2));await browser.close();server.kill();}
