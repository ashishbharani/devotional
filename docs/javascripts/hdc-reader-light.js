(()=>{"use strict";
 const script=document.currentScript;
 const engineURL=script?.src?new URL("../assets/panchang/hero-sky-state.mjs",script.src).href:null;
 const key="dhc.reader.lighting.v1",modes=["auto","day","evening","night"];
 const root=document.documentElement,reduce=matchMedia("(prefers-reduced-motion: reduce)"),forced=matchMedia("(forced-colors: active)"),reducedData=matchMedia("(prefers-reduced-data: reduce)");
 const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
/* Approved prior Reader HD lighting candidate, fixed texture sampling and
   physically anchored flame. Sanskrit ink is composited before illumination. */
 const fragment=`
 #ifdef GL_FRAGMENT_PRECISION_HIGH
 precision highp float;
 #else
 precision mediump float;
 #endif
 varying vec2 uv;uniform sampler2D art;uniform float illumination,clock,animateFlame;uniform vec4 localLight;uniform vec3 seasonAmbient;
 vec3 readPixel(vec2 p){
  vec3 rgb=texture2D(art,p).rgb;
  float x=p.x,y=1.-p.y;
  float window=exp(-length(vec2((x-.05)/.33,(y-.12)/.49))*1.15);
  float parchment=exp(-length(vec2((x-.39)/.57,(y-.48)/.45))*1.03);
  float sceneWarm=max(0.,rgb.r-rgb.b);
  vec3 day=rgb+vec3(-.19,.058,.31)*sceneWarm*(.50+.42*window);
  day*=vec3(1.07+.07*window,1.10+.10*window,1.11+.14*window);
  vec3 evening=rgb*vec3(1.02+.11*window,.92+.075*window,.71+.12*window);
  evening=mix(evening,rgb*vec3(1.02,.98,.91),parchment*.37);
  vec3 night=rgb*mix(vec3(.47,.60,.82),vec3(.27,.39,.67),window);
  float lamp=exp(-length(vec2((x-.77)/.24,(y-.70)/.29))*1.9);
  float facingPage=exp(-length(vec2((x-.62)/.24,(y-.57)/.25))*1.6);
  float stone=exp(-length(vec2((x-.81)/.26,(y-.86)/.19))*1.65);
  float lampPool=clamp(max(lamp*.98,max(facingPage*.72,stone*.62)),0.,1.);
  night=mix(night,rgb*vec3(1.09,.89,.62),lampPool);
  vec3 value=illumination<1.?mix(day,evening,illumination):mix(evening,night,illumination-1.);
  float t=clock*animateFlame;
  float pulse=(.024*sin(t*5.0)+.017*sin(t*8.3+1.4)+.008*sin(t*13.7))*animateFlame;
  float reflect=(lamp*.56+facingPage*.48+stone*.24)*pulse*(.45+.65*illumination);
  value*=vec3(1.+reflect*1.1,1.+reflect*.72,1.+reflect*.30);
  // Illustrative light drifting across the source window and the already-lit
  // parchment. It models the changing illumination, not live cloud weather.
  // Never warp the artwork or the composited exact Sanskrit ink.
  if(animateFlame>.5&&illumination<1.35&&x<.66&&y<.72){
   float visibleLight=1.-smoothstep(.63,1.35,illumination);
   float lum=dot(rgb,vec3(.2126,.7152,.0722));
   float aperture=(1.-smoothstep(.12,.27,x))*(1.-smoothstep(.25,.41,y));
   float ray=(1.-smoothstep(.08,.23,abs(y-(.025+1.05*x))))*(1.-smoothstep(.30,.64,x));
   float page=smoothstep(.24,.78,parchment)*(1.-smoothstep(.45,.66,x));
   float lit=smoothstep(.24,.77,lum)*max(aperture,max(ray*.75,page*.58));
   float drift=clamp(.5+.5*localLight.x+.30*localLight.y*(x-.30)-.10*(y-.30),0.,1.);
   float cloud=drift*drift;
   float dim=lit*visibleLight*(.018+.17*cloud);
   value*=vec3(1.-dim,1.-dim*.86,1.-dim*.65);
  }
  if(animateFlame>.5&&x>.70&&y>.62){
   float metal=smoothstep(.04,.25,sceneWarm)*smoothstep(.06,.52,dot(rgb,vec3(.2126,.7152,.0722)));
   float pool=max(lamp*.92,stone*.60);
   float light=localLight.z*metal*pool*(.55+.65*illumination);
   value*=vec3(1.+light*1.10,1.+light*.69,1.+light*.22);
  }
  // Seasonal colour is confined to the existing window above the manuscript.
   float windowSeason=(1.-smoothstep(.14,.22,x))*(1.-smoothstep(.22,.29,y));
   return value*mix(vec3(1.),seasonAmbient,windowSeason);
 }
 void main(){
  vec3 rgb=readPixel(uv);
  vec2 f=(vec2(uv.x,1.-uv.y)-vec2(.762,.681))*vec2(1672.,941.);
  float t=clock*animateFlame;
  float height=48.+3.8*sin(t*3.7)+2.5*sin(t*7.9+1.1);
  if(animateFlame>.5)height=localLight.w;
  float h=-f.y/height;
  float x=f.x-(-2.8*h+(2.4*sin(t*5.2+h*4.5)+1.5*sin(t*9.1+h*7.))*h*h);
  // Physically anchored asymmetric rise and lean, with a quiet wick base.
  if(animateFlame>.5&&abs(f.x)<88.&&f.y<3.&&f.y> -90.){
   float lean=5.0*sin(t*4.1+h*3.)+2.5*sin(t*7.9+h*6.);
   x=f.x-(-2.8*h+lean*h*h);
  }
  float envelope=pow(max(0.,sin(clamp(h,0.,1.)*3.14159265)),.65)*(1.-.37*h);
  float width=9.7*envelope+.9*(1.-h);
  float body=(1.-smoothstep(width-.9,width+1.1,abs(x)))*smoothstep(-.018,.055,h)*(1.-smoothstep(.93,1.02,h));
  float core=(1.-smoothstep(width*.34,width*.92,abs(x)))*smoothstep(.02,.18,h)*(1.-smoothstep(.68,.89,h));
  vec3 edge=vec3(1.,.44,.085),gold=vec3(1.,.74,.24),white=vec3(1.,.96,.75);
  vec3 flame=mix(edge,gold,smoothstep(.02,.22,h)*smoothstep(.0,.9,core));
  flame=mix(flame,white,core*.92);
  float halo=exp(-length(vec2((f.x+2.)/25.,(f.y+19.)/36.))*2.55)*(.19+.17*illumination);
  if(animateFlame>.5&&abs(f.x)<88.&&f.y<70.&&f.y> -100.){
   float base=(1.-smoothstep(.02,.10,h))*smoothstep(-.02,.045,h)*(1.-smoothstep(width*.25,width*.95,abs(x)));
   flame=mix(flame,vec3(.50,.55,.91),base*.67);
   float breath=.88+.12*sin(t*4.2)+.07*sin(t*8.8+1.3);
   halo*=breath;
  }
  rgb=mix(rgb,vec3(1.,.64,.21),halo);
  rgb=mix(rgb,flame,body);
  gl_FragColor=vec4(clamp(rgb,0.,1.),1.);
 }`;
 function graphics(canvas,img,ink){
  const gl=canvas.getContext("webgl",{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:"low-power"});if(!gl)return null;
  const compile=(type,code)=>{const sh=gl.createShader(type);gl.shaderSource(sh,code);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))return null;return sh;};
  const vert=compile(gl.VERTEX_SHADER,`attribute vec2 p;varying vec2 uv;void main(){uv=p*.5+.5;gl_Position=vec4(p,0.,1.);}`),frag=compile(gl.FRAGMENT_SHADER,fragment);
  if(!vert||!frag)return null;
  const program=gl.createProgram();gl.attachShader(program,vert);gl.attachShader(program,frag);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;gl.useProgram(program);
  const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const pos=gl.getAttribLocation(program,"p");gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
  const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  // Original pixels and true-text ink stay separate files. Ink pigment
  // multiplies the paper before the original local light shader sees it.
  const source=document.createElement("canvas");source.width=img.naturalWidth;source.height=img.naturalHeight;
  const ctx=source.getContext("2d");ctx.drawImage(img,0,0);
  ctx.globalCompositeOperation="multiply";ctx.drawImage(ink,0,0,source.width,source.height);
  try{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source)}catch{return null}
  const il=gl.getUniformLocation(program,"illumination"),time=gl.getUniformLocation(program,"clock"),motion=gl.getUniformLocation(program,"animateFlame"),local=gl.getUniformLocation(program,"localLight"),seasonAmbient=gl.getUniformLocation(program,"seasonAmbient");
  return {draw(value,t,move,season){if(gl.isContextLost())return false;gl.viewport(0,0,canvas.width,canvas.height);gl.uniform1f(il,value);gl.uniform1f(time,t);gl.uniform1f(motion,move?1:0);gl.uniform3fv(seasonAmbient,season?.ambient||[1,1,1]);if(move)gl.uniform4f(local,Math.sin(t*.52-.65),Math.cos(t*.52-.65),.058*Math.sin(t*4.2)+.029*Math.sin(t*8.8+1.3)+.017*Math.sin(t*12.6),49+5.4*Math.sin(t*3.5)+3.4*Math.sin(t*7.1+1.1));gl.drawArrays(gl.TRIANGLE_STRIP,0,4);return true},dispose(){gl.deleteTexture(tex);gl.deleteBuffer(buffer);gl.deleteProgram(program)}};
 }
 const directPath=script?.src?new URL("../reader/",script.src).pathname:null;
 const onDirect=()=>!!directPath&&location.pathname===directPath;
 function mount(directRoom){
  const room=directRoom||document.querySelector("#reader"),scene=room?.querySelector(".reader-lamp-scene"),header=room?.querySelector(".reader-threshold"),img=scene?.querySelector("img");
  if(!scene||!header||!img||room.querySelector(".reader-light-controls"))return;
  const listeners=new AbortController(),signal=listeners.signal;let disposed=false;
  let selected="auto";
  try{const saved=localStorage.getItem(key);if(modes.includes(saved))selected=saved}catch{}
  const controls=document.createElement("fieldset");controls.className="reader-light-controls";
  const legend=document.createElement("legend");legend.textContent="Window light";controls.append(legend);
  const options=document.createElement("div");options.className="reader-light-options";controls.append(options);
  const status=document.createElement("p");status.className="reader-light-status";status.setAttribute("aria-live","polite");controls.append(status);
  const title=s=>s[0].toUpperCase()+s.slice(1);
  for(const mode of modes){
   const label=document.createElement("label");label.className="reader-light-option";
   const input=document.createElement("input");input.type="radio";input.name="dhc-reader-light";input.value=mode;input.checked=selected===mode;
   label.append(input,document.createTextNode(title(mode)));options.append(label);
  }
  header.after(controls);
  const existingInk=scene.querySelector(".hdc-reader-manuscript-ink");const ink=existingInk||document.createElement("img"),canvas=document.createElement("canvas");if(!existingInk){ink.className="hdc-reader-manuscript-ink";ink.alt="";ink.setAttribute("aria-hidden","true");ink.hidden=true;ink.decoding="async";scene.append(ink);}
  canvas.className="hdc-reader-light-canvas";canvas.hidden=true;canvas.setAttribute("aria-hidden","true");scene.append(canvas);
  let season=null,loading,stamp=0,timer=0,renderer=null,frame=0,started=null,last=0,visible=false,level=1,target=1,from=1,changedAt=0,slowUntil=0,average=0;
  const isVisible=()=>!disposed&&room.isConnected&&(!directRoom||onDirect())&&!room.hidden&&!document.hidden&&!root.hasAttribute("data-reading-focus")&&visible;
  const saveData=()=>reducedData.matches||navigator.connection?.saveData||/^(slow-)?2g$/.test(navigator.connection?.effectiveType||"");
  const canDraw=()=>isVisible()&&!forced.matches&&!saveData()&&!root.matches(".abp-hc,[data-clear]");
  const canMove=()=>canDraw()&&!reduce.matches&&!root.matches("[data-still],.abp-still,[data-gentle-motion]")&&(navigator.hardwareConcurrency||8)>2;
  function cleanup(){if(frame)cancelAnimationFrame(frame);frame=0;started=null;last=0}
  function ensure(){
   if(!img.naturalWidth||!canDraw())return false;
   if(!ink.src&&script?.src){ink.src=new URL("../assets/images/reader-manuscript-ink-1e6e128b92175055.png",script.src).href;}
   if(!ink.naturalWidth)return false;ink.hidden=false;
   const box=img.getBoundingClientRect(),cap=(navigator.hardwareConcurrency||8)<=4?640:1672;
   const w=Math.max(1,Math.round(Math.min(img.naturalWidth,box.width*Math.min(2,devicePixelRatio||1),cap))),h=Math.max(1,Math.round(w*img.naturalHeight/img.naturalWidth));
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
   if(!renderer)renderer=graphics(canvas,img,ink);
   return !!renderer;
  }
  function draw(value,t,motion){
   if(!renderer||!renderer.draw(value,t,motion,season)){scene.removeAttribute("data-reader-graphics");canvas.hidden=true;return false;}
   canvas.hidden=false;scene.dataset.readerGraphics="";scene.dataset.readerRender=canvas.width+"x"+canvas.height;return true;
  }
  function animate(now){
   frame=0;if(!canMove()||!ensure()){cleanup();return;}
   const slow=(navigator.hardwareConcurrency||8)<=4||now<slowUntil;
   if(!slow||now-last>=30){const perf=performance.now();last=now;if(started===null)started=now;
    level=from+(target-from)*smooth((now-changedAt)/1550);draw(level,(now-started)/1000,true);
    average=.94*average+.06*Math.min(32,performance.now()-perf);if(average>16.5)slowUntil=now+3000;
   }
   frame=requestAnimationFrame(animate);
  }
  function updateGraphics(){
   if(!canDraw()){cleanup();canvas.hidden=true;scene.removeAttribute("data-reader-graphics");return;}
   if(!ensure())return;
   if(canMove()){if(!frame)frame=requestAnimationFrame(animate);}
   else{cleanup();level=target;draw(level,0,false);}
  }
  function show(mode,value,message){
   scene.dataset.readerLight=mode;if(status.textContent!==message)status.textContent=message;
   if(Math.abs(value-target)>.0001){from=level;target=value;changedAt=performance.now();}
   updateGraphics();
  }
  async function refresh(){
   const request=++stamp;if(!isVisible()&&!directRoom)return;
   // Direct controls can be visible while the manuscript is above the viewport.
   // A manual choice is reflected immediately, while canDraw() still pauses GL.
   if(selected!=="auto"){season=null;scene.dataset.heroSeason="neutral";show(selected,{day:0,evening:1,night:2}[selected],title(selected)+" interior light");return;}
   if(!engineURL||saveData()){season=null;scene.dataset.heroSeason="neutral";show("evening",1,"Auto unavailable with reduced data · Original evening light");return;}
   if(!isVisible()){const message="Auto · Follows local time when the manuscript is visible";if(status.textContent!==message)status.textContent=message;return;}
   try{
    const m=await(loading??=import(engineURL).catch(e=>{loading=null;throw e}));
    const instant=new Date(),where=m.getSiteLocation(),sky=m.getLocalSkyState(instant,where);
     const nextSeason=await m.getIllustrativeHeroSeason?.(instant,where);if(request!==stamp||selected!=="auto"||!isVisible())return;
     season=nextSeason;scene.dataset.heroSeason=season?.id||"neutral";
    if(!Number.isFinite(sky.sunAltitude))throw Error("Solar altitude unavailable");
    const alt=sky.sunAltitude,mode=alt < -12?"night":alt < 8?"evening":"day";
    const v=alt>=0?1-smooth(alt/8):1+smooth((-alt)/12);
    show(mode,v,"Auto · "+title(mode)+" · "+sky.locationName+" ("+sky.timezone+")");
   }catch{if(request===stamp&&selected==="auto"){season=null;scene.dataset.heroSeason="neutral";show("evening",1,"Auto unavailable offline · Original evening light");}}
  }
  function wake(){if(disposed)return;clearInterval(timer);refresh();updateGraphics();if(isVisible()&&selected==="auto")timer=setInterval(refresh,60000);}
  controls.addEventListener("change",e=>{if(!modes.includes(e.target.value))return;selected=e.target.value;try{localStorage.setItem(key,selected)}catch{}wake();},{signal});
  const observer=new MutationObserver(wake);observer.observe(room,{attributes:true,attributeFilter:["hidden"]});observer.observe(root,{attributes:true,attributeFilter:["data-reading-focus","data-still","data-clear","data-gentle-motion","class"]});
  const io=new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);wake()},{threshold:.05});io.observe(scene);
  const ro=new ResizeObserver(updateGraphics);ro.observe(img);img.addEventListener("load",wake,{signal});ink.addEventListener("load",wake,{signal});
  for(const q of [reduce,forced,reducedData])q.addEventListener("change",wake,{signal});
  navigator.connection?.addEventListener("change",wake,{signal});document.addEventListener("visibilitychange",wake,{signal});window.addEventListener("storage",wake,{signal});window.addEventListener("abp:panchang-settings-change",wake,{signal});wake();
  return ()=>{if(disposed)return;disposed=true;++stamp;listeners.abort();clearInterval(timer);cleanup();observer.disconnect();io.disconnect();ro.disconnect();if(renderer){renderer.dispose();canvas.getContext("webgl")?.getExtension("WEBGL_lose_context")?.loseContext();renderer=null;}canvas.remove();controls.remove();scene.removeAttribute("data-reader-graphics");scene.removeAttribute("data-reader-light");scene.removeAttribute("data-reader-render");scene.removeAttribute("data-hero-season");};
 }
 function start(){
  if(!onDirect()){mount();return;}
  // Material instant navigation can replace the hub even for same-page anchors.
  // One watcher per document, one mounted renderer per connected hero node.
  // On departure, clean up every previous room resource before finding another.
  if(window.__dhcReaderDirectMounted)return;window.__dhcReaderDirectMounted=true;
  let current=null,dispose=null,queued=false;
  function sync(){queued=false;const next=onDirect()?document.querySelector(".sc-reader-hub-hero"):null;if(next===current&&next?.isConnected)return;if(dispose){dispose();dispose=null;}current=next; if(current?.isConnected)dispose=mount(current);}
  function schedule(){if(queued)return;queued=true;queueMicrotask(sync);}
  const lifecycle=new MutationObserver(schedule);lifecycle.observe(document.documentElement,{subtree:true,childList:true});
  window.document$?.subscribe?.(schedule);window.addEventListener("popstate",schedule);window.addEventListener("hashchange",schedule);window.addEventListener("pageshow",schedule);
  sync();
 }
 document.readyState==="loading"?document.addEventListener("DOMContentLoaded",start,{once:true}):start();
})();
