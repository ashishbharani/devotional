#!/usr/bin/env node
/* Private no-build CSP alternative witness: exact archived Recitation entry + synthetic loopback redirects only.
 * Not a production policy, not a full route/worker/provider qualification. No remote traffic. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile,realpath} from "node:fs/promises";
import {resolve,sep} from "node:path";
import {createServer} from "node:http";
import {chromium,firefox,webkit} from "playwright";
const engine=process.env.HDC_BROWSER;assert(["chromium","firefox","webkit"].includes(engine));const browserType={chromium,firefox,webkit}[engine];
const COMMIT="a64e93effaa020dd00125a8e97855604bc131fec";
const ENTRY="javascripts/hdc-recitation-studio-fcaf31edb7d929b6.js";
const SOURCE_BLOB="874cea4663389e75fe6123a413988b2b24c3c3c3";
const HEX="fcaf31edb7d929b62560a0a43754343125574dd47355c3e67f33dbb5f0ab2ecb";
const SRI="sha256-/K8x7bfZKbYlYKCkN1Q0MSVXTdRzVcPmfzPbtfCrLss=";
const sha=b=>createHash("sha256").update(b).digest("hex");
const invRaw=await readFile(process.env.HDC_CSP_INVENTORY);assert.equal(sha(invRaw),process.env.HDC_CSP_INVENTORY_SHA);
const inv=JSON.parse(invRaw);assert.equal(inv.commit,COMMIT);assert.equal(Object.keys(inv.files).length,9101);
const root=await realpath(process.env.HDC_CSP_SITE),entryPath=await realpath(resolve(root,ENTRY));assert(entryPath.startsWith(root+sep));
const entry=await readFile(entryPath);assert.equal(entry.length,1907);assert.equal(sha(entry),HEX);assert.equal(inv.files[ENTRY],HEX);
assert.equal(createHash("sha1").update(Buffer.from("blob "+entry.length+"\0")).update(entry).digest("hex"),SOURCE_BLOB);
assert.equal("sha256-"+createHash("sha256").update(entry).digest("base64"),SRI);
const syntheticBook={chapters:[{number:1,passages:[{label:"Synthetic one",text:"Synthetic"},{label:"Synthetic two",text:"Synthetic"}]}]};
const markup='<!doctype html><meta charset="utf-8"><script id="book" type="application/json">'+JSON.stringify(syntheticBook)+'</script><select id="chapter"></select><select id="verse"></select><select id="goal"><option value="2">2</option></select><p id="passage" tabindex="-1"></p><p id="text"></p><p id="progress"></p>'+["count","reset","prev","next","smaller","larger"].map(id=>'<button id="'+id+'">'+id+'</button>').join("");
const cases={
 "exact-direct":{hash:true,path:"/devotional/entry.js",integrity:true,expect:true,redirect:false},
 "no-integrity":{hash:true,path:"/devotional/entry.js",integrity:false,expect:false,redirect:false},
 "redirect-tampered":{hash:true,path:"/devotional/redirect-bad",integrity:true,expect:false,redirect:true},
 "redirect-exact":{hash:true,path:"/devotional/redirect-good",integrity:true,expect:true,redirect:true},
 "path-direct-offproject":{project:true,path:"/other/entry.js",integrity:false,expect:false,redirect:false},
 "path-redirect-offproject":{project:true,path:"/devotional/redirect-good",integrity:false,expect:true,redirect:true},
 "self-injection":{self:true,path:"/other/unapproved.js",integrity:false,expect:false,inject:true,redirect:false}
};
const report=[];let origin,active=null;
const serve=createServer((q,r)=>{
 const url=new URL(q.url,origin),path=url.pathname;if(!active){r.writeHead(503);return r.end()}
 active.requests.push(path);
 const out=(status,type,body,headers={})=>{r.writeHead(status,{"content-type":type,"cache-control":"no-store",...headers});r.end(body)};
 if(path==="/devotional/probe.html"){
  const c=active.test,src=c.hash?"'"+SRI+"'":c.project?origin+"/devotional/":"'self'";
  const csp="default-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'; script-src "+src+"; script-src-attr 'none'; worker-src 'none'";
  return out(200,"text/html",markup+'<script src="'+c.path+'"'+(c.integrity?' integrity="'+SRI+'"':'')+'></script>',{"content-security-policy":csp});
 }
 if(path==="/devotional/entry.js"||path==="/other/entry.js")return out(200,"text/javascript",entry);
 if(path==="/devotional/redirect-good")return out(302,"text/plain","",{"location":"/other/entry.js"});
 if(path==="/devotional/redirect-bad")return out(302,"text/plain","",{"location":"/other/tampered.js"});
 if(path==="/other/tampered.js")return out(200,"text/javascript",Buffer.concat([entry,Buffer.from("\nwindow.__unapprovedExecuted=true;\n")]));
 if(path==="/other/unapproved.js")return out(200,"text/javascript","window.__unapprovedExecuted=true;");
 return out(404,"text/plain","not available");
});
await new Promise((ok,fail)=>{serve.once("error",fail);serve.listen(0,"127.0.0.1",ok)});
origin="http://127.0.0.1:"+serve.address().port;
let browser;
try{
 browser=await browserType.launch({...(engine==="chromium"?{args:["--disable-background-networking","--disable-dev-shm-usage"]}:{}),proxy:{server:"http://127.0.0.1:1",bypass:"127.0.0.1"}});
 for(const [name,test] of Object.entries(cases)){
  const requests=[];active={test,requests};
  const context=await browser.newContext({serviceWorkers:"block"}),p=await context.newPage(),offLoop=[];
  await context.route("**/*",r=>new URL(r.request().url()).origin===origin?r.continue():(offLoop.push(new URL(r.request().url()).origin),r.abort()));
  await context.addInitScript(()=>{window.__events=[];window.__scriptErrors=[];document.addEventListener("error",e=>{if(e.target?.tagName==="SCRIPT")window.__scriptErrors.push(e.target.src)},true);document.addEventListener("securitypolicyviolation",e=>window.__events.push({directive:e.effectiveDirective,blocked:e.blockedURI,disposition:e.disposition}))});
  const errors=[];p.on("pageerror",e=>errors.push(e.message));
  try{
    const response=await p.goto(origin+"/devotional/probe.html",{waitUntil:"load"});assert(response.ok());assert(response.headers()["content-security-policy"]);
    if(!test.expect&&!test.inject)await p.waitForFunction(()=>window.__scriptErrors.length>0);
    if(name==="no-integrity"||name==="path-direct-offproject")await p.waitForFunction(()=>window.__events.some(e=>e.disposition==="enforce"&&e.directive==="script-src-elem"));
    const before=await p.evaluate(()=>({scriptErrors:window.__scriptErrors,label:document.querySelector("#passage").textContent,unapproved:!!window.__unapprovedExecuted,events:window.__events}));
    const executed=before.label==="Synthetic one";
    if(executed){await p.locator("#next").click();assert.equal(await p.locator("#passage").textContent(),"Synthetic two");await p.locator("#count").click();assert.equal(await p.locator("#progress").textContent(),"1 of 2 recitations")}
    const row={name,requests:[...requests],executed,unapproved:before.unapproved,events:before.events,scriptErrors:before.scriptErrors,errors,offLoop};report.push(row);console.log(JSON.stringify(row));
    assert.equal(executed,test.expect,name+" exact source execution");assert.equal(before.unapproved,!!test.inject,name+" modified code execution");
    if(test.redirect)assert(requests.includes(test.path)&&requests.some(p=>p.startsWith("/other/")),name+" real loopback redirect response observed");
    if(name==="path-direct-offproject")assert(!requests.includes("/other/entry.js"),"direct off-project request blocked");
    if(name==="redirect-tampered")assert(!executed&&!before.unapproved,"modified redirect bytes must never execute");
    assert.deepEqual(errors,[]);assert.deepEqual(offLoop,[]);
  }finally{await context.close()}
 }
}finally{await browser?.close();await new Promise(ok=>serve.close(ok))}
console.log(JSON.stringify({candidateOnly:true,engine,syntheticLoopback:true,staticBytesTested:ENTRY,sourceBlob:SOURCE_BLOB,noProductionPolicy:true,scope:"execution integrity not request confinement",cases:report.length}));
