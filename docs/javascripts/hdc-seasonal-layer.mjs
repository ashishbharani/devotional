/* Independent reversible seasonal decoration. No forecast, network access,
   geolocation, shader replacement or source-art changes. */
import {getHeroSeasonState} from "../assets/panchang/hero-season-state.mjs";
import {localDateKey,instantForLocalTime} from "../assets/panchang/date-time.mjs";
import {loadSettings,SETTINGS_EVENT} from "../assets/panchang/settings.mjs";
// Exact normalized source-image safe masks, independently inspected at desktop
// and mobile. These exclude the celestial projection corridors and instruments,
// sacred folios, lamps, faces, controls and lower mobile caption plaques.
export const SCENES=[
 {id:"welcome",selector:"#welcome .ghat-home-frame > figure",mask:[.50,.065,.98,.955],figure:true,portal:true},
 {id:"darshan",selector:"#darshan .temple-shot",mask:[0,.88,1,.98],figure:true},
 {id:"panchang",selector:"#panchang .feature-art",mask:[.415,.035,.545,.105],native:[1536,1024]},
 {id:"library",selector:"#library .feature-art",mask:[.08,.76,.18,.82],native:[1536,1024]},
 {id:"reader",selector:"#reader .reader-lamp-scene",mask:[.76,.10,.94,.42],native:[1672,941]},
 {id:"find",selector:"#find .feature-art",mask:[.90,.80,.96,.86],native:[1536,1024]},
 {id:"panchang",selector:".sc-room-gateway.sc-room-calendar .sc-rail-art",mask:[.415,.035,.545,.105],background:"orbit.webp",direct:true},
 {id:"library",selector:".sc-room-gateway.sc-room-library .sc-rail-art",mask:[.08,.76,.18,.82],background:"scriptures.webp",direct:true},
 {id:"reader",selector:".sc-reader-hub-hero .reader-lamp-scene",mask:[.76,.10,.94,.42],native:[1672,941],direct:true,portal:true},
 {id:"find",selector:".sc-room-gateway.sc-room-discovery .sc-rail-art",mask:[.90,.80,.96,.86],background:"lens.webp",direct:true},
 {id:"tools",selector:".dhc-chamber-art",mask:[.035,.10,.15,.44],aspect:1672/941,direct:true,portal:true}
];
const clamp=n=>Math.max(0,Math.min(1,n));
const cycle=(x,m)=>((x%m)+m)%m;
function rand(i){let k=Math.imul(i+1,0x9e3779b1);k=Math.imul(k^(k>>>16),0x85ebca6b);k=Math.imul(k^(k>>>13),0xc2b2ae35);return ((k^(k>>>16))>>>0)/4294967296}
const rgba=(r,g,b,a)=>"rgba("+r+","+g+","+b+","+clamp(a)+")";
function wisp(c,x,y,radius,stretch,strength,colour){
 if(strength<=0)return;
 c.save();c.translate(x,y);c.scale(1,stretch);
 const g=c.createRadialGradient(0,0,0,0,0,radius);
 const [r,bg,b]=colour;g.addColorStop(0,rgba(r,bg,b,strength));g.addColorStop(.48,rgba(r,bg,b,strength*.46));g.addColorStop(1,rgba(r,bg,b,0));
 c.fillStyle=g;c.fillRect(-radius,-radius,radius*2,radius*2);c.restore();
}
function feather(c,w,h){
 c.save();c.globalCompositeOperation="destination-in";c.translate(w/2,h/2);c.scale(w/2,h/2);
 const g=c.createRadialGradient(0,0,0,0,0,1);
 g.addColorStop(0,"#000");g.addColorStop(.55,"#000");g.addColorStop(1,"transparent");
 c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
}
export function paintSeasonLayer(c,w,h,scene,state,t=0){
 if(!c||!(w>0&&h>0))return;
 c.clearRect(0,0,w,h);
 const e=state?.effects;if(!e||state.id==="neutral")return;
 if(scene==="darshan"){
  if(!e.interior)return;
  const g=c.createLinearGradient(0,h,0,0),cool=state.sky[2]>state.sky[0],shade=cool?[161,186,217]:[225,190,131];
  g.addColorStop(0,rgba(...shade,e.interior*.9));g.addColorStop(.55,rgba(...shade,e.interior*.14));g.addColorStop(1,rgba(...shade,0));c.fillStyle=g;c.fillRect(0,0,w,h);return;
 }
 if(scene==="panchang"){
  // Sky-only: no overlay reaches the x=.235 and x=.31 celestial
  // projection corridors or the engraved crescent/dial.
  for(let j=0;j<3;j++){
   const x=w*cycle(.12+j*.44+t*(.06+.06*e.wind),1.45)-w*.20;
   wisp(c,x,h*(.36+j%2*.25),w*.47,.29,e.cloud*.24,[218,229,244]);
  }
  if(e.rain>0){
   for(let j=0;j<7;j++){const x=cycle(rand(j*2)*w-t*w*.12,w),y=cycle(rand(j*2+1)*h+t*h*.55,h);
    c.strokeStyle=rgba(223,234,244,e.rain*.20);c.lineWidth=.7;c.beginPath();c.moveTo(x,y);c.lineTo(x-2,y+4);c.stroke();}
  }
  if(e.fog>0)wisp(c,w*(.5+Math.sin(t*.4)*.18),h*.68,w*.65,.23,e.fog*.12,[220,234,244]);
  feather(c,w,h);return;
 }
 if(["library","reader","find","tools"].includes(scene)){
  // Only reflected light on inspected textile, wall or window zones.
  // Indoor weather is never simulated.
  const cool=state.sky[2]>state.sky[0],shade=cool?[165,195,226]:[231,191,127];
  wisp(c,w*.5,h*.5,w*.7,Math.max(.3,h/w),e.interior*.70,shade);
  feather(c,w,h);return;
 }
 if(scene!=="welcome")return;
 // The portal occupies only the weather union's bounding rectangle.
 // Render in original normalized artwork coordinates, translated into the
 // smaller physical canvas; no compositor surface touches rounded corners.
 const [left,top,right,bottom]=SCENES[0].mask;
 w=w/(right-left);h=h/(bottom-top);
 c.save();c.translate(-w*left,-h*top);
 // All five approved ghat variants share the clear sky and lower empty
 // water regions below. Keep the left worshippers/rituals/diya area, the
 // x=.761/.80 Sun/Moon paths and halo, their reflection and the animated
 // boat patches (source maximum y<.77) untouched.
 const sky=[[.50,.075,.67,.25],[.89,.065,.975,.37]],water=[.835,.805,.98,.955];
 // In real darkness the source-texture cloud motion already provides the
 // visible cloud detail. Do not place pale blurred daytime wisps over it.
 const ambient=Number.isFinite(state.homeCloudLight)?clamp(state.homeCloudLight):1;
 const clipRect=([x0,y0,x1,y1])=>{c.beginPath();c.rect(w*x0,h*y0,w*(x1-x0),h*(y1-y0));c.clip();};
 // Preserve the inspected safe rectangles as hard EXCLUSION boundaries,
 // but taper the visible weather opacity to zero inside each boundary.
 // Re-mask a padded zone after restoring the original hard clip. This
 // also clears antialiased clip-edge residue; the padded zones are disjoint.
 const featherZone=([x0,y0,x1,y1])=>{
  c.save();clipRect([x0-3/w,y0-3/h,x1+3/w,y1+3/h]);c.globalCompositeOperation="destination-in";
  c.translate(w*(x0+x1)/2,h*(y0+y1)/2);c.scale(w*(x1-x0)/2,h*(y1-y0)/2);
  const g=c.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,"#000");g.addColorStop(.50,"#000");g.addColorStop(.75,rgba(0,0,0,.50));
  g.addColorStop(.90,rgba(0,0,0,.06));g.addColorStop(.96,rgba(0,0,0,.01));g.addColorStop(1,"transparent");
  c.fillStyle=g;c.fillRect(-1.3,-1.3,2.6,2.6);c.restore();
 };
 for(const [j,zone] of sky.entries()){
  const [x0,y0,x1,y1]=zone;c.save();clipRect(zone);
  for(let k=0;k<3;k++){
   const x=w*(x0+(x1-x0)*cycle(.08+k*.34+t*(.035+.075*e.wind),1));
   wisp(c,x,h*(y0+(y1-y0)*(.30+k%2*.28)),w*(x1-x0)*.7,.25,e.cloud*.18*ambient,[213,225,239]);
  }
  if(e.rain>0){
   const n=Math.max(1,Math.round(w*h*(x1-x0)*(y1-y0)/500*e.rain));
   for(let k=0;k<n;k++){
    const a=rand((k+j*997)*2),b=rand((k+j*997)*2+1),x=w*(x0+(x1-x0)*cycle(a-t*(.35+b)*(.09+.12*e.wind),1)),y=h*(y0+(y1-y0)*cycle(b+t*(.45+a)*.9,1)),len=5+10*b;
    const g=c.createLinearGradient(x,y,x-len*(.18+.22*e.wind),y+len);
    const rainLight=.35+.65*ambient;
    g.addColorStop(0,rgba(218,234,248,0));g.addColorStop(.35,rgba(218,234,248,.34*rainLight));g.addColorStop(1,rgba(218,234,248,.04*rainLight));
    c.strokeStyle=g;c.lineWidth=.8;c.beginPath();c.moveTo(x,y);c.lineTo(x-len*(.18+.22*e.wind),y+len);c.stroke();
   }
  }
  c.restore();featherZone(zone);
 }
 if(e.fog>0){
  c.save();clipRect(water);
  for(let j=0;j<4;j++)wisp(c,w*(.85+j*.035)+Math.sin(t*.9+j)*w*.025,h*(.845+j*.022),w*.10,.25,e.fog*.24,[223,235,239]);
  c.restore();featherZone(water);
 }
 c.restore();
}
function preferences(root,queries,connection){
 return !document.hidden&&!queries.some(q=>q.matches)&&!connection?.saveData&&!/^(slow-)?2g$/.test(connection?.effectiveType||"")&&
 !root.matches(".abp-still,.abp-hc,[data-still],[data-clear],[data-reading-focus]");
}
function install(){
 const root=document.documentElement,queries=["(prefers-reduced-motion:reduce)","(forced-colors:active)","(prefers-reduced-data:reduce)"].map(x=>matchMedia(x)),connection=navigator.connection;
 if(typeof IntersectionObserver!=="function"||typeof ResizeObserver!=="function"||!CSS.supports("mask-image","radial-gradient(ellipse,#000,transparent)"))return;
 let styleFailed=false,disposed=false,scheduled=0,frame=0,timer=0,active=null,observed=null,visible=false,started=0,last=0;
 const ctl=new AbortController(),opts={signal:ctl.signal};
 const stop=()=>{if(frame)cancelAnimationFrame(frame);frame=0;};
 function remove(){stop();active?.canvas.remove();active=null}
 function rectFor(fig,scene){
  const p=fig.parentElement,pr=p?.getBoundingClientRect();if(!p||!pr)return null;
  let r=fig.getBoundingClientRect();
  if(scene.background){
   const css=getComputedStyle(fig),url=css.backgroundImage;
   const match=/^url\((["']?)(.*?)\1\)$/.exec(url);
   let source;try{source=match&&new URL(match[2],location.href);}catch{return null;}
   if(!source||source.origin!==location.origin||css.backgroundSize!=="contain"||css.backgroundPosition!=="50% 50%")return null;
   let native=[620,413];
   if(source.protocol==="blob:"&&scene.id==="panchang"){
    // The existing sky renderer owns the generated local PNG. Accept only
    // its exact URL and original source geometry, never an arbitrary blob.
    const proof=window[Symbol.for("dhc.panchang.cleanArtwork")]?.get(fig,source.href);
    if(!proof||proof.cleanURL!==source.href)return null;
    let origin;try{origin=new URL(proof.originalURL,location.href);}catch{return null;}
    if(origin.origin!==location.origin||origin.protocol!==location.protocol||origin.search||origin.hash)return null;
    if(origin.pathname.endsWith("/assets/images/sanctuary-review/orbit.webp")&&proof.width===620&&proof.height===413)native=[620,413];
    else if(origin.pathname.endsWith("/assets/living-light/9c861220c8d146bc.webp")&&proof.width===1536&&proof.height===1024)native=[1536,1024];
    else return null;
   }else if(source.protocol!==location.protocol||!source.pathname.endsWith("/assets/images/sanctuary-review/"+scene.background))return null;
   const scale=Math.min(r.width/native[0],r.height/native[1]),w=native[0]*scale,h=native[1]*scale;
   r={left:r.left+(r.width-w)/2,top:r.top+(r.height-h)/2,width:w,height:h};
  }else{
   const img=fig.querySelector("img");if(!img?.naturalWidth)return null;
   if(scene.native&&(img.naturalWidth!==scene.native[0]||img.naturalHeight!==scene.native[1]))return null;
   if(scene.aspect&&Math.abs(img.naturalWidth/img.naturalHeight-scene.aspect)>.015)return null;
   if(!scene.figure){r=img.getBoundingClientRect();if(Math.abs(r.width/r.height-img.naturalWidth/img.naturalHeight)>.02)return null;}
  }
  if(r.width<32||r.height<24)return null;
  const [a,b,c,d]=scene.mask,rect={left:r.left+r.width*a,top:r.top+r.height*b,width:r.width*(c-a),height:r.height*(d-b)};
  if(rect.width<4||rect.height<4)return null;
  if(scene.portal||getComputedStyle(p).position==="static")return {p:document.body,...rect,portal:true};
  return {p,left:rect.left-pr.left-p.clientLeft+p.scrollLeft,top:rect.top-pr.top-p.clientTop+p.scrollTop,width:rect.width,height:rect.height};
 }
 function place(rec){
  const r=rectFor(rec.fig,rec.scene);if(!r){remove();return false;}
  const {canvas}=rec;canvas.toggleAttribute("data-portal",!!r.portal);const scale=Math.min(1,1100/r.width,700/r.height);
  const w=Math.max(1,Math.round(r.width*scale)),h=Math.max(1,Math.round(r.height*scale));
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  Object.assign(canvas.style,{left:r.left+"px",top:r.top+"px",width:r.width+"px",height:r.height+"px"});
  if(canvas.parentElement!==r.p)r.p.append(canvas);
  return true;
 }
 function paintState(record){
  if(record.scene.id!=="welcome")return record.state;
  const text=record.fig.closest(".ghat-home-frame")?.querySelector(".hdc-moon-phase-note")?.dataset.sunAltitude;
  const altitude=text===undefined?NaN:Number(text);
  if(!Number.isFinite(altitude))return record.state;
  const factor=clamp((altitude+15)/10);
  return {...record.state,homeCloudLight:factor*factor*(3-2*factor)};
 }
 function draw(time){
  frame=0;if(!active||!visible||!preferences(root,queries,connection)){remove();return;}
  if(time-last>=50){last=time;paintSeasonLayer(active.ctx,active.canvas.width,active.canvas.height,active.scene.id,paintState(active),(time-started)/1000);}
  if(["welcome","panchang"].includes(active?.scene.id))frame=requestAnimationFrame(draw);
 }
 function mount(fig,scene,state){
  if(active?.fig===fig){active.state=state;if(place(active)&&!["welcome","panchang"].includes(scene.id))paintSeasonLayer(active.ctx,active.canvas.width,active.canvas.height,scene.id,state,0);return;}
  remove();
  const canvas=document.createElement("canvas");canvas.className="hdc-season-layer";canvas.dataset.scene=scene.id;canvas.setAttribute("aria-hidden","true");const ctx=canvas.getContext("2d");
  if(!ctx)return;active={fig,scene,state,canvas,ctx};started=performance.now();last=started-50;
  if(!place(active))return;paintSeasonLayer(ctx,canvas.width,canvas.height,scene.id,paintState(active),0);if(["welcome","panchang"].includes(scene.id))frame=requestAnimationFrame(draw);
 }
 const io=new IntersectionObserver(entries=>{for(const ent of entries)if(ent.target===observed){visible=ent.isIntersecting&&ent.intersectionRatio>0;syncSoon();}},{threshold:[0,.01]});
 const ro=new ResizeObserver(()=>{syncSoon();});
 function observe(fig){if(fig===observed)return;remove();io.disconnect();ro.disconnect();observed=fig;visible=false;if(fig){io.observe(fig);ro.observe(fig);if(fig.parentElement)ro.observe(fig.parentElement);}}
 function styleReady(){
  if(styleFailed)return false;
  let link=document.querySelector('link[href$="hdc-seasonal-layer.css"]');
  if(link?.sheet)return true;
  if(link){link.addEventListener("load",syncSoon,{once:true});return false;}
  if(!link){
   link=document.createElement("link");link.rel="stylesheet";link.href=new URL("../stylesheets/hdc-seasonal-layer.css",import.meta.url).href;
   link.setAttribute("data-hdc-season-style","");
   link.addEventListener("load",syncSoon,{once:true});
   link.addEventListener("error",()=>{styleFailed=true;link.remove();remove();},{once:true});
   document.head.append(link);
  }
  return false;
 }
 function sync(){
  scheduled=0;if(disposed)return;
  clearTimeout(timer);timer=0;
  const current=SCENES.find(s=>{const f=document.querySelector(s.selector),room=f?.closest("[data-room]");return f&&(s.direct?!root.hasAttribute("data-living-light-home"):room&&!room.hidden)&&f.getClientRects().length>0;});
  const fig=current?document.querySelector(current.selector):null;observe(fig);
  if(!fig){document.querySelector("link[data-hdc-season-style]")?.remove();remove();return;}
  if(!styleReady()){remove();return;}
  if(!visible||!preferences(root,queries,connection)){remove();return;}
  let state;try{
   let when=new Date(),where=loadSettings().location;
   if(current.direct&&current.id==="panchang"){
    const view=document.querySelector('[data-panchang-view="full"]'),picked=view?.querySelector("[data-panchang-date],[data-convert-gregorian]")?.value;
    if(view){where=view._panchangSettings?.location;if(!picked||!where?.timezone){remove();return;}if(picked!==localDateKey(when,where.timezone))when=instantForLocalTime(picked,{hour:12},where.timezone,where.timezoneOffset??0);}
   }
   state=getHeroSeasonState(when,where);
  }catch{remove();return;}
  if(state.id==="neutral"||!Object.values(state.effects).some(x=>x>0)){remove();return;}
  mount(fig,current,state);
  timer=setTimeout(syncSoon,60000-Date.now()%60000+100);
 }
 function syncSoon(){if(!disposed&&!scheduled)scheduled=requestAnimationFrame(sync);}
 const mo=new MutationObserver(syncSoon);mo.observe(document.head,{childList:true});mo.observe(root,{attributes:true,attributeFilter:["class","data-still","data-clear","data-reading-focus","data-living-light-home"]});
 // Observe explicit room hidden state, not the whole document or the layer itself.
 for(const s of SCENES){let room=document.querySelector(s.selector)?.closest("[data-room]");if(room)mo.observe(room,{attributes:true,attributeFilter:["hidden"]});}
 for(const q of queries)q.addEventListener("change",syncSoon,opts);
 connection?.addEventListener("change",syncSoon,opts);
 for(const ev of ["hashchange","popstate","pageshow",SETTINGS_EVENT,"storage","resize","scroll","dhc:panchang-clean-artwork-change"])window.addEventListener(ev,syncSoon,opts);
 document.addEventListener("visibilitychange",()=>{if(document.hidden)remove();syncSoon();},opts);
 document.addEventListener("change",syncSoon,opts);
 document.addEventListener("load",e=>{if(e.target===observed?.querySelector("img"))syncSoon();},{capture:true,signal:ctl.signal});
 const subscription=typeof document$!=="undefined"?document$.subscribe(syncSoon):null;
 window.addEventListener("pagehide",e=>{remove();if(e.persisted)return;disposed=true;ctl.abort();mo.disconnect();ro.disconnect();io.disconnect();subscription?.unsubscribe?.();clearTimeout(timer);if(scheduled)cancelAnimationFrame(scheduled);},opts);
 syncSoon();
}
if(typeof document!=="undefined"){
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",install,{once:true});
 else install();
}
