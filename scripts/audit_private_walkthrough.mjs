import assert from "node:assert/strict";
import {createServer} from "node:http";
import {createReadStream, statSync} from "node:fs";
import {resolve, sep, extname} from "node:path";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||"playwright");
const build=resolve(process.env.HDC_SITE_DIR||"site");
const mime={".html":"text/html;charset=utf-8",".css":"text/css",".js":"text/javascript",".json":"application/json",".woff2":"font/woff2",".webp":"image/webp",".png":"image/png"};
const server=createServer((req,res)=>{
  const u=new URL(req.url,"http://local");
  if(!u.pathname.startsWith("/devotional/"))return res.writeHead(404).end();
  const p=decodeURIComponent(u.pathname.slice("/devotional/".length));
  const f=resolve(build,p.endsWith("/")||!p?p+"index.html":p);
  if(!f.startsWith(build+sep))return res.writeHead(404).end();
  try{if(!statSync(f).isFile())return res.writeHead(404).end();}
  catch{return res.writeHead(404).end();}
  res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});
  createReadStream(f).pipe(res);
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port+"/devotional/";
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});


const routes=["","find/","ask-library/","a-z/","master-index/","explore/","library/","reader/","reader/bhagavad-gita/chapter-2/",
 "reader/valmiki-ramayana/","reader/ramcharitmanas/","reader/mahabharata/","panchang/","hindu-calendar/","date-converter/",
 "tools/indian-ephemeris/","japa-counter/","favourites/","journeys/","tools/","tools/feedback/","works/hanuman-chalisa/",
 "about/","foreword/","legal/","legal/privacy/","disclaimer/"];
const reports=[];
try{
 for(const width of [320,1440]){
  const p=await browser.newPage({viewport:{width,height:850},serviceWorkers:"block",reducedMotion:"reduce"});
  let errors=[],outside=[],failures=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.on("response",r=>{if(r.status()>=400&&r.url().startsWith(base))failures.push([r.status(),r.url().slice(base.length)]);});
  await p.route("**/*",r=>{const u=r.request().url();if(u.startsWith(base))return r.continue();outside.push(new URL(u).hostname);return r.abort();});
  for(const route of routes){
   errors=[];outside=[];failures=[];
   const response=await p.goto(base+route,{waitUntil:"domcontentloaded"});
   await p.waitForTimeout(160);
   const layout=await p.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth,title:document.title,
     heading:[...document.querySelectorAll("h1")].find(e=>e.getClientRects().length)?.textContent.trim(),
     images:[...document.images].filter(i=>i.getClientRects().length&&!i.closest("[hidden],dialog:not([open])")&&i.complete&&!i.naturalWidth&&i.loading!=="lazy").map(i=>i.getAttribute("src"))}));
   reports.push({width,route,status:response.status(),...layout,errors:[...errors],outside:[...new Set(outside)],failures:[...failures]});
  }
  await p.close();
 }
 console.log(JSON.stringify(reports));
}finally{await browser.close();server.close();}
