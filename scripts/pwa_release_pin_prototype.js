// Fixture only. Prepended to the generated worker by test_pwa_release_pin_browser.
// Exercise persisted client-owned package pins without changing the real site.
const qaPrefix='qa-release-shell-', qaLedger='qa-pin-ledger', qaReleases=['A','B','C'];
const qaProtected=['stylesheets/practice.css','assets/panchang/panchang-app.mjs'];
const qaScope=new URL(self.registration.scope);
const qaUrl=path=>new URL(path,qaScope).href;
const qaKey=id=>qaUrl('__qa_pin__/'+encodeURIComponent(id));
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(qaPrefix+qaRelease);
  await cache.addAll(qaProtected.map(part=>new Request(qaUrl(part),{cache:'reload'})));
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const keep=qaReleases.slice(Math.max(0,qaReleases.indexOf(qaRelease)-1),qaReleases.indexOf(qaRelease)+1);
  for(const version of qaReleases)if(!keep.includes(version))await caches.delete(qaPrefix+version);
  const ledger=await caches.open(qaLedger);
  const existing=new Set((await self.clients.matchAll({type:'window',includeUncontrolled:true})).map(c=>qaKey(c.id)));
  for(const key of await ledger.keys())if(!existing.has(key.url))await ledger.delete(key);
})()));
self.addEventListener('fetch',event=>{
  const req=event.request, requestUrl=new URL(req.url);
  if(req.method!=='GET'||requestUrl.origin!==qaScope.origin||!requestUrl.pathname.startsWith(qaScope.pathname))return;
  const relative=requestUrl.pathname.slice(qaScope.pathname.length);
  if(req.mode==='navigate'&&relative==='reader/'&&event.resultingClientId){
    event.stopImmediatePropagation();
    event.respondWith((async()=>{
      const response=await networkFirst(req,true);
      const version=response.headers.get('X-QA-Release');
      const complete=version&&qaReleases.includes(version)&&await caches.has(qaPrefix+version);
      if(!response.ok||!complete)return new Response('Fixture: matching release unavailable',{status:409});
      await (await caches.open(qaLedger)).put(qaKey(event.resultingClientId),new Response(version));
      return response;
    })());
  }else if(qaProtected.includes(relative)){
    event.stopImmediatePropagation();
    event.respondWith((async()=>{
      const pin=event.clientId&&await (await caches.open(qaLedger)).match(qaKey(event.clientId));
      if(!pin)return relative.startsWith('assets/panchang/')?
        (await (await caches.open(SHELL_CACHE)).match(req))||fetch(req):staleWhileRevalidate(req);
      const version=await pin.text(), key=qaPrefix+version;
      const asset=qaReleases.includes(version)&&await caches.has(key)&&await (await caches.open(key)).match(qaUrl(relative));
      return asset||new Response('Fixture: matching release unavailable',{status:409});
    })());
  }
});
