/* Tools-only preview candidate: source-registered static art + local astronomical light. */
(()=>{
"use strict";
const art=document.querySelector(".dhc-chamber-art"),image=art?.querySelector("img"),script=document.currentScript;
if(!art||!image||!script?.src||!("IntersectionObserver" in window)||!("ResizeObserver" in window))return;
const root=document.documentElement,reduce=matchMedia("(prefers-reduced-motion:reduce)"),data=matchMedia("(prefers-reduced-data:reduce)"),forced=matchMedia("(forced-colors:active)");
const lowData=()=>data.matches||navigator.connection?.saveData||/^(slow-)?2g$/.test(navigator.connection?.effectiveType||"");
const still=()=>reduce.matches||forced.matches||root.matches(".abp-still,.abp-hc,[data-still],[data-clear],[data-reading-focus],[data-gentle-motion]")||(navigator.hardwareConcurrency||8)<=2||navigator.connection?.effectiveType==="3g";
let refreshStamp=0,visible=false,frame=0,timer=0,api,skyModule,phase,started=0,canvas,loading,failed=false,previous=0;
const note=document.querySelector(".dhc-chamber-note"),base=new URL("../assets/panchang/",script.src),clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
function makeGL(canvas,img){
 const gl=canvas.getContext("webgl",{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:"low-power",preserveDrawingBuffer:true});if(!gl)return null;
 const compile=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error("Chamber shader unavailable: "+gl.getShaderInfoLog(s));return s;};
 const vs=compile(gl.VERTEX_SHADER,"attribute vec2 position;varying vec2 uv;void main(){uv=position*.5+.5;gl_Position=vec4(position,0.,1.);}");
 const fs=compile(gl.FRAGMENT_SHADER,`precision highp float;
 varying vec2 uv;uniform sampler2D surface;uniform float t,day,moon,dusk,move;uniform vec3 seasonAmbient;
 vec3 S(vec2 p){return texture2D(surface,vec2(clamp(p.x,.001,.999),1.-clamp(p.y,.001,.999))).rgb;}
 float spot(vec2 p,vec2 c,vec2 r){return 1.-smoothstep(.60,1.20,length((p-c)/r));}
 vec3 illuminate(vec3 rgb,vec2 p){
  float nearWindow=(1.-smoothstep(.12,.43,p.x))*(1.-smoothstep(.50,.68,p.y));
  float aperture=(1.-smoothstep(.17,.225,p.x))*(1.-smoothstep(.45,.55,p.y));
  float lit=smoothstep(.32,.88,dot(rgb,vec3(.25,.60,.15)));
  float windowCast=max(aperture*lit,max(spot(p,vec2(.105,.87),vec2(.17,.18))*lit,spot(p,vec2(.235,.23),vec2(.18,.30))*lit*.75));
  vec3 dark=rgb*mix(vec3(.36,.43,.58),vec3(.50,.62,.83),moon);
  vec3 night=dark*(1.-windowCast*.45)+rgb*vec3(.23,.29,.40)*windowCast*moon;
  vec3 daylight=rgb*mix(vec3(1.),vec3(1.15,1.,.78),dusk*nearWindow);
  // Tint only the existing aperture, not the table or tools.
   vec3 result=mix(night,daylight,day)*mix(vec3(1.),seasonAmbient,aperture);
  float lamp=max(spot(p,vec2(.329,.489),vec2(.063,.12)),spot(p,vec2(.807,.489),vec2(.066,.12)));
  float refl=max(spot(p,vec2(.329,.638),vec2(.031,.095)),spot(p,vec2(.807,.636),vec2(.033,.095)));
  float warm=smoothstep(.12,.36,rgb.r-rgb.b)*smoothstep(.28,.72,rgb.r);
  float flameCore=max(spot(p,vec2(.329,.466),vec2(.009,.034)),spot(p,vec2(.807,.465),vec2(.009,.034)))*smoothstep(.34,.80,max(rgb.r,max(rgb.g,rgb.b)));
  return mix(result,rgb,max(max(lamp*.93,refl*.45)*warm,flameCore)*(1.-day*.8));
 }
 vec3 flame(vec2 p,vec2 wick,float phase){
  float h=clamp((wick.y-p.y)/.060,0.,1.);
  float region=spot(p,wick-vec2(0.,.027),vec2(.025,.052))*smoothstep(.003,.012,wick.y-p.y);
  vec2 warp=vec2((sin(t*4.+phase)+.35*sin(t*7.1+phase))*h*.007,.004*h*h*sin(t*5.+phase));
  return mix(S(p),S(p+warp*move),region*move);
 }
 void main(){
  vec2 p=vec2(uv.x,1.-uv.y);vec3 rgb=S(p);
  if(spot(p,vec2(.329,.467),vec2(.030,.056))>0.)rgb=flame(p,vec2(.329,.495),.7);
  if(spot(p,vec2(.807,.465),vec2(.030,.056))>0.)rgb=flame(p,vec2(.807,.493),2.9);
  // The compass needle is engraved artwork, not a live bearing. Never rotate
  // it or simulate a measurement; nearby flame light travels on existing brass.
  float up=smoothstep(.01,.20,.449-p.y),cx=.845+.012*sin((.45-p.y)*17.);
  float smoke=(1.-smoothstep(.013,.035,abs(p.x-cx)))*smoothstep(.004,.023,.449-p.y)*smoothstep(.19,.23,p.y);
  vec2 shift=vec2((.011*sin(t*1.1+p.y*14.)+.004*sin(t*2.+p.y*26.))*up,.002*sin(t*.8+p.y*8.)*up);
  vec3 ss=S(p+shift*move);float bright=smoothstep(.22,.53,dot(ss,vec3(.3,.59,.11))),neutral=1.-smoothstep(.12,.25,abs(ss.b-ss.r));
  rgb=mix(rgb,ss,smoke*bright*neutral*move*.92);rgb=illuminate(rgb,p);
  float f1=(.5+.5*sin(t*5.7))*.08*move,f2=(.5+.5*sin(t*4.9+2.1))*.08*move;
  // Warm light is source-colour and shape gated; the instrument face, table
  // grain and all architecture remain in their original positions.
  float warm=smoothstep(.12,.38,rgb.r-rgb.b);
  vec2 q=(p-vec2(.4503,.5055))/vec2(.041,.065);
  float rim=(1.-smoothstep(.10,.23,abs(length(q)-1.)))*smoothstep(.38,.72,rgb.r)*warm;
  float leftLamp=spot(p,vec2(.329,.638),vec2(.040,.100));
  float rightLamp=spot(p,vec2(.807,.636),vec2(.040,.100));
  float brassBase=spot(p,vec2(.4503,.603),vec2(.044,.044))*warm*smoothstep(.34,.72,rgb.r);
  float curvedLight=.5+.5*sin(atan(q.y,q.x)*1.65+.6*sin(t*2.1));
  float softLamp=(f1*leftLamp+f2*rightLamp)*2.6;
  rgb*=1.+warm*softLamp+rim*(f1+f2)*curvedLight*1.8+brassBase*f1*1.5;
  gl_FragColor=vec4(clamp(rgb,0.,1.),1.);
 }`);
 const prog=gl.createProgram();gl.attachShader(prog,vs);gl.attachShader(prog,fs);gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))return null;gl.useProgram(prog);
 const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 const pos=gl.getAttribLocation(prog,"position");gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
 const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
 for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);gl.uniform1i(gl.getUniformLocation(prog,"surface"),0);
 const U=Object.fromEntries(["t","day","moon","dusk","move","seasonAmbient"].map(k=>[k,gl.getUniformLocation(prog,k)]));
 // Keep the original static grade in the retained framebuffer. The browser
 // draws only the local table/lamp/incense rectangle on subsequent frames.
 let priorKey="";
 return {draw(sec,p,moving){
  const w=canvas.width,h=canvas.height,key=[w,h,p.day,p.moon,p.dusk,...(p.season?.ambient||[1,1,1])].join(":");
  gl.viewport(0,0,w,h);gl.uniform1f(U.t,sec);gl.uniform1f(U.day,p.day);gl.uniform1f(U.moon,p.moon);gl.uniform1f(U.dusk,p.dusk);gl.uniform3fv(U.seasonAmbient,p.season?.ambient||[1,1,1]);
  if(key!==priorKey||!moving){gl.disable(gl.SCISSOR_TEST);gl.uniform1f(U.move,0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);priorKey=key;}
  if(moving){const x=Math.floor(w*.27),y=Math.floor(h*.24);gl.enable(gl.SCISSOR_TEST);gl.scissor(x,y,Math.ceil(w*.91)-x,Math.ceil(h*.82)-y);gl.uniform1f(U.move,1);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.disable(gl.SCISSOR_TEST);}
 }};

}
function stop(){if(frame){cancelAnimationFrame(frame);frame=0}if(timer){clearTimeout(timer);timer=0}}
function draw(sec,moving){if(!api||!phase||!visible||document.hidden||lowData()||forced.matches)return;api.draw(sec,phase,moving);canvas.hidden=false;art.dataset.chamberMoving=String(moving)}
function tick(now){frame=0;if(!visible||document.hidden||lowData()||still())return;if(!started)started=now;if((navigator.hardwareConcurrency||8)>4||now-previous>=32){previous=now;draw((now-started)/1000,true)}frame=requestAnimationFrame(tick)}
function scheduleMinute(){if(timer||!visible||document.hidden||lowData()||forced.matches)return;timer=setTimeout(()=>{timer=0;refresh()},60000-Date.now()%60000+20)}
async function refresh(){if(!visible||document.hidden||lowData()||forced.matches||failed||!api)return;const request=++refreshStamp;try{
 skyModule??=import(new URL("hero-sky-state.mjs",base).href);const engine=await skyModule,where=engine.getSiteLocation(),instant=new Date(),s=engine.getLocalSkyState(instant,where);
 if(!visible||lowData()||forced.matches)return;
 const season=await engine.getIllustrativeHeroSeason?.(instant,where);
  if(request!==refreshStamp||!visible||document.hidden||lowData()||forced.matches)return;
  const lunar=s.moonAbove?s.phaseFraction*Math.max(0,Math.sin(s.moonAltitude*Math.PI/180)):0;
 phase={season,day:s.daylight,moon:lunar,dusk:smooth((s.sunAltitude+5)/12)*(1-smooth((s.sunAltitude-3)/20))};
 art.dataset.heroSeason=season?.id||"neutral";art.dataset.chamberSky=s.name;art.dataset.chamberSun=String(s.sunAltitude);art.dataset.chamberMoon=String(s.moonAltitude);art.dataset.chamberMoonlight=String(lunar);art.dataset.chamberPhase=String(s.phaseFraction);
 if(note){const time=new Intl.DateTimeFormat("en-IN",{timeZone:where.timezone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(instant);note.textContent=s.name+" · "+where.name+" · "+time+" · "+(s.moonAbove?"Moon above horizon":"Moon below horizon")+". Calculated illumination, not live weather."}
 draw((performance.now()-started)/1000,!still());scheduleMinute();if(!still()&&!frame)frame=requestAnimationFrame(tick);
 }catch{if(request!==refreshStamp)return;skyModule=null;phase=null;if(canvas)canvas.hidden=true;if(note)note.textContent="Illustrative chamber lighting. Calculated sky unavailable.";scheduleMinute()}}
function resize(){if(!canvas||!image.naturalWidth)return;const w=art.clientWidth,h=art.clientHeight,scale=Math.min(Math.min(1.6,devicePixelRatio||1),(innerWidth>=1100?1400:900)/w,900/h);const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}draw((performance.now()-started)/1000,!still())}
function start(){if(!visible||document.hidden||lowData()||forced.matches||failed)return;if(api){refresh();return}if(loading)return;loading=true;image.decode().then(()=>{if(!visible||lowData()||forced.matches){loading=false;return}try{canvas=document.createElement("canvas");canvas.className="dhc-chamber-grade";canvas.hidden=true;canvas.setAttribute("aria-hidden","true");art.append(canvas);resize();api=makeGL(canvas,image);if(!api){failed=true;canvas.remove();return}canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();stop();failed=true;canvas.hidden=true});refresh()}catch(error){console.warn("Tools preview graphics failure",String(error));failed=true;canvas?.remove()}finally{loading=false}}).catch(()=>{loading=false;failed=true})}
function respond(){if(!visible||document.hidden||lowData()||forced.matches){stop();if(canvas&&(lowData()||forced.matches))canvas.hidden=true;return}if(still()){stop();draw(0,false);art.dataset.chamberMoving="false";scheduleMinute()}start()}
new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);respond()},{threshold:.05}).observe(art);new ResizeObserver(resize).observe(art);
for(const q of [reduce,forced,data])q.addEventListener("change",respond);navigator.connection?.addEventListener("change",respond);document.addEventListener("visibilitychange",respond);
new MutationObserver(respond).observe(root,{attributes:true,attributeFilter:["class","data-still","data-clear","data-reading-focus","data-gentle-motion"]});addEventListener("abp:panchang-settings-change",()=>{if(visible)refresh()});addEventListener("pagehide",stop);
})();
