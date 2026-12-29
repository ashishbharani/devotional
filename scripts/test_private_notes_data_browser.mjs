import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,stat} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||"playwright");
const root=resolve(process.env.HDC_SITE_DIR||"site");
const mime={".html":"text/html; charset=utf-8",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".css":"text/css",".xml":"text/xml",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2",".wasm":"application/wasm"};
const media=/\.(?:mp3|wav|ogg|oga|opus|m4a|aac|flac|mp4|webm|m4v|mov|vtt|srt)$/i;
const denied=[];
const server=createServer(async(req,res)=>{try{
 const u=new URL(req.url,"http://127.0.0.1");if(!u.pathname.startsWith("/devotional/"))return res.writeHead(404).end();
 const path=decodeURIComponent(u.pathname.slice(12));if(media.test(path)){denied.push(path);return res.writeHead(403).end();}
 let file=resolve(root,path);if(file!==root&&!file.startsWith(root+sep))return res.writeHead(403).end();
 if((await stat(file)).isDirectory())file=resolve(file,"index.html");
 return res.writeHead(200,{"content-type":mime[extname(file)]||"application/octet-stream","cache-control":"no-store"}).end(await readFile(file));
}catch{return res.writeHead(404).end()}});
await new Promise(ok=>server.listen(0,"127.0.0.1",ok));
const base="http://127.0.0.1:"+server.address().port+"/devotional/",origin=new URL(base).origin;
const prefix="dhc-private-passage-v1:bhagavad-gita:",noteKey=prefix+"gita-2-48",journalKey="dhc-private-journal-v1";
const stamp="2026-12-29T00:00:00.000Z";
const note=(text,extra={})=>({text,updated:stamp,...extra});
const records=Object.fromEntries([
 [noteKey,JSON.stringify(note("synthetic-note-existing",{extension:{future:true}}))],
 [prefix+"gita-1-1",JSON.stringify(note("synthetic-note-other-chapter"))],
 [prefix+"legacy-orphan","{synthetic-unreadable"],
 ["dhc-private-passage-v1:other-book:p-1",JSON.stringify(note("synthetic-other-book"))],
 ["synthetic-unrelated-origin","synthetic-unrelated-secret"],
 [journalKey,JSON.stringify([{id:"j-1",text:"synthetic-journal",updated:stamp,extension:{keep:true}}])]
]);
const readDownload=async download=>{const stream=await download.createReadStream();assert(stream);const chunks=[];for await(const chunk of stream)chunks.push(chunk);return JSON.parse(Buffer.concat(chunks).toString("utf8"));};
const browser=await chromium.launch({args:["--disable-background-networking","--disable-dev-shm-usage"],proxy:{server:"http://127.0.0.1:1",bypass:"127.0.0.1"}});
try{
 for(const width of [320,1440]){
  const c=await browser.newContext({viewport:{width,height:900},serviceWorkers:"block",acceptDownloads:true,reducedMotion:"reduce"});
  const outside=[],sentinels=[];
  c.on("request",r=>{if(/synthetic-note-|synthetic-other-book|synthetic-unrelated-secret|synthetic-journal|synthetic-unsaved/.test(r.url()+" "+(r.postData()||"")))sentinels.push("unexpected private synthetic content in request");});
  await c.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin||!u.pathname.startsWith("/devotional/")){outside.push([u.origin,u.pathname]);return r.abort();}if(media.test(u.pathname)||r.request().resourceType()==="media"){denied.push(u.pathname);return r.abort();}return r.continue();});
  await c.addInitScript(({origin,records})=>{
   if(location.origin!==origin)return;
   if(!localStorage.getItem("synthetic-private-test-seeded")){
    for(const [k,v] of Object.entries(records))localStorage.setItem(k,v);
    localStorage.setItem("synthetic-private-test-seeded","1");
   }
   const native=URL.createObjectURL;window.__privateDownloadCount=0;
   URL.createObjectURL=function(blob){window.__privateDownloadCount++;return native.call(URL,blob);};
  },{origin,records});
  const p=await c.newPage(),other=await c.newPage(),errors=[];p.on("pageerror",e=>errors.push(String(e)));p.on("dialog",dialog=>dialog.accept());
  try{
   await p.goto(base+"reader/bhagavad-gita/chapter-2/#gita-2-48",{waitUntil:"load"});
   assert.equal(await p.locator("#gita-2-48[data-reader-passage]").count(),1);
   const desk=p.locator('[data-local-desk="annotation"]');await desk.locator("summary").click();
   assert.equal(await desk.locator("[data-local-picker]").inputValue(),"gita-2-48");
   const text=desk.locator("[data-local-text]"),exportBook=desk.getByRole("button",{name:"Export saved notes for this book"});
   await text.fill("synthetic-unsaved-draft");assert.equal(await p.evaluate(()=>window.__privateDownloadCount),0);
   const downloadPromise=p.waitForEvent("download");await exportBook.focus();await p.keyboard.press("Enter");const downloaded=await downloadPromise;
   assert.equal(downloaded.suggestedFilename(),"private-passage-notes-bhagavad-gita.json");
   assert.deepEqual(await readDownload(downloaded),{version:1,book:"bhagavad-gita",records:[
    {passageId:"gita-1-1",note:note("synthetic-note-other-chapter")},
    {passageId:"gita-2-48",note:note("synthetic-note-existing",{extension:{future:true}})},
    {passageId:"legacy-orphan",unreadable:true,raw:"{synthetic-unreadable"}
   ]});
   assert.equal(await text.inputValue(),"synthetic-unsaved-draft");assert.equal(await p.evaluate(k=>localStorage.getItem(k),noteKey),records[noteKey]);
   await text.fill("synthetic-note-edited");await desk.getByRole("button",{name:"Save passage note"}).click();
   const edited=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),noteKey);assert.equal(edited.text,"synthetic-note-edited");assert.deepEqual(edited.extension,{future:true});
   await other.goto(base+"tools/",{waitUntil:"load"});const newer=JSON.stringify(note("synthetic-note-newer",{extension:{remote:true}}));await other.evaluate(({key,value})=>localStorage.setItem(key,value),{key:noteKey,value:newer});
   await text.fill("synthetic-unsaved-conflict");await desk.getByRole("button",{name:"Save passage note"}).click();await desk.getByRole("button",{name:"Delete passage note"}).click();
   assert.match(await desk.locator("[data-local-status]").textContent(),/another tab/);assert.equal(await p.evaluate(k=>localStorage.getItem(k),noteKey),newer);assert.equal(await text.inputValue(),"synthetic-unsaved-conflict");
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await p.goto(base+"tools/prayer-journal/",{waitUntil:"load"});const journal=p.locator('[data-local-desk="journal"]');
   await journal.getByRole("button",{name:"Edit entry"}).click();await journal.locator("[data-local-text]").fill("synthetic-journal-edited");await journal.getByRole("button",{name:"Save changes"}).click();
   const saved=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),journalKey);assert.deepEqual(saved[0].extension,{keep:true});
   const promise=p.waitForEvent("download");await journal.getByRole("button",{name:"Export journal"}).click();const file=await promise;assert.equal(file.suggestedFilename(),"private-prayer-journal.json");assert.deepEqual(await readDownload(file),{version:1,entries:saved});
   const jNew=JSON.stringify([{id:"j-1",text:"synthetic-journal-newer",updated:stamp,extension:{remote:true}}]);await other.evaluate(({key,value})=>localStorage.setItem(key,value),{key:journalKey,value:jNew});
   const blobs=await p.evaluate(()=>window.__privateDownloadCount);await journal.getByRole("button",{name:"Export journal"}).click();assert.match(await journal.locator("[data-local-status]").textContent(),/another tab/);assert.equal(await p.evaluate(()=>window.__privateDownloadCount),blobs);
   await journal.getByRole("button",{name:"Edit entry"}).click();await journal.locator("[data-local-text]").fill("synthetic-unsaved-stale-journal");await journal.getByRole("button",{name:"Save changes"}).click();assert.match(await journal.locator("[data-local-status]").textContent(),/another tab/);assert.equal(await journal.locator("[data-local-text]").inputValue(),"synthetic-unsaved-stale-journal");
   await journal.getByRole("button",{name:"Delete entry"}).click();assert.equal(await p.evaluate(k=>localStorage.getItem(k),journalKey),jNew);
   assert.deepEqual(sentinels,[]);assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
   console.log("PASS actual synthetic private notes export, stale-tab integrity and journal portability at "+width+"px");
  }finally{await c.close()}
 }
 assert.deepEqual(denied,[]);
}finally{await browser.close();await new Promise(ok=>server.close(ok))}
