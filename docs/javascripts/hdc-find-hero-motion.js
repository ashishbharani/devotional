/* Approved Find hero only. Original artwork and controls are always available. */
(()=>{
"use strict";
const script=document.currentScript,root=document.documentElement;
if(!script?.src||root.hasAttribute("data-find-hero-mounted")||!("IntersectionObserver" in window)||!("ResizeObserver" in window))return;
root.setAttribute("data-find-hero-mounted","");
const base=new URL("../",script.src),tau=Math.PI*2;
const reduce=matchMedia("(prefers-reduced-motion: reduce)"),forced=matchMedia("(forced-colors: active)"),reducedData=matchMedia("(prefers-reduced-data: reduce)");
const lowData=()=>reducedData.matches||navigator.connection?.saveData||/^(slow-)?2g$/.test(navigator.connection?.effectiveType||"");
const canGrade=()=>!document.hidden&&!forced.matches&&!lowData()&&!root.matches(".abp-hc,[data-clear]");
const canMove=()=>canGrade()&&!reduce.matches&&!root.matches("[data-still],[data-reading-focus],.abp-still,[data-gentle-motion]")&&(navigator.hardwareConcurrency||8)>2&&navigator.connection?.effectiveType!=="3g";
const findArt=()=>document.querySelector(".sc-room-gateway.sc-room-discovery .sc-rail-art")||(location.hash==="#find"?document.querySelector("#find .feature-art"):null);
 const roomUniforms=`
   uniform float roomDay,dayNeutral,moonLight,motionAmount;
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
  const instrumentSource=`
   #ifdef GL_FRAGMENT_PRECISION_HIGH
   precision highp float;
   #else
   precision mediump float;
   #endif
   varying vec2 uv; uniform sampler2D surface; uniform float phase; uniform vec2 dialTexel; uniform vec4 sourceRect;
   ${roomUniforms}
   void main(){
    vec2 center=vec2(.610,.419),radii=vec2(.205,.279);
    // Stillness is intentional. The outer instrument and velvet never shift.
    vec2 p=sourceRect.xy+uv*sourceRect.zw;
    vec2 q=(vec2(p.x,1.-p.y)-center)/radii;
    float r=length(q),angle=.22*sin(phase)*motionAmount;
    float mask=smoothstep(.18,.30,r)*(1.-smoothstep(.74,.92,r));
    // Keep the ornamental globes and the static surrounding mechanism fixed.
    // Motion is illustrative engraved relief, not simulated planetary position.
    vec2 globe=(vec2(p.x,1.-p.y)-vec2(.724,.674))/vec2(.047,.081);
    mask*=smoothstep(.78,1.25,length(globe));
    // Do not resample a single pixel outside the real dial footprint.
    if(motionAmount>.5&&mask<.001){gl_FragColor=vec4(0.);return;}

    mat2 rotation=mat2(cos(angle),-sin(angle),sin(angle),cos(angle));
    vec2 shifted=center+radii*(rotation*q);
    vec3 base=texture2D(surface,p).rgb;
    vec2 dial=vec2(shifted.x,1.-shifted.y);
    // Rotation of engraved microdetail can shimmer under ordinary bilinear
    // sampling. A tiny continuous reconstruction footprint removes aliasing
    // only in the moving dial. Static artwork keeps its exact source detail.
    vec3 rgb=base;
    if(motionAmount>.5){
     vec2 tap=dialTexel*.62;
     rgb=.52*texture2D(surface,dial).rgb
       +.12*(texture2D(surface,dial+vec2(tap.x,tap.y)).rgb
             +texture2D(surface,dial+vec2(-tap.x,tap.y)).rgb
             +texture2D(surface,dial+vec2(tap.x,-tap.y)).rgb
             +texture2D(surface,dial-tap).rgb);
    }
    float brass=smoothstep(.03,.19,rgb.r-rgb.b);
    float lum=dot(rgb,vec3(.2126,.7152,.0722));
    // Specular change is confined to actual raised brass highlights.
    float reflection=0.;
    if(motionAmount>.5){
     float lightAngle=.6+.6*sin(phase);
     vec2 incident=vec2(cos(lightAngle),sin(lightAngle));
     vec2 bevelTap=dialTexel*incident*1.65;
     float lead=dot(texture2D(surface,dial+bevelTap).rgb,vec3(.2126,.7152,.0722));
     float trail=dot(texture2D(surface,dial-bevelTap).rgb,vec3(.2126,.7152,.0722));
     // Moving directional illumination on recorded engraving detail, not a
     // flat rotating glint or an asserted physical reconstruction.
     float bevel=clamp((lead-trail)*.30,-.073,.115);
     float sweep=.025+.041*sin(phase+q.x*2.+q.y*.8);
     reflection=(sweep+bevel)*brass*smoothstep(.25,.76,lum)*mask;
    }
    rgb*=vec3(1.+reflection,1.+reflection*.70,1.+reflection*.32);
    float warm=max(0.,rgb.r-rgb.b);
    vec3 day=rgb+vec3(-.14,.08,.22)*warm*dayNeutral;
    day*=vec3(1.+.06*dayNeutral,1.+.08*dayNeutral,1.+.10*dayNeutral);
    vec3 night=rgb*mix(vec3(.55,.68,.96),vec3(.77,.69,.61),brass);
    night*=vec3(1.+.015*moonLight,1.+.025*moonLight,1.+.05*moonLight);
    gl_FragColor=vec4(mix(night,day,roomDay),motionAmount>.5?mask:1.);
   }
  `;

function makeTexture(canvas,image,moving,fullWidth=canvas.width,rect=[0,0,1,1]){
 const gl=canvas.getContext("webgl",{alpha:true,premultipliedAlpha:false,antialias:false,depth:false,stencil:false,powerPreference:"low-power"});
 if(!gl||!image.naturalWidth)return null;
 function compile(type,src){const shader=gl.createShader(type);gl.shaderSource(shader,src);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){gl.deleteShader(shader);return null}return shader;}
 const vert=compile(gl.VERTEX_SHADER,`attribute vec2 position;varying vec2 uv;void main(){uv=position*.5+.5;gl_Position=vec4(position,0.,1.);}`),frag=compile(gl.FRAGMENT_SHADER,instrumentSource);
 if(!vert||!frag)return null;
 const program=gl.createProgram();gl.attachShader(program,vert);gl.attachShader(program,frag);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;gl.useProgram(program);
 const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 const pos=gl.getAttribLocation(program,"position");gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
 const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
 for(const [key,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,key,v);
 // Original pixels are never upscaled. On smaller screens prefilter only
 // to the render resolution; the retained full-size master supports HD.
 let source=image;
 const width=Math.min(image.naturalWidth,Math.ceil(fullWidth*(moving?1.18:1.35)));
 if(width<image.naturalWidth){const small=document.createElement("canvas");small.width=width;small.height=Math.round(width*image.naturalHeight/image.naturalWidth);const c=small.getContext("2d");c.imageSmoothingEnabled=true;c.imageSmoothingQuality="high";c.drawImage(image,0,0,small.width,small.height);source=small;}
 const sw=source.naturalWidth||source.width,sh=source.naturalHeight||source.height;
 try{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source)}catch{return null}
 const uniform=name=>gl.getUniformLocation(program,name),phase=uniform("phase"),day=uniform("roomDay"),neutral=uniform("dayNeutral"),moon=uniform("moonLight"),motion=uniform("motionAmount"),texel=uniform("dialTexel");
 gl.uniform4f(uniform("sourceRect"),...rect);gl.clearColor(0,0,0,0);
 return {draw(t,sky){if(gl.isContextLost()||!sky)return false;gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT);gl.uniform1f(phase,(t%12)*tau/12);gl.uniform1f(day,sky.daylight);gl.uniform1f(neutral,sky.highDay);gl.uniform1f(moon,sky.moonLight);gl.uniform1f(motion,moving?1:0);gl.uniform2f(texel,1/sw,1/sh);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);return true},dispose(){gl.deleteTexture(tex);gl.deleteBuffer(buffer);gl.deleteProgram(program);gl.deleteShader(vert);gl.deleteShader(frag)}};
}
let art=null,record=null,skyPromise=null,observer=null,ro=null,timer=0,frame=0,last=0,start=null,slowUntil=0,average=0;
const loadImage=url=>new Promise((resolve,reject)=>{const img=new Image();img.decoding="async";img.onload=()=>resolve(img);img.onerror=reject;img.src=url});
function boxFor(r){const el=r.art,box=el.getBoundingClientRect();let w=el.clientWidth,h=el.clientHeight,x=0,y=0;
 if(r.image){const b=r.image.getBoundingClientRect();w=b.width;h=b.height;x=b.left-box.left-el.clientLeft;y=b.top-box.top-el.clientTop;}
 else{const fitted=Math.min(w/620,h/413);x=(w-620*fitted)/2;y=(h-413*fitted)/2;w=620*fitted;h=413*fitted;}
 return {x,y,w,h};}
// Crop only the transparent moving pass to the dial footprint. The fixed
// daylight grade remains full-sized and untouched; restore the original UVs
// using integer pixel edges to keep the reconstructed source aligned.
function dialCrop(w,h){
 const x0=Math.floor(w*.39),x1=Math.ceil(w*.83),y0=Math.floor(h*.12),y1=Math.ceil(h*.72);
 return {w:x1-x0,h:y1-y0,x:x0/w,y:y0/h,fw:(x1-x0)/w,fh:(y1-y0)/h,rect:[x0/w,1-y1/h,(x1-x0)/w,(y1-y0)/h]};
}
function setBox(el,box){for(const [k,v] of Object.entries(box))el.style.setProperty("--find-"+k,v.toFixed(2)+"px");}
function setDialBox(r,box){if(r.crop){const c=r.crop;setBox(r.dial,{x:box.x+box.w*c.x,y:box.y+box.h*c.y,w:box.w*c.fw,h:box.h*c.fh});}}
function active(r){return r===record&&!r.lost.size&&r.visible&&!r.art.closest("[hidden]")&&r.art.getClientRects().length&&canGrade();}
function stop(){if(frame)cancelAnimationFrame(frame);frame=0;last=0;start=null;if(record)record.dial.hidden=true;}
function animate(now){frame=0;const r=record;if(!r||!active(r)||!canMove()||!r.moving||!r.sky){stop();return}
 const slow=(navigator.hardwareConcurrency||8)<=4||now<slowUntil;
 if(!slow||now-last>=30){const t0=performance.now();last=now;if(start===null)start=now;if(!r.moving.draw((now-start)/1000,r.sky)){stop();return}r.dial.hidden=false;average=.94*average+.06*Math.min(32,performance.now()-t0);if(average>16.5)slowUntil=now+3000;}
 frame=requestAnimationFrame(animate);
}
function begin(){if(!frame&&record?.moving&&record.sky&&active(record)&&canMove())frame=requestAnimationFrame(animate);else if(!canMove())stop();}
async function refreshSky(r){if(!active(r))return;const now=new Date(),key=Math.floor(now.getTime()/60000);if(r.skyKey===key)return;r.skyKey=key;
 try{const mod=await(skyPromise??=import(new URL("assets/panchang/hero-sky-state.mjs",base)).catch(e=>{skyPromise=null;throw e}));
  const sky=mod.getLocalSkyState(now);if(!active(r)||r.skyKey!==key)return;
  const moonLight=sky.moonAbove?sky.phaseFraction*Math.max(0,Math.sin(sky.moonAltitude*Math.PI/180))*(1-sky.daylight):0;
  r.sky={...sky,moonLight};r.art.dataset.findSky=sky.name;r.art.dataset.findSunAltitude=String(sky.sunAltitude);r.grade.hidden=!(r.fixed?.draw(0,r.sky)||false);begin();
 }catch{if(r===record){r.sky=null;r.grade.hidden=true;r.dial.hidden=true;stop();}}}
function chooseSource(r,box){
 if(r.image)return r.image.naturalWidth?Promise.resolve(r.image):new Promise((resolve,reject)=>{r.image.addEventListener("load",()=>resolve(r.image),{once:true});r.image.addEventListener("error",reject,{once:true});});
 const pixels=box.w*Math.min(2,devicePixelRatio||1);
 const path=pixels<=620?"assets/images/sanctuary-review/lens.webp":pixels<=960?"assets/images/dhc-find-hero-960.webp":"assets/living-light/cba36562bab55481.webp";
 if(r.sourcePath===path&&r.source)return Promise.resolve(r.source);
 if(r.pendingPath===path&&r.sourcePromise)return r.sourcePromise;
 r.pendingPath=path;r.sourcePromise=loadImage(new URL(path,base).href).then(image=>{if(r.pendingPath===path){r.sourcePath=path;r.source=image;r.pendingPath=null;}return image},error=>{r.pendingPath=null;throw error});return r.sourcePromise;
}
async function sync(){const r=record;if(!r)return;if(!active(r)){stop();if(lowData()||forced.matches||root.matches("[data-clear],.abp-hc"))r.grade.hidden=true;return}
 const box=boxFor(r);if(!box.w||!box.h)return;setBox(r.grade,box);setDialBox(r,box);
 const req=++r.request;
 try{const image=await chooseSource(r,box);if(!active(r)||r.request!==req||!image.naturalWidth)return;
  // Limit to source resolution. Desktop/retina uses genuine high-res pixels,
  // low-end devices have a smaller capped render surface and adaptive 30fps.
  const max=(navigator.hardwareConcurrency||8)<=4?640:1536;
  const width=Math.max(1,Math.round(Math.min(image.naturalWidth,box.w*Math.min(2,devicePixelRatio||1),max)));
  const height=Math.max(1,Math.round(width*image.naturalHeight/image.naturalWidth));
  const newKey=width+"x"+height+"|"+image.src;
  if(newKey!==r.renderKey){stop();r.fixed?.dispose();r.moving?.dispose();r.fixed=null;r.moving=null;r.grade.width=width;r.grade.height=height;r.crop=dialCrop(width,height);r.dial.width=r.crop.w;r.dial.height=r.crop.h;setDialBox(r,box);
   r.fixed=makeTexture(r.grade,image,false);if(canMove())r.moving=makeTexture(r.dial,image,true,width,r.crop.rect);
   r.renderKey=newKey;r.art.dataset.findNative=image.naturalWidth+"x"+image.naturalHeight;r.art.dataset.findRender=width+"x"+height;
  }else if(canMove()&&!r.moving)r.moving=makeTexture(r.dial,image,true,width,r.crop.rect);
  if(r.sky)r.grade.hidden=!(r.fixed?.draw(0,r.sky)||false);
  refreshSky(r);begin();
 }catch{r.grade.hidden=true;r.dial.hidden=true;stop();}
}
// A lost context invalidates its textures/program. Keep the exact still art
// visible and let the browser restore the context; rebuild once per actual
// restoration instead of drawing with stale GPU objects or polling retries.
function watchContext(r,canvas,slot){
 const lost=e=>{if(r!==record)return;e.preventDefault();r.lost.add(canvas);r.request++;r[slot]=null;stop();r.grade.hidden=r.dial.hidden=true;};
 const restored=()=>{if(r!==record||!r.lost.delete(canvas)||r.lost.size)return;r.renderKey=null;r.skyKey=null;sync();};
 canvas.addEventListener("webglcontextlost",lost);
 canvas.addEventListener("webglcontextrestored",restored);
 return ()=>{canvas.removeEventListener("webglcontextlost",lost);canvas.removeEventListener("webglcontextrestored",restored);};
}
function unmount(){stop();observer?.disconnect();ro?.disconnect();clearInterval(timer);timer=0;if(record){for(const cleanup of record.contextCleanup)cleanup();record.fixed?.dispose();record.moving?.dispose();record.grade.remove();record.dial.remove();record.art.removeAttribute("data-find-hero");record=null;}}
function mount(){const el=findArt();if(el===art&&record){sync();return}unmount();art=el;if(!el||!canGrade())return;
 const image=el.querySelector("img")||null,grade=document.createElement("canvas"),dial=document.createElement("canvas");grade.className="hdc-find-hero-grade";dial.className="hdc-find-hero-dial";grade.hidden=dial.hidden=true;grade.setAttribute("aria-hidden","true");dial.setAttribute("aria-hidden","true");el.dataset.findHero="";el.append(grade,dial);
 record={art:el,image,grade,dial,visible:false,request:0,lost:new Set(),contextCleanup:[]};record.contextCleanup=[watchContext(record,grade,"fixed"),watchContext(record,dial,"moving")];observer=new IntersectionObserver(entries=>{if(record?.art===el){record.visible=entries.some(e=>e.isIntersecting);sync()}},{threshold:.05});observer.observe(el);ro=new ResizeObserver(sync);ro.observe(el);if(image)ro.observe(image);timer=setInterval(()=>{if(record&&active(record))refreshSky(record)},60000);}
 addEventListener("hashchange",mount);addEventListener("pageshow",mount);addEventListener("pagehide",unmount);addEventListener("abp:panchang-settings-change",()=>{if(record){record.skyKey=null;refreshSky(record)}});
 document.addEventListener("visibilitychange",()=>{if(document.hidden)stop();else mount()});
 for(const q of [reduce,forced,reducedData])q.addEventListener("change",mount);
 navigator.connection?.addEventListener("change",mount);
 new MutationObserver(mount).observe(root,{attributes:true,attributeFilter:["class","data-still","data-clear","data-reading-focus","data-gentle-motion","data-room-active"]});
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount,{once:true});else mount();
})();
