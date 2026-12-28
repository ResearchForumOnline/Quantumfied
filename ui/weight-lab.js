'use strict';
// Pure helpers for the page and the offline WebAssembly test. Every literal
// inserted into a program is a bounded number. Never splice user text or JSON.
const weightLab = (() => {
  const zmath = 'zmath-twos5', zchip = 'zchip-offset16';
  const desktop = {mode: 0, line: '3 -4 | -5 2', scale: 1};
  const mind = {mode: 0, line: '2 3 4 5 6 7 -5 | -16 -7 -1 0 1 9 15', scale: 0.5};
  const vectors = (left, right) => left.join(' ') + ' | ' + right.join(' ');

  // A small read-only slice of the exact guide shipped with this build.
  // guide/train.py lays out each tensor as float32 scales then uint16 words.
  function guide(meta, model) {
    function slice(start, size) {
      const first = Math.floor(start / 3), end = Math.ceil((start + size) / 3);
      const raw = atob(model.slice(first * 4, end * 4));
      return new DataView(Uint8Array.from(raw, c => c.charCodeAt(0)).buffer, start % 3, size);
    }
    let pos = 0;
    for (const [name, rows, cols] of meta.arrays) {
      if (name === 'head.weight' && rows > 4 && cols >= 8 && meta.actions[0] === 'auto') {
        const scale = slice(pos + 4 * 4, 4).getFloat32(0, true);
        const words = slice(pos + 4 * rows + 2 * 4 * cols, 16);
        const w = Array.from({length: 8}, (_, i) => words.getUint16(2 * i, true));
        return {mode: 2, line: vectors([3, -4, 1, -2, 5, 2, -3, 4], w), scale};
      }
      pos += rows * (4 + 2 * cols);
    }
    throw Error('The guide has no matching output row.');
  }

  function validate({mode, x, w, scale}) {
    if (![0, 1, 2].includes(mode)) throw Error('Choose an input format.');
    if (!Array.isArray(x) || !Array.isArray(w) || x.length !== w.length || x.length < 1 || x.length > 16)
      throw Error('Enter two lists of the same length, with 1 to 16 values each.');
    if (!Number.isFinite(scale) || scale < 0.000001 || scale > 1000000)
      throw Error('Use a row scale from 0.000001 to 1,000,000.');
    for (const [items, words] of [[x, mode === 1], [w, mode !== 0]]) {
      if (!items.every(n => Number.isInteger(n) && (words ? n >= 0 && n < 16384 : n >= -16 && n <= 15)))
        throw Error(words ? 'A raw word must be between 0 and 16383.' : 'Signed values must be whole numbers from −16 to 15.');
    }
    return {mode, x, w, scale};
  }

  function parse({mode, line, scale}) {
    const command = /^\/v14\s+dot\s+/i;
    const clean = line.trim().replace(/−/g, '-');
    if (command.test(clean) && mode !== 0) throw Error('Choose signed integers for a /v14 dot command.');
    const sides = clean.replace(command, '').split('|');
    if (sides.length !== 2 || sides.some(s => !s.trim())) throw Error('Separate inputs and weights with one | character.');
    const [x, w] = sides.map((side, i) => side.trim().split(/\s+/).map(value => {
      if (/^-?\d{1,5}$/.test(value)) return Number(value);
      if ((i ? mode !== 0 : mode === 1) && /^0b[01]{14}$/i.test(value)) return Number(value);
      throw Error('Use space-separated whole numbers. A binary word needs 0b and exactly 14 bits.');
    }));
    return validate({mode, x, w, scale});
  }

  function library(source) {
    const marker = '\n# Example vectors\n';
    const end = source.indexOf(marker);
    if (end < 1) throw Error('Missing weights.zm example.');
    return source.slice(0, end) + '\nfn main():\n';
  }

  function program(source, values) {
    const {mode, x, w, scale} = validate(values);
    const literal = Number.isInteger(scale) ? scale + '.0' : String(scale);
    return library(source) + '    let x = zeros(' + x.length + ')\n    let w = zeros(' + w.length + ')\n' +
      x.map((v, i) => '    x[' + i + '] = ' + v + '\n    w[' + i + '] = ' + w[i] + '\n').join('') +
      '    weigh(x, w, ' + mode + ', ' + literal + ')\n';
  }

  function calculate(source, run, sample) {
    const values = parse(sample);
    const code = program(source, values);
    const lines = run(code).trim().split(/\r?\n/).map(line => line.trim().split(/\s+/));
    const fail = () => { throw Error('The ZMath result did not match the expected format or arithmetic.'); };
    const total = lines.pop();
    if (total[0] === 'REJECT') {
      const side = total[1] === 'INPUT' ? 'Input' : 'Weight';
      throw Error(side + ' ' + Number(total[2]) + ' is not a primary V14 word. No result was calculated.');
    }
    const bytes = lines.splice(values.x.length).map(row => {
      const byte = Number(row[1]);
      if (row[0] !== 'BYTE' || row.length !== 2 || !Number.isInteger(byte) || byte < 0 || byte > 255) fail();
      return byte;
    });
    if (bytes.length !== Math.ceil(14 * values.x.length / 8)) fail();
    if (total[0] !== 'TOTAL' || total.length !== 4 || lines.length !== values.x.length) fail();
    const terms = lines.map((row, i) => {
      if (row[0] !== 'TERM' || row.length !== 7) fail();
      const data = row.slice(1).map(Number);
      const [x, input, w, offset, converted, product] = data;
      if (!data.every(Number.isSafeInteger) || ![input, offset, converted].every(v => v > 0 && v < 16384) ||
          x < -16 || x > 15 || w < -16 || w > 15 || x*w !== product ||
          (values.mode === 1 ? input : x) !== values.x[i] ||
          [w, offset, converted][values.mode] !== values.w[i]) fail();
      return {x, input, w, offset, converted, product};
    });
    const [dot, skipped, scaled] = total.slice(1).map(Number);
    if (terms.reduce((sum, t) => sum + t.product, 0) !== dot ||
        terms.reduce((sum, t) => sum + t.x*(t.w < 0 ? t.w+16 : t.w-16), 0) !== skipped ||
        !Number.isFinite(scaled) || dot * values.scale !== scaled) fail();
    const left = terms.map(t => t.input), right = terms.map(t => t.offset);
    // Check the compact ZChip byte sequence independently, including tail padding.
    const bits = bytes.map(b => b.toString(2).padStart(8, '0')).reverse().join('');
    const expected = right.map(w => w.toString(2).padStart(14, '0')).reverse().join('');
    if (bits !== expected.padStart(bits.length, '0')) fail();
    const packed = bytes.map(b => b.toString(16).padStart(2, '0')).join(' ');
    const command = '/v14 dot ' + vectors(terms.map(t => t.x), terms.map(t => t.w));
    const tagged = {
      format: 'quantumfied-dot-1',
      inputs: {codebook: 'V14', signed_mapping: zmath, words: left},
      weights: {codebook: 'V14', signed_mapping: zchip, words: right, row_scale: values.scale}
    };
    return {code, terms, dot, skipped, scaled, command, tagged, packed};
  }

  function readTagged(text) {
    const obj = JSON.parse(text);
    const x = obj?.inputs, w = obj?.weights;
    if (obj?.format !== 'quantumfied-dot-1' || x?.codebook !== 'V14' || w?.codebook !== 'V14' ||
        x.signed_mapping !== zmath || w.signed_mapping !== zchip)
      throw Error('Expected quantumfied-dot-1 with ZMath inputs and ZChip weights. Both V14 tags are required.');
    const values = validate({mode: 1, x: x.words, w: w.words, scale: w.row_scale});
    return {mode: 1, line: vectors(values.x, values.w), scale: values.scale};
  }

  function check(source, run) {
    const result = run(library(source) + '    check_words()\n').trim();
    if (result !== 'CHECK 32 16352 1024') throw Error('Unexpected V14 self-check result.');
    const a = calculate(source, run, desktop), b = calculate(source, run, mind);
    const restored = calculate(source, run, readTagged(JSON.stringify(b.tagged)));
    if (b.packed !== '2d 8e d3 62 1f 28 f8 9a 63 23 1d 1d 03') throw Error('ZChip payload bytes did not match.');
    if (a.dot !== -23 || a.skipped !== 89 || b.dot !== -63 || b.scaled !== -31.5 ||
        restored.scaled !== b.scaled) throw Error('One of the reference examples failed.');
    return result;
  }
  return {desktop, mind, guide, parse, program, calculate, readTagged, check};
})();
if (typeof module !== 'undefined') module.exports = weightLab;
