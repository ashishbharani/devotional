// Diagnostic for #129/#146, using the actual generated Pages worker and
// two mutually incompatible marker overlays; never visits production.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile, stat} from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const prefix='/devotional/', site=path.resolve('site');
const worker=await readFile(path.join(site,'sw.js'),'utf8');
const versionB=/const VERSION = "([^"]+)";/.exec(worker)?.[1];
assert.ok(versionB,'release worker must declare a generated version');
const versionA='qa-incompatible-shell-a';
let stage='A';
const prototype=process.argv.includes('--prototype-reader-pin');
const pinSource=prototype?await readFile(new URL('./pwa_release_pin_prototype.js',import.meta.url),'utf8'):'';
const css='stylesheets/practice.css', logic='assets/panchang/panchang-app.mjs';
const types={html:'text/html',json:'application/json',mjs:'text/javascript',js:'text/javascript',
  css:'text/css',wasm:'application/wasm',xml:'application/xml',webmanifest:'application/manifest+json',
  webp:'image/webp',png:'image/png',svg:'image/svg+xml',woff2:'font/woff2'};
const server=createServer(async(req,res)=>{
  try{
    const pathname=new URL(req.url,'http://localhost').pathname;
    assert.ok(pathname.startsWith(prefix));
    let relative=decodeURIComponent(pathname.slice(prefix.length));
    let file=path.resolve(site,relative);
    assert.ok(file===site||file.startsWith(site+path.sep));
    if((await stat(file)).isDirectory()){file=path.join(file,'index.html');relative=path.relative(site,file);}
    let body=await readFile(file);
    if(relative==='sw.js'){
      const selected={A:versionA,B:versionB,C:'qa-incompatible-shell-c'}[stage];
      body=worker.replace(`const VERSION = "${versionB}";`,`const VERSION = "${selected}";`);
      if(prototype)body=`const qaRelease=${JSON.stringify(stage)};\n${pinSource}\n${body}`;
    }
    if(relative===css||relative===logic)body=Buffer.concat([body,Buffer.from(`\n/* qa-shell-contract:${stage} */\n`)]);
    if(relative==='reader/index.html'||relative==='panchang/index.html'){
      body=body.toString().replace('</head>',`<meta name="qa-shell-contract" content="${stage}"></head>`);
    }
    const kind=types[path.extname(file).slice(1)]||'application/octet-stream';
    res.writeHead(200,{'Content-Type':kind,'Cache-Control':'no-store','X-QA-Release':stage}).end(body);
  }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}${prefix}`;
const browser=await chromium.launch(), report={};
try{
  const ctx=await browser.newContext({serviceWorkers:'allow'});
  await ctx.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
  const old=await ctx.newPage(), calculator=await ctx.newPage();
  const meta=page=>page.locator('meta[name="qa-shell-contract"]').getAttribute('content');
  const controlled=page=>page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
  const markers=page=>page.evaluate(async names=>Promise.all(names.map(async name=>{
    const r=await fetch(new URL(name, new URL('/devotional/',location.origin)));
    if(!r.ok)throw new Error(`Fixture request failed: ${name} ${r.status}`);
    return /qa-shell-contract:([ABC])/.exec(await r.text())?.[1];
  })),[css,logic]);
  await old.goto(base+'reader/');
  await controlled(old);
  await old.reload();
  assert.equal(await meta(old),'A');
  assert.deepEqual(await markers(old),['A','A']);
  await calculator.goto(base+'panchang/');
  await controlled(calculator);
  assert.equal(await meta(calculator),'A');
  const oldOrigin=await old.evaluate(()=>performance.timeOrigin);
  const calculatorOrigin=await calculator.evaluate(()=>performance.timeOrigin);
  await old.evaluate(()=>sessionStorage.setItem('qa-unsaved-sentinel','fixture only'));
  const activate=async()=>{
    await old.evaluate(async()=>{
      const reg=await navigator.serviceWorker.getRegistration();
      const activation=new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
      await reg.update();
      await activation;
    });
  };
  stage='B';
  await activate();
  await old.waitForFunction(async version=>(await caches.keys()).includes('udhc-shell-'+version),versionB);
  assert.equal(await meta(old),'A','old Reader document must remain available before explicit reload');
  assert.equal(await old.evaluate(()=>performance.timeOrigin),oldOrigin,'old Reader document did not reload');
  assert.equal(await old.evaluate(()=>sessionStorage.getItem('qa-unsaved-sentinel')),'fixture only');
  const cdp=await ctx.newCDPSession(old);
  await cdp.send('ServiceWorker.enable');
  await cdp.send('ServiceWorker.stopAllWorkers');
  const after=await markers(old);
  const cacheNames=await old.evaluate(()=>caches.keys());
  const fresh=await ctx.newPage();
  await fresh.goto(base+'reader/');
  assert.equal(await meta(fresh),'B');
  assert.deepEqual(await markers(fresh),['B','B'],'fresh Consumer receives only B dependencies');
  report.afterWorkerRestart={oldDocument:await meta(old),criticalAssetVersions:after,
    oldCacheRetained:cacheNames.includes('udhc-shell-'+versionA)};
  if(process.argv.includes('--observe-existing-gap')){
    await calculator.waitForFunction(previous=>performance.timeOrigin!==previous,calculatorOrigin);
    assert.equal(await meta(calculator),'B','legacy protected calculation route was automatically reloaded');
    assert.deepEqual(after,['A','B'],'negative fixture shows A CSS mixed with B calculator assets after restart');
    // Cleanup can race a pending old-worker cache write. A cache name is not
    // proof that both old assets survived, nor a precondition for the mixed
    // versions demonstrated above. Record its actual contents for diagnosis.
    report.afterWorkerRestart.oldShellContents=await old.evaluate(async ({name,parts,prefix})=>{
      const result={};
      for(const part of parts){
        const hit=await caches.match(new URL(part,new URL(prefix,location.origin)),{cacheName:name});
        result[part]=hit?(/qa-shell-contract:([ABC])/.exec(await hit.text())?.[1]??'unmarked'):null;
      }
      return result;
    },{name:'udhc-shell-'+versionA,parts:[css,logic],prefix});
    report.scope='Intentional negative observation of current worker, not a passing compatibility gate.';
  }else if(prototype){
    assert.deepEqual(after,['A','A'],'prototype keeps both A assets across worker restart');
    assert.ok(cacheNames.includes('qa-release-shell-A'));
    assert.ok(cacheNames.includes('qa-release-shell-B'));
    await calculator.waitForFunction(previous=>performance.timeOrigin!==previous,calculatorOrigin);
    assert.equal(await meta(calculator),'B','legacy protected calculator safeguard remains unchanged');
    stage='C';
    await activate();
    // controllerchange can arrive from the generated worker's clients.claim()
    // while the separate prototype activation cleanup is still running.
    await old.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated');
    const retainedAfterActivation=(await old.evaluate(()=>caches.keys()))
      .filter(k=>k.startsWith('qa-release-shell-')).sort();
    assert.deepEqual(retainedAfterActivation,['qa-release-shell-B','qa-release-shell-C'],
      'completed C activation must evict A before testing restart');
    await cdp.send('ServiceWorker.stopAllWorkers');
    const denial=await old.evaluate(async name=>{
      const response=await fetch(new URL(name,new URL('/devotional/',location.origin)));
      return {status:response.status,
        marker:/qa-shell-contract:([ABC])/.exec(await response.text())?.[1]??null,
        controller:navigator.serviceWorker.controller?.state,
        retained:(await caches.keys()).filter(k=>k.startsWith('qa-release-shell-')).sort()};
    },logic);
    const denied=denial.status;
    assert.equal(denied,409,`evicted A clients fail closed instead of consuming C: ${JSON.stringify(denial)}`);
    assert.deepEqual(await markers(fresh),['B','B'],'B retains its matching deps during the C rollout');
    const latest=await ctx.newPage();
    await latest.goto(base+'reader/');
    assert.equal(await meta(latest),'C');
    assert.deepEqual(await markers(latest),['C','C']);
    assert.deepEqual((await old.evaluate(()=>caches.keys())).filter(k=>k.startsWith('qa-release-shell-')).sort(),
      ['qa-release-shell-B','qa-release-shell-C'],'retention is capped at current and previous');
    report.prototype={AAssetsAfterBRestart:after, evictedAStatusAfterC:denied, BAssetsAfterC:await markers(fresh),
      scope:'Fixture-only Reader two-path pin. Protected calculator still follows the deployed migration.'};
  }else{
    assert.deepEqual(after,['A','A'],'open A document must retain A critical dependencies even after worker restart');
    assert.equal(report.afterWorkerRestart.oldCacheRetained,true,'protected A cache must remain while A tab is open');
    assert.equal(await meta(calculator),'A','protected open tab must not be forcibly reloaded once the compatible migration ships');
    assert.equal(await calculator.evaluate(()=>performance.timeOrigin),calculatorOrigin);
  }
  console.log(JSON.stringify(report));
}finally{
  await browser.close();
  server.close();
}
