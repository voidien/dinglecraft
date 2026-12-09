/* w_exports.js (core group): the export list (VOX_EX in src/core/p01b_rng_noise.js). A system pushes its test exports onto
   it beside its own code instead of editing the one core export line in src/boot/export_boot.js, which every two features
   in flight would otherwise both edit (docs/FORK_AUDIT.md, F8).
   Covers: the list fills window.__vox after its literal, under every other export; every name on it reaches __vox with its own value (nothing hides
   it); no name is on it twice; the tick list exports through it and not through the core line. */
'use strict';
const fs = require('fs');
const boot = require('../lib/c_boot.js'), { ok } = boot;
const V = boot({});

const ex = fs.readFileSync(boot.P.SRC.boot + 'export_boot.js', 'utf8');
ok('the list fills __vox right after its literal, only where no other export has the name', /\}\};\n\s*for\(const o of \[\{VOX_EX\},\.\.\.VOX_EX\]\)for\(const k of Object\.keys\(o\)\)if\(!\(k in window\.__vox\)\)window\.__vox\[k\]=o\[k\];/.test(ex));
const L = V.VOX_EX;
ok('the list is exported, and holds plain objects', Array.isArray(L) && L.length > 0 && L.every(o => o && typeof o === 'object' && !Array.isArray(o)));
const seen = new Map(), twice = [], hidden = [];
for (const o of L) for (const k of Object.keys(o)) {
  if (seen.has(k)) twice.push(k); else seen.set(k, o[k]);
  if (V[k] !== o[k]) hidden.push(k);
}
ok('no name is on the list twice' + (twice.length ? ' [' + twice.join(', ') + ']' : ''), twice.length === 0);
ok('every name on the list reaches __vox with its own value' + (hidden.length ? ' [hidden: ' + hidden.join(', ') + ']' : ''), hidden.length === 0);
ok('the tick list exports through the list', ['frameTickAdd', 'frameTickRemove', 'frameTicksRun', 'FRAME_TICKS'].every(k => seen.has(k) && typeof V[k] !== 'undefined'));
ok('  ... and not through the core export line', !/frameTickAdd/.test(ex));
boot.done();
