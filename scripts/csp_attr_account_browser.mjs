#!/usr/bin/env node
/* Account-only synthetic API-shape qualification on exact candidate bytes.
   No actual Firebase SDK, real sign-in, account or record access, provider
   request, media request, or CSP header substitute. */
import assert from "node:assert/strict";
import {readFile,realpath,stat} from "node:fs/promises";
import {resolve,sep,extname} from "node:path";
import {createHash} from "node:crypto";
import {chromium} from "playwright";
const ORIGIN="https://ashishbharani.github.io",PREFIX="/devotional/",BASE=ORIGIN+PREFIX;
const POLICY="base-uri 'self'; object-src 'none'; form-action 'self'; script-src-attr 'none'";
const MEDIA=/\.(?:mp3|mp2|mpeg|mpg|m4a|m4b|m4p|mp4|m4v|webm|weba|ogg|oga|ogv|wav|flac|aac|opus|mid|midi|aif|aiff|aifc|amr|wma|wmv|mov|avi|mkv|mka|m3u|m3u8|mpd|pls|ts|m2ts|mts|3gp|3g2|ac3|eac3|au|caf|ra|rm|asf|vtt|srt)(?:$|[/?#;])/i;
const SHA=b=>createHash("sha256").update(b).digest("hex");
const root=await realpath(process.env.HDC_ATTR_SITE);
const invBytes=await readFile(process.env.HDC_ATTR_CANDIDATE_INVENTORY);
assert.equal(SHA(invBytes),"09d473d85dc0d7b307436bb31c58238119d2c339d00bba0defa499867dcbaaa3");
assert.equal(SHA(invBytes),process.env.HDC_ATTR_CANDIDATE_INVENTORY_SHA);
const inventory=JSON.parse(invBytes);assert.equal(Object.keys(inventory.files).length,9102);
const SDK=["firebase-app.js","firebase-auth.js","firebase-firestore.js"];
const urls=SDK.map(x=>"https://www.gstatic.com/firebasejs/12.19.0/"+x);
const mime={".html":"text/html",".css":"text/css",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".xml":"application/xml",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2",".wasm":"application/wasm",".webmanifest":"application/manifest+json"};
function safe(url){const u=new URL(url);let p=u.pathname;for(let i=0;i<3;i++){let n=decodeURIComponent(p);if(n===p)break;p=n}assert(!/%[0-9a-f]{2}/i.test(p)&&!p.includes("\\")&&!p.includes("\0")&&!p.split("/").some(x=>x==="."||x===".."));return p}
async function bytes(name){assert(Object.hasOwn(inventory.files,name)&&!MEDIA.test(name));const p=await realpath(resolve(root,name));assert(p.startsWith(root+sep)&&(await stat(p)).isFile());const b=await readFile(p);assert.equal(SHA(b),inventory.files[name],name);return b}
function init(prior){
 window.__mockStages=[];window.__cspEvents=[];window.__eventAttrs=[];window.__mockAuthStates=[];
 if(prior)localStorage.setItem("udhc-last-favourite-scope","synthetic-prior-scope");
 document.addEventListener("securitypolicyviolation",e=>{const v={directive:e.effectiveDirective,disposition:e.disposition};window.__cspEvents.push(v);console.debug("__HDC_CSP_EVENT__"+JSON.stringify(v))});
 const scan=e=>{if(e.nodeType===1){for(const a of e.attributes)if(/^on[a-z][a-z0-9]*$/i.test(a.name))window.__eventAttrs.push(a.name);for(const child of e.children)scan(child)}};
 new MutationObserver(rows=>{for(const row of rows){if(row.type==="attributes"&&/^on[a-z][a-z0-9]*$/i.test(row.attributeName))window.__eventAttrs.push(row.attributeName);for(const node of row.addedNodes)scan(node)}}).observe(document,{subtree:true,childList:true,attributes:true});
}
function mocks(valid){
 return {
 "firebase-app.js":'export const initializeApp=(config)=>{window.__mockStages.push("initializeApp");return '+(valid?'({options:{projectId:config.projectId},synthetic:true})':'({synthetic:true})')+'};',
 "firebase-auth.js":'export const getAuth=(app)=>{window.__mockStages.push("getAuth");return '+(valid?'({app,currentUser:null})':'({currentUser:null})')+'};export const browserLocalPersistence={};export const setPersistence=async(auth,persistence)=>{if(persistence!==browserLocalPersistence||!auth.app)throw Error("mock identity");window.__mockStages.push("setPersistence")};export const onAuthStateChanged=(auth,cb)=>{window.__mockStages.push("authObserver");queueMicrotask(()=>{window.__mockStages.push("guestCallback");cb(null)})};export class GoogleAuthProvider{constructor(){window.__mockStages.push("provider")}setCustomParameters(value){if(value.prompt!=="select_account")throw Error("mock provider prompt");window.__mockStages.push("prompt")}};export const signInWithPopup=async(auth,provider)=>{if(!auth.app||!(provider instanceof GoogleAuthProvider))throw Error("mock identity");window.__mockStages.push("popupCancel");throw Object.assign(Error("synthetic cancel"),{code:"auth/popup-closed-by-user"})};export const signOut=async()=>{throw Error("unexpected synthetic signout")};',
 "firebase-firestore.js":'export const getFirestore=(app)=>{window.__mockStages.push("getFirestore");return '+(valid?'({app,synthetic:true})':'({synthetic:true})')+'};'
 };
}
const browser=await chromium.launch({args:["--disable-background-networking","--disable-dev-shm-usage"],proxy:{server:"http://127.0.0.1:1"}});
async function account(mode,prior,valid){
 const c=await browser.newContext({viewport:{width:390,height:844},reducedMotion:"reduce",serviceWorkers:"block"});
 const req=[],blocked=[],routeErrors=[],errors=[],events=[];
 await c.addInitScript(init,prior);const mock=mocks(valid);
 c.on("request",q=>{if(urls.includes(q.url()))req.push(q.url())});
 await c.route("**/*",async route=>{
  try{
   const q=route.request(),u=new URL(q.url()),p=safe(q.url());
   if(q.resourceType()==="media"||MEDIA.test(p)||/(?:audio|video)\//i.test(q.headers().accept||"")){blocked.push("media");return route.abort()}
   if(urls.includes(u.href)&&q.method()==="GET")return route.fulfill({status:200,contentType:"text/javascript",headers:{"Access-Control-Allow-Origin":ORIGIN},body:mock[p.split("/").at(-1)]});
   if(u.origin!==ORIGIN||!p.startsWith(PREFIX)||q.method()!=="GET"){blocked.push("offsite-or-method");return route.abort()}
   let name=p.slice(PREFIX.length);if(!name||name.endsWith("/"))name+="index.html";
   if(!Object.hasOwn(inventory.files,name))return route.fulfill({status:404,body:"unavailable"});
   return route.fulfill({status:200,contentType:mime[extname(name)]||"application/octet-stream",headers:{"Cache-Control":"no-store"},body:await bytes(name)})
  }catch(e){routeErrors.push(String(e.message).slice(0,200));try{return route.abort()}catch{}}
 });
 const p=await c.newPage();p.on("pageerror",e=>errors.push(e.message));p.on("console",m=>{const t=m.text();if(t.startsWith("__HDC_CSP_EVENT__"))events.push(JSON.parse(t.slice("__HDC_CSP_EVENT__".length)))});
 const inspect=()=>p.evaluate(()=>({stages:window.__mockStages,states:window.__mockAuthStates,attributes:window.__eventAttrs,online:navigator.onLine,button:document.querySelector("[data-account-panel-sign-in]")?{disabled:document.querySelector("[data-account-panel-sign-in]").disabled,busy:document.querySelector("[data-account-panel-sign-in]").dataset.busy??null}:null}));
 try{
  const r=await p.goto(BASE+"favourites/");assert(r?.ok()&&!r.headers()["content-security-policy"]);
  assert.equal(await p.locator('meta[http-equiv="Content-Security-Policy"]').count(),1);
  assert.equal(await p.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content"),POLICY);
  const button=p.locator("[data-account-panel-sign-in]");await button.waitFor({state:"visible"});
  await p.waitForFunction(()=>window.abpFirebase?.configured&&window.abpFirebase?.observe);
  await p.evaluate(()=>window.abpFirebase.observe(s=>{window.__mockAuthStates.push({ready:s.ready,guest:!s.user,error:s.error?.code||null})}));
  await p.waitForFunction(()=>!document.querySelector("[data-account-panel-sign-in]").disabled);
  const before=await inspect();assert(before.online);assert.equal(before.button.busy,null);
  if(prior){
   if(valid){assert.deepEqual(before.stages,["initializeApp","getAuth","getFirestore","setPersistence","authObserver","guestCallback"]);assert(before.states.some(s=>s.ready&&s.guest&&!s.error))}
   else{assert.deepEqual(before.stages,["initializeApp","getAuth","getFirestore"]);assert(before.states.some(s=>s.ready&&s.guest&&s.error==="abp/project-changed"))}
   assert.deepEqual([...new Set(req)].sort(),urls.slice().sort())
  }else{assert.deepEqual(before.stages,[],"guest no eager SDK");assert.deepEqual(req,[]);assert(before.states.some(s=>s.ready&&s.guest&&!s.error))}
  // Existing account panel action: actual user click, not direct wrapper invoke.
  await button.click();
  if(valid)await p.waitForFunction(()=>window.__mockStages.includes("popupCancel"));
  else await p.waitForFunction(()=>window.__mockStages.filter(s=>s==="initializeApp").length===2);
  await p.waitForFunction(()=>{let b=document.querySelector("[data-account-panel-sign-in]");return b&&!b.disabled&&!b.dataset.busy});
  const after=await inspect();
  if(valid){
   assert.deepEqual(after.stages,["initializeApp","getAuth","getFirestore","setPersistence","authObserver","guestCallback","provider","prompt","popupCancel"]);
   assert(after.states.every(s=>s.guest&&!s.error));
   assert.equal(await p.locator("[data-account-panel-status]").innerText(),"","cancel is not reported as a fault")
  }else{
   assert.deepEqual(after.stages,["initializeApp","getAuth","getFirestore","initializeApp","getAuth","getFirestore"]);
   assert(after.states.some(s=>s.ready&&s.guest&&s.error==="abp/project-changed"));
   assert(!after.stages.includes("popupCancel"),"mismatched mock must not reach popup")
  }
  await button.focus();assert.equal(await button.evaluate(e=>e===document.activeElement),true,"button keyboard focus remains available");
  assert.equal(after.button.disabled,false);assert.equal(after.button.busy,null);
  assert.deepEqual([...new Set(req)].sort(),urls.slice().sort());assert.equal(req.length,3,"only three exact locally fulfilled modules");
  assert.deepEqual(blocked,[]);assert.deepEqual(routeErrors,[]);assert.deepEqual(errors,[]);assert.deepEqual(events,[]);assert.deepEqual(after.attributes,[]);
  console.log(JSON.stringify({mode,pass:true,priorHint:prior,validMock:valid,before:before.stages,after:after.stages,states:after.states,syntheticModules:3,unexpectedRequests:0,violations:0,buttonRestored:true,keyboardReachable:true,realProvider:false,realAccount:false}));
 }catch(e){
  console.error(JSON.stringify({mode,pass:false,error:String(e?.message||e).slice(0,250),witness:await inspect().catch(()=>null),syntheticRequests:req.length,blocked,routeErrors,errors,violations:events}));
  throw e
 }finally{await c.close()}
}
const failures=[];
try{
 for(const [mode,prior,valid] of [["prior-mismatched-negative",true,false],["prior-correct-binding",true,true],["fresh-guest-explicit",false,true]]){
  try{await account(mode,prior,valid)}catch{failures.push(mode)}
 }
}finally{await browser.close()}
assert.deepEqual(failures,[],"all synthetic account shape/negative gates required");
console.log(JSON.stringify({passed:true,scope:"mock API-shape proof only; real SDK, authenticated staging and provider not qualified"}));
