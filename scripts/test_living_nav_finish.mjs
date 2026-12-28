import assert from "node:assert/strict";
import {createHash} from "node:crypto";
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

const parentRoutes=[
 ["date-converter/","panchang"],
 ["tools/indian-ephemeris/","panchang"],
 ["tools/offline-shelf/","tools"],
 ["tools/seasonal-practice/","tools"],
];
async function checkToolParents(p){
 for(const [route,room] of parentRoutes){
  assert((await p.goto(base+route)).ok(),route);
  const content=p.locator('.abp-page[data-hdc-active-room]');
  assert.equal(await content.getAttribute("data-hdc-active-room"),room,route+" primary room");
  const local=p.getByRole("navigation",{name:"Tool navigation",exact:true});
  assert(await local.isVisible(),route+" local navigation is missing");
  assert((await local.locator('[aria-current="page"]').innerText()).trim(),route+" current title");
  const tools=local.getByRole("link",{name:"All tools",exact:true});
  assert.equal(await tools.evaluate(a=>a.href),base+"tools/",route+" Tools directory");
  const back=local.getByRole("link",{name:"Back to Panchang",exact:true});
  assert.equal(await back.count(),room==="panchang"?1:0,route+" calendar-only parent");
  const control=room==="panchang"?back:tools;
  assert(await control.isVisible(),route+" named parent is not visible");
  await control.press("Enter");
  await p.waitForURL(base+(room==="panchang"?"panchang/":"tools/"));
 }
}
try{
 for(const width of [320,390,1440]){
  const p=await browser.newPage({viewport:{width,height:850},deviceScaleFactor:1.5,serviceWorkers:"block"});
  await p.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
  for(const route of ["about/","legal/","tools/","find/","library/","panchang/","reader/bhagavad-gita/"]){
   assert((await p.goto(base+route)).ok());
   assert.equal(await p.locator("[data-share-page]").count(),0,route+" retains public page sharing");
   assert.equal(await p.locator("#festival-appearance").isVisible(),route==="tools/",route+" Festival Appearance placement");
   const newIcon=p.locator(".hdc-emblem-living-light");
   assert.equal(await newIcon.count(),1); if(width>380)assert(await newIcon.isVisible(),route+" emblem not visible");
   const emblem=await newIcon.evaluate(async x=>{await x.decode();const bytes=await (await fetch(x.currentSrc)).blob();const bitmap=await createImageBitmap(bytes);const dimensions=[bitmap.width,bitmap.height];bitmap.close();return {url:x.currentSrc,dimensions,display:x.naturalWidth};});
   const variants=[
    [base+"assets/images/hdc-brand/header-living-light-128-77fbaeefa5654685.webp",128],
    [base+"assets/images/hdc-brand/header-living-light-256-cb9931cfb9037f4d.webp",256]
   ];
   const chosen=variants.find(([url])=>url===emblem.url);
   assert(chosen,route+" responsive emblem source");
   assert.deepEqual(emblem.dimensions,[chosen[1],chosen[1]],route+" decoded emblem dimensions");
   assert(emblem.display>0,route+" visible decoded emblem");
   // The approved sapphire tab/launcher treatment does not replace the
   // separate original Living Light header emblem.
   assert.equal(await newIcon.evaluate(x=>x.src),base+"assets/living-light/31adb186ec68cff4.png",route+" original header emblem");
   const activeIcons=[
    {rel:"icon",href:base+"assets/images/hdc-brand/favicon-sapphire-48-31adb186-v2.png",sizes:"48x48",type:"image/png"},
    {rel:"icon",href:base+"assets/images/hdc-brand/pwa-sapphire-192-31adb186-v2.png",sizes:"192x192",type:"image/png"},
    {rel:"apple-touch-icon",href:base+"assets/images/hdc-brand/apple-touch-sapphire-180-31adb186-v2.png",sizes:"180x180",type:""}
   ];
   assert.deepEqual(await p.locator('head link[rel="icon"],head link[rel="apple-touch-icon"]').evaluateAll(links=>links.map(x=>({rel:x.rel,href:x.href,sizes:x.sizes.value,type:x.type}))),activeIcons,route+" exact approved browser and Apple icons");
   if(width===320&&route==="about/"){
    // The exact URLs are checked on every route; fetch the served bytes once
    // through the test's own server, including the unchanged header emblem.
    const pinned=[
     [activeIcons[0].href,"5121de76c580fc50ba504512e7237d58db9745e1e80b276e6f7085ccca955e75"],
     [activeIcons[1].href,"8f99ebbb163965b205185083b0663f2bc42712f248317300435573340f5f45ee"],
     [activeIcons[2].href,"05afd22275a8f0fa1c4dc2bad50b2fccdcdb0a6ccdff18c184ad21310f658e7a"],
     [base+"assets/living-light/31adb186ec68cff4.png","31adb186ec68cff43440efac1abaaec547d698dc8c8eb3a20de247ca7860171c"],
     [base+"assets/images/hdc-brand/header-living-light-128-77fbaeefa5654685.webp","77fbaeefa565468502e8c43e189d672b37c743525d7e36953bb6090fc80e9e85"],
     [base+"assets/images/hdc-brand/header-living-light-256-cb9931cfb9037f4d.webp","cb9931cfb9037f4d07407f93c3cd977169c90a136163fe8c771067961f4c5a8f"]
    ];
    for(const [url,digest] of pinned){const response=await p.request.get(url);assert.equal(response.status(),200,url);assert.equal(createHash("sha256").update(await response.body()).digest("hex"),digest,url);}
   }
   assert.equal(await p.locator(".hdc-emblem-desktop,.hdc-emblem-light,.hdc-emblem-dark").count(),0);
   for(const mode of ["abp-light","abp-dark"]){
    await p.evaluate(m=>document.body.setAttribute("data-md-color-scheme",m),mode);
    const colour=await p.evaluate(()=>{
      const menu=getComputedStyle(document.querySelector(".abp-menu-toggle")).color;
      const tools=document.querySelector('.hdc-bottom-navigation a[data-dock-tools] .hdc-icon');
      return {menu,tools:getComputedStyle(tools).color,scroll:document.documentElement.scrollWidth};
    });
    assert.equal(colour.menu,"rgb(230, 240, 251)",route+" old burgundy");
    // The refined Soft dock uses its exact approved brass accent on indigo,
    // alongside the existing blue/ice variants. Do not allow legacy red.
    const approvedToolColours=["rgb(35, 79, 121)","rgb(191, 215, 243)","rgb(240, 246, 255)","rgb(231, 196, 138)","rgb(16, 38, 74)"];
    assert(approvedToolColours.includes(colour.tools),JSON.stringify(colour));
    assert(colour.scroll<=width+1,route+" overflow "+width);
   }
   if(width===390&&route==="tools/"){
    assert(await p.locator('.hdc-bottom-navigation > :is(a,button)').evaluateAll(buttons=>buttons.every(b=>getComputedStyle(b).borderInlineStartColor==='rgba(0, 0, 0, 0)')),"Mobile dock still has tile seams");
    const tile=p.getByRole("navigation",{name:"Site tools",exact:true}).getByRole("link",{name:"Find a work",exact:true});
    assert.equal(await tile.evaluate(x=>getComputedStyle(x).borderTopColor),'rgba(0, 0, 0, 0)');
    await p.keyboard.press('Tab');
    await tile.focus();
    assert.equal(await tile.evaluate(x=>getComputedStyle(x).outlineStyle),'solid');
   }
   if(route==="tools/"){
    assert.equal(await p.locator(".abp-sacred-intro>.abp-sacred-emblem").first().isVisible(),false,"Unwanted circular intro badge remains visible");
    const motto=p.locator('.dhc-tools-chamber .dhc-chamber-motto.abp-sr');
    assert.equal(await p.getByRole('heading',{name:'Tools',level:1,exact:true}).count(),1,'Plain Tools heading');
    assert.equal((await p.locator('.dhc-tools-chamber .dhc-chamber-kicker').textContent()).trim(),'Royal Vedic Knowledge Chamber','Existing chamber identity remains as its subtitle');
    assert.equal(await motto.count(),1,'Original motto preserved once in the approved chamber');
    assert.equal((await motto.textContent()).trim(),'Explore · Read · Listen · Learn · Devote');
    assert.equal(await motto.getAttribute('aria-hidden'),null,'Screen-reader motto must remain available');
    assert(await p.locator('nav[aria-label="Site tools"] a').first().evaluate(x=>getComputedStyle(x).backgroundImage.includes("radial-gradient")),"Tools satin finish is missing");
   }
   if(route==="tools/"){
    const style=await p.evaluate(()=>({grid:getComputedStyle(document.querySelector('nav[aria-label="Site tools"] ul')).display,
      button:getComputedStyle(document.querySelector('.abp-search-form button')).color}));
    assert.equal(style.grid,"grid","The redesign stylesheet bundle must reach the Tools grid");
    assert(!["rgb(87, 20, 40)","rgb(89, 8, 23)"].includes(style.button),"Tools actions must not use legacy burgundy");
   }
   if(width===390&&["about/","tools/"].includes(route)&&process.env.HDC_NAV_EVIDENCE){
    await p.evaluate(()=>document.body.setAttribute("data-md-color-scheme","abp-light"));
    await p.screenshot({path:process.env.HDC_NAV_EVIDENCE+"/"+route.slice(0,-1)+".jpg",type:"jpeg",quality:89});
   }
  }
  if(width===320||width===1440)await checkToolParents(p);
  if(width<=390){
   const followups=[["find/?w=Hanuman+Chalisa","#abp-q"],["panchang/",".hdc-panchang-glance"]];
   for(const [route,selector] of followups){
    await p.goto(base+route);
    const work=p.locator(selector);
    const box=await work.boundingBox();
    assert(box&&box.y<760,route+" tool is buried on mobile: "+JSON.stringify(box));
    assert(await work.evaluate(element=>Boolean(element.compareDocumentPosition(document.querySelector(".sc-room-rail"))&Node.DOCUMENT_POSITION_FOLLOWING)),route+" artwork appears before the tool");
   }
   await p.goto(base+"#reader");
   const read=p.getByRole("link",{name:"Open this passage in the Sacred Reader",exact:true});
   const entry=await read.boundingBox();
   assert(entry&&entry.y+entry.height<800,"Reading action is below the phone fold");
   await p.evaluate(()=>{localStorage.setItem("hdc-reader-v1",JSON.stringify({read:true,other:{keep:1}}));});
   await p.locator("#save-preview-verse").click();
   assert.equal(await p.locator("#save-preview-verse").getAttribute("aria-pressed"),"true");
   await read.click();
   await p.waitForURL(base+"reader/bhagavad-gita/chapter-2/#gita-2-47");
   const mark=p.locator("[data-bookmark]");
   await p.waitForFunction(()=>document.querySelector("[data-bookmark]")?.getAttribute("aria-pressed")==="true");
   await mark.click();
   await p.goto(base+"#reader");
   assert.equal(await p.locator("#save-preview-verse").getAttribute("aria-pressed"),"false");
   assert.deepEqual(await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem("hdc-reader-v1"));return {read:s.read,other:s.other}}),{read:true,other:{keep:1}});
  }
  if(width===390){
   for(const room of ["library","reader","panchang"]){
    await p.goto(base+"#"+room);
    const skip=p.getByRole("link",{name:"Skip to devotional content",exact:true});
    await skip.focus();await p.keyboard.press("Enter");
    assert.equal(new URL(p.url()).hash,"#"+room,"Skip must not replace room hash");
    assert.equal(await p.evaluate(()=>document.activeElement.id),"main");
    await p.reload();await p.locator("#"+room).waitFor({state:"visible"});
   }
   await p.goto(base);
   await p.waitForFunction(()=>getComputedStyle(document.querySelector(".atlas-tile")).borderTopColor==="rgba(0, 0, 0, 0)");
   assert.equal(await p.locator(".atlas-tile").first().evaluate(x=>getComputedStyle(x).borderTopColor),"rgba(0, 0, 0, 0)");
   assert.equal(await p.locator(".atlas-tile .atlas-thumb").first().evaluate(x=>getComputedStyle(x).borderTopColor),"rgba(0, 0, 0, 0)");
   await p.locator('#screen-comfort').click();
   await p.locator('#light-mode').click();
   await p.keyboard.press('Escape');
   await p.goto(base+"about/");
   assert.equal(await p.locator('body').getAttribute('data-md-color-scheme'),'abp-dark');
   assert.equal(await p.locator('#living-chrome-colour').getAttribute('content'),'#102642');
   await p.locator('label[for="__palette_0"]').click();
   await p.goto(base);
   assert(await p.locator('html[data-light]').count(),'Inner palette must carry back to the homepage');
   await p.goto(base+"about/");
   await p.locator('.hdc-bottom-navigation a[data-dock-tools]').click();
   await p.waitForURL(base+"tools/");
   assert(await p.locator('.ll-tools-grid').isVisible());
   await p.goto(base+"about/");
   await p.locator('.abp-menu-toggle').click();
   const menu=p.getByRole("navigation",{name:"Main navigation",exact:true});
   await menu.getByRole("button",{name:/^tools$/i}).click();
   assert(await menu.getByRole("link",{name:"Site tools",exact:true}).isVisible());
   await menu.getByRole("link",{name:"Festival appearance",exact:true}).click();
   await p.waitForURL(base+"tools/#festival-appearance");
   const appearance=p.locator("#festival-appearance");
   assert(await appearance.isVisible());
   await p.waitForFunction(()=>document.getElementById("festival-appearance").open);
   await p.goto(base+"master-index/");
   assert.equal(await p.locator("[data-share-page]").count(),0);
   assert.equal(await p.getByText("Festival appearance",{exact:true}).filter({visible:true}).count(),0);
   assert.equal(await p.locator("#festival-appearance").isVisible(),false);
   const home=p.locator(".hdc-header :is(.md-logo,.hdc-brand-home):visible");
   assert.equal(await home.count(),1);
   assert.equal(await home.getAttribute("target"),"_self");
   await p.evaluate(()=>window.beforeDhcHomeReturn=true);
   await home.click();
   await p.waitForURL(base);
   await p.locator("#ghat-home-title").waitFor({state:"visible"});
   assert.equal(await p.evaluate(()=>window.beforeDhcHomeReturn),undefined);
   assert.equal(await p.locator("#welcome").isVisible(),true);
   assert.equal(await p.locator("#darshan").isVisible(),false);
  }
  await p.close();
 }
 const noScript=await browser.newContext({viewport:{width:390,height:844},javaScriptEnabled:false,serviceWorkers:"block"});
 const p=await noScript.newPage();
 await p.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
 for(const [label,route,selector] of [["Find","find/","#abp-q"],["Library","library/","#hdc-library-query"],["Reader","reader/","[data-reader-edition]"],["Panchang","panchang/",".hdc-panchang-glance"]]){
  await p.goto(base);
  const link=p.locator(".taskbar .tabs").getByRole("link",{name:label,exact:true});
  await link.click();await p.waitForURL(base+route);
  assert(await p.locator(selector).count(),label+" native no-JavaScript destination missing");
 }
 await p.goto(base);
 await p.locator(".taskbar .tabs").getByRole("link",{name:"Darshan",exact:true}).click();
 assert(await p.locator("#darshan").isVisible(),"Darshan CSS fallback should still be visible");
 await checkToolParents(p);
 await noScript.close();
 console.log("PASS named direct-entry tool parents and current titles at phone and desktop widths, including no JavaScript");
 console.log("PASS all 7 route families, shared emblem, browser icon and blue Tools/menu controls at 320/390/1440, both modes");
}finally{await browser.close();server.close();}
