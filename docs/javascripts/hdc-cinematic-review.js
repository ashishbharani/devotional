/* Private full-site preview. Preserve the existing reduced-motion preference. */
(() => {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const root = document.documentElement;
  let previous = null;
  let stop = 0;
  const marker = "hdc-living-light-next";
  function takeMarker() {
    try {
      const pending = JSON.parse(sessionStorage.getItem(marker) || "null");
      sessionStorage.removeItem(marker);
      return !!pending && pending.path === location.pathname && Date.now() - pending.t < 6000;
    } catch (_) { return false; }
  }
  document.addEventListener("click", event => {
    if (!allowed() || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = event.target.closest?.("a[href]");
    if (!anchor || anchor.hasAttribute("download") || (anchor.target && anchor.target !== "_self")) return;
    const dest = new URL(anchor.href, location.href);
    if (dest.origin !== location.origin || dest.pathname === location.pathname ||
        !dest.pathname.startsWith(new URL(".", document.querySelector("script[src*='hdc-cinematic-review.js']").src).pathname.replace(/javascripts\/$/, ""))) return;
    try { sessionStorage.setItem(marker, JSON.stringify({ path: dest.pathname, t: Date.now() })); } catch (_) {}
  }, true);
  function clear() {
    clearTimeout(stop);
    previous?.classList.remove("ll-enter");
    if (root.classList.contains("ll-satin-arrival")) root.classList.remove("ll-satin-arrival");
  }
  function allowed() {
    return !reduced.matches && !root.classList.contains("abp-still") && !root.classList.contains("abp-hc");
  }
  function apply() {
    const page = document.querySelector("[data-hdc-living-scene]");
    if (!page || page === previous) return;
    const first = !previous;
    clear();
    previous = page;
    const incoming = takeMarker();
    if (page.dataset.hdcLivingScene === "reader" || !allowed()) return;
    if (!page.querySelector(".ll-light-track")) {
      const track = document.createElement("span");
      track.className = "ll-light-track";
      track.setAttribute("aria-hidden", "true");
      page.prepend(track);
    }
    if (first && !incoming && document.visibilityState === "hidden") return;
    page.classList.add("ll-enter");
    root.classList.add("ll-satin-arrival");
    stop = setTimeout(clear, 1480);
  }
  reduced.addEventListener("change", () => { if (!allowed()) clear(); });
  new MutationObserver(() => { if (!allowed()) clear(); }).observe(root, { attributes: true, attributeFilter: ["class"] });
  if (typeof document$ !== "undefined") document$.subscribe(apply);
  apply();
})();

/* A separate decorative stage. Pointer shading is desktop-only, frame-coalesced and on demand. */
(() => {
 const root=document.documentElement;
 const reduced=matchMedia("(prefers-reduced-motion: reduce)");
 const fine=matchMedia("(hover: hover) and (pointer: fine)");
 const forced=matchMedia("(forced-colors: active)");
 let page=null,world=null,frame=0;
 function allow(){
  return page?.dataset.hdcLivingScene!=="reader"&&fine.matches&&!reduced.matches&&!forced.matches&&
    !root.classList.contains("abp-still")&&!root.classList.contains("abp-hc");
 }
 function reset(){
  cancelAnimationFrame(frame);frame=0;
  world?.style.removeProperty("--ll-rake-x");
  world?.style.removeProperty("--ll-rake-y");
 }
 function stage(){
  const next=document.querySelector("[data-hdc-living-scene]");
  if(!next||next===page)return;
  reset();page=next;
  world=page.querySelector(".ll-depth-world");
  if(!world){
   world=document.createElement("span");world.className="ll-depth-world";world.setAttribute("aria-hidden","true");
   for(const name of ["ll-depth-arch","ll-depth-step","ll-depth-glint"]){
    const layer=document.createElement("i");layer.className=name;world.append(layer);
   }
   const plinth=document.createElement("span");plinth.className="ll-depth-plinth";plinth.setAttribute("aria-hidden","true");
   page.prepend(plinth);page.prepend(world);
  }
 }
 document.addEventListener("pointermove",event=>{
   if(!allow()||!world||frame||event.pointerType!=="mouse")return;
   const pointerX=event.clientX,pointerY=event.clientY;
   frame=requestAnimationFrame(()=>{
     frame=0;if(!allow()||!world)return;
     const b=world.getBoundingClientRect();
     if(pointerY<b.top||pointerY>b.bottom||pointerX<b.left||pointerX>b.right)return;
     world.style.setProperty("--ll-rake-x",((pointerX-b.left)/b.width*100).toFixed(1)+"%");
     world.style.setProperty("--ll-rake-y",((pointerY-b.top)/b.height*100).toFixed(1)+"%");
   });
 },{passive:true});
 document.documentElement.addEventListener("pointerleave",reset);
 for(const query of [reduced,fine,forced])query.addEventListener("change",reset);
 new MutationObserver(()=>{if(!allow())reset()}).observe(root,{attributes:true,attributeFilter:["class"]});
 if(typeof document$!=="undefined")document$.subscribe(stage);
 stage();
})();
/* Load optional season art only on the existing illustrated room routes.
   Keep the common generated stylesheet order intact. */
(()=>{
 const entry=document.currentScript?.src,key=Symbol.for("hdc.season.lazy");if(!entry||window[key])return;window[key]=true;
 const eligible=()=>!document.documentElement.hasAttribute("data-living-light-home")&&!!document.querySelector(".sc-room-gateway.sc-room-calendar .sc-rail-art,.sc-room-gateway.sc-room-library .sc-rail-art,.sc-room-gateway.sc-room-discovery .sc-rail-art,.sc-reader-hub-hero .reader-lamp-scene,.dhc-chamber-art");
 let pending=false,loaded=false;
 const start=()=>{
  if(loaded||pending||!eligible())return;pending=true;
  let link=document.querySelector('link[data-hdc-season-style]');
  if(!link){link=document.createElement("link");link.rel="stylesheet";link.href=new URL("../stylesheets/hdc-seasonal-layer.css",entry).href;link.setAttribute("data-hdc-season-style","");}
  const ready=()=>import(new URL("hdc-seasonal-layer.mjs",entry).href).then(()=>{loaded=true;pending=false;}).catch(()=>{pending=false;});
  if(link.sheet){ready();return;}
  link.addEventListener("load",ready,{once:true});
  link.addEventListener("error",()=>{link.remove();pending=false;},{once:true});
  if(!link.isConnected)document.head.append(link);
 };
 if(typeof document$!=="undefined")document$.subscribe(start);
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();
