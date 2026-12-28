
const chapters=JSON.parse(document.getElementById('book').textContent).chapters;
const $=id=>document.getElementById(id);
const range=(length)=>Array.from({length},(_,i)=>i);
const options=(id,items,label)=>$(id).replaceChildren(...items.map((i)=>new Option(label(i),i)));
let c=0,v=0,n=0,size=1.65;
const goal=()=>Number($('goal').value);
const progress=()=>{$('progress').textContent=n+' of '+goal()+' recitations'+(n===goal()?' · Goal reached':'');$('count').disabled=n===goal();};
function render(newChapter=false, focus=false){
 const list=chapters[c].passages;
 if(newChapter){options('verse',range(list.length),i=>'Verse '+(i+1));$('chapter').value=c;}
 $('verse').value=v;
 $('passage').textContent=list[v].label;
 $('text').textContent=list[v].text;
 $('prev').disabled=c===0&&v===0;
 $('next').disabled=c===chapters.length-1&&v===list.length-1;
 n=0;progress();if(focus)$('passage').focus();
}
function advance(d){
 if((d<0&&$('prev').disabled)||(d>0&&$('next').disabled))return;
 const old=c;v+=d;
 if(v<0){c--;v=chapters[c].passages.length-1;}
 else if(v>=chapters[c].passages.length){c++;v=0;}
 render(c!==old,true);
}
function resize(d){size=Math.max(1.2,Math.min(3.3, Math.round((size+d)*100)/100));document.documentElement.style.setProperty('--verse',size+'rem');$('smaller').disabled=size<=1.2;$('larger').disabled=size>=3.3;}
options('chapter',range(chapters.length),i=>'Chapter '+chapters[i].number);
$('chapter').onchange=()=>{c=Number($('chapter').value);v=0;render(true);};
$('verse').onchange=()=>{v=Number($('verse').value);render();};
$('goal').onchange=()=>{n=0;progress();};
$('count').onclick=()=>{if(n<goal())n++;progress();if(n===goal())$('reset').focus();};
$('reset').onclick=()=>{n=0;progress();$('count').focus();};
$('prev').onclick=()=>advance(-1);$('next').onclick=()=>advance(1);
$('smaller').onclick=()=>resize(-.2);$('larger').onclick=()=>resize(.2);
render(true);
