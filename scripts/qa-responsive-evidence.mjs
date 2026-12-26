import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const clean=v=>String(v).replace(/[^a-zA-Z0-9._-]+/g,'-').slice(0,180);
export async function captureResponsiveFailure(page,test,error,extra={}){
 const dir=process.env.HDC_QA_FAILURES_DIR;if(!dir)return;
 // This evidence runs only in the isolated guest fixture; it must never mask the assertion.
 try {
  await mkdir(dir,{recursive:true});
  const stem=clean([test,Date.now(),process.pid].join('-'));
  const record={test,sha:process.env.GITHUB_SHA||null,head:process.env.HDC_QA_HEAD||null,base:process.env.HDC_QA_BASE||null,error:String(error?.stack||error),extra,geometry:null};
  if(page&&!page.isClosed()){
   try{record.geometry=await page.evaluate(()=>{const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}};const visible=e=>!!e.getClientRects().length&&getComputedStyle(e).visibility==='visible'&&!e.closest('[hidden]');return {route:location.pathname+location.hash,innerWidth,innerHeight,scrollWidth:document.documentElement.scrollWidth,dpr:devicePixelRatio,lang:document.documentElement.lang,theme:document.body?.getAttribute('data-md-color-scheme'),classes:document.documentElement.className,active:document.activeElement?.tagName,activeBox:document.activeElement?box(document.activeElement):null,controls:[...document.querySelectorAll('.hdc-header :is(a,button,label,input),.hdc-bottom-navigation :is(a,button),.ll-primary-rail :is(a,button),header.taskbar :is(a,button),nav.tabs :is(a,button),main :is(button,summary,input,select)')].filter(visible).slice(0,160).map(e=>({tag:e.tagName,label:(e.getAttribute('aria-label')||e.innerText||'').trim().slice(0,100),box:box(e),scrollWidth:e.scrollWidth,clientWidth:e.clientWidth}))}});}catch(e){record.geometryError=String(e);}
   try{await page.screenshot({path:join(dir,stem+'.png'),animations:'disabled',timeout:15000});}catch(e){record.screenshotError=String(e);}
  }
  await writeFile(join(dir,stem+'.json'),JSON.stringify(record,null,2));
 }catch(e){console.error('Failure evidence could not be saved:',String(e));}
}
