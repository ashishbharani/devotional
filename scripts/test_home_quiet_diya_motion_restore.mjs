/* Actual unmodified candidate: quiet Home frame resumes after a native motion preference change. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve,extname,sep} from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve('site'),prefix='/devotional/';
const blocked=/\.(?:mp3|mp4|m4a|m4v|aac|wav|ogg|oga|ogv|opus|flac|webm|avi|mov|mkv|mpeg|mpg|mid|midi|m3u8|ts|aiff|wma|asf)(?:$|[?#])/i;
const content={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2'};
const forbidden=(url,headers={},kind='')=>blocked.test(url)||/^(audio|video|media)$/i.test(kind)||/(?:audio|video)\//i.test(headers.accept||'')||/^(audio|video)$/i.test(headers['sec-fetch-dest']||'');
const server=createServer(async(req,res)=>{
 try{
  const u=new URL(req.url,'http://localhost'),path=decodeURIComponent(u.pathname);
  if(req.method!=='GET'||!path.startsWith(prefix)||forbidden(path,req.headers))return res.writeHead(403).end();
  const p=path.slice(prefix.length),f=resolve(root,p+(p===''||p.endsWith('/')?'index.html':''));
  if(!f.startsWith(root+sep)||!(await stat(f)).isFile())return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':content[extname(f)]||'application/octet-stream'}).end(await readFile(f));
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port+prefix;
const browser=await chromium.launch({args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']});
try{
 for(const [path,width] of [['#welcome',390],['welcome/',1440]]){
  const context=await browser.newContext({viewport:{width,height:920},serviceWorkers:'block',reducedMotion:'no-preference',proxy:{server:'http://127.0.0.1:9',bypass:'127.0.0.1,localhost'}});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await context.route('**/*',r=>{
   const q=r.request(),u=q.url();let decoded;try{decoded=decodeURIComponent(u);}catch{return r.abort();}
   return q.method()==='GET'&&u.startsWith(base)&&!forbidden(decoded,q.headers(),q.resourceType())?r.continue():r.abort();
  });
  await context.addInitScript(()=>{
   const D=Date,stamp=D.parse('2026-12-24T04:00:00+05:30');
   window.Date=class extends D{constructor(...a){super(...(a.length?a:[stamp]))}static now(){return stamp}};
   Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>8});
   const c=navigator.connection;if(c){Object.defineProperty(c,'saveData',{get:()=>false});Object.defineProperty(c,'effectiveType',{get:()=>'4g'});}
  });
  try{
   await page.goto(base+path,{waitUntil:'domcontentloaded',timeout:30000});
   const figure=path==='#welcome'?'#welcome .ghat-home-frame figure':'.dhc-ghat-welcome figure';
   await page.locator(figure).scrollIntoViewIfNeeded({timeout:15000});
   const canvas=figure+' .hdc-scene-motion-canvas';
   const asset=async()=>page.locator(figure+' img').first().evaluate(el=>({url:new URL(el.currentSrc||el.src).pathname,w:el.naturalWidth,h:el.naturalHeight,rect:[el.getBoundingClientRect().width,el.getBoundingClientRect().height]}));
   async function positive(){
    await page.waitForFunction(sel=>{
     const e=document.querySelector(sel),l=e?.closest('.hdc-hero-light'),ctx=e?.getContext('2d');
     if(!ctx||!l?.hasAttribute('data-running')||!e.checkVisibility()||!e.width||!e.height)return false;
     const w=e.width,h=e.height,rois=[[.185,.872,.903,.009],[.206,.853,.881,.008],[.223,.834,.859,.007]];
     return rois.every(([cx,top,wick,rx])=>{const d=ctx.getImageData(Math.max(0,Math.floor((cx-rx)*w)),Math.max(0,Math.floor(top*h)),Math.max(1,Math.ceil(2*rx*w)),Math.max(1,Math.ceil((wick-top)*h))).data;
      let warm=0;for(let i=0;i<d.length;i+=4)if(d[i+3]>10&&d[i]>145&&d[i]>d[i+2]+8)warm++;return warm>=3;});
    },canvas,{timeout:30000});
   }
   await positive();const before=await asset();assert(/\/quiet-ghat(?:-960)?\.webp$/.test(before.url)&&before.w>0&&before.h>0);
   await page.emulateMedia({reducedMotion:'reduce'});
   await page.waitForFunction(sel=>{const e=document.querySelector(sel),l=e?.closest('.hdc-hero-light');return !!e&&!l.hasAttribute('data-running')&&!e.checkVisibility()&&getComputedStyle(e).display==='none';},canvas,{timeout:15000});
   const still=await asset();assert.deepEqual(still,before);
   await page.emulateMedia({reducedMotion:'no-preference'});
   await positive();const resumed=await asset();assert.deepEqual(resumed,before);assert.deepEqual(errors,[]);
   console.log('QUIET_DIYA_NATIVE_MOTION_RESTORE_PASS',JSON.stringify({path,width,asset:before,reducedCanvasHidden:true,resumedAllThree:true}));
  }finally{await context.close();}
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
