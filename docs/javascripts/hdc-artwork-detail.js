(() => {
  'use strict';
  let pendingHistoryReturn = null;
  // Keep only the last public artwork return target in this tab, not a
  // browsing history. Material replaces history.state and can erase the
  // fragment; full-document Back also loses the outgoing detail DOM.
  const returnKey = 'dhc.artwork.return.v1';
  let memoryReturn = null;
  let initialRender = true;
  const browseControllers = new WeakMap();
  let activeBrowse = null;
  const categoryReturnKey = "dhc.deity.category.return.v1";
  let memoryCategoryReturn = null, pendingCategoryReturn = null;
  const categoryPath = path => path.endsWith("/categories/01-deities-sub-deities-and-divine-forms/");
  function categoryDetailPath(path, detail) {
    if(!categoryPath(path)||typeof detail!=="string")return false;
    if(detail.startsWith(path)&&detail!==path)return true;
    const gallery=path.replace(/categories\/01-deities-sub-deities-and-divine-forms\/$/,"tools/art-gallery/");
    return detail.startsWith(gallery)&&/^[a-z0-9-]+\/$/.test(detail.slice(gallery.length));
  }
  function readCategoryReturn() {
    try { return JSON.parse(sessionStorage.getItem(categoryReturnKey) || "null"); }
    catch (_) { return memoryCategoryReturn; }
  }
  function writeCategoryReturn(value) {
    memoryCategoryReturn=value;
    try { if(value) sessionStorage.setItem(categoryReturnKey,JSON.stringify(value)); else sessionStorage.removeItem(categoryReturnKey); } catch (_) {}
  }
  function readReturn() {
    try { return JSON.parse(sessionStorage.getItem(returnKey) || 'null'); }
    catch (_) { return memoryReturn; }
  }
  function writeReturn(value) {
    memoryReturn = value;
    try {
      if (value) sessionStorage.setItem(returnKey, JSON.stringify(value));
      else sessionStorage.removeItem(returnKey);
    } catch (_) { /* inaccessible tab storage: keep same-document fallback */ }
  }
  function authoredReturn() {
    return Array.from(document.querySelectorAll('.md-content__inner a[href*="#gallery-card-"]'))
      .map(anchor => {
        const match = /^#(gallery-card-([a-z0-9-]+))$/.exec(anchor.hash);
        if (!match || anchor.origin !== location.origin ||
            !anchor.pathname.endsWith('/tools/art-gallery/')) return null;
        return {path:anchor.pathname, detail:anchor.pathname+match[2]+'/', id:match[1]};
      }).find(Boolean);
  }
  function validReturn(value) {
    return value && typeof value.path === 'string' && value.path === location.pathname &&
      value.path.endsWith('/tools/art-gallery/') &&
      /^gallery-card-[a-z0-9-]+$/.test(value.id || '') &&
      value.detail === value.path + value.id.slice(13) + '/';
  }
  function armHistoryReturn(value) {
    if (!validReturn(value)) return;
    pendingHistoryReturn = {path:value.path,id:value.id};
    const hash='#'+value.id;
    if (location.hash !== hash) {
      try { history.replaceState(history.state, '', hash); } catch (_) { /* native Back */ }
    }
  }
  const cancelPendingHistory = () => { pendingHistoryReturn = null; };
  for (const type of ['pointerdown', 'touchstart', 'wheel', 'keydown']) {
    window.addEventListener(type, cancelPendingHistory, {capture: true, passive: true});
  }
  function restoreGalleryCard() {
    // Keep the ordinary same-origin fragment usable without script. The
    // Material in-place swap can scroll without focusing the incoming card.
    const path = location.pathname;
    if (pendingHistoryReturn && pendingHistoryReturn.path !== path) cancelPendingHistory();
    const returning = pendingHistoryReturn;
    const id = returning?.id || /^#(gallery-card-[a-z0-9-]+)$/.exec(location.hash)?.[1];
    const card = id && document.getElementById(id);
    if (!card?.matches('.dhc-art-grid > .dhc-art-return-target')) return;
    if (card.hidden) {
      // A restored card must be reachable even when a bfcache document retained filters.
      const controller = browseControllers.get(card.parentElement);
      if (controller) controller.revealCard(card);
      else document.querySelector('[data-gallery-reset]')?.click();
    }
    requestAnimationFrame(() => {
      if (!card.isConnected || location.pathname !== path ||
          (returning ? pendingHistoryReturn !== returning : location.hash !== '#' + id)) return;
      // Heading tracking may have rewritten the fragment between the history
      // event and this render. The pending card is bound to this exact path.
      if (returning) cancelPendingHistory();
      card.focus({preventScroll: true});
      card.scrollIntoView({block: 'start', inline: 'nearest', behavior: 'instant'});

      // Images, fonts and Material's history scroll may settle after the
      // in-place swap. Keep the focused return card visible only while
      // settling, and cease immediately on any new interaction.
      const events = ['pointerdown', 'touchstart', 'wheel', 'keydown'];
      let stopped = false, observer, timeout;
      const checks = [];
      const stop = () => {
        if (stopped) return;
        stopped = true;
        observer?.disconnect();
        checks.forEach(clearTimeout);
        clearTimeout(timeout);
        events.forEach(type => window.removeEventListener(type, stop, true));
        window.removeEventListener('popstate', stop, true);
      };
      const keepVisible = () => {
        if (stopped) return;
        if (!card.isConnected || location.pathname !== path ||
            document.activeElement !== card) return stop();
        const box = card.getBoundingClientRect();
        const header = document.querySelector('.abp-navigation-shell')
          ?.getBoundingClientRect().bottom ?? 0;
        if (box.top < header - 2 || box.top >= innerHeight * .8) {
          card.scrollIntoView({block: 'start', inline: 'nearest', behavior: 'instant'});
        }
      };
      events.forEach(type => window.addEventListener(type, stop, {capture: true, passive: true}));
      window.addEventListener('popstate', stop, true);
      if ('ResizeObserver' in window) {
        observer = new ResizeObserver(keepVisible);
        observer.observe(card.parentElement);
        observer.observe(document.documentElement);
      }
      for (const delay of [100, 350, 1000, 2200, 4000, 6000, 8000, 10000]) checks.push(setTimeout(keepVisible, delay));
      timeout = setTimeout(stop, 10500);
    });
  }
  // Material's heading tracking can replace the saved fragment after a
  // return. When history brings an open artwork back to its own gallery,
  // recover the exact card from the artwork's authored return link before
  // Material reads the new location. No extra history entry is created.
  window.addEventListener('popstate', () => {
    cancelPendingHistory();
    const authored = authoredReturn();
    armHistoryReturn(validReturn(authored) ? authored : readReturn());
    // If the browser restored the document before this event, the card is
    // already present; otherwise document$ handles it on the incoming render.
    if (pendingHistoryReturn) restoreGalleryCard();
    const categoryReturn=readCategoryReturn();
    if (categoryReturn?.path===location.pathname && categoryPath(location.pathname)) {
      pendingCategoryReturn=categoryReturn;
      restoreCategoryCard();
    }
  }, true);
  // Give the existing gallery history entry the card's fragment before a
  // same-tab detail navigation. Material restores the old URL on browser Back;
  // the fragment lets the existing return handler restore the right card.
  document.addEventListener('click', event => {
    if (event.button !== 0 || event.defaultPrevented || event.ctrlKey || event.metaKey ||
        event.shiftKey || event.altKey) return;
    const link = event.target.closest?.('a[href]');
    if (!link || link.hasAttribute('download') ||
        (link.target && link.target !== '_self')) return;
    const group = link.closest('[data-deity-grid="category"] > .abp-group');
    if (group?.id && categoryPath(location.pathname)) {
      const url=new URL(link.href,location.href);
      if(url.origin===location.origin && categoryDetailPath(location.pathname,url.pathname) && /^deity-card-[a-z0-9-]+$/.test(group.id)) {
        writeCategoryReturn({path:location.pathname,detail:url.pathname,id:group.id});
      }
    }
    const card = link.closest('.dhc-art-grid > .dhc-art-return-target');
    const slug = /^gallery-card-([a-z0-9-]+)$/.exec(card?.id || '')?.[1];
    if (!slug) return;
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin ||
        url.pathname !== location.pathname.replace(/\/?$/, '/') + slug + '/') return;
    writeReturn({path:location.pathname,detail:url.pathname,id:card.id});
    try {
      history.replaceState(history.state, '', '#' + card.id);
    } catch (_) {
      // A denied history update must not interfere with opening the artwork.
    }
  }, true);
  function restoreCategoryCard() {
    const returning=pendingCategoryReturn;
    if(!returning || returning.path!==location.pathname || !categoryPath(location.pathname) ||
       !/^deity-card-[a-z0-9-]+$/.test(returning.id||'') || !categoryDetailPath(returning.path,returning.detail)) return;
    const card=document.getElementById(returning.id), controller=card && browseControllers.get(card.parentElement);
    if(!controller) return;
    controller.revealCard(card);
    const disclosure=card.querySelector(".dhc-deity-disclosure");
    if(disclosure)disclosure.open=true;
    pendingCategoryReturn=null;writeCategoryReturn(null);
    requestAnimationFrame(()=>{
      if(card.isConnected && location.pathname===returning.path){
        card.focus({preventScroll:true});card.scrollIntoView({block:'start',inline:'nearest',behavior:'instant'});
      }
    });
  }
  function initGallery() {
    if(activeBrowse && !activeBrowse.grid.isConnected){activeBrowse.cleanup();activeBrowse=null;}
    const panel = document.querySelector('[data-deity-browser]');
    if (!panel) return;
    const mode=panel.dataset.deityBrowser;
    if(!['gallery','category'].includes(mode)) return;
    const grid=document.querySelector(`[data-deity-grid="${mode}"]`);
    const search = panel.querySelector('[data-gallery-search]');
    const versions = panel.querySelector('[data-gallery-versions]');
    const reset = panel.querySelector('[data-gallery-reset]');
    const count = panel.querySelector('[data-gallery-count]');
    const size=panel.querySelector('[data-browse-size]'),view=panel.querySelector('[data-browse-view]');
    if(!grid || !search || !versions || !reset || !count || !size || !view || browseControllers.has(grid)) return;
    const cards=Array.from(grid.children).filter(card=>card.hasAttribute('data-gallery-name'));
    const pagers=Array.from(document.querySelectorAll(`[data-browse-pagination="${mode}"]`));
    const pageStatus=panel.querySelector('[data-browse-page]');
    if(!pagers.length || !pageStatus) return;
    const choices=['10','15','25','30','50'], views=['thumbnails','list'];
    const prefsKey='dhc.deity.browser.v1.'+mode;
    let prefs={};
    try { const obj=JSON.parse(localStorage.getItem(prefsKey)||'{}');if(obj&&typeof obj==='object')prefs=obj; } catch (_) {}
    const defaultView=()=> 'thumbnails'; // image-first on every viewport; explicit saved list still works
    let chosenView=views.includes(prefs.view)?prefs.view:null;
    size.value=choices.includes(String(prefs.size))?String(prefs.size):'15';
    view.value=chosenView||defaultView();
    const savePrefs=()=>{
      // Only public display preferences, not search terms or browsing history.
      try{localStorage.setItem(prefsKey,JSON.stringify({size:Number(size.value),...(chosenView?{view:chosenView}:{})}));}catch(_){}
    };
    const normalize = value => String(value||'').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();
    const names = cards.map(card => normalize(card.dataset.galleryName));
    let page=0, matched=[];
    const pageSize=()=>Number(choices.includes(size.value)?size.value:'15');
    function matching(){
      const terms=normalize(search.value).split(/\s+/).filter(Boolean);
      return cards.filter((card,i)=>{
        const n=Number(card.dataset.galleryVariants);
        const selected=versions.value==='all'||(versions.value==='multiple'&&n>1)||
          (versions.value==='single'&&n===1)||(versions.value==='missing'&&n===0);
        return selected&&terms.every(term=>names[i].includes(term));
      });
    }
    function render({focus=false}={}){
      matched=matching();
      const n=pageSize(), pages=Math.max(1,Math.ceil(matched.length/n));
      page=Math.min(Math.max(0,page),pages-1);
      grid.dataset.view=view.value;
      const visible=new Set(matched.slice(page*n,(page+1)*n));
      // Only the current page's actual thumbnail gets a source. No-JS uses
      // native lazy images, list mode avoids new gallery image requests.
      const showPortraits=mode==='category'||view.value==='thumbnails';
      cards.forEach(card=>{
        const show=visible.has(card);card.hidden=!show;
        const portrait=card.querySelector('img[data-deity-src]');
        if(portrait){
          portrait.hidden=!(show&&showPortraits);
          if(show&&showPortraits&&!portrait.hasAttribute('src')) portrait.setAttribute('src',portrait.dataset.deitySrc);
        }
      });
      const artwork=matched.reduce((sum,card)=>sum+Number(card.dataset.galleryVariants),0);
      const illustrated=matched.filter(card=>Number(card.dataset.galleryVariants)>0).length;
      count.textContent=matched.length ?
        `${matched.length} of ${cards.length} deities · ${mode==='category'?illustrated+' illustrated':artwork+' artwork versions'}` :
        mode==='gallery'?'No artwork matches. Clear filters or try another name.':'No deities match. Clear filters or try another name.';
      const range=matched.length?`${page*n+1}–${Math.min((page+1)*n,matched.length)} of ${matched.length} · Page ${page+1} of ${pages}`:'0 deities';
      for(const pager of pagers){
        pager.hidden=false;
        pager.querySelector('[data-browse-page]').textContent=range;
        pager.querySelector('[data-browse-prev]').disabled=page===0;
        pager.querySelector('[data-browse-next]').disabled=page>=pages-1;
      }
      if(focus){pageStatus.focus({preventScroll:true});panel.scrollIntoView({block:'start',inline:'nearest',behavior:'instant'});}
    }
    function revealCard(card){
      if(!cards.includes(card))return false;
      let choices=matching(), index=choices.indexOf(card);
      if(index<0){search.value='';versions.value='all';choices=matching();index=choices.indexOf(card);}
      if(index<0)return false;
      page=Math.floor(index/pageSize());render();return true;
    }
    browseControllers.set(grid,{revealCard});
    search.addEventListener('input',()=>{page=0;render();});
    versions.addEventListener('change',()=>{page=0;render();});
    reset.addEventListener('click',()=>{search.value='';versions.value='all';page=0;render();});
    size.addEventListener('change',()=>{page=0;savePrefs();render();});
    view.addEventListener('change',()=>{chosenView=view.value;savePrefs();render();});
    for(const pager of pagers){
      pager.querySelector('[data-browse-prev]').addEventListener('click',()=>{page--;render({focus:true});});
      pager.querySelector('[data-browse-next]').addEventListener('click',()=>{page++;render({focus:true});});
    }
    // A default changes with viewport only before the visitor selects a view.
    const mq=matchMedia('(max-width:600px)');
    const followWidth=()=>{if(!grid.isConnected){mq.removeEventListener?.('change',followWidth);return;}if(!chosenView){view.value=defaultView();render();}};
    mq.addEventListener?.('change',followWidth);
    activeBrowse={grid,cleanup:()=>mq.removeEventListener?.('change',followWidth)};
    panel.hidden=false;
    // Reveal a deep-linked card before assigning thumbnail sources to the
    // default page. A return to page ten should not load page one's artwork.
    const hash=(mode==='category'?/^#(deity-card-[a-z0-9-]+)$/:/^#(gallery-card-[a-z0-9-]+)$/).exec(location.hash)?.[1];
    const target=hash&&document.getElementById(hash);
    const categoryTarget=pendingCategoryReturn?.path===location.pathname&&document.getElementById(pendingCategoryReturn.id);
    if(!(target&&revealCard(target))&&!(categoryTarget&&revealCard(categoryTarget))) render();
    // The category controls were authored disabled. Enable them only after
    // every handler is installed and the first real page has rendered.
    for(const control of [search,versions,reset,size,view]) control.disabled=false;
    panel.querySelector('[data-deity-fallback]')?.setAttribute('hidden','');
    panel.removeAttribute('data-deity-pending');
    panel.setAttribute('data-deity-ready','');
    if(mode==='category'&&target&&cards.includes(target))requestAnimationFrame(()=>{
      if(target.isConnected&&location.hash==='#'+target.id){
        target.focus({preventScroll:true});target.scrollIntoView({block:'start',inline:'nearest',behavior:'instant'});
      }
    });
  }
  function init() {
    const authored=authoredReturn();
    const path=location.pathname;
    if (authored && authored.detail === path) {
      writeReturn(authored);
    } else if (validReturn(readReturn())) {
      // Only recover a missing fragment on an actual history navigation,
      // not when the gallery is explicitly opened or reloaded.
      if (initialRender && performance.getEntriesByType('navigation')[0]?.type === 'back_forward') {
        if (!pendingHistoryReturn) armHistoryReturn(readReturn());
      }
      writeReturn(null);
    } else if (!path.endsWith('/tools/art-gallery/')) {
      writeReturn(null);
    }
    if(initialRender && performance.getEntriesByType('navigation')[0]?.type==='back_forward'){
      const returning=readCategoryReturn();
      if(returning?.path===path && categoryPath(path)) pendingCategoryReturn=returning;
    }
    initialRender=false;
    initGallery();
    restoreGalleryCard();
    restoreCategoryCard();
    const root = document.querySelector('[data-art-detail]');
    if (!root || !root.hidden) return;
    const scale = root.querySelector('[data-art-scale]');
    const stage = root.querySelector('.dhc-art-stage');
    const status = root.querySelector('[data-art-status]');
    const edition = root.querySelector('[data-art-edition]');
    const image = root.querySelector('[data-art-image]');
    const center = () => {
      stage.scrollLeft = (stage.scrollWidth - stage.clientWidth) / 2;
      stage.scrollTop = (stage.scrollHeight - stage.clientHeight) / 2;
    };
    if (edition && image) {
      let observer;
      function showEdition(announce, explicit = false) {
        observer?.disconnect();
        const option = edition.selectedOptions[0];
        if (!option?.dataset.artSrc || !option.dataset.artAlt) return;
        image.alt = option.dataset.artAlt;
        // A visitor choosing or focusing the viewer needs the selected image now.
        // Passive page entry still uses the original lazy loading boundary.
        if (explicit) image.loading = 'eager';
        if (image.getAttribute('src') !== option.dataset.artSrc) {
          image.setAttribute('src', option.dataset.artSrc);
          requestAnimationFrame(center);
        }
        if (announce) status.textContent = `${option.textContent.trim()} selected. Artwork zoom ${scale.value}%.`;
      }
      edition.addEventListener('change', () => showEdition(true, true));
      scale.addEventListener('focus', () => showEdition(false, true));
      stage.addEventListener('focus', () => showEdition(false, true));
      if ('IntersectionObserver' in window) {
        observer = new IntersectionObserver(entries => {
          if (entries.some(entry => entry.isIntersecting)) showEdition(false);
        }, {rootMargin: '120px'});
        observer.observe(stage);
      } else {
        showEdition(false);
      }
    }
    scale.addEventListener('change', () => {
      const factor = Number(scale.value);
      if (![100, 150, 200].includes(factor)) return;
      stage.style.setProperty('--art-zoom', factor + '%');
      center();
      status.textContent = `Artwork zoom ${factor}%.`;
    });
    stage.addEventListener('keydown', event => {
      const offsets = {ArrowUp: [0, -48], ArrowDown: [0, 48], ArrowLeft: [-48, 0], ArrowRight: [48, 0]};
      if (!Object.hasOwn(offsets, event.key) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const [left, top] = offsets[event.key];
      if ((left && stage.scrollWidth <= stage.clientWidth) || (top && stage.scrollHeight <= stage.clientHeight)) return;
      event.preventDefault();
      stage.scrollBy({left, top, behavior: 'instant'});
    });
    root.hidden = false;
  }
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    const categoryReturn=readCategoryReturn();
    if(categoryReturn?.path===location.pathname && categoryPath(location.pathname)){pendingCategoryReturn=categoryReturn;restoreCategoryCard();}
    const authored=authoredReturn();
    if (authored && authored.detail === location.pathname) writeReturn(authored);
    else if (validReturn(readReturn())) {
      armHistoryReturn(readReturn());
      writeReturn(null);
      restoreGalleryCard();
    }
  });
  window.addEventListener('hashchange', () => {
    restoreGalleryCard();
    const id=/^#(deity-card-[a-z0-9-]+)$/.exec(location.hash)?.[1];
    if(!id||!categoryPath(location.pathname))return;
    const card=document.getElementById(id), controller=card&&browseControllers.get(card.parentElement);
    if(controller?.revealCard(card))requestAnimationFrame(()=>{
      if(card.isConnected&&location.hash==='#'+id){
        card.focus({preventScroll:true});card.scrollIntoView({block:'start',inline:'nearest',behavior:'instant'});
      }
    });
  });
  if (window.document$?.subscribe) window.document$.subscribe(init);
  else document.addEventListener('DOMContentLoaded', init, {once: true});
})();

