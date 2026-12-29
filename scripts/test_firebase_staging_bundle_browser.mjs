/* Generated stage-only bundle/SRI and mixed real workers. Synthetic local data only.
 * No authentication, SDK requests, credentials or remote writes. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
const baseline=resolve(process.env.HDC_BASELINE_SITE),stage=resolve(process.env.HDC_STAGE_SITE);
const receipt=JSON.parse(await readFile(process.env.HDC_STAGE_BUNDLE_RECEIPT,'utf8'));
const base='http://localhost:18763/devotional/',wrong='http://127.0.0.1:18763/devotional/';
const oldProject='udhc-devotional',newProject='divine-hindu-cosmos';
const sha=x=>createHash('sha256').update(x).digest('hex');
const blob=x=>createHash('sha1').update('blob '+x.length+'\0').update(x).digest('hex');
const oldConfig=await readFile(resolve(baseline,'javascripts/abp-firebase-config.js'));
assert.equal(blob(oldConfig),'c2c44736fd320866047a446a402c27eb0a53e815');
assert.deepEqual(await readFile(resolve(stage,'javascripts/abp-firebase-config.js')),oldConfig);
const oldRaw=await readFile(new URL('./fixtures/abp-favourites-legacy-5aaec611.js',import.meta.url));
assert.equal(blob(oldRaw),'d8582ed93b471d9e4b15dea998d2f3a96200843a');
assert.equal(receipt.bundles.length,2);
for(const entry of receipt.bundles){
 const bytes=await readFile(resolve(stage,entry.path));assert.equal(sha(bytes),entry.sha256);
 assert.equal(entry.sri,'sha256-'+createHash('sha256').update(bytes).digest('base64'));
}
const version=async root=>/const VERSION = "([0-9a-f]{12})";/.exec(await readFile(resolve(root,'sw.js'),'utf8'))[1];
const oldVersion=await version(baseline),nextVersion=await version(stage);
assert.notEqual(oldVersion,nextVersion);
let served='old',workerMode='old',fault=null,rawOld=true;
const requests=[];
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.xml':'application/xml','.woff2':'font/woff2','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.wasm':'application/wasm'};
const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,base);
 if(!url.pathname.startsWith('/devotional/'))return res.writeHead(404).end();
 const rel=decodeURIComponent(url.pathname.slice('/devotional/'.length));
 requests.push({rel,served,workerMode,fault});
 if(rel===receipt.bundles[0].path&&fault==='missing')return res.writeHead(404).end();
 if(rel===receipt.bundles[0].path&&fault==='tamper')return res.writeHead(200,{'Content-Type':'application/javascript','Cache-Control':'no-store'}).end('window.__wrongBundleExecuted=true;');
 // The old URL is always the old project. Simulate an old raw-UID binary
 // still held in a stale old worker cache, not a mutable production config.
 if(rel==='javascripts/abp-favourites.js'&&served==='old'&&rawOld)
   return res.writeHead(200,{'Content-Type':'application/javascript','Cache-Control':'no-store'}).end(oldRaw);
 const source=rel==='sw.js'?(workerMode==='old'?baseline:stage):
   receipt.bundles.some(x=>x.path===rel)?stage:served==='old'?baseline:stage;
 let file=resolve(source,rel);
 if(file!==source&&!file.startsWith(source+sep))return res.writeHead(400).end();
 if((await stat(file)).isDirectory())file=resolve(file,'index.html');
 res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(await readFile(file));
}catch{res.writeHead(404).end();}});
await new Promise((r,reject)=>{server.once('error',reject);server.listen(18763,'127.0.0.1',r)});
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
const providerRequests=[];
async function context(opts={}){
 const c=await browser.newContext(opts);
 await c.route('**/*',r=>{
  const url=r.request().url();
  if(url.startsWith(base)||url.startsWith(wrong))return r.continue();
  if(/firebase|googleapis|gstatic|identitytoolkit|securetoken/i.test(url))providerRequests.push(url);
  return r.abort();
 });
 return c;
}
// Playwright 1.62.1 waitForFunction checks truthiness of the predicate's
// immediate return; an async predicate returns a truthy Promise even when
// it resolves false. Poll explicitly in Node, awaiting the primitive boolean.
async function pollTrue(observe,label,timeout=30000,interval=100){
 const deadline=Date.now()+timeout;
 let last;
 do{
  last=await observe();
  if(last===true)return;
  if(Date.now()>=deadline)break;
  await new Promise(resolve=>setTimeout(resolve,Math.min(interval,Math.max(0,deadline-Date.now()))));
 }while(Date.now()<=deadline);
 assert.fail(label+' did not resolve true within '+timeout+'ms; last='+JSON.stringify(last));
}
// Fail-closed fixture for the exact asynchronous false-promise regression.
let pollSamples=0;
await pollTrue(async()=>++pollSamples===2,'false then true',1000,1);
assert.equal(pollSamples,2);
await assert.rejects(()=>pollTrue(async()=>false,'always false',10,1),/did not resolve true/);
await assert.rejects(()=>pollTrue(async()=>({truthy:true}),'nonboolean',10,1),/did not resolve true/);
await assert.rejects(()=>pollTrue(()=>{throw Error('fixture synchronous throw')},'throw',100,1),/fixture synchronous throw/);
await assert.rejects(()=>pollTrue(()=>Promise.reject(Error('fixture rejected promise')),'reject',100,1),/fixture rejected promise/);
const project=async(page,expected)=>{
 const handle=await page.waitForFunction(p=>Boolean(window.abpFirebase?.projectId===p&&window.abpFavourites&&window.abpFavourites.savedWorks),expected);
 try{assert.equal(await handle.jsonValue(),true,'exact project ready')}finally{await handle.dispose()}
};
const saved=(page,expected)=>pollTrue(()=>page.evaluate(async ids=>
 JSON.stringify((await window.abpFavourites.savedWorks())?.map(x=>x.id).sort())===JSON.stringify(ids),expected),'exact saved IDs '+JSON.stringify(expected));
const record=id=>({id,title:'Synthetic '+id,category:'Test',group:'Fixture',language:'English',form:'Prayer',tier:'T2',location:'categories/fixture/example/#prayer',youtube:'',savedAt:Date.now()});
async function add(page,id){
 await page.evaluate(rec=>{const d=document.createElement('div');d.id='synthetic-catalogue-fixture';d.innerHTML=abpFavourites.buttonHTML(rec);document.body.append(d);abpFavourites.paintButtons(d)},record(id));
 await page.locator('#synthetic-catalogue-fixture button').click();
}
async function seed(page,scope,id){
 await page.evaluate(({scope,id,rec})=>new Promise((resolve,reject)=>{
  const q=indexedDB.open('udhc-favourites');q.onsuccess=()=>{const db=q.result,tx=db.transaction(['favourites','pending'],'readwrite');
  const key=Array.isArray(scope)?[...scope,id]:scope+':'+id;
  tx.objectStore('favourites').put({...rec,key,scope});
  tx.objectStore('pending').put({key,scope,id,record:rec,action:'set',revision:'synthetic-'+id});tx.oncomplete=()=>{db.close();resolve()};tx.onerror=reject;};q.onerror=reject;
 }),{scope,id,rec:record(id)});
}
const snapshot=(page,scope)=>page.evaluate(scope=>new Promise((resolve,reject)=>{const q=indexedDB.open('udhc-favourites');q.onsuccess=()=>{const db=q.result,tx=db.transaction(['favourites','pending']);const a=tx.objectStore('favourites').index('scope').getAll(scope),b=tx.objectStore('pending').index('scope').getAll(scope);tx.oncomplete=()=>{db.close();resolve([a.result,b.result])};tx.onerror=reject};q.onerror=reject}),scope);
// A successful message alone does not prove activation completed, especially
// across document reload. Record bounded lifecycle evidence and require the
// actual active controller to be the exact activated target worker.
async function waitWorker(page,v,label){
 await page.evaluate(()=>{window.__stageWorkerTimeline=[];window.__stageWorkerLast=null});
 try{
  await pollTrue(()=>page.evaluate(async({v,base})=>{
   const reg=await navigator.serviceWorker.getRegistration(),sw=navigator.serviceWorker.controller;
   const state=w=>w?{url:w.scriptURL,state:w.state}:null;
   let actual=null;
   // Match the existing production PWA rollback gate: never send version
   // messages to an outgoing controller while the next worker is installing
   // or waiting. Pending message events can prevent activation of the next
   // worker, in particular the downgrade to the already visited old version.
   if(reg&&!reg.installing&&!reg.waiting&&sw?.state==='activated'&&reg.active===sw){
    actual=await new Promise(resolve=>{
     const ch=new MessageChannel();
     const timer=setTimeout(()=>{ch.port1.close();resolve(null)},300);
     ch.port1.onmessage=e=>{clearTimeout(timer);ch.port1.close();resolve(e.data?.version||null)};
     try{sw.postMessage({type:'hdc-reader-version'},[ch.port2])}
     catch(_){clearTimeout(timer);ch.port1.close();resolve(null)}
    });
   }
   const snapshot={href:location.href,scope:reg?.scope||null,active:state(reg?.active),
    installing:state(reg?.installing),waiting:state(reg?.waiting),controller:state(sw),
    activeIsController:!!sw&&reg?.active===sw,version:actual,caches:await caches.keys()};
   const fingerprint=JSON.stringify(snapshot);
   if(window.__stageWorkerLast!==fingerprint){
    window.__stageWorkerLast=fingerprint;
    window.__stageWorkerTimeline.push({at:Date.now(),...snapshot});
    if(window.__stageWorkerTimeline.length>32)window.__stageWorkerTimeline.shift();
   }
   return !!reg&&reg.scope===base&&!!sw&&reg.active===sw&&sw.state==='activated'
     &&sw.scriptURL===new URL('sw.js',base).href&&!reg.installing&&!reg.waiting&&actual===v;
  },{v,base}),'exact activated worker '+label+' '+v,90000,200);
 }finally{
  const timeline=await page.evaluate(()=>window.__stageWorkerTimeline||[]).catch(()=>[]);
  const events=await page.evaluate(()=>window.__stageWorkerEvents||[]).catch(()=>[]);
  console.log('Stage worker lifecycle '+label+' expected '+v,JSON.stringify({timeline,events}));
 }
}
const update=async(page,v,label)=>{
 await page.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration();await reg.update()});
 await waitWorker(page,v,label+' after explicit update');
};
try{
 // Actual generated pages, SRI and safe guest fallback under a failed main
 // bundle, wrong loopback identity, also no JS and no provider requests.
 served='stage';workerMode='stage';rawOld=false;
 for(const [label,url,mode,expected] of [['normal',base,null,newProject],['missing',base,'missing',null],['tampered',base,'tamper',null],['wrong-origin',wrong,null,null]]){
  fault=mode;const c=await context({serviceWorkers:'block',viewport:{width:320,height:844},isMobile:true,hasTouch:true});
  const page=await c.newPage();
  await page.goto(url+'favourites/',{waitUntil:'load'});await project(page,expected);await saved(page,[]);
  assert.equal(await page.locator('script[src$="'+receipt.bundles[0].path.split('/').at(-1)+'"]').count(),1);
  assert.equal(await page.locator('script[src$="'+receipt.bundles[1].path.split('/').at(-1)+'"]').count(),1);
  assert.equal(await page.locator('script[src$="abp-firebase-config.js"]').count(),0);
  assert.equal(await page.evaluate(()=>!!window.__wrongBundleExecuted),false);
  await add(page,'guest-'+label);await saved(page,['guest-'+label]);
  await c.close();console.log('PASS generated stage '+label+' guest-local, no wrong project');
 }
 fault=null;
 const findContext=await context({serviceWorkers:'block',viewport:{width:390,height:844}});
 const findPage=await findContext.newPage(),findStart=requests.length;
 await findPage.goto(base+'find/',{waitUntil:'load'});await project(findPage,newProject);
 const primary=receipt.bundles[0];
 const preload=findPage.locator('link[rel="preload"][as="script"][href="../'+primary.path+'"]');
 assert.equal(await preload.count(),1);
 assert.equal(await preload.getAttribute('integrity'),primary.sri);
 assert.equal(await preload.getAttribute('crossorigin'),'anonymous');
 assert.equal(await findPage.locator('link[href$="abp-firebase-config.js"]').count(),0);
 assert.equal(await findPage.locator('script[src$="abp-firebase-config.js"]').count(),0);
 assert.ok(!requests.slice(findStart).some(x=>x.rel==='javascripts/abp-firebase-config.js'));
 await findContext.close();
 console.log('PASS exact generated Find primary bundle preload/SRI, no legacy config request');
 const nojs=await context({serviceWorkers:'block',javaScriptEnabled:false,viewport:{width:390,height:844}});
 const nojsPage=await nojs.newPage();await nojsPage.goto(base+'favourites/');
 assert.equal(await nojsPage.locator('main h1').count(),1);
 assert.ok(await nojsPage.locator('#abp-favourites-page').count());
 await nojs.close();
 const c=await context({serviceWorkers:'allow',viewport:{width:390,height:844}});
 await c.addInitScript(()=>{
  if(!navigator.serviceWorker)return;
  const events=window.__stageWorkerEvents=[],seen=new WeakSet();
  const record=(kind,w)=>{events.push({at:Date.now(),kind,url:w?.scriptURL||null,state:w?.state||null});if(events.length>48)events.shift()};
  const watch=w=>{if(!w||seen.has(w))return;seen.add(w);record('initial',w);
   w.addEventListener('statechange',()=>record('statechange',w));
   w.addEventListener('error',()=>record('worker-error',w));};
  const bind=async()=>{const reg=await navigator.serviceWorker.getRegistration();if(!reg)return;
   watch(reg.active);watch(reg.waiting);watch(reg.installing);
   reg.addEventListener('updatefound',()=>{record('updatefound',reg.installing);watch(reg.installing)});
  };
  navigator.serviceWorker.addEventListener('controllerchange',()=>{record('controllerchange',navigator.serviceWorker.controller);watch(navigator.serviceWorker.controller);bind().catch(()=>{})});
  bind().catch(()=>{});
 });
 const page=await c.newPage();
 served='old';workerMode='old';rawOld=true;
 await page.goto(base+'favourites/',{waitUntil:'load'});await waitWorker(page,oldVersion,'old first load');
 await page.reload({waitUntil:'load'});await waitWorker(page,oldVersion,'old after reload');await project(page,oldProject);await saved(page,[]);
 await add(page,'guest-shared');await saved(page,['guest-shared']);
 const typed=['project-v2',newProject,'A'];await seed(page,'A','legacy-only');
 // Old raw and typed outboxes are arbitrary synthetic records, no sign-in.
 await seed(page,typed,'next-only');
 const old=await snapshot(page,'A'),next=await snapshot(page,typed);
 served='stage';workerMode='old';rawOld=false;
 await page.reload({waitUntil:'load'});await waitWorker(page,oldVersion,'stage HTML under old controller');
 await project(page,newProject);await saved(page,['guest-shared']);
 assert.deepEqual(await snapshot(page,'A'),old);assert.deepEqual(await snapshot(page,typed),next);
 workerMode='stage';await update(page,nextVersion,'stage');
 await page.reload({waitUntil:'load'});await waitWorker(page,nextVersion,'stage after reload');await project(page,newProject);await saved(page,['guest-shared']);
 // Confirm validated stage shell and retained immutable bytes, not just controller.
 for(const entry of receipt.bundles){
  const evidence=await page.evaluate(async({entry,base,version})=>{
   const reg=await navigator.serviceWorker.getRegistration();
   const scope=reg?.scope||null,worker=navigator.serviceWorker.controller?.scriptURL||null;
   const expected=new URL(entry.path,base).href;
   const derived=new URL(entry.path,new URL('../',location.href)).href;
   const scoped=scope?new URL(entry.path,scope).href:null;
   const scripts=[...document.scripts].filter(x=>x.src.endsWith('/'+entry.path)).map(x=>x.src);
   const names=await caches.keys();
   const retained='hdc-immutable-firebase-account-v1',shell='udhc-shell-'+version;
   // CacheStorage.match targets existing caches without creating a missing
   // cache. Check both exact key digests, no fallback to another cache.
   const read=async(name,url)=>{
    if(!names.includes(name))return {exists:false,key:url,hash:null,responseURL:null};
    const response=await caches.match(url,{cacheName:name});
    const hash=response?[...new Uint8Array(await crypto.subtle.digest('SHA-256',await response.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join(''):null;
    return {exists:true,key:url,hash,responseURL:response?.url||null};
   };
   return {href:location.href,scope,worker,expected,derived,scoped,scripts,names,
    retained:await read(retained,expected),shell:await read(shell,expected),
    legacyLookup:derived!==expected?await read(retained,derived):null};
  },{entry,base,version:nextVersion});
  console.log('Stage immutable cache evidence',JSON.stringify(evidence));
  assert.equal(evidence.scope,base,'exact actual service worker registration scope');
  assert.equal(evidence.worker,new URL('sw.js',base).href,'exact active stage worker script URL');
  assert.equal(evidence.scoped,evidence.expected,'scope-bound account asset URL');
  assert.deepEqual(evidence.scripts,[evidence.expected],'exact one matching executable asset URL');
  assert.equal(evidence.retained.exists,true,'retained cache must already exist');
  assert.equal(evidence.shell.exists,true,'stage shell cache must already exist');
  assert.equal(evidence.retained.hash,entry.sha256,'retained exact bundle bytes');
  assert.equal(evidence.shell.hash,entry.sha256,'stage shell exact bundle bytes');
 }
 await c.setOffline(true);await page.reload({waitUntil:'load'});await waitWorker(page,nextVersion,'stage offline reload');await project(page,newProject);await saved(page,['guest-shared']);await c.setOffline(false);
 served='old';workerMode='stage';
 await page.reload({waitUntil:'load'});await waitWorker(page,nextVersion,'old HTML under stage controller');await project(page,oldProject);await saved(page,['guest-shared']);
 assert.deepEqual(await snapshot(page,'A'),old);assert.deepEqual(await snapshot(page,typed),next);
 workerMode='old';await update(page,oldVersion,'rollback');await page.reload({waitUntil:'load'});await waitWorker(page,oldVersion,'rollback after reload');await project(page,oldProject);await saved(page,['guest-shared']);
 assert.deepEqual(await snapshot(page,'A'),old);assert.deepEqual(await snapshot(page,typed),next);
 assert.ok(await page.evaluate(async()=> (await caches.keys()).includes('hdc-immutable-firebase-account-v1')));
 assert.equal(sha(await (await c.request.get(base+'javascripts/abp-firebase-config.js')).body()),sha(oldConfig));
 await c.close();
 assert.deepEqual(providerRequests,[]);
 console.log('PASS exact generated old/new/stale/rollback workers, separate raw and typed outboxes and guest retention');
}finally{await browser.close();await new Promise(r=>server.close(r))}
