/* Approved Panchang artwork only; static original stays available without JS. */
(()=>{
"use strict";const script=document.currentScript;
if(!script?.src||!("IntersectionObserver" in window))return;
const base=new URL("../",script.src),data=matchMedia("(prefers-reduced-data:reduce)"),forced=matchMedia("(forced-colors:active)");
const low=()=>data.matches||navigator.connection?.saveData||/^(slow-)?2g$/.test(navigator.connection?.effectiveType||"");
const target=()=>location.hash==="#panchang"?document.querySelector("#panchang .feature-art"): /\/panchang\/$/.test(location.pathname)?document.querySelector(".sc-room-gateway.sc-room-calendar .sc-rail-art"):null;
let started=false,observer;
function load(){if(started||low()||forced.matches||document.hidden||!target())return;started=true;observer?.disconnect();
 const css=document.createElement("link");css.rel="stylesheet";css.href=new URL("stylesheets/hdc-panchang-hero-motion.css",base).href;
 const js=document.createElement("script");js.src=new URL("javascripts/hdc-panchang-hero-motion.js",base).href;js.defer=true;
 css.onload=()=>document.head.append(js);css.onerror=()=>{css.remove();started=false};js.onerror=()=>{js.remove();started=false};document.head.append(css);}
function check(){observer?.disconnect();if(started||low()||forced.matches||document.hidden)return;const art=target();if(!art)return;
 observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))load()},{threshold:.05});observer.observe(art);}
addEventListener("hashchange",check);document.addEventListener("visibilitychange",check);
 for(const q of [data,forced])q.addEventListener("change",check);navigator.connection?.addEventListener("change",check);
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",check,{once:true});else check();
})();
