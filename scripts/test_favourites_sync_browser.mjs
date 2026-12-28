/* Exact application script, real Chromium/IndexedDB, isolated synthetic accounts.
 * No Firebase SDK/API, actual user credentials, or real records. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { chromium } from "playwright";

const script = await readFile(new URL("../docs/javascripts/abp-favourites.js", import.meta.url));
const legacyScript = await readFile(new URL("./fixtures/abp-favourites-legacy-5aaec611.js", import.meta.url));
assert.equal(createHash("sha1").update("blob "+legacyScript.length+"\0").update(legacyScript).digest("hex"),"d8582ed93b471d9e4b15dea998d2f3a96200843a");
const html = `<!doctype html><html lang="en"><body>
<div id="abp-favourites-page"><input id="abp-favourites-search" aria-label="search">
<select id="abp-favourites-category"></select><select id="abp-favourites-language"></select>
<select id="abp-favourites-form"></select><ul id="abp-favourites-list"></ul>
<p id="abp-favourites-status"></p><p id="abp-favourites-empty" hidden></p></div>
<div id="catalogue"></div><script>
window.abpSiteRoot = new URL(location.href);
window.make = id => ({id,title:"Synthetic "+id,category:"Test",group:"Fixture",language:"English",form:"Prayer",tier:"T2",location:"test/",youtube:"https://example.test/",savedAt:Date.now()});
window.reads=[]; window.writes=[]; window.remote={A:[],B:[]}; window.holdRead=false; window.holdWrite=false; window.rejectWrite=false; let online=true;
Object.defineProperty(navigator,"onLine",{configurable:true,get:()=>online});
window.setOnline=value=>{online=value;if(value)dispatchEvent(new Event("online"));};
window.fixtureProject=location.pathname.startsWith("/new-project/")?"divine-hindu-cosmos":"udhc-devotional";
window.legacyBinary=location.pathname.startsWith("/old-binary/");
window.abpFirebase={
 projectId:fixtureProject,
 observe:fn=>{window.publish=state=>fn({...state,projectId:fixtureProject});window.publish({ready:true,user:null});},
 accountScopeKey:fixtureProject==="udhc-devotional"?"syn-scope":"syn-scope:v2:"+fixtureProject,
 readFavourites: (uid,current,project) => new Promise((resolve,reject)=>{
   if(project!==fixtureProject && !(legacyBinary && project===undefined)){reject(Error("fixture wrong project"));return;}
   const row={uid,completed:false,resolve:values=>{row.completed=true;resolve(values);},reject:()=>{row.completed=true;reject(Error("mock read failure"));}};
   reads.push(row);
   if(!holdRead)row.resolve(remote[uid]||[]);
 }),
 writeFavourites:(uid,ops,current,project)=>new Promise((resolve,reject)=>{
   if(project!==fixtureProject && !(legacyBinary && project===undefined)){reject(Error("fixture wrong project"));return;}
   const row={uid,ops:structuredClone(ops),completed:false,resolve:()=>{
     const values=new Map((remote[uid]||[]).map(x=>[x.id,x]));
     ops.forEach(x=>x.action==="delete"?values.delete(x.id):values.set(x.id,x.record));
     remote[uid]=[...values.values()];row.completed=true;resolve();
   },reject:()=>{row.completed=true;reject(Error("mock write failure"));}};
   writes.push(row);
   if(rejectWrite) row.reject();else if(!holdWrite) row.resolve();
 })
};
window.db=()=>new Promise((resolve,reject)=>{const o=indexedDB.open("udhc-favourites");o.onsuccess=()=>resolve(o.result);o.onerror=()=>reject(o.error);});
window.pending = async owner=>{const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction("pending"),request=tx.objectStore("pending").index("scope").getAll(owner);tx.oncomplete=()=>{d.close();resolve(request.result);};tx.onerror=()=>reject(tx.error);});};
window.seedLegacy=async(ids)=>{const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction(["favourites","pending"],"readwrite");ids.forEach(id=>{const record=make(id), key="A:"+id;tx.objectStore("favourites").put({...record,scope:"A",key});tx.objectStore("pending").put({id,action:"set",record,scope:"A",key});});tx.oncomplete=()=>{d.close();resolve();};tx.onerror=()=>reject(tx.error);});};
window.setUser=id=>publish({ready:true,user:id?{uid:id}:null});
</script><script src="/test.js"></script></body></html>`;
const server = createServer((req,res) => {
  const js = req.url === "/test.js" || req.url === "/legacy-test.js";
  res.writeHead(200,{"Content-Type":js?"text/javascript; charset=utf-8":"text/html; charset=utf-8"});
  res.end(js?(req.url==="/legacy-test.js"?legacyScript:script):req.url.startsWith("/old-binary/")?html.replace("/test.js","/legacy-test.js"):html);
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const url="http://127.0.0.1:"+server.address().port+"/";
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined,args:["--no-sandbox"]});
const contexts=[];
async function page(context, path="") {
  if(!context){context=await browser.newContext();contexts.push(context);}
  const p=await context.newPage();
  p.on("pageerror",error=>console.error("Fixture page error:",error.message));
  await p.route("**/*",r=>r.request().url().startsWith(url)?r.continue():r.abort());
  await p.goto(url+path);
  await p.waitForFunction(async()=>Array.isArray(await abpFavourites.savedWorks()));
  return p;
}
const pause=p=>p.waitForTimeout(100);
const wait=(p,fn,arg)=>p.waitForFunction(fn,arg,{timeout:7000});
const user=(p,id)=>p.evaluate(id=>setUser(id),id);
const ids=async p=>(await p.evaluate(()=>abpFavourites.savedWorks()))?.map(x=>x.id).sort();
const shown=async p=>p.locator("#abp-favourites-list a.abp-work-title").allTextContents();
async function expectIds(p,expected){
  await wait(p,async expected=>JSON.stringify((await abpFavourites.savedWorks())?.map(x=>x.id).sort())===JSON.stringify(expected),expected);
}
async function click(p,id){
  await p.evaluate(id=>{const d=document.querySelector("#catalogue");d.innerHTML=abpFavourites.buttonHTML(make(id));abpFavourites.paintButtons(d)},id);
  await p.locator("#catalogue button").click();
}
const writes=p=>p.evaluate(()=>writes.map(x=>({uid:x.uid,ops:x.ops.map(y=>[y.action,y.id])})));
const pending=(p,owner)=>p.evaluate(owner=>pending(owner),owner);
const waitWrite=(p,n)=>wait(p,n=>writes.length===n,n);
const waitRead=(p,n)=>wait(p,n=>reads.length===n,n);
try{
  // Guest and account state cannot cross a sign-out boundary or A -> B switch.
  {
    const p=await page();
    await click(p,"guest");await expectIds(p,["guest"]);assert.deepEqual(await writes(p),[]);
    await p.evaluate(()=>{holdRead=true;});await user(p,"A");await waitRead(p,1);
    await user(p,null);await expectIds(p,["guest"]);
    await p.evaluate(()=>reads[0].resolve([make("private-A")]));await pause(p);
    assert.deepEqual(await shown(p),["Synthetic guest"]);assert.deepEqual(await ids(p),["guest"]);assert.deepEqual(await writes(p),[]);
    await user(p,"A");await waitRead(p,2);
    await user(p,"B");await waitRead(p,3);
    await p.evaluate(()=>reads[2].resolve([make("private-B")]));await expectIds(p,["guest","private-B"]);
    await p.evaluate(()=>reads[1].resolve([make("private-A")]));await pause(p);
    assert.deepEqual((await shown(p)).sort(),["Synthetic guest","Synthetic private-B"]);
    assert.equal((await writes(p)).some(x=>x.uid==="A"),false);
    console.log("PASS delayed A result cannot repopulate guest or B scope");
  }
  // Server-confirmed deletion must win over the old local cache. A UID hint
  // without verified authentication must not expose the old private cache.
  {
    const p=await page();
    await p.evaluate(()=>remote.A=[make("deleted")]);await user(p,"A");await expectIds(p,["deleted"]);
    await user(p,null);await expectIds(p,[]);
    await p.evaluate(()=>{localStorage.setItem("syn-scope","A");publish({ready:true,user:null,error:Error("auth restoration failed")});});
    assert.deepEqual(await shown(p),[]);assert.deepEqual(await ids(p),[]);
    await p.evaluate(()=>remote.A=[]);await user(p,"A");await waitRead(p,2);await expectIds(p,[]);await pause(p);
    assert.deepEqual(await writes(p),[]);assert.deepEqual(await shown(p),[]);
    console.log("PASS cached deletion not uploaded; stale UID hint is not authentication");
  }
  // Delayed acknowledged writes must remove only the revision sent, including
  // same-ID replacement and a second added favourite.
  {
    const p=await page();
    await user(p,"A");await waitRead(p,1);await expectIds(p,[]);await pause(p);
    await p.evaluate(()=>holdWrite=true);
    await click(p,"X");await expectIds(p,["X"]);await waitWrite(p,1);
    await click(p,"X");await expectIds(p,[]);await click(p,"Y");await expectIds(p,["Y"]);
    assert.equal((await pending(p,"A")).length,2);
    await p.evaluate(()=>writes[0].resolve());await waitWrite(p,2);
    assert.deepEqual((await writes(p))[1].ops.sort(),[["delete","X"],["set","Y"]]);
    await p.evaluate(()=>writes[1].resolve());await wait(p,async()=>!(await pending("A")).length);
    assert.deepEqual(await ids(p),["Y"]);
    assert.deepEqual(await p.evaluate(()=>remote.A.map(x=>x.id)),["Y"]);
    console.log("PASS atomic outbox revisions retain later same-key and new-key edits");
  }
  // A in-flight completion after sign-out may acknowledge only its own
  // captured outbox revision. No further A write begins or B edit disappears.
  {
    const p=await page();
    await user(p,"A");await waitRead(p,1);await pause(p);await p.evaluate(()=>holdWrite=true);
    await click(p,"private-A");await expectIds(p,["private-A"]);await waitWrite(p,1);
    await click(p,"A-later");await expectIds(p,["A-later","private-A"]);
    await user(p,"B");await waitRead(p,2);await expectIds(p,[]);
    await click(p,"private-B");await expectIds(p,["private-B"]);await waitWrite(p,2);
    await p.evaluate(()=>writes[0].resolve());await pause(p);
    assert.equal((await pending(p,"A")).length,1);assert.equal((await pending(p,"B")).length,1);
    assert.deepEqual(await shown(p),["Synthetic private-B"]);
    assert.deepEqual((await writes(p)).map(x=>x.uid),["A","B"]);
    await p.evaluate(()=>writes[1].resolve());await wait(p,async()=>!(await pending("B")).length);
    console.log("PASS delayed A acknowledgement does not clear B outbox or submit A's next write");
  }
  // Offline edits from a verified account survive, including the deletion
  // tombstone; reconnect reads authority and sends only explicit pending ops.
  {
    const p=await page();
    await p.evaluate(()=>remote.A=[make("remove"),make("keep")]);await user(p,"A");await expectIds(p,["keep","remove"]);
    await p.evaluate(()=>setOnline(false));await click(p,"remove");await click(p,"offline");await expectIds(p,["keep","offline"]);
    assert.deepEqual(await writes(p),[]);
    await p.evaluate(()=>{remote.A=[make("remove"),make("remote-new")];setOnline(true);});
    await waitWrite(p,1);await expectIds(p,["offline","remote-new"]);
    assert.deepEqual((await writes(p))[0].ops.sort(),[["delete","remove"],["set","offline"]]);
    await wait(p,async()=>!(await pending("A")).length);
    console.log("PASS verified offline cache and explicit pending edits reconcile on reconnect");
  }
  // Legacy auto-union sets cannot be distinguished from genuine older clicks.
  // Missing ones stay in an authenticated recovery panel until explicit action;
  // a server-confirmed existing ID satisfies the pending membership.
  {
    const p=await page();
    await p.evaluate(async()=>{await seedLegacy(["old-restore","old-discard","already-remote"]);remote.A=[make("already-remote")];});
    await user(p,"A");await expectIds(p,["already-remote"]);
    await wait(p,()=>document.querySelectorAll("[data-review-restore]").length===2);
    assert.deepEqual(await writes(p),[]);assert.equal((await pending(p,"A")).length,2);
    await p.locator('[data-review-discard="old-discard"]').click();
    await wait(p,()=>document.querySelectorAll("[data-review-restore]").length===1);
    assert.deepEqual(await writes(p),[]);
    await p.locator('[data-review-restore="old-restore"]').click();
    await waitWrite(p,1);await expectIds(p,["already-remote","old-restore"]);
    assert.deepEqual((await writes(p))[0].ops,[["set","old-restore"]]);await wait(p,()=>!document.getElementById("abp-favourites-review"));
    await user(p,null);await expectIds(p,[]);assert.equal(await p.locator("#abp-favourites-review").count(),0);
    console.log("PASS ambiguous legacy sets retained for explicit restore/discard only");
  }
  // Guest data is retained if a verified account cannot get a server read.
  // A confirmed transfer is atomic and durable even if cloud write fails.
  {
    const p=await page();await click(p,"guest-transfer");await expectIds(p,["guest-transfer"]);
    await p.evaluate(()=>holdRead=true);await user(p,"A");await waitRead(p,1);
    await p.evaluate(()=>reads[0].reject());await pause(p);
    assert.deepEqual(await ids(p),[]);
    await user(p,null);await expectIds(p,["guest-transfer"]);
    await p.evaluate(()=>{holdRead=false;rejectWrite=true;});await user(p,"A");await waitWrite(p,1);
    await expectIds(p,["guest-transfer"]);assert.equal((await pending(p,"A")).length,1);
    await user(p,null);await expectIds(p,[]);
    await p.evaluate(()=>rejectWrite=false);await user(p,"A");await waitWrite(p,2);
    await wait(p,async()=>!(await pending("A")).length);await expectIds(p,["guest-transfer"]);
    console.log("PASS failed guest migration preserved; committed local transfer survives provider failure");
  }
  // Two same-origin tabs serialize provider writes for the same owner using
  // the browser's Web Locks, while shared IDB and channel update local views.
  {
    const context=await browser.newContext();contexts.push(context);
    const first=await page(context),second=await page(context);
    assert.equal(await first.evaluate(()=>!!navigator.locks?.request),true);
    await user(first,"A");await waitRead(first,1);await user(second,"A");await waitRead(second,1);await pause(second);
    await first.evaluate(()=>holdWrite=true);await click(first,"cross-tab");await waitWrite(first,1);
    await expectIds(second,["cross-tab"]);await click(second,"cross-tab");await expectIds(second,[]);
    await pause(second);assert.deepEqual(await writes(second),[]);
    await first.evaluate(()=>writes[0].resolve());await waitWrite(first,2);
    assert.deepEqual((await writes(first))[1].ops,[["delete","cross-tab"]]);
    await first.evaluate(()=>writes[1].resolve());await wait(first,async()=>!(await pending("A")).length);
    await pause(second);assert.deepEqual(await shown(second),[]);
    assert.deepEqual(await writes(second),[]);
    console.log("PASS two-tab locking prevents newer deletion arriving before an older pending save");
  }

  // Same origin, same UID, different Firebase projects. The old binary is
  // exact frozen source, and the actual browser IDB must preserve typed scopes.
  {
    const context=await browser.newContext();contexts.push(context);
    const old=await page(context);
    await click(old,"guest-shared");await expectIds(old,["guest-shared"]);
    await old.evaluate(async()=>{
      localStorage.setItem("syn-scope","A");
      const d=await db();
      await new Promise((resolve,reject)=>{
        const tx=d.transaction(["favourites","pending"],"readwrite");
        const record=make("legacy-private");
        tx.objectStore("favourites").put({...record,scope:"A",key:"A:legacy-private"});
        tx.objectStore("pending").put({id:record.id,action:"set",record,scope:"A",key:"A:legacy-private",revision:"old-rev"});
        tx.oncomplete=resolve;tx.onerror=reject;
      });d.close();
    });
    const rawOld=await pending(old,"A");
    const stage=await page(context,"new-project/");const typed=["project-v2","divine-hindu-cosmos","A"];
    await expectIds(stage,["guest-shared"]);
    assert.equal(await stage.evaluate(()=>localStorage.getItem("syn-scope")),"A");
    await user(stage,"A");await waitRead(stage,1);await expectIds(stage,[]);await pause(stage);
    assert.deepEqual(await writes(stage),[]);
    assert.deepEqual(await pending(stage,"A"),rawOld);
    assert.deepEqual(await pending(stage,typed),[]);
    assert.equal(await stage.locator("[data-guest-copy-action]").count(),1);
    await stage.evaluate(()=>holdWrite=true);
    await click(stage,"new-only");await waitWrite(stage,1);
    const typedPending=(await pending(stage,typed))[0];
    assert.deepEqual(typedPending.key,[...typed,"new-only"]);assert.deepEqual(typedPending.scope,typed);
    await click(stage,"new-only");await expectIds(stage,[]);
    const newer=(await pending(stage,typed))[0];assert.equal(newer.action,"delete");assert.notEqual(newer.revision,typedPending.revision);
    await stage.evaluate(()=>writes[0].resolve());await waitWrite(stage,2);
    assert.deepEqual((await writes(stage))[1].ops,[["delete","new-only"]]);
    await stage.evaluate(()=>{holdWrite=false;writes[1].resolve();});
    await wait(stage,async typed=>!(await pending(typed)).length,typed);
    assert.deepEqual(await pending(stage,"A"),rawOld);
    await stage.evaluate(()=>setOnline(false));
    await stage.locator("[data-guest-copy-action]").click();
    await wait(stage,()=>document.querySelector("[data-guest-copy-status]").textContent.includes("not confirmed"));
    assert.equal((await writes(stage)).length,2);
    await stage.evaluate(()=>setOnline(true));await waitRead(stage,2);await pause(stage);
    assert.equal((await writes(stage)).length,2);
    await stage.locator("[data-guest-copy-action]").click();await waitWrite(stage,3);
    await wait(stage,async typed=>!(await pending(typed)).length,typed);
    await wait(stage,()=>document.querySelector("[data-guest-copy-status]").textContent.includes("completed"));
    await expectIds(stage,["guest-shared"]);
    assert.deepEqual((await writes(stage))[2].ops,[["set","guest-shared"]]);
    await stage.locator("[data-guest-copy-action]").click();
    await wait(stage,()=>document.querySelector("[data-guest-copy-status]").textContent.includes("completed"));
    assert.equal((await writes(stage)).length,3);
    assert.deepEqual(await pending(stage,"A"),rawOld);
    await user(stage,null);await expectIds(stage,["guest-shared"]);
    assert.equal(await stage.evaluate(()=>localStorage.getItem("syn-scope")),"A");
    assert.equal(await stage.evaluate(()=>localStorage.getItem("syn-scope:v2:divine-hindu-cosmos")),null);
    const rollback=await page(context,"old-binary/");await expectIds(rollback,["guest-shared"]);
    await rollback.evaluate(()=>setOnline(false));await user(rollback,"A");await expectIds(rollback,["legacy-private"]);
    assert.deepEqual(await pending(rollback,"A"),rawOld);
    assert.deepEqual(await writes(rollback),[]);
    await user(rollback,null);await expectIds(rollback,["guest-shared"]);
    const stageAgain=await page(context,"new-project/");
    await stageAgain.evaluate(()=>remote.A=[make("guest-shared")]);
    await user(stageAgain,"A");await expectIds(stageAgain,["guest-shared"]);
    assert.deepEqual(await writes(stageAgain),[]);
    console.log("PASS same-UID project isolation, typed IDB revision, opt-in guest copy and exact old binary rollback");
  }
  console.log("PASS all original synthetic browser scenarios plus project isolation and rollback.");
} finally {
  for(const context of contexts)await context.close();
  await browser.close();await new Promise(resolve=>server.close(resolve));
}
