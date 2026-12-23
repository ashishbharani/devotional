/* Home artwork only. Static image stays available without JS or WebGL. */
(()=>{
"use strict";const script=document.currentScript;
if(!script?.src||!("IntersectionObserver" in window))return;
const base=new URL("../",script.src);let started=false,observer;
const shouldLoad=()=>!!document.querySelector(".dhc-ghat-welcome figure")||
(!!document.querySelector("#welcome .ghat-home-frame figure")&&(!location.hash||location.hash==="#welcome"));
function load(){if(started||!shouldLoad())return;started=true;observer?.disconnect();
const css=document.createElement("link");css.rel="stylesheet";css.href=new URL("stylesheets/hdc-home-hero-motion.css",base).href;
const js=document.createElement("script");js.src=new URL("javascripts/hdc-home-hero-motion.js",base).href;js.defer=true;
css.onload=()=>document.head.append(js);css.onerror=()=>css.remove();document.head.append(css);}
function check(){if(started||!shouldLoad())return;const art=document.querySelector(".dhc-ghat-welcome figure")||document.querySelector("#welcome .ghat-home-frame figure");if(!art)return;observer?.disconnect();observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))load();},{threshold:.05});observer.observe(art);}
addEventListener("hashchange",check);
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",check,{once:true});else check();
})();
