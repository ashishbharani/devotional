(() => {
 const doc=document.documentElement;
 const query=matchMedia('(prefers-reduced-motion:reduce)');
 const replay=document.getElementById('replay-scene');
 let current='', moving=null, raf=0, release=0;
 const paused=()=>query.matches||doc.matches('[data-still],[data-clear],[data-gentle-motion]');
 function clear(){
   cancelAnimationFrame(raf);clearTimeout(release);
   moving?.removeAttribute('data-light-entry');moving=null;doc.removeAttribute('data-living-arrival');
 }
 function launch(room) {
   clear();
   if(paused()||!room||room.id==='reader')return;
   const animationRoom=room;
   raf=requestAnimationFrame(()=>{
    // A second frame makes repeat plays reliably re-arm the CSS timeline.
    raf=requestAnimationFrame(()=>{
     if(paused()||animationRoom.hidden)return;
     moving=animationRoom;moving.dataset.lightEntry='';doc.dataset.livingArrival='';
     release=setTimeout(clear,2100);
    });
   });
 }
 function sync(first=false){
   const next=doc.dataset.roomActive||'darshan';
   const changed=current!==next;
   current=next;
   replay.hidden=paused()||next==='reader';
   if(paused()||next==='reader')clear();
   else if(changed&&(!first||document.visibilityState==='visible'))launch(document.getElementById(next));
 }
 new MutationObserver(()=>sync()).observe(doc,{attributeFilter:['data-room-active','data-still','data-clear','data-gentle-motion']});
 query.addEventListener('change',()=>sync());
 replay.addEventListener('click',()=>{document.getElementById('screen-comfort-dialog')?.close();launch(document.getElementById(current));});
 // Non-blocking, silent arrival lighting; art and controls are immediately usable.
 sync(true);
})();
