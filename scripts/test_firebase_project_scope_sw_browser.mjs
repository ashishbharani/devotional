/* Actual same-origin service worker template and exact old/new favourites binaries.
 * Synthetic project transport; no Firebase SDK, account, credentials, production
 * config or external data. Versioned fixture paths deliberately prevent an old
 * binary from seeing another project's config during update or rollback. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {createServer} from "node:http";
import {chromium} from "playwright";
const oldScript=await readFile(new URL("./fixtures/abp-favourites-legacy-5aaec611.js",import.meta.url));
const newScript=await readFile(new URL("../docs/javascripts/abp-favourites.js",import.meta.url));
const template=await readFile(new URL("../hooks/sw.template.js",import.meta.url),"utf8");
const blob=b=>createHash("sha1").update("blob "+Buffer.byteLength(b)+"\0").update(b).digest("hex");
assert.equal(blob(oldScript),"d8582ed93b471d9e4b15dea998d2f3a96200843a");
assert.equal(blob(template),"55c69f678669b3521dcbbfd1485535918af1493d");
const project={old:"udhc-devotional",next:"divine-hindu-cosmos"};
const hint={old:"udhc-last-favourite-scope",next:"udhc-last-favourite-scope:v2:divine-hindu-cosmos"};
const fixture=(mode)=>`(() => {
const projectId=${JSON.stringify(project[mode])},accountScopeKey=${JSON.stringify(hint[mode])};
window.fixtureProject=projectId;
window.abpSiteRoot=new URL("../",document.currentScript.src);
window.mockCalls=[];
window.make=id=>({id,title:"Synthetic "+id,category:"Test",group:"Fixture",language:"English",form:"Prayer",tier:"T2",location:"categories/fixture/example/#prayer",youtube:"",savedAt:Date.now()});
let observe,uid=null;
window.abpFirebase={projectId,accountScopeKey,observe:fn=>{observe=fn;fn({projectId,ready:true,user:null});},
readFavourites:async(id,current,expected)=>{if(expected!==undefined&&expected!==projectId)throw Error("wrong synthetic project");mockCalls.push(["read",projectId,id]);return JSON.parse(localStorage.getItem("fixture-remote:"+projectId+":"+id)||"[]");},
writeFavourites:async(id,ops,current,expected)=>{if(expected!==undefined&&expected!==projectId)throw Error("wrong synthetic project");mockCalls.push(["write",projectId,id,ops.map(o=>o.id)]);const key="fixture-remote:"+projectId+":"+id,records=new Map(JSON.parse(localStorage.getItem(key)||"[]").map(x=>[x.id,x]));for(const op of ops)op.action==="delete"?records.delete(op.id):records.set(op.id,op.record);localStorage.setItem(key,JSON.stringify([...records.values()]));}};
window.setUser=id=>{uid=id;observe({projectId,ready:true,user:id?{uid:id}:null});};
window.localDB=()=>new Promise((resolve,reject)=>{const r=indexedDB.open("udhc-favourites");r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
window.inspectScope=async scope=>{const d=await localDB();return new Promise((resolve,reject)=>{const tx=d.transaction(["favourites","pending"]);const a=tx.objectStore("favourites").index("scope").getAll(scope),b=tx.objectStore("pending").index("scope").getAll(scope);tx.oncomplete=()=>{d.close();resolve({records:a.result,pending:b.result})};tx.onerror=reject;});};
})();`;
const pages={};
for(const mode of ["old","next"]){
 const config="javascripts/fixture-"+mode+"-config.js",app="javascripts/fixture-"+mode+"-favourites.js";
 const html=`<!doctype html><html lang="en"><meta charset="utf-8"><body><div id="abp-favourites-page"><input id="abp-favourites-search">
 <select id="abp-favourites-category"></select><select id="abp-favourites-language"></select><select id="abp-favourites-form"></select>
 <ul id="abp-favourites-list"></ul><p id="abp-favourites-status"></p><p id="abp-favourites-empty" hidden></p></div>
 <div id="catalogue"></div><script src="../${config}"></script><script src="../${app}"></script>
 <script>navigator.serviceWorker.register("../sw.js").catch(e=>window.workerError=String(e));</script></body></html>`;
 const cfg=fixture(mode),js=mode==="old"?oldScript:newScript;
 const shell=["favourites/","offline/",config,app];
 const ver=createHash("sha256").update(template).update(html).update(cfg).update(js).update(JSON.stringify(shell)).digest("hex").slice(0,12);
 const worker=template.replace("__UDHC_VERSION__",ver).replace("__UDHC_SHELL__",JSON.stringify(shell)).replace("__HDC_PRACTICE_GRAPH__","{}").replace("__UDHC_READER_BOOKS__","[]");
 pages[mode]={html,cfg,js,config,app,ver,worker};
}
assert.notEqual(pages.old.ver,pages.next.ver);
let mode="old",unexpected=[];
const server=createServer((req,res)=>{
 const path=new URL(req.url,"http://localhost").pathname;
 let body,mime="text/html; charset=utf-8";
 if(path==="/devotional/favourites/")body=pages[mode].html;
 else if(path==="/devotional/offline/")body="<h1>Offline fixture</h1>";
 else if(path==="/devotional/sw.js"){body=pages[mode].worker;mime="text/javascript";}
 else for(const release of Object.values(pages)){
  if(path==="/devotional/"+release.config){body=release.cfg;mime="text/javascript";break;}
  if(path==="/devotional/"+release.app){body=release.js;mime="text/javascript";break;}
 }
 if(body===undefined)return res.writeHead(404).end();
 res.writeHead(200,{"Content-Type":mime,"Cache-Control":"no-store"}).end(body);
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port+"/devotional/";
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
const context=await browser.newContext({serviceWorkers:"allow",viewport:{width:390,height:844}});
await context.route("**/*",r=>r.request().url().startsWith(base)?r.continue():(unexpected.push(r.request().url()),r.abort()));
const page=await context.newPage();const errors=[];page.on("pageerror",e=>errors.push(String(e)));
const ids=expected=>page.waitForFunction(async expected=>JSON.stringify((await abpFavourites.savedWorks())?.map(x=>x.id).sort())===JSON.stringify(expected),expected);
const user=id=>page.evaluate(id=>setUser(id),id);
const click=async id=>{await page.evaluate(id=>{let d=document.querySelector("#catalogue");d.innerHTML=abpFavourites.buttonHTML(make(id));abpFavourites.paintButtons(d)},id);await page.locator("#catalogue button").click();};
const waitWorker=async version=>{
 await page.waitForFunction(async version=>{
  const registration=await navigator.serviceWorker.getRegistration(),worker=navigator.serviceWorker.controller;if(!worker||!registration||registration.installing||registration.waiting||worker.state!=="activated")return false;
  const actual=await new Promise(resolve=>{const channel=new MessageChannel();const timer=setTimeout(()=>{channel.port1.close();resolve(null)},200);channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data?.version)};worker.postMessage({type:"hdc-reader-version"},[channel.port2]);});
  const names=await caches.keys();return actual===version&&names.includes("udhc-shell-"+version)&&names.every(x=>!x.startsWith("udhc-")||x==="udhc-shell-"+version||x==="udhc-runtime-"+version);
 },version,{timeout:90000});
};
const cachedHash=(path,version)=>page.evaluate(async({path,version})=>{const cache=await caches.open("udhc-shell-"+version),r=await cache.match(new URL(path,new URL("../",location.href)));if(!r)return null;const bytes=await r.arrayBuffer();return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");},{path,version});
const sha=b=>createHash("sha256").update(b).digest("hex");
async function upgrade(target){
 mode=target;await context.setOffline(false);
 await page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update()});
 await waitWorker(pages[target].ver);
 await page.reload({waitUntil:"load"});await page.waitForFunction(p=>window.fixtureProject===p&&window.abpFavourites,project[target]);
 assert.equal(await cachedHash(pages[target].config,pages[target].ver),sha(pages[target].cfg));
 assert.equal(await cachedHash(pages[target].app,pages[target].ver),sha(pages[target].js));
 const other=target==="old"?"next":"old";
 assert.equal(await page.locator(`script[src="../${pages[target].config}"]`).count(),1);
 assert.equal(await page.locator(`script[src="../${pages[target].app}"]`).count(),1);
 assert.equal(await page.locator(`script[src="../${pages[other].config}"]`).count(),0);
 assert.equal(await page.locator(`script[src="../${pages[other].app}"]`).count(),0);
 // Stale page requests remain pinned to their original project/binary URLs.
 assert.equal(sha(await (await context.request.get(base+pages[other].config)).body()),sha(pages[other].cfg));
 assert.equal(sha(await (await context.request.get(base+pages[other].app)).body()),sha(pages[other].js));
}
try{
 await page.goto(base+"favourites/",{waitUntil:"load"});await waitWorker(pages.old.ver);
 await page.reload({waitUntil:"load"});await ids([]);
 await click("guest-shared");await ids(["guest-shared"]);
 await page.evaluate(async()=>{const d=await localDB();await new Promise((resolve,reject)=>{const tx=d.transaction(["favourites","pending"],"readwrite"),record=make("legacy-only");tx.objectStore("favourites").put({...record,key:"A:legacy-only",scope:"A"});tx.objectStore("pending").put({id:"legacy-only",record,action:"set",revision:"legacy-rev",key:"A:legacy-only",scope:"A"});tx.oncomplete=resolve;tx.onerror=reject;});d.close();});
 const oldSnapshot=await page.evaluate(()=>inspectScope("A"));
 await upgrade("next");await ids(["guest-shared"]);
 await user("A");await ids([]);
 assert.deepEqual(await page.evaluate(()=>mockCalls.filter(x=>x[0]==="write")),[]);
 await click("new-only");await ids(["new-only"]);
 const typed=["project-v2","divine-hindu-cosmos","A"];
 await page.waitForFunction(async scope=>(await inspectScope(scope)).pending.length===0,typed);
 assert.deepEqual(await page.evaluate(()=>inspectScope("A")),oldSnapshot);
 assert.deepEqual((await page.evaluate(scope=>inspectScope(scope),typed)).records.map(x=>x.key),[[...typed,"new-only"]]);
 // Old config URL stays old even while the new worker controls navigation.
 assert.equal(sha(await (await context.request.get(base+pages.old.config)).body()),sha(pages.old.cfg));
 await context.setOffline(true);await page.reload({waitUntil:"load"});await ids(["guest-shared"]);await user("A");await ids(["new-only"]);
 await upgrade("old");await ids(["guest-shared"]);
 await context.setOffline(true);await user("A");await ids(["legacy-only"]);
 assert.deepEqual(await page.evaluate(()=>inspectScope("A")),oldSnapshot);
 assert.deepEqual((await page.evaluate(scope=>inspectScope(scope),typed)).records.map(x=>x.id),["new-only"]);
 await user(null);await ids(["guest-shared"]);
 await context.setOffline(false);assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
 console.log("PASS actual service worker template, same-origin old->new->old fixture versions, exact shell bytes and old/new typed cache/outbox/guest retention",pages.old.ver,pages.next.ver);
}finally{await context.close();await browser.close();await new Promise(r=>server.close(r));}
