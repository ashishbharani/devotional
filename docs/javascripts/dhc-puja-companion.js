(() => {
 function init(){
  const root=document.querySelector('[data-dhc-puja]');
  if(!root||root.dataset.ready)return;
  root.dataset.ready='true';
  const q=name=>root.querySelector(`[data-puja-${name}]`);
  const boxes=[...root.querySelectorAll('input[type=checkbox]')],steps=[...q('steps').children].map(x=>[x.querySelector('strong').textContent,x.textContent.slice(x.querySelector('strong').textContent.length).trim()]);
  const update=()=>q('progress').textContent=`${boxes.filter(x=>x.checked).length} of ${boxes.length} items checked`;
  boxes.forEach(x=>x.addEventListener('change',update));update();
  let i=0;
  function render(){
   const step=steps[i];
   q('title').textContent=step?`Step ${i+1} of ${steps.length}: ${step[0]}`:'Practice complete';
   q('text').textContent=step?step[1]:'Take a quiet moment. You can revisit a step or return to the full guide.';
   q('prev').disabled=!i;q('next').textContent=step?'Next or skip':'Finish';q('title').focus();
  }
  function close(){q('guide').hidden=true;q('start').focus();}
  q('start').hidden=q('print').hidden=false;
  q('start').onclick=()=>{i=0;q('guide').hidden=false;render();};
  q('print').onclick=()=>window.print();
  q('prev').onclick=()=>{if(i>0){i--;render();}};
  q('next').onclick=()=>{if(i===steps.length)close();else{i++;render();}};
  q('exit').onclick=close;
 }
 init();
 if(typeof document$!=='undefined')document$.subscribe(init);
})();
