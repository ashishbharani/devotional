/* No-build signed source replay. Two generated files overlay only in response; no product or provider writes. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { chromium } from "playwright";
import { testLocationWorkflow } from "./test_geocoder_disabled_qualified.mjs";
const sha=b=>createHash("sha256").update(b).digest("hex"),blob=b=>createHash("sha1").update(Buffer.concat([Buffer.from("blob "+b.length+"\0"),b])).digest("hex");
const site=resolve(process.env.HDC_CSP_SITE),manifestRaw=await readFile(process.env.HDC_CSP_INVENTORY);
assert.equal(sha(manifestRaw),"a416bcc3c38ef0316b85e0716d1f01cc720b2df6bcce4c1122bb281b32eea3e5");assert.equal(sha(manifestRaw),process.env.HDC_CSP_INVENTORY_SHA);
const m=JSON.parse(manifestRaw);assert.equal(m.commit,"4f4433659efa75ef853c48337513352d9791fb20");assert.equal(Object.keys(m.files).length,9102);
const media=/\.(?:mp3|mp2|mpga|wav|wave|ogg|oga|ogv|opus|aac|m4a|m4b|flac|aif|aiff|aifc|au|snd|ac3|eac3|amr|wma|ra|mid|midi|mka|mp4|m4v|mpeg|mpg|mpeg4|webm|mov|qt|avi|mkv|wmv|flv|f4v|3gp|3g2|rm|rmvb|ts|m2ts|mts|m3u|m3u8|mpd|vtt|srt|ass|ssa|smi|sami|ttml|dfxp)$/i;
const mediaAccept=value=>/(?:^|[\s,;])(?:audio|video)\//i.test(String(value||""));
const mediaDestination=value=>/^(?:audio|video|track|media)$/i.test(String(value||""));
function rejectedMedia(path,accept,destination){let decoded;try{decoded=decodeURIComponent(path);}catch{return true;}return media.test(decoded)||mediaAccept(accept)||mediaDestination(destination);}
for(const [path,accept,dest,expected]of [
 ["/x.MP3","","",true],["/x.aiff","","",true],["/x.mpga","","",true],["/x.ogv","","",true],["/x%2Em4b","","",true],["/x.m3u8","","",true],["/x.mpd","","",true],["/x.ttml","","",true],["/asset","audio/*","",true],["/asset","application/json, video/mp4;q=0.8","",true],["/asset","","media",true],["/asset","","track",true],["/image.webp","image/webp","image",false],["/find","text/html","document",false],["/script.js","*/*","script",false]
])assert.equal(rejectedMedia(path,accept,dest),expected);

const overlays=new Map(),oldPins={"assets/panchang/location-search.json":"76bf60fbb4679cd26975a091450d3b9e590fd8b3","assets/panchang/location-controls.mjs":"b80d30b6c8a8f59deb51570a4e127ea592645ece"};
for(const [key,file,pin] of [["assets/panchang/location-search.json","scripts/fixtures/geocoder-disabled-location-search.json","6aa0402d70d307d9879aaef0182031c1dc7cf931"],["assets/panchang/location-controls.mjs","scripts/fixtures/geocoder-disabled-location-controls.mjs","a21d38ea3787f2a70bc8db3ad5bfe9c31f31469a"]]){
 const original=await readFile(resolve(site,key)),bytes=await readFile(file);assert.equal(sha(original),m.files[key]);assert.equal(blob(original),oldPins[key]);assert.equal(blob(bytes),pin);overlays.set(key,bytes);
}
assert.equal(JSON.parse(overlays.get("assets/panchang/location-search.json")).enabled,false);
const mime={".html":"text/html; charset=utf-8",".js":"text/javascript",".mjs":"text/javascript",".css":"text/css",".json":"application/json",".xml":"application/xml",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2",".wasm":"application/wasm",".webmanifest":"application/manifest+json"};
const counts={served:0,overlay:{},externalBlocked:0,mediaBlocked:0,invalid:0},errors=[],prefix="/devotional/";
const server=createServer(async(req,res)=>{
 try{
  const u=new URL(req.url,"http://127.0.0.1");if(req.method!=="GET"||!u.pathname.startsWith(prefix))return res.writeHead(404).end();
  if(rejectedMedia(u.pathname,req.headers.accept,req.headers["sec-fetch-dest"])){counts.mediaBlocked++;return res.writeHead(403).end();}
  const rel=decodeURIComponent(u.pathname.slice(prefix.length)),key=!rel||rel.endsWith("/")?rel+"index.html":rel,file=resolve(site,key);
  if(!file.startsWith(site+sep)||!Object.hasOwn(m.files,key)){counts.invalid++;return res.writeHead(404).end();}
  const actual=await readFile(file);assert.equal(sha(actual),m.files[key],key);
  let bytes=actual;if(overlays.has(key)){bytes=overlays.get(key);counts.overlay[key]=(counts.overlay[key]||0)+1;}
  if(key==="sitemap.xml"){const canonical="https://ashishbharani.github.io/devotional/";bytes=Buffer.from(actual.toString().replaceAll(canonical,base));assert.equal(bytes.toString().replaceAll(base,canonical),actual.toString());}
  counts.served++;return res.writeHead(200,{"Content-Type":mime[extname(key)]||"application/octet-stream","Cache-Control":"no-store"}).end(bytes);
 }catch(e){errors.push(e.name);return res.writeHead(500).end();}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port+prefix,origin=new URL(base).origin;
const native=await chromium.launch({proxy:{server:"http://127.0.0.1:1",bypass:"127.0.0.1"}});
const guardedBrowser={async newContext(options){
 assert.equal(options.serviceWorkers,"block","No-build test must not claim SW qualification");
 const context=await native.newContext(options);
 // This earlier generic route rejects all true external delivery. The existing
 // exact test installs its explicit mock provider route afterward; that route
 // fulfills synthetic JSON or 429 without network. No live provider is reached.
 await context.route("**/*",r=>{const req=r.request(),u=new URL(req.url()),h=req.headers();if(rejectedMedia(u.pathname,h.accept,req.resourceType())||mediaDestination(h["sec-fetch-dest"])){counts.mediaBlocked++;return r.abort();}if(u.protocol==="http:"&&u.origin===origin&&u.pathname.startsWith(prefix))return r.continue();counts.externalBlocked++;return r.abort();});
 return context;
}};
let success=false;
try{
 await testLocationWorkflow(guardedBrowser,base);
 assert.deepEqual(errors,[]);assert(counts.overlay["assets/panchang/location-search.json"]>=4&&counts.overlay["assets/panchang/location-controls.mjs"]>=4,"Both actual generated files served at least once per route/profile");
 success=true;
}finally{
 await mkdir("work",{recursive:true});await writeFile("work/geocoder-disabled-focus.json",JSON.stringify({scope:"signed live326 two-file overlay, service workers blocked; positive provider synthetic only",success,counts,oldPins,candidatePins:Object.fromEntries([...overlays].map(([k,b])=>[k,blob(b)])),manifest:sha(manifestRaw),errors},null,2)+"\n");
 console.log("GEOCODER_FOCUS",JSON.stringify({success,counts,errors}));await native.close();await new Promise(r=>server.close(r));
}
