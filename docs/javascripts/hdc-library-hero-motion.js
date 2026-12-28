/* Approved stationary Library hero only. Original artwork and controls remain available. */
(()=>{
"use strict";
const script=document.currentScript,root=document.documentElement;
if(!script?.src||root.hasAttribute("data-library-hero-mounted")||!("IntersectionObserver" in window)||!("ResizeObserver" in window))return;
root.setAttribute("data-library-hero-mounted","");
const base=new URL("../",script.src),tau=Math.PI*2;
const reduce=matchMedia("(prefers-reduced-motion: reduce)"),forced=matchMedia("(forced-colors: active)"),reducedData=matchMedia("(prefers-reduced-data: reduce)");
const lowData=()=>reducedData.matches||navigator.connection?.saveData||/^(slow-)?2g$/.test(navigator.connection?.effectiveType||"");
const canGrade=()=>!document.hidden&&!forced.matches&&!lowData()&&!root.matches(".abp-hc,[data-clear]");
const canMove=()=>canGrade()&&!reduce.matches&&!root.matches("[data-still],[data-reading-focus],.abp-still,[data-gentle-motion]")&&(navigator.hardwareConcurrency||8)>2&&navigator.connection?.effectiveType!=="3g";
const libraryArt=()=>document.querySelector(".sc-room-gateway.sc-room-library .sc-rail-art")||(location.hash==="#library"?document.querySelector("#library .feature-art img")?.closest(".feature-art"):null);
 const roomUniforms=`
   uniform float roomDay,dayNeutral,moonLight,motionAmount;
   uniform vec3 seasonAmbient;
   vec3 readingLight(vec3 rgb,float lamp){
    float warm=max(0.,rgb.r-rgb.b);
    vec3 neutral=rgb+vec3(-.18,.09,.33)*warm*dayNeutral;
    neutral*=vec3(1.07,1.09,1.13);
    vec3 evening=mix(rgb,neutral,dayNeutral);
    vec3 night=rgb*vec3(.49,.62,.83);
    // The actual diya lights its nearby pages, bowl and cloth; not a drawn ray.
    night=mix(night,rgb*vec3(1.02,.94,.78),lamp);
    return mix(night,evening,roomDay);
   }
  `;
  const librarySource=`
   precision mediump float;
   varying vec2 uv; uniform sampler2D surface; uniform float phase; uniform vec4 sourceRect;
   ${roomUniforms}
   void main(){
    vec2 p=sourceRect.xy+uv*sourceRect.zw;
    float x=p.x,y=1.-p.y;
    // The manuscript, stand, pot and cloth remain absolutely fixed.
    
    // The wick bends from the original luminous texture and remains tied to
    // its base. Its warm reflections follow the existing page and brass.
    float lift=clamp((.128-y)/.105,0.,1.);
    float dx=lift*(.016*sin(phase*3.+y*16.)+.005*sin(phase*7.+y*31.))*motionAmount;
    float dy=lift*lift*(.008*sin(phase*4.+y*12.)+.003*sin(phase*9.))*motionAmount;
    // Original wick position stays anchored. Broader feather encompasses the
    // actual flame tip, never the bowl or manuscript edges.
    float fMask=1.-smoothstep(.66,1.02,length(vec2((x-.131)/.038,(y-.074)/.078)));
    fMask*=1.-smoothstep(.118,.133,y);
    vec3 rgb=texture2D(surface,clamp(p+vec2(dx,dy)*fMask,.001,.999)).rgb;
    float nearLamp=exp(-length(vec2((x-.135)/.34,(y-.13)/.38))*1.5);
    float pageLamp=exp(-length(vec2((x-.38)/.82,(y-.36)/.74))*1.5);
    float staticFlame=(1.-smoothstep(.70,1.03,length(vec2((x-.131)/.028,(y-.073)/.074))))*(1.-smoothstep(.118,.137,y));
    float influence=clamp(max(nearLamp*.94,pageLamp*.70)+staticFlame,0.,1.);
    rgb=readingLight(rgb,influence);
    // The glow and bounce follow the recorded lamp, its brass bowl and
    // the left-hand parchment. No texture displacement on the pages.
    float halo=1.-smoothstep(.20,1.,length(vec2((x-.131)/.097,(y-.086)/.139)));
    float brass=1.-smoothstep(.23,1.,length(vec2((x-.134)/.132,(y-.156)/.102)));
    float paper=(1.-smoothstep(.12,1.,length(vec2((x-.398)/.225,(y-.280)/.255))))*smoothstep(.268,.342,x);
    float litMask=max(fMask,max(halo,max(brass,paper*.88)));
    if(motionAmount>.5){
     if(litMask<.001){gl_FragColor=vec4(0.);return;}
     float flicker=.55*sin(phase*3.)+.28*sin(phase*5.+.7)+.17*sin(phase*11.+1.3);
     float amber=smoothstep(.035,.20,rgb.r-rgb.b);
     float luminance=dot(rgb,vec3(.2126,.7152,.0722));
     float metal=brass*amber*smoothstep(.05,.43,luminance);
     float gain=(.042*halo+.105*metal+.045*paper+.075*fMask)*flicker*(1.+.66*(1.-roomDay));
     // Restrained warm response to flame intensity, not an artificial beam.
     rgb*=vec3(1.+gain*1.12,1.+gain*.70,1.+gain*.27);
    }
    // Preserve the manuscript, lamp, vessel and ornaments. Only the actual
     // blue background textile above the book receives seasonal ambient light.
     float cloth=smoothstep(.26,.33,x)*(1.-smoothstep(.91,.98,x))
         *(1.-smoothstep(.064,.100,y))*smoothstep(.008,.07,rgb.b-rgb.r);
     rgb*=mix(vec3(1.),seasonAmbient,cloth);
     gl_FragColor=vec4(rgb,motionAmount>.5?litMask:1.);
   }
  `;

function makeTexture(canvas,image,moving,rect=[0,0,1,1]){
 const gl=canvas.getContext("webgl",{alpha:true,premultipliedAlpha:false,antialias:false,depth:false,stencil:false,powerPreference:"low-power"});
 if(!gl||!image.naturalWidth)return null;
 function compile(type,src){const shader=gl.createShader(type);gl.shaderSource(shader,src);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){gl.deleteShader(shader);return null}return shader;}
 const vert=compile(gl.VERTEX_SHADER,`attribute vec2 position;varying vec2 uv;void main(){uv=position*.5+.5;gl_Position=vec4(position,0.,1.);}`),frag=compile(gl.FRAGMENT_SHADER,librarySource);
 if(!vert||!frag)return null;
 const program=gl.createProgram();gl.attachShader(program,vert);gl.attachShader(program,frag);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;gl.useProgram(program);
 const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 const pos=gl.getAttribLocation(program,"position");gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
 const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
 for(const [key,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,key,v);
 // Original pixels are never upscaled. On smaller screens prefilter only
 // to the render resolution; the retained full-size master supports HD.
 let source=image;
 const width=moving?image.naturalWidth:Math.min(image.naturalWidth,Math.ceil(canvas.width*1.35));
 if(width<image.naturalWidth){const small=document.createElement("canvas");small.width=width;small.height=Math.round(width*image.naturalHeight/image.naturalWidth);const c=small.getContext("2d");c.imageSmoothingEnabled=true;c.imageSmoothingQuality="high";c.drawImage(image,0,0,small.width,small.height);source=small;}
 const sw=source.naturalWidth||source.width,sh=source.naturalHeight||source.height;
 try{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source)}catch{return null}
 const uniform=name=>gl.getUniformLocation(program,name),phase=uniform("phase"),day=uniform("roomDay"),neutral=uniform("dayNeutral"),moon=uniform("moonLight"),seasonAmbient=uniform("seasonAmbient"),motion=uniform("motionAmount");
 gl.uniform4f(uniform("sourceRect"),...rect);gl.clearColor(0,0,0,0);
 return {draw(t,sky){if(gl.isContextLost()||!sky)return false;gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT);gl.uniform1f(phase,(t%8)*tau/8);gl.uniform1f(day,sky.daylight);gl.uniform1f(neutral,sky.highDay);gl.uniform1f(moon,sky.moonLight);gl.uniform1f(motion,moving?1:0);gl.uniform3fv(seasonAmbient,sky.season?.ambient||[1,1,1]);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);return true},dispose(){gl.deleteTexture(tex);gl.deleteBuffer(buffer);gl.deleteProgram(program);gl.deleteShader(vert);gl.deleteShader(frag)}};
}
let art=null,record=null,skyPromise=null,observer=null,ro=null,timer=0,frame=0,last=0,start=null,slowUntil=0,average=0;
const loadImage=url=>new Promise((resolve,reject)=>{const img=new Image();img.decoding="async";img.onload=()=>resolve(img);img.onerror=reject;img.src=url});
function boxFor(r){const el=r.art,box=el.getBoundingClientRect();let w=el.clientWidth,h=el.clientHeight,x=0,y=0;
 if(r.image){const b=r.image.getBoundingClientRect();w=b.width;h=b.height;x=b.left-box.left-el.clientLeft;y=b.top-box.top-el.clientTop;}
 else{const fitted=Math.min(w/620,h/413);x=(w-620*fitted)/2;y=(h-413*fitted)/2;w=620*fitted;h=413*fitted;}
 return {x,y,w,h};}
// The moving layer is a source-aligned rectangular subset of the original
// texture. Preserve full-resolution source sampling and the fixed grade.
function lightCrop(w,h){const x1=Math.ceil(w*.65),y1=Math.ceil(h*.56);return {w:x1,h:y1,fw:x1/w,fh:y1/h,rect:[0,1-y1/h,x1/w,y1/h]};}
function setBox(el,box){for(const [k,v] of Object.entries(box))el.style.setProperty("--library-"+k,v.toFixed(2)+"px");}
function setLightBox(r,box){if(r.crop){const c=r.crop;setBox(r.dial,{x:box.x,y:box.y,w:box.w*c.fw,h:box.h*c.fh});}}
function active(r){return r===record&&r.visible&&!r.art.closest("[hidden]")&&r.art.getClientRects().length&&canGrade();}
function stop(){if(frame)cancelAnimationFrame(frame);frame=0;last=0;start=null;if(record)record.dial.hidden=true;}
function animate(now){frame=0;const r=record;if(!r||!active(r)||!canMove()||!r.moving||!r.sky){stop();return}
 const slow=(navigator.hardwareConcurrency||8)<=4||now<slowUntil;
 if(!slow||now-last>=30){const t0=performance.now();last=now;if(start===null)start=now;r.dial.hidden=!r.moving.draw((now-start)/1000,r.sky);average=.94*average+.06*Math.min(32,performance.now()-t0);if(average>16.5)slowUntil=now+3000;}
 frame=requestAnimationFrame(animate);
}
function begin(){if(!frame&&record?.moving&&record.sky&&active(record)&&canMove())frame=requestAnimationFrame(animate);else if(!canMove())stop();}
async function refreshSky(r){if(!active(r))return;const now=new Date(),key=Math.floor(now.getTime()/60000);if(r.skyKey===key)return;r.skyKey=key;
 try{const mod=await(skyPromise??=import(new URL("assets/panchang/hero-sky-state.mjs",base)).catch(e=>{skyPromise=null;throw e}));
  const where=mod.getSiteLocation(),sky=mod.getLocalSkyState(now,where);
  const season=await mod.getIllustrativeHeroSeason?.(now,where);if(!active(r)||r.skyKey!==key)return;
  const moonLight=sky.moonAbove?sky.phaseFraction*Math.max(0,Math.sin(sky.moonAltitude*Math.PI/180))*(1-sky.daylight):0;
  r.sky={...sky,moonLight,season};r.art.dataset.heroSeason=season?.id||"neutral";r.art.dataset.librarySky=sky.name;r.art.dataset.librarySunAltitude=String(sky.sunAltitude);r.grade.hidden=!(r.fixed?.draw(0,r.sky)||false);begin();
 }catch{if(r===record){r.sky=null;r.grade.hidden=true;r.dial.hidden=true;stop();}}}
function chooseSource(r,box){
 if(r.image)return r.image.naturalWidth?Promise.resolve(r.image):new Promise((resolve,reject)=>{r.image.addEventListener("load",()=>resolve(r.image),{once:true});r.image.addEventListener("error",reject,{once:true});});
 const pixels=box.w*Math.min(2,devicePixelRatio||1);
 const path=pixels<=620?"assets/images/sanctuary-review/scriptures.webp":"assets/living-light/1a4c877e0e4094ea.webp";
 if(r.sourcePath===path&&r.source)return Promise.resolve(r.source);
 if(r.pendingPath===path&&r.sourcePromise)return r.sourcePromise;
 r.pendingPath=path;r.sourcePromise=loadImage(new URL(path,base).href).then(image=>{if(r.pendingPath===path){r.sourcePath=path;r.source=image;r.pendingPath=null;}return image},error=>{r.pendingPath=null;throw error});return r.sourcePromise;
}
async function sync(){const r=record;if(!r)return;if(!active(r)){stop();if(lowData()||forced.matches||root.matches("[data-clear],.abp-hc"))r.grade.hidden=true;return}
 const box=boxFor(r);if(!box.w||!box.h)return;setBox(r.grade,box);setLightBox(r,box);
 const req=++r.request;
 try{const image=await chooseSource(r,box);if(!active(r)||r.request!==req||!image.naturalWidth)return;
  // Limit to source resolution. Desktop/retina uses genuine high-res pixels,
  // low-end devices have a smaller capped render surface and adaptive 30fps.
  const max=(navigator.hardwareConcurrency||8)<=4?640:1536;
  const width=Math.max(1,Math.round(Math.min(image.naturalWidth,box.w*Math.min(2,devicePixelRatio||1),max)));
  const height=Math.max(1,Math.round(width*image.naturalHeight/image.naturalWidth));
  const newKey=width+"x"+height+"|"+image.src;
  if(newKey!==r.renderKey){stop();r.fixed?.dispose();r.moving?.dispose();r.fixed=null;r.moving=null;r.grade.width=width;r.grade.height=height;r.crop=lightCrop(width,height);r.dial.width=r.crop.w;r.dial.height=r.crop.h;setLightBox(r,box);
   r.fixed=makeTexture(r.grade,image,false);if(canMove())r.moving=makeTexture(r.dial,image,true,r.crop.rect);
   r.renderKey=newKey;r.art.dataset.libraryNative=image.naturalWidth+"x"+image.naturalHeight;r.art.dataset.libraryRender=width+"x"+height;
  }else if(canMove()&&!r.moving)r.moving=makeTexture(r.dial,image,true,r.crop.rect);
  if(r.sky)r.grade.hidden=!(r.fixed?.draw(0,r.sky)||false);
  refreshSky(r);begin();
 }catch{r.grade.hidden=true;r.dial.hidden=true;stop();}
}
function unmount(){stop();observer?.disconnect();ro?.disconnect();clearInterval(timer);timer=0;if(record){record.fixed?.dispose();record.moving?.dispose();record.grade.remove();record.dial.remove();record.art.removeAttribute("data-library-hero");record.art.removeAttribute("data-hero-season");record=null;}}
function mount(){const el=libraryArt();if(el===art&&record){sync();return}unmount();art=el;if(!el||!canGrade())return;
 const image=el.querySelector("img")||null,grade=document.createElement("canvas"),dial=document.createElement("canvas");grade.className="hdc-library-hero-grade";dial.className="hdc-library-hero-flame";grade.hidden=dial.hidden=true;grade.setAttribute("aria-hidden","true");dial.setAttribute("aria-hidden","true");el.dataset.libraryHero="";el.append(grade,dial);
 record={art:el,image,grade,dial,visible:false,request:0};observer=new IntersectionObserver(entries=>{if(record?.art===el){record.visible=entries.some(e=>e.isIntersecting);sync()}},{threshold:.05});observer.observe(el);ro=new ResizeObserver(sync);ro.observe(el);if(image)ro.observe(image);timer=setInterval(()=>{if(record&&active(record))refreshSky(record)},60000);}
 addEventListener("hashchange",mount);addEventListener("pageshow",mount);addEventListener("pagehide",unmount);addEventListener("abp:panchang-settings-change",()=>{if(record){record.skyKey=null;refreshSky(record)}});
 document.addEventListener("visibilitychange",()=>{if(document.hidden)stop();else mount()});
 for(const q of [reduce,forced,reducedData])q.addEventListener("change",mount);
 navigator.connection?.addEventListener("change",mount);
 new MutationObserver(mount).observe(root,{attributes:true,attributeFilter:["class","data-still","data-clear","data-reading-focus","data-gentle-motion","data-room-active"]});
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount,{once:true});else mount();
})();
