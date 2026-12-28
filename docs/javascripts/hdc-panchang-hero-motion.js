/* Decorative, scene-specific animation. The artwork and navigation remain
   ordinary static HTML if JS, an image, or a device capability is unavailable. */
(() => {
 "use strict";
 const root=document.documentElement;
 if (!("IntersectionObserver" in window) || !("ResizeObserver" in window) || root.hasAttribute("data-panchang-hero-enhanced")) return;
 root.setAttribute("data-panchang-hero-enhanced","");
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
    uniform vec3 colorGrade; uniform float reflectionKeep; uniform float dayNeutral; uniform vec3 cloudGrade; uniform sampler2D quietSurface; uniform float ritualOverlay,ritualActive,gatherProgress; uniform sampler2D activitySurface; uniform float bathersVisible,boatsVisible,activityPhase; uniform sampler2D pujaSurface; uniform float pujaVisible;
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
    float activityMask(vec2 p,vec2 center,vec2 size){
      return 1.-smoothstep(.72,1.18,length((p-center)/size));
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
        float theta=.13*sin(activityPhase*5.);
        mat2 inv=mat2(cos(theta),-sin(theta),sin(theta),cos(theta));
        vec2 moved=pivot+(inv*q)/vec2(1.,.563);
        float oar=activityMask(at,vec2(.926,.716),vec2(.020,.022))*smoothstep(.001,.009,length(q));
        at=mix(at,moved,oar);
      }
      vec3 rgb=texture2D(activitySurface,vec2(at.x,1.-at.y)).rgb;
      return vec4(rgb*colorGrade,a);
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
      float swing=.22*sin(activityPhase*3.);
      vec3 a=offeringArm(p,vec2(.166,.644),vec2(.199,.651),swing,.012);
      vec3 b=offeringArm(p,vec2(.182,.493),vec2(.201,.470),swing*.83,.012);
      vec3 c=offeringArm(p,vec2(.290,.458),vec2(.306,.441),swing*.72,.009);
      vec3 d=offeringArm(p,vec2(.345,.555),vec2(.366,.561),swing*.91,.010);d.z*=1.-ritualActive;
      vec3 best=a;if(b.z>best.z)best=b;if(c.z>best.z)best=c;if(d.z>best.z)best=d;
      vec2 at=mix(p,best.xy,best.z);
      vec3 rgb=texture2D(pujaSurface,vec2(at.x,1.-at.y)).rgb;
      float glow=max(activityMask(p,vec2(.208,.689),vec2(.014,.020)),
           (1.-ritualActive)*activityMask(p,vec2(.378,.570),vec2(.011,.018)));
      float hot=smoothstep(.35,.70,rgb.r)*smoothstep(.11,.38,rgb.r-rgb.b);
      vec3 light=rgb*(1.+glow*hot*(.10+.28*(.5+.5*sin(activityPhase*17.+p.y*70.))));
      return vec4(mix(light*colorGrade,light,glow*hot*.85),m);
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
        if(m>0.)result=vec4(texture2D(activitySurface,vec2(at.x,1.-at.y)).rgb*colorGrade,m);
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
      float amber=max(0.,rgb.r-rgb.b)*dayNeutral*skyMask;
      rgb+=vec3(-.25,.12,.35)*amber;
      float lamp=smoothstep(.22,.6,rgb.r-rgb.b)*smoothstep(.5,.9,rgb.r);
      return mix(rgb*colorGrade*mix(vec3(1.),cloudGrade,skyMask),rgb,lamp*.92*(1.-skyMask));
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
      float dx=(.006+.010*depth)*sin(y*68.-phase*3.)+(.002+.003*depth)*sin(y*122.+x*8.-phase*5.);
      float dy=(.0013+.0014*depth)*sin(y*58.+x*16.-phase*3.);
      vec3 river=aartiBase(clamp(vec2(x+dx,uv.y+dy),.001,.999));
      float skyMask=smoothstep(.53,.63,x)*(1.-smoothstep(.32,.40,y))*smoothstep(.025,.085,y);
      vec3 sky=aartiBase(vec2(clamp(x+.010*sin(phase)+.004*sin(phase*2.+y*8.),.50,.999),uv.y));
      vec4 act=activityLayer(uv);float cover=activityCover(uv);
      vec3 moving=mix(river,sky,step(mask,skyMask));
      if(cover>0.||act.a>0.)moving=mix(aartiBase(uv),moving,max(mask,skyMask));
      gl_FragColor=vec4(mix(moving,act.rgb,act.a),max(max(mask,skyMask),max(cover,act.a)));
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
      float dx=(.006+.010*depth)*sin(y*68.-phase*3.)+(.002+.003*depth)*sin(y*122.+x*8.-phase*5.);
      float dy=(.0013+.0014*depth)*sin(y*58.+x*16.-phase*3.);
      vec3 river=aartiBase(clamp(vec2(x+dx,uv.y+dy),.001,.999));
      vec2 p=vec2(x,y);
      float swing=.34*sin(phase)*ritualActive;
      vec3 arm0=arm(p,vec2(.363,.514),vec2(.385,.501),vec2(.396,.474),vec2(.022,.048),swing);
      vec3 arm1=arm(p,vec2(.444,.544),vec2(.459,.529),vec2(.467,.511),vec2(.017,.040),swing*.94);
      vec3 arm2=arm(p,vec2(.486,.560),vec2(.495,.547),vec2(.502,.538),vec2(.014,.033),swing*.84);
      vec3 arm3=arm(p,vec2(.517,.575),vec2(.526,.560),vec2(.525,.550),vec2(.011,.025),swing*.70);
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
      if(cover>0.||act.a>0.)scene=mix(aartiBase(uv),scene,max(mask,moving));
      gl_FragColor=vec4(mix(scene,act.rgb,act.a),max(max(mask,moving),max(cover,act.a)));
    }`;
  // Relight the same stationary observatory with the source's chromatic
  // sky matte and retained cloud luminance, rather than inserting new pixels.
  // Both the still and animated layers use this identical transfer. High-day
  // is calculated solar altitude, not the interface's light/dark preference.
  const observatoryDay=`
   uniform float dayNeutral;uniform vec3 seasonSky;
   vec3 seasonalObservatorySky(vec3 rgb,float x,float y){
    float horizon=mix(.247,.372,smoothstep(.10,.23,x));
    float openSky=(1.-smoothstep(.275,.320,x))*(1.-smoothstep(horizon-.035,horizon,y));
    return rgb*mix(vec3(1.),seasonSky,openSky);
   }
   vec3 observatoryRelight(vec3 original,vec3 nightOrTwilight,float y){
    if(dayNeutral<=0.)return nightOrTwilight;
    // Source sky is blue/cobalt; bronze, stone and foreground remain their
    // original hues and receive only a gentle exposure lift. Keep edges soft.
    float blue=smoothstep(.065,.17,original.b-original.r)*smoothstep(.022,.072,original.b-original.g);
    float skyMask=blue*(1.-smoothstep(.62,.79,y));
    float luma=dot(original,vec3(.2126,.7152,.0722));
    // Retain the painted cloud texture and horizon perspective.
    vec3 sky=clamp(vec3(.43,.65,.86)+vec3(.90,.76,.53)*(luma-.17)
             +vec3(.08,.06,.025)*smoothstep(.08,.55,y),0.,1.);
    vec3 lit=pow(clamp(original,0.,1.),vec3(.74))*vec3(1.09,1.07,1.035);
    vec3 day=mix(clamp(lit,0.,1.),sky,skyMask);
    return mix(nightOrTwilight,day,dayNeutral);
   }`;
  const skySource=`
   precision mediump float;
   varying vec2 uv; uniform sampler2D surface; uniform float phase; uniform vec3 colorGrade; uniform vec3 cloudGrade;uniform float seasonCloudPhase;
   ${observatoryDay}
   void main(){
    float x=uv.x,y=1.-uv.y;
    // The crescent, architecture and bronze observatory remain untouched.
    // Restrict BOTH destination and source samples to the open sky;
    // a wandering sample must never pull a nearby bronze sphere, roof or
    // crescent into the moving region.
    float drift=.031*sin(seasonCloudPhase)+.008*sin(seasonCloudPhase*2.+y*11.);
    float dy=.0025*sin(seasonCloudPhase+y*8.);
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
    gl_FragColor=vec4(seasonalObservatorySky(observatoryRelight(rgb,rgb*colorGrade*cloudGrade,sy),x,y),mask*.94);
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
    ${observatoryDay}
    void main(){float x=uv.x,y=1.-uv.y;
     float sky=(1.-smoothstep(.275,.320,x))*(1.-smoothstep(mix(.247,.372,smoothstep(.10,.23,x))-.035,mix(.247,.372,smoothstep(.10,.23,x)),y));
     vec3 rgb=texture2D(surface,uv).rgb;
     // Correct the original painted crescent in the same source-grading pass.
     // Sample neighboring sky on the same row; no overlaid circle or second tint.
     float repair=1.-smoothstep(.68,1.,length((vec2(x,y)-vec2(.235,.163))/vec2(.030,.043)));
     vec3 local=mix(texture2D(surface,vec2(.200,uv.y)).rgb,texture2D(surface,vec2(.270,uv.y)).rgb,clamp((x-.200)/.070,0.,1.));
     rgb=mix(rgb,local,repair);
     gl_FragColor=vec4(seasonalObservatorySky(observatoryRelight(rgb,rgb*colorGrade*mix(vec3(1.),cloudGrade,sky),y),x,y),1.);}`;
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
  const seasonSky=gl.getUniformLocation(program,"seasonSky"),seasonCloudPhase=gl.getUniformLocation(program,"seasonCloudPhase");
  let cloudClock=0,cloudPrevious=null,seasonalClock=false;
  const phase=gl.getUniformLocation(program,"phase"),colorGrade=gl.getUniformLocation(program,"colorGrade"),suppressSun=gl.getUniformLocation(program,"suppressSun"),reflectionKeep=gl.getUniformLocation(program,"reflectionKeep"),cloudGrade=gl.getUniformLocation(program,"cloudGrade"),dayNeutral=gl.getUniformLocation(program,"dayNeutral");gl.clearColor(0,0,0,0);
  return {
   draw(t,state){if(gl.isContextLost())return false;gl.useProgram(program);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);if(quietTexture){gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,quietTexture);}if(activityTexture){gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,activityTexture);}if(pujaTexture){gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,pujaTexture);}gl.activeTexture(gl.TEXTURE0);gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT);
    if(actualRitual)gl.uniform1f(actualRitual,state?.ritualActive?1:0);if(gather)gl.uniform1f(gather,state?.gatherProgress||0);
    if(puja)gl.uniform1f(puja,pujaTexture&&state?.puja?1:0);if(activityTime)gl.uniform1f(activityTime,(t%24)*tau/24);if(bath)gl.uniform1f(bath,activityTexture&&state?.bathers?1:0);if(boats)gl.uniform1f(boats,activityTexture&&state?.boats?1:0);
    if(seasonSky)gl.uniform3fv(seasonSky,state?.season?.sky||[1,1,1]);
    if(seasonCloudPhase){
     const tempo=state?.season?.cloudTempo||1;
     if(tempo!==1)seasonalClock=true;
     if(cloudPrevious===null||t<cloudPrevious||!seasonalClock)cloudClock=t;
     else cloudClock=(cloudClock+(t-cloudPrevious)*tempo)%8;
     cloudPrevious=t;gl.uniform1f(seasonCloudPhase,(cloudClock%8)*tau/8);
    }
    if(phase)gl.uniform1f(phase,(t%8)*tau/8);if(colorGrade)gl.uniform3fv(colorGrade,state?.grade||[1,1,1]);if(suppressSun)gl.uniform1f(suppressSun,state?.suppressSun||0);if(reflectionKeep)gl.uniform1f(reflectionKeep,state?.reflectionKeep||0);if(cloudGrade)gl.uniform3fv(cloudGrade,state?.cloudGrade||[1,1,1]);if(dayNeutral)gl.uniform1f(dayNeutral,state?.highDay||0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);return true;},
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
 function legacyMoonCloudTexture(record){
  if(record.moonCloudTexture)return record.moonCloudTexture;
  const source=record.image||record.textureImage;
  if(!source?.naturalWidth)return null;
  const patch=document.createElement("canvas");patch.width=320;patch.height=92;
  const c=patch.getContext("2d",{willReadFrequently:true});
  // The texture comes from the observatory's existing real-looking cloud bank.
  // The native artwork itself is untouched, and no synthetic puffs are drawn.
  c.drawImage(source,.180*source.naturalWidth,.215*source.naturalHeight,.150*source.naturalWidth,.073*source.naturalHeight,0,0,320,92);
  const d=c.getImageData(0,0,320,92),smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
  for(let y=0;y<92;y++){
   const row=[];for(let x=0;x<320;x++){const i=(y*320+x)*4;row.push(.21*d.data[i]+.72*d.data[i+1]+.07*d.data[i+2]);}
   const sorted=[...row].sort((a,b)=>a-b),bg=sorted[Math.floor(sorted.length*.86)];
   for(let x=0;x<320;x++){
    const i=(y*320+x)*4,contrast=(bg-row[x]+12)/16;
    const xn=(x-159.5)/159.5,yn=(y-45.5)/45.5;
    const edge=Math.hypot(xn,yn+.13*Math.sin(x*.037)+.075*Math.sin(x*.083));
    const feather=smooth((1-edge)/.44);
    d.data[i+3]=Math.round(255*Math.min(.96,.18+.81*smooth(contrast))*feather);
   }
  }
  c.putImageData(d,0,0);record.moonCloudTexture=patch;return patch;
 }
 // A source-grade transparent cloud sprite, loaded only by the eligible
 // moving moon scene. This is illustrative cloud, not observed weather.
 function moonCloudTexture(record,sky){
  if(record.cloudSourceFailed)return legacyMoonCloudTexture(record);
  if(!record.cloudSource){
   const img=new Image();img.decoding="async";record.cloudSource=img;
   img.onerror=()=>{record.cloudSourceFailed=true;record.moonCloudTexture=null;};
   const wide=(record.phaseCanvas?.width||0)>900;
   img.src=new URL(wide?"cloud-sourcegrade-1024.webp":"cloud-sourcegrade-640.webp",phaseBase).href;
   return null;
  }
  const img=record.cloudSource;if(!img.naturalWidth)return null;
  const day=Math.round(Math.max(0,Math.min(1,sky.daylight||0))*32)/32;
  if(record.moonCloudTexture&&record.moonCloudDay===day)return record.moonCloudTexture;
  const patch=document.createElement("canvas");patch.width=img.naturalWidth;patch.height=img.naturalHeight;
  const c=patch.getContext("2d",{willReadFrequently:true});c.drawImage(img,0,0);
  const d=c.getImageData(0,0,patch.width,patch.height);
  const matte=document.createElement("canvas");matte.width=patch.width;matte.height=patch.height;
  const sc=matte.getContext("2d"),sd=sc.createImageData(patch.width,patch.height);
  // Match the cobalt night palette of the exact backdrop. Daylight
  // rejoins neutral cloud colour continuously; no celestial data altered.
  const gains=[.26+.69*day,.44+.56*day,.70+.36*day];
  for(let i=0;i<d.data.length;i+=4){
   const density=d.data[i+3]/255;
   // Ignore mathematically negligible alpha 1 residuals around source edge.
   // The compressed original alpha texture is retained unchanged.
   if(d.data[i+3]<=1){d.data[i+3]=0;continue;}
   for(let k=0;k<3;k++)d.data[i+k]=Math.min(255,d.data[i+k]*gains[k]);
   sd.data[i]=sd.data[i+1]=sd.data[i+2]=255;
   sd.data[i+3]=Math.round(255*4*density*(1-density));
  }
  c.putImageData(d,0,0);sc.putImageData(sd,0,0);
  record.moonCloudScatter=matte;record.moonCloudDay=day;
  record.moonCloudTexture=patch;return patch;
 }
 function drawMoonCloud(record,t){
  if(record.scene!=="panchang"||!record.phaseCanvas)return;
  const sky=record.phase?.sky,phase=record.phase,position=sky&&bodyPositions("panchang",sky);
  if(!position?.showMoon||phase.fraction<.005||!sky.moonAbove){
   if(record.moonCloudCanvas)record.moonCloudCanvas.hidden=true;return;
  }
  const patch=moonCloudTexture(record,sky);if(!patch)return;
  let canvas=record.moonCloudCanvas;
  if(!canvas){
   canvas=document.createElement("canvas");canvas.className="hdc-moon-phase-canvas hdc-occluding-cloud";
   canvas.setAttribute("aria-hidden","true");canvas.style.zIndex="3";
   record.phaseCanvas.parentElement.append(canvas);record.moonCloudCanvas=canvas;
  }
  const moon=record.phaseCanvas;
  for(const key of ["x","y","w","h"])canvas.style.setProperty("--moon-"+key,moon.style.getPropertyValue("--moon-"+key));
  if(canvas.width!==moon.width||canvas.height!==moon.height){canvas.width=moon.width;canvas.height=moon.height}
  const ctx=canvas.getContext("2d"),w=canvas.width,h=canvas.height;
  ctx.clearRect(0,0,w,h);
  const u=((t+10.2)%14)/14,visibility=Math.sin(Math.PI*u)**1.3;
  const pw=w*.225,ph=h*.095,mx=w*position.moon.x,my=h*position.moon.y;
  const x=mx-pw*.5+(u-.5)*pw*2.6,y=my-ph*.65+Math.sin(t*.22)*h*.006;
  const layer=record.cloudLightLayer||(record.cloudLightLayer=document.createElement("canvas"));
  const lw=Math.ceil(pw),lh=Math.ceil(ph);if(layer.width!==lw||layer.height!==lh){layer.width=lw;layer.height=lh;}
  const c=layer.getContext("2d");c.clearRect(0,0,lw,lh);c.globalCompositeOperation="source-over";c.globalAlpha=1;
  c.drawImage(patch,0,0,lw,lh);
  // Actual moonshine scatters through thinner textured cloud areas.
  // Source-atop confines cool highlights to cloud pixels only. Thick cloud
  // still occludes the phase disk rather than presenting a bright opaque glow.
  const r=w*.0135,localX=mx-x,localY=my-y;
  const glow=c.createRadialGradient(localX,localY,r*.25,localX,localY,r*2.8);
  glow.addColorStop(0,"rgba(226,238,255,"+(.22*phase.fraction)+")");
  glow.addColorStop(.45,"rgba(196,220,247,"+(.34*phase.fraction)+")");
  glow.addColorStop(1,"rgba(182,213,245,0)");
  if(record.moonCloudScatter){
   const sl=record.cloudScatterLayer||(record.cloudScatterLayer=document.createElement("canvas"));
   if(sl.width!==lw||sl.height!==lh){sl.width=lw;sl.height=lh;}
   const s=sl.getContext("2d");s.clearRect(0,0,lw,lh);s.globalCompositeOperation="source-over";
   s.drawImage(record.moonCloudScatter,0,0,lw,lh);s.globalCompositeOperation="source-in";
   s.fillStyle=glow;s.fillRect(0,0,lw,lh);s.globalCompositeOperation="source-over";
   c.globalCompositeOperation="source-atop";c.drawImage(sl,0,0);c.globalCompositeOperation="source-over";
  }else{
   // Original approved source cloud remains available if the optional
   // sprite request fails, preserving offline fallback.
   c.globalCompositeOperation="source-atop";c.fillStyle=glow;c.fillRect(0,0,lw,lh);c.globalCompositeOperation="source-over";
  }
  ctx.save();
  const emergence=Math.max(0,Math.min(1,sky.moonAltitude/5));
  ctx.globalAlpha=.97*visibility*emergence*emergence*(3-2*emergence);ctx.drawImage(layer,x,y,pw,ph);ctx.restore();canvas.hidden=false;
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
   if(scene==="panchang")drawMoonCloud(record,t);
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
  if(skyTimer)return;const delay=60000-Date.now()%60000+20;
  skyTimer=setTimeout(()=>{skyTimer=null;watchPanchang();refreshAllMoons();if([...records.values()].some(r=>r.phaseCanvas))scheduleSkyTick();},delay);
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
  const horizon=scene==="welcome"?.515:.43;
  const span=scene==="welcome"?.430:.410;
  return Math.max(.045,Math.min(horizon+.018,horizon-span*Math.sin(altitude*Math.PI/180)));
 }
 function bodyPositions(scene,state){
  const home=scene==="welcome";
  const sun={x:home?.761:.31,y:projectedY(scene,state.sunAltitude)};
  const moon={x:home?.80:.235,y:projectedY(scene,state.moonAltitude)};
  // Near-full Moon and Sun can both be above the local horizon at opposing
  // directions. A fictional single view mustn't imply they are adjacent.
  const separation=Math.min(state.phaseAngle,360-state.phaseAngle);
  const showMoon=state.moonAbove&&(!state.sunAbove||separation<115);
  return {sun,moon,showMoon,horizon:home?.515:.43};
 }
 function drawSolarDisc(ctx,x,y,r,state,horizon){
  if(!state.sunAbove)return;
  const low=Math.max(0,1-Math.max(0,state.sunAltitude)/16);
  // Solar upper limb rises/sets at the projected horizon. Source art
  // remains fixed; only the small disk is clipped by the sky boundary.
  ctx.save();
  if(horizon/ctx.canvas.height<.47){
   const emergence=Math.max(0,Math.min(1,(state.sunAltitude+.5)/3));
   ctx.globalAlpha=emergence*emergence*(3-2*emergence);
  }else{ctx.beginPath();ctx.rect(0,0,ctx.canvas.width,horizon);ctx.clip();}
  const halo=ctx.createRadialGradient(x,y,r*.45,x,y,r*(2.8+low*1.3));
  halo.addColorStop(0,"rgba(255,211,114,"+(.51+low*.19)+")");
  halo.addColorStop(.45,"rgba(255,177,83,"+(.16+low*.16)+")");
  halo.addColorStop(1,"rgba(255,217,152,0)");
  ctx.fillStyle=halo;ctx.fillRect(x-r*5,y-r*5,r*10,r*10);
  const disk=ctx.createRadialGradient(x-r*.18,y-r*.18,r*.06,x,y,r);
  disk.addColorStop(0,"#fff6cb");disk.addColorStop(.60,low>.60?"#ffc45b":"#ffe497");disk.addColorStop(1,low>.60?"#f69736":"#f9c75b");
  ctx.fillStyle=disk;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.restore();
 }
 // The WebGL scene may be unavailable on restricted GPU or older phones.
 // In that case still provide a genuine calculated daytime appearance once
 // per sky update, not an animation-frame pixel loop. Night stays untouched.
 function paintObservatoryDay(canvas,source,state){
  if(!(state.highDay>0)||!source?.naturalWidth)return false;
  const ctx=canvas.getContext("2d",{alpha:false});if(!ctx)return false;
  const w=canvas.width,h=canvas.height;if(!w||!h)return false;
  try{
   ctx.drawImage(source,0,0,w,h);
   const pixels=ctx.getImageData(0,0,w,h),d=pixels.data,weight=state.highDay;
   const smooth=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
   const clamp=v=>Math.max(0,Math.min(1,v));
   // Precompute the exposure curve for each byte rather than three pow calls per pixel.
   const lift=Array.from({length:256},(_,i)=>Math.pow(i/255,.74));
   for(let y=0;y<h;y++){
    const yn=(y+.5)/h,vertical=1-smooth(.62,.79,yn),horizon=smooth(.08,.55,yn);
    for(let x=0;x<w;x++){
     const k=(y*w+x)*4,ri=d[k],gi=d[k+1],bi=d[k+2],r=ri/255,g=gi/255,b=bi/255;
     const mask=smooth(.065,.17,b-r)*smooth(.022,.072,b-g)*vertical;
     const luma=.2126*r+.7152*g+.0722*b-.17;
     const rd=clamp(lift[ri]*1.09)*(1-mask)+clamp(.43+.90*luma+.08*horizon)*mask;
     const gd=clamp(lift[gi]*1.07)*(1-mask)+clamp(.65+.76*luma+.06*horizon)*mask;
     const bd=clamp(lift[bi]*1.035)*(1-mask)+clamp(.86+.53*luma+.025*horizon)*mask;
     d[k]=ri*(1-weight)+255*rd*weight;d[k+1]=gi*(1-weight)+255*gd*weight;d[k+2]=bi*(1-weight)+255*bd*weight;
    }
   }
   ctx.putImageData(pixels,0,0);return true;
  }catch{return false;}
 }
 function layoutMoon(record,element){
  const source=record.activeAarti?record.aartiImage:record.quietImage?.naturalWidth?record.quietImage:record.image||record.textureImage,canvas=record.phaseCanvas;
  if(!canvas||!source?.naturalWidth||!record.cleanReady||!record.phase){if(canvas)canvas.hidden=true;return;}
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
  const scale=Math.min(1.4,(innerWidth>=1100?1536:780)/w,(innerWidth>=1100?1024:520)/h),cw=Math.max(1,Math.round(w*scale)),ch=Math.max(1,Math.round(h*scale));
  const key=cw+"x"+ch+":"+(record.phase?.key||"pending");
  if(record.phaseDrawn===key)return;
  canvas.width=cw;canvas.height=ch;record.phaseDrawn=key;
  const state=record.phase?.sky;
  const artState=state;
  if(record.gradeCanvas&&!state){record.gradeCanvas.hidden=true;element.removeAttribute("data-sky-no-glow");}
  if(record.gradeCanvas&&state){
   let gc=record.gradeCanvas;for(const [k,val] of Object.entries({x,y,w,h}))gc.style.setProperty("--moon-"+k,val.toFixed(2)+"px");
   const ss=Math.min(1.5,(innerWidth>=1100?1536:900)/w,(innerWidth>=1100?1024:600)/h),gw=Math.max(1,Math.round(w*ss)),gh=Math.max(1,Math.round(h*ss));
   if(gc.width!==gw||gc.height!==gh){gc.width=gw;gc.height=gh;}
   if(!record.gradeCpu&&!record.gradeTexture&&!record.gradeAttempted){record.gradeAttempted=true;record.gradeTexture=buildSceneTexture(gc,source,record.activeAarti?"aarti-static":record.quietImage?.naturalWidth?"matched-quiet-static":record.scene+"-static",record.activeAarti?record.quietImage:null,record.activityImage,record.pujaImage);}
   let painted=!!record.gradeTexture?.draw(0,artState);
   if(!painted&&record.scene==="panchang"&&state.highDay>0){
    // Use a separate canvas because an attempted WebGL context cannot be
    // converted to a 2D context even when shader compilation fails.
    if(!record.gradeCpu){
     const cpu=document.createElement("canvas");cpu.className=gc.className;
     cpu.setAttribute("aria-hidden","true");cpu.style.cssText=gc.style.cssText;
     cpu.width=gw;cpu.height=gh;cpu.hidden=true;
     record.gradeTexture?.dispose();record.gradeTexture=null;
     gc.replaceWith(cpu);gc=cpu;record.gradeCanvas=cpu;record.gradeCpu=true;
    }
    painted=paintObservatoryDay(gc,source,state);
   }
   gc.hidden=!painted;
   if(painted)gc.dataset.skyBackend=record.gradeCpu?"canvas2d":"webgl";else delete gc.dataset.skyBackend;
   if(painted)record.lastGradeState=artState;
   element.toggleAttribute("data-sky-no-glow",state.reflectionKeep<.45);
  }
  const ctx=canvas.getContext("2d",{alpha:true});
  // Both celestial bodies use actual calculated altitude, not a stock
  // fixed location; the fictional scene is not a compass/azimuth map.
  if(state){
   const pos=bodyPositions(record.scene,state);
   // On GPU-unavailable fallback the painted Home sun remains; don't
   // draw a second disk on the original illustration.
   if(record.scene!=="welcome"||!record.gradeCanvas?.hidden)
    drawSolarDisc(ctx,pos.sun.x*cw,pos.sun.y*ch,cw*.0125,state,pos.horizon*ch);
   if(pos.showMoon){
    ctx.save();
    if(record.scene==="panchang"){
     const emergence=Math.max(0,Math.min(1,(state.moonAltitude+.5)/3));
     ctx.globalAlpha=emergence*emergence*(3-2*emergence);
    }else{ctx.beginPath();ctx.rect(0,0,cw,pos.horizon*ch);ctx.clip();}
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
   // Night and twilight retain the approved evening grade. The shared
   // observatory transfer adds daylight to actual source colors at highDay.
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
  return {...state,grade,cloudGrade,suppressSun:1,reflectionKeep};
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
  if(!record.phaseCanvas||!record.visible||document.hidden||element.closest("[hidden]")||staticOnly())return;

  const selected=document.querySelector('[data-panchang-view="full"]');
  const picked=selected?.querySelector("[data-panchang-date],[data-convert-gregorian]")?.value;
  const directWhere=selected?._panchangSettings?.location;
  if(selected&&(!picked||!directWhere?.timezone))return;
  const now=new Date();
  // Load only while the outdoor artwork is actually visible, after initial
  // render. One pinned module promise is shared by all scene/date calculations.
  const requestKey=(selected?picked+"|"+directWhere.timezone+"|"+directWhere.latitude+"|"+directWhere.longitude:"current")+"|"+Math.floor(now.getTime()/60000);
  if(record.phaseRequestKey===requestKey)return;
  record.phaseRequestKey=requestKey;
  try{
   const [skyEngine,dates]=await phaseEngine();
   const where=directWhere||skyEngine.getSiteLocation();
   const currentDate=dates.localDateKey(now,where.timezone);
   const instant=selected&&picked!==currentDate?dates.instantForLocalTime(picked,{hour:12},where.timezone,where.timezoneOffset??0):now;
   const sky=sceneGrade(skyEngine.getLocalSkyState(instant,where),record.scene);
   sky.season=await skyEngine.getIllustrativeHeroSeason?.(instant,where);
   const angle=sky.phaseAngle,fraction=sky.phaseFraction;
   if(record.phaseRequestKey!==requestKey||!element.isConnected||staticOnly())return;
   if(!await ensureCleanSource(record,element)){record.phaseLabel.textContent="Calculated sky illustration unavailable · original artwork.";return;}
   if(record.phaseRequestKey!==requestKey||!element.isConnected||staticOnly())return;
   if(JSON.stringify(record.phase?.sky?.season)!==JSON.stringify(sky.season))record.phaseDrawn=null;
   record.phase={angle,fraction,key:requestKey,sky};element.dataset.heroSeason=sky.season?.id||"neutral";
   const label=phaseName(angle,fraction);
   const at=new Intl.DateTimeFormat("en-IN",{timeZone:where.timezone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(instant);
   const ts=selected&&picked!==currentDate?picked+" · "+at:at;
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
   layoutMoon(record,element);
   if(record.gradeCanvas?.hidden)record.phaseLabel.textContent+=" Original illustration (graphics relighting unavailable).";schedule();
  }catch{
   if(record.phaseRequestKey!==requestKey)return;
   restoreCleanSource(record,element);
   for(const key of Object.keys(record.phaseLabel.dataset))delete record.phaseLabel.dataset[key];
   record.phaseLabel.textContent="Calculated sky unavailable · original illustrative artwork, not local visibility.";
   layoutMoon(record,element);
  }
 }
 function refreshAllMoons(){for(const [element,record] of records)if(record.phaseCanvas)refreshMoon(record,element);}

 function sync(){
  frame=0;
  for(const [element,record] of records){
   const {image,layer}=record;
   if(!element.isConnected){restoreCleanSource(record,element);visible.unobserve(element);resize.unobserve(element);if(image)resize.unobserve(image);records.delete(element);continue}
   if(record.phaseCanvas)refreshMoon(record,element);
   const enabled=allowed()&&record.cleanReady&&!!record.phase&&record.visible&&!element.closest("[hidden]")&&(!image||image.naturalWidth);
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
   const scale=Math.min(1.35,(innerWidth>=1100?1280:800)/w,(innerWidth>=1100?854:650)/h),cw=Math.max(1,Math.round(w*scale)),ch=Math.max(1,Math.round(h*scale));
   if(record.canvas.width!==cw||record.canvas.height!==ch){record.canvas.width=cw;record.canvas.height=ch;}
   if(record.riverCanvas){
    const rs=Math.min(1.2,(innerWidth>=1100?1280:780)/w,(innerWidth>=1100?854:520)/h),rw=Math.max(1,Math.round(w*rs)),rh=Math.max(1,Math.round(h*rs));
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
    record.textureImage=new Image();
    const native=(element.clientWidth*Math.min(2,devicePixelRatio||1)>620)?new URL("../living-light/9c861220c8d146bc.webp",phaseBase).href:parsed.href;
    record.textureImage.src=native;record.textureImage.addEventListener("load",schedule,{once:true});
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
  if(location.hash==="#panchang"){
   const element=document.querySelector("#panchang .feature-art"),image=element?.querySelector("img");
   if(image)register(element,"panchang",image);
  }
  if(/\/panchang\/$/.test(location.pathname)){
   register(document.querySelector(".sc-room-gateway.sc-room-calendar .sc-rail-art"),"panchang",null);
  }
  watchPanchang();schedule();
 }
 // Source-registered crescent removal, exact approved interpolation. Keep
 // the immutable original image asset available and restore it on fallback.
 async function ensureCleanSource(record,element){
  if(record.cleanReady)return true;
  if(record.cleanPromise)return record.cleanPromise;
  const img=record.image||record.textureImage;if(!img)return false;
  record.cleanPromise=(async()=>{
   await img.decode();
   if(!img.naturalWidth||!element.isConnected||data.matches||forced.matches||navigator.connection?.saveData)return false;
   const clean=document.createElement("canvas"),w=img.naturalWidth,h=img.naturalHeight;
   clean.width=w;clean.height=h;
   const c=clean.getContext("2d",{willReadFrequently:true});c.drawImage(img,0,0);
   const v=c.getImageData(0,0,w,h),d=v.data,orig=new Uint8ClampedArray(d);
   for(let y=Math.floor(.112*h);y<=Math.ceil(.212*h);y++)for(let x=Math.floor(.196*w);x<=Math.ceil(.274*w);x++){
    const q=Math.hypot((x/w-.235)/.039,(y/h-.163)/.049);
    if(q>=1)continue;
    const t=Math.max(0,Math.min(1,(q-.65)/.35)),a=1-t*t*(3-2*t);
    const l=(y*w+Math.floor(.194*w))*4,r=(y*w+Math.ceil(.276*w))*4,k=(y*w+x)*4,f=(x/w-.194)/.082;
    for(let j=0;j<3;j++)d[k+j]=orig[k+j]*(1-a)+a*(orig[l+j]*(1-f)+orig[r+j]*f);
   }
   c.putImageData(v,0,0);
   const blob=await new Promise(resolve=>clean.toBlob(resolve,"image/png"));if(!blob)return false;
   if(!element.isConnected||data.matches||forced.matches||navigator.connection?.saveData)return false;
   const url=URL.createObjectURL(blob);
   record.cleanOriginal={src:img.getAttribute("src"),srcset:img.getAttribute("srcset"),sizes:img.getAttribute("sizes"),background:element.style.backgroundImage};
   record.cleanUrl=url;img.removeAttribute("srcset");img.src=url;await img.decode();
   if(!element.isConnected||data.matches||forced.matches||navigator.connection?.saveData){restoreCleanSource(record,element);return false;}
   if(!record.image)element.style.backgroundImage='url("'+url+'")';
   record.gradeTexture?.dispose();record.riverTexture?.dispose();record.gradeTexture=null;record.riverTexture=null;
   record.gradeAttempted=false;record.riverAttempted=false;record.phaseDrawn=null;record.cleanReady=true;
   return true;
  })().catch(()=>{restoreCleanSource(record,element);return false}).finally(()=>{record.cleanPromise=null;});
  return record.cleanPromise;
 }
 function restoreCleanSource(record,element){
  const img=record.image||record.textureImage,original=record.cleanOriginal;
  if(img&&original){
   for(const [name,value] of [["src",original.src],["srcset",original.srcset],["sizes",original.sizes]]){
    if(value==null)img.removeAttribute(name);else img.setAttribute(name,value);
   }
   if(!record.image)element.style.backgroundImage=original.background;
  }
  if(record.cleanUrl)URL.revokeObjectURL(record.cleanUrl);
  record.cleanUrl=null;record.cleanOriginal=null;record.cleanReady=false;
  record.gradeTexture?.dispose();record.riverTexture?.dispose();record.gradeTexture=null;record.riverTexture=null;
  record.gradeAttempted=false;record.riverAttempted=false;record.phaseDrawn=null;record.phase=null;record.phaseRequestKey=null;
  if(record.phaseCanvas)record.phaseCanvas.hidden=true;if(record.gradeCanvas)record.gradeCanvas.hidden=true;
  if(record.moonCloudCanvas)record.moonCloudCanvas.hidden=true;
  if(record.riverCanvas)record.riverCanvas.hidden=true;
 }
 function stopIfIneligible(){
  if(!allowed()){
   for(const [element,record] of records){record.layer.removeAttribute("data-running");record.start=null;if(record.moonCloudCanvas)record.moonCloudCanvas.hidden=true;if(staticOnly()){restoreCleanSource(record,element);if(record.phaseLabel){for(const key of Object.keys(record.phaseLabel.dataset))delete record.phaseLabel.dataset[key];record.phaseLabel.textContent="Original illustrative artwork · motion and calculated illumination paused.";}}}
   if(motionFrame){cancelAnimationFrame(motionFrame);motionFrame=0;}
  }
  schedule();
 }
 new MutationObserver(()=>{stopIfIneligible();mount();}).observe(root,{attributes:true,attributeFilter:["class","data-still","data-clear","data-reading-focus","data-room-active","data-gentle-motion"]});
 addEventListener("hashchange",mount);
 addEventListener("abp:panchang-settings-change",()=>{for(const record of records.values())record.phaseRequestKey=null;refreshAllMoons()});
 document.addEventListener("change",event=>{if(event.target.closest?.("[data-panchang-view]"))setTimeout(refreshAllMoons,0)});
 document.addEventListener("click",event=>{if(event.target.closest?.("[data-date-shift],[data-date-today],[data-panchang-view]"))setTimeout(refreshAllMoons,120)});
 // The existing Panchang status is committed after settings/date computation.
 // This catches programmatic date navigation and city changes without reading
 // or altering its private storage.
 let observedPanchang=null,statusObserver=null;
 function watchPanchang(){
  const status=document.querySelector('[data-panchang-view="full"] [data-panchang-status],[data-panchang-view="converter"] [data-panchang-status]');
  if(status===observedPanchang)return;
  statusObserver?.disconnect();observedPanchang=status;
  if(!status)return;statusObserver=new MutationObserver(refreshAllMoons);
  statusObserver.observe(status,{childList:true,subtree:true,characterData:true});
 }
 setTimeout(()=>{watchPanchang();refreshAllMoons();},800);
 addEventListener("resize",schedule,{passive:true});
 addEventListener("pageshow",mount);
 addEventListener("pagehide",()=>{for(const record of records.values())record.layer.removeAttribute("data-running")});
 for(const q of [reduce,forced,data])q.addEventListener("change",stopIfIneligible);
 navigator.connection?.addEventListener("change",stopIfIneligible);
 document.addEventListener("visibilitychange",()=>{stopIfIneligible();refreshAllMoons();});
 if(typeof document$!=="undefined")document$.subscribe(mount);
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount,{once:true});else mount();
})();
