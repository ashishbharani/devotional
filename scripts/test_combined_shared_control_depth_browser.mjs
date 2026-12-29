/* Isolated real browser qualification of the shared visual layer against the exact base. */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||'playwright');
const evidence='work/shared-control-depth-focus';
mkdirSync(evidence,{recursive:true});
function serve(dir,port){
 const s=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{env:{...process.env,HDC_SITE_DIR:dir,HDC_PREVIEW_PORT:String(port)},stdio:['ignore','pipe','inherit']});
 return new Promise((resolve,reject)=>{s.stdout.once('data',()=>resolve(s));s.once('error',reject);s.once('exit',code=>reject(new Error('server exited '+code)));});
}
const serverA=await serve(process.env.HDC_SHARED_BASELINE_SITE,4328);
const serverB=await serve('site',4329);
const roots=['http://127.0.0.1:4328/devotional/','http://127.0.0.1:4329/devotional/'];
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
const labels=['Darshan','Find','Library','Reader','Panchang','Tools'];
const widths=[320,360,375,390,414,430,600,768,820,1024,1280,1440,1536,1920,2560];
const receipt=[];
const primary=route=>route.startsWith('#')?'header.taskbar nav.tabs':'nav.ll-primary-rail:visible, .hdc-bottom-navigation.ll-mobile-rooms:visible';
const boxOverlap=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
function rgb(s){return (s.match(/[\d.]+/g)||[]).slice(0,3).map(Number)}
function luma(x){return x.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0)}
function contrast(a,b){const x=luma(a),y=luma(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
function contrastEndpoints(style){
 const colours=style.background.match(/rgb\([^)]*\)/g)||[];
 assert(colours.length>=2,'actual gradient endpoint colors '+style.background);
 return Math.min(...colours.map(c=>contrast(rgb(c),rgb(style.color))));
}
async function pageAt(root,route,width,height,opts={}){
 const cfg={viewport:{width,height},hasTouch:width<=820||height<600,isMobile:width<=820||height<600,
  serviceWorkers:'block',reducedMotion:'reduce',timezoneId:'Asia/Kolkata',...opts};
 const ctx=await browser.newContext(cfg);
 await ctx.route('**/*',r=>r.request().url().startsWith(root)&&r.request().resourceType()!=='media'?r.continue():r.abort());
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 const res=await p.goto(root+route,{waitUntil:'domcontentloaded'});assert(res?.ok(),route);
 await p.evaluate(()=>document.fonts.ready);
 if(route.startsWith('#'))await p.waitForFunction(room=>document.documentElement.dataset.roomActive===room,route.slice(1));
 await p.locator(primary(route)).waitFor({state:'visible'});
 return {ctx,p,errors};
}
async function sample(p,route){
 const nav=p.locator(primary(route));
 assert.equal(await nav.count(),1,route+' visible rail');
 return nav.evaluate(n=>{
  const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};
  const style=e=>{const s=getComputedStyle(e);return {shadow:s.boxShadow,background:s.backgroundImage,color:s.color,border:s.borderInlineStartColor,radius:s.borderRadius,outline:s.outlineStyle,animation:s.animationName,transition:s.transitionProperty}};
  let parent=n.parentElement;
  const neighbors=[...parent.children].filter(x=>x!==n&&x.getBoundingClientRect().width&&x.getBoundingClientRect().height).map(rect);
  return {rail:rect(n),neighbors,viewport:document.documentElement.clientWidth,overflow:document.documentElement.scrollWidth-innerWidth,
   state:document.documentElement.dataset.comfort||'',
   items:[...n.querySelectorAll(':scope > a')].map(e=>({label:e.innerText.trim().replace(/^[^A-Za-z]+/,''),href:e.getAttribute('href'),selected:!!(e.getAttribute('aria-current')||e.classList.contains('is-active')),box:rect(e),style:style(e)}))};
 });
}
function assertGeometry(s,center,tag){
 assert.equal(s.items.length,6,tag+' six controls');
 assert(s.overflow<=1,tag+' horizontal overflow '+s.overflow);
 for(const item of s.items){
  const b=item.box;assert(b.width>=43.99&&b.height>=43.99,tag+' 44px '+JSON.stringify(item));
  assert(b.left>=-1&&b.right<=s.viewport+1,tag+' bounds '+JSON.stringify(b));
 }
 for(let i=0;i<s.items.length;i++)for(let j=i+1;j<s.items.length;j++)
  assert(!boxOverlap(s.items[i].box,s.items[j].box),tag+' primary controls overlap');
 if(center)for(const n of s.neighbors)assert(!boxOverlap(s.rail,n),tag+' adjacent brand/menu overlap '+JSON.stringify(n));
 if(center)assert(Math.abs((s.rail.left+s.rail.right-s.viewport)/2)<=1,tag+' primary rail not centered '+JSON.stringify(s.rail));
}
function compareSemantics(a,b,tag){
 // The runtime navigation builds absolute URLs on each isolated preview origin.
 // Remove only the corresponding exact test origin; any unexpected origin,
 // relative spelling, path, query and fragment remain strict comparisons.
 const mapping=(sample,index)=>sample.items.map(x=>{
  const origin=new URL(roots[index]).origin;
  const href=x.href.startsWith(origin+'/') ? x.href.slice(origin.length) : x.href;
  return [x.label,href,x.selected];
 });
 assert.deepEqual(mapping(b,1),mapping(a,0),tag+' navigation mapping preserved');
}
function assertDepth(s,tag){
 const active=s.items.filter(x=>x.selected),rest=s.items.filter(x=>!x.selected);
 assert.equal(active.length,1,tag+' selected room');
 for(const item of s.items){
  assert.notEqual(item.style.shadow,'none',tag+' lacks actual depth '+item.label);
  assert(item.style.background.includes('linear-gradient'),tag+' lacks gradient '+item.label);
  assert(contrastEndpoints(item.style)>=4.5,tag+' gradient endpoint contrast '+item.label);
 }
 assert(rest.every(x=>x.style.shadow!==active[0].style.shadow&&x.style.background!==active[0].style.background),tag+' distinct selected state');
}
async function switchDark(p,route){
 if(route.startsWith('#')){
  await p.locator('#screen-comfort').click();
  await p.locator('#light-mode').click();
  await p.keyboard.press('Escape');
  await p.waitForFunction(()=>!document.documentElement.hasAttribute('data-light'));
 }else{
  const old=await p.locator('body').getAttribute('data-md-color-scheme');
  if(old!=='abp-dark')await p.locator('.md-header__option label:visible').click();
  await p.waitForFunction(()=>document.body.dataset.mdColorScheme==='abp-dark');
 }
}
async function paired(route,w,h,opts={},mode='soft',shot=false){
 const pair=[];
 try{
  for(const root of roots){
   const v=await pageAt(root,route,w,h,opts);pair.push(v);
   if(mode==='dark')await switchDark(v.p,route);
  }
  const [x,y]=await Promise.all(pair.map(v=>sample(v.p,route)));
  const tag=route+' '+w+'x'+h+' '+mode;
  if(route==='#darshan'){
   // The independently qualified Home header changes sticky clearance and real
   // route-focus scrolling. Preserve the exact original art geometry within its
   // room, not the former obscured absolute viewport position. The separate
   // actual-generated Home gate verifies header/focus/art hit/visibility.
   const geometry=await Promise.all(pair.map(v=>v.p.locator('#shrine-plate').evaluate(async e=>{
    await e.decode();
    const box=e.getBoundingClientRect(),room=document.getElementById('darshan').getBoundingClientRect(),style=getComputedStyle(e);
    return {box:{x:box.x,y:box.y,width:box.width,height:box.height},localY:box.y-room.y,
     source:e.getAttribute('src'),alt:e.getAttribute('alt'),natural:[e.naturalWidth,e.naturalHeight],
     fit:style.objectFit,position:style.objectPosition};
   })));
   assert(geometry.every(g=>g.box.width>0&&g.box.height>0&&g.natural[0]>0&&g.natural[1]>0),tag+' original shrine decoded geometry');
   for(const field of ['x','width','height'])assert(Math.abs(geometry[0].box[field]-geometry[1].box[field])<=1,tag+' shrine '+field+' '+JSON.stringify(geometry));
   assert(Math.abs(geometry[0].localY-geometry[1].localY)<=1,tag+' original shrine vertical geometry relative to its room '+JSON.stringify(geometry));
   for(const field of ['source','alt','natural','fit','position'])assert.deepEqual(geometry[0][field],geometry[1][field],tag+' exact shrine source/crop '+field);
  }
  if(w<1200&&!route.startsWith('#')&&opts.forcedColors!=='active')assert(y.items.every(i=>i.style.border==='rgba(0, 0, 0, 0)'),tag+' dock inline divider remains transparent');
  compareSemantics(x,y,tag);
  assertGeometry(y,w>=1200&&h>=600,tag);
  if(opts.forcedColors==='active'){
   assert.deepEqual(y.items.map(x=>[x.style.shadow,x.style.background,x.style.color]),x.items.map(x=>[x.style.shadow,x.style.background,x.style.color]),tag+' native forced-color appearance preserved');
  }else assertDepth(y,tag);
  if(opts.reducedMotion==='reduce'){
   assert.deepEqual(y.items.map(x=>[x.style.animation,x.style.transition]),x.items.map(x=>[x.style.animation,x.style.transition]),tag+' no new motion');
  }
  for(const v of pair)assert.deepEqual(v.errors,[],tag+' actual page errors');
  if(shot)for(let i=0;i<pair.length;i++)await pair[i].p.screenshot({path:evidence+'/'+(i?'candidate':'baseline')+'-'+route.replace(/[^a-z]+/g,'-')+'-'+w+'-'+mode+'.png'});
  receipt.push({tag,rail:y.rail,active:y.items.find(x=>x.selected)?.label,shadows:y.items.map(x=>x.style.shadow)});
 }finally{await Promise.all(pair.map(v=>v.ctx.close()))}
}
try{
 for(const w of widths)for(const route of ['#darshan','library/'])await paired(route,w,900,{reducedMotion:'no-preference'},'soft',[390,1440].includes(w));
 for(const [w,h] of [[844,390],[838,390],[768,400],[1024,500]])for(const route of ['#darshan','library/'])await paired(route,w,h,{hasTouch:true,isMobile:true,reducedMotion:'reduce'},'soft');
 for(const route of ['#reader','library/','tools/indian-ephemeris/','reader/bhagavad-gita/chapter-2/'])for(const w of [390,1440])await paired(route,w,900,{reducedMotion:'reduce'},'dark');
 for(const route of ['#darshan','library/','tools/indian-ephemeris/'])await paired(route,390,900,{forcedColors:'active',reducedMotion:'reduce'},'soft');
 const selectedRoutes=[['tools/indian-ephemeris/','.eph-tabs button'],['japa-counter/','.abp-japa__preset'],['reader/bhagavad-gita/chapter-2/','.hdc-practice-controls button:not(:disabled,.abp-btn--danger,[data-danger],[aria-disabled="true"],[aria-pressed="true"],[aria-selected="true"])'],['tools/','.hdc-gita-picker button:not(:disabled,[aria-disabled="true"])'],['categories/01-deities-sub-deities-and-divine-forms/','.dhc-deity-pagination>button:not(:disabled,[aria-disabled="true"])']];
 for(const w of [390,1440])for(const [route,selector] of selectedRoutes){
  const v=await pageAt(roots[1],route,w,900);
  try{
   const buttons=v.p.locator(selector+':visible');await buttons.first().waitFor();
   for(const item of await buttons.all()){
    const style=await item.evaluate(e=>({shadow:getComputedStyle(e).boxShadow,background:getComputedStyle(e).backgroundImage,color:getComputedStyle(e).color,box:e.getBoundingClientRect().toJSON()}));
    assert.notEqual(style.shadow,'none',route+' secondary depth');
    assert(style.background.includes('linear-gradient'),route+' secondary gradient');
    assert(contrastEndpoints(style)>=4.5,route+' secondary actual contrast');
   }
   assert.deepEqual(v.errors,[],route+' page errors');
  }finally{await v.ctx.close()}
 }
 // Actual DOM focus, hover and pressed states: preserve real interaction rather than adding test-only CSS.
 for(const [route,width] of [['#darshan',1440],['library/',1440],['#darshan',390],['library/',390]]){
  const v=await pageAt(roots[1],route,width,900,{reducedMotion:'reduce'});
  try{
   for(const selected of [false,true]){
    const anchors=v.p.locator(primary(route)).locator('a');
    const index=await anchors.evaluateAll((es,selected)=>es.findIndex(e=>Boolean(e.getAttribute('aria-current')||e.classList.contains('is-active'))===selected),selected);
    assert(index>=0,route+' intended state selector');
    const el=anchors.nth(index);
    const read=()=>el.evaluate(e=>({shadow:getComputedStyle(e).boxShadow,active:e.matches(':active'),hover:e.matches(':hover'),focus:e.matches(':focus-visible'),outline:getComputedStyle(e).outlineStyle,rect:e.getBoundingClientRect().toJSON()}));
    await v.p.mouse.move(0,0);
    await el.blur();
    const original=await read();
    await el.focus();
    const focus=await read();
    assert.notEqual(focus.outline,'none',route+' focus visible');
    await el.hover();
    const hover=await read();
    if(!selected)assert.notEqual(original.shadow,hover.shadow,route+' hover cue');
    await v.p.mouse.down();
    try{
     const pressed=await read();
     assert.equal(pressed.active,true,route+' actual :active');
     assert.notEqual(pressed.shadow,hover.shadow,route+' pressed cue');
     assert(pressed.shadow.includes('0px 2px 3px 0px inset'),route+' exact intended tactile shadow');
     assert.deepEqual(pressed.rect,hover.rect,route+' pressed layout unchanged');
     assert.equal(pressed.outline,hover.outline,route+' focus outline retained');
     console.log(JSON.stringify({route,width,selected,original,focus,hover,pressed}));
    }finally{await v.p.mouse.move(0,0);await v.p.mouse.up()}
   }
   assert.deepEqual(v.errors,[]);
  }finally{await v.ctx.close()}
 }
 console.log('PASS 8 real current/rest Home/Library desktop/mobile pressed, hover and focus states');
 // Enlarged text uses native Home comfort and app persisted a11y, not a test override of CSS.
 for(const w of [320,390,1440]){
  const v=await pageAt(roots[1],'#darshan',w,900,{reducedMotion:'reduce'});
  try{
   await v.p.locator('#screen-comfort').click();await v.p.getByLabel('Extra large',{exact:true}).focus();await v.p.keyboard.press('Space');await v.p.keyboard.press('Escape');
   assertGeometry(await sample(v.p,'#darshan'),false,'native enlarged Home '+w);
  }finally{await v.ctx.close()}
  const c=await browser.newContext({viewport:{width:w,height:900},hasTouch:w<900,isMobile:w<900,serviceWorkers:'block',reducedMotion:'reduce'});
  await c.addInitScript(()=>localStorage.setItem('abp-a11y',JSON.stringify({text:3,contrast:false})));
  await c.route('**/*',r=>r.request().url().startsWith(roots[1])&&r.request().resourceType()!=='media'?r.continue():r.abort());
  try{
   const p=await c.newPage();await p.goto(roots[1]+'library/');await p.waitForFunction(()=>document.documentElement.classList.contains('abp-text-3'));await p.evaluate(()=>document.fonts.ready);assertGeometry(await sample(p,'library/'),false,'native enlarged Library '+w);
  }finally{await c.close()}
 }
 console.log('PASS actual browser shared rail width/landscape/theme/force/motion, secondary controls and interaction; receipts',JSON.stringify(receipt));
}finally{await browser.close();serverA.kill();serverB.kill();}
