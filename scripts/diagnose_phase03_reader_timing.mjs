import { chromium, firefox, webkit } from "playwright";
const engine=process.env.ENGINE;
const base="https://ashishbharani.github.io/devotional/";
const browser=await ({chromium,firefox,webkit}[engine]).launch();
try{
 for(const width of [320]){
  const ctx=await browser.newContext({viewport:{width,height:900},javaScriptEnabled:false,reducedMotion:"reduce",serviceWorkers:"block"});
  await ctx.route("**/*",r=>{const q=r.request();return q.url().startsWith(base)&&["GET","HEAD"].includes(q.method())&&q.resourceType()!=="media"&&!/\.(mp3|m4a|aac|ogg|oga|wav|flac|opus|mp4|webm)(?:[?#]|$)/i.test(q.url())?r.continue():r.abort()});
  const p=await ctx.newPage();
  try{
   for(const route of ["","library/"]){await p.goto(base+route,{waitUntil:"domcontentloaded",timeout:35000});await p.locator("main h1, .md-content h1").first().waitFor({state:"attached"});}
   const response=await p.goto(base+"reader/chandogya-upanishad/chapter-1/",{waitUntil:"domcontentloaded",timeout:35000});
   await p.locator("main h1, .md-content h1").first().waitFor({state:"attached"});
   if(response.status()!==200)throw Error("Reader HTTP "+response.status());
   const snapshot=async phase=>{const data=await p.evaluate(()=>{
    const W=innerWidth;
    const full=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return {tag:e.tagName,id:e.id,cls:typeof e.className==="string"?e.className:"",left:+r.left.toFixed(2),right:+r.right.toFixed(2),width:+r.width.toFixed(2),scroll:e.scrollWidth,client:e.clientWidth,display:s.display,position:s.position,overflowX:s.overflowX,minWidth:s.minWidth,maxWidth:s.maxWidth,whiteSpace:s.whiteSpace,wordBreak:s.wordBreak,overflowWrap:s.overflowWrap,fontFamily:s.fontFamily,grid:s.gridTemplateColumns};};
    const all=[...document.querySelectorAll("*")].filter(e=>e.getClientRects().length);
    const offender=all.map(e=>({e,r:e.getBoundingClientRect()})).filter(({e,r})=>r.right>W+1||e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).overflowX==="visible").sort((a,b)=>Math.max(b.r.right,b.e.scrollWidth)-Math.max(a.r.right,a.e.scrollWidth)).slice(0,18).map(({e})=>({node:full(e),parents:[e.parentElement,e.parentElement?.parentElement].filter(Boolean).map(full)}));
    const ranges=[];const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
    for(let n;n=walker.nextNode();){if(!n.textContent.trim()||!n.parentElement?.getClientRects().length)continue;const r=document.createRange();r.selectNodeContents(n);const b=r.getBoundingClientRect();if(b.right>W+1)ranges.push({right:+b.right.toFixed(2),length:n.textContent.length,parent:full(n.parentElement)});}
    ranges.sort((a,b)=>b.right-a.right);
    return {innerWidth:W,documentWidth:document.documentElement.scrollWidth,bodyWidth:document.body.scrollWidth,html:full(document.documentElement),body:full(document.body),offender,ranges:ranges.slice(0,10),fontStatus:document.fonts.status,readyState:document.readyState,css:[...document.querySelectorAll('link[rel="stylesheet"]')].map(x=>({href:x.href.split("/").pop(),sheet:!!x.sheet})),elapsed:Math.round(performance.now())};
   });
   console.log("OVERFLOW_TIMING "+JSON.stringify({phase,engine,width,...data}));};
   await snapshot("DCL");
   await new Promise(r=>setTimeout(r,100));await snapshot("DCL+100ms");
   await new Promise(r=>setTimeout(r,400));await snapshot("DCL+500ms");
   try{await p.waitForLoadState("load",{timeout:10000});}catch(e){console.log("LOAD_STATE "+String(e));}
   await snapshot("load-or-timeout");
   await new Promise(r=>setTimeout(r,2000));await snapshot("load+2s");
  }finally{await ctx.close();}
 }
}finally{await browser.close();}
