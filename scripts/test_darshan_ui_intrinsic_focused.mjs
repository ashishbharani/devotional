/* Independent quiet Darshan chooser and live-status layout only. No particle/bell timing claim. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {resolve,extname,sep} from 'node:path';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
const [candidateDir]=process.argv.slice(2);
assert(candidateDir);
const out=resolve('work/darshan-ui-only');mkdirSync(out,{recursive:true});
const prefix='/devotional/',media=/\.(?:mp3|wav|mp4|ogg|webm|vtt|m4a)(?:$|\?)/i,types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.wasm':'application/wasm','.xml':'text/xml'};
const sha=b=>createHash('sha256').update(b).digest('hex');
const blob=b=>createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');
const roots=[resolve(candidateDir)];
const pins=['1677b153e2b1851de74915dba5b71e0755a87871'];
for(let i=0;i<roots.length;i++){
 assert.equal(blob(readFileSync(resolve(roots[i],'javascripts/living-light-ritual.js'))),pins[i]);
 assert.equal(sha(readFileSync(resolve(roots[i],'assets/living-light/c143acafc1a27244.webp'))),'c143acafc1a27244d250099c7110f4051e8befd884ddf9c322bcda1bc163f574');
}
const servers=await Promise.all(roots.map(async root=>{
 const s=createServer((req,res)=>{try{
 const u=new URL(req.url,'http://localhost');if(req.method!=='GET'||!u.pathname.startsWith(prefix)||media.test(u.pathname))return res.writeHead(404).end();
 const key=decodeURIComponent(u.pathname.slice(prefix.length)),file=resolve(root,!key||key.endsWith('/')?key+'index.html':key);
 assert(file.startsWith(root+sep));const bytes=readFileSync(file);
 res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(bytes);
 }catch{res.writeHead(404).end()}});
 await new Promise(r=>s.listen(0,'127.0.0.1',r));return s;
}));
const bases=servers.map(s=>'http://127.0.0.1:'+s.address().port+prefix);
let browser;
const locales=['en','hi','mr','gu','bn','pa','te','kn','ml','ta'];
const report={timings:[],flowers:[],native:[],locales:[],fallback:[]};
const geometry=()=>{const a=document.getElementById('shrine-plate'),s=document.getElementById('diya-status'),q=document.querySelector('.petal-layer'),r=e=>{const x=e.getBoundingClientRect();return [x.x,x.y,x.width,x.height]};return{shrine:r(a),status:r(s),copy:r(document.querySelector('#darshan .temple-copy')),row:[...document.querySelectorAll('#darshan .temple-copy > .shared-view')].map(r),petal:r(q),natural:[a.naturalWidth,a.naturalHeight],src:a.getAttribute('src'),fit:getComputedStyle(a).objectFit,position:getComputedStyle(a).objectPosition,scroll:scrollY,doc:document.documentElement.scrollHeight,docWidth:document.documentElement.scrollWidth,innerWidth,statusScrollWidth:s.scrollWidth,statusClientWidth:s.clientWidth,role:s.getAttribute('role'),message:s.textContent,petals:q.querySelectorAll('.petal').length}};
const eqRect=(a,b,what)=>{assert.equal(a.length,b.length,what);for(let i=0;i<a.length;i++)assert(Math.abs(a[i]-b[i])<=1/64,what+' '+JSON.stringify([a,b]))};
const idleCount=()=>typeof cleanPlates==='undefined'?0:cleanPlates.filter(Boolean).length;
async function pageFor(index,width,height,{lang='en',size='normal',still=false,noIdle=false,noJS=false,home=false}={}){
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:width<900,isMobile:width<900,locale:lang==='en'?'en-IN':lang+'-IN',reducedMotion:still?'reduce':'no-preference',timezoneId:'Asia/Kolkata',serviceWorkers:'block',javaScriptEnabled:!noJS});
 const blocked=[],errors=[];
 await ctx.route('**/*',r=>{const req=r.request(),url=req.url();if(!url.startsWith(bases[index])||req.resourceType()==='media'||media.test(url)||req.method()!=='GET'){blocked.push({type:req.resourceType(),external:!url.startsWith(bases[index])});return r.abort()}return r.continue()});
 await ctx.addInitScript(({lang,size,noIdle})=>{
  localStorage.setItem('abp-language',lang);
  localStorage.setItem('dhc-ritual-audio','muted');
  if(size!=='normal')localStorage.setItem('abp-a11y',JSON.stringify({text:size==='large'?1:2}));
  if(noIdle){window.requestIdleCallback=undefined;window.cancelIdleCallback=undefined;}
 },{lang,size,noIdle});
 const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
 await p.goto(bases[index]+(home?'':'#darshan'),{waitUntil:'domcontentloaded'});
 if(!noJS){
  await p.waitForFunction(()=>document.documentElement.dataset.roomActive!==undefined);
  if(!home){await p.locator('#shrine-plate').evaluate(e=>e.decode());await p.evaluate(()=>document.fonts.ready);assert.equal(await p.locator('#sound').getAttribute('aria-pressed'),'false');assert.equal(await p.locator('html').getAttribute('data-comfort'),size==='normal'?null:size);}
 }
 return {ctx,p,blocked,errors,close:async()=>{assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);await ctx.close()}};
}
const activeText='Flowers falling (15 sec).',completeText='The flower offering is complete.';
report.reserve=[];
async function reserveParity(p,message,scope){
 const slot=p.locator('.darshan-status-slot');
 const proof=await slot.evaluate((e,completion)=>{
  const live=e.querySelector('#diya-status'),hidden=e.querySelector('.darshan-status-reserve'),s=getComputedStyle(live),v=getComputedStyle(hidden),rect=o=>{const r=o.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};
  const range=document.createRange();range.selectNodeContents(hidden);
  return{liveRole:live.getAttribute('role'),liveHidden:live.getAttribute('aria-hidden'),liveVisibility:s.visibility,liveText:live.textContent,reserveHidden:hidden.getAttribute('aria-hidden'),reserveVisibility:v.visibility,reservePointer:v.pointerEvents,reserveTab:hidden.tabIndex,reserveText:hidden.textContent,reserveRole:hidden.getAttribute('role'),liveRect:rect(live),reserveRect:rect(hidden),liveFont:s.font,hiddenFont:v.font,liveLine:s.lineHeight,hiddenLine:v.lineHeight,liveWrap:s.overflowWrap,hiddenWrap:v.overflowWrap,grid:getComputedStyle(e).display,liveArea:s.gridArea,hiddenArea:v.gridArea,lines:range.getClientRects().length};
 },completeText);
 const snapshot=await slot.ariaSnapshot();const receipt={scope,message,...proof,snapshot};report.reserve.push(receipt);
 assert.equal(await slot.getByRole('status').count(),1,'Only actual status accessible');
 assert.equal(proof.liveRole,'status');assert.equal(proof.liveHidden,null);assert.equal(proof.liveVisibility,'visible');assert.equal(proof.liveText,message);
 assert.equal(proof.reserveHidden,'true');assert.equal(proof.reserveVisibility,'hidden');assert.equal(proof.reservePointer,'none');assert.equal(proof.reserveTab,-1);assert.equal(proof.reserveRole,null);assert.equal(proof.reserveText,completeText);
 assert.equal(proof.liveFont,proof.hiddenFont);assert.equal(proof.liveLine,proof.hiddenLine);assert.equal(proof.liveWrap,proof.hiddenWrap);assert.equal(proof.grid,'grid');assert.equal(proof.liveArea,proof.hiddenArea);eqRect(proof.liveRect,proof.reserveRect,'Same intrinsic grid cell');
 const seen=snapshot.split(completeText).length-1;assert.equal(seen,message===completeText?1:0,'No duplicate hidden completion text in accessibility tree');
 return receipt;
}
const abs=(r,v)=>[r[0],r[1]+v.scroll,r[2],r[3]];
function statusParity(before,v,scope){
 assert.equal(v.role,'status');assert.equal(v.src,before.src);assert.deepEqual(v.natural,before.natural);assert.equal(v.fit,before.fit);assert.equal(v.position,before.position);
 assert(v.docWidth<=v.innerWidth+1,scope+' document overflow');assert(v.statusScrollWidth<=v.statusClientWidth+1,scope+' status clipping');
 eqRect(abs(v.shrine,v),abs(before.shrine,before),scope+' shrine');eqRect(abs(v.petal,v),abs(before.petal,before),scope+' petal clip');
 eqRect(abs(v.status,v),abs(before.status,before),scope+' status geometry');eqRect(abs(v.copy,v),abs(before.copy,before),scope+' copy geometry');
 assert.equal(v.doc,before.doc,scope+' page height');assert.equal(v.row.length,1);eqRect(abs(v.row[0],v),abs(before.row[0],before),scope+' prayer/artwork row');
}
async function chooser(p){
 const opener=p.getByRole('link',{name:'Other deity artworks',exact:true});
 assert.equal(await p.getByRole('link',{name:'Choose deity',exact:true}).count(),0);
 assert.equal(await p.locator('#darshan .temple-copy > .shared-view').count(),1);
 const proof=await opener.evaluate(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return{width:r.width,height:r.height,shadow:s.boxShadow,underline:s.textDecorationLine,href:e.getAttribute('href'),prayer:!!e.parentElement.querySelector('a[href$="/ganesha/"]')}});
 assert(proof.width>=44&&proof.height>=44&&proof.shadow==='none'&&proof.underline.includes('underline')&&proof.prayer);assert.equal(proof.href,'./tools/art-gallery/');
 await opener.focus();await opener.press('Enter');
 const dialog=p.getByRole('dialog',{name:'Choose deity'});await dialog.waitFor({state:'visible'});
 await p.waitForFunction(()=>!document.getElementById('darshan-deity').disabled);
 const defaultCount=await p.locator('#darshan-deity option').count();assert.equal(defaultCount,55);
 await p.locator('#darshan-show-all').check();const expanded=await p.locator('#darshan-deity option').count();assert.equal(expanded,349);
 await p.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});assert.equal(await opener.evaluate(e=>document.activeElement===e),true);
 return {...proof,defaultCount,expanded,keyboard:true};
}
async function actualLayout(width,height){
 const x=await pageFor(0,width,height),p=x.p;
 try{
  const q=await chooser(p);const offer=p.locator('#offer-flowers');await offer.scrollIntoViewIfNeeded();await p.waitForTimeout(250);
  const before=await p.evaluate(geometry);await offer.click();await p.waitForFunction(text=>document.getElementById('diya-status').textContent===text,activeText,{timeout:14000});
  const active=await p.evaluate(geometry);
  await p.waitForFunction(text=>document.getElementById('diya-status').textContent===text,completeText,{timeout:20000});
  const complete=await p.evaluate(geometry);
  const receipt={width,height,chooser:q,before,active,complete,scope:'Actual flower status layout only; no particle/animation frame qualification'};
  report.flowers.push(receipt);console.log('UI_ACTUAL_LAYOUT',JSON.stringify(receipt));statusParity(before,active,'actual active');statusParity(before,complete,'actual completion');
 }finally{await x.close()}
}
async function syntheticLayout(width,height,size,lang='ml',scale=1){
 const x=await pageFor(0,width,height,{lang,size}),p=x.p;
 try{
  if(scale!==1){const font=await p.evaluate(scale=>{const e=document.documentElement,before=parseFloat(getComputedStyle(e).fontSize);e.style.fontSize=before*scale+'px';return{before,after:parseFloat(getComputedStyle(e).fontSize)}},scale);assert.equal(font.after,font.before*scale);}
  const q=await chooser(p);await p.locator('#offer-flowers').scrollIntoViewIfNeeded();const before=await p.evaluate(geometry),states=[];
  await reserveParity(p,'',width+'-'+size+'-empty');
  for(const message of [activeText,completeText]){
    await p.locator('#diya-status').evaluate((e,t)=>{e.textContent=t;},message);
    states.push(await p.evaluate(geometry));await reserveParity(p,message,width+'-'+size+'-'+message);
  }
  const receipt={width,height,size,lang,scale,chooser:q,before,states,scope:'Synthetic exact live-region text states in actual candidate; simulated root enlargement, not browser zoom'};
  report.flowers.push(receipt);console.log('UI_SYNTHETIC_LAYOUT',JSON.stringify(receipt));for(const v of states)statusParity(before,v,'exact status text state');
  const expected=scale===2?83.625:size==='normal'?21.890625:size==='large'?24.5:size==='largest'&&width===320?52.28125:null;
  if(expected!==null)assert(Math.abs(before.status[3]-expected)<=1/64,'Measured prior one-line or measured two-line status slot preserved: '+JSON.stringify({width,size,scale,actual:before.status[3],expected}));
 }finally{await x.close()}
}
const failures=[];
async function run(label,fn){try{await fn();console.log('UI_FOCUSED_PASS',label)}catch(e){const failure={label,error:String(e)};failures.push(failure);console.log('UI_FOCUSED_FAIL',JSON.stringify(failure));}}
try{
 browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 // Only the largest breakpoint changed. Reuse the prior actual normal/large
 // full build proof; execute bounded actual CSS synthetic text states here.
 for(const [w,h,size,lang] of [[320,800,'largest','ml'],[390,844,'largest','ml'],[430,900,'largest','ml'],[320,800,'large','ml'],[390,844,'large','ml'],[360,800,'normal','en'],[1440,900,'normal','en']])await run(w+'-'+size,()=>syntheticLayout(w,h,size,lang));
 await run('390-synthetic2x',()=>syntheticLayout(390,844,'normal','ml',2));
 for(const locale of locales)await run('locale-'+locale,async()=>{
  const x=await pageFor(0,390,844,{lang:locale,still:true}),p=x.p;
  try{const q=await chooser(p);await p.locator('#offer-flowers').click();assert.equal(await p.locator('#diya-status').getAttribute('role'),'status');assert.equal(await p.locator('#diya-status').innerText(),'Flower offering made. Motion is off.');assert.equal(await p.locator('.petal-layer .petal').count(),0);assert.equal(await p.evaluate(()=>localStorage.getItem('abp-language')),locale);await reserveParity(p,'Flower offering made. Motion is off.','locale-'+locale);report.locales.push({locale,chooser:q,statusFallback:'English existing Home status',reducedNoMotion:true});}finally{await x.close()}
 });
 await run('noJS-Gallery',async()=>{const j=await pageFor(0,390,844,{noJS:true});try{const a=j.p.locator('#darshan-artwork');assert.equal(await a.getAttribute('href'),'./tools/art-gallery/');assert.equal(await a.textContent(),'Other deity artworks');report.fallback.push({noJSHref:true})}finally{await j.close()}});
 assert.deepEqual(failures,[],'All focused layout/chooser/locale/noJS checks remain mandatory');
 console.log('PASS independent Darshan focused UI/status',JSON.stringify({layouts:report.flowers.length,locales:report.locales.length,fallback:report.fallback,scope:'Local exact three-payload overlay diagnostic; not full build or release'}));
}finally{report.failures=failures;writeFileSync(resolve(out,'aggregate.json'),JSON.stringify(report,null,2));if(browser)await browser.close();await Promise.all(servers.map(s=>new Promise(r=>s.close(r))));}
