const tabs=document.querySelector('.tabs'), home=document.querySelector('.taskbar .brand'), anchors=[...tabs.querySelectorAll('a')], root=document.documentElement, motion=document.querySelector('#motion'),lamp=document.querySelector('#diya'), words=document.querySelector('#diya-status');
// Keep the Home sanctuary's own taskbar clearance synchronized with its
// actual rendered height. The inner Material pages have a separate header.
// On small/short viewports, a tall header stays in flow instead of blocking
// more than 30% of the viewport or leaving less than 320 CSS px of content.
// Preserve the existing six links, account and comfort controls.
const homeTaskbar=document.querySelector('header.taskbar');
const homeCompactDock=matchMedia('(max-width: 1199px), (max-height: 599px) and (any-pointer: coarse)');
let homeHeaderFrame=0;
function homeViewportHeight(){return window.visualViewport?.height||window.innerHeight;}
function homeHeaderMeasure(){
 homeHeaderFrame=0;if(!homeTaskbar)return;
 // The live stress audit found the brand collapsed to 0px at 320/150%
 // and 36px at 360/150%. Stack only the enlarged, narrow layouts; this
 // decision depends on viewport/font, not the resulting grid width.
 const width=root.clientWidth||window.innerWidth,font=parseFloat(getComputedStyle(root).fontSize);
 root.toggleAttribute('data-hdc-home-header-stack',width<300||(width<=380&&font>=22));
 root.setAttribute('data-hdc-home-header-measured','');
 const height=Math.ceil(homeTaskbar.getBoundingClientRect().height),viewport=homeViewportHeight();
 if(!(height>0&&viewport>0))return;
 const flow=height>viewport*.30||viewport-height<320;
 root.toggleAttribute('data-hdc-home-header-flow',flow);
 const sticky=getComputedStyle(homeTaskbar).position==='sticky';
 const value=(sticky?height+8:8)+'px';
 if(root.style.getPropertyValue('--hdc-home-header-space')!==value)root.style.setProperty('--hdc-home-header-space',value);
 const dockHeight=homeCompactDock.matches&&getComputedStyle(tabs).position==='fixed'?Math.ceil(tabs.getBoundingClientRect().height):0;
 if(dockHeight>0){const next=dockHeight+'px';if(root.style.getPropertyValue('--hdc-home-dock-size')!==next)root.style.setProperty('--hdc-home-dock-size',next);}
 else root.style.removeProperty('--hdc-home-dock-size');
}
function scheduleHomeHeaderMeasure(){if(!homeHeaderFrame)homeHeaderFrame=requestAnimationFrame(homeHeaderMeasure);}
function homeVisibleTop(){
 const start=window.visualViewport?.offsetTop||0;
 if(!homeTaskbar||getComputedStyle(homeTaskbar).position!=='sticky')return start+8;
 return Math.max(start,homeTaskbar.getBoundingClientRect().bottom)+8;
}
function homeVisibleBottom(){
 const end=(window.visualViewport?.offsetTop||0)+homeViewportHeight();
 if(!homeCompactDock.matches||getComputedStyle(tabs).position!=='fixed')return end-8;
 const r=tabs.getBoundingClientRect();
 return r.height>0&&r.top<end?Math.min(end-8,r.top-8):end-8;
}
function homeFocusTarget(target){return target?.closest?.('#main')||(homeCompactDock.matches&&target?.closest?.('footer'));}
function revealHomeFocus(target){
 if(!homeTaskbar||!target?.isConnected||!homeFocusTarget(target)||target.closest('[hidden]'))return;
 const top=homeVisibleTop(),bottom=homeVisibleBottom(),rect=target.getBoundingClientRect();
 if(!rect.width||!rect.height||bottom<=top)return;
 // Route heading focus uses preventScroll to preserve the animated room
 // entrance when the heading already fits. On enlarged/short screens it
 // can instead be entirely below the fold. Correct either edge with the
 // smallest necessary movement, even when the taskbar is in normal flow.
 // A tall semantic region (e.g. Skip -> main) exposes its top, not the
 // entire region at once; ordinary controls/headings must fit fully.
 let delta=0;
 if(rect.height<=bottom-top){
  if(rect.top<top)delta=rect.top-top;
  else if(rect.bottom>bottom)delta=rect.bottom-bottom;
 }else if(rect.top<top||rect.top>=bottom)delta=rect.top-top;
 if(delta!==0)window.scrollTo({top:Math.max(0,window.scrollY+(delta>0?Math.ceil(delta):Math.floor(delta))),behavior:'instant'});
}
function queueHomeFocusReveal(target){requestAnimationFrame(()=>requestAnimationFrame(()=>{if(document.activeElement===target)revealHomeFocus(target);}));}
if(homeTaskbar){
 homeHeaderMeasure();
 if(typeof ResizeObserver!=='undefined'){const observer=new ResizeObserver(scheduleHomeHeaderMeasure);observer.observe(homeTaskbar);observer.observe(tabs);}
 homeCompactDock.addEventListener('change',scheduleHomeHeaderMeasure);
 window.addEventListener('resize',scheduleHomeHeaderMeasure,{passive:true});
 window.visualViewport?.addEventListener('resize',scheduleHomeHeaderMeasure,{passive:true});
 window.addEventListener('pageshow',scheduleHomeHeaderMeasure);
 document.fonts?.ready.then(scheduleHomeHeaderMeasure);
 document.addEventListener('focusin',e=>{if(homeFocusTarget(e.target))queueHomeFocusReveal(e.target);});
}
function move(a){if(!a)return;tabs.style.setProperty('--x',a.offsetLeft+'px');tabs.style.setProperty('--w',a.offsetWidth+'px');tabs.dataset.motionReady='yes';}
function current(){return anchors.find(a=>a.getAttribute('aria-current'));}
let currentRoom;
document.querySelectorAll('[data-room-link]').forEach(link=>{
 // Home-shell room links open the animated gateway; full-page actions retain
 // their canonical native URLs and remain available without JavaScript.
 link.href='#'+link.dataset.roomLink;
});
document.querySelectorAll('[data-library-preview]').forEach(link=>{link.hidden=false;});
const roomHash=a=>a.dataset.roomLink?'#'+a.dataset.roomLink:a.hash;
function select(focus=false){
 // Only fragment links select a room; page links such as Tools have no hash.
 const selected=anchors.find(a=>roomHash(a)&&roomHash(a)===location.hash)||
   (location.hash==='#main'&&anchors.find(a=>roomHash(a)==='#'+currentRoom))||home;
 [home,...anchors].forEach(a=>a===selected?a.setAttribute('aria-current','location'):a.removeAttribute('aria-current'));
 const view=roomHash(selected).slice(1);root.dataset.roomActive=view;
 let next=null;
 document.querySelectorAll('[data-room]').forEach(v=>{v.hidden=v.dataset.room!==view;if(!v.hidden)next=v;});
 if(view==='library'&&next){
  const artwork=next.querySelector('template[data-library-art]');
  if(artwork)artwork.replaceWith(artwork.content.cloneNode(true));
  const gallery=next.querySelector('.gallery');
  if(gallery)addSceneWash(gallery);
 }
 if(focus&&currentRoom!==view){window.scrollTo(0,0);next?.querySelector('h1')?.focus({preventScroll:true});}
 currentRoom=view;if(selected!==home)move(selected);
}
document.querySelector('.skip')?.addEventListener('click',event=>{
 const main=document.getElementById('main');
 if(!main)return;
 event.preventDefault();
 main.focus({preventScroll:true});
 main.scrollIntoView({block:'start'});
 queueHomeFocusReveal(main);
});
anchors.forEach(a=>{a.addEventListener('pointerenter',()=>move(a));a.addEventListener('focus',()=>move(a));});tabs.addEventListener('pointerleave',()=>move(current()));tabs.addEventListener('focusout',e=>{if(!tabs.contains(e.relatedTarget))move(current());});window.addEventListener('hashchange',()=>select(true));window.addEventListener('resize',()=>move(current()));select();
// Initial fragment selection can reveal an element that was hidden during
// native fragment scrolling. Preserve the native hash/history and adjust
// only if the selected room begins under the sticky taskbar.
if(location.hash&&location.hash!=='#main')requestAnimationFrame(()=>{
 const id=location.hash.slice(1),target=document.getElementById(id);
 if(target?.matches('[data-room]')&&!target.hidden&&root.dataset.roomActive===id)revealHomeFocus(target);
});
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
let volatileDisplay=null;
const intensity=document.createElement('select');
intensity.className='motion';
intensity.id='home-motion-intensity';
intensity.setAttribute('aria-describedby','screen-motion-help');
intensity.append(new Option('Still','still'),new Option('Gentle','gentle'),new Option('Immersive','immersive'));
const intensityLabel=document.createElement('label');
intensityLabel.textContent='Motion intensity ';
intensityLabel.append(intensity);
motion.after(intensityLabel);
function applyMotion(){
 const saved=sharedDisplay();
 const limited=reduce.matches||saved?.easy===true;
 const paused=typeof saved?.motion==='boolean'?saved.motion:localRead('dhc-preview-comfort-still')==='yes';
 const level=limited||paused?'still':saved?.motionIntensity==='gentle'?'gentle':'immersive';
 root.toggleAttribute('data-still',level==='still');
 root.toggleAttribute('data-gentle-motion',level==='gentle');
 motion.setAttribute('aria-pressed',String(level==='still'));
 motion.hidden=reduce.matches;
 motion.disabled=limited;
 intensity.disabled=limited;
 intensity.value=level;
}
reduce.addEventListener('change',applyMotion);
motion.onclick=()=>{saveDisplayChange('motion',!root.hasAttribute('data-still'));applyMotion();};
intensity.addEventListener('change',()=>{
 const level=intensity.value;
 if(intensity.disabled||!['still','gentle','immersive'].includes(level))return;
 saveDisplayChange('motion',level==='still',level==='still'?{}:{motionIntensity:level});
 applyMotion();
});
const soundButton=document.getElementById('sound');
let sound=true;
try {sound=localStorage.getItem('dhc-ritual-audio')!=='muted';} catch {}
function updateSound(){soundButton.setAttribute('aria-pressed',String(sound));}
soundButton.hidden=false;updateSound();
soundButton.onclick=()=>{sound=!sound;try{localStorage.setItem('dhc-ritual-audio',sound?'enabled':'muted');}catch{}updateSound();if(!sound)stopBellAudio();};
const shrine=document.querySelector('#darshan');
const lampPairs=[...shrine.querySelectorAll('.wick-flame')].map(el=>[el,el.previousElementSibling]);
const lampStops=[0, 530, 1030, 1490, 1940, 2360, 2850, 3300, 3690, 4120, 4310, 4435, 4560, 4685, 4810, 4935, 5060, 5185, 5310, 5435, 5560, 5685, 5810, 5935];
let lampTimers=[];
const lightingStatus='The diyas are lighting one by one.';
function cancelLampSequence(){lampTimers.forEach(clearTimeout);lampTimers=[];}
function settleOffscreenLamps(){
 if(!lampTimers.length)return;
 cancelLampSequence();
 if(lamp.getAttribute('aria-pressed')!=='true')return;
 for(const pair of lampPairs)for(const wick of pair)wick.classList.add('is-lit');
 if(words.textContent===lightingStatus)words.textContent='The diyas are lit.';
}
function revealShrine(){
 if(root.hasAttribute('data-still')||innerWidth>760)return;
 const art=shrine.querySelector('.temple-shot'), box=art.getBoundingClientRect();
 const top=homeVisibleTop();
 if(box.top<top||box.bottom>innerHeight-56)window.scrollTo({top:Math.max(0,window.scrollY+box.top-top),behavior:'smooth'});
}
function lightWicks(on){
 cancelLampSequence();
 const still=root.hasAttribute('data-still');
 shrine.classList.remove('lamps-established');
 shrine.classList.toggle('lit',on);
 for(const pair of lampPairs) for(const wick of pair)wick.classList.remove('is-lit');
 if(!on){if(!offeringActive)words.textContent='The diyas are extinguished.';return;}
 const ignite=(pair)=>pair.forEach(wick=>wick.classList.add('is-lit'));
 if(still){lampPairs.forEach(ignite);words.textContent='The diyas are lit. Motion is off.';return;}
 words.textContent=lightingStatus;
 lampPairs.forEach((pair,i)=>{if(i===0)ignite(pair);else lampTimers.push(setTimeout(()=>ignite(pair),lampStops[i]));});
 lampTimers.push(setTimeout(()=>{lampTimers=[];if(!offeringActive&&words.textContent===lightingStatus)words.textContent='The diyas are lit.';},lampStops.at(-1)+830));
}
lamp.hidden=false;
lamp.onclick=()=>{
 const on=lamp.getAttribute('aria-pressed')==='false';
 lamp.setAttribute('aria-pressed',String(on));
 lightWicks(on);
 if(on)revealShrine();
};
new MutationObserver(()=>{if(root.hasAttribute('data-still')&&lamp.getAttribute('aria-pressed')==='true')lightWicks(true);}).observe(root,{attributeFilter:['data-still']});
const ring=document.querySelector('#temple-bell'), petals=document.querySelector('.petal-layer');
let bellContext, petalTimer, latestRing=0, bellActionGeneration=0;
// Four separate tunings and strengths. Attacks occur inside 145ms, then overlap.
const shrineVoices=[
 {delay:0,pan:-.44,hz:[220,463,595,792,1091,1618],gain:[.227,.131,.073,.047,.032,.014],decay:[2.56,1.94,1.32,.86,.50,.27]},
 {delay:.048,pan:-.68,hz:[512,1077,1388,1843,2538,3763],gain:[.116,.075,.047,.027,.018,.009],decay:[1.52,1.03,.73,.49,.28,.14]},
 {delay:.096,pan:.67,hz:[297,624,803,1069,1473,2183],gain:[.163,.095,.064,.038,.025,.012],decay:[2.15,1.62,1.11,.70,.42,.22]},
 {delay:.144,pan:.44,hz:[369,775,997,1329,1830,2712],gain:[.137,.086,.055,.031,.022,.010],decay:[1.89,1.35,.95,.59,.34,.18]}
];
const bellProgram=[
 [[0,0,1],[.046,1,.95],[.094,2,.94],[.142,3,.96],[.78,3,.72],[1.18,0,.72],[1.36,1,.64],[1.95,2,.75],[2.16,3,.72],[2.84,1,.75],[3.10,2,.73],[3.58,0,.74],[3.65,3,.55]],
 [[0,2,.96],[.062,0,.84],[.14,3,.91],[.21,1,.86],[.62,1,.69],[1.03,3,.78],[1.12,2,.72],[1.72,0,.88],[2.28,3,.73],[2.38,1,.71],[2.93,2,.82],[3.18,0,.65],[3.55,3,.66]]
];
const bellDuration=8;
function scheduleBellQuartet(ac, destination, start) {
 const master=ac.createGain(), compressor=ac.createDynamicsCompressor(), output=ac.createGain();
 master.gain.value=.79;
 compressor.threshold.value=-15;compressor.knee.value=6;compressor.ratio.value=8;
 compressor.attack.value=.003;compressor.release.value=.15;
 output.gain.setValueAtTime(.94,start);
 output.gain.setValueAtTime(.94,start+7.42);
 output.gain.linearRampToValueAtTime(0,start+bellDuration);
 master.connect(compressor);compressor.connect(output);output.connect(destination);
 const positions=shrineVoices.map(voice=>{
  if(typeof ac.createStereoPanner!=="function")return master;
  const pan=ac.createStereoPanner();pan.pan.value=voice.pan;pan.connect(master);return pan;
 });
 bellProgram.forEach((chapter,k)=>chapter.forEach(([offset,index,strength])=>{
  const voice=shrineVoices[index],onset=start+4*k+offset;
  voice.hz.forEach((f,i)=>{
   const osc=ac.createOscillator(),env=ac.createGain(),tail=Math.min(onset+voice.decay[i],start+bellDuration);
   const attack=.011+i*.001;
   osc.frequency.setValueAtTime(f,onset);
   env.gain.setValueAtTime(.0001,onset);
   env.gain.exponentialRampToValueAtTime(voice.gain[i]*strength,onset+attack);
   env.gain.exponentialRampToValueAtTime(.0001,tail);
   osc.connect(env);env.connect(positions[index]);osc.start(onset);osc.stop(tail+.012);
  });
 }));
 return {master,compressor,output,positions};
}
let activeBellAudio=null, audioGeneration=0;
const retiringBellAudio=new Set();
function stopBellAudio(immediate=false){
 ++audioGeneration;
 if(immediate){
  const runs=new Set(retiringBellAudio);
  if(activeBellAudio)runs.add(activeBellAudio);
  activeBellAudio=null;
  for(const run of runs)run.finish();
  return;
 }
 if(!activeBellAudio)return;
 const run=activeBellAudio;
 activeBellAudio=null;
 const now=bellContext.currentTime;
 run.output.gain.cancelScheduledValues(now);
 run.output.gain.setTargetAtTime(0,now,.018);
 retiringBellAudio.add(run);setTimeout(()=>run.finish(),120);
}
function ringChime() {
 const AC=window.AudioContext||window.webkitAudioContext;
 if(!AC)return Promise.resolve(false);
 try{
  stopBellAudio();
  const ticket=audioGeneration;
  bellContext??=new AC();
  return bellContext.resume().then(()=>{
   if(!sound||ticket!==audioGeneration||!bellRouteVisible())return false;
   const run=scheduleBellQuartet(bellContext,bellContext.destination,bellContext.currentTime+.014);
   let timer,finished=false;
   run.finish=()=>{
    if(finished)return;finished=true;
    clearTimeout(timer);retiringBellAudio.delete(run);
    if(activeBellAudio===run)activeBellAudio=null;
    new Set([run.master,run.compressor,run.output,...run.positions]).forEach(node=>node.disconnect());
   };
   activeBellAudio=run;
   timer=setTimeout(run.finish,8300);
   return true;
  }).catch(()=>false);
 }catch{return Promise.resolve(false);}
}
let showerGeneration=0, waveTimers=[], offeringActive=false;
function stopShower(){
 ++showerGeneration;
 offeringActive=false;
 clearTimeout(petalTimer);
 waveTimers.forEach(clearTimeout);waveTimers=[];
 petals.replaceChildren();
}
function shower(){
 stopShower();
 const run=showerGeneration;
 offeringActive=true;
 const mobile=matchMedia('(max-width:680px)').matches;
 const showerDuration=15000;
 const starts=[0,960,1910,2850,3780,4720,5670,6630,7560,8500,9460,10410,11360,12310,13250];
 const total=mobile?18:25;
 function wave(index,start){
  if(run!==showerGeneration||document.hidden||currentRoom!=='darshan'||root.matches('[data-still],[data-gentle-motion]')||!petals.clientHeight)return;
  const height=petals.clientHeight;
  const frag=document.createDocumentFragment();
  for(let j=0;j<total;j++){
   const i=j+index*53, dot=document.createElement('i');
   dot.className='petal';
   const band=i%3;
   dot.style.setProperty('--x',(band===0?83+(i*17%15):band===1?35+(i*19%20):(i%2===0?54+(i*17%9):79+(i*17%17)))+'%');
   dot.style.setProperty('--size','clamp('+(6+i%7)+'px,'+(0.95+(i%11)*.105)+'vw,'+(15+i%12)+'px)');
   dot.style.setProperty('--turn',(i*37%360)+'deg');
   dot.style.top=(3+i*29%18)+'%';
   dot.style.setProperty('--drift',((i*11%40)-20)+'px');
   dot.style.setProperty('--end',((i*21%60)-30)+'px');
   dot.style.setProperty('--land',((i*17%86)-43)+'px');
   dot.style.setProperty('--fall',Math.round(height*(.65+(i%7)*.029))+'px');
   let delay=i*97%530, duration=1160+i*119%780;
   if(j===total-1){delay=430;duration=1780;}
   if(index===starts.length-1&&j===total-1){delay=420;duration=1330;}
   dot.style.setProperty('--delay',delay+'ms');
   dot.style.setProperty('--dur',Math.min(duration,showerDuration-start-delay)+'ms');
   dot.addEventListener('animationend',()=>dot.remove(),{once:true});
   frag.append(dot);
  }
  petals.append(frag);
 }
 wave(0,0);
 starts.slice(1).forEach((start,i)=>waveTimers.push(setTimeout(()=>wave(i+1,start),start)));
 petalTimer=setTimeout(()=>{
   if(run!==showerGeneration)return;
   stopShower();
   words.textContent='The flower offering is complete.';
 },showerDuration);
}
const stopMotionShower=()=>{
 if(root.matches('[data-still],[data-gentle-motion]')&&offeringActive){stopShower();words.textContent='Flower offering made.';}
};
new MutationObserver(stopMotionShower).observe(root,{attributeFilter:['data-still','data-gentle-motion']});
function finishOffscreenOffering(){
 if(!offeringActive)return;
 stopShower();
 words.textContent='Flower offering made.';
}
function finishOffscreenRitual(){
 settleOffscreenLamps();
 finishOffscreenOffering();
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)finishOffscreenRitual();});
window.addEventListener('hashchange',()=>{if(currentRoom!=='darshan')finishOffscreenRitual();});
window.addEventListener('pagehide',finishOffscreenRitual);
ring.hidden=false;
const offerButton=document.getElementById('offer-flowers');
offerButton.hidden=false;
let latestFlowerStart=-Infinity;
offerButton.onclick=()=>{
 const now=performance.now();
 if(offeringActive&&now-latestFlowerStart<560)return;
 const show=!document.hidden&&currentRoom==='darshan'&&!root.matches('[data-still],[data-gentle-motion]');
 if(show){latestFlowerStart=now;revealShrine();shower();}
 words.textContent=show?'Flowers falling (15 sec).':root.hasAttribute('data-still')?'Flower offering made. Motion is off.':'Flower offering made.';
};
ring.onclick=()=>{
 if(ring.disabled||!bellRouteVisible())return;
 if(performance.now()-latestRing<560&&latestRing>0)return;latestRing=performance.now();
 const show=!bellVisualStill()&&bellReady();
 const ticket=++bellActionGeneration;
 if(show)revealShrine();
 if(!offeringActive)words.textContent=sound?'The four temple bells ring.':show?'The bells sway. Sound is off.':bellVisualStill()?'The bell offering is made. Sound and motion are off.':'The bell offering is made. Bell animation is unavailable. Sound is off.';
 if(sound){
  const playing=ringChime(); // The existing audio program and its scheduling are unchanged.
  if(show){
   let launched=false;
   const launch=(clock=null)=>{
    if(launched||ticket!==bellActionGeneration||!bellRouteVisible())return;
    launched=true;ringOriginalBell(clock);
   };
   const fallback=setTimeout(()=>launch(),150);
   playing.then(ok=>{
    clearTimeout(fallback);
    if(ok&&bellContext?.state==='running')launch({context:bellContext,start:bellContext.currentTime+.014});
    else launch();
   });
  }
 }else if(show)ringOriginalBell();
};

/* Animate the four original source silhouettes, with local reconstruction only. */
const plate=shrine.querySelector("#shrine-plate"), bellCanvas=shrine.querySelector("#original-bell");
const ctx=bellCanvas.getContext("2d");
const area={left:577,top:0,width:1095,height:332};
const bells=[
 {p:new Path2D("M696 122 Q702 121 707 126 Q714 130 713 141 L712 147 Q731 151 734 165 L736 175 Q742 179 738 185 L737 188 Q742 208 746 214 Q751 225 754 233 Q754 238 744 242 Q728 248 708 247 L707 251 Q707 257 701 260 Q695 257 693 250 L693 246 Q668 246 653 242 Q645 240 646 234 Q651 222 655 218 L661 204 L665 187 Q659 185 663 181 Q666 177 666 170 Q669 156 686 150 L690 147 Q685 145 687 142 L689 133 Q690 127 696 122 Z"),
  pivot:[701,0], box:[644,119,113,144], sides:[642,756], onset:0, amp:.048, rate:5.3, damping:.390, chain:[674,0,56,148], chainSides:[674,730], chainPath:"M692 0 L712 0 L711 91 L708 98 Q720 100 726 115 L728 130 Q725 139 714 145 L688 145 Q675 138 676 126 Q675 109 690 103 L693 96 Z"},
 {p:new Path2D("M631 219 C625 219 620 224 621 231 C621 237 625 241 626 243 C619 246 617 253 615 261 L609 281 L603 291 Q598 297 602 302 Q613 307 630 306 L630 310 Q633 315 636 309 L636 306 Q659 307 668 300 C669 296 665 292 661 288 L653 269 C650 257 648 249 639 244 Q646 240 646 231 Q645 219 637 219 Z"),
  pivot:[637,0], box:[594,216,80,102], sides:[591,674], onset:.071, amp:-.047, rate:6.0, damping:.440, chain:[618,0,37,245], chainSides:[618,655], chainPath:"M627 0 L646 0 Q649 77 646 143 L646 212 Q649 221 648 230 Q646 238 641 242 L625 242 Q617 233 619 224 Q622 217 626 215 Z"}
];
for(const b of bells) b.chainSilhouette=new Path2D(b.chainPath);
function rightPath(shape) {
 const result=new Path2D();
 result.addPath(new Path2D(shape),new DOMMatrix([1/3,0,0,1/3,1470,0]));
 return result;
}
// The silhouettes follow the two bells actually pictured on the right side.
bells.push({
 p:rightPath("M393 285 Q416 274 434 290 Q449 309 441 333 L439 342 Q489 350 504 390 L515 418 Q529 431 519 442 Q529 491 548 518 Q566 535 574 566 Q580 583 564 594 Q537 608 460 614 L442 615 Q443 640 424 648 Q392 652 385 630 L389 615 Q320 617 283 603 Q249 591 254 578 Q261 548 281 535 Q300 514 305 481 L313 448 Q294 449 306 432 Q305 417 315 404 Q324 360 380 347 L377 335 Q369 326 380 319 L380 301 Z"),
 chainSilhouette:rightPath("M388 0 L429 0 Q447 19 444 48 Q439 83 423 92 L417 113 Q451 133 448 174 Q446 203 423 216 L426 222 Q468 227 474 251 L481 263 Q477 274 466 274 Q462 302 441 320 L433 332 L373 330 Q350 311 345 285 Q329 277 337 263 L348 253 Q359 227 390 219 L399 205 Q366 186 374 153 Q378 130 394 117 L394 101 Q370 96 372 65 Q370 45 391 23 Z"),
 pivot:[1606,0],box:[1551,91,113,128],chain:[1578,0,54,114],onset:.096,amp:.050,rate:5.7,damping:.4094
},{
 p:rightPath("M198 662 Q212 652 229 660 Q242 673 241 687 Q246 695 237 704 Q284 715 294 742 L304 764 Q310 775 300 782 L312 829 Q330 846 341 876 Q343 893 323 901 Q292 910 246 903 L242 917 Q236 932 217 937 Q200 929 200 912 L194 906 Q145 909 112 895 Q96 888 94 878 Q100 856 116 841 L126 819 L139 780 Q128 775 137 761 Q141 735 156 723 Q172 707 192 704 L191 692 Q178 688 186 676 Z"),
 chainSilhouette:rightPath("M182 0 L221 0 Q232 45 213 73 L216 99 Q246 114 231 153 L214 169 Q238 189 219 221 Q240 251 218 277 Q245 302 225 330 Q242 350 221 372 Q239 397 226 418 Q249 450 225 473 L224 498 Q239 515 223 538 Q245 550 239 577 Q236 600 220 612 Q249 623 258 644 Q274 657 263 667 Q260 685 239 698 L184 702 Q165 690 164 665 Q151 657 162 648 Q172 622 194 614 L196 603 Q172 594 171 573 Q170 549 187 532 Q173 507 186 479 Q167 460 180 431 Q165 402 183 377 Q166 357 180 333 Q167 306 182 279 Q163 254 178 229 Q163 208 181 184 Q163 169 181 151 Q164 125 178 107 L181 80 Q167 57 176 28 Z"),
 pivot:[1536,0],box:[1498,216,89,99],chain:[1518,0,44,236],onset:.144,amp:-.039,rate:6.4,damping:.475
});
// Only erase the silhouette regions actually in motion. A smaller padded mask and
// a tapered outer edge keep the neighbouring carved plate intact.
// Prepare exact detached patches only on the visible Darshan route.
// The existing ring remains audio-only in still mode. A moving bell is never
// offered as ready until every native pixel of its source-keyed patch is ready.
let cleanPlates, bellReadyKey=null, bellWork=null, bellTask=null, bellDecode=null, bellFailure=null;
let bellRouteMotion=null,bellMotionCheck=0,bellStillCheck=0,bellSystemStill=false,bellPageSuspended=false;
function bellRouteMotionChanged(){
 applyMotion();syncBellPreparation();if(bellVisualStill())stopOriginalBell();
}
function syncBellMotionWatch(){
 if(!bellRouteVisible()){
  bellRouteMotion?.removeEventListener("change",bellRouteMotionChanged);bellRouteMotion=null;
  if(bellMotionCheck)cancelAnimationFrame(bellMotionCheck);bellMotionCheck=0;
  if(bellStillCheck)clearTimeout(bellStillCheck);bellStillCheck=0;bellSystemStill=false;return;
 }
 if(!bellRouteMotion){bellRouteMotion=matchMedia("(prefers-reduced-motion: reduce)");bellRouteMotion.addEventListener("change",bellRouteMotionChanged);}
 if(reduce.matches||bellRouteMotion.matches){bellSystemStill=true;if(!bellStillCheck)bellStillCheck=setTimeout(checkBellStill,250);}
 if(!bellMotionCheck&&(bellTask||bellWork||bellDecode))bellMotionCheck=requestAnimationFrame(checkBellMotion);
}
function checkBellStill(){
 bellStillCheck=0;if(!bellRouteVisible()){syncBellMotionWatch();return;}
 if(reduce.matches||bellRouteMotion?.matches){if(!root.hasAttribute("data-still"))applyMotion();syncBellMotionWatch();return;}
 if(bellSystemStill){bellSystemStill=false;applyMotion();syncBellPreparation();}
}
function checkBellMotion(){
 bellMotionCheck=0;
 if(!bellRouteVisible()){syncBellMotionWatch();return;}
 // A retained document can observe matches before its original MQL
 // listener receives a change. Pending work must not keep a still-mode
 // bell disabled, even while an idle/timer callback is delayed.
 if(bellVisualStill()){
  if(reduce.matches||bellRouteMotion?.matches)applyMotion();
  syncBellPreparation();stopOriginalBell();return;
 }
 syncBellMotionWatch();
}
const bellNativeURL=()=>plate.currentSrc||plate.src||"";
const bellSourceKey=()=>plate.complete&&plate.naturalWidth===1672&&plate.naturalHeight===941&&
 new URL(bellNativeURL(),document.baseURI).pathname.endsWith("/assets/living-light/c143acafc1a27244.webp")
 ?bellNativeURL()+"|1672x941":null;
const bellVisualStill=()=>reduce.matches||!!bellRouteMotion?.matches||root.hasAttribute("data-still");
const bellRouteVisible=()=>currentRoom==="darshan"&&!bellPageSuspended&&!document.hidden&&!shrine.hidden;
const bellReady=()=>!!(cleanPlates&&bellReadyKey&&bellReadyKey===bellSourceKey());
function bellUnavailable(){
 return !ctx||bellFailure===bellNativeURL()||plate.complete&&!bellSourceKey();
}
function updateBellControl(){
 const still=bellVisualStill(),ready=bellReady(),unavailable=bellUnavailable();
 const busy=!still&&!ready&&!unavailable,active=busy&&bellRouteVisible();
 if(ring.disabled!==busy)ring.disabled=busy;
 const state=still?"still":ready?"ready":unavailable?"unavailable":"pending";
 if(ring.dataset.bellPreparation!==state)ring.dataset.bellPreparation=state;
 if(active){if(ring.getAttribute("aria-busy")!=="true")ring.setAttribute("aria-busy","true");}
 else ring.removeAttribute("aria-busy");
 if(busy){
  ring.setAttribute("title","Preparing temple bell animation");
  ring.setAttribute("aria-label","Ring the bells (preparing animation)");
  ring.style.opacity=".65";
 }else{
  if(!still&&unavailable){ring.setAttribute("title","Bell animation unavailable; offering still available");ring.setAttribute("aria-label","Ring the bells (animation unavailable)");}
  else{ring.removeAttribute("title");ring.removeAttribute("aria-label");}
  ring.style.removeProperty("opacity");
 }
}
function cancelBellPreparation(){
 if(bellTask){
  try{if(bellTask.kind==="idle")window.cancelIdleCallback(bellTask.id);
  else clearTimeout(bellTask.id);}catch{}
  bellTask=null;
 }
 bellWork=null;if(bellDecode?.controller)bellDecode.controller.abort();bellDecode=null;
}
function bellPreparationAllowed(){
 return bellRouteVisible()&&!bellVisualStill()&&!bellUnavailable()&&
  !root.hasAttribute("data-living-arrival")&&!shrine.hasAttribute("data-light-entry");
}
function* buildBellPatches(){
 const {left,top,width,height}=area;
 const make=(w=width,h=height)=>Object.assign(document.createElement("canvas"),{width:w,height:h});
 const source=make(),sample=source.getContext("2d",{willReadFrequently:true});yield;
 sample.drawImage(plate,left,top,width,height,0,0,width,height);yield;
 const base=sample.getImageData(0,0,width,height).data;yield;
 const patches=[];
 for(const bell of bells){
  const x=Math.max(0,Math.min(bell.box[0],bell.chain[0])-left-9),y=0;
  const w=Math.min(width-x,Math.max(bell.box[0]+bell.box[2],bell.chain[0]+bell.chain[2])-left-x+9);
  const h=Math.min(height,Math.max(bell.box[1]+bell.box[3],bell.chain[1]+bell.chain[3])+9);
  const mask=make(),mark=mask.getContext("2d",{willReadFrequently:true});yield;
  mark.translate(-left,-top);mark.fillStyle="#fff";mark.strokeStyle="#fff";mark.lineJoin="round";
  mark.lineWidth=11;mark.stroke(bell.p);mark.fill(bell.p);
  mark.lineWidth=7;mark.stroke(bell.chainSilhouette);mark.fill(bell.chainSilhouette);yield;
  let localX=x,localW=w,localH=h,core=mark.getImageData(x,y,w,h).data;yield;
  mark.lineWidth=15;mark.stroke(bell.p);
  mark.lineWidth=11;mark.stroke(bell.chainSilhouette);yield;
  let padded=mark.getImageData(x,y,w,h).data,touches=false;
  for(let row=0;row<h&&!touches;row++){
   const o=row*w*4;
   touches=(x>0&&padded[o+3]!==0)||(x+w<width&&padded[o+4*(w-1)+3]!==0);
  }
  yield;
  if(touches){
   localX=0;localW=width;localH=height;
   const fallback=make(),fm=fallback.getContext("2d",{willReadFrequently:true});yield;
   fm.translate(-left,-top);fm.fillStyle="#fff";fm.strokeStyle="#fff";fm.lineJoin="round";
   fm.lineWidth=11;fm.stroke(bell.p);fm.fill(bell.p);
   fm.lineWidth=7;fm.stroke(bell.chainSilhouette);fm.fill(bell.chainSilhouette);yield;
   core=fm.getImageData(0,0,width,height).data;yield;
   padded=mark.getImageData(0,0,width,height).data;yield;
  }
  const patch=make(localW,localH),paint=patch.getContext("2d"),backdrop=paint.createImageData(localW,localH),rgba=backdrop.data;yield;
  for(let row=0;row<localH;row++){
   const off=row*localW*4,baseOff=row*width*4;let px=0;
   while(px<localW){
    if(!padded[off+4*px+3]){px++;continue;}
    const start=px;
    while(px<localW&&padded[off+4*px+3])px++;
    const end=px-1,l=Math.max(0,start+localX-1),r=Math.min(width-1,end+localX+1);
    for(let i=start;i<=end;i++){
     const mix=(i+localX-l)/Math.max(1,r-l);
     for(let c=0;c<3;c++){
      const lv=(2*base[baseOff+4*l+c]+base[baseOff+4*Math.max(l-2,0)+c])/3;
      const rv=(2*base[baseOff+4*r+c]+base[baseOff+4*Math.min(r+2,width-1)+c])/3;
      rgba[off+4*i+c]=lv+(rv-lv)*mix;
     }
     rgba[off+4*i+3]=Math.max(core[off+4*i+3],Math.round(padded[off+4*i+3]*.42));
    }
   }
   if((row+1)%24===0)yield;
  }
  paint.putImageData(backdrop,0,0);yield;
  const local=make(w,h);yield;
  local.getContext("2d").drawImage(patch,x-localX,y,w,h,0,0,w,h);
  patches.push({canvas:local,x,y});yield;
 }
 return patches;
}
function failBellPreparation(key){
 if(key===bellSourceKey()||key===bellNativeURL()){
  cancelBellPreparation();bellFailure=bellNativeURL();cleanPlates=undefined;bellReadyKey=null;
  updateBellControl();
 }
}
function queueBellChunk(){
 if(bellTask||!bellWork||!bellPreparationAllowed())return;
 const ticket={id:null,kind:null};
 function run(deadline){
  if(bellTask!==ticket)return;
  bellTask=null;
  const work=bellWork;
  if(!work||work.key!==bellSourceKey()||!bellPreparationAllowed()){cancelBellPreparation();syncBellPreparation();return;}
  const began=performance.now();let steps=0;
  try{
   do{
    const next=work.iterator.next();steps++;
    if(next.done){
     if(bellWork===work&&work.key===bellSourceKey()&&bellPreparationAllowed()&&Array.isArray(next.value)&&next.value.length===bells.length){
      cleanPlates=next.value;bellReadyKey=work.key;bellWork=null;updateBellControl();
     }else{cancelBellPreparation();syncBellPreparation();}
     return;
    }
    // A timer fallback yields after each native operation. Real idle
    // callbacks may consume at most three and stop before the next one
    // if either the elapsed chunk or idle deadline is exhausted.
   }while(deadline&&steps<3&&performance.now()-began<6&&deadline.timeRemaining()>8);
  }catch{failBellPreparation(work.key);return;}
  queueBellChunk();
 }
 if(typeof window.requestIdleCallback==="function"&&typeof window.cancelIdleCallback==="function"){
  try{ticket.kind="idle";ticket.id=window.requestIdleCallback(run,{timeout:150});}
  catch{ticket.kind="timer";ticket.id=setTimeout(run,0);}
 }else{ticket.kind="timer";ticket.id=setTimeout(run,0);}
 bellTask=ticket;
}
// The four clean plates are exact PNG renditions of the existing native
// reconstruction, independently decoded and pinned against the original WebP.
// Only the visible Darshan route may request them. A failed/missing asset falls
// back to the existing detached reconstruction; the original shrine never changes.
const bellAssetSpecs=[
 {file:"bell-clean-403057985705dcc0.png",x:58,y:0,w:131,h:272,size:29783,sha:"b4d1d873e4edc6626cd0845fc5cedc554f1de724608928611a247474875abe58"},
 {file:"bell-clean-dfc8c0e5cd0fcd81.png",x:8,y:0,w:98,h:327,size:17600,sha:"9d92abe06c9a196229df0d0b4b3749b79630bf0c8b516a72ac05390bec495097"},
 {file:"bell-clean-625f22b3a62266ef.png",x:965,y:0,w:130,h:228,size:27666,sha:"1b1c04384088ec627c26504613c73d7bfb83f89cc9b84cf96b6d252e3c25567b"},
 {file:"bell-clean-d0c895b8adf63c14.png",x:912,y:0,w:107,h:324,size:31677,sha:"2514784bd25f6e0e0bc9cacb3fce0018635285aa567dcf7d9d1ce4e594e1ace9"}
];
async function loadBellAssetPatches(ticket){
 if(!globalThis.crypto?.subtle||typeof createImageBitmap!=="function")throw Error("Native lossless decoding unavailable");
 const source=new URL(bellNativeURL(),document.baseURI);
 if(source.origin!==location.origin||source.search||source.hash||!source.pathname.endsWith("/assets/living-light/c143acafc1a27244.webp"))throw Error("Unapproved bell source");
 const stillCurrent=()=>bellDecode===ticket&&ticket.key===bellSourceKey()&&bellPreparationAllowed()&&!ticket.controller.signal.aborted;
 const tasks=await Promise.allSettled(bellAssetSpecs.map(async spec=>{
  if(!stillCurrent())throw Error("Stale bell route");
  const url=new URL(spec.file,source);
  const response=await fetch(url,{signal:ticket.controller.signal,redirect:"error",credentials:"same-origin",cache:"force-cache"});
  if(!response.ok||!stillCurrent())throw Error("Bell artwork unavailable");
  const bytes=await response.arrayBuffer();
  if(bytes.byteLength!==spec.size)throw Error("Bell artwork size mismatch");
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
  if(digest!==spec.sha||!stillCurrent())throw Error("Bell artwork integrity mismatch");
  const bitmap=await createImageBitmap(new Blob([bytes],{type:"image/png"}));
  try{
   if(!stillCurrent()||bitmap.width!==spec.w||bitmap.height!==spec.h)throw Error("Bell artwork dimensions/staleness");
   const canvas=document.createElement("canvas");canvas.width=spec.w;canvas.height=spec.h;
   canvas.getContext("2d").drawImage(bitmap,0,0);
   return {canvas,x:spec.x,y:spec.y};
  }finally{bitmap.close();}
 }));
 if(!stillCurrent()||tasks.some(v=>v.status!=="fulfilled"))throw Error("Bell artwork asset preparation failed");
 return tasks.map(v=>v.value);
}
function syncBellPreparation(){
 if(!bellRouteVisible())stopOffscreenBell();
 syncBellMotionWatch();updateBellControl();
 if(!bellPreparationAllowed()){cancelBellPreparation();return;}
 if(bellReady())return;
 const key=bellSourceKey();if(!key)return;
 if(bellWork&&bellWork.key!==key)cancelBellPreparation();
 if(bellWork){queueBellChunk();return;}
 if(bellDecode?.key===key)return;
 const ticket={key,controller:new AbortController()};bellDecode=ticket;syncBellMotionWatch();
 Promise.resolve().then(()=>typeof plate.decode==="function"?plate.decode():undefined).then(async()=>{
  if(bellDecode!==ticket)return;
  try{
   const plates=await loadBellAssetPatches(ticket);
   if(bellDecode!==ticket)return;
   bellDecode=null;
   if(key!==bellSourceKey()||!bellPreparationAllowed()){syncBellPreparation();return;}
   cleanPlates=plates;bellReadyKey=key;updateBellControl();
  }catch{
   if(bellDecode!==ticket)return;
   bellDecode=null;
   if(key!==bellSourceKey()||!bellPreparationAllowed()){syncBellPreparation();return;}
   bellWork={key,iterator:buildBellPatches()};queueBellChunk();
  }
 }).catch(()=>{if(bellDecode===ticket)failBellPreparation(key);});
}
function invalidateBellSource(){
 cancelBellPreparation();cleanPlates=undefined;bellReadyKey=null;bellFailure=null;stopOriginalBell();
 syncBellPreparation();
}
new MutationObserver(syncBellPreparation).observe(root,{attributeFilter:["data-room-active","data-living-arrival","data-still"]});
new MutationObserver(syncBellPreparation).observe(shrine,{attributeFilter:["data-light-entry","hidden"]});
new MutationObserver(invalidateBellSource).observe(plate,{attributeFilter:["src","srcset","sizes"]});
document.addEventListener("visibilitychange",syncBellPreparation);
reduce.addEventListener("change",syncBellPreparation);
plate.addEventListener("load",invalidateBellSource);
plate.addEventListener("error",()=>{invalidateBellSource();failBellPreparation(bellNativeURL());});
window.addEventListener("pagehide",()=>{bellPageSuspended=true;syncBellPreparation();});
window.addEventListener("pageshow",()=>{bellPageSuspended=false;syncBellPreparation();});

// Every existing strike contributes an independently damped impulse; preserve its
// ordering and the established eight-second duration. Narrow motion keeps the brass
// bells weighty and suspended, rather than rigid cutouts sweeping across the shrine.
const bellSwaySeconds=8;
const visualStrikes=bells.map((_,index)=>bellProgram.flatMap((chapter,k)=>chapter.filter(([,i])=>i===index).map(([offset,,strength])=>[4*k+offset,strength])));
function bellAngle(b,index,t,gentle){
 const force=visualStrikes[index].reduce((sum,[at,strength],n)=>{
  const age=t-at;
  if(age<0)return sum;
  return sum+(n%2?-1:1)*strength*Math.sin(age*b.rate)*Math.exp(-1.4*age);
 },0);
 const fade=Math.min(1,Math.max(0,(bellSwaySeconds-t)/.45));
 return Math.sign(b.amp)*Math.max(-.032,Math.min(.032,.026*force))*fade*(gentle?.3:1);
}
let swingFrame=0;
function stopOriginalBell(){
 cancelAnimationFrame(swingFrame);swingFrame=0;
 bellCanvas.style.visibility="hidden";delete bellCanvas.dataset.swing;
}
function stopOffscreenBell(){
 ++bellActionGeneration;stopOriginalBell();stopBellAudio(true);
}
function ringOriginalBell(clock=null){
 stopOriginalBell();
 if(!ctx||!bellReady()||bellVisualStill()||!bellRouteVisible())return;
 const backdrops=cleanPlates;
 const started=performance.now();
 function advance(now){
  const t=clock?.context.state==='running'?Math.max(0,clock.context.currentTime-clock.start):(now-started)/1000;
  if(t>=bellSwaySeconds||bellVisualStill()||!bellRouteVisible()){stopOriginalBell();if(bellVisualStill()){if(reduce.matches||bellRouteMotion?.matches)applyMotion();syncBellPreparation();}return;}
  const gentle=root.hasAttribute("data-gentle-motion");
  const moving=bells.map((b,index)=>({b,index,angle:bellAngle(b,index,t,gentle)}));
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,area.width,area.height);
  const active=moving.filter(({angle})=>Math.abs(angle)>.00045);
  for(const {index,angle} of active){
   const patch=backdrops[index];
   ctx.globalAlpha=Math.min(1,Math.abs(angle)/.002);ctx.drawImage(patch.canvas,patch.x,patch.y);ctx.globalAlpha=1;
  }
  ctx.setTransform(1,0,0,1,-area.left,-area.top);
  function drawPart(path, box){
   const [x,y,w,h]=box;
   ctx.save();ctx.clip(path);
   ctx.drawImage(plate,x,y,w,h,x,y,w,h);ctx.restore();
  }
  for(const {b,angle} of active){
   const [px,py]=b.pivot;
   ctx.save();ctx.globalAlpha=Math.min(1,Math.abs(angle)/.002);ctx.translate(px,py);ctx.rotate(angle);
   ctx.scale(Math.cos(angle*2),1);ctx.translate(-px,-py);
   drawPart(b.chainSilhouette,b.chain);
   drawPart(b.p,b.box);ctx.restore();
  }
  bellCanvas.style.visibility=active.length?"visible":"hidden";
  bellCanvas.dataset.swing=moving.map(({angle})=>angle.toFixed(4)).join(",");
  swingFrame=requestAnimationFrame(advance);
 }
 swingFrame=requestAnimationFrame(advance);
}
new MutationObserver(()=>{
 if(root.hasAttribute('data-still'))stopOriginalBell();
}).observe(root,{attributeFilter:['data-still']});
window.addEventListener('hashchange',()=>{
 if(!bellRouteVisible())stopOffscreenBell();
});
syncBellPreparation();

const bigger=document.querySelector('#large-reading');bigger.onclick=()=>{const on=bigger.getAttribute('aria-pressed')==='false';bigger.setAttribute('aria-pressed',String(on));document.querySelector('.folio').classList.toggle('big',on);};

root.dataset.tone='midnight';
const light=document.querySelector('#light-mode');
function chooseLight(on){root.toggleAttribute('data-light',on);document.querySelector('#living-chrome-colour').content=on?'#aebed1':'#102642';light.setAttribute('aria-pressed',String(on));document.querySelector('#mode-desc').textContent=on?'Soft':'Dark';}
let savedMode='';try{savedMode=localStorage.getItem('dhc-blend-display');}catch{}
chooseLight(savedMode!=='dark');
light.addEventListener('click',()=>{const on=!root.hasAttribute('data-light');chooseLight(on);try{localStorage.setItem('dhc-blend-display',on?'light':'dark');}catch{}});


const comfort=document.getElementById('screen-comfort'), comfortSheet=document.getElementById('screen-comfort-dialog');
const easyInput=document.getElementById('home-easy-mode');
const sizeInputs=[...comfortSheet.querySelectorAll('input[name="comfort-size"]')];
const knownSizes=['normal','large','largest'];
function localRead(key){try{return localStorage.getItem(key)}catch{return null}}
function localWrite(key,value){try{localStorage.setItem(key,value)}catch{}}
function setComfortSize(value){
 if(!knownSizes.includes(value))value='normal';
 if(value==='normal')root.removeAttribute('data-comfort');else root.dataset.comfort=value;
 sizeInputs.forEach(input=>input.checked=input.value===value);
 move(current());
}
const liveComfortKey='abp-a11y';
function sharedDisplay(){
 if(volatileDisplay)return volatileDisplay;
 const raw=localRead(liveComfortKey);
 if(raw===null)return null;
 try{const p=JSON.parse(raw);return p&&typeof p==='object'&&!Array.isArray(p)?p:null;}catch{return null;}
}
function saveDisplayChange(key,value,other={}){
 const p=sharedDisplay()||{
  ...(knownSizes.indexOf(localRead('dhc-preview-comfort-size'))>0&&{text:knownSizes.indexOf(localRead('dhc-preview-comfort-size'))}),
  ...(localRead('dhc-preview-contrast')==='yes'&&{contrast:true}),
  ...(localRead('dhc-preview-comfort-still')==='yes'&&{motion:true})
 };
 if(value||key==='motion')p[key]=value;else delete p[key];
 Object.assign(p,other);
 try{localStorage.setItem(liveComfortKey,JSON.stringify(p));volatileDisplay=null;}catch{volatileDisplay=p;}
}
function restoreSharedDisplay(){
 const p=sharedDisplay();
 const oldSize=localRead('dhc-preview-comfort-size');
 const oldContrast=localRead('dhc-preview-contrast')==='yes';
 const text=Number(p?.text);
 const size=text===1?'large':([2,3].includes(text)?'largest':(p?'normal':oldSize));
 const easy=p?.easy===true;
 root.toggleAttribute('data-easy',easy);
 easyInput.checked=easy;
 setComfortSize(easy?'largest':size);
 sizeInputs.forEach(input=>input.checked=input.value===(knownSizes.includes(size)?size:'normal'));
 clearContrast(easy||(p?p.contrast===true:oldContrast));
 contrastButton.disabled=easy;
 applyMotion();
}
sizeInputs.forEach(input=>input.addEventListener('change',()=>{
 if(!input.checked)return;
 saveDisplayChange('text',knownSizes.indexOf(input.value));
 restoreSharedDisplay();
}));
if(typeof comfortSheet.showModal==='function'){comfort.hidden=false;comfort.onclick=()=>comfortSheet.showModal();}

const readerState=globalThis.hdcLocalState?.createReader();
const verseButton=document.getElementById('save-preview-verse');
const verseStatus=document.getElementById('verse-saved-status');
const verseTarget=document.getElementById('preview-verse');
const versePath=new URL('reader/bhagavad-gita/chapter-2/',document.baseURI).pathname;
function updateVerse(saved){
 verseButton.setAttribute('aria-pressed',String(saved));
 document.getElementById('resume-verse').hidden=!saved;
 document.getElementById('resume-from-library').hidden=!saved;
}
function refreshVerse(){
 try{updateVerse(globalThis.hdcLocalState?.readReaderWithLegacyBookmark(versePath).bookmark===true);}
 catch{updateVerse(readerState?.snapshot().bookmark===true);}
}
verseButton.hidden=!readerState;
refreshVerse();
verseButton.onclick=()=>{
 try{
  const current=readerState.get(),want=current.bookmark!==true;
  const result=readerState.write({...current,bookmark:want,...(want?{lastPassage:'gita-2-47',lastReadingPath:versePath}:{})});
  updateVerse(result.value.bookmark);
  verseStatus.textContent=!result.persisted?'Storage is unavailable. This change works for this visit only.':want?'Verse bookmarked in Sacred Reader on this device.':'Sacred Reader bookmark removed.';
 }catch{verseStatus.textContent='The saved Reader record could not be updated. It was not overwritten.';}
};
addEventListener('storage',event=>{if(event.key==='hdc-reader-v1'||event.key===null)refreshVerse();});
addEventListener('pageshow',refreshVerse);
document.querySelectorAll('[data-resume-verse]').forEach(link=>link.addEventListener('click',e=>{
 e.preventDefault();
 if(location.hash!=='#reader')location.hash='reader';
 select();
 requestAnimationFrame(()=>{verseTarget.focus({preventScroll:true});verseTarget.scrollIntoView({block:'nearest'});});
}));

const contrastButton=document.getElementById('contrast-toggle'), quietButton=document.getElementById('reader-focus-toggle');
function clearContrast(on){
 root.toggleAttribute('data-clear',on);
 contrastButton.setAttribute('aria-pressed',String(on));
}
function quietReader(on){
 root.toggleAttribute('data-reading-focus',on);
 quietButton.setAttribute('aria-pressed',String(on));
}
restoreSharedDisplay();
easyInput.addEventListener('change',()=>{saveDisplayChange('easy',easyInput.checked);restoreSharedDisplay();});
addEventListener('storage',event=>{if(event.key===liveComfortKey||event.key===null)restoreSharedDisplay();});
addEventListener('pageshow',restoreSharedDisplay);
quietReader(localRead('dhc-preview-quiet-reader')==='yes');
contrastButton.onclick=()=>{
 const on=!root.hasAttribute('data-clear');clearContrast(on);
 saveDisplayChange('contrast',on);
};
quietButton.hidden=false;
quietButton.onclick=()=>{
 const on=!root.hasAttribute('data-reading-focus');quietReader(on);
 localWrite('dhc-preview-quiet-reader',on?'yes':'no');
};

function addSceneWash(scene){
 if(scene.querySelector('.scene-wash'))return;
 const art=scene.querySelector('.feature-art img');if(!art)return;
 const wash=document.createElement('span');wash.className='scene-wash';wash.setAttribute('aria-hidden','true');
 wash.style.setProperty('--echo','url("'+art.src+'")');scene.prepend(wash);
}
document.querySelectorAll('.gallery').forEach(scene=>{
 if(!scene.closest('[data-room="library"]'))addSceneWash(scene);
});

// The optional guide points to the real offering controls, never starts one.
const darshanGuide = shrine.querySelector('[data-darshan-guide]');
if (darshanGuide) {
 const targets = new Set(['diya','temple-bell','offer-flowers']);
 for (const button of darshanGuide.querySelectorAll('[data-guide-focus]')) {
  if (!targets.has(button.dataset.guideFocus)) continue;
  const target = shrine.querySelector('#'+button.dataset.guideFocus);
  if (!target) continue;
  button.hidden = false;
  button.addEventListener('click', () => target.focus());
 }
 const close = darshanGuide.querySelector('[data-guide-close]');
 close.hidden = false;
 close.addEventListener('click', () => {
  darshanGuide.open = false;
  darshanGuide.querySelector('summary').focus();
 });
}
