/* Library surface only: never request optional artwork on another room or low-data network. */
(()=>{
 "use strict";
 const script=document.currentScript;if(!script?.src||!("IntersectionObserver" in window))return;
 const root=document.documentElement,base=new URL("../",script.src);
 const reducedData=matchMedia("(prefers-reduced-data: reduce)"),forced=matchMedia("(forced-colors: active)");
 const lowData=()=>reducedData.matches||navigator.connection?.saveData||/^(slow-)?2g$/.test(navigator.connection?.effectiveType||"");
 const target=()=>document.querySelector(".sc-room-gateway.sc-room-library .sc-rail-art")||
  (location.hash==="#library"?document.querySelector("#library .feature-art img")?.closest(".feature-art"):null);
 let observer,started=false;
 function load(){if(started||lowData()||forced.matches||document.hidden||!target())return;
  started=true;observer?.disconnect();
  const css=document.createElement("link");css.rel="stylesheet";css.href=new URL("stylesheets/hdc-library-hero-motion.css",base).href;
  const js=document.createElement("script");js.src=new URL("javascripts/hdc-library-hero-motion.js",base).href;js.defer=true;
  css.onload=()=>document.head.append(js);css.onerror=()=>{css.remove();started=false};document.head.append(css);}
 function check(){
  observer?.disconnect();if(started||lowData()||forced.matches||document.hidden)return;
  const art=target();if(!art)return;
  observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))load()},{threshold:.05});observer.observe(art);}
 addEventListener("hashchange",check);document.addEventListener("visibilitychange",check);reducedData.addEventListener("change",check);forced.addEventListener("change",check);navigator.connection?.addEventListener("change",check);
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",check,{once:true});else check();
})();
