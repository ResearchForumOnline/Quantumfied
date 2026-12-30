'use strict';
// Circuit jobs still run in the original offline WASM engine. The ZMath
// host module checks the job parameters and the engine's integer records.
const runPlan = (function (host) {
  const decide = host.zmathNumber;
  function run(request, execute) {
    // Reject missing, extra and sparse settings before selecting an engine.
    if (!Array.isArray(request) || request.length !== 6 || !Array.from(request).every(Number.isSafeInteger)) throw Error('Check the simulation settings.');
    const family = decide('engine_id', request);
    if (family < 0) throw Error('Check the event count, schedule, samples and seed.');
    const layout = decide('settings', request);
    const h = layout & 1, f = layout >> 1, pair = family !== 0;
    const [n,m,,,shots,seed] = request;
    const engine = ['quantumfied','paired','windows'][family];
    const args = [n,m,h,f,shots,seed];
    const jobs = [[...args,0], [n,shots,seed], [n,m-6,0,shots,seed]];
    const result = execute(engine, jobs[family]);
    if (typeof result !== 'string' || result.length > 1048576) throw Error('The engine returned inconsistent results. Check the settings and run again.');
    const rows = result.trim().split(/\r?\n/).map(s => s.trim().split(/\s+/));
    const mismatch = () => {throw Error('The engine returned inconsistent results. Check the settings and run again.');};
    function one(...tags) {
      const matches = rows.filter(r => tags.includes(r[0]));
      if (matches.length !== 1) mismatch();
      return matches[0];
    }
    const cell = one('CELL').slice(1).map(Number);
    const verdict = one('PASS','ALIAS');
    if (verdict.length !== (verdict[0] === 'PASS' ? 3 : 1)) mismatch();
    const proof = verdict.slice(1).map(Number);
    const words = pair ? one('WORDS').slice(1).map(Number) :
      [...new Set(execute(engine,[...args,3]).trim().split(/\r?\n/).map(row => Number(row.trim().split(/\s+/)[2])))];
    const bins = rows.filter(r => r[0] === 'BIN');
    // Number() alone accepts e.g. 0x01 or 1e0 where the engine writes an integer.
    const integer = /^(0|[1-9][0-9]*)$/;
    const probability = /^(?:[0-9]+(?:[.][0-9]*)?|[.][0-9]+)(?:e[+-]?[0-9]+)?$/i;
    if (!bins.length || bins.length > 4 || bins.some(row => row.length !== 5 ||
        !integer.test(row[1]) || !integer.test(row[3]) || !probability.test(row[2]))) mismatch();
    const pairs = bins.flatMap(row => [Number(row[1]),Number(row[3])]);
    if (![...cell,...proof,...pairs,...words].every(Number.isSafeInteger)) mismatch();
    const checked = decide('reconcile',request,cell,pairs,proof,words);
    if (!checked) mismatch();
    // Probabilities remain floating-point values in the host.
    const p = [0,0,0,0], c = [0,0,0,0];
    for (const bin of bins) {
      const q = Number(bin[2]);
      if (bin.length !== 5 || !Number.isFinite(q) || q < 0 || q > 1 + 1e-9) mismatch();
      p[+bin[1]] = q; c[+bin[1]] = Number(bin[3]);
    }
    if (Math.abs(p.reduce((a,b) => a+b,0)-1) > 0.00001) mismatch();
    const circuit = family === 2 ? execute(engine,[n,m-6,1,1,1]) :
      pair ? execute('square',[n,2]) : execute(engine,[...args,1]);
    return {engine,h,f,pair,result,circuit,words,p,c,checked,t:cell[4],g:cell[6],truth:cell[7],parity:cell[8]};
  }
  function coordinate(tick,axis,label) {
    return decide('dial_coordinate',tick,axis,label)/100000;
  }
  return Object.freeze({run,coordinate});
})(typeof module === 'object' && module.exports ? require('./planning.js') : globalThis.ZMath_planning);
if (typeof module === 'object' && module.exports) module.exports = runPlan;
