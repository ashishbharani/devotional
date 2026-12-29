import assert from 'node:assert/strict';
import {readFile,stat,mkdir,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';

const roots=process.argv.slice(2,4).map(x=>resolve(x));
const out=resolve('work/panchang-stale-route');
await mkdir(out,{recursive:true});
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.xml':'text/xml','.wasm':'application/wasm','.webp':'image/webp','.png':'image/png'};
const dates={first:'2026-12-28',legitimate:'2026-12-29',stale:'2026-12-30'};
const records=[];
let failures=0;
const mediaExt=/\.(?:mp3|mp2|mpeg|mpg|m4a|m4b|m4p|mp4|m4v|webm|weba|ogg|oga|ogv|wav|flac|aac|opus|mid|midi|aif|aiff|aifc|amr|wma|wmv|mov|avi|mkv|mka|m3u|m3u8|mpd|pls|ts|m2ts|mts|3gp|3g2|ac3|eac3|au|caf|ra|rm|asf|vtt|srt)(?:$|[/?#;])/i;
function decodedPath(u){
 let path=u.pathname;
 for(let i=0;i<3;i++){const next=decodeURIComponent(path);if(next===path)return path;path=next;}
 if(/%[0-9a-f]{2}/i.test(path))throw Error('nested path encoding');
 return path;
}
function blockedMedia(path,headers,resourceType=''){
 return mediaExt.test(path)||/^(?:media|audio|video|track)$/i.test(resourceType)||
  /(?:audio|video)\s*\//i.test(headers.accept||'')||
  /^(?:audio|video|track)$/i.test(headers['sec-fetch-dest']||'');
}
function persistTrace(){
 // Only synthetic dates, route paths, exact state counters and local stack locations.
 const data=JSON.stringify(records,(_key,value)=>typeof value==='string'?value.replace(/https?:\/\/[^\s/"<>]+/g,''):value,2);
 return writeFile(resolve(out,'aggregate.json'),data);
}
// Even requests outside Playwright interception cannot reach an external host.
const browser=await chromium.launch({proxy:{server:'http://127.0.0.1:9',bypass:'127.0.0.1'}});
try{
 for(const [ri,root] of roots.entries()){
  let gate=null;
  const server=createServer(async(req,res)=>{
   try{
    const u=new URL(req.url,base),path=decodedPath(u);
    if(req.method!=='GET'||u.origin!==new URL(base).origin||req.headers.host!==new URL(base).host||!path.startsWith('/devotional/')||blockedMedia(path,req.headers)){
      res.writeHead(403);res.end();return;
    }
    let file=resolve(root,path.slice(12));
    assert(file===root||file.startsWith(root+sep));
    if((await stat(file)).isDirectory())file=resolve(file,'index.html');
    let bytes=await readFile(file);
    if(file===resolve(root,'sitemap.xml')){
      const original=bytes.toString('utf8'),canonical='https://ashishbharani.github.io/devotional/';
      assert(Buffer.from(original,'utf8').equals(bytes));
      const count=original.split(canonical).length-1;assert(count>0&&!original.includes(base));
      const rewritten=original.replaceAll(canonical,base);assert.equal(rewritten.split(base).length-1,count);
      assert.equal(rewritten.replaceAll(base,canonical),original);
      bytes=Buffer.from(rewritten,'utf8');
    }
    if(gate&&u.pathname===gate.pathname&&req.headers['sec-fetch-dest']==='empty'){
      gate.seen=true;await gate.wait;
    }
    res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(bytes);
   }catch(error){res.writeHead(404);res.end();}
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port+'/devotional/';
  const context=await browser.newContext({viewport:{width:1440,height:850},serviceWorkers:'block'});
  await context.route('**/*',r=>{
   try{
    const request=r.request(),u=new URL(request.url()),path=decodedPath(u);
    if(request.method()!=='GET'||u.origin!==new URL(base).origin||!path.startsWith('/devotional/')||
       blockedMedia(path,request.headers(),request.resourceType()))return r.abort();
    return r.continue();
   }catch{return r.abort();}
  });
  await context.addInitScript(()=>{
   const originalWorker=window.Worker,workerDescriptor=Object.getOwnPropertyDescriptor(originalWorker.prototype,'onmessage');
   const trace=window.__race={hold:true,pending:[],delivered:0,requests:[],results:[],history:[],docs:0,pops:0};
   window.Worker=class extends originalWorker{
    constructor(url,options){super(url,options);this.__panchang=new URL(url,location.href).pathname.endsWith('/assets/panchang/panchang-worker.mjs');}
    postMessage(message,...rest){if(this.__panchang)trace.requests.push({id:message?.id,method:message?.method,date:message?.args?.[0]});return super.postMessage(message,...rest);}
    set onmessage(callback){
      workerDescriptor.set.call(this,event=>{
       if(this.__panchang&&trace.hold&&event.data&&Object.prototype.hasOwnProperty.call(event.data,'result')){trace.results.push(event.data.id);trace.pending.push(()=>{trace.delivered++;callback.call(this,event);});}
       else callback.call(this,event);
      });
    }
    get onmessage(){return workerDescriptor.get.call(this);}
   };
   trace.release=()=>{const release=trace.pending.splice(0);for(const callback of release)callback();return release.length;};
   for(const method of ['replaceState','pushState']){
    const original=history[method];
    history[method]=function(...args){
      const before=location.href,root=document.querySelector('[data-panchang-view="full"],[data-panchang-view="calendar"]');
      const x={method,before,dest:args[2]===undefined?null:new URL(args[2],before).href,root:!!root?.isConnected,view:root?.dataset.panchangView??null,selected:root?.querySelector('[data-panchang-date]')?.value??null,stack:new Error().stack};
      const result=Reflect.apply(original,this,args);x.after=location.href;trace.history.push(x);return result;
    };
   }
   addEventListener('popstate',()=>trace.pops++);
  });
  const p=await context.newPage();
  try{
   const season=base+'tools/seasonal-practice/';
   const pan=base+'panchang/';
   const state=()=>p.evaluate(()=>({url:location.href,origin:performance.timeOrigin,connected:!!window.__oldRoot?.isConnected,articleSame:window.__oldArticle===document.querySelector('main article'),history:[...window.__race.history],pending:window.__race.pending.length,delivered:window.__race.delivered,requests:[...window.__race.requests],results:[...window.__race.results],docs:window.__race.docs,pops:window.__race.pops,length:history.length}));
   const init=await p.goto(season,{waitUntil:'domcontentloaded'});assert(init.ok());
   await p.waitForFunction(()=>!!window.document$);
   await p.waitForFunction(()=>performance.getEntriesByType('resource').some(e=>e.name.endsWith('/sitemap.xml')&&e.responseEnd>0));
   const initialOrigin=await p.evaluate(()=>performance.timeOrigin);
   await p.getByRole('link',{name:/published puja time references/}).press('Enter');
   await p.waitForURL(pan);
   await p.locator('[data-panchang-view="full"] [data-panchang-date]').waitFor();
   assert.equal(await p.evaluate(()=>performance.timeOrigin),initialOrigin,'actual instant Panchang injection');
   await p.waitForFunction(()=>window.__race.pending.length===1,{},{timeout:25000});
   await p.evaluate(()=>{window.document$.subscribe(()=>window.__race.docs++);window.__oldRoot=document.querySelector('[data-panchang-view="full"]');window.__oldArticle=document.querySelector('main article');});
   const input=p.locator('[data-panchang-view="full"] [data-panchang-date]');
   const first=await input.inputValue();assert.match(first,/^\d{4}-\d{2}-\d{2}$/);
   const legitimateDate=first===dates.legitimate?dates.first:dates.legitimate;
   assert.equal(await p.evaluate(()=>window.__race.release()),1);
   await p.waitForURL(pan+'?date='+first);
   await p.waitForFunction(()=>document.querySelector('[data-panchang-view="full"] [data-panchang-status]')?.dataset.state==='ready');
   assert.equal(new URL(p.url()).searchParams.get('date'),first);
   await input.evaluate((e,date)=>{e.value=date;e.dispatchEvent(new Event("change",{bubbles:true}));},legitimateDate);
   await p.waitForFunction(()=>window.__race.pending.length===1,{},{timeout:25000});
   assert.equal(await p.evaluate(()=>window.__race.release()),1);
   await p.waitForURL(pan+'?date='+legitimateDate);
   assert.equal(await input.inputValue(),legitimateDate);
   const legitimate=await state();
   assert(legitimate.history.some(h=>h.method==='replaceState'&&h.before===pan+'?date='+first&&h.after===pan+'?date='+legitimateDate&&h.root));
   // Hold genuine third calculation response. Then hold only destination HTML.
   await input.evaluate((e,date)=>{e.value=date;e.dispatchEvent(new Event('change',{bubbles:true}));},dates.stale);
   await p.waitForFunction(()=>window.__race.pending.length===1,{},{timeout:25000});
   const link=p.getByRole('link',{name:'Read festival stories and regional traditions'});
   const raw=await link.getAttribute('href'),target=new URL(raw,p.url());
   assert.equal(target.href,season+'#festival-journeys','canonical context link carries no date');
   let release;const wait=new Promise(r=>release=r);gate={seen:false,wait,release,pathname:target.pathname};
   const action=link.press('Enter');
   // Material must really change history before replacing the old document.
   await p.waitForFunction(({url})=>location.href===url&&!!window.__oldRoot?.isConnected&&window.__oldArticle===document.querySelector('main article'),{url:target.href},{timeout:8000});
   const deadline=Date.now()+5000;while(!gate.seen&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,25));
   assert.equal(gate.seen,true,'actual instant destination HTML is held');
   const before=await state();assert.equal(before.pending,1);assert(before.connected&&before.articleSame);const requested=before.requests.find(x=>x.id===before.results.at(-1));assert.equal(requested?.method,'day');assert.equal(requested?.date,dates.stale);
   const count=await p.evaluate(async()=>{const count=window.__race.release();await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));return count;});
   assert.equal(count,1);
   const after=await state();assert.equal(after.delivered,before.delivered+1);
   const fullWrites=after.history.slice(before.history.length).filter(h=>h.method==='replaceState'&&h.root&&h.before.startsWith(season));
   const stale=fullWrites.filter(h=>h.before!==h.after);
   for(const h of fullWrites.filter(h=>h.before===h.after))assert(h.dest===null&&h.stack.includes('bundle.hdc-lazy-35c306e9ba248b76.min.js:14:76990'),'only exact Material same-URL scroll-state writes are permitted');
   records.push({profile:ri===0?'unchanged':'route-guard',raw,legitimate,before,after,fullWrites,stale});
   await persistTrace();
   assert(after.connected&&after.articleSame,'destination still held and source root still connected');
   if(ri===0){assert.equal(stale.length,1,'actual unchanged runtime rewrites departed destination');const exact=new URL(target.href);exact.searchParams.set('date',dates.stale);assert.equal(stale[0].before,target.href);assert.equal(stale[0].dest,exact.href);assert.equal(stale[0].after,exact.href);assert.equal(after.url,exact.href);assert(stale[0].stack.includes('renderFull')&&stale[0].stack.includes('panchang-app.mjs:441:43'));}
   else{assert.equal(stale.length,0,'candidate prevents stale date rewrite');assert.equal(after.url,target.href);}
   release();gate=null;await action;
   await p.locator('h2#festival-journeys').waitFor({state:'visible'});assert.equal(await p.evaluate(()=>performance.timeOrigin),before.origin);
   // Independent stale Today action: date-carrying Panchang destination
   // is already pushed, while the outgoing Calendar article still exists.
   const departedCalendar=await context.newPage();
   try{
    const calendarURL=base+'hindu-calendar/';
    const response=await departedCalendar.goto(calendarURL+'?date=2027-01-01',{waitUntil:'domcontentloaded'});assert(response.ok());
    await departedCalendar.waitForFunction(()=>!!window.document$&&document.querySelector('[data-panchang-view="calendar"]')?.dataset.panchangReady==='ready');
    await departedCalendar.waitForFunction(()=>performance.getEntriesByType('resource').some(e=>e.name.endsWith('/sitemap.xml')&&e.responseEnd>0));
    const today=await departedCalendar.evaluate(()=>{const root=document.querySelector('[data-panchang-view="calendar"]');const timezone=root.querySelector('[data-panchang-timezone]').value;const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(p=>[p.type,p.value]));return parts.year+'-'+parts.month+'-'+parts.day;});
    const date=today==='2027-01-01'?'2027-02-01':'2027-01-01';
    if(date!=='2027-01-01'){await departedCalendar.locator('[data-month-next]').click();await departedCalendar.waitForURL(calendarURL+'?date='+date);}
    await departedCalendar.evaluate(()=>{window.__oldCalendar=document.querySelector('[data-panchang-view="calendar"]');window.__oldCalendarArticle=document.querySelector('main article');});
    const exitLink=departedCalendar.locator('[data-panchang-view="calendar"] [data-panchang-route="panchang"]');
    const contextURL=new URL(await exitLink.getAttribute('href'),departedCalendar.url());assert.equal(contextURL.href,pan+'?date='+date);
    let releaseCalendar;const calendarWait=new Promise(r=>releaseCalendar=r);
    gate={seen:false,wait:calendarWait,release:releaseCalendar,pathname:contextURL.pathname};
    const click=exitLink.press('Enter');
    await departedCalendar.waitForFunction(url=>location.href===url&&window.__oldCalendar?.isConnected&&window.__oldCalendarArticle===document.querySelector('main article'),contextURL.href,{timeout:8000});
    const deadlineCalendar=Date.now()+5000;while(!gate.seen&&Date.now()<deadlineCalendar)await new Promise(r=>setTimeout(r,25));assert(gate.seen,'actual Panchang HTML response held');
    const calendarBefore=await departedCalendar.evaluate(()=>({url:location.href,history:window.__race.history.slice(),month:document.querySelector('[data-calendar-month]')?.value,connected:!!window.__oldCalendar?.isConnected}));
    await departedCalendar.locator('[data-month-today]').click({noWaitAfter:true});
    const calendarAfter=await departedCalendar.evaluate(()=>({url:location.href,history:window.__race.history.slice(),month:document.querySelector('[data-calendar-month]')?.value,connected:!!window.__oldCalendar?.isConnected}));
    const calendarHistory=calendarAfter.history.slice(calendarBefore.history.length).filter(h=>h.method==='replaceState'&&h.view==='calendar'&&h.before.startsWith(pan));
    const calendarWrites=calendarHistory.filter(h=>h.before!==h.after);
    const scrollState=calendarHistory.filter(h=>h.before===h.after);
    for(const h of scrollState)assert(h.dest===null&&h.stack.includes('bundle.hdc-lazy-35c306e9ba248b76.min.js:14:76990'),'only exact Material same-URL scroll-state writes are permitted');
    records.push({profile:ri===0?'unchanged-calendar-today':'route-guard-calendar-today',date,today,calendarBefore,calendarAfter,calendarHistory,scrollState,calendarWrites});await persistTrace();
    assert(calendarBefore.connected&&calendarAfter.connected,'actual old Calendar still connected');
    if(ri===0){assert.equal(calendarWrites.length,1,'unchanged stale Today overwrites destination date');const exact=new URL(contextURL.href);exact.searchParams.set('date',today);assert.equal(calendarWrites[0].before,contextURL.href);assert.equal(calendarWrites[0].dest,exact.href);assert.equal(calendarWrites[0].after,exact.href);assert.equal(calendarAfter.url,exact.href);assert(calendarWrites[0].stack.includes('panchang-app.mjs:855:45')&&calendarWrites[0].stack.includes('HTMLButtonElement'));}
    else{assert.equal(calendarWrites.length,0,'candidate rejects stale Today');assert.equal(calendarAfter.url,contextURL.href);assert.equal(calendarAfter.month,calendarBefore.month);}
    releaseCalendar();gate=null;await click;
    await departedCalendar.locator('[data-panchang-view="full"]').waitFor();
   }finally{if(gate){gate.release();gate=null;}await departedCalendar.close();}
   if(ri===1){
    assert.equal(p.url(),target.href);
    const nav=p.getByRole('navigation',{name:'Jump to a season'});
    const initial=await p.evaluate(()=>{window.__finalArticle=document.querySelector('main article');return {pop:window.__race.pops,docs:window.__race.docs,length:history.length};});
    const jump=nav.getByRole('link',{name:/^Hemanta ·/i});assert.equal(new URL(await jump.getAttribute('href'),p.url()).href,season+'#hemanta');
    await jump.focus();await p.keyboard.press('Enter');await p.waitForURL(season+'#hemanta');await p.waitForFunction(()=>document.activeElement?.id==='hemanta');
    assert.deepEqual(await p.evaluate(()=>({same:window.__finalArticle===document.querySelector('main article'),pop:window.__race.pops,docs:window.__race.docs,length:history.length})),{same:true,pop:initial.pop+1,docs:initial.docs,length:initial.length+1});
    await p.goBack();await p.waitForURL(season+'#festival-journeys');await p.goForward();await p.waitForURL(season+'#hemanta');assert.equal(await p.evaluate(()=>performance.timeOrigin),before.origin);
    const direct=await context.newPage();try{
      const alias=pan+'index.html?date='+dates.first;
      const response=await direct.goto(alias,{waitUntil:'domcontentloaded'});assert(response.ok());
      await direct.waitForFunction(()=>window.__race.pending.length===1,{},{timeout:25000});
      assert.equal(await direct.locator('[data-panchang-view="full"] [data-panchang-date]').inputValue(),dates.first);
      assert.equal(await direct.evaluate(()=>window.__race.release()),1);
      await direct.waitForFunction(()=>document.querySelector('[data-panchang-view="full"] [data-panchang-status]')?.dataset.state==='ready');
      assert.equal(direct.url(),alias);
    }finally{await direct.close();}
    const calendar=await context.newPage();try{
      const calendarURL=base+'hindu-calendar/';
      const response=await calendar.goto(calendarURL+'?date='+dates.first,{waitUntil:'domcontentloaded'});assert(response.ok());
      await calendar.waitForFunction(()=>document.querySelector('[data-panchang-view="calendar"]')?.dataset.panchangReady==='ready');
      assert.equal(await calendar.locator('[data-calendar-month]').inputValue(),'12');
      await calendar.locator('[data-month-next]').click();
      await calendar.waitForURL(calendarURL+'?date=2027-01-01');
      assert.equal(await calendar.locator('[data-calendar-month]').inputValue(),'1');
      const today=await calendar.evaluate(()=>{const root=document.querySelector('[data-panchang-view="calendar"]');const timezone=root.querySelector('[data-panchang-timezone]').value;const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(p=>[p.type,p.value]));return parts.year+'-'+parts.month+'-'+parts.day;});
      await calendar.locator('[data-month-today]').click();
      await calendar.waitForURL(calendarURL+'?date='+today);
      const current=new URL(calendar.url());assert.equal(current.pathname,new URL(calendarURL).pathname);assert.equal(current.searchParams.get('date'),today);
    }finally{await calendar.close();}
    const dated=await context.newPage();try{
      const query=season+'?date='+dates.first;
      assert((await dated.goto(query,{waitUntil:'domcontentloaded'})).ok());
      await dated.waitForFunction(()=>!!window.document$);const beforeDated=await dated.evaluate(()=>({origin:performance.timeOrigin,length:history.length,pop:window.__race.pops}));
      const jumpDated=dated.getByRole('navigation',{name:'Jump to a season'}).getByRole('link',{name:/^Shishira ·/i});assert.equal(new URL(await jumpDated.getAttribute('href'),dated.url()).href,query+'#shishira');
      await jumpDated.focus();await dated.keyboard.press('Enter');await dated.waitForURL(query+'#shishira');await dated.waitForFunction(()=>document.activeElement?.id==='shishira');
      assert.deepEqual(await dated.evaluate(()=>({origin:performance.timeOrigin,length:history.length,pop:window.__race.pops})),{origin:beforeDated.origin,length:beforeDated.length+1,pop:beforeDated.pop+1});
    }finally{await dated.close();}
   }
   console.log('PASS causal Panchang departure trace',ri===0?'unchanged reproduces actual stale URL':'candidate guards departed route');
  }catch(error){
   const last=await p.evaluate(()=>({url:location.href,oldRoot:!!window.__oldRoot?.isConnected,articleSame:window.__oldArticle===document.querySelector('main article'),pending:window.__race?.pending.length,delivered:window.__race?.delivered,history:window.__race?.history,requests:window.__race?.requests,results:window.__race?.results,status:document.querySelector('[data-panchang-status]')?.dataset.state})).catch(()=>null);
   records.push({profile:ri===0?'unchanged':'route-guard',failure:String(error),gateSeen:gate?.seen??null,last});await persistTrace();failures++;console.error('PROFILE FAILED',ri===0?'unchanged':'route-guard',String(error).replace(/https?:\/\/[^\s/"<>]+/g,''));
  }finally{
   if(gate){gate.release();gate=null;}
   await context.close();await new Promise(r=>server.close(r));
  }
 }
}finally{await browser.close();}
assert.equal(failures,0,'both independent unchanged and candidate profiles must satisfy exact assertions');
