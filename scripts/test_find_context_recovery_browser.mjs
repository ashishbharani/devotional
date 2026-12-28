/* Focused, nonpublishing real pixel/context qualification. No network or audio. */
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync,writeFileSync,mkdirSync,statSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {createHash} from 'node:crypto';
const site=resolve('site'),out=resolve('work/find-context'),origin='https://ashishbharani.github.io/devotional/';
mkdirSync(out,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(sha(readFileSync(resolve(site,'javascripts/hdc-find-hero-motion.js'))),'6b7dcdcef0195c13cbf7e140e92e125b5befc4745ec2a1404a7bfe7939fa3085');
const mime={'.html':'text/html;charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio','--disable-background-networking']});
const evidence={browser:browser.version(),cases:[],requests:{}};
async function guest(width,options={}){
 const context=await browser.newContext({viewport:{width,height:900},deviceScaleFactor:1,hasTouch:width<600,isMobile:width<600,serviceWorkers:'block',reducedMotion:'no-preference',...options});
 const errors=[],bad=[];
 await context.route('**/*',async route=>{
  const req=route.request(),url=req.url();
  if(!url.startsWith(origin)||req.resourceType()==='media'||/\.(mp3|wav|ogg|m4a|aac|flac|opus|mp4|webm)(?:[?#]|$)/i.test(url)){bad.push(url);return route.abort();}
  let rel=decodeURIComponent(new URL(url).pathname.slice('/devotional/'.length));if(!rel||rel.endsWith('/'))rel+='index.html';
  const file=resolve(site,rel);if(!file.startsWith(site+sep)){bad.push(rel);return route.abort();}
  try{assert(statSync(file).isFile());const bytes=readFileSync(file);evidence.requests[rel]=sha(bytes);await route.fulfill({status:200,contentType:mime[extname(file)]||'application/octet-stream',body:bytes});}catch(e){bad.push(rel+': '+e.message);await route.abort();}
 });
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));return {context,page,errors,bad};
}
const home='#find .feature-art',rail='.sc-room-gateway.sc-room-discovery .sc-rail-art';
async function state(page,sel){
 return page.locator(sel).evaluate(q=>{
  const r=q.getBoundingClientRect(),d=q.querySelector('.hdc-find-hero-dial'),g=q.querySelector('.hdc-find-hero-grade');
  const box=n=>{const x=n.getBoundingClientRect();return {x:x.x-r.x,y:x.y-r.y,w:x.width,h:x.height};};
  return {art:{x:r.x,y:r.y,w:r.width,h:r.height},dial:d?{hidden:d.hidden,box:box(d)}:null,grade:g?{hidden:g.hidden,box:box(g)}:null,loaded:q.querySelector('img')?.naturalWidth||0,native:q.dataset.findNative,render:q.dataset.findRender,railImage:getComputedStyle(q).getPropertyValue('--sc-rail-image'),sky:q.dataset.findSky,screen:[innerWidth,document.documentElement.scrollWidth]};
 });
}
async function frames(page,sel,label){
 const entries=[],buffers=[];
 for(let i=0;i<3;i++){
  entries.push(await state(page,sel));const bytes=await page.locator(sel).screenshot({animations:'allow',timeout:15000});
  buffers.push(bytes);writeFileSync(resolve(out,label+'-'+i+'.png'),bytes);
  if(i<2)await page.waitForTimeout(1300);
 }
 for(const s of entries){assert.deepEqual(s.art,entries[0].art,label+' stable original geometry');assert.deepEqual(s.dial.box,entries[0].dial.box);assert.equal(s.sky,entries[0].sky);assert(s.grade&&!s.grade.hidden&&s.dial&&!s.dial.hidden,label+' visible grade/dial '+JSON.stringify(s));if(sel===home){assert(s.loaded>0,label+' actual Home img decoded '+JSON.stringify(s));}else{const want=s.screen[0]===390?'620x413':'960x640';assert.equal(s.native,want,label+' actual runtime-decoded rail source '+JSON.stringify(s));assert.match(s.render,/^\d+x\d+$/);assert.match(s.railImage,/assets\/images\/sanctuary-review\/lens\.webp/,label+' original CSS source');}assert.equal(...s.screen);}
 const d=entries[0].dial.box,r=entries[0].art;
 // Decode actual browser screenshot pixels through ImageBitmap without touching the visible DOM.
 const difference=await page.evaluate(async({a,b,d,r})=>{
  async function pixels(s){const bin=Uint8Array.from(atob(s),x=>x.charCodeAt(0));const img=await createImageBitmap(new Blob([bin],{type:'image/png'}));const c=new OffscreenCanvas(img.width,img.height),ctx=c.getContext('2d');ctx.drawImage(img,0,0);return {w:c.width,h:c.height,data:ctx.getImageData(0,0,c.width,c.height).data};}
  const A=await pixels(a),B=await pixels(b);
  if(A.w!==B.w||A.h!==B.h)throw Error('pixel dimensions changed');
  let inside=0,outside=0,ni=0,no=0;
  const x0=Math.max(0,Math.floor(d.x*A.w/r.w)-2),y0=Math.max(0,Math.floor(d.y*A.h/r.h)-2),x1=Math.min(A.w,Math.floor((d.x+d.w)*A.w/r.w)+3),y1=Math.min(A.h,Math.floor((d.y+d.h)*A.h/r.h)+3);
  for(let p=0;p<A.w*A.h;p++){const x=p%A.w,y=Math.floor(p/A.w),inDial=x>=x0&&x<x1&&y>=y0&&y<y1,delta=Math.max(...[0,1,2].map(i=>Math.abs(A.data[4*p+i]-B.data[4*p+i])));if(inDial){ni++;if(delta>=4)inside++;}else{no++;if(delta>=4)outside++;}}
  return {inside,outside,ni,no,fraction:inside/ni,crop:[x0,y0,x1,y1]};
 },{a:buffers[1].toString('base64'),b:buffers[2].toString('base64'),d,r});
 assert(difference.fraction>=.05,label+' meaningful actual dial motion: '+JSON.stringify(difference));assert.equal(difference.outside,0,label+' fixed surrounding original artwork');
 return {label,entries,difference,png:buffers.map(sha)};
}
async function noErrors(g){assert.deepEqual(g.errors,[]);assert.deepEqual(g.bad,[]);}
try{
 for(const width of [390,430,1440]){
  const g=await guest(width),{page:p}=g;
  try{
   assert.equal((await p.goto(origin+'#find',{waitUntil:'domcontentloaded'})).status(),200);
   await p.locator(home+' .hdc-find-hero-dial').waitFor({state:'visible',timeout:20000});
   const c={width,normal:await frames(p,home,'home-'+width)};
   if(width===430){
    const supported=await p.evaluate(()=>{const c=document.querySelector('#find .hdc-find-hero-dial'),gl=c.getContext('webgl'),ext=gl.getExtension('WEBGL_lose_context');if(!ext)return false;window.__loss={events:[],ext};c.addEventListener('webglcontextlost',e=>window.__loss.events.push({type:e.type,prevented:e.defaultPrevented,time:performance.now()}),{once:true});c.addEventListener('webglcontextrestored',e=>window.__loss.events.push({type:e.type,time:performance.now()}),{once:true});ext.loseContext();return true;});
    assert(supported,'actual WebGL context loss extension must be supported');
    await p.waitForFunction(()=>window.__loss.events.some(e=>e.type==='webglcontextlost'&&e.prevented),{},{timeout:5000});
    await p.waitForTimeout(1200);
    c.lost=await state(p,home);assert(c.lost.grade.hidden&&c.lost.dial.hidden);assert.deepEqual(c.lost.art,c.normal.entries[0].art);
    writeFileSync(resolve(out,'home-430-lost.png'),await p.locator(home).screenshot({animations:'allow'}));
    await p.evaluate(()=>window.__loss.ext.restoreContext());
    await p.waitForFunction(()=>window.__loss.events.some(e=>e.type==='webglcontextrestored'),{},{timeout:12000});
    await p.locator(home+' .hdc-find-hero-dial').waitFor({state:'visible',timeout:12000});await p.waitForTimeout(1200);
    c.restored=await frames(p,home,'home-430-restored');
    assert.deepEqual(c.restored.entries[0].art,c.normal.entries[0].art);
    c.events=await p.evaluate(()=>window.__loss.events);assert.equal(c.events.length,2);assert(c.events[0].time<c.events[1].time);
    c.gl=await p.evaluate(()=>{const gl=document.querySelector('#find .hdc-find-hero-dial').getContext('webgl');return {lost:gl.isContextLost(),error:gl.getError()};});assert.deepEqual(c.gl,{lost:false,error:0});
   }
   evidence.cases.push(c);await noErrors(g);console.log('PASS home '+width+' '+JSON.stringify(c));
  }finally{await g.context.close();}
 }
 for(const kind of ['reduced','no-webgl','save-data','forced-colors']){
  const g=await guest(390,kind==='reduced'?{reducedMotion:'reduce'}:kind==='forced-colors'?{forcedColors:'active'}:{}),{page:p}=g;
  try{
   if(kind==='no-webgl')await g.context.addInitScript(()=>{const old=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...args){return ['webgl','webgl2','experimental-webgl'].includes(k)?null:old.call(this,k,...args);};});
   if(kind==='save-data')await g.context.addInitScript(()=>{if(!navigator.connection)throw Error('SaveData fixture unavailable');Object.defineProperty(navigator.connection,'saveData',{get:()=>true});});
   await p.goto(origin+'#find',{waitUntil:'domcontentloaded'});
   await p.waitForFunction(()=>document.querySelector('#find .feature-art img')?.naturalWidth>0,{},{timeout:12000});await p.waitForTimeout(800);
   const s=await state(p,home);assert(s.loaded>0&&(!s.dial||s.dial.hidden));
   if(kind==='no-webgl')assert(!s.grade||s.grade.hidden);
   if(kind==='save-data'||kind==='forced-colors')assert(!s.grade&&!s.dial);
   evidence.cases.push({kind,state:s});await noErrors(g);console.log('PASS fallback '+kind);
  }finally{await g.context.close();}
 }
 for(const width of [390,1440]){
  const g=await guest(width),{page:p}=g;
  try{await p.goto(origin+'find/',{waitUntil:'domcontentloaded'});await p.locator(rail).waitFor({state:'visible'});
   const pre=await state(p,rail);assert(!pre.dial||pre.dial.hidden,'no offscreen moving rail');
   await p.locator(rail).scrollIntoViewIfNeeded();await p.locator(rail+' .hdc-find-hero-dial').waitFor({state:'visible',timeout:20000});
   const normal=await frames(p,rail,'rail-'+width);const expected=width===390?['assets/images/sanctuary-review/lens.webp','528b9c1851491cd54b372fa3259e9a488cbde18e784656af86fec5b5d19d1d6a']:['assets/images/dhc-find-hero-960.webp','fcca3cb6decd804b020b9f3e78fa9e3f9292022ca90a9fa0849b0efbf915993b'];assert.equal(evidence.requests[expected[0]],expected[1], 'exact runtime source requested for rail '+width);evidence.cases.push({width,rail:true,pre,normal,source:expected});await noErrors(g);console.log('PASS canonical rail '+width+' '+JSON.stringify(normal.difference));
  }finally{await g.context.close();}
 }
 assert.equal(evidence.cases.length,9);
 console.log('PASS all nine actual Find motion, loss/restore, fallback and lazy rail cases');
}finally{writeFileSync(resolve(out,'receipt.json'),JSON.stringify(evidence,null,2));await browser.close();}
