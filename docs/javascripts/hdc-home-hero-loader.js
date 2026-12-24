/* Home artwork only. Static image stays available without JS or WebGL. */
(()=>{
"use strict";const script=document.currentScript;
if(!script?.src||!("IntersectionObserver" in window))return;
const base=new URL("../",script.src),data=matchMedia("(prefers-reduced-data: reduce)"),forced=matchMedia("(forced-colors: active)");
const staticOnly=()=>data.matches||forced.matches||navigator.connection?.saveData||/^(slow-)?2g$/.test(navigator.connection?.effectiveType||"");
let started=false,observer;
const shouldLoad=()=>!!document.querySelector(".dhc-ghat-welcome figure")||
(!!document.querySelector("#welcome .ghat-home-frame figure")&&(!location.hash||location.hash==="#welcome"));
function load(){if(started||!shouldLoad()||staticOnly()||document.hidden)return;started=true;observer?.disconnect();
const css=document.createElement("link");css.rel="stylesheet";css.href=new URL("stylesheets/hdc-home-hero-motion.css",base).href;
const js=document.createElement("script");js.src=new URL("javascripts/hdc-home-hero-motion.js",base).href;js.defer=true;
css.onload=()=>{if(staticOnly()||document.hidden){css.remove();started=false;check();return;}document.head.append(js);};css.onerror=()=>{css.remove();started=false};js.onerror=()=>{js.remove();started=false};document.head.append(css);}
function check(){observer?.disconnect();if(started||!shouldLoad()||staticOnly()||document.hidden)return;const art=document.querySelector(".dhc-ghat-welcome figure")||document.querySelector("#welcome .ghat-home-frame figure");if(!art)return;observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))load();},{threshold:.05});observer.observe(art);}
addEventListener("hashchange",check);document.addEventListener("visibilitychange",check);
for(const q of [data,forced])q.addEventListener("change",check);navigator.connection?.addEventListener("change",check);
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",check,{once:true});else check();
})();
