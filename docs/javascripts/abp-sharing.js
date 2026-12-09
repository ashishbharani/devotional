(() => {
 'use strict';let cleanup=()=>{};
 const base=new URL('../',document.currentScript.src).href;
 function publicShareURL(href, baseHref, hasAnchor) {
  const source = new URL(href), base = new URL(baseHref);
  if (source.origin !== base.origin || !source.pathname.startsWith(base.pathname)) return null;
  const route = source.pathname.slice(base.pathname.length).replace(/index\.html$/, '');
  if (/^(?:journeys|favourites|reader|sanctuary)(?:\/|$)/.test(route)) return null;
  const safe = new URL(source.pathname, base.origin);
  const keys = route === 'find/' ? ['w','category','language','tier','country','form','identity','literal'] :
    route === 'explore/' ? ['w','category','language','form'] : route === 'a-z/' ? ['letter'] : [];
  for (const [key,value] of source.searchParams) {
    if (keys.includes(key) && source.searchParams.getAll(key).length === 1 &&
        value.length <= 300 && !/[\u0000-\u001f\u007f]/.test(value)) safe.searchParams.append(key,value);
  }
  if (source.hash) {
    try {
      const anchor = decodeURIComponent(source.hash.slice(1));
      if (anchor.length <= 180 && hasAnchor(anchor)) safe.hash = source.hash;
    } catch (_) { /* malformed fragments are not public anchors */ }
  }
  return safe.href;
 }
 function init(){
  cleanup();const root=document.querySelector('[data-share-page]');if(!root)return;
  const controller=new AbortController();cleanup=()=>controller.abort();
  root.querySelector('[data-page-share]').addEventListener('click',async()=>{
   const status=root.querySelector('[data-page-share-status]'),url=publicShareURL(location.href,base,id=>Boolean(document.getElementById(id)));
   const label=root.querySelector('[data-page-share-link]');label.hidden=true;label.querySelector('input').value='';
   if(!url){status.textContent='This address is not a shareable public page.';return;}
   try{
    if(navigator.share)await navigator.share({title:document.title,url});
    else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);if(root.isConnected)status.textContent='Page link copied.';}
    else throw new Error('manual');
   }catch(error){if(!root.isConnected||error.name==='AbortError')return;label.hidden=false;label.querySelector('input').value=url;label.querySelector('input').focus();status.textContent='Copy the link manually below.';}
  },{signal:controller.signal});
 }
 window.addEventListener('pagehide',()=>cleanup());window.addEventListener('pageshow',init);
 if(window.document$?.subscribe)window.document$.subscribe(init);else if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
