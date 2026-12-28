'use strict';
function initWeights() {
  const mode = $('weightMode'), line = $('weightLine'), scale = $('weightScale');
  const problem = $('weightProblem'), results = $('weightResults'), pending = $('weightPending');
  const run = source => zrequest('run', source).output;
  const presets = {
    weightCancel: 'Two product changes cancel. Look at the running change, then replace the first input with 2.',
    weightDesktop: 'TalkToAi Code uses two signed lists. Try changing −4 to 4 and compare both sums.',
    weightMind: 'Seven terms and a scale of 0.5 from the ZChip Mind format 1 test. The expected result is −31.5.',
    weightGuide: 'Actual guide weights and scale from head.weight, row 4, columns 0–7. These sample inputs test part of the Auto row. They do not predict an action.'
  };
  let current, revision = 0, opened = false;
  function mark(origin, selected) {
    $('weightOrigin').textContent = origin;
    for (const id of Object.keys(presets)) $(id).setAttribute('aria-pressed', id === selected);
    $('weightHint').textContent = [
      'Use 1 to 16 integers from −16 to 15 on each side. You can also paste a /v14 dot command.',
      'Enter 1 to 16 words on each side, in decimal or as 0b and exactly 14 bits. Use ZMath inputs and ZChip weights.',
      'Use signed inputs from −16 to 15 and raw ZMath weight words, up to 16 on each side.',
      'Use 1 to 16 signed inputs, then | and the ZChip weight bytes in hexadecimal. Example: 3 -4 | 7a 86 54 0b. Keep the row scale separate.'
    ][mode.value];
  }
  function clear() {
    revision++;
    current = null;
    results.hidden = true;
    pending.textContent = 'Values changed. Calculate again to update the result.';
    pending.hidden = false;
    problem.textContent = '';
  }
  function fail(error) {
    clear();
    pending.hidden = true;
    problem.textContent = error.message;
  }
  function render(result) {
    const {dot, scaled, skipped, terms, effects, shift, changed} = result;
    $('weightDot').textContent = dot;
    const displayed = Number(scaled.toPrecision(10));
    $('weightScaled').textContent = (scaled === displayed ? '' : '≈ ') + displayed;
    $('weightSkipped').textContent = skipped;
    $('weightComparison').textContent = shift !== 0
      ? 'Skipping conversion ' + (shift > 0 ? 'raises' : 'lowers') + ' the integer sum by ' + Math.abs(shift) + ' before scaling.'
      : changed ? 'The changes to ' + changed + ' products cancel. Both totals match even though the weights were misread.'
      : 'All inputs are zero. Both totals stay at zero even when the weights are misread.';
    const body = $('weightBody');
    const detail = $('weightEffectsBody');
    body.replaceChildren();
    detail.replaceChildren();
    const signed = n => n > 0 ? '+' + n : String(n);
    terms.forEach((t, i) => {
      const tr = body.insertRow(), th = document.createElement('th');
      th.scope = 'row';
      th.textContent = i + 1;
      tr.append(th);
      for (const n of [t.x, t.input, t.w, t.offset, t.converted, t.product]) tr.insertCell().textContent = n;
      const row = detail.insertRow(), head = document.createElement('th');
      head.scope = 'row';
      head.textContent = i + 1;
      row.append(head);
      const effect = effects[i];
      for (const n of [t.x, t.w, effect.raw, signed(effect.delta), signed(effect.cumulative)]) row.insertCell().textContent = n;
    });
    if (changed && !shift) $('weightEffects').open = true;
    $('weightBits').textContent = [' #  ZMath input     ZChip weight    ZMath weight',
      ...terms.map((t, i) => String(i + 1).padStart(2, ' ') + '  ' +
        [t.input, t.offset, t.converted].map(binary).join('  '))].join('\n');
    $('weightPacked').textContent = result.packed;
    $('weightCmd').textContent = result.command;
    $('weightRaw').textContent = mode.value === '1' ? 'Use signed integers' : 'Use as raw words';
    $('weightBytes').disabled = mode.value === '3';
    pending.hidden = true;
    problem.textContent = '';
    current = result;
    results.hidden = false;
  }
  function show(sample, origin, selected) {
    clear();
    try {
      const result = weightLab.calculate(SOURCE.weights, run, sample);
      mode.value = sample.mode;
      line.value = sample.line;
      scale.value = sample.scale;
      mark(origin, selected);
      render(result);
    } catch (e) { fail(e); }
  }
  function calculate() {
    clear();
    try {
      render(weightLab.calculate(SOURCE.weights, run, {
        mode: Number(mode.value), line: line.value, scale: scale.valueAsNumber
      }));
    } catch (e) { fail(e); }
  }
  function example(id) {
    try {
      const sample = id === 'weightCancel' ? weightLab.cancellation : id === 'weightDesktop' ? weightLab.desktop :
        id === 'weightMind' ? weightLab.mind : weightLab.guide(LM, MODEL);
      show(sample, presets[id], id);
    } catch (e) { fail(e); }
  }
  for (const id of Object.keys(presets)) $(id).onclick = () => example(id);
  $('weightForm').oninput = () => {
    clear();
    mark('Custom values. The scale multiplies the completed integer sum.');
  };
  $('weightForm').onsubmit = e => { e.preventDefault(); calculate(); };
  $('weightRaw').onclick = () => {
    if (!current) return;
    if (mode.value === '1') show({mode:0, line:current.command, scale:current.tagged.weights.row_scale},
      'The same signed values with the original scale.');
    else show(weightLab.readTagged(JSON.stringify(current.tagged)),
      'The same inputs and weights, now in their separate V14 conventions.');
  };
  $('weightBytes').onclick = () => {
    if (current) show(weightLab.asPacked(current), 'ZMath read the packed bytes and checked the final padding bits.');
  };
  $('weightEdit').onclick = () => {
    if (!current) return;
    document.querySelector('[data-page=code]').click();
    loadEditor('Signed V14 weights', 'zm', current.code, '',
      'Use Run locally. TOTAL shows the integer sum, the sum if conversion is skipped and the scaled result.');
    $('editor').focus();
  };
  $('weightSource').onclick = () => {
    if (!current) return;
    files.weights = {name: 'signed-weights.zm', text: current.code};
    save('weights');
  };
  $('weightSave').onclick = () => {
    if (!current) return;
    files.dot = {name: 'signed-weights.json', text: JSON.stringify(current.tagged, null, 2) + '\n'};
    save('dot');
  };
  $('weightFile').onchange = async event => {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = '';
    clear();
    pending.textContent = 'Reading the tagged V14 file…';
    const request = revision;
    try {
      if (file.size > 8192) throw Error('Choose a JSON example smaller than 8 KiB.');
      const text = await file.text();
      if (request !== revision) return;
      show(weightLab.readTagged(text), 'Loaded tagged V14 vectors. ZMath recomputed the result.');
    } catch (e) {
      if (request === revision) fail(e instanceof SyntaxError ? Error('Choose a valid JSON example.') : e);
    }
  };
  $('weightCheck').onclick = () => {
    const report = $('weightReport');
    try {
      weightLab.check(SOURCE.weights, run);
      report.textContent = 'Passed. 32 primary words, 16,352 rejected inputs, 1,024 products, cancellation, a JSON round trip and 18 rejected packed inputs.';
    } catch (e) { report.textContent = 'Self-check failed. ' + e.message; }
  };
  return lineFromGuide => {
    if (lineFromGuide) {
      mode.value = 0;
      line.value = lineFromGuide;
      scale.value = 1;
      mark('Command from Auto check. Running with a scale of 1.');
      calculate();
    } else if (!opened) example('weightDesktop');
    opened = true;
  };
}
