import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {readFile} from 'node:fs/promises';import {writeSync} from 'node:fs';import {spawn} from 'node:child_process';import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||'playwright');
const server=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{env:{...process.env,HDC_PREVIEW_PORT:'0'},stdio:['ignore','pipe','inherit']});
const base=await new Promise((resolve,reject)=>{server.stdout.once('data',d=>resolve(String(d).match(/http:\/\/\S+/)?.[0]));server.once('error',reject)});
const browser=await chromium.launch(process.env.HDC_CHROME?{executablePath:process.env.HDC_CHROME}:{});
const hubStyle=await readFile('site/stylesheets/hdc-reader-hub-family.css','utf8'),lightStyle=await readFile('site/stylesheets/hdc-reader-light.css','utf8');assert(hubStyle.endsWith(lightStyle),'direct hub stylesheet must contain exact canonical light rules');
const books=['bhagavad-gita','ramcharitmanas','mahabharata','valmiki-ramayana','hanuman-chalisa','ashtavakra-gita','patanjali-yoga-sutras','katha-upanishad','isha-upanishad','kena-upanishad','mundaka-upanishad','aitareya-upanishad','prashna-upanishad','taittiriya-upanishad','tiruppavai','manache-shlok','gunamala','yamuna-catuhshloki','yamuna-stotraratna','hatha-yoga-pradipika','devi-mahatmya','yajnavalkya-smriti','brahma-sutra'];
const rgb=s=>(s.match(/[\d.]+/g)||[]).slice(0,3).map(Number),l=a=>a.map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0),cr=(a,b)=>{const x=l(rgb(a)),y=l(rgb(b));return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
// Keep every assertion unchanged; fail closed if an individual browser await or
// complete profile cannot finish. Standalone Playwright otherwise permits
// unbounded waits. The watchdog also covers renderer/transport/context-close stalls.
const boundedContext=c=>{c.setDefaultTimeout(30000);c.setDefaultNavigationTimeout(30000);return c;};
const profileGuard=label=>{
 let stage='context-start';
 const timer=setTimeout(()=>{
  writeSync(2,'FAIL Reader hub profile watchdog (180 seconds) '+label+' at '+stage+'\n');
  process.exit(1);
 },180000);
 return {mark(next){stage=next;console.log('Reader hub phase',label,stage);},done(){clearTimeout(timer);}};
};
try{
 for(const [width,mode,js,save] of [[320,'light',false,false],[390,'light',true,true],[390,'light',true,false],[390,'dark',true,false],[1440,'light',true,false],[1440,'dark',true,false]]){
  const guard=profileGuard(JSON.stringify({width,mode,js,save}));const phase=stage=>guard.mark(stage);
  const context=boundedContext(await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',javaScriptEnabled:js}));
  phase('routing and init');
  await context.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  if(js)await context.addInitScript(({mode,save})=>{localStorage.setItem('dhc-blend-display',mode);if(save)Object.defineProperty(navigator.connection,'saveData',{get:()=>true})},{mode,save});
  const p=await context.newPage(),req=[],errors=[];p.on('request',r=>req.push(r.url()));p.on('pageerror',e=>errors.push(e.message));
  phase('direct Reader navigation and theme');await p.goto(base+'reader/');if(js)await p.waitForFunction(v=>document.body.dataset.mdColorScheme==='abp-'+v,mode);
  phase('hero and artwork');const hero=p.locator('.sc-reader-hub-hero');await hero.waitFor();await hero.locator('.reader-lamp-scene img').first().evaluate(e=>e.decode());if(js)await hero.locator('.reader-light-controls').waitFor();
  phase('hero geometry and catalogue assertions');const info=await hero.evaluate(e=>{const q=s=>e.querySelector(s),c=s=>getComputedStyle(q(s)),a=q('.reader-lamp-scene img').getBoundingClientRect();return{overflow:document.documentElement.scrollWidth-innerWidth,ratio:a.width/a.height,bg:c('.reader-threshold').backgroundColor,ink:c('h1').color,copy:c('.reader-threshold-copy p:not(.sc-rail-kicker)').color,min:Math.min(...[...e.querySelectorAll('nav a')].map(x=>x.getBoundingClientRect().height)),inkReady:q('.hdc-reader-manuscript-ink').complete,controls:e.querySelectorAll('input[name="dhc-reader-light"]').length,books:[...document.querySelectorAll('[data-reader-edition]')].map(x=>x.getAttribute('data-reader-edition'))}});
  assert.equal(info.overflow,0);assert(Math.abs(info.ratio-1672/941)<.015);assert(cr(info.ink,info.bg)>=4.5&&cr(info.copy,info.bg)>=4.5);assert(info.min>=44);assert(info.inkReady);assert.equal(info.controls,js?4:0);assert(books.every(id=>info.books.includes(id)));assert.equal(await p.locator('h1#sacred-reader').count(),1);
  assert.equal(await p.locator('a[href$="source-explorer/"]').count()>0,true);assert.equal(await p.locator('a[href$="tools/saved-shelf/"]').count()>0,true);assert.equal(await p.locator('#reader-index-group').count(),1);assert.equal(await p.locator('#reader-index-passage').count(),1);
  assert.equal(await p.locator('#reader-guides').count(),1,'Optional guides remain available behind one disclosure');
  assert.equal(await p.locator('#reader-guides').getAttribute('open'),null,'Optional guides collapsed by default');
  assert(await p.locator('#reader-book-catalogue').evaluate(h=>Boolean(h.compareDocumentPosition(document.querySelector('#reader-verse-index-title')) & Node.DOCUMENT_POSITION_FOLLOWING)),'Books first, original verse-index anchor remains reachable');
  const guides=p.locator('#reader-guides'),guideSummary=guides.locator(':scope > summary'),guideAnchors=guides.locator('a[href]');
  const expectedGuideUrls=['reader/prayer-stories/','reader/sacred-symbols/','reader/reading-plans/','reader/scripture-family-tree/','tools/recording-shelf/'].map(route=>new URL(route,base).href);
  const actualGuideLinks=await guideAnchors.evaluateAll(links=>links.map(a=>({raw:a.getAttribute('href'),resolved:new URL(a.getAttribute('href'),document.baseURI).href,text:a.textContent.trim()})));
  // The contract is the five unique exact canonical destinations, not a particular equivalent href serialization.
  console.log('Reader guide link witnesses',width,mode,js,JSON.stringify(actualGuideLinks));
  phase('guide exact link assertion');assert.deepEqual(actualGuideLinks.map(link=>link.resolved),expectedGuideUrls,'All five original Reader guide destinations preserved, unique, in order (raw href evidence above)');
  phase('guide summary/count/initial hidden');assert.equal(await guideSummary.count(),1,'One native guide summary');
  assert.equal(await guideAnchors.count(),5,'Exactly five guide links');
  for(const link of await guideAnchors.all())assert(!await link.isVisible(),'Collapsed guide descendants are initially hidden');
  phase('guide open Enter');await guideSummary.press('Enter');phase('guide open state');assert.notEqual(await guides.getAttribute('open'),null,'Native keyboard disclosure opens, including no JavaScript');
  phase('guide opened link visibility');for(const link of await guideAnchors.all())assert(await link.isVisible(),'Every guide link becomes visible and available when opened');
  if(!js){phase('native guide exact destinations');for(const url of expectedGuideUrls){const response=await p.request.get(url,{maxRedirects:0});assert.equal(response.status(),200,'Direct preserved guide route '+url);assert.equal(response.url(),url,'Exact guide URL without redirect');await response.dispose();}}
  phase('guide close Enter');await guideSummary.press('Enter');phase('guide reclosed state');assert.equal(await guides.getAttribute('open'),null,'Native keyboard disclosure recloses');
  phase('guide reclosed hidden');for(const link of await guideAnchors.all())assert(!await link.isVisible(),'Reclosed guide descendants are hidden');
  if(!js){assert(!await p.locator('[data-reader-verse-index]').isVisible());assert(await p.getByRole('link',{name:'Browse all verse links',exact:true}).isVisible())}
  if(js&&!save){
   const checkNight=async(label)=>{phase(label+': settle');await p.waitForTimeout(300);
    // Instant navigation updates the URL before replacing the content node.
    // Let the actual connected replacement stabilize, not a stale ElementHandle.
    phase(label+': connected hero');await p.waitForFunction(()=>document.querySelector('.sc-reader-hub-hero')?.isConnected);
    phase(label+': hero scroll');await p.evaluate(()=>document.querySelector('.sc-reader-hub-hero')?.scrollIntoView({block:'center'}));
    phase(label+': night controls readiness');await p.waitForFunction(()=>{const e=document.querySelector('.sc-reader-hub-hero');return e?.isConnected&&e.querySelectorAll('.reader-light-controls').length===1&&e.querySelector('input[value="night"]')?.checked});
    phase(label+': night assertions');assert.equal(await hero.locator('.reader-light-controls').count(),1);assert.equal(await hero.locator('input[value="night"]').isChecked(),true);const dims=await hero.locator('.reader-light-option').evaluateAll(els=>els.map(e=>Math.min(e.getBoundingClientRect().width,e.getBoundingClientRect().height)));assert(dims.length===4&&dims.every(n=>n>=44),'controls remain styled and touch-sized after navigation');assert.equal(await hero.locator('canvas').evaluate(e=>getComputedStyle(e).position),'absolute');};
   phase('verse index readiness');await p.waitForFunction(()=>!document.querySelector('#reader-index-group').disabled);
   phase('night input check');await hero.locator('input[value="night"]').check();phase('night status readiness');await p.waitForFunction(()=>document.querySelector('.reader-light-status')?.textContent==='Night interior light');await checkNight('initial night');
   phase('night graphics scroll');await hero.locator('.reader-lamp-scene').evaluate(e=>e.scrollIntoView({block:'center'}));phase('night graphics readiness');await p.waitForFunction(()=>{const e=document.querySelector('.reader-lamp-scene');return e?.dataset.readerLight==='night'&&e.hasAttribute('data-reader-graphics')});
   const initialRuntime=req.filter(u=>u.endsWith('/hdc-reader-light.js')).length;
   phase('first passage link click');await hero.getByRole('link',{name:'Find a passage',exact:true}).click();phase('first passage anchor URL');await p.waitForURL('**/#reader-verse-index-title');await checkNight('first passage anchor');
   phase('books link click');await hero.getByRole('link',{name:'Browse all books',exact:true}).click();phase('books anchor URL');await p.waitForURL('**/#reader-book-catalogue');await checkNight('books anchor');
   phase('anchor history back');await p.evaluate(()=>history.back());phase('anchor history back URL');await p.waitForURL('**/#reader-verse-index-title');await checkNight('anchor history back');
   phase('anchor history forward');await p.evaluate(()=>history.forward());phase('anchor history forward URL');await p.waitForURL('**/#reader-book-catalogue');await checkNight('anchor history forward');
   phase('second passage link click');await hero.getByRole('link',{name:'Find a passage',exact:true}).click();phase('second passage anchor URL');await p.waitForURL('**/#reader-verse-index-title');await checkNight('second passage anchor');
   assert.equal(req.filter(u=>u.endsWith('/hdc-reader-light.js')).length,initialRuntime,'same-page navigation should not load runtime again');
   const beforeChapter=req.length;phase('chapter click');await p.locator('a[href*="bhagavad-gita/chapter-"]:visible').first().click({timeout:10000});phase('chapter URL');await p.waitForURL('**/reader/bhagavad-gita/chapter-*/**');phase('hub detach on chapter');await p.locator('.sc-reader-hub-hero').waitFor({state:'detached'});await p.waitForTimeout(500);
   assert.equal(await p.locator('.reader-light-controls,.hdc-reader-light-canvas').count(),0);
   assert(!req.slice(beforeChapter).some(u=>/hdc-reader-hero-loader|hdc-reader-light|hdc-reader-hub-family|reader-manuscript-ink/.test(u)),'chapter loaded optional hub resources');
   phase('chapter history back');await p.evaluate(()=>history.back());phase('chapter history back URL');await p.waitForURL('**/reader/#reader-verse-index-title');await checkNight('chapter history back');
  }
  phase('final profile assertions');assert(!req.some(x=>x.endsWith('/hdc-reader-light.css')),'direct route uses static canonical light styling only');if(save)assert(!req.some(x=>x.includes('hero-sky-state.mjs')));assert.deepEqual(errors,[]);phase('context close');await context.close();guard.done();console.log('PASS direct Reader hub',width,mode,js,save);
 }
 // Approved animated light keeps its original manuscript art and exact verse ink.
 for(const [path,sha] of [['dhc-reader-lamp-room.webp','e35f74ffe45364c1a89c62f88688915c6b69bdbbaf7a91ffa7512b6a4f9e2ff1'],['reader-manuscript-ink-1e6e128b92175055.png','1e6e128b92175055afcc9b074075ccb4cf997d0b34473de8abbe2c5a8ca44d7f']])assert.equal(createHash('sha256').update(await readFile('site/assets/images/'+path)).digest('hex'),sha,'unchanged approved Reader source image');
 {
  const guard=profileGuard('animated light 390');const phase=stage=>guard.mark(stage);
  const c=boundedContext(await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'no-preference',timezoneId:'Asia/Kolkata'})),p=await c.newPage(),req=[],errors=[];
  phase('animated routing and init');
  await c.route('**/*',r=>r.request().url().startsWith(base)&&r.request().resourceType()!=='media'?r.continue():r.abort());p.on('request',r=>req.push(r.url()));p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{const D=Date;window.testClock=D.parse('2026-12-24T12:30:00+05:30');window.Date=class extends D{constructor(...a){super(...(a.length?a:[window.testClock]))}static now(){return window.testClock}};Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>8});});
  phase('animated Reader navigation');await p.goto(base+'reader/');const art=p.locator('.sc-reader-hub-hero .reader-lamp-scene'),controls=p.locator('.sc-reader-hub-hero .reader-light-controls');await art.scrollIntoViewIfNeeded();
  const waitMode=m=>p.waitForFunction(m=>{const e=document.querySelector('.sc-reader-hub-hero .reader-lamp-scene');return e?.dataset.readerLight===m&&e.hasAttribute('data-reader-graphics');},m);
  phase('animated day readiness');await waitMode('day');assert.equal(await controls.locator('input[value="auto"]').isChecked(),true);
  await p.waitForTimeout(1600);const bounds=await art.boundingBox(),first=await art.screenshot();await p.waitForTimeout(450);const second=await art.screenshot();assert(!first.equals(second),'actual Reader daylight motion changes the displayed pixels');assert.deepEqual(await art.boundingBox(),bounds,'manuscript scene remains stationary');
  for(const [clock,m] of [['17:45','evening'],['19:30','night']]){phase('animated auto '+m);await p.evaluate(t=>{window.testClock=Date.parse('2026-12-24T'+t+':00+05:30');dispatchEvent(new Event('abp:panchang-settings-change'));},clock);await waitMode(m);}
  await p.waitForTimeout(1600);const n1=await art.screenshot();await p.waitForTimeout(450);assert(!n1.equals(await art.screenshot()),'actual Reader night lamp motion changes displayed pixels');
  for(const m of ['evening','day','night']){phase('animated manual '+m);await controls.locator(`input[value="${m}"]`).check();await art.scrollIntoViewIfNeeded();await waitMode(m);}
  assert.equal(await art.locator('.hdc-reader-manuscript-ink').evaluate(e=>e.src.split('/').at(-1)),'reader-manuscript-ink-1e6e128b92175055.png');
  assert(!req.some(u=>/hdc-find-hero|hdc-library-hero|hdc-home-hero/.test(u)));assert.deepEqual(errors,[]);phase('animated context close');await c.close();guard.done();console.log('PASS Reader approved animated light: exact ink, auto astronomical modes, manual choices and stationary scene');
 }
 for(const route of ['reader/bhagavad-gita/','reader/bhagavad-gita/chapter-2/','reader/source-explorer/','find/','library/','tools/']){const guard=profileGuard('excluded hub '+route);const c=boundedContext(await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'})),p=await c.newPage(),req=[],errors=[];guard.mark('route setup');await c.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());p.on('request',r=>req.push(r.url()));p.on('pageerror',e=>errors.push(e.message));guard.mark('route navigation');await p.goto(base+route);await p.waitForTimeout(350);assert.equal(await p.locator('.sc-reader-hub-hero').count(),0);assert(!req.some(x=>/hdc-reader-hero-loader|hdc-reader-light|hdc-reader-hub-family|reader-manuscript-ink/.test(x)),route);assert.deepEqual(errors,[]);guard.mark('context close');await c.close();guard.done()}
}finally{const guard=profileGuard('browser/server teardown');guard.mark('browser close');try{await browser.close();}finally{guard.mark('server kill');server.kill();guard.done();}}
