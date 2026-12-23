/* Demand-only motion runtime on the Tools hero, never on unrelated pages. */
(()=>{
 const script=document.currentScript,art=document.querySelector(".dhc-chamber-art");
 if(!script?.src||!art||!("IntersectionObserver" in window))return;
 const data=matchMedia("(prefers-reduced-data:reduce)"),forced=matchMedia("(forced-colors:active)");
 const low=()=>data.matches||navigator.connection?.saveData||/^(slow-)?2g$/.test(navigator.connection?.effectiveType||"");
 let seen=false,started=false;
 const check=()=>{if(started||!seen||document.hidden||low()||forced.matches)return;started=true;const js=document.createElement("script");js.src=new URL("hdc-tools-chamber-motion.js",script.src).href;js.defer=true;js.onerror=()=>{started=false;js.remove()};document.head.append(js)};
 new IntersectionObserver(e=>{seen=e.some(x=>x.isIntersecting);check()},{threshold:.05}).observe(art);
 for(const q of [data,forced])q.addEventListener("change",check);
 navigator.connection?.addEventListener("change",check);document.addEventListener("visibilitychange",check);
})();
