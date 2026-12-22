(() => {
 function init(){
  const root=document.querySelector('[data-dhc-puja]');
  if(!root||root.dataset.ready)return;
  root.dataset.ready='true';
  const q=name=>root.querySelector(`[data-puja-${name}]`);
  const boxes=[...root.querySelectorAll('input[type=checkbox]')],steps=[...q('steps').children].map(x=>[x.querySelector('strong').textContent,x.textContent.slice(x.querySelector('strong').textContent.length).trim()]);
  const update=()=>q('progress').textContent=`${boxes.filter(x=>x.checked).length} of ${boxes.length} items checked`;
  boxes.forEach(x=>x.addEventListener('change',update));update();
  let i=0,lastStepAction='',lastStepTime=-Infinity;
  // A quick second activation of the same control is not a second step.
  function stepOnce(action){
   if(q('guide').hidden)return false;
   const now=performance.now();
   if(action===lastStepAction&&now-lastStepTime<400){q('title').focus();return false;}
   lastStepAction=action;lastStepTime=now;return true;
  }
  function render(){
   const step=steps[i];
   q('title').textContent=step?`Step ${i+1} of ${steps.length}: ${step[0]}`:'Practice complete';
   q('text').textContent=step?step[1]:'Take a quiet moment. You can revisit a step or return to the full guide.';
   q('prev').disabled=!i;q('next').textContent=step?'Next or skip':'Finish';q('title').focus();
  }
  function close(){q('guide').hidden=true;q('start').focus();}
  q('start').hidden=q('print').hidden=false;
  q('start').onclick=()=>{if(!q('guide').hidden){q('title').focus();return;}i=0;lastStepAction='';q('guide').hidden=false;render();};
  q('print').onclick=()=>window.print();
  q('prev').onclick=()=>{if(i>0&&stepOnce('prev')){i--;render();}};
  q('next').onclick=()=>{if(!stepOnce('next'))return;if(i===steps.length)close();else{i++;render();}};
  q('exit').onclick=close;
 }
 init();
 if(typeof document$!=='undefined')document$.subscribe(init);
})();
