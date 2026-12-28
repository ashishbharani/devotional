import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';

const baseline=resolve(process.argv[2]), candidate=resolve(process.argv[3]), out=resolve(process.argv[4]);
await mkdir(out,{recursive:true});
const route='categories/01-deities-sub-deities-and-divine-forms/';
const evidence=[];
const save=()=>writeFile(join(out,'layout-receipt.json'),JSON.stringify(evidence,null,2));
const timeout=(promise,label,ms=30000)=>{
 let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(label)),ms)})]).finally(()=>clearTimeout(timer));
};
async function serve(site){
 const child=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{env:{...process.env,HDC_SITE_DIR:site,HDC_PREVIEW_PORT:'0'},stdio:['ignore','pipe','inherit']});
 const lines=createInterface({input:child.stdout});
 try{
  const [line]=await timeout(Promise.race([once(lines,'line'),once(child,'exit').then(([code])=>{throw Error('preview exited '+code)})]),'preview did not start');
  const match=line.match(/http:\/\/127\.0\.0\.1:(\d+)\/devotional\//);
  assert(match,line);
  return {base:match[0],stop:()=>{lines.close();child.kill()}};
 }catch(error){lines.close();child.kill();throw error}
}
async function measure(page){
 return page.evaluate(()=>{
  const panel=document.querySelector('[data-deity-browser="category"]'),grid=document.querySelector('[data-deity-grid="category"]'),title=document.querySelector('.dhc-deity-compact-title'),art=grid.querySelector('.dhc-deity-summary__art'),cards=[...grid.children],shown=cards.filter(c=>!c.hidden);
  const b=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,bottom:r.bottom}};
  const p=b(panel),g=b(grid),t=b(title),a=b(art);
  const image=art.querySelector('img[data-deity-src]'),src=image?.getAttribute('src');
  return {title:t,toolbar:p,grid:g,art:a,gridFromTitle:g.y-t.bottom,artFromGrid:a.y-g.y,gridFromToolbar:g.y-p.y,all:cards.length,unique:new Set(cards.map(c=>c.id)).size,shown:shown.length,
   enabled:panel.querySelectorAll('input:enabled,select:enabled,button:enabled').length,
   assigned:cards.map(c=>c.querySelector('img[data-deity-src][src]')?.getAttribute('src')).filter(Boolean),
   allowed:shown.map(c=>c.querySelector('img[data-deity-src]')?.dataset.deitySrc).filter(Boolean),
   imageLoaded:!!src&&image.complete&&image.naturalWidth>0,overflow:document.documentElement.scrollWidth-innerWidth};
 });
}
async function fonts(page){await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});}
async function check(browser,base,label,width,large=false){
 const context=await browser.newContext({viewport:{width,height:900},hasTouch:width<=600,reducedMotion:'reduce',serviceWorkers:'block',forcedColors:large?'active':'none'});
 if(large)await context.addInitScript(()=>localStorage.setItem('abp-a11y',JSON.stringify({text:3,contrast:true,motion:true})));
 await context.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
 let received,release;const requested=new Promise(r=>received=r),hold=new Promise(r=>release=r);
 await context.route('**/javascripts/hdc-artwork-detail.js*',async r=>{received();await hold;await r.continue()});
 await context.addInitScript(()=>{
  window.__layoutEvidence=[];
  if(PerformanceObserver.supportedEntryTypes.includes('layout-shift'))new PerformanceObserver(list=>{
   for(const e of list.getEntries())window.__layoutEvidence.push({t:e.startTime,value:e.value,hadRecentInput:e.hadRecentInput,sources:e.sources.map(s=>({tag:s.node?.tagName||null,id:s.node?.id||null,previous:s.previousRect.toJSON(),current:s.currentRect.toJSON()}))});
  }).observe({type:'layout-shift',buffered:true});
 });
 const page=await context.newPage(),requests=[],errors=[];
 page.on('request',r=>{const u=new URL(r.url());if(/\/assets\/images\/(?:deity-gallery|deities)\//.test(u.pathname))requests.push(u.pathname)});
 page.on('pageerror',e=>errors.push(e.message));
 const id=label+'-'+width+(large?'-largest-forced':'');
 const row={id,mode:label,width,large,requests,errors};evidence.push(row);
 try{
  await page.goto(base+route,{waitUntil:'commit'});
  await timeout(requested,'actual enhancement request not observed');
  await page.waitForFunction(()=>document.querySelector('[data-deity-grid="category"]')?.children.length===348);
  await fonts(page);
  row.before=await measure(page);
  assert.equal(row.before.all,348);assert.equal(row.before.unique,348);assert.equal(row.before.shown,348);assert.equal(row.before.assigned.length,0);
  // Do not claim field CLS: these are raw controlled no-input layout-shift entries.
  if(width===768)await page.screenshot({path:join(out,id+'-before.png'),animations:'disabled'});
  if(label==='candidate'){assert.equal(row.before.enabled,0);assert(Math.abs(row.before.art.w-row.before.art.h)<=1.1);assert(row.before.toolbar.h>0)}
  row.releaseAt=await page.evaluate(()=>performance.now());
  release();
  await page.waitForFunction(which=>{
   const panel=document.querySelector('[data-deity-browser="category"]'),grid=document.querySelector('[data-deity-grid="category"]');
   return panel&&!panel.hidden&&[...grid.children].filter(c=>!c.hidden).length===15&&(which==='baseline'||panel.hasAttribute('data-deity-ready'));
  },label);
  await fonts(page);
  await page.waitForFunction(()=>{const i=document.querySelector('[data-deity-grid="category"] > section:not([hidden]) img[data-deity-src]');return i?.complete&&i.naturalWidth>0});
  await fonts(page);
  row.after=await measure(page);
  row.shifts=await page.evaluate(()=>window.__layoutEvidence);
  row.delta={toolbar:row.after.toolbar.h-row.before.toolbar.h,grid:row.after.gridFromTitle-row.before.gridFromTitle,artOffset:row.after.artFromGrid-row.before.artFromGrid,artWidth:row.after.art.w-row.before.art.w,artHeight:row.after.art.h-row.before.art.h};
  if(width===768)await page.screenshot({path:join(out,id+'-after.png'),animations:'disabled'});
  await save();
  assert.equal(row.after.all,348);assert.equal(row.after.unique,348);assert.equal(row.after.shown,15);
  assert(row.after.assigned.length<=15&&row.after.assigned.length>0);
  const allowed=new Set(row.after.allowed.map(s=>new URL(s,base+route).pathname));
  assert(requests.every(u=>allowed.has(u)),JSON.stringify({id,requests,allowed:[...allowed]}));
  assert(row.after.imageLoaded&&row.after.overflow<=1);
  assert.deepEqual(errors,[]);
  if(label==='candidate')for(const key of ['toolbar','grid','artOffset','artWidth','artHeight'])assert(Math.abs(row.delta[key])<=2,JSON.stringify({id,key,row}));
  row.pass=true;await save();
  console.log('FOCUSED_CATEGORY_LAYOUT',JSON.stringify(row));
  return row;
 }catch(error){row.error=String(error.stack||error);row.pass=false;await save();throw error}
 finally{release();await context.close()}
}
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
 for(const [label,site] of [['baseline',baseline],['candidate',candidate]]){
  const server=await serve(site);
  try{for(const width of [320,390,768,1440])await check(browser,server.base,label,width);await check(browser,server.base,label,320,true);}
  finally{server.stop()}
 }
 const get=(mode,width)=>evidence.find(x=>x.mode===mode&&x.width===width&&!x.large);
 const old=get('baseline',768),now=get('candidate',768);
 assert(Math.abs(old.delta.grid)>2,'held baseline must exhibit actual grid movement');
 assert(Math.abs(now.delta.grid)<=2&&Math.abs(old.delta.grid)-Math.abs(now.delta.grid)>2,'candidate did not materially reduce grid movement');
 console.log('FOCUSED_CATEGORY_LAYOUT_COMPLETE: 10 actual held-hydration cases; no field CLS claim.');
}finally{await browser?.close();await save();}
