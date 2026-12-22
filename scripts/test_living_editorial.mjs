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
// These are existing canonical actions, moved before long editorial prose.
const guides=[
 ["deities/","categories/01-deities-sub-deities-and-divine-forms/"],
 ["devotional-forms/","categories/10-devotional-literary-forms-and-genres/"],
 ["festivals-and-observances/","categories/07-festivals-vratas-jayantis-and-observances/"],
 ["maheshwari/","find/?w=Maheshwari"],
 ["rituals-and-worship/","categories/08-rituals-worship-samskaras-and-liturgical-procedures/"],
 ["sacred-geography/","categories/09-sacred-geography-tirthas-and-pilgrimage/"],
 ["sacred-shrines/","categories/04-temples-shakti-peethas-and-sacred-shrines/"],
 ["saints-and-bhakti-poets/","categories/06-saints-gurus-acharyas-siddhas-and-bhakti-poets/"],
 ["scriptures-and-editions/","reader/"],
 ["childrens-story-corner/","guides/childrens-story-corner/#the-welcome-in-the-forest","The welcome in the forest"],
 ["community-atlas/","guides/community-atlas/#kamakhya","Assam · Ambubachi at Kamakhya"],
 ["manuscript-folios/","guides/scriptures-and-editions/","Return to Scriptures and textual traditions"]
];
async function checkGuide(page,width,guide,js){
 const [route,destination,ordinaryLink]=guide,href=base+"guides/"+route;
 const response=await page.goto(href);assert(response.ok(),route);
 const context=page.locator('[data-editorial-context] a');
 assert.equal(await context.count(),1,route+" collection context");
 assert.equal(await context.evaluate(a=>a.href),base+"explore/#collection-reading-guides");
 const action=ordinaryLink?page.getByRole("link",{name:ordinaryLink,exact:true}):page.locator("a[data-editorial-primary]");
 assert.equal(await action.count(),1,route+" clear action");
 assert.equal(await action.evaluate(a=>a.href),base+destination);
 assert(await action.isVisible(),route+" available to guests");
 for(const mode of ["abp-light","abp-dark"]){
  if(js)await page.evaluate(m=>document.body.setAttribute("data-md-color-scheme",m),mode);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),route+" "+width+" "+mode);
  if(!ordinaryLink){
   const b=await action.boundingBox();
   assert(b&&b.width>=44&&b.height>=44,route+" touch target");
   assert(b.x>=-1&&b.x+b.width<=width+1,route+" action fits viewport");
   const position=await action.evaluate(a=>{
    const h1=a.closest("article")?.querySelector("h1")||document.querySelector("main h1");
    const h2=a.closest("article")?.querySelector("h2")||document.querySelector("main h2");
    return !!h1&&!!h2&&!!(h1.compareDocumentPosition(a)&Node.DOCUMENT_POSITION_FOLLOWING)&&!!(a.compareDocumentPosition(h2)&Node.DOCUMENT_POSITION_FOLLOWING);
   });
   assert(position,route+" action follows title and precedes first section");
  }
 }
 await action.focus();
 assert(await action.evaluate(a=>document.activeElement===a),route+" keyboard focus");
 await page.keyboard.press("Enter");
 await page.waitForURL(base+destination);
 if(!destination.includes("#"))assert((await page.locator("h1").count())>0,route+" opens content");
 if(destination.includes("#")){
  const id=destination.split("#")[1];assert(await page.locator("#"+id).isVisible(),route+" opens section");
 }
}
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
 for(const [width,js] of [[320,true],[1440,true],[390,false]]){
  const page=await browser.newPage({viewport:{width,height:870},serviceWorkers:"block",javaScriptEnabled:js});
  await page.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
  for(const guide of guides)await checkGuide(page,width,guide,js);
  await page.close();
  console.log("PASS all 12 Guides at "+width+"px, "+(js?"Light/Dark, keyboard":"no JavaScript, keyboard")+", exact contextual landing");
 }
 console.log("PASS About, Foreword, all 12 legal routes, clause links and 3 responsive widths in both modes");
}finally{await browser.close();server.close();}
