(() => {
 const prefixes={'bhagavad-gita':'gita','ramcharitmanas':'manas','valmiki-ramayana':'valmiki','mahabharata':'mbh'};
 const normal=x=>x.normalize('NFC').replace(/[०-९]/gu,c=>'०१२३४५६७८९'.indexOf(c)).trim().toLowerCase();
 const make=(tag,value='')=>Object.assign(document.createElement(tag),{textContent:value});
 function mount(){
  const root=document.querySelector('[data-dhc-scripture]');if(!root||root.dataset.ready)return;root.dataset.ready='true';
  const q=s=>root.querySelector(s),base=new URL('../../',location.href),selected=new Map(),cached=new Map();
  let version=0;
  const status=s=>q('[data-sc-status]').textContent=s;
  function item(row,remove=false){
   const [id,title,path,excerpt,lang]=row;
   const li=make('li'),link=make('a',title),text=make('p',excerpt),button=make('button',remove?'Remove from comparison':'Compare this passage');
   if(!/^reader\/(bhagavad-gita|ramcharitmanas|valmiki-ramayana|mahabharata)\/chapter-\d+\/(?:part-\d+\/)?#[a-z0-9-]+$/.test(path)||!path.endsWith('#'+id))return li;
   link.href=new URL(path,base);
   text.lang=lang;text.translate=false;
   button.type='button';button.className='abp-btn';button.setAttribute('aria-label',button.textContent+': '+title);
   button.onclick=()=>{
    if(remove){selected.delete(id);refresh();q('#sc-compare-title').focus();status('Removed '+title+' from comparison.');}
    else if(selected.has(id))status('This passage is already selected.');
    else if(selected.size>=2)status('Remove a passage before adding another.');
    else{selected.set(id,row);refresh();status('Added '+title+' to comparison.');}
   };
   li.append(link,text,button);return li;
  }
  const refresh=()=>q('[data-sc-compare]').replaceChildren(...[...selected.values()].map(x=>item(x,true)));
  q('form').onsubmit=async e=>{
   e.preventDefault();const run=++version,title=q('#sc-book').value,term=normal(q('#sc-query').value);
   const results=q('[data-sc-results]'),edition=q('[data-sc-edition]');
   results.replaceChildren();edition.hidden=true;
   if(!term||!Object.hasOwn(prefixes,title)){status('Choose a book and enter a reference or keyword.');return;}
   status('Looking up passages…');
   try{
    if(!cached.has(title)){cached.set(title,fetch(new URL('assets/scripture-companion/'+title+'.json',base),{credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error();return r.json();}).catch(e=>{cached.delete(title);throw e;}));}
    const data=await cached.get(title);if(run!==version||!root.isConnected)return;
    edition.textContent=data.edition;edition.hidden=!data.edition;
    const ref=term.match(/^(\d+)\s*[:.]\s*(\d+)$/);
    const hits=data.rows.filter(row=>ref?row[0]===prefixes[title]+'-'+Number(ref[1])+'-'+Number(ref[2]):[row[0],row[1],row[3]].some(v=>normal(v).includes(term)));
    results.replaceChildren(...hits.slice(0,20).map(x=>item(x)));
    status(hits.length?hits.length+' matching passages'+(hits.length>20?' · first 20 shown':'')+'.':'No matches in the opening excerpts. Try another word or open the source book.');
   }catch{if(run===version&&root.isConnected)status('Could not load the source index. Try again or open the Sacred Reader.');}
  };
 }
 mount();if(typeof document$!=='undefined')document$.subscribe(mount);
})();
