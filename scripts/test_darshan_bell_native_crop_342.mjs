/* Detached CPU bell patch parity and idle lifecycle, signed live base plus one local source overlay. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {resolve,extname,sep} from 'node:path';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
const [baselineDir,candidateFile]=process.argv.slice(2);
assert(baselineDir&&candidateFile);
const out=resolve('work/darshan-bell-342-native-crop');mkdirSync(out,{recursive:true});
const prefix='/devotional/',media=/\.(?:mp3|wav|mp4|ogg|oga|opus|aac|flac|webm|vtt|srt|m4a|m4v|m4b|m3u8|mpd|mid|midi|aif|aiff|au|alac|avi|mov|mpeg|mpg|mkv|wma|wmv|ts|flv|3gp|3g2|m2ts|m4p|caf|amr|ape|wve|ra|rm|ogv|ogx|mka|m2v)(?:$|[?#])/i,types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.wasm':'application/wasm','.xml':'text/xml'};
const mediaHeaders=h=>/\b(?:audio|video)\//i.test(String(h.accept||''))||/\bapplication\/(?:ogg|vnd\.apple\.mpegurl|x-mpegurl|dash\+xml)\b/i.test(String(h.accept||''))||/^(?:audio|video|track)$/i.test(String(h['sec-fetch-dest']||''));
const sha=b=>createHash('sha256').update(b).digest('hex');
const blob=b=>createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');
const roots=[resolve(baselineDir),resolve(baselineDir)];
const candidateJS=readFileSync(resolve(candidateFile));assert.equal(blob(candidateJS),'07a4859085bcbe8edd39c871f015811d15f052eb');
const pins=['d52b6de7b367d319cbe24cf46c94b0d9d7330bd8','d52b6de7b367d319cbe24cf46c94b0d9d7330bd8'];
for(let i=0;i<roots.length;i++){
 assert.equal(blob(readFileSync(resolve(roots[i],'javascripts/living-light-ritual.js'))),pins[i]);
 assert.equal(sha(readFileSync(resolve(roots[i],'assets/living-light/c143acafc1a27244.webp'))),'c143acafc1a27244d250099c7110f4051e8befd884ddf9c322bcda1bc163f574');
}
const baselineJS=readFileSync(resolve(roots[0],"javascripts/living-light-ritual.js"),"utf8");
const candidateText=candidateJS.toString("utf8"),begin="function prepareCleanPlates() {",end="// Every existing strike";
for(const value of [baselineJS,candidateText])for(const anchor of [begin,end])assert.equal(value.split(anchor).length,2);
const region=value=>value.slice(value.indexOf(begin),value.indexOf(end));
const oldRegion=region(baselineJS),newRegion=region(candidateText);
assert.equal(candidateText.replace(newRegion,oldRegion),baselineJS);
const glArgs=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"];
const servers=await Promise.all(roots.map(async (root,index)=>{
 const s=createServer((req,res)=>{try{
 const u=new URL(req.url,'http://localhost');if(req.method!=='GET'||!u.pathname.startsWith(prefix)||media.test(u.pathname)||mediaHeaders(req.headers))return res.writeHead(404).end();
 const key=decodeURIComponent(u.pathname.slice(prefix.length));if(media.test(key))return res.writeHead(404).end();const file=resolve(root,!key||key.endsWith('/')?key+'index.html':key);
 assert(file.startsWith(root+sep));const bytes=index===1&&key==='javascripts/living-light-ritual.js'?candidateJS:readFileSync(file);
 res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(bytes);
 }catch{res.writeHead(404).end()}});
 await new Promise(r=>s.listen(0,'127.0.0.1',r));return s;
}));
const bases=servers.map(s=>'http://127.0.0.1:'+s.address().port+prefix);
let browser,headedBrowser;
async function pageFor(index,width,height,{lang='en',size='normal',still=false,noIdle=false,noJS=false,home=false,fakeIdle=false,instance=browser}={}){
 const ctx=await instance.newContext({viewport:{width,height},hasTouch:width<900,isMobile:width<900,locale:lang==='en'?'en-IN':lang+'-IN',reducedMotion:still?'reduce':'no-preference',timezoneId:'Asia/Kolkata',serviceWorkers:'block',javaScriptEnabled:!noJS});
 try{
 const blocked=[],errors=[];
 await ctx.route('**/*',async r=>{const req=r.request(),url=req.url();if(!url.startsWith(bases[index])||req.resourceType()==='media'||media.test(url)||req.method()!=='GET'){blocked.push({type:req.resourceType(),external:!url.startsWith(bases[index])});return r.abort()}const details=await req.allHeaders();if(mediaHeaders(details)||media.test(decodeURIComponent(new URL(url).pathname))){blocked.push({type:req.resourceType(),external:false});return r.abort()}return r.continue()});
 await ctx.addInitScript(({lang,size,noIdle,fakeIdle})=>{
  localStorage.setItem('abp-language',lang);
  localStorage.setItem('dhc-ritual-audio','muted');
  if(size!=='normal')localStorage.setItem('abp-a11y',JSON.stringify({text:size==='large'?1:2}));
  if(noIdle){window.requestIdleCallback=undefined;window.cancelIdleCallback=undefined;}
 },{lang,size,noIdle,fakeIdle});
 const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
 await p.goto(bases[index]+(home?'':'#darshan'),{waitUntil:'domcontentloaded'});
 if(!noJS){
  await p.waitForFunction(()=>document.documentElement.dataset.roomActive!==undefined);
  if(!home){await p.locator('#shrine-plate').evaluate(e=>e.decode());await p.evaluate(()=>document.fonts.ready);assert.equal(await p.locator('#sound').getAttribute('aria-pressed'),'false');assert.equal(await p.locator('html').getAttribute('data-comfort'),size==='normal'?null:size);}
 }
 return {ctx,p,blocked,errors,close:async()=>{try{assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);}finally{await ctx.close();}}};
 }catch(e){await ctx.close();throw e;}
}

const evidence=[];
async function record(tag,result){evidence.push({tag,result});console.log("BELL_PREWARM",tag,JSON.stringify(result));writeFileSync(resolve(out,'receipt.json'),JSON.stringify(evidence,null,2));}
async function settle(p){
 // Exact actual arrival must have occurred and ended. Source scheduler
 // independently remembers the shrine's entry on candidate pages.
 await p.waitForFunction(()=>!document.documentElement.hasAttribute('data-living-arrival')&&!document.querySelector('#darshan').hasAttribute('data-light-entry'),{},{timeout:15000});
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
}
async function patchHashes(p,candidate){
 return p.evaluate(async candidate=>{
  if(cleanPlates!==undefined)throw Error("Fresh detached preparation required");
  const proto=CanvasRenderingContext2D.prototype,oldRead=proto.getImageData,oldPut=proto.putImageData;
  const stage=[];
  const retain=(op,c,img,args)=>{if(c.canvas.isConnected)throw Error("Unexpected connected canvas");stage.push({op,width:img.width,height:img.height,hint:c.getContextAttributes().willReadFrequently,args,bytes:new Uint8ClampedArray(img.data)});};
  proto.getImageData=function(...args){const img=oldRead.apply(this,args);retain("read",this,img,args);return img;};
  proto.putImageData=function(img,...args){retain("put",this,img,args);return oldPut.call(this,img,...args);};
  let patches;
  try{patches=prepareCleanPlates();}finally{proto.getImageData=oldRead;proto.putImageData=oldPut;}
  if(patches.length!==4||stage.length!==13)throw Error("Four native patches, thirteen raster stages; crop fallback must not silently bypass geometry qualification");
  const hex=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),v=>v.toString(16).padStart(2,"0")).join("");
  const output=await Promise.all(patches.map(async({canvas,x,y})=>{
   if(canvas.isConnected)throw Error("Detached patch required");
   const c=canvas.getContext("2d"),bytes=c.getImageData(0,0,canvas.width,canvas.height).data;
   return{x,y,width:canvas.width,height:canvas.height,sha:await hex(bytes),cpuHint:c.getContextAttributes().willReadFrequently};
  }));
  const expectedDims=[[58,0,131,272],[8,0,98,327],[965,0,130,228],[912,0,107,324]];
  if(JSON.stringify(output.map(({x,y,width,height})=>[x,y,width,height]))!==JSON.stringify(expectedDims))throw Error("Exact native patch geometry");
  const canonical=await Promise.all(stage.map(async({bytes,...a},i)=>{
   const isSource=i===0,part=isSource?null:output[Math.floor((i-1)/3)];
   const dims=candidate&&!isSource?[part.width,part.height]:[area.width,area.height];
   const expected=a.op==="read"?candidate&&!isSource?[part.x,part.y,...dims]:[0,0,...dims]:[0,0];
   if(a.width!==dims[0]||a.height!==dims[1]||JSON.stringify(a.args)!==JSON.stringify(expected))throw Error("Native raster stage geometry "+i+" "+JSON.stringify(a));
   if(a.op!=="read"&&a.op!=="put")throw Error("Unexpected native operation");
   if(!candidate||isSource)return{...a,sha:await hex(bytes)};
   const full=new Uint8ClampedArray(area.width*area.height*4);
   for(let j=0;j<part.height;j++)full.set(bytes.subarray(j*part.width*4,(j+1)*part.width*4),((part.y+j)*area.width+part.x)*4);
   return{...a,width:area.width,height:area.height,args:a.op==="read"?[0,0,area.width,area.height]:[0,0],sha:await hex(full)};
  }));
  return{patches:output,stages:canonical,source:{url:new URL(plate.currentSrc).pathname,dimensions:[plate.naturalWidth,plate.naturalHeight]}};
 },candidate);
}
const failures=[];
async function arm(tag,run){try{await run();await record(tag+"-PASS",{});return true;}catch(e){failures.push({tag,message:String(e.message)});await record(tag+"-FAIL",{message:String(e.message),stack:String(e.stack||"")});return false;}}
async function inProfile(index,width,height,options,fn){const x=await pageFor(index,width,height,options);try{await settle(x.p);return await fn(x.p);}finally{await x.close();}}
async function captureRestore(p){
 const png=await p.locator("#shrine-plate").screenshot({animations:"disabled",scale:"css",timeout:10000});
 const state=await p.evaluate(async()=>{
  const r=plate.getBoundingClientRect(),copy=shrine.querySelector(".temple-copy"),c=copy.getBoundingClientRect(),b=bellCanvas.getBoundingClientRect();
  let native=window.__bellRestorationCanvas;
  if(!native){native=document.createElement("canvas");native.width=plate.naturalWidth;native.height=plate.naturalHeight;window.__bellRestorationCanvas=native;}
  if(native.width!==plate.naturalWidth||native.height!==plate.naturalHeight)throw Error("Restoration original native geometry changed");
  const ctx=native.getContext("2d");ctx.clearRect(0,0,native.width,native.height);ctx.drawImage(plate,0,0);
  const style=getComputedStyle(bellCanvas),visible=style.visibility==="visible";
  if(visible)ctx.drawImage(bellCanvas,area.left,area.top);
  const bytes=ctx.getImageData(0,0,native.width,native.height).data;
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),v=>v.toString(16).padStart(2,"0")).join("");
  return{plate:[r.width,r.height,r.left+scrollX,r.top+scrollY],copy:[c.left-r.left,c.top-r.top,c.right-r.left,c.bottom-r.top],bell:[b.left-r.left,b.top-r.top,b.width,b.height],source:new URL(plate.currentSrc).pathname,natural:[plate.naturalWidth,plate.naturalHeight],digest,visible,swingFrame,hasSwing:bellCanvas.hasAttribute("data-swing"),status:words.textContent};
 });
 return {png,state};
}
async function compareRestore(p,before,after){
 // Keep both unmodified page screenshots and compare every pixel outside
 // precisely measured overlapping copy rectangles, allowing no colour delta.
 // Round only rectangle bounds to enclosing whole CSS pixels.
 const pair=await p.evaluate(async({images,rects})=>{
  async function decode(s){
   const image=await createImageBitmap(new Blob([Uint8Array.from(atob(s),x=>x.charCodeAt(0))],{type:"image/png"}));
   const c=document.createElement("canvas");c.width=image.width;c.height=image.height;
   const x=c.getContext("2d");x.drawImage(image,0,0);image.close();
   return{w:c.width,h:c.height,bytes:x.getImageData(0,0,c.width,c.height).data};
  }
  const a=await decode(images[0]),b=await decode(images[1]);
  if(a.w!==b.w||a.h!==b.h)throw Error("Restoration screenshot dimensions changed");
  const masks=rects.filter(([l,t,r,b])=>r>0&&b>0&&l<a.w&&t<a.h).map(([l,t,r,b])=>[Math.floor(l)-1,Math.floor(t)-1,Math.ceil(r)+1,Math.ceil(b)+1]);
  let different=0,outside=0,protectedPixels=0,inside=0;
  for(let y=0;y<a.h;y++)for(let x=0;x<a.w;x++){
   const masked=masks.some(([l,t,r,b])=>x>=l&&x<r&&y>=t&&y<b);
   if(!masked)protectedPixels++;
   const off=(y*a.w+x)*4;
   let changed=false;for(let i=0;i<4;i++)changed ||=a.bytes[off+i]!==b.bytes[off+i];
   if(changed){different++;if(masked)inside++;else outside++;}
  }
  return{dimensions:[a.w,a.h],different,outside,inside,protectedPixels,masks};
 },{images:[before.png.toString("base64"),after.png.toString("base64")],rects:[before.state.copy,after.state.copy]});
 assert(before.state.visible===false&&after.state.visible===false);
 assert.equal(before.state.hasSwing,false);assert.equal(after.state.hasSwing,false);
 assert.equal(before.state.swingFrame,0);assert.equal(after.state.swingFrame,0);
 assert.equal(after.state.digest,before.state.digest,"Exact full native original composite restoration");
 assert.equal(after.state.source,before.state.source);assert.deepEqual(after.state.natural,before.state.natural);
 for(const field of ["plate","bell"])for(let i=0;i<4;i++)assert(Math.abs(before.state[field][i]-after.state[field][i])<=1/64,"Restoration exact geometry "+field);
 assert.equal(after.state.status,"The bells sway. Sound is off.");
 assert(pair.protectedPixels>0&&pair.outside===0,"Exact visible protected plate restoration outside actual copy overlay");
 return pair;
}
async function optical(p,tag){
 const before=await captureRestore(p);
 await p.evaluate(()=>{
  const c=bellCanvas,real={clearRect:ctx.clearRect,drawImage:ctx.drawImage,rotate:ctx.rotate};
  const frames=[],samples=[],sampleKeys=new Set(),lastActive=Array(4).fill(null);let frame=null,prior=null,start=null,finish=null,trusted=false,seq=0;
  const oldRead=ctx.getImageData;
  const mark=e=>{if(e.target.closest("#temple-bell")){start=performance.now();trusted=e.isTrusted;}};
  document.addEventListener("click",mark,true);
  ctx.clearRect=function(...args){if(start!==null){if(frame&&!frame.recorded)frame.missed=true;frame={seq:++seq,time:performance.now()-start,clear:args,draws:[],rotates:[],recorded:false};frames.push(frame);}return real.clearRect.apply(this,args);};
  ctx.rotate=function(a){if(frame&&!frame.recorded)frame.rotates.push(a);return real.rotate.call(this,a);};
  ctx.drawImage=function(image,...args){if(frame&&!frame.recorded){const m=this.getTransform();frame.draws.push({part:image===plate?"source":cleanPlates.findIndex(p=>p.canvas===image),args,alpha:this.globalAlpha,matrix:[m.a,m.b,m.c,m.d,m.e,m.f]});}return real.drawImage.call(this,image,...args);};
  function inspect(){
   if(start===null)return;
   if(c.dataset.swing===undefined){if(frames.length&&finish===null)finish=performance.now()-start;return;}
   if(!frame||frame.recorded)return;
   frame.recorded=true;frame.swing=c.dataset.swing.split(",").map(Number);frame.visibility=getComputedStyle(c).visibility;
   const patchDraws=frame.draws.filter(x=>typeof x.part==="number"),sourceDraws=frame.draws.filter(x=>x.part==="source");
   frame.active=patchDraws.map(x=>x.part);frame.angles=Array(4).fill(null);frame.active.forEach((id,i)=>frame.angles[id]=frame.rotates[i]);
   const keys=[];
   for(let i=0;i<4;i++){
    const current=frame.angles[i],last=prior?.angles[i]??null;
    if(current!==null&&Math.abs(current)<=.002)keys.push(i+":low:"+Math.sign(current));
    if(current!==null&&lastActive[i]!==null&&Math.sign(current)!==Math.sign(lastActive[i].angle)){keys.push(i+":cross:"+Math.sign(current));(frame.crossings??=[]).push({bell:i,from:lastActive[i],to:{seq:frame.seq,angle:current}});}
    if(current!==null)lastActive[i]={seq:frame.seq,angle:current};
    if(prior&&current===null&&last!==null)keys.push(i+":off:"+Math.sign(last));
   }
   const fresh=keys.filter(k=>!sampleKeys.has(k));fresh.forEach(k=>sampleKeys.add(k));
   if(fresh.length){
    const {width,height}=c,bytes=oldRead.call(ctx,0,0,width,height).data;
    const bounds=frame.draws.map(({args,matrix,part})=>{
      const rect=part==="source"?args.slice(4,8):[args[0],args[1],cleanPlates[part]?.canvas.width||0,cleanPlates[part]?.canvas.height||0];
      const [x,y,w,h]=rect,[a,b,c,d,e,f]=matrix;
      const pts=[[x,y],[x+w,y],[x,y+h],[x+w,y+h]].map(([x,y])=>[a*x+c*y+e,b*x+d*y+f]);
      return [Math.floor(Math.min(...pts.map(p=>p[0]))),Math.floor(Math.min(...pts.map(p=>p[1]))),Math.ceil(Math.max(...pts.map(p=>p[0]))),Math.ceil(Math.max(...pts.map(p=>p[1])))];
    });
    let nonzero=0,outside=0,maxAlpha=0,partial=0;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){const alpha=bytes[(y*width+x)*4+3];if(!alpha)continue;nonzero++;maxAlpha=Math.max(maxAlpha,alpha);if(alpha<255)partial++;
      if(!bounds.some(([l,t,r,b])=>x>=l&&x<r&&y>=t&&y<b))outside++;}
    // Actual native overlay plus exact original source pixels; no altered angle.
    const rendered=document.createElement("canvas");rendered.width=plate.naturalWidth;rendered.height=plate.naturalHeight;
    const paint=rendered.getContext("2d");paint.drawImage(plate,0,0);
    if(frame.visibility==="visible")paint.drawImage(c,area.left,area.top);
    samples.push({seq:frame.seq,keys:fresh,prior:prior?.seq??null,angles:frame.angles,visibility:frame.visibility,nonzero,maxAlpha,partial,outside,bounds,png:rendered.toDataURL("image/png")});
   }
   prior=frame;
  }
  const obs=new MutationObserver(inspect);obs.observe(c,{attributes:true,attributeFilter:["style","data-swing"]});
  window.__actualOptical=()=>({start,finish,trusted,frames,samples,muted:sound===false&&bellContext===undefined&&activeBellAudio===null,hidden:getComputedStyle(c).visibility==="hidden",stop(){obs.disconnect();document.removeEventListener("click",mark,true);ctx.clearRect=real.clearRect;ctx.drawImage=real.drawImage;ctx.rotate=real.rotate;}});
 });
 await p.locator("#temple-bell").click();
 await p.waitForFunction(()=>window.__actualOptical().finish!==null,{},{timeout:20000});
 const row=await p.evaluate(()=>{const x=window.__actualOptical();x.stop();delete x.stop;return x;});
 const after=await captureRestore(p);
 writeFileSync(resolve(out,tag+"-before.png"),before.png);writeFileSync(resolve(out,tag+"-after.png"),after.png);
 for(const sample of row.samples){writeFileSync(resolve(out,tag+"-frame-"+sample.seq+".png"),Buffer.from(sample.png.split(",")[1],"base64"));delete sample.png;}
 writeFileSync(resolve(out,tag+"-frames.json"),JSON.stringify({...row,before:sha(before.png),after:sha(after.png)}));
 await record(tag,{frames:row.frames.length,samples:row.samples.map(({seq,keys,outside,visibility,maxAlpha,partial})=>({seq,keys,outside,visibility,maxAlpha,partial})),start:row.start,finish:row.finish,trusted:row.trusted,muted:row.muted,hidden:row.hidden,before:sha(before.png),after:sha(after.png)});
 assert(row.trusted&&row.muted&&row.hidden&&row.frames.length>0);
 assert(row.frames.every(f=>f.recorded&&!f.missed&&JSON.stringify(f.clear)===JSON.stringify([0,0,1095,332])));
 for(const f of row.frames){
  assert.equal(f.visibility,f.active.length?"visible":"hidden");
  assert.equal(f.active.length,new Set(f.active).size);assert.equal(f.rotates.length,f.active.length);
  assert.equal(f.draws.length,3*f.active.length);
  for(let i=0;i<f.active.length;i++){
   const angle=f.rotates[i],alpha=Math.min(1,Math.abs(angle)/.002),id=f.active[i];
   assert(id>=0&&id<4&&Math.abs(angle)>.00045);
   assert.equal(f.draws[i].part,id);assert.equal(f.draws[i].alpha,alpha);
   for(const draw of f.draws.slice(f.active.length+2*i,f.active.length+2*i+2)){assert.equal(draw.part,"source");assert.equal(draw.alpha,alpha);}
  }
 }
 assert(row.samples.length>0&&row.samples.every(s=>s.outside===0),"No nontransparent pixel beyond union of actual transformed draw rectangles");
 assert(row.samples.some(s=>s.keys.some(k=>k.includes(":cross:"))),"Actual natural sign crossing witnessed; do not fabricate skipped crossing");
 const restoration=await compareRestore(p,before,after);await record(tag+"-restoration",{...restoration,before:before.state,after:after.state});
}
async function actualRing(p,tag,strict){
 await p.evaluate(()=>{const bell=document.querySelector("#original-bell");let start=null,firstSwing=null,firstVisible=null,finish=null,trusted=false;const mark=e=>{if(e.target.closest("#temple-bell")){start=performance.now();trusted=e.isTrusted;}};document.addEventListener("click",mark,true);const obs=new MutationObserver(()=>{if(start===null)return;if(bell.dataset.swing!==undefined){if(firstSwing===null)firstSwing=performance.now()-start;if(firstVisible===null&&getComputedStyle(bell).visibility==="visible")firstVisible=performance.now()-start;}else if(firstSwing!==null&&finish===null){finish=performance.now()-start;}});obs.observe(bell,{attributes:true,attributeFilter:["style","data-swing"]});window.__bellActual=()=>({start,firstSwing,firstVisible,finish,trusted,done:finish!==null,muted:sound===false&&bellContext===undefined&&activeBellAudio===null&&localStorage.getItem('dhc-ritual-audio')==='muted'&&document.getElementById('sound').getAttribute('aria-pressed')==='false',stop:()=>{obs.disconnect();document.removeEventListener("click",mark,true)}});});
 await p.locator("#temple-bell").click();
 await p.waitForFunction(()=>window.__bellActual().done,{},{timeout:15000});
 const row=await p.evaluate(()=>{const a=window.__bellActual();a.stop();delete a.stop;return a;});
 await record(tag,row);
 assert(row.trusted&&row.muted&&row.firstVisible!==null&&row.firstSwing!==null&&row.finish!==null);
 if(strict)assert(row.firstVisible<50,tag+" actual native visible response from trusted click must be under 50 ms: "+row.firstVisible);
 assert(row.finish-row.firstSwing>=7500&&row.finish-row.firstSwing<=9000,"Actual existing approximately eight-second native bell, not changed timer");
 return row;
}
async function visibilityTransition(p,mode,onHidden){
 const ctx=p.context(),session=await ctx.newCDPSession(p),control=await headedBrowser.newBrowserCDPSession();
 const info=(await session.send("Target.getTargetInfo")).targetInfo,targetId=info.targetId;
 let other=null,otherSession=null,restore=null;
 const read=()=>p.evaluate(()=>({hidden:document.hidden,state:document.visibilityState,events:[...window.__bellVisibilityWitness]}));
 const capture=async(want)=>{await p.waitForFunction(hidden=>document.hidden===hidden&&document.visibilityState===(hidden?"hidden":"visible")&&window.__bellVisibilityWitness.some(e=>e.hidden===hidden&&e.trusted),want,{polling:100,timeout:6000});return await read();};
 try{
  await session.send("Emulation.setFocusEmulationEnabled",{enabled:false});
  const main=(await control.send("Browser.getWindowForTarget",{targetId})).windowId;
  if(mode==="same-window-tab"){
   assert(info.browserContextId);
   const [page,created]=await Promise.all([ctx.waitForEvent("page",{timeout:6000}),control.send("Target.createTarget",{url:"about:blank",browserContextId:info.browserContextId,newWindow:false,background:true})]);
   other=page;otherSession=await ctx.newCDPSession(other);
   assert.equal((await otherSession.send("Target.getTargetInfo")).targetInfo.targetId,created.targetId);
   const second=(await control.send("Browser.getWindowForTarget",{targetId:created.targetId})).windowId;
   assert.equal(second,main,"Actual two tabs must share one browser window");
   await otherSession.send("Emulation.setFocusEmulationEnabled",{enabled:false});
   await control.send("Target.activateTarget",{targetId});
   restore=()=>control.send("Target.activateTarget",{targetId});
   await p.waitForFunction(()=>!document.hidden&&document.visibilityState==="visible",null,{polling:100,timeout:6000});
   await p.evaluate(()=>{window.__bellVisibilityWitness=[];document.addEventListener("visibilitychange",e=>window.__bellVisibilityWitness.push({hidden:document.hidden,state:document.visibilityState,trusted:e.isTrusted,at:performance.now()}));});
   await control.send("Target.activateTarget",{targetId:created.targetId});
  }else{
   assert.equal(mode,"minimize-window");
   const bounds=(await control.send("Browser.getWindowBounds",{windowId:main})).bounds;
   assert(bounds.windowState==="normal"||bounds.windowState==="maximized");
   restore=()=>control.send("Browser.setWindowBounds",{windowId:main,bounds:{windowState:bounds.windowState}});
   await p.waitForFunction(()=>!document.hidden&&document.visibilityState==="visible",null,{polling:100,timeout:6000});
   await p.evaluate(()=>{window.__bellVisibilityWitness=[];document.addEventListener("visibilitychange",e=>window.__bellVisibilityWitness.push({hidden:document.hidden,state:document.visibilityState,trusted:e.isTrusted,at:performance.now()}));});
   await control.send("Browser.setWindowBounds",{windowId:main,bounds:{windowState:"minimized"}});
   assert.equal((await control.send("Browser.getWindowBounds",{windowId:main})).bounds.windowState,"minimized");
  }
  const hidden=await capture(true);assert(hidden.hidden&&hidden.state==="hidden");
  if(onHidden)await onHidden(hidden);
  await restore();restore=null;
  const visible=await capture(false);
  assert(!visible.hidden&&visible.state==="visible");
  const native=visible.events.filter(e=>e.trusted);
  const hiddenIndex=native.findIndex(e=>e.hidden&&e.state==="hidden");
  assert(hiddenIndex>=0&&native.slice(hiddenIndex+1).some(e=>!e.hidden&&e.state==="visible"),"Trusted hidden then visible event sequence");
  return{mode,windowId:main,hidden,visible};
 }finally{
  if(restore)await restore();
  if(otherSession)await otherSession.detach();
  if(other)await other.close();
  await session.detach();await control.detach();
 }
}
async function blankVisibilityProof(){
 assert.equal(process.env.DHC_NATIVE_WM_READY,"1","No verified native X11 window manager; do not repeat the prior blind headful diagnostic");
 headedBrowser=await chromium.launch({headless:false,args:glArgs,ignoreDefaultArgs:['--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding','--disable-background-timer-throttling']});
 for(const mode of ["same-window-tab","minimize-window"]){
  const ctx=await headedBrowser.newContext({serviceWorkers:"block"});try{
   await ctx.route("**/*",r=>r.abort());
   const p=await ctx.newPage();await p.goto("about:blank");
   const witness=await visibilityTransition(p,mode);
   await record("native-visibility-blank-proof",witness);return mode;
  }catch(e){await record("native-visibility-capability-unavailable",{mode,name:e.name,message:String(e.message)});}finally{await ctx.close();}
 }
 throw Error("No browser-native hidden/visible proof available; do not substitute synthetic events");
}
async function verifyStopped(p){
 return p.evaluate(()=>({visibility:getComputedStyle(bellCanvas).visibility,swing:bellCanvas.hasAttribute("data-swing"),frame:swingFrame,muted:sound===false&&bellContext===undefined&&activeBellAudio===null}));
}
async function assertStopped(p){
 const stopped=await verifyStopped(p);assert.deepEqual(stopped,{visibility:"hidden",swing:false,frame:0,muted:true});
 // No late animation or stale frame may resume.
 await p.waitForTimeout(250);assert.deepEqual(await verifyStopped(p),stopped);return stopped;
}
async function startBell(p){
 await p.locator("#temple-bell").click();
 await p.waitForFunction(()=>bellCanvas.dataset.swing!==undefined&&getComputedStyle(bellCanvas).visibility==="visible",{},{timeout:5000});
}
try{
 browser=await chromium.launch({args:glArgs});
 await record("scope",{diagnosticOnly:true,productionUnchanged:true,coldLimitMs:50,firstVisible:"Trusted click capture to native visible MutationObserver exactly as prior cold gate",restoration:"Unchanged screenshots; exact full native source/overlay composite plus zero colour change on visible plate outside measured copy rectangles",physicalDeviceHeld:true});
 const profiles=[[320,720],[390,844],[1440,900]];
 for(const [width,height] of profiles){
  await arm("exact-native-pair-"+width,async()=>{
   const a=await inProfile(0,width,height,{noIdle:true},p=>patchHashes(p,false)),b=await inProfile(1,width,height,{noIdle:true},p=>patchHashes(p,true));
   assert.deepEqual(a.source,b.source);assert.deepEqual(a.source.dimensions,[1672,941]);
   assert.deepEqual(a.stages.map(v=>[v.op,v.hint]),[["read",true],...Array.from({length:4},()=>[["read",true],["read",true],["put",false]]).flat()]);
   assert.deepEqual(a.stages,b.stages);assert.deepEqual(a.patches,b.patches);
   assert(a.patches.every(v=>v.cpuHint===false));
   await record("actual-four-patches-thirteen-stages-"+width,b);
  });
  for(const index of [0,1])for(let rep=0;rep<(index===0?1:2);rep++){
   const tag=[index?"candidate":"reference",width,"cold",rep+1].join("-");
   await arm(tag,()=>inProfile(index,width,height,{noIdle:true},async p=>{
    assert.equal(await p.evaluate(()=>cleanPlates?.length||0),0,"Genuine cold; no prior detached reconstruction");
    await actualRing(p,tag,index===1);
    await assertStopped(p);
   }));
  }
  await arm("candidate-optical-"+width,()=>inProfile(1,width,height,{noIdle:true},async p=>{
   assert.equal(await p.evaluate(()=>cleanPlates?.length||0),0);await optical(p,"candidate-optical-"+width);await assertStopped(p);
  }));
 }
 for(const [width,height] of profiles){
  await arm("real-reduced-motion-"+width,()=>inProfile(1,width,height,{noIdle:true,still:true},async p=>{
   assert(await p.evaluate(()=>root.hasAttribute("data-still")));await p.locator("#temple-bell").click();await assertStopped(p);assert.equal(await p.evaluate(()=>cleanPlates?.length||0),0);
  }));
  await arm("real-off-route-"+width,()=>inProfile(1,width,height,{noIdle:true},async p=>{
   await startBell(p);await p.locator("header.taskbar .brand").click();await p.waitForFunction(()=>currentRoom==="welcome");await assertStopped(p);
  }));
  await arm("live-reduced-motion-change-"+width,()=>inProfile(1,width,height,{noIdle:true},async p=>{
   await startBell(p);await p.emulateMedia({reducedMotion:"reduce"});await p.waitForFunction(()=>root.hasAttribute("data-still"));await assertStopped(p);
  }));
 }
 let visibilityMode=null;
 await arm("native-headful-capability",async()=>{visibilityMode=await blankVisibilityProof();});
 await arm("actual-native-hidden-during-ring",async()=>{
  assert(visibilityMode,"Actual hidden/visible capability proof is mandatory");
  await inProfile(1,1440,900,{noIdle:true,instance:headedBrowser},async p=>{
   await startBell(p);
   const witness=await visibilityTransition(p,visibilityMode,async hidden=>{assert(hidden.hidden&&hidden.state==="hidden");await assertStopped(p);});
   await assertStopped(p);await record("actual-native-hidden-restored",witness);
  });
 });
 await record("aggregate",{failures,physicalDeviceHeld:true,diagnosticOnly:true});
 assert.equal(failures.length,0,"Strict native candidate qualification held; no deployment");
}finally{if(browser)await browser.close();if(headedBrowser)await headedBrowser.close();await Promise.all(servers.map(s=>new Promise(r=>s.close(r))));}
