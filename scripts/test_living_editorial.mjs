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
const legal=["legal/","disclaimer/","legal/browser/","legal/contributions/","legal/copyright/","legal/disclaimer/","legal/editorial/","legal/grievance/","legal/privacy/","legal/rights/","legal/security/","legal/terms/"];
try{
 for(const width of [320,390,1440]){
  const p=await browser.newPage({viewport:{width,height:870},serviceWorkers:"block",deviceScaleFactor:1.5});
  await p.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
  for(const [route,title] of [["about/","About Divine Hindu Cosmos"],["foreword/","Foreword"],["legal/","Legal, Privacy & Compliance Centre"]]){
   const response=await p.goto(base+route);assert(response.ok());
   assert(await p.locator(".ll-editorial-body").getByRole("heading",{name:title,exact:true}).isVisible());
   for(const mode of ["abp-light","abp-dark"]){
    await p.evaluate(m=>document.body.setAttribute("data-md-color-scheme",m),mode);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),route+" "+width+" "+mode);
   }
   if(width===390&&process.env.HDC_EDITORIAL_EVIDENCE){
    await p.evaluate(()=>document.body.setAttribute("data-md-color-scheme","abp-light"));
    await p.screenshot({path:process.env.HDC_EDITORIAL_EVIDENCE+"/"+route.slice(0,-1)+".jpg",type:"jpeg",quality:92});
   }
  }
  if(width===390){
   for(const route of legal){
    assert((await p.goto(base+route)).ok());
    assert(await p.locator("[data-legal-policy-body] h1").isVisible(),route);
   }
   await p.goto(base+"disclaimer/");
   const fragment=p.locator('[data-legal-policy-body] #clause-73');
   assert(await fragment.count());
   await p.locator('.abp-info-contents summary').click();
   await p.locator('.abp-info-contents a[href$="#clause-73"]').click();
   await p.waitForURL(/#clause-73$/);
   await p.goto(base);
   for(const route of ["about/","foreword/","legal/"])assert(await p.locator('.foundation a[href="'+route+'"]').count());
  }
  await p.close();
 }
 console.log("PASS About, Foreword, all 12 legal routes, clause links and 3 responsive widths in both modes");
}finally{await browser.close();server.close();}
