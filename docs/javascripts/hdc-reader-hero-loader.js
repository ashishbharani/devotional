/* Readable Sanskrit manuscript is static HTML; optional light is scoped to
   the visible root Reader room. Direct chapter pages never use this loader. */
(()=>{
"use strict";
const script=document.currentScript;if(!script?.src)return;
const base=new URL("../",script.src);let started=false,observer;
const direct=location.pathname===new URL("reader/",base).pathname,active=()=>direct||location.hash==="#reader";
function load(){if(started||!active()||document.hidden)return;
 started=true;observer?.disconnect();
 const js=document.createElement("script");js.src=new URL("javascripts/hdc-reader-light.js",base).href;js.defer=true;
 // The direct hub's single route stylesheet contains the exact light rules,
 // and Material retains that static stylesheet across anchor replacements.
 if(direct){document.head.append(js);return;}
 const css=document.createElement("link");css.rel="stylesheet";css.href=new URL("stylesheets/hdc-reader-light.css",base).href;
 css.onload=()=>document.head.append(js);css.onerror=()=>{css.remove();started=false};document.head.append(css);}
function check(){observer?.disconnect();if(started||!active()||document.hidden)return;
 const target=document.querySelector(direct?".sc-reader-hub-hero .reader-lamp-scene":"#reader .reader-lamp-scene");if(!target)return;
 if(!("IntersectionObserver" in window)){load();return}
 observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))load()},{threshold:.05});observer.observe(target);}
addEventListener("hashchange",check);document.addEventListener("visibilitychange",check);
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",check,{once:true});else check();
})();
