import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {captureResponsiveFailure} from './qa-responsive-evidence.mjs';
const {chromium}=createRequire(path.join(process.cwd(),'package.json'))(process.env.HDC_PLAYWRIGHT||'playwright');
const out=process.argv[2]||'/tmp/dhc-disclosure-integrated';
await mkdir(out,{recursive:true});
const port=process.env.HDC_DISCLOSURE_PORT||4496;
const server=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{env:{...process.env,HDC_PREVIEW_PORT:port},stdio:['ignore','pipe','inherit']});
await once(server.stdout,'data');
const base='http://127.0.0.1:'+port+'/devotional/';
const b=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
const targets='details.hdc-finder-filters,details.abp-search-assist[data-recent-finds],details#reader-first-line,details.hdc-panchang-settings,details.abp-location-manual,.hdc-share-kit>details';
const widths=(process.env.HDC_DISCLOSURE_WIDTHS||'320,390,768,1440').split(',').map(Number);
const modes=(process.env.HDC_DISCLOSURE_MODES||'soft,dark,high,high-soft,forced,forced-dark').split(',');
const configs=widths.flatMap(w=>modes.map(mode=>({w,mode})));
const all=[];
function measure(e){
 function rgb(v){const x=v.match(/[\d.]+/g)?.map(Number);if(!x||x.length<3)return [0,0,0,0];const scale=v.startsWith('color(srgb ')?255:1;return [x[0]*scale,x[1]*scale,x[2]*scale,x[3]??1]}
 function bg(el){let a=rgb(getComputedStyle(el).backgroundColor);if(a[3]>=.999)return a;const p=el.parentElement?bg(el.parentElement):[255,255,255,1];return [a[0]*a[3]+p[0]*(1-a[3]),a[1]*a[3]+p[1]*(1-a[3]),a[2]*a[3]+p[2]*(1-a[3]),1]}
 function lum(v){return v.slice(0,3).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0)}
 function ratio(el,optionalFg){const s=getComputedStyle(el),b=bg(el),f=rgb(optionalFg||s.color),c=f.slice(0,3).map((x,i)=>x*f[3]+b[i]*(1-f[3]));return {fg:optionalFg||s.color,bg:s.backgroundColor,effectiveBg:b,ratio:(Math.max(lum(c),lum(b))+.05)/(Math.min(lum(c),lum(b))+.05)}}
 const s=e.querySelector(':scope>summary'),r=s.getBoundingClientRect();
 const visible=x=>!!x.getClientRects().length&&getComputedStyle(x).visibility==='visible';
 const els=[...e.querySelectorAll('p,a,label,button,input,select,textarea,summary,li,small')].filter(x=>x!==s&&visible(x)&&!x.disabled&&(x.textContent.trim()||x.matches('input:not([type=checkbox]):not([type=radio]),textarea,select')));
 return {summary:{...ratio(s),h:r.height,w:r.width,marker:getComputedStyle(s,'::after').backgroundColor,overflow:s.scrollWidth-s.clientWidth},body:ratio(e),controls:els.map(x=>({tag:x.tagName,text:(x.innerText||x.placeholder||x.ariaLabel||'').slice(0,60),...ratio(x)})),placeholders:els.filter(x=>x.matches('input[placeholder],textarea[placeholder]')).map(x=>({text:x.placeholder,...ratio(x,getComputedStyle(x,'::placeholder').color)}))};
}
try{
 for(let i=0;i<configs.length;i+=2){
  await Promise.all(configs.slice(i,i+2).map(async({w,mode})=>{
   const p=await b.newPage({viewport:{width:w,height:900},hasTouch:w<768,isMobile:w<768,deviceScaleFactor:1,serviceWorkers:'block',reducedMotion:'reduce',forcedColors:mode.startsWith('forced')?'active':'none',colorScheme:mode==='forced-dark'?'dark':'light'});
   try{
   await p.addInitScript(mode=>{localStorage.setItem('dhc-blend-display',mode==='soft'||mode==='high-soft'?'light':'dark');if(mode.startsWith('high'))localStorage.setItem('abp-a11y',JSON.stringify({contrast:true}))},mode);
   await p.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
   for(const route of ['find/','tools/','library/','panchang/','hindu-calendar/','date-converter/']){
    await p.goto(base+route,{waitUntil:'domcontentloaded'});
    await p.locator('.hdc-share-kit details>summary').waitFor({state:'visible'});
    async function verify(node){
     const s=node.locator(':scope>summary');await s.waitFor({state:'visible'});
     const txt=(await s.innerText()).trim(),before=await node.evaluate(e=>e.open);
     await s.focus();
     // Re-enter by real keyboard traversal after any earlier pointer/touch action.
     await p.keyboard.press('Shift+Tab');await p.keyboard.press('Tab');
     const focus=await s.evaluate(e=>({actual:document.activeElement===e,outline:getComputedStyle(e).outline,outlineStyle:getComputedStyle(e).outlineStyle,outlineWidth:parseFloat(getComputedStyle(e).outlineWidth),shadow:getComputedStyle(e).boxShadow}));
     assert.ok(focus.actual&&(focus.outlineStyle!=='none'&&focus.outlineWidth>=2||focus.shadow!=='none'),JSON.stringify({route,w,mode,txt,focus}));
     await p.keyboard.press('Enter');assert.notEqual(await node.evaluate(e=>e.open),before,txt+' Enter');
     if(before)await p.keyboard.press('Enter');assert.ok(await node.evaluate(e=>e.open),txt+' expanded');
     const rec=await node.evaluate(measure);
     assert.ok(rec.summary.ratio>=4.5&&rec.body.ratio>=4.5&&rec.summary.h>=43.5&&rec.summary.w>=43.5&&rec.summary.overflow<=1,JSON.stringify({route,w,mode,txt,rec}));
     assert.equal(rec.summary.marker,rec.summary.fg,txt+' accessible arrow uses foreground');
     assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),txt+' has no viewport overflow');
     assert.ok(rec.controls.every(e=>e.ratio>=4.5),JSON.stringify({route,w,mode,txt,failed:rec.controls.filter(e=>e.ratio<4.5)}));
     assert.ok(rec.placeholders.every(e=>e.ratio>=4.5),JSON.stringify({route,w,mode,txt,failed:rec.placeholders.filter(e=>e.ratio<4.5)}));
     await p.keyboard.press('Space');assert.equal(await node.evaluate(e=>e.open),false,txt+' Space closes');
     if(w<768){
      async function touch(expected){
       // A single actual tap must reach this summary. Native details default
       // action can settle on a later browser task; observe its exact state,
       // never retry the gesture or assign `open` in the test.
       await s.evaluate(el=>{
        el.__hdcTouchWitness={clicks:0,touches:0};
        el.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch')el.__hdcTouchWitness.touches++},{once:true,capture:true});
        el.addEventListener('click',e=>{if(e.isTrusted)el.__hdcTouchWitness.clicks++},{once:true,capture:true});
       });
       await s.tap();
       const state=await node.evaluate((el,expected)=>new Promise(resolve=>{
        const summary=el.querySelector(':scope>summary');
        let observer,timer;
        function finish(){observer?.disconnect();clearTimeout(timer);resolve({open:el.open,connected:el.isConnected,...summary?.__hdcTouchWitness});}
        if(el.open===expected){finish();return;}
        observer=new MutationObserver(()=>{if(el.open===expected||!el.isConnected)finish()});
        observer.observe(el,{attributes:true,attributeFilter:['open']});
        timer=setTimeout(finish,1000);
       }),expected);
       assert.deepEqual(state,{open:expected,connected:true,clicks:1,touches:1},JSON.stringify({route,w,mode,txt,expected,state}));
       assert.equal(await node.evaluate(e=>e.open),expected,txt+(expected?' touch opens':' touch closes'));
      }
      await touch(true);await touch(false);
     }
     if(before)await p.keyboard.press('Enter');
     all.push({route,w,mode,txt,focus,...rec});
    }
    if(route==='find/'){
     for(const sel of ['#abp-advanced-filters','[data-recent-finds]','#reader-first-line'])await verify(p.locator(sel));
     assert.equal(await p.locator('#catalogue-assist').evaluate((e,s)=>e.matches(s),targets),false);
    }
    if(route==='tools/')assert.equal(await p.locator('#help-me-choose').evaluate((e,s)=>e.matches(s),targets),false);
    if(route==='panchang/'){
     const settings=p.locator('details.hdc-panchang-settings').first();await verify(settings);
     // Synthetic sentinel: preserve the existing state-specific error color and weight,
     // even inside the newly themed panel. Never submit an actual request.
     const errors=await settings.evaluate(e=>{
      const inside=document.createElement('p'),outside=document.createElement('p');
      for(const el of [inside,outside]){el.className='abp-panchang__status';el.dataset.state='error';el.textContent='Synthetic validation error';}
      e.append(inside);e.after(outside);
      const color=x=>({color:getComputedStyle(x).color,weight:getComputedStyle(x).fontWeight});
      const result=[color(inside),color(outside)];inside.remove();outside.remove();return result;
     });
     assert.deepEqual(errors[0],errors[1],'state-specific error color and font weight still match');
     const nested=settings.locator('details.abp-location-manual').first();
     if(await nested.count()){if(!await settings.evaluate(e=>e.open))await settings.locator(':scope>summary').click();await verify(nested);if(await settings.evaluate(e=>e.open))await settings.locator(':scope>summary').click();}
     for(const d of await p.locator('details.hdc-panchang-compare,details.abp-location-manual').all())if(await d.locator(':scope>summary').isVisible())await verify(d);
    }
    if(route==='date-converter/'||route==='hindu-calendar/')for(const d of await p.locator('details.abp-location-manual').all())if(await d.locator(':scope>summary').isVisible())await verify(d);
    await verify(p.locator('.hdc-share-kit>details').first());
   }
   console.log('PASS',w,mode);
   }catch(e){await captureResponsiveFailure(p,'disclosure-'+w+'-'+mode,e);throw e;}finally{await p.close();}
  }));
  await writeFile(path.join(out,'results.json'),JSON.stringify(all));
 }
 await writeFile(path.join(out,'results.json'),JSON.stringify(all));
 assert.ok(all.length>=configs.length*15,'Expected targeted disclosure inventory is present');
 console.log('PASS',all.length,'scope-matched disclosure cases; real keyboard/touch, 44px minimum, expanded body and nested readable controls');
}finally{await b.close();server.kill();}
