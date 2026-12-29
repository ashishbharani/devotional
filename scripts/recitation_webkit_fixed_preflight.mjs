/* Minimal isolated WebKit offline-emulation positive/negative check. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {webkit} from 'playwright';
const require=createRequire(import.meta.url);
assert.equal(require('playwright/package.json').version,'1.64.0');
assert.equal(require('playwright-core/package.json').version,'1.64.0');
const received=[];
const server=createServer((req,res)=>{
 received.push(req.url);
 res.setHeader('Cache-Control','no-store');
 if(req.url==='/sw.js'){
  res.writeHead(200,{'Content-Type':'application/javascript'});
  return res.end('self.addEventListener("install",e=>e.waitUntil(self.skipWaiting()));self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));self.addEventListener("fetch",e=>{if(e.request.mode==="navigate")e.respondWith(new Response("<h1>Literal service worker response</h1>",{headers:{"Content-Type":"text/html"}}))})');
 }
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
