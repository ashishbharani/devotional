import assert from 'node:assert/strict';
import {readFile,stat,mkdir,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
const root=resolve(process.argv[2]);
const out=resolve('work/legal-arrow-signed');
await mkdir(out,{recursive:true});
const mime={".html":"text/html;charset=utf-8",".css":"text/css",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".svg":"image/svg+xml",".webp":"image/webp",".png":"image/png",".woff2":"font/woff2",".wasm":"application/wasm"};
const mediaExt=/\.(?:mp3|mp2|mpeg|mpg|m4a|m4b|m4p|mp4|m4v|webm|weba|ogg|oga|ogv|wav|flac|aac|opus|mid|midi|aif|aiff|aifc|amr|wma|wmv|mov|avi|mkv|mka|m3u|m3u8|mpd|pls|ts|m2ts|mts|3gp|3g2|ac3|eac3|au|caf|ra|rm|asf|vtt|srt)(?:$|[/?#;])/i;
function decodedPath(u){
 let path=u.pathname;
 for(let i=0;i<3;i++){const next=decodeURIComponent(path);if(next===path)return path;path=next;}
 if(/%[0-9a-f]{2}/i.test(path))throw Error('nested path encoding');
 return path;
}
function blockedMedia(path,headers,resourceType=''){
 return mediaExt.test(path)||/^(?:media|audio|video|track)$/i.test(resourceType)||
  /(?:audio|video)\s*\//i.test(headers.accept||'')||
  /^(?:audio|video|track)$/i.test(headers['sec-fetch-dest']||'');
}

const server=createServer(async(req,res)=>{
 try{
  const u=new URL(req.url,base),path=decodedPath(u);
  if(req.method!=='GET'||u.origin!==new URL(base).origin||req.headers.host!==new URL(base).host||!path.startsWith('/devotional/')||blockedMedia(path,req.headers)){res.writeHead(403);res.end();return;}
  let file=resolve(root,path.slice(12));assert(file===root||file.startsWith(root+sep));
  if((await stat(file)).isDirectory())file=resolve(file,'index.html');
  const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'});res.end(bytes);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port+'/devotional/';
const ready = p=>p.waitForFunction(()=>document.querySelector("[data-panchang-status]")?.dataset.state==="ready",null,{timeout:60000});
const overflow = p=>p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
const open = async(p,route)=>assert((await p.goto(base+route,{waitUntil:"domcontentloaded"})).ok(),route);
function noSplit(el) {
  const rects = [];
  for (const n of el.childNodes) {
    if (n.nodeType!==Node.TEXT_NODE) continue;
    for (const m of n.textContent.matchAll(/\S+/gu)) {
      const r = document.createRange();
      r.setStart(n,m.index); r.setEnd(n,m.index+m[0].length);
      rects.push([m[0],new Set([...r.getClientRects()].map(x=>Math.round(x.y))).size]);
    }
  }
  return {text:el.textContent,words:rects,width:el.clientWidth,scroll:el.scrollWidth};
}

const exactValues=new Map();
async function daily(page,label,date="2026-12-22") {
  await open(page,"panchang/?date="+date); await ready(page);
  const cards=page.locator(".hdc-panchang-glance dd");
  const rec=await cards.evaluateAll(els=>els.map(e=>e.textContent));
  assert.equal(rec.length,3);
  assert.equal(rec[1],date==="2026-12-22"?"Shukla Trayodashi":"Krishna Trayodashi",label+" audited real tithi");
  if(date==="2026-04-15") assert.equal(rec[2],"Purva Bhadrapada",label+" long Nakshatra");
  if(!exactValues.has(date)) exactValues.set(date,rec);
  assert.deepEqual(rec,exactValues.get(date),label+" responsive CSS does not change values");
  const measures=[];
  for(const card of await cards.all()){
    const m=await card.evaluate(noSplit); measures.push(m);
    assert(m.words.every(([,n])=>n<=1),label+" never splits a sacred word: "+JSON.stringify(m));
    assert(m.scroll<=m.width+1,label+" value fits card");
  }
  assert(await overflow(page)<=1,label+" no page overflow");
  console.log("PASS Panchang glance",date,label,JSON.stringify(measures));
}

const results=[];
const persist=()=>writeFile(resolve(out,'aggregate.json'),JSON.stringify(results,(_k,v)=>typeof v==='string'?v.replace(/https?:\/\/[^\s/"<>]+/g,''):v,2));
const profiles=[{width:320,mode:'dark',text:3},{width:390,mode:'light',text:0},...Array.from({length:6},()=>({width:390,mode:'light',text:3}))];
let failures=0;
try{
 for(const [attempt,{width,mode,text}] of profiles.entries()){
  const label=width+'-'+mode+'-'+text,record={attempt,label,phases:[],events:[]};
  results.push(record);
  const browser=await chromium.launch({proxy:{server:'http://127.0.0.1:9',bypass:'127.0.0.1'}});
  const page=await browser.newPage({viewport:{width,height:width===320?700:900},hasTouch:width<768,isMobile:width<768,serviceWorkers:'block',reducedMotion:'reduce'});
  try{
   await page.route('**/*',r=>{try{
    const req=r.request(),u=new URL(req.url()),path=decodedPath(u);
    if(req.method()!=='GET'||u.origin!==new URL(base).origin||!path.startsWith('/devotional/')||blockedMedia(path,req.headers(),req.resourceType()))return r.abort();
    return r.continue();
   }catch{return r.abort();}});
   await page.addInitScript(({mode,text})=>{
    localStorage.setItem("dhc-blend-display",mode);localStorage.setItem("abp-a11y",JSON.stringify({text,motion:true}));
    const events=window.__legalEvents=[];
    const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};};
    const who=e=>e instanceof Element?{tag:e.tagName,id:e.id,role:e.getAttribute('role'),region:e===window.__legalRegion}:null;
    const record=(kind,extra)=>{if(!window.__legalRegion||events.length>=200)return;const region=window.__legalRegion;events.push({t:performance.now(),kind,active:who(document.activeElement),connected:region.isConnected,left:region.scrollLeft,winX:scrollX,winY:scrollY,...extra});};
    for(const type of ['focusin','focusout','keydown','keyup']){
      addEventListener(type,event=>{
       record(type,{target:who(event.target),key:event.key??null,trusted:event.isTrusted,defaultPrevented:event.defaultPrevented});
       if(type==='keydown')queueMicrotask(()=>record('keydown-after-listeners',{target:who(event.target),key:event.key,trusted:event.isTrusted,defaultPrevented:event.defaultPrevented}));
      },true);
    }
    addEventListener('scroll',event=>record('scroll',{target:who(event.target)}),true);
    window.__legalSnapshot=()=>{const e=window.__legalRegion,s=getComputedStyle(e),active=document.activeElement;
      return {path:location.pathname+location.search+location.hash,t:performance.now(),connected:e.isConnected,same:e===document.querySelector('.abp-policy-table-scroll'),active:who(active),region:box(e),activeBox:active?box(active):null,w:e.clientWidth,sw:e.scrollWidth,left:e.scrollLeft,top:e.scrollTop,dir:s.direction,overflowX:s.overflowX,overflowY:s.overflowY,scrollBehavior:s.scrollBehavior,snap:s.scrollSnapType,overscroll:s.overscrollBehaviorX,writingMode:s.writingMode,tabindex:e.tabIndex,visibility:document.visibilityState,hasFocus:document.hasFocus(),viewport:{w:innerWidth,h:innerHeight,scale:visualViewport?.scale},theme:document.body?.getAttribute('data-md-color-scheme'),events:events.length};};
   },{mode,text});
   // Exact original two calculated daily views, then actual direct legal navigation.
   await daily(page,label);
   assert.equal(await page.locator("body").getAttribute("data-md-color-scheme"),mode==="dark"?"abp-dark":"abp-light",label+" actual active color mode");
   await daily(page,label,"2026-04-15");
   await open(page,"legal/privacy/");
   const region=page.getByRole("region",{name:/Processing choices at a glance/});
   await region.waitFor({state:"visible"});
   assert.equal(await region.locator("table tr").count(),8,label+" intact rows and headings");
   assert.equal(await region.locator("table thead th").count(),3,label+" intact column headers");
   assert.equal(await region.locator("table td").count(),21,label+" intact data cells");
   assert.equal(await region.getAttribute("tabindex"),"0");
   await region.evaluate(e=>window.__legalRegion=e);
   const point=async name=>{const state=await page.evaluate(()=>window.__legalSnapshot());record.phases.push({name,state});};
   await point('visible');
   await region.focus();
   await page.keyboard.press("Shift+Tab"); await page.keyboard.press("Tab");
   assert(await region.evaluate(e=>document.activeElement===e),label+" actual keyboard re-enters region");
   assert(await region.evaluate(e=>{const s=getComputedStyle(e);return parseFloat(s.outlineWidth)>=2&&s.outlineStyle!=="none";}),label+" keyboard focus ring");
   const g=await region.evaluate(e=>({w:e.clientWidth,sw:e.scrollWidth,innerScrollers:[...e.querySelectorAll(".md-typeset__scrollwrap")].filter(x=>getComputedStyle(x).overflowX==="auto"&&x.scrollWidth>x.clientWidth+1).length}));
   record.geometry=g;assert.equal(g.innerScrollers,0,label+" no nested keyboard-inaccessible scroller");
   assert(g.sw>g.w+2,'selected diagnostic profiles must exercise the actual overflow branch');
   await point('before-right');
   await page.keyboard.press("ArrowRight");
   await point('after-right');
   // Original exact readiness condition and 5-second limit retained.
   await page.waitForFunction(()=>document.querySelector(".abp-policy-table-scroll").scrollLeft>0,null,{timeout:5000});
   await point('right-passed');
   await page.keyboard.press("ArrowLeft");
   await page.waitForFunction(()=>document.querySelector(".abp-policy-table-scroll").scrollLeft===0,null,{timeout:5000});
   await point('left-passed');
   assert(await overflow(page)<=1,label+" no page overflow");
   record.result='PASS';
  }catch(error){
   failures++;record.result='FAIL';record.error=String(error);
   if(!page.isClosed())try{record.final=await page.evaluate(()=>window.__legalSnapshot?.());}catch{}
  }finally{
   if(!page.isClosed())try{record.events=await page.evaluate(()=>window.__legalEvents||[]);}catch{}
   await persist();
   console.log('ACTUAL legal arrow diagnostic',attempt,label,record.result,JSON.stringify(record.geometry??null));
   await page.close();await browser.close();
  }
 }
}finally{await new Promise(r=>server.close(r));}
assert.equal(failures,0,'every independent original legal keyboard scroll check must pass');
