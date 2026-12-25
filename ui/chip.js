'use strict';
function chipModel(){
 const [n,j,c,t,g]=['cn','ej','ec','ns','spaceNs'].map(num);
 const trace=execute('trace',[n]).split('\n').map(row=>row.split(' ').slice(1).map(Number));
 const [r,k,packets,word,residue,label]=trace.pop();
 const rows=[0,1].map(s=>{
   const result=execute('transmon',[n,j,c,t,s,g,48]).split('\n').map(l=>l.split(' ').slice(1).map(Number));
   const [freq,first,last,info]=result;
   if(info[0]!==k||info[1]!==word||info[2]!==r||info[3]!==packets)throw Error('Frame and controller disagree.');
   return {freq,first:first.slice(1),last:last.slice(1),peak:info[4]}
 });
 const [w,v,alpha]=rows[0].freq;
 const target=counts.indexOf(n),f=(x,d=4)=>(x*100).toFixed(d)+'%';
 const block=(name,val,detail)=>'<div class="node">'+name+'<b>'+val+'</b><span>'+detail+'</span></div>';
 $('flow').innerHTML='<div class="trackline">'+block('01 · Count',fmt(n)+' events','r = '+r.toString(2).padStart(2,'0'))+block('02 · E4',fmt(packets)+' updates','2 control bits')+block('03 · Local frame',k*45+'°',k?binary(word):'No transfer')+block('04 · Transmon',(w/1000).toFixed(4)+' GHz','Read high bit')+'</div>';
 $('claim').className=target<0?'flag warn':'flag';
 $('claim').textContent=target<0?'This total is outside the four-count promise. The circuit can alias a different total.':'Target '+target.toString(2).padStart(2,'0')+' · The low bit is parity. Modulo 13 gives '+residue+' and the classical decoder also returns '+label.toString(2).padStart(2,'0')+'.';
 $('levels').innerHTML='<div class="metrics">'+metric('0 → 1 · MHz',w.toFixed(2))+metric('1 → 2 · MHz',v.toFixed(2))+metric('Gap Δ · MHz',alpha.toFixed(2))+'</div>';
 const kinds=['Flat','Raised cosine'];
 $('leakage').innerHTML=table(['Drive','P(0)','P(1)','P(2)','Peak P(2)'],rows.map((x,i)=>[kinds[i],...x.last.map(p=>f(p)),f(x.peak)]))+'<p class="boardtext">Effective capacitance '+(19370.22932466/c).toFixed(2)+' fF · '+(n*g+2*t)+' ns before readout in this schedule</p>'+(target<0?'':'<p>Correct label with the raised cosine pulse <b>'+f(rows[1].last[target>>1])+'</b></p>');
 $('wireTrace').textContent=packets?'Issued updates from the first eight and last eight events, plus finish. The frame column is the phase after each update.':'No phase update is needed.';
 $('traceTable').innerHTML=packets?table(['At','V14 magnitude','Turn','Frame'],trace.map(([ev,end,old,next,x,angle,pos])=>[end?'Finish':ev,binary(x),angle+'°',pos*45+'°'])):'';
 for(const b of $('quickcounts').children)b.setAttribute('aria-pressed',+b.textContent===n);
 files.transmon={name:'QF1-transmon.csv',text:'events,ej_mhz,ec_mhz,pulse_ns,gap_ns,shape,steps_per_ns,f01_mhz,f12_mhz,delta_mhz,p0,p1,p2,peak_p2,frame_word\n'+rows.map((x,i)=>[n,j,c,t,g,i,48,...x.freq,...x.last,x.peak,word].join(',')).join('\n')+'\n'};
 $('modelCSV').disabled=false;
 $('loadTransmon').onclick=()=>{document.querySelector('[data-page=code]').click();loadEditor('QF-1 transmon','zm',SOURCE.transmon,[n,j,c,t,1,g,48].join(' '),'Inputs are events, EJ/h and EC/h in MHz, pulse ns, shape (0 flat, 1 raised cosine), gap ns and steps per ns.')};
}
function initPulseStudy(){
 const ids=['ej','ec','spaceNs','goalRate','goalLeak'];
 const btn=$('sweepPulse'),out=$('pulseResult'),use=$('selectPulse'),saveBtn=$('exportPulse');
 $('speedTable').innerHTML=table(['ZMath method','Median','Logic cells'],[['Classical mod 16','51.100 ms','10'],['Classical mod 13','55.276 ms','See design files'],['Local frame','66.526 ms','65'],['Streaming E4','73.063 ms','15']]);
 let revision=0;
 function clear(){
  revision++;saveBtn.disabled=true;use.hidden=true;$('pulseTable').replaceChildren();out.textContent='Parameters changed. Run the 32 cases to compare these settings.';
 }
 for(const id of ids)$(id).addEventListener('input',clear);
 $('defaultChip').addEventListener('click',()=>{for(const id of ids.slice(3))$(id).value=$(id).defaultValue;clear()});
 saveBtn.onclick=()=>save('sweep');
 btn.onclick=async()=>{
  clear();const runId=revision;btn.disabled=true;
  try {
   const [j,c,g]=ids.slice(0,3).map(num);
   for(const id of ids.slice(3))if(!$(id).checkValidity())throw Error('Set both limits between zero and 100%.');
   const threshold=+$('goalRate').value/100,limit=+$('goalLeak').value/100;
   const cases=[],list=[],rates=p=>(100*p).toFixed(5)+'%';
   for(const t of [8,12,16,20])for(const s of [0,1]){
    let min=1,max=0;const kind=s?'Raised cosine':'Flat';
    out.textContent='Running '+kind.toLowerCase()+' at '+t+' ns · '+cases.length+' of 32 complete';
    await new Promise(resolve=>setTimeout(resolve,10));
    if(revision!==runId)return;
    for(const n of counts){
     const line=execute('transmon',[n,j,c,t,s,g,48]).split('\n')[2].split(' ').slice(2).map(Number);
     if(line.length!==3||line.some(x=>!Number.isFinite(x))||Math.abs(line[0]+line[1]+line[2]-1)>1e-7)throw Error('Model output check failed.');
     const correct=line[n>=120?1:0],leak=line[2];
     min=Math.min(min,correct);max=Math.max(max,leak);
     cases.push([n,j,c,g,t,kind,48,...line,correct,threshold,limit,+(correct>=threshold&&leak<=limit)]);
    }
    list.push({t,s,kind,min,max,ok:min>=threshold&&max<=limit});
   }
   const choice=decision(list,threshold,limit),best=choice.pick;
   out.textContent=best?'Shortest passing choice · '+best.kind+' at '+best.t+' ns. Worst correct '+rates(best.min)+', highest final leakage '+rates(best.max)+'.':'None of the eight options met both limits on every input.';
   $('pulseTable').innerHTML=table(['Pulse','ns','Min correct','Max P(2)','Result'],list.map(x=>[x.kind,x.t,rates(x.min),rates(x.max),x===best?'Selected':x.ok?'Pass':'Miss']));
   files.sweep={name:'QF1-pulse-screen.csv',text:'events,ej_mhz,ec_mhz,gap_ns,pulse_ns,shape,steps_per_ns,p0,p1,p2,correct,min_correct,max_p2,case_pass\n'+cases.map(row=>row.join(',')).join('\n')+'\n'};
   saveBtn.disabled=false;
   if(best){use.hidden=false;use.onclick=guard(()=>{$('ns').value=best.t;chipModel();$('levels').scrollIntoView({block:'center'})})}
   return {...choice,threshold,limit,j,c,g,list};
  }catch(e){out.textContent=e.message}
  finally{btn.disabled=false}
 };
}
function chipInit(){
 initPulseStudy();
 const run=guard(chipModel);
 for(const x of ['cn','ej','ec','ns','spaceNs']){$(x).oninput=()=>{$('modelCSV').disabled=true;$('claim').textContent='Parameters changed. Run the comparison to update results.'};$(x).onchange=run}
 $('runChip').onclick=run;
 $('modelCSV').onclick=()=>save('transmon');
 for(const b of $('quickcounts').children)b.onclick=()=>{$('cn').value=b.textContent;run()};
 $('nextEvent').onclick=guard(()=>{$('cn').value=Math.min(4095,num('cn')+1);chipModel()});
 $('same').onclick=guard(()=>{$('cn').value=num('events');chipModel()});
 $('defaultChip').onclick=()=>{for(const id of ['cn','ej','ec','ns','spaceNs'])$(id).value=$(id).defaultValue;run()};
 $('getModel').onclick=()=>{files.model={name:'transmon.zm',text:SOURCE.transmon};save('model')};
 $('getBinary').onclick=()=>{files.model={name:'transmon.zmb',text:Uint8Array.from(atob(CHIPBIN),c=>c.charCodeAt(0))};save('model')};
 $('getLogic').onclick=()=>{files.model={name:'QF1-controllers.v',text:CHIPHDL};save('model')};
}
