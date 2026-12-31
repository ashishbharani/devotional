import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createReadStream,readFileSync,statSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,sep,extname} from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const roots={baseline:resolve(process.env.HDC_BASELINE_SITE_DIR),candidate:resolve(process.env.HDC_CANDIDATE_SITE_DIR)};
const routes=['about/','legal/privacy/','tools/recitation-studio/'];
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.ico':'image/x-icon'};
const media=/\.(?:mp3|mp4|m4a|aac|ogg|opus|flac|wav|webm|m4v)(?:$|\?)/i;
const sha=b=>createHash('sha256').update(b).digest('hex');
const receipts=[], blocked=[], failures=[];
function serve(root){
 const server=createServer((req,res)=>{
  try{
   const url=new URL(req.url,'http://127.0.0.1');
   if(!url.pathname.startsWith('/devotional/')||media.test(url.pathname)){blocked.push(url.pathname);res.writeHead(403).end();return;}
   let path=resolve(root,decodeURIComponent(url.pathname.slice('/devotional/'.length)));
   if(path!==root&&!path.startsWith(root+sep)){res.writeHead(403).end();return;}
   if(statSync(path).isDirectory())path=resolve(path,'index.html');
   const stat=statSync(path);if(!stat.isFile()){res.writeHead(404).end();return;}
   res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream','Content-Length':stat.size});
   createReadStream(path).pipe(res);
  }catch{res.writeHead(404).end();}
 });
 return new Promise(ok=>server.listen(0,'127.0.0.1',()=>ok({server,base:'http://127.0.0.1:'+server.address().port+'/devotional/'})));
}
function installTrace(){
 const events=[];Object.defineProperty(window,'__hdcTOCTrace',{value:events});
 const targetInfo=e=>({tag:e?.tagName||'',id:e?.id||'',href:e?.getAttribute?.('href')||'',cls:String(e?.className||'').slice(0,160)});
 const push=(type,e)=>{if(events.length<160)events.push({type,t:performance.now(),ready:document.readyState,hash:location.hash,target:targetInfo(e?.target),active:targetInfo(document.activeElement),key:e?.key||'',trusted:!!e?.isTrusted,defaultPrevented:!!e?.defaultPrevented});};
 for(const kind of ['focusin','focusout','keydown','keyup','click'])document.addEventListener(kind,e=>push(kind,e),{capture:true,passive:true});
 window.addEventListener('hashchange',e=>push('hashchange',e),{passive:true});
 document.addEventListener('DOMContentLoaded',e=>push('domcontentloaded',e),{once:true,passive:true});
 window.addEventListener('load',e=>push('load',e),{once:true,passive:true});
}
for(const route of routes)console.log('ROUTE_BYTES '+JSON.stringify({route,baseline:sha(readFileSync(resolve(roots.baseline,route,'index.html'))),candidate:sha(readFileSync(resolve(roots.candidate,route,'index.html')))}));
const browser=await chromium.launch({headless:true});
console.log('BROWSER '+browser.version());
try{
 for(const [label,root] of Object.entries(roots)){
  const {server,base}=await serve(root);
  try{
   for(const profile of ['dcl-1','dcl-2','dcl-3','load-control']){
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
    const errors=[];
    page.on('pageerror',e=>errors.push(String(e.message).slice(0,240)));
    await page.addInitScript(installTrace);
    await page.route('**/*',r=>r.request().url().startsWith(base)&&!media.test(r.request().url())?r.continue():r.abort());
    try{
     for(const route of routes){
      const rec={label,profile,route};
      try{
       await page.goto(base+route,{waitUntil:profile==='load-control'?'load':'domcontentloaded',timeout:30000});
       const nav=page.locator('.md-nav--secondary').filter({has:page.locator('.md-nav__title')});
       assert.equal(await nav.count(),1);
       const title=nav.locator('.md-nav__title');
       assert(await title.isVisible());assert.equal(await title.evaluate(el=>el.tagName),'DIV');
       assert.equal((await title.innerText()).trim(),await nav.getAttribute('aria-label'));
       const link=nav.locator('a').first(), href=await link.getAttribute('href');
       const expected=new URL(href,page.url()), current=new URL(page.url());
       assert(expected.origin===current.origin&&expected.pathname===current.pathname&&expected.search===current.search&&expected.hash);
       rec.expected=decodeURIComponent(expected.hash);
       await link.focus();
       // Preserve original focus → keyboard.press sequence, no intervening RPC.
       await page.keyboard.press('Enter');
       rec.immediate=decodeURIComponent(new URL(page.url()).hash);
       rec.immediateMatch=rec.immediate===rec.expected;
       try{await page.waitForURL(u=>u.origin===expected.origin&&u.pathname===expected.pathname&&u.search===expected.search&&decodeURIComponent(u.hash)===rec.expected,{timeout:2500});}catch(e){rec.waitFailure=String(e.message).split('\n')[0];}
       rec.final=decodeURIComponent(new URL(page.url()).hash);
       rec.after=await page.evaluate(hash=>{const anchor=document.getElementById(decodeURIComponent(hash.slice(1)));return {ready:document.readyState,hash:location.hash,anchor:!!anchor,anchorRect:anchor?{top:anchor.getBoundingClientRect().top,bottom:anchor.getBoundingClientRect().bottom}:null,scrollY,active:{id:document.activeElement?.id||'',href:document.activeElement?.getAttribute('href')||'',tag:document.activeElement?.tagName||''},events:window.__hdcTOCTrace||[]};},expected.hash);
       const key=rec.after.events.filter(e=>e.type==='keydown'&&e.key==='Enter').at(-1);
       rec.focusBefore={focused:key?.active?.href===href,href:key?.active?.href||'',ready:key?.ready||'',at:key?.t??null,trusted:!!key?.trusted};
       rec.ok=rec.final===rec.expected&&rec.after.anchor&&rec.focusBefore.trusted&&rec.focusBefore.focused;
       if(!rec.ok)failures.push({label,profile,route,reason:'Exact keyboard arrival not observed'});
      }catch(e){rec.error=String(e.message).slice(0,300);failures.push({label,profile,route,reason:rec.error});}
      receipts.push(rec);console.log('TOC_WITNESS '+JSON.stringify(rec));
     }
     if(errors.length)failures.push({label,profile,errors});
    }finally{await page.close();}
   }
  }finally{await new Promise(ok=>server.close(ok));}
 }
}finally{await browser.close();mkdirSync('work/recitation-345-compare',{recursive:true});writeFileSync('work/recitation-345-compare/receipt.json',JSON.stringify({receipts,failures,blocked},null,2));}
const summary=Object.fromEntries(Object.keys(roots).map(label=>{const a=receipts.filter(x=>x.label===label);return [label,{cases:a.length,immediate:a.filter(x=>x.immediateMatch).length,arrived:a.filter(x=>x.ok).length,recitation:a.filter(x=>x.route==='tools/recitation-studio/').map(x=>({profile:x.profile,immediate:x.immediateMatch,final:x.final,ok:x.ok,focus:x.focusBefore?.focused}))}];}));
console.log('TOC_SUMMARY '+JSON.stringify({summary,failures,blocked}));
assert.equal(receipts.length,24);assert.equal(blocked.length,0);assert.deepEqual(failures,[]);
console.log('PASS all 24 exact keyboard arrivals; immediate snapshots reported separately, not a release gate waiver');
