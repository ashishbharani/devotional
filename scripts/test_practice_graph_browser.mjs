import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';

const hash = (bytes, encoding='hex') => createHash('sha256').update(bytes).digest(encoding);
const sri = bytes => 'sha256-' + hash(bytes,'base64');
const production = await readFile('site/sw.js','utf8');
const current = JSON.parse(production.match(/^const PRACTICE_GRAPH = (.+);$/m)[1]);
assert.equal(Object.keys(current).length,4);
const currentDir = Object.keys(current)[0].split('/').at(-2);
const old = {}, data = new Map(), oldMembers = [];
// The graph fixture narrows the actual worker shell. Preserve the active
// account pair in qualified synthetic generations, but not the legacy one.
const accounts=JSON.parse(production.match(/^const ACCOUNT_BUNDLES = (.+);$/m)[1]);
assert.equal(Object.keys(accounts).length,process.env.HDC_FRESH_FIREBASE_ACCOUNT==='1'?2:0);
for(const [path,integrity] of Object.entries(accounts)){
  const bytes=await readFile('site/'+path);
  assert.equal(sri(bytes),integrity);
  assert.ok(path.endsWith('-'+hash(bytes)+'.js'),'account payload content address');
  data.set(path,bytes);
}
const oldDigest = createHash('sha256');
for (const [path,integrity] of Object.entries(current)) {
  const bytes=await readFile('site/'+path);
  assert.equal(sri(bytes),integrity);
  data.set(path,bytes);
  const oldBytes=path.endsWith('/abp-journeys.js')?Buffer.concat([bytes, Buffer.from('\n;globalThis.__oldJourneyFixture = true;\n')]):bytes;
  oldDigest.update(path.split('/').at(-1)).update(Buffer.from([0])).update(createHash('sha256').update(oldBytes).digest());
  oldMembers.push([path,oldBytes]);
}
const oldDir='practice-'+oldDigest.digest('hex');
for (const [path,bytes] of oldMembers) {
  const oldPath=path.replace(currentDir,oldDir);
  old[oldPath]=sri(bytes);data.set(oldPath,bytes);
}
const journeyHtml=await readFile('site/journeys/index.html','utf8');
assert.ok(journeyHtml.includes('data-hdc-practice-graph="'+currentDir+'"'));
const oldHtml=journeyHtml.replaceAll(currentDir,oldDir);
const makePage=(manifest,dir,root='')=>{
  const asset=(name)=>'javascripts/'+dir+'/'+name;
  const tag=(name,extra='')=>'<script src="/devotional/'+asset(name)+'" integrity="'+manifest[asset(name)]+'" crossorigin="anonymous" '+extra+'></script>';
  return '<!doctype html><meta charset=utf-8><body>'+root+tag('abp-local-state.js')+tag('abp-practice-loader.js',
    'data-practice-integrity="'+manifest[asset('abp-practice.js')]+'" data-journeys-integrity="'+manifest[asset('abp-journeys.js')]+'"')+'</body>';
};
let phase='legacy', corrupt=false, online=true;
const legacyWorker=production.replace(/^const VERSION = .+;$/m,'const VERSION = "fixture-legacy";')
    .replace(/^const SHELL = .+;$/m,'const SHELL = ["offline/","javascripts/abp-journeys.js"];')
    .replace(/^const PRACTICE_GRAPH = .+;$/m,'const PRACTICE_GRAPH = {};')
    .replace(/^const ACCOUNT_BUNDLES = .+;$/m,'const ACCOUNT_BUNDLES = {};')
    .replace(/  const path = url.pathname.slice\(scopeUrl.pathname.length\);\n  if \(!url.search[\s\S]*?\n  \/\/ Full-text locale packs/,'  // Full-text locale packs');
assert.ok(!legacyWorker.includes('const integrity = PRACTICE_GRAPH[path] || request.integrity;'),'legacy fixture has no qualified-graph fetch route');
function worker(manifest,version) {
  return production.replace(/^const VERSION = .+;$/m,'const VERSION = "'+version+'";')
    .replace(/^const SHELL = .+;$/m,'const SHELL = '+JSON.stringify(['offline/', ...Object.keys(manifest), ...Object.keys(accounts)])+';')
    .replace(/^const PRACTICE_GRAPH = .+;$/m,'const PRACTICE_GRAPH = '+JSON.stringify(manifest)+';');
}
const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname.replace(/^\/devotional\//,'');
  if(!online){res.writeHead(503); res.end('offline');return;}
  res.setHeader('Cache-Control','no-store');
  if(path==='sw.js'){
    res.setHeader('Content-Type','text/javascript');
    res.end(phase==='legacy'?legacyWorker:phase==='old'?worker(old,'fixture-old'):worker(current,corrupt?'fixture-bad':'fixture-current'));return;
  }
  if(path==='old-tab/'||path==='fresh/'||path==='offline/'){
    res.setHeader('Content-Type','text/html');
    res.end(path==='old-tab/'?makePage(old,oldDir):path==='fresh/'?makePage(current,currentDir):'<!doctype html>Offline');return;
  }
  if(path==='javascripts/abp-journeys.js'){
    res.setHeader('Content-Type','text/javascript');res.end('globalThis.__legacyWrong = true;');return;
  }
  if(data.has(path)){
    res.setHeader('Content-Type','text/javascript');
    res.end(corrupt&&path===Object.keys(current)[0]?'incorrect bytes':data.get(path));return;
  }
  res.writeHead(404);res.end('not found');
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port+'/devotional/';
const browser=await chromium.launch({executablePath:process.env.HDC_TEST_CHROMIUM || undefined});
const context=await browser.newContext();
async function version(page){
  return page.evaluate(()=>new Promise(resolve=>{
    const channel=new MessageChannel();const timer=setTimeout(()=>resolve(null),1500);
    channel.port1.onmessage=e=>{clearTimeout(timer);resolve(e.data.version);};
    navigator.serviceWorker.controller?.postMessage({type:'hdc-reader-version'},[channel.port2]);
  }));
}
async function waitVersion(page,target){
  for(let i=0;i<80;i++){if(await version(page)===target)return; await page.waitForTimeout(125);}
  assert.fail('Worker version '+target+' was not activated');
}
async function inject(page,html){
  await page.evaluate(html=>{
    const root=new DOMParser().parseFromString(html,'text/html').querySelector('[data-journey]');
    document.querySelector('[data-journey]')?.remove();
    document.body.prepend(root); dispatchEvent(new Event('pageshow'));
  },html);
}
try {
  const oldTab=await context.newPage();
  await oldTab.goto(base+'old-tab/');
  await oldTab.evaluate(()=>navigator.serviceWorker.register('/devotional/sw.js'));
  await waitVersion(oldTab,'fixture-legacy');
  const legacyFresh=await context.newPage();
  await legacyFresh.goto(base+'fresh/');
  assert.equal(await version(legacyFresh),'fixture-legacy');
  await inject(legacyFresh,journeyHtml);
  await legacyFresh.locator('[data-journey-ready]').waitFor({state:'attached'});
  assert.equal(await legacyFresh.evaluate(()=>globalThis.__legacyWrong),undefined,'legacy bare cached script cannot replace qualified script');
  await legacyFresh.close();
  phase='old';
  await oldTab.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update();});
  await waitVersion(oldTab,'fixture-old');
  // Synthetic local record: preserve exact bytes throughout updates.
  const record='{"name":"Fixture","minutes":5,"journal":"synthetic prior record","sessions":[]}';
  await oldTab.evaluate(record=>localStorage.setItem('hdc-journey-state-v1',record),record);
  // Unknown graph must fail closed if even one member has incorrect bytes.
  corrupt=true;
  const broken=await context.newPage();
  const stateFailure=broken.waitForEvent('requestfailed',{predicate:r=>r.url().endsWith(currentDir+'/abp-local-state.js')});
  const loaderFailure=broken.waitForEvent('requestfailed',{predicate:r=>r.url().endsWith(currentDir+'/abp-practice-loader.js')});
  await broken.goto(base+'fresh/');
  await Promise.all([stateFailure,loaderFailure]);
  assert.equal(await version(broken),'fixture-old');
  await inject(broken,journeyHtml);
  assert.equal(await broken.locator('[data-journey-ready]').count(),0);
  assert.equal(await broken.evaluate(()=>localStorage.getItem('hdc-journey-state-v1')),record);
  await broken.close();
  corrupt=false;
  const fresh=await context.newPage();
  await fresh.goto(base+'fresh/');
  assert.equal(await version(fresh),'fixture-old');
  await inject(fresh,journeyHtml);
  await fresh.locator('[data-journey-ready]').waitFor({state:'attached'});
  assert.equal(await fresh.evaluate(()=>globalThis.__oldJourneyFixture),undefined);
  assert.ok(await fresh.evaluate(dir=>[...document.scripts].some(s=>s.src.includes(dir+'/abp-journeys.js')&&s.integrity.startsWith('sha256-')),currentDir));
  // New markup on a still-open old tab: do not bind old mutable controls.
  await inject(oldTab,journeyHtml);
  await oldTab.locator('[data-practice-version-notice]').waitFor();
  assert.equal(await oldTab.locator('[data-journey-ready]').count(),0);
  // Invalid new release cannot activate.
  phase='current';corrupt=true;
  await oldTab.evaluate(async()=>{
    const r=await navigator.serviceWorker.getRegistration();
    await r.update();
    if(r.installing)await new Promise(resolve=>{
      const w=r.installing; if(!w||['redundant','activated'].includes(w.state))return resolve();
      w.addEventListener('statechange',()=>{if(['redundant','activated'].includes(w.state))resolve();});
      setTimeout(resolve,5000);
    });
  });
  await oldTab.waitForFunction(async()=>!(await navigator.serviceWorker.getRegistration()).installing);
  assert.equal(await version(oldTab),'fixture-old');
  corrupt=false;
  for(let attempt=0;attempt<3&&await version(oldTab)!=='fixture-current';attempt++){
    await oldTab.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update();});
    try{await waitVersion(oldTab,'fixture-current');}catch(error){if(attempt===2)throw error;}
  }
  assert.equal(await version(oldTab),'fixture-current');
  const missing=await browser.newContext({serviceWorkers:'block'});
  await missing.route('**/'+currentDir+'/abp-local-state.js',route=>route.fulfill({contentType:'text/javascript',body:'/* integrity mismatch */'}));
  const missingPage=await missing.newPage();
  await missingPage.goto(base+'fresh/');
  await inject(missingPage,journeyHtml);
  await missingPage.locator('[data-practice-version-notice]').waitFor();
  assert.equal(await missingPage.locator('[data-journey-ready]').count(),0);
  await missing.close();
  await context.setOffline(true); online=false;
  // Active account scripts, like graph assets, must remain exact even when
  // this synthetic graph upgrade has no account session and no network.
  for(const [path,integrity] of Object.entries(accounts)){
    const actual=await oldTab.evaluate(async path=>{
      const response=await fetch(new URL('/devotional/'+path,location.origin));
      if(!response.ok)throw Error('Offline immutable account asset unavailable');
      const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',await response.arrayBuffer()));
      return 'sha256-'+btoa(String.fromCharCode(...digest));
    },path);
    assert.equal(actual,integrity,'exact offline account asset after graph upgrade');
  }
  // Old exact graph retained after activate, and its own old markup works.
  await inject(oldTab,oldHtml);
  await oldTab.locator('[data-journey-ready]').waitFor({state:'attached'});
  assert.equal(await oldTab.evaluate(()=>globalThis.__oldJourneyFixture),true);
  assert.equal(await oldTab.evaluate(()=>localStorage.getItem('hdc-journey-state-v1')),record);
  assert.equal(await fresh.evaluate(()=>localStorage.getItem('hdc-journey-state-v1')),record);
  console.log('PASS current graph under legacy and previous qualified controllers, mismatched instant markup held safely, corrupted release rejected, missing state fails visibly, prior exact graph offline after activation, synthetic journal preserved.');
} finally {await browser.close(); await new Promise(r=>server.close(r));}

