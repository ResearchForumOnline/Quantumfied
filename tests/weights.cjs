// Node 22+ with no packages, network or separately installed ZMath compiler.
'use strict';
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const load = (file, encoding) => readFileSync(path.join(root, file), encoding);
const lab = require('../ui/weight-lab.js');
const source = load('engine/weights.zm', 'utf8');
require('../runtime/wasm_exec.js');

// V14 column of ZMath Code's data/vocabulary.csv, expressed in decimal.
// Shafaet Brady Hussain, Quantum Seal V, CC BY 4.0. See runtime/NOTICE.txt.
const primary = [
  3629, 7257, 6325, 4461, 733, 1465, 2929, 5857, 6458, 2894, 4002, 1658, 5578, 4782, 7270, 502,
  15882, 9114, 11602, 10806, 14726, 12382, 13490, 9926, 10525, 13453, 14917, 15649, 11921, 10057, 9125, 12753
];

async function test() {
  const go = new Go();
  const {instance} = await WebAssembly.instantiate(load('runtime/zmath.wasm'), go.importObject);
  go.run(instance);
  function run(program) {
    const out = JSON.parse(zmathRun(JSON.stringify({action:'run', project:'chip', source:program, args:[], prompt:''})));
    assert.equal(out.ok, true, out.error || out.message);
    return out.output;
  }
  const compute = sample => lab.calculate(source, run, sample);
  const custom = (line, mode = 0, scale = 1) => compute({line, mode, scale});

  assert.match(run(source), /TOTAL -23 89 -23\s*$/);
  assert.equal(lab.check(source, run), 'CHECK 32 16352 1024');
  const enumerate = source.split('# Example vectors')[0] + [
    'fn main():',
    '    for w in range(16384):',
    '        let other = exchange(w)',
    '        if other >= 0:',
    '            print(w, other)',
    ''
  ].join('\n');
  const accepted = run(enumerate).trim().split('\n').map(row => row.split(' ').map(Number));
  assert.deepEqual(accepted, primary.map((w, i) => [w, primary[i ^ 16]]).sort((a,b) => a[0] - b[0]));

  // Exercise every ordered pair through the same variable-length program as the UI.
  for (let a = -16; a < 16; a++) {
    for (const first of [-16, 0]) {
      const inputs = Array(16).fill(a);
      const weights = Array.from({length:16}, (_, i) => first + i);
      const out = custom(inputs.join(' ') + ' | ' + weights.join(' '));
      for (const [i, term] of out.terms.entries()) {
        const w = weights[i];
        assert.deepEqual(term, {
          x: a, input: primary[a & 31], w, offset: primary[w + 16],
          converted: primary[w & 31], product:a*w || 0
        });
      }
      const again = compute(lab.readTagged(JSON.stringify(out.tagged)));
      assert.deepEqual(again.terms, out.terms);
    }
  }
  console.log('OK 16,384 raw words, 32 canonical exchanges and 1,024 signed pairs in WebAssembly.');

  const desktop = custom('/v14 dot 3 −4 | -5 2');
  assert.equal(desktop.command, '/v14 dot 3 -4 | -5 2');
  assert.equal(desktop.dot, -23);
  assert.equal(desktop.skipped, 89);
  assert.deepEqual(custom('0b00010110111001 | 12382', 1).terms[0],
    {x:5, input:1465, w:5, offset:12382, converted:1465, product:25});
  assert.equal(custom('1 1 | 1 -1').skipped, 0);
  assert.equal(custom('1 1 | 1 -1').dot, 0);
  const mind = compute(lab.mind);
  assert.equal(mind.dot, -63);
  assert.equal(mind.scaled, -31.5);
  assert.equal(mind.packed, '2d 8e d3 62 1f 28 f8 9a 63 23 1d 1d 03');
  for (let n=1; n<=16; n++) {
    const out = custom('-16 '.repeat(n) + '| ' + '-16 '.repeat(n), 0, n%2 ? 0.000001 : 1000000);
    assert.equal(out.dot, 256*n);
    assert.equal(out.packed.split(' ').length, Math.ceil(n*14/8));
  }
  const meta = JSON.parse(load('guide/config.json', 'utf8'));
  const guide = lab.guide(meta, load('guide/guide.v14').toString('base64'));
  assert.equal(guide.scale, 0.004621292930096388);
  const example = compute(guide);
  assert.deepEqual(example.terms.map(t => t.w), [-3,-2,12,-7,14,-1,-4,-5]);
  assert.equal(example.dot, 85);
  assert.equal(example.skipped, -11);
  assert.equal(example.scaled, 85 * guide.scale);
  assert.equal(custom(example.command).dot, 85);
  console.log('OK desktop command, ZChip packed payload, all tail lengths, guide words and float32 scale.');

  for (const line of ['','1','1|','|1','0|0|0','1 2|3','16|-1','0|-17','0|1.5','1e1|1','1,2|1',
      '1 | print(9)','1 | 0b00000000000001','1 '.repeat(17)+'| '+'1 '.repeat(17)]) {
    assert.throws(() => custom(line), Error, line);
  }
  for (const line of ['-1|1','0|16384','1|0b0','/v14 dot 1|2','1|0b000000000000001']) {
    assert.throws(() => custom(line, 1), Error, line);
  }
  assert.throws(() => custom('0 | 3629', 1), /Input 1/);
  assert.throws(() => custom('1465 3629 | 3629 0', 1), /Weight 2/);
  assert.throws(() => custom('5 | 1464', 2), /Weight 1/);
  for (const scale of [0, -1, NaN, Infinity, 0.00000001, 1000001, '0.5', null]) {
    assert.throws(() => custom('1 | 1', 0, scale), /row scale/);
  }
  for (const mutate of [
    data => delete data.inputs.signed_mapping, data => data.weights.signed_mapping = 'zmath-twos5',
    data => data.weights.codebook = 'V15', data => data.weights.words.pop(), data => data.inputs.words[0] = '1',
    data => data.weights.row_scale = null, data => data.weights.words[0] = 0, data => data.format = 'other'
  ]) {
    const data = structuredClone(mind.tagged);
    mutate(data);
    assert.throws(() => compute(lab.readTagged(JSON.stringify(data))));
  }
  assert.throws(() => lab.calculate(source, () => 'TOTAL 0 0 0', lab.mind), /did not match/);
  assert.throws(() => lab.calculate(source, s => run(s).replace('BYTE 45','BYTE 44'), lab.mind), /did not match/);
  assert.throws(() => lab.calculate(source, s => run(s).replace('BYTE 3\nTOTAL','BYTE 131\nTOTAL'), lab.mind), /did not match/);
  assert.match(run(load('engine/cache.zm', 'utf8').replace('fn main(mode: i64, size: i64):',
    'fn batch(mode: i64, size: i64):') + '\nfn main():\n    batch(1,4096)\n'), /Correct 4096 of 4096\nLabels 1024 1024 1024 1024/);
  console.log('OK malformed inputs, missing tags, invalid primary words, damaged bytes, stale outputs and QF-1 cache.');
}
test().catch(error => { console.error(error); process.exitCode = 1; });
