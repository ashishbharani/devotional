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
 const goto=async route=>{const res=await p.goto(base+route,{waitUntil:"domcontentloaded",timeout:35000});assert.equal(res.status(),200,route);await p.locator("main h1, .md-content h1").first().waitFor({state:"attached"});const deadline=Date.now()+20000;let sheet;do{sheet=await p.evaluate(()=>{const all=[...document.querySelectorAll('link[rel="stylesheet"]')];const bundle=all.find(x=>/\/stylesheets\/hdc-preview-[a-f0-9]{16}\.css$/.test(x.href));return {count:all.length,ready:all.length>0&&all.every(x=>!!x.sheet),bundle:!!bundle,head:!!bundle&&document.head.contains(bundle),renderBlocking:!!bundle&&!bundle.disabled&&(!bundle.media||bundle.media==="all"),pending:all.filter(x=>!x.sheet).map(x=>x.href.split("/").pop())};});if(sheet.ready)break;await new Promise(r=>setTimeout(r,25));}while(Date.now()<deadline);assert.ok(sheet.ready,"required origin stylesheets not ready: "+JSON.stringify(sheet));if(route.startsWith("reader/chandogya-upanishad/"))assert.ok(sheet.bundle&&sheet.head&&sheet.renderBlocking,"required Reader shared stylesheet must be render-blocking in HEAD: "+JSON.stringify(sheet));console.log("STYLESHEET_READY",engine,route||"home",sheet.count);if(js)await p.locator("body").evaluate((e,v)=>e.setAttribute("data-md-color-scheme",v),theme);};
 const geometry=async label=>{const snap=()=>p.evaluate(()=>{const W=innerWidth;const full=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return {tag:e.tagName,id:e.id,cls:typeof e.className==="string"?e.className:"",left:r.left,right:r.right,width:r.width,scroll:e.scrollWidth,client:e.clientWidth,overflowX:s.overflowX,display:s.display,position:s.position,whiteSpace:s.whiteSpace,overflowWrap:s.overflowWrap,fontFamily:s.fontFamily,minWidth:s.minWidth};};const offenders=[...document.querySelectorAll("*")].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().right>W+1).map(e=>({node:full(e),parents:[e.parentElement,e.parentElement?.parentElement].filter(Boolean).map(full)})).sort((a,b)=>b.node.right-a.node.right).slice(0,12);return {W,scrollWidth:document.documentElement.scrollWidth,ready:document.readyState,font:document.fonts.status,elapsed:performance.now(),offenders,styles:[...document.querySelectorAll('link[rel="stylesheet"]')].map(x=>[x.href.split("/").pop(),!!x.sheet])};});const initial=await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);if(!initial){console.log("EARLY_OVERFLOW "+JSON.stringify({engine,label,...await snap()}));await new Promise(r=>setTimeout(r,350));console.log("LATER_OVERFLOW "+JSON.stringify({engine,label,...await snap()}));}assert.ok(initial,label+" document overflow");};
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
try{console.log("Engine",engine,browser.version());for(let attempt=1;attempt<=4;attempt++){try{await journey(320,"abp-light",false);console.log("PASS_NO_JS_ATTEMPT",engine,attempt);}catch(e){failures.push({attempt,width:320,js:false,error:String(e)});console.error("FAIL_NO_JS_ATTEMPT",engine,attempt,String(e));}}
 assert.equal(failures.length,0,JSON.stringify(failures));
}finally{await browser.close();}
