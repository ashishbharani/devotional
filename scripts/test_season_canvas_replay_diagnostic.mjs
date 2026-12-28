/* Isolated Canvas2D observer-effect diagnosis; no product writes/build. */
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {resolve,sep} from "node:path";
import {createHash} from "node:crypto";
import {chromium} from "playwright";
import {inflateSync} from "node:zlib";
const root=resolve("docs"),out=resolve("work/season-replay-diagnostic"),ref=readFileSync(process.argv[2]);
mkdirSync(out,{recursive:true});
const sha=b=>createHash("sha256").update(b).digest("hex");
const pins={"assets/panchang/hero-season-state.mjs":"72ffd6966a37fa056f9eecbac2839c1ccb19614d746ba852996fcbb99bbc52b6","javascripts/hdc-seasonal-layer.mjs":"1b8fb79a901dd5aee527e49b4be800d123be42e01185d755d21c321a5a6d29be","stylesheets/hdc-seasonal-layer.css":"02f3fb4bb50287f6d6e18f0349e8ad12f12538651d4f2dff8f50f00073957cee"};
for(const [p,h] of Object.entries(pins))assert.equal(sha(readFileSync(resolve(root,p))),h);
assert.equal(ref.readUInt32BE(16),374);assert.equal(ref.readUInt32BE(20),212);
function decodePNG(buf){
 assert.equal(buf.subarray(1,4).toString(),"PNG");let w,h,depth,type,interlace,parts=[];
 for(let k=8;k<buf.length;){let n=buf.readUInt32BE(k),id=buf.subarray(k+4,k+8).toString(),a=buf.subarray(k+8,k+8+n);k+=12+n;
  if(id==="IHDR"){w=a.readUInt32BE(0);h=a.readUInt32BE(4);depth=a[8];type=a[9];interlace=a[12];}
  if(id==="IDAT")parts.push(a);
 }
 assert.equal(depth,8);assert.equal(interlace,0);assert.ok(type===2||type===6,"RGB/RGBA PNG");
 const channels=type===2?3:4,stride=w*channels,raw=inflateSync(Buffer.concat(parts)),data=Buffer.alloc(h*stride);
 assert.equal(raw.length,(stride+1)*h);
 function paeth(a,b,c){let p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;}
 for(let y=0;y<h;y++){let f=raw[y*(stride+1)];assert.ok(f<=4);for(let x=0;x<stride;x++){
  let i=y*stride+x,a=x>=channels?data[i-channels]:0,b=y?data[i-stride]:0,c=y&&x>=channels?data[i-stride-channels]:0;
  data[i]=(raw[y*(stride+1)+1+x]+(f===1?a:f===2?b:f===3?((a+b)>>1):f===4?paeth(a,b,c):0))&255;
 }}return {w,h,channels,data};
}

const browser=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const modes=[
 {id:"default-no-readback",read:false},
 {id:"default-observed",read:true},
 {id:"cpu-observed",cpu:true,read:true},
 {id:"cpu-no-readback",cpu:true,read:false},
 {id:"default-observed-reset",read:true,reset:true},
 {id:"cpu-observed-reset",cpu:true,read:true,reset:true},
 {id:"default-observed-fresh",read:true,fresh:true},
 {id:"cpu-observed-fresh",cpu:true,read:true,fresh:true}
],results=[];
try{
 for(const mode of modes){
  const context=await browser.newContext({viewport:{width:390,height:450},deviceScaleFactor:1,reducedMotion:"reduce",timezoneId:"Asia/Kolkata",serviceWorkers:"block"}),page=await context.newPage(),errors=[],consoleMessages=[];
  page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>consoleMessages.push({type:m.type(),text:m.text()}));
  const origin="http://127.0.0.1:44839";
  await page.route("**/*",async route=>{
   const u=new URL(route.request().url());if(u.origin!==origin)return route.abort();
   if(u.pathname==="/")return route.fulfill({contentType:"text/html",body:'<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/devotional/stylesheets/hdc-seasonal-layer.css"><style>body{margin:0}#art{position:absolute;left:8px;top:50px;width:374px;height:212px;overflow:hidden}#art img{width:100%;height:100%;display:block}</style><div id="art"><img src="/reference.png"></div>'});
   if(u.pathname==="/reference.png")return route.fulfill({contentType:"image/png",body:ref});
   if(!u.pathname.startsWith("/devotional/"))return route.abort();
   const f=resolve(root,decodeURIComponent(u.pathname.slice("/devotional/".length)));
   if(!f.startsWith(root+sep)||! /\.(mjs|js|css)$/.test(f))return route.abort();
   try{return route.fulfill({contentType:f.endsWith(".css")?"text/css":"text/javascript",body:readFileSync(f)});}catch{return route.abort();}
  });
  await page.goto(origin);await page.locator("#art img").evaluate(i=>i.decode());
  await page.evaluate(async m=>{
   const {paintSeasonLayer,SCENES}=await import("/devotional/javascripts/hdc-seasonal-layer.mjs");
   const {getHeroSeasonState}=await import("/devotional/assets/panchang/hero-season-state.mjs");
   const state=getHeroSeasonState(new Date("2027-08-01T12:00:00Z"),{latitude:28.61,longitude:77.21,timezone:"Asia/Kolkata"});
   if(state.id!=="varsha"||JSON.stringify(SCENES[0].mask)!=="[0.5,0.065,0.98,0.955]")throw Error("Exact failed state drift");
   let cv,ctx;
   function create(){cv?.remove();cv=document.createElement("canvas");cv.className="hdc-season-layer";cv.dataset.scene="welcome";cv.setAttribute("data-portal","");cv.setAttribute("aria-hidden","true");cv.style.setProperty("display","block","important");Object.assign(cv.style,{left:(8+186.796875)+"px",top:(50+13.671875)+"px",width:"179.3125px",height:"187.21875px"});cv.width=179;cv.height=187;document.body.append(cv);ctx=m.cpu?cv.getContext("2d",{willReadFrequently:true}):cv.getContext("2d");}
   function stateOf(){const t=ctx.getTransform();return {transform:[t.a,t.b,t.c,t.d,t.e,t.f],alpha:ctx.globalAlpha,compose:ctx.globalCompositeOperation,filter:ctx.filter,shadowBlur:ctx.shadowBlur,shadowOffsetX:ctx.shadowOffsetX,shadowOffsetY:ctx.shadowOffsetY};}
   window.drawDiagnostic=async phase=>{
    if(!cv||m.fresh)create();
    if(m.reset){if(typeof ctx.reset!=="function")throw Error("Canvas reset unsupported");ctx.reset();}
    const before=stateOf();paintSeasonLayer(ctx,cv.width,cv.height,"welcome",state,phase);const after=stateOf();
    const attrs=ctx.getContextAttributes?.();
    let backing=null;
    if(m.read){const pixels=ctx.getImageData(0,0,cv.width,cv.height).data;let painted=0,outside=0;for(let y=0;y<cv.height;y++)for(let x=0;x<cv.width;x++)if(pixels[(y*cv.width+x)*4+3]){painted++;const u=.50+(x+.5)*.48/179,v=.065+(y+.5)*.89/187;if(![[.50,.075,.67,.25],[.89,.065,.975,.37],[.835,.805,.98,.955]].some(([x0,y0,x1,y1])=>u>=x0-.48/179&&u<=x1+.48/179&&v>=y0-.89/187&&v<=y1+.89/187))outside++;}const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",pixels))).map(n=>n.toString(16).padStart(2,"0")).join("");backing={painted,outside,hash};}
    return {before,after,attrs,backing};
   };
  },mode);
  const frames=[];
  for(const [i,phase] of [0,1,0,1,0].entries()){const actual=await page.evaluate(p=>window.drawDiagnostic(p),phase);const png=await page.locator("#art").screenshot({animations:"disabled"});writeFileSync(resolve(out,mode.id+"-"+i+".png"),png);frames.push({phase,...actual,screenshot:sha(decodePNG(png).data),pngSHA256:sha(png)});}
  assert.deepEqual(errors,[],mode.id+" page errors");for(const f of frames){assert.deepEqual(f.before,f.after,mode.id+" context state balance");if(f.backing)assert(f.backing.painted>0&&f.backing.outside===0,mode.id+" backing mask");}
  const repeat=frames.filter(f=>f.phase===0),moved=frames.filter(f=>f.phase===1);
  const receipt={mode,frames,phaseZeroScreenshotExact:repeat.every(f=>f.screenshot===repeat[0].screenshot),phaseOneScreenshotExact:moved.every(f=>f.screenshot===moved[0].screenshot),phaseZeroBackingExact:mode.read?repeat.every(f=>f.backing.hash===repeat[0].backing.hash):null,phaseOneBackingExact:mode.read?moved.every(f=>f.backing.hash===moved[0].backing.hash):null,temporalVisible:repeat[0].screenshot!==moved[0].screenshot,consoleMessages};
  results.push(receipt);console.log("DIAGNOSTIC",JSON.stringify(receipt));await context.close();
 }
}finally{await browser.close();writeFileSync(resolve(out,"receipt.json"),JSON.stringify({referenceSHA256:sha(ref),sourcePins:pins,results},null,2));}
assert.equal(results.length,modes.length);
