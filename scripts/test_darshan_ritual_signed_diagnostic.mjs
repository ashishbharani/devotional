/* Signed live artifact, read-only Darshan guest diagnostics. No source overlays, no audio, no publication. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
const [site,manifestPath]=process.argv.slice(2),root=resolve(site),out=resolve('work/darshan-ritual-diagnostic');
mkdirSync(out,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const gitBlob=b=>createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');
const manifestBytes=readFileSync(manifestPath),m=JSON.parse(manifestBytes);
assert.equal(sha(manifestBytes),'b4d9823b82da9373399a5857a541706707c8e73b0653b2d5cb0b853f518c9db5');
assert.equal(m.context.commit,'e6df150f91934545dac2ae9e3d809077128d7223');assert.equal(m.context.run,'52407166032');assert.equal(Object.keys(m.files).length,9101);
const pin=(key,expected,git=false)=>{const b=readFileSync(resolve(root,key));assert.equal(sha(b),m.files[key].sha256,key);assert.equal(git?gitBlob(b):sha(b),expected,key);return {key,bytes:b.length,sha256:sha(b)}};
const identity=[pin('javascripts/living-light-ritual.js','a3a6bea4c8be7b07da830fce5612768ce48bb3ef',true),pin('assets/living-light/c143acafc1a27244.webp','c143acafc1a27244d250099c7110f4051e8befd884ddf9c322bcda1bc163f574'),pin('index.html',m.files['index.html'].sha256),pin('assets/living-light/36dd27fe26f208cf.webp',m.files['assets/living-light/36dd27fe26f208cf.webp'].sha256)];
const prefix='/devotional/',media=/\.(?:mp3|wav|mp4|ogg|webm|vtt|m4a)(?:$|\?)/i,types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.wasm':'application/wasm','.xml':'text/xml'};
const served=new Set(),errors=[];
const server=createServer((req,res)=>{try{
 const url=new URL(req.url,'http://localhost');if(req.method!=='GET'||!url.pathname.startsWith(prefix)||media.test(url.pathname))return res.writeHead(404).end();
 const p=decodeURIComponent(url.pathname.slice(prefix.length)),key=!p||p.endsWith('/')?p+'index.html':p,file=resolve(root,key);
 assert(file.startsWith(root+sep));const expected=m.files[key];if(!expected)return res.writeHead(404).end();
 const b=readFileSync(file);assert.equal(b.length,expected.size,key);assert.equal(sha(b),expected.sha256,key);served.add(key);
 res.writeHead(200,{'Content-Type':types[extname(key)]||'application/octet-stream','Cache-Control':'no-store'}).end(b);
}catch(e){errors.push(String(e.message||e));res.writeHead(409).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port+prefix;
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const measure=()=>{const a=document.getElementById('shrine-plate'),p=document.querySelector('.petal-layer'),c=document.getElementById('original-bell'),s=document.getElementById('diya-status'),b=a.getBoundingClientRect(),rect=e=>{const x=e.getBoundingClientRect();return{x:x.x,y:x.y,w:x.width,h:x.height,bottom:x.bottom}};
 const all=[...p.querySelectorAll('.petal')],visible=all.filter(e=>{const r=e.getBoundingClientRect();return Number(getComputedStyle(e).opacity)>.12&&r.right>b.left&&r.left<b.right&&r.bottom>b.top&&r.top<b.bottom}),rs=visible.map(e=>e.getBoundingClientRect());
 const artPoints=[.25,.5,.75].map(k=>({x:b.left+b.width*.7,y:b.top+b.height*k})).filter(q=>q.x>=0&&q.x<innerWidth&&q.y>=0&&q.y<innerHeight).map(q=>({x:q.x,y:q.y,top:document.elementFromPoint(q.x,q.y)?.id||'',header:!!document.elementFromPoint(q.x,q.y)?.closest('header.taskbar')}));
 return{t:performance.now(),viewport:[innerWidth,innerHeight],scrollY,scrollHeight:document.documentElement.scrollHeight,room:document.documentElement.dataset.roomActive,source:a.getAttribute('src'),natural:[a.naturalWidth,a.naturalHeight],complete:a.complete,fit:getComputedStyle(a).objectFit,position:getComputedStyle(a).objectPosition,shrine:rect(a),shot:rect(a.closest('figure')),copy:rect(document.querySelector('#darshan .temple-copy')),roomRect:rect(document.getElementById('darshan')),header:rect(document.querySelector('header.taskbar')),status:rect(s),statusText:s.textContent,petalLayer:{...rect(p),position:getComputedStyle(p).position,overflow:getComputedStyle(p).overflow},petals:{dom:all.length,visible:visible.length,bounds:rs.length?{left:Math.min(...rs.map(x=>x.left)),right:Math.max(...rs.map(x=>x.right)),top:Math.min(...rs.map(x=>x.top)),bottom:Math.max(...rs.map(x=>x.bottom))}:null,animation:all[0]?getComputedStyle(all[0]).animationName:null},bell:{...rect(c),visibility:getComputedStyle(c).visibility,swing:c.dataset.swing||null,canvas:[c.width,c.height]},artPoints};
};
const begin=()=>{const q={frames:[],samples:[],events:[],longs:[],shifts:[],done:false,last:0,lastSample:0};window.__ritualDiagnostic=q;
 const onEvent=e=>{if(['offer-flowers','temple-bell'].includes(e.target.id))q.events.push({type:e.type,id:e.target.id,t:performance.now()})};q.onEvent=onEvent;document.addEventListener('pointerdown',onEvent,true);document.addEventListener('click',onEvent,true);
 try{q.longObserver=new PerformanceObserver(list=>{for(const e of list.getEntries())q.longs.push({t:e.startTime,duration:e.duration})});q.longObserver.observe({type:'longtask',buffered:false})}catch{}
 try{q.shiftObserver=new PerformanceObserver(list=>{for(const e of list.getEntries())q.shifts.push({t:e.startTime,value:e.value,hadRecentInput:e.hadRecentInput,sources:e.sources?.map(s=>({id:s.node?.id||'',className:typeof s.node?.className==='string'?s.node.className:'',previous:s.previousRect?.toJSON(),current:s.currentRect?.toJSON()}))})});q.shiftObserver.observe({type:'layout-shift',buffered:false})}catch{}
 const sample=now=>{if(q.done)return;if(q.last)q.frames.push({t:now,dt:now-q.last});q.last=now;if(now-q.lastSample>=100){q.lastSample=now;const c=document.getElementById('original-bell');q.samples.push({t:now,visibility:getComputedStyle(c).visibility,swing:c.dataset.swing||null,petals:document.querySelectorAll('.petal-layer .petal').length,scroll:scrollY});}requestAnimationFrame(sample)};requestAnimationFrame(sample);
};
const finish=()=>{const q=window.__ritualDiagnostic;q.done=true;q.longObserver?.disconnect();q.shiftObserver?.disconnect();document.removeEventListener('pointerdown',q.onEvent,true);document.removeEventListener('click',q.onEvent,true);const click=q.events.find(e=>e.type==='click'),frames=click?q.frames.filter(f=>f.t>=click.t):q.frames,samples=click?q.samples.filter(f=>f.t>=click.t):q.samples,firstAnimation=samples.find(f=>f.swing||f.petals>0),dt=frames.map(f=>f.dt);
 const phase=samples.filter(f=>click&&f.t-click.t>100&&f.t-click.t<7500),changes=samples.slice(1).filter((f,i)=>f.visibility!==samples[i].visibility);
 return{events:q.events,firstAnimationMs:firstAnimation&&click?firstAnimation.t-click.t:null,frames:frames.length,maxFrameMs:Math.max(0,...dt),over50ms:dt.filter(x=>x>50).length,over100ms:dt.filter(x=>x>100).length,longtasks:q.longs,layoutShifts:q.shifts,animationSamples:samples.length,hiddenDuring:phase.filter(f=>f.visibility==='hidden').length,visibilityTransitions:changes.length,firstSamples:samples.slice(0,6),lastSamples:samples.slice(-6)};
};
const pixels=()=>{const c=document.getElementById('original-bell'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let solid=0,partial=0,none=0;for(let i=3;i<d.length;i+=4){if(d[i]===255)solid++;else if(d[i]===0)none++;else partial++;}return{solid,partial,none,swing:c.dataset.swing||null,visibility:getComputedStyle(c).visibility}};
const receipts=[];
try{
 for(const [width,height] of [[360,800],[390,844],[1440,900]]){
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:width<900,isMobile:width<900,reducedMotion:'no-preference',timezoneId:'Asia/Kolkata',serviceWorkers:'block'}),blocked=[],pageErrors=[];
  await ctx.route('**/*',r=>{const req=r.request(),u=req.url();if(!u.startsWith(base)||req.resourceType()==='media'||media.test(u)||req.method()!=='GET'){blocked.push({kind:req.resourceType(),reason:u.startsWith(base)?'media-or-method':'external'});return r.abort();}return r.continue();});
  const p=await ctx.newPage();p.on('pageerror',e=>pageErrors.push(e.message));
  try{
   await p.goto(base+'#darshan',{waitUntil:'domcontentloaded'});await p.locator('#shrine-plate').evaluate(e=>e.decode());await p.waitForFunction(()=>document.documentElement.dataset.roomActive==='darshan');await p.evaluate(()=>document.fonts.ready);
   const sound=p.locator('#sound');await sound.scrollIntoViewIfNeeded();if(await sound.getAttribute('aria-pressed')==='true')await sound.click();assert.equal(await sound.getAttribute('aria-pressed'),'false');
   const row={viewport:[width,height],chooser:await p.locator('#darshan-artwork').evaluate(e=>({label:e.innerText,href:e.getAttribute('href'),dialog:e.getAttribute('aria-haspopup'),container:e.parentElement.outerHTML})),pageErrors,blocked};
   for(const [name,selector,points] of [['flowers','#offer-flowers',[.15,.45,.9,1.5,3,6,10,14,15.3]],['bell-first','#temple-bell',[.12,.3,.55,.9,1.5,2.5,4,6,8.2]],['bell-warm','#temple-bell',[.12,.3,.55,.9,1.5,2.5,4,6,8.2]]]){
    const button=p.locator(selector);await button.scrollIntoViewIfNeeded();await p.waitForTimeout(200);const before=await p.evaluate(measure);
    if(name!=='bell-warm')await p.screenshot({path:resolve(out,width+'-'+name+'-before.png')});
    await p.evaluate(begin);const launch=Date.now();await button.click();const observations=[];
    for(const point of points){const delay=point*1000-(Date.now()-launch);if(delay>0)await p.waitForTimeout(delay);const v=await p.evaluate(measure);v.requestedSecond=point;
     if(name==='bell-warm'&&[.3,.9,2.5,6].includes(point))v.alpha=await p.evaluate(pixels);
     observations.push(v);
     if((name==='flowers'&&[.45,3,14].includes(point))||(name==='bell-first'&&[.55,2.5,6].includes(point)))await p.screenshot({path:resolve(out,width+'-'+name+'-'+point+'.png')});
    }
    row[name]={before,observations,timing:await p.evaluate(finish)};await p.waitForTimeout(300);
   }
   assert.equal(await sound.getAttribute('aria-pressed'),'false');assert.deepEqual(pageErrors,[]);
   receipts.push(row);console.log('RITUAL_RECEIPT',JSON.stringify(row));
  }finally{await ctx.close();}
 }
 assert.deepEqual(errors,[]);assert.equal(receipts.length,3);assert(served.has('index.html')&&served.has('javascripts/living-light-ritual.js')&&served.has('assets/living-light/c143acafc1a27244.webp'));
 writeFileSync(resolve(out,'aggregate.json'),JSON.stringify({scope:'Unmodified signed e6df guest site, muted actual controls; frame observations include measurement/screenshot overhead. Not a product repair or physical Android compositor certification.',identity,receipts,served:served.size,errors},null,2));
 console.log('DIAGNOSTIC_COMPLETE',JSON.stringify({profiles:receipts.length,identity,served:served.size,errors}));
}finally{await browser.close();await new Promise(r=>server.close(r));}
