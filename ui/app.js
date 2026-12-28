'use strict';
const $=id=>document.getElementById(id), counts=[0,21,120,141], fmt=x=>Number(x).toLocaleString('en-GB'),
pct=p=>(100*Math.min(1,Math.max(0,p))).toFixed(3)+'%', binary=n=>Number(n).toString(2).padStart(14,'0');
function num(id){let x=$(id);if(x.value===''||!x.checkValidity()||!Number.isSafeInteger(+x.value))throw Error('Check the value for '+x.labels[0].textContent+'.');return +x.value}
function execute(name,args){
 const o=JSON.parse(window.zmathRun(JSON.stringify({action:'run',project:'chip',source:SOURCE[name],args,prompt:''})));
 if(!o.ok)throw Error(o.error||'Unable to run ZMath Code.');
 return o.output.trim();
}
function guard(f){return ()=>{try{$('error').hidden=true;f()}catch(e){$('error').hidden=false;$('error').textContent=e.message;console.error(e)}}}
function table(head,body){return '<div class="scroll"><table><thead><tr>'+head.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+body.map(row=>'<tr>'+row.map(x=>'<td'+(String(x).startsWith('<div class="bar')?' class="track"':'')+'>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
function bar(p){return '<div class="bar"><i style="width:'+Math.max(0,Math.min(100,100*p))+'%"></i></div>'}
let files={};
function save(f){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([files[f].text],{type:'text/plain'}));a.download=files[f].name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}
function marker(n,t){
 const coordinate=(axis,label)=>runPlan.coordinate(t,axis,label);
 const arrow=[coordinate(0,0),coordinate(1,0)], inset=[coordinate(0,1),coordinate(1,1)];
 for(let [id,xy,ax,ay] of [['pointer',arrow,'x2','y2'],['point',arrow,'cx','cy'],['numback',inset,'cx','cy'],['marker',inset,'x','y']]){
  $(id).setAttribute(ax,xy[0]);$(id).setAttribute(ay,xy[1]);
 }
 $('marker').style.fontSize=n>999?'14px':n>99?'18px':'21px';$('marker').textContent=n;
}
let rememberedLayout;
function pendingRun(){
 for(const id of ['meta','out','src','command','gate','pos','words','note']) $(id).textContent='';
 for(const id of ['marker','pointer','point','numback']) $(id).style.visibility='hidden';
 for(const id of ['q','zm','csv']){delete files[id];$('save'+id).disabled=true}
 for(const b of $('picks').children)b.setAttribute('aria-pressed','false');
 $('measuredBody').textContent='Waiting for a valid run.';
 $('badge').textContent='Settings changed';
 $('status').className='flag warn';
 $('status').textContent='Check the settings, then run to refresh results and downloads.';
 ctxSummary='Settings changed. No current simulation result.';
}
function simulate(){
 try{refreshRun()}catch(error){pendingRun();throw error}
}
function refreshRun(){
 const m=+$('design').value,n=num('events'),shots=num('shots'),seed=num('seed');
 if(!rememberedLayout||!$('mem').disabled)rememberedLayout=[+$('mem').value,+$('fold').value];
 const run=runPlan.run([n,m,...rememberedLayout,shots,seed],execute);
 const {engine,h,f,pair,result,circuit,words,p,c,checked,t,g,truth,parity}=run;
 for(const [id,value] of [['mem',h],['fold',f]]){$(id).disabled=pair;$(id).value=String(value)}
 for(const id of ['marker','pointer','point','numback']) $(id).style.visibility='';
 $('badge').textContent=(2-h)+' qubit'+(h?'':'s')+'   /   '+['A','B','C','D','E','E','T','E4','E8'][m]+' schedule';
 $('command').textContent=['25° then 20°','70° then 65°','25° and 30°','25° each event','90° then 45°','135° per pair','45° per pair','−90° every four','180° every eight'][m];
 $('gate').textContent=g+' gates · '+(pair?g-2+' phase commands':f?'stream':'combined');
 $('pos').textContent=(h?parity:'witness')+'  /  '+(t*5)+'° before readout';
 $('words').textContent=words.map(binary).join('  ');
 $('note').textContent=m>=6?['One bit stores parity. Each pair issues a T gate. An odd final event adds −90°. This variant agrees on the four allowed counts only.','Two control bits store a remainder modulo four. Each block issues −90°. The final command accounts for the remainder.','Three control bits store the remainder modulo eight. Each block issues a Z. The final command accounts for the remainder.'][m-6]+' Here the V14 payload is the magnitude in 45° units.':pair?'Every two events issue one 135° command. If one event is left at readout, issue 90°. The circuit stores parity only.':m===2?'Ten controller states supply the phase sequence. Their state also determines parity.':'In stream mode each accepted event issues a command. The combined view uses the final angle.';
 marker(n,t);
 if(checked===1)physicalResult(m,n,h,f,p[truth]);
 else $('measuredBody').textContent='This count is outside the four-count experiment. No hardware comparison applies.';
 ctxSummary=execute('brief',[n,m,h,f,shots,g])+'\n'+$('measuredBody').innerText.slice(0,500);
 $('out').innerHTML=table(['Count','Ideal','','Samples','Fraction'],counts.map((label,i)=>[label,pct(p[i]),bar(p[i]),fmt(c[i]),pct(c[i]/shots)]));
 $('meta').textContent=fmt(shots)+' samples · seed '+seed;
 $('status').className=checked===2?'flag warn':'flag';
 $('status').textContent=checked===2?'Outside the four-count promise. A plausible reading can be wrong. For example, E maps 16 to the same outcome as zero.':'Correct label '+n+' in '+fmt(c[truth])+' of '+fmt(shots)+' simulated samples ('+pct(c[truth]/shots)+').';
 $('src').textContent=result+'\n\n'+circuit;
 files={...files,q:{name:'QF1-'+n+'.zq',text:circuit+'\n'},zm:{name:engine+'.zm',text:SOURCE[engine]},csv:{name:'QF1-'+n+'.csv',text:'events,mode,controller_parity,stream,shots,seed,label,probability,hits\n'+counts.map((x,i)=>[n,m,h,f,shots,seed,x,p[i],c[i]].join(',')).join('\n')+'\n'}};
 for(const id of ['q','zm','csv'])$('save'+id).disabled=false;
 for(let b of $('picks').children)b.setAttribute('aria-pressed',+b.textContent===n);
}
function search(){
 let a=num('a'),b=num('b');if(a%2!==1||b%2!==0)throw Error('Use an odd a and an even b.');
 const rows=execute('search',[a,b]).split('\n').map(s=>s.split(' ')),[,,,_total,direct,band,fixed]=rows.find(r=>r[0]==='TOTAL');
 $('found').innerHTML='<h2>'+_total+' exact pairs</h2><p>'+direct+' need no parity correction. '+band+' fit in the V14 command format. '+fixed+' use a constant step.</p>'+table(['First','Second','XOR','Distance'],rows.filter(r=>r[0]==='V14').map(r=>[5*r[1]+'°',5*r[2]+'°',r[3]==='1'?'Yes':'No',r[6]]));
}
function drift(){
 const a=num('offset'),b=num('read');$('off').textContent=(a/1000).toFixed(3)+'°';$('rr').textContent=pct(b/1e6);
 const rows=execute('drift',[a,b]).split('\n').map(x=>x.split(' '));
 $('curve').innerHTML=table(['Count','Phase only','','With readout'],rows.map(r=>[r[1],pct(r[2]),bar(r[3]),pct(r[3])]));
}
function evidence(){
 const d=SNAPSHOT,rows=d.rows;
 $('other').innerHTML='<p class="sub note">'+d.note+'</p>'+(rows.length?table(['Experiment','Score','Correct readings'],rows):'<p>More runs are pending.</p>');
 showStudy();
}
function init(){
 let ticker=0;
 function halt(){clearInterval(ticker);ticker=0;$('walk').textContent='Play 0–16'}
 document.addEventListener('click',e=>{if(e.target.id!=='walk')halt()},true);
 $('step').onclick=guard(()=>{$('events').value=Math.min(4095,num('events')+1);simulate()});
 $('walk').onclick=guard(()=>{
   if(ticker){halt();return}
   $('events').value=0;simulate();$('walk').textContent='Pause';
   ticker=setInterval(guard(()=>{$('events').value=num('events')+1;simulate();if(num('events')>=16)halt()}),480)
 });
 $('notice').textContent=NOTICES;
 $('runtime').textContent='ZMath Code 0.1.9 simulator · ZMath run checks · Offline CPU';$('runtime').className='ready';
 const openWeights = initWeights();
 for(let b of document.querySelectorAll('nav button'))b.onclick=guard(()=>{for(let tab of document.querySelectorAll('nav button')){const visible=tab===b;tab.setAttribute('aria-current',visible);$(tab.dataset.page).hidden=!visible}({guide:()=>{},lab:simulate,weights:openWeights,chip:chipModel,find:search,drift:drift,data:evidence,code:editState,research:()=>{},help:checkConnection})[b.dataset.page]()});
 for(let b of $('picks').children)b.onclick=guard(()=>{$('events').value=b.textContent;simulate()});
 for(let x of ['design','mem','fold','events','shots','seed'])$(x).onchange=guard(simulate);
 for(const x of ['events','shots','seed'])$(x).oninput=()=>{halt();pendingRun()};
 $('run').onclick=guard(simulate);$('search').onclick=guard(search);
 for(let x of ['offset','read'])$(x).oninput=guard(drift);
 $('reset').onclick=guard(()=>{$('offset').value=0;$('read').value=0;drift()});
 for(let id of ['q','zm','csv'])$('save'+id).onclick=guard(()=>{simulate();save(id)});
 simulate();initResearch();chipInit();initGuide(openWeights);
}
const go=new Go();
WebAssembly.instantiate(Uint8Array.from(atob(BINARY),c=>c.charCodeAt(0)),go.importObject).then(({instance})=>{go.run(instance);guard(init)()}).catch(e=>{$('error').hidden=false;$('error').textContent='Could not load the offline ZMath Code binary. '+e.message});
