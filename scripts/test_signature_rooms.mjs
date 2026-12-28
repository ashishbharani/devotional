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
/* Keep text centred independently on every wrapped line; the flex item alone
   being centred is not enough. Deliberately do not target directional menu
   lists, descriptive cards, summary text, or the icon-led Darshan rituals. */
async function testTabLabelCentering(){
 const lineGeometry=(element)=>{
  const box=element.getBoundingClientRect();
  const walker=document.createTreeWalker(element,NodeFilter.SHOW_TEXT);
  const lines=[];let node;
  while(node=walker.nextNode()){
   if(!node.textContent.trim()||node.parentElement.closest('svg,[aria-hidden="true"],.abp-sr,.sr-only'))continue;
   const range=document.createRange();range.selectNodeContents(node);
   for(const rect of range.getClientRects()){
    if(rect.width<.5||rect.height<.5)continue;
    let line=lines.find(value=>Math.abs(value.top-rect.top)<3);
    if(line){line.left=Math.min(line.left,rect.left);line.right=Math.max(line.right,rect.right);line.bottom=Math.max(line.bottom,rect.bottom)}
    else lines.push({left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom});
   }
  }
  return {width:box.width,height:box.height,lines,
    clipped:lines.some(line=>line.left<box.left-1||line.right>box.right+1||line.top<box.top-1||line.bottom>box.bottom+1),
    centers:lines.map(line=>(line.left+line.right-box.left-box.right)/2)};
 };
 const context=async(width,mode,size,lang)=>{
  const ctx=await browser.newContext({viewport:{width,height:920},hasTouch:true,isMobile:true,reducedMotion:'reduce',serviceWorkers:'block',timezoneId:'Asia/Kolkata'});
  await ctx.addInitScript(({mode,size,lang})=>{
   localStorage.setItem('dhc-blend-display',mode);
   localStorage.setItem('abp-language',lang);
   localStorage.setItem('abp-a11y',JSON.stringify({text:size,contrast:false}));
  },{mode,size,lang});
  await ctx.route('**/*',r=>r.request().url().startsWith(base)&&r.request().resourceType()!=='media'?r.continue():r.abort());
  return ctx;
 };
 const required=[
  ['#find','a[data-find-direct-catalogue]','Devotional Works · All categories'],
  ['#library','#library .action','Browse the complete Library'],
  ['#panchang','#panchang .action','Open today’s Panchang'],
  ['panchang/','a.abp-btn','Learn one Panchang concept at a time'],
  ['panchang/','a.abp-btn','Read festival stories and regional traditions'],
  ['hindu-calendar/?date=2026-12-24','a.abp-btn','Browse practices by season']
 ];
 for(const mode of ['soft','dark']){
  const ctx=await context(320,mode,3,'en');try{
   const page=await ctx.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
   let current=null;
   for(const [route,selector,label] of required){
    if(current!==route){
     const target=new URL(route,base),previous=new URL(page.url());
     const response=await page.goto(target.href,{waitUntil:'load'});
     if(response)assert.equal(response.status(),200);
     else {
      assert.equal(previous.origin+previous.pathname+previous.search,target.origin+target.pathname+target.search,'null response only for same-document fragment navigation');
      assert(target.hash,'expected a fragment navigation');
     }
     assert.equal(page.url(),target.href);
     if(target.hash)await page.waitForFunction(room=>document.documentElement.dataset.roomActive===room,target.hash.slice(1));
     current=route;
    }
    if(!route.startsWith('#'))await page.waitForFunction(()=>document.querySelector('[data-panchang-status]')?.dataset.state==='ready',null,{timeout:30000});
    await page.evaluate(()=>document.fonts.ready);
    const loc=page.locator(selector).filter({hasText:label}).first();
    // The exact rendered source label is selected, not CSS-uppercase accessible text.
    await loc.waitFor({state:'attached'});
    if(route==='panchang/'&&label==='Learn one Panchang concept at a time'){
     const disclosure=loc.locator('xpath=ancestor::details[1]');
     assert.equal(await disclosure.count(),1);
     const summary=disclosure.locator(':scope > summary');
     assert.equal((await summary.innerText()).trim(),'How to read this Panchang');
     if(!await disclosure.evaluate(el=>el.open))await summary.click();
     assert(await disclosure.evaluate(el=>el.open),'Panchang guidance disclosure actually opened');
    }
    await loc.waitFor({state:'visible'});
    const measurement=await loc.evaluate(lineGeometry);
    assert(measurement.width>=44&&measurement.height>=44,label+' retains 44px target');
    assert(measurement.lines.length>1,label+' must actually exercise multiline centering');
    assert(!measurement.clipped&&measurement.centers.every(center=>Math.abs(center)<=2),JSON.stringify({route,mode,label,measurement}));
   }
   assert.deepEqual(errors,[]);
  }finally{await ctx.close()}
 }
 for(const mode of ['soft','dark'])for(const [lang,width,size] of [['ml',320,3],['ml',360,3],['ml',390,3],['ta',320,3]]){
  const ctx=await context(width,mode,size,lang);try{
   const p=await ctx.newPage(),errors=[];p.on('pageerror',error=>errors.push(error.message));
   assert.equal((await p.goto(base+'find/',{waitUntil:'load'})).status(),200);
   await p.waitForFunction(({lang,size})=>document.documentElement.lang===lang&&document.documentElement.classList.contains('abp-text-'+size),{lang,size});
   await p.evaluate(()=>document.fonts.ready);
   const dock=p.locator('.hdc-bottom-navigation');
   await dock.waitFor({state:'visible'});
   await p.waitForFunction(()=>{
    const nav=document.querySelector('.hdc-bottom-navigation');
    return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hdc-bottom-space'))>=Math.floor(nav.getBoundingClientRect().height);
   },null,{timeout:5000});
   const info=await dock.evaluate(nav=>{
    const rect=nav.getBoundingClientRect(),root=getComputedStyle(document.documentElement),body=getComputedStyle(document.body);
    return {height:rect.height,cols:getComputedStyle(nav).gridTemplateColumns.trim().split(/\s+/).length,
     space:parseFloat(root.getPropertyValue('--hdc-bottom-space')),padding:parseFloat(root.scrollPaddingBottom),bodyPadding:parseFloat(body.paddingBottom),overflow:document.documentElement.scrollWidth-innerWidth};
   });
   assert.equal(info.cols,3,'retain enlarged three-column dock');
   assert(info.space>=Math.floor(info.height)&&info.padding>=info.height+8&&info.bodyPadding>=info.height+70&&info.overflow<=1,JSON.stringify(info));
   const controls=await dock.locator(':scope > :is(a,button)').all();assert.equal(controls.length,6);
   for(const control of controls){
    const b=await control.evaluate(lineGeometry);assert(b.width>=44&&b.height>=44&&b.lines.length>=1&&!b.clipped,JSON.stringify(b));
    assert(b.centers.every(c=>Math.abs(c)<=2),'each localized line must centre inside its tab');
    assert.equal(await control.evaluate(e=>getComputedStyle(e).flexDirection),'column','long language label has icon above word');
   }
   assert.deepEqual(errors,[]);
  }finally{await ctx.close()}
 }
 console.log('PASS wrapped Home and Panchang CTA words centred at 320px in both appearances; enlarged Malayalam/Tamil dock retains all six complete centred labels and measured scroll reserve');
}

/* Preserve the full title while the late accessibility utility mounts. Use
   real deferred script delivery, not altered CSS, to exercise cold first paint
   at both tablet boundaries. The existing 768px Panchang 4px gate remains
   unchanged in the visual matrix below. */
async function testTabletHeaderReservation(){
 const geometry=()=>{
  const h=document.querySelector('.md-header__inner'),t=h?.querySelector('.md-header__topic:first-child');
  if(!h||!t)return null;
  const box=h.getBoundingClientRect(),tb=t.getBoundingClientRect();
  const range=document.createRange();range.selectNodeContents(t);
  const rects=[...range.getClientRects()].filter(r=>r.width>.5&&r.height>.5);
  const utility=h.querySelector('.abp-a11y-btn');
  return {height:box.height,titleWidth:tb.width,title:t.innerText,
    titleVisible:rects.length>0&&rects.every(r=>r.left>=tb.left-1&&r.right<=tb.right+1&&r.top>=box.top-1&&r.bottom<=box.bottom+1),
    utility:utility?{width:utility.getBoundingClientRect().width,height:utility.getBoundingClientRect().height}:null,
    margin:getComputedStyle(h.querySelector('.md-header__option')).marginInlineStart,
    overflow:document.documentElement.scrollWidth-innerWidth};
 };
 for(const width of [601,959])for(const mode of ['soft','dark']){
  const p=await browser.newPage({viewport:{width,height:920},reducedMotion:'reduce',serviceWorkers:'block'});
  try{
   await p.route('**/*',async r=>{
    const q=r.request();
    if(!q.url().startsWith(base)||q.resourceType()==='media')return r.abort();
    if(q.url().endsWith('/javascripts/abp-a11y.js')||q.url().endsWith('/assets/panchang/panchang-app.mjs'))await new Promise(resolve=>setTimeout(resolve,300));
    return r.continue();
   });
   await p.addInitScript(({mode})=>{
    localStorage.setItem('dhc-blend-display',mode);
    window.__hdcHeaderBeforeUtility=null;
    window.__hdcPanchangBeforeControls=null;
    const sample=()=>{
     const h=document.querySelector('.md-header__inner'),t=h?.querySelector('.md-header__topic:first-child');
     if(h&&t&&!h.querySelector('.abp-a11y-btn')&&getComputedStyle(h).minHeight==='72px'){
      const r=h.getBoundingClientRect();
      if(r.height>=72)window.__hdcHeaderBeforeUtility={height:r.height,titleWidth:t.getBoundingClientRect().width,margin:getComputedStyle(h.querySelector('.md-header__option')).marginInlineStart};
     }
     const fields=['.hdc-panchang-glance','.hdc-panchang-crosslinks','[data-hdc-panchang-settings]'];
     const hiddenSelectors=['[data-panchang-change-city]','[data-feedback-context-entry]','[data-panchang-compare]'];
     const hidden=hiddenSelectors.map(selector=>document.querySelector(selector));
     if(h&&getComputedStyle(h).minHeight==='72px'&&hidden.every(el=>el?.hidden&&getComputedStyle(el).visibility==='hidden')&&fields.every(selector=>document.querySelector(selector))){
      const previous=document.activeElement;
      const focusTargets=[hidden[0],hidden[1].querySelector('button'),hidden[2].querySelector('summary')].filter(Boolean);
      const focusBlocked=focusTargets.every(el=>{el.focus();return document.activeElement!==el;});
      if(previous&&document.activeElement!==previous)previous.focus();
      window.__hdcPanchangBeforeControls={fields:Object.fromEntries(fields.map(selector=>[selector,document.querySelector(selector).getBoundingClientRect().top+scrollY])),focusBlocked};
     }
     if(!h?.querySelector('.abp-a11y-btn')||document.querySelector('[data-panchang-status]')?.dataset.state!=='ready')requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
   },{mode});
   assert.equal((await p.goto(base+'panchang/',{waitUntil:'load'})).status(),200);
   await p.waitForFunction(()=>!!document.querySelector('.md-header__inner .abp-a11y-btn'));
   await p.evaluate(()=>document.fonts.ready);
   const before=await p.evaluate(()=>window.__hdcHeaderBeforeUtility),after=await p.evaluate(geometry);
   assert(before&&parseFloat(before.margin)>0,'Cold tablet slot must be observed before real Aa script mounts');
   assert(after.title==='Divine Hindu Cosmos'&&after.titleVisible&&after.overflow<=1,JSON.stringify({width,mode,after}));
   assert(Math.abs(before.height-after.height)<=4,'Cold tablet header must retain its height across utility hydration: '+JSON.stringify({width,mode,before,after}));
   assert(after.utility.width>=44&&after.utility.height>=44&&after.margin==='0px','Real Aa retains hit target and replaces reservation');
   await p.waitForFunction(()=>document.querySelector('[data-panchang-status]')?.dataset.state==='ready');
   const initial=await p.evaluate(()=>window.__hdcPanchangBeforeControls);
   assert(initial&&initial.focusBlocked,'Hidden reserved controls must remain unfocusable before calculation');
   const settled=await p.evaluate(selectors=>Object.fromEntries(selectors.map(selector=>[selector,document.querySelector(selector).getBoundingClientRect().top+scrollY])),Object.keys(initial.fields));
   for(const selector of Object.keys(initial.fields))assert(Math.abs(initial.fields[selector]-settled[selector])<=4,JSON.stringify({selector,width,mode,initial,settled}));
   for(const selector of ['[data-panchang-change-city]','[data-feedback-context-entry] button']){
    const action=p.locator(selector);assert(await action.isVisible()&&(await action.boundingBox()).height>=44);
   }
  }finally{await p.close()}
 }
 const noJs=await browser.newPage({viewport:{width:768,height:920},javaScriptEnabled:false});
 try{
  await noJs.route('**/*',r=>r.request().url().startsWith(base)&&r.request().resourceType()!=='media'?r.continue():r.abort());
  assert.equal((await noJs.goto(base+'panchang/')).status(),200);
  const after=await noJs.evaluate(geometry);
  assert(after.titleVisible&&after.margin==='0px'&&!after.utility,'No-script title retains full available space without a reserved control');
  for(const selector of ['[data-panchang-change-city]','[data-feedback-context-entry]','[data-panchang-compare]'])assert.equal(await noJs.locator(selector).evaluate(el=>getComputedStyle(el).display),'none','No-script hidden action cannot consume space');
 }finally{await noJs.close()}
 console.log('PASS tablet utility slot reservation, both boundaries and appearances, complete title and no-script fallback');
}

/* Numeric preset labels must fit their complete value, including 1008, at
   all measured narrow text sizes. Keep the maximum manual target legible and
   preserve the existing keyboard, persistence and local-only semantics. */
async function testJapaTargetLayout(){
 for(const [width,mode,size] of [[320,'soft',0],[320,'dark',0],[320,'soft',1],[320,'dark',2],[320,'soft',3],[320,'dark',3],[390,'soft',1],[390,'dark',2],[390,'dark',3],[1440,'soft',0]]){
  const context=await browser.newContext({viewport:{width,height:920},reducedMotion:'reduce',serviceWorkers:'block',hasTouch:width<500,isMobile:width<500,timezoneId:'Asia/Kolkata'});
  try{
   await context.route('**/*',r=>r.request().url().startsWith(base)&&r.request().resourceType()!=='media'&&!/\.(mp3|mp4|ogg|wav|opus|m4a|flac|webm)(\?|$)/i.test(r.request().url())?r.continue():r.abort());
   await context.addInitScript(({mode,size})=>{localStorage.setItem('dhc-blend-display',mode);localStorage.setItem('abp-language','en');localStorage.setItem('abp-a11y',JSON.stringify({text:size,contrast:false}));},{mode,size});
   const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
   assert.equal((await p.goto(base+'japa-counter/',{waitUntil:'load'})).status(),200);
   await p.waitForFunction(()=>document.querySelector('#abp-japa')?.dataset.ready);await p.evaluate(()=>document.fonts.ready);
   const info=await p.evaluate(()=>{
    const preset=[...document.querySelectorAll('.abp-japa__preset')].map(e=>{
     const box=e.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(e);
     const lines=[...range.getClientRects()].filter(r=>r.width>.5&&r.height>.5);
     return {label:e.textContent.trim(),width:box.width,height:box.height,x:box.left,y:box.top,inside:lines.length>0&&lines.every(r=>r.left>=box.left-1&&r.right<=box.right+1&&r.top>=box.top-1&&r.bottom<=box.bottom+1&&Math.abs((r.left+r.right-box.left-box.right)/2)<=2)};
    });
    const input=document.querySelector('#abp-japa-custom'),set=document.querySelector('#abp-japa-set-target'),box=input.getBoundingClientRect(),style=getComputedStyle(input),ctx=document.createElement('canvas').getContext('2d');
    ctx.font=style.font;const digits=ctx.measureText(input.max).width,content=box.width-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)-parseFloat(style.borderLeftWidth)-parseFloat(style.borderRightWidth);
    return {preset,max:input.max,content,digits,room:content-digits,buttonWidth:set.getBoundingClientRect().width,buttonHeight:set.getBoundingClientRect().height,overflow:document.documentElement.scrollWidth-innerWidth};
   });
   assert.deepEqual(info.preset.map(x=>x.label),['11','21','51','108','1008']);
   assert(info.preset.every(x=>x.width>=44&&x.height>=44&&x.inside),JSON.stringify({width,mode,size,info}));
   assert(info.max==='100008'&&info.room>=12&&info.buttonWidth>=44&&info.buttonHeight>=44&&info.overflow<=1,JSON.stringify({width,mode,size,info}));
   if(width===1440)assert.equal(new Set(info.preset.map(x=>x.y)).size,1,'retain five presets on spacious desktop');
   assert.equal(await p.locator('#abp-japa-sound').isChecked(),false);
   const target=p.locator('.abp-japa__preset[data-target="1008"]'),progress=p.locator('#abp-japa-progress');
   await target.focus();await target.press('Enter');assert.equal(await target.getAttribute('aria-pressed'),'true');assert.equal(await progress.getAttribute('max'),'1008');
   const custom=p.locator('#abp-japa-custom'),set=p.locator('#abp-japa-set-target');
   await custom.fill('100008');await set.focus();await set.press('Enter');assert.equal(await progress.getAttribute('max'),'100008');
   await p.reload();await p.waitForFunction(()=>document.querySelector('#abp-japa')?.dataset.ready);
   assert.equal(await custom.inputValue(),'100008');await custom.fill('999999');await set.press('Enter');assert.equal(await progress.getAttribute('max'),'100008');
   assert.equal(await p.locator('#abp-japa-sound').isChecked(),false);assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
 console.log('PASS responsive Japa presets and complete enlarged manual target, keyboard selection, maximum and persistence with sound disabled');
}

try{
 await testTabLabelCentering();
 await testJapaTargetLayout();
 await testTabletHeaderReservation();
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
         title=await chamber.getByRole('heading',{name:'Tools',level:1,exact:true}).boundingBox();
         assert.equal((await chamber.locator('.dhc-chamber-kicker').textContent()).trim(),'Royal Vedic Knowledge Chamber');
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
