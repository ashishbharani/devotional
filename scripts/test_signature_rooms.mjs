/* Exercise the approved HTML entry point and real MkDocs destinations, with no remote dependencies.
 * The production release matrix also checks tablet startup before and after Panchang calculation.
 */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createReadStream, statSync } from "node:fs";
import { resolve, extname, sep } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.HDC_PLAYWRIGHT || "playwright");
const build = resolve(process.env.HDC_SITE_DIR || "site");
const mime = {".html":"text/html;charset=utf-8", ".css":"text/css", ".js":"text/javascript", ".mjs":"text/javascript", ".json":"application/json",
  ".webp":"image/webp", ".png":"image/png", ".svg":"image/svg+xml", ".webmanifest":"application/manifest+json", ".xml":"application/xml"};
const prefix = "/devotional/";
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (!url.pathname.startsWith(prefix)) return res.writeHead(404).end();
  const local = decodeURIComponent(url.pathname.slice(prefix.length));
  const filename = resolve(build, !local || local.endsWith("/") ? local + "index.html" : local);
  if (!filename.startsWith(build + sep)) return res.writeHead(404).end();
  try {
    if (!statSync(filename).isFile()) return res.writeHead(404).end();
  } catch { return res.writeHead(404).end(); }
  res.writeHead(200, {"Content-Type":mime[extname(filename)] || "application/octet-stream"});
  createReadStream(filename).pipe(res);
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const base = "http://127.0.0.1:" + server.address().port + prefix;
const browser = await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
const {mkdirSync}=await import('node:fs');
const catalogue=(await import('node:fs')).readdirSync(resolve(build,'categories'),{withFileTypes:true}).filter(d=>d.isDirectory()&&/^[0-9]/.test(d.name)).map(d=>'categories/'+d.name+'/');
const routes=[
 ['',null],['find/','discovery'],['ask-library/','discovery'],['explore/','discovery'],
 ['master-index/','discovery'],['library/','library'],['reader/','reader'],
 ['reader/bhagavad-gita/chapter-2/','reader'],['reader/companion/','reader'],
 ['panchang/','calendar'],['hindu-calendar/','calendar'],['date-converter/','calendar'],['tools/indian-ephemeris/','calendar'],
 ['tools/','practice'],['tools/puja-companion/','practice'],['tools/recitation-studio/','practice'],['tools/feedback/','practice'],
 ['works/hanuman-chalisa/','reader'],[catalogue[0],'catalogue'],
 ['about/','editorial'],['foreword/','editorial'],['legal/','editorial'],['legal/privacy/','editorial'],['disclaimer/','editorial'],
];
const shots=process.env.HDC_SHOTS;
if(shots)mkdirSync(shots,{recursive:true});
const matrix=[];
try{
 let visits=0;
 for(const [width,mode] of [[320,'soft'],[320,'dark'],[768,'soft'],[768,'dark'],[1440,'soft'],[1440,'dark']]){
   const p=await browser.newPage({viewport:{width,height:920},reducedMotion:'reduce',serviceWorkers:'block',hasTouch:width<500,isMobile:width<500});
   await p.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
   await p.addInitScript(value=>{try{localStorage.setItem('dhc-blend-display',value)}catch{}},mode);
   if(process.env.HDC_VISUAL_MATRIX)await p.addInitScript(()=>{
     if(!PerformanceObserver.supportedEntryTypes.includes('layout-shift'))return;
     const shifts=[];
     const capture=entries=>{
       for(const e of entries){
         if(e.hadRecentInput)continue;
         const rect=({x,y,width,height})=>({x,y,width,height});
         const sources=Array.from(e.sources??[],s=>{
           const node=s.node;
           const element=node?.nodeType===Node.ELEMENT_NODE?node:node?.parentElement;
           return {tag:element?.localName??null,id:element?.id||null,
             classes:element?.getAttribute('class')??null,
             parentTag:element?.parentElement?.localName??null,
             parentId:element?.parentElement?.id||null,
             previous:rect(s.previousRect),current:rect(s.currentRect)};
         });
         shifts.push({ms:e.startTime,value:e.value,sources});
       }
     };
     const observer=new PerformanceObserver(list=>capture(list.getEntries()));
     observer.observe({type:'layout-shift',buffered:true});
     window.__hdcVisualShiftSummary=()=>{
       capture(observer.takeRecords());
       let first=0,last=0,sum=0,peak=0;
       for(const shift of shifts){
         if(!sum||shift.ms-last>=1000||shift.ms-first>=5000){
           first=shift.ms;sum=0;
         }
         sum+=shift.value;
         last=shift.ms;
         peak=Math.max(peak,sum);
       }
       return {peakSessionWindow:peak,entries:shifts.length,
         lastShiftMs:shifts.length?Math.round(last):null,observedThroughMs:Math.round(performance.now()),
         largestEntries:[...shifts].sort((a,b)=>b.value-a.value).slice(0,5).map(s=>({...s,ms:Math.round(s.ms)}))};
     };
   });
   if (width === 768 && process.env.HDC_VISUAL_MATRIX) await p.addInitScript(() => {
     if (!location.pathname.endsWith('/panchang/')) return;
     const snapshots=[];
     const selectors=[
       '.hdc-panchang-orientation','[data-panchang-change-city]','[data-panchang-status]',
       '.hdc-panchang-glance','.abp-panchang__daynav','[data-feedback-context-entry]',
       '.hdc-panchang-crosslinks','[data-hdc-panchang-settings]','[data-panchang-compare]',
       '.abp-panchang__timings'
     ];
     // Diagnose the first moving ancestor without changing the ≤4px startup gate.
     // Only the already-qualified 768px Panchang visual-matrix page samples this.
     const shellSelectors=[
       '.abp-navigation-shell','.hdc-header','.md-header__inner','.md-header__title',
       '.md-header__topic:first-child','.md-header__option',
       '.md-header__option label:not([hidden])','label.md-header__button[for="__search"]',
       '.md-search','.abp-a11y-btn','.hdc-install-header','.ll-header-sign-in',
       '.abp-account','.md-main','.md-main__inner','.md-content','.md-content__inner',
       '.sc-room-rail','.sc-room-main','h1','.abp-titlebar','[data-panchang-view="full"]'
     ];
     const shellMetrics=selector=>{
       const el=document.querySelector(selector);
       if(!el)return null;
       const r=el.getBoundingClientRect(),s=getComputedStyle(el),after=getComputedStyle(el,'::after');
       const round=n=>Math.round(n*100)/100;
       return {top:round(r.top+scrollY),height:round(r.height),width:round(r.width),
         display:s.display,visibility:s.visibility,boxSizing:s.boxSizing,
         fontFamily:s.fontFamily,fontSize:s.fontSize,lineHeight:s.lineHeight,
         paddingBlock:s.paddingBlock,minHeight:s.minHeight,gridRows:s.gridTemplateRows,
         words:el.querySelectorAll('.hdc-compact-utility-label').length,
         placeholder:{content:after.content,height:after.height,display:after.display}};
     };
     let last='';
     const sample=()=>{
       const root=document.querySelector('[data-panchang-view="full"]');
       if(!root || snapshots.length>=90)return;
       const fields=Object.fromEntries(selectors.map(selector=>{
         const element=root.querySelector(selector);
         if(!element)return [selector,null];
         const box=element.getBoundingClientRect();
         return [selector,{y:Math.round(box.top+scrollY),height:Math.round(box.height),hidden:element.hidden}];
       }));
       const state={phase:root.dataset.panchangReady??null,fields};
       const current=JSON.stringify(state);
       if(current!==last){
         last=current;
         // Preserve the existing sample timing and deduplication; read extra
         // geometry only for a state that already qualified for recording.
         const ms=Math.round(performance.now());
         snapshots.push({ms,...state,
           shell:Object.fromEntries(shellSelectors.map(selector=>[selector,shellMetrics(selector)])),
           fonts:document.fonts.status,navReady:document.querySelector('#abp-navigation')?.hasAttribute('data-ready')??false,
           accountReady:document.querySelector('.abp-account')?.hasAttribute('data-account-ready')??false});
       }
     };
     let pending=false;
     const queue=()=>{
       if(pending)return;
       pending=true;
       requestAnimationFrame(()=>{pending=false;sample();});
     };
     const watch=new MutationObserver(queue);
     watch.observe(document,{subtree:true,childList:true,characterData:true,attributes:true,
       attributeFilter:['hidden','data-panchang-ready','class','style','open']});
     // Font events are logged independently; they do not trigger a geometry
     // sample or defer any existing wait/assertion.
     const fontEvents=[];
     const recordFont=event=>{if(fontEvents.length<20)fontEvents.push({event,ms:Math.round(performance.now()),status:document.fonts.status});};
     document.fonts.ready.then(()=>recordFont('ready'));
     for(const event of ['loading','loadingdone','loadingerror'])document.fonts.addEventListener(event,()=>recordFont(event));
     window.__hdcPanchangFontEvents=()=>fontEvents;
     addEventListener('load',queue,{once:true});
     window.__hdcPanchangLayoutTimeline=()=>{sample();return snapshots;};
   });
   const failures=[];
   p.on('pageerror',e=>failures.push(e.stack||e.message));
   for(const [route,scene] of routes){
     failures.length=0;
     const r=await p.goto(base+route,{waitUntil:'load'});
     assert.equal(r.status(),200,route);
     await p.locator('h1:visible').first().waitFor();
     if(process.env.HDC_VISUAL_MATRIX && route==='panchang/' && width===768){
       const status=p.locator('[data-panchang-view="full"] [data-panchang-status]');
       await status.filter({hasText:'Panchang calculated for the selected date and location.'}).waitFor({timeout:15000});
       assert.equal(await status.getAttribute('data-state'),'ready','Tablet diagnostic must observe successful calculation');
     }
     assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${mode} ${width} ${route} overflow`);
     if(scene){
       const actual=await p.locator('[data-hdc-living-scene]').getAttribute('data-hdc-living-scene');
       assert.equal(actual,scene,route);
       assert.match(await p.locator('.hdc-header').evaluate(e=>getComputedStyle(e).backgroundImage),mode==='soft'?/25, 47, 76.*46, 77, 112.*19, 39, 68/:/24, 54, 91/,route);
       if(width<500){
         const dock=p.locator('.hdc-bottom-navigation');
         await dock.waitFor();
         assert.match(await dock.evaluate(e=>getComputedStyle(e).backgroundImage),mode==='soft'?/25, 47, 76.*46, 77, 112.*19, 39, 68/:/20, 45, 73/,route);
         for(const a of await dock.locator('a,button').all()){
           const b=await a.boundingBox();
           assert(b?.width>=44&&b?.height>=44,`${route} dock ${JSON.stringify(b)}`);
         }
       }
     }
     if(['find/','library/','panchang/'].includes(route)){
       const hero=p.locator('.sc-room-gateway .sc-room-rail');
       assert.match(await hero.evaluate(e=>getComputedStyle(e).backgroundImage),/24, 54, 91/);
       assert.notEqual(await hero.locator('.sc-rail-art').evaluate(e=>getComputedStyle(e).backgroundImage),'none');
       assert(await hero.locator('.sig-room-seal svg').count());
       assert.equal(await hero.locator('.sig-room-seal').evaluate(e=>getComputedStyle(e).animationName),'none');
     }
     const sample=await p.locator('h1:visible').first().evaluate(h=>{
       const rect=e=>{const {x,y,width,height}=e.getBoundingClientRect();return {x,y,width,height};};
       const style=e=>{const s=getComputedStyle(e);return {fontSize:s.fontSize,lineHeight:s.lineHeight,
          overflowWrap:s.overflowWrap,color:s.color,background:s.backgroundColor,backgroundImage:s.backgroundImage,
          borderWidth:s.borderTopWidth,borderStyle:s.borderTopStyle,borderColor:s.borderTopColor,
          borderRadius:s.borderTopLeftRadius,objectFit:s.objectFit};};
       const ancestors=[];for(let e=h.parentElement;e&&ancestors.length<8;e=e.parentElement)ancestors.push(e);
       const clippedBox=ancestors.find(e=>['clip','hidden'].includes(getComputedStyle(e).overflowX));
       const surface=document.querySelector('.sc-room-rail,.ll-tools-grid,[data-hdc-living-scene] .md-content,.temple-shot');
       const art=surface?.querySelector('img,.sc-rail-art');
       const range=document.createRange();range.selectNodeContents(h);
       const fragments=[...range.getClientRects()].map(({left,right})=>({left,right}));
       return {title:h.innerText, heading:{...rect(h),...style(h)}, viewport:innerWidth,
          clippedBox:clippedBox?rect(clippedBox):null, outsideViewport:fragments.some(r=>r.left< -1||r.right>innerWidth+1),
          surface:surface?{...rect(surface),...style(surface)}:null,
          artwork:art?{...rect(art),...style(art),width:art.naturalWidth||null,height:art.naturalHeight||null}:null,
          active:[...document.querySelectorAll('nav [aria-current]')].filter(e=>e.getClientRects().length).map(e=>e.textContent.trim())};
     });
     if(process.env.HDC_VISUAL_MATRIX){
       sample.layoutShift=await p.evaluate(()=>window.__hdcVisualShiftSummary?.()??null);
       assert(sample.layoutShift,'Chromium must expose the layout-shift observer for this diagnostic');
       if(width===768&&route==='panchang/') {
         sample.panchangTimeline=await p.evaluate(()=>window.__hdcPanchangLayoutTimeline?.()??[]);
         assert(sample.panchangTimeline.length,'Tablet Panchang timeline must record layout states');
         const initial=sample.panchangTimeline.find(state=>state.phase===null);
         const final=sample.panchangTimeline.at(-1);
         assert(initial && final.phase==='ready','Capture tablet Panchang before initialization and after calculation');
         console.log('Tablet Panchang layout states',mode,JSON.stringify({initial,final,scripting:await p.evaluate(()=>matchMedia('(scripting: enabled)').matches)}));
         for(const selector of ['.hdc-panchang-glance','.hdc-panchang-crosslinks','[data-hdc-panchang-settings]']){
           const distance=Math.abs(initial.fields[selector].y-final.fields[selector].y);
           assert(distance<=4,`${mode} tablet Panchang ${selector} moved ${distance}px during startup`);
         }
         for(const selector of ['[data-panchang-change-city]','[data-feedback-context-entry] button']){
           const button=p.locator(selector);
           assert(await button.isVisible() && (await button.boundingBox()).height>=44,`Preserve tablet action: ${selector}`);
         }
         if(mode==='soft'){
           const noJs=await browser.newPage({javaScriptEnabled:false,viewport:{width,height:920}});
           try{
             await noJs.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
             assert.equal((await noJs.goto(base+route)).status(),200);
             for(const selector of ['[data-panchang-change-city]','[data-feedback-context-entry]','[data-panchang-compare]']){
               assert.equal(await noJs.locator(selector).evaluate(el=>getComputedStyle(el).display),'none',`No-script fallback must not reserve space: ${selector}`);
             }
             const summary=noJs.locator('[data-hdc-panchang-settings] > summary');
             await summary.focus();
             await summary.press('Enter');
             assert.equal(await noJs.locator('[data-hdc-panchang-settings]').evaluate(el=>el.open),true);
           }finally{await noJs.close();}
         }
       }
     }
     matrix.push({route:route||'Home',width,mode,...sample});
     assert.equal(sample.outsideViewport,false,`${width} ${mode} ${route} heading text extends off the viewport`);
     if(route==='tools/'&&width<=540){
       const intro=p.locator('.dhc-tools-intro');
       const cinematic=await p.locator('meta[name="hdc-cinematic-review"]').count();
       let title;
       if(cinematic){
         const chamber=p.locator('.dhc-tools-chamber');
         assert.equal(await chamber.count(),1,'Approved chamber must be present in the cinematic profile');
         title=await chamber.getByRole('heading',{name:'Royal Vedic Knowledge Chamber',level:1,exact:true}).boundingBox();
         const chooser=p.getByRole('heading',{name:'Choose a tool',level:2,exact:true});
         const chooserBox=await chooser.boundingBox(), chamberBox=await chamber.boundingBox();
         assert(chooserBox&&chamberBox&&chooserBox.y>=chamberBox.y+chamberBox.height-1,
           'Choose a tool remains visible after the approved chamber');
       } else {
         title=await intro.getByRole('heading',{name:'Choose a tool'}).boundingBox();
       }
       const description=await intro.locator('p').first().boundingBox();
       const updates=await intro.getByRole('link',{name:/what.s new on divine hindu cosmos/i}).boundingBox();
       assert(title&&description&&updates,'Tools intro title, description and updates link must be visible');
       assert(description.y>=title.y+title.height-1&&updates.y>=description.y+description.height-1,
         'Narrow Tools intro follows reading order without competing text columns');
       assert(Math.abs(title.x-description.x)<2&&Math.abs(title.x-updates.x)<2&&updates.height>=44,
         'Narrow Tools intro aligns text and preserves a 44px updates target');
     }
     if(route.startsWith('legal/'))assert(await p.locator('[data-legal-policy-body] h1').count());
     if(route==='reader/bhagavad-gita/chapter-2/')assert(await p.locator('#gita-2-47').count());
     assert.deepEqual(failures,[],route);
     visits++;
     if(shots&&width===320&&mode==='soft'&&['','find/','library/','reader/','panchang/','tools/','legal/'].includes(route)){
       await p.screenshot({path:resolve(shots,(route.replaceAll('/','')||'darshan')+'.png'),animations:'disabled'});
     }
   }
   await p.close();
 }
 // Delay the actual Recitation enhancement so the recording links paint before filters are ready.
 for(const width of [320,768,1440]){
   const recitation=await browser.newPage({viewport:{width,height:920},reducedMotion:'reduce',serviceWorkers:'block'});
   let release, entered=false;
   const hold=new Promise(resolve=>{release=resolve;});
   const studio=base+'tools/recitation-studio/';
   try{
     await recitation.route('**/*',async r=>{
       if(!r.request().url().startsWith(base))return r.abort();
       if(r.request().url()===base+'javascripts/recording-shelf.js'){entered=true;await hold;}
       return r.continue();
     });
     assert.equal((await recitation.goto(studio,{waitUntil:'commit'})).status(),200);
     const shelf=recitation.locator('#dhc-recording-shelf');
     const filters=shelf.locator('[data-recording-filters]');
     const first=shelf.locator('[data-recording] a').first();
     const heading=recitation.locator('#find-a-recording');
     const linkPosition=()=>first.evaluate((el,selector)=>{
       const a=el.getBoundingClientRect(), h=document.querySelector(selector).getBoundingClientRect();
       return {x:a.x-h.x,y:a.y-h.y};
     },'#find-a-recording');
     await first.waitFor({state:'visible'});
     await recitation.waitForFunction(()=>performance.getEntriesByName('first-contentful-paint').length>0);
     assert(entered,'Recording enhancement must still be withheld before measuring');
     assert.equal(await filters.isVisible(),false);
     const before=await linkPosition();
     release();
     await filters.waitFor({state:'visible'});
     const status=shelf.locator('[data-recording-status]');
     assert.equal(await status.innerText(),'3 reviewed recordings');
     const after=await linkPosition();
     for(const axis of ['x','y'])assert(Math.abs(before[axis]-after[axis])<=1,
       `Recitation ${width}px recording link shifted by ${after[axis]-before[axis]}px on ${axis}`);
     const language=filters.getByRole('combobox',{name:'Language'});
     assert((await language.boundingBox()).height>=44);
     await language.selectOption('sa');
     assert.equal(await status.innerText(),'1 reviewed recording');
     assert.equal(await shelf.locator('[data-recording="recite"] a').isVisible(),true);
   }finally{release();await recitation.close();}
   const noJs=await browser.newPage({javaScriptEnabled:false,viewport:{width,height:920},serviceWorkers:'block'});
   try{
     await noJs.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
     assert.equal((await noJs.goto(studio)).status(),200);
     const shelf=noJs.locator('#dhc-recording-shelf');
     assert.equal(await shelf.locator('[data-recording-filters]').evaluate(el=>getComputedStyle(el).display),'none');
     const links=shelf.locator('[data-recording] a');
     assert.equal(await links.count(),3);
     for(const link of await links.all())assert(await link.isVisible());
   }finally{await noJs.close();}
 }
 const forced=await browser.newPage({viewport:{width:390,height:920},forcedColors:'active',reducedMotion:'reduce',serviceWorkers:'block'});
 await forced.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
 for(const route of ['find/','library/','panchang/']){
   await forced.goto(base+route,{waitUntil:'domcontentloaded'});
   const seal=forced.locator('.sc-room-gateway .sig-room-seal');
   await seal.waitFor({state:'hidden'});
   assert(await forced.locator('.hdc-bottom-navigation').evaluate(e=>{const c=getComputedStyle(e).backgroundColor;return /^rgb\(/.test(c)&&!/rgba/.test(c)}));
   assert(await forced.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 }
 await forced.close();
 console.log('PASS',visits,'page visits; common header and touch-size dock, individual gateway art, policy body and original verse anchor, no overflow or page errors; forced colors passed on three gateways');
}finally{
 if(process.env.HDC_VISUAL_MATRIX) (await import('node:fs')).writeFileSync(process.env.HDC_VISUAL_MATRIX,JSON.stringify({scope:'Computed route/viewport properties. Layout shifts are an early, remote-blocked sample, not a full session or slow-font test. Backgrounds are not pixel-contrast samples, and browser simulation is not a human or physical-device check.',samples:matrix},null,2));
 await browser.close();server.close();
}
