'use strict';
const programs=[
 ['Quantum · four-event counter','zm',SOURCE.windows,'141 1 0 32768 42','Inputs are event count, mode (0, 1, 2), task (0 to simulate), samples and seed.'],
 ['V14 · signed weights','zm',SOURCE.weights,'','Run locally. TOTAL shows the signed sum, the sum without conversion and the scaled result.'],
 ['Quantum · Bell pair','zq','bell\nprobs\n','','Measure the rightmost bit as q0. For samples replace probs with shots 4096.'],
 ['Quantum · phase interference','zq','qubits 2\nh 0\nh 1\ncp 0 1 3*pi/4\nrzz 0 1 -pi/4\nh 0\nh 1\nprobs\n','','Try 3*pi/4 or a different angle. Inspect the exported logical gate count.'],
 ['Quantum · angle scan','zm',SOURCE.scan,'16','Number of equally spaced intervals from 0 to 360°.'],
 ['Data · histogram','zm',SOURCE.tally,'','Use a vector to count repeated measurements.'],
 ['Everyday · shopping total','zm',SOURCE['unit-prices'],'','Edit the three prices in pennies.'],
 ['Everyday · unit conversion','zm',SOURCE.temperature,'20','Temperature in degrees Celsius.'],
 ['Functions · reusable code','zm',SOURCE.functions,'6','Edit the function or call it with new inputs.'],
 ['ZBA · direction scores','zm',SOURCE.geometry,'','Compute signed directions using typed ZMath words.'],
 ['Quantum · search rotations','zm',SOURCE.search,'21 120','Inputs are an odd a and even b. The full search tries 5,184 alternatives.'],
 ['Beginner · first program','zm','fn main():\n    print("Hello from ZMath Code")\n','','Use four spaces to indent a block.']
];
let changed=false,ctxSummary='',connection=false;
function displayError(e){$('error').hidden=false;$('error').textContent=e.message}
function zrequest(action,source,args=[]){
 const r=JSON.parse(window.zmathRun(JSON.stringify({action,source,args,project:'chip',prompt:''})));
 if(!r.ok)throw Error(r.error||r.message||'ZMath rejected this input. Check the program and arguments.');
 return r
}
function editState(){
 let q=$('lang').value==='zq';
 for(const id of ['inspectCircuit','exportCQ','translate'])$(id).disabled=!q;
 $('arguments').disabled=q;
 $('line').textContent=$('editor').value.split('\n').length+' lines'+(changed?' · edited':'');
}
function loadEditor(name,lang,code,args,hint){
 if(changed&&!confirm('Replace the unsaved program?'))return;
 $('editor').value=code;$('editName').textContent=name;$('lang').value=lang;$('arguments').value=args;$('hint').textContent=hint;$('console').textContent='Ready.';changed=false;editState();
}
function enterExample(){loadEditor(...programs[+$('example').value])}
function runCode(action){
 const output=$('console'),q=$('lang').value==='zq',src=$('editor').value;
 try{
  const a=q||!$('arguments').value.trim()||action!=='run'?[]:$('arguments').value.trim().split(/[ ,]+/).map(Number);
  if(a.some(n=>!Number.isFinite(n)||Math.abs(n)>Number.MAX_SAFE_INTEGER))throw Error('Use finite numeric inputs within the safe integer range.');
  const name=q?({run:'qrun',check:'qtranslate',inspect:'qinspect',export:'qexport',translate:'qtranslate'})[action]:action;
  const r=zrequest(name,src,a);
  if(action==='check'){output.textContent='Check passed.';return}
  if(action==='inspect'){
   let v=r.report;
   output.textContent='Logical cQASM before hardware compilation\n'+v.qubits+' qubits · '+v.gates+' gates · '+v.two_qubit+' two-qubit gates\nDepth '+v.depth+' · '+v.barriers+' barriers\nPer wire, q0 first    '+v.per_wire.join('  ')+'\nLinks    '+(v.links.join(', ')||'None')+'\n'+JSON.stringify(v.by_gate,null,2)+'\nMeasurement excluded. Routing and scheduling can change this.';return
  }
  output.textContent=(r.output||'')+(r.value==null?'':'\nReturn value '+JSON.stringify(r.value))||'Completed with no printed output.';
  if(action==='export'||action==='translate'){files.gate={name:'experiment.'+(action==='export'?'cq':'zm'),text:r.output};save('gate')}
 }catch(e){output.textContent='Check your program\n'+e.message}
}
async function fromFile(id,fn){
 const f=$(id).files[0];if(!f)return;
 try{if(f.size>1000000)throw Error('Choose a text file smaller than 1 MB.');fn(await f.text(),f.name)}
 catch(e){displayError(e)}finally{$(id).value=''}
}
function trialSource(){
 const data=$('rawInput').value.trim().replace(/^\uFEFF/,'').split(/\r?\n/);let width=0,n=0,job='',bins=new Map();
 data.forEach((line,i)=>{
   if(!line.trim())return;
   if(i===0&&/^(job,raw_q8_to_q0,shots|bits,shots|bitstring,count)$/i.test(line.trim()))return;
   let fields=line.trim().split(/[\s,]+/);
   if(fields.length===3){
    const id=fields.shift();if(!/^\d+$/.test(id)||(job&&id!==job))throw Error('Use one hardware job at a time.');job=id;
   }
   if(fields.length!==2||!(/^[01]{2,9}$/.test(fields[0]))||!/^\d+$/.test(fields[1]))throw Error('At line '+(i+1)+' use a bit string and a non-negative whole number of shots.');
   width=width||fields[0].length;if(width!==fields[0].length)throw Error('Bit strings must all have the same width.');
   n+=Number(fields[1]);if(!Number.isSafeInteger(n)||n>1e9)throw Error('Use at most one billion shots per job.');
   let index=parseInt(fields[0],2);bins.set(index,(bins.get(index)||0)+Number(fields[1]));
 });
 const a=num('wa'),b=num('wb'),t=+$('wanted').value;
 if(n<2||a===b||Math.max(a,b)>=width)throw Error('Use at least two shots and two distinct wires inside the register.');
 const assignments=[...bins].map(([i,v])=>'    b['+i+'] = '+v).join('\n');
 return SOURCE.trial.replace('fn main(','fn analyse(')+'\nfn main():\n    let b=zeros(512)\n'+assignments+'\n    analyse(b,'+a+','+b+','+t+')\n';
}
function scoreTrial(){
 try{
  const source=trialSource(),msg=zrequest('run',source).output.trim().split('\n').map(l=>l.split(' ').slice(1).map(Number)),wires=[num('wa'),num('wb')];
  const [x,y,d]=msg;
  $('pairOutput').innerHTML=table(['Wire','Correct','Rate','95% Wilson'],[x,y].map(([i,n,k,p,l,u])=>['q'+wires[i],fmt(k)+' / '+fmt(n),pct(p),pct(l)+' – '+pct(u)]))+'<div class="metrics">'+metric('A only',fmt(d[0]))+metric('B only',fmt(d[1]))+metric('B minus A',(d[2]*100).toFixed(2)+' pp')+'</div><p>Paired standard error '+(d[3]*100).toFixed(3)+' percentage points.</p>';
  files.runpair={name:'analyse-measurements.zm',text:source};
  files.analysis={name:'wire-comparison.csv',text:'wire,target,shots,correct,rate,lower95,upper95,only_correct,B_minus_A,paired_SE\n'+[x,y].map(([i,...r])=>[wires[i],$('wanted').value,...r,d[i],d[2],d[3]].join(',')).join('\n')+'\n'};
  $('saveanalysis').disabled=false;$('saverun').disabled=false;
 }catch(e){$('pairOutput').textContent=e.message;$('saveanalysis').disabled=true;$('saverun').disabled=true}
}
function loadDemo(){
 const [id,extended]=$('demoJob').value.split('-');const j=receipts.find(r=>r.id===+id);
 $('rawInput').value=Object.entries(j.bins).map(([b,n])=>(+b).toString(2).padStart(9,'0')+','+n).join('\n');
 $('wa').value=extended?5+j.swap:1+2*(j.swap||0);$('wb').value=extended?6-j.swap:3-2*(j.swap||0);$('wanted').value=j.index>>1;
 $('origin').textContent='Job '+j.id+' · '+(extended?j.extended:j.n)+' events · '+(j.name==='commit'?'A = E4, B = local frame':j.name==='repeat'?'A = E2, B = E4':'A = T per pair, B = four events');scoreTrial();
}
function previewTutor(){
 const q=$('question').value.trim();$('previewText').textContent=(q||'Your question will appear here.')+($('share').checked?'\n\n'+ctxSummary:'\n\nNo experiment summary selected.');
 $('ask').disabled=!connection||!q||asking;
}
let asking=false;
async function api(path,obj){
 const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json','X-Quantumfied':window.QF_SESSION},credentials:'omit',redirect:'error',body:JSON.stringify(obj),cache:'no-store'});
 const data=await r.json();if(!r.ok)throw Error(data.error||'Unable to complete this request.');return data
}
async function checkConnection(){
 const slot=$('where');connection=false;
 if(!window.QF_SESSION){slot.textContent='Offline HTML. To use OpenAI, open the Quantumfied launcher in the desktop package. The guide below is available now.';previewTutor();return}
 try{let status=await api('/status',{});connection=status.ready;slot.textContent=connection?'API key loaded locally · '+status.model+'. A live request will check access.':'No key in memory. Use the hidden terminal prompt and then check again.'}
 catch(e){slot.textContent='Local launcher unavailable. Restart the app to reconnect.'}
 previewTutor()
}
async function askTutor(){
 if(!connection||asking||!$('question').value.trim())return;
 asking=true;previewTutor();$('answer').textContent='Waiting for the OpenAI API…';$('resetAI').disabled=true;
 try{
 const r=await api('/ask',{question:$('question').value.trim(),context:$('share').checked?ctxSummary:''});
 $('answer').textContent=r.model+'\n\n'+r.answer
 }catch(e){$('answer').textContent=e.message}
 finally{asking=false;$('resetAI').disabled=false;previewTutor()}
}
function initResearch(){
 $('example').innerHTML=programs.map(([name],i)=>'<option value="'+i+'">'+name+'</option>').join('');
 $('loadExample').onclick=enterExample;enterExample();
 $('editor').oninput=()=>{changed=true;editState()};
 $('editor').onkeydown=e=>{if(e.key==='Tab'){e.preventDefault();e.target.setRangeText('    ',e.target.selectionStart,e.target.selectionEnd,'end');changed=true;editState()}else if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();runCode('run')}};
 $('lang').onchange=editState;
 $('labCircuit').onclick=()=>loadEditor('Current simulator circuit','zq',files.q.text,'','Hardware mapping and shot counts are separate from this logical circuit.');
 $('sourcefile').onchange=()=>fromFile('sourcefile',(text,name)=>loadEditor(name,name.endsWith('.zq')?'zq':'zm',text,'','Your local file.'));
 for(const [id,a] of Object.entries({execute:'run',validate:'check',inspectCircuit:'inspect',translate:'translate',exportCQ:'export'}))$(id).onclick=()=>runCode(a);
 $('savecode').onclick=()=>{files.codefile={text:$('editor').value,name:'experiment.'+$('lang').value};save('codefile')};
 $('saveout').onclick=()=>{files.log={text:$('console').textContent,name:'ZMath-output.txt'};save('log')};
 $('demoJob').innerHTML=receipts.filter(j=>j.name==='window'||j.name==='repeat').sort((a,b)=>b.n-a.n).map(j=>'<option value="'+j.id+'">'+j.id+' · '+j.n+' events · '+j.name+'</option>').join('');
 for(const j of seriesOf('commit')){
  $('demoJob').add(new Option(j.id+' · '+j.n+' events · local',j.id));
  $('demoJob').add(new Option(j.id+' · '+j.extended+' events · extended',j.id+'-long'))
 }
 $('loadJob').onclick=loadDemo;$('tally').onclick=scoreTrial;loadDemo();
 for(let x of ['wa','wb','wanted','rawInput'])$(x).oninput=()=>{$('origin').textContent='Edited inputs · run the comparison again.';$('pairOutput').textContent='Ready to analyse.';$('saveanalysis').disabled=true;$('saverun').disabled=true};
 $('histfile').onchange=()=>fromFile('histfile',(text,name)=>{$('rawInput').value=text;$('origin').textContent='Local file · '+name;scoreTrial()});
 $('saveanalysis').onclick=()=>save('analysis');$('saverun').onclick=()=>save('runpair');
 $('question').oninput=previewTutor;$('share').onchange=previewTutor;
 $('resetAI').onclick=()=>{$('question').value='';$('answer').textContent='';$('share').checked=false;previewTutor()};
 document.querySelectorAll('.topic').forEach(b=>b.onclick=()=>{$('question').value=b.textContent;previewTutor()});
 $('connection').onclick=checkConnection;$('ask').onclick=askTutor;previewTutor();
}
