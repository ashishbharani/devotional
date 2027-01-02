import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
const base="https://ashishbharani.github.io/devotional/";
const engine=process.env.ENGINE;
assert.ok(["chromium","firefox","webkit"].includes(engine));
const browser=await ({chromium,firefox,webkit}[engine]).launch();
const failures=[];
const safe=(u)=>u.startsWith(base)&&!(/\.(mp3|m4a|aac|ogg|oga|wav|flac|opus|mp4|webm)(?:[?#]|$)/i.test(u));
async function journey(width,theme,js){
 const ctx=await browser.newContext({viewport:{width,height:900},javaScriptEnabled:js,reducedMotion:"reduce",serviceWorkers:"block"});
 const p=await ctx.newPage();
 await ctx.route("**/*",r=>{const q=r.request();return safe(q.url())&&["GET","HEAD"].includes(q.method())&&q.resourceType()!=="media"?r.continue():r.abort();});
 const errors=[];p.on("pageerror",e=>errors.push(e.message));
 const goto=async route=>{const res=await p.goto(base+route,{waitUntil:"domcontentloaded",timeout:35000});assert.equal(res.status(),200,route);await p.locator("main h1, .md-content h1").first().waitFor({state:"attached"});if(js)await p.locator("body").evaluate((e,v)=>e.setAttribute("data-md-color-scheme",v),theme);};
 const geometry=async label=>{assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+" document overflow");};
 try{
  await goto("");await geometry("Home");
  await goto("library/");await geometry("Library");assert.equal(await p.locator(".abp-book").count(),53);assert.equal(await p.locator("[data-library-moved-title]").count(),27);
  if(js){const query=p.locator("#hdc-library-query");await query.fill("Nārāyaṇīya");assert.equal(await p.locator("[data-library-count]").textContent(),"0 Library titles · 1 Sacred Reader title");assert.equal(await p.locator("[data-library-shelves]").isVisible(),false);await query.fill("");assert.equal(await p.locator("[data-library-shelves]").isVisible(),true);}
  await goto("reader/chandogya-upanishad/chapter-1/");await geometry("Reader");
  assert.equal(await p.locator("[data-reader-passage]").count(),25);assert.equal(await p.locator("#chandogya-1-1-1 > .hdc-verse").getAttribute("lang"),"sa");
  const credits=p.locator("details").filter({has:p.getByText("Edition and reuse",{exact:true})});await credits.locator("summary").press("Enter");assert.ok(await credits.getByRole("link",{name:"Source manifest"}).isVisible());assert.match(await credits.innerText(),/CC BY-SA/i);
  await goto("find/?w=bake+bihari");await geometry("Find");
  if(js){await p.waitForFunction(()=>document.querySelector("#abp-results tr")?.textContent,null,{timeout:35000});assert.match(await p.locator("#abp-search-identities").textContent(),/Banke Bihari/);const input=p.locator("#abp-q");await input.fill("शिव कवच");await input.press("Enter");await p.waitForFunction(()=>document.querySelector("#abp-search-identities")?.textContent.includes("Shiva"),null,{timeout:35000});assert.ok(await p.locator("#abp-results tr").count()>0);assert.deepEqual(errors,[]);}
  console.log("PASS",engine,width,theme,js?"JS":"no-JS","Home/Library/Reader/Find, no audio or state writes");
 }finally{await ctx.close();}
}
try{console.log("Engine",engine,browser.version());for(const width of [320,768,1440])for(const theme of ["abp-light","abp-dark"]){try{await journey(width,theme,true);}catch(e){failures.push({width,theme,error:String(e)});console.error("FAIL",engine,width,theme,String(e));}}
 try{await journey(320,"abp-light",false);}catch(e){failures.push({width:320,js:false,error:String(e)});console.error("FAIL no-JS",engine,String(e));}
 assert.equal(failures.length,0,JSON.stringify(failures));
}finally{await browser.close();}
