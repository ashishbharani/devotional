/* Literal native Chromium offline probe. No app/SW, no route interception or fake flags. */
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {createServer} from "node:http";
const {chromium}=createRequire(import.meta.url)(process.env.HDC_GEOCODER_PLAYWRIGHT||"playwright");
const expectedVersion=process.env.HDC_GEOCODER_BROWSER_VERSION||"151.0.7922.34";
const sockets={online:0,offline:0,restored:0},errors=[];
const server=createServer((req,res)=>{
 if(req.method!=="GET"){errors.push("method");return res.writeHead(405).end();}
 if(req.url==="/literal")return res.writeHead(200,{"Content-Type":"text/html","Cache-Control":"no-store"}).end("<!doctype html><title>Literal offline probe</title><p>No script or service worker</p>");
 if(req.url==="/favicon.ico")return res.writeHead(404).end();
 const key=req.url.match(/^\/socket\?(online|offline|restored)$/)?.[1];
 if(!key){errors.push("unexpected-path");return res.writeHead(404).end();}
 sockets[key]++;return res.writeHead(200,{"Content-Type":"text/plain","Cache-Control":"no-store"}).end("synthetic-socket");
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({proxy:{server:"http://127.0.0.1:1",bypass:"127.0.0.1"}});
const ctx=await browser.newContext({serviceWorkers:"block"});
const requests=[];
ctx.on("request",r=>{const u=new URL(r.url());if(u.origin!==origin||r.resourceType()==="media")errors.push("external-or-media");else requests.push(u.pathname);});
let result;
const fetchTest=(page,label)=>page.evaluate(async url=>{try{const r=await fetch(url,{cache:"no-store"});return {status:r.status,text:await r.text()};}catch(e){return {rejected:e.name};}},origin+"/socket?"+label);
async function nativeState(page,expected){
 // Exact state poll, not a sleep or replacement of the native flag.
 const deadline=Date.now()+5000;
 let actual;
 do{actual=await page.evaluate(()=>navigator.onLine);if(actual===expected)return actual;await new Promise(r=>setTimeout(r,50));}while(Date.now()<deadline);
 return actual;
}
try{
 assert.equal(browser.version(),expectedVersion);
 const page=await ctx.newPage();await page.goto(origin+"/literal");assert.equal(await nativeState(page,true),true);
 assert.deepEqual(await fetchTest(page,"online"),{status:200,text:"synthetic-socket"});assert.equal(sockets.online,1);
 await ctx.setOffline(true);
 const existing=await nativeState(page,false);
 assert.deepEqual(await fetchTest(page,"offline"),{rejected:"TypeError"});assert.equal(sockets.offline,0);
 const newborn=await ctx.newPage();
 const fresh=await nativeState(newborn,false);
 await ctx.setOffline(false);
 assert.equal(await nativeState(page,true),true);
 assert.equal(await nativeState(newborn,true),true);
 assert.deepEqual(await fetchTest(page,"restored"),{status:200,text:"synthetic-socket"});assert.equal(sockets.restored,1);
 assert.deepEqual(errors,[]);
 assert.equal(existing,false,"Existing native flag must truthfully change");
 // Only the precise upstream Chromium newborn-offline flag regression
 // after positive/negative actual socket evidence permits isolated newer engine.
 result={browser:browser.version(),existing,fresh,sockets,errors,requests,nativeRegression:fresh===true};
 console.log("NATIVE_OFFLINE_PREFLIGHT",JSON.stringify(result));
 if(fresh===true){
   assert.equal(expectedVersion,"151.0.7922.34","New stable engine must pass, not fall back again");
   process.exitCode=42;
 }else assert.equal(fresh,false);
}finally{await ctx.close();await browser.close();await new Promise(r=>server.close(r));}
