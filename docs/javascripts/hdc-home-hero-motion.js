/* Decorative, scene-specific animation. The artwork and navigation remain
   ordinary static HTML if JS, an image, or a device capability is unavailable. */
(() => {
 "use strict";
 const root=document.documentElement;
 if (!("IntersectionObserver" in window) || !("ResizeObserver" in window) || root.hasAttribute("data-hero-enhanced")) return;
 root.setAttribute("data-hero-enhanced","");
 const reduce=matchMedia("(prefers-reduced-motion: reduce)");
 const forced=matchMedia("(forced-colors: active)");
 const data=matchMedia("(prefers-reduced-data: reduce)");
 const records=new Map();
 let frame=0;
 const allowed=()=>!document.hidden&&!reduce.matches&&!forced.matches&&!data.matches&&
  !navigator.connection?.saveData&&!/^(slow-)?2g$/.test(navigator.connection?.effectiveType||"")&&
  !root.matches("[data-still],[data-clear],[data-reading-focus],.abp-still,.abp-hc");
 const schedule=()=>{if(!frame)frame=requestAnimationFrame(sync)};
 const resize=new ResizeObserver(schedule);
 const visible=new IntersectionObserver(entries=>{
  for(const entry of entries){const record=records.get(entry.target);if(record)record.visible=entry.isIntersecting;}
  schedule();
 },{threshold:.05});
 // Source-registered effects: a small, capped canvas draws only on-screen art.
 // Coordinates are normalized to the original image, not the viewport.
 const tau=Math.PI*2;
 let motionFrame=0,lastTick=0,lastCost=0,slowUntil=0,renderedFrames=0;
 function ellipse(ctx,x,y,rx,ry,angle=0){
  ctx.beginPath();ctx.ellipse(x,y,rx,ry,angle,0,tau);
 }
 function glow(ctx,x,y,r,color){
  const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,"transparent");
  ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
 }
 function buildSceneTexture(canvas,img,scene,quietImg=null,activityImg=null,pujaImg=null){
  if(!img?.naturalWidth)return null;
  const gl=canvas.getContext("webgl",{alpha:true,premultipliedAlpha:false,antialias:false,depth:false,stencil:false,powerPreference:"low-power"});
  if(!gl)return null;
  const compile=(type,source)=>{
   const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){gl.deleteShader(shader);return null;}return shader;
  };
  const vert=compile(gl.VERTEX_SHADER,`
   attribute vec2 position; varying vec2 uv;
   void main(){uv=position*.5+.5;gl_Position=vec4(position,0.,1.);}
  `);
  const homeColor=`
   uniform vec3 colorGrade; uniform float suppressSun,reflectionKeep; uniform vec3 cloudGrade; uniform float dayNeutral;
   vec3 homePixel(vec2 p){
    float x=p.x,y=1.-p.y;
    vec3 rgb=texture2D(surface,p).rgb;
    // The painted horizon sun is not an actual solar position. When the
    // calculated sun is away from the horizon, remove its disk/reflection
    // using nearby ORIGINAL sky/water texture, softly feathered.
    float sunMask=(1.-smoothstep(.023,.080,length(vec2(x-.761,(y-.445)*.63))))*suppressSun;
    vec3 sky=texture2D(surface,vec2(clamp(x-.125,.001,.999),p.y)).rgb;
    rgb=mix(rgb,sky,sunMask);
    float refl=(1.-smoothstep(.022,.13,abs(x-.758)))*smoothstep(.535,.62,y)*suppressSun*(1.-reflectionKeep);
    // The unlit right-hand river has no orange solar reflection or boat.
    // Sample it continuously; never blend across the painted sun streak.
    float reflectionSample=clamp(.925+(x-.758)*.25,.901,.975);
    vec3 water=texture2D(surface,vec2(reflectionSample,p.y)).rgb;
    rgb=mix(rgb,water,refl*.92);
    float skyMask=smoothstep(.47,.60,x)*(1.-smoothstep(.46,.54,y));
    // Daylight diffuses warm cloud highlights; twilight retains warm tones;
    // moonlit night gives the actual painted clouds a restrained silver cast.
    float amber=max(0.,rgb.r-rgb.b)*dayNeutral*skyMask;
    rgb+=vec3(-.25,.12,.36)*amber;
    vec3 graded=rgb*colorGrade*mix(vec3(1.),cloudGrade,skyMask);
    // Keep the real warm temple lamps legible at night without invented lights.
    float lamp=(1.-smoothstep(.13,.25,x))*smoothstep(.76,.89,y)*smoothstep(.08,.30,rgb.r-rgb.b)*smoothstep(.25,.75,rgb.r);
    return mix(graded,rgb,lamp*.77);
   }
  `;
  const riverSource=`
   precision mediump float;
   varying vec2 uv; uniform sampler2D surface; uniform float phase;
   ${homeColor}
   void main(){
    float x=uv.x,y=1.-uv.y;
    /* Soft perspective mask follows the shoreline; people, boat, stairs,
       architecture and sky never enter the moving texture. */
    float shore=.515+max(0.,y-.605)*.83;
    float mask=smoothstep(.609,.641,y)*smoothstep(shore,shore+.026,x)
         *(1.-smoothstep(.973,1.,x));
    float depth=smoothstep(.608,1.,y);
    /* Analytic, continuously interpolated displacement at every fragment.
       Integer harmonic phases make the eight-second cycle seamless. */
    float dx=(.006+.010*depth)*sin(y*68.-phase*3.)
            +(.002+.003*depth)*sin(y*122.+x*8.-phase*5.)
            +.0025*sin(x*11.+y*29.+phase*2.);
    float dy=(.0013+.0014*depth)*sin(y*58.+x*16.-phase*3.);
    vec3 river=homePixel(clamp(vec2(x+dx,uv.y+dy),.001,.999));
    // The sky's own cloud texture drifts at a much slower continuous rate;
    // keep its horizon, sun and architecture stationary.
    float skyMask=smoothstep(.53,.63,x)*(1.-smoothstep(.32,.40,y))*smoothstep(.025,.085,y);
    float skyShift=.010*sin(phase)+.004*sin(phase*2.+y*8.);
    vec3 sky=homePixel(vec2(clamp(x+skyShift,.50,.999),uv.y));
    float total=max(mask,skyMask);
    gl_FragColor=vec4(mix(river,sky,step(mask,skyMask)),total*.98);
   }
  `;
  // The approved evening illustration has its own shoreline and lamp positions.
  // Only existing water pixels and small actual flame tips move; neither
  // architecture, priests, visitors nor the boat move.
  const aartiColor=`
    uniform vec3 colorGrade; uniform float reflectionKeep; uniform float dayNeutral; uniform vec3 cloudGrade; uniform sampler2D quietSurface; uniform float ritualOverlay,ritualActive,gatherProgress; uniform sampler2D activitySurface; uniform float bathersVisible,boatsVisible,activityPhase; uniform sampler2D pujaSurface; uniform float pujaVisible; uniform float moonGlint,solarGlint;
    vec3 ambientTone(vec3 rgb,vec2 p){
      float warm=max(0.,rgb.r-rgb.b);
      float bright=smoothstep(.60,.90,rgb.r)*smoothstep(.16,.43,warm);
      float stone=smoothstep(.12,.25,p.y)*(1.-smoothstep(.56,.69,p.x));
      // Neutral diffuse daylight, only on the warm stone and corresponding
      // people/source surfaces; retain saturated flame highlights.
      return rgb+vec3(-.105,.025,.115)*warm*dayNeutral*stone*(1.-bright*.62);
    }
    vec3 quietPixel(vec2 p){
      vec2 u=vec2(p.x,1.-p.y);
      return ritualOverlay>.5?texture2D(quietSurface,u).rgb:texture2D(surface,u).rgb;
    }
    // The two accepted-source paintings share the same registered landmarks.
    // Keep the quiet original pixels outside the actual ceremony and its
    // reflections; temple, sky, horizon, boat and foreground never switch.
    vec3 matchedRaw(vec2 p){
      float x=p.x,y=1.-p.y;
      if(ritualOverlay<.5)return texture2D(surface,p).rgb;
      float top=.207+.40*x;
      float bottom=.855-.18*x;
      float ritual=smoothstep(.091,.122,x)*(1.-smoothstep(.655,.735,x))*smoothstep(top,top+.048,y)*(1.-smoothstep(bottom-.018,bottom+.036,y));
      float reflection=smoothstep(.48,.54,x)*(1.-smoothstep(.715,.77,x))*smoothstep(.575,.64,y)*(1.-smoothstep(.89,1.,y));
      // Crowd gathers in four source-registered audience zones; keep
      // priests, their platforms and their light/reflections absent until 19.
      float arrivalTop=.245+.35*x;
      float arrivalBottom=.738-.22*x;
      float audience=smoothstep(.095,.126,x)*(1.-smoothstep(.63,.68,x))
          *smoothstep(arrivalTop,arrivalTop+.044,y)*(1.-smoothstep(arrivalBottom-.020,arrivalBottom+.030,y));
      // The nearest priest and all downstream Aarti platforms are not
      // audience. Exclude their entire bodies/lamps in the gathering state.
      float priestLine=.462+.34*max(0.,x-.35);
      float priestGuard=smoothstep(.303,.334,x)*(1.-smoothstep(.65,.70,x))*smoothstep(priestLine-.05,priestLine-.025,y);
      audience*=1.-priestGuard;
      // A devotee already having a puja occupies that dry step. Gathering
      // crowds must never be drawn through them; keep clear local space
      // until the independent 18:45 puja window ends.
      if(pujaVisible>.5){
        float front=smoothstep(.113,.133,x)*(1.-smoothstep(.306,.331,x))*smoothstep(.527,.550,y)*(1.-smoothstep(.720,.745,y));
        float upper=smoothstep(.126,.145,x)*(1.-smoothstep(.261,.282,x))*smoothstep(.419,.441,y)*(1.-smoothstep(.551,.574,y));
        float standing=smoothstep(.252,.272,x)*(1.-smoothstep(.330,.351,x))*smoothstep(.401,.423,y)*(1.-smoothstep(.529,.550,y));
        float farther=smoothstep(.310,.330,x)*(1.-smoothstep(.441,.461,x))*smoothstep(.478,.498,y)*(1.-smoothstep(.596,.617,y));
        audience*=1.-max(max(front,upper),max(standing,farther));
      }
      float stage=clamp((x-.12)*1.32+(.64-y)*.35,0.,.82);
      float arrival=smoothstep(stage,stage+.065,gatherProgress)*audience;
      float blend=ritualActive>.5?max(ritual,reflection):arrival;
      if(blend<=0.)return texture2D(quietSurface,p).rgb;
      if(blend>=1.)return texture2D(surface,p).rgb;
      return mix(texture2D(quietSurface,p).rgb,texture2D(surface,p).rgb,blend);
    }
    // Activity source is a registered independent layer, never a second
    // scene. A slow boat+reflection/wake patch follows an isolated trajectory;
    // surrounding water and the old distant boat remain unchanged.
    float activityMask(vec2 p,vec2 center,vec2 size){
      return 1.-smoothstep(.72,1.18,length((p-center)/size));
    }
    float dipField(vec2 p,vec2 center,vec2 size,float offset,float cycle){
      // A local waterline-pinned dip: upper body lowers while the actual
      // reflected water and submerged body stay anchored. No full-scene bob.
      float m=activityMask(p,center,size);
      float pin=1.-smoothstep(center.y+size.y*.35,center.y+size.y*.92,p.y);
      float wave=.5-.5*cos(activityPhase*3.+cycle+.14*sin(activityPhase*2.+cycle));
      // Ease through both the upright posture and the waterline, with a short
      // natural dwell. Separate source people retain their own phase.
      float dip=wave*wave*(3.-2.*wave);
      return m*pin*offset*dip;
    }
    vec4 boatPatch(vec2 p,vec2 center,vec2 size,vec2 displacement,bool row){

      float a=activityMask(p,center+displacement,size);
      if(a<=0.)return vec4(0.);
      vec2 at=p-displacement;
      if(row){
        // Existing right oar pivots about the gunwale; keep the boat hull
        // and seated people on the same rigid, gliding trajectory.
        vec2 pivot=vec2(.918,.704),q=(at-pivot)*vec2(1.,.563);
        float theta=.13*sin(activityPhase*5.);
        mat2 inv=mat2(cos(theta),-sin(theta),sin(theta),cos(theta));
        vec2 moved=pivot+(inv*q)/vec2(1.,.563);
        float oar=activityMask(at,vec2(.926,.716),vec2(.020,.022))*smoothstep(.001,.009,length(q));
        at=mix(at,moved,oar);
      }
      vec3 src=texture2D(activitySurface,vec2(at.x,1.-at.y)).rgb;
      vec3 ref=quietPixel(at);
      vec3 diff=abs(src-ref);
      // Derive the moving silhouette from actual registered source pixels,
      // not a traveling oval of painted water. Feather only genuine contrast
      // and the attached wake/reflection, with a softer lower-water threshold.
      float delta=max(diff.r,max(diff.g,diff.b));
      float below=smoothstep(center.y,center.y+size.y*.62,at.y);
      float cut=smoothstep(mix(.028,.018,below),mix(.135,.092,below),delta);
      a*=cut;
      return vec4(ambientTone(src,at)*colorGrade,a);
    }
    float groupBox(vec2 p,vec2 lo,vec2 hi,vec2 feather){
      vec2 a=smoothstep(lo-feather,lo,p)*(1.-smoothstep(hi,hi+feather,p));return a.x*a.y;
    }
    float pujaMask(vec2 p){
      if(pujaVisible<.5)return 0.;
      // Soft silhouette unions follow actual seated bodies and offerings,
      // rather than inserting any rectangular slab of the quiet stairway.
      float a=max(max(activityMask(p,vec2(.166,.635),vec2(.039,.088)),
                     activityMask(p,vec2(.264,.632),vec2(.055,.090))),
                     activityMask(p,vec2(.212,.690),vec2(.052,.030)));
      float b=max(max(activityMask(p,vec2(.168,.491),vec2(.038,.058)),
                     activityMask(p,vec2(.227,.500),vec2(.043,.063))),
                     activityMask(p,vec2(.195,.540),vec2(.035,.025)));
      float c=activityMask(p,vec2(.301,.474),vec2(.038,.063));
      // Aarti receives precedence only on its actual lamp platforms. Three
      // smaller dry-step offerings remain independently visible.
      float d=(1.-ritualActive)*max(max(activityMask(p,vec2(.347,.549),vec2(.031,.063)),activityMask(p,vec2(.415,.554),vec2(.035,.067))),activityMask(p,vec2(.380,.579),vec2(.036,.027)));
      return max(max(a,b),max(c,d));
    }
    vec3 offeringArm(vec2 p,vec2 elbow,vec2 hand,float angle,float width){
      vec2 scale=vec2(1.,.563),q=(p-elbow)*scale,a=(hand-elbow)*scale;
      float d=length(q-a*clamp(dot(q,a)/max(dot(a,a),.000001),0.,1.));
      float mask=(1.-smoothstep(width*.55,width,d))*smoothstep(.001,.010,length(q));
      mat2 inv=mat2(cos(angle),-sin(angle),sin(angle),cos(angle));
      return vec3(elbow+(inv*q)/scale,mask);
    }
    vec4 pujaLayer(vec2 uv){
      vec2 p=vec2(uv.x,1.-uv.y);float m=pujaMask(p);if(m<=0.)return vec4(0.);
      float swing=.19*(sin(activityPhase*3.)+.12*sin(activityPhase*6.));
      vec3 a=offeringArm(p,vec2(.166,.644),vec2(.199,.651),swing,.012);
      vec3 b=offeringArm(p,vec2(.182,.493),vec2(.201,.470),.17*sin(activityPhase*3.+.64),.012);
      vec3 c=offeringArm(p,vec2(.290,.458),vec2(.306,.441),.14*sin(activityPhase*3.+1.22),.009);
      vec3 d=offeringArm(p,vec2(.345,.555),vec2(.366,.561),.17*sin(activityPhase*3.+2.1),.010);d.z*=1.-ritualActive;
      vec3 best=a;if(b.z>best.z)best=b;if(c.z>best.z)best=c;if(d.z>best.z)best=d;
      vec2 at=mix(p,best.xy,best.z);
      vec3 rgb=texture2D(pujaSurface,vec2(at.x,1.-at.y)).rgb;
      float glow=max(activityMask(p,vec2(.208,.689),vec2(.014,.020)),
           (1.-ritualActive)*activityMask(p,vec2(.378,.570),vec2(.011,.018)));
      float hot=smoothstep(.35,.70,rgb.r)*smoothstep(.11,.38,rgb.r-rgb.b);
      vec3 light=rgb*(1.+glow*hot*(.10+.28*(.5+.5*sin(activityPhase*17.+p.y*70.))));
      return vec4(mix(ambientTone(light,p)*colorGrade,light,glow*hot*.85),m);
    }
    vec4 activityLayer(vec2 uv){
      vec2 p=vec2(uv.x,1.-uv.y);
      vec4 result=vec4(0.);
      if(bathersVisible>.5){
        // Keep actual people and the bank stationary; only their lower
        // surrounding water ripples a fraction of a source pixel.
        float m=activityMask(p,vec2(.550,.673),vec2(.105,.090));
        float water=smoothstep(.719,.750,p.y);
        float dip=max(max(dipField(p,vec2(.558,.634),vec2(.018,.033),.014,.1),
              dipField(p,vec2(.537,.688),vec2(.023,.037),.015,1.5)),
              max(dipField(p,vec2(.587,.668),vec2(.020,.039),.019,2.8),
              dipField(p,vec2(.618,.666),vec2(.019,.034),.011,4.2)));
        // The two painted streams of offered water ripple down from hands.
        float stream=activityMask(p,vec2(.493,.665),vec2(.015,.044))+activityMask(p,vec2(.499,.714),vec2(.012,.026));
        vec2 at=p+vec2(.0012*sin(activityPhase*3.+p.y*50.)*water+.0018*sin(activityPhase*8.+p.y*100.)*min(stream,1.),-dip);
        if(m>0.)result=vec4(ambientTone(texture2D(activitySurface,vec2(at.x,1.-at.y)).rgb,at)*colorGrade,m);
      }
      if(boatsVisible>.5){
        vec4 a=boatPatch(p,vec2(.729,.632),vec2(.043,.031),vec2(.025*sin(activityPhase),.0035*sin(activityPhase*2.)),false);
        vec4 b=boatPatch(p,vec2(.875,.704),vec2(.076,.053),vec2(.034*sin(activityPhase+.8),.0045*sin(activityPhase*2.+.8)),true);
        vec4 c=boatPatch(p,vec2(.944,.592),vec2(.029,.020),vec2(.013*sin(activityPhase+2.1),.0015*sin(activityPhase*2.+2.1)),false);
        if(a.a>result.a)result=a;if(b.a>result.a)result=b;if(c.a>result.a)result=c;
      }
      vec4 offerings=pujaLayer(uv);if(offerings.a>result.a)result=offerings;
      return result;
    }
    float activityCover(vec2 uv){
      vec2 p=vec2(uv.x,1.-uv.y);float m=pujaMask(p);
      if(bathersVisible>.5)m=max(m,activityMask(p,vec2(.550,.673),vec2(.108,.093)));
      if(boatsVisible>.5){
        m=max(m,activityMask(p,vec2(.729,.632),vec2(.077,.039)));
        m=max(m,activityMask(p,vec2(.875,.704),vec2(.118,.064)));
        m=max(m,activityMask(p,vec2(.944,.592),vec2(.050,.027)));
      }
      return m;
    }
    vec3 aartiBase(vec2 p){
      float x=p.x,y=1.-p.y;
      vec3 rgb=matchedRaw(p);
      rgb=ambientTone(rgb,vec2(x,y));
      float m=1.-smoothstep(.008,.025,length(vec2(x-.762,(y-.469)*.563)));
      if(m>0.)rgb=mix(rgb,matchedRaw(vec2(clamp(x-.035,.001,.999),p.y)),m);
      // The ceremony's amber lamps remain warm; restrain only the sunset
      // streak, which is independent of the foreground lamp reflections.
      float refl=(1.-smoothstep(.018,.066,abs(x-.761)))*smoothstep(.558,.588,y)*(1.-reflectionKeep);
      if(refl>0.)rgb=mix(rgb,matchedRaw(vec2(.925+(x-.761)*.12,p.y)),refl*.98);
      float skyMask=smoothstep(.50,.64,x)*(1.-smoothstep(.46,.54,y));
      float amber=max(0.,rgb.r-rgb.b)*dayNeutral*skyMask;
      rgb+=vec3(-.25,.12,.35)*amber;
      float lamp=smoothstep(.22,.6,rgb.r-rgb.b)*smoothstep(.5,.9,rgb.r);
      vec2 q=vec2(x,y);float whiteHot=smoothstep(.59,.86,dot(rgb,vec3(.21,.72,.07)));
      if(whiteHot>0.&&x<.67&&y>.24){
       float zone=max(max(activityMask(q,vec2(.185,.887),vec2(.011,.027)),activityMask(q,vec2(.206,.866),vec2(.011,.027))),activityMask(q,vec2(.223,.847),vec2(.011,.027)));
       zone=max(zone,activityMask(q,vec2(.277,.324),vec2(.009,.017)));
       zone=max(zone,max(activityMask(q,vec2(.310,.371),vec2(.008,.014)),activityMask(q,vec2(.356,.371),vec2(.008,.014))));
       zone=max(zone,activityMask(q,vec2(.400,.452),vec2(.010,.018)));
       if(pujaVisible>.5){zone=max(zone,max(activityMask(q,vec2(.208,.689),vec2(.013,.020)),activityMask(q,vec2(.378,.570),vec2(.011,.018))));}
       if(ritualActive>.5){
        zone=max(zone,activityMask(q,vec2(.397,.452),vec2(.027,.049)));
        zone=max(zone,activityMask(q,vec2(.468,.498),vec2(.021,.039)));
        zone=max(zone,activityMask(q,vec2(.502,.519),vec2(.016,.032)));
        zone=max(zone,activityMask(q,vec2(.551,.548),vec2(.015,.029)));
        zone=max(zone,activityMask(q,vec2(.595,.566),vec2(.066,.023)));
       }
       lamp=max(lamp,whiteHot*zone);
      }
      vec3 lit=mix(rgb*colorGrade*mix(vec3(1.),cloudGrade,skyMask),rgb,lamp*.97*(1.-skyMask));
      return lit;
    }
    float organicFlicker(float phase,float seed){
      return .70+.17*sin(phase*11.+seed)+.085*sin(phase*19.+seed*1.8)+.045*sin(phase*31.+seed*.8);
    }
    float diyaMask(vec2 p,vec2 center){
      return activityMask(p,center,vec2(.010,.027))*(1.-smoothstep(center.y+.010,center.y+.025,p.y));
    }
    vec4 diyaTip(vec2 p,vec2 center,float phase,float seed){
      float m=diyaMask(p,center);
      if(m<=0.)return vec4(0.);
      float pin=1.-smoothstep(center.y,center.y+.020,p.y);
      // Tip moves with a mild breeze; wick and actual bronze vessel never do.
      vec2 at=p+vec2(.0022*sin(phase*5.+seed)+.0008*sin(phase*13.+seed),.0013*sin(phase*9.+seed))*pin;
      vec3 original=aartiBase(vec2(p.x,1.-p.y));
      vec3 samplePixel=aartiBase(vec2(at.x,1.-at.y));
      float warm=max(smoothstep(.065,.22,max(original.r-original.b,samplePixel.r-samplePixel.b)),smoothstep(.68,.91,original.r));
      float hot=smoothstep(.36,.68,max(original.r,samplePixel.r));
      float flick=organicFlicker(phase,seed);
      vec3 fire=mix(original,samplePixel,m*.33);
      fire*=1.+(.24*(flick-.68))*warm*hot;
      return vec4(fire,m*warm*hot);
    }
    vec4 foregroundLamps(vec2 p,float phase){
      if(p.x<.145||p.x>.255||p.y<.812)return vec4(0.);
      vec4 a=diyaTip(p,vec2(.185,.887),phase,.8),b=diyaTip(p,vec2(.206,.866),phase,2.2),c=diyaTip(p,vec2(.223,.847),phase,4.1);
      vec4 v=a;if(b.a>v.a)v=b;if(c.a>v.a)v=c;
      // Existing wet-stone reflections light and dim WITH their own flame.
      // Modulate the original warm highlight only; no synthetic flower, halo,
      // moving lamp container or rectangular patch is introduced.
      vec3 raw=aartiBase(vec2(p.x,1.-p.y));
      float r0=activityMask(p,vec2(.184,.938),vec2(.025,.067));
      float r1=activityMask(p,vec2(.207,.913),vec2(.020,.043));
      float r2=activityMask(p,vec2(.227,.896),vec2(.017,.036));
      float ref=max(r0,max(r1,r2));
      float hot=smoothstep(.08,.31,raw.r-raw.b)*smoothstep(.20,.70,raw.r);
      if(ref*hot>v.a){float f=(r0*organicFlicker(phase,.8)+r1*organicFlicker(phase,2.2)+r2*organicFlicker(phase,4.1))/max(.001,r0+r1+r2);
       v=vec4(raw*(1.+.27*(f-.70)*hot),ref*hot);}
      return v;
    }
    float wakeInfluence(vec2 p,vec2 center,vec2 travel,float size,float phase,float offset){
      vec2 q=p-center-travel;
      if(abs(q.x)>.12||abs(q.y)>.055)return 0.;
      float dir=cos(activityPhase+offset);
      // Subtle source-water wake on the trailing side, not a painted streak.
      float trail=1.-smoothstep(.02,.116,abs(q.x));
      float behind=smoothstep(-.006,.023,-q.x*dir);
      float outward=abs(q.y)-(.010+.20*abs(q.x))*size;
      float edge=exp(-pow(outward/(.006+abs(q.x)*.04),2.));
      return behind*trail*edge*(.5+.5*sin(q.x*130.+q.y*96.-phase*5.));
    }
    float boatWake(vec2 p,float phase){
      if(boatsVisible<.5)return 0.;
      float a=wakeInfluence(p,vec2(.729,.632),vec2(.025*sin(activityPhase),.0035*sin(activityPhase*2.)),.65,phase,0.);
      float b=wakeInfluence(p,vec2(.875,.704),vec2(.034*sin(activityPhase+.8),.0045*sin(activityPhase*2.+.8)),1.,phase,.8);
      float c=wakeInfluence(p,vec2(.944,.592),vec2(.013*sin(activityPhase+2.1),.0015*sin(activityPhase*2.+2.1)),.45,phase,2.1);
      return max(a,max(b,c));
    }
    vec3 reflectedWater(vec3 rgb,vec2 p,float depth,float phase,float wake){
      if(p.y<.60||p.x<.56)return rgb;
      float luma=dot(rgb,vec3(.2126,.7152,.0722));
      float crest=smoothstep(.24,.67,luma);
      float wave=.5+.5*sin(p.y*132.+p.x*12.-phase*5.+.40*sin(p.y*46.+phase*3.));
      float fine=.5+.5*sin(p.y*207.-p.x*8.+phase*7.);
      float ridge=crest*(.22+.78*wave)*(.60+.40*fine);
      float width=.018+.071*depth;
      float sunBeam=exp(-pow((p.x-.761)/width,2.))*solarGlint;
      float moonBeam=exp(-pow((p.x-.800)/(width*.80),2.))*moonGlint;
      vec3 added=vec3(1.,.72,.31)*sunBeam+vec3(.58,.76,1.)*moonBeam;
      // Reflect actual source wave crests; no generic floating particles.
      return clamp(rgb+added*ridge*.12+rgb*wake*.045,0.,1.);
    }
    vec4 sourceSmoke(vec2 p,float phase){
      if(ritualActive<.5)return vec4(0.);
      float m=max(activityMask(p,vec2(.415,.633),vec2(.026,.064)),activityMask(p,vec2(.429,.468),vec2(.034,.045)));
      if(m<=0.)return vec4(0.);
      vec3 original=matchedRaw(vec2(p.x,1.-p.y));
      vec3 clean=quietPixel(p);
      float delta=max(max(abs(original.r-clean.r),abs(original.g-clean.g)),abs(original.b-clean.b));
      float sat=max(original.r,max(original.g,original.b))-min(original.r,min(original.g,original.b));
      // True source plume texture only, soft low-chroma highlights and tiny advection.
      float fog=m*smoothstep(.025,.12,delta)*(1.-smoothstep(.12,.28,sat))*smoothstep(.20,.58,dot(original,vec3(.21,.72,.07)));
      vec2 at=p+vec2(.0027*sin(phase*2.+p.y*19.),.0035*sin(phase*3.+p.x*21.));
      return vec4(aartiBase(vec2(at.x,1.-at.y)),fog*.52);
    }`;
  const aartiStatic=`precision mediump float; varying vec2 uv; uniform sampler2D surface;
    ${aartiColor} void main(){vec4 a=activityLayer(uv);gl_FragColor=vec4(mix(aartiBase(uv),a.rgb,a.a),1.);}`;
  const matchedQuietMotion=`precision mediump float; varying vec2 uv; uniform sampler2D surface; uniform float phase;
    ${aartiColor}
    void main(){
      float x=uv.x,y=1.-uv.y;
      float shore=mix(.57,.81,smoothstep(.61,1.,y));
      float mask=smoothstep(.605,.638,y)*smoothstep(shore,shore+.035,x)*smoothstep(.035,.065,length(vec2(x-.854,(y-.594)*.65)));
      float depth=smoothstep(.61,1.,y);
      float wake=boatWake(vec2(x,y),phase);
      float dx=(.003+.006*depth)*sin(y*68.-phase*3.)+(.0015+.0020*depth)*sin(y*122.+x*8.-phase*5.)+.0015*wake*sin(y*130.+phase*5.);
      float dy=(.0008+.0012*depth)*sin(y*58.+x*16.-phase*3.)+.0010*wake;
      vec3 river=reflectedWater(aartiBase(clamp(vec2(x+dx,uv.y+dy),.001,.999)),vec2(x,y),depth,phase,wake);
      float skyMask=smoothstep(.53,.63,x)*(1.-smoothstep(.32,.40,y))*smoothstep(.025,.085,y);
      vec3 sky=aartiBase(vec2(clamp(x+.010*sin(phase)+.004*sin(phase*2.+y*8.),.50,.999),uv.y));
      vec4 act=activityLayer(uv);float cover=activityCover(uv);
      vec3 moving=mix(river,sky,step(mask,skyMask));
      if(cover>0.||act.a>0.)moving=mix(aartiBase(uv),moving,max(mask,skyMask));
      vec4 lamps=foregroundLamps(vec2(x,y),phase);
      vec3 color=mix(moving,act.rgb,act.a);color=mix(color,lamps.rgb,lamps.a);
      gl_FragColor=vec4(color,max(max(mask,skyMask),max(max(cover,act.a),lamps.a)));
    }`;
  const aartiMotion=`precision mediump float; varying vec2 uv; uniform sampler2D surface; uniform float phase;
    ${aartiColor}
    float nearLamp(vec2 p,vec2 loc,float r){return 1.-smoothstep(r*.4,r,length((p-loc)*vec2(1.,.563)));}
    // Small, coordinated ritual arcs: source-registered actual forearms,
    // hands and lamps pivot together around the painted elbow. The bodies,
    // visitors and architecture never enter the displacement field.
    vec3 arm(vec2 p,vec2 elbow,vec2 hand,vec2 lamp,vec2 size,float angle){
      vec2 scale=vec2(1.,.563), q=(p-elbow)*scale, a=(hand-elbow)*scale;
      float armDist=length(q-a*clamp(dot(q,a)/max(dot(a,a),.000001),0.,1.));
      float upper=1.-smoothstep(.008,.019,armDist);
      float fixture=1.-smoothstep(.74,1.50,length((p-lamp)/size));
      float mask=max(fixture,upper*smoothstep(.001,.013,length(q)));
      mat2 inverse=mat2(cos(angle),-sin(angle),sin(angle),cos(angle));
      vec2 mapped=elbow+(inverse*q)/scale;
      return vec3(mapped,mask);
    }
    void main(){
      float x=uv.x,y=1.-uv.y;
      float shore=mix(.60,.81,smoothstep(.61,1.,y));
      float mask=smoothstep(.605,.638,y)*smoothstep(shore,shore+.035,x);
      // Preserve the little boat and its shadow exactly.
      mask*=smoothstep(.032,.065,length(vec2(x-.854,(y-.594)*.65)));
      float depth=smoothstep(.61,1.,y);
      float wake=boatWake(vec2(x,y),phase);
      float dx=(.003+.006*depth)*sin(y*68.-phase*3.)+(.0015+.0020*depth)*sin(y*122.+x*8.-phase*5.)+.0015*wake*sin(y*130.+phase*5.);
      float dy=(.0008+.0012*depth)*sin(y*58.+x*16.-phase*3.)+.0010*wake;
      vec3 river=reflectedWater(aartiBase(clamp(vec2(x+dx,uv.y+dy),.001,.999)),vec2(x,y),depth,phase,wake);
      vec2 p=vec2(x,y);
      // Deliberate, coordinated sweep with gentle acceleration near each
      // turnaround, not abrupt jerks. Farther priests lag only a fraction.
      float swing=.34*(sin(phase)+.11*sin(phase*3.))*ritualActive;
      vec3 arm0=arm(p,vec2(.363,.514),vec2(.385,.501),vec2(.396,.474),vec2(.022,.048),swing);
      vec3 arm1=arm(p,vec2(.444,.544),vec2(.459,.529),vec2(.467,.511),vec2(.017,.040),.32*(sin(phase-.055)+.11*sin((phase-.055)*3.))*ritualActive);
      vec3 arm2=arm(p,vec2(.486,.560),vec2(.495,.547),vec2(.502,.538),vec2(.014,.033),.29*(sin(phase-.09)+.11*sin((phase-.09)*3.))*ritualActive);
      vec3 arm3=arm(p,vec2(.517,.575),vec2(.526,.560),vec2(.525,.550),vec2(.011,.025),.24*(sin(phase-.13)+.11*sin((phase-.13)*3.))*ritualActive);
      vec3 swingMap=arm0;
      if(arm1.z>swingMap.z)swingMap=arm1;
      if(arm2.z>swingMap.z)swingMap=arm2;
      if(arm3.z>swingMap.z)swingMap=arm3;
      swingMap.z*=ritualActive;
      vec2 movingP=mix(p,swingMap.xy,swingMap.z);
      float a=nearLamp(movingP,vec2(.397,.444),.017)*(0.5+0.5*sin(phase*7.+x*20.));
      float b=nearLamp(movingP,vec2(.468,.492),.015)*(0.5+0.5*sin(phase*9.+y*20.));
      float c=nearLamp(movingP,vec2(.502,.522),.014)*(0.5+0.5*sin(phase*8.));
      float d=nearLamp(movingP,vec2(.552,.546),.011)*(0.5+0.5*sin(phase*11.));
      float lamp=max(max(a,b),max(c,d))*ritualActive;
      vec3 rgb=aartiBase(vec2(movingP.x,1.-movingP.y)),fire=rgb*(1.+lamp*.28*(.68+.32*organicFlicker(phase,1.7)));
      float flame=lamp*smoothstep(.28,.65,rgb.r)*smoothstep(.15,.38,rgb.r-rgb.b);
      float moving=max(flame,swingMap.z);
      vec4 act=activityLayer(uv);float cover=activityCover(uv);
      vec3 scene=mix(fire,river,step(moving,mask));
      if(cover>0.||act.a>0.)scene=mix(aartiBase(uv),scene,max(mask,moving));
      vec4 lamps=foregroundLamps(p,phase),smoke=sourceSmoke(p,phase);
      vec3 color=mix(scene,act.rgb,act.a);color=mix(color,lamps.rgb,lamps.a);color=mix(color,smoke.rgb,smoke.a);
      gl_FragColor=vec4(color,max(max(mask,moving),max(max(cover,act.a),max(lamps.a,smoke.a))));
    }`;
  const skySource=`
   precision mediump float;
   varying vec2 uv; uniform sampler2D surface; uniform float phase; uniform vec3 colorGrade; uniform vec3 cloudGrade;
   void main(){
    float x=uv.x,y=1.-uv.y;
    // The crescent, architecture and bronze observatory remain untouched.
    // Restrict BOTH destination and source samples to the open sky;
    // a wandering sample must never pull a nearby bronze sphere, roof or
    // crescent into the moving region.
    float drift=.031*sin(phase)+.008*sin(phase*2.+y*11.);
    float dy=.0025*sin(phase+y*8.);
    float sx=clamp(x+drift,.001,.332),sy=y-dy;
    float horizon=mix(.247,.372,smoothstep(.10,.23,x));
    float sourceHorizon=mix(.247,.372,smoothstep(.10,.23,sx));
    float edge=(1.-smoothstep(.275,.320,x))*(1.-smoothstep(.275,.325,sx))
       *(1.-smoothstep(horizon-.035,horizon,y))
       *(1.-smoothstep(sourceHorizon-.035,sourceHorizon,sy));
    float moonKeep=smoothstep(.043,.076,length(vec2((x-.235)*1.5,y-.163)))
       *smoothstep(.043,.076,length(vec2((sx-.235)*1.5,sy-.163)));
    // Use actual cloud texture from the illustration, translated coherently
    // within a feathered sky mask. No painted-on blobs or synthetic clouds.
    float mask=edge*smoothstep(.05,.12,y)*moonKeep;
    vec3 rgb=texture2D(surface,vec2(sx,1.-sy)).rgb;
    gl_FragColor=vec4(rgb*colorGrade*cloudGrade,mask*.94);
   }
  `;
  const instrumentSource=`
   precision mediump float;
   varying vec2 uv; uniform sampler2D surface; uniform float phase;
   void main(){
    float x=uv.x,y=1.-uv.y;
    // Rotate only the painted inner lotus dial around its actual bearing.
    // Its existing petals, carving and centre remain the texture; no fake
    // planets, orbit tracks, beads or cartoon geometry are added.
    vec2 center=vec2(.610,.419),radii=vec2(.205,.279);
    vec2 q=(vec2(x,y)-center)/radii;
    float r=length(q),angle=.23*sin(phase);
    mat2 rotation=mat2(cos(angle),-sin(angle),sin(angle),cos(angle));
    vec2 shifted=center+radii*(rotation*q);
    vec3 rgb=texture2D(surface,vec2(shifted.x,1.-shifted.y)).rgb;
    float mask=smoothstep(.18,.30,r)*(1.-smoothstep(.76,.97,r));
    gl_FragColor=vec4(rgb,mask*.99);
   }
  `;
  const librarySource=`
   precision mediump float;
   varying vec2 uv; uniform sampler2D surface; uniform float phase;
   void main(){
    float x=uv.x,y=1.-uv.y;
    // The real wick remains tied to its base. Only its original luminous
    // pixels bend continuously; the brass bowl and manuscript never move.
    float lift=clamp((.128-y)/.092,0.,1.);
    float dx=lift*(.011*sin(phase*5.+y*28.)+.004*sin(phase*8.));
    float dy=lift*.005*sin(phase*6.+y*32.);
    float fMask=1.-smoothstep(.70,1.03,length(vec2((x-.131)/.028,(y-.073)/.074)));
    fMask*=1.-smoothstep(.118,.137,y);
    vec2 shifted=vec2(x+dx*fMask,uv.y+dy*fMask);
    vec3 rgb=texture2D(surface,shifted).rgb;
    // Small, coherent warmth from the actual nearby lamp; no synthetic
    // light rays or dust painted over the page.
    float sourceGlow=exp(-length(vec2((x-.135)/.24,(y-.13)/.24))*2.4);
    float pageGlow=exp(-length(vec2((x-.29)/.50,(y-.28)/.59))*2.1);
    float light=(.055+.036*sin(phase*5.)+.022*sin(phase*8.));
    float brightness=(sourceGlow+.56*pageGlow)*light;
    rgb*=vec3(1.+brightness*1.13,1.+brightness*.78,1.+brightness*.37);
    float mask=max(fMask,.84*max(sourceGlow,pageGlow));
    gl_FragColor=vec4(rgb,mask);
   }
  `;
  const readerSource=`
   precision mediump float;
   varying vec2 uv; uniform sampler2D surface; uniform float phase;
   void main(){
    float x=uv.x,y=1.-uv.y;
    // Animate actual foliage and window light in the top-left of the
    // opening illustration. The real wick remains the existing animation.
    float leafMask=(1.-smoothstep(.12,.25,x))*(1.-smoothstep(.14,.25,y));
    float wave=.007*sin(phase*2.+y*18.)+.003*sin(phase*3.);
    vec3 rgb=texture2D(surface,clamp(vec2(x+leafMask*wave,uv.y+leafMask*.003*sin(phase*2.)),.001,.999)).rgb;
    float rays=exp(-pow((x-.07-.47*y)/.16,2.))*(1.-smoothstep(.25,.58,y));
    float warmth=.075+.065*sin(phase);
    rgb*=vec3(1.+rays*warmth,1.+rays*warmth*.70,1.+rays*warmth*.36);
    gl_FragColor=vec4(rgb,max(leafMask,rays*.72));
   }
  `;
  const homeStatic=`precision mediump float; varying vec2 uv; uniform sampler2D surface; ${homeColor}
    void main(){gl_FragColor=vec4(homePixel(uv),1.);}`;
  const panchangStatic=`precision mediump float; varying vec2 uv; uniform sampler2D surface; uniform vec3 colorGrade,cloudGrade;
    void main(){float x=uv.x,y=1.-uv.y;
     float sky=(1.-smoothstep(.275,.320,x))*(1.-smoothstep(mix(.247,.372,smoothstep(.10,.23,x))-.035,mix(.247,.372,smoothstep(.10,.23,x)),y));
     gl_FragColor=vec4(texture2D(surface,uv).rgb*colorGrade*mix(vec3(1.),cloudGrade,sky),1.);}`;
  const frag=compile(gl.FRAGMENT_SHADER,({panchang:skySource,find:instrumentSource,library:librarySource,reader:readerSource,
    "welcome-static":homeStatic,"panchang-static":panchangStatic,"aarti-static":aartiStatic,"aarti":aartiMotion,"matched-quiet":matchedQuietMotion,"matched-quiet-static":aartiStatic})[scene]||riverSource);
  if(!vert||!frag)return null;
  const program=gl.createProgram();gl.attachShader(program,vert);gl.attachShader(program,frag);gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;
  gl.useProgram(program);const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const location=gl.getAttribLocation(program,"position");gl.enableVertexAttribArray(location);gl.vertexAttribPointer(location,2,gl.FLOAT,false,0,0);
  const texture=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(gl.getUniformLocation(program,"surface"),0);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  try{
   let source=img;
   if(scene==="find"||scene.endsWith("-static")){
    // High-quality prefilter avoids temporal aliasing of very fine engraving
    // when the real texture rotates at phone-size (NPOT WebGL1 textures).
    const filtered=document.createElement("canvas");filtered.width=Math.min(img.naturalWidth,Math.ceil(canvas.width*1.35));
    filtered.height=Math.round(filtered.width*img.naturalHeight/img.naturalWidth);
    const c=filtered.getContext("2d");c.imageSmoothingEnabled=true;c.imageSmoothingQuality="high";
    c.drawImage(img,0,0,filtered.width,filtered.height);source=filtered;
   }
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);if(gl.getError()!==gl.NO_ERROR)return null;
  }catch{return null}
  let quietTexture=null;
  if(quietImg?.naturalWidth){
   quietTexture=gl.createTexture();gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,quietTexture);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   try{let quietSource=quietImg;
   if(scene.endsWith("-static")){const filtered=document.createElement("canvas");filtered.width=Math.min(quietImg.naturalWidth,Math.ceil(canvas.width*1.35));filtered.height=Math.round(filtered.width*quietImg.naturalHeight/quietImg.naturalWidth);const c=filtered.getContext("2d");c.imageSmoothingEnabled=true;c.imageSmoothingQuality="high";c.drawImage(quietImg,0,0,filtered.width,filtered.height);quietSource=filtered;}
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,quietSource);gl.uniform1i(gl.getUniformLocation(program,"quietSurface"),1);gl.uniform1f(gl.getUniformLocation(program,"ritualOverlay"),1);}catch{gl.deleteTexture(quietTexture);return null;}
   gl.activeTexture(gl.TEXTURE0);
  }
  let activityTexture=null;
  if(activityImg?.naturalWidth){
   activityTexture=gl.createTexture();gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,activityTexture);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   try{let src=activityImg;
    if(scene.endsWith("-static")){const filtered=document.createElement("canvas");filtered.width=Math.min(activityImg.naturalWidth,Math.ceil(canvas.width*1.35));filtered.height=Math.round(filtered.width*activityImg.naturalHeight/activityImg.naturalWidth);const c=filtered.getContext("2d");c.imageSmoothingEnabled=true;c.imageSmoothingQuality="high";c.drawImage(activityImg,0,0,filtered.width,filtered.height);src=filtered;}
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);gl.uniform1i(gl.getUniformLocation(program,"activitySurface"),2);
   }catch{gl.deleteTexture(activityTexture);return null;}
   gl.activeTexture(gl.TEXTURE0);
  }
  let pujaTexture=null;
  if(pujaImg?.naturalWidth){
   pujaTexture=gl.createTexture();gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,pujaTexture);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   try{let src=pujaImg;
    if(scene.endsWith("-static")){const filtered=document.createElement("canvas");filtered.width=Math.min(pujaImg.naturalWidth,Math.ceil(canvas.width*1.35));filtered.height=Math.round(filtered.width*pujaImg.naturalHeight/pujaImg.naturalWidth);const c=filtered.getContext("2d");c.imageSmoothingEnabled=true;c.imageSmoothingQuality="high";c.drawImage(pujaImg,0,0,filtered.width,filtered.height);src=filtered;}
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);gl.uniform1i(gl.getUniformLocation(program,"pujaSurface"),3);
   }catch{gl.deleteTexture(pujaTexture);return null;}
   gl.activeTexture(gl.TEXTURE0);
  }
  const puja=gl.getUniformLocation(program,"pujaVisible"),actualRitual=gl.getUniformLocation(program,"ritualActive"),gather=gl.getUniformLocation(program,"gatherProgress");
  const activityTime=gl.getUniformLocation(program,"activityPhase"),bath=gl.getUniformLocation(program,"bathersVisible"),boats=gl.getUniformLocation(program,"boatsVisible");
  const phase=gl.getUniformLocation(program,"phase"),colorGrade=gl.getUniformLocation(program,"colorGrade"),suppressSun=gl.getUniformLocation(program,"suppressSun"),reflectionKeep=gl.getUniformLocation(program,"reflectionKeep"),cloudGrade=gl.getUniformLocation(program,"cloudGrade"),dayNeutral=gl.getUniformLocation(program,"dayNeutral"),moonGlint=gl.getUniformLocation(program,"moonGlint"),solarGlint=gl.getUniformLocation(program,"solarGlint");gl.clearColor(0,0,0,0);
  return {
   draw(t,state){if(gl.isContextLost())return false;gl.useProgram(program);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);if(quietTexture){gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,quietTexture);}if(activityTexture){gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,activityTexture);}if(pujaTexture){gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,pujaTexture);}gl.activeTexture(gl.TEXTURE0);gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT);
    if(actualRitual)gl.uniform1f(actualRitual,state?.ritualActive?1:0);if(gather)gl.uniform1f(gather,state?.gatherProgress||0);
    if(puja)gl.uniform1f(puja,pujaTexture&&state?.puja?1:0);if(activityTime)gl.uniform1f(activityTime,(t%24)*tau/24);if(bath)gl.uniform1f(bath,activityTexture&&state?.bathers?1:0);if(boats)gl.uniform1f(boats,activityTexture&&state?.boats?1:0);
    if(phase)gl.uniform1f(phase,(t%8)*tau/8);if(colorGrade)gl.uniform3fv(colorGrade,state?.grade||[1,1,1]);if(suppressSun)gl.uniform1f(suppressSun,state?.suppressSun||0);if(reflectionKeep)gl.uniform1f(reflectionKeep,state?.reflectionKeep||0);if(cloudGrade)gl.uniform3fv(cloudGrade,state?.cloudGrade||[1,1,1]);if(dayNeutral)gl.uniform1f(dayNeutral,state?.highDay||0);if(moonGlint)gl.uniform1f(moonGlint,state?.moonGlint||0);if(solarGlint)gl.uniform1f(solarGlint,state?.solarGlint||0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);return true;},
   dispose(){if(pujaTexture)gl.deleteTexture(pujaTexture);if(activityTexture)gl.deleteTexture(activityTexture);if(quietTexture)gl.deleteTexture(quietTexture);gl.deleteTexture(texture);gl.deleteBuffer(buffer);gl.deleteProgram(program);gl.deleteShader(vert);gl.deleteShader(frag);}
  };
 }

 function water(ctx,t,img,textureMoved){
  // Copy only the river surface in narrow perspective-aware bands, shifting
  // each band by a continuous travelling wave. The steps, boats and sky
  // are deliberately outside this mask and retain their original pixels.
  if(!textureMoved&&img?.naturalWidth){
   ctx.save();ctx.beginPath();ctx.moveTo(515,605);ctx.lineTo(997,605);
   ctx.lineTo(997,1000);ctx.lineTo(850,1000);ctx.lineTo(790,930);
   ctx.lineTo(703,870);ctx.lineTo(655,800);ctx.lineTo(582,720);ctx.closePath();ctx.clip();
   const sw=img.naturalWidth,sh=img.naturalHeight;
   ctx.globalAlpha=.85;
   for(let y=600;y<1000;y+=3){
    const depth=(y-600)/400,shift=(Math.sin(t*tau/8*3-y*.057)+.38*Math.sin(t*tau/8*4+y*.092))*(5+8*depth);
    const x=465, dw=535;
    // Source stays in bounds at the image's far right.
    const srcX=x+shift,srcRight=Math.min(1000,srcX+dw);
    ctx.drawImage(img,srcX*sw/1000,y*sh/1000,(srcRight-srcX)*sw/1000,Math.min(4,1000-y)*sh/1000,x,y,srcRight-srcX,Math.min(4,1000-y));
   }
   ctx.restore();
  }
  // Perspective glints follow wave fronts rather than moving the whole sky.
  ctx.save();ctx.lineCap="round";
  for(let i=0;i<23;i++){
   const p=(t/8+i*.163)%1,y=616+p*367;
   const spread=7+40*p,x=762+Math.sin(i*2.399+t*tau/8*3)*spread;
   const life=Math.sin(p*Math.PI),wide=4+16*p+(i%4)*4;
   ctx.globalAlpha=life*(.24+.42*(Math.sin(i*.85+t*tau/8*2)*.5+.5));
   ctx.lineWidth=.9+1.5*p;ctx.strokeStyle="#ffdf97";
   ctx.beginPath();ctx.moveTo(x-wide,y);ctx.quadraticCurveTo(x,y+Math.sin(t*tau/8*3+i)*2,x+wide,y);ctx.stroke();
  }
  ctx.restore();
  // Fine vapour drifts over the water horizon and tiny airborne flecks.
  ctx.save();
  for(let i=0;i<3;i++){
   const p=(t/8+i/3)%1,x=535+p*480;ctx.globalAlpha=.30*Math.sin(p*Math.PI);
   const g=ctx.createRadialGradient(x,595,0,x,595,95);
   g.addColorStop(0,"#ffe4c846");g.addColorStop(1,"transparent");
   ctx.save();ctx.translate(x,595);ctx.scale(1,.18);ctx.translate(-x,-595);
   ctx.fillStyle=g;ctx.fillRect(x-95,500,190,190);ctx.restore();
  }
  ctx.restore();
  for(let i=0;i<7;i++){
   const p=(t/8+i*.618)%1;ctx.globalAlpha=.7*Math.sin(Math.PI*p)**2;
   const x=560+((i*.173)%1)*390+Math.sin(t*tau/8+i)*9,y=695-p*126;
   glow(ctx,x,y,5,"#ffdd9c");ctx.fillStyle="#fff0c7";ellipse(ctx,x,y,1.6,1.6);ctx.fill();
  }
  ctx.globalAlpha=1;
 }
 function aartiGrade(state){
  const v=Math.max(0,Math.min(1,(state.sunAltitude+12)/12)),d=v*v*(3-2*v);
  return {...state,grade:[.64+.35*d,.71+.28*d,.86+.13*d]};
 }
 function render(record,t){
  const {canvas,scene,image,layer}=record;
  if(!canvas||!layer.hasAttribute("data-running")||layer.hasAttribute("data-gentle"))return false;
  const ctx=record.ctx;if(!ctx||!canvas.width||!canvas.height)return false;
  // Rendering uses the original image coordinate system at any responsive size.
  ctx.setTransform(canvas.width/1000,0,0,canvas.height/1000,0,0);
  ctx.clearRect(0,0,1000,1000);ctx.globalAlpha=1;
  if(record.riverCanvas){
   const source=record.activeAarti?record.aartiImage:record.quietImage?.naturalWidth?record.quietImage:image||record.textureImage;
   if(record.riverCanvas&&!record.riverTexture&&source?.naturalWidth&&!record.riverAttempted){
    record.riverAttempted=true;record.riverTexture=buildSceneTexture(record.riverCanvas,source,record.activeAarti?"aarti":record.quietImage?.naturalWidth?"matched-quiet":scene,record.activeAarti?record.quietImage:null,record.activityImage,record.pujaImage);
   }
   const moved=record.riverTexture?.draw(t,record.phase?.sky)||false;
   if(record.riverCanvas)record.riverCanvas.hidden=!moved;
   if(scene==="welcome"&&!record.activeAarti&&!record.quietImage?.naturalWidth){
    if(!record.phase?.sky||record.phase.sky.reflectionKeep>.25)water(ctx,t%8,image,moved);
   }
  }

  return true;
 }
 function animate(now){
  motionFrame=0;
  if(!allowed()){for(const record of records.values()){record.layer.removeAttribute("data-running");record.start=null;}return;}
  const active=[...records.values()].filter(r=>{
   if(!r.layer.hasAttribute("data-running")||r.layer.hasAttribute("data-gentle"))return false;
   if(!r.layer.getClientRects().length){r.layer.removeAttribute("data-running");r.start=null;return false;}
   return true;
  });
  if(!active.length)return;
  // Use native display refresh on capable devices. If sustained render cost
  // rises, ease to 30fps for ten seconds, without altering the motion clock.
  const slow=(navigator.hardwareConcurrency||8)<=4||now<slowUntil;
  if(!slow||now-lastTick>=30){
   const started=performance.now();lastTick=now;
   for(const record of active){if(record.start==null)record.start=now;render(record,(now-record.start)/1000);}
   lastCost=.94*lastCost+.06*Math.min(32,performance.now()-started);
   if(++renderedFrames>60&&lastCost>16.5)slowUntil=now+3000;
  }
  motionFrame=requestAnimationFrame(animate);
 }
 function refreshAnimation(){
  if(motionFrame)return;
  if(allowed()&&[...records.values()].some(r=>r.layer.hasAttribute("data-running")&&!r.layer.hasAttribute("data-gentle")))motionFrame=requestAnimationFrame(animate);
 }

 let phaseModules,skyTimer;
 function scheduleSkyTick(){
  if(skyTimer)return;
  const delay=60000-Date.now()%60000+20;
  skyTimer=setTimeout(()=>{skyTimer=null;refreshAllMoons();if([...records.values()].some(r=>r.phaseCanvas))scheduleSkyTick();},delay);
 }
 const phaseScript=document.currentScript;
 const phaseBase=phaseScript?.src ? new URL("../assets/panchang/",phaseScript.src) : null;
 function phaseEngine(){
  if(!phaseBase)return Promise.reject(new Error("Panchang engine unavailable"));
  return phaseModules??=Promise.all([
   import(new URL("hero-sky-state.mjs",phaseBase).href),
   import(new URL("date-time.mjs",phaseBase).href)
  ]).catch(error=>{phaseModules=null;throw error;});
 }
 function phaseName(angle,fraction){
  if(fraction<.005)return "New moon";
  if(fraction>.995)return "Full moon";
  if(Math.abs(angle-90)<2.5)return "First quarter";
  if(Math.abs(angle-270)<2.5)return "Last quarter";
  if(angle<90)return "Waxing crescent";
  if(angle<180)return "Waxing gibbous";
  if(angle<270)return "Waning gibbous";
  return "Waning crescent";
 }
 function drawLunarDisc(ctx,x,y,r,phase){
  // Geocentric illuminated-area geometry, rendered in a conventional
  // northern-facing orientation, not a claim of the local parallactic angle.
  if(!phase||phase.fraction<.005)return;
  const n=96,disc=document.createElement("canvas");disc.width=disc.height=n;
  const c=disc.getContext("2d"),pixels=c.createImageData(n,n);
  const alpha=Math.acos(Math.max(-1,Math.min(1,2*phase.fraction-1)));
  const sx=(phase.angle<180?1:-1)*Math.sin(alpha),sz=Math.cos(alpha);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const u=(i+.5-n/2)/(n/2),v=(j+.5-n/2)/(n/2),q=u*u+v*v;
   if(q>=1)continue;
   const z=Math.sqrt(1-q),illum=sx*u+sz*z;
   if(illum<=0)continue;
   const edge=Math.min(1,(1-Math.sqrt(q))*n*.48),terminator=Math.min(1,illum*n*.65);
   // Restrained shading. Phase shape is computed, surface shading illustrative.
   const mare=(x0,y0,w,h)=>Math.exp(-(((u-x0)/w)**2+((v-y0)/h)**2));
   const maria=.24*mare(-.36,-.18,.30,.23)+.19*mare(.28,-.20,.26,.22)+.14*mare(.16,.19,.30,.25);
   const crater=(cx,cy,rr)=>Math.exp(-(((Math.hypot(u-cx,v-cy)-rr)/.025)**2));
   const rims=.065*(crater(-.19,.43,.12)+crater(.36,.32,.09)+crater(.04,-.57,.10));
   const texture=.035*Math.sin(u*29+v*17)*Math.sin(v*37-u*13);
   const shade=Math.max(.48,.88+.10*z-maria+rims+texture);
   const k=(j*n+i)*4;
   pixels.data[k]=210*shade;pixels.data[k+1]=224*shade;pixels.data[k+2]=245*shade;
   pixels.data[k+3]=255*edge*terminator;
  }
  c.putImageData(pixels,0,0);ctx.imageSmoothingQuality="high";
  ctx.drawImage(disc,x-r,y-r,r*2,r*2);
 }
 // An illustrative altitude projection, not a measured camera direction.
 // Both bodies use the SAME vertical mapping within each artwork. Their
 // heights therefore agree only when their actual calculated altitudes do.
 function projectedY(scene,altitude){
  const horizon=scene==="welcome"?.515:.255;
  const span=scene==="welcome"?.430:.190;
  return Math.max(.045,Math.min(horizon+.018,horizon-span*Math.sin(altitude*Math.PI/180)));
 }
 function bodyPositions(scene,state){
  const home=scene==="welcome";
  const sun={x:home?.761:.115,y:projectedY(scene,state.sunAltitude)};
  const moon={x:home?.80:.235,y:projectedY(scene,state.moonAltitude)};
  // Near-full Moon and Sun can both be above the local horizon at opposing
  // directions. A fictional single view mustn't imply they are adjacent.
  const separation=Math.min(state.phaseAngle,360-state.phaseAngle);
  const showMoon=state.moonAbove&&(!state.sunAbove||separation<115);
  return {sun,moon,showMoon,horizon:home?.515:.255};
 }
 function drawSolarDisc(ctx,x,y,r,state,horizon){
  if(!state.sunAbove)return;
  const low=Math.max(0,1-Math.max(0,state.sunAltitude)/16);
  // Solar upper limb rises/sets at the projected horizon. Source art
  // remains fixed; only the small disk is clipped by the sky boundary.
  ctx.save();ctx.beginPath();ctx.rect(0,0,ctx.canvas.width,horizon);ctx.clip();
  const halo=ctx.createRadialGradient(x,y,r*.45,x,y,r*(2.8+low*1.3));
  halo.addColorStop(0,"rgba(255,211,114,"+(.51+low*.19)+")");
  halo.addColorStop(.45,"rgba(255,177,83,"+(.16+low*.16)+")");
  halo.addColorStop(1,"rgba(255,217,152,0)");
  ctx.fillStyle=halo;ctx.fillRect(x-r*5,y-r*5,r*10,r*10);
  const disk=ctx.createRadialGradient(x-r*.18,y-r*.18,r*.06,x,y,r);
  disk.addColorStop(0,"#fff6cb");disk.addColorStop(.60,low>.60?"#ffc45b":"#ffe497");disk.addColorStop(1,low>.60?"#f69736":"#f9c75b");
  ctx.fillStyle=disk;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.restore();
 }
 function layoutMoon(record,element){
  const source=record.activeAarti?record.aartiImage:record.quietImage?.naturalWidth?record.quietImage:record.image||record.textureImage,canvas=record.phaseCanvas;
  if(!canvas||!source?.naturalWidth)return;
  const box=element.getBoundingClientRect();
  let w=element.clientWidth,h=element.clientHeight,x=0,y=0;
  if(record.image){
   const art=record.image.getBoundingClientRect();w=art.width;h=art.height;
   x=art.left-box.left-element.clientLeft;y=art.top-box.top-element.clientTop;
  }else{
   const scale=Math.min(w/620,h/413);x=(w-620*scale)/2;y=(h-413*scale)/2;w=620*scale;h=413*scale;
  }
  if(!w||!h)return;
  for(const [k,val] of Object.entries({x,y,w,h}))canvas.style.setProperty("--moon-"+k,val.toFixed(2)+"px");
  const scale=Math.min(1.4,720/w,500/h),cw=Math.max(1,Math.round(w*scale)),ch=Math.max(1,Math.round(h*scale));
  const key=cw+"x"+ch+":"+(record.phase?.key||"pending");
  if(record.phaseDrawn===key)return;
  canvas.width=cw;canvas.height=ch;record.phaseDrawn=key;
  const state=record.phase?.sky;
  const artState=state;
  if(record.gradeCanvas&&!state){record.gradeCanvas.hidden=true;element.removeAttribute("data-sky-no-glow");}
  if(record.gradeCanvas&&state){
   const gc=record.gradeCanvas;for(const [k,val] of Object.entries({x,y,w,h}))gc.style.setProperty("--moon-"+k,val.toFixed(2)+"px");
   const fullDetail=record.scene==="welcome"&&w>=1000&&(navigator.hardwareConcurrency||8)>4&&!navigator.connection?.saveData&&!/^(slow-)?[23]g$/.test(navigator.connection?.effectiveType||"");
   const ss=Math.min(1.2,(fullDetail?1672:780)/w,(fullDetail?941:520)/h),gw=Math.max(1,Math.round(w*ss)),gh=Math.max(1,Math.round(h*ss));
   if(gc.width!==gw||gc.height!==gh){gc.width=gw;gc.height=gh;}
   if(!record.gradeTexture&&!record.gradeAttempted){record.gradeAttempted=true;record.gradeTexture=buildSceneTexture(gc,source,record.activeAarti?"aarti-static":record.quietImage?.naturalWidth?"matched-quiet-static":record.scene+"-static",record.activeAarti?record.quietImage:null,record.activityImage,record.pujaImage);}
   gc.hidden=!(record.gradeTexture?.draw(0,artState)||false);
   if(!gc.hidden)record.lastGradeState=artState;
   element.toggleAttribute("data-sky-no-glow",state.reflectionKeep<.45);
  }
  const ctx=canvas.getContext("2d",{alpha:true});
  // Remove the painted crescent using nearby original blue sky pixels, softly
  // feathered; the original asset file and other artwork pixels stay intact.
  if(record.scene==="panchang"){
  const patch=document.createElement("canvas");patch.width=patch.height=64;
  const pc=patch.getContext("2d",{alpha:true});pc.imageSmoothingQuality="high";
  const centerX=.235,centerY=.163,rx=.026,ry=.040,sw=source.naturalWidth,sh=source.naturalHeight;
  pc.drawImage(source,(centerX-rx)*sw,(centerY-ry)*sh,rx*2*sw,ry*2*sh,0,0,64,64);
  // Inpaint the tiny crescent using its actual surrounding sky on each row,
  // rather than copying a darker patch from elsewhere in the painting.
  const pixels=pc.getImageData(0,0,64,64),original=new Uint8ClampedArray(pixels.data);
  for(let j=0;j<64;j++)for(let i=0;i<64;i++){
   const k=(j*64+i)*4,left=(j*64+2)*4,right=(j*64+61)*4,f=i/63;
   for(let c=0;c<3;c++){
    const local=original[left+c]*(1-f)+original[right+c]*f;
    pixels.data[k+c]=local*(state?.grade?.[c]||1)*(state?.cloudGrade?.[c]||1);
   }
  }
  pc.putImageData(pixels,0,0);
  pc.globalCompositeOperation="destination-in";
  const feather=pc.createRadialGradient(32,32,14,32,32,32);feather.addColorStop(0,"#000");feather.addColorStop(.48,"#000");feather.addColorStop(1,"transparent");
  pc.fillStyle=feather;pc.fillRect(0,0,64,64);
  ctx.imageSmoothingQuality="high";ctx.drawImage(patch,(centerX-rx)*cw,(centerY-ry)*ch,rx*2*cw,ry*2*ch);
  }
  // Both celestial bodies use actual calculated altitude, not a stock
  // fixed location; the fictional scene is not a compass/azimuth map.
  if(state){
   const pos=bodyPositions(record.scene,state);
   // On GPU-unavailable fallback the painted Home sun remains; don't
   // draw a second disk on the original illustration.
   if(record.scene!=="welcome"||!record.gradeCanvas?.hidden)
    drawSolarDisc(ctx,pos.sun.x*cw,pos.sun.y*ch,cw*.0125,state,pos.horizon*ch);
   if(pos.showMoon){
    ctx.save();ctx.beginPath();ctx.rect(0,0,cw,pos.horizon*ch);ctx.clip();
    drawLunarDisc(ctx,pos.moon.x*cw,pos.moon.y*ch,cw*.0135,record.phase);ctx.restore();
   }
   record.phaseLabel.dataset.sunProjectedY=String(pos.sun.y);
   record.phaseLabel.dataset.moonProjectedY=String(pos.moon.y);
   record.phaseLabel.dataset.sunInScene=String(state.sunAbove&&pos.sun.y<=pos.horizon+.018);
   record.phaseLabel.dataset.moonInScene=String(pos.showMoon&&record.phase.fraction>=.005);
  }
  canvas.hidden=false;
 }
 function dissolveArtwork(record,element){
  // A brief real-source dissolve during the two evening illustration changes.
  // Celestial canvas remains independent and above both versions; no second
  // sun/moon or moving architecture. Static/reduced/low-power users switch
  // instantly. A missed graphics capability simply leaves the original art.
  const old=record.gradeCanvas;
  if(!allowed()||!record.visible||!old||old.hidden||!record.lastGradeState||!old.animate)return;
  if(!record.gradeTexture?.draw(0,record.lastGradeState))return;
  record.dissolve?.remove();
  const snapshot=document.createElement("canvas");
  snapshot.width=old.width;snapshot.height=old.height;
  const ctx=snapshot.getContext("2d");
  if(!ctx)return;
  ctx.drawImage(old,0,0);
  snapshot.style.cssText="position:absolute;pointer-events:none;z-index:1;inset:var(--moon-y) auto auto var(--moon-x);width:var(--moon-w);height:var(--moon-h)";
  for(const name of ["x","y","w","h"])snapshot.style.setProperty("--moon-"+name,old.style.getPropertyValue("--moon-"+name));
  snapshot.setAttribute("aria-hidden","true");
  element.append(snapshot);record.dissolve=snapshot;
  // Short enough not to present two separate shrine compositions as a
  // persistent double image, slow enough to avoid an abrupt artwork pop.
  const motion=snapshot.animate([{opacity:1},{opacity:0}],{duration:1200,easing:"ease-in-out",fill:"forwards"});
  motion.finished.then(()=>snapshot.remove(),()=>snapshot.remove());
 }
 function selectAarti(record,element,sky){
  if(record.scene!=="welcome")return;
  const mins=sky?.localMins;
  const enabled=Number.isFinite(mins)&&!data.matches&&!navigator.connection?.saveData&&!/^(slow-)?2g$/.test(navigator.connection?.effectiveType||"");
  const audience=enabled&&mins>=1080&&mins<1275;
  const ceremony=enabled&&mins>=1140&&mins<1260;
  const progress=mins<1140?Math.max(0,Math.min(1,(mins-1080)/60)):mins<1260?1:Math.max(0,1-(mins-1260)/15);
  if(audience&&!record.aartiImage&&phaseBase){
   const img=new Image();record.aartiImage=img;
   img.onload=()=>{if(record.phase?.sky&&element.isConnected){selectAarti(record,element,record.phase.sky);if(record.phase.sky.ritualActive&&!record.phaseLabel.textContent.includes("Evening Aarti illustration"))record.phaseLabel.textContent+=" Evening Aarti illustration (not a live ceremony or schedule).";layoutMoon(record,element);schedule();}};
   img.onerror=()=>{record.aartiFailed=true;};
   const compact=element.clientWidth*Math.min(2,devicePixelRatio||1)<=960;
   img.src=new URL("../images/royal-home/evening-aarti"+(compact?"-960":"")+".webp",phaseBase).href;
  }
  const active=Boolean(audience&&record.quietImage?.naturalWidth&&record.aartiImage?.naturalWidth&&!record.aartiFailed);
  const ritual=Boolean(active&&ceremony);
  if(sky){sky.ritualActive=ritual;sky.gatherProgress=active?progress:0;}
  // At exactly 21 the ritual itself ceases; no old ritual snapshot is
  // retained. Only gathered audience remains, then gradually disperses.
  if(record.ritualActive===false&&ritual)dissolveArtwork(record,element);
  record.ritualActive=ritual;
  element.toggleAttribute("data-evening-aarti",ritual);
  record.phaseLabel.dataset.eveningAarti=String(ritual);
  record.phaseLabel.dataset.gathering=String(active&&!ritual&&mins<1140);
  record.phaseLabel.dataset.gatherProgress=String(active?progress:0);
  if(record.activeAarti===active)return;
  if(record.activeAarti!==undefined)dissolveArtwork(record,element);
  record.activeAarti=active;
  record.gradeTexture?.dispose();record.riverTexture?.dispose();
  record.gradeTexture=null;record.riverTexture=null;
  record.gradeAttempted=false;record.riverAttempted=false;record.phaseDrawn=null;
 }
 function selectActivities(record,element,sky,instant){
  if(record.scene!=="welcome")return;
  const local=new Intl.DateTimeFormat("en-GB",{timeZone:sky.timezone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(instant);
  const [hour,minute]=local.split(":").map(Number),mins=hour*60+minute;
  sky.localMins=mins;
  const enabled=!data.matches&&!navigator.connection?.saveData&&!/^(slow-)?2g$/.test(navigator.connection?.effectiveType||"");
  sky.bathers=enabled&&mins>=300&&mins<780;
  sky.boats=enabled&&mins>=420&&mins<1260;
  sky.puja=enabled&&mins>=300&&mins<1125;
  if((sky.bathers||sky.boats)&&!record.activityImage&&phaseBase){
   const im=new Image();record.activityImage=im;
   im.onload=()=>{if(!element.isConnected)return;record.gradeTexture?.dispose();record.riverTexture?.dispose();record.gradeTexture=null;record.riverTexture=null;record.gradeAttempted=false;record.riverAttempted=false;record.phaseDrawn=null;schedule();};
   im.onerror=()=>{record.activityFailed=true;if(record.phase?.sky){record.phase.sky.bathers=false;record.phase.sky.boats=false;record.phaseLabel.dataset.bathers="false";record.phaseLabel.dataset.roamingBoats="false";if(!record.phase.sky.puja)record.phaseLabel.textContent=record.phaseLabel.textContent.replace(" Timed illustrative activity, not live attendance.","");record.phaseDrawn=null;schedule();}};
   const compact=element.clientWidth*Math.min(2,devicePixelRatio||1)<=960;
   im.src=new URL("../images/royal-home/ghat-activities"+(compact?"-960":"")+".webp",phaseBase).href;
  }
  if(sky.puja&&!record.pujaImage&&phaseBase){
   const im=new Image();record.pujaImage=im;
   im.onload=()=>{if(!element.isConnected)return;record.gradeTexture?.dispose();record.riverTexture?.dispose();record.gradeTexture=null;record.riverTexture=null;record.gradeAttempted=false;record.riverAttempted=false;record.phaseDrawn=null;schedule();};
   im.onerror=()=>{record.pujaFailed=true;if(record.phase?.sky){record.phase.sky.puja=false;record.phaseLabel.dataset.puja="false";record.phaseDrawn=null;schedule();}};
   const compact=element.clientWidth*Math.min(2,devicePixelRatio||1)<=960;
   im.src=new URL("../images/royal-home/ghat-puja"+(compact?"-960":"")+".webp",phaseBase).href;
  }
  if(record.activityFailed){sky.bathers=false;sky.boats=false;}
  if(record.pujaFailed)sky.puja=false;
  if(record.activityState&&record.activityState!==[sky.bathers,sky.boats,sky.puja].join("|")&&!(record.ritualActive&&mins>=1260))dissolveArtwork(record,element);
  record.activityState=[sky.bathers,sky.boats,sky.puja].join("|");
  record.phaseLabel.dataset.bathers=String(sky.bathers);
  record.phaseLabel.dataset.roamingBoats=String(sky.boats);
  record.phaseLabel.dataset.puja=String(sky.puja);
 }
 function sceneGrade(state,scene){
  const smooth01=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)};
  const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
  let grade;
  if(scene==="welcome"){
   grade=mix([.36,.47,.69],[1.,1.,1.],state.daylight);
   grade=mix(grade,[1.03,1.04,1.07],state.highDay);
  }else{
   // The observatory was painted at evening. Keep its bronze shading stable;
   // daytime adds only restrained diffuse light, not a fabricated blue sky.
   grade=mix([.86,.92,1.02],[1,1,1],state.daylight);
   grade=mix(grade,[1.16,1.16,1.11],state.highDay);
  }
  const moonGlow=state.moonAbove?state.phaseFraction*Math.max(0,Math.sin(state.moonAltitude*Math.PI/180)):0;
  let cloudGrade;
  if(scene==="welcome")cloudGrade=mix([1.+.025*moonGlow,1.+.05*moonGlow,1.+.12*moonGlow],[.98,1.02,1.08],state.highDay);
  else cloudGrade=mix([1.+.025*moonGlow,1.+.05*moonGlow,1.+.10*moonGlow],[1.12,1.14,1.17],state.highDay);
  // Always remove the baked horizon sun before the calculated projection.
  // Near the real horizon, retain its original water reflection; the
  // warm streak progressively diminishes as the Sun climbs, then vanishes.
  const reflectionKeep=state.sunAbove?Math.exp(-Math.max(0,state.sunAltitude)/12):0;
  const moonVisible=bodyPositions(scene,state).showMoon;
  const moonGlint=scene==="welcome"&&moonVisible&&!state.sunAbove?state.phaseFraction*Math.max(0,Math.sin(state.moonAltitude*Math.PI/180))*.68:0;
  const solarGlint=scene==="welcome"&&state.sunAbove?.14+.34*reflectionKeep:0;
  return {...state,grade,cloudGrade,suppressSun:1,reflectionKeep,moonGlint,solarGlint};
 }
 function ensureQuiet(record,element){
  if(record.scene!=="welcome"||record.quietImage||!phaseBase)return;
  {
   const existing=record.image;const isQuiet=existing&&/\/quiet-ghat(?:-960)?\.webp(?:$|\?)/.test(existing.currentSrc||existing.src);
   const img=isQuiet?existing:new Image();record.quietImage=img;
   const ready=()=>{if(!element.isConnected)return;record.gradeTexture?.dispose();record.riverTexture?.dispose();record.gradeTexture=null;record.riverTexture=null;record.gradeAttempted=false;record.riverAttempted=false;record.phaseDrawn=null;if(record.phase?.sky)selectAarti(record,element,record.phase.sky);schedule();};
   if(isQuiet){if(img.naturalWidth)ready();else img.addEventListener("load",ready,{once:true});return;}
   img.onload=ready;
   const compact=element.clientWidth*Math.min(2,devicePixelRatio||1)<=960;
   img.src=new URL("../images/royal-home/quiet-ghat"+(compact?"-960":"")+".webp",phaseBase).href;
  }
 }
 async function refreshMoon(record,element){
  if(!record.phaseCanvas||!record.visible||document.hidden||element.closest("[hidden]"))return;
  ensureQuiet(record,element);
  layoutMoon(record,element);
  const now=new Date();
  const requestKey="current|"+Math.floor(now.getTime()/60000);
  if(record.phaseRequestKey===requestKey)return;
  record.phaseRequestKey=requestKey;
  try{
   const [skyEngine,dates]=await phaseEngine();
   const where=skyEngine.getSiteLocation();const instant=now;
   const sky=sceneGrade(skyEngine.getLocalSkyState(instant,where),record.scene);
   const angle=sky.phaseAngle,fraction=sky.phaseFraction;
   if(record.phaseRequestKey!==requestKey||!element.isConnected)return;
   record.phase={angle,fraction,key:requestKey,sky};
   selectActivities(record,element,sky,instant);
   selectAarti(record,element,sky);
   const label=phaseName(angle,fraction);
   const at=new Intl.DateTimeFormat("en-IN",{timeZone:where.timezone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(instant);
   const ts=at;
   const local=sky.locationName+(sky.defaultLocation?" (site default)":"");
   const positions=bodyPositions(record.scene,sky);
   const moonStatus=sky.moonAbove?(!positions.showMoon?"Moon above horizon (outside illustrated Sun view)":"Moon above horizon"):"Moon below horizon";
   record.phaseLabel.textContent=sky.name+" · "+local+" · "+ts+" · "+label+" "+(fraction*100).toFixed(1)+"% · "+moonStatus+". Calculated, not live sky.";
   const missing=["sunrise","sunset","moonrise","moonset"].filter(event=>!sky.daily[event]);
   if(missing.length)record.phaseLabel.textContent+=" No "+missing.join("/")+" event found for this local date.";
   record.phaseLabel.title="Illustrative vertical projection of calculated solar and lunar altitude, rise/set and phase. Not an azimuth map, weather or local visibility report."
   record.phaseLabel.dataset.moonPhase=label;record.phaseLabel.dataset.moonFraction=String(fraction);
   record.phaseLabel.dataset.moonInstant=instant.toISOString();record.phaseLabel.dataset.skyState=sky.name;record.phaseLabel.dataset.moonAbove=String(sky.moonAbove);
   record.phaseLabel.dataset.sunAltitude=String(sky.sunAltitude);record.phaseLabel.dataset.moonAltitude=String(sky.moonAltitude);
   for(const event of ["sunrise","sunset","moonrise","moonset"])record.phaseLabel.dataset[event]=sky.daily[event]?.toISOString()||"none";
   if(sky.ritualActive)record.phaseLabel.textContent+=" Evening Aarti illustration (19:00–21:00 local; not a live ceremony).";
   else if(record.phaseLabel.dataset.gathering==="true")record.phaseLabel.textContent+=" Illustrative evening congregation gathering.";
   if(sky.bathers||sky.boats||sky.puja)record.phaseLabel.textContent+=" Timed illustrative activity, not live attendance.";
   layoutMoon(record,element);
   if(record.gradeCanvas?.hidden)record.phaseLabel.textContent+=" Original illustration (graphics relighting unavailable).";
  }catch{
   if(record.phaseRequestKey!==requestKey)return;
   record.phase=null;record.phaseDrawn=null;selectAarti(record,element,null);
   record.phaseLabel.textContent="Calculated sky unavailable · original illustrative artwork, not local visibility.";
   layoutMoon(record,element);
  }
 }
 function refreshAllMoons(){for(const [element,record] of records)if(record.phaseCanvas)refreshMoon(record,element);}

 function sync(){
  frame=0;
  for(const [element,record] of records){
   const {image,layer}=record;
   if(!element.isConnected){record.riverTexture?.dispose();record.gradeTexture?.dispose();visible.unobserve(element);resize.unobserve(element);if(image)resize.unobserve(image);records.delete(element);continue}
   if(record.phaseCanvas)refreshMoon(record,element);
   const enabled=allowed()&&record.visible&&!element.closest("[hidden]")&&(!image||image.naturalWidth);
   if(!enabled){layer.removeAttribute("data-running");record.start=null;continue}
   const box=element.getBoundingClientRect();
   let w=element.clientWidth,h=element.clientHeight,x=0,y=0;
   if(image){
    const art=image.getBoundingClientRect();
    w=art.width;h=art.height;x=art.left-box.left-element.clientLeft;y=art.top-box.top-element.clientTop;
   }else{
    // Existing rail artwork is a contained 620 × 413 image (all 3 variants).
    const fitted=Math.min(w/620,h/413);
    x=(w-620*fitted)/2;y=(h-413*fitted)/2;w=620*fitted;h=413*fitted;
   }
   if(!w||!h||!element.getClientRects().length){layer.removeAttribute("data-running");record.start=null;continue}
   for(const [key,value] of Object.entries({x,y,w,h}))layer.style.setProperty("--hero-"+key,value.toFixed(2)+"px");
   layer.toggleAttribute("data-gentle",root.hasAttribute("data-gentle-motion")||
    (navigator.hardwareConcurrency||8)<=2 || navigator.connection?.effectiveType==="3g");
   const scale=Math.min(1.35,800/w,650/h),cw=Math.max(1,Math.round(w*scale)),ch=Math.max(1,Math.round(h*scale));
   if(record.canvas.width!==cw||record.canvas.height!==ch){record.canvas.width=cw;record.canvas.height=ch;}
   if(record.riverCanvas){
    const detail=record.scene==="welcome"&&w>=1000&&(navigator.hardwareConcurrency||8)>4&&!navigator.connection?.saveData&&!/^(slow-)?[23]g$/.test(navigator.connection?.effectiveType||"");
    const rs=Math.min(1,(detail?960:640)/w,(detail?540:370)/h),rw=Math.max(1,Math.round(w*rs)),rh=Math.max(1,Math.round(h*rs));
    if(record.riverCanvas.width!==rw||record.riverCanvas.height!==rh){record.riverCanvas.width=rw;record.riverCanvas.height=rh;}
   }
   if(layer.getClientRects().length)layer.setAttribute("data-running","");
   else {layer.removeAttribute("data-running");record.start=null;}
  }
  if(skyTimer&&![...records.values()].some(r=>r.phaseCanvas)){clearTimeout(skyTimer);skyTimer=null;}
  refreshAnimation();
  // End of sync.
 }
 function register(element,scene,image){
  if(!element||records.has(element)||element.closest("#darshan")||(image&&!image.matches("img")))return;
  element.dataset.heroLight=scene;
  const layer=document.createElement("span");layer.className="hdc-hero-light";
  layer.setAttribute("aria-hidden","true");layer.append(document.createElement("i"),document.createElement("i"));
  const canvas=document.createElement("canvas");canvas.className="hdc-scene-motion-canvas";
  const riverCanvas=document.createElement("canvas");
  if(riverCanvas){riverCanvas.className="hdc-river-texture-canvas";riverCanvas.hidden=true;layer.append(riverCanvas);}
  layer.append(canvas);element.append(layer);
  const record={image,layer,scene,canvas,riverCanvas,ctx:canvas.getContext("2d",{alpha:true}),visible:false,start:null};
  if(!image&&["panchang","find","library"].includes(scene)){
   // Reuse the exact contained, same-origin artwork already displayed on the gateway.
   const url=getComputedStyle(element).backgroundImage.match(/url\(["']?([^"')]+)["']?\)/)?.[1];
   if(url){const parsed=new URL(url,location.href);if(parsed.origin===location.origin&&parsed.pathname.endsWith("/assets/images/sanctuary-review/"+({panchang:"orbit",find:"lens",library:"scriptures"})[scene]+".webp")){
    record.textureImage=new Image();record.textureImage.src=parsed.href;record.textureImage.addEventListener("load",schedule,{once:true});
   }}
  }
  if(scene==="panchang"||scene==="welcome"){
   const gradeCanvas=document.createElement("canvas");gradeCanvas.className="hdc-sky-grade-canvas";gradeCanvas.hidden=true;gradeCanvas.setAttribute("aria-hidden","true");element.prepend(gradeCanvas);
   const phaseCanvas=document.createElement("canvas");phaseCanvas.className="hdc-moon-phase-canvas";
   phaseCanvas.hidden=true;phaseCanvas.setAttribute("aria-hidden","true");element.append(phaseCanvas);
   const phaseLabel=document.createElement("p");phaseLabel.className="hdc-moon-phase-note";phaseLabel.setAttribute("role","status");
   phaseLabel.textContent="Calculating lunar phase · illustrative sky, not local visibility.";
   const copy=element.closest(".ghat-home-frame")?.querySelector(".ghat-home-copy")||element.closest(".dhc-ghat-welcome")?.querySelector(".dhc-ghat-welcome-copy")||element.closest(".gallery")?.querySelector(".gal-copy")||element.closest(".sc-room-rail")?.querySelector(".sc-rail-content");
   copy?.append(phaseLabel);Object.assign(record,{phaseCanvas,phaseLabel,gradeCanvas});
   scheduleSkyTick();
  }
  records.set(element,record);
  resize.observe(element);if(image){resize.observe(image);image.addEventListener("load",schedule,{once:true});}
  visible.observe(element);
 }
 function mount(){
  // This release is authorized only for the Home and direct Welcome art.
  for(const selector of ["#welcome .ghat-home-frame figure",".dhc-ghat-welcome figure"]){
   const element=document.querySelector(selector),image=element?.querySelector("img");
   if(image)register(element,"welcome",image);
  }
  schedule();
 }
 function stopIfIneligible(){
  if(!allowed()){
   for(const record of records.values()){record.layer.removeAttribute("data-running");record.start=null;record.dissolve?.remove();if(record.scene==="welcome"&&(data.matches||navigator.connection?.saveData))record.phaseRequestKey=null;}
   if(motionFrame){cancelAnimationFrame(motionFrame);motionFrame=0;}
  }
  schedule();
 }
 new MutationObserver(()=>{stopIfIneligible();mount();}).observe(root,{attributes:true,attributeFilter:["class","data-still","data-clear","data-reading-focus","data-room-active","data-gentle-motion"]});
 addEventListener("hashchange",mount);
 addEventListener("abp:panchang-settings-change",()=>{for(const record of records.values())record.phaseRequestKey=null;refreshAllMoons()});
 setTimeout(refreshAllMoons,800);
 addEventListener("resize",schedule,{passive:true});
 addEventListener("pageshow",mount);
 addEventListener("pagehide",()=>{for(const record of records.values())record.layer.removeAttribute("data-running")});
 for(const q of [reduce,forced,data])q.addEventListener("change",stopIfIneligible);
 navigator.connection?.addEventListener("change",stopIfIneligible);
 document.addEventListener("visibilitychange",()=>{stopIfIneligible();refreshAllMoons();});
 if(typeof document$!=="undefined")document$.subscribe(mount);
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount,{once:true});else mount();
})();
