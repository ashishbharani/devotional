/* Responsive atlas thumbnails derived from the unchanged approved room art. */
(() => {
 const root=document.documentElement;
 const links=[...document.querySelectorAll('.atlas-tile')];
 const sources={"find":{"320":"assets/images/dhc-atlas-find-320-5ad4921da782b99f.webp","480":"assets/images/dhc-atlas-find-480-8014299ba6261b05.webp","640":"assets/images/dhc-atlas-find-640-08774b05737443e4.webp"},"reader":{"320":"assets/images/dhc-atlas-reader-320-09a8c356d6c1fece.webp","480":"assets/images/dhc-atlas-reader-480-4d1af87ba9c6180b.webp","640":"assets/images/dhc-atlas-reader-640-95841a389f057996.webp"},"panchang":{"320":"assets/images/dhc-atlas-panchang-320-053cb5c9e9390f41.webp","480":"assets/images/dhc-atlas-panchang-480-862435cd3a69e6f5.webp","640":"assets/images/dhc-atlas-panchang-640-3f52e49a06f4541f.webp"}};
 const sizes='auto, (max-width:620px) 40vw, (max-width:900px) 29vw, 17vw';
 for(const link of links){
   if(link.querySelector('.atlas-thumb img')) continue;
   const id=link.dataset.roomLink;
   const original=document.querySelector('#'+id+' :is(.temple-shot img,.feature-art img,.reader-lamp-scene img)');
   if(!original) continue;
   const img=document.createElement('img');
   img.alt='';img.decoding='async';img.loading='lazy';
   img.setAttribute('width',original.getAttribute('width'));
   img.setAttribute('height',original.getAttribute('height'));
   const variants=sources[id];
   if(variants && root.dataset.roomActive!==id){
     img.sizes=sizes;
     img.srcset=Object.entries(variants).map(([w,path])=>path+' '+w+'w').join(', ');
     img.src=variants[320];
   } else img.src=original.src;
   link.querySelector('.atlas-thumb').append(img);
 }
 function setRoom(){
   for(const link of links){
     if(link.dataset.roomLink===root.dataset.roomActive)link.setAttribute('aria-current','location');
     else link.removeAttribute('aria-current');
   }
 }
 new MutationObserver(setRoom).observe(root,{attributeFilter:['data-room-active']});
 setRoom();
})();
