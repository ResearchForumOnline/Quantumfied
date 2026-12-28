'use strict';
// Build a tiny, bounded ZMath harness. No text from the user enters its source.
function decision(list,threshold,limit){
 const scale=x=>Math.min(1000000000,Math.max(0,Math.round(x*1e9)));
 const program=SOURCE.decide.replace('fn main(','fn choose(')+'\nfn main():\n    let a=zeros(8)\n    let b=zeros(8)\n'+list.map((item,i)=>'    a['+i+']='+scale(item.min)+'\n    b['+i+']='+scale(item.max)).join('\n')+'\n    choose(a,b,'+scale(threshold)+','+scale(limit)+')\n';
 const [tag,pick,total]=zrequest('run',program).output.trim().split(' ');
 const expected=list.filter(o=>o.ok).sort((a,b)=>a.t-b.t||b.min-a.min)[0];
 if(tag!=='SELECT'||+total!==list.filter(o=>o.ok).length||list[+pick]!==expected)throw Error('Result is too close to a decision boundary. Adjust the limits slightly and retry.');
 return {pick:list[+pick],passed:+total,program};
}
let cachedGuide;
function readLocal(text){
 if(!cachedGuide){
  const alphabet=execute('vocabulary',[]).split('\n').map(s=>s.split(' ').map(Number));
  cachedGuide=localGuide(LM,Uint8Array.from(atob(MODEL),c=>c.charCodeAt(0)),alphabet);
 }
 return cachedGuide(text)
}
function initGuide(openWeights){
 let cache;
 function phase(n){
  if(!cache){
   const rows=execute('cache',[0,1]).trim().split('\n').map(line=>line.trim().split(/\s+/).slice(1).map(Number));
   if(rows.length!==16||rows.some((r,i)=>r.length!==5||r[0]!==i||!r.every(Number.isFinite)))throw Error('Invalid V14 table');
   cache=rows;
  }
  return cache[n%16];
 }
 let turn=0;
 const out=$('agentAnswer'),log=$('gLog'),links=$('gActions'),status=$('gStatus');
 const step=(name,body)=>{const wrap=document.createElement('div');wrap.className='auditstep';wrap.innerHTML='<span class="number">'+(log.children.length+1)+'</span><div><b></b><p></p></div>';wrap.querySelector('b').textContent=name;wrap.querySelector('p').textContent=body;log.append(wrap)};
 const show=(title,body)=>{out.replaceChildren();const h=document.createElement('h2');h.className='gtitle';h.textContent=title;out.append(h);for(const s of body){const p=document.createElement('p');p.textContent=s;out.append(p)}};
 const action=(text,f)=>{const b=document.createElement('button');b.textContent=text;b.onclick=guard(f);links.append(b)};
 const jump=(label,id,focus)=>action(label,()=>{document.querySelector('[data-page="'+id+'"]').click();if(focus)$(focus).scrollIntoView({block:'center'})});
 const p=x=>(x*100).toFixed(3)+'%';
 const measured=()=>{const tests=seriesOf('repeat'),ok=m=>tests.reduce((s,j)=>s+high(j,m===4?3-2*j.swap:1+2*j.swap),0)/tests.reduce((s,j)=>s+j.shots,0);return tests.length===8?'In the earlier wire swap, sets of four events gave '+p(ok(4))+' correct versus '+p(ok(2))+' for pairs. Both used the same 262,144 shots.':'The earlier comparison is incomplete.'};
 const openStudy=()=>jump('See the hardware records','data','device');
 function report(title,body){
  files.brief={name:'Quantumfied-local-check.txt',text:[title,...body,'',...Array.from(log.children,x=>x.querySelector('b').textContent+' — '+x.querySelector('p').textContent),'','Simulation and saved hardware evidence. No new hardware job.'].join('\n')+'\n'};
  action('Save this summary',()=>save('brief'))
 }
 async function answer(key,query='',source='Quick action'){
  const ticket=++turn;
  out.textContent='Checking…';links.replaceChildren();log.replaceChildren();status.textContent=source;
  $('glabel').textContent=({replay:'Saved hardware · ideal replay',faults:'Binary · controlled fault injection',hardware:'Tuna-9 · physical measurements',classical:'Timing · classical CPU',traffic:'Design · generic digital logic',code:'Source · ZMath Code',fusion:'STEP · synthetic geometry',help:'Guide · first steps',other:'Offline guide · choose a task',cache:'V14 · CPU batch',count:'QF-1 · local simulation',pulse:'Pulse choice · local simulation',auto:'Automatic check · local simulation'})[key];
  try{
   if(key==='auto'||key==='pulse'){
    show('Testing the simulated chip…',['Comparing eight pulse settings at four event counts. You can keep using the other tabs.']);
    step('Test the input range','The four supported counts are 0, 21, 120 and 141. All four must pass.');
    if($('sweepPulse').disabled)await new Promise(ok=>{const t=setInterval(()=>{if(!$('sweepPulse').disabled||ticket!==turn){clearInterval(t);ok()}},60)});
    if(ticket!==turn)return;
    const result=await $('sweepPulse').onclick();
    if(ticket!==turn)return;
    if(!result)throw Error($('pulseResult').textContent);
    const {pick,passed,program,threshold,limit,j,c,g,list}=result;
    step('Compare 32 simulated cases',passed+' of 8 settings met both limits. The test requires at least '+p(threshold)+' correct and at most '+p(limit)+' outside the qubit’s two working levels.');
    if(!pick){show('No pulse passed both limits.',['Each setting missed a limit on at least one count. The app has kept the limits you chose.']);jump('Review settings','chip','pulseResult');return}
    const verify=counts.map(n=>{const v=execute('transmon',[n,j,c,pick.t,pick.s,g,96]).split('\n')[2].split(' ').slice(2).map(Number);if(v.length!==3||Math.abs(v[0]+v[1]+v[2]-1)>1e-8||!v.every(Number.isFinite))throw Error('The second calculation was inconclusive.');return {n,correct:v[n>=120?1:0],leak:v[2],v}});
    const low=Math.min(...verify.map(r=>r.correct)),highLeak=Math.max(...verify.map(r=>r.leak));
    const passedAgain=low>=threshold&&highLeak<=limit;
    step('Retest the choice','At twice the resolution, the worst correct rate was '+p(low)+' and the largest final leakage was '+p(highLeak)+'. '+(passedAgain?'Both limits still passed.':'The result changed. Treat this as unresolved.'));
    const title=passedAgain?'Try a '+pick.t+' ns '+pick.kind.toLowerCase()+' pulse.':'The finer calculation changed the result.';
    const lines=[passedAgain?'This was the shortest tested duration that met both limits. The test used a simulated superconducting qubit. A lab still needs to check the pulse.':'No setting is recommended. Inspect the individual results before proceeding.','The model used EJ/h '+j+' MHz, EC/h '+c+' MHz and a '+g+' ns gap.'];
    if(key==='auto'){const extra=terminalResults();lines.push(extra?extra.summary:measured());lines.push('If you only need to count, use a regular counter. It was faster. The simulator is useful for investigating errors before testing a device.')}
    show(title,lines);
    const text=files.sweep.text;
    const data={name:'QF1-automatic-check.csv',text:text+verify.map(x=>[x.n,j,c,g,pick.t,pick.kind,96,...x.v,x.correct,threshold,limit,+(x.correct>=threshold&&x.leak<=limit)].join(',')).join('\n')+'\n'};
    action('Save 36 results',()=>{files.autoRun=data;save('autoRun')});
    const detail=()=>{document.querySelector('[data-page=chip]').click();$('pulseResult').scrollIntoView({block:'center'})};
    action('Inspect the tests',detail);
    if(passedAgain)action('View chosen duration',()=>{$('ej').value=j;$('ec').value=c;$('spaceNs').value=g;$('ns').value=pick.t;document.querySelector('[data-page=chip]').click();$('leakage').scrollIntoView({block:'center'})});
    action('Save decision code',()=>{files.decision={text:program,name:'choice.zm'};save('decision')});report(title,lines);return
   }
   if(key==='replay'){replayHardware(out,step,action,query,openStudy);return}
   if(key==='faults'){
    show('Testing every two-bit change…',['ZMath is checking the signed words used by the local model.']);
    await new Promise(resolve=>setTimeout(resolve,10));if(ticket!==turn)return;
    const [u,v]=execute('resilience',[]).split('\n').map(s=>s.split(' ').slice(1).map(Number));
    const title=fmt(u[0])+' of '+fmt(u[1])+' V14 test cases recovered.';
    const lines=['ZMath flipped two distinct bit positions in every signed word used by the model. The comparison used three copies of each five-bit value with a majority vote. That recovered '+fmt(v[0])+' of '+fmt(v[1])+' cases ('+(100*v[0]/v[1]).toFixed(2)+'%).','A separate full-file test on a copy of the guide recovered all 5,139,200 weights after two flips per word. Row scales and file structure were left intact.','This tests the encoding under a chosen error pattern. It does not measure physical qubit errors, storage reliability or the fastest way to run a model.'];
    show(title,lines);
    step('Use the existing ZMath alphabet','31 signed values from −15 to 15. Each has a 14-bit code stored in a 16-bit field.');
    step('Enumerate every pair of bit positions','91 possible pairs for each V14 word and 105 for each 15-bit repeated word.');
    step('Keep the original safe','The app uses test words. Its normal loader rejects invalid codes. The model file remains unchanged.');
    action('Save ZMath test',()=>{files.faultCode={name:'resilience.zm',text:SOURCE.resilience};save('faultCode')});report(title,lines);return
   }
   if(key==='hardware'){
    const n=receipts.reduce((a,j)=>a+j.shots,0);
    const summary=typeof terminalResults==='function'?terminalResults():null;
    const lines=[measured()];if(summary)lines.unshift(summary.summary);
    lines.push('These saved results include the separate STEP experiment. No experiment was sent from this app.');
    show(fmt(n)+' measured shots in '+receipts.length+' jobs',lines);
    step('Load recorded shots','Read the saved histograms. Each shot can contain several measurements and is counted once.');
    step('Compare both wire assignments','The methods change places so one good wire cannot decide the whole comparison.');
    if(summary)jump('Review the new test','data','terminal');openStudy();jump('Analyse a pair','research');return
   }
   if(key==='cache'){
    const output=execute('cache',[1,4096]).trim();
    show('V14 batch check',[output,'These are repeated ideal CPU simulations on eight inputs. The batch tests the 16-entry phase cache. No hardware shots are used.']);
    step('Check the distribution','Each label should occur 1,024 times.');
    return
   }
   if(key==='count'){
    const raw=query.match(/\b[0-9]+\b/g);
    if(raw&&(raw.length>1||Number(raw[0])>4095||/[-.]\d/.test(query)))throw Error('Try one whole number from 0 to 4095.');
    const n=raw?Number(raw[0]):141;
    const [,word,k,label]=phase(n),tag=counts.indexOf(n),angle=k*45;
    if(tag>=0&&label!==tag)throw Error('V14 label mismatch');
    show(tag<0?'This count is ambiguous.':'The expected label is '+tag.toString(2).padStart(2,'0')+'.',[fmt(n)+' events left the phase at '+angle+'°. '+(tag<0?'Different inputs can look the same. Only 0, 21, 120 and 141 have assigned answers.':'Ideal V14 lookup using word '+word.toString(2).padStart(14,'0')+'. Open the simulator to sample readings.')]);
    step('Count events','One quantum state and two control bits update the phase.');step('Check the promise','The label only identifies a count within the four allowed inputs.');
    action('Open this simulation',()=>{$('events').value=n;$('design').value='7';$('shots').value='32768';$('seed').value='42';document.querySelector('[data-page=lab]').click()});return
   }
   if(key==='classical'){
    show('A regular counter won.', ['Over 4,096 inputs, a four-bit counter took 51.100 ms. The local phase simulation took 66.526 ms and the streaming version took 73.063 ms. All returned the right labels.','Use this simulator when you need to investigate how a qubit could fail.']);
    step('Same task','The timed programs ran in the same ZMath runtime on Windows.');step('Compare 15 trials','The median includes process startup. This is a local result without a speed claim for quantum hardware.');jump('See the comparison','chip','speedTable');return
   }
   if(key==='traffic'){
    show('Fewer control messages at the finish',['For 141 events, streaming E4 issues 36 updates. A local register can wait until the end and issue one. This only works when no operation needs the intermediate phase.','The digital design is small enough to simulate on a PC. A working desktop quantum computer would still need a physical qubit, its controls and cooling.']);
    step('Check the logic','Sharing a counter cut the local design from 65 to 45 generic cells.');step('Compare alternatives','Streaming E4 needs 15 digital cells. The direct classical decoder uses 10. These counts exclude the rest of the system.');jump('Inspect the controller','chip','flow');openStudy();return
   }
   if(key==='fusion'){
    show('Use exact geometry for this check.',['In six real jobs, the corrected projection had the right sign in 14 of 16 synthetic cases. Ten were too uncertain for a clear decision.','The test used a simplified shape. No operating plant or live reactor data was involved.']);
    step('Check the reference','The exact geometric answer is known.');step('Keep the uncertain cases','A correct sign alone can hide a large uncertainty.');jump('See STEP results','data','stepSummary');return
   }
   if(key==='code'){
    show('Inspect the ZMath program.', ['Open the code editor for examples. The chip model can be saved as readable ZMath source or as bytecode for the ZMath runtime.']);
    step('Keep the original','Save your edits before loading a different example.');step('Test locally','The app can run source and export a circuit. Hardware submission is separate.');
    jump('Open code editor','code');action('Save model .zm',()=>$('getModel').click());action('Save model .zmb',()=>$('getBinary').click());action('Save Verilog',()=>$('getLogic').click());return
   }
   show(key==='other'?'Choose one of the local checks.':'A quick way to read the results',[key==='other'?'I could not confidently match the request to a supported check. Try a button above.':'A qubit has two working levels. A pulse changes its state. Leakage means some of the state ends up outside those two levels. A shot is one measurement.','Use Run all checks to compare settings. Choose Real results to see what was measured on a device.']);
   step('Start with a button','These shortcuts work without the language model.');step('Read the label','Simulated means calculated on this computer. Physical results came from Tuna-9.');
   action('Run all checks',()=>answer('auto'));jump('Help and definitions','help')
  }catch(e){show('The check could not finish.',[e.message||'Try the default settings.']);action('Reset and retry',()=>{$('defaultChip').click();answer('auto')})}
 }
 function visitWeights(command){
  document.querySelector('[data-page=weights]').click();
  if(command)openWeights(command);
  $('weightTitle').focus();
 }
 for(const b of document.querySelectorAll('[data-go]'))b.onclick=()=>b.dataset.go==='weights'?visitWeights():answer(b.dataset.go);
 $('localQuery').onsubmit=e=>{
  e.preventDefault();const text=$('guideText').value.trim();if(!text){answer('auto');return}
  if(/^\/v14\s+dot\b/i.test(text)){visitWeights(text);return}
  if(/\b(zchip|signed (?:v14|weights)|v14 dot)\b/i.test(text)){visitWeights();return}
  try{if(/\b(replay|160|181|280|301)\b/i.test(text)){answer('replay',text,'Local hardware replay shortcut');return}
   if(/\b(v14|binary|weight|weights)\b/i.test(text)&&/\b(test|check|repair|recover|errors|flips)\b/i.test(text)){answer('faults',text,'Local diagnostic shortcut');return}
   const result=readLocal(text);answer(result.score>=.65?result.choice:'other',text,'Local model · check the selected action above.')}
  catch(err){answer('other','','Language model unavailable. All buttons still work.')}
 };
 answer('auto','','Started automatically · no network required')
}
