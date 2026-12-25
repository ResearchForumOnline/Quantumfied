'use strict';
function replayHardware(out,step,action,query,open){
 const result=terminalResults();
 if(!result)throw Error('This hardware comparison is not yet complete.');
 const checked=[0,21,120,141,160,181,280,301];
 out.innerHTML='<h2 class="gtitle">Replay a measured circuit</h2><p>Pick a tested length. The agent runs both wire assignments in ZMath, then compares them with the saved hardware readings.</p><div id="lengthPick" class="actions"></div><div id="replayOutcome"></div><div class="actions" id="replayFiles"></div>';
 const render=n=>{
  const big=n>=160,base=big?n-160:n,group=big?result.b:result.a;
  const rows=group.rows.filter(r=>r.n===n);
  if(rows.length!==2)throw Error('Expected both assignments');
  const outputs=rows.map(r=>{
   const job=receipts.find(j=>j.id===r.id);
   const source=execute('commit',[base,job.swap])+'\n';
   const sim=zrequest('qrun',source).output.trim().split('\n').slice(2);
   const [label,value]=sim[0].trim().split(/\s+/);
   if(sim.length!==1||Math.abs(Number(value)-1)>1e-9||parseInt(label,2)!==256+106*(job.index>>1))throw Error('Independent ideal label check failed.');
   return {source,job,word:label,exported:zrequest('qexport',source).output}
  });
  const stream=(rows[0].E4+rows[1].E4)/2,local=(rows[0].local+rows[1].local)/2,transfers=Math.floor(n/4)+Number(n%4!==0),hold=Number(base>=120);
  const pick=group.met&&rows.every(x=>x.local>.90)&&local>=stream-.02-1e-12&&hold<transfers;
  const text=pick?'For this input, the final frame is worth testing when only the last reading matters.':transfers===0?'No phase update is needed here.':'No lower-traffic recommendation for this input. Inspect the measurements.';
  const resultBox=$('replayOutcome');
  resultBox.innerHTML='<div class="metrics">'+metric('Events',n)+metric('Streaming E4',pct(stream))+metric('Final frame',pct(local))+'</div><p>'+text+'</p>'+(n>=280?'<p>The streaming wire almost always read zero when we expected one. Both wire assignments showed the same problem. The cause is still unknown.</p>':'')+'<p>Streaming uses '+transfers+' updates. The final frame uses '+hold+'. A direct classical counter can also identify this label.</p>'+table(['Job','E4','Correct','Local','Correct'],rows.map(x=>[x.id,'q'+x.a,pct(x.E4),'q'+x.b,pct(x.local)]))+'<p class="sub">Ideal nine-bit result '+outputs[0].word+' in both simulations. Hardware rates use the designated wire and known parity in two jobs of 50,000 shots. The extended stream repeats the original label after 160 extra events.</p>';
  for(const b of $('lengthPick').children)b.setAttribute('aria-pressed',Number(b.textContent)===n);
  $('replayFiles').replaceChildren();
  for(const x of outputs){
   const b=document.createElement('button');b.textContent='Edit job '+x.job.id;
   b.onclick=()=>{document.querySelector('[data-page=code]').click();loadEditor('Tuna-9 · '+x.job.id,'zq',x.source,'','Ideal replay of both wire pairs. Use Run to simulate and Export for cQASM.')};
   $('replayFiles').append(b)
  }
  const csv=document.createElement('button');csv.textContent='Save paired scores';csv.onclick=()=>{files.r={name:'QF1-'+n+'-events.csv',text:'events,job,E4_wire,final_wire,E4_correct,final_correct,shots,ideal_bits\n'+rows.map((v,i)=>[n,v.id,v.a,v.b,v.E4,v.local,v.shots,outputs[i].word].join(',')).join('\n')+'\n'};save('r')};$('replayFiles').append(csv)
 };
 for(const n of checked){const b=document.createElement('button');b.textContent=n;b.onclick=guard(()=>render(n));$('lengthPick').append(b)}
 const found=query.match(/\b(?:0|21|120|141|160|181|280|301)\b/);render(found?Number(found[0]):301);
 step('Recreate the circuit','ZMath emits the actual nine-wire program from the V14 generator. Two ideal simulations must agree before we compare rates.');
 step('Check the wire swap','Every count runs on each of the two assigned wires. The label uses a separate parity bit.');
 step('Recommend conservatively','The group must pass the pre-set test. We also require fewer updates, over 90% correct in each local cell and a pooled loss of at most two points at the chosen count. This last screen is an exploratory app rule.');
 open()
}
