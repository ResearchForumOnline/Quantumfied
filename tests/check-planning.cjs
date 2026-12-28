// Compare the checked-in browser host with a clean emit, without rewriting it.
"use strict";
const {execFileSync} = require("node:child_process");
const {readFileSync, mkdtempSync, rmSync} = require("node:fs");
const {join} = require("node:path");
const {pathToFileURL} = require("node:url");
const {tmpdir} = require("node:os");
const assert = require("node:assert/strict");
const bundled = require("../ui/planning.js");

async function verify() {
  const [compiler = "zmath", target = "js"] = process.argv.slice(2);
  assert.ok(["js", "mjs"].includes(target), "expected js or mjs");
  const cwd = join(__dirname, "..");
  const folder = mkdtempSync(join(tmpdir(), "quantumfied-plan-"));
  try {
    const out = join(folder, "planning." + target);
    execFileSync(compiler, ["check", "engine/planning.zm"], {cwd});
    execFileSync(compiler, ["emit-host", "engine/planning.zm", "-o", out], {cwd});
    const source = p => readFileSync(p, "utf8").replace(/\r\n/g, "\n");
    const fresh = source(out);
    const committed = source(join(cwd, "ui", "planning.js"));
    const program = s => s.match(/Integer program SHA-256 ([0-9a-f]{64})/)[1];
    assert.equal(program(fresh), program(committed));
    if (target === "js") assert.equal(fresh, committed, "Rebuild ui/planning.js");
    const emitted = target === "js" ? require(out) : await import(pathToFileURL(out));
    let n = 0;
    function compare(expected, method, ...args) {
      assert.equal(emitted.zmathNumber(method, ...args), expected, method);
      assert.equal(bundled.zmathNumber(method, ...args), expected, method);
      n++;
    }
    for (let mode = 0; mode < 9; ++mode) {
      for (let bits = 0; bits < 4; ++bits) {
        const request = [4095, mode, bits & 1, bits >> 1, 1000000, 2147483646];
        compare(mode < 5 ? 0 : mode === 5 ? 1 : 2, "engine_id", request);
        compare(mode < 5 ? bits : 3, "settings", request);
      }
    }
    for (let count = 0; count < 4096; count++)
      compare([0,21,120,141].indexOf(count), "count_slot", count);
    const window = [[0,7,1,1,3,42], [7,0,1,1,0,0,2,0,0], [0,3,2,0]];
    compare(1, "reconcile", ...window, [3,3], [3629]);
    compare(0, "reconcile", ...window, [3,3], [0]);
    compare(0, "reconcile", ...window, [2,3], [3629]);
    compare(0, "reconcile", ...window, [], [3629]);
    compare(2, "reconcile", [2,7,1,1,3,42], [7,2,1,1,0,0,2,-1,0], [0,3,2,0], [], [3629]);
    const {coordinate} = require("../ui/run-plan.js");
    for (let tick=0; tick<72; ++tick) {
      const angle=tick*Math.PI/36;
      const dir=[Math.cos(angle),-Math.sin(angle)];
      for (const label of [0,1]) {
        const radius=label ? 67.882*0.6/Math.max(...dir.map(Math.abs)) : 96;
        for (const axis of [0,1]) {
          const xy=coordinate(tick,axis,label);
          const ideal=[129,120][axis]+radius*dir[axis];
          assert.ok(Math.abs(xy-ideal)<0.000012, JSON.stringify({tick,axis,label,xy,ideal}));
          assert.equal(xy,emitted.zmathNumber("dial_coordinate",tick,axis,label)/100000);
          n++;
        }
      }
    }
    console.log("Verified", n, "simulator decisions against", target, "generation.");
  } finally {
    rmSync(folder, {recursive:true, force:true});
  }
}
verify().catch(error => { console.error(error); process.exitCode = 1; });
