'use strict';
const {readFileSync,writeFileSync}=require('fs'),assert=require('node:assert/strict'),{execFileSync}=require('child_process'),path=require('path');
const data=n=>readFileSync(path.join(__dirname,n)),load=n=>JSON.parse(data(n));
const build=require('./model.js'),metadata=load('config.json'),blob=data('guide.v14');
const alphabet=execFileSync(path.resolve(process.argv[2]),['run',path.join(__dirname,'../engine/vocabulary.zmb')]).toString().trim().split(/\r?\n/).map(r=>r.split(' ').map(Number));
const calc=build(metadata,blob,alphabet),train=load('phrases.json'),test=load('checks.json');
const changed=Buffer.from(blob);changed[4*metadata.tokens.length+1]=255;
assert.throws(()=>build(metadata,changed,alphabet),/Invalid V14/);
const words=t=>new Set(t.toLowerCase().match(/[a-z0-9]+/g)||[]);
const samples=Object.entries(train).flatMap(([k,ss])=>ss.map(s=>[k,words(s)]));
function baseline(q){
 const w=words(q);let best=0,id='other';
 for(const [k,s] of samples){const n=[...w].filter(v=>s.has(v)).length;const score=n/(w.size+s.size-n);if(score>best){best=score;id=k}}
 return id
}
calc('best pulse');const results=[];
for(const [wanted,queries] of Object.entries(test))for(const q of queries){
 assert(!Object.values(train).flat().includes(q));
 const t0=performance.now(),v=calc(q),ms=performance.now()-t0;
 results.push({q,wanted,baseline:baseline(q),...v,ms});
}
const measure=k=>results.filter(r=>r[k]===r.wanted).length;
const summary={cases:results.length,model:measure('choice'),keyword:measure('baseline'),medianMS:results.map(x=>x.ms).sort((a,b)=>a-b).slice(29,31).reduce((a,b)=>a+b)/2,unknown:calc('zzzyyyxx').choice,invalidWordRejected:true};
console.log(summary);console.log(results.filter(x=>x.choice!==x.wanted).map(x=>[x.q,x.wanted,x.choice,Math.round(x.score*100)]));
if(process.argv[3])writeFileSync(process.argv[3],JSON.stringify({summary,results},null,1)+'\n')
