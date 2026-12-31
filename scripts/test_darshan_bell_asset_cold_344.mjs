/* Exact request attribution only: unchanged signed live baseline versus qualified bell overlay. No release. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {resolve,extname,sep} from 'node:path';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
const stableModule=process.env.HDC_SEASON_WORKER_PLAYWRIGHT,stableBrowsers=process.env.HDC_SEASON_WORKER_BROWSERS;
assert(stableModule&&stableBrowsers&&process.env.HDC_SEASON_WORKER_BROWSER_VERSION==='161.0.8219.4');
process.env.PLAYWRIGHT_BROWSERS_PATH=stableBrowsers;
const {chromium}=createRequire(import.meta.url)(stableModule);
const [baselineDir,candidateFile,assetDir]=process.argv.slice(2);
assert(baselineDir&&candidateFile&&assetDir);
const out=resolve('work/darshan-bell-344-asset-cold');mkdirSync(out,{recursive:true});
const prefix='/devotional/',media=/\.(?:mp3|wav|mp4|ogg|oga|opus|aac|flac|webm|vtt|srt|m4a|m4v|m4b|m3u8|mpd|mid|midi|aif|aiff|au|alac|avi|mov|mpeg|mpg|mkv|wma|wmv|ts|flv|3gp|3g2|m2ts|m4p|caf|amr|ape|wve|ra|rm|ogv|ogx|mka|m2v)(?:$|[?#])/i,types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.wasm':'application/wasm','.xml':'text/xml'};
const mediaHeaders=h=>/\b(?:audio|video)\//i.test(String(h.accept||''))||/\bapplication\/(?:ogg|vnd\.apple\.mpegurl|x-mpegurl|dash\+xml)\b/i.test(String(h.accept||''))||/^(?:audio|video|track)$/i.test(String(h['sec-fetch-dest']||''));
const sha=b=>createHash('sha256').update(b).digest('hex');
const blob=b=>createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');
const roots=[resolve(baselineDir),resolve(baselineDir)];
const specs=[["bell-clean-403057985705dcc0.png",29783,"b4d1d873e4edc6626cd0845fc5cedc554f1de724608928611a247474875abe58",58,0,131,272,"403057985705dcc0d97e1e4b20a450b3c73d68c72954db785514d1a35392dcd5"],["bell-clean-dfc8c0e5cd0fcd81.png",17600,"9d92abe06c9a196229df0d0b4b3749b79630bf0c8b516a72ac05390bec495097",8,0,98,327,"dfc8c0e5cd0fcd814c2faedbb757b7e57e4b4d55469bc16cd084d045f0dcb206"],["bell-clean-625f22b3a62266ef.png",27666,"1b1c04384088ec627c26504613c73d7bfb83f89cc9b84cf96b6d252e3c25567b",965,0,130,228,"625f22b3a62266ef1fe512f06554eb9ce77bb301c6bba6181650c4f3db56c057"],["bell-clean-d0c895b8adf63c14.png",31677,"2514784bd25f6e0e0bc9cacb3fce0018635285aa567dcf7d9d1ce4e594e1ace9",912,0,107,324,"d0c895b8adf63c14a15e84927c3e44481520d31d5594223a8c23f3a253226d57"]];
const assets=new Map(specs.map((x,i)=>{const b=readFileSync(resolve(assetDir,"patch-"+(i+1)+".png"));assert.equal(b.length,x[1]);assert.equal(sha(b),x[2]);return ["assets/living-light/"+x[0],b];}));

const candidateJS=readFileSync(resolve(candidateFile));assert.equal(blob(candidateJS),'4b2284c659575b9d8ceb5e665ed2e117a697bf53');
const pins=['d52b6de7b367d319cbe24cf46c94b0d9d7330bd8','d52b6de7b367d319cbe24cf46c94b0d9d7330bd8'];
for(let i=0;i<roots.length;i++){
 assert.equal(blob(readFileSync(resolve(roots[i],'javascripts/living-light-ritual.js'))),pins[i]);
 assert.equal(sha(readFileSync(resolve(roots[i],'assets/living-light/c143acafc1a27244.webp'))),'c143acafc1a27244d250099c7110f4051e8befd884ddf9c322bcda1bc163f574');
}
const baselineJS=readFileSync(resolve(roots[0],"javascripts/living-light-ritual.js"),"utf8");
const candidateText=candidateJS.toString("utf8");
function span(text,start,end){
 assert.equal(text.split(start).length,2);assert.equal(text.split(end).length,2);
 const a=text.indexOf(start),b=text.indexOf(end,a);assert(b>a);return text.slice(a,b);
}
let restored=candidateText;
for(const [candidateStart,oldStart,end] of [
 ["ring.onclick=()=>{","ring.onclick=()=>{","/* Animate the four original source silhouettes"],
 ["// Prepare exact detached patches only","let cleanPlates;","// Every existing strike"],
 ["function ringOriginalBell(clock=null){","function ringOriginalBell(clock=null){"," const started=performance.now();"]
])restored=restored.replace(span(restored,candidateStart,end),span(baselineJS,oldStart,end));
assert.equal(restored.split("syncBellPreparation();\n\nconst bigger=").length,2);
restored=restored.replace("syncBellPreparation();\n\nconst bigger=","\nconst bigger=");
restored=restored.replace('if(t>=bellSwaySeconds||bellVisualStill()||document.hidden||currentRoom!=="darshan"){stopOriginalBell();if(bellVisualStill()){if(reduce.matches||bellRouteMotion?.matches)applyMotion();syncBellPreparation();}return;}','if(t>=bellSwaySeconds||root.hasAttribute("data-still")||document.hidden||currentRoom!=="darshan"){stopOriginalBell();return;}');
assert.equal(restored,baselineJS,"Only explicit bell control/readiness/media spans changed");
const glArgs=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"];
const network=[[],[]],socketCounts=[{},{}],denied=[[],[]],traces=[[],[]],phase=['online','online'];
const socketNames=new Set(['baseline-online','baseline-offline-before','baseline-offline-after','candidate-online','candidate-offline-before','candidate-offline-after']);
function decodePath(value){let path=value;for(let i=0;i<3;i++){const next=decodeURIComponent(path);if(next===path)return path;path=next;}if(/%[0-9a-f]{2}/i.test(path))throw Error('Nested encoded path');return path;}
const servers=await Promise.all(roots.map(async (root,index)=>{
 const s=createServer((req,res)=>{let witness=null;try{
 const u=new URL(req.url,'http://localhost'),path=decodePath(u.pathname);if(req.method!=='GET'||!path.startsWith(prefix)||path.includes('\\')||req.headers.host!=='127.0.0.1:'+s.address().port||media.test(path)||mediaHeaders(req.headers)){denied[index].push('invalid/media');return res.writeHead(404).end();}
 if(path===prefix+'__bell_socket_probe'){const phase=u.searchParams.get('phase');assert(socketNames.has(phase)&&u.searchParams.size===1);socketCounts[index][phase]=(socketCounts[index][phase]||0)+1;return res.writeHead(200,{'Cache-Control':'no-store','Content-Type':'text/plain'}).end('synthetic-noncached');}
 const key=path.slice(prefix.length);network[index].push(key);const file=resolve(root,!key||key.endsWith('/')?key+'index.html':key);
 witness={path:key,phase:phase[index],queryPresent:!!u.search,fetchDest:req.headers['sec-fetch-dest']||null,serviceWorker:req.headers['service-worker']||null,method:req.method,started:Date.now(),status:null,bytes:0,sha:null,finished:false,closed:false};traces[index].push(witness);res.once('finish',()=>{witness.finished=true;witness.status=res.statusCode;witness.finishedAt=Date.now();});res.once('close',()=>{witness.closed=true;witness.status=res.statusCode;});
 assert(file.startsWith(root+sep));const bytes=index===1&&assets.has(key)?assets.get(key):index===1&&key==='javascripts/living-light-ritual.js'?candidateJS:readFileSync(file);
 witness.bytes=bytes.length;witness.sha=sha(bytes);res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':assets.has(key)?'public, max-age=31536000, immutable':'no-store'}).end(bytes);
 }catch{res.writeHead(404).end()}});
 await new Promise(r=>s.listen(0,'127.0.0.1',r));return s;
}));
const bases=servers.map(s=>'http://127.0.0.1:'+s.address().port+prefix);

let browser;
const evidence=[];
async function record(tag,result){const row={tag,result};evidence.push(row);console.log("OFFLINE_ATTRIBUTION",tag,JSON.stringify(result));writeFileSync(resolve(out,"receipt.json"),JSON.stringify(evidence,null,2));}
async function profile(index){
 const label=index===0?"baseline":"candidate",ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,locale:"en-IN",reducedMotion:"no-preference",timezoneId:"Asia/Kolkata",serviceWorkers:"allow"});
 const errors=[],blocked=[],observed=[];
 try{
  ctx.on("request",req=>{const u=new URL(req.url());if(!req.url().startsWith(bases[index])||req.resourceType()==="media"||media.test(decodePath(u.pathname))||mediaHeaders(req.headers())||req.method()!=="GET")blocked.push({type:req.resourceType(),external:!req.url().startsWith(bases[index])});});
  ctx.on("response",r=>{const u=new URL(r.url());if(r.url().startsWith(bases[index])&&phase[index]!=="online")observed.push({path:u.pathname.slice(prefix.length),status:r.status(),fromWorker:r.fromServiceWorker(),phase:phase[index]});});
  await ctx.addInitScript(()=>{localStorage.setItem("abp-language","en");localStorage.setItem("dhc-ritual-audio","muted");});
  const p=await ctx.newPage();p.on("pageerror",e=>errors.push(String(e.message)));
  await p.goto(bases[index],{waitUntil:"domcontentloaded"});
  await p.waitForFunction(()=>document.documentElement.dataset.roomActive!==undefined&&currentRoom==="welcome");
  await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));await p.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:30000});
  const source=await p.evaluate(async()=>{const r=await caches.match(new URL("javascripts/living-light-ritual.js",location.href).href);return r?Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await r.arrayBuffer())),x=>x.toString(16).padStart(2,"0")).join(""):null;});
  assert.equal(source,sha(index===0?Buffer.from(baselineJS):candidateJS));
  const proveSocket=async(name,online)=>{const prior=socketCounts[index][name]||0;await p.waitForFunction(expected=>navigator.onLine===expected,online,{timeout:10000});const result=await p.evaluate(async url=>{try{const response=await fetch(url,{cache:"no-store"});return {status:response.status,text:await response.text()};}catch(e){return {rejected:e.name};}},bases[index]+"__bell_socket_probe?phase="+name);if(online){assert.deepEqual(result,{status:200,text:"synthetic-noncached"});assert.equal(socketCounts[index][name],prior+1);}else{assert.deepEqual(result,{rejected:"TypeError"});assert.equal(socketCounts[index][name]||0,prior);}await record("socket-"+name,{result,delivered:(socketCounts[index][name]||0)-prior});};
  await p.waitForFunction(()=>!document.documentElement.hasAttribute("data-living-arrival"));
  await proveSocket(label+"-online",true);
  phase[index]="offline-transition";await ctx.setOffline(true);await proveSocket(label+"-offline-before",false);
  phase[index]="offline-reload";const offline=await p.reload({waitUntil:"domcontentloaded"});assert(offline?.ok()&&offline.fromServiceWorker());await p.waitForFunction(()=>currentRoom==="welcome"&&!!navigator.serviceWorker.controller,{},{timeout:15000});await proveSocket(label+"-offline-after",false);
  phase[index]="offline-darshan";await p.locator('.tabs a[href="#darshan"]').click();await p.waitForFunction(()=>currentRoom==="darshan");
  await p.locator("#shrine-plate").evaluate(e=>e.decode());await p.locator("#temple-bell").waitFor({state:"visible"});
  if(index===1)await p.waitForFunction(()=>bellReady()&&!ring.disabled,{},{timeout:15000});
  assert.equal(await p.locator("#sound").getAttribute("aria-pressed"),"false");
  phase[index]="offline-strike";await p.locator("#temple-bell").click({timeout:15000});
  // Do not repeat visual/timing/native pixel/cache gates; this click only
  // reproduces the authenticated request lifecycle for attribution.
  await p.waitForFunction(()=>bellCanvas.hasAttribute("data-swing"),{},{timeout:10000});
  await p.waitForFunction(()=>!bellCanvas.hasAttribute("data-swing"),{},{timeout:15000});
  await p.waitForTimeout(250);assert.equal(await p.evaluate(()=>navigator.onLine),false);
  const trace=traces[index].filter(x=>x.phase!=="online");await record(label,{source,trace,observed,denied:denied[index],blocked,errors});
  assert.deepEqual(denied[index],[]);assert.deepEqual(blocked,[]);assert.deepEqual(errors,[]);
  return trace.map(({path,phase,queryPresent,fetchDest,serviceWorker,method,status,bytes,sha,finished,closed})=>({path,phase,queryPresent,fetchDest,serviceWorker,method,status,bytes,sha,finished,closed}));
 }finally{phase[index]="online";await ctx.setOffline(false);await ctx.close();}
}
try{
 browser=await chromium.launch({proxy:{server:"http://127.0.0.1:1",bypass:"127.0.0.1"},args:glArgs});assert.equal(browser.version(),"161.0.8219.4");
 const old=await profile(0),candidate=await profile(1);
 const compare=x=>x.map(({phase,...rest})=>rest);
 const exact=JSON.stringify(compare(old))===JSON.stringify(compare(candidate));
 await record("comparison",{baseline:old,candidate,exactMatchedRequests:exact,baselineZero:old.length===0,candidateZero:candidate.length===0,diagnosticOnly:true,releaseQualified:false});
 assert(exact,"Offline actual request/response path and bytes differ from existing signed baseline");
}finally{if(browser)await browser.close();await Promise.all(servers.map(s=>new Promise(r=>s.close(r))));}
