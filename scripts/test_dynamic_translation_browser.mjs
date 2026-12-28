// Actual Find route and exact application scripts; mock only unavailable
// transport and synthetic account/IndexedDB records. No real provider activity.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createServer} from "node:http";
import path from "node:path";
import {chromium} from "playwright";

const site=path.resolve(process.env.HDC_SITE_DIR||"site");
const sourcePreview=process.env.HDC_TRANSLATION_FIXTURE_SOURCE==="1";
const overlay=new Set(["assets/i18n.json","javascripts/abp-i18n.js","javascripts/abp.js","javascripts/abp-favourites.js","stylesheets/abp.css"]);
const catalogue=JSON.parse(await readFile("docs/assets/i18n.json","utf8"));
const section=catalogue.sections.find(s=>s.name==="Find dynamic status and explicit favourites recovery");
const languages=["hi","mr","gu","bn","pa","te","kn","ml","ta","en"];
assert.equal(section.keys.length,28);
const placeholders=source=>[...source.matchAll(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g)].map(m=>m[1]).sort();
for(const [keyIndex,key] of section.keys.entries()){
 const source=section.values.en[keyIndex];
 for(const code of languages){
  const actual=section.values[code][keyIndex];
  assert.ok(actual.trim(),key+" "+code);
  assert.deepEqual(placeholders(actual),placeholders(source),key+" "+code+" parameters");
  if(code!=="en")assert.notEqual(actual,source,key+" "+code+" must not count copied English");
 }
}
const guestCopySection=catalogue.sections.find(s=>s.name==="Explicit new-project guest favourites copy");
assert.equal(guestCopySection.keys.length,6);
for(const [index,key] of guestCopySection.keys.entries()) for(const code of languages){
 const value=guestCopySection.values[code][index];assert.ok(value.trim(),key+" "+code);assert.deepEqual(placeholders(value),placeholders(guestCopySection.values.en[index]));if(code!=="en")assert.notEqual(value,guestCopySection.values.en[index]);
}
const t=(key,code)=>{
 const s=catalogue.sections.find(s=>s.keys.includes(key));
 return s.values[code][s.keys.indexOf(key)];
};
// Browser ICU data can legitimately differ from the host Node's grouping
// rules (notably Punjabi); assert the selected browser locale itself.
const expected=(page,key,code,args={})=>page.evaluate(({template,code,args})=>
 template.replace(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g,(_,name)=>
 typeof args[name]==="number"?new Intl.NumberFormat(code).format(args[name]):String(args[name])),
 {template:t(key,code),code,args});
const syntheticTitle="मान्य शीर्षक <fixture> {title}";
const favFixture=`<!doctype html><html lang="en"><head><meta charset="utf-8"></head><body><main><div id="abp-favourites-page">
<input id="abp-favourites-search" aria-label="search">
<select id="abp-favourites-category"></select><select id="abp-favourites-language"></select><select id="abp-favourites-form"></select>
<ul id="abp-favourites-list"></ul><p id="abp-favourites-status"></p><p id="abp-favourites-empty" hidden></p></div></main>
<script>
window.abpSiteRoot=new URL("../",location.href);
window.make=id=>({id,title:${JSON.stringify(syntheticTitle)},category:"Test",group:"Fixture",language:"English",form:"Prayer",tier:"T2",location:"test/",youtube:"https://example.test/",savedAt:Date.now()});
window.remote={A:[]};window.writes=[];
window.abpFirebase={projectId:"udhc-devotional",observe:f=>{window.publish=state=>f({...state,projectId:"udhc-devotional"});window.publish({ready:true,user:null})},accountScopeKey:"test-scope",
 readFavourites:uid=>Promise.resolve(remote[uid]||[]),
 writeFavourites:(uid,ops)=>{writes.push({uid,ops:structuredClone(ops)});return Promise.resolve()}};
window.db=()=>new Promise((resolve,reject)=>{const o=indexedDB.open("udhc-favourites");o.onsuccess=()=>resolve(o.result);o.onerror=()=>reject(o.error)});
window.seedLegacy=async ids=>{const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction(["favourites","pending"],"readwrite");ids.forEach(id=>{const record=make(id),key="A:"+id;tx.objectStore("favourites").put({...record,scope:"A",key});tx.objectStore("pending").put({id,action:"set",record,scope:"A",key});});tx.oncomplete=()=>{d.close();resolve()};tx.onerror=()=>reject(tx.error)})};
</script><script src="../javascripts/abp-i18n.js"></script><script src="../javascripts/abp-favourites.js"></script></body></html>`;
const guestCopyFixture=favFixture.replaceAll("udhc-devotional","divine-hindu-cosmos").replace("test-scope","test-scope:v2:divine-hindu-cosmos").replace("</head>",'<link rel="stylesheet" href="../stylesheets/abp.css"></head>').replace("<main>","<main class=\"md-typeset\">");
const mime={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".json":"application/json",".css":"text/css",".svg":"image/svg+xml",".webp":"image/webp",".png":"image/png",".wasm":"application/wasm",".woff2":"font/woff2"};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,"http://localhost");
  if(url.pathname==="/devotional/test-favourites/")return res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"}).end(favFixture);
  if(url.pathname==="/devotional/test-guest-copy/")return res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"}).end(guestCopyFixture);
  if(!url.pathname.startsWith("/devotional/"))return res.writeHead(404).end();
  let relative=decodeURIComponent(url.pathname.slice("/devotional/".length));
  if(relative.endsWith("/"))relative+="index.html";
  const root=sourcePreview&&overlay.has(relative)?path.resolve("docs"):site;
  const file=path.resolve(root,relative);
  if(!file.startsWith(root+path.sep))return res.writeHead(403).end();
  const body=await readFile(file);
  res.writeHead(200,{"Content-Type":mime[path.extname(file)]||"application/octet-stream","Cache-Control":"no-store"}).end(body);
 }catch(error){res.writeHead(404).end("Not found");}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const base="http://127.0.0.1:"+server.address().port+"/devotional/";
const browser=await chromium.launch({...(process.env.HDC_CHROME||process.env.PANCHANG_BROWSER?{executablePath:process.env.HDC_CHROME||process.env.PANCHANG_BROWSER}:{}),args:["--no-sandbox"]});
let liveChecks=0,templateChecks=0;
const selectLanguage=async(page,code)=>page.evaluate(c=>window.abpI18n.applyLanguage(c),code);
// Language changes re-run Find, and typing has a 140ms debounce. A
// terminal key can briefly be present before the next run starts. Sample
// the key, localized sentence, effective language and retry control together;
// require them to remain stable beyond the input debounce before asserting.
async function settledStatus(page,keys,code,expectedText=null,retryKey=null){
 const expectedRetry=retryKey?t(retryKey,code):null;
 const handle=await page.waitForFunction(({keys,code,expectedText,expectedRetry})=>{
  const status=document.querySelector("#abp-status"), retry=document.querySelector("#abp-retry-full");
  if(!status||!retry)return false;
  const key=status.getAttribute("data-i18n-message");
  const text=status.textContent,language=status.closest("[lang]")?.lang;
  const retryVisible=!retry.hidden&&retry.getClientRects().length>0;
  const retryText=retry.textContent,retryLanguage=retry.closest("[lang]")?.lang;
  const good=keys.includes(key)&&language===code&&
    (expectedText===null||text===expectedText)&&
    (expectedRetry===null?!retryVisible:retryVisible&&retryText===expectedRetry&&retryLanguage===code);
  const signature=JSON.stringify({key,text,language,retryVisible,retryText,retryLanguage});
  const now=performance.now(),prior=window.__dhcTranslationStableStatus;
  if(!good){window.__dhcTranslationStableStatus=null;return false;}
  if(!prior||prior.signature!==signature){window.__dhcTranslationStableStatus={signature,at:now};return false;}
  if(now-prior.at<250)return false;
  return {key,text,language,retryVisible,retryText,retryLanguage};
 },{keys,code,expectedText,expectedRetry},{timeout:30000,polling:25});
 return handle.jsonValue();
}
async function assertStatus(page,key,code,args={}){
 const exactFailure=["findExactUnavailable","findExactOffline"].includes(key);
 const fullFailure=["errorIndex","findFullOffline"].includes(key);
 const expectedText=await expected(page,key,code,args);
 const state=await settledStatus(page,[key],code,expectedText,exactFailure?"findRetryExact":fullFailure?"findRetry":null);
 assert.equal(state.key,key);
 assert.equal(state.text,expectedText,key+" "+code);
 assert.equal(state.language,code,key+" language");
 assert.equal(state.retryVisible,exactFailure||fullFailure,key+" retry");
 liveChecks++;
}
async function cycle(page,key,args={},check=async()=>{}){
 for(const code of languages){
  await selectLanguage(page,code);
  await assertStatus(page,key,code,args);
  await check(code);
 }
}
try{
 const context=await browser.newContext({viewport:{width:320,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
 let failShard=false;
 await context.route("**/*",route=>{
  const url=route.request().url();
  if(!url.startsWith(base))return route.abort();
  if(failShard&&url.includes("/assets/exact-find/"))return route.abort();
  return route.continue();
 });
 await context.addInitScript(()=>Object.defineProperty(navigator,"onLine",{configurable:true,get:()=>!window.__translationOffline}));
 const page=await context.newPage();
 const errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 await page.goto(base+"find/");
 await page.waitForFunction(()=>Boolean(window.abpI18n?.locales?.en?.strings?.findReady));
 const total=await page.locator(".abp-finder").evaluate(el=>JSON.parse(el.dataset.quickSearch).total);
 const query=page.locator("#abp-q"), retry=page.locator("#abp-retry-full"), full=page.locator("#abp-full-search");
 // All templates, exact placeholders and number formats, including literal
 // brace-bearing private/sacred titles passed as values, not HTML.
 for(const code of languages){
  await selectLanguage(page,code);
  const values=await page.evaluate(({keys,args})=>keys.map(key=>abpI18n.formatMessage(key,args)),{keys:section.keys,args:{total:100325,shown:60,remaining:100265,label:"Fixture label",value:"Fixture value",title:syntheticTitle}});
  for(let i=0;i<section.keys.length;i++){
   assert.equal(values[i],await expected(page,section.keys[i],code,{total:100325,shown:60,remaining:100265,label:"Fixture label",value:"Fixture value",title:syntheticTitle}));
   templateChecks++;
  }
 }
 await cycle(page,"findReady",{total});
 failShard=true;await query.fill("Hanuman Chalisa");
 await cycle(page,"findExactUnavailable",{},async code=>{
  assert.equal(await query.inputValue(),"Hanuman Chalisa");assert.equal(await retry.textContent(),t("findRetryExact",code));assert.equal(await retry.isVisible(),true);
 });
 await page.evaluate(()=>window.__translationOffline=true);
 await cycle(page,"findExactOffline",{},async code=>assert.equal(await retry.textContent(),t("findRetryExact",code)));
 failShard=false;await page.evaluate(()=>window.__translationOffline=false);await retry.click();
 const exactText=(await settledStatus(page,["findExactOne","findExactMany"],"en")).text;
 const exactMatch=exactText.match(/^([\d,]+) exact results? · ([\d,]+) shown$/);
 assert.ok(exactMatch,exactText);
 const exactTotal=Number(exactMatch[1].replaceAll(",","")), exactShown=Number(exactMatch[2].replaceAll(",",""));
 assert.ok(exactTotal>0);
 await cycle(page,exactTotal===1?"findExactOne":"findExactMany",{total:exactTotal,shown:exactShown});
 await query.fill("zzzz99999");
 await cycle(page,"findNoExact",{},async()=>assert.equal(await retry.isVisible(),false));
 // Real status rendering with deterministic transport failure injection. The
 // actual exact and full searches before/after use the production data.
 await page.evaluate(()=>{window.__originalSearchLoad=abpSearch.load;abpSearch.load=async()=>{throw Error("test-only unavailable")};});
 await full.click();
 await cycle(page,"errorIndex",{},async code=>{
  assert.equal(await retry.textContent(),t("findRetry",code));assert.equal(await page.locator("#abp-results tr").count(),0);
 });
 await page.evaluate(()=>window.__translationOffline=true);
 await cycle(page,"findFullOffline",{},async code=>assert.equal(await retry.textContent(),t("findRetry",code)));
 await page.evaluate(()=>{window.__translationOffline=false;abpSearch.load=window.__originalSearchLoad;});
 await retry.click();
 await cycle(page,"findCountOnly",{total:0},async()=>{
  assert.equal(await query.inputValue(),"zzzz99999");assert.equal(await retry.isVisible(),false);
 });
 await query.fill("Krishna");await full.click();
 await selectLanguage(page,"en");
 const broad=(await settledStatus(page,["findResultCount"],"en")).text;
 const match=broad.match(/^([\d,]+) works · ([\d,]+) shown$/);assert.ok(match,broad);
 const count=Number(match[1].replaceAll(",","")),shown=Number(match[2].replaceAll(",",""));
 assert.ok(count>shown&&shown>0);
 await cycle(page,"findResultCount",{total:count,shown},async code=>{
  assert.equal(await page.locator("#abp-more").textContent(),await expected(page,"findMore",code,{remaining:count-shown}));
  assert.equal(await query.inputValue(),"Krishna");
 });
 assert.deepEqual(errors,[]);
 console.log("PASS actual Find route: locale-number templates, empty vs unavailable, both exact and full retry, retained query, actual production rows");
 await context.close();

 // Separate synthetic account fixture exercises stage1's real quarantine
 // renderer with localized human decisions, not actual Firebase/private data.
 const favContext=await browser.newContext({viewport:{width:320,height:844},serviceWorkers:"block"});
 await favContext.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
 const fav=await favContext.newPage();await fav.goto(base+"test-favourites/");
 await fav.waitForFunction(async()=>Boolean(window.abpI18n?.locales?.en?.strings?.favouritesReviewHeading)&&Array.isArray(await abpFavourites.savedWorks()));
 await fav.evaluate(async()=>{await seedLegacy(["old"]);publish({ready:true,user:{uid:"A"}})});
 await fav.locator("#abp-favourites-review").waitFor();
 for(const code of languages){
  await selectLanguage(fav,code);
  const panel=fav.locator("#abp-favourites-review");
  assert.equal(await panel.getAttribute("lang"),code);
  assert.equal(await panel.locator("h2").textContent(),t("favouritesReviewHeading",code));
  assert.equal(await panel.locator("p").textContent(),t("favouritesReviewExplanation",code));
  assert.equal(await panel.locator("[data-review-restore]").textContent(),t("favouritesRestore",code));
  assert.equal(await panel.locator("[data-review-restore]").getAttribute("aria-label"),await expected(fav,"favouritesRestoreLabel",code,{title:syntheticTitle}));
  assert.equal(await panel.locator("[data-review-discard]").textContent(),t("favouritesDiscard",code));
  assert.equal(await panel.locator("[data-review-discard]").getAttribute("aria-label"),await expected(fav,"favouritesDiscardLabel",code,{title:syntheticTitle}));
  assert.equal(await panel.locator("li span[translate=no]").textContent(),syntheticTitle);
  assert.equal(await fav.locator("#abp-favourites-status").textContent(),await expected(fav,"favouritesCount",code,{total:0}));
  assert.equal(await fav.evaluate(()=>writes.length),0,"no legacy auto-upload during language changes");
  liveChecks+=8;
 }
 await fav.locator("[data-review-discard]").click();
 await fav.waitForFunction(()=>!document.querySelector("#abp-favourites-review"));
 assert.equal(await fav.evaluate(()=>writes.length),0,"discard only uncertain local copy");
 await favContext.close();

 const copyContext=await browser.newContext({viewport:{width:320,height:844},serviceWorkers:"block"});
 await copyContext.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
 const copyPage=await copyContext.newPage();await copyPage.goto(base+"test-guest-copy/");
 await copyPage.waitForFunction(async()=>Boolean(window.abpI18n?.locales?.en?.strings?.favouritesGuestCopyHeading)&&Array.isArray(await abpFavourites.savedWorks()));
 assert.equal(await copyPage.locator("#abp-favourites-guest-copy").count(),0);
 await copyPage.evaluate(()=>publish({ready:true,user:{uid:"A"}}));
 const copyPanel=copyPage.locator("#abp-favourites-guest-copy");
 await copyPanel.waitFor();
 await copyPage.evaluate(()=>document.documentElement.style.fontSize="150%");
 for(const code of languages){
  await selectLanguage(copyPage,code);
  for(const [selector,key] of [["[data-guest-copy-title]","favouritesGuestCopyHeading"],["[data-guest-copy-explanation]","favouritesGuestCopyExplanation"],["[data-guest-copy-action]","favouritesGuestCopyAction"]]){
   const node=copyPanel.locator(selector);assert.equal(await node.textContent(),t(key,code));assert.equal(await node.getAttribute("lang"),code);
  }
  const action=copyPanel.locator("[data-guest-copy-action]"),box=await action.boundingBox();
  assert(box&&box.height>=44&&box.x>=0&&box.x+box.width<=320.5,code+" copy target visible at 320px enlarged");
  assert.equal(await copyPage.evaluate(()=>writes.length),0,"no auto-copy across language changes");
 }
 await copyPanel.locator("[data-guest-copy-action]").focus();await copyPage.keyboard.press("Enter");
 await copyPage.waitForFunction(()=>document.querySelector("[data-guest-copy-status]").textContent.includes("completed"));
 for(const code of languages){await selectLanguage(copyPage,code);const status=copyPanel.locator("[data-guest-copy-status]");assert.equal(await status.textContent(),t("favouritesGuestCopyComplete",code));assert.equal(await status.getAttribute("lang"),code);}
 assert.equal(await copyPage.evaluate(()=>writes.length),0,"copy of empty guest list sends no writes");
 await copyContext.close();
 console.log("PASS explicit new-project copy control: all10 languages, 320px enlarged 44px touch, keyboard and localized status; synthetic only");
 console.log("PASS stage1 legacy review: nine locales and English restore, escaped original title, explicit action semantics, no cloud writes on discard");
 console.log("PASS "+templateChecks+" exact template/parameter comparisons and "+liveChecks+" actual localized UI assertions");
}finally{await browser.close();server.close();}
