// Run the actual offline circuit engines. No npm packages, hardware or network.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=(file,encoding='utf8')=>fs.readFileSync(path.join(__dirname,'..',file),encoding);
const {run}=require('../ui/run-plan.js');
const {zmathNumber:policy}=require('../ui/planning.js');
require('../runtime/wasm_exec.js');

async function test(){
  const isolated={};
  vm.runInNewContext(read('ui/planning.js'),isolated);
  assert.equal(isolated.ZMath_planning.zmathNumber('count_slot',141),3);
  assert.ok(Object.isFrozen(isolated.ZMath_planning));
  const {coordinate}=require('../ui/run-plan.js');
  for (const [tick,x,y] of [[0,225,120],[18,129,24],[36,33,120],[54,129,216]]) {
    assert.ok(Math.abs(coordinate(tick,0,0)-x)<0.000012);
    assert.ok(Math.abs(coordinate(tick,1,0)-y)<0.000012);
  }
  assert.throws(()=>coordinate(-1,0,1));
  assert.throws(()=>coordinate(72,0,1));
  const app=read('Quantumfied.html');
  for(const script of ['planning','run-plan','app'])assert.ok(app.includes(read('ui/'+script+'.js').replace(/\r\n/g,'\n')));
  const go=new Go();
  const {instance}=await WebAssembly.instantiate(read('runtime/zmath.wasm',null),go.importObject);
  go.run(instance);
  const source=Object.fromEntries(['quantumfied','paired','windows','square'].map(key=>[key,read('engine/'+key+'.zm')]));
  function execute(name,args){
    const job=JSON.parse(zmathRun(JSON.stringify({action:'run',project:'chip',source:source[name],args,prompt:''})));
    assert.equal(job.ok,true,job.error || name);
    return job.output.trim();
  }
  let simulations=0;
  const known=[0,21,120,141];
  for(let mode=0;mode<=8;mode++){
    for(const [h,f] of [[0,0],[0,1],[1,0],[1,1]]){
      for(const n of [...known,1,16,99]){
        try {
          const job=run([n,mode,h,f,43,42],execute);
          assert.equal(job.engine,mode<5?'quantumfied':mode===5?'paired':'windows');
          assert.equal(job.h,mode<5?h:1);
          assert.equal(job.f,mode<5?f:1);
          assert.equal(job.truth,known.indexOf(n));
          assert.equal(job.checked,known.includes(n)?1:2);
          assert.equal(job.c.reduce((a,b)=>a+b,0),43);
          assert.equal(job.words.every(x=>x>=0&&x<16384),true);
          assert.match(job.circuit,/qubits/);
          simulations++;
        } catch (error) { throw Error('counts '+[n,mode,h,f]+': '+error.message,{cause:error}); }
      }
    }
  }
  for(const request of [[4095,8,1,1,1,2147483646],[141,7,0,0,1000000,1]]) {
    assert.equal(run(request,execute).c.reduce((a,b)=>a+b,0),request[4]);
    simulations++;
  }
  const valid=[141,7,0,0,17,42];
  let rejected=0;
  for(const [idx,value] of [[0,-1],[0,4096],[1,-1],[1,9],[2,2],[3,-1],[4,0],[4,1000001],[5,0],[5,2147483647],[4,1.2],[2,NaN]]){
    const bad=valid.slice();bad[idx]=value;
    let calls=0;
    assert.throws(()=>run(bad,()=>{calls++}),/Check/);
    assert.equal(calls,0);rejected++;
  }
  for (const invalid of [valid.slice(0,5), [...valid,0], new Array(6)]) {
    let calls=0;
    assert.throws(()=>run(invalid,()=>{calls++}),/Check/);
    assert.equal(calls,0); rejected++;
  }
  const result=run(valid,execute).result;
  const bin=result.split('\n').find(s=>s.startsWith('BIN '));
  for(const invalid of [
    result.replace(/BIN (\d+) /,'BIN 0x$1 '),
    result.replace(/(BIN \d+ \S+ )(\d+)/,'$1$2e0'),
    result.replace('CELL 7 141 ','CELL 7 120 '), result.replace('CELL 7 ','CELL 6 '),
    result.replace(bin,bin+'\n'+bin), result.replace(bin,''), result.replace(/BIN \d+ /,'BIN 4 '),
    result.replace(/BIN 1 /,'BIN 3 '),result.replace(/BIN \d+ \S+ /,'BIN 1 NaN '),
    result.replace(/BIN \d+ \S+ \d+/,'BIN 1 0 18'),
    result.replace(/WORDS .+/,'WORDS 0'), result.replace(/PASS .+/,'ALIAS'),
    result.replace(/PASS .+/,'PASS 17 18'), result.replace(/PASS .+/,'PASS -1 17'),
  ]){
    assert.notEqual(invalid,result);
    let calls=0;
    assert.throws(()=>run(valid,()=>{calls++;return invalid}),/inconsistent/);
    assert.equal(calls,1);rejected++;
  }
  for(let n=0;n<=4095;n++)assert.equal(policy('count_slot',n),known.indexOf(n));
  console.log('Passed',simulations,'WASM simulations,',rejected,'rejections, 4096 event counts.');
}
test().catch(e=>{console.error(e);process.exitCode=1});
