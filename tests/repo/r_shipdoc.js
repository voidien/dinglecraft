// r_shipdoc: docs/SHIP_PHYSICS.md's figures match the code it describes (r_spike checks the count of its own checks the
// doc gives, as only a run knows it). Each file-table size is the file's size in KB (1,000 bytes, rounded) to within 1 KB; and "the four modules the game carries" total
// (src/ships/sh_rigid, sh_broad, sh_world, sh_joints) is their sum, to within 1 KB. Reads files only.
// node tests/repo/r_shipdoc.js
// Last line "N passed, M failed".
'use strict';
const fs = require('fs');
const path = require('path');
const P = require('../lib/paths.js');

let pass = 0, fail = 0;
function ok(n, c) { if (c) pass++; else { fail++; console.log('FAIL ' + n); } return !!c; }

const read = (f) => fs.readFileSync(path.join(P.REPO, f), 'utf8');
const doc = read('docs/SHIP_PHYSICS.md');
const kb = (f) => fs.statSync(path.join(P.REPO, f)).size / 1000;

/* the file table's sizes */
const rows = [...doc.matchAll(/^\| `([^`]+)` \|.*\| (\d+) KB \|$/gm)].map((m) => ({ f: m[1], n: +m[2] }));
ok('the file table lists the spike files with their sizes (' + rows.length + ' rows)', rows.length >= 7);
for (const r of rows) {
  const there = fs.existsSync(path.join(P.REPO, r.f));
  ok(r.f + ' exists and is ' + r.n + ' KB to within 1 (' + (there ? kb(r.f).toFixed(1) : 'missing') + ' KB)', there && Math.abs(kb(r.f) - r.n) <= 1);
}

/* the four modules' total */
const four = ['src/ships/sh_rigid.js', 'src/ships/sh_broad.js', 'src/ships/sh_world.js', 'src/ships/sh_joints.js'];
const tm = doc.match(/the four modules the game carries come to about (\d+) KB/);
const sum = four.reduce((s, f) => s + kb(f), 0);
ok('the four modules\' total is given (' + (tm ? tm[1] : 'none') + ' KB) and is their sum to within 1 (' + sum.toFixed(1) + ' KB)', !!tm && Math.abs(sum - +tm[1]) <= 1);

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
