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
 const staticOnly=()=>data.matches||forced.matches||navigator.connection?.saveData||/^(slow-)?2g$/.test(navigator.connection?.effectiveType||"");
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
 function buildSceneTexture(canvas,img,scene,quietImg=null,activityImg=null,pujaImg=null,noonImg=null){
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
   uniform vec3 colorGrade; uniform float suppressSun,reflectionKeep; uniform vec3 cloudGrade; uniform float dayNeutral,nightSky;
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
    // Daylight chromatic adaptation preserves the source cloud luminance
    // and detail, rather than leaving a sunset-orange sky at high Sun.
    float skyLuma=dot(rgb,vec3(.2126,.7152,.0722));
    float sunsetWarmth=smoothstep(.025,.28,rgb.r-rgb.b)*smoothstep(.14,.43,skyLuma);
    vec3 diffuseSky=min(vec3(1.),skyLuma*vec3(1.02,1.00,1.015));
    rgb=mix(rgb,diffuseSky,dayNeutral*skyMask*sunsetWarmth*.83);
    // At astronomical night, cloud detail stays but baked solar colour does not.
    rgb=mix(rgb,skyLuma*vec3(.72,.82,1.),nightSky*skyMask*sunsetWarmth*.98);
    vec3 graded=rgb*colorGrade*mix(vec3(1.),cloudGrade,skyMask);
    // Keep the real warm temple lamps legible at night without invented lights.
    float lamp=(1.-smoothstep(.13,.25,x))*smoothstep(.76,.89,y)*smoothstep(.08,.30,rgb.r-rgb.b)*smoothstep(.25,.75,rgb.r);
    return mix(graded,rgb,lamp*.77);
   }
  `;
  // Independent atmospheric phase across the complete visible open sky,
  // not the previous central rectangle. The conservative shared silhouette
  // follows the tree canopy, temple spires and receding skyline of all
  // three registered source paintings. Source AND destination are masked.
  // Sun/moon are rendered separately; the original architecture stays pinned.
  const homeCloudMotion=`
   uniform float cloudPhase;
   float homeCloudMask(vec2 p){
    float x=p.x;
    float canopy=.135*(1.-smoothstep(.520,.562,x))-.020*smoothstep(.562,.585,x);
    float skyline=.270+.050*smoothstep(.445,.495,x)
                       +.025*smoothstep(.510,.555,x)
                       +.037*smoothstep(.560,.610,x)
                       +.035*smoothstep(.620,.670,x)
                       +.037*smoothstep(.680,.750,x)
                       +.032*smoothstep(.770,.880,x);
    return smoothstep(.422,.460,x)*(1.-smoothstep(.985,1.,x))
         *smoothstep(canopy,canopy+.022,p.y)*(1.-smoothstep(skyline-.023,skyline,p.y));
   }
   vec3 homeCloudSample(vec2 uv){
    vec2 p=vec2(uv.x,1.-uv.y);
    // Near high clouds glide faster than the distant horizon cloud band.
    // A single phase keeps the full sky coherent; no independently moving
    // rectangles, no hard velocity discontinuity at a zone boundary.
    float perspective=mix(1.20,.75,smoothstep(.15,.49,p.y));
    // Smoothly shorten displacement within the image margin instead of
    // clamping a travelling cloud at the right edge of the artwork.
    float margin=smoothstep(.003,.065,min(p.x-.422,1.-p.x));
    float drift=(.028*sin(cloudPhase)+.004*sin(cloudPhase*2.+p.y*8.))*perspective*margin;
    vec2 sourcePoint=vec2(clamp(p.x+drift,.001,.999),p.y);
    return vec3(sourcePoint.x,1.-sourcePoint.y,homeCloudMask(p)*homeCloudMask(sourcePoint));
   }`;
  const riverSource=`
   precision mediump float;
   varying vec2 uv; uniform sampler2D surface; uniform float phase;
   ${homeColor}
   ${homeCloudMotion}
   float registeredRiverMask(vec2 p){
    float farBank=mix(.690,.515,smoothstep(.555,.605,p.y));
    float shore=farBank+max(0.,p.y-.605)*.83;
    return smoothstep(.558,.584,p.y)*smoothstep(shore,shore+.026,p.x)
         *smoothstep(.035,.065,length(vec2(p.x-.854,(p.y-.594)*.65)))
         *(1.-smoothstep(.988,1.,p.x));
   }
   void main(){
    float x=uv.x,y=1.-uv.y;
    /* Both destination and sampled water must remain inside the original
       shoreline registration; a shifted sample cannot import a dry step. */
    float mask=registeredRiverMask(vec2(x,y));
    float depth=smoothstep(.608,1.,y);
    /* Analytic, continuously interpolated displacement at every fragment.
       Integer harmonic phases make the eight-second cycle seamless. */
    float dx=(.006+.010*depth)*sin(y*68.-phase*3.)
            +(.002+.003*depth)*sin(y*122.+x*8.-phase*5.)
            +.0025*sin(x*11.+y*29.+phase*2.);
    float dy=(.0013+.0014*depth)*sin(y*58.+x*16.-phase*3.);
    float scaleWave=mix(.22,1.,smoothstep(.558,.635,y))*smoothstep(.001,.045,1.-x);
    vec2 riverUV=clamp(vec2(x+dx*scaleWave,uv.y+dy*scaleWave),.001,.999);
    mask*=registeredRiverMask(vec2(riverUV.x,1.-riverUV.y));
    vec3 river=homePixel(riverUV);
    vec3 cloud=homeCloudSample(uv);
    float skyMask=cloud.z;
    vec3 sky=homePixel(cloud.xy);
    float total=max(mask,skyMask);
    gl_FragColor=vec4(mix(river,sky,step(mask,skyMask)),total*.98);
   }
  `;
  // The approved evening illustration has its own shoreline and lamp positions.
  // Only existing water pixels and small actual flame tips move; neither
  // architecture, priests, visitors nor the boat move.
  const aartiColor=`
    uniform vec3 colorGrade; uniform float reflectionKeep; uniform float dayNeutral,nightSky; uniform vec3 cloudGrade; uniform sampler2D quietSurface; uniform float ritualOverlay,ritualActive,gatherProgress; uniform sampler2D activitySurface; uniform float bathersVisible,boatsVisible,activityPhase; uniform sampler2D pujaSurface; uniform float pujaVisible; uniform sampler2D noonSurface; uniform float noonReady;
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
      float arrival=smoothstep(stage,stage+.17,gatherProgress)*audience;
      float blend=ritualActive>.5?max(ritual,reflection):arrival;
      if(blend<=0.)return texture2D(quietSurface,p).rgb;
      if(blend>=1.)return texture2D(surface,p).rgb;
      return mix(texture2D(quietSurface,p).rgb,texture2D(surface,p).rgb,blend);
    }
    // Activity source is a registered independent layer, never a second
    // scene. A slow boat+reflection/wake patch follows an isolated trajectory;
    // surrounding water and the old distant boat remain unchanged.
    // The same registered water boundary must also guard displaced SOURCE
    // pixels. This prevents shore and stationary boat pixels bleeding into
    // ripples, without altering the artwork or deep-water displacement.
    float registeredMatchedWaterMask(vec2 p,float shoreStart,float boatGuard){
      // Extend the moving water up to the distant waterline while
      // following the bank; the original foreground shoreline is unchanged.
      float farBank=mix(.690,shoreStart,smoothstep(.555,.605,p.y));
      float shore=mix(farBank,.81,smoothstep(.61,1.,p.y));
      return smoothstep(.558,.584,p.y)*smoothstep(shore,shore+.035,p.x)
          *smoothstep(boatGuard,.065,length(vec2(p.x-.854,(p.y-.594)*.65)))
          *(1.-smoothstep(.988,1.,p.x));
    }
    float activityMask(vec2 p,vec2 center,vec2 size){
      return 1.-smoothstep(.72,1.18,length((p-center)/size));
    }
    float noonWeight(){return noonReady*smoothstep(.20,.80,dayNeutral)*(1.-ritualActive)*(1.-gatherProgress);}
    vec3 activityLight(vec3 rgb,vec2 at){
      float w=noonWeight();
      if(w<=0.)return rgb*colorGrade;
      vec2 uv=vec2(at.x,1.-at.y);
      vec3 old=ritualOverlay>.5?texture2D(quietSurface,uv).rgb:texture2D(surface,uv).rgb;
      vec3 day=texture2D(noonSurface,uv).rgb;
      // Lighting transfer on original foreground pixels, not a replacement person.
      vec3 factor=clamp((day+.10)/(old+.10),vec3(.45),vec3(2.00));
      return mix(rgb*colorGrade,clamp(rgb*factor,0.,1.),w);
    }
    float dipField(vec2 p,vec2 center,vec2 size,float offset,float cycle){
      // A local waterline-pinned dip: upper body lowers while the actual
      // reflected water and submerged body stay anchored. No full-scene bob.
      float m=activityMask(p,center,size);
      float pin=1.-smoothstep(center.y+size.y*.35,center.y+size.y*.92,p.y);
      float dip=.5-.5*cos(activityPhase*3.+cycle);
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
        float theta=.24*sin(activityPhase*5.);
        mat2 inv=mat2(cos(theta),-sin(theta),sin(theta),cos(theta));
        vec2 moved=pivot+(inv*q)/vec2(1.,.563);
        float oar=activityMask(at,vec2(.926,.716),vec2(.020,.022))*smoothstep(.001,.009,length(q));
        at=mix(at,moved,oar);
      }
      vec2 sourceUV=vec2(at.x,1.-at.y);
      vec3 rgb=texture2D(activitySurface,sourceUV).rgb;
      // Separate the actual painted boat, passengers, oar and wake from
      // the registered quiet source. Translating the whole elliptical
      // water patch carries baked reflections and produces a visible halo.
      vec3 quietRaw=ritualOverlay>.5?texture2D(quietSurface,sourceUV).rgb:texture2D(surface,sourceUV).rgb;
      float subject=smoothstep(.025,.115,length(rgb-quietRaw));
      a*=subject;
      if(a<=0.)return vec4(0.);
      // The small middle boat crosses a painted sunset streak on its source
      // photograph. Do not carry that detached bright solar reflection
      // along with the boat when the computed Sun has climbed or set.
      // Mask in source coordinates, not the moving boat's destination.
      float reflectionMask=(1.-smoothstep(.011,.035,abs(at.x-.761)))
          *smoothstep(.581,.606,at.y)*(1.-reflectionKeep);
      float paintedHot=smoothstep(.25,.52,rgb.r-rgb.b)
          *smoothstep(.56,.83,rgb.r);
      float replaceReflection=reflectionMask*paintedHot;
      if(replaceReflection>0.){
        // Use actual adjacent unlit water in the same source layer.
        // Dark hull, people, oar, and wake are outside the bright-pixel mask.
        vec3 adjacent=texture2D(activitySurface,vec2(.800+(at.x-.761)*.16,1.-at.y)).rgb;
        rgb=mix(rgb,adjacent,replaceReflection*.96);
      }
      float daylight=noonWeight();
      vec3 lit=rgb*colorGrade;
      if(daylight>0.){
        vec2 sampleUV=vec2(at.x,1.-at.y);
        vec3 day=texture2D(noonSurface,sampleUV).rgb;
        vec3 old=quietRaw;
        float baseLum=dot(old,vec3(.2126,.7152,.0722)), lum=dot(rgb,vec3(.2126,.7152,.0722)), dayLum=dot(day,vec3(.2126,.7152,.0722));
        // Preserve dark hull and wakes, but do not drag coloured dusk reflections with a boat.
        float hull=max(1.-smoothstep(.24,.46,lum),smoothstep(.045,.17,length(rgb-old)));
        float gain=clamp((dayLum+.10)/(baseLum+.10),.60,1.60);
        vec3 boat=rgb*gain;vec3 water=day+vec3(clamp((lum-baseLum)*.55,-.22,.18)); hull*=(1.-replaceReflection)*(1.-smoothstep(center.y+.006,center.y+size.y*.78,at.y));
        lit=mix(lit,clamp(mix(water,boat,hull),0.,1.),daylight);
      }
      return vec4(lit,a);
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
    float offeringGesture(float cycle){
      // A short lifting gesture, a quiet pause, and a slow return.
      float progress=fract(activityPhase*3./6.2831853+cycle);
      return smoothstep(.13,.34,progress)*(1.-smoothstep(.62,.87,progress));
    }
    vec2 seatedLean(vec2 p,vec2 hip,vec2 center,vec2 radius,float phaseOffset){
      // Local head/upper torso inclination, zero at the pinned hips and
      // outside the painted person. A fraction of a degree: no moving step.
      float m=activityMask(p,center,radius)*(1.-smoothstep(hip.y-.021,hip.y,p.y));
      if(m<=0.)return vec2(0.);
      float gesture=.022*sin(activityPhase*3.+phaseOffset)+.032*offeringGesture(phaseOffset*.15915494);
      vec2 scale=vec2(1.,.563),q=(p-hip)*scale;
      mat2 inv=mat2(cos(gesture),-sin(gesture),sin(gesture),cos(gesture));
      return ((inv*q-q)/scale)*m;
    }
    vec4 pujaLayer(vec2 uv){
      vec2 p=vec2(uv.x,1.-uv.y);float m=pujaMask(p);if(m<=0.)return vec4(0.);
      // Devotees are independently timed, rather than moving in unison.
      vec3 a=offeringArm(p,vec2(.166,.644),vec2(.199,.651),.28*offeringGesture(.04),.012);
      vec3 b=offeringArm(p,vec2(.182,.493),vec2(.201,.470),.23*offeringGesture(.31),.012);
      vec3 c=offeringArm(p,vec2(.290,.458),vec2(.306,.441),.20*offeringGesture(.57),.009);
      vec3 d=offeringArm(p,vec2(.345,.555),vec2(.366,.561),.25*offeringGesture(.78),.010);d.z*=1.-ritualActive;
      vec3 best=a;if(b.z>best.z)best=b;if(c.z>best.z)best=c;if(d.z>best.z)best=d;
      vec2 at=mix(p,best.xy,best.z);
      vec2 lean=seatedLean(p,vec2(.165,.687),vec2(.165,.626),vec2(.023,.055),.32)
                +seatedLean(p,vec2(.244,.674),vec2(.244,.607),vec2(.022,.048),1.79)
                +seatedLean(p,vec2(.278,.693),vec2(.278,.620),vec2(.023,.049),3.19)
                +seatedLean(p,vec2(.169,.538),vec2(.169,.491),vec2(.019,.037),4.53)
                +seatedLean(p,vec2(.223,.546),vec2(.223,.495),vec2(.019,.036),5.41);
      if(length(lean)>.00001){
        vec2 here=vec2(p.x,1.-p.y);
        vec3 authored=texture2D(pujaSurface,here).rgb;
        vec3 quiet=ritualOverlay>.5?texture2D(quietSurface,here).rgb:texture2D(surface,here).rgb;
        // Never drag dry steps/architecture under a moving body.
        float body=smoothstep(.035,.14,length(authored-quiet));
        at+=lean*body*(1.-best.z);
      }
      vec3 rgb=texture2D(pujaSurface,vec2(at.x,1.-at.y)).rgb;
      float glow=max(activityMask(p,vec2(.208,.689),vec2(.014,.020)),
           (1.-ritualActive)*activityMask(p,vec2(.378,.570),vec2(.011,.018)));
      float hot=smoothstep(.35,.70,rgb.r)*smoothstep(.11,.38,rgb.r-rgb.b);
      vec3 light=rgb*(1.+glow*hot*(.10+.28*(.5+.5*sin(activityPhase*17.+p.y*70.))));
      return vec4(mix(activityLight(light,at),light,glow*hot*.85),m);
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
        if(m>0.)result=vec4(activityLight(texture2D(activitySurface,vec2(at.x,1.-at.y)).rgb,at),m);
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
      float m=1.-smoothstep(.008,.025,length(vec2(x-.762,(y-.469)*.563)));
      if(m>0.)rgb=mix(rgb,matchedRaw(vec2(clamp(x-.035,.001,.999),p.y)),m);
      // The ceremony's amber lamps remain warm; restrain only the sunset
      // streak, which is independent of the foreground lamp reflections.
      float refl=(1.-smoothstep(.018,.066,abs(x-.761)))*smoothstep(.558,.588,y)*(1.-reflectionKeep);
      if(refl>0.)rgb=mix(rgb,matchedRaw(vec2(.925+(x-.761)*.12,p.y)),refl*.98);
      float skyMask=smoothstep(.50,.64,x)*(1.-smoothstep(.46,.54,y));
      // Daylight chromatic adaptation preserves the source cloud luminance
      // and detail, rather than leaving a sunset-orange sky at high Sun.
      float skyLuma=dot(rgb,vec3(.2126,.7152,.0722));
      float sunsetWarmth=smoothstep(.025,.28,rgb.r-rgb.b)*smoothstep(.14,.43,skyLuma);
      vec3 diffuseSky=min(vec3(1.),skyLuma*vec3(1.02,1.00,1.015));
      rgb=mix(rgb,diffuseSky,dayNeutral*skyMask*sunsetWarmth*.83);
    // At astronomical night, cloud detail stays but baked solar colour does not.
    rgb=mix(rgb,skyLuma*vec3(.72,.82,1.),nightSky*skyMask*sunsetWarmth*.98);
      float lamp=smoothstep(.22,.6,rgb.r-rgb.b)*smoothstep(.5,.9,rgb.r);
      float distantDay=dayNeutral*smoothstep(.30,.49,x)*(1.-smoothstep(.48,.64,y));
      vec3 previous=mix(rgb*colorGrade*mix(vec3(1.),cloudGrade,skyMask),rgb,lamp*.92*(1.-skyMask)*(1.-.25*distantDay));
      float weight=noonWeight();
      return weight>0.?mix(previous,texture2D(noonSurface,p).rgb,weight):previous;
    }`;
  const aartiStatic=`precision mediump float; varying vec2 uv; uniform sampler2D surface;
    ${aartiColor} void main(){vec4 a=activityLayer(uv);gl_FragColor=vec4(mix(aartiBase(uv),a.rgb,a.a),1.);}`;
  const matchedQuietMotion=`precision mediump float; varying vec2 uv; uniform sampler2D surface; uniform float phase;
    ${aartiColor}
     ${homeCloudMotion}
    void main(){
      float x=uv.x,y=1.-uv.y;
      float mask=registeredMatchedWaterMask(vec2(x,y),.57,.035);
      float depth=smoothstep(.61,1.,y);
      float dx=(.006+.010*depth)*sin(y*68.-phase*3.)+(.002+.003*depth)*sin(y*122.+x*8.-phase*5.);
      float dy=(.0013+.0014*depth)*sin(y*58.+x*16.-phase*3.);
      // Daylight refinement from the actual already-graded river texture.
      // Only the open-water region beyond the baked solar-reflection band
      // participates. No added glow, no new sample or asset, no moving shore.
      float daylightRipples=smoothstep(.30,.85,dayNeutral)*mask
          *smoothstep(.818,.861,x)*(1.-smoothstep(.97,.995,x))
          *smoothstep(.654,.710,y);
      // A shorter, perspective-compressed travelling component ripples only
      // the water texture; its integer harmonics close the existing loop.
      // Keep the established long wave and activity masks untouched.
      float micro=sin(y*(170.-38.*depth)+x*24.-phase*7.)
          *.65+sin(y*(239.-51.*depth)-x*17.+phase*9.)*.35;
      float du=daylightRipples*micro*(.0008+.0014*depth);
      float scaleWave=mix(.22,1.,smoothstep(.558,.635,y))*smoothstep(.001,.045,1.-x);
      vec2 riverUV=clamp(vec2(x+(dx+du)*scaleWave,uv.y+(dy-du*.18)*scaleWave),.001,.999);
      mask*=registeredMatchedWaterMask(vec2(riverUV.x,1.-riverUV.y),.57,.035);
      vec3 river=aartiBase(riverUV);
      // Moderate only existing source luminance, preserving hue and dark
      // troughs. Never synthesize an independent white or gold glint.
      float localLuma=dot(river,vec3(.2126,.7152,.0722));
      float sourceHighlight=smoothstep(.26,.68,localLuma);
      river*=1.+daylightRipples*sourceHighlight*micro*.065;
      vec3 cloud=homeCloudSample(uv);
       float skyMask=cloud.z;
       vec3 sky=aartiBase(cloud.xy);
      vec4 act=activityLayer(uv);float cover=activityCover(uv);
      vec3 moving=mix(river,sky,step(mask,skyMask));
      // A tiny source-registered canopy breeze. The branch attachment near
      // the upper edge remains pinned; no temple roof or sky horizon enters
      // the mask. Only daylight quiet scenes use this extra texture sample.
      float foliage=smoothstep(.352,.375,x)*(1.-smoothstep(.525,.548,x))
          *(1.-smoothstep(.082,.112,y))*smoothstep(.002,.018,y)
          *smoothstep(.08,.48,dayNeutral);
      if(foliage>0.){
        float tip=smoothstep(.012,.105,y);
        vec2 breeze=vec2(.0027*sin(phase*2.+x*18.)+.0012*sin(phase*3.+y*34.),
                         .0015*sin(phase*2.+x*23.))*tip;
        moving=aartiBase(clamp(uv+breeze,.001,.999));
      }
      float movement=max(max(mask,skyMask),foliage);
      if(cover>0.||act.a>0.)moving=mix(aartiBase(uv),moving,movement);
      gl_FragColor=vec4(mix(moving,act.rgb,act.a),max(movement,max(cover,act.a)));
    }`;
  const aartiMotion=`precision mediump float; varying vec2 uv; uniform sampler2D surface; uniform float phase;
    ${aartiColor}
     ${homeCloudMotion}
    float nearLamp(vec2 p,vec2 loc,float r){return 1.-smoothstep(r*.4,r,length((p-loc)*vec2(1.,.563)));}
    // Smooth, periodic advected value noise. The y cells repeat after one
    // independent activity clock, so billows travel up rather than pulsing
    // in place at the loop boundary. No opaque particle circles or slabs.
    float smokeHash(vec2 p){p=mod(p,vec2(31.,24.));return fract(sin(dot(p,vec2(12.9898,4.1414)))*431.37);}
    float smokeNoise(vec2 p){
      vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(smokeHash(i),smokeHash(i+vec2(1.,0.)),f.x),mix(smokeHash(i+vec2(0.,1.)),smokeHash(i+vec2(1.,1.)),f.x),f.y);
    }
    float aartiPlume(vec2 p,vec2 lamp,float len,float width,float seed){
      float h=(lamp.y-p.y)/len;
      if(h<=.015||h>=1.12)return 0.;
      float advance=activityPhase/6.2831853*24.;
      float sway=.012*h+width*.34*sin(activityPhase*2.+h*6.+seed);
      float spread=width*mix(.18,1.20,smoothstep(0.,1.,h));
      float u=(p.x-lamp.x-sway)/spread;
      if(abs(u)>=2.)return 0.;
      float edge=exp(-2.4*u*u)*smoothstep(.015,.18,h)*(1.-smoothstep(.57,1.12,h));
      float billow=.62*smokeNoise(vec2(u*1.8+seed,h*4.2-advance))+.38*smokeNoise(vec2(u*3.7+seed*1.8,h*8.4-advance*2.));
      return edge*(.25+.75*smoothstep(.20,.85,billow));
    }
    vec4 applyAartiSmoke(vec4 underneath,vec2 p){
      if(ritualActive<.5)return underneath;
      // Only corridors above the actual four painted brass lamp groups.
      // Smoke is translucent atmospheric light; humans/stone are not warped.
      float amount=max(max(aartiPlume(p,vec2(.397,.430),.125,.027,.7),aartiPlume(p,vec2(.468,.480),.100,.020,4.2)),
                       max(aartiPlume(p,vec2(.502,.507),.088,.016,9.1),aartiPlume(p,vec2(.551,.536),.072,.013,15.5)));
      float smoke=.24*amount;
      if(smoke<=.0001)return underneath;
      vec3 tint=mix(vec3(.59,.64,.70),vec3(.74,.67,.55),smoothstep(.39,.54,p.y)*.55);
      float alpha=smoke+underneath.a*(1.-smoke);
      return vec4((tint*smoke+underneath.rgb*underneath.a*(1.-smoke))/max(alpha,.0001),alpha);
    }
    // Small, coordinated ritual arcs: source-registered actual forearms,
    // hands and lamps pivot together around the painted elbow. The bodies,
    // visitors and architecture never enter the displacement field.
    vec3 arm(vec2 p,vec2 elbow,vec2 hand,vec2 lamp,vec2 size,float angle){
      vec2 scale=vec2(1.,.563), q=(p-elbow)*scale, a=(hand-elbow)*scale;
      float armDist=length(q-a*clamp(dot(q,a)/max(dot(a,a),.000001),0.,1.));
      float upper=1.-smoothstep(.008,.019,armDist);
      mat2 inverse=mat2(cos(angle),-sin(angle),sin(angle),cos(angle));
      vec2 mapped=elbow+(inverse*q)/scale;
      // Both the original and the displaced lamp footprint must be replaced.
      // A destination-only feather otherwise leaves a second baked flame.
      float fixture=1.-smoothstep(1.02,1.58,min(length((p-lamp)/size),length((mapped-lamp)/size)));
      float mask=max(fixture,upper*smoothstep(.001,.013,length(q)));
      return vec3(mapped,mask);
    }
    void main(){
      float x=uv.x,y=1.-uv.y;
      // Preserve the little boat and its shadow in both sample footprints.
      float mask=registeredMatchedWaterMask(vec2(x,y),.60,.032);
      float depth=smoothstep(.61,1.,y);
      float dx=(.006+.010*depth)*sin(y*68.-phase*3.)+(.002+.003*depth)*sin(y*122.+x*8.-phase*5.);
      float dy=(.0013+.0014*depth)*sin(y*58.+x*16.-phase*3.);
      float scaleWave=mix(.22,1.,smoothstep(.558,.635,y))*smoothstep(.001,.045,1.-x);
    vec2 riverUV=clamp(vec2(x+dx*scaleWave,uv.y+dy*scaleWave),.001,.999);
      mask*=registeredMatchedWaterMask(vec2(riverUV.x,1.-riverUV.y),.60,.032);
      vec3 river=aartiBase(riverUV);
      vec2 p=vec2(x,y);
      float swing=.17*sin(phase)*ritualActive;
      vec3 arm0=arm(p,vec2(.363,.514),vec2(.385,.501),vec2(.397,.458),vec2(.023,.043),swing);
      vec3 arm1=arm(p,vec2(.444,.544),vec2(.459,.529),vec2(.467,.502),vec2(.018,.035),swing*.94);
      vec3 arm2=arm(p,vec2(.486,.560),vec2(.495,.547),vec2(.502,.532),vec2(.014,.030),swing*.84);
      vec3 arm3=arm(p,vec2(.517,.575),vec2(.526,.560),vec2(.548,.550),vec2(.013,.025),swing*.70);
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
      vec3 rgb=aartiBase(vec2(movingP.x,1.-movingP.y)),fire=rgb*(1.+lamp*.38);
      float flame=lamp*smoothstep(.28,.65,rgb.r)*smoothstep(.15,.38,rgb.r-rgb.b);
      float moving=max(flame,swingMap.z);
      vec4 act=activityLayer(uv);float cover=activityCover(uv);
      vec3 scene=mix(fire,river,step(moving,mask));
       vec3 cloud=homeCloudSample(uv);
       if(cloud.z>0.)scene=aartiBase(cloud.xy);
       float movement=max(max(mask,moving),cloud.z);
       if(cover>0.||act.a>0.)scene=mix(aartiBase(uv),scene,movement);
       gl_FragColor=vec4(mix(scene,act.rgb,act.a),max(movement,max(cover,act.a)));
       gl_FragColor=applyAartiSmoke(gl_FragColor,p);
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
  let noonTexture=null;
  if(noonImg?.naturalWidth && gl.getUniformLocation(program,"noonReady")){
   noonTexture=gl.createTexture();gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,noonTexture);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   try{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,noonImg);if(gl.getError()!==gl.NO_ERROR)throw Error("noon texture");gl.uniform1i(gl.getUniformLocation(program,"noonSurface"),4);gl.uniform1f(gl.getUniformLocation(program,"noonReady"),1);}catch{gl.deleteTexture(noonTexture);noonTexture=null;}
   gl.activeTexture(gl.TEXTURE0);
  }
  const puja=gl.getUniformLocation(program,"pujaVisible"),actualRitual=gl.getUniformLocation(program,"ritualActive"),gather=gl.getUniformLocation(program,"gatherProgress");
  const activityTime=gl.getUniformLocation(program,"activityPhase"),bath=gl.getUniformLocation(program,"bathersVisible"),boats=gl.getUniformLocation(program,"boatsVisible");
  const cloudPhase=gl.getUniformLocation(program,"cloudPhase");
  const phase=gl.getUniformLocation(program,"phase"),colorGrade=gl.getUniformLocation(program,"colorGrade"),suppressSun=gl.getUniformLocation(program,"suppressSun"),reflectionKeep=gl.getUniformLocation(program,"reflectionKeep"),cloudGrade=gl.getUniformLocation(program,"cloudGrade"),dayNeutral=gl.getUniformLocation(program,"dayNeutral"),nightSky=gl.getUniformLocation(program,"nightSky");gl.clearColor(0,0,0,0);
  return {
   noonReady:!!noonTexture,
   draw(t,state){if(gl.isContextLost())return false;gl.useProgram(program);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);if(quietTexture){gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,quietTexture);}if(activityTexture){gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,activityTexture);}if(pujaTexture){gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,pujaTexture);}if(noonTexture){gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,noonTexture);}gl.activeTexture(gl.TEXTURE0);gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT);
    if(actualRitual)gl.uniform1f(actualRitual,state?.ritualActive?1:0);if(gather)gl.uniform1f(gather,state?.gatherProgress||0);
    if(puja)gl.uniform1f(puja,pujaTexture&&state?.puja?1:0);if(activityTime)gl.uniform1f(activityTime,(t%24)*tau/24);if(bath)gl.uniform1f(bath,activityTexture&&state?.bathers?1:0);if(boats)gl.uniform1f(boats,activityTexture&&state?.boats?1:0);
    if(cloudPhase)gl.uniform1f(cloudPhase,(t%28)*tau/28);
    if(phase)gl.uniform1f(phase,(t%8)*tau/8);if(colorGrade)gl.uniform3fv(colorGrade,state?.grade||[1,1,1]);if(suppressSun)gl.uniform1f(suppressSun,state?.suppressSun||0);if(reflectionKeep)gl.uniform1f(reflectionKeep,state?.reflectionKeep||0);if(cloudGrade)gl.uniform3fv(cloudGrade,state?.cloudGrade||[1,1,1]);if(dayNeutral)gl.uniform1f(dayNeutral,state?.highDay||0);if(nightSky)gl.uniform1f(nightSky,state?.nightSky||0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);return !gl.isContextLost()&&gl.getError()===gl.NO_ERROR;},
   dispose(){if(noonTexture)gl.deleteTexture(noonTexture);if(pujaTexture)gl.deleteTexture(pujaTexture);if(activityTexture)gl.deleteTexture(activityTexture);if(quietTexture)gl.deleteTexture(quietTexture);gl.deleteTexture(texture);gl.deleteBuffer(buffer);gl.deleteProgram(program);gl.deleteShader(vert);gl.deleteShader(frag);}
  };
 }

 // Presentation and resource ownership are separate. New image loads invalidate
 // one generation per animation frame; a staged canvas is never shown before
 // its own successful draw. The native HTML image stays the ultimate fallback.
 function invalidateScene(record,element){
  if(!element.isConnected)return;
  if(!record.sceneDirty)record.sceneGeneration=(record.sceneGeneration||0)+1;
  record.sceneDirty=true;record.phaseDrawn=null;
  // A failed or deferred image must never leave a timed ritual on screen
  // outside its declared interval. Only a compatible old frame may remain.
  for(const kind of ["grade","river"]){
   const slot=record.textureSlots?.[kind],canvas=record[kind+"Canvas"];
   if(canvas&&slot?.texture&&sceneFlags(slot.state)!==sceneFlags(record.phase?.sky))canvas.hidden=true;
  }
  schedule();
 }
 function slotState(record,kind){
  const slots=record.textureSlots??={};
  return slots[kind]??=( {texture:null,key:null,attemptKey:null,attempts:0,retryAt:0,timer:0,lost:false,detach:null,state:null});
 }
 function releaseTexture(texture,canvas){
  try{texture?.dispose();}catch{}
  // Retired canvases cannot accumulate scarce GPU contexts. Never force loss
  // on a displayed or waiting-for-restoration canvas.
  try{canvas?.getContext("webgl")?.getExtension("WEBGL_lose_context")?.loseContext();}catch{}
 }
 function clearSlot(record,kind){
  const slot=slotState(record,kind);
  if(slot.timer)clearTimeout(slot.timer);
  const hadContext=!!slot.detach;slot.timer=0;slot.detach?.();slot.detach=null;
  if(slot.texture||hadContext)releaseTexture(slot.texture,record[kind+"Canvas"]);slot.texture=null;
 }
 function sceneFlags(state){
  return [!!state?.ritualActive,!!state?.bathers,!!state?.boats,!!state?.puja].join("|");
 }
 function watchTexture(record,element,kind,canvas,slot){
  const lost=event=>{
   event.preventDefault();
   if(record[kind+"Canvas"]!==canvas)return;
   slot.lost=true;slot.texture=null;slot.key=null;record[kind+"Texture"]=null;canvas.hidden=true;
   if(kind==="grade"){if(record.phaseCanvas)record.phaseCanvas.hidden=true;if(record.riverCanvas)record.riverCanvas.hidden=true;}
   record.phaseDrawn=null;schedule();
  };
  const restored=()=>{
   if(record[kind+"Canvas"]!==canvas||!element.isConnected)return;
   slot.lost=false;slot.attemptKey=null;slot.attempts=0;slot.retryAt=0;
   invalidateScene(record,element);
  };
  canvas.addEventListener("webglcontextlost",lost);
  canvas.addEventListener("webglcontextrestored",restored);
  slot.detach=()=>{canvas.removeEventListener("webglcontextlost",lost);canvas.removeEventListener("webglcontextrestored",restored);};
 }
 function renderSceneSlot(record,kind,element,source,scene,t,state){
  const canvas=record[kind+"Canvas"],size=record[kind+"Size"];
  if(!canvas||!size||!source?.naturalWidth)return false;
  const slot=slotState(record,kind);
  if(slot.lost){canvas.hidden=true;return false;}
  const key=[record.sceneGeneration||0,size.w,size.h,scene].join(":");
  const safelyRetain=slot.texture&&sceneFlags(slot.state)===sceneFlags(state)&&!canvas.hidden;
  if(record.sceneDirty)return !!safelyRetain;
  if(slot.attemptKey!==key){slot.attemptKey=key;slot.attempts=0;slot.retryAt=0;if(slot.timer)clearTimeout(slot.timer);slot.timer=0;}
  function retry(){
   if(slot.attempts>=2||slot.timer)return;
   slot.retryAt=performance.now()+400;
   slot.timer=setTimeout(()=>{slot.timer=0;if(element.isConnected){record.phaseDrawn=null;schedule();}},400);
  }
  if(slot.key===key&&slot.texture){
   let good=false;try{good=slot.texture.draw(t,state);}catch{}
   if(good){slot.state=state?{...state}:null;canvas.hidden=false;return true;}
   canvas.hidden=true;try{slot.texture.dispose();}catch{}
   slot.texture=null;slot.key=null;record[kind+"Texture"]=null;slot.attempts=Math.max(1,slot.attempts);retry();
   if(kind==="grade"){if(record.phaseCanvas)record.phaseCanvas.hidden=true;if(record.riverCanvas)record.riverCanvas.hidden=true;record.phaseDrawn=null;}
   return false;
  }
  if(slot.attempts>=2||performance.now()<slot.retryAt){if(!safelyRetain)canvas.hidden=true;return !!safelyRetain;}
  const next=canvas.cloneNode(false);next.width=size.w;next.height=size.h;next.hidden=true;
  const generation=record.sceneGeneration||0;
  slot.attempts++;
  let texture=null,valid=false;
  try{
   texture=buildSceneTexture(next,source,scene,record.activeAarti?record.quietImage:null,record.activityImage,record.pujaImage,record.noonImage);
   valid=!!texture&&texture.draw(t,state);
  }catch{}
  if(!valid||!element.isConnected||record.sceneDirty||generation!==(record.sceneGeneration||0)){
   releaseTexture(texture,next);retry();if(!safelyRetain)canvas.hidden=true;return !!safelyRetain;
  }
  const previous=slot.texture,hadContext=!!slot.detach;slot.detach?.();slot.detach=null;
  canvas.replaceWith(next);record[kind+"Canvas"]=next;record[kind+"Texture"]=texture;
  slot.texture=texture;slot.key=key;slot.state=state?{...state}:null;
  watchTexture(record,element,kind,next,slot);
  next.hidden=false;
  if(previous||hadContext)releaseTexture(previous,canvas);
  return true;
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
 // Optional localized optical enhancement for the existing timed Aarti.
 // Each tiny alpha silhouette is derived once from actual warm source pixels.
 // No added image request, whole-scene shader, generated flame geometry or
 // human displacement. The existing 2D overlay and static guards are reused.
 const opticalPatches=[
  // The actual foreground flame tips now use the independent source-registered
  // diya renderer below. Preserve these existing wet-stone reflections.
  [.184,.938,.023,.052,.8,true],[.207,.913,.020,.041,2.2,true],[.227,.896,.017,.034,4.1,true],
  // Existing ceremonial lamp highlights, not the hands or bodies.
  [.397,.452,.018,.030,1.2,false],[.468,.498,.014,.023,2.1,false],
  [.502,.519,.011,.020,2.8,false],[.551,.548,.009,.017,3.4,false],
  // Corresponding real reflected source highlights left of the baked Sun.
  [.563,.674,.018,.052,1.2,true],[.601,.714,.017,.041,2.1,true],
  [.644,.758,.022,.049,2.8,true],[.680,.804,.021,.051,3.4,true]
 ];
 function prepareOptical(record){
  const img=record.aartiImage;if(!img?.naturalWidth||!img.naturalHeight)return [];
  if(record.opticalSource===img)return record.opticalSprites;
  record.opticalSource=img;const pieces=[];
  for(const [cx,cy,rx,ry,seed,reflection] of opticalPatches){
   const patch=document.createElement("canvas");
   // Bounded independent source silhouettes: at most 56×56 pixels each.
   patch.width=patch.height=56;
   const c=patch.getContext("2d",{willReadFrequently:true});if(!c)continue;
   const sx=(cx-rx)*img.naturalWidth,sy=(cy-ry)*img.naturalHeight;
   c.drawImage(img,sx,sy,2*rx*img.naturalWidth,2*ry*img.naturalHeight,0,0,56,56);
   const d=c.getImageData(0,0,56,56);let weight=0;
   for(let y=0;y<56;y++)for(let x=0;x<56;x++){
    const i=(y*56+x)*4,R=d.data[i],G=d.data[i+1],B=d.data[i+2],luma=.2126*R+.7152*G+.0722*B;
    const clip=v=>Math.max(0,Math.min(1,v));
    const edge=clip((1-Math.hypot((x-27.5)/27.5,(y-27.5)/27.5))/.28);
    const warm=clip((R-B-14)/65),hot=clip((luma-(reflection?64:100))/(reflection?105:85));
    const a=edge*warm*hot;
    weight+=a;
    // Amplify the existing warm light, rather than synthesizing an opaque dot.
    d.data[i]=Math.round(R+(255-R)*.72);
    d.data[i+1]=Math.round(G+(245-G)*.61);
    d.data[i+2]=Math.round(B+(208-B)*.43);
    d.data[i+3]=Math.round(255*a);
   }
   if(weight<1.5)continue;
   c.putImageData(d,0,0);pieces.push({patch,cx,cy,rx,ry,seed,reflection});
  }
  record.opticalSprites=pieces;return pieces;
 }
 function localizedOptics(record,t){
  // Never revive a baked horizon Sun or imply daytime Aarti. The existing
  // calculated and scheduled scene must actually be active.
  if(record.scene!=="welcome"||record.ritualActive!==true||!record.activeAarti||!record.riverTexture||!record.phase?.sky||record.phase.sky.sunAbove)return;
  const ctx=record.ctx,parts=prepareOptical(record);
  if(!parts.length)return;
  ctx.save();ctx.globalCompositeOperation="source-over";
  for(const {patch,cx,cy,rx,ry,seed,reflection} of parts){
   // The articulated WebGL lamps already carry their own light.
   if(!reflection&&cx>.35&&cy<.60)continue;
   const flicker=.5+.28*Math.sin(t*8.3+seed)+.15*Math.sin(t*17.6+seed*1.9)+.07*Math.sin(t*29.1+seed*.7);
   // Reflection follows the corresponding lamp intensity with slower surface
   // displacement; only its source-derived bright silhouette moves.
   const dx=reflection?.0022*Math.sin(t*5.6+seed):.0008*Math.sin(t*10.5+seed);
   const dy=reflection?.0009*Math.sin(t*4.4+seed):.0010*Math.sin(t*12.4+seed);
   ctx.globalAlpha=(reflection?.14:.20)+(reflection?.34:.55)*Math.max(0,Math.min(1,flicker));
   ctx.drawImage(patch,(cx-rx+dx)*1000,(cy-ry+dy)*1000,2*rx*1000,2*ry*1000);
  }
  ctx.restore();
 }
 // The same three real lit diya tips are registered in the approved quiet and
 // evening illustrations; the noon relighting asset depicts unlit bowls.
 // Source bounds are the flame-only tip-to-wick region, not the bowls or bank.
 const foregroundDiyaROIs=[
  [.185,.872,.903,.009,.8],[.206,.853,.881,.008,2.2],[.223,.834,.859,.007,4.1]
 ];
 const diyaClamp=v=>Math.max(0,Math.min(1,v));
 function foregroundDiyaSource(record){
  if(!allowed())return null;
  const selected=record.quietImage?.naturalWidth?record.quietImage:record.image;
  if(!selected?.complete||!selected.naturalWidth||!selected.naturalHeight)return null;
  const asset=selected.currentSrc||selected.src||"";
  let url;try{url=new URL(asset,location.href);}catch{return null;}
  if(url.origin!==location.origin)return null;
  const variant=url.pathname.match(/\/assets\/images\/royal-home\/quiet-ghat(-960)?\.webp$/);
  if(!variant)return null;
  const width=variant[1]?959:1672,height=variant[1]?540:941;
  const exact=img=>img?.complete&&img.naturalWidth===width&&img.naturalHeight===height&&(img.currentSrc||img.src)===asset;
  if(exact(selected))return {img:selected,asset,width,height};
  // Responsive HTML images expose density-adjusted natural dimensions. A
  // standalone same-URL image decodes the existing registered asset 1:1.
  const cache=record.diyaDecodes??=new Map();
  let entry=cache.get(asset);
  if(!entry){
   if(cache.size>=2)cache.delete(cache.keys().next().value);
   const img=new Image();img.decoding="async";
   entry={img,state:"pending"};cache.set(asset,entry);
   const active=()=>record.diyaDecodes===cache&&cache.get(asset)===entry&&records.get(record.layer.parentElement)===record;
   const finish=()=>{if(!active())return;entry.state=exact(img)?"ready":"failed";if(entry.state==="ready"&&allowed())schedule();};
   img.src=asset;
   if(typeof img.decode!=="function"){entry.state="failed";return null;}
   img.decode().then(finish,()=>{if(active())entry.state="failed";});
  }
  return entry.state==="ready"&&exact(entry.img)?{img:entry.img,asset,width,height}:null;
 }
 function clearForegroundDiyaSource(record){
  record.diyaDecodes?.clear();record.diyaDecodes=null;
  record.diyaSource=null;record.diyaSourceKey=null;record.diyaSprites=[];
 }
 function prepareForegroundDiyas(record){
  const decoded=foregroundDiyaSource(record);if(!decoded)return [];
  const {img,asset,width,height}=decoded;
  const sourceKey=asset+"|"+width+"x"+height;
  if(record.diyaSource===img&&record.diyaSourceKey===sourceKey)return record.diyaSprites;
  record.diyaSource=img;record.diyaSourceKey=sourceKey;const pieces=[];
  for(const [cx,top,wick,rx,seed] of foregroundDiyaROIs){
   const patch=document.createElement("canvas");patch.width=32;patch.height=48;
   const c=patch.getContext("2d",{willReadFrequently:true});if(!c)continue;
   try{
    c.drawImage(img,(cx-rx)*img.naturalWidth,top*img.naturalHeight,2*rx*img.naturalWidth,(wick-top)*img.naturalHeight,0,0,32,48);
    const pixels=c.getImageData(0,0,32,48),d=pixels.data;let weight=0,peak=0,sumR=0,sumG=0,sumB=0;
    for(let y=0;y<48;y++)for(let x=0;x<32;x++){
     const i=(y*32+x)*4,R=d[i],G=d[i+1],B=d[i+2],lum=.2126*R+.7152*G+.0722*B;
     const edge=diyaClamp((1-Math.abs((x-15.5)/15.5))/.30)*diyaClamp((1-Math.abs((y-23.5)/23.5))/.20);
     const a=edge*diyaClamp((lum-145)/95)*diyaClamp((R-B-8)/45)*diyaClamp((G-95)/65);
     peak=Math.max(peak,lum);weight+=a;sumR+=R*a;sumG+=G*a;sumB+=B*a;
     // Only the actual warm source silhouette is retained, never an invented
     // flame-shaped vector or the unlit brass bowl's surrounding pixels.
     d[i]=Math.round(R+(255-R)*.48);d[i+1]=Math.round(G+(247-G)*.38);d[i+2]=Math.round(B+(222-B)*.24);d[i+3]=Math.round(255*a);
    }
    // Exact quiet/evening assets have bright cores; the approved noon cups do
    // not. Neither a failed asset nor an unlit cup may generate a new flame.
    if(weight<80||peak<240)continue;
    c.putImageData(pixels,0,0);
    const halo=document.createElement("canvas");halo.width=halo.height=48;
    const hc=halo.getContext("2d");if(!hc)continue;
    const rgb=[sumR,sumG,sumB].map(v=>Math.round(v/weight));
    const g=hc.createRadialGradient(24,24,1,24,24,24);
    g.addColorStop(0,"rgba("+rgb.join(",")+",.6)");g.addColorStop(.46,"rgba("+rgb.join(",")+",.20)");g.addColorStop(1,"transparent");
    hc.fillStyle=g;hc.fillRect(0,0,48,48);
    pieces.push({patch,halo,cx,top,wick,rx,seed});
   }catch{} // A missing/tainted image remains its untouched static original.
  }
  record.diyaSprites=pieces;return pieces;
 }
 function foregroundDiyas(record,t){
  if(record.scene!=="welcome"||!record.ctx)return;
  // Follow the actually displayed grade, not just the requested solar time.
  // At full noon the original relit asset's bowls are unlit. If the GPU is
  // unavailable the existing quiet illustration remains visibly lit.
  const sky=record.lastGradeState||record.phase?.sky;
  const usesNoon=record.gradeTexture?.noonReady&&record.gradeCanvas&&!record.gradeCanvas.hidden;
  let strength=1;
  if(usesNoon&&sky){
   const q=diyaClamp(((sky.highDay||0)-.20)/.60);
   const noonWeight=q*q*(3-2*q)*(sky.ritualActive?0:1)*(1-(sky.gatherProgress||0));
   strength=1-diyaClamp(noonWeight);
  }
  if(strength<=.01)return;
  const pieces=prepareForegroundDiyas(record);if(!pieces.length)return;
  const ctx=record.ctx;
  for(const {patch,halo,cx,top,wick,rx,seed} of pieces){
   const h=wick-top;
   // Slow, independently phased natural flame motion, with the wick pinned.
   // Brightness and tip length breathe; the actual bowl and people remain still.
   const flicker=diyaClamp(.5+.29*Math.sin(t*8.3+seed)+.14*Math.sin(t*15.7+seed*1.9)+.07*Math.sin(t*24.1+seed*.7));
   const width=.86+.26*flicker,height=.86+.30*flicker,bend=.065*Math.sin(t*5.8+seed)+.025*Math.sin(t*13.2+seed);
   ctx.save();
   ctx.beginPath();ctx.rect((cx-rx*1.65)*1000,(top-h*.23)*1000,rx*3.30*1000,(h*1.23+.004)*1000);ctx.clip();
   // Bounded source-colour warmth, cached with the actual flame silhouette.
   ctx.globalAlpha=strength*(.10+.28*flicker);
   ctx.drawImage(halo,(cx-rx*1.65)*1000,(top-h*.17)*1000,rx*3.30*1000,(h*1.26)*1000);
   ctx.translate(cx*1000,wick*1000);ctx.transform(1,0,bend,1,0,0);ctx.scale(width,height);
   ctx.globalAlpha=strength*(.35+.60*flicker);
   ctx.drawImage(patch,-rx*1000,-h*1000,2*rx*1000,h*1000);
   ctx.restore();
  }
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
   const gradeReady=!record.gradeCanvas||!record.phase?.sky||!record.gradeCanvas.hidden;
   const moved=gradeReady&&renderSceneSlot(record,"river",layer.parentElement,source,record.activeAarti?"aarti":record.quietImage?.naturalWidth?"matched-quiet":scene,t,record.phase?.sky);
   if(!moved)record.riverCanvas.hidden=true;
   if(scene==="welcome"&&!record.activeAarti&&!record.quietImage?.naturalWidth){
    if(!record.phase?.sky||record.phase.sky.reflectionKeep>.25)water(ctx,t%8,image,moved);
   }
  }

  localizedOptics(record,t);
  foregroundDiyas(record,t);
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
 // A restrained illustrative star field in genuinely dark sky. Separate
 // from the moving cloud shader and from the calculated Sun/Moon. Reject
 // source-cloud pixels across the full possible horizontal cloud drift.
 function homeStarPoints(record,source){
  if(record.starSource===source)return record.starPoints||[];
  record.starSource=source;record.starPoints=[];
  if(!source?.naturalWidth)return record.starPoints;
  try{
   const sample=document.createElement("canvas");sample.width=192;sample.height=108;
   const c=sample.getContext("2d",{willReadFrequently:true});if(!c)return record.starPoints;
   c.drawImage(source,0,0,192,108);const px=c.getImageData(0,0,192,108).data;
   const rand=i=>{let v=Math.imul(i+1,0x9e3779b1);v=Math.imul(v^(v>>>16),0x85ebca6b);return ((v^(v>>>13))>>>0)/4294967296;};
   for(let i=0;i<78;i++){
    const x=.570+.405*rand(4*i),y=.018+.255*rand(4*i+1);
    let sky=1;
    for(const offset of [-.038,-.019,0,.019,.038]){
     const ix=Math.max(0,Math.min(191,Math.round((x+offset)*191))),iy=Math.round(y*107),k=(iy*192+ix)*4;
     // The original blue open sky is eligible, not warm/grey clouds.
     const clear=Math.max(0,Math.min(1,(px[k+2]-px[k]-15)/48));
     sky=Math.min(sky,clear);
    }
    if(sky<.32)continue;
    record.starPoints.push({x,y,opacity:sky*(.26+.62*rand(4*i+2)),size:.42+.66*Math.pow(rand(4*i+3),4)});
   }
  }catch{} // no network or replacement art if source readback is unavailable
  return record.starPoints;
 }
 function drawHomeStars(ctx,record,source,state,pos,cw,ch){
  if(record.scene!=="welcome"||record.gradeCanvas?.hidden||state.sunAbove)return 0;
  // Nautical twilight starts the fade; no stars painted in daylight.
  const f=Math.max(0,Math.min(1,(-state.sunAltitude-8)/10)),dark=f*f*(3-2*f);
  if(dark<=.001)return 0;
  const moon=state.moonAbove?state.phaseFraction*Math.max(0,Math.sin(state.moonAltitude*Math.PI/180)):0;
  let count=0;ctx.save();
  for(const star of homeStarPoints(record,source)){
   if(pos.showMoon&&Math.hypot(star.x-pos.moon.x,(star.y-pos.moon.y)*ch/cw)<.055)continue;
   const a=star.opacity*dark*(1-.55*moon);
   if(a<.09)continue;
   const r=star.size*Math.max(.7,cw/720);
   ctx.fillStyle="rgba(214,228,245,"+a.toFixed(3)+")";
   ctx.beginPath();ctx.arc(star.x*cw,star.y*ch,r,0,tau);ctx.fill();count++;
  }
  ctx.restore();return count;
 }
 function drawSolarDisc(ctx,x,y,r,state,horizon,home=false){
  if(!state.sunAbove)return;
  const low=Math.max(0,1-Math.max(0,state.sunAltitude)/16);
  const high=home?Math.max(0,Math.min(1,state.highDay||0)):0;
  const colour=(a,b,alpha=1)=>"rgba("+a.map((v,i)=>Math.round(v+(b[i]-v)*high)).join(",")+","+alpha+")";
  // Solar upper limb rises/sets at the projected horizon. Source art
  // remains fixed; only the small disk is clipped by the sky boundary.
  ctx.save();ctx.beginPath();ctx.rect(0,0,ctx.canvas.width,horizon);ctx.clip();
  const halo=ctx.createRadialGradient(x,y,r*.45,x,y,r*(2.8+low*1.3));
  halo.addColorStop(0,colour([255,211,114],[255,249,208],.51+low*.19-high*.07));
  halo.addColorStop(.45,colour([255,177,83],[255,246,209],.16+low*.16-high*.04));
  halo.addColorStop(1,colour([255,217,152],[255,242,214],0));
  ctx.fillStyle=halo;ctx.fillRect(x-r*5,y-r*5,r*10,r*10);
  const disk=ctx.createRadialGradient(x-r*.18,y-r*.18,r*.06,x,y,r);
  disk.addColorStop(0,colour([255,246,203],[255,255,251]));
  disk.addColorStop(.60,colour(low>.60?[255,196,91]:[255,228,151],[255,253,237]));
  if(high>0)disk.addColorStop(.94,colour(low>.60?[247,158,59]:[250,203,100],[255,249,211]));
  disk.addColorStop(1,colour(low>.60?[246,151,54]:[249,199,91],[255,244,189],1-high*.28));
  ctx.fillStyle=disk;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.restore();
 }
 function layoutMoon(record,element){
  const source=record.activeAarti?record.aartiImage:record.quietImage?.naturalWidth?record.quietImage:record.image||record.textureImage,canvas=record.phaseCanvas;
  if(staticOnly()){if(canvas)canvas.hidden=true;if(record.gradeCanvas)record.gradeCanvas.hidden=true;return;}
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
  if(record.sceneDirty){schedule();return;}
  const key=cw+"x"+ch+":"+(record.phase?.key||"pending")+":"+(record.sceneGeneration||0);
  if(record.phaseDrawn===key)return;
  canvas.width=cw;canvas.height=ch;record.phaseDrawn=key;
  const state=record.phase?.sky;
  const artState=state;
  if(record.gradeCanvas&&!state){record.gradeCanvas.hidden=true;element.removeAttribute("data-sky-no-glow");}
  if(record.gradeCanvas&&state){
   const gc=record.gradeCanvas;for(const [k,val] of Object.entries({x,y,w,h}))gc.style.setProperty("--moon-"+k,val.toFixed(2)+"px");
   const ss=Math.min(1.2,780/w,520/h),gw=Math.max(1,Math.round(w*ss)),gh=Math.max(1,Math.round(h*ss));
   record.gradeSize={w:gw,h:gh};
   const graded=renderSceneSlot(record,"grade",element,source,record.activeAarti?"aarti-static":record.quietImage?.naturalWidth?"matched-quiet-static":record.scene+"-static",0,artState);
   if(!graded)record.gradeCanvas.hidden=true;
   if(graded)record.lastGradeState=slotState(record,"grade").state||artState;
   const unavailable=" Original illustration (graphics relighting unavailable).";
   const label=record.phaseLabel.textContent.replace(unavailable,"");
   if(record.phaseLabel.textContent!==label+(graded?"":unavailable))record.phaseLabel.textContent=label+(graded?"":unavailable);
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
   record.phaseLabel.dataset.illustrativeStars=String(drawHomeStars(ctx,record,source,state,pos,cw,ch));
   // On GPU-unavailable fallback the painted Home sun remains; don't
   // draw a second disk on the original illustration.
   if(record.scene!=="welcome"||!record.gradeCanvas?.hidden)
    drawSolarDisc(ctx,pos.sun.x*cw,pos.sun.y*ch,cw*.0125,state,pos.horizon*ch,record.scene==="welcome");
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
   img.onload=()=>{if(record.phase?.sky&&element.isConnected){selectAarti(record,element,record.phase.sky);if(record.phase.sky.ritualActive&&!record.phaseLabel.textContent.includes("Evening Aarti illustration"))record.phaseLabel.textContent+=" Evening Aarti illustration (not a live ceremony or schedule).";schedule();}};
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
  invalidateScene(record,element);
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
   im.onload=()=>{if(!element.isConnected)return;invalidateScene(record,element);};
   im.onerror=()=>{record.activityFailed=true;if(record.phase?.sky){record.phase.sky.bathers=false;record.phase.sky.boats=false;record.phaseLabel.dataset.bathers="false";record.phaseLabel.dataset.roamingBoats="false";if(!record.phase.sky.puja)record.phaseLabel.textContent=record.phaseLabel.textContent.replace(" Timed illustrative activity, not live attendance.","");record.phaseDrawn=null;schedule();}};
   const compact=element.clientWidth*Math.min(2,devicePixelRatio||1)<=960;
   im.src=new URL("../images/royal-home/ghat-activities"+(compact?"-960":"")+".webp",phaseBase).href;
  }
  if(sky.puja&&!record.pujaImage&&phaseBase){
   const im=new Image();record.pujaImage=im;
   im.onload=()=>{if(!element.isConnected)return;invalidateScene(record,element);schedule();};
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
   grade=mix(grade,[1.07,1.15,1.20],state.highDay);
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
  return {...state,grade,cloudGrade,suppressSun:1,reflectionKeep,nightSky:scene==="welcome"?1-smooth01((state.sunAltitude+18)/11):0};
 }
 function ensureQuiet(record,element){
  if(record.scene!=="welcome"||record.quietImage||!phaseBase)return;
  {
   const existing=record.image;const isQuiet=existing&&/\/quiet-ghat(?:-960)?\.webp(?:$|\?)/.test(existing.currentSrc||existing.src);
   const img=isQuiet?existing:new Image();record.quietImage=img;
   const ready=()=>{if(!element.isConnected)return;invalidateScene(record,element);if(record.phase?.sky)selectAarti(record,element,record.phase.sky);schedule();};
   if(isQuiet){if(img.naturalWidth)ready();else img.addEventListener("load",ready,{once:true});return;}
   img.onload=ready;
   const compact=element.clientWidth*Math.min(2,devicePixelRatio||1)<=960;
   img.src=new URL("../images/royal-home/quiet-ghat"+(compact?"-960":"")+".webp",phaseBase).href;
  }
 }
 async function refreshMoon(record,element){
  if(!record.phaseCanvas||!record.visible||document.hidden||element.closest("[hidden]")||staticOnly())return;
  ensureQuiet(record,element);
  layoutMoon(record,element);
  const now=new Date();
  const requestKey="current|"+Math.floor(now.getTime()/60000);
  if(record.phaseRequestKey===requestKey)return;
  record.phaseRequestKey=requestKey;
  try{
   const [skyEngine,dates]=await phaseEngine();
   if(record.phaseRequestKey!==requestKey||!element.isConnected||staticOnly())return;
   const where=skyEngine.getSiteLocation();const instant=now;
   const sky=sceneGrade(skyEngine.getLocalSkyState(instant,where),record.scene);
   const angle=sky.phaseAngle,fraction=sky.phaseFraction;
   if(record.phaseRequestKey!==requestKey||!element.isConnected||staticOnly())return;
   record.phase={angle,fraction,key:requestKey,sky};
   if(record.scene==="welcome"&&sky.highDay>.15&&!record.noonImage&&phaseBase&&!staticOnly()&&!reduce.matches){
    const im=new Image();record.noonImage=im;
    im.onload=()=>{if(!element.isConnected)return;invalidateScene(record,element);};
    im.onerror=()=>{record.noonFailed=true;};
    const compact=element.clientWidth*Math.min(2,devicePixelRatio||1)<=960;
    im.src=new URL("../images/royal-home/noon-ghat"+(compact?"-960":"")+".webp",phaseBase).href;
   }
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
   if(!element.isConnected){clearSlot(record,"river");clearSlot(record,"grade");clearForegroundDiyaSource(record);visible.unobserve(element);resize.unobserve(element);if(image)resize.unobserve(image);records.delete(element);continue}
   record.sceneDirty=false;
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
    const rs=Math.min(1,640/w,370/h),rw=Math.max(1,Math.round(w*rs)),rh=Math.max(1,Math.round(h*rs));
    record.riverSize={w:rw,h:rh};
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
   for(const [element,record] of records){
    record.layer.removeAttribute("data-running");record.start=null;record.dissolve?.remove();
    if(staticOnly()&&record.scene==="welcome"){
     record.phaseRequestKey=null;record.phaseDrawn=null;record.phase=null;
     if(record.phaseCanvas)record.phaseCanvas.hidden=true;
     if(record.gradeCanvas)record.gradeCanvas.hidden=true;
     element.removeAttribute("data-evening-aarti");element.removeAttribute("data-sky-no-glow");
     if(record.phaseLabel){
      for(const key of Object.keys(record.phaseLabel.dataset))delete record.phaseLabel.dataset[key];
      record.phaseLabel.textContent="Original illustrative artwork · calculated illumination paused.";
     }
    }
   }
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
 addEventListener("pagehide",()=>{for(const record of records.values()){record.layer.removeAttribute("data-running");if(record.scene==="welcome")clearForegroundDiyaSource(record);}});
 for(const q of [reduce,forced,data])q.addEventListener("change",stopIfIneligible);
 navigator.connection?.addEventListener("change",stopIfIneligible);
 document.addEventListener("visibilitychange",()=>{stopIfIneligible();refreshAllMoons();});
 if(typeof document$!=="undefined")document$.subscribe(mount);
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount,{once:true});else mount();
})();
