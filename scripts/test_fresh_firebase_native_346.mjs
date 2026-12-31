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
let served='old',workerMode='old',fault=null,instantSitemap=false;
const canonicalSitemap=await readFile(resolve(baseline,'sitemap.xml'),'utf8');
assert.equal(await readFile(resolve(stage,'sitemap.xml'),'utf8'),canonicalSitemap,'signed old/candidate sitemap exact bytes');
const signedCanonicalRoot='https://ashishbharani.github.io/devotional/';
assert.ok(!canonicalSitemap.includes(base),'unambiguous test-origin inverse');
for(const route of ['find/','favourites/'])assert.equal(canonicalSitemap.split('<loc>'+signedCanonicalRoot+route+'</loc>').length-1,1,'exact original indexable route '+route);
const loopbackSitemap=canonicalSitemap.replaceAll(signedCanonicalRoot,base);
assert.equal(loopbackSitemap.replaceAll(base,signedCanonicalRoot),canonicalSitemap,'test transport sitemap inverse exact bytes');
assert.equal(loopbackSitemap.match(/<loc>/g)?.length,canonicalSitemap.match(/<loc>/g)?.length);
console.log('PASS signed sitemap membership and reversible loopback origin transport',canonicalSitemap.match(/<loc>/g)?.length,sha(canonicalSitemap));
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
 requests.push({rel,served,workerMode,fault,fetchDest:hdr['sec-fetch-dest']||''});
 if(rel==='sitemap.xml'&&instantSitemap){assert.equal(hdr.host,'localhost:18763');return res.writeHead(200,{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'no-store'}).end(loopbackSitemap);}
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
 served='stage';workerMode='stage';
 for(const [label,url,mode,expected] of [['normal',base,null,newProject],['missing',base,'missing',null],['tampered',base,'tamper',null],['wrong-origin',wrong,null,null]]){
  fault=mode;const c=await context({serviceWorkers:'block',viewport:{width:320,height:844},isMobile:true,hasTouch:true});
  const page=await c.newPage();
  await page.goto(url+'favourites/',{waitUntil:'load'});await project(page,expected);await saved(page,[]);await checkRoot(page,url);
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
 // Material instant navigation across old/new cached documents keeps the
 // generation that originally booted the document. Only a normal reload may
 // switch project, and no duplicate handlers or mixed config can take over.
 const instant=await context({serviceWorkers:'block',viewport:{width:390,height:844}});
 try{
  const p=await instant.newPage();served='old';workerMode='old';instantSitemap=true;
  const navRequests=[];p.on('request',req=>{if(req.url().startsWith(base))navRequests.push({url:req.url(),type:req.resourceType()})});
  const waitSitemap=()=>p.waitForResponse(r=>r.url()===base+'sitemap.xml'&&r.ok());
  const verifySitemap=async(wait)=>{const response=await wait;assert.equal(await response.finished(),null);assert.equal(await response.text(),loopbackSitemap);await p.waitForFunction(()=>!!window.document$);};
  {const wait=waitSitemap();await p.goto(base+'favourites/',{waitUntil:'load'});await verifySitemap(wait);}
  await project(p,oldProject);await saved(p,[]);await checkRoot(p,base);
  await p.waitForFunction(()=>!!window.document$);
  const handoff=async(path,marker,projectExpected)=>{
   const requestStart=navRequests.length;
    const before=await p.evaluate(()=>{window.__freshProvider=window.abpFirebase;window.__freshFavourites=window.abpFavourites;return performance.timeOrigin;});
   await p.evaluate(url=>{const a=document.createElement('a');a.id='fresh-instant-qa';a.href=url;a.textContent='Account route qualification';document.querySelector('.md-content__inner').append(a);},base+path);
   await p.locator('#fresh-instant-qa').click();await p.waitForURL(base+path);await p.locator(marker).waitFor();
   const after=await p.evaluate(()=>performance.timeOrigin),trace=navRequests.slice(requestStart).filter(x=>x.url===base+path);
    console.log('Material route transport',JSON.stringify({path,before,after,types:trace.map(x=>x.type)}));
    assert.equal(await p.evaluate(()=>performance.timeOrigin),before,'actual Material same-document navigation');
    assert.ok(trace.some(x=>['xhr','fetch'].includes(x.type))&&!trace.some(x=>x.type==='document'),'actual Material target request uses XHR/fetch, not document');
   assert.equal(await p.evaluate(()=>window.__freshProvider===window.abpFirebase&&window.__freshFavourites===window.abpFavourites),true,'retained exact initial account generation objects');
   await project(p,projectExpected);await checkRoot(p,base);
  };
  await handoff('find/','#abp-q',oldProject);
  await handoff('favourites/','#abp-favourites-page',oldProject);
  console.log('PASS signed predecessor actual old→old roundtrip same-document baseline');
  served='stage';await handoff('find/','#abp-q',oldProject);
  {const wait=waitSitemap();await p.reload({waitUntil:'load'});await verifySitemap(wait);}
  await project(p,newProject);await checkRoot(p,base);
  served='old';await handoff('favourites/','#abp-favourites-page',newProject);await p.reload({waitUntil:'load'});await project(p,oldProject);await checkRoot(p,base);
  console.log('PASS actual Material instant old→fresh and fresh→old snapshots retain document account generation; explicit reload switches exactly');
 }finally{instantSitemap=false;await instant.close();}
 // Only these three exact SDK module URLs are fulfilled with in-memory
 // synthetic responses. No provider host is reached; the actual bundled
 // production account and favourites code executes against a fake UID A.
 const fake={intercepts:[],modules:{
  'firebase-app.js': 'export const initializeApp=config=>({options:config});',
  'firebase-auth.js': `export const browserLocalPersistence={};export const getAuth=app=>({app,currentUser:null,watch:null});export const setPersistence=async()=>{};export const onAuthStateChanged=(auth,watch)=>{auth.watch=watch;queueMicrotask(()=>watch(auth.currentUser));};export class GoogleAuthProvider{setCustomParameters(){}};export async function signInWithPopup(auth){auth.currentUser={uid:"A",displayName:"Synthetic QA"};auth.watch(auth.currentUser);return {user:auth.currentUser};};export async function signOut(auth){auth.currentUser=null;auth.watch(null);}`,
  'firebase-firestore.js': `const records=new Map();window.__freshFakeRemote={records,events:[]};export const getFirestore=app=>({app});export const collection=(db,...path)=>({db,path});export const doc=(db,...path)=>({db,path});export async function getDocsFromServer(ref){if(ref.db.app.options.projectId!=="divine-hindu-cosmos"||ref.path.join("/")!=="users/A/favourites")throw Error("wrong synthetic read");window.__freshFakeRemote.events.push(["read",ref.db.app.options.projectId,...ref.path]);return {metadata:{fromCache:false,hasPendingWrites:false},docs:[...records].map(([id,v])=>({id,data:()=>v}))};}export const writeBatch=db=>{const ops=[];const verify=ref=>{if(db.app.options.projectId!=="divine-hindu-cosmos"||ref.path.slice(0,3).join("/")!=="users/A/favourites"||ref.path.length!==4)throw Error("wrong synthetic write");};return {set:(ref,v)=>{verify(ref);ops.push(["set",ref.path[3],v]);},delete:ref=>{verify(ref);ops.push(["delete",ref.path[3]]);},commit:async()=>{for(const [op,id,v] of ops){window.__freshFakeRemote.events.push([op,db.app.options.projectId,id]);if(op==="set")records.set(id,v);else records.delete(id);}}};};`
 }};
 const providerContext=await context({serviceWorkers:'block',viewport:{width:390,height:844}},fake);
 try{
  const p=await providerContext.newPage();served='stage';workerMode='stage';
  await p.goto(base+'favourites/',{waitUntil:'load'});await project(p,newProject);await saved(p,[]);
  await add(p,'guest-explicit');await saved(p,['guest-explicit']);
  const typed=['project-v2',newProject,'A'];await seed(p,'A','legacy-only');await seed(p,typed,'next-only');
  const oldScope=await snapshot(p,'A'),guestScope=await snapshot(p,'guest');
  await p.evaluate(async()=>window.abpFirebase.signIn());
  await saved(p,['next-only']);
  await pollTrue(()=>p.evaluate(()=>[...window.__freshFakeRemote.records.keys()].join(',')==='next-only'),'new account synthetic outbox acknowledged');
  await pollTrue(async()=>(await snapshot(p,typed))[1].length===0,'new account only outbox flush');
  assert.deepEqual(await snapshot(p,'A'),oldScope);assert.deepEqual(await snapshot(p,'guest'),guestScope);
  assert.equal(await p.evaluate(()=>window.__freshFakeRemote.records.has('guest-explicit')),false,'no automatic guest import');
  await p.locator('[data-guest-copy-action]').click();await saved(p,['guest-explicit','next-only']);
  await pollTrue(()=>p.evaluate(()=>[...window.__freshFakeRemote.records.keys()].sort().join(',')==='guest-explicit,next-only'),'explicit guest copy acknowledged');
  await pollTrue(async()=>(await snapshot(p,typed))[1].length===0,'guest copy exact typed flush');
  assert.deepEqual(await snapshot(p,'A'),oldScope);assert.deepEqual(await snapshot(p,'guest'),guestScope);
  assert.ok((await p.evaluate(()=>window.__freshFakeRemote.events)).every(e=>e[1]===newProject));
  assert.deepEqual(fake.intercepts.slice().sort(),Object.keys(fake.modules).map(x=>fakeSdkBase+x).sort());
  await p.evaluate(async()=>window.abpFirebase.signOut());await saved(p,['guest-explicit']);
  assert.deepEqual(await snapshot(p,'A'),oldScope);assert.deepEqual(await snapshot(p,'guest'),guestScope);
  console.log('PASS actual account code with three intercepted local SDK fixtures: equal synthetic UID raw/typed isolation, fresh-only outbox acknowledgement, explicit guest copying, guest retention and sign-out');
 }finally{await providerContext.close();}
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
 await c.setOffline(true);await proveSocket(page,'offline-before',false);await page.reload({waitUntil:'load'});await waitWorker(page,nextVersion,'stage offline reload');await project(page,newProject);await saved(page,['guest-shared']);await checkRoot(page,base);await proveSocket(page,'offline-after',false);await c.setOffline(false);
 served='old';workerMode='stage';
 await page.reload({waitUntil:'load'});await waitWorker(page,nextVersion,'old HTML under stage controller');await project(page,oldProject);await saved(page,['guest-shared']);
 assert.deepEqual(await snapshot(page,'A'),old);assert.deepEqual(await snapshot(page,typed),next);
 workerMode='old';await update(page,oldVersion,'rollback');await page.reload({waitUntil:'load'});await waitWorker(page,oldVersion,'rollback after reload');await project(page,oldProject);await saved(page,['guest-shared']);
 assert.deepEqual(await snapshot(page,'A'),old);assert.deepEqual(await snapshot(page,typed),next);
 assert.ok(await page.evaluate(async()=> (await caches.keys()).includes('hdc-immutable-firebase-account-v1')));
 served='stage';await page.reload({waitUntil:'load'});await waitWorker(page,oldVersion,'stage HTML after rollback controller');await project(page,newProject);await saved(page,['guest-shared']);await checkRoot(page,base);
 await c.setOffline(true);await proveSocket(page,'rollback-offline-before',false);await page.reload({waitUntil:'load'});await waitWorker(page,oldVersion,'stage HTML offline after rollback');await project(page,newProject);await saved(page,['guest-shared']);await checkRoot(page,base);await proveSocket(page,'rollback-offline-after',false);await c.setOffline(false);
 assert.deepEqual(await snapshot(page,'A'),old);assert.deepEqual(await snapshot(page,typed),next);
 assert.equal(sha(await (await c.request.get(base+'javascripts/abp-firebase-config.js')).body()),sha(oldConfig));
 await c.close();
 assert.deepEqual(providerRequests,[]);assert.deepEqual(blockedMedia,[]);assert.deepEqual(pageErrors,[]);
 console.log('PASS exact generated old/new/stale/rollback workers, separate raw and typed outboxes and guest retention');
}finally{await browser.close();await new Promise(r=>server.close(r))}
