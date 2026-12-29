/* Minimal isolated WebKit offline-emulation positive/negative check. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {webkit} from 'playwright';
const require=createRequire(import.meta.url);
assert.equal(require('playwright/package.json').version,'1.66.1');
assert.equal(require('playwright-core/package.json').version,'1.66.1');
const received=[];
const server=createServer((req,res)=>{
 received.push(req.url);
 res.setHeader('Cache-Control','no-store');
 if(req.url==='/sw.js'){
  res.writeHead(200,{'Content-Type':'application/javascript'});
  return res.end('self.addEventListener("install",e=>e.waitUntil(self.skipWaiting()));self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));self.addEventListener("fetch",e=>{if(e.request.mode==="navigate")e.respondWith(new Response("<h1>Literal service worker response</h1>",{headers:{"Content-Type":"text/html"}}))})');
 }
 if(req.url==='/native-audio-control'||req.url==='/native-no-control')return res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><html><head><title>Literal no-source native control</title></head><body>'+(req.url==='/native-audio-control'?'<audio controls preload="none"></audio>':'<p>No native audio controls</p>')+'</body></html>');
 const cases={
  '/csp-native-control':'<p>Plain text</p><input type="text" value="control">',
  '/csp-native-select':'<label>One<select id="one"><option>first</option><option>second</option></select></label><label>Two<select id="two"><option>first</option></select></label><label>Three<select id="three"><option>first</option></select></label>',
  '/csp-author-inline':'<p id="author" style="color:rgb(255, 0, 0)">Forbidden author style</p>'
 };
 if(Object.hasOwn(cases,req.url))return res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'none\'; style-src-attr \'none\'; script-src \'none\'"><title>Native strict CSP fixture</title></head><body>'+cases[req.url]+'</body></html>');
  res.writeHead(200,{'Content-Type':'text/html'}).end('<h1>Online synthetic control</h1>');
});
await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r)});
const base='http://127.0.0.1:'+server.address().port+'/';
const browser=await webkit.launch({proxy:{server:'http://127.0.0.1:1',bypass:'127.0.0.1'}});
assert.equal(browser.version(),'27.2');
const off=[];
async function context(){
 const c=await browser.newContext({serviceWorkers:'allow'});
 await c.route('**/*',r=>{const url=new URL(r.request().url());if(url.origin===new URL(base).origin)return r.continue();off.push({origin:url.origin,path:url.pathname,method:r.request().method(),resource:r.request().resourceType()});return r.abort()});
 return c;
}
try{
 for(const name of ['native-control','native-select','author-inline']){
  const c=await context();
  await c.addInitScript(()=>{window.__nativeViolations=[];document.addEventListener('securitypolicyviolation',e=>window.__nativeViolations.push({directive:e.effectiveDirective,disposition:e.disposition,blocked:e.blockedURI,target:e.target?.tagName??null,id:e.target?.id??null,sourceFile:e.sourceFile,line:e.lineNumber,column:e.columnNumber}));});
  const p=await c.newPage();const response=await p.goto(base+'csp-'+name,{waitUntil:'load'});assert(response.ok());
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const evidence=await p.evaluate(()=>({violations:window.__nativeViolations,scripts:document.scripts.length,stylesheets:document.styleSheets.length,styles:[...document.querySelectorAll('[style]')].map(x=>x.id),selects:[...document.querySelectorAll('select')].map(x=>({id:x.id,value:x.value,style:x.getAttribute('style')})),color:document.querySelector('#author')?getComputedStyle(document.querySelector('#author')).color:null}));
  console.log('Exact literal native CSP fixture',JSON.stringify({name,...evidence}));
  assert.equal(evidence.scripts,0);assert.equal(evidence.stylesheets,0);
  if(name==='author-inline'){assert.deepEqual(evidence.styles,['author']);assert.notEqual(evidence.color,'rgb(255, 0, 0)');assert.equal(evidence.violations.length,1);assert.equal(evidence.violations[0].directive,'style-src-attr');assert.equal(evidence.violations[0].disposition,'enforce');assert.equal(evidence.violations[0].blocked,'inline');assert.equal(evidence.violations[0].id,'author');}
  else {assert.deepEqual(evidence.violations,[]);assert.deepEqual(evidence.styles,[]);}
  if(name==='native-select')assert.deepEqual(evidence.selects,['one','two','three'].map(id=>({id,value:'first',style:null})));else assert.deepEqual(evidence.selects,[]);
  await c.close();
 }
 assert.deepEqual(off,[]);console.log('PASS fixed native selects with zero author CSP violations; actual authored inline attribute rejected');
 for(const hasControls of [false,true]){
  const c=await browser.newContext({serviceWorkers:"block"}),local=[],outside=[];
  const routePath=hasControls?"native-audio-control":"native-no-control",origin=new URL(base).origin;
  await c.route("**/*",r=>{const req=r.request(),url=req.url(),u=new URL(url);let frame=null;try{frame=req.frame().url();}catch{}const item={url,protocol:u.protocol,origin:u.origin,path:u.pathname,method:req.method(),resource:req.resourceType(),navigation:req.isNavigationRequest(),frame};
   if(url===base+routePath&&req.isNavigationRequest())return r.continue();
   const id=u.pathname.startsWith(origin+"/")?u.pathname.slice(origin.length+1):"";
   if(u.protocol==="blob:"&&u.origin===origin&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)&&!u.search&&!u.hash&&item.method==="GET"&&item.resource==="image"&&!item.navigation&&frame===base+routePath)local.push(item);else outside.push(item);
   return r.abort();
  });const p=await c.newPage(),n=received.length;const response=await p.goto(base+routePath,{waitUntil:"load"});assert(response.ok());await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const state=await p.evaluate(()=>Array.from(document.querySelectorAll("audio"),x=>({src:x.getAttribute("src"),currentSrc:x.currentSrc,controls:x.controls,preload:x.preload,paused:x.paused})));
  console.log("Exact literal native audio control image evidence",JSON.stringify({hasControls,local,outside,state,socket:received.slice(n)}));
  assert.deepEqual(received.slice(n),["/"+routePath]);assert.deepEqual(outside,[]);
  if(hasControls){assert.deepEqual(state,[{src:null,currentSrc:"",controls:true,preload:"none",paused:true}]);assert(local.length>0,"native no-source control must expose actual local blob image requests");}else{assert.deepEqual(state,[]);assert.deepEqual(local,[]);}
  await c.close();
 }
 console.log("PASS literal no-source audio controls generate only local native blob image interception, no network/media delivery; no-control negative clear");
 const a=await context(),p=await a.newPage();await p.goto(base,{waitUntil:'load'});
 await a.setOffline(true);
 await assert.rejects(()=>p.goto(base+'no-worker',{waitUntil:'load',timeout:10000}));
 await a.close();
 const c=await context(),q=await c.newPage();await q.goto(base,{waitUntil:'load'});
 await q.evaluate(async()=>{await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready});
 const ready=await q.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated');
 assert.equal(await ready.jsonValue(),true);await ready.dispose();
 const n=received.length;
 await c.setOffline(true);
 const response=await q.goto(base+'literal-offline',{waitUntil:'load',timeout:10000});
 assert.equal(response.status(),200);assert(response.fromServiceWorker());
 assert.equal(await q.locator('h1').textContent(),'Literal service worker response');
 assert.equal(await q.evaluate(()=>navigator.onLine),false);assert.equal(received.length,n);
 await c.close();assert.deepEqual(off,[]);
 console.log('PASS fixed WebKit27.2 genuine browser-offline no-worker negative and literal SW positive, no network delivery');
}finally{await browser.close();await new Promise(r=>server.close(r))}
