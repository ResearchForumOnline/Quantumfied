'use strict';
// Paired comparisons share the same hardware shots. Count each physical shot once.
function terminalResults(){
 const jobs=seriesOf('commit');if(jobs.length!==8)return null;
 const total=jobs.reduce((s,j)=>s+j.shots,0);
 const min0=Math.min(...jobs.map(j=>1-ones(j,0)/j.shots)),min8=Math.min(...jobs.map(j=>ones(j,8)/j.shots));
 const calc=extended=>{
  const wires=extended?[5,6]:[1,3],rows=jobs.map(j=>{
   const a=wires[j.swap],b=wires[1-j.swap],n=extended?j.extended:j.n;
   return {id:j.id,n,shots:j.shots,a,b,E4:high(j,a)/j.shots,local:high(j,b)/j.shots}
  }).sort((a,b)=>a.n-b.n||a.a-b.a);
  const rate=(rows,k)=>rows.reduce((a,j)=>a+j[k]*j.shots,0)/rows.reduce((s,r)=>s+r.shots,0);
  const acc=rate(rows,'local'),e4=rate(rows,'E4'),worst=Math.min(...rows.map(j=>j.local));
  const diffs=wires.map(w=>rate(rows.filter(r=>r.b===w),'local')-rate(rows.filter(r=>r.a===w),'E4'));
  const met=Math.min(worst,min0,min8)>.90&&Math.min(...diffs)>=-.020000000001;
  return {rows,acc,e4,worst,diffs,met,wires}
 };
 const a=calc(false),b=calc(true);
 const summary='In the new '+fmt(total)+' shots, the longer streams gave '+pct(b.acc)+' correct with a single final frame and '+pct(b.e4)+' with four-event blocks. The final frame '+(b.met?'passed the pre-set reliability checks for a lower-traffic option.':'did not pass all reliability checks. Keep this option experimental.');
 return {a,b,total,min0,min8,summary}
}
function showTerminal(){
 const u=terminalResults(),panel=$('terminal');panel.hidden=!u;
 if(!u)return;
 const del=x=>(100*x).toFixed(3)+' pp';
 const make=(key,v)=>'<h3>'+key+' · '+(v.met?'Pass':'Review required')+'</h3>'+table(['Count','E4','Local frame','Change'],[0,2,4,6].map(i=>{
  const [x,y]=v.rows.slice(i,i+2),b=(x.local+y.local)/2,a=(x.E4+y.E4)/2;
  return [x.n,pct(a),pct(b),del(b-a)]
 }))+ '<p class="sub">Weakest local result '+pct(v.worst)+'. Local minus E4 on each wire, '+v.wires.map((w,i)=>'q'+w+' '+del(v.diffs[i])).join(' and ')+'.</p>';
 panel.innerHTML='<span class="label">Tuna-9 · eight jobs · '+fmt(u.total)+' shots</span><h2 class="sp">Can the controller wait until the end?</h2><p>'+u.summary+'</p><div class="twocol mobile"><div>'+make('Original inputs',u.a)+'</div><div>'+make('160 extra events',u.b)+'</div></div><div class="flag">The comparison tested the same shots on two pairs of wires. No shot was counted twice. The pairs used different wires, so the change between pairs cannot isolate the effect of length.</div><p class="sub">Both controls must exceed 90% in every job. Their minimum rates were q0 '+pct(u.min0)+' and q8 '+pct(u.min8)+'. Each local result must exceed 90%, and each wire must stay within two percentage points of E4 or better. At 280 and 301 events the streaming wire almost always returned zero, even though the expected bit was one. At 160 and 181 a zero is correct. The tests leave the cause unresolved.</p><div class="actions"><button id="showLong">Analyse a long stream</button><button id="exportLong">Save all 16 comparisons</button></div>';
 $('showLong').onclick=()=>{const r=u.b.rows.at(-1);document.querySelector('[data-page=research]').click();$('demoJob').value=r.id+'-long';loadDemo()};
 files.commit={name:'QF1-local-frame.csv',text:'job,events,shots,E4_wire,local_wire,E4_correct,local_correct,local_minus_E4\n'+[...u.a.rows,...u.b.rows].map(o=>[o.id,o.n,o.shots,o.a,o.b,o.E4,o.local,o.local-o.E4].join(',')).join('\n')+'\n'};
 $('exportLong').onclick=()=>save('commit')
}
