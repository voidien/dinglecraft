// r_jitter: tests/lib/jitter.js drifts performance.now() by a seeded random step, and scripts/gate.mjs --jitter runs suites
// under it. Checks the drift itself (the same seed gives the same steps, the clock only moves forward, each step stays
// under its bound), that the preload changes nothing when DC_JITTER is unset, and the gate's option.
// node tests/repo/r_jitter.js
// Last line "N passed, M failed".
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const P = require('../lib/paths.js');
const J = require('../lib/jitter.js');

let pass = 0, fail = 0;
function ok(n, c) { if (c) pass++; else { fail++; console.log('FAIL ' + n); } return !!c; }

const fixed = () => 1000;
const seq = (seed, ms, n) => { const j = J.makeJitter(seed, ms, fixed); return Array.from({ length: n }, () => j.now()); };
const a = seq(7, 4, 200), b = seq(7, 4, 200), c = seq(8, 4, 200);
ok('the same seed gives the same clock', JSON.stringify(a) === JSON.stringify(b));
ok('another seed gives another clock', JSON.stringify(a) !== JSON.stringify(c));
const steps = a.map((v, i) => v - (i ? a[i - 1] : 1000));
ok('the clock only moves forward', steps.every((d) => d >= 0) && a[199] > a[0]);
ok('each step stays under its bound (4 ms)', steps.every((d) => d < 4) && Math.max(...steps) > 2);
ok('a 0 ms step leaves the clock where it was', seq(3, 0, 50).every((v) => v === 1000));
ok('DC_JITTER is read as <seed>[,<ms>]', J.parse('5').ms === 4 && J.parse('5,2.5').ms === 2.5 && J.parse('12,1').seed === 12);
let bad = 0; for (const s of ['', 'x', '1,', '-1', '1,2,3']) { try { J.parse(s); } catch (e) { bad++; } }
ok('a malformed DC_JITTER is refused', bad === 5);

const PRE = path.join(P.REPO, 'tests', 'lib', 'jitter.js');
const probe = 'const j=require(' + JSON.stringify(PRE) + ');let x=0;for(let i=0;i<100;i++)x=performance.now();const s=j.active();console.log(JSON.stringify(s?{seed:s.seed,ms:s.ms,off:s.offset()}:null))';
function run(env) {
  const e = Object.assign({}, process.env); delete e.DC_JITTER; Object.assign(e, env);
  const r = spawnSync(process.execPath, ['-r', PRE, '-e', probe], { encoding: 'utf8', env: e });
  try { return JSON.parse(r.stdout.trim()); } catch (x) { return 'bad:' + r.stdout + r.stderr; }
}
ok('unset, the preload changes nothing', run({}) === null);
const r1 = run({ DC_JITTER: '9,4' }), r2 = run({ DC_JITTER: '9,4' }), r3 = run({ DC_JITTER: '10,4' });
ok('set, the preload drives performance.now (seed 9: ' + (r1 && r1.off && r1.off.toFixed(1)) + ' ms after 100 calls)', r1 && r1.seed === 9 && r1.off > 0);
ok('  ... and the same seed drifts the same way in another process', r1 && r2 && r1.off === r2.off && r3 && r3.off !== r1.off);

const gm = fs.readFileSync(path.join(P.REPO, 'scripts', 'gate.mjs'), 'utf8');
ok('gate.mjs runs a jittered suite with the preload, and prints the line that reproduces a failure',
  gm.includes("args = ['-r', JITTER_JS, ...args]") && gm.includes("env.DC_JITTER = seed + ',4'") && gm.includes('reproduce: '));
for (const v of ['0', 'x']) {
  const r = spawnSync(process.execPath, [path.join(P.REPO, 'scripts', 'gate.mjs'), '--jitter', v, '--list'], { encoding: 'utf8' });
  ok('gate.mjs refuses --jitter ' + v + ' (exit 2)', r.status === 2);
}

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
