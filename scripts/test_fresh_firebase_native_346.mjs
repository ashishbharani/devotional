/* Exact signed #346 isolated fresh-account overlay; native and synthetic provider tests. No real provider or media network. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const stableModule=process.env.HDC_SEASON_WORKER_PLAYWRIGHT,stableBrowsers=process.env.HDC_SEASON_WORKER_BROWSERS;
assert(stableModule&&stableBrowsers&&process.env.HDC_SEASON_WORKER_BROWSER_VERSION==='161.0.8219.4');
process.env.PLAYWRIGHT_BROWSERS_PATH=stableBrowsers;
const {chromium}=require(stableModule);
const baseline=resolve(process.env.HDC_BASELINE_SITE),stage=resolve(process.env.HDC_STAGE_SITE);
const receipt=JSON.parse(await readFile(process.env.HDC_STAGE_BUNDLE_RECEIPT,'utf8'));
const base='http://localhost:18763/devotional/',wrong='http://127.0.0.1:18763/devotional/';
const oldProject='udhc-devotional',newProject='divine-hindu-cosmos';
const sha=x=>createHash('sha256').update(x).digest('hex');
const blob=x=>createHash('sha1').update('blob '+x.length+'\0').update(x).digest('hex');
const oldConfig=await readFile(resolve(baseline,'javascripts/abp-firebase-config.js'));
assert.equal(blob(oldConfig),'c2c44736fd320866047a446a402c27eb0a53e815');
assert.deepEqual(await readFile(resolve(stage,'javascripts/abp-firebase-config.js')),oldConfig);

assert.equal(receipt.bundles.length,2);
for(const entry of receipt.bundles){
 const bytes=await readFile(resolve(stage,entry.path));assert.equal(sha(bytes),entry.sha256);
 assert.equal(entry.sri,'sha256-'+createHash('sha256').update(bytes).digest('base64'));
}
const version=async root=>/const VERSION = "([0-9a-f]{12})";/.exec(await readFile(resolve(root,'sw.js'),'utf8'))[1];
const oldVersion=await version(baseline),nextVersion=await version(stage);
assert.notEqual(oldVersion,nextVersion);
let served='old',workerMode='old',fault=null;
const sockets={};const blockedMedia=[];
const requests=[];
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.xml':'application/xml','.woff2':'font/woff2','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.wasm':'application/wasm'};
const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,base);
 if(!url.pathname.startsWith('/devotional/'))return res.writeHead(404).end();
 const rel=decodeURIComponent(url.pathname.slice('/devotional/'.length));
 const hdr=req.headers;
 if(/\.(?:mp3|mp2|mpeg|mpg|m4a|m4b|mp4|m4v|webm|ogg|wav|flac|aac|opus|mid|midi|mkv|mov|avi|m3u8|mpd)$/i.test(rel)||/^(audio|video|track)$/i.test(hdr['sec-fetch-dest']||'')||/(audio|video)\//i.test(hdr.accept||'')){blockedMedia.push(rel);return res.writeHead(403).end();}
 if(rel==='__fresh_socket_probe'){const phase=url.searchParams.get('phase');assert.equal(url.searchParams.size,1);sockets[phase]=(sockets[phase]||0)+1;return res.writeHead(200,{'Cache-Control':'no-store','Content-Type':'text/plain'}).end('synthetic-noncached');}
 if(req.method!=='GET')return res.writeHead(405).end();
 requests.push({rel,served,workerMode,fault});
 if(rel===receipt.bundles[0].path&&fault==='missing')return res.writeHead(404).end();
 if(rel===receipt.bundles[0].path&&fault==='tamper')return res.writeHead(200,{'Content-Type':'application/javascript','Cache-Control':'no-store'}).end('window.__wrongBundleExecuted=true;');

 const source=rel==='sw.js'?(workerMode==='old'?baseline:stage):
   receipt.bundles.some(x=>x.path===rel)?stage:served==='old'?baseline:stage;
 let file=resolve(source,rel);
 if(file!==source&&!file.startsWith(source+sep))return res.writeHead(400).end();
 if((await stat(file)).isDirectory())file=resolve(file,'index.html');
 res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(await readFile(file));
}catch{res.writeHead(404).end();}});
await new Promise((r,reject)=>{server.once('error',reject);server.listen(18763,'127.0.0.1',r)});
const browser=await chromium.launch({proxy:{server:'http://127.0.0.1:1',bypass:'localhost,127.0.0.1'}});
assert.equal(browser.version(),'161.0.8219.4');
const providerRequests=[],pageErrors=[];
const fakeSdkBase='https://www.gstatic.com/firebasejs/12.19.0/';
async function context(opts={},fake=null){
 const c=await browser.newContext(opts);
 c.on('page',p=>p.on('pageerror',e=>pageErrors.push({url:p.url(),message:e.message})));
 if(opts.serviceWorkers==='allow'){
   // Native offline tests must not install Playwright request routes. A dead
   // external proxy and loopback-only server prevent any real provider/media access.
   c.on('request',r=>{const url=r.url();if(!url.startsWith(base)&&!url.startsWith(wrong))providerRequests.push(url);});
 }else await c.route('**/*',r=>{
  const url=r.request().url();
  if(url.startsWith(base)||url.startsWith(wrong))return r.continue();
  if(fake&&url.startsWith(fakeSdkBase)&&Object.hasOwn(fake.modules,url.slice(fakeSdkBase.length))){fake.intercepts.push(url);return r.fulfill({status:200,contentType:'application/javascript',headers:{'Access-Control-Allow-Origin':'*','Cache-Control':'no-store'},body:fake.modules[url.slice(fakeSdkBase.length)]});}
  if(/firebase|googleapis|gstatic|identitytoolkit|securetoken/i.test(url))providerRequests.push(url);
  return r.abort();
 });
 return c;
}
const checkRoot=async(p,site)=>{
 const detail=await p.evaluate(()=>({root:window.abpSiteRoot?.href,menu:document.querySelector('.abp-account-menu a[data-i18n="myFavourites"]')?.href,account:document.querySelector('.abp-account-menu a[data-i18n="account"]')?.href,valid:window.abpFavourites.catalogueHref('categories/fixture/alpha/#a'),invalid:window.abpFavourites.catalogueHref('https://evil.invalid/a'),count:document.querySelectorAll('.abp-account').length}));
 assert.deepEqual(detail,{root:site,menu:new URL('favourites/',site).href,account:new URL('favourites/#account',site).href,valid:new URL('categories/fixture/alpha/#a',site).href,invalid:new URL('find/',site).href,count:1});
};
async function proveSocket(p,name,online){
 const prior=sockets[name]||0;await p.waitForFunction(v=>navigator.onLine===v,online,{timeout:10000});
 const r=await p.evaluate(async u=>{try{const x=await fetch(u,{cache:'no-store'});return {status:x.status,text:await x.text()};}catch(e){return {rejected:e.name};}},base+'__fresh_socket_probe?phase='+name);
 if(online){assert.deepEqual(r,{status:200,text:'synthetic-noncached'});assert.equal(sockets[name],prior+1);}
 else{assert.deepEqual(r,{rejected:'TypeError'});assert.equal(sockets[name]||0,prior);}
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
 served='old';workerMode='old';
 await page.goto(base+'favourites/',{waitUntil:'load'});await waitWorker(page,oldVersion,'old first load');
 await page.reload({waitUntil:'load'});await waitWorker(page,oldVersion,'old after reload');await project(page,oldProject);await saved(page,[]);await checkRoot(page,base);await proveSocket(page,'online',true);
 await add(page,'guest-shared');await saved(page,['guest-shared']);
 const typed=['project-v2',newProject,'A'];await seed(page,'A','legacy-only');
 // Old raw and typed outboxes are arbitrary synthetic records, no sign-in.
 await seed(page,typed,'next-only');
 const old=await snapshot(page,'A'),next=await snapshot(page,typed);
 served='stage';workerMode='old';
 await page.reload({waitUntil:'load'});await waitWorker(page,oldVersion,'stage HTML under old controller');
 await project(page,newProject);await saved(page,['guest-shared']);
 assert.deepEqual(await snapshot(page,'A'),old);assert.deepEqual(await snapshot(page,typed),next);
 workerMode='stage';await update(page,nextVersion,'stage');
 await page.reload({waitUntil:'load'});await waitWorker(page,nextVersion,'stage after reload');await project(page,newProject);await saved(page,['guest-shared']);

 const oldHtmlSha=sha(await readFile(resolve(baseline,'favourites/index.html')));
 const stageHtmlSha=sha(await readFile(resolve(stage,'favourites/index.html')));
 assert.notEqual(oldHtmlSha,stageHtmlSha,'exact signed and overlay HTML must differ');
 const canonical=base+'favourites/',query=canonical+'?fresh-rollback-qa=retained';
 const swShell='udhc-shell-'+oldVersion,swRuntime='udhc-runtime-'+oldVersion,retained='hdc-immutable-firebase-account-v1';
 const state=async()=>{assert.deepEqual(await snapshot(page,'A'),old);assert.deepEqual(await snapshot(page,typed),next);await saved(page,['guest-shared']);await checkRoot(page,base);};
 async function proof(response,expect,label){
  assert.ok(response&&response.ok()&&response.fromServiceWorker(),'actual controlled document response '+label);
  const digest=sha(await response.body());assert.equal(digest,expect,'actual exact document bytes '+label);
  console.log('PASS exact served document',JSON.stringify({label,url:response.url(),digest,fromServiceWorker:response.fromServiceWorker()}));
 }
 async function cacheEvidence(url){
  return page.evaluate(async({url,swShell,swRuntime,retained,bundles,base})=>{
   const hash=async response=>response?[...new Uint8Array(await crypto.subtle.digest('SHA-256',await response.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join(''):null;
   const names=await caches.keys(),shell=await hash(await caches.match(url,{cacheName:swShell})),runtime=await hash(await caches.match(url,{cacheName:swRuntime})),selected=await hash(await caches.match(url));
   const exactAssets=[];
   for(const entry of bundles){const asset=new URL(entry.path,base).href;exactAssets.push({path:entry.path,hash:await hash(await caches.match(asset,{cacheName:retained})),scriptCount:[...document.scripts].filter(s=>s.src===asset).length});}
   return {url,names,shell,runtime,selected,exactAssets};
  },{url,swShell,swRuntime,retained,bundles:receipt.bundles,base});
 }
 function proveRetained(e,loaded){
  assert.ok(e.names.includes(retained));
  assert.deepEqual(e.exactAssets,receipt.bundles.map(x=>({path:x.path,hash:x.sha256,scriptCount:loaded?1:0})));
 }
 // Prepare genuine old rollback; this setup is required to reproduce the two
 // outstanding cases, not a requalification of the already passed suite.
 served='old';workerMode='old';await update(page,oldVersion,'rollback setup');
 let response=await page.reload({waitUntil:'load'});await proof(response,oldHtmlSha,'rollback baseline');await waitWorker(page,oldVersion,'rollback setup reload');await project(page,oldProject);await state();
 served='stage';response=await page.reload({waitUntil:'load'});await proof(response,stageHtmlSha,'stage online canonical');await waitWorker(page,oldVersion,'stage online after rollback');await project(page,newProject);await state();
 let evidence=await cacheEvidence(canonical);console.log('Canonical cache precedence',JSON.stringify(evidence));
 assert.equal(evidence.shell,oldHtmlSha,'actual precached canonical old HTML');
 assert.equal(evidence.runtime,stageHtmlSha,'actual visited canonical stage HTML');
 assert.equal(evidence.selected,oldHtmlSha,'ordinary cache fallback selects old shell');
 assert.ok(evidence.names.indexOf(swShell)>=0&&evidence.names.indexOf(swRuntime)>evidence.names.indexOf(swShell),'old shell precedes runtime');
 proveRetained(evidence,true);
 await c.setOffline(true);await proveSocket(page,'canonical-rollback-offline-before',false);
 response=await page.reload({waitUntil:'load'});await proof(response,oldHtmlSha,'ordinary canonical offline rollback');await waitWorker(page,oldVersion,'canonical offline rollback');await project(page,oldProject);await state();await proveSocket(page,'canonical-rollback-offline-after',false);
 evidence=await cacheEvidence(canonical);assert.equal(evidence.selected,oldHtmlSha);proveRetained(evidence,false);
 console.log('PASS ordinary offline rollback selects exact original old HTML, old account project and preserved state');
 await c.setOffline(false);await proveSocket(page,'stale-query-online',true);
 assert.equal((await cacheEvidence(query)).shell,null,'unique query not precached');
 response=await page.goto(query,{waitUntil:'load'});assert.equal(page.url(),query);await proof(response,stageHtmlSha,'real visited stage query HTML');await waitWorker(page,oldVersion,'stage query under old worker');await project(page,newProject);await state();
 evidence=await cacheEvidence(query);console.log('Retained exact query cache witness',JSON.stringify(evidence));
 assert.equal(evidence.shell,null,'old shell has no exact query key');assert.equal(evidence.runtime,stageHtmlSha,'exact stage response remembered at query key');assert.equal(evidence.selected,stageHtmlSha,'exact query selects real stage HTML');proveRetained(evidence,true);
 await c.setOffline(true);await proveSocket(page,'stale-query-offline-before',false);
 response=await page.reload({waitUntil:'load'});assert.equal(page.url(),query);await proof(response,stageHtmlSha,'same real visited stage query offline');await waitWorker(page,oldVersion,'stage query HTML offline after rollback');await project(page,newProject);await state();
 evidence=await cacheEvidence(query);console.log('Offline query cache witness',JSON.stringify(evidence));assert.equal(evidence.shell,null);assert.equal(evidence.runtime,stageHtmlSha);assert.equal(evidence.selected,stageHtmlSha);proveRetained(evidence,true);
 await proveSocket(page,'stale-query-offline-after',false);await c.setOffline(false);
 assert.deepEqual(providerRequests,[]);assert.deepEqual(blockedMedia,[]);assert.deepEqual(pageErrors,[]);
 await c.close();
 console.log('PASS actual retained newer HTML under old worker, exact two immutable account assets, raw/typed outbox and guest state, offline transport and blocked external provider');
}finally{await browser.close();await new Promise(r=>server.close(r))}
