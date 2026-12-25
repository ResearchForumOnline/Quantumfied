'use strict';
const names={repeat:'E2 and E4 · wire swap',window:'Block pilot',pair:'Paired pilot',stream:'A–D · stream',fold:'A–D · combined',switch:'B and E · crossover',geom:'STEP · angular probe',commit:'E4 and final frame · wire swap'};
const receipts=RECEIPTS.jobs;
const seriesOf=s=>receipts.filter(r=>r.name===s);
const matched=seriesOf('repeat').length===8;
const expected={window:4,pair:4,stream:16,fold:4,switch:8,geom:6,repeat:8};
function ones(j,w){return Object.entries(j.bins).reduce((a,[i,n])=>a+((+i>>w)&1)*n,0)}
function high(j,w){const k=ones(j,w);return j.index>1?k:j.shots-k}
function method(s,n,m,h=1){
 const r=[];
 if(seriesOf(s).length!==expected[s])return r;
 for(let j of seriesOf(s)){
  if(j.n!==n)continue;
  if(s==='repeat'||s==='window'||s==='pair'){
   const wire=s==='repeat'?(m===7?3-2*j.swap:1+2*j.swap):s==='pair'?3:[1,3,5][m-6];
   r.push({j,w:wire,k:high(j,wire)});
  }else if(s==='switch'){
   [0,1,2,3,4,5,6,8].forEach((w,i)=>{if((i+j.layout)%2===(m===4?1:0))r.push({j,w,k:high(j,w)})});
  }else{
   let i=(m-j.layout+4)%4,w=[1,3,5,8][i];
   let k=Object.entries(j.bins).reduce((a,[b,y])=>{let lo=h?n%2:(b>>(2*i))&1,hi=((b>>w)&1)^((m!==1)&lo);return a+((lo+2*hi)===j.index?y:0)},0);
   r.push({j,w,k});
  }
 }
 return r;
}
function combine(rows){const n=rows.reduce((x,r)=>x+r.j.shots,0),k=rows.reduce((x,r)=>x+r.k,0);return {n,k,p:k/n}}
function openRecord(id){
 const j=receipts.find(r=>r.id===id);
 document.querySelector('[data-page=data]').click();$('series').value=j.name;listRecords(id);$('details').scrollIntoView({block:'center'})
}
function metric(label,value,cls=''){return '<div class="'+cls+'"><small>'+label+'</small><b>'+value+'</b></div>'}
function physicalResult(m,n,h,f,ideal){
 const dest=$('measuredBody');
 const s=m===7||m===5?(matched?'repeat':m===5?'pair':'window'):m>=6?'window':m===4?'switch':f?'stream':'fold';
 const no=(m===4&&(!h||!f))||(!f&&!h),group=no?[]:method(s,n,m,h);
 if(!group.length){dest.innerHTML='<p class="flag warn">No matching physical data for this setting. The ideal simulation below is available separately.</p>';return}
 const t=combine(group),gap=(t.p-ideal)*100;
 const ids=[...new Set(group.map(x=>x.j.id))],w=[...new Set(group.map(x=>'q'+x.w))].join(' / ');
 dest.innerHTML='<div class="metrics">'+metric('Predicted',pct(ideal))+metric('Measured',pct(t.p),t.p<.90?'low':'selected')+metric('Gap',(gap>0?'+':'')+gap.toFixed(2)+' pp')+'</div><div class="sub">'+names[s]+' · '+w+' · '+fmt(t.k)+' / '+fmt(t.n)+' correct readings</div>'+
 (t.p<.9?'<div class="flag warn">Below the 90% reference level. Check the raw outcomes before relying on this circuit.</div>':'')+
 '<p id="flags" class="sub note">'+(s==='repeat'?'Both wire assignments are included. ':s==='switch'?'Multiple wires share each shot. ':s==='window'||s==='pair'?'Pilot on one wire. ':'')+'Changing the CPU seed or sample count leaves this measurement unchanged.</p><div class="actions">'+ids.map(id=>'<button data-job="'+id+'">Job '+id+'</button>').join('')+'<button id="compareAll">Compare all counts</button></div>';
 for(const b of dest.querySelectorAll('[data-job]'))b.onclick=()=>openRecord(+b.dataset.job);
 $('compareAll').onclick=()=>{document.querySelector('[data-page=data]').click();$('device').scrollIntoView({block:'start'})}
}
function lineScore(label,value,cls){
 return '<div class="scoreline"><small>'+label+'</small><div class="rail"><span class="'+cls+'" style="width:'+(value*100)+'%"></span></div><b>'+pct(value)+'</b></div>'
}
function showStudy(){
 const a=matched?'repeat':'pair',b=matched?'repeat':'window';
 const comparisons=counts.map(n=>[n,combine(method(a,n,5)),combine(method(b,n,7))]);
 const shots=receipts.reduce((a,j)=>a+j.shots,0);
 $('device').innerHTML='<span class="label">'+fmt(shots)+' hardware shots · '+receipts.length+' jobs including STEP</span><h2 class="sp">Two-event and four-event blocks</h2><p class="sub">'+(matched?'These eight matched jobs used both methods in the same shot and swapped q1 and q3. The high bit comes from the measured wire. The low bit is controller parity.':'These pilots used q3 in separate jobs with different surrounding circuits. A matched comparison is pending.')+'</p><div class="paired">'+comparisons.map(([n,x,y])=>'<div class="comparison"><h3>'+n+' events</h3>'+lineScore('E2',x.p,'amber')+lineScore('E4',y.p,'')+'</div>').join('')+'</div><div class="flag">At 141 events E4 requires 36 phase commands and two control bits. E2 requires 71 commands and one control bit. The same four labels also fit a classical 13-state machine.</div>';
 files.comparison={text:'events,study_E2,correct_E2,total_E2,study_E4,correct_E4,total_E4\n'+comparisons.map(([n,x,y])=>[n,a,x.k,x.n,b,y.k,y.n].join(',')).join('\n')+'\n',name:'QF1-measured.csv'};
 $('summarycsv').onclick=()=>save('comparison');
 $('series').innerHTML=Object.entries(names).filter(([k])=>seriesOf(k).length).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('');
 $('series').onchange=guard(()=>listRecords());$('receipt').onchange=guard(inspect);listRecords();
 showTerminal();
 const points=RECEIPTS.projections;
 const values=[0,5,10,15,20,25,30,45].map(angle=>{const x=points.filter(r=>+r.degrees===angle);return [angle+'°',(+x[0].target).toFixed(5),...x.map(r=>(+r.corrected).toFixed(5))]});
 $('stepSummary').innerHTML='<h2>STEP study · measured angular projections</h2><p>Six physical jobs measured the cosine term in a synthetic geometry test. These are measurements on a quantum processor. No plant equipment was involved.</p>'+table(['Angle','Exact','Layout A','Layout B'],values)+'<p class="sub note">Corrected estimates are displayed without clipping. At a normalized radial margin of 0.001, the signs were correct in 14 of 16 cases. The uncertainty check left 10 cases unresolved. Use exact geometry for this shape.</p>';
}
function listRecords(selected){
 const jobs=seriesOf($('series').value);
 $('receipt').innerHTML=jobs.map(j=>'<option value="'+j.id+'">'+j.id+' · '+(j.n===undefined?'probe '+j.mode:j.n+' events')+' · '+j.label+'</option>').join('');
 if(selected)$('receipt').value=selected;
 inspect()
}
function inspect(){
 const j=receipts.find(x=>x.id===+$('receipt').value);
 const hist=Object.entries(j.bins).sort((a,b)=>b[1]-a[1]),toBits=k=>(+k).toString(2).padStart(9,'0');
 const lines=hist.map(([k,n])=>[toBits(k),n,pct(n/j.shots)]);
 const measured=SOURCE.measure.replace('fn main(bins: vec, series: i64, truth: i64, layout: i64):','fn tally(bins: vec, series: i64, truth: i64, layout: i64):');
 const init='\nfn main():\n    let b = zeros(512)\n'+hist.map(([i,v])=>'    b['+i+'] = '+v).join('\n')+'\n    tally(b,4,0,0)\n';
 const scored=JSON.parse(window.zmathRun(JSON.stringify({action:'run',project:'chip',source:measured+init,args:[],prompt:''})));
 if(!scored.ok)throw Error(scored.error||'ZMath replay failed');
 const parsed=scored.output.trim().split('\n');
 if(+parsed[0].split(' ')[1]!==j.shots)throw Error('Histogram total mismatch.');
 const wireRows=parsed.slice(1).map(l=>{let [,i,h]=l.split(' ');if(+h!==ones(j,+i))throw Error('Wire check failed.');return ['q'+i,fmt(h),pct(h/j.shots)]});
 $('details').innerHTML='<h3>Job '+j.id+' · '+fmt(j.shots)+' shots</h3><p class="sub">Tuna-9 · '+j.at.slice(0,19).replace('T',' ')+' UTC · ZMath verified all nine marginals</p><div class="twocol mobile"><div><div class="rec">'+table(['Raw q8…q0','Shots','Share'],lines)+'</div></div><div><div class="rec">'+table(['Wire','Ones','P(1)'],wireRows)+'</div></div></div><div class="mono hash">cQASM SHA-256 · '+j.sha256+'</div>';
 files.hist={name:'Tuna-9-'+j.id+'.csv',text:'job,raw_q8_to_q0,shots\n'+lines.map(row=>j.id+','+row[0]+','+row[1]).join('\n')+'\n'};
 $('histogram').onclick=()=>save('hist');
 $('reviewPair').hidden=!['window','repeat','commit'].includes(j.name);
 $('reviewPair').onclick=()=>{
  if($('origin').textContent.match(/^(Edited|Local file)/)&&!confirm('Replace the current histogram in Analyse shots?'))return;
  document.querySelector('[data-page=research]').click();$('demoJob').value=j.id;loadDemo()
 };
}
