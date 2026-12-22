/* Optional, bounded on-device catalogue history. No queries or external links. */
export const RECENT_KEY = 'dhc.recent-finds.v1';
const MAX = 8;
function entry(raw, siteRoot) {
  if (!raw || typeof raw.id !== 'string' || !/^[A-Za-z0-9_-]{1,72}$/.test(raw.id) ||
      typeof raw.title !== 'string' || !raw.title.trim() || raw.title.length > 300 ||
      typeof raw.path !== 'string' || raw.path.length > 420 || /^[^/]*:/.test(raw.path)) return null;
  try {
    const url = new URL(raw.path, siteRoot);
    if (url.origin !== siteRoot.origin || url.username || url.password ||
        !url.pathname.startsWith(siteRoot.pathname + 'categories/') ||
        !/^[-a-zA-Z0-9_/%.]+$/.test(url.pathname) || url.search || url.hash !== '#work-' + raw.id) return null;
    return {id:raw.id,title:raw.title,path:url.pathname + url.hash};
  } catch { return null; }
}
export function recentState(raw, siteRoot) {
  const off = {enabled:false,items:[]};
  if (typeof raw !== 'string' || raw.length>16000) return off;
  try {
    const value=JSON.parse(raw);
    if (value?.enabled!==true || !Array.isArray(value.items)) return off;
    const seen=new Set();
    const items=value.items.slice(0,32).map(x=>entry(x,siteRoot))
      .filter(x=>x && !seen.has(x.id) && seen.add(x.id)).slice(0,MAX);
    return {enabled:true,items};
  } catch { return off; }
}
export function rememberRecent(state, raw, siteRoot) {
  if (!state.enabled) return state;
  const item=entry(raw,siteRoot);
  return item ? {enabled:true,items:[item,...state.items.filter(x=>x.id!==item.id)].slice(0,MAX)} : state;
}

export function initRecentFinds(root, siteRoot, results) {
  const panel=root.querySelector('[data-recent-finds]');
  if (!panel || panel.dataset.ready) return;
  panel.dataset.ready='1';
  const input=panel.querySelector('input'), list=panel.querySelector('ol');
  const clear=panel.querySelector('[data-clear-recent]'), status=panel.querySelector('[role="status"]');
  const empty=panel.querySelector('[data-recent-empty]');
  const get=()=>{
    try {return recentState(window.localStorage.getItem(RECENT_KEY),siteRoot);}
    catch {return recentState(null,siteRoot);}
  };
  let state=get(), pending=null;
  const confirm=document.createElement('div'), question=document.createElement('p');
  const cancel=document.createElement('button'), erase=document.createElement('button');
  confirm.hidden=true;confirm.setAttribute('role','group');confirm.setAttribute('aria-label','Confirm clearing recent finds');
  question.textContent='Clear the recent finds list on this device? It stays enabled. Saved works and other settings are kept.';
  cancel.type=erase.type='button';cancel.className=erase.className='abp-btn';
  cancel.textContent='Cancel';erase.textContent='Clear this list';
  confirm.append(question,cancel,erase);clear.after(confirm);
  clear.setAttribute('aria-expanded','false');
  function closeConfirm(focus=false) {
    pending=null;confirm.hidden=true;clear.setAttribute('aria-expanded','false');
    if(focus)(clear.disabled?input:clear).focus();
  }
  function refuse() {
    closeConfirm();state=get();render();
    status.textContent='Recent finds changed or could not be read. Nothing was cleared; review the current list.';
    (clear.disabled?input:clear).focus();
  }
  function render() {
    input.checked=state.enabled;
    list.replaceChildren();
    list.hidden=!state.items.length;
    clear.disabled=!state.items.length;
    empty.textContent=state.enabled ? (state.items.length ? '' : 'No recent entries yet.') : 'Recent finds is off.';
    for(const item of state.items){
      const li=document.createElement('li'), link=document.createElement('a');
      link.href=item.path; link.textContent=item.title; link.translate=false;
      li.append(link); list.append(li);
    }
  }
  function save(next,message) {
    try {
      if (next.enabled) window.localStorage.setItem(RECENT_KEY,JSON.stringify(next));
      else window.localStorage.removeItem(RECENT_KEY);
      state=next; status.textContent=message; render();
    } catch {
      state=get();status.textContent='This browser did not save the change.';render();
    }
  }
  input.addEventListener('change',()=>{
    closeConfirm();
    save({enabled:input.checked,items:[]},input.checked?'Recent finds is on for this browser.':'Recent finds is off and its list was cleared.');
  });
  clear.addEventListener('click',()=>{
    if(pending!==null){cancel.focus();return;}
    try {
      const raw=window.localStorage.getItem(RECENT_KEY);
      state=recentState(raw,siteRoot);render();
      if(!state.enabled||!state.items.length)return;
      pending=raw;confirm.hidden=false;clear.setAttribute('aria-expanded','true');cancel.focus();
    } catch {refuse();}
  });
  cancel.addEventListener('click',()=>closeConfirm(true));
  confirm.addEventListener('keydown',event=>{
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closeConfirm(true);}
  });
  erase.addEventListener('click',()=>{
    if(pending===null)return;
    try {
      if(window.localStorage.getItem(RECENT_KEY)!==pending){refuse();return;}
      closeConfirm();save({enabled:true,items:[]},'Recent finds cleared.');
      (clear.disabled?input:clear).focus();
    } catch {refuse();}
  });
  results.addEventListener('click',event=>{
    const target=event.target instanceof Element && event.target.closest('[data-recent-open]');
    const row=target && target.closest('tr[data-recent-id]');
    if(!row || !results.contains(row) || (event.button!==0 && event.type==='click')) return;
    state=get();
    const next=rememberRecent(state,{id:row.dataset.recentId,title:row.dataset.recentTitle,path:row.dataset.recentPath},siteRoot);
    if(next!==state){closeConfirm();save(next,'');}
  });
  panel.addEventListener('toggle',()=>{if(panel.open){state=get();render();}else closeConfirm();});
  render();panel.hidden=false;
}
