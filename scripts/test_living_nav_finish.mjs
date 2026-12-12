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
   assert.equal(await newIcon.evaluate(async x=>{await x.decode();return x.naturalWidth}),256);
   assert.equal(await p.locator('link[rel="icon"][href$="31adb186ec68cff4.png"]').count(),1);
   assert.equal(await p.locator(".hdc-emblem-desktop,.hdc-emblem-light,.hdc-emblem-dark").count(),0);
   for(const mode of ["abp-light","abp-dark"]){
    await p.evaluate(m=>document.body.setAttribute("data-md-color-scheme",m),mode);
    const colour=await p.evaluate(()=>{
      const menu=getComputedStyle(document.querySelector(".abp-menu-toggle")).color;
      const tools=document.querySelector('.hdc-bottom-navigation button[aria-label="Open Tools menu"] .hdc-icon');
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
    assert(await p.locator(".abp-sacred-intro").getByText("Explore · Read · Listen · Learn · Devote",{exact:true}).isVisible());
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
  if(width===390){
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
   await p.locator('.hdc-bottom-navigation button[aria-label="Open Tools menu"]').click();
   const menu=p.getByRole("navigation",{name:"Main navigation",exact:true});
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
   const home=p.locator(".hdc-bottom-navigation").getByRole("link",{name:"Home",exact:true});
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
 console.log("PASS all 7 route families, shared emblem, browser icon and blue Tools/menu controls at 320/390/1440, both modes");
}finally{await browser.close();server.close();}
